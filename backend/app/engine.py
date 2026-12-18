"""Hustly Match engine (Python port of src/engine/matching.js).

hard filter (BR01-04) -> skills to capabilities (skill_caps.json, built offline with
Qwen3-Embedding-0.6B) -> two-way score (b = candidate fits team, a = team fits candidate,
final = harmonic mean) -> grounded explanation -> rank.  See docs/MATCHING.md.

Results must stay identical to the JS engine: tests/test_parity.py compares both on the
demo data, so change them together. Field names stay camelCase because they go straight
to the frontend.
"""
from __future__ import annotations

import json
import math
import re
import unicodedata
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data"
SEED = json.loads((DATA / "seed.json").read_text(encoding="utf-8"))
SKILL_CAPS = json.loads((DATA / "skill_caps.json").read_text(encoding="utf-8"))

CAPS = SEED["CAPS"]
LITERAL_TAGS = SEED["LITERAL_TAGS"]
KEYWORDS = SEED["KEYWORDS"]
ROLES = SEED["ROLES"]
CAP_TO_ROLE = SEED["CAP_TO_ROLE"]
GOALS = SEED["GOALS"]
TIMES = SEED["TIMES"]
COMPETITIONS = SEED["COMPETITIONS"]
PEOPLE = SEED["PEOPLE"]
TEAMS = SEED["TEAMS"]
BIC_POOL = SEED["BIC_POOL"]
PERSONAS = SEED["PERSONAS"]

WEIGHTS = [
    {"key": "skill", "label": "Skill complement", "weight": 0.4},
    {"key": "role", "label": "Role fit", "weight": 0.2},
    {"key": "goal", "label": "Shared goal", "weight": 0.2},
    {"key": "time", "label": "Weekly commitment", "weight": 0.15},
    {"key": "exp", "label": "Relevant experience", "weight": 0.05},
]

NICK = {"u-minhanh": "Minh Anh", "u-ducanh": "Đức Anh", "u-hamy": "Hà My", "u-thutrang": "Trang", "u-phuongthao": "Thảo",
        "u-giabao": "Bảo", "u-khanhvy": "Vy", "u-tuankiet": "Kiệt", "u-hoangnam": "Nam"}


def given(person: dict) -> str:
    return NICK.get(person["id"]) or person["name"].split(" ")[-1]


def js_round(x: float) -> int:
    """Math.round: halves go up (Python's round() goes to even)."""
    return math.floor(x + 0.5)


def round3(x: float) -> float:
    return math.floor(x * 1000 + 0.5) / 1000


def clamp01(v: float) -> float:
    return max(0.0, min(1.0, v))


def uniq(items):
    return list(dict.fromkeys(items))


def weighted_known(criteria):
    """Weighted mean over criteria whose value is known (BR11). None if none known."""
    num = den = 0.0
    for c in criteria:
        if c["value"] is not None:
            num += c["value"] * c["weight"]
            den += c["weight"]
    return num / den if den else None


def cap_label(c: str) -> str:
    return CAPS[c]["label"] if c == "design" else CAPS[c]["label"].lower()


def list_caps(caps) -> str:
    labels = [cap_label(c) for c in caps]
    return "".join(labels) if len(labels) <= 1 else f"{', '.join(labels[:-1])} and {labels[-1]}"


def jsnum(x):
    """Render a number the way JS template strings do (1.0 -> '1')."""
    return str(int(x)) if float(x).is_integer() else str(x)


# --- World: static data + live state (joins, closed recruitment, preferences) ----------
def _leader_team(user_id: str, teams: dict):
    return next((t for t in teams.values() if t["leader"] == user_id), None)


def build_world(state: dict) -> dict:
    """Same as buildWorld() in JS. `state` uses the frontend's shape (prefs, members, ...)."""
    teams = {}
    for t in TEAMS.values():
        members = (state.get("members") or {}).get(t["id"])
        rec = (state.get("recruiting") or {}).get(t["id"])
        teams[t["id"]] = {**t, "members": list(members if members is not None else t["members"]),
                          "recruiting": rec if rec is not None else t["recruiting"],
                          "closedReason": (state.get("closedReason") or {}).get(t["id"]) or None}
    people = {pid: dict(p) for pid, p in PEOPLE.items()}
    prefs = state.get("prefs") or {}
    skipped = state.get("prefsSkipped") or {}
    for uid in PEOPLE:
        p = prefs.get(uid)
        team = _leader_team(uid, teams) if uid in PERSONAS and PERSONAS[uid]["mode"] == "members" else None
        if team and p:  # a leader's preferences describe the team they recruit for
            team.update({"needRole": p.get("role") if p.get("role") is not None else team.get("needRole"),
                         "goal": p.get("goal"), "time": p.get("time"),
                         "meeting": p.get("meeting") or None, "note": p.get("note") or ""})
        elif not team and uid in PERSONAS:
            if p:
                people[uid].update({"role": p.get("role"), "goal": p.get("goal"), "time": p.get("time"), "note": p.get("note") or ""})
            elif skipped.get(uid):
                people[uid].update({"role": None, "goal": None, "time": None, "note": ""})
    team_of = {}
    for t in teams.values():
        if t["competition"] == "bic26":
            for m in t["members"]:
                team_of[m] = t["id"]
    return {"teams": teams, "people": people, "teamOf": team_of, "semantic": not state.get("aiDown")}


# --- Capability extraction (docs/MATCHING.md §3) -----------------------------------------
def keyword_caps(skill: str):
    low = skill.lower()
    return [c for c, kws in KEYWORDS.items() if any(k in low for k in kws)]


def fold(s: str) -> str:
    """Lower-case and strip Vietnamese diacritics (đ -> d). Must match fold() in JS."""
    s = unicodedata.normalize("NFD", s.lower().replace("đ", "d"))
    return "".join(ch for ch in s if not unicodedata.category(ch).startswith("M")).strip()


SOFT = {fold(s) for s in SEED["SOFT_SKILLS"]}
LITERAL = {fold(k): v for k, v in LITERAL_TAGS.items()}
VOCAB: dict[str, str] = {}
for _k in SKILL_CAPS["skills"]:
    VOCAB[fold(_k)] = _k


def _grams(f: str) -> dict:
    s = f" {f} "
    out: dict[str, int] = {}
    for i in range(len(s) - 2):
        out[s[i:i + 3]] = out.get(s[i:i + 3], 0) + 1
    return out


VOCAB_GRAMS = [(vf, _grams(vf)) for vf in VOCAB]


def _trigram_cos(a: dict, b: dict) -> float:
    dot = 0
    for g, n in a.items():
        dot += n * b.get(g, 0)
    na = sum(n * n for n in a.values())
    nb = sum(n * n for n in b.values())
    return dot / math.sqrt(na * nb)


def skill_pairs(skill: str, semantic: bool = True):
    """One raw skill -> [(cap, weight)] (§3.3): soft skill -> none, Hustlyspace tag -> hand
    weights, embedding table (exact, then unaccented), nearest spelling (trigram cosine >= 0.5,
    weight scaled by it), keyword rules, none."""
    if not semantic:
        return [(c, 1) for c in keyword_caps(skill)]
    f = fold(skill)
    if not f or f in SOFT:
        return []
    if f in LITERAL:
        return [tuple(p) for p in LITERAL[f]]
    known = skill if skill in SKILL_CAPS["skills"] else VOCAB.get(f)
    if known:
        return list(SKILL_CAPS["skills"][known].items())
    g = _grams(f)
    best, best_sim = None, 0.0
    for vf, vg in VOCAB_GRAMS:
        sim = _trigram_cos(g, vg)
        if sim > best_sim:
            best_sim, best = sim, vf
    if best and best_sim >= 0.5:
        return [(c, round3(w * best_sim)) for c, w in SKILL_CAPS["skills"][VOCAB[best]].items()]
    return [(c, 1) for c in keyword_caps(skill)]


def caps_from(skills, semantic: bool = True) -> dict:
    out: dict = {}
    for s in skills or []:
        for c, w in skill_pairs(s, semantic):
            cur = out.get(c) or {"w": 0, "skills": [], "literal": False}
            cur["w"] = max(cur["w"], w)
            cur["skills"].append(s)
            if c in keyword_caps(s):
                cur["literal"] = True
            out[c] = cur
    return out


def team_caps(team: dict, world: dict) -> dict:
    out: dict = {}
    for mid in team["members"]:
        m = world["people"][mid]
        for c, v in caps_from(m.get("skills"), world["semantic"]).items():
            cur = out.get(c) or {"w": 0, "who": [], "skills": []}
            cur["w"] = max(cur["w"], v["w"])
            if v["w"] >= 0.6:
                cur["who"].append(m["initials"])
            cur["skills"].extend(v["skills"])
            out[c] = cur
    return out


def needs_of(team: dict, world: dict):
    role_caps = ROLES[team["needRole"]]["caps"] if team.get("needRole") else []
    tag_caps = list(caps_from(team.get("lookingFor"), world["semantic"]))
    return uniq([*role_caps, *tag_caps])[:3]


def need_weights(team: dict, world: dict, tc: dict | None = None) -> dict:
    """n_c (MATCHING.md §4): recruited role 1.0, "Looking for" 0.8, uncovered focus caps 0.5."""
    tc = team_caps(team, world) if tc is None else tc
    n: dict = {}

    def add(c, w):
        n[c] = max(n.get(c, 0), w)
    if team.get("needRole"):
        for c in ROLES[team["needRole"]]["caps"]:
            add(c, 1)
    for c in caps_from(team.get("lookingFor"), world["semantic"]):
        add(c, 0.8)
    for c in (COMPETITIONS.get(team["competition"]) or {}).get("focusCaps", []):
        if not (tc.get(c, {}).get("w", 0) >= 0.6):
            add(c, 0.5)
    return n


def roles_of(p: dict) -> list:
    """A candidate's wanted roles as a list: `role` may be one key, a list of keys (multi-select), or empty."""
    r = p.get("role")
    rs = r if isinstance(r, list) else [r] if r else []
    return [x for x in rs if x in ROLES]


def role_labels(rs: list, sep: str = ", ") -> str:
    return sep.join(ROLES[r]["label"] for r in rs)


def role_fit(r: str, team: dict, needs: list):
    """Role fit for one wanted role: exact = 1, shares a needed capability = 0.7, otherwise 0.3 (0.35 if the team named no role)."""
    overlaps = any(c in needs for c in ROLES[r]["caps"])
    t_role = team.get("needRole")
    if not t_role:
        return (0.7 if overlaps else 0.35), "Team named no role — compared with its “Looking for” tags"
    if r == t_role:
        return 1, ""
    if overlaps:
        return 0.7, f"{ROLES[r]['label']} overlaps with the {ROLES[t_role]['label']} role"
    return 0.3, f"{ROLES[r]['label']} ≠ {ROLES[t_role]['label']}"


def role_need_cos(role_key: str, n: dict) -> float:
    caps = ROLES[role_key]["caps"]
    dot = 0
    for c in caps:
        dot += n.get(c, 0)
    total = 0
    for w in n.values():
        total += w * w
    nn = math.sqrt(total)
    return dot / (math.sqrt(len(caps)) * nn) if nn else 0


# --- Hard filter (business rules) ----------------------------------------------------------
def filter_teams(user_id: str, world: dict, competition_id: str = "bic26") -> dict:
    eligible, excluded = [], []
    own = world["teamOf"].get(user_id)
    for t in world["teams"].values():
        reason = None
        if t["competition"] != competition_id:
            reason = {"code": "BR01", "text": "Different competition"}
        elif user_id in t["members"]:
            reason = {"code": "BR04", "text": "Your own team"}
        elif len(t["members"]) >= t["capacity"]:
            reason = {"code": "BR02", "text": "Team is full"}
        elif not t["recruiting"]:
            reason = {"code": "BR02", "text": "Recruitment closed"}
        if reason:
            excluded.append({"id": t["id"], "name": t["name"], **reason})
        else:
            eligible.append(t["id"])
    return {"eligible": [] if own else eligible, "excluded": excluded, "blockedBy": own or None}


def filter_candidates(team_id: str, world: dict) -> dict:
    team = world["teams"][team_id]
    eligible, excluded = [], []
    for pid in BIC_POOL:
        p = world["people"][pid]
        reason = None
        if pid in team["members"]:
            reason = {"code": "BR04", "text": "Already on your team"}
        elif not p.get("eligible"):
            reason = {"code": "BR03", "text": "Not eligible for this competition"}
        elif world["teamOf"].get(pid):
            reason = {"code": "BR02", "text": "Already in another team"}
        if reason:
            excluded.append({"id": pid, "name": p["name"], **reason})
        else:
            eligible.append(pid)
    return {"eligible": eligible, "excluded": excluded}


# --- Scoring ---------------------------------------------------------------------------------
GOAL_FIT = {"learn": {"learn": 1, "prize": 0.45, "product": 0.5},
            "prize": {"learn": 0.45, "prize": 1, "product": 0.6},
            "product": {"learn": 0.5, "prize": 0.6, "product": 1}}
TIME_FIT = [1, 0.55, 0.15]


def level_of(score: int) -> dict:
    if score >= 85:
        return {"key": "strong", "label": "Strong fit"}
    if score >= 70:
        return {"key": "good", "label": "Good fit"}
    if score >= 55:
        return {"key": "possible", "label": "Possible fit"}
    return {"key": "low", "label": "Low fit"}


def score_pair(user_id: str, team_id: str, world: dict, perspective: str = "user", opts: dict | None = None) -> dict:
    opts = opts or {}
    user = world["people"][user_id]
    team = world["teams"][team_id]
    sem = world["semantic"]
    is_user = perspective == "user"
    Who = "You" if is_user else given(user)
    their_team = team["name"] if is_user else "your team"

    needs = needs_of(team, world)
    uc = caps_from(user.get("skills"), sem)
    tc = team_caps(team, world)
    n = need_weights(team, world, tc)
    ucw = lambda c: (uc.get(c) or {}).get("w") or 0  # noqa: E731
    tcw = lambda c: (tc.get(c) or {}).get("w") or 0  # noqa: E731

    # 1 · Skill complement (40%): only what the candidate adds on top of the team
    coverage = [{"cap": c, "w": ucw(c)} for c in needs]
    n_sum = 0
    for w in n.values():
        n_sum += w
    gain_num = 0
    for c, w in n.items():
        gain_num += w * max(0, ucw(c) - tcw(c))
    gain = gain_num / n_sum if n_sum else 0
    user_strong = [c for c, v in uc.items() if v["w"] >= 0.6]
    novelty = len([c for c in user_strong if not (tcw(c) >= 0.6)]) / len(user_strong) if user_strong else 0
    skill = clamp01(0.75 * gain + 0.25 * novelty)

    # 2 · Role fit (20%). A candidate may pick several roles: each is scored, the best one counts.
    u_roles, t_role = roles_of(user), team.get("needRole")
    role, role_note = None, ""
    for r in u_roles:
        value, note = role_fit(r, team, needs)
        if role is None or value > role:
            role, role_note = value, note

    # 3 · Goal (20%) · 4 · Time (15%): None when either side hasn't said (BR11)
    goal = GOAL_FIT[user["goal"]][team["goal"]] if user.get("goal") and team.get("goal") else None
    time = TIME_FIT[abs(TIMES[user["time"]]["idx"] - TIMES[team["time"]]["idx"])] if user.get("time") and team.get("time") else None

    # 5 · Experience (5%)
    exp_n = len(user.get("competitions") or []) + len(user.get("projects") or [])
    exp = min(0.95, 0.55 + 0.15 * exp_n)

    values = {"skill": skill, "role": role, "goal": goal, "time": time, "exp": exp}
    criteria = [{**w, "value": values[w["key"]]} for w in WEIGHTS]
    b = weighted_known(criteria)

    role_user = max(role_need_cos(r, n) for r in u_roles) if u_roles else None
    criteria_a = [
        {"key": "roleUser", "label": "Role on offer", "weight": 0.35, "value": role_user},
        {"key": "goal", "label": "Shared goal", "weight": 0.35, "value": goal},
        {"key": "time", "label": "Weekly commitment", "weight": 0.3, "value": time},
    ]
    a = weighted_known(criteria_a)
    final = b if a is None else (2 * a * b) / (a + b) if a + b > 0 else 0
    score = js_round(final * 100)
    unknowns = [c["key"] for c in criteria if c["value"] is None]

    # Evidence (BR10: only from skills actually on the profile)
    evidence = [{"cap": c["cap"], "w": c["w"], "skills": uniq(uc[c["cap"]]["skills"]), "semantic": not uc[c["cap"]]["literal"]}
                for c in coverage if c["w"] > 0]
    matched = [c["cap"] for c in coverage if c["w"] >= 0.6]
    unmatched = [c for c in needs if c not in matched]

    g = given(user)
    if is_user:
        if matched:
            headline = f"Your {list_caps(matched)} skills fill a gap in {team['name']}."
        elif evidence:
            headline = f"You partly cover what {team['name']} needs: {list_caps(needs)}."
        else:
            headline = f"{team['name']} mainly needs {list_caps(needs)} — not your strongest area."
    else:
        if matched:
            headline = f"{g} covers your team's missing {list_caps(matched)}."
        elif evidence:
            headline = f"{g} partly covers {list_caps(needs)}."
        else:
            headline = f"{g} doesn't cover your main gaps ({list_caps(needs)})."

    strengths = []
    for e in [x for x in evidence if x["w"] >= 0.6]:
        sk = " + ".join(f"“{s}”" for s in e["skills"])
        if e["semantic"]:
            strengths.append({"kind": "semantic", "text": f"{sk} on {'your' if is_user else 'their'} profile {'show' if len(e['skills']) > 1 else 'shows'} {cap_label(e['cap'])} experience — something {their_team} is looking for."})
        else:
            strengths.append({"kind": "skill", "text": f"{Who} {'list' if is_user else 'lists'} {sk} — direct evidence for {cap_label(e['cap'])}."})
    if role == 1:
        strengths.append({"kind": "role", "text": f"You want the exact role they're recruiting: {ROLES[t_role]['label']}." if is_user else f"Wants the exact role you're recruiting: {ROLES[t_role]['label']}."})
    if goal == 1:
        strengths.append({"kind": "goal", "text": f"Both sides want to {GOALS[team['goal']]['label'].lower()}."})
    if time == 1:
        strengths.append({"kind": "time", "text": f"Same weekly commitment: {TIMES[team['time']]['label']}."})
    if novelty >= 0.6 and user_strong:
        strengths.append({"kind": "novelty", "text": f"{'You bring' if is_user else 'Brings'} skills nobody on {'the team' if is_user else 'your team'} has yet."})

    discuss, missing = [], []
    if unmatched and matched:
        discuss.append({"kind": "gap", "text": f"{'You' if is_user else g} {'don' + chr(39) + 't' if is_user else 'doesn' + chr(39) + 't'} show {list_caps(unmatched)} yet — {'the team' if is_user else 'you'} may still need someone for it."})
    if goal is None:
        side = (f"{team['name']} hasn't" if is_user else "You haven't") if not team.get("goal") else ("You haven't" if is_user else f"{g} hasn't")
        discuss.append({"kind": "unknown", "text": f"{side} set a competition goal. Ask about ambition before committing."})
        missing.append("Competition goal")
    elif goal < 0.7:
        discuss.append({"kind": "mismatch", "text": f"Different goals: {GOALS[user['goal']]['short'].lower()} vs {GOALS[team['goal']]['short'].lower()}. Agree on how far you want to go."})
    if time is None:
        side = (f"{team['name']} hasn't" if is_user else "You haven't") if not team.get("time") else ("You haven't" if is_user else f"{g} hasn't")
        discuss.append({"kind": "unknown", "text": f"{side} said how many hours a week {'the team expects' if not team.get('time') else 'they can give'}."})
        missing.append("Weekly time")
    elif time < 1:
        discuss.append({"kind": "mismatch", "text": f"{'They expect' if is_user else 'You expect'} {TIMES[team['time']]['label']}/week; {'you said' if is_user else g + ' said'} {TIMES[user['time']]['label']}. Agree on workload early."})
    if role is not None and role < 1 and role_note:
        discuss.append({"kind": "mismatch", "text": f"{role_note}. Clarify who does what."})
    elif role_user is not None and role_user < 0.5:
        discuss.append({"kind": "mismatch", "text": (f"{team['name']} mostly needs {list_caps(needs)}; " + (f"none of the roles you want ({role_labels(u_roles, ', ')}) is" if len(u_roles) > 1 else f"the {role_labels(u_roles)} role you want isn't") + " its focus.") if is_user else f"{g} wants to work as {role_labels(u_roles, ' or ')}, which isn't what your team needs most."})
    if not team.get("meeting"):
        discuss.append({"kind": "unknown", "text": f"{team['name']} hasn't specified its meeting schedule. Confirm it before joining." if is_user else "You haven't set a meeting schedule — candidates will ask."})
        missing.append("Meeting schedule")
    if len(user.get("competitions") or []) == 0:
        projects = user.get("projects") or []
        if projects:
            discuss.append({"kind": "exp", "text": f"{'Your' if is_user else 'Their'} first competition — {'your' if is_user else 'their'} {projects[0]['kind'].lower()} (“{projects[0]['title']}”) shows relevant work."})
        else:
            discuss.append({"kind": "unknown", "text": "No projects or competitions listed — not scored down, but worth asking about."})
            missing.append("Projects / experience")
    if not u_roles:
        missing.append("Preferred role")
    if not user.get("cv"):
        missing.append("CV")

    return {
        "userId": user_id, "teamId": team_id, "score": score, "level": level_of(score),
        "criteria": criteria, "criteriaA": criteria_a,
        "fit": {"a": None if a is None else round3(a), "b": round3(b)},
        "unknowns": unknowns, "needs": needs, "matched": matched, "evidence": evidence, "headline": headline,
        "strengths": strengths[:4], "discuss": discuss[:4], "missing": uniq(missing),
        "limitedInfo": bool(len(unknowns) >= 2 or (not opts.get("ignoreSkip") and opts.get("prefsSkipped"))),
        "fallback": not sem,
    }


def recommend(persona_id: str, world: dict) -> dict:
    """Rank eligible profiles. A team leader gets candidates for their team, anyone else gets teams."""
    team = _leader_team(persona_id, world["teams"])
    if team and PERSONAS.get(persona_id, {}).get("mode") == "members":
        f = filter_candidates(team["id"], world)
        ranked = sorted((score_pair(uid, team["id"], world, "team") for uid in f["eligible"]), key=lambda r: -r["score"])
        return {"ranked": ranked, "excluded": f["excluded"], "pool": len(f["eligible"]) + len(f["excluded"]), "profileKey": "userId"}
    f = filter_teams(persona_id, world)
    ranked = sorted((score_pair(persona_id, tid, world, "user") for tid in f["eligible"]), key=lambda r: -r["score"])
    return {"ranked": ranked, "excluded": f["excluded"], "pool": len(f["eligible"]) + len(f["excluded"]),
            "blockedBy": f["blockedBy"], "profileKey": "teamId"}


def normalisation_stats(persona_id: str, world: dict) -> dict:
    is_leader = PERSONAS.get(persona_id, {}).get("mode") == "members"
    ids = BIC_POOL if is_leader else [m for t in world["teams"].values() for m in t["members"]]
    skills = [s for i in ids for s in world["people"][i].get("skills", [])]
    caps = {c for s in skills for c in caps_from([s], world["semantic"])}
    return {"skills": len(skills), "caps": len(caps)}


def team_gap(team_id: str, world: dict, add_user_id: str | None = None) -> dict:
    team = world["teams"][team_id]
    t = {**team, "members": [*team["members"], add_user_id]} if add_user_id else team
    tc = team_caps(t, world)
    comp = COMPETITIONS[team["competition"]]
    rows = []
    for c in comp["focusCaps"]:
        v = tc.get(c)
        if v and v["w"] >= 0.6:
            rows.append({"cap": c, "status": "covered", "who": uniq(v["who"])})
        elif v and v["w"] > 0:
            rows.append({"cap": c, "status": "unknown", "note": f"Only “{', '.join(uniq(v['skills']))}” listed — not enough detail to judge"})
        else:
            rows.append({"cap": c, "status": "missing"})
    looking = list(caps_from(team.get("lookingFor"), world["semantic"]))
    missing = [r["cap"] for r in rows if r["status"] == "missing"]
    not_covered = [r["cap"] for r in rows if r["status"] != "covered"]
    piece = next((c for c in looking if c in not_covered), None) or (missing[0] if missing else None) or (not_covered[0] if not_covered else None)
    strong = [r["cap"] for r in rows if r["status"] == "covered"]
    return {"rows": rows, "missingCaps": missing, "piece": piece, "suggestedRole": CAP_TO_ROLE[piece] if piece else None,
            "strong": strong, "size": len(t["members"]), "capacity": team["capacity"]}


# --- Free-text preference note (rule-based, FR03) ---------------------------------------------
def _rx(pattern: str):
    # JS \b only knows ASCII word characters; mirror that.
    return re.compile(pattern.replace(r"\b", r"(?:(?<![A-Za-z0-9_])(?=[A-Za-z0-9_])|(?<=[A-Za-z0-9_])(?![A-Za-z0-9_]))"), re.IGNORECASE)


RX = {
    "prize": _rx(r"(prize|win|top\s?\d|giải|vô địch|chiến thắng|nghiêm túc|serious|compete hard)"),
    "product": _rx(r"(real product|startup|launch|sản phẩm thật|khởi nghiệp|keep (it )?running|ship)"),
    "learn": _rx(r"(learn|gain experience|kinh nghiệm|học hỏi|first competition|lần đầu|improve)"),
    "roles": [
        ("data-analyst", _rx(r"(data|dữ liệu|analy[sz]|phân tích)")),
        ("designer", _rx(r"(\bux\b|\bui\b|design|thiết kế)")),
        ("developer", _rx(r"(develop|coding|\bcode\b|lập trình|engineer)")),
        ("researcher", _rx(r"(research|nghiên cứu|survey|khảo sát)")),
        ("marketing", _rx(r"(marketing|content|brand|truyền thông)")),
        ("finance", _rx(r"(finance|tài chính)")),
        ("pitch", _rx(r"(pitch|thuyết trình|present)")),
    ],
    "traits": [
        ("Supportive team", _rx(r"(supportive|friendly|thân thiện|hỗ trợ|kind)")),
        ("Serious about it", _rx(r"(serious|nghiêm túc|committed|cam kết)")),
        ("Online-friendly", _rx(r"(online|remote|trực tuyến)")),
        ("Wants to grow", _rx(r"(improve|grow|learn|học|cải thiện)")),
    ],
    "hours": _rx(r"(\d{1,2})\s*(?:-|–|to|đến)?\s*(\d{1,2})?\s*(?:h\b|hrs?|hours?|giờ|tiếng)"),
}


def parse_note(text: str | None) -> dict:
    out: dict = {"hits": []}
    if not text or len(text.strip()) < 8:
        return out
    h = RX["hours"].search(text)
    if h:
        n = max(int(h.group(1)), int(h.group(2) or 0))
        out["time"] = "2-5" if n <= 5 else "6-10" if n <= 10 else "10+"
        out["hits"].append({"field": "time", "label": f"{TIMES[out['time']]['label']} / week", "phrase": h.group(0).strip()})
    for g in ("prize", "product", "learn"):
        m = RX[g].search(text)
        if m:
            out["goal"] = g
            out["hits"].append({"field": "goal", "label": GOALS[g]["label"], "phrase": m.group(0).strip()})
            break
    for r, rx in RX["roles"]:
        m = rx.search(text)
        if m:
            out["role"] = r
            out["hits"].append({"field": "role", "label": ROLES[r]["label"], "phrase": m.group(0).strip()})
            break
    out["traits"] = [label for label, rx in RX["traits"] if rx.search(text)][:3]
    return out


# --- Conversation starter (template-based, FR13) -----------------------------------------------
def icebreaker(result: dict, world: dict, perspective: str, tone: str = "friendly") -> dict:
    user = world["people"][result["userId"]]
    team = world["teams"][result["teamId"]]
    comp = COMPETITIONS[team["competition"]]
    needs = list_caps(result["needs"][:2])
    matched_skills = uniq([s for e in result["evidence"] if e["w"] >= 0.6 for s in e["skills"]])[:3]
    skill_text = ", ".join(matched_skills) if matched_skills else ", ".join((user.get("skills") or [])[:2])
    projects = user.get("projects") or []
    project = projects[0] if projects else None
    grounded = []
    if perspective == "user":
        grounded += [f"Their need: {needs}", f"Your skills: {skill_text}"]
        if project:
            grounded.append(f"Your {project['kind'].lower()}")
        if tone == "friendly":
            recent = f" (most recently on “{project['title']}”)" if project else ""
            text = (f"Hi {team['name']}! I'm {given(user)}, studying {user.get('major')} at {user.get('school')}. I saw you're looking for help with {needs} — "
                    f"I've been working with {skill_text}{recent}. I'd love to hear more about your idea for {comp['short']} and how I could contribute. Would a quick call this week work?")
        else:
            aim = f", I want to {GOALS[user['goal']]['label'].lower()}" if user.get("goal") else ""
            hours = f" and can give {TIMES[user['time']]['label']} a week" if user.get("time") else ""
            text = f"Hi {team['name']}, {given(user)} here. I can cover {needs} ({skill_text}){aim}{hours}. Open to a 15-minute call to check fit?"
    else:
        leader = world["people"][team["leader"]]
        strong = team_gap(team["id"], world)["strong"][:2]
        grounded += [f"Their skills: {skill_text}", f"Your gap: {needs}"]
        if tone == "friendly":
            text = (f"Hi {given(user)}! I'm {given(leader)}, leading {team['name']} for {comp['short']}. Your experience with {skill_text} caught our eye — "
                    f"we're strong on {list_caps(strong)} but need someone for {needs}. Would you be up for a quick chat about our idea?")
        else:
            plan = f"We plan {TIMES[team['time']]['label']}/week. " if team.get("time") else ""
            text = f"Hi {given(user)}, {given(leader)} from {team['name']} ({comp['short']}). We need {needs}; your {skill_text} looks like a fit. {plan}Free for a 15-minute call?"
    return {"text": text, "grounded": grounded}

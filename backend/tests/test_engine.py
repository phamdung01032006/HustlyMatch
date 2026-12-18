"""Algorithm tests from docs/MATCHING.md §6: golden cases and properties."""
import copy
import re

import pytest

from app import engine as E

W = E.build_world({})


def ranked_ids(persona, world=W):
    rec = E.recommend(persona, world)
    return [r[rec["profileKey"]] for r in rec["ranked"]]


# --- 6.1 Golden cases -----------------------------------------------------------------------
def test_skill_to_capability():
    caps = lambda s: dict(E.skill_pairs(s))  # noqa: E731
    assert caps("SPSS").get("data", 0) >= 0.6
    assert caps("SQL").get("data", 0) >= 0.6
    assert caps("Figma").get("design", 0) >= 0.6
    assert caps("Figma").get("finance", 0) < 0.3
    assert caps("Survey design").get("research", 0) >= 0.6
    for soft in ["Teamwork", "Làm việc nhóm", "lam viec nhom", "Leadership"]:
        assert caps(soft) == {}, soft


def test_unaccented_resolves_to_accented():
    assert dict(E.skill_pairs("phan tich du lieu")) == dict(E.skill_pairs("Phân tích dữ liệu"))


def test_unknown_skill_invents_nothing():
    assert E.skill_pairs("Cooking") == []  # BR10


def test_golden_order_student():
    order = ranked_ids("u-linh")
    assert order.index("t-phoenix") < order.index("t-mekong")
    assert order.index("t-nextwave") < order.index("t-mekong")


def test_golden_order_leader():
    order = ranked_ids("u-quan")
    assert order.index("u-minhanh") < order.index("u-khanhvy")
    assert "u-linh" in order[:2]


# --- 6.2 Properties ---------------------------------------------------------------------------
# Hand-written profiles x hand-written teams, plus a small fixed sample of the generated ones.
_BIC_TEAMS = [tid for tid, t in E.TEAMS.items() if t["competition"] == "bic26"]
_HAND_U = [u for u in E.BIC_POOL if not u.startswith("u-c") and not re.match(r"u-g\d", u)]
_HAND_T = [t for t in _BIC_TEAMS if not t.startswith("t-g")]
_GEN_U = [u for u in E.BIC_POOL if u not in _HAND_U][::25]
_GEN_T = [t for t in _BIC_TEAMS if t.startswith("t-g")][::20]
PAIRS = [(u, t) for u in _HAND_U for t in _HAND_T] + [(u, t) for u in _GEN_U for t in _HAND_T + _GEN_T]
SKILL_FOR = {}  # capability -> a vocabulary skill that is clear evidence for it
for s, row in E.SKILL_CAPS["skills"].items():
    for c, w in row.items():
        if w >= 1 and c not in SKILL_FOR:
            SKILL_FOR[c] = s


def with_skill(world, uid, skill):
    w = copy.deepcopy(world)
    w["people"][uid]["skills"] = [*w["people"][uid].get("skills", []), skill]
    return w


@pytest.mark.parametrize("uid,tid", PAIRS)
def test_adding_a_missing_needed_skill_never_lowers_the_score(uid, tid):
    base = E.score_pair(uid, tid, W, "team")
    team = W["teams"][tid]
    tc = E.team_caps(team, W)
    for c in E.need_weights(team, W, tc):
        if tc.get(c, {}).get("w", 0) < 0.6 and c in SKILL_FOR:
            after = E.score_pair(uid, tid, with_skill(W, uid, SKILL_FOR[c]), "team")
            assert after["score"] >= base["score"], (uid, tid, c)


@pytest.mark.parametrize("uid,tid", PAIRS)
def test_school_name_major_do_not_change_the_score(uid, tid):  # BR09
    w = copy.deepcopy(W)
    w["people"][uid].update({"school": "Other University", "major": "Other", "name": "Nguyễn Văn Khác"})
    assert E.score_pair(uid, tid, w, "user")["score"] == E.score_pair(uid, tid, W, "user")["score"]


def test_unknown_goal_is_flagged_not_zeroed():  # BR11
    w = copy.deepcopy(W)
    w["people"]["u-linh"]["goal"] = None
    r = E.score_pair("u-linh", "t-phoenix", w, "user")
    goal = next(c for c in r["criteria"] if c["key"] == "goal")
    assert goal["value"] is None and "Competition goal" in r["missing"]
    assert r["score"] > 50


@pytest.mark.parametrize("uid,tid", PAIRS)
def test_score_is_between_the_two_directions(uid, tid):
    r = E.score_pair(uid, tid, W, "user")
    a, b = r["fit"]["a"], r["fit"]["b"]
    if a is not None:
        assert min(a, b) * 100 - 0.6 <= r["score"] <= max(a, b) * 100 + 0.6


def test_hard_filter():  # BR01-BR04
    rec = E.recommend("u-linh", W)
    ids = {r["teamId"] for r in rec["ranked"]}
    excluded = {x["id"]: x["code"] for x in rec["excluded"]}
    assert "t-pixel" not in ids and excluded["t-pixel"] == "BR01"
    assert "t-northstar" not in ids and excluded["t-northstar"] == "BR02"
    assert "t-paper" not in ids and excluded["t-paper"] == "BR02"
    cand = E.recommend("u-quan", W)
    cids = {r["userId"] for r in cand["ranked"]}
    assert not cids & set(W["teams"]["t-nextwave"]["members"])  # BR04
    assert "u-lanchi" not in cids  # BR03, not eligible


def test_student_already_in_a_team_gets_nothing():
    w = E.build_world({"members": {"t-phoenix": ["u-thutrang", "u-thanhhang", "u-linh"]}})
    rec = E.recommend("u-linh", w)
    assert rec["ranked"] == [] and rec["blockedBy"] == "t-phoenix"


def test_rule_based_fallback_still_ranks():  # NFR08
    w = E.build_world({"aiDown": True})
    rec = E.recommend("u-linh", w)
    assert rec["ranked"] and all(r["fallback"] for r in rec["ranked"])


def test_team_gap_next_wave():
    gap = E.team_gap("t-nextwave", W)
    status = {r["cap"]: r["status"] for r in gap["rows"]}
    assert status["tech"] == "missing" and status["data"] != "covered"
    after = {r["cap"]: r["status"] for r in E.team_gap("t-nextwave", W, "u-linh")["rows"]}
    assert after["data"] == "covered"


def test_parse_note_vietnamese():
    out = E.parse_note("Mình muốn tìm đội nghiêm túc, có thể dành khoảng 8 tiếng mỗi tuần.")
    assert out["goal"] == "prize" and out["time"] == "6-10"


# --- Several wanted roles (multi-select) ---------------------------------------------------------
def _linh_with(role):
    return E.build_world({"prefs": {"u-linh": {"role": role, "goal": "learn", "time": "2-5", "note": ""}}})


def test_multi_role_scores_like_its_best_role():
    """Each role is scored on its own and the best one counts, so a list never scores below any of its roles."""
    roles = ["marketing", "data-analyst", "designer"]
    for tid in ["t-phoenix", "t-nextwave", "t-byte", "t-g001", "t-g002", "t-g003"]:
        multi = E.score_pair("u-linh", tid, _linh_with(roles), "user")
        singles = [E.score_pair("u-linh", tid, _linh_with(r), "user") for r in roles]
        val = lambda res, k: next(c["value"] for c in res["criteria"] + res["criteriaA"] if c["key"] == k)  # noqa: E731
        assert val(multi, "role") == max(val(s, "role") for s in singles), tid
        assert val(multi, "roleUser") == max(val(s, "roleUser") for s in singles), tid
        assert multi["score"] >= max(s["score"] for s in singles) - 1, tid  # role terms are maxed; rounding only


def test_single_role_list_equals_plain_role():
    one = E.score_pair("u-linh", "t-phoenix", _linh_with(["marketing"]), "user")
    plain = E.score_pair("u-linh", "t-phoenix", _linh_with("marketing"), "user")
    assert one == plain


def test_empty_role_list_means_role_unknown():
    res = E.score_pair("u-linh", "t-phoenix", _linh_with([]), "user")
    assert "role" in res["unknowns"] and "Preferred role" in res["missing"]

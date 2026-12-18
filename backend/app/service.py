"""Business logic. Mirrors the frontend's local reducer (src/state/store.jsx, actions.js),
but here the server decides: availability, mutual match, status transitions and joining.

Matching state (plan §VII):
  unseen -> skipped | interested -> (pending) | matched -> connecting -> invited -> joined
                                                       \\-> closed / expired / withdrawn
"""
from __future__ import annotations

import json
import sqlite3

from . import engine as E
from .db import now_ms, tx

LEADER_TEAM = {p: t["id"] for p in E.PERSONAS for t in E.TEAMS.values()
               if t["leader"] == p and E.PERSONAS[p]["mode"] == "members"}
LIVE = ("matched", "connecting", "invited")
# Status changes a participant may ask for. "joined" only comes from join(); "expired" only from the server.
TRANSITIONS = {
    "matched": {"connecting", "invited", "closed"},
    "connecting": {"invited", "closed"},
    "invited": {"closed"},
}


class Problem(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


def side_of(persona: str) -> str:
    """The id a persona acts as: a leader acts for their team, a student for themself."""
    return LEADER_TEAM.get(persona, persona)


def pair_of(persona: str, profile_id: str) -> tuple[str, str]:
    team = LEADER_TEAM.get(persona)
    return (profile_id, team) if team else (persona, profile_id)


def match_id(user_id: str, team_id: str) -> str:
    return f"{user_id}__{team_id}"


def log_event(con, session, persona, type_, payload=None):
    con.execute("INSERT INTO events (session, t, persona, type, payload) VALUES (?, ?, ?, ?, ?)",
                (session, now_ms(), persona, type_, json.dumps(payload, ensure_ascii=False) if payload is not None else None))


# --- Snapshot in the frontend's state shape ---------------------------------------------------
def snapshot(con: sqlite3.Connection, session: str) -> dict:
    personas = list(E.PERSONAS)
    ai_down = bool(con.execute("SELECT ai_down FROM sessions WHERE id = ?", (session,)).fetchone()["ai_down"])
    prefs = {p: None for p in personas}
    skipped = {p: False for p in personas}
    last_skip = {p: None for p in personas}
    for r in con.execute("SELECT * FROM personas WHERE session = ?", (session,)):
        prefs[r["persona"]] = json.loads(r["prefs"]) if r["prefs"] else None
        skipped[r["persona"]] = bool(r["skipped"])
        last_skip[r["persona"]] = r["last_skip"]

    decisions = {p: {} for p in personas}
    persona_of_side = {side_of(p): p for p in personas}
    for r in con.execute("SELECT side, target, status FROM interests WHERE session = ? ORDER BY updated_at", (session,)):
        p = persona_of_side.get(r["side"])
        if p:
            decisions[p][r["target"]] = r["status"]

    saved = {p: [] for p in personas}
    for r in con.execute("SELECT persona, target FROM saved WHERE session = ? ORDER BY created_at, rowid", (session,)):
        saved[r["persona"]].append(r["target"])

    logs: dict = {}
    for r in con.execute("SELECT match_id, t, text FROM match_log WHERE session = ? ORDER BY rowid", (session,)):
        logs.setdefault(r["match_id"], []).append({"t": r["t"], "text": r["text"]})
    matches = {}
    for r in con.execute("SELECT * FROM matches WHERE session = ? ORDER BY created_at", (session,)):
        m = {"id": r["id"], "userId": r["user_id"], "teamId": r["team_id"], "status": r["status"], "createdAt": r["created_at"],
             "checklist": json.loads(r["checklist"]), "share": json.loads(r["share"]), "log": logs.get(r["id"], [])}
        if r["requested"]:
            m["requested"] = True
        matches[r["id"]] = m

    # Only what differs from the seed, like the local reducer keeps it.
    members, recruiting, closed = {}, {}, {}
    roster: dict = {}
    for r in con.execute("SELECT team_id, user_id FROM members WHERE session = ? ORDER BY pos", (session,)):
        roster.setdefault(r["team_id"], []).append(r["user_id"])
    for tid, t in E.TEAMS.items():
        if roster.get(tid, []) != t["members"]:
            members[tid] = roster.get(tid, [])
    for r in con.execute("SELECT * FROM team_state WHERE session = ?", (session,)):
        if bool(r["recruiting"]) != bool(E.TEAMS[r["team_id"]]["recruiting"]):
            recruiting[r["team_id"]] = bool(r["recruiting"])
        if r["closed_reason"]:
            closed[r["team_id"]] = r["closed_reason"]

    feedback = {f"{r['persona']}:{r['target']}": r["value"]
                for r in con.execute("SELECT persona, target, value FROM feedback WHERE session = ?", (session,))}
    return {"aiDown": ai_down, "prefs": prefs, "prefsSkipped": skipped, "decisions": decisions, "saved": saved,
            "lastSkip": last_skip, "matches": matches, "members": members, "recruiting": recruiting,
            "closedReason": closed, "feedback": feedback}


def world_of(con, session) -> dict:
    return E.build_world(snapshot(con, session))


# --- Preferences ------------------------------------------------------------------------------
PREF_KEYS = {"role", "goal", "time", "meeting", "note", "traits"}
MAX_ROLES = 3


def set_prefs(con, session, persona, prefs: dict | None, skipped: bool):
    if prefs is not None:
        prefs = {k: v for k, v in prefs.items() if k in PREF_KEYS}
        role = prefs.get("role")
        if isinstance(role, list):  # candidates may pick up to MAX_ROLES roles; leaders recruit for one
            if persona in LEADER_TEAM:
                raise Problem(422, "bad_role", "A leader recruits for one role")
            role = list(dict.fromkeys(role))
            if len(role) > MAX_ROLES:
                raise Problem(422, "bad_role", f"Pick at most {MAX_ROLES} roles")
            prefs["role"] = role
        for r in role if isinstance(role, list) else [role] if role is not None else []:
            if not isinstance(r, str) or r not in E.ROLES:
                raise Problem(422, "bad_role", f"Unknown role {r!r}")
        if prefs.get("goal") is not None and prefs["goal"] not in E.GOALS:
            raise Problem(422, "bad_goal", f"Unknown goal {prefs['goal']!r}")
        if prefs.get("time") is not None and prefs["time"] not in E.TIMES:
            raise Problem(422, "bad_time", f"Unknown time {prefs['time']!r}")
    with tx(con):
        con.execute("UPDATE personas SET prefs = ?, skipped = ? WHERE session = ? AND persona = ?",
                    (json.dumps(prefs, ensure_ascii=False) if prefs is not None else None, int(skipped), session, persona))
        log_event(con, session, persona, "prefs", {"prefs": prefs, "skipped": skipped})


# --- Decisions --------------------------------------------------------------------------------
def _check_profile(persona, profile_id):
    if persona in LEADER_TEAM:
        if profile_id not in E.PEOPLE:
            raise Problem(404, "not_found", f"No candidate {profile_id!r}")
    elif profile_id not in E.TEAMS:
        raise Problem(404, "not_found", f"No team {profile_id!r}")


def _set_interest(con, session, persona, target, status):
    con.execute("INSERT INTO interests (session, side, target, status, updated_at) VALUES (?, ?, ?, ?, ?) "
                "ON CONFLICT (session, side, target) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at",
                (session, side_of(persona), target, status, now_ms()))
    con.execute("UPDATE personas SET last_skip = ? WHERE session = ? AND persona = ?",
                (target if status == "skipped" else None, session, persona))


def _available(world, persona, profile_id):
    team_id = LEADER_TEAM.get(persona)
    if team_id:
        team = world["teams"][team_id]
        if len(team["members"]) >= team["capacity"] or not team["recruiting"]:
            return "teamFull"
        if world["teamOf"].get(profile_id):
            return "candidateTaken"
        return None
    t = world["teams"][profile_id]
    if world["teamOf"].get(persona):
        return "youJoined"
    if not t["recruiting"] or len(t["members"]) >= t["capacity"]:
        return "full"
    return None


def _reciprocal(con, session, persona, profile_id):
    """Is the other side interested? Seeded likes are simulated; the two personas are real."""
    user_id, team_id = pair_of(persona, profile_id)
    if persona in LEADER_TEAM:
        if team_id in (E.PEOPLE[user_id].get("likesTeams") or []):
            return {"simulated": True}
        other_side = user_id
    else:
        if user_id in (E.TEAMS[team_id].get("likesUsers") or []):
            return {"simulated": True}
        other_side = team_id
    row = con.execute("SELECT status FROM interests WHERE session = ? AND side = ? AND target = ?",
                      (session, other_side, side_of(persona))).fetchone()
    return {"simulated": False} if row and row["status"] == "interested" else None


def decide(con, session, persona, profile_id, decision):
    _check_profile(persona, profile_id)
    if decision not in ("interested", "skipped"):
        raise Problem(422, "bad_decision", "decision must be 'interested' or 'skipped'")
    with tx(con):
        if decision == "skipped":
            _set_interest(con, session, persona, profile_id, "skipped")
            log_event(con, session, persona, "skip", {"target": profile_id})
            return {"result": "skipped"}

        # Demo scenario: Byte Brigade's last slot is taken a moment before you act.
        ts = con.execute("SELECT recruiting, closed_reason FROM team_state WHERE session = ? AND team_id = ?",
                         (session, profile_id)).fetchone() if persona not in LEADER_TEAM else None
        if ts and E.TEAMS[profile_id].get("fillsOnInterest") and ts["recruiting"] and not ts["closed_reason"]:
            con.execute("UPDATE team_state SET recruiting = 0, closed_reason = 'filled' WHERE session = ? AND team_id = ?",
                        (session, profile_id))
            _set_interest(con, session, persona, profile_id, "unavailable")
            log_event(con, session, persona, "interest_unavailable", {"target": profile_id, "reason": "filled"})
            return {"result": "unavailable", "reason": None}

        reason = _available(world_of(con, session), persona, profile_id)
        if reason:
            _set_interest(con, session, persona, profile_id, "unavailable")
            log_event(con, session, persona, "interest_unavailable", {"target": profile_id, "reason": reason})
            return {"result": "unavailable", "reason": reason}

        _set_interest(con, session, persona, profile_id, "interested")
        rec = _reciprocal(con, session, persona, profile_id)
        log_event(con, session, persona, "interest", {"target": profile_id, "mutual": bool(rec)})
        if not rec:
            return {"result": "pending"}
        user_id, team_id = pair_of(persona, profile_id)
        mid = match_id(user_id, team_id)
        t = now_ms()
        # UNIQUE (session, user_id, team_id): a second mutual click never makes a second match.
        cur = con.execute("INSERT OR IGNORE INTO matches (session, id, user_id, team_id, status, created_at) "
                          "VALUES (?, ?, ?, ?, 'matched', ?)", (session, mid, user_id, team_id, t))
        if cur.rowcount:
            con.execute("INSERT INTO match_log (session, match_id, t, text) VALUES (?, ?, ?, ?)",
                        (session, mid, t, "Mutual interest confirmed"))
        return {"result": "matched", "matchId": mid, "simulated": rec["simulated"]}


def undo(con, session, persona):
    with tx(con):
        row = con.execute("SELECT last_skip FROM personas WHERE session = ? AND persona = ?", (session, persona)).fetchone()
        target = row["last_skip"] if row else None
        if not target:
            return {"undone": None}
        con.execute("DELETE FROM interests WHERE session = ? AND side = ? AND target = ?", (session, side_of(persona), target))
        con.execute("UPDATE personas SET last_skip = NULL WHERE session = ? AND persona = ?", (session, persona))
        log_event(con, session, persona, "undo", {"target": target})
        return {"undone": target}


def withdraw(con, session, persona, profile_id):
    _check_profile(persona, profile_id)
    with tx(con):
        row = con.execute("SELECT status FROM interests WHERE session = ? AND side = ? AND target = ?",
                          (session, side_of(persona), profile_id)).fetchone()
        if not row or row["status"] != "interested":
            raise Problem(409, "not_interested", "There is no interest to withdraw")
        _set_interest(con, session, persona, profile_id, "withdrawn")
        log_event(con, session, persona, "withdraw", {"target": profile_id})


def toggle_saved(con, session, persona, profile_id):
    _check_profile(persona, profile_id)
    with tx(con):
        cur = con.execute("DELETE FROM saved WHERE session = ? AND persona = ? AND target = ?", (session, persona, profile_id))
        if not cur.rowcount:
            con.execute("INSERT INTO saved (session, persona, target, created_at) VALUES (?, ?, ?, ?)",
                        (session, persona, profile_id, now_ms()))
        log_event(con, session, persona, "save", {"target": profile_id, "saved": not cur.rowcount})
        return {"saved": not cur.rowcount}


def set_feedback(con, session, persona, profile_id, value):
    if value not in ("up", "down"):
        raise Problem(422, "bad_feedback", "value must be 'up' or 'down'")
    with tx(con):
        con.execute("INSERT INTO feedback (session, persona, target, value) VALUES (?, ?, ?, ?) "
                    "ON CONFLICT (session, persona, target) DO UPDATE SET value = excluded.value", (session, persona, profile_id, value))
        log_event(con, session, persona, "feedback", {"target": profile_id, "value": value})


# --- Matches ----------------------------------------------------------------------------------
def _match(con, session, persona, mid):
    r = con.execute("SELECT * FROM matches WHERE session = ? AND id = ?", (session, mid)).fetchone()
    if not r:
        raise Problem(404, "not_found", f"No match {mid!r}")
    if r["user_id"] != persona and r["team_id"] != LEADER_TEAM.get(persona):
        raise Problem(403, "not_participant", "You are not part of this match")
    return r


def _status(con, session, mid, status, text):
    con.execute("UPDATE matches SET status = ? WHERE session = ? AND id = ?", (status, session, mid))
    con.execute("INSERT INTO match_log (session, match_id, t, text) VALUES (?, ?, ?, ?)", (session, mid, now_ms(), text))


def update_match(con, session, persona, mid, status=None, log=None, checklist=None, share=None, requested=None):
    with tx(con):
        m = _match(con, session, persona, mid)
        if status is not None and status != m["status"]:
            if status not in TRANSITIONS.get(m["status"], set()):
                raise Problem(409, "bad_transition", f"Cannot go from {m['status']} to {status}")
            _status(con, session, mid, status, log or status)
        if checklist is not None:
            con.execute("UPDATE matches SET checklist = ? WHERE session = ? AND id = ?",
                        (json.dumps({k: bool(v) for k, v in checklist.items()}), session, mid))
        if share is not None:
            cur = json.loads(m["share"])
            cur.update({k: bool(v) for k, v in share.items() if k in ("user", "team")})
            con.execute("UPDATE matches SET share = ? WHERE session = ? AND id = ?", (json.dumps(cur), session, mid))
        if requested is not None:
            con.execute("UPDATE matches SET requested = ? WHERE session = ? AND id = ?", (int(bool(requested)), session, mid))
        log_event(con, session, persona, "match_update", {"match": mid, "status": status})


def join(con, session, persona, mid):
    """AD05 / BR08: re-check competition and a free slot inside one transaction, then add the member."""
    with tx(con):
        m = _match(con, session, persona, mid)
        if m["status"] != "invited":
            raise Problem(409, "not_invited", "Only an invited match can join")
        team = E.TEAMS[m["team_id"]]
        roster = [r["user_id"] for r in con.execute("SELECT user_id FROM members WHERE session = ? AND team_id = ? ORDER BY pos",
                                                    (session, m["team_id"]))]
        if len(roster) >= team["capacity"]:
            _status(con, session, mid, "expired", "Team became full before joining")
            log_event(con, session, persona, "join_failed", {"match": mid, "reason": "full"})
            return {"result": "expired", "reason": "full"}
        other = con.execute("SELECT team_id FROM members WHERE session = ? AND user_id = ?", (session, m["user_id"])).fetchall()
        if any(E.TEAMS[r["team_id"]]["competition"] == team["competition"] for r in other):
            _status(con, session, mid, "expired", "Already in a team for this competition")
            log_event(con, session, persona, "join_failed", {"match": mid, "reason": "already_in_team"})
            return {"result": "expired", "reason": "already_in_team"}

        con.execute("INSERT INTO members (session, team_id, user_id, pos) VALUES (?, ?, ?, ?)",
                    (session, m["team_id"], m["user_id"], len(roster)))
        full = len(roster) + 1 >= team["capacity"]
        _status(con, session, mid, "joined", f"Joined {team['name']}")
        name = E.PEOPLE[m["user_id"]]["name"]
        for o in con.execute("SELECT id, user_id, team_id FROM matches WHERE session = ? AND id != ? AND status IN (?, ?, ?)",
                             (session, mid, *LIVE)).fetchall():
            if full and o["team_id"] == m["team_id"]:
                _status(con, session, o["id"], "expired", f"{team['name']} is now full")
            elif o["user_id"] == m["user_id"]:
                _status(con, session, o["id"], "expired", f"{name} joined another team")
        if full:
            con.execute("UPDATE team_state SET recruiting = 0, closed_reason = 'full' WHERE session = ? AND team_id = ?",
                        (session, m["team_id"]))
        log_event(con, session, persona, "join", {"match": mid, "full": full})
        return {"result": "joined", "teamFull": full}


def set_ai_down(con, session, value: bool):
    with tx(con):
        con.execute("UPDATE sessions SET ai_down = ? WHERE id = ?", (int(bool(value)), session))
        log_event(con, session, None, "ai_outage", {"value": bool(value)})

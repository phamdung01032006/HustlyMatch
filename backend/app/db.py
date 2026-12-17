"""SQLite storage. Every row belongs to a demo session, so each browser gets its own sandbox
and visitors of a shared server do not see each other's clicks.

The schema follows the data model in the plan (p.64): interest (with direction), match,
team membership, preferences, bookmark, plus an event log.
"""
from __future__ import annotations

import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

from . import engine as E

DB_PATH = os.environ.get("HUSTLY_DB", str(Path(__file__).resolve().parent.parent / "hustly.db"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, ai_down INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS personas (
  session TEXT NOT NULL, persona TEXT NOT NULL, prefs TEXT, skipped INTEGER NOT NULL DEFAULT 0, last_skip TEXT,
  PRIMARY KEY (session, persona));
-- side = the user id (student side) or the team id (leader side); target = the other side.
CREATE TABLE IF NOT EXISTS interests (
  session TEXT NOT NULL, side TEXT NOT NULL, target TEXT NOT NULL, status TEXT NOT NULL, updated_at INTEGER NOT NULL,
  PRIMARY KEY (session, side, target),
  CHECK (status IN ('interested', 'skipped', 'withdrawn', 'unavailable')));
CREATE TABLE IF NOT EXISTS saved (
  session TEXT NOT NULL, persona TEXT NOT NULL, target TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (session, persona, target));
CREATE TABLE IF NOT EXISTS matches (
  session TEXT NOT NULL, id TEXT NOT NULL, user_id TEXT NOT NULL, team_id TEXT NOT NULL, status TEXT NOT NULL,
  created_at INTEGER NOT NULL, checklist TEXT NOT NULL DEFAULT '{}', share TEXT NOT NULL DEFAULT '{"user": false, "team": false}',
  requested INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (session, id), UNIQUE (session, user_id, team_id),
  CHECK (status IN ('matched', 'connecting', 'invited', 'joined', 'closed', 'expired')));
CREATE TABLE IF NOT EXISTS match_log (
  session TEXT NOT NULL, match_id TEXT NOT NULL, t INTEGER NOT NULL, text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS members (
  session TEXT NOT NULL, team_id TEXT NOT NULL, user_id TEXT NOT NULL, pos INTEGER NOT NULL,
  PRIMARY KEY (session, team_id, user_id));
CREATE TABLE IF NOT EXISTS team_state (
  session TEXT NOT NULL, team_id TEXT NOT NULL, recruiting INTEGER NOT NULL, closed_reason TEXT,
  PRIMARY KEY (session, team_id));
CREATE TABLE IF NOT EXISTS feedback (
  session TEXT NOT NULL, persona TEXT NOT NULL, target TEXT NOT NULL, value TEXT NOT NULL,
  PRIMARY KEY (session, persona, target));
CREATE TABLE IF NOT EXISTS events (
  session TEXT NOT NULL, t INTEGER NOT NULL, persona TEXT, type TEXT NOT NULL, payload TEXT);
"""

SESSION_TABLES = ["personas", "interests", "saved", "matches", "match_log", "members", "team_state", "feedback", "events"]


def now_ms() -> int:
    return int(time.time() * 1000)


def connect(path: str | None = None) -> sqlite3.Connection:
    con = sqlite3.connect(path or DB_PATH, isolation_level=None, check_same_thread=False)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    con.execute("PRAGMA busy_timeout = 5000")
    return con


def init(con: sqlite3.Connection) -> None:
    con.executescript(SCHEMA)


@contextmanager
def tx(con: sqlite3.Connection):
    """BEGIN IMMEDIATE takes the write lock up front, so two joins cannot both see a free slot."""
    con.execute("BEGIN IMMEDIATE")
    try:
        yield con
        con.execute("COMMIT")
    except BaseException:
        con.execute("ROLLBACK")
        raise


def ensure_session(con: sqlite3.Connection, session: str) -> None:
    if con.execute("SELECT 1 FROM sessions WHERE id = ?", (session,)).fetchone():
        return
    with tx(con):
        if con.execute("SELECT 1 FROM sessions WHERE id = ?", (session,)).fetchone():
            return
        seed_session(con, session)


def seed_session(con: sqlite3.Connection, session: str) -> None:
    """Fresh demo state: team rosters and recruiting flags from the seed data."""
    con.execute("INSERT INTO sessions (id, created_at) VALUES (?, ?)", (session, now_ms()))
    for t in E.TEAMS.values():
        con.executemany("INSERT INTO members (session, team_id, user_id, pos) VALUES (?, ?, ?, ?)",
                        [(session, t["id"], uid, i) for i, uid in enumerate(t["members"])])
        con.execute("INSERT INTO team_state (session, team_id, recruiting, closed_reason) VALUES (?, ?, ?, NULL)",
                    (session, t["id"], int(bool(t["recruiting"]))))
    for p in E.PERSONAS:
        con.execute("INSERT INTO personas (session, persona) VALUES (?, ?)", (session, p))


def reset_session(con: sqlite3.Connection, session: str) -> None:
    with tx(con):
        for table in SESSION_TABLES:
            con.execute(f"DELETE FROM {table} WHERE session = ?", (session,))  # noqa: S608 (fixed names)
        con.execute("DELETE FROM sessions WHERE id = ?", (session,))
        seed_session(con, session)

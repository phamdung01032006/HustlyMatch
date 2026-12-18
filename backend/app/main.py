"""Hustly Match API.

Headers on every /api call (except /api/health):
  X-Demo-Session  an id the browser makes once; each session has its own demo state
  X-User-Id       the persona acting (u-linh = student, u-quan = leader of The Next Wave)

Run: uvicorn app.main:app --reload   (from backend/)
"""
from __future__ import annotations

import os
import re
from typing import Literal

from fastapi import Depends, FastAPI, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import db, service as S
from . import engine as E

app = FastAPI(title="Hustly Match API", version="1.0.0")
origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])

_ready: set[str] = set()


def get_con():
    """One connection per request: SQLite transactions must not be shared across threads."""
    con = db.connect()
    try:
        if db.DB_PATH not in _ready:
            db.init(con)
            _ready.add(db.DB_PATH)
        yield con
    finally:
        con.close()


@app.exception_handler(S.Problem)
def problem_handler(_: Request, exc: S.Problem):
    return JSONResponse(status_code=exc.status, content={"error": exc.code, "message": exc.message})


SESSION_RX = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


class Ctx:
    def __init__(self, con, session, persona):
        self.con, self.session, self.persona = con, session, persona

    def state(self):
        return S.snapshot(self.con, self.session)

    def world(self):
        return E.build_world(self.state())


def ctx(x_demo_session: str = Header(...), x_user_id: str = Header("u-linh"), con=Depends(get_con)) -> Ctx:
    if not SESSION_RX.match(x_demo_session):
        raise S.Problem(400, "bad_session", "X-Demo-Session must be 8-64 letters, digits, - or _")
    if x_user_id not in E.PERSONAS:
        raise S.Problem(403, "unknown_user", f"Unknown user {x_user_id!r}")
    db.ensure_session(con, x_demo_session)
    return Ctx(con, x_demo_session, x_user_id)


# --- Read ---------------------------------------------------------------------------------------
@app.get("/")
def root():
    """This is the API, not the web app. The app is the separate static site (hustly-match)."""
    return {"service": "Hustly Match API", "status": "ok", "health": "/api/health", "docs": "/docs",
            "note": "Open the hustly-match static site for the web app; this service only serves /api/*."}


@app.get("/api/health")
def health():
    meta = E.SKILL_CAPS["_meta"]
    return {"ok": True, "engine": "formula + offline embeddings", "model": meta["model"], "skills": len(E.SKILL_CAPS["skills"])}


@app.get("/api/state")
def get_state(c: Ctx = Depends(ctx)):
    return c.state()


@app.get("/api/competitions")
def competitions():
    return E.COMPETITIONS


@app.get("/api/recommendations")
def recommendations(c: Ctx = Depends(ctx)):
    w = c.world()
    rec = E.recommend(c.persona, w)
    state = c.state()
    if state["prefsSkipped"].get(c.persona):
        for r in rec["ranked"]:
            r["limitedInfo"] = True
    return {**rec, "stats": E.normalisation_stats(c.persona, w), "weights": E.WEIGHTS}


@app.get("/api/score")
def score(user_id: str, team_id: str, perspective: Literal["user", "team"] = "user", c: Ctx = Depends(ctx)):
    w = c.world()
    if user_id not in w["people"] or team_id not in w["teams"]:
        raise S.Problem(404, "not_found", "Unknown user or team")
    return E.score_pair(user_id, team_id, w, perspective)


@app.get("/api/teams/{team_id}/gap")
def gap(team_id: str, add: str | None = None, c: Ctx = Depends(ctx)):
    w = c.world()
    if team_id not in w["teams"] or (add and add not in w["people"]):
        raise S.Problem(404, "not_found", "Unknown team or user")
    if w["teams"][team_id]["competition"] not in E.COMPETITIONS:
        raise S.Problem(404, "not_found", "Unknown competition")
    return E.team_gap(team_id, w, add)


class NoteIn(BaseModel):
    text: str = Field("", max_length=2000)


@app.post("/api/notes/parse")
def notes_parse(body: NoteIn):
    return E.parse_note(body.text)


# --- Write (each returns the new state so the client can re-sync) -----------------------------
class PrefsIn(BaseModel):
    prefs: dict | None = None
    skipped: bool = False


@app.put("/api/me/preferences")
def put_prefs(body: PrefsIn, c: Ctx = Depends(ctx)):
    S.set_prefs(c.con, c.session, c.persona, body.prefs, body.skipped)
    return {"state": c.state()}


class DecisionIn(BaseModel):
    profileId: str
    decision: Literal["interested", "skipped"]


@app.post("/api/decisions")
def post_decision(body: DecisionIn, c: Ctx = Depends(ctx)):
    out = S.decide(c.con, c.session, c.persona, body.profileId, body.decision)
    return {**out, "state": c.state()}


@app.post("/api/decisions/undo")
def post_undo(c: Ctx = Depends(ctx)):
    return {**S.undo(c.con, c.session, c.persona), "state": c.state()}


@app.post("/api/decisions/{profile_id}/withdraw")
def post_withdraw(profile_id: str, c: Ctx = Depends(ctx)):
    S.withdraw(c.con, c.session, c.persona, profile_id)
    return {"state": c.state()}


@app.post("/api/saved/{profile_id}")
def post_saved(profile_id: str, c: Ctx = Depends(ctx)):
    return {**S.toggle_saved(c.con, c.session, c.persona, profile_id), "state": c.state()}


class MatchPatch(BaseModel):
    status: Literal["connecting", "invited", "closed"] | None = None
    log: str | None = Field(None, max_length=300)
    checklist: dict[str, bool] | None = None
    share: dict[str, bool] | None = None
    requested: bool | None = None


@app.patch("/api/matches/{match_id}")
def patch_match(match_id: str, body: MatchPatch, c: Ctx = Depends(ctx)):
    S.update_match(c.con, c.session, c.persona, match_id, **body.model_dump())
    return {"state": c.state()}


@app.post("/api/matches/{match_id}/join")
def post_join(match_id: str, c: Ctx = Depends(ctx)):
    return {**S.join(c.con, c.session, c.persona, match_id), "state": c.state()}


class IceIn(BaseModel):
    tone: Literal["friendly", "direct"] = "friendly"


@app.post("/api/matches/{match_id}/icebreaker")
def post_icebreaker(match_id: str, body: IceIn, c: Ctx = Depends(ctx)):
    m = S._match(c.con, c.session, c.persona, match_id)
    w = c.world()
    perspective = "team" if c.persona in S.LEADER_TEAM else "user"
    result = E.score_pair(m["user_id"], m["team_id"], w, perspective)
    return E.icebreaker(result, w, perspective, body.tone)


class FeedbackIn(BaseModel):
    value: Literal["up", "down"]


@app.put("/api/feedback/{profile_id}")
def put_feedback(profile_id: str, body: FeedbackIn, c: Ctx = Depends(ctx)):
    S.set_feedback(c.con, c.session, c.persona, profile_id, body.value)
    return {"state": c.state()}


# --- Demo controls ----------------------------------------------------------------------------
@app.post("/api/demo/reset")
def demo_reset(c: Ctx = Depends(ctx)):
    db.reset_session(c.con, c.session)
    return {"state": c.state()}


class OutageIn(BaseModel):
    value: bool


@app.put("/api/demo/ai-outage")
def demo_outage(body: OutageIn, c: Ctx = Depends(ctx)):
    S.set_ai_down(c.con, c.session, body.value)
    return {"state": c.state()}

"""API and business-rule tests: the demo flows end to end on a throwaway database."""
import threading
import uuid

import pytest
from fastapi.testclient import TestClient

from app import db, main


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", str(tmp_path / "test.db"))
    with TestClient(main.app) as c:
        yield c


def H(persona="u-linh", session="session-test-1"):
    return {"X-Demo-Session": session, "X-User-Id": persona}


def interested(client, pid, persona="u-linh", **kw):
    r = client.post("/api/decisions", json={"profileId": pid, "decision": "interested"}, headers=H(persona, **kw))
    assert r.status_code == 200, r.text
    return r.json()


def test_root_explains_itself(client):
    assert client.get("/").json()["health"] == "/api/health"


def test_health(client):
    body = client.get("/api/health").json()
    assert body["ok"] and body["model"].startswith("Qwen/")


def test_headers_are_checked(client):
    assert client.get("/api/state").status_code == 422
    assert client.get("/api/state", headers=H(session="bad!")).status_code == 400
    assert client.get("/api/state", headers=H(persona="u-hacker")).status_code == 403


def test_fresh_state_has_frontend_shape(client):
    s = client.get("/api/state", headers=H()).json()
    assert set(s) == {"aiDown", "prefs", "prefsSkipped", "decisions", "saved", "lastSkip", "matches", "members",
                      "recruiting", "closedReason", "feedback"}
    assert s["matches"] == {} and s["members"] == {} and s["decisions"] == {"u-linh": {}, "u-quan": {}}


def test_recommendations_match_engine(client):
    body = client.get("/api/recommendations", headers=H()).json()
    order = [r["teamId"] for r in body["ranked"]]
    assert order.index("t-phoenix") < order.index("t-mekong")
    assert {x["id"] for x in body["excluded"]} >= {"t-pixel", "t-northstar"}
    leader = client.get("/api/recommendations", headers=H("u-quan")).json()
    assert leader["profileKey"] == "userId" and leader["ranked"][0]["userId"] in ("u-minhanh", "u-linh")


def test_sessions_are_isolated(client):
    interested(client, "t-phoenix", session="session-AAAAAA")
    other = client.get("/api/state", headers=H(session="session-BBBBBB")).json()
    assert other["matches"] == {}


def test_simulated_mutual_interest_makes_one_match(client):
    out = interested(client, "t-phoenix")
    assert out["result"] == "matched" and out["simulated"] is True
    again = interested(client, "t-phoenix")
    assert again["result"] == "matched"
    assert list(again["state"]["matches"]) == ["u-linh__t-phoenix"]


def test_pending_then_real_mutual_between_personas(client):
    assert interested(client, "t-nextwave")["result"] == "pending"
    out = interested(client, "u-linh", persona="u-quan")
    assert out["result"] == "matched" and out["simulated"] is False and out["matchId"] == "u-linh__t-nextwave"


def test_byte_brigade_fills_on_interest(client):
    out = interested(client, "t-byte")
    assert out["result"] == "unavailable"
    s = out["state"]
    assert s["recruiting"]["t-byte"] is False and s["closedReason"]["t-byte"] == "filled"
    assert s["decisions"]["u-linh"]["t-byte"] == "unavailable"
    ids = [r["teamId"] for r in client.get("/api/recommendations", headers=H()).json()["ranked"]]
    assert "t-byte" not in ids


def test_full_team_is_unavailable(client):
    assert interested(client, "t-northstar")["result"] == "unavailable"


def test_skip_and_undo(client):
    r = client.post("/api/decisions", json={"profileId": "t-orbit", "decision": "skipped"}, headers=H()).json()
    assert r["state"]["lastSkip"]["u-linh"] == "t-orbit"
    u = client.post("/api/decisions/undo", headers=H()).json()
    assert u["undone"] == "t-orbit" and "t-orbit" not in u["state"]["decisions"]["u-linh"]
    assert client.post("/api/decisions/undo", headers=H()).json()["undone"] is None


def test_withdraw(client):
    interested(client, "t-orbit")
    s = client.post("/api/decisions/t-orbit/withdraw", headers=H()).json()["state"]
    assert s["decisions"]["u-linh"]["t-orbit"] == "withdrawn"
    assert client.post("/api/decisions/t-mekong/withdraw", headers=H()).status_code == 409


def test_saved_toggle(client):
    assert client.post("/api/saved/t-lotus", headers=H()).json()["saved"] is True
    s = client.post("/api/saved/t-lotus", headers=H()).json()
    assert s["saved"] is False and s["state"]["saved"]["u-linh"] == []
    assert client.post("/api/saved/t-nope", headers=H()).status_code == 404


def test_preferences_change_the_score(client):
    before = client.get("/api/score", params={"user_id": "u-linh", "team_id": "t-phoenix"}, headers=H()).json()["score"]
    prefs = {"role": "marketing", "goal": "learn", "time": "2-5", "note": ""}
    s = client.put("/api/me/preferences", json={"prefs": prefs, "skipped": False}, headers=H()).json()["state"]
    assert s["prefs"]["u-linh"]["role"] == "marketing"
    after = client.get("/api/score", params={"user_id": "u-linh", "team_id": "t-phoenix"}, headers=H()).json()["score"]
    assert after != before
    bad = client.put("/api/me/preferences", json={"prefs": {"role": "wizard"}}, headers=H())
    assert bad.status_code == 422


def test_match_flow_to_joined(client):
    mid = interested(client, "t-phoenix")["matchId"]
    p = lambda body, persona="u-linh": client.patch(f"/api/matches/{mid}", json=body, headers=H(persona))  # noqa: E731
    assert p({"status": "connecting", "log": "Conversation started"}).status_code == 200
    assert p({"checklist": {"goals": True}, "share": {"user": True}}).status_code == 200
    assert p({"status": "matched"}).status_code == 422  # not a status a client may set
    assert client.post(f"/api/matches/{mid}/join", headers=H()).status_code == 409  # not invited yet
    assert p({"status": "invited"}).status_code == 200
    assert p({"status": "connecting"}).status_code == 409  # no going back
    assert p({}, persona="u-quan").status_code == 403  # Quân is not part of this match
    out = client.post(f"/api/matches/{mid}/join", headers=H()).json()
    assert out["result"] == "joined"
    s = out["state"]
    m = s["matches"][mid]
    assert m["status"] == "joined" and m["checklist"] == {"goals": True} and m["share"]["user"] is True
    assert s["members"]["t-phoenix"] == ["u-thutrang", "u-thanhhang", "u-linh"]
    # Linh is now in a team: no more recommendations, other teams unavailable (BR04)
    rec = client.get("/api/recommendations", headers=H()).json()
    assert rec["ranked"] == [] and rec["blockedBy"] == "t-phoenix"
    assert interested(client, "t-orbit")["reason"] == "youJoined"


def test_joining_expires_the_students_other_matches(client):
    a = interested(client, "t-phoenix")["matchId"]
    b = interested(client, "t-signal")["matchId"]
    for mid in (a, b):
        client.patch(f"/api/matches/{mid}", json={"status": "invited"}, headers=H())
    client.post(f"/api/matches/{a}/join", headers=H())
    s = client.get("/api/state", headers=H()).json()
    assert s["matches"][b]["status"] == "expired"
    assert client.post(f"/api/matches/{b}/join", headers=H()).status_code == 409


def test_last_slot_closes_team_and_expires_other_candidates(client):
    # Next Wave is 3/4: Quân matches Minh Anh (simulated) and Linh (real), both invited.
    m1 = interested(client, "u-minhanh", persona="u-quan")["matchId"]
    interested(client, "t-nextwave")
    m2 = interested(client, "u-linh", persona="u-quan")["matchId"]
    for mid in (m1, m2):
        client.patch(f"/api/matches/{mid}", json={"status": "invited"}, headers=H("u-quan"))
    out = client.post(f"/api/matches/{m1}/join", headers=H("u-quan")).json()
    assert out["result"] == "joined" and out["teamFull"] is True
    s = out["state"]
    assert s["matches"][m2]["status"] == "expired"
    assert s["recruiting"]["t-nextwave"] is False and s["closedReason"]["t-nextwave"] == "full"


def test_concurrent_joins_never_overfill(client):
    """BR08: two last-slot joins at once; exactly one wins."""
    m1 = interested(client, "u-minhanh", persona="u-quan")["matchId"]
    interested(client, "t-nextwave")
    m2 = interested(client, "u-linh", persona="u-quan")["matchId"]
    for mid in (m1, m2):
        client.patch(f"/api/matches/{mid}", json={"status": "invited"}, headers=H("u-quan"))
    # Both are "invited"; race the two joins on separate connections, as two requests would.
    from app import service as S
    results = []

    def go(mid):
        con = db.connect()
        try:
            results.append(S.join(con, "session-test-1", "u-quan", mid)["result"])
        except S.Problem as e:
            results.append(e.code)
        finally:
            con.close()
    ts = [threading.Thread(target=go, args=(m,)) for m in (m1, m2)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    roster = client.get("/api/state", headers=H()).json()["members"]["t-nextwave"]
    assert len(roster) == 4 and results.count("joined") == 1


def test_icebreaker_feedback_outage_reset(client):
    mid = interested(client, "t-phoenix")["matchId"]
    ice = client.post(f"/api/matches/{mid}/icebreaker", json={"tone": "direct"}, headers=H()).json()
    assert ice["text"].startswith("Hi Team Phoenix") and "I want to aim for a prize" in ice["text"] and ice["grounded"]
    assert client.put("/api/feedback/t-phoenix", json={"value": "up"}, headers=H()).json()["state"]["feedback"] == {"u-linh:t-phoenix": "up"}
    s = client.put("/api/demo/ai-outage", json={"value": True}, headers=H()).json()["state"]
    assert s["aiDown"] is True
    assert all(r["fallback"] for r in client.get("/api/recommendations", headers=H()).json()["ranked"])
    s = client.post("/api/demo/reset", headers=H()).json()["state"]
    assert s["matches"] == {} and s["aiDown"] is False and s["feedback"] == {}


def test_parse_note_and_gap(client):
    out = client.post("/api/notes/parse", json={"text": "Lần đầu đi thi, muốn học hỏi kinh nghiệm, 3-5h"}).json()
    assert out["goal"] == "learn" and out["time"] == "2-5"
    gap = client.get("/api/teams/t-nextwave/gap", params={"add": "u-linh"}, headers=H()).json()
    assert any(r["cap"] == "data" and r["status"] == "covered" for r in gap["rows"])


def test_state_matches_local_reducer_shape_after_join(client):
    """The snapshot is what the frontend's local reducer would hold: only overrides of the seed."""
    s = client.get("/api/state", headers=H(session=uuid.uuid4().hex)).json()
    assert s["recruiting"] == {} and s["closedReason"] == {}


def test_candidate_can_pick_several_roles(client):
    prefs = {"role": ["marketing", "data-analyst", "marketing"], "goal": "learn", "time": "2-5", "note": ""}
    s = client.put("/api/me/preferences", json={"prefs": prefs, "skipped": False}, headers=H()).json()["state"]
    assert s["prefs"]["u-linh"]["role"] == ["marketing", "data-analyst"]  # duplicates dropped, order kept
    too_many = {"role": ["marketing", "data-analyst", "designer", "finance"]}
    assert client.put("/api/me/preferences", json={"prefs": too_many}, headers=H()).status_code == 422
    assert client.put("/api/me/preferences", json={"prefs": {"role": ["wizard"]}}, headers=H()).status_code == 422
    assert client.put("/api/me/preferences", json={"prefs": {"role": ["designer"]}}, headers=H("u-quan")).status_code == 422

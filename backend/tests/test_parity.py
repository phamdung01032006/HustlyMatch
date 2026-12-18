"""JS engine (src/engine/matching.js) and Python engine (app/engine.py) must agree exactly.

The fixture comes from `node scripts/dump_engine.mjs`; regenerate it after changing either engine.
"""
import json
import math
from pathlib import Path

import pytest

from app import engine as E

FIXTURE = json.loads((Path(__file__).parent / "fixtures/js_engine.json").read_text(encoding="utf-8"))


def same(a, b, path="$"):
    """Deep equality; numbers may differ by float noise only."""
    if isinstance(a, bool) or isinstance(b, bool):
        assert a == b, f"{path}: {a!r} != {b!r}"
    elif isinstance(a, (int, float)) and isinstance(b, (int, float)):
        assert math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-12), f"{path}: {a!r} != {b!r}"
    elif isinstance(a, dict) and isinstance(b, dict):
        assert set(a) == set(b), f"{path}: keys {sorted(set(a) ^ set(b))}"
        for k in a:
            same(a[k], b[k], f"{path}.{k}")
    elif isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        assert len(a) == len(b), f"{path}: len {len(a)} != {len(b)}"
        for i, (x, y) in enumerate(zip(a, b)):
            same(x, y, f"{path}[{i}]")
    else:
        assert a == b, f"{path}: {a!r} != {b!r}"


def slim_pair(r):
    return r and {k: r.get(k) for k in ("userId", "teamId", "score", "level", "fit")}


def slim_rec(r):
    out = {"ranked": [slim_pair(x) for x in r["ranked"]]}
    out.update({k: r[k] for k in ("excluded", "pool", "blockedBy", "profileKey") if k in r})
    return out


@pytest.mark.parametrize("name", list(FIXTURE["scenarios"]))
def test_scenario(name):
    sc = FIXTURE["scenarios"][name]
    w = E.build_world(sc["state"])
    slim = sc.get("slim")
    sr = slim_rec if slim else (lambda r: r)
    for p, expected in sc["recommend"].items():
        same(sr(E.recommend(p, w)), expected, f"{name}.recommend.{p}")
        same(E.normalisation_stats(p, w), sc["stats"][p], f"{name}.stats.{p}")
    for key, expected in sc["gaps"].items():
        tid, _, add = key.partition("+")
        same(E.team_gap(tid, w, add or None), expected, f"{name}.gap.{key}")
    skipped = bool(sc["state"].get("prefsSkipped"))
    for table, fn in (("pairs", lambda r: r), ("pairsSlim", slim_pair)):
        for key, expected in sc[table].items():
            uid, tid, persp = key.split("|")
            same(fn(E.score_pair(uid, tid, w, persp, {"prefsSkipped": skipped})), expected, f"{name}.pair.{key}")
    for key, expected in sc["ice"].items():
        uid, tid, persp, tone = key.split("|")
        same(E.icebreaker(E.score_pair(uid, tid, w, persp), w, persp, tone), expected, f"{name}.ice.{key}")


def test_skill_pairs():
    for skill, (sem, rules) in FIXTURE["skills"].items():
        same(E.skill_pairs(skill, True), sem, f"skill[{skill}].semantic")
        same(E.skill_pairs(skill, False), rules, f"skill[{skill}].rules")


def test_parse_note():
    for text, expected in FIXTURE["notes"].items():
        same(E.parse_note(text), expected, f"note[{text}]")

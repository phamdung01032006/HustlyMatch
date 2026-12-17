"""Build backend/app/data/skill_caps.json: free-text skill -> {capability: weight}.

Offline only (docs/MATCHING.md §3.1, docs/EMBEDDING_MODEL.md §7). Uses the anchors and the
labelled skill list from scripts/eval_embedding.py so what we ship is what we tested.

  python -X utf8 scripts/build_skill_caps.py            # embed + calibrate + write
  python -X utf8 scripts/build_skill_caps.py --report   # also print the calibration table

Needs: torch, sentence-transformers (see docs/EMBEDDING_MODEL.md §6.5). Run
`node scripts/export_seed.mjs` first so seed.json has the current vocabulary.
"""
import ast, json, sys, unicodedata
from datetime import date
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
MODEL = "Qwen/Qwen3-Embedding-0.6B"
REVISION = "97b0c614be4d77ee51c0cef4e5f07c00f9eb65b3"
PREFIX = "Instruct: Retrieve semantically similar text\nQuery: "
KEEP_MIN = 0.15  # drop weights below this to keep the file small

# Human-reviewed corrections for clear model errors. Kept short, each with a reason, and
# listed in the output's _meta so the model's own quality is still visible.
OVERRIDES = {
    "React": ({"tech": 1.0}, "model mapped it to finance (0.85): a JavaScript UI library"),
    "Prototyping": ({"design": 0.9, "product": 0.5}, "model gave only tech 0.16: building clickable design prototypes"),
    "Excel modeling": ({"finance": 0.8, "data": 0.3}, "model read it as data analysis (0.96); on finance profiles it means financial models in Excel"),
}


def literals_from(path, names):
    """Read literal assignments (dicts/lists/sets) from a script without running it."""
    out = {}
    for node in ast.parse(path.read_text(encoding="utf-8")).body:
        if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name) and node.targets[0].id in names:
            out[node.targets[0].id] = ast.literal_eval(node.value)
    return out


def fold(s):
    """Lower-case and strip Vietnamese diacritics (đ → d). Must match engine fold()."""
    s = unicodedata.normalize("NFD", s.lower().replace("đ", "d"))
    return "".join(ch for ch in s if unicodedata.category(ch) != "Mn").strip()


def main():
    ev = literals_from(ROOT / "scripts/eval_embedding.py", {"ANCHORS", "CASES", "NEGATIVE"})
    seed = json.loads((ROOT / "backend/app/data/seed.json").read_text(encoding="utf-8"))
    caps = list(seed["CAPS"])
    assert set(caps) == set(ev["ANCHORS"]), "anchor set must match CAPS"

    literal = {fold(k) for k in seed["LITERAL_TAGS"]}
    soft = {fold(k) for k in seed["SOFT_SKILLS"]}
    # Unaccented test spellings ("phan tich du lieu") are test inputs for the runtime
    # fold + nearest-spelling step, not vocabulary, so they are left out.
    unaccented = lambda x: x == x.lower() and x.isascii() and " " in x
    vocab = []
    for s in [*(sk for p in seed["PEOPLE"].values() for sk in p.get("skills", [])),
              *(t for team in seed["TEAMS"].values() for t in team.get("lookingFor", [])),
              *(c for c, _ in ev["CASES"] if not unaccented(c))]:
        if fold(s) not in literal and fold(s) not in soft and s not in vocab:
            vocab.append(s)

    from sentence_transformers import SentenceTransformer
    model = SentenceTransformer(MODEL, revision=REVISION, device="cpu")
    enc = lambda xs: model.encode([PREFIX + x for x in xs], normalize_embeddings=True, batch_size=16)
    A = enc([ev["ANCHORS"][c] for c in caps])
    S = enc(vocab) @ A.T  # cosine, vocab × caps
    if "--dump" in sys.argv:
        soft = list(seed["SOFT_SKILLS"])
        np.savez(sys.argv[sys.argv.index("--dump") + 1], S=S, vocab=np.array(vocab), caps=np.array(caps),
                 soft=np.array(soft), Ssoft=enc(soft) @ A.T, cases=np.array(json.dumps(
                     [[c, sorted(e)] for c, e in ev["CASES"]], ensure_ascii=False)))
        return

    # Qwen3 cosines sit in a narrow band (≈0.67–0.85) and short tool names ("SQL") score lower
    # against every anchor than long phrases do. So each capability is compared with the
    # skill's own row: z = (cos − row mean) / row std. Calibration on the labelled skills:
    #   τ_low  = 95th percentile of z for wrong capabilities  → wrong caps get ~0
    #   τ_high = median z of the correct capability          → a typical correct cap gets 1
    Z = (S - S.mean(1, keepdims=True)) / S.std(1, keepdims=True)
    lab = {s: exp for s, exp in ev["CASES"] if s in vocab}
    pos = np.array([max(Z[vocab.index(s)][caps.index(c)] for c in exp) for s, exp in lab.items()])
    neg = np.array([Z[vocab.index(s)][i] for s, exp in lab.items() for i, c in enumerate(caps) if c not in exp])
    tau_low = float(np.quantile(neg, 0.95))
    tau_high = float(np.median(pos))
    W = np.clip((Z - tau_low) / (tau_high - tau_low), 0, 1)

    skills = {}
    for i, s in enumerate(vocab):
        row = {caps[j]: round(float(W[i, j]), 3) for j in np.argsort(-W[i]) if W[i, j] >= KEEP_MIN}
        skills[s] = row
    hit = sum(1 for s, exp in lab.items() if s in skills and any(skills[s].get(c, 0) >= 0.6 for c in exp))
    for s, (row, _) in OVERRIDES.items():
        skills[s] = dict(row)
    out = {
        "_meta": {
            "model": MODEL, "revision": REVISION, "prefix": PREFIX, "anchors": ev["ANCHORS"],
            "tau_low": round(tau_low, 4), "tau_high": round(tau_high, 4), "keep_min": KEEP_MIN,
            "generated": date.today().isoformat(),
            "overrides": {s: {"weights": row, "reason": why} for s, (row, why) in OVERRIDES.items()},
            "scale": "z-score of cosine within each skill's row",
            "calibration": {"labelled": len(pos), "correct_cap_weight_ge_0.6_before_overrides": hit,
                            "wrong_caps_weight_ge_0.6": int(np.sum(np.clip((neg - tau_low) / (tau_high - tau_low), 0, 1) >= 0.6)),
                            "wrong_caps": len(neg)},
        },
        "skills": skills,
    }
    path = ROOT / "backend/app/data/skill_caps.json"
    path.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {path}: {len(skills)} skills · τ_low={tau_low:.3f} τ_high={tau_high:.3f} · "
          f"{hit}/{len(pos)} labelled skills reach weight ≥ 0.6 on an expected capability")
    if "--report" in sys.argv:
        for s in vocab:
            print(f"  {s:32} {skills[s]}")


if __name__ == "__main__":
    main()

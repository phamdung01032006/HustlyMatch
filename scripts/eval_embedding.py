"""Model-selection tests from docs/EMBEDDING_MODEL.md §6.
Usage: python -X utf8 scripts/eval_embedding.py <model_id> [query_prefix] [document_prefix]
Needs: pip install torch sentence-transformers psutil (CPU is enough). Prints one JSON line."""
import sys, time, json, os
import numpy as np

t0 = time.time()
from sentence_transformers import SentenceTransformer

MODEL = sys.argv[1]
QP = sys.argv[2] if len(sys.argv) > 2 else ""          # prefix for skills, notes, pairs (the "query" side)
DP = sys.argv[3] if len(sys.argv) > 3 else QP          # prefix for anchors and prototypes (the "document" side)
QP, DP = QP.replace("\\n", "\n"), DP.replace("\\n", "\n")

# Anchors avoid the literal test strings so the test measures meaning, not word overlap.
ANCHORS = {
    "strategy": "business strategy, competitive positioning and planning how a company makes money; chiến lược kinh doanh và định hướng doanh nghiệp",
    "marketing": "marketing and advertising campaigns, reaching customers and growing a brand; tiếp thị, truyền thông và quảng bá thương hiệu",
    "research": "market research: studying customers and markets through questionnaires and interviews; nghiên cứu thị trường và hành vi khách hàng",
    "data": "data analytics and statistics: working with datasets, querying databases and building charts; phân tích số liệu và thống kê",
    "finance": "finance and accounting: budgets, revenue forecasts and investment valuation; tài chính, kế toán, dự báo doanh thu",
    "pitch": "presenting an idea convincingly on stage to judges and investors; trình bày ý tưởng thuyết phục trước ban giám khảo",
    "tech": "software engineering: programming, building websites, apps and backend systems; kỹ thuật phần mềm, phát triển ứng dụng",
    "design": "user interface and user experience design: visual layouts, wireframes and usability; thiết kế trải nghiệm người dùng và đồ họa",
    "product": "product management: running sprints, prioritising a backlog and coordinating the team; quản lý sản phẩm và tiến độ dự án",
    "content": "content creation: writing posts and scripts, producing videos; sáng tạo nội dung, viết bài và làm video",
}
CASES = [
    ("SPSS", {"data", "research"}), ("SQL", {"data"}), ("Power BI", {"data"}), ("Python", {"data", "tech"}),
    ("Machine learning", {"data", "tech"}), ("Phân tích dữ liệu", {"data"}), ("phan tich du lieu", {"data"}),
    ("Survey design", {"research"}), ("Thiết kế khảo sát", {"research"}), ("User interviews", {"research", "design"}),
    ("Figma", {"design"}), ("Thiết kế UI/UX", {"design"}), ("Prototyping", {"design", "product"}),
    ("React", {"tech"}), ("Node.js", {"tech"}), ("Lập trình web", {"tech"}),
    ("Copywriting", {"content", "marketing"}), ("Video editing", {"content"}), ("Social media ads", {"marketing"}),
    ("Chạy quảng cáo Facebook", {"marketing"}), ("Pitch decks", {"pitch"}), ("Thuyết trình", {"pitch"}),
    ("Business model canvas", {"strategy"}), ("Financial modeling", {"finance"}), ("Mô hình tài chính", {"finance"}),
    ("Agile / Scrum", {"product"}),
    # extended set
    ("Excel", {"data", "finance"}), ("Tableau", {"data"}), ("Thống kê", {"data"}), ("R programming", {"data"}),
    ("Nghiên cứu thị trường", {"research"}), ("Focus group", {"research"}), ("Customer insight", {"research", "marketing"}),
    ("UX research", {"research", "design"}), ("Adobe Illustrator", {"design"}), ("Canva", {"design", "content"}),
    ("Thiết kế đồ họa", {"design"}), ("Flutter", {"tech"}), ("Java", {"tech"}), ("Backend", {"tech"}),
    ("SEO", {"marketing"}), ("Digital marketing", {"marketing"}), ("Xây dựng thương hiệu", {"marketing"}),
    ("Viết content", {"content"}), ("TikTok", {"content", "marketing"}), ("Public speaking", {"pitch"}),
    ("Kỹ năng trình bày", {"pitch"}), ("Lập kế hoạch kinh doanh", {"strategy"}), ("SWOT analysis", {"strategy"}),
    ("Kế toán", {"finance"}), ("Định giá doanh nghiệp", {"finance"}), ("Quản lý dự án", {"product"}),
    ("Jira", {"product"}), ("Product roadmap", {"product"}),
    ("thiet ke do hoa", {"design"}), ("lap trinh", {"tech"}), ("tai chinh", {"finance"}),
]
NEGATIVE = ["Teamwork", "Làm việc nhóm", "Chăm chỉ", "Communication", "Leadership",
            "Chịu được áp lực", "Problem solving", "Tư duy phản biện", "Time management"]
PAIRS = [
    ("data analysis", "phân tích dữ liệu", "thiết kế đồ họa"),
    ("market research", "nghiên cứu thị trường", "lập trình backend"),
    ("UI design", "thiết kế giao diện", "mô hình tài chính"),
    ("phân tích dữ liệu", "phan tich du lieu", "phan tich tai chinh"),
]
GOALS = {
    "prize": "competing to win an award and finish at the top; quyết tâm đạt thứ hạng cao",
    "learn": "gaining experience and developing new skills as a beginner; muốn được trau dồi và phát triển bản thân",
    "product": "turning the idea into a working product or startup that lasts; biến ý tưởng thành sản phẩm khởi nghiệp thực tế",
}
ROLES = {
    "data-analyst": "analysing numbers and datasets; phụ trách phân tích số liệu",
    "developer": "writing software and building the app; phụ trách lập trình phần mềm",
    "designer": "designing the interface and visuals; phụ trách thiết kế giao diện",
    "researcher": "researching the market and customers; phụ trách nghiên cứu thị trường",
    "marketing": "promoting the brand and running campaigns; phụ trách tiếp thị",
    "finance": "handling budgets and financial plans; phụ trách tài chính",
    "pitch": "presenting to judges on stage; phụ trách trình bày trước giám khảo",
}
NOTES = [
    ("Mình muốn tìm đội nghiêm túc để giành giải", "prize", None),
    ("Lần đầu đi thi, muốn học hỏi kinh nghiệm", "learn", None),
    ("Team mình muốn làm sản phẩm thật, chạy tiếp sau cuộc thi", "product", None),
    ("I want to grow my data skills in a supportive team", "learn", "data-analyst"),
    ("Mình code được React và Node", None, "developer"),
    ("Mình lo phần thuyết trình và slide", None, "pitch"),
]

model = SentenceTransformer(MODEL, device="cpu", trust_remote_code=os.environ.get("TRC") == "1")
load_s = time.time() - t0
enc = lambda xs: model.encode([QP + x for x in xs], normalize_embeddings=True)
encd = lambda xs: model.encode([DP + x for x in xs], normalize_embeddings=True)
caps = list(ANCHORS)
A = encd([ANCHORS[c] for c in caps])

top1 = top2 = 0
pos_best, misses = [], []
for skill, exp in CASES:
    s = enc([skill])[0] @ A.T
    order = [caps[i] for i in np.argsort(-s)]
    top1 += order[0] in exp
    top2 += bool(set(order[:2]) & exp)
    pos_best.append(float(max(s[caps.index(c)] for c in exp)))
    if order[0] not in exp:
        misses.append(f"{skill}->{order[0]}")
neg_max = {n: float((enc([n])[0] @ A.T).max()) for n in NEGATIVE}
# Separability: can one threshold keep every correct skill above and every soft skill below?
sep = float(np.mean([p > n for p in pos_best for n in neg_max.values()]))  # AUC: correct skill vs soft skill

margins = []
for a, same, diff in PAIRS:
    e = enc([a, same, diff])
    margins.append(float(e[0] @ e[1] - e[0] @ e[2]))

G, R = encd(list(GOALS.values())), encd(list(ROLES.values()))
note_ok = note_n = 0
t1 = time.time()
for text, g, r in NOTES:
    e = enc([text])[0]
    if g: note_n += 1; note_ok += list(GOALS)[int(np.argmax(G @ e))] == g
    if r: note_n += 1; note_ok += list(ROLES)[int(np.argmax(R @ e))] == r
note_ms = (time.time() - t1) / len(NOTES) * 1000

rss = None
try:
    import psutil; rss = psutil.Process(os.getpid()).memory_info().rss / 2**20
except ImportError:
    pass

print(json.dumps({
    "model": MODEL, "params_M": round(sum(p.numel() for p in model.parameters()) / 1e6, 1),
    "top1": f"{top1}/{len(CASES)}", "top2": f"{top2}/{len(CASES)}", "misses": misses,
    "soft_skill_max_cos": round(max(neg_max.values()), 3), "pos_best_min": round(min(pos_best), 3),
    "auc_skill_vs_soft": round(sep, 2), "bilingual_margins": [round(m, 3) for m in margins],
    "notes": f"{note_ok}/{note_n}", "note_ms": round(note_ms, 1), "load_s": round(load_s, 1),
    "rss_MB": round(rss) if rss else None,
}, ensure_ascii=False))

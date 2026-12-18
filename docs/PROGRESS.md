# Tiến độ Hustly Match

File này ghi lại việc gì đã xong, đang làm, còn lại, và các quyết định đã chốt. Cập nhật sau mỗi phần.
Nhánh làm việc: `feature/backend`.

## Quyết định đã chốt

| Chủ đề | Quyết định |
|---|---|
| Thuật toán | Unsupervised: công thức có trọng số, điểm hai chiều (trung bình điều hoà), embedding cho kỹ năng. Xem `docs/MATCHING.md` |
| Model embedding | `Qwen/Qwen3-Embedding-0.6B`, **chỉ chạy offline** để sinh `skill_caps.json`. Xem `docs/EMBEDDING_MODEL.md` |
| Backend | Python FastAPI + SQLite. Không nạp model lúc chạy |
| Nguồn dữ liệu | `src/data/mock.js` là nguồn duy nhất. `scripts/export_seed.mjs` xuất ra `backend/app/data/seed.json` |
| Engine | Hai bản cùng thuật toán: JS (`src/engine/matching.js`) cho chế độ offline trong trình duyệt, Python (`backend/app/engine.py`) cho API. Có test so sánh để đảm bảo hai bên cho kết quả giống hệt |
| Frontend | Hai chế độ. Có `VITE_API_URL` thì gọi backend. Không có thì chạy engine trong trình duyệt và lưu `localStorage` như cũ |
| Deploy tạm | GitHub Pages chỉ chạy trang tĩnh, nên bản trên github.io dùng chế độ trình duyệt. Backend cần host riêng (Render…) |

## Việc cần làm

| # | Phần | Trạng thái |
|---|---|---|
| 0 | Nhánh `feature/backend`, `.gitignore`, bỏ `node_modules/` và `dist/` khỏi git | ✅ Xong |
| 1 | `scripts/export_seed.mjs` → `backend/app/data/seed.json` | ✅ Xong |
| 2 | `mock.js`: thay `SKILL_GRAPH` viết tay bằng `LITERAL_TAGS` (tag cố định của Hustlyspace) và `SOFT_SKILLS` (danh sách loại trừ) | ✅ Xong |
| 3 | `scripts/build_skill_caps.py`: Qwen3 → `skill_caps.json`, tự chỉnh `τ_low`/`τ_high` | ✅ Xong |
| 4 | Engine JS theo thuật toán mới | ✅ Xong |
| 5 | Engine Python (port) và test so sánh JS ↔ Python | ✅ Xong |
| 6 | Test thuật toán: bộ test vàng, test tính chất (`MATCHING.md` §6) | ✅ Xong |
| 7 | Database SQLite, business logic (mutual match, vào đội, chuyển trạng thái) | ✅ Xong |
| 8 | API FastAPI và test API | ✅ Xong |
| 9 | Frontend: chế độ gọi API (`VITE_API_URL`) | ✅ Xong |
| 10 | Build, chạy thử toàn bộ | ✅ Xong (chưa bấm thử bằng mắt trên trình duyệt) |
| 11 | Deploy GitHub Pages (nhánh `gh-pages`) | 🟡 Nhánh `gh-pages` là bản build cũ (trước dữ liệu mới và đăng nhập), chủ repo chưa bật Pages |
| 12 | Deploy đầy đủ lên Render (API + frontend chế độ server) bằng `render.yaml` | ✅ Xong: https://hustly-match.onrender.com (tự deploy lại khi đẩy lên `main`) |
| 13 | Dữ liệu demo lớn: 100 ứng viên, 100 đội (`scripts/gen_mock.mjs`). Xem `DATA.md` | ✅ Xong |
| 14 | Đăng nhập, đăng ký giả lập và màn Home theo `LOGIN_FLOW_PLAN.md`. Xem `LOGIN.md` | ✅ Xong (chưa bấm thử trên trình duyệt) |
| 15 | Bấm thử toàn bộ trên trình duyệt (máy tính và điện thoại) | ⏳ Cần người làm |

Tổng số test backend: 869 (engine, so sánh JS ↔ Python, API), chạy khoảng 25 giây.

## Nhật ký

- **18/12** — Tạo nhánh `feature/backend`. Thêm `.gitignore` và bỏ `node_modules/`, `dist/`, `dist-single/` khỏi git (file trên máy vẫn còn).
- **18/12** — `mock.js` bỏ `SKILL_GRAPH`. Tag cố định của Hustlyspace giữ trọng số viết tay (ví dụ tag "Research" chỉ 0.4 vì quá chung chung), kỹ năng tự do sẽ lấy từ `skill_caps.json`.
- **18/12** — Xuất `seed.json` (32 người, 10 đội).
- **18/12** — `skill_caps.json`: lần chạy đầu dùng ngưỡng cosine tuyệt đối thì hỏng. Cosine của Qwen3 dồn trong khoảng 0.67–0.85, tên công cụ ngắn ("SQL", "Python") ra `{}`. Đổi sang **z-score trong từng dòng kỹ năng** (so mỗi năng lực với trung bình của chính kỹ năng đó). Chỉnh ngưỡng trên 53 kỹ năng có nhãn: τ_low = 0.954 (95% năng lực sai nằm dưới), τ_high = 2.242 (trung vị năng lực đúng). Kết quả 45/53 kỹ năng đạt trọng số ≥ 0.6 ở năng lực đúng, chỉ 1/466 năng lực sai lọt ≥ 0.6. Ba lỗi rõ của model sửa tay, ghi lý do trong `_meta.overrides`: React (model gán finance), Prototyping, Excel modeling.
- **18/12** — Engine JS chạy với `skill_caps.json`. Xếp hạng demo: Linh → Phoenix 90, NextWave 87, Signal 78 … Mekong 54. Quân → Minh Anh 89, Linh 87, Tuấn Kiệt 72 … Khánh Vy 38. Thứ tự vàng trong `MATCHING.md` vẫn đúng.
- **18/12** — `backend/app/engine.py` port từ JS. `scripts/dump_engine.mjs` xuất kết quả JS cho 7 kịch bản (mặc định, AI tắt, bỏ qua sở thích, sở thích tự chọn, đã vào đội…), `tests/test_parity.py` so từng trường: khớp hoàn toàn. Thêm `tests/test_engine.py` (bộ test vàng và test tính chất). Tổng 344 test qua.
- **18/12** — Backend: `app/db.py` (SQLite, mọi bảng có cột `session`, mỗi trình duyệt một sandbox), `app/service.py` (logic nghiệp vụ), `app/main.py` (FastAPI). Server quyết định: còn chỗ không, có match hai chiều không (Phoenix/Signal thích Linh và Minh Anh thích Next Wave là dữ liệu giả lập; Linh ↔ Quân là thật), Byte Brigade hết chỗ đúng lúc bấm, chuyển trạng thái hợp lệ, vào đội trong một transaction (`BEGIN IMMEDIATE`). Ràng buộc `UNIQUE (session, user_id, team_id)` để bấm hai lần không ra hai match. `tests/test_api.py` chạy hết các luồng demo, kể cả hai người tranh chỗ cuối cùng cùng lúc.
- **18/12** — Sửa câu mở lời cũ "I'm aiming to aim for a prize" thành "I want to aim for a prize" ở cả hai engine.
- **18/12** — Frontend chế độ server: `src/state/remote.js` (gọi API, id phiên, đổi action thành request). `store.jsx` vẫn cập nhật ngay trên máy rồi gửi request lần lượt theo thứ tự bấm, và chỉ nhận state của server khi không còn request nào đang chờ. Nút "Interested" chờ server trả kết quả (match, chờ, hết chỗ). Màn Analyzing lấy xếp hạng từ `/api/recommendations`. Không có `VITE_API_URL` thì chạy như cũ.
- **18/12** — Chạy thử: build chế độ server, chạy backend thật, script Node dùng chính `remote.js` đi hết luồng (đặt lại phiên, lưu sở thích, xếp hạng, bỏ qua/hoàn tác, Byte hết chỗ, Linh ↔ Quân match thật, xin lời mời, mời, vào đội, chặn chuyển trạng thái sai, feedback, AI hỏng). Tất cả qua. Chưa bấm thử bằng mắt trên trình duyệt.
- **18/12** — Commit `cf3278f`, đẩy nhánh `feature/backend`. Build bản Pages (`--base=/HustlyMatch/`, chế độ trình duyệt) và đẩy lên nhánh `gh-pages`. Thử bật Pages qua API thì bị từ chối (không có quyền admin).
- **18/12** — Bỏ ý định deploy lên Vercel (SQLite không giữ được dữ liệu trên serverless). Thêm `render.yaml`: service `hustly-match-api` (Python, thư mục `backend/`, health check `/api/health`) và static site `hustly-match` build với `VITE_API_URL` lấy từ host của API. `remote.js` tự thêm `https://` khi chỉ nhận tên host. Đã thử cài riêng `requirements.txt` vào venv mới rồi chạy server: hoạt động.
- **18/12** — Gộp `feature/backend` vào `main` (fast-forward, không có commit gộp). Deploy Render bằng Blueprint. Lỗi: `fromService … property: host` cho ra tên host nội bộ `hustly-match-api`, trình duyệt không gọi được. Đã sửa `render.yaml` để ghi thẳng URL public, và đặt `VITE_API_URL` cho static site qua Render MCP. Chạy lại cả 13 bước của luồng demo trên API thật: tất cả qua. Thêm route `/` cho API để mở link API không còn báo `Not Found`.
- **18/12** — Sinh dữ liệu giả lập lớn: `scripts/gen_mock.mjs` (seed cố định 2026, chạy lại ra đúng kết quả cũ) ghi `src/data/generated.js` gồm 100 ứng viên (`u-c001…`) và 100 đội (`t-g001…`, khoảng 201 thành viên `u-g…`); `mock.js` gộp vào `PEOPLE`, `TEAMS`, `BIC_POOL`. Kỹ năng chỉ lấy từ bộ từ vựng đã nhúng sẵn trong `skill_caps.json`, nên engine luôn có trọng số năng lực cho mọi kỹ năng. `seed.json` giờ có 333 người, 110 đội. Fixture parity thu nhỏ còn khoảng 2,6 MB: kịch bản `default` giữ kết quả đầy đủ cho `recommend` của hai persona và các cặp hồ sơ viết tay × đội viết tay; các kịch bản khác và mẫu cố định hồ sơ/đội sinh ra chỉ lưu id, điểm, mức, `fit` (cùng `excluded`, `pool`), `test_parity.py` so cùng dạng rút gọn đó.
- **18/12** — Làm xong luồng đăng nhập giả lập theo `docs/LOGIN_FLOW_PLAN.md` (chỉ frontend, backend/engine/`remote.js` không đổi): màn `#/login`, `#/signup`, `#/home`; cờ `signedIn` lưu ở `localStorage` và không bị state từ server ghi đè; chưa đăng nhập thì `#/home` và `#/match/*` chuyển về `#/login?next=…`; nút Find dùng chung một hàm (lần đầu hỏi tìm gì, các lần sau vào thẳng Discover); thanh tab dưới còn Home · Find · Matches · Me; chuông liệt kê sự kiện match gần đây; menu avatar và panel Demo có Đăng xuất, panel Demo thêm "View as a new sign-up". Đã thử logic bằng script Node (reducer, chặn route, `landingFor`, `server` không xoá `signedIn`) và render thử ba màn bằng SSR. Chưa bấm thử bằng mắt trên trình duyệt.
- **Link:** web app https://hustly-match.onrender.com · API https://hustly-match-api.onrender.com (`/api/health`, `/docs`).
- **18/12** — Có thử làm tài khoản thật trên backend (băm mật khẩu, token, Postgres). Sau đó dừng lại vì `LOGIN_FLOW_PLAN.md` chốt chỉ làm đăng nhập giả lập. Code không đưa vào repo; hướng đi ghi ở `LOGIN.md` §7.
- **18/12** — Thêm `docs/DATA.md` (dữ liệu demo) và `docs/LOGIN.md` (trang đăng nhập đã làm).
- **18/12** — Câu "What role would you like to take?" cho phép chọn nhiều vai trò (tối đa 3). Engine JS và Python tính điểm vai trò cho từng vai rồi lấy cao nhất (`MATCHING.md` §5). Embedding không đổi. API nhận `role` là danh sách (bỏ trùng, tối đa 3, trưởng nhóm chỉ một vai). Thêm kịch bản `linhMultiRole` vào test so sánh JS ↔ Python, thêm test engine và API; tổng 874 test. Chưa bấm thử trên trình duyệt.

## API

Mọi request `/api/*` (trừ `/api/health`) gửi kèm `X-Demo-Session` (id ngẫu nhiên trình duyệt tự tạo) và `X-User-Id` (`u-linh` hoặc `u-quan`). Các lệnh ghi trả về `state` mới, cùng định dạng với state của frontend.

| Method | Đường dẫn | Việc |
|---|---|---|
| GET | `/api/health` | Kiểm tra server, model đã dùng |
| GET | `/api/state` | Toàn bộ trạng thái của phiên |
| GET | `/api/recommendations` | Lọc cứng, chấm điểm, xếp hạng cho persona hiện tại |
| GET | `/api/score?user_id&team_id&perspective` | Điểm và giải thích cho một cặp |
| GET | `/api/teams/{id}/gap?add=` | Team Gap (năng lực đội còn thiếu) |
| GET | `/api/competitions` | Danh sách cuộc thi |
| POST | `/api/notes/parse` | Đọc ghi chú tự do ra vai trò, mục tiêu, số giờ |
| PUT | `/api/me/preferences` | Lưu sở thích hoặc bỏ qua |
| POST | `/api/decisions` | `interested` hoặc `skipped`; trả `matched`, `pending` hoặc `unavailable` |
| POST | `/api/decisions/undo` | Hoàn tác lần bỏ qua gần nhất |
| POST | `/api/decisions/{id}/withdraw` | Rút lại quan tâm |
| POST | `/api/saved/{id}` | Lưu hoặc bỏ lưu |
| PATCH | `/api/matches/{id}` | Đổi trạng thái (`connecting`, `invited`, `closed`), checklist, chia sẻ Facebook |
| POST | `/api/matches/{id}/join` | Vào đội (kiểm tra lại chỗ trống trong transaction) |
| POST | `/api/matches/{id}/icebreaker` | Câu mở lời |
| PUT | `/api/feedback/{id}` | Đánh giá gợi ý (up/down) |
| POST | `/api/demo/reset` | Đặt lại phiên demo |
| PUT | `/api/demo/ai-outage` | Giả lập AI hỏng, chuyển sang luật từ khoá |

Chạy: `cd backend && python -m venv .venv && .venv/Scripts/pip install -r requirements-dev.txt && .venv/Scripts/uvicorn app.main:app --reload`. Test: `.venv/Scripts/python -m pytest -q`.

## Lưu ý

- **Deploy lại Pages:** `npx vite build --base=/HustlyMatch/ --outDir <thư mục tạm>`, thêm file `.nojekyll`, rồi đẩy thư mục đó lên nhánh `gh-pages` (`npm run build:pages` cũng build được nhưng ra `dist/`).
- **Render:** Dashboard → New → Blueprint → chọn repo, nhánh `feature/backend` → Apply. Gói free: API ngủ sau ~15 phút không dùng, lần mở đầu chờ ~50 giây; SQLite nằm ở `/tmp` nên mất dữ liệu khi server khởi động lại (mỗi phiên tự seed lại, demo vẫn chạy).
- **GitHub Pages:** tài khoản `Kazuto4869` có quyền push nhưng không có quyền admin trên `phamdung01032006/HustlyMatch`. Sau khi đẩy nhánh `gh-pages`, chủ repo phải vào Settings → Pages → chọn nhánh `gh-pages` một lần.

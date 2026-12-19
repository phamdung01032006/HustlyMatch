# Chuyển giao cho Codex: Hustly Match

Codex tự đọc file này khi mở repo. Đọc hết trước khi sửa code. Trạng thái tính đến **18/12/2026**, commit `19f3e5f` trên `main`.

## 1. Dự án là gì

**Hustly Match** là bài dự thi HACK@HUSTLY 2026: ghép đội hai chiều cho các cuộc thi trên Hustlyspace. Người dùng có hai vai:
- **Sinh viên tìm đội**, ví dụ persona Linh (`u-linh`).
- **Trưởng nhóm tìm thành viên**, ví dụ persona Quân (`u-quan`), trưởng đội The Next Wave (`t-nextwave`).

Hai bên cùng "Interested" thì thành match, rồi đi qua các bước connecting → invited → joined.

- **Hạn nộp: 23:59 ngày 19/12/2026.** Ưu tiên demo chạy ổn hơn tính năng mới.
- Repo: `phamdung01032006/HustlyMatch`. Nhánh chính là `main`; `feature/backend` đang giữ giống hệt `main`.
- Mọi người, đội và kết quả trong app đều là dữ liệu giả.
- Người dùng (chủ dự án) nói tiếng Việt. Docs viết bằng tiếng Việt, giao diện bằng tiếng Anh.

## 2. Bản đang chạy

| | URL | Ghi chú |
|---|---|---|
| App | https://hustly-match.onrender.com | Render static site, build với `VITE_API_URL` trỏ tới API |
| API | https://hustly-match-api.onrender.com | Render web service (FastAPI). `/api/health` để kiểm tra |

- Cấu hình nằm trong `render.yaml` (Blueprint). **Render tự deploy lại mỗi khi có commit mới trên `main`.**
- Gói free nên API ngủ sau ~15 phút không dùng, lần gọi đầu chờ ~50 giây.
- SQLite nằm ở `/tmp`, nên mất dữ liệu khi server khởi động lại. Chuyện này chấp nhận được, vì mỗi phiên tự seed lại.
- **Đừng đổi `VITE_API_URL` trong `render.yaml` sang `fromService`.** `fromService` trả tên host nội bộ, trình duyệt không gọi được.
- Nhánh `gh-pages` là bản build cũ, chỉ chạy trong trình duyệt. Chủ repo chưa bật GitHub Pages. Không cần lo phần này, trừ khi được yêu cầu.

## 3. Chạy và kiểm tra

```bash
# Frontend (React 19 + Vite, router dùng hash)
npm install
npm run dev              # http://localhost:5173
npm run build            # phải qua trước khi commit

# Backend (FastAPI + SQLite, Python 3.12)
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements-dev.txt     # macOS/Linux: .venv/bin/pip
.venv/Scripts/uvicorn app.main:app --reload --port 8000
.venv/Scripts/python -m pytest -q                      # ~869 test, ~25 giây

# So sánh engine JS và Python (chạy lại khi sửa engine hoặc dữ liệu)
npm run test:engine
```

**Hai chế độ của frontend:**
- **Chế độ trình duyệt** (không đặt `VITE_API_URL`): mọi thứ chạy trong trình duyệt, trạng thái lưu ở `localStorage` với key `hustly-match/v1`.
- **Chế độ server** (có `VITE_API_URL`): gọi API qua `src/state/remote.js`. File `.env.development.local` (bị gitignore) đặt `VITE_API_URL=http://127.0.0.1:8000`, nên khi `npm run dev` cần chạy kèm backend. Muốn chạy chế độ trình duyệt thì xoá hoặc đổi tên file này.

## 4. Kiến trúc

```
src/
  data/mock.js         dữ liệu viết tay (cuộc thi, persona, các đội trong kịch bản demo) + gộp generated.js
  data/generated.js    100 ứng viên + 100 đội, SINH BỞI scripts/gen_mock.mjs (không sửa tay)
  engine/matching.js   engine ghép đội (JS)
  state/store.jsx      reducer + localStorage; signedIn, signIn/signOut/reset
  state/actions.js     useStartFind, useAccount, các hành động match
  state/nav.js         hàm điều hướng thuần (guard, next, landingFor)
  state/remote.js      chế độ server: gửi request tuần tự, áp state từ server khi không còn request chờ
  screens/             Login, Signup, Home, CompetitionDetail, Preferences, Analyzing, Discover, MyMatches, Connection, Kit
  styles/              tokens.css, app.css (cuối file có 2 khối @media cho điện thoại)
backend/app/
  engine.py            bản port Python của matching.js (phải cho kết quả GIỐNG HỆT)
  db.py, service.py    SQLite, mỗi phiên một sandbox (header X-Demo-Session), persona qua X-User-Id
  main.py              các route FastAPI (danh sách ở docs/PROGRESS.md mục API)
  data/seed.json       sinh từ mock.js bởi scripts/export_seed.mjs
  data/skill_caps.json kỹ năng → năng lực, sinh offline bằng Qwen3-Embedding (scripts/build_skill_caps.py)
backend/tests/         test_engine.py, test_parity.py (so JS ↔ Python), test_api.py
```

**Engine** (chi tiết ở `docs/MATCHING.md`) chạy ba bước:
1. **Lọc cứng** theo luật BR01–04.
2. **Đổi kỹ năng ra năng lực** bằng `skill_caps.json`.
3. **Chấm điểm hai chiều**, gộp lại bằng trung bình điều hoà. Tiêu chí nào không biết thì bỏ ra khỏi phép tính (BR11).

Kết quả là các mức strong / good / possible / low, kèm lời giải thích.

## 5. Bất biến — đừng phá

1. **Hai engine phải khớp nhau.** Sửa `src/engine/matching.js` thì sửa y hệt `backend/app/engine.py`, rồi chạy `npm run test:engine`. Khi port cần nhớ:
   - `Math.round` của JS tương đương `floor(x + 0.5)` trong Python.
   - `\b` trong regex JS chỉ hiểu ký tự ASCII.
   - Giữ nguyên thứ tự key của dict.
2. **Sửa dữ liệu thì sinh lại theo đúng thứ tự:** `node scripts/gen_mock.mjs` → `node scripts/export_seed.mjs` → `node scripts/dump_engine.mjs` → `pytest`. Generator dùng seed cố định (2026), nên chạy lại vẫn ra đúng dữ liệu cũ.
3. **Kịch bản demo phải chạy đúng.** Xem bảng vai trò trong `docs/DATA.md`. Với Linh, Team Phoenix đứng #1 và The Next Wave #2. Với Quân, Minh Anh #1 và Linh #2. Interested với Phoenix thành match ngay. Byte Brigade tự hết chỗ khi có người quan tâm. Northstar đã đủ người.
4. **Server trả state đúng dạng frontend đang dùng.** Mọi API ghi dữ liệu đều trả về ảnh chụp state. Đổi tên trường ở một bên thì sửa cả bên kia.
5. **Đăng nhập là giả lập, chỉ có ở frontend.** Không có tài khoản thật. `signIn` và `signOut` không gửi lên server (`requestFor` trả về `null`). Lý do và phạm vi ở `docs/PROGRESS.md` §3.
6. **State chỉ lưu trong trình duyệt** (`docs/PROGRESS.md` §6): `clockOffset`, `priority`, `extended`, `blocked`, `reports`, `paused`, `filters`, `profile`, `votes`, `checkin`, `pair`, `pairJoined`. `requestFor` trả `null` cho các action này. Đừng thêm key trùng tên vào state của server. Sửa `src/state/extras.js` thì chạy `npm run test:features`.
7. **Chuyển trạng thái match:**
   - matched → connecting, invited hoặc closed.
   - connecting → invited hoặc closed.
   - invited → closed.
   - Chỉ vào đội được từ invited. Lúc đó kiểm tra lại số chỗ trống, trong transaction `BEGIN IMMEDIATE`.

## 6. Việc còn lại (theo thứ tự ưu tiên)

1. **Bấm thử toàn bộ trên trình duyệt** (chưa ai làm; mục 17 trong `docs/PROGRESS.md`). Đi theo phần "Demo path" trong `README.md`, trên máy tính và ở độ rộng ≤767px và ≤380px. Cần soi kỹ:
   - Lúc mới mở trang, có bị chuyển về `#/login` đúng không.
   - Màn Home của Linh và của Quân.
   - Menu avatar, chuông thông báo, thanh tab dưới trên điện thoại.
   - Modal "Bạn muốn tìm gì?" lần đầu bấm Find.
   - Cả hai chế độ: trình duyệt và server.
2. **Sửa lỗi** tìm được ở bước 1. Mỗi lỗi sửa xong chạy lại `npm run build`, và cả `pytest` nếu có đụng backend.
3. **Không bắt buộc:**
   - Build lại `gh-pages` (cách làm ở mục 8 "Deploy" trong `docs/PROGRESS.md`).
   - Làm giao diện gọn hơn theo `docs/PROGRESS.md` §4.

**Ngoài phạm vi, trừ khi chủ dự án yêu cầu:**
- Tài khoản thật (mật khẩu, token, Postgres).
- Gọi LLM thật. Phần "AI" hiện là engine công thức cộng embedding tính sẵn, và giao diện ghi rõ là mô phỏng.

## 7. Quy ước làm việc

- **Ghi tiến độ:** xong một phần thì thêm một dòng nhật ký vào `docs/PROGRESS.md`, bằng tiếng Việt.
- **Commit:** chỉ `git add` đúng các file đã sửa, không dùng `git add -A`. Không commit `.env*`, `*.local`, `.claude/settings.json`, `backend/*.db`, `dist/`.
- **Push:** đẩy lên `main`. Nếu muốn giữ `feature/backend` giống `main` thì chạy `git push origin main:feature/backend`. Nếu bị từ chối vì người khác đã đẩy trước thì merge `origin/main`, build và test lại rồi mới đẩy.
- **Không sửa tay** `src/data/generated.js`, `backend/app/data/seed.json`, `backend/app/data/skill_caps.json`, hay fixture của test parity. Muốn đổi thì sửa script sinh ra chúng.
- **Giao diện:** giữ đúng design system trong `docs/HANDOFF.md` và `DESIGN.md` (token màu ở `src/styles/tokens.css`). Trang `#/kit` hiển thị toàn bộ component.

## 8. Tài liệu nên đọc

| File | Nội dung |
|---|---|
| `README.md` | Cách chạy, đường đi demo 3 phút, cấu trúc thư mục |
| `docs/PROGRESS.md` | Mọi việc đã làm: đăng nhập/Home, giao diện điện thoại, vuốt thẻ, 15 tính năng ghép đội, API, deploy, nhật ký |
| `docs/MATCHING.md` | Thuật toán ghép đội và công thức |
| `docs/EMBEDDING_MODEL.md` | Vì sao chọn Qwen3-Embedding-0.6B, cách hiệu chỉnh ngưỡng |
| `docs/DATA.md` | Dữ liệu demo: vai trò từng persona, cách sinh, phân bố, kết quả xếp hạng |
| `docs/HANDOFF.md` | Định hướng thiết kế, checklist, giả định, giới hạn |

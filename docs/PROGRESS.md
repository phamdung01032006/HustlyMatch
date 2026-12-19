# Hustly Match: việc đã làm

File này gom mọi thứ đã làm vào một chỗ: quyết định đã chốt, bảng tiến độ, đăng nhập, giao diện điện thoại, vuốt thẻ, các tính năng ghép đội, API, cách deploy và nhật ký. Xong một phần thì thêm một dòng vào mục 9 "Nhật ký".

Nhánh làm việc: `main` (`feature/backend` giữ giống hệt `main`).
Bản đang chạy: web app https://hustly-match.onrender.com · API https://hustly-match-api.onrender.com (`/api/health`, `/docs`).

Tài liệu riêng vẫn giữ: `MATCHING.md` (thuật toán), `EMBEDDING_MODEL.md` (model embedding), `DATA.md` (dữ liệu demo), `HANDOFF.md` (thiết kế).

## 1. Quyết định đã chốt

| Chủ đề | Quyết định |
|---|---|
| Thuật toán | Unsupervised: công thức có trọng số, điểm hai chiều (trung bình điều hoà), embedding cho kỹ năng. Xem `MATCHING.md` |
| Model embedding | `Qwen/Qwen3-Embedding-0.6B`, **chỉ chạy offline** để sinh `skill_caps.json`. Xem `EMBEDDING_MODEL.md` |
| Backend | Python FastAPI + SQLite. Không nạp model lúc chạy |
| Nguồn dữ liệu | `src/data/mock.js` là nguồn duy nhất. `scripts/export_seed.mjs` xuất ra `backend/app/data/seed.json` |
| Engine | Hai bản cùng thuật toán: JS (`src/engine/matching.js`) cho chế độ trình duyệt, Python (`backend/app/engine.py`) cho API. Có test so sánh để hai bên cho kết quả giống hệt |
| Frontend | Hai chế độ. Có `VITE_API_URL` thì gọi backend. Không có thì chạy engine trong trình duyệt và lưu `localStorage` |
| Deploy | Render (API + frontend chế độ server) qua `render.yaml`. GitHub Pages chỉ chạy được chế độ trình duyệt |
| Đăng nhập | **Chỉ giả lập, chỉ ở frontend.** Không có tài khoản thật, mật khẩu, token hay Google login. Chỉ một cuộc thi (BIC 2026) |
| Hỏi "tìm gì" | Không hỏi lúc đăng ký. Chỉ hỏi khi người dùng bấm **Find** lần đầu |
| Tính năng ghép đội | **Không dùng AI.** Quan tâm ưu tiên **3 lượt mỗi ngày**, hạn trả lời **72 giờ**, **không giới hạn** số thẻ lướt mỗi ngày |

## 2. Bảng tiến độ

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
| 10 | Build, chạy thử toàn bộ | ✅ Xong |
| 11 | Deploy GitHub Pages (nhánh `gh-pages`) | 🟡 Nhánh `gh-pages` là bản build cũ, chủ repo chưa bật Pages |
| 12 | Deploy đầy đủ lên Render bằng `render.yaml` | ✅ Xong (tự deploy lại khi đẩy lên `main`) |
| 13 | Dữ liệu demo lớn: 100 ứng viên, 100 đội (`scripts/gen_mock.mjs`). Xem `DATA.md` | ✅ Xong |
| 14 | Đăng nhập, đăng ký giả lập và màn Home (mục 3) | ✅ Xong |
| 15 | Giao diện điện thoại (mục 4) và vuốt thẻ (mục 5) | ✅ Xong |
| 16 | 15 tính năng ghép đội không dùng AI (mục 6) | ✅ Xong |
| 17 | Bấm thử toàn bộ trên trình duyệt (máy tính và điện thoại) | 🟡 Đã chạy tự động trên Chrome headless cho mục 16, cả hai chế độ. Vẫn nên bấm tay một lượt |

Test: 874 test backend (engine, so sánh JS ↔ Python, API), khoảng 20 giây. `npm run test:features`: 16 test cho mục 6.

## 3. Đăng nhập, đăng ký và Home

> **Đây là đăng nhập giả lập.** "Đăng nhập" chỉ là chọn một trong hai persona demo, Linh hoặc Quân. Mọi thứ chạy ở frontend, nên dùng được cả trên GitHub Pages lẫn bản Render. Backend, engine và `remote.js` không đổi.

**Vì sao làm:** luồng cũ của Hustlyspace là Đăng nhập → danh sách cuộc thi → My competitions → chọn cuộc thi → tìm đội → catalog. Người đã tham gia cuộc thi thường chỉ muốn (1) xem đội mình, (2) xem có ai match không, (3) tìm thêm. Cả ba việc đều nằm sâu nhất. Giờ đăng nhập xong thấy ngay đội và match (0 cú bấm), tìm thêm chỉ cần 1 cú bấm, và lần thứ hai bấm Find thì vào thẳng Discover.

### 3.1 Các màn

| Đường dẫn | File | Nội dung |
|---|---|---|
| `#/login` | `src/screens/Login.jsx` | Form email + mật khẩu, và hai nút tài khoản demo (Linh · sinh viên chưa có đội, Quân · trưởng The Next Wave) |
| `#/signup` | `src/screens/Signup.jsx` | Tên, email, mật khẩu → "Create account". Không hỏi gì về match |
| `#/home` | `src/screens/Home.jsx` | Màn đầu tiên sau khi đăng nhập: đội của tôi, match, nút Find |

- **Đăng nhập:** bấm một tài khoản demo là vào luôn persona đó. Form email/mật khẩu cần nhập cả hai ô, nhập gì cũng vào **Linh**, có dòng nhỏ ghi rõ là bản demo. Link sâu `#/login?next=/match/matches` đăng nhập xong mở đúng trang đó. `next` chỉ nhận đường dẫn nội bộ: `//evil.com`, `https://…`, `/login`, `/signup` đều bị bỏ qua.
- **Đăng ký:** engine chỉ ghép được những người có sẵn trong dữ liệu, nên đăng ký **không tạo người mới**. Nó xoá toàn bộ dữ liệu demo rồi đăng nhập vào Linh ở trạng thái mới tinh. Ở chế độ server, bước này gọi `POST /api/demo/reset`. Tên vừa nhập không được lưu. Xong thì mở trang cuộc thi `#/`, vì người mới chưa tham gia cuộc thi nào.
- **Home:** ba khối theo thứ tự ba việc hay làm nhất.

| Khối | Linh (chưa có đội) | Quân (đội 3/4) | Đội đã đủ người |
|---|---|---|---|
| **Đội của tôi** | "Bạn chưa có đội" + vai trò mong muốn | Thành viên, số chỗ trống, năng lực còn thiếu (Team Gap) | Đội đủ người + lịch các vòng thi |
| **Match** | Match đang mở (bấm vào mở màn Connection), quan tâm đang chờ, hồ sơ đã quan tâm đến mình | Như Linh, nhưng là ứng viên | Như Linh |
| **Find** | "Find a team" + số hồ sơ chưa xem | "Find teammates" | Như Linh |

Mục 6 thêm vào Home: nhắc nhở, đồng hồ đếm ngược, "Best fits today", khối "My profile" và câu hỏi sau 7 ngày.

### 3.2 Điều hướng

Các hàm thuần nằm trong `src/state/nav.js`:

| Hàm | Việc |
|---|---|
| `landingFor(state)` | Linh và Quân → `#/home`. Người khác → `#/` |
| `guardRedirect(path, signedIn)` | Chưa đăng nhập mà vào `#/home` hoặc `#/match/*` → `#/login?next=…` |
| `nextFrom(path)` | Đọc `next` một cách an toàn |
| `afterSignIn(path, state)` | Có `next` thì đi theo `next`, không thì theo `landingFor` |

- Trang công khai: `#/`, `#/kit`, `#/login`, `#/signup`. Lần đầu vào trang (chưa có hash) được chuyển tới `#/login`.
- Wordmark và tab đầu trỏ về `#/home` khi đã đăng nhập, về `#/` khi chưa. Trang cuộc thi vẫn vào được qua link "Competition page" trên Home.

### 3.3 Nút Find (`useStartFind()` trong `src/state/actions.js`)

Một hàm dùng chung cho Home, thanh trên, tab Find trên điện thoại và nút "Find your match" trên trang cuộc thi:
- **Lần đầu** (chưa có sở thích và chưa bỏ qua): modal "Bạn muốn tìm gì?" → Preferences → Analyzing → Discover. Không có cờ riêng "đã hỏi": đóng modal giữa chừng thì lần sau hỏi lại.
- **Từ lần sau:** vào thẳng Discover, giữ nguyên chỗ đang lướt dở.
- **Chưa đăng nhập:** chuyển tới `#/login`.

### 3.4 Thanh điều hướng

- **Máy tính:** menu avatar (tên, Pause, Find with a friend, "Preferences & free time", Sign out) và chuông thông báo (mục Reminders + tối đa 8 sự kiện match gần nhất, bấm vào mở màn Connection).
- **Điện thoại:** thanh tab dưới **Home · Find · Matches (số đỏ) · Me**. "Me" mở sheet nhỏ cùng các mục như menu avatar.
- **Panel Demo:** đổi Linh/Quân (vẫn giữ đăng nhập), Sign out, "View as a new sign-up", Reset demo (giữ đăng nhập), "Time travel" (mục 6).

### 3.5 State

| Trường / action | Ý nghĩa |
|---|---|
| `signedIn` | `true`/`false`, lưu trong `localStorage` (`hustly-match/v1`) |
| `signIn` (persona) | Đặt `signedIn = true` và đổi persona |
| `signOut` | Đặt `signedIn = false`. Không xoá dữ liệu demo |
| `reset` | Như cũ, nhưng giữ `signedIn` |

`requestFor` trong `remote.js` trả `null` cho `signIn`/`signOut`, nên không gửi gì lên server. Server không trả `signedIn`, nên nhận state từ server không ghi đè trường này.

### 3.6 Nếu sau này cần tài khoản thật

Ngoài phạm vi bản demo. Đã thử và chạy được nhưng không đưa vào repo:
- Bảng `accounts` với mật khẩu băm PBKDF2-SHA256, token ngẫu nhiên (chỉ lưu hash), hết hạn sau 30 ngày, giới hạn số lần đăng nhập sai.
- Mỗi tài khoản có sandbox riêng. Đội giả lập "quan tâm lại" khi điểm hợp ≥ 70.
- Backend chạy với Postgres (`DATABASE_URL`), vì SQLite trên Render gói free bị xoá mỗi lần server ngủ.

## 4. Giao diện điện thoại

Mục tiêu: trên điện thoại, **mỗi màn hình vừa một khung nhìn**. Riêng Discover, cả thẻ match nằm gọn phía trên thanh hành động, không cần cuộn. Canh theo iPhone 15 (393 × ~740 trong Safari) và Galaxy S23 (360 × ~690 trong Chrome).

Mọi thay đổi nằm trong các khối `@media` của `src/styles/app.css`: `max-width: 767px` (điện thoại) và `max-width: 380px` (điện thoại nhỏ). Desktop và tablet không đổi.

**≤ 767px:**
- **Chữ và nút:** token `--t-*` giảm một bậc (`--t-h1` 25px, `--t-body` 14px…). Nút vẫn dễ bấm: `.btn` 40px, `.btn--lg` 46px, `.ibtn` 40 × 40.
- **Khung:** thanh trên `--nav-h` 54px; thanh tab dưới 56px + `env(safe-area-inset-bottom)`; chip Demo chuyển lên thanh trên; `.page` chừa 96px và `.match-main` chừa 150px phía dưới.
- **Discover:** tiêu đề và nút đổi kiểu xem cùng một hàng; nút đổi kiểu xem chỉ còn icon (chữ vẫn có cho trình đọc màn hình); ẩn nút Preferences và khối "Why" riêng.
- **Thẻ match:** lưới 3 cột `84px | phần còn lại | 50px` (tên + tile; điểm + Why you match; skills; 3 ô thông số; footer). Why you match chỉ hiện bằng chứng đầu tiên, ẩn "Worth discussing" (vẫn có trong bảng giải thích), `.mc-kv` một dòng.
- **Thanh hành động:** một hàng, không rộng hơn màn hình, nằm ngay trên thanh tab, nút cao 44px. Từ mục 6, lưới có 5 cột: Hoàn tác, Bỏ qua, Lưu, Ưu tiên (ngôi sao), Interested.
- **Màn khác:** trang cuộc thi (3 ô thông số nằm ngang), modal chọn chế độ, Preferences, màn match thành công, bảng giải thích, My matches, trang kết nối đều gọn lại.

**≤ 380px:** chip Demo bỏ icon; thẻ `76px | phần còn lại | 46px`; ô thông số tối đa 2 dòng; Bỏ qua và Lưu bỏ icon.

**Font:** chuyển từ `@fontsource` sang Google Fonts (khai báo trong `index.html`): Bricolage Grotesque, Be Vietnam Pro, JetBrains Mono. Không có mạng thì dùng font hệ thống.

**Cách kiểm tra:** `npm run dev` → Chrome F12 → Device Toolbar (Ctrl+Shift+M) → iPhone 15 và 360 × 690 → vào Discover: cả thẻ nằm trên thanh hành động, không có thanh cuộn ngang. Xem thêm trang cuộc thi, Preferences, My matches, màn match thành công, cả nền tối và sáng.

## 5. Vuốt thẻ

- **Vuốt phải không còn trễ:** trước đây thẻ quay về giữa rồi mới bay đi. Đã bỏ `dragSnapToOrigin` (thẻ chỉ tự trôi về giữa bằng `animate(x, 0)` khi vuốt chưa đủ xa), và gửi quyết định ngay (lạc quan) thay vì chờ server trả lời.
- **Thẻ bay hẳn ra ngoài màn hình, không mờ dần:** exit là `x: hướng × (innerWidth + 120)`, nằm trên các thẻ khác (`zIndex: 5`).
- **Hết "thẻ ma" hiện bên dưới ~0,5 giây:** bỏ `mode="popLayout"` của `AnimatePresence`; các thẻ trong bộ bài cùng nằm một ô lưới.

## 6. Tính năng ghép đội (không dùng AI)

### 6.1 Nguyên tắc

- **Không thêm AI.** Mọi tính năng chạy bằng luật, bộ đếm, bộ lọc và dữ liệu có sẵn.
- **Engine và backend không đổi.** Điểm và thứ tự xếp hạng vẫn là của engine. Kịch bản demo giữ nguyên: với Linh, Phoenix #1 và The Next Wave #2; với Quân, Minh Anh #1 và Linh #2.
- **Mục tiêu cuối là vào được một đội hợp**, không phải có nhiều match. Học cách các app hẹn hò (Tinder, Bumble, Hinge, Coffee Meets Bagel) giảm "match rồi im lặng", nhưng không học: ảnh lớn làm trung tâm thẻ, khoá tính năng sau tường phí, lướt vô tận / chuỗi ngày, lộ ai đã bỏ qua mình.

### 6.2 Cách làm chung

- **Logic thuần** ở `src/state/extras.js` (không dùng React, test bằng `npm run test:features`). Reducer ở `src/state/store.jsx`, hành động có hẹn giờ (hoàn tác 5 giây) ở `src/state/actions.js`.
- **State mới chỉ lưu trong trình duyệt**, cả ở chế độ server: `clockOffset`, `priority`, `extended`, `blocked`, `reports`, `paused`, `filters`, `profile`, `votes`, `checkin`, `pair`, `pairJoined`. `requestFor` trả `null` cho các action này, và ảnh chụp state từ server không có các key này nên không ghi đè. Hai persona dùng chung một trình duyệt, nên tương tác giữa Linh và Quân (quan tâm ưu tiên, chặn, tạm ẩn) vẫn chạy thật.
- **Dữ liệu thêm cho hồ sơ giả** (câu trả lời, lịch rảnh, thành phố, online/offline, tốc độ trả lời) suy ra ổn định từ id bằng hàm băm. Lịch rảnh của đội lấy từ chữ trong mục "Meets" (ví dụ "Tue & Sat evenings"). Không sửa `gen_mock.mjs`, nên dữ liệu và xếp hạng không đổi.
- **Đồng hồ demo:** `nowOf(state) = Date.now() + clockOffset`. Panel Demo có **"Time travel"** (+1 ngày, +7 ngày, quay về hiện tại) để xem hạn 72 giờ, nhắc nhở và câu hỏi sau 7 ngày.

### 6.3 Từng tính năng

| Tính năng | Học từ | Ở đâu | Ghi chú |
|---|---|---|---|
| Quan tâm ưu tiên + lời nhắn | Tinder Super Like, Hinge | Nút ngôi sao trên thanh hành động (phím P), modal chọn mục hồ sơ + lời nhắn ≤ 140 ký tự | 3 lượt mỗi ngày theo đồng hồ demo. Gợi ý lời nhắn ghép từ hai hồ sơ bằng mẫu câu. Người nhận thấy thẻ viền vàng kèm lời nhắn, ở đầu hàng đợi. Giả lập: Phoenix gửi cho Linh, Minh Anh gửi cho Quân |
| "X đội đang quan tâm bạn" | Bumble Beeline | Banner trên Discover (máy tính), viên nhỏ cạnh bộ đếm (điện thoại) | Không lộ tên. Bấm "Show them first" thì những hồ sơ đó lên đầu. Không tự đưa lên đầu, vì như vậy The Next Wave rơi khỏi #2 trong kịch bản demo |
| Gợi ý hôm nay | Hinge Most Compatible | Khối Find trên Home: "Best fits today" | 3 hồ sơ điểm cao nhất chưa xem. Không giới hạn số thẻ lướt |
| Bộ lọc nhanh | | Nút Filters trên Discover | Thành phố, online / trực tiếp, số giờ, mục tiêu, vai trò, "2+ chỗ trống". Câu trả lời để trống vẫn hiện. Bộ đếm và danh sách cũng lọc theo |
| Hoàn tác Interested 5 giây | Tinder Rewind | Toast "Undo" | Chỉ khi chưa thành match. Chế độ server giữ request 5 giây rồi mới gửi; match hoặc đội vừa hết chỗ vẫn gửi ngay |
| Câu hỏi hồ sơ | Hinge prompts | Preferences, thẻ (máy tính), hồ sơ đầy đủ | 10 câu, chọn 3. Không ảnh hưởng điểm |
| Huy hiệu tin cậy + mức hoàn thiện | Tinder, LinkedIn | Thẻ, hồ sơ đầy đủ, khối "My profile" trên Home | Mức hoàn thiện chỉ dùng phá thế hoà khi hai hồ sơ bằng điểm |
| Hạn trả lời 72 giờ + gia hạn | Bumble | Home, My matches, màn Connection | Một bên bắt đầu nói chuyện (copy tin nhắn hoặc "Already talking") thì hết đếm giờ. Mỗi bên gia hạn 24 giờ một lần. Hết hạn hiện "No longer available". Ở chế độ server, hết hạn chỉ tính ở trình duyệt |
| Nhắc nhở | | Chuông (mục Reminders), banner trên Home (tối đa 2) | Match 24 giờ chưa ai mở lời, lời mời chưa trả lời sau 48 giờ, còn ≤ 7 ngày đăng ký mà chưa đủ đội, có người gửi quan tâm ưu tiên |
| Lịch rảnh trùng nhau | | Preferences (lưới 7 × 3), thẻ ("2 free slots together"), cột Insights, hồ sơ đầy đủ, màn Connection | Chỉ hiển thị, không cộng vào điểm |
| Tìm đội theo cặp | Tinder Double Date | Home → "Find with a friend", menu avatar / Me | Chỉ cho Linh. Bạn demo: Gia Bảo, Hoàng Nam, Phương Thảo (hoặc nhập mã bất kỳ). Chỉ hiện đội còn ≥ 2 chỗ; vào đội thì cả hai cùng vào. Ở chế độ server, server chỉ thêm Linh, trình duyệt thêm người còn lại |
| Cả đội bỏ phiếu | | Tab "Shortlist" của Quân (đổi tên từ Saved), hồ sơ đầy đủ | Phiếu của Hà My và Đức Anh là giả lập; Quân bấm 👍 / 👎 thật |
| Tạm ẩn hồ sơ | Tinder | Khối "My profile" trên Home, menu avatar / Me, banner trên Discover | Vào đội thì tự rút các quan tâm đang chờ (của đội cũng rút nếu đội vừa đủ người) |
| Hỏi lại sau 7 ngày | Hinge "We Met?" | Home | Con số "92%" là số demo, có nhãn ghi rõ |
| Ẩn / báo cáo | | Nút "…" ở chân thẻ, "Hide or report" trong hồ sơ đầy đủ | Ẩn hai chiều, có "Undo". Báo cáo lưu ở `reports` |

### 6.4 Trên điện thoại

Thẻ vẫn nằm gọn trên thanh hành động ở 360 × 690:
- Banner "đang quan tâm bạn" thành viên nhỏ cạnh bộ đếm; banner tạm ẩn và tìm theo cặp thu gọn.
- Lời nhắn ưu tiên thay chỗ dòng trường / ngành, tối đa 2 dòng (1 dòng ở ≤ 380px).
- Hàng chấm tiến độ chỉ hiện tối đa 20 chấm quanh thẻ hiện tại.
- Câu hỏi hồ sơ và huy hiệu chỉ hiện trong hồ sơ đầy đủ. Chân thẻ chỉ còn icon ở ≤ 380px.

### 6.5 Lưu ý khi demo

Ở Preferences, nếu Linh chỉ chọn vai trò mà bỏ trống mục tiêu và số giờ, chính engine xếp một đội khác lên trên The Next Wave. Khi demo, chọn đủ "Aim for a prize" và "6–10h".

## 7. API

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

## 8. Deploy

- **Render:** Dashboard → New → Blueprint → chọn repo, nhánh `main` → Apply. Đẩy lên `main` là tự deploy lại. Gói free: API ngủ sau ~15 phút không dùng, lần mở đầu chờ ~50 giây; SQLite nằm ở `/tmp` nên mất dữ liệu khi server khởi động lại (mỗi phiên tự seed lại, demo vẫn chạy). Đừng đổi `VITE_API_URL` sang `fromService`: nó trả tên host nội bộ, trình duyệt không gọi được.
- **GitHub Pages (chỉ chế độ trình duyệt):** `npx vite build --base=/HustlyMatch/ --outDir <thư mục tạm>`, thêm file `.nojekyll`, rồi đẩy thư mục đó lên nhánh `gh-pages` (`npm run build:pages` cũng build được nhưng ra `dist/`). Chủ repo phải vào Settings → Pages → chọn nhánh `gh-pages` một lần; tài khoản `Kazuto4869` có quyền push nhưng không có quyền admin.

## 9. Nhật ký

- **18/12** — Tạo nhánh `feature/backend`. Thêm `.gitignore` và bỏ `node_modules/`, `dist/`, `dist-single/` khỏi git (file trên máy vẫn còn).
- **18/12** — `mock.js` bỏ `SKILL_GRAPH`. Tag cố định của Hustlyspace giữ trọng số viết tay (ví dụ tag "Research" chỉ 0.4 vì quá chung chung), kỹ năng tự do sẽ lấy từ `skill_caps.json`.
- **18/12** — Xuất `seed.json` (32 người, 10 đội).
- **18/12** — `skill_caps.json`: lần chạy đầu dùng ngưỡng cosine tuyệt đối thì hỏng. Cosine của Qwen3 dồn trong khoảng 0.67–0.85, tên công cụ ngắn ("SQL", "Python") ra `{}`. Đổi sang **z-score trong từng dòng kỹ năng** (so mỗi năng lực với trung bình của chính kỹ năng đó). Chỉnh ngưỡng trên 53 kỹ năng có nhãn: τ_low = 0.954 (95% năng lực sai nằm dưới), τ_high = 2.242 (trung vị năng lực đúng). Kết quả 45/53 kỹ năng đạt trọng số ≥ 0.6 ở năng lực đúng, chỉ 1/466 năng lực sai lọt ≥ 0.6. Ba lỗi rõ của model sửa tay, ghi lý do trong `_meta.overrides`: React (model gán finance), Prototyping, Excel modeling.
- **18/12** — Engine JS chạy với `skill_caps.json`. Xếp hạng demo: Linh → Phoenix 90, NextWave 87, Signal 78 … Mekong 54. Quân → Minh Anh 89, Linh 87, Tuấn Kiệt 72 … Khánh Vy 38. Thứ tự vàng trong `MATCHING.md` vẫn đúng.
- **18/12** — `backend/app/engine.py` port từ JS. `scripts/dump_engine.mjs` xuất kết quả JS cho 7 kịch bản (mặc định, AI tắt, bỏ qua sở thích, sở thích tự chọn, đã vào đội…), `tests/test_parity.py` so từng trường: khớp hoàn toàn. Thêm `tests/test_engine.py` (bộ test vàng và test tính chất). Tổng 344 test qua.
- **18/12** — Backend: `app/db.py` (SQLite, mọi bảng có cột `session`, mỗi trình duyệt một sandbox), `app/service.py` (logic nghiệp vụ), `app/main.py` (FastAPI). Server quyết định: còn chỗ không, có match hai chiều không (Phoenix/Signal thích Linh và Minh Anh thích Next Wave là dữ liệu giả lập; Linh ↔ Quân là thật), Byte Brigade hết chỗ đúng lúc bấm, chuyển trạng thái hợp lệ, vào đội trong một transaction (`BEGIN IMMEDIATE`). Ràng buộc `UNIQUE (session, user_id, team_id)` để bấm hai lần không ra hai match. `tests/test_api.py` chạy hết các luồng demo, kể cả hai người tranh chỗ cuối cùng cùng lúc.
- **18/12** — Sửa câu mở lời cũ "I'm aiming to aim for a prize" thành "I want to aim for a prize" ở cả hai engine.
- **18/12** — Frontend chế độ server: `src/state/remote.js` (gọi API, id phiên, đổi action thành request). `store.jsx` vẫn cập nhật ngay trên máy rồi gửi request lần lượt theo thứ tự bấm, và chỉ nhận state của server khi không còn request nào đang chờ. Màn Analyzing lấy xếp hạng từ `/api/recommendations`. Không có `VITE_API_URL` thì chạy như cũ.
- **18/12** — Chạy thử: build chế độ server, chạy backend thật, script Node dùng chính `remote.js` đi hết luồng (đặt lại phiên, lưu sở thích, xếp hạng, bỏ qua/hoàn tác, Byte hết chỗ, Linh ↔ Quân match thật, xin lời mời, mời, vào đội, chặn chuyển trạng thái sai, feedback, AI hỏng). Tất cả qua.
- **18/12** — Commit `cf3278f`, đẩy nhánh `feature/backend`. Build bản Pages (`--base=/HustlyMatch/`, chế độ trình duyệt) và đẩy lên nhánh `gh-pages`. Thử bật Pages qua API thì bị từ chối (không có quyền admin).
- **18/12** — Bỏ ý định deploy lên Vercel (SQLite không giữ được dữ liệu trên serverless). Thêm `render.yaml`: service `hustly-match-api` (Python, thư mục `backend/`, health check `/api/health`) và static site `hustly-match` build với `VITE_API_URL` lấy từ host của API. `remote.js` tự thêm `https://` khi chỉ nhận tên host.
- **18/12** — Gộp `feature/backend` vào `main` (fast-forward). Deploy Render bằng Blueprint. Lỗi: `fromService … property: host` cho ra tên host nội bộ, trình duyệt không gọi được. Đã sửa `render.yaml` để ghi thẳng URL public. Chạy lại cả 13 bước của luồng demo trên API thật: tất cả qua. Thêm route `/` cho API.
- **18/12** — Giao diện điện thoại (commit `b23e87e`): mỗi màn vừa một khung nhìn, thẻ match nằm gọn trên thanh hành động; font chuyển sang Google Fonts (mục 4).
- **18/12** — Sinh dữ liệu giả lập lớn: `scripts/gen_mock.mjs` (seed cố định 2026) ghi `src/data/generated.js` gồm 100 ứng viên (`u-c001…`) và 100 đội (`t-g001…`, khoảng 201 thành viên `u-g…`). Kỹ năng chỉ lấy từ bộ từ vựng đã nhúng sẵn trong `skill_caps.json`. `seed.json` giờ có 333 người, 110 đội. Fixture parity thu nhỏ còn khoảng 2,6 MB.
- **18/12** — Làm luồng đăng nhập giả lập (mục 3), chỉ frontend. Thử logic bằng script Node (reducer, chặn route, `landingFor`, `server` không xoá `signedIn`) và render thử ba màn bằng SSR.
- **18/12** — Có thử làm tài khoản thật trên backend, sau đó dừng lại vì đã chốt chỉ làm đăng nhập giả lập. Code không đưa vào repo; hướng đi ghi ở mục 3.6.
- **18/12** — Thêm `docs/DATA.md` (dữ liệu demo).
- **18/12** — Câu "What role would you like to take?" cho phép chọn nhiều vai trò (tối đa 3). Engine JS và Python tính điểm vai trò cho từng vai rồi lấy cao nhất (`MATCHING.md` §5). API nhận `role` là danh sách (bỏ trùng, tối đa 3, trưởng nhóm chỉ một vai). Thêm kịch bản `linhMultiRole` vào test so sánh; tổng 874 test.
- **19/12** — Sửa vuốt thẻ (mục 5): vuốt phải không còn trễ, thẻ bay hẳn ra ngoài màn hình, hết thẻ ma bên dưới (commit `90a0577`).
- **19/12** — Làm 15 tính năng ghép đội không dùng AI (mục 6). Logic thuần ở `src/state/extras.js`; engine và backend không đổi; state mới chỉ lưu trong trình duyệt. Thêm `scripts/test_features.mjs` (16 test). Chạy thử tự động trên Chrome headless: máy tính, 393 × 740, 360 × 690, chế độ trình duyệt và chế độ server. 874 test backend vẫn qua.
- **19/12** — Thông báo (toast) trên điện thoại: nhỏ lại, nằm phía dưới ngay trên thanh hành động (Discover) hoặc thanh tab, chỉ hiện thông báo mới nhất, tối đa 2 dòng. Thông báo khi lướt có bản chữ ngắn cho điện thoại (`short`), ví dụ "Interest sent to Team Phoenix · Undo".
- **19/12** — Gộp `LOGIN.md`, `LOGIN_FLOW_PLAN.md`, `MOBILE_UI.md`, `MATCH_FEATURES_PLAN.md` vào file này và xoá các file đó.

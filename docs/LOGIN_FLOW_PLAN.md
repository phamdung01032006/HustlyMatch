# Kế hoạch: luồng đăng nhập và vào Hustly Match

Trạng thái: **đã làm xong (18/12/2026)**, chỉ phần frontend. Chưa bấm thử bằng mắt trên trình duyệt.

Chỗ khác với kế hoạch:

- Không có cờ riêng "đã hỏi tìm gì": coi là đã hỏi khi người dùng đã có sở thích hoặc đã bỏ qua (`prefs` / `prefsSkipped`), nên đóng modal giữa chừng thì lần sau vẫn hỏi lại.
- Link đầu tab và wordmark trỏ về `#/home`, nên trang cuộc thi `#/` vào được qua link "Competition page" trên Home và nút quay lại ở sidebar.
- Đăng ký đưa người dùng tới trang cuộc thi `#/` (bảng 3.3 dòng 3); đăng nhập tài khoản demo luôn tới `#/home`.
- Khách vào lần đầu (chưa có hash) được chuyển tới `#/login`; `#/`, `#/kit`, `#/login`, `#/signup` vẫn mở được khi chưa đăng nhập.
- Nút Reset demo giữ nguyên trạng thái đăng nhập. Helper thuần nằm ở `src/state/nav.js`.

## 0. Phạm vi đã chốt

- **Chỉ là bản giả lập để demo.** Bản này thiết kế lại luồng cho hợp với người dùng, không làm hệ thống tài khoản thật.
- **Không đụng backend.** Không có bảng `users`, mật khẩu, token hay Google login. Đăng nhập chỉ là chọn tài khoản demo (Linh / Quân). Mọi thứ chạy ở frontend, nên **chạy được cả trên GitHub Pages** lẫn bản Render.
- **Đăng ký không hỏi gì về match.** Chỉ khi người dùng bấm **Find** mới hỏi họ muốn tìm gì (tìm đội hay tìm thành viên), rồi mới hỏi sở thích.
- **Chỉ một cuộc thi: BIC 2026.** Không thêm dữ liệu mẫu cho cuộc thi thứ hai.

## 1. Vấn đề

Luồng hiện tại của Hustlyspace sau khi đăng nhập:

```
Đăng nhập → Danh sách cuộc thi (mới đăng)
          → [1] My competitions
          → [2] Chọn cuộc thi
          → [3] Tìm đội / tìm thành viên
          → Catalog: cuộn xuống, xem từng đội
```

Khi cuộc thi đang diễn ra, người đã tham gia vào trang thường chỉ muốn làm một trong ba việc:

1. **Xem đội mình đang ra sao:** đủ người chưa, còn thiếu vai trò nào.
2. **Xem có ai match không:** match mới, ai đang chờ mình trả lời, ai đã gửi lời mời.
3. **Tìm thêm người / đội để match.**

Ba việc này đều nằm sâu nhất trong luồng: phải bấm 3 lần rồi cuộn. Còn màn đầu tiên lại là danh sách cuộc thi, màn mà người đã có cuộc thi ít khi cần.

## 2. Mục tiêu

| Việc | Hiện tại | Mục tiêu |
|---|---|---|
| Đăng nhập → thấy đội mình | 2 cú bấm | **0** (thấy ngay) |
| Đăng nhập → thấy match mới | 3–4 cú bấm | **0** (thấy ngay), 1 cú bấm để mở |
| Đăng nhập → lướt tìm người / đội | 3 cú bấm + cuộn | **1** |
| Lần thứ hai bấm Find | hỏi lại từ đầu | vào thẳng Discover |

## 3. Luồng mới

### 3.1 Đăng nhập (giả lập)

Màn `#/login`:

```
┌──────────────────────────────────┐
│ hustlyspace.                     │
│ Đăng nhập                        │
│ [ Email                ]         │
│ [ Mật khẩu             ]         │
│ [      Đăng nhập      ]          │
│ ─────── Tài khoản demo ───────   │
│ (TL) Linh  · sinh viên, chưa đội │
│ (MQ) Quân  · trưởng The Next Wave│
│ Chưa có tài khoản? Đăng ký       │
└──────────────────────────────────┘
```

- Bấm một tài khoản demo là đăng nhập luôn. Form email / mật khẩu chỉ để giao diện giống thật; nhập gì cũng đăng nhập vào Linh, và có dòng nhỏ ghi rõ là bản demo.
- Đăng nhập chỉ là đặt `state.persona` (đã có sẵn trong store) và cờ `signedIn` trong `localStorage`.
- Nút "Đăng xuất" ở menu avatar trên thanh trên đưa về `#/login`.

### 3.2 Đăng ký (giả lập, không hỏi về match)

Màn `#/signup`: tên, email, mật khẩu → **Tạo tài khoản**.

- Không hỏi vai trò, kỹ năng hay mục tiêu. Những câu đó để dành đến lúc bấm Find (mục 3.5).
- Bản demo không tạo người mới thật, vì engine chỉ ghép được những người có trong dữ liệu mẫu. Đăng ký xong sẽ đăng nhập vào **Linh ở trạng thái mới tinh** (chưa có sở thích, chưa quyết định gì), để thấy đúng trải nghiệm của người mới.
- Sau đăng ký → danh sách / trang cuộc thi như hiện tại, vì người mới chưa có cuộc thi.

### 3.3 Màn đầu tiên sau khi đăng nhập

| # | Điều kiện | Màn mở ra |
|---|---|---|
| 1 | Có link sâu (`#/login?next=…`) | Đúng màn đó |
| 2 | Đang tham gia BIC 2026 (Linh, Quân trong demo) | **Home của cuộc thi** (mục 3.4) |
| 3 | Chưa tham gia cuộc thi nào (tài khoản vừa đăng ký) | Trang cuộc thi như hiện tại |

Không tự nhảy vào Discover: người dùng cần thấy đội và match trước, rồi mới quyết định có tìm thêm không.

### 3.4 Home của cuộc thi (`#/home`)

Ba khối, đúng thứ tự ba việc người dùng hay làm:

```
┌──────────────────────────────────┐
│ BIC 2026 · Còn 28 ngày đăng ký   │
├──────────────────────────────────┤
│ ĐỘI CỦA TÔI                      │  ← 1. đội mình ra sao
│ The Next Wave · 3/4 ●●●○         │
│ (MQ)(HM)(ĐA)  Còn thiếu: Data    │
├──────────────────────────────────┤
│ MATCH                        (2) │  ← 2. có ai match không
│ ★ Team Phoenix match với bạn     │
│   [Bắt đầu nói chuyện →]         │
│ ⏳ Chờ The Next Wave trả lời     │
│ Xem tất cả →                     │
├──────────────────────────────────┤
│ [  Find: tìm thêm  →  ]          │  ← 3. tìm thêm
│ 12 hồ sơ chưa xem                │
└──────────────────────────────────┘
```

Nội dung theo từng người:

| Khối | Linh (chưa có đội) | Quân (trưởng nhóm, 3/4) | Đã đủ đội |
|---|---|---|---|
| Đội của tôi | "Bạn chưa có đội" + vai trò của bạn | Thành viên, số chỗ trống, vai trò còn thiếu (Team Gap có sẵn trong engine) | Đội đủ người, lịch các vòng thi |
| Match | Match hai chiều, đang chờ, đội đã mời mình | Ứng viên match, đang chờ, yêu cầu xin vào đội | Lịch sử match (thu gọn) |
| Find | "Tìm đội" | "Tìm thành viên" | Ẩn, hoặc chỉ còn link nhỏ |

- Mọi số liệu lấy từ state có sẵn: `matchesFor`, `state.queue`, `state.members`, `needsOf` / Team Gap. Không cần dữ liệu mới.
- Bấm vào một match → mở thẳng màn Connection của match đó (`#/match/connect/:id`).

### 3.5 Bấm Find: lúc này mới hỏi tìm gì

```
Bấm Find
 ├─ Lần đầu → Hỏi: "Bạn muốn tìm gì?"
 │              ( ) Tìm đội để tham gia
 │              ( ) Tìm thành viên cho đội mình  (chọn sẵn nếu là trưởng nhóm)
 │           → Sở thích (Preferences): vai trò, mục tiêu, số giờ — có "Bỏ qua"
 │           → Analyzing → Discover
 └─ Lần sau → Vào thẳng Discover, đúng chỗ đang lướt dở
              (đổi lựa chọn: nút "Đổi" trên đầu Discover hoặc Preferences)
```

- Câu hỏi "tìm gì" chính là modal chọn chế độ đã có (`open({ type: 'mode' })` trong `ModalHost.jsx`). Màn Preferences, Analyzing và Discover dùng lại nguyên.
- Nút Find xuất hiện ở: khối 3 của Home, "Find teammates" trên thanh trên, và tab Discover ở thanh tab dưới. Cả ba đều chạy cùng luồng trên.

### 3.6 Thanh điều hướng

- Wordmark và tab đầu → `#/home` khi đã đăng nhập.
- Thanh tab dưới trên điện thoại: **Home · Find · Matches (số đỏ) · Tôi**.
- Chuông thông báo: mở danh sách sự kiện match gần đây (lấy từ `log` của từng match).
- Menu avatar: tên, Đăng xuất. Đổi Linh / Quân vẫn có ở panel Demo.

## 4. Thay đổi kỹ thuật (chỉ frontend)

| File | Việc |
|---|---|
| `src/state/store.jsx` | Thêm `signedIn` vào state (lưu `localStorage`), action `signIn(persona)`, `signOut`, `signUp` (reset Linh về trạng thái mới) |
| `src/App.jsx` | Route `#/login`, `#/signup`, `#/home`. Chưa đăng nhập mà vào `#/home` hoặc `#/match/*` → `#/login?next=…`. Hàm `landingFor(state)` cài bảng mục 3.3. Wordmark, tab dưới, menu avatar |
| `src/screens/Login.jsx` (mới) | Form giả lập + hai tài khoản demo |
| `src/screens/Signup.jsx` (mới) | Tên, email, mật khẩu |
| `src/screens/Home.jsx` (mới) | Ba khối ở mục 3.4 |
| `src/screens/CompetitionDetail.jsx` | Nút "Find your match" dùng chung hàm `startFind()` với các nút Find khác |
| `src/styles/app.css` | Style cho ba màn mới, gồm bản ≤767px và ≤380px theo `docs/MOBILE_UI.md` |
| Panel Demo | Thêm "Đăng xuất" và "Xem như người mới đăng ký" |

Backend, engine và `remote.js` **không đổi**. Ở bản Render, đăng nhập vẫn chỉ đổi `X-User-Id` như bây giờ.

## 5. Các bước làm

| # | Việc | Ước lượng |
|---|---|---|
| 1 | Store: `signedIn`, sign in / out / up; chặn route khi chưa đăng nhập | 0,5 ngày |
| 2 | Màn Login + Signup | 0,5 ngày |
| 3 | Màn Home (ba khối, cho Linh, Quân, đã đủ đội) | 1 ngày |
| 4 | `startFind()` dùng chung, vào thẳng Discover từ lần thứ hai; sửa nav, tab dưới, chuông | 0,5 ngày |
| 5 | Style điện thoại, kiểm thử, cập nhật `HANDOFF.md` và "Suggested demo path" | 0,5 ngày |

Tổng khoảng **3 ngày**.

## 6. Kiểm thử

- **Màn đầu tiên:** đăng nhập Linh → Home; Quân → Home; đăng ký mới → trang cuộc thi; mở link sâu khi chưa đăng nhập → login → đúng link đó.
- **Home:** đúng nội dung cho Linh (chưa đội), Quân (3/4) và sau khi vào đội (đủ người).
- **Find:** lần đầu hỏi "tìm gì" → Preferences → Discover; lần sau vào thẳng Discover đúng chỗ đang lướt; bỏ qua Preferences vẫn vào được.
- **Đếm cú bấm** trên điện thoại 360 × 690 và 393 × 740 cho các việc ở mục 2.
- **Luồng cũ không hỏng:** đi lại "Suggested demo path" trong panel Demo, cả chế độ trình duyệt và chế độ backend.

## 7. Ghi chú

- Đây là đề xuất luồng cho Hustlyspace. Trong sản phẩm thật, Hustlyspace giữ phần tài khoản; Match chỉ cần biết ai đang đăng nhập và người đó đang tham gia cuộc thi nào.
- Nếu sau này cần tài khoản thật: thêm bảng người dùng và API đăng nhập ở backend, đưa người dùng mới vào pool ghép đội, và chuyển SQLite sang Postgres. Phần này **ngoài phạm vi** bản demo.

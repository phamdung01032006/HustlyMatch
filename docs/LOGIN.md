# Trang đăng nhập, đăng ký và Home

Tài liệu này mô tả phần **đã làm** (18/12/2026). Lý do và luồng mong muốn nằm ở `LOGIN_FLOW_PLAN.md`.

> **Đây là đăng nhập giả lập.** Không có tài khoản thật, mật khẩu, token hay Google login. "Đăng nhập" chỉ là chọn một trong hai persona demo, Linh hoặc Quân. Mọi thứ chạy ở frontend, nên dùng được cả trên GitHub Pages (chế độ trình duyệt) lẫn bản Render (chế độ server).

## 1. Các màn

| Đường dẫn | File | Nội dung |
|---|---|---|
| `#/login` | `src/screens/Login.jsx` | Form email + mật khẩu, và hai nút tài khoản demo (Linh · sinh viên chưa có đội, Quân · trưởng The Next Wave) |
| `#/signup` | `src/screens/Signup.jsx` | Tên, email, mật khẩu → "Create account". Không hỏi gì về match |
| `#/home` | `src/screens/Home.jsx` | Màn đầu tiên sau khi đăng nhập: đội của tôi, match, nút Find |

### Đăng nhập (`#/login`)

- **Bấm một tài khoản demo** là đăng nhập luôn vào persona đó.
- **Form email/mật khẩu** cần nhập cả hai ô, nhập gì cũng vào **Linh**. Có dòng nhỏ ghi rõ đây là bản demo, không kiểm tra mật khẩu.
- Có link sâu dạng `#/login?next=/match/matches` thì đăng nhập xong mở đúng trang đó. `next` chỉ nhận đường dẫn nội bộ: `//evil.com`, `https://…`, `/login` và `/signup` đều bị bỏ qua.

### Đăng ký (`#/signup`)

- Engine chỉ ghép được những người có sẵn trong dữ liệu, nên đăng ký **không tạo người mới**. Thay vào đó nó **xoá toàn bộ dữ liệu demo** rồi đăng nhập vào Linh ở trạng thái mới tinh (chưa có sở thích, chưa quyết định gì). Như vậy bạn thấy đúng trải nghiệm của người mới.
- Ở chế độ server, bước xoá này gọi `POST /api/demo/reset`, nên sandbox của trình duyệt đó trên server cũng được đặt lại.
- Tên vừa nhập không được lưu ở đâu. Xong thì mở trang cuộc thi `#/`, vì người mới chưa tham gia cuộc thi nào.

### Home (`#/home`)

Ba khối, theo thứ tự ba việc người dùng hay làm nhất:

| Khối | Linh (chưa có đội) | Quân (đội 3/4) | Đội đã đủ người |
|---|---|---|---|
| **Đội của tôi** | "Bạn chưa có đội" + vai trò mong muốn | Thành viên, số chỗ trống, năng lực còn thiếu (Team Gap) | Đội đủ người + lịch các vòng thi |
| **Match** | Match đang mở (bấm vào thì mở màn Connection), lời quan tâm đang chờ trả lời, hồ sơ đã quan tâm đến mình (bấm vào thì mở hồ sơ) | Như cột Linh, nhưng là ứng viên | Như cột Linh |
| **Find** | "Find a team" + số hồ sơ chưa xem | "Find teammates" | Như cột Linh |

## 2. Quy tắc điều hướng

Các hàm thuần nằm trong `src/state/nav.js` (không phụ thuộc React, test riêng được):

| Hàm | Việc |
|---|---|
| `landingFor(state)` | Linh và Quân → `#/home`. Người khác → `#/` |
| `guardRedirect(path, signedIn)` | Chưa đăng nhập mà vào `#/home` hoặc `#/match/*` → `#/login?next=…` |
| `nextFrom(path)` | Đọc `next` một cách an toàn |
| `afterSignIn(path, state)` | Có `next` thì đi theo `next`, không thì theo `landingFor` |

- **Trang công khai:** `#/`, `#/kit`, `#/login`, `#/signup`.
- **Lần đầu vào trang**, khi chưa có hash, sẽ được chuyển tới `#/login`.
- **Wordmark và tab đầu** trỏ về `#/home` khi đã đăng nhập, về `#/` khi chưa. Trang cuộc thi vẫn vào được qua link "Competition page" trên Home.

## 3. Nút Find (`useStartFind()` trong `src/state/actions.js`)

Một hàm dùng chung cho Home, thanh trên, tab Find trên điện thoại và nút "Find your match" trên trang cuộc thi:

- **Lần đầu** (persona chưa có sở thích và chưa bỏ qua): mở modal "Bạn muốn tìm gì?" → Preferences → Analyzing → Discover.
- **Từ lần sau:** vào thẳng Discover, giữ nguyên chỗ đang lướt dở.
- **Chưa đăng nhập:** chuyển tới `#/login`.

## 4. Thanh điều hướng

- **Máy tính:** menu avatar (tên + Sign out) và chuông thông báo. Chuông mở danh sách tối đa 8 sự kiện match gần nhất, lấy từ `log` của từng match, bấm vào thì mở màn Connection.
- **Điện thoại:** thanh tab dưới **Home · Find · Matches (số đỏ) · Me**. "Me" mở một sheet nhỏ: tên, Preferences, Sign out.
- **Panel Demo:** đổi Linh/Quân (vẫn giữ đăng nhập, chuyển về `#/home`), Sign out, "View as a new sign-up" (giống đăng ký), Reset demo (giữ trạng thái đăng nhập).

## 5. Trạng thái trong store

`src/state/store.jsx` có thêm:

| Trường / action | Ý nghĩa |
|---|---|
| `signedIn` | `true`/`false`, lưu trong `localStorage` (`hustly-match/v1`) cùng phần state còn lại |
| `signIn` (persona) | Đặt `signedIn = true` và đổi persona |
| `signOut` | Đặt `signedIn = false`. Không xoá dữ liệu demo |
| `reset` | Như cũ, nhưng giữ `signedIn` |

- `signIn` và `signOut` chỉ tồn tại trên trình duyệt: `requestFor` trong `remote.js` trả về `null` cho chúng, nên không gửi gì lên server.
- Khi nhận state từ server, `signedIn` vẫn giữ nguyên, vì server không trả trường này.
- State cũ lưu từ trước khi có tính năng này không có `signedIn`, nên lần đầu mở lại sẽ thấy trang đăng nhập một lần.

## 6. Kiểm tra đã làm và còn thiếu

**Đã kiểm tra:**
- `npm run build` chạy được.
- Script Node kiểm tra reducer và `nav.js`: chuyển trạng thái đăng nhập, đăng xuất, đăng ký; nhận state từ server vẫn giữ `signedIn`; điều hướng sau khi chặn trang; `next` từ chối link lạ.
- Render thử Login, Signup và Home phía server cho Linh, Quân (3/4), Quân (đủ đội), và Linh sau khi vào Team Phoenix.
- 869 test backend vẫn qua.

**Chưa kiểm tra:**
- **Chưa bấm thử trên trình duyệt thật.** Còn phải xem bố cục ở ≤767px và ≤380px, đếm số cú bấm theo `LOGIN_FLOW_PLAN.md` §2, và thời điểm chuyển hướng lúc vừa mở trang.
- Trên điện thoại chuông vẫn bị ẩn như trước. Sự kiện match xem qua tab Matches.

## 7. Nếu sau này cần tài khoản thật

Ngoài phạm vi bản demo. Hướng đi đã thử và chạy được (chưa đưa vào code):
- Bảng `accounts` với mật khẩu băm PBKDF2-SHA256, token ngẫu nhiên (chỉ lưu hash), hết hạn sau 30 ngày, giới hạn số lần đăng nhập sai.
- Mỗi tài khoản có sandbox riêng. Đội giả lập "quan tâm lại" khi điểm hợp ≥ 70.
- Backend chạy được với Postgres (`DATABASE_URL`), vì SQLite trên Render gói free bị xoá mỗi lần server ngủ.

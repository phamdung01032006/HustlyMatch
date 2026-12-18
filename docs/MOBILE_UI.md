# Giao diện điện thoại

Commit `b23e87e` ("sửa lại giao diện trên mobile"). Mục tiêu: trên điện thoại, **mỗi màn hình vừa một khung nhìn**. Riêng màn Discover, cả thẻ match phải nằm gọn phía trên thanh hành động, không cần cuộn.

Kích thước dùng để canh:

| Máy | Kích thước | Phần nhìn thấy trong trình duyệt |
|---|---|---|
| iPhone 15 | 393 × 852 | ~740 px (Safari) |
| Galaxy S23 | 360 × 780 | ~690 px (Chrome) |

Tất cả thay đổi nằm cuối [`src/styles/app.css`](../src/styles/app.css), trong hai khối `@media`. Desktop và tablet không đổi.

- `@media (max-width: 767px)`: điện thoại nói chung
- `@media (max-width: 380px)`: điện thoại nhỏ (Galaxy S23, iPhone SE / mini)

## 1. Chữ và nút (≤ 767px)

- **Cỡ chữ giảm một bậc.** Ghi đè các token `--t-*` trong `:root`. Ví dụ `--t-display-xl` còn 44px, `--t-h1` còn 25px, `--t-body` còn 14px, `--t-label` còn 10px. `body` còn 14px.
- **Nút vẫn dễ bấm.** `.btn` cao 40px, `.btn--lg` 46px, `.btn--sm` 34px, nút icon `.ibtn` 40 × 40. Nút chính không thấp hơn 40px.
- Chip, badge, link, nút chọn (`.seg`), tile, avatar, bảng thông số (`.specs`) và slab đều thu nhỏ padding và cỡ chữ theo.

## 2. Khung ứng dụng

- **Thanh trên** thấp hơn: `--nav-h` = 54px. Wordmark 17px, công tắc sáng/tối 30px, avatar 30px.
- **Thanh tab dưới** cao 56px cộng thêm vùng an toàn của iPhone (`env(safe-area-inset-bottom)`).
- **Chip Demo chuyển lên thanh trên**, nằm bên trái công tắc sáng/tối, để không che nội dung. Nút "New" trên thanh trên bị ẩn.
- Lề trang: `.page` dưới 96px, `.match-main` dưới 150px để nội dung không bị thanh hành động và thanh tab che.

## 3. Discover

- **Tiêu đề gọn:** tiêu đề và nút đổi kiểu xem nằm cùng một hàng.
- **Nút đổi kiểu xem chỉ còn icon.** Chữ vẫn còn trong HTML (ẩn bằng kỹ thuật visually-hidden), nên trình đọc màn hình vẫn đọc được tên nút.
- **Nút Preferences ẩn ở đây**, vì đã có trong thanh tab.
- **Ẩn khối "Why" riêng cho mobile** (`.mobile-why`). Bấm vào điểm số hoặc "How this score works" sẽ mở cùng bảng giải thích.

## 4. Thẻ match (bento sắp lại)

Lưới mới có 3 cột (`84px | phần còn lại | 50px`):

```
┌────────────────────────┬──────┐
│ Tên, slot              │ tile │
├──────┬─────────────────┴──────┤
│ Điểm │ Why you match          │
├──────┴────────────────────────┤
│ Skills: cần / đội đã có       │
├───────────────────────────────┤
│ 3 ô thông số                  │
├───────────────────────────────┤
│ Footer                        │
└───────────────────────────────┘
```

- **Why you match chỉ hiện bằng chứng đầu tiên.** Các bằng chứng còn lại nằm trong bảng giải thích, bấm một lần là thấy.
- **Ẩn mục "Worth discussing"** (`.mcard__disc`). Nó vẫn có trong bảng giải thích.
- Dòng thông tin (`.mc-kv`) chỉ một dòng, chữ dài bị cắt bằng dấu "…".
- Điểm số 36px, tên 19px, câu tóm tắt 14.5px.

## 5. Thanh hành động

- **Một hàng, không bao giờ rộng hơn màn hình.** Lưới `40px | 1fr | 1fr | 1.5fr`: Hoàn tác, Bỏ qua, Lưu, Interested (nút Interested rộng nhất).
- Nằm ngay trên thanh tab (`bottom: 60px` + vùng an toàn).
- Nút cao 44px.

## 6. Các màn khác (≤ 767px)

- **Trang cuộc thi:** 3 ô thông số của hero nằm ngang một hàng thay vì xếp dọc. Tiêu đề, số liệu, mảnh ghép, các bước "How it works" và ticker đều nhỏ lại.
- **Chọn chế độ (modal):** padding và tile gọn hơn.
- **Preferences:** tiêu đề 34px, form padding 16px, nút vai trò cao 36px, tile mục tiêu nhỏ lại.
- **Màn match thành công:** sân khấu cao 148px, thẻ 104 × 104.
- **Bảng giải thích, My matches, danh sách, trang kết nối:** chữ và padding nhỏ lại (điểm lớn 56px, stepper 11px, nút Facebook 40px).

## 7. Điện thoại nhỏ (≤ 380px)

- Chip Demo bỏ icon, chỉ còn chữ.
- Thẻ match: cột `76px | phần còn lại | 46px`, tên 18px, điểm 32px, các ô thu thêm padding.
- Ô thông số của thẻ tối đa 2 dòng, dài hơn thì cắt bằng "…".
- Thanh hành động: nút Bỏ qua và Lưu bỏ icon, chỉ còn chữ.

## 8. Font

Cùng commit này, font chuyển từ tự host (`@fontsource`) sang **Google Fonts**, khai báo trong [`index.html`](../index.html):

- Bricolage Grotesque 600–800, Be Vietnam Pro 400/500/600/700, JetBrains Mono 500.
- Trình duyệt chỉ tải bộ ký tự Latin / tiếng Việt mà trang dùng, nên tải nhanh hơn trên điện thoại.
- Đã gỡ 3 gói `@fontsource` khỏi `package.json` và bỏ import trong `src/main.jsx`. Token `--font-display` đổi tên thành `'Bricolage Grotesque'`.
- Không có mạng thì giao diện dùng font hệ thống.

## Cách kiểm tra

1. `npm run dev`, mở trên Chrome.
2. F12 → bật Device Toolbar (Ctrl+Shift+M) → chọn **iPhone 14 Pro Max / iPhone 15** và **Galaxy S20 Ultra** hoặc nhập tay 360 × 690.
3. Vào Discover: cả thẻ match phải nằm trên thanh hành động, không có thanh cuộn ngang.
4. Kiểm tra thêm trang cuộc thi, Preferences, My matches, màn match thành công, cả nền tối và nền sáng.

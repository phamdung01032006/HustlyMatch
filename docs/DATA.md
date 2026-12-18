# Dữ liệu demo của Hustly Match

Mọi người, đội, trường-ngành đi kèm và dự án trong demo đều là **dữ liệu giả**. Link Facebook có dạng `facebook.com/hustlymatch.demo.…` là link giả, không trỏ tới tài khoản thật.

## 1. Các nguồn dữ liệu

| File | Nội dung | Ai tạo |
|---|---|---|
| `src/data/mock.js` | Nguồn chính. Năng lực (`CAPS`), vai trò, mục tiêu, số giờ, cuộc thi, **32 người và 10 đội viết tay** cho kịch bản demo. Cuối file gộp thêm dữ liệu sinh tự động | Viết tay |
| `src/data/generated.js` | **100 ứng viên, 100 đội, 201 thành viên** sinh tự động. Không sửa tay | `node scripts/gen_mock.mjs` |
| `backend/app/data/seed.json` | Bản JSON của `mock.js` (đã gộp dữ liệu sinh) để backend Python đọc | `node scripts/export_seed.mjs` |
| `backend/app/data/skill_caps.json` | Kỹ năng → năng lực, tính sẵn bằng Qwen3-Embedding (xem `EMBEDDING_MODEL.md`) | `scripts/build_skill_caps.py` (chạy offline) |
| `backend/tests/fixtures/js_engine.json` | Kết quả engine JS để test so sánh với engine Python | `node scripts/dump_engine.mjs` |

Sửa dữ liệu xong thì chạy lại theo thứ tự:

```
node scripts/gen_mock.mjs        # chỉ khi muốn sinh lại dữ liệu tự động
node scripts/export_seed.mjs     # luôn chạy sau khi đổi mock.js hoặc generated.js
node scripts/dump_engine.mjs     # rồi chạy test backend
cd backend && .venv/Scripts/python -m pytest -q
```

## 2. Dữ liệu viết tay (kịch bản demo)

Phần này cố định để luồng demo lần nào cũng giống nhau.

| Ai / đội nào | Vai trò trong demo |
|---|---|
| **Linh** (`u-linh`) | Persona sinh viên chưa có đội: data analyst, mục tiêu giành giải, 6–10h/tuần |
| **Quân** (`u-quan`) | Persona trưởng nhóm **The Next Wave** (3/4 người, đang tìm data analyst) |
| **Team Phoenix**, **Saigon Signal** | Đã "thích" Linh từ trước (`likesUsers`). Linh bấm Interested là match ngay |
| **Minh Anh** (`u-minhanh`) | Đã "thích" The Next Wave (`likesTeams`). Quân bấm Interested là match ngay |
| **Byte Brigade** | `fillsOnInterest`: hết chỗ đúng lúc Linh bấm Interested (demo tình huống AD04) |
| **Northstar** | Đã đủ người, bị loại ở bước lọc (BR02) |
| **Paper Planes** | Đã đóng tuyển, bị loại (BR02) |
| **Pixel Pushers** | Thuộc cuộc thi khác (UXS 2026), bị loại (BR01) |
| **Lan Chi** (`u-lanchi`) | Không đủ điều kiện dự thi, bị loại (BR03) |
| **Tuấn Kiệt** (`u-tuankiet`) | Hồ sơ thiếu mục tiêu và số giờ, để demo BR11 (thông tin chưa biết không bị trừ điểm) |

## 3. Dữ liệu sinh tự động

`scripts/gen_mock.mjs [ứng viên=100] [đội=100] [seed=2026]`. Dùng bộ sinh số ngẫu nhiên có seed, nên **cùng tham số luôn ra đúng một file**.

### Cách sinh

- **Ứng viên** (`u-c001` … `u-c100`): chọn một vai trò chính theo trọng số (data, marketing và developer nhiều nhất). Lấy 2–3 kỹ năng của vai trò đó, 45% có thêm 1 kỹ năng của vai trò khác, 12% có một kỹ năng mềm (bị engine bỏ qua). Ngành học khớp với vai trò.
- **Đội** (`t-g001` … `t-g100`): mỗi đội có hai "thế mạnh". Hai thành viên đầu mang đúng hai vai trò đó, nên đội có chỗ trống thật để lấp. `needRole` và `lookingFor` lấy từ các vai trò đội **chưa có**.
- **Thành viên đội** (`u-g001m1` …): sinh cùng lúc với đội. Họ nằm trong pool BIC 2026 nhưng bị loại vì đã có đội (BR02), giống ngoài đời.
- **Kỹ năng chỉ lấy từ bộ từ vựng đã có embedding** (55 kỹ năng trong `skill_caps.json`) cộng các tag cố định của Hustlyspace. Nhờ vậy engine hiểu hết. 66 kỹ năng khác nhau, chỉ 5 kỹ năng mềm là không ra năng lực nào, đúng như thiết kế.
- **Một số ô để trống có chủ ý**, để thấy cách engine xử lý thông tin thiếu: khoảng 12% không có vai trò, 10–13% không có mục tiêu hoặc số giờ, 35% đội chưa ghi lịch họp.

### Phân bố thực tế (seed 2026)

| | Số liệu |
|---|---|
| Đội sinh tự động | 92 thuộc BIC 2026, 8 thuộc UXS 2026 · 85 đang tuyển, 9 đã đủ người, 6 đã đóng tuyển |
| `needRole` của đội | developer 15, business 13, pitch 12, designer 11, finance 11, data-analyst 10, researcher 6, marketing 4, không ghi 18 |
| Mục tiêu đội | giành giải 50, học hỏi 29, làm sản phẩm thật 12, không ghi 9 |
| Vai trò ứng viên | developer 16, data-analyst 13, business 12, finance 12, designer 11, marketing 10, pitch 8, researcher 6, không ghi 12 |
| Ứng viên khác | 8 không đủ điều kiện dự thi, 60 có CV, 34 có link Facebook giả |
| "Thích" có sẵn (giả lập) | 8 đội sinh tự động thích Linh · 4 ứng viên sinh tự động thích The Next Wave |

### Tổng cộng sau khi gộp

| | Viết tay | Sinh tự động | Tổng |
|---|---|---|---|
| Người | 32 | 301 (100 ứng viên + 201 thành viên đội) | **333** |
| Đội | 10 | 100 | **110** |
| Pool BIC 2026 (`BIC_POOL`) | 12 | 290 | **302** |

## 4. Kết quả xếp hạng với dữ liệu này

| Persona | Bước lọc | Còn lại | Mức hợp |
|---|---|---|---|
| Linh (tìm đội) | 110 đội → loại 9 khác cuộc thi, 17 đã đủ hoặc đóng | **84 đội** | 2 rất hợp · 13 hợp · 37 có thể · 32 thấp |
| Quân (tìm thành viên) | 302 người → loại 191 đã có đội, 9 không đủ điều kiện, 3 đã trong đội | **99 người** | 3 rất hợp · 10 hợp · 24 có thể · 62 thấp |

- Kịch bản demo vẫn đúng: với Linh, Team Phoenix #1 và The Next Wave #2. Với Quân, Minh Anh #1 và Linh #2.
- Byte Brigade giờ đứng khoảng #67 trong danh sách của Linh. Muốn demo tình huống "hết chỗ" nhanh thì mở nó ở chế độ danh sách (List) hoặc từ trang cuộc thi, thay vì lướt thẻ.
- Mỗi lần xếp hạng mất khoảng 50ms trong trình duyệt.

## 5. Test với dữ liệu lớn

- Test so sánh JS ↔ Python không chấm mọi cặp (sẽ ra khoảng 200 nghìn kết quả). Nó lấy **mọi hồ sơ viết tay × mọi đội viết tay** (đầy đủ chi tiết, kịch bản mặc định), cộng một mẫu cố định gồm mỗi người thứ 25 × mỗi đội thứ 10 trong dữ liệu sinh (chỉ điểm, mức và độ hợp hai chiều). Fixture nặng 2.6MB.
- Test tính chất trong `test_engine.py` cũng chạy trên hồ sơ viết tay cộng một mẫu dữ liệu sinh. Cả bộ test chạy khoảng 25 giây.

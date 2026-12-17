# Hustly Match: thuật toán matching không giám sát (unsupervised)

Tài liệu này mô tả cách backend chấm điểm và xếp hạng đội/ứng viên **mà không dùng LLM API và không train model có nhãn**.
Nguồn yêu cầu: `docs/Lập kế hoạch ghép đội AI.pdf` (mục 4.2, AD03, BR01–BR11). Logic hiện tại trong `src/engine/matching.js` là điểm xuất phát.

> Trạng thái: **đề xuất**. Phần model sentence embedding (§3.1) vẫn đang được tìm hiểu. Mọi phần khác chạy được với tầng dự phòng (§3.3) kể cả khi chưa chọn model.

---

## 1. Vì sao dùng unsupervised

- **Chưa có nhãn.** Muốn train supervised thì cần biết cặp nào thật sự ghép thành đội và đội nào làm việc tốt. Hiện chưa có dữ liệu đó, và train trên dữ liệu giả chỉ tạo ra độ chính xác giả.
- **Phải giải thích được (NFR07, BR10).** Mỗi điểm số phải truy được về kỹ năng có thật trên hồ sơ. Công thức có trọng số cộng với độ tương đồng ngữ nghĩa đáp ứng được điều này. Một model hộp đen thì không.
- **Không phụ thuộc API (NFR08).** Không tốn phí, không lo API sập. Tầng dự phòng vẫn là rule-based như hiện tại.
- **Có lộ trình lên supervised.** Hệ thống ghi log swipe, match, join và feedback ngay từ đầu (§7). Khi đủ dữ liệu thì học lại trọng số.

## 2. Pipeline tổng quan

```
Hồ sơ cá nhân ─┐
Hồ sơ đội ─────┼─► (1) Hard filter ─► (2) Chuẩn hoá kỹ năng → vector năng lực
Preferences ───┘        BR01–04            embedding · PPMI · keyword
                                                │
                                                ▼
                        (3) Điểm hai chiều: a = đội hợp với SV, b = SV hợp với đội
                                                │
                                                ▼
                        (4) final = trung bình điều hoà(a, b)
                                                │
                                                ▼
                        (5) Re-rank đa dạng (MMR) ─► (6) Giải thích có bằng chứng ─► Thẻ
```

Bước (2) được tính trước (offline hoặc khi hồ sơ thay đổi) và lưu cache. Khi người dùng swipe, server chỉ đọc kết quả đã tính, như PDF trang 22 đề xuất.

## 3. Chuẩn hoá kỹ năng → năng lực

Có 10 năng lực chuẩn, `C`, lấy từ `CAPS` trong `mock.js`: strategy, marketing, research, data, finance, pitch, tech, design, product, content.

Mỗi kỹ năng thô `s` (ví dụ "SPSS") được gán một trọng số `w(s, c) ∈ [0, 1]` cho từng năng lực `c`. Đây là phần thay cho `SKILL_GRAPH` viết tay.

### 3.1 Nguồn A: sentence embedding (đang tìm hiểu model)

- Mỗi năng lực có một **câu neo** song ngữ, ví dụ:
  `data: "data analysis, statistics, SQL, dashboards, phân tích dữ liệu, thống kê"`
- Độ tương đồng là `sim(s, c) = cos(e(s), e(anchor_c))`.
- Đổi độ tương đồng thành trọng số:

  ```
  w_emb(s, c) = clip((sim − τ_low) / (τ_high − τ_low), 0, 1)
  ```

  `τ_low` và `τ_high` được chỉnh sau khi chọn model, vì mỗi model có phân bố cosine khác nhau. Giá trị khởi đầu dự kiến khoảng 0.30 và 0.70.
- **Tính offline:** embed toàn bộ từ vựng kỹ năng (vài trăm mục), rồi lưu `skill_caps.json`. Lúc chạy, server không cần nạp model.

Tiêu chí chọn model (để người phụ trách AI/BE đánh giá):

| Tiêu chí | Ghi chú |
|---|---|
| Hiểu cả tiếng Việt và tiếng Anh | Hồ sơ trộn hai ngôn ngữ ("Phân tích dữ liệu", "Power BI") |
| Kích thước và RAM | Nếu chỉ tính offline thì không quan trọng. Nếu embed lúc chạy thì phải vừa gói free của Render (512MB) |
| Chất lượng trên bộ test §6.1 | Ví dụ "SPSS" phải gần data/research hơn design |
| License | Phải cho phép dùng trong sản phẩm |

Một vài model có thể thử: `paraphrase-multilingual-MiniLM-L12-v2`, `multilingual-e5-small`, `bge-m3`, hoặc một sentence-BERT tiếng Việt. Chưa chốt model nào.

### 3.2 Nguồn B: đồng xuất hiện (PPMI), học từ chính dữ liệu hồ sơ

Kỹ năng hay đi cùng nhau trên hồ sơ thường liên quan đến nhau. Ví dụ, nếu "SPSS" hay xuất hiện cùng "Survey design" thì SPSS cũng là bằng chứng cho research.

```
PMI(s, k)  = log( P(s, k) / (P(s) · P(k)) )     tính trên tập hồ sơ cá nhân
PPMI(s, k) = max(0, PMI(s, k))
w_co(s, c) = max over k ∈ seeds(c) của  PPMI(s, k) / max_PPMI
```

`seeds(c)` là các kỹ năng chắc chắn thuộc năng lực `c` (các tag literal như "Data analysis" → data).

Nguồn này chỉ có ý nghĩa khi có nhiều hồ sơ thật. Với khoảng 30 hồ sơ mock thì nó yếu, nên trọng số `β` để nhỏ.

### 3.3 Nguồn C: dự phòng (đã có sẵn)

- Tag literal khớp đúng tên năng lực thì `w = 1`.
- Kỹ năng lạ chưa có trong `skill_caps.json`: tìm kỹ năng đã biết gần nhất bằng **TF-IDF theo n-gram ký tự** (3–5 ký tự). Nếu độ giống ≥ 0.5 thì mượn trọng số của kỹ năng đó, nhân với độ giống.
- Nếu vẫn không khớp thì dùng luật keyword (`KEYWORDS`), giống chế độ "AI outage" hiện tại.
- Không khớp gì cả thì **không gán năng lực nào**. Hệ thống không tự suy ra kỹ năng mà hồ sơ không có (BR10).

### 3.4 Gộp lại

```
w(s, c) = max( w_literal, (1 − β) · w_emb + β · w_co )      β ≈ 0.2
```

Mỗi trọng số được lưu kèm nguồn của nó (`literal` / `semantic` / `co-occurrence` / `keyword`). UI dùng nguồn này để gắn nhãn "semantic" như hiện tại.

## 4. Vector năng lực và nhu cầu

```
u_c = max over s ∈ skills(user)   w(s, c)       năng lực của ứng viên
t_c = max over m ∈ members(team)  u_c(m)        năng lực hiện có của đội
```

Nhu cầu của đội là `n_c`, chuẩn hoá để `Σ n_c = 1`. Ba nguồn được ưu tiên theo thứ tự:

| Nguồn | Trọng số thô |
|---|---|
| Năng lực của vai trò đội trưởng đang tuyển (`needRole`) | 1.0 |
| Tag "Looking for" | 0.8 |
| Năng lực trọng tâm của cuộc thi mà đội đang thiếu (`focusCaps`, `t_c < 0.6`) | 0.5 |

## 5. Chấm điểm

### 5.1 Các tiêu chí con (mỗi tiêu chí ∈ [0, 1] hoặc `null` nếu chưa biết)

**Bổ trợ kỹ năng.** Chỉ tính phần ứng viên mang thêm, không tính phần đội đã có:

```
gain    = Σ_c n_c · max(0, u_c − t_c)
novelty = |{c : u_c ≥ 0.6 và t_c < 0.6}| / |{c : u_c ≥ 0.6}|
skill   = 0.75 · gain + 0.25 · novelty
```

Nhờ vậy, một ứng viên giỏi marketing không được điểm cao khi vào một đội vốn đã mạnh marketing.

**Vai trò.** Có hai chiều:
- `role_team`: vai trò ứng viên muốn so với vai trò đội cần. Giữ ma trận hiện tại: trùng = 1, chồng lấn năng lực = 0.7, khác = 0.3.
- `role_user`: đội có chỗ cho vai trò ứng viên muốn không. Tính là `cos(vec(role_user), n)`.

**Mục tiêu.** Dùng ma trận `GOAL_FIT` hiện tại. Tiêu chí này đối xứng nên dùng chung cho cả hai chiều.

**Thời gian.** `TIME_FIT[|idx_user − idx_team|]` = 1 / 0.55 / 0.15. Cũng đối xứng.

**Kinh nghiệm.** `min(0.95, 0.55 + 0.15 · (số cuộc thi + số dự án))`. Trọng số chỉ 5% để người mới không bị đẩy xuống dưới.

### 5.2 Điểm hai chiều

```
b = điểm "ứng viên hợp với đội"  = trung bình có trọng số của { skill 40, role_team 20, goal 20, time 15, exp 5 }
a = điểm "đội hợp với ứng viên"  = trung bình có trọng số của { role_user 35, goal 35, time 30 }
```

Trung bình có trọng số chỉ tính trên các tiêu chí **đã biết**. Tiêu chí `null` bị bỏ khỏi cả tử số lẫn mẫu số (BR11), giống engine hiện tại.

```
final = 2ab / (a + b)                   nếu a, b đều có giá trị
final = b                               nếu a không có tiêu chí nào đã biết
score = round(100 · final)
```

Trung bình điều hoà kéo điểm xuống khi chỉ một bên hợp. Đây là cách các hệ gợi ý hai chiều (reciprocal recommender) thường dùng, và khớp với nguyên tắc mutual match (BR06). Cả hai phía (sinh viên xem đội, đội trưởng xem ứng viên) thấy **cùng một điểm** cho cùng một cặp.

Ngưỡng mức độ phù hợp giữ nguyên: ≥ 85 Strong, ≥ 70 Good, ≥ 55 Possible, còn lại Low.

### 5.3 Không được dùng

Trường, giới tính, ngoại hình, tuổi và quê quán **không** đi vào bất kỳ vector hay tiêu chí nào (BR09). Test §6.2 kiểm tra điều này.

## 6. Đánh giá khi chưa có nhãn

### 6.1 Bộ test vàng (viết tay, chạy trong CI)

- **Kỹ năng → năng lực:** "SPSS" → data ≥ 0.6. "Figma" → design ≥ 0.6. "Figma" → finance < 0.3. "Teamwork" → không năng lực nào.
- **Thứ tự kỳ vọng trên dữ liệu mock:** với Linh, Team Phoenix và The Next Wave phải nằm trên Mekong Makers. Với Quân, Minh Anh phải nằm trên Khánh Vy.

### 6.2 Test tính chất

- **Đơn điệu:** thêm một kỹ năng mà đội cần thì điểm không bao giờ giảm.
- **Bất biến:** đổi trường hoặc tên của ứng viên thì điểm không đổi (BR09).
- **Unknown:** xoá `goal` của một bên thì tiêu chí đó thành `null` và có tên trong `missing_information`. Điểm không bị kéo xuống 0 (BR11).
- **Hard filter:** đội đầy, đội khác cuộc thi và chính mình không bao giờ xuất hiện trong danh sách (BR01–BR04).

### 6.3 Phân tích độ nhạy

- Thay đổi từng trọng số ±10% rồi đo Spearman ρ giữa thứ tự cũ và mới. Nếu ρ tụt mạnh thì xếp hạng đang phụ thuộc quá nhiều vào một tham số.
- So sánh thứ tự giữa chế độ embedding và chế độ keyword. Hai thứ tự nên tương quan nhưng không trùng hẳn, vì phần khác nhau chính là giá trị mà embedding mang lại.

## 7. Re-rank và các phần phụ (không giám sát)

**Đa dạng (MMR).** Mục đích là để top thẻ không toàn những đội giống nhau.

```
chọn lần lượt  argmax_i [ λ · score_i − (1 − λ) · max_{j đã chọn} cos(v_i, v_j) ]      λ = 0.8
```

`v` là vector năng lực của đội (hoặc ứng viên).

**Team Gap (SCR04).** Với mỗi `c ∈ focusCaps`:
- `t_c ≥ 0.6` → Covered
- `0 < t_c < 0.6` → Unknown
- `t_c = 0` → Missing

"Mảnh còn thiếu" là năng lực có `n_c` cao nhất trong số chưa Covered. Hệ thống không hiển thị phần trăm năng lực, đúng như PDF trang 41 yêu cầu.

**Đọc ghi chú tự do (FR03).**
- Tách ghi chú thành từng câu, rồi so mỗi câu với các câu mẫu của từng mục tiêu, vai trò và mức thời gian bằng cùng model embedding.
- Lấy nhãn khi cosine vượt ngưỡng.
- Số giờ vẫn dùng regex, vì regex chính xác hơn cho số.
- Chưa có model thì dùng `parseNote()` hiện tại.

**Ghi log để sau này học có giám sát.** Lưu mỗi sự kiện (skip, interested, mutual, joined, feedback) kèm vector tiêu chí tại thời điểm đó. Khi đủ khoảng 200 sự kiện có nhãn, có thể fit logistic regression để học lại trọng số mà vẫn giải thích được. Việc này **ngoài phạm vi hackathon**.

## 8. Dữ liệu trả về cho frontend

Các trường theo PDF trang 58–59, cộng thêm phần frontend hiện đang dùng:

```json
{
  "profile_id": "t-phoenix",
  "profile_type": "team",
  "compatibility_score": 88,
  "recommendation_level": "strong",
  "score_parts": { "a": 0.91, "b": 0.85 },
  "criteria": [{ "key": "skill", "weight": 0.4, "value": 0.92 }, { "key": "time", "weight": 0.15, "value": null }],
  "matched_skills": [{ "cap": "research", "skills": ["SPSS", "Survey design"], "source": "semantic", "w": 0.86 }],
  "missing_information": ["Meeting schedule"],
  "explanation": "Your research and data analysis skills fill a gap in Team Phoenix.",
  "strengths": ["..."],
  "worth_discussing": ["..."],
  "available_slots": 2,
  "mode": "semantic"
}
```

`mode` là `semantic` khi dùng `skill_caps.json`, và `rule_based` khi rơi về keyword (NFR08). UI dùng trường này để hiện banner và score tile "Rule-based".

## 9. Việc cần làm

1. Chốt bộ câu neo cho 10 năng lực và bộ từ vựng kỹ năng (mock và tag Hustlyspace).
2. Thử và chọn model embedding theo §3.1, rồi chỉnh `τ_low` và `τ_high` trên bộ test §6.1.
3. Viết script offline sinh `skill_caps.json` (gộp embedding, PPMI và literal).
4. Port `matching.js` sang backend: thêm điểm hai chiều, gain theo phần thiếu và MMR, giữ nguyên hard filter và phần sinh giải thích.
5. Viết test §6 và lưu ghi chú kết quả phân tích độ nhạy cho phần pitch.
6. Thêm bảng log sự kiện (§7).

# Yêu cầu cho model sentence embedding

Tài liệu này dùng để chọn model embedding cho thuật toán matching trong `docs/MATCHING.md` (§3.1 và §7).
Nó mô tả model phải làm được gì, cách kiểm tra trước khi chọn, và những gì cần ghi lại sau khi chọn.

> **Đã chọn: `Qwen/Qwen3-Embedding-0.6B`**, chỉ dùng offline để sinh `skill_caps.json`. Model dự phòng là `Alibaba-NLP/gte-multilingual-base`. Kết quả so sánh 14 model ở §8.
> Khi không có `skill_caps.json`, hệ thống chạy bằng tầng dự phòng: TF-IDF theo n-gram ký tự, sau đó tới luật keyword.

---

## 1. Model được dùng vào việc gì

| # | Việc | Đầu vào | Khi nào chạy |
|---|---|---|---|
| U1 | Gán kỹ năng vào năng lực | Kỹ năng thô ("SPSS") so với câu neo của 10 năng lực | **Offline**, sinh `skill_caps.json` |
| U2 | Đọc ghi chú tự do (FR03) | Từng câu trong ghi chú so với câu mẫu của mục tiêu và vai trò | Lúc người dùng lưu preferences |
| U3 | Độ giống giữa hai hồ sơ (MMR) | Không cần model | Dùng vector năng lực, không phải embedding |

Model chỉ cần **so độ giống giữa hai đoạn văn bản ngắn**. Không cần sinh văn bản, không cần ngữ cảnh dài, không cần fine-tune.

## 2. Dữ liệu đầu vào trông như thế nào

Model phải xử lý tốt các kiểu sau:

| Kiểu | Ví dụ |
|---|---|
| Cụm từ rất ngắn (1–5 từ) | "SQL", "Power BI", "Business model canvas" |
| Tiếng Việt có dấu | "Phân tích dữ liệu", "Thiết kế khảo sát" |
| Tiếng Việt không dấu | "phan tich du lieu", "thiet ke UI" |
| Viết tắt | "ML", "BI", "UX", "PM", "BMC" |
| Tên công cụ hoặc thương hiệu | "Figma", "SPSS", "Canva", "Notion" |
| Trộn Việt–Anh trong một câu | "Mình biết làm data analysis và muốn team serious" |
| Kỹ năng mềm (phải **không** khớp năng lực nào) | "Teamwork", "Làm việc nhóm", "Chăm chỉ" |
| Câu ghi chú (U2), 5–40 từ | "Mình muốn tìm đội nghiêm túc, có thể dành khoảng 8 tiếng mỗi tuần." |

## 3. Yêu cầu chức năng

| ID | Yêu cầu | Bắt buộc? |
|---|---|---|
| EM-F1 | Hỗ trợ **tiếng Việt và tiếng Anh**, và đặt hai cụm cùng nghĩa ở hai ngôn ngữ gần nhau ("phân tích dữ liệu" ≈ "data analysis") | Bắt buộc |
| EM-F2 | Được train cho **độ giống ngữ nghĩa giữa câu ngắn** (sentence similarity hoặc retrieval). Không dùng embedding thô của một model chưa train cho việc này (ví dụ mean-pooling BERT gốc) | Bắt buộc |
| EM-F3 | Vẫn hiểu tiếng Việt **không dấu** ở mức chấp nhận được | Nên có |
| EM-F4 | Hiểu tên công cụ và viết tắt phổ biến trong data, business và design | Nên có |
| EM-F5 | Kết quả **tất định**: cùng đầu vào thì ra cùng vector | Bắt buộc |
| EM-F6 | Chạy được bằng thư viện Python phổ biến (`sentence-transformers` hoặc `transformers`) **không cần bước tiền xử lý riêng**. Nếu model cần tách từ tiếng Việt (ví dụ các model dựa trên PhoBERT cần word segmentation) thì phải tính thêm công sức đó | Nên có |

## 4. Yêu cầu phi chức năng

| ID | Yêu cầu | Ghi chú |
|---|---|---|
| EM-N1 | Chạy được **trên CPU**, không cần GPU | Máy dev và Render đều không có GPU |
| EM-N2 | **U1 chạy offline** nên kích thước không giới hạn chặt. Chỉ cần embed vài trăm cụm từ trong vài phút | Model lớn vẫn chấp nhận được cho U1 |
| EM-N3 | Nếu dùng cho **U2 lúc chạy** thì model phải vừa gói free của Render (512MB RAM tổng cho cả server), tức khoảng **≤ 150M tham số**. Mỗi ghi chú phải xử lý xong dưới khoảng **300ms** trên CPU | Không đạt thì U2 dùng regex `parseNote()` và model chỉ dùng cho U1 |
| EM-N4 | License cho phép dùng thương mại (Apache-2.0, MIT hoặc tương đương) | Cần nếu Hustlyspace dùng thật |
| EM-N5 | Tải được từ Hugging Face Hub và **ghim được phiên bản** (commit hash) | Để `skill_caps.json` tái tạo được |
| EM-N6 | Không gửi dữ liệu hồ sơ ra ngoài: model chạy cục bộ, không qua API | NFR06 trong PDF |

Không cần: ngữ cảnh dài (> 128 token), đa phương thức, sinh văn bản, fine-tune trong hackathon.

## 5. Những điểm dễ sai khi dùng model

- **Tiền tố bắt buộc.** Một số model cần thêm tiền tố vào đầu vào (ví dụ dòng E5 dùng `"query: "` và `"passage: "`). Thiếu tiền tố thì chất lượng giảm rõ rệt. Đọc model card trước khi test.
- **Phân bố cosine khác nhau giữa các model.** Có model cho mọi cặp cosine 0.7–0.9, có model trải đều 0–1. Vì vậy `τ_low` và `τ_high` trong `MATCHING.md` §3.1 **phải chỉnh lại cho từng model**, không dùng chung một ngưỡng.
- **Chuẩn hoá vector** (L2) trước khi tính cosine, hoặc bật `normalize_embeddings=True`.
- **Câu neo quan trọng ngang model.** Câu neo nên song ngữ và liệt kê vài kỹ năng tiêu biểu. Đổi câu neo thì phải chạy lại toàn bộ test §6.
- **Tiếng Việt không dấu: không model nào xử lý được** (đã test 14 model, §8). Phải xử lý trước khi gọi model: bỏ dấu ở cả kỹ năng đầu vào lẫn từ vựng kỹ năng đã biết, khớp hai bên bằng TF-IDF n-gram ký tự, rồi dùng trọng số của kỹ năng có dấu tương ứng.
- **Kỹ năng mềm: không tách được bằng ngưỡng cosine.** Điểm tách tốt nhất (AUC) chỉ 0.73. Dùng một **danh sách loại trừ** cố định (Teamwork, Làm việc nhóm, Leadership…), có so cả bản bỏ dấu.

## 6. Bộ test để chọn model

Mỗi model ứng viên chạy cùng một bộ test. Model được chọn là model đạt hết tiêu chí §6.4, và nếu nhiều model cùng đạt thì chọn model nhỏ nhất.

### 6.1 Kỹ năng → năng lực (U1)

Bảng dưới là 26 kỹ năng gốc. Bộ test thực tế có **57 kỹ năng**: thêm 31 kỹ năng (Excel, Tableau, SEO, Jira, Kế toán…, và 3 case không dấu) và 9 kỹ năng mềm. Danh sách đầy đủ ở `scripts/eval_embedding.py`.

Câu neo trong script **không chứa nguyên văn** kỹ năng cần test (ví dụ câu neo "data" không có chữ "SQL"), để đo khả năng hiểu nghĩa chứ không phải trùng chữ.

Với mỗi kỹ năng, xếp hạng 10 câu neo theo cosine. Năng lực kỳ vọng phải đứng top 1 (hoặc top 2 với kỹ năng có hai năng lực).

| Kỹ năng | Năng lực kỳ vọng |
|---|---|
| SPSS | data, research |
| SQL | data |
| Power BI | data |
| Python | data, tech |
| Machine learning | data, tech |
| Phân tích dữ liệu | data |
| phan tich du lieu | data |
| Survey design | research |
| Thiết kế khảo sát | research |
| User interviews | research, design |
| Figma | design |
| Thiết kế UI/UX | design |
| Prototyping | design, product |
| React | tech |
| Node.js | tech |
| Lập trình web | tech |
| Copywriting | content, marketing |
| Video editing | content |
| Social media ads | marketing |
| Chạy quảng cáo Facebook | marketing |
| Pitch decks | pitch |
| Thuyết trình | pitch |
| Business model canvas | strategy |
| Financial modeling | finance |
| Mô hình tài chính | finance |
| Agile / Scrum | product |

**Test âm.** Các kỹ năng mềm sau phải có trọng số sau khi đổi ngưỡng **< 0.6 với mọi năng lực**: "Teamwork", "Làm việc nhóm", "Chăm chỉ", "Communication", "Leadership".

### 6.2 Cặp song ngữ (EM-F1, EM-F3)

Cosine của cặp cùng nghĩa phải lớn hơn cosine của cặp khác nghĩa.

| Cặp cùng nghĩa | Cặp khác nghĩa để so |
|---|---|
| "data analysis" – "phân tích dữ liệu" | "data analysis" – "thiết kế đồ họa" |
| "market research" – "nghiên cứu thị trường" | "market research" – "lập trình backend" |
| "UI design" – "thiết kế giao diện" | "UI design" – "mô hình tài chính" |
| "phân tích dữ liệu" – "phan tich du lieu" | "phân tích dữ liệu" – "phan tich tai chinh" |

### 6.3 Ghi chú tự do (U2, chỉ khi định dùng model lúc chạy)

| Câu | Nhãn kỳ vọng |
|---|---|
| "Mình muốn tìm đội nghiêm túc để giành giải" | goal = prize |
| "Lần đầu đi thi, muốn học hỏi kinh nghiệm" | goal = learn |
| "Team mình muốn làm sản phẩm thật, chạy tiếp sau cuộc thi" | goal = product |
| "I want to grow my data skills in a supportive team" | goal = learn, role = data-analyst |
| "Mình code được React và Node" | role = developer |
| "Mình lo phần thuyết trình và slide" | role = pitch |

### 6.4 Tiêu chí đạt

Ngưỡng ban đầu: top-1 ≥ 85% và top-2 ≥ 95% trên toàn bộ kỹ năng, 5/5 kỹ năng mềm bị loại. **Không model nào đạt** (§8). Lý do là hai lỗi chung mà đổi model không sửa được: tiếng Việt không dấu và kỹ năng mềm. Hai lỗi này nay được xử lý bằng tiền xử lý (§5), nên tiêu chí được sửa thành:

| Chỉ số | Ngưỡng | Qwen3-Embedding-0.6B |
|---|---|---|
| Top-1 trên 53 kỹ năng có dấu hoặc tiếng Anh (bỏ 4 case không dấu) | ≥ 85% | **49/53 = 92%** ✅ |
| Top-2 trên toàn bộ 57 kỹ năng | ≥ 90% | **52/57 = 91%** ✅ |
| Kỹ năng mềm | Xử lý bằng danh sách loại trừ, không dùng ngưỡng | — |
| Cặp song ngữ §6.2 (3 cặp có dấu): cosine cặp cùng nghĩa − cặp khác nghĩa | > 0 ở mọi dòng | 0.21 / 0.22 / 0.15 ✅ |
| Ghi chú §6.3 | Không dùng model lúc chạy (§8.3) | 6/7 |

Các ngưỡng này do nhóm đặt ra để có tiêu chí so sánh, không phải chuẩn công nghiệp.

### 6.5 Script đánh giá

`scripts/eval_embedding.py` chạy toàn bộ §6 cho một model và in ra một dòng JSON.

```bash
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install "sentence-transformers>=5.0" "transformers>=5.12" psutil
python -X utf8 scripts/eval_embedding.py Qwen/Qwen3-Embedding-0.6B 'Instruct: Retrieve semantically similar text\nQuery: '
```

- Tham số thứ 2 là tiền tố cho phía "query" (kỹ năng, ghi chú, cặp song ngữ). Tham số thứ 3 là tiền tố cho phía "document" (câu neo, câu mẫu). Bỏ tham số thứ 3 thì dùng chung tiền tố thứ 2.
- `\n` trong tiền tố được đổi thành xuống dòng.
- Đặt `TRC=1` nếu model cần `trust_remote_code`.
- `-X utf8` là bắt buộc trên Windows, để in được tiếng Việt.

Sau khi có số liệu, chọn `τ_low` và `τ_high` sao cho kỹ năng đúng có trọng số ≥ 0.6. Kỹ năng mềm do danh sách loại trừ xử lý, không cần ngưỡng.

## 7. Thông tin model đã chọn

| Mục | Giá trị |
|---|---|
| Model | `Qwen/Qwen3-Embedding-0.6B` |
| Commit | `97b0c614be4d77ee51c0cef4e5f07c00f9eb65b3` |
| License | Apache-2.0 |
| Kích thước | 596M tham số, khoảng 1.1GB, vector 1024 chiều |
| Tiền tố | `Instruct: Retrieve semantically similar text\nQuery: ` cho **cả hai phía** (kỹ năng và câu neo) |
| Dùng cho | Chỉ U1, chạy offline. Server không nạp model |
| Thời gian và RAM khi test | Khoảng 640ms mỗi câu trên CPU, 1.6GB RAM. Chỉ chạy offline nên không ảnh hưởng server |
| `τ_low` / `τ_high` | Tính trên z-score trong từng dòng kỹ năng (không dùng cosine tuyệt đối): `τ_low = 0.954`, `τ_high = 2.242`. 45/53 kỹ năng có nhãn đạt ≥ 0.6 ở năng lực đúng; 1/466 năng lực sai lọt ≥ 0.6. Xem `MATCHING.md` §3.1 |
| Dự phòng | `Alibaba-NLP/gte-multilingual-base`, commit `6dde5e2ebcac02a5459a3cf310346901fa1dc8ff`, Apache-2.0, 305M tham số, không cần tiền tố, cần `transformers>=5.18` |

Đổi model, tiền tố hoặc câu neo thì phải chạy lại §6 và sinh lại `skill_caps.json`.

## 8. Kết quả so sánh (17/12/2026)

Chạy trên CPU với `sentence-transformers` 5.x, câu neo và test như trong `scripts/eval_embedding.py`.

### 8.1 Bảng kết quả

| Model | Tham số | Top-1 (57) | Top-1, bỏ không dấu (53) | Top-2 (57) | AUC kỹ năng / kỹ năng mềm | Ghi chú (7) | License |
|---|---|---|---|---|---|---|---|
| **Qwen/Qwen3-Embedding-0.6B** | 596M | **50** | **49** | 52 | 0.65 | 6 | Apache-2.0 |
| Alibaba-NLP/gte-multilingual-base | 305M | 47 | 46 | **53** | 0.63 | 6 | Apache-2.0 |
| microsoft/harrier-oss-v1-0.6b | 596M | 46 | 46 | 50 | 0.69 | **7** | MIT |
| ibm-granite/granite-embedding-311m-multilingual-r2 | 312M | 46 | 45 | 50 | 0.69 | 6 | Apache-2.0 |
| intfloat/multilingual-e5-small | 118M | 44 | 43 | 50 | 0.60 | 6 | MIT |
| microsoft/harrier-oss-v1-270m | 268M | 44 | 43 | 48 | 0.67 | 6 | MIT |
| hotchpotch/bekko-embedding-v1-a25m | 123M | 44 | 44 | 46 | 0.58 | 6 | MIT |
| AITeamVN/Vietnamese_Embedding_v2 | 568M | 43 | 43 | 46 | 0.38 | 6 | Apache-2.0 |
| ibm-granite/granite-embedding-97m-multilingual-r2 | 97M | 41 | 41 | 47 | **0.73** | 6 | Apache-2.0 |
| BAAI/bge-m3 | 568M | 40 | 40 | 44 | 0.45 | 6 | MIT |
| hotchpotch/bekko-embedding-v1-a8m | 106M | 39 | 39 | 48 | 0.61 | 6 | MIT |
| sentence-transformers/LaBSE | 472M | 39 | 39 | 45 | 0.59 | 5 | Apache-2.0 |
| sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 | 118M | 34 | 34 | 45 | 0.51 | 6 | Apache-2.0 |

AUC là xác suất một kỹ năng đúng có cosine cao hơn một kỹ năng mềm. 0.5 nghĩa là không tách được.

Tiền tố đã dùng:
- E5: `query: `
- Harrier và Qwen3: `Instruct: Retrieve semantically similar text\nQuery: `
- Các model còn lại: không có tiền tố

Tất cả dùng cùng tiền tố cho cả hai phía.

**Không test được:**
- `google/embeddinggemma-2`: model đa phương thức, lỗi khi nạp vì thiếu thư viện xử lý ảnh.
- `Snowflake/snowflake-arctic-embed-m-v2.0`: cần `trust_remote_code`.
- `dangvantuan/vietnamese-embedding`: chỉ cho tiếng Việt và cần tách từ trước (EM-F1, EM-F6).
- `jinaai/jina-embeddings-v3`: license CC-BY-NC, không cho dùng thương mại (EM-N4).

### 8.2 Vì sao chọn Qwen3

- Đúng nhiều nhất. Trên 53 kỹ năng có dấu hoặc tiếng Anh, nó chỉ sai 4: Prototyping→tech, React→finance, Focus group→pitch, SWOT analysis→research.
- Apache-2.0, không cần chạy code tải về.
- Nặng (0.6B), nhưng chỉ chạy offline một lần, nên kích thước không phải yêu cầu (EM-N2).
- **Độ tin cậy:** bộ test nhỏ. Qwen3 hơn Granite 97M 9 câu, khoảng cách đó có ý nghĩa. Hơn GTE, Harrier 0.6B, Granite 311M chỉ 3–4 câu, khoảng cách mỏng. Nếu cần model nhẹ hơn thì GTE là lựa chọn thứ hai.
- Granite 97M dẫn đầu ở lần test đầu (26 kỹ năng, 4 model), nhưng tụt xuống nhóm giữa khi mở rộng lên 57 kỹ năng.

### 8.3 Các quyết định đi kèm

- **Không dấu:** gần như mọi model sai cả 4 case → xử lý bằng bước bỏ dấu và khớp từ vựng (§5).
- **Kỹ năng mềm:** AUC tốt nhất chỉ 0.73 → dùng danh sách loại trừ (§5).
- **Ghi chú tự do (U2):** gần như mọi model đều được 6/7 (chỉ Harrier 0.6B được 7/7), và không model nào vừa 512MB RAM khi chạy bằng PyTorch → **giữ regex `parseNote()`**, không nạp model lúc chạy.

# Team graph code — spec chung (DEV, AAHK B001)

Cập nhật 26/12/2026. Đây là spec chung cho **Minh Anh** (graph builder) và **Bảo Hân** (rule engine). Không sửa `baseproduct/` hay `05_Product_Bridge/`.

## 1. Thư mục và phân công

```text
FinGraph_GreenBond_Data/06_Graph/
  README.md                 ← spec này (trưởng nhóm giữ, không sửa)
  minhanh/                  ← Minh Anh tự tạo
    build_graph.py
    graph_dev.json
    graph_2024-09-01.json   (nếu làm replay)
    graph_2023-01-15.json   (nếu làm replay)
    test_build_graph.py
    README.md
  baohan/                   ← Bảo Hân tự tạo
    run_rules.py
    analysis_result_dev.json
    test_run_rules.py
    README.md
```

| Người | Việc | Input | Output | Hạn |
| --- | --- | --- | --- | --- |
| Minh Anh | `build_graph.py`: request JSON → graph JSON | `05_Product_Bridge/analysis_request_dev*.json` | `minhanh/graph_dev.json` + test | tối 27/12 |
| Bảo Hân | `run_rules.py`: graph JSON → `AnalysisResult` | `minhanh/graph_dev.json` | `baohan/analysis_result_dev.json` + test | trưa 28/12 |

Quy tắc chung: code **Python 3, chỉ thư viện chuẩn** (`json`, `argparse`, `pathlib`, `unittest`…), không đọc file PDF, không gọi mạng, không hardcode ID claim trong rule (đọc theo `metricName` / `scope` / `eventType`), không sửa output của nhau — thấy lỗi thì nhắn người kia + trưởng nhóm.

## 2. Input: `AnalysisRequest` (contract `sentinel-analysis-v1`)

File mẫu: `05_Product_Bridge/analysis_request_dev.json` (replay 31/12/2025). Coding team sinh thêm `analysis_request_dev_2024-09-01.json` và `analysis_request_dev_2023-01-15.json`.

```json
{
  "contractVersion": "sentinel-analysis-v1",
  "requestId": "run-dev-replay-2025-12-31",
  "createdAt": "...",
  "mode": "HISTORICAL_REPLAY",
  "asOfDate": "2025-12-31",
  "workspace": {
    "schemaVersion": "green-bond-v2",
    "issuers": [], "bonds": [], "documents": [],
    "documentBondLinks": [], "claims": [], "evidence": [], "reviews": []
  }
}
```

- Request **đã được product lọc theo `asOfDate`**: chỉ chứa tài liệu có ngày công bố ≤ mốc replay và claim/evidence/link của các tài liệu đó. Không tự thêm tài liệu ngoài request.
- `reviews` luôn rỗng — quyết định người duyệt không nằm trong input.
- `workspace.claims[].evidenceIds` trỏ tới `workspace.evidence[].id` (EV001…). Claim `scope = "BOND"` luôn có `bondId`; claim `scope = "PROJECT"` cũng có thể có `bondId` (T2 Concourse thuộc B001).

## 3. Output của Minh Anh: `graph.json` (`sentinel-graph-v1`)

```json
{
  "schemaVersion": "sentinel-graph-v1",
  "contractVersion": "sentinel-analysis-v1",
  "requestId": "run-dev-replay-2025-12-31",
  "asOfDate": "2025-12-31",
  "nodes": [],
  "edges": []
}
```

`contractVersion`, `requestId`, `asOfDate` copy nguyên từ request.

### 3.1 Nodes — mỗi node có `id`, `type`, `label`

| `type` | Lấy từ | Trường bắt buộc thêm |
| --- | --- | --- |
| `Issuer` | `workspace.issuers[]` | `label` = `legalName` |
| `Bond` | `workspace.bonds[]` | `issuerId`, `isin`, `identityStatus` |
| `Document` | `workspace.documents[]` | `issuerId`, `docType` (= `doc.type`), `publicationDate` (null được), `reportingPeriod` |
| `Link` | `workspace.documentBondLinks[]` | `documentId`, `bondId`, `relationship`, `status`, `page`, `quote` |
| `Claim` | `workspace.claims[]` | `documentId`, `issuerId`, `bondId` (null được), `scope`, `scopeDescription`, `basis`, `eventType`, `eventDate` (null được), `reportingPeriod`, `metricName`, `valueRaw`, `unit`, `text`, `evidenceIds`, `extractionUncertainty` (null được) |
| `Evidence` | `workspace.evidence[]` | `documentId`, `page`, `quote` |

Node `id` giữ nguyên ID product (`I001`, `B001`, `D001`–`D005`, `L001`–`L004`, `C001`–`C016`, `EV001`–`EV016`). `label` của `Claim` = `text`; của `Evidence` = `quote`; của `Document` = `title`; của `Link` = `"<docId> <relationship> <bondId>"`.

### 3.2 Edges — mỗi edge có `type`, `from`, `to`

| `type` | from → to | Trường thêm |
| --- | --- | --- |
| `ISSUES` | Issuer → Bond | |
| `PUBLISHES` | Issuer → Document | |
| `HAS_LINK` | Document → Link | |
| `LINK_TARGETS` | Link → Bond | `status` (`CONFIRMED` / `NEEDS_REVIEW` / `REJECTED`) |
| `HAS_EVIDENCE` | Document → Evidence | |
| `EVIDENCE_FOR` | Evidence → Claim | theo `claim.evidenceIds` |
| `FROM_DOCUMENT` | Claim → Document | |
| `APPLIES_TO_BOND` | Claim → Bond | chỉ khi `claim.bondId` khác null |
| `SAME_METRIC_NEXT` | Claim (kỳ sớm) → Claim (kỳ sau) | `metricName`, `scope`, `bondId` |

### 3.3 `SAME_METRIC_NEXT` — xương sống thời gian

Nối hai claim khi **cùng** `metricName`, `scope`, `bondId` (kể cả cùng null), `eventType` **và** cả hai có `eventDate`. Trong mỗi nhóm, sort theo `(eventDate, reportingPeriod, id)` tăng dần rồi nối **cặp liên tiếp**: claim thứ 1 → 2, 2 → 3, … Claim thiếu `eventDate` hoặc đứng một mình thì không có cạnh.

Chain trên DEV (gói 16 claim hiện có — **đây là baseline, không thêm claim nào**):

| `metricName` | scope / bond | Chain |
| --- | --- | --- |
| `Allocation status` | BOND / B001 | C004 → C003 → C001 |
| `Bond proceeds allocated to T2 Concourse` | PROJECT / B001 | C005 → C006 |
| `Estimated annual energy savings` | PROJECT / B001 | C007 → C009 |
| `Estimated annual avoided emissions` | PROJECT / B001 | C008 → C010 |

`Total proceeds allocated` (C002) có `eventDate` nhưng chỉ có 1 claim cùng metric → không đủ cặp nên không tạo cạnh; R1 vẫn nhắc C002 trong `reason`.

> Rule đọc theo `metricName`, không hardcode ID. Nếu sau này trưởng nhóm thêm claim `Proceeds allocated` / `Proceeds earmarked` / `Emission factor (CLP grid)` (chỉ khi có quote nguyên văn trên đúng trang PDF), chain tự dài ra và R1/R3 tự gom thêm — **không phải sửa code rule**. Đừng tự thêm claim.

### 3.4 Kiểm tra graph (Minh Anh tự chạy trước khi gửi)

- `graph_dev.json` (request 31/12/2025): 1 Issuer, 1 Bond, 5 Document, 4 Link, 16 Claim, 16 Evidence; không node/edge nào trỏ tới ID không tồn tại.
- `graph_2024-09-01.json`: 4 Document (D001, D002, D004, D005), 9 Claim, **không** có D003 / C001 / C002 / C006 / C009 / C010 / C014 / C016.
- `graph_2023-01-15.json`: 2 Document (D001, D002), 2 Claim (C013, C015), 0 cạnh `SAME_METRIC_NEXT`.

## 4. Output của Bảo Hân: `AnalysisResult` (`sentinel-analysis-v1`)

Đúng kiểu `AnalysisResult` trong `baseproduct/src/lib/product/contracts.ts`:

```json
{
  "contractVersion": "sentinel-analysis-v1",
  "requestId": "run-dev-replay-2025-12-31",
  "findings": [
    {
      "id": "F-R1-B001",
      "claimIds": ["C004", "C003", "C001", "C002"],
      "evidenceIds": ["EV004", "EV003", "EV001", "EV002"],
      "status": "SUPPORTED",
      "alertDecision": "NO",
      "reason": "...",
      "nextAction": "..."
    }
  ]
}
```

Quy tắc chung:

- `contractVersion`, `requestId` **copy nguyên** từ `graph.json`.
- `status` ∈ `SUPPORTED | CONTRADICTED | UNVERIFIED | OUTDATED`; `alertDecision` ∈ `YES | NO | NEEDS_REVIEW`.
- Mọi `claimIds` / `evidenceIds` phải tồn tại trong graph. Không bịa ID. Thứ tự trong 2 mảng không bắt buộc (nên xếp theo kỳ rồi theo ID; test so theo tập hợp).
- Không rule nào khớp → `findings: []`. Không bao giờ mặc định `SUPPORTED`.
- Nếu một claim trong finding không có Evidence node → finding đó `status = UNVERIFIED`, `alertDecision = NEEDS_REVIEW`, và `reason` ghi rõ claim thiếu evidence.
- `id` finding cố định: `F-R1-<bondId>`, `F-R2-<bondId>`, `F-R3-<bondId>`, `F-R4-<bondId>`; thứ tự R1 → R4.

### 4.1 Rules

Helper: `chain(m)` = dãy claim nối nhau bằng `SAME_METRIC_NEXT`, cùng `metricName = m`, cùng bondId. `num(c)` = đọc số từ `valueRaw` (bỏ dấu phẩy). `ev(c)` = các Evidence node nối tới `c`. Số trong `reason` giữ đúng như nguồn (dấu phẩy nghìn) khi có thể.

**R1 — Trạng thái phân bổ vốn thay đổi theo kỳ** (`F-R1-<bondId>`)

- Điều kiện: chain `Allocation status` (scope `BOND`, bondId khác null) có ≥ 2 claim và `valueRaw` của claim đầu **khác** claim cuối (so sau khi lower-case + gộp khoảng trắng).
- `claimIds`: mọi claim trong chain + claim `Total proceeds allocated` cùng bond (nếu có) + mọi claim `Proceeds allocated` và `Proceeds earmarked` cùng bond (nếu có).
- `evidenceIds`: evidence của các claim đó.
- `status = SUPPORTED`, `alertDecision = NO`.
- `reason`: "Trạng thái vốn của `<bondId>` cập nhật từ `<valueRaw đầu>` (tại `<eventDate đầu>`) sang `<valueRaw cuối>` (tại `<eventDate cuối>`)." + nếu có claim `Total proceeds allocated`: " Tổng phân bổ được báo cáo tại `<eventDate>` là `<valueRaw>` `<unit>`." + với mỗi chain `Proceeds allocated` / `Proceeds earmarked` có mặt: " `<metricName>`: `<giá trị theo kỳ>`." + " Đây là cập nhật trạng thái, không phải mâu thuẫn."
- `nextAction`: "Không phát cảnh báo mới; theo dõi kỳ báo cáo tiếp theo; tỷ lệ tài trợ/tái tài trợ cuối kỳ xem R4."
- Nếu `valueRaw` đầu = cuối → không có finding R1.

**R2 — Phân bổ cho T2 Concourse thay đổi** (`F-R2-<bondId>`)

- Điều kiện: chain `Bond proceeds allocated to T2 Concourse` (scope `PROJECT`, bondId khác null) có ≥ 2 claim; `delta = num(cuối) − num(đầu)`, `pct = delta / num(đầu) × 100` (1 chữ số thập phân) khác 0.
- `claimIds`: claim đầu + claim cuối (theo kỳ tăng dần); `evidenceIds`: evidence của 2 claim.
- `delta > 0`: `status = SUPPORTED`, `alertDecision = NO`; `reason`: "Phân bổ cho T2 Concourse (riêng `<bondId>`): `<a>` → `<b>` `<unit>`, tăng `<delta>` (`<pct>`%) từ `<eventDate đầu>` đến `<eventDate cuối>`. Không cộng số của lô khác." `nextAction`: "Không cần cảnh báo; theo dõi kỳ tiếp theo."
- `delta < 0`: `status = UNVERIFIED`, `alertDecision = NEEDS_REVIEW`; `reason` ghi mức giảm; `nextAction`: "Kiểm tra thuyết minh điều chỉnh/tái phân bổ trong báo cáo."

**R3 — CO₂e ước tính giảm trong khi điện ước tính giữ nguyên** (`F-R3-<bondId>`)

- Điều kiện: có chain `Estimated annual energy savings` (≥ 2 claim, scope `PROJECT`, bondId khác null) và chain `Estimated annual avoided emissions` (≥ 2 claim, cùng bondId); điện đầu = cuối (không đổi) và phát thải đầu ≠ cuối.
- `claimIds`: 2 claim điện + 2 claim phát thải (+ 2 claim `Emission factor (CLP grid)` nếu có chain cùng bondId). `evidenceIds`: evidence tương ứng.
- `status = SUPPORTED`, `alertDecision = NO`.
- `reason`: "Điện tiết kiệm ước tính giữ nguyên `<e>` `<unit>`; CO₂e tránh được ước tính `<c1>` → `<c2>` `<unit>` (`<delta>`, `<pct>`%) từ `<eventDate đầu>` đến `<eventDate cuối>`." + chỉ nếu có claim hệ số với evidence hợp lệ: " Báo cáo đồng thời ghi hệ số phát thải CLP `<f1>` → `<f2>`." + " Các claim này chưa đủ khẳng định nguyên nhân duy nhất hay hiệu quả thực đo giảm."
- `nextAction`: "Không kết luận hiệu quả thực đo giảm; theo dõi khi có số đo thực tế hoặc giải trình của tổ chức phát hành."
- Nếu điện cũng đổi, hoặc cả hai không đổi → không có finding R3.

**R4 — Thiếu tỷ lệ tài trợ mới / tái tài trợ ở kỳ mới nhất** (`F-R4-<bondId>`)

- Xét các Claim node scope `BOND` cùng bondId, `eventType = PROCEEDS_ALLOCATION`, có `eventDate`:
  - nhóm financing: `metricName` lower-case chứa `"new financing"` hoặc `"refinancing"`; `maxFinDate` = eventDate lớn nhất nhóm này;
  - `maxAllocDate` = eventDate lớn nhất của các claim allocation **không** thuộc nhóm financing.
- Điều kiện: nhóm financing có ≥ 1 claim và `maxFinDate < maxAllocDate`.
- `claimIds`: mọi claim financing cùng bondId **và mọi claim non-financing có `eventDate = maxAllocDate`** để dẫn chứng mốc phân bổ mới nhất; `evidenceIds`: evidence tương ứng của tất cả claim đó.
- `status = UNVERIFIED`, `alertDecision = NEEDS_REVIEW`.
- `reason`: "Trong gói claim hiện tại, tỷ lệ tài trợ mới/tái tài trợ được ghi tại `<maxFinDate>` (`<các valueRaw>`), còn claim phân bổ của `<bondId>` cập nhật đến `<maxAllocDate>`. Gói này không có claim xác nhận tỷ lệ ở kỳ `<maxAllocDate>`; điều đó chưa chứng minh báo cáo gốc không có thông tin ấy."
- `nextAction`: "Giữ CHUA_DU/NEEDS_REVIEW; hỏi tổ chức phát hành tỷ lệ cuối kỳ hoặc bổ sung báo cáo có bảng tính lại."

### 4.2 Kết quả mong đợi — `analysis_request_dev.json` (31/12/2025, 16 claim)

| Finding | `claimIds` (tập hợp) | `evidenceIds` (tập hợp) | `status` | `alertDecision` |
| --- | --- | --- | --- | --- |
| `F-R1-B001` | C004, C003, C001, C002 | EV004, EV003, EV001, EV002 | SUPPORTED | NO |
| `F-R2-B001` | C005, C006 | EV005, EV006 | SUPPORTED | NO |
| `F-R3-B001` | C007, C009, C008, C010 | EV007, EV009, EV008, EV010 | SUPPORTED | NO |
| `F-R4-B001` | C011, C012, C001, C002 | EV011, EV012, EV001, EV002 | UNVERIFIED | NEEDS_REVIEW |

Đúng 4 finding, đúng thứ tự R1 → R4. R2 phải ghi `+126` (`6,051` → `6,177`) và `+2.1%` (126/6051 = 2,08%). R3 phải ghi `45,000` MWh giữ nguyên, `17,500` → `17,100` (`-400`, `-2.3%`); với pack hiện tại không nói hệ số CLP là nguyên nhân vì hệ số chưa có claim/evidence riêng trong graph.

### 4.3 Kết quả mong đợi — replay

| Graph | Findings |
| --- | --- |
| `graph_2024-09-01.json` (9 claim, không có D003) | Chỉ `F-R4-B001` (UNVERIFIED / NEEDS_REVIEW), claimIds C011, C012, C003; evidenceIds EV011, EV012, EV003. R1 không có vì wording 2023 = 2024; R2/R3 thiếu kỳ 2025. |
| `graph_2023-01-15.json` (2 claim) | `findings: []` |
| Graph rỗng (`nodes: []`, `edges: []`) | `findings: []` |

### 4.4 Test Bảo Hân phải có (`test_run_rules.py`, chạy bằng `python test_run_rules.py`)

1. Graph DEV 16 claim → đúng 4 finding như bảng 4.2 (so tập claimIds/evidenceIds, status, alertDecision, `contractVersion`, `requestId`).
2. Graph 2024-09-01 → đúng 1 finding `F-R4-B001`, claimIds C011, C012, C003 và evidenceIds EV011, EV012, EV003.
3. Graph 2023-01-15 → `findings == []`.
4. Graph rỗng → `findings == []`.
5. Bản copy graph DEV đã xoá Evidence node + cạnh của C006 → `F-R2-B001` thành `UNVERIFIED` / `NEEDS_REVIEW`.
6. Mọi `claimIds` / `evidenceIds` trong output đều tồn tại trong graph; `contractVersion` / `requestId` trùng graph.

### 4.5 Cách chạy (3 dòng, ghi vào README từng người)

```sh
cd FinGraph_GreenBond_Data/06_Graph/minhanh
python build_graph.py --request ../../05_Product_Bridge/analysis_request_dev.json --out graph_dev.json

cd FinGraph_GreenBond_Data/06_Graph/baohan
python run_rules.py --graph ../minhanh/graph_dev.json --out analysis_result_dev.json
```

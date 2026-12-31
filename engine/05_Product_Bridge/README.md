# Bridge DEV: chuỗi bằng chứng AAHK → workspace → analysis input

Thư mục này là **cầu nối DEV** giữa dữ liệu đã pin (D001–D005) và `baseproduct` (contract `green-bond-v2`, `sentinel-analysis-v1`). Nó **không phải gold**, **không chứa quyết định của người duyệt**, và **không đọc bài làm của Minh Anh/Bảo Hân**.

## File

| File | Vai trò |
| --- | --- |
| `verified_documents.csv` | Metadata 5 tài liệu D001–D005: ngày công bố, độ chính xác, cơ sở thời gian, nguồn web đã lưu. |
| `verified_bonds.csv` | Issuer I001 + bond B001, ISIN kép, nguồn HKEX (notice + offering memorandum). |
| `claims_dev.csv` | 16 claim DEV có quote verbatim, trang, scope, basis, event date. Cột `bond_id` ghi rõ B001 cho claim scope BOND, trống cho PROGRAMME/PORTFOLIO. |
| `links_dev.csv` | 4 liên kết tài liệu–bond; 3 `REPORT_COVERS` CONFIRMED, 1 `FRAMEWORK_APPLIES_TO` còn `NEEDS_REVIEW`. |
| `web_evidence/` | Snapshot HTML/PDF + `manifest.json` (URL, SHA-256, thời điểm tải) chứng minh ngày công bố và danh tính bond. |
| `build_bridge.py` | Đọc manifest pin + PDF gốc + các CSV trên; kiểm tra hash, số trang, quote verbatim; sinh 2 artifact dưới đây. |
| `workspace_dev.json` | Workspace hợp lệ theo `workspaceSchema` (5 tài liệu, 16 claim, 16 evidence, 4 link, 0 review). |
| `analysis_request_dev.json` | `sentinel-analysis-v1` replay tại `2025-12-31`, dựng đúng theo `createAnalysisRequest` (reviews rỗng). |
| `bridge_summary.json` | Counts, hash, replay inclusion và các check đã chạy. |

## Ngày công bố đã xác minh

| Doc | Ngày | Precision | Cơ sở |
| --- | --- | --- | --- |
| D001 Framework | 2022-01-03 | DAY | Press release AAHK `pr_1578` công bố Framework + SPO. Bìa ghi "November 2021" — đó là phiên bản, không phải ngày công bố. |
| D002 SPO | 2021-11-29 | DAY | Chính press release trên ghi Sustainalytics phát hành SPO ngày 29/11/2021. Ngày 29/10/2021 trên biểu mẫu là ngày đánh giá. |
| D003 SFT 2024/25 | 2025-08-29 | DAY | Press release `pr_1809` (1130hrs) công bố Sustainability Report 2024/25; SFT report là phần phụ lục của báo cáo. |
| D004 SFT 2023/24 | 2024-08-30 | DAY | Press release `pr_1741` công bố Sustainability Report 2023/24. |
| D005 SFT 2022/23 | 2023-09-04 | DAY | Press release `pr_1679` công bố Sustainability Report 2022/23. |

Lưu ý phạm vi: với D003–D005, ngày đã xác minh là **ngày báo cáo bền vững (kèm phụ lục SFT) được công bố**, không phải ngày posting riêng của file PDF SFT. Cột `time_basis` trong `verified_documents.csv` ghi `REPORT_PACKAGE_RELEASE` để không che khác biệt này. Nếu cần ngày posting riêng của PDF, phải bổ sung nguồn.

## Chạy lại và kiểm tra

```sh
python FinGraph_GreenBond_Data/05_Product_Bridge/build_bridge.py
```

Script fail-fast nếu: hash PDF khác manifest, số trang đổi, quote không có trên trang được dẫn, claim/link trùng ID, tham chiếu bond/document sai issuer, hoặc ngày công bố sau mốc replay.

Kiểm tra bằng chính product contract (chạy từ thư mục gốc):

```sh
node --experimental-strip-types -e ^
"import {readFileSync} from 'node:fs'; ^
import {validateWorkspace,createAnalysisRequest} from './baseproduct/src/lib/product/workspace.ts'; ^
const ws=validateWorkspace(JSON.parse(readFileSync('FinGraph_GreenBond_Data/05_Product_Bridge/workspace_dev.json','utf8'))); ^
console.log(ws.documents.length, ws.claims.length, createAnalysisRequest(ws,'2025-12-31').workspace.documents.length)"
```

Kết quả mong đợi: `5 16 5`. Tại `2024-09-01`: D001, D002, D004, D005 (9 claim); tại `2023-01-15`: D001, D002 (2 claim). `build_bridge.py` kiểm tra fail-fast số document/claim tại cả ba mốc.

## Quan hệ với product

- `workspace_dev.json` dùng đúng ID `I001/B001/D001–D005/C001–C016/L001–L004/E V...` — cùng ID sẽ dùng cho graph.
- `analysis_request_dev.json` là một ví dụ input cho `AnalysisProvider.analyze`; request thật do `createAnalysisRequest()` sinh trong UI (requestId ngẫu nhiên, `createdAt` thời điểm chạy).
- Product hiện **chưa** có importer record-pack và **chưa** gọi `AnalysisProvider`; cần bổ sung theo `docs/PRODUCT_IMPLEMENTATION.md`.
- Claim C016 mang `extractionUncertainty: SOURCE_INCOMPLETE` — đây là mơ hồ nguồn, không phải xác minh hay quyết định của người duyệt.

## Điều đã biết còn thiếu

- Chưa freeze gold; chưa adjudicate ngày 3.
- Link L004 (`FRAMEWORK_APPLIES_TO`) cố ý để `NEEDS_REVIEW` vì D001 không nêu B001.
- Claim 2023-Green-Bond "Certification" chỉ ghi nhận bảng thông tin có trường chứng nhận; không khẳng định chứng nhận riêng cho đợt 2023.
- Chưa có claim về tỷ lệ new financing/refinancing cuối kỳ 31/03/2025 (chỉ có 51/49 tại 31/03/2023).

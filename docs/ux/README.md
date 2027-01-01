# VeriGreen · Đặc tả trải nghiệm 1.0

**Phase 1 · 01/01/2027.** [Định hướng sản phẩm](../../PRODUCT.md) · [Hệ thống thiết kế](../../DESIGN.md) · [Mô hình bằng chứng](evidence.md) · [Nghiệm thu](acceptance.md)

Mốc đối chiếu: mã `10cc64d`, bộ kiểm thử và ảnh `f7c1938`. Các cột **Hiện có** mô tả mốc này. Bố cục, đường dẫn, hành vi mới và ca nghiệm thu dưới đây là thiết kế cho các giai đoạn tiếp theo. Bản đặc tả không thay đổi ứng dụng đang chạy.

Chuyên viên Financial/ESG cần đưa ra quyết định có thể truy ngược đến trang nguồn. Chuyên viên Credit Risk cần nhận biết thay đổi, xem các giới hạn của phép so sánh và biết việc nào còn mở. Hai người có thể dùng cùng một hồ sơ qua báo cáo; sản phẩm hiện chưa có luồng giao việc giữa tài khoản.

## 1. Điểm đến và chức năng phải giữ

Trang chủ T2 `/` nằm ngoài 5 nhóm. Khi lập bản đồ ở Phase 1, [ProductDesk](../../src/components/product/desk.tsx) có 7 giá trị `View`. Phase 2 đã mở các đích có trong [danh sách điều hướng](../../src/components/product/desk-location.ts) qua `/?section=<khóa>` trên [route `/`](../../src/routes/index.tsx). Các khóa còn lại là đề xuất. Cột QA đánh số từ 1 theo [62 ca gốc](https://github.com/mhan0505/VeriGreen/blob/f7c1938a4cec10f841d95ee919063c8e13758e3d/screenshots/product-production-qa.json) để tìm hành vi cần bảo toàn khi đổi vị trí. Một ca có thể đi qua nhiều màn hình.

| Nhóm · điểm đến | Khóa | Hiện có | Hành động và thay đổi cần triển khai | QA gốc |
|---|---|---|---|---|
| Workspace · Overview | `overview` | `StartReview`, số đếm của các tab, Resume | Sau khi khôi phục, chọn việc tiếp theo theo mục 2. Giữ lối mở ví dụ, học với 3 PDF, hướng dẫn và quay về T2. | 1, 2, 7, 8, 12, 28, 49, 59, 60 |
| Workspace · Bonds & Watchlist | `bonds` | `portfolio-nav`, biểu mẫu bond → upload | Chọn tất cả hoặc một trái phiếu; xem tổ chức, ISIN, tình trạng định danh. Tạo xong mở tải PDF. | 10, 30 |
| Evidence · Source Documents | `documents` | `documents`, trình đọc, OCR, sửa metadata, đề xuất liên kết, trích xuất | Tìm và lọc tài liệu, mở trang, kiểm tra PDF, ghi nhận trích dẫn hoặc chạy trích xuất có ngân sách. | 9, 11, 18, 27, 29, 30, 37, 38, 40, 44, 46, 47 |
| Evidence · Evidence & Claims | `claims` | `claims`, `ClaimCard`, hỏi đáp cục bộ, trợ giúp đoạn chọn | Phân biệt phát biểu với từng trích dẫn, hiển thị đối soát và xuất xứ; mở đúng nguồn hoặc duyệt đúng claim. Giữ lối xuất báo cáo tại chỗ. | 15, 18, 20, 29, 39, 51, 52, 53, 54, 55, 58, 61, 62 |
| Evidence · Review Queue | `reviews` | `reviews`, `ReviewQueue`, nháp theo claim | Xem nguồn song song, chọn đánh giá và ghi lý do; lưu thành công mới chuyển mục. | 32, 33, 37 |
| Monitoring · Monitoring Overview | `monitoring` | `agent`, `AgentActivity`, lịch và chu kỳ đã lưu | Đọc kết quả trước; mở mục tiêu, quyền gửi, chạy chu kỳ, lịch, chi phí nếu có và nhật ký khi cần. | 34, 50, 57 |
| Monitoring · Findings & Alerts | `findings` | `findings`, phân tích trực tiếp, liên kết kết quả, câu hỏi cho tổ chức phát hành | Xem lý do, so sánh các trang, quyết định theo phát hiện, chỉnh và tải câu hỏi chưa gửi. | 13, 14, 15, 16, 17, 19, 33, 56 |
| Monitoring · Historical Comparison | `history` | Ngày chốt, lịch sử phân tích và replay trong Findings | Đổi ngày, xem dữ liệu đủ điều kiện, chạy hoặc mở lại kết quả có ghi nguồn. Giữ lối chạy trực tiếp ở Findings. | 2, 16, 23, 24, 25, 26, 27 |
| Monitoring · SLL & ESG | `sll-esg` | `monitor`, `MonitoringHub`, HKEX, HKMA | Mở độc lập, nhập khoản vay/công bố, xác nhận pháp nhân và xem đối chiếu hai chiều. | 3, 4, 5, 6 |
| Reporting · Reports | `reports` | `report`, `ReportBrief`, lịch sử, in | Xem phạm vi, chọn claim, tạo hoặc mở bản đã lưu; in và trở về đúng bản. | 21, 22, 25, 31, 41, 42, 43 |
| Reporting · Audit Trail | `audit` | Nhật ký sidebar, chi tiết phân tích, lịch sử quyết định | Ba chế độ xem riêng: thao tác, phiên bản bằng chứng, quyết định. Chỉ hiện phiên bản có thật. | 32, 33, 39, 45 |
| Reporting · Evidence Export | `export` | Markdown cục bộ, bản in, gói hồ sơ, xuất câu hỏi | Chọn đầu ra, xem phạm vi và phần bị loại trước khi tải. Liên kết tới bản xuất hồ sơ đầy đủ ở Settings. | 17, 21, 22, 31, 36, 41, 42 |
| Settings · Storage & Backup | `storage` | IndexedDB, localStorage, xuất hồ sơ | Xem trạng thái lưu từng phần, dữ liệu nào cần giữ riêng, lần yêu cầu xuất gần nhất nếu biết. | 28, 32, 35, 43, 44, 48 |
| Settings · Data Import / Export | `data` | `importRecords`, `replaceWorkspace`, hộp thoại export | Phân biệt JSON thay thế hồ sơ, đầu vào graph và nhập bổ sung SLL. Xác nhận trước khi thay thế. | 5, 35, 36, 48 |
| Settings · System Status | `system` | Phản hồi từng dịch vụ, lỗi cục bộ, cấu hình trợ lý | Ghi dịch vụ, thời điểm, kết quả gần nhất và cách phục hồi. Chưa gọi thì ghi “Chưa kiểm tra”. | 3, 4, 26, 34, 53, 57, 61 |

**Quy tắc điều hướng**

- `/` kể cả khi có UTM vẫn mở T2. Logo và Trang chủ về `/`. Trong cùng phiên, **Tiếp tục làm việc** mở lại đúng điểm đến và trang đang đọc. Sau tải lại `/`, có hồ sơ thì Tiếp tục vào Overview; chỉ có bản ghi SLL/ESG thì vào SLL & ESG. Không tự nạp mẫu. Hai lối **Explore AAHK example** và **Open 3 PDFs** giữ hành vi riêng.
- Desktop: năm nhóm, mở nhóm đang dùng; hàng chờ có lối tắt từ Overview. Điện thoại: nút tên nhóm và mục hiện tại mở danh sách, chọn xong thu gọn và chuyển focus đến tiêu đề. Không hiển thị cả 15 mục ngang hàng. Khi chuyển giai đoạn, giữ đường vào các tab cũ đến khi có đích tương đương.
- Đổi mục tạo một bước Back/Forward. Chỉ `section` vào URL; từ khóa, ghi chú, mã nội bộ, nội dung tài liệu, quyết định nháp ở trong phiên. Kiểm tra khóa sau khi đọc kho dữ liệu. Khóa lạ về Home kèm giải thích; đích hợp lệ thiếu dữ liệu hiện bước bắt đầu tương ứng. Không ghi đè tham số của nền tảng hoặc liên kết `#page=10` của PDF.
- Từ danh sách, câu trả lời, hàng chờ hoặc phát hiện → trình đọc → Quay lại: giữ trái phiếu, bộ lọc, ngày, phần mở rộng, nháp, vị trí cuộn và focus. Nếu bản ghi đã bị thay thế, báo không tìm thấy và trở về danh sách. Không tự chọn một nguồn khác.
- Gắn lại hướng dẫn 6 bước: bước 1–3 mở công cụ trong Monitoring Overview, bước 4 mở Findings, 5–6 mở Evidence và trang gốc. Giữ kiểm tra điều kiện, quyền từ chối và nút bỏ qua. Chuyển mục không tự gọi mô hình, nhập hồ sơ hay duyệt thay người dùng.

## 2. Overview: một việc chính tại một thời điểm

Đọc từ trên xuống, dùng dòng đầu tiên phù hợp. Hiển thị phạm vi ngay trên hành động. Bộ lọc tìm kiếm ở thư viện không được làm biến mất việc cần xử lý trên Overview.

| Điều kiện | Nội dung chính | Hành động |
|---|---|---|
| Đang mở kho hoặc chưa đọc được | Trạng thái thực tế, chưa hiện số 0 | [Khôi phục và thử lại](acceptance.md) |
| Không có hồ sơ | Chưa có trái phiếu. Thêm trái phiếu rồi tải công bố đầu tiên. | **Tạo trái phiếu**; phụ: xem ví dụ AAHK hoặc nhập dữ liệu đã xuất |
| Chỉ có dữ liệu giám sát mở rộng | Tiếp tục rà soát hồ sơ SLL & ESG | **Mở SLL & ESG**; vẫn có Tạo trái phiếu |
| Có tài liệu nhưng chưa có trái phiếu | Hiện nguồn đã có, không yêu cầu tải lại | **Mở tài liệu**; chỉ yêu cầu xác định trái phiếu khi ghi claim ở phạm vi trái phiếu |
| Có trái phiếu, chưa có tài liệu phù hợp | Tên và tổ chức phát hành đang chọn | **Tải tài liệu nguồn** hoặc xem tài liệu cùng tổ chức đã có để kiểm tra liên kết |
| Có tài liệu, chưa có claim | Số trang có văn bản và số trang cần kiểm tra | **Mở tài liệu** → chọn đoạn; trang quét mở xem trước OCR |
| Có claim cần xử lý | `{n} phát biểu cần rà soát` và lý do của mục đầu tiên | **Mở hàng chờ** với cùng phạm vi. Có lối đến phát hiện nếu đó là lý do còn mở. |
| Không còn mục trong hàng chờ, chưa có so sánh phù hợp hoặc dữ liệu đã đổi | Nêu lý do cần so sánh và ngày chốt | **Xem phạm vi phân tích**; vẫn xuất được báo cáo cục bộ |
| Có so sánh phù hợp | Số phát hiện của lần chạy, ngày chốt và nguồn | **Xem phát hiện** nếu có; nếu không, **Chuẩn bị báo cáo** |

Tại Home, số liệu AAHK là ví dụ công khai, tách khỏi số liệu hồ sơ. Gắn nhãn PDF · tr. 10 vào từng liên kết ngày 31/03/2024 và 31/03/2025. Từ 6.051 và 6.177 triệu HK$, tính `6177 − 6051 = 126`, `126 / 6051 × 100 ≈ 2,08%`. Hiện một lần **+126 triệu HK$ (+2,08%)**. Đây là thay đổi số phân bổ được báo cáo cho T2; không suy ra dòng tiền mới. [Nguồn trang chủ](../../src/components/product/start-review.tsx).

## 3. Luồng chính của chuyên viên phân tích

**Tạo hồ sơ → chọn nguồn → ghi nhận → duyệt → so sánh → xuất.** Có thể bắt đầu từ dữ liệu lưu sẵn. Không bắt chạy AI mới cho phép duyệt, đọc PDF hoặc xuất Markdown.

1. **Bonds & Watchlist.** Tạo tổ chức/trái phiếu, lưu xong mở tải nguồn. Hủy tải vẫn giữ trái phiếu. Tài liệu cùng tổ chức có thể liên quan nhiều trái phiếu. Phân biệt cùng tổ chức, liên kết đề xuất có trích dẫn và liên kết đã xác nhận. Không chuyển số liệu dự án thành số liệu toàn trái phiếu.
2. **Source Documents.** Thanh đầu: tên phạm vi, số kết quả trên tổng số tài liệu trong phạm vi, Tải PDF. Dòng thứ hai: tìm theo tên/đơn vị/loại, bộ lọc, Xóa bộ lọc. Kết hợp bằng AND: loại tài liệu, ngày công bố từ–đến bao gồm hai đầu hoặc chưa rõ ngày, kỳ báo cáo theo giá trị thực hoặc chưa ghi, tình trạng văn bản. Khoảng ngày đảo ngược báo ngay tại trường. Không có kết quả thì cho xóa bộ lọc, không mời nhập lại nguồn đã có.
3. **Hàng tài liệu.** Tên → nhà phát hành, loại, số trang, số claim → tình trạng văn bản → ngày công bố → Mở. Đếm trang có `text.trim()` trên tổng trang: không có / một phần / toàn bộ. Hiện số trang OCR cần kiểm tra riêng. Lỗi hoặc tiến độ trích xuất thuộc lần chạy và trang cụ thể. Không suy ra “đã lập chỉ mục”, “đã duyệt” hay “đã xác thực PDF” từ lượng văn bản.
4. **Trình đọc.** Chuyển văn bản/PDF gốc, điều hướng trang, sửa thông tin tài liệu, đề xuất liên kết. Chọn đoạn liên tục để ghi nhận thủ công; trang quét cho chọn ngôn ngữ, xem, bỏ hoặc xác nhận OCR. Trích xuất AI là tùy chọn: chọn trang, xem giới hạn, chi phí dự kiến và bộ nhớ đệm trước khi chạy; giữ kết quả từng trang khi dừng, cho thử lại trang lỗi. Trợ giúp đoạn chọn không tạo claim.
5. **Evidence & Claims.** Hàng chính là một claim. Xem phạm vi, cơ sở, kỳ, giá trị/đơn vị, các cảnh báo đối soát, từng nguồn và bốn chiều trạng thái. Bộ lọc riêng cho số claim và số trích dẫn. Hỏi đáp cục bộ mở đúng trích dẫn. **Rà soát mục này** chuyển đúng claim kể cả khi đã có lịch sử.
6. **Review Queue.** Không chọn sẵn quyết định. Chuyển qua các nguồn cùng claim mà vẫn giữ nháp. Sau khi lưu thành công, thông báo kết quả và chuyển mục kế tiếp cần xử lý; nếu hết thì giữ mục cuối để sửa bằng quyết định mới. Nếu còn cảnh báo mở, chỉ rõ lý do và lối sang Findings. [Quy tắc đếm và quyết định](evidence.md).

### Ví dụ bố cục Review Queue · C006

Ví dụ lấy từ [hồ sơ AAHK gốc](../../public/pilot/workspace.dev.json), trước khi ghi quyết định. Cột trái và phải dưới đây là thứ tự nội dung, không phải các hộp giao diện. Trên điện thoại đặt phần nguồn ngay sau phát biểu và trước biểu mẫu.

| Phát biểu và quyết định | Trang nguồn đang đối chiếu |
|---|---|
| **T2 Concourse** · Dự án · Số liệu công bố · 31/03/2025 | **Sustainable Finance Transactions Annual Report 2024/25** · công bố 29/08/2025 |
| As of 31 March 2025 HK$6,177 million of 2023 Green Bond proceeds had been allocated to the T2 Concourse. | [D003 · PDF tr. 10](../../public/pilot/D003_AAHK_Report_2024_25.pdf#page=10) · EV006 |
| Nhập thủ công · Khớp văn bản trang · Chưa duyệt · Chưa rõ độ mới | “Bond proceeds allocated (as of 31 March 2025) 2022 Green Bond: HK$5,498 million 2023 Green Bond: HK$6,177 million” |
| **Đánh giá** · Chọn quyết định… → Lý do và nguồn → Lưu đánh giá | Đối chiếu hàng **2023 Green Bond** với hàng 2022 trên trang. Chỉ làm nổi nguyên đoạn tìm được. |

**Điểm cần kiểm tra:** cùng một đoạn có hai số tiền. Khớp nguyên văn không xác định người trích đã chọn đúng dòng. Khi xem R2, mở thêm [D004 · PDF tr. 10](../../public/pilot/D004_AAHK_Report_2023_24.pdf#page=10) để so với 6.051 triệu HK$. Đánh giá C006 không tự quyết định C005 hoặc R2.

## 4. Luồng giám sát và bàn giao

**Credit Risk → Monitoring Overview → Findings & Alerts → nguồn → quyết định hoặc câu hỏi → báo cáo.**

- Đầu trang ghi lần so sánh gần nhất, ngày chốt, phạm vi thực, nguồn kết quả và thay đổi nếu so sánh được. Phân biệt chưa chạy, đang chạy, chạy lỗi, không có phát hiện và kết quả cũ. Lỗi lần mới giữ lần thành công trước với ngày riêng. Số đếm `agent` hiện dùng chung số phát hiện với `findings`; chỉ hiện số này một lần ở kết quả.
- **Chạy so sánh** trực tiếp vẫn hoạt động. Trong **Cách chạy và lịch**, giữ mục tiêu, quyền gửi, công cụ, dừng/bàn giao, lịch nhắc, chạy tự động có đồng ý khi mở tab và lịch sử từng bước. Không đặt Agent thành điểm đến thứ 16. Không tiến lịch khi chu kỳ thất bại hoặc chưa so sánh. Giữ các giới hạn và dữ liệu gửi theo [hợp đồng hiện tại](../../README.md#data-and-services).
- **Findings & Alerts.** Ưu tiên kết quả cần xử lý, tiêu đề nghiệp vụ, tín hiệu máy, trang trích, lý do, bước tiếp theo, quyết định và lịch sử. Duyệt theo từng phát hiện; liên kết R3/G9 cùng quan sát, giữ từng kết quả. Soạn và tải câu hỏi mở theo tổ chức phát hành, không gửi tự động.
- **Historical Comparison.** Ngày công bố quyết định tài liệu đủ điều kiện. Tách ngày quan sát, công bố, thời điểm chạy và quyết định hiện tại. Cho xem số tài liệu bị loại. Khi chưa có ngày công bố, vẫn đọc và duyệt được. Giữ ví dụ T2 2026 độc lập với ba replay đã ghim.
- **SLL & ESG.** Dùng ngày chốt riêng theo Hong Kong. Đọc KPI, chiều so sánh, ngày quan sát và ngày công bố kết quả trước khi kết luận phép tính. Tra cứu sự kiện từ công bố và ngược lại. Hồ sơ minh họa tách riêng; không đưa vào số đếm trái phiếu. [Quy tắc nguồn ngoài](evidence.md).
- **Reports → Evidence Export.** Hiện trái phiếu, tìm kiếm, ngày chốt, lựa chọn, số claim và lý do loại phát hiện. Chỉ lấy phát hiện đủ nguồn, cùng ngày và còn phù hợp. Xem lại trích dẫn, lịch sử và giới hạn trước khi in hoặc tải. Tách dữ liệu nghiệp vụ khỏi gói kỹ thuật theo [bảng đầu ra](acceptance.md).

## 5. Nhãn hành động và trạng thái trọng yếu

Nội dung đề xuất để triển khai trong hệ thống dịch hiện có. Dùng định dạng số và ngày theo ngôn ngữ giao diện. Giữ nguyên phát biểu gốc, tên báo cáo, lời trích và ghi chú người duyệt. `{n}` là số claim phân biệt, không phải số trích dẫn.

| English | Tiếng Việt | 繁體中文（香港） |
|---|---|---|
| Create a bond | Tạo trái phiếu | 新增債券 |
| Upload source PDF | Tải PDF nguồn lên | 上載來源 PDF |
| Resume workspace | Tiếp tục làm việc | 繼續工作 |
| Review 1 claim / Review {n} claims | Rà soát {n} phát biểu | 覆核 {n} 項陳述 |
| Matched page text | Khớp văn bản trang | 與頁面文字相符 |
| Matched OCR text. Check the original image. | Khớp văn bản OCR. Hãy kiểm tra ảnh gốc. | 與 OCR 文字相符。請核對原圖。 |
| Original PDF missing | Thiếu PDF gốc | 缺少原始 PDF |
| Pending human review | Chưa duyệt | 待人手覆核 |
| Insufficient evidence | Chưa đủ bằng chứng | 證據不足 |
| Freshness unknown | Chưa rõ độ mới | 未確定資料是否仍然適用 |
| Saved in this browser | Đã lưu trong trình duyệt này | 已儲存於此瀏覽器 |
| Retry opening workspace | Thử mở lại hồ sơ | 重試開啟工作區 |
| Export records without PDFs | Xuất hồ sơ không kèm PDF | 匯出記錄（不包括 PDF） |

# Nghiệm thu theo giai đoạn

[Đặc tả trải nghiệm](README.md) · [Hợp đồng bằng chứng](evidence.md) · [Kiểm thử trình duyệt hiện hành](../../scripts/product-qa.mjs)

**Đường cơ sở:** bản `f7c1938` có 62 ca trình duyệt. Các mã P2, P3, P4 là tiêu chí nghiệm thu. Xem [kiểm thử luồng chính](../../scripts/core-workflow-qa.mjs) và [kết quả trên bản phát hành](../../screenshots/product-production-qa.json) để biết phạm vi thực tế. P2-10 vẫn là điều kiện trước khi cho ghi trạng thái hiệu lực mới; ứng dụng chỉ diễn giải các bản ghi cũ. Chi tiết kho trong System Status và Storage & Backup thuộc Phase 4.

## 1. Khôi phục và bảo vệ hồ sơ

[Kho IndexedDB](../../src/lib/product/storage.ts) lưu hồ sơ, PDF tải lên, các lần trích xuất, bộ nhớ đệm, phân tích, chu kỳ và báo cáo. [Monitoring](../../src/lib/product/monitoring.ts), lịch nhắc, tùy chọn và nhật ký thao tác dùng localStorage. Phase 2 giới hạn thời gian đọc hồ sơ ở 10 giây, tách lỗi đọc lịch sử khỏi lỗi ghi phân tích. Khi mở lại, ứng dụng tìm kết quả khớp đầu vào trong năm bản gần nhất. Thử lưu lại dùng đúng ID, ngày chốt và quyết định tại thời điểm phân tích. Thời hạn đọc không áp dụng cho giao dịch ghi đang chạy.

| Tín hiệu | Hiển thị và hành động | Quy tắc bảo toàn |
|---|---|---|
| Đang đọc | “Đang mở hồ sơ trong trình duyệt này…” với `role=status`. Trang chủ và liên kết PDF công khai vẫn đọc được. | Chặn nhập mẫu, nhập thay thế, ghi và lịch tự chạy. Không hiện số 0 tạm thời. |
| IndexedDB bị chặn hoặc chưa xong sau 10 giây | “Chưa mở được hồ sơ. Hãy đóng các thẻ VeriGreen khác rồi thử lại.” **Thử mở lại hồ sơ** | Không kết luận mất dữ liệu. Đóng kết nối trả về trễ, bỏ qua kết quả cũ. Không khởi động hai lần ghi. |
| Không thể truy cập hoặc hồ sơ không hợp lệ | Thông báo rõ lỗi, **Thử lại**, chi tiết kỹ thuật trong System Status | Giữ dữ liệu gốc. Không khởi tạo hồ sơ trắng đè lên dữ liệu, không gợi ý xóa dữ liệu trình duyệt. Chặn ghi tới khi xác nhận kho hợp lệ. |
| Đọc xong, không có bản ghi | Chỉ lúc này mới hiện trạng thái bắt đầu. Nếu SLL có dữ liệu, mở được khu vực đó. | Không nhầm trạng thái chưa đăng nhập khi bật xác thực với kho trống. |
| Đọc hồ sơ thành công, một phần lịch sử lỗi | “Đã mở hồ sơ. Chưa đọc được lịch sử phân tích.” **Tải lại lịch sử** | Cho đọc phần hợp lệ; báo riêng từng kho lỗi. Không ghi đè phần chưa đọc, không trình bày lỗi là 0 kết quả. |
| Đang lưu → xong | “Đang lưu…” → “Đã lưu trong trình duyệt này” | Chỉ sau `transaction.oncomplete` của dữ liệu tương ứng. Với localStorage kiểm tra thao tác ghi thành công. Không suy ra nhật ký hay báo cáo cũng đã lưu. |
| Hết dung lượng / giao dịch hủy | “Chưa lưu được. Nội dung đang sửa vẫn ở đây.” **Thử lưu lại** | Giữ biểu mẫu và nguồn trong phiên; không chuyển claim, ghi quyết định trùng, mất PDF cũ hoặc cộng số thành công. Không báo nháp tồn tại qua tải lại nếu chỉ giữ trong bộ nhớ. |

**Phân tích chưa lưu:** người dùng vẫn có thể ghi quyết định. Đổi ngày, chạy lại, nạp kết quả khác và thay hồ sơ cần đợi lưu lại thành công hoặc xác nhận bỏ kết quả. Khi đọc lịch sử, nếu gặp bản ghi hỏng, ứng dụng cảnh báo và tìm tiếp bản khớp còn đọc được trong năm bản gần nhất, giữ nguyên dữ liệu trong kho.

Thông báo thường trực: **“Chỉ lưu trong trình duyệt này. Dữ liệu không tự đồng bộ sang thiết bị khác và có thể mất khi xóa dữ liệu trang.”** Liên kết tới Storage & Backup thuộc Phase 4. Cạnh mỗi hành động từ xa nêu rõ phần gửi đi theo [bảng dịch vụ](../../README.md#data-and-services).

**Lần xuất gần nhất:** nhật ký `workspace.export` chỉ chứng minh ứng dụng đã yêu cầu tải. Ghi “Lần yêu cầu xuất hồ sơ gần nhất” kèm thời điểm nếu đối chiếu được đúng hồ sơ; chưa biết thì “Chưa có thông tin”. Không coi việc tạo liên kết tải là bằng chứng người dùng đã lưu tệp. Nhật ký có giới hạn, thiếu dòng export không có nghĩa chưa từng xuất.

## 2. Phạm vi xuất, nhập và phục hồi

| Người dùng cần | Đầu ra và phạm vi thực tế | Điều phải nói trước hành động |
|---|---|---|
| Giữ hồ sơ trái phiếu | `sentinel-evidence-pack.json` · toàn bộ hồ sơ gồm văn bản trang và lịch sử quyết định | Không kèm byte PDF tải lên, lịch sử chạy, nhật ký thao tác riêng, báo cáo, cài đặt hoặc SLL. Giữ riêng PDF gốc. Không gọi đây là “sao lưu toàn bộ”. |
| Nhập hồ sơ | [Kiểm tra JSON](../../src/lib/product/import.ts), đối chiếu ID và SHA-256 PDF cục bộ, xác nhận thay thế | Xem số hồ sơ, PDF giữ lại, thiếu và sẽ bị loại. Hủy hoặc lỗi phải giữ nguyên. Xác nhận mới thay trong một giao dịch. Không tái sử dụng nháp/lịch sử không cùng hồ sơ. |
| Kiểm tra kỹ thuật | JSON đầu vào phân tích theo ngày hoặc toàn bộ khi không chốt ngày | Chỉ trang được viện dẫn cùng dữ liệu nghiệp vụ đủ điều kiện; không bao gồm quyết định người duyệt và PDF gốc. Không dùng để phục hồi. |
| Chia sẻ bản rà soát | Markdown cục bộ, báo cáo từ trích đoạn được chọn, in/lưu PDF bằng trình duyệt | [Phạm vi](../../src/lib/product/report-scope.ts) phụ thuộc thao tác, lựa chọn và ngày chốt. Xem lại lý do duyệt trước chia sẻ. Mở hộp thoại in không xác nhận tạo tệp. |
| Tra cứu thao tác | JSON nhật ký `verigreen-audit-v1` riêng | Phạm vi trình duyệt và số sự kiện còn giữ; thiếu nội dung đầy đủ của thay đổi và quyết định. |
| Chuyển dữ liệu giám sát | JSON SLL & ESG đến ngày chốt; nhập bổ sung bỏ qua bản trùng, báo xung đột | Không có claim trái phiếu, hộp tin hay ghi chú. Nhập có thể có mục sau ngày chốt. **Download review case** riêng chứa mục, đối chiếu và ghi chú áp dụng nếu có. |
| Hỏi tổ chức phát hành | Tệp câu hỏi còn mở theo tổ chức và nguồn | Là bản nháp chưa gửi. Không tự gửi thư hoặc chia sẻ tài liệu. |

## 3. Thứ tự triển khai và ca nghiệm thu mới

### Phase 2 · Luồng chính

Thứ tự đề xuất: bảo vệ khôi phục → bộ chọn dữ liệu dùng chung → điều hướng và Overview → thư viện → chi tiết bằng chứng và hàng chờ. Trước khi mở tính năng ghi mới, hoàn tất tương thích ở [hợp đồng bằng chứng](evidence.md). Giữ được cả thao tác hiện tại trong lúc chuyển đổi.

| Mã | Thao tác kiểm thử | Điều kiện đạt |
|---|---|---|
| P2-01 | Giả lập mở kho chậm, chặn nâng cấp, lỗi đọc và lần thử cũ trả về sau lần mới | Thử lại được, không nhấp nháy hồ sơ rỗng, không thay đổi dữ liệu, lần cũ không ghi đè. Lỗi lịch sử chỉ ảnh hưởng lịch sử. |
| P2-02 | Mở `/` có UTM, Home/logo, Tiếp tục, mở đích trực tiếp, dùng Back/Forward và khóa không hợp lệ | Đúng trang, tiêu đề, focus, nguồn, nháp và phạm vi. Chỉ có SLL vẫn tiếp tục được. Trình duyệt không lưu thông tin hồ sơ trong URL. |
| P2-03 | Tạo trái phiếu, hủy tải, quay lại, tải PDF trùng hoặc sai rồi tải bản hợp lệ | Không mất trái phiếu, không tạo nguồn trùng; mở đúng tài liệu; định danh và liên kết chưa đủ căn cứ vẫn chờ kiểm tra. |
| P2-04 | AAHK gốc: lọc `COMBINED_REPORT`, thêm từ 01/01/2025, đổi ngày hoặc kỳ, tìm vô nghiệm, xóa lọc | Lần lượt 3 tài liệu → chỉ D003 → đúng phạm vi → 0 có lối xóa lọc → 5. Bộ 3 PDF riêng kiểm tra ngày chưa rõ. Không đổi phạm vi xuất ngầm. |
| P2-05 | PDF có trang chữ và trang quét; bỏ OCR rồi chấp nhận, trích xuất AI trên trang OCR; thử thủ công trên trang khác | Xuất xứ đúng từng trang. Kiểm tra khớp văn bản OCR không xóa cờ cần xem bản gốc. Thiếu tệp sau nhập JSON vẫn phân biệt với lệch trích dẫn. |
| P2-06 | Dùng C006, thử sai trang, chuỗi chỉ có khoảng trắng, sai số và câu trích nhiều dòng; thử claim có hai trích dẫn | Lỗi ở đúng bước, không ghi sai, không làm mất nguồn hợp lệ. Mở và quay lại từng trang. Matched vẫn có thể đang chờ người duyệt. |
| P2-07 | AAHK mới có 16 claim. Duyệt C006 riêng khi chưa chạy phân tích, lần lượt chọn chưa đủ bằng chứng rồi có hỗ trợ | Từ 16 mục cần rà soát, còn 16 rồi 15; số chưa duyệt lần lượt 16 → 15 → 15. Giữ cả hai quyết định và lý do sau tải lại. |
| P2-08 | Đổi claim, mở PDF rồi quay lại, ghi thiếu lý do, giả lập hết dung lượng, thử lưu lại | Không tự quyết định, không trộn nháp; chỉ thành công mới chuyển. Không ghi đúp. Hết việc vẫn xem lại quyết định được. |
| P2-09 | Mở bản cũ có `OUTDATED`, bản có cùng ID nhưng nguồn khác, bản có phát hiện cho nhiều claim | Lịch sử, hiệu lực cũ và dữ liệu gốc giữ nguyên. Không suy ra nguồn thay thế hoặc quyết định cho claim khác. Không áp nháp theo ID xuyên hồ sơ. |
| P2-10 | Tạo bằng chứng đã được hỗ trợ ở kỳ gốc, có đính chính sau ngày chốt và quan hệ thay thế | Không lộ nguồn tương lai. Sau ngày hiệu lực, Superseded dẫn đến bản mới và vẫn thấy đánh giá gốc. Chặn vòng lặp. Xuất/nhập lại giữ đủ bốn chiều trước khi cho ghi thật. |

### Phase 3 · Giám sát

| Mã | Thao tác kiểm thử | Điều kiện đạt |
|---|---|---|
| P3-01 | Chưa chạy, chạy thành công không có phát hiện, từ chối quyền, lỗi, đổi hồ sơ, mở lịch sử | Các tình huống phân biệt rõ. Không thay số liệu thật bằng 0 khi lỗi. Chạy trực tiếp vẫn độc lập với planner. Chỉ chu kỳ so sánh thành công tiến lịch. |
| P3-02 | Mở 3 replay theo bảng dưới; đổi sang ngày không ghim và mở ví dụ T2 2026 | Không dùng nhầm replay. Ví dụ 2026 tôn trọng 27/28 tháng 8 và không đổi 3 tệp. Không có dịch vụ thì hiện tình trạng thật. |
| P3-03 | Đối chiếu R2, R3, R4; chạy riêng ca có G9; ghi quyết định ở Findings rồi trở về claim | +126 triệu HK$ (+2,08%), ước tính giảm 400 tCO₂e/năm (−2,29%), tỷ lệ 51/49 của năm 2023 không chứng minh tỷ lệ cuối kỳ 2025. R3/G9 có lịch sử riêng. |
| P3-04 | HKEX 00171 và 01747, HKMA; đổi pháp nhân, thử phản hồi thiếu, cache, nguồn lỗi và bản ghi nhập cũ | Không tự ghép cá nhân vào doanh nghiệp. Có đường dẫn, ngày công bố, mốc lấy nguồn và ghi hồ sơ khi biết. Không dùng thời gian cache hoặc thời gian duyệt để điền mốc thiếu. |
| P3-05 | Đổi ngày replay, chọn ngày riêng cho SLL, thêm kết quả khoản vay công bố muộn, thêm sự kiện liên quan và mở chiều ngược | Không lộ kết quả tương lai trong danh sách, chi tiết, khóa duyệt hoặc xuất. Đối chiếu thay đổi mở lại việc rà soát đúng đối tượng. Demo không làm bẩn hồ sơ thật. |

### Phase 4 · Báo cáo, lưu trữ và tiếp cận

| Mã | Thao tác kiểm thử | Điều kiện đạt |
|---|---|---|
| P4-01 | Chọn trái phiếu, lọc claim, đổi ngày, bỏ một nguồn so sánh, in và mở lại một báo cáo cũ | Phân biệt thiếu phân tích, khác ngày, dữ liệu cũ, chỉ một phần, không khớp lựa chọn và chạy ra 0. Không sửa bản đã lưu. Nguyên văn, mã trái phiếu, trạng thái và lịch sử khớp đúng phạm vi. |
| P4-02 | Mở ba loại lịch sử, vượt 500 thao tác trong bản thử, chặn localStorage, xem quyết định chưa có tên | Không nhận log thao tác làm lịch sử phiên bản. Nhận biết giới hạn lưu, lỗi ghi và người duyệt chưa rõ. Việc mất dòng thao tác không xóa lịch sử quyết định. |
| P4-03 | Xuất từng loại, hủy tải hoặc in, nhập hồ sơ khớp/không khớp PDF, hủy và xác nhận, thử lại trên kho thử tách biệt | Đúng bảng phạm vi. Hủy giữ nguyên byte PDF và lịch sử. Không có thông báo “đã sao lưu” thiếu căn cứ. Không xóa dữ liệu trình duyệt của người dùng để thử. |
| P4-04 | Kiểm tra đủ 15 khóa, hướng dẫn 6 bước, phím Tab/Shift+Tab, Enter, Space, Escape, thu phóng, thu gọn và trình đọc màn hình | Mỗi tác vụ có điểm đến và đường quay lại, focus nhìn thấy và trả đúng nơi, nhãn và thông báo được đọc, không yêu cầu hover hoặc chỉ nhìn màu. |
| P4-05 | EN/VI/ZH-HK, sáng/tối, 320/360/390/768/1024/1280/1600 px, tên dài và bảng PDF | Theo [DESIGN.md](../../DESIGN.md). Không tràn ngang trang hoặc che nguồn, nút lưu, hộp thoại hay lựa chọn khi mở bàn phím. |

## 4. Mốc đối chiếu trước mỗi lần phát hành ứng dụng

| Ngày chốt | Tài liệu / claim / phát hiện | Kết quả mẫu theo thứ tự hiển thị |
|---|---|---|
| 15/01/2023 | 2 / 2 / 0 | [Đã chạy, không có phát hiện](../../public/pilot/analysis_result_dev_2023-01-15.json) |
| 01/09/2024 | 4 / 9 / 1 | [R4](../../public/pilot/analysis_result_dev_2024-09-01.json) |
| 31/12/2025 | 5 / 16 / 4 | [R4 → R1 → R2 → R3](../../public/pilot/analysis_result_dev.json), không có `YES` |

- So sánh byte các tệp ghim, giữ `run-dev-replay-`, `verigreen-graph 1.2.2`, G1–G9 và R1–R4. Tách ca chạy dịch vụ thật khỏi ca ghim. Bao gồm từ điển không cần khóa, giới hạn `/api/explain`, mô hình không khả dụng và luồng thủ công.
- Kiểm tra bằng bản sao của từng dạng dữ liệu cũ và hồ sơ mới. So ID, SHA-256 PDF, trích dẫn, metadata, lịch sử phân tích, quyết định, báo cáo, thiết lập, ngôn ngữ và dữ liệu giám sát trước/sau. Không chạy thử phá hủy trên hồ sơ thật. Nếu lỗi, dừng chuyển đổi và giữ đường đọc phiên bản gốc.
- Khi có thay đổi ứng dụng: chạy typecheck, test sản phẩm, build, các bộ Python service/numeric/evaluation/benchmark, browser smoke và bộ QA trên dev, preview bản dựng và production. Đối chiếu **hành vi** của 62 ca, không giảm độ chặt khi đổi selector. Báo riêng lỗi ứng dụng, nguồn ngoài và tiện ích nền tảng. Không phát hành điều khiển rỗng, giá trị giả hoặc đường dẫn chưa hoạt động.
- Đối chiếu các thay đổi giao diện giữa hai phiên trước khi sửa. Nếu có định hướng xung đột, dừng phần liên quan để người dùng quyết định. Khi phát hành thay đổi giao diện, kiểm tra lại ảnh proposal và độ khớp của video demo.

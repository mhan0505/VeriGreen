# VeriGreen: rà soát một báo cáo trái phiếu xanh

[Mở bản demo](https://baseproduct.vercel.app/) · [Ví dụ AAHK và MTR bằng tiếng Anh](DEMO_SCRIPT.md) · [Cấu hình và kiểm thử](../README.md#development)

Bạn vừa nhận báo cáo mới. Trước khi cập nhật hồ sơ, hãy xác định khoản phân bổ nào đã thay đổi, số liệu nào chỉ là ước tính và câu hỏi nào cần gửi tổ chức phát hành.

## 1. Chọn nguồn

Chọn **Tiếng Việt** ở đầu trang. Mỗi lần mở hoặc tải lại ứng dụng, bạn sẽ thấy trang chủ có ảnh T2 Concourse. Nếu trình duyệt đã lưu hồ sơ, chọn **Tiếp tục làm việc**. Trong cùng phiên, bấm **Trang chủ** hoặc logo **VeriGreen** rồi chọn **Tiếp tục làm việc** để quay lại thẻ hoặc trang PDF đang xem.

Mở lại **Hướng dẫn nhanh** khi cần. Có thể bắt đầu theo một trong các cách sau:

- **Thêm trái phiếu**: nhập tên pháp nhân, tên trái phiếu, ISIN nếu có và căn cứ nhận diện. Chọn **Lưu** để tự động mở biểu mẫu nhập PDF. Chọn tệp rồi bấm **Đọc và lưu PDF**. Chỉ ghi ngày công bố khi có nguồn xác nhận. Kỳ báo cáo và ngày công bố có thể khác nhau.
- **Mở ví dụ AAHK**: so sánh các kỳ với 5 tệp PDF và 16 thông tin có trích dẫn. Để tự trích xuất, chọn **Mở 3 tệp PDF**; bộ này chưa có ngày công bố.
- **SLL & ESG**: theo dõi mục tiêu khoản vay hoặc công bố ESG ngay cả khi chưa có hồ sơ trái phiếu. Xem [bước 6](#6-đối-chiếu-mục-tiêu-khoản-vay-và-công-bố-esg).

## 2. Ghi nhận thông tin kèm trang nguồn

Vào **Tài liệu → Đọc tài liệu**. Trong **Văn bản trang**, chọn một đoạn liền mạch rồi bấm **Ghi nhận thông tin công bố**. Giữ nguyên câu trích, số liệu và đơn vị. Ghi rõ kỳ báo cáo, phạm vi và cơ sở: số thực tế đã công bố, cam kết, ước tính hay ý kiến đánh giá. Tổng của danh mục không cho biết riêng một trái phiếu đã tài trợ bao nhiêu.

- Chuyển sang **PDF gốc** để kiểm tra tiêu đề cột và chú thích. Với trang quét thiếu lớp chữ, chọn tiếng Anh, tiếng Việt hoặc tiếng Trung phồn thể rồi chạy [OCR](OCR.md). So sánh chữ số, từ được đánh dấu và các dòng bảng với bản gốc trước khi chấp nhận. OCR chạy trên trình duyệt và mặc định tải mô hình từ CDN.
- **Giải thích đoạn đã chọn** có từ điển cục bộ. Nếu máy chủ đã cấu hình mô hình, bạn có thể hỏi thêm về đoạn đang đọc. Câu trả lời không thay đổi hồ sơ.
- **Trích xuất bằng AI → Chọn trang liên quan** gợi ý trang theo chủ đề và số liệu. Kiểm tra phạm vi trang, phần đã lưu trong bộ nhớ đệm, chi phí ước tính và ngân sách trước khi gửi. Các đề xuất qua bước đối chiếu trích dẫn vẫn chờ người rà soát. Kiểm tra lại số, tiền tệ, đơn vị, kỳ và phạm vi trong **Bằng chứng**.

## 3. So sánh các kỳ

Trong **Phát hiện**, để trống **Ngày chốt dữ liệu lịch sử** nếu cần xem cả tài liệu chưa rõ ngày công bố. Khi có ngày chốt, hệ thống chỉ dùng tài liệu đã công bố đến hết ngày đó. Chọn **Chạy phân tích** và đọc yêu cầu cho phép gửi dữ liệu. Dịch vụ đồ thị có thể nhận thông tin hồ sơ, trích dẫn và văn bản các trang được dẫn. Tệp PDF gốc và quyết định rà soát được giữ ngoài yêu cầu này.

Giữ nguyên hồ sơ ví dụ AAHK và thử các mốc dưới đây trong **Lịch sử**. Kiểm tra những tài liệu bị loại theo ngày công bố trước khi chạy. Xem **Nguồn phát hiện** để biết kết quả đến từ tệp mẫu hay dịch vụ đồ thị. Quyết định của người rà soát phản ánh công việc hiện tại.

| Ngày chốt | Kết quả trong tệp mẫu |
| --- | --- |
| [31/12/2025](../public/pilot/analysis_result_dev.json) | Tình trạng phân bổ vốn (R1), Vốn cho T2 Concourse (R2), Tác động môi trường ước tính (R3) và Tỷ lệ tài trợ mới và tái tài trợ (R4). |
| [01/09/2024](../public/pilot/analysis_result_dev_2024-09-01.json) | Chỉ còn R4. Đọc lại kỳ gần nhất trong hồ sơ ở mốc này. |
| [15/01/2023](../public/pilot/analysis_result_dev_2023-01-15.json) | Đã chạy phân tích và không có phát hiện. Nếu dịch vụ gặp lỗi, ứng dụng sẽ báo lỗi riêng. |

Trở về mốc 31/12/2025 và chạy lại. Chọn **Vốn cho T2 Concourse**, mở trang 10 của [báo cáo 2023/24](../public/pilot/D004_AAHK_Report_2023_24.pdf#page=10) và [báo cáo 2024/25](../public/pilot/D003_AAHK_Report_2024_25.pdf#page=10). Cùng cột trái phiếu năm 2023, vốn phân bổ tăng từ 6.051 lên 6.177 triệu HKD. Ở R3, thay đổi lượng phát thải tránh được **ước tính** chưa đủ để kết luận hiệu quả thực đo giảm.

## 4. Giao việc cho trợ lý và rà soát kết quả

Trong **Giám sát**, xem ngày chốt và thời điểm chạy thành công gần nhất. Nếu có kết nối mô hình, vào **Cách chạy và lịch → Mục tiêu giám sát**, nhập yêu cầu rồi chọn **Chạy lượt giám sát**:

> Đối chiếu bằng chứng và so sánh phân bổ vốn qua các kỳ. Nếu còn thiếu tỷ lệ tái tài trợ, hãy tìm trong các trang đã lưu và soạn câu hỏi cho tổ chức phát hành.

Trong **Hoạt động của trợ lý**, xem từng bước, trang gợi ý và lý do dừng. Mô hình nhận mục tiêu, ngày chốt, số lượng hồ sơ và kết quả tổng hợp để chọn công cụ tiếp theo. Tránh đưa thông tin riêng tư vào mục tiêu. **Lý do do mô hình chọn** tương ứng với một mã hợp lệ. Nếu mô hình không gửi mã, ứng dụng dựa vào thao tác và kết quả trước đó để đưa ra **Lý do suy ra trên thiết bị**.

Trợ lý tìm trang trên trình duyệt. Chỉ bước so sánh bằng đồ thị mới có thể trả về phát hiện. Xem **Số lần gọi đồ thị qua HTTP** để biết lý do thử lại. Khi gặp lỗi mạng, hết thời gian phản hồi hoặc dịch vụ tạm ngừng, trợ lý có thể gọi lại một lần trong thời hạn ban đầu. Nếu đã hủy, hết hạn mức hoặc kết quả không hợp lệ, trợ lý không thử lại. Khi thiếu mô hình, vẫn có thể rà soát thủ công và chạy phân tích trực tiếp.

1. Trong **Phát hiện → Câu hỏi cho tổ chức phát hành**, chọn pháp nhân, sửa câu hỏi và xóa nội dung câu muốn bỏ qua. Có thể mở PDF rồi quay lại bản nháp trong cùng thẻ. **Xuất câu hỏi** trước khi tải lại trang. Ứng dụng không gửi thư.
2. Mở **Tỷ lệ tài trợ mới và tái tài trợ** (R4), kiểm tra nguồn và ghi quyết định **Chưa xác minh** nếu chưa đủ bằng chứng. Ví dụ: “Hồ sơ ghi tỷ lệ 51%/49% tại 31/03/2023. Đề nghị cung cấp tỷ lệ tại 31/03/2025, cách tính và trang nguồn.” Hồ sơ thiếu một số liệu chưa đủ để khẳng định tổ chức phát hành không công bố số liệu đó.
3. Trong **Hàng chờ rà soát**, dùng mũi tên hoặc danh sách để chuyển mục. Xem trang trích dẫn cạnh nội dung đang xét. **Lưu quyết định rà soát** giữ lại lịch sử và chuyển sang mục tiếp theo còn chờ. Kết quả máy đề xuất và quyết định của người rà soát được hiển thị riêng.
4. Chạy lại nếu phân tích đã cũ. Nhãn **Không đổi so với lần trước** so sánh kết quả máy trên cùng dữ liệu đầu vào và ngày chốt.

**Nhắc rà soát** hoạt động trên trình duyệt. Tự chạy cần có lịch đến hạn, thẻ đang mở, dữ liệu kèm bằng chứng và sự đồng ý phân tích đồ thị. Chỉ lượt thành công có bước so sánh mới cập nhật lịch. Lượt lỗi hoặc không chạy so sánh sẽ tạm dừng chế độ tự chạy. Các tính năng dùng mô hình chia sẻ hạn mức mặc định 120 lượt gọi mỗi ngày trên từng phiên máy chủ đang chạy. Hạn mức đặt lại khi phiên mới khởi động.

## 5. Lập báo cáo và bàn giao

Trong **Báo cáo**, kiểm tra **Ngày chốt công bố**, bộ lọc và các mục đã chọn. Bỏ chọn một nguồn của R2 rồi xem số phát hiện đính kèm thay đổi. Hệ thống chỉ đính kèm phát hiện còn hiệu lực, cùng ngày chốt và đủ thông tin cùng bằng chứng liên quan. Ngày chốt lọc nguồn; quyết định rà soát phản ánh công việc hiện tại.

Xem **Tóm tắt ngoại lệ** khi thay đổi lựa chọn. Ứng dụng lập phần này cho cả hai bản Markdown, nêu tối đa ba mục và tách đề xuất của máy khỏi quyết định của người rà soát.

Khi chọn **Tạo báo cáo** (`report-v6`), máy chủ ứng dụng nhận thông tin đã chọn, trích dẫn, kết quả đối chiếu, ghi chú rà soát liên quan và phát hiện đủ điều kiện. Mô hình chỉ nhận các trích đoạn đã đánh số cùng cơ sở của từng thông tin để xếp hạng. Nếu mã trích đoạn không hợp lệ và còn hạn mức, ứng dụng có thể yêu cầu mô hình chọn lại một lần. Đối chiếu **Trích đoạn nguồn được chọn** và **Nhật ký nguồn và quyết định** với hồ sơ trước khi chia sẻ.

- **Bằng chứng → Xuất báo cáo** tạo tệp Markdown cục bộ.
- [Hỏi theo bằng chứng](EVIDENCE_QA.md) tìm trong các thông tin đã chọn. Kiểm tra tỷ lệ 51% / 49% của năm 2023 trước khi hỏi về kỳ tháng 3/2025. Mở trích dẫn để xem đúng trang nguồn.
- **In / Lưu PDF** mở hộp thoại in của trình duyệt. Kiểm tra tên tổ chức, trái phiếu và ISIN. Khi chưa có quyết định kèm lý do, báo cáo giữ trạng thái chờ duyệt.
- **Xuất hồ sơ** lưu JSON gồm văn bản trang, bằng chứng và lịch sử rà soát. Lưu riêng tệp PDF gốc. Khi đã có hồ sơ trái phiếu, **Nhập gói hồ sơ (.json)** sẽ yêu cầu xác nhận trước khi thay thế. Chọn **Hủy** để giữ nguyên dữ liệu. Nếu xác nhận, các PDF đã tải lên không khớp với hồ sơ mới sẽ bị xóa khỏi trình duyệt.
- **Nhật ký kiểm toán** có tệp xuất riêng cho các thao tác đã ghi nhận.

## 6. Đối chiếu mục tiêu khoản vay và công bố ESG

Mở **SLL & ESG** khi ngày chốt trái phiếu vẫn ở một mốc cũ. **Công bố đến ngày** mặc định là **hôm nay theo giờ Hồng Kông**, độc lập với ngày chốt trái phiếu. Chỉ nguồn đã có ngày công bố đến mốc này mới xuất hiện.

1. Chọn **Thử tình huống giả định**. Mở thông báo về cầu cảng số 7, chuyển sang mục tiêu xả thải rồi quay lại thông báo. Tại 31/01/2025 đã đến ngày đo nhưng kết quả chưa công bố. Dời mốc đến 10/04/2025 để thấy cả thông báo và số đo 1.280 m³ so với mức tối đa 1.200 m³. Kiểm tra phương pháp đo và điều khoản vay trước khi đánh giá. Ghi chú trong ví dụ chỉ lưu tạm.
2. Chọn **Về hồ sơ của tôi**. Với **SLL · KPI / SPT**, ghi chỉ số, ngưỡng, chiều so sánh, đơn vị, ngày đo và nguồn. Thêm kết quả thực đo kèm nguồn và ngày công bố riêng khi có. Với **HKEX ESG**, nhập thủ công nội dung, mã cổ phiếu, kỳ và đường dẫn hoặc dùng **Nhập JSON**.
3. **Cập nhật tin** lấy một số thông cáo báo chí tiếng Anh gần đây của HKMA. Có thể bật cập nhật định kỳ khi đang xem thẻ này. Đọc bản gốc rồi **Kiểm tra pháp nhân** trước khi lưu sự kiện. Ứng dụng không tự thu thập công bố HKEX.
   [Tra cứu thông báo HKEX](HKEX.md) theo mã cổ phiếu là một thao tác riêng. So sánh 00171 (cá nhân) và 01747 (công ty và cá nhân). Đọc quyết định gốc, kiểm tra chủ thể và xác nhận pháp nhân trước khi liên kết. Ứng dụng chỉ kiểm tra tối đa năm thông báo tiếng Anh từ trang kết quả đầu tiên.
4. Đối chiếu hai chiều giữa sự kiện và hồ sơ cùng tên pháp nhân. Tên trùng giữa nhiều tổ chức trong hồ sơ sẽ làm bước đối chiếu tạm dừng. Kiểm tra dự án và kỳ báo cáo; thứ tự công bố chưa đủ để xác định nguyên nhân.
5. **Ghi nhận rà soát** lưu ghi chú cho dữ liệu đang xem. Bằng chứng mới có thể khiến mục đó cần rà soát lại. **Tải hồ sơ để rà soát** gồm mục đã chọn, các đối chiếu và ghi chú còn áp dụng. **Xuất JSON** chỉ chuyển bản ghi giám sát đến ngày chốt, không kèm ghi chú, hộp tin hay thông tin trái phiếu. Dữ liệu lưu trên trình duyệt, không tự đồng bộ giữa các thiết bị.

**Phạm vi kiểm thử:** [Bộ đối chiếu trên tài liệu công khai](../engine/08_Field_Benchmark/README.md) gồm 118 dòng trích dẫn và 65 phép so sánh do nhóm tự xây dựng từ 5 PDF của AAHK, MTR và CLP. Bộ này chưa có nhãn đánh giá độc lập. Với hai khoản vay ETL02 và ETL04 của CLP, **Số liệu khác nhau trong cùng kỳ** (G6) trả về `UNVERIFIED / NEEDS_REVIEW`. Cần đối chiếu các bảng ở trang 6–8 trước khi kết luận tổ chức phát hành có sai sót.

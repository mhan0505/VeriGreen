# Kịch bản demo VeriGreen — Theo dõi một trái phiếu thật

## Tình huống

Bất kỳ tổ chức phát hành nào cũng có thể dùng luồng này — không cần gói DEV. Bạn là chuyên viên theo dõi một trái phiếu xanh. Báo cáo thường niên mới vừa đến. Trước khi gửi bản tin nội bộ, bạn cần trả lời: Tiền đã được phân bổ ra sao? Số liệu tác động môi trường thay đổi thế nào? Điểm nào cần hỏi lại tổ chức phát hành?

Gói DEV AAHK chỉ là lựa chọn demo nhanh. Luồng chính dưới đây bắt đầu từ trái phiếu và PDF của chính người dùng.

## 1. Mở VeriGreen

**Thao tác:** Chọn **Tiếng Việt** ở đầu trang. Nếu hộp chào mừng xuất hiện, chọn mở hướng dẫn; nếu đã dùng app, bấm **Hướng dẫn nhanh**.

**Phụ đề:** “Báo cáo mới vừa đến. Trước khi cập nhật hồ sơ trái phiếu, tôi cần xem có gì thay đổi và tìm đúng trang nguồn cho từng kết luận.”

## 2. Tạo hồ sơ trái phiếu và nhập nguồn

**Thao tác:** Ở màn hình Agent, bấm **Thêm trái phiếu và nguồn của tôi**. Nhập tên pháp lý của tổ chức phát hành, tên trái phiếu, ISIN nếu có và ghi chú nhận diện. Bấm **Lưu**; VeriGreen tự mở bước **Nhập PDF**. Chọn báo cáo PDF, nhập ngày công bố và kỳ báo cáo nếu tài liệu có ghi rõ, rồi bấm **Đọc và lưu PDF**.

**Phụ đề:** “Tôi không cần dữ liệu mẫu. Tôi tạo đúng hồ sơ trái phiếu đang theo dõi và đưa báo cáo gốc vào workspace. Ngày công bố chỉ được nhập khi nguồn xác lập được ngày đó.”

Sau khi lưu, VeriGreen mở trang tài liệu. Nếu PDF không có lớp chữ, cần OCR bên ngoài trước khi ghi nhận bằng chứng; sản phẩm không tự giả vờ đã đọc được nội dung.

## 3. Đặt mục tiêu cho agent

**Thao tác:** Quay về tab **Agent**. Ở ô **Mục tiêu giám sát**, nhập câu dưới đây:

> Theo dõi trái phiếu xanh này: so sánh tình trạng phân bổ vốn, số tiền phân bổ theo dự án và tác động môi trường qua các kỳ báo cáo. Đánh dấu những điểm chưa đủ bằng chứng để người phụ trách kiểm tra.

**Phụ đề:** “Tôi yêu cầu agent tìm thay đổi về vốn và tác động môi trường. Chỗ nào thiếu bằng chứng thì chuyển cho người rà soát.”

## 4. Tạo dữ liệu có thể kiểm tra

**Thao tác:** Mở tab **Tài liệu**, bấm **Đọc tài liệu**, chọn trang có thông tin cần theo dõi. Bôi đen đoạn trích và bấm **Ghi nhận phát biểu**. Nhập một phát biểu kiểm tra được, chọn phạm vi trái phiếu, kỳ báo cáo và giữ nguyên trích dẫn chính xác. Lặp lại cho các số liệu quan trọng ở các báo cáo khác.

Nếu server đã cấu hình model, có thể bấm **Trích xuất bằng AI** để đề xuất phát biểu từ các trang đã chọn. Xem ngân sách trước khi gửi; mọi phát biểu AI vẫn được đối chiếu quote và cần người rà soát.

**Phụ đề:** “PDF một mình chưa phải là kết quả. Tôi biến những câu cần theo dõi thành phát biểu có quote, trang và phạm vi. Đây là lớp bằng chứng để agent không tự suy diễn.”

## 5. Chạy một lượt giám sát

**Thao tác:** Quay lại tab **Agent**, bấm **Chạy lượt giám sát** (*Run monitoring cycle*). Quan sát kế hoạch và các công cụ thực sự được gọi trong phần **Hoạt động của agent**. Bước lập kế hoạch nhận mục tiêu, ngày phát lại và số lượng hồ sơ; nội dung tài liệu và trích dẫn không nằm trong yêu cầu này.

Nếu SCNet chưa cấu hình, agent sẽ báo rõ và không chạy vòng phân tích giả. Người dùng vẫn có thể tiếp tục kiểm tra tài liệu, ghi nhận claim và review thủ công. Kết quả replay DEV chỉ dùng khi người trình bày chủ động chọn gói DEV; không được áp kết quả AAHK lên dữ liệu của trái phiếu khác.

**Phụ đề khi agent chạy:** “Agent chọn công cụ từ mục tiêu tôi đặt. Tôi có thể xem từng bước đã thực hiện và kết quả nào cần người xử lý.”

**Phụ đề khi model chưa có:** “Agent chưa được kết nối. VeriGreen không tạo finding giả; tôi vẫn có thể xây hồ sơ bằng chứng và đưa điểm chưa chắc chắn vào hàng chờ người rà soát.”

## 6. Đọc phát hiện và mở nguồn

**Thao tác:** Mở **Phát hiện**. Chỉ các finding do graph provider trả về mới xuất hiện. Với dữ liệu riêng, số lượng và nội dung finding phụ thuộc vào claims, nguồn và kết quả provider — không được đọc trước như một kết quả cố định của AAHK.

**Phụ đề:** “Đây là những điểm provider trả về từ các phát biểu tôi đã đưa vào. Mỗi finding phải mở được claim, quote, tài liệu và trang; nếu không có nguồn thì không coi là kết luận.”

**Thao tác kiểm nguồn:** Mở claim liên quan, đi đến tài liệu và trang được dẫn, rồi đối chiếu nguyên văn trong PDF. Không biến một số liệu “estimated” thành số liệu đo thực tế; không biến thiếu dữ liệu trong workspace thành bằng chứng sai phạm.

## 7. Xem hồ sơ ở các thời điểm trước

**Thao tác:** Nếu các tài liệu có ngày công bố, chọn **Replay as-of date** để chạy lại tại một mốc cụ thể. Tài liệu chưa rõ ngày sẽ bị loại khỏi replay lịch sử. Nếu không có ngày hoặc không có fixture/provider phù hợp, kết quả phải hiển thị rỗng hoặc lỗi rõ ràng — không tự điền finding.

**Phụ đề:** “Đổi ngày chốt giúp tôi xem những gì đã có thể biết tại thời điểm đó. Kết quả không có phát hiện và lỗi không lấy được kết quả là hai trạng thái khác nhau.”

## 8. Ghi quyết định rà soát và đề xuất bước tiếp theo

**Thao tác:** Mở **Hàng chờ rà soát** (*Review queue*), chọn claim cần xử lý, chọn **Chưa xác minh** (`UNVERIFIED`) nếu bằng chứng chưa đủ, nhập ghi chú rồi lưu quyết định:

> Hồ sơ đang rà soát chưa có tỷ lệ tài trợ mới/tái tài trợ tại ngày 31/03/2025. Bước tiếp theo: kiểm tra công bố bổ sung hoặc đề nghị đơn vị phát hành cung cấp tỷ lệ cập nhật.

**Phụ đề:** “Tôi lưu quyết định ‘Chưa xác minh’ và giao việc kiểm tra tiếp. Thiếu số liệu trong hồ sơ này chưa đủ để kết luận đơn vị phát hành không công bố.”

## 9. Xuất hồ sơ để bàn giao

**Thao tác:** Bấm **Xuất hồ sơ** (*Export records*) để tải gói JSON chứa tài liệu, bản ghi bằng chứng và lịch sử rà soát.

**Phụ đề kết:** “VeriGreen không yêu cầu tôi phải có gói dữ liệu mẫu. Tôi bắt đầu từ nguồn thật, giữ claim gắn với quote và trang, rồi bàn giao cả bằng chứng lẫn quyết định rà soát. Những gì chưa đủ dữ liệu vẫn được giữ ở trạng thái chưa xác minh.”

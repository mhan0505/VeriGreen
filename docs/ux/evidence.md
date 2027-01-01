# Hợp đồng bằng chứng và lịch sử

[Đặc tả 1.0](README.md) · [Nghiệm thu](acceptance.md) · [Schema hiện hành](../../src/lib/product/contracts.ts)

**Nguyên tắc:** một phát biểu (claim) có thể viện dẫn nhiều đoạn (evidence). Một đoạn có thể phục vụ nhiều phát biểu. Khi đọc một đoạn, luôn cho biết đang đánh giá phát biểu nào. Khi đọc một quyết định, luôn cho biết đối tượng là phát biểu, phát hiện hay hồ sơ giám sát. Bốn chiều dưới đây độc lập, không phải bốn bước bắt buộc nối tiếp nhau.

## 1. Quy tắc hiển thị và lưu

| Chiều và đơn vị | Dữ liệu hiện hành | Quy tắc cho giao diện, dịch vụ và báo cáo |
|---|---|---|
| Xuất xứ · claim × trang trích | `claim.extractionMethod`, metadata model/run/batch, `page.ocr` | `MANUAL` → Manual; `LLM` → AI-extracted. Có `ocr` trên trang tương ứng thì thêm OCR-assisted trước phương thức. Hiện ngôn ngữ, engine, thời điểm, điểm tin cậy và cờ kiểm tra chỉ khi thật sự có trường tương ứng. Không suy ra OCR cho cả tài liệu. |
| Đối chiếu nguồn · từng trích dẫn × phiên bản trang | `documentId`, `page`, `quote`, `page.text`; kiểm tra cục bộ và G7 | Not checked khi chưa kiểm tra hoặc không có đầu vào hợp lệ; Matched khi đoạn liên tục khớp văn bản của đúng trang; Mismatch khi đã có văn bản và kiểm tra thất bại. Ghi rõ kiểm tra văn bản lưu, văn bản OCR hay kiểm tra bởi dịch vụ. |
| Đánh giá của người · đúng đối tượng | `reviews[]`, `claimId`, `findingId?`, `findingReason?`, `decision`, `reason`, `reviewedAt` | Pending nếu chưa có đánh giá nội dung áp dụng; Supported hoặc Contradicted theo quyết định; Insufficient evidence khi người duyệt chủ động chọn `UNVERIFIED`. Không suy từ kết quả máy, điểm OCR hoặc Matched. |
| Độ mới · quan hệ claim–trích dẫn trong phạm vi và thời điểm xác định | Chưa có trường độ mới có cấu trúc | Unknown mặc định. Chỉ ghi Current, Outdated hoặc Superseded khi có căn cứ theo mục 3. Không dùng tuổi tệp, ngày nhập, thời điểm chạy hoặc việc có kỳ mới làm tiêu chí tự động. |

Ví dụ kiểm thử cần tạo riêng: trang quét → người dùng chấp nhận OCR → AI trích xuất → khớp văn bản OCR → chưa duyệt → chưa rõ độ mới. Với hồ sơ AAHK gốc, cả 16 claim là `MANUAL`. Không gắn nhãn AI hoặc Current để minh họa cho dữ liệu này.

### Đối chiếu trích dẫn

1. Kiểm tra đúng tài liệu và trang, nội dung và trích dẫn khác rỗng sau chuẩn hóa. Dùng [normalizeQuote](../../src/lib/product/workspace.ts) (NFKC, gộp khoảng trắng, cắt hai đầu). Chỉ so khớp đoạn liên tục. Giữ nguyên bản để hiển thị, [tô sáng](../../src/lib/product/reader.ts) và xuất. Không dịch, ghép ô hoặc làm tròn trong trích dẫn.
2. Ghi cơ sở đối chiếu ngay bên cạnh nhãn: “Khớp văn bản trang 10” hoặc “Khớp văn bản OCR · kiểm tra lại ảnh gốc”. Tệp PDF gốc có sẵn và đúng mã băm là kiểm tra riêng. Sau nhập JSON thiếu tệp, có thể khớp văn bản đã nhập; phải ghi “Thiếu PDF gốc”, không được ghi “Đã xác minh PDF”.
3. [validateWorkspace](../../src/lib/product/workspace.ts) hiện từ chối trang thiếu hoặc trích dẫn lệch. [Trích xuất AI](../../src/lib/product/extraction.ts) còn kiểm tra độ dài, giá trị và đơn vị. Giữ nguyên các cổng này. Hiện lỗi tại bản nháp, lần chạy hoặc bước kiểm tra gói nhập; không lưu bản sai để có hàng Mismatch. Đoạn chỉ chứa khoảng trắng không được tính là khớp chỉ vì chuỗi rỗng nằm trong mọi chuỗi.
4. [G7](../../engine/07_Analysis_Service/generic_rules.py) là kết quả kiểm tra độc lập. Thiếu phản hồi, số tổng hợp hoặc không có G7 không chứng minh từng trích dẫn đã được máy chủ kiểm tra. Nếu hai bên khác nhau, hiện cả nguồn kiểm tra và yêu cầu xem lại. Không ghi đè quyết định cũ. Với nhiều trích dẫn, hiển thị từng kết quả và số lượng theo từng trạng thái, không lấy trích dẫn đầu làm đại diện.

## 2. Quyết định và hàng chờ

**Tương thích với dữ liệu đang có**

| Dữ liệu | Hiển thị và hành vi |
|---|---|
| Không có quyết định người dùng | Chưa duyệt. Biểu mẫu để trống. Báo cáo không có kết luận hữu hiệu của người duyệt. |
| Người dùng ghi `SUPPORTED` / `CONTRADICTED` | Có bằng chứng hỗ trợ / Có bằng chứng mâu thuẫn; giữ lý do, ngày và nguồn. Mâu thuẫn có thể vẫn cần xử lý rủi ro. |
| Người dùng ghi `UNVERIFIED` | Chưa đủ bằng chứng. Đã ghi quyết định, vẫn cần bổ sung. `UNVERIFIED` từ quy tắc máy không phải quyết định này. |
| Người dùng từng ghi `OUTDATED` | Giữ nguyên sự kiện cũ, đối tượng, lý do, ngày và hiệu lực theo phiên bản cũ. Hiện “Quyết định cũ: lỗi thời · chưa ghi riêng đánh giá nội dung” nếu chưa có đánh giá nội dung khác. Không tự tạo `UNVERIFIED`, không tự gán Superseded hay đóng lại hàng chờ theo logic mới. |
| Máy trả `OUTDATED` | Giữ nguyên đề xuất của quy tắc và hành động tiếp theo. Không tự đổi độ mới, đánh giá người dùng hoặc bản ghi nguồn. |

Khi có `OUTDATED` cũ sau một đánh giá nội dung, hiện đánh giá trước trong lịch sử kèm ngày và phạm vi cũ, không tự tái kích hoạt. Khi chưa xác định được trích dẫn và căn cứ thay thế, độ mới của từng trích dẫn vẫn Unknown. Trong giai đoạn chuyển tiếp giữ khả năng ghi nhận đính chính/thay thế qua luồng cũ có nhãn tương thích. Chỉ tách biểu mẫu khi có lưu, phục hồi, xuất, đọc lại và kiểm thử tương thích đầy đủ.

- **Theo claim:** [latestReview](../../src/lib/product/workspace.ts) loại bản ghi có `findingId`, sắp `reviewedAt` rồi `id`. Giữ nháp theo claim trong phiên; đổi nguồn hoặc quay về từ PDF không làm mất nháp. Không chuyển nháp sang hồ sơ vừa nhập thay thế dù trùng ID.
- **Theo phát hiện:** [findingReview và findingState](../../src/lib/product/analysis.ts) ưu tiên bản ghi trực tiếp cuối cùng đúng phát hiện, lý do tương thích và claim liên quan. Khi thiếu, giữ quy tắc kế thừa từ quyết định claim nếu toàn bộ claim liên quan cùng quyết định theo logic hiện hành. Nêu rõ kế thừa, không tạo lịch sử duyệt trực tiếp. Không dùng một quyết định cho hai quy tắc khác nhau. Đổi claim trong biểu mẫu phát hiện phải xóa lựa chọn và lý do cũ.
- **Theo giám sát:** `reviewKey` gắn với bản ghi và tập đối chiếu tại thời điểm xem. Quan hệ mới có thể mở lại việc rà soát; vẫn giữ quyết định trước. Không sao chép sang claim hoặc phát hiện.

**Cách đếm.** Bộ đếm “Cần rà soát” dùng đúng danh sách `pending` của [desk.tsx](../../src/components/product/desk.tsx), mỗi claim một lần. Với từng claim trong phạm vi, áp dụng theo thứ tự:

1. Có phát hiện liên quan và tất cả đều có quyết định áp dụng, cảnh báo hữu hiệu `NO` → bỏ khỏi hàng chờ.
2. Có ít nhất một cảnh báo liên quan khác `NO` → giữ trong hàng chờ, kể cả khi đã có đánh giá. Cho mở đúng cảnh báo.
3. Còn lại → giữ nếu chưa có quyết định claim hoặc quyết định gần nhất là `UNVERIFIED`.

Nếu kết quả đã cũ, ghi rõ điều đó ngay cạnh lý do vào hàng chờ; không trình bày như lần phân tích mới. Các bộ lọc “Chưa duyệt”, “Cần bổ sung” và “Còn cảnh báo” có thể giao nhau. Không cộng các nhóm để ra tổng. Bộ đếm “Chưa duyệt” chỉ dùng đánh giá nội dung; không đổi nhãn toàn bộ `pending` thành “Chưa duyệt”. Khi chuyển từ Overview sang hàng chờ, dùng cùng bộ chọn, cùng phạm vi và xóa truy vấn cũ đang che mục. Luôn truy cập được danh sách đầy đủ để bổ sung quyết định.

## 3. Độ mới và phiên bản bằng chứng · thiết kế bổ sung

**Điều kiện mở tính năng:** chưa có dữ liệu tương ứng thì chỉ thể hiện chưa rõ. Mỗi lần đánh giá độ mới là một bản ghi mới, liên kết đến phiên bản tài liệu, trang, claim và trích dẫn; không sửa `claim.extractionMethod`, `review.decision` hoặc kết quả máy.

| Giá trị | Căn cứ bắt buộc |
|---|---|
| Unknown | Thiếu căn cứ, thiếu thời điểm, ngoài phạm vi hay chưa đánh giá. Không hiển thị dấu xác nhận. |
| Current | Người duyệt xác nhận nguồn còn áp dụng cho phạm vi và ngày đã chọn, ghi rõ lý do và trích dẫn. Không suy rộng sang ngày khác. |
| Outdated | Nguồn chỉ rõ hết hiệu lực hoặc đính chính khiến bằng chứng cũ không còn áp dụng. Cần ngày hiệu lực, lý do và nguồn. |
| Superseded | Như trên, thêm tham chiếu tới bằng chứng thay thế cụ thể, tương thích phạm vi. Cấm tự trỏ, vòng lặp hoặc đích không tồn tại. Mở được cả hai bản. |

Đề xuất bản ghi gồm `id`, `claimId`, `evidenceId`, `sourceRevision`, `scope`, `asOf`, `value`, `reason`, `basisEvidenceIds`, `effectiveOn`, `replacementEvidenceId?`, `recordedAt`, `reviewerLabel?`. `sourceRevision` phải phân biệt được tệp, nội dung trang kể cả OCR và đoạn trích. Nếu tách phiên bản claim, khóa cả phiên bản đó. Người dùng có thể đánh giá “được hỗ trợ tại thời điểm công bố” và “đã được thay thế” cùng lúc. Đánh giá độ mới độc lập không thay đổi cảnh báo.

Chỉ dùng căn cứ đã công bố và có hiệu lực tại ngày chốt, đúng phiên bản và phạm vi. Ngoài điều kiện này trả Unknown hoặc loại hẳn nguồn chưa công bố. Không để tên, ID hay đường dẫn nguồn tương lai lọt vào bản xuất theo ngày. Tách **nguồn có thể biết tại ngày chốt** và **quyết định của người dùng ghi sau đó**, hiển thị ngày của từng loại. `analysisStale` chỉ báo ảnh chụp phân tích không còn phù hợp với đầu vào hoặc quyết định, không có nghĩa tài liệu lỗi thời.

## 4. Sự kiện ngoài và ba lịch sử

**HKMA/HKEX.** Lưu riêng nhà cung cấp, tiêu đề, URL chính thức, ID bên nguồn nếu có, ngày công bố `published`, ngày xảy ra `occurred` nếu biết, pháp nhân đã đối chiếu, xuất xứ bản ghi (`manual`, `feed`, `import`, `demo`) và căn cứ liên kết. Nguồn HKEX và cách người dùng lưu vào hồ sơ là hai thông tin khác nhau. Giữ cờ trích lược khi nguồn bị cắt ngắn.

- Bổ sung `retrievedAt` cho thời điểm dịch vụ thực sự lấy phản hồi nguồn, `recordedAt` cho lúc ghi thành công vào hồ sơ. Lưu mốc có múi giờ, hiển thị HKT với nhãn rõ. Khi dùng cache giữ mốc lấy nguồn ban đầu; khi nhập dữ liệu cũ chỉ ghi thời điểm nhập hiện tại. Thiếu mốc nào ghi “Không có thông tin” cho mốc đó. Không dùng ngày công bố, thời gian mở trang hay `review.at` để lấp dữ liệu thiếu.
- [HKEX](../HKEX.md) tra cứu theo yêu cầu, có giới hạn kết quả và có thể chỉ trả một phần. HKMA là tập thông cáo công khai có giới hạn. Phân biệt lỗi, trống, bị lọc theo ngày và kết quả một phần. Không tự liên kết theo mã cổ phiếu, công ty mẹ hoặc cá nhân. Sửa tên phải xác nhận lại. Khi pháp nhân mơ hồ, dừng đối chiếu. Không quy sự kiện của tổ chức thành vi phạm một trái phiếu.
- [snapshot và relatedRows](../../src/lib/product/monitoring.ts) lọc ngày trước khi ghép cặp hai chiều. Ngày chốt SLL & ESG luôn độc lập với replay. Không dùng thời điểm lấy tin thay ngày công bố. Dữ liệu demo và ghi chú demo không ghi vào hồ sơ thật.

| Audit Trail | Nguồn hiện có | Phạm vi và giới hạn |
|---|---|---|
| Thao tác | [audit.ts](../../src/lib/product/audit.ts), các lần trích xuất, phân tích và chu kỳ | Tách loại sự kiện, thời điểm, ID, kết quả; nhật ký thao tác cục bộ giữ tối đa 500 mục, sidebar đang hiện 25 mục cuối. Không đưa nội dung PDF hay lý do riêng tư vào dòng thao tác. Không cam kết nhật ký bất biến. |
| Thay đổi bằng chứng | Tệp, thời điểm nhập, mã băm, OCR đã nhận, ID lần chạy và nguồn hiện tại | Mốc cũ chưa có lịch sử chênh lệch đầy đủ. Bản mới phải ghi đối tượng, phiên bản trước/sau, trường đổi, lúc ghi và nguồn sửa trong cùng giao dịch. Hiện “Chưa lưu lịch sử phiên bản” cho dữ liệu cũ. Không dựng nội dung trước khi sửa từ log thao tác. |
| Quyết định | `workspace.reviews[]` và `MonitorState.reviews[]` theo đúng đối tượng | Hiện quyết định hoặc ghi chú, lý do, đối tượng, thời điểm và tên nếu có. Claim cũ không có tên reviewer; hiển thị “Chưa ghi nhận người duyệt”. Tên do người dùng nhập ở SLL là tên tự khai. Giữ mọi lần sửa, phân biệt quyết định trực tiếp và hiệu lực kế thừa. |

## 5. Hợp đồng triển khai xuyên suốt

1. **Đọc dữ liệu cũ trước.** Tạo hàm ánh xạ chỉ đọc từ `green-bond-v2`, IndexedDB v4 và monitoring v1. Không thêm khóa tự do vào schema: Zod có thể bỏ trường; `restoreMonitor` kiểm tra danh sách trường cho phép. Không ghi lại hồ sơ khi chỉ mở trang. Thử trên bản sao cục bộ trước mọi thay đổi lưu trữ.
2. **Lưu mới có phiên bản.** Đề xuất lưu thông tin bổ sung riêng, gắn định danh hồ sơ và phiên bản nguồn, có kiểm tra tham chiếu và giao dịch thống nhất với dữ liệu gốc. Hỗ trợ nhập/xuất định dạng mới có số phiên bản trước khi mở ghi. Phải đọc được gói cũ; từ chối phiên bản lạ trước khi thay thế. Khi xuất tương thích cũ, liệt kê phần bị bỏ. Không ghép dữ liệu giữa hai hồ sơ trùng ID.
3. **Tách đường truyền.** [createAnalysisRequest](../../src/lib/product/workspace.ts) hiện trải các trường workspace. Giữ danh sách trường hợp đồng `sentinel-analysis-v1`, `reviews: []`, chỉ trang được trích và kết quả ghim nguyên byte. Không gửi lịch sử, tên reviewer, quyết định độ mới hay PDF gốc vào graph. Không để dữ liệu bổ sung làm lệch khóa replay. Dịch vụ chỉ xác nhận những phép kiểm tra thực hiện được từ đầu vào.
4. **Báo cáo.** Cùng một phép ánh xạ có kiểm thử cho chi tiết claim, hàng chờ, Findings, [phạm vi báo cáo](../../src/lib/product/report-scope.ts), Markdown, bản in và gói dữ liệu mới. Mỗi trích dẫn mang nguồn, trang, nguyên văn, xuất xứ và phép đối chiếu; đánh giá theo đúng đối tượng, độ mới theo ngày. Ghi rõ cơ sở khi chỉ có văn bản. Máy chủ kiểm tra schema và tham chiếu, không tuyên bố tự đối chiếu khi chỉ nhận trích đoạn. Model chỉ xếp hạng các trích đoạn đủ điều kiện. Giữ `report-v6` và các bản đã lưu; thay đổi hợp đồng xuất cần phiên bản mới, không dựng lại bản cũ âm thầm.
5. **Điều kiện phát hành.** Nếu chưa đọc–ghi–xuất–nhập lại được mà vẫn giữ nghĩa ban đầu, chỉ phát hành phần đọc tương thích. Giữ nguyên lối làm việc đang chạy. Xem [ca nghiệm thu bắt buộc](acceptance.md).

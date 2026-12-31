export const locales = { en: "English", vi: "Tiếng Việt", zh: "繁體中文（香港）" };
export type Locale = keyof typeof locales;

const rows = `Resolved|Đã xử lý|已解決
Original automated result|Kết quả tự động ban đầu|原始自動分析結果
Green bond disclosure workspace|Không gian rà soát công bố trái phiếu xanh|綠色債券披露工作台
Add bond|Thêm trái phiếu|新增債券
Import PDF|Nhập PDF|匯入 PDF
Watchlist|Danh sách theo dõi|監察清單
All bonds|Tất cả trái phiếu|所有債券
Your browser workspace|Không gian làm việc trên trình duyệt|瀏覽器工作區
PDFs and review notes are saved on this device. Export an evidence pack to keep a portable copy of the records.|PDF và ghi chú rà soát được lưu trên thiết bị này. Hãy xuất gói bằng chứng để giữ bản sao hồ sơ.|PDF 和覆核備註儲存在此裝置。你可匯出證據包以備存紀錄。
Export records|Xuất hồ sơ|匯出紀錄
Import records (.json)|Nhập gói hồ sơ (.json)|匯入紀錄（.json）
Load DEV sample (AAHK 2023)|Nạp gói DEV (AAHK 2023)|載入開發示範（AAHK 2023）
Export analysis input|Xuất dữ liệu đầu vào phân tích|匯出分析輸入資料
Disclosure monitoring|Theo dõi công bố thông tin|披露監察
Document review|Rà soát tài liệu|文件覆核
Documents below belong to this issuer. Applicability to this bond needs its own source evidence.|Các tài liệu bên dưới thuộc tổ chức phát hành này. Cần bằng chứng riêng để xác định tài liệu áp dụng cho trái phiếu này.|下列文件屬於此發行人。是否適用於此債券，須有獨立的來源證據。
Restoring your workspace…|Đang khôi phục không gian làm việc…|正在還原工作區…
Start with a source you can inspect.|Bắt đầu từ một tài liệu bạn có thể kiểm tra.|由可查閱的原始資料開始。
Start with your own source.|Bắt đầu từ nguồn của bạn.|從自己的來源開始。
Add my bond and source|Thêm trái phiếu và nguồn của tôi|新增我的債券及來源
A DEV sample is optional. Add the issuer and bond you actually monitor, then import a source PDF. Claims and review decisions start empty until you capture evidence.|Không bắt buộc phải có gói DEV. Thêm tổ chức phát hành và trái phiếu bạn thực sự theo dõi, sau đó nhập PDF nguồn. Phát biểu và quyết định rà soát sẽ bắt đầu trống cho đến khi bạn ghi nhận bằng chứng.|開發示範資料並非必要。新增你實際監察的發行人及債券，再匯入來源 PDF。擷取證據前，陳述及覆核決定會保持空白。
Your own source path: add bond → import PDF → capture or extract claims → run monitoring cycle|Luồng dùng nguồn riêng: thêm trái phiếu → nhập PDF → ghi nhận hoặc trích xuất phát biểu → chạy lượt giám sát|使用自己的來源：新增債券 → 匯入 PDF → 擷取或提取陳述 → 執行監察週期
No DEV package is required. Add your bond and import a PDF to begin; the agent will not create a finding until source-backed claims exist.|Không cần gói DEV. Thêm trái phiếu và nhập PDF để bắt đầu; agent sẽ không tạo phát hiện nếu chưa có phát biểu gắn với nguồn.|不需要開發示範資料。新增債券並匯入 PDF 即可開始；沒有附來源的陳述前，智能體不會建立發現。
Your source is ready, but no claims have been captured yet.|Nguồn của bạn đã sẵn sàng nhưng chưa có phát biểu nào được ghi nhận.|你的來源已準備好，但尚未擷取任何陳述。
Open the source library|Mở thư viện nguồn|開啟來源文件庫
Open the source library, read a page, then capture a source-backed claim or use Extract with AI. The monitoring cycle can inventory the document, but it will not invent findings from a PDF alone.|Mở thư viện nguồn, đọc một trang, rồi ghi nhận phát biểu có nguồn hoặc dùng Trích xuất bằng AI. Lượt giám sát có thể kiểm kê tài liệu nhưng không tự bịa phát hiện chỉ từ một PDF.|開啟來源文件庫並閱讀頁面，然後擷取附來源的陳述或使用 AI 提取。監察週期可以清點文件，但不會單憑 PDF 虛構發現。
The agent needs at least one source document. DEV sample is optional.|Agent cần ít nhất một tài liệu nguồn. Gói DEV không bắt buộc.|智能體至少需要一份來源文件。開發示範資料並非必要。
No source is loaded. Add your bond and import a PDF before starting a monitoring cycle.|Chưa có nguồn nào. Hãy thêm trái phiếu và nhập PDF trước khi chạy lượt giám sát.|尚未載入來源。請先新增債券並匯入 PDF，再開始監察週期。
Source inventory found documents but no source-backed claims.|Kiểm kê nguồn thấy có tài liệu nhưng chưa có phát biểu gắn với nguồn.|來源清單找到文件，但沒有附來源的陳述。
Capture a claim from a PDF page or use Extract with AI; no finding was created.|Ghi nhận phát biểu từ một trang PDF hoặc dùng Trích xuất bằng AI; chưa tạo phát hiện nào.|請從 PDF 頁面擷取陳述或使用 AI 提取；未有建立發現。
No claims are available yet. The agent will not infer findings from document text alone.|Chưa có phát biểu. Agent sẽ không chỉ dựa vào văn bản tài liệu để suy ra phát hiện.|目前沒有陳述。智能體不會單憑文件文字推斷發現。
The AAHK pilot includes a framework, second-party opinion and annual report. All three are pinned source PDFs. Claims and review decisions start empty.|Bộ thử AAHK gồm khung trái phiếu, ý kiến bên thứ hai và báo cáo thường niên. Cả ba PDF nguồn đã được lưu sẵn; chưa có nhận định hay quyết định rà soát.|AAHK 試用資料包括框架、第二方意見及年報，均為預先提供的原始 PDF，尚未建立陳述或覆核決定。
Load AAHK pilot|Nạp bộ thử AAHK|載入 AAHK 試用資料
Use my own documents|Dùng tài liệu của tôi|使用自己的文件
Guided DEV pilot · publication dates UNKNOWN · excluded from historical replay until dated|Bộ thử DEV có hướng dẫn · chưa xác định ngày công bố · chỉ có thể phát lại sau khi bổ sung ngày|開發試用資料 · 公布日期不明 · 補上日期後才納入歷史重播
Back to library|Về thư viện|返回文件庫
Published|Ngày công bố|公布日期
· Reporting period|· Kỳ báo cáo|· 報告期
Edit metadata|Sửa thông tin tài liệu|編輯文件資料
Open PDF|Mở PDF|開啟 PDF
Original source|Nguồn gốc|原始來源
pages ·|trang ·|頁 ·
Source fingerprint & links|Dấu vân tay và liên kết tài liệu|來源指紋及連結
Extraction runs on this document (|Lượt trích xuất từ tài liệu này (|此文件的擷取紀錄（
No extraction runs recorded in this browser yet.|Chưa có lượt trích xuất nào được lưu trên trình duyệt này.|此瀏覽器尚無擷取紀錄。
kept|được giữ lại|項獲保留
run|lượt chạy|執行紀錄
· prompt|· chỉ dẫn|· 提示詞
Previous page|Trang trước|上一頁
Page|Trang|頁碼
PDF page|Trang PDF|PDF 頁碼
Next page|Trang sau|下一頁
Link bond|Liên kết trái phiếu|連結債券
Extract with AI|Trích xuất bằng AI|以 AI 擷取
Capture claim|Ghi nhận phát biểu|擷取陳述
Select a passage before capturing a claim. Page text preserves source wording; use the PDF to check table layout and footnotes. Extract with AI opens a batch plan: choose pages, see the page budget and estimated cost before any call, and retry only failed pages. Every extracted claim is re-checked against the text and still needs review.|Chọn đoạn trích trước khi ghi nhận phát biểu. Văn bản giữ nguyên lời nguồn; dùng PDF để kiểm tra bảng và chú thích. Khi trích xuất bằng AI, chọn trang và xem ngân sách, chi phí dự kiến trước khi gửi yêu cầu; chỉ chạy lại các trang lỗi. Mỗi phát biểu trích xuất được đối chiếu với văn bản và vẫn cần rà soát.|擷取陳述前請先選取原文。頁面文字保留原文；表格及註腳請查閱 PDF。使用 AI 擷取時，先選取頁面並查看預算和估算費用，再發出請求；只需重試失敗頁面。擷取的陳述會與原文比對，仍須覆核。
Workspace sections|Các mục làm việc|工作區分頁
Search workspace|Tìm trong không gian làm việc|搜尋工作區
Search documents or claims|Tìm tài liệu hoặc phát biểu|搜尋文件或陳述
Replay as-of date (optional)|Ngày chốt phát lại (không bắt buộc)|重播截點日期（選填）
Unknown publication dates are excluded from historical replay.|Phát lại lịch sử không gồm tài liệu chưa rõ ngày công bố.|未有公布日期的文件不納入歷史重播。
Run analysis|Chạy phân tích|執行分析
No analysis results yet. Findings appear only when the graph returns results.|Chưa có kết quả phân tích. Phát hiện chỉ hiển thị khi đồ thị trả kết quả.|尚無分析結果。只有圖譜傳回結果後才會顯示發現。
No findings in this analysis result.|Không có finding trong kết quả phân tích này.|此分析結果沒有發現。
Source:|Nguồn:|來源：
Next action:|Bước tiếp theo:|下一步：
Claims in finding|Phát biểu trong phát hiện|此項發現涉及的陳述
Record a human decision for a claim in this finding.|Ghi lại quyết định rà soát cho một phát biểu trong phát hiện này.|為此項發現中的一項陳述記錄人工覆核決定。
Claim to review|Phát biểu cần rà soát|待覆核陳述
Review decision|Quyết định rà soát|覆核決定
Supported by the cited evidence|Được bằng chứng trích dẫn hỗ trợ|所引證據支持
Contradicted — comparable counter-evidence|Bị bác bỏ — có bằng chứng đối lập so sánh được|有矛盾 — 有可比較的反證
Unverified — insufficient evidence|Chưa xác minh — chưa đủ bằng chứng|未核實 — 證據不足
Outdated — explicit correction or replacement|Lỗi thời — đã được đính chính hoặc thay thế|已過時 — 有明確更正或替代
Reason and source references|Lý do và nguồn tham chiếu|理由及來源引文
Explain the evidence and any remaining uncertainty.|Giải thích bằng chứng và những điểm còn chưa chắc chắn.|說明證據及仍未確定之處。
Record human review|Lưu quyết định rà soát|記錄人工覆核
Source library ·|Thư viện nguồn ·|來源文件庫 ·
documents|tài liệu|份文件
No matching documents. Import a PDF or adjust your search.|Không có tài liệu phù hợp. Hãy nhập PDF hoặc điều chỉnh tìm kiếm.|找不到相符的文件。請匯入 PDF 或調整搜尋條件。
Date unknown|Chưa rõ ngày|日期不明
claims|phát biểu|項陳述
Read document|Đọc tài liệu|查閱文件
Manually captured claims with source evidence|Các phát biểu ghi nhận thủ công kèm bằng chứng nguồn|手動擷取並附來源證據的陳述
Export report|Xuất báo cáo|匯出報告
Open a source document and capture a claim with its exact passage and page.|Mở tài liệu nguồn và ghi nhận phát biểu kèm nguyên văn và số trang.|開啟原始文件，擷取陳述時附上原文及頁碼。
Human review · decisions keep their reason and history|Rà soát thủ công · lưu lý do và lịch sử quyết định|人工覆核 · 保留決定理由及歷史
Captured claims will appear here for review. No analysis findings have been generated.|Các phát biểu đã ghi nhận sẽ hiện ở đây để rà soát. Chưa tạo phát hiện phân tích nào.|已擷取的陳述會在此顯示以供覆核。尚未產生分析發現。
For contradiction or replacement, record the comparable sources and their locations.|Nếu có mâu thuẫn hoặc thay thế, hãy ghi rõ các nguồn so sánh được và vị trí của chúng.|如有矛盾或替代，請記錄可比較的來源及所在位置。
Explain what the evidence establishes and any remaining uncertainty.|Giải thích bằng chứng cho thấy điều gì và những điểm còn chưa chắc chắn.|說明證據能確立的內容及仍未確定之處。
Generate report from selected findings|Tạo báo cáo từ các phát hiện đã chọn|從所選發現產生報告
The model writes only from the selected claims and their source quotes. Every factual statement is cited with document and page; reported facts, commitments, estimates and reviewer opinions stay distinct. A claim without human review stays pending and is never turned into a verification conclusion. This report is separate from automated graph analysis.|Mô hình chỉ dùng các phát biểu đã chọn và nguyên văn nguồn. Mỗi thông tin thực tế đều dẫn tài liệu và số trang, đồng thời phân biệt nội dung được báo cáo, cam kết, ước tính và ý kiến rà soát. Phát biểu chưa được rà soát vẫn ở trạng thái chờ. Báo cáo này tách riêng với phân tích đồ thị tự động.|模型只根據所選陳述及其原文撰寫。每項事實陳述均附文件及頁碼，並區分已披露事實、承諾、估算及覆核意見。尚未經人工覆核的陳述維持待覆核，不會視為核實結論。此報告與自動圖譜分析分開。
Report title|Tiêu đề báo cáo|報告標題
A label for the report only; the findings selected below are what is sent.|Tiêu đề chỉ để đặt tên báo cáo. Chỉ các phát hiện chọn bên dưới được gửi đi.|標題只用於標示報告。系統會傳送下方選取的發現。
Findings ·|Phát hiện ·|分析發現 ·
of|trên|／
selected|đã chọn|已選
Select all shown|Chọn tất cả mục đang hiển thị|全選顯示項目
Clear selection|Bỏ chọn tất cả|清除選取
No findings yet. Capture or extract claims first.|Chưa có phát hiện. Hãy ghi nhận hoặc trích xuất phát biểu trước.|尚無發現。請先擷取陳述。
Generate report|Tạo báo cáo|產生報告
Report prompt|Chỉ dẫn tạo báo cáo|報告提示詞
· server model · snapshot saved with input hash and output time|· mô hình máy chủ · bản lưu kèm mã băm đầu vào và giờ tạo|· 伺服器模型 · 已儲存快照、輸入雜湊值及輸出時間
Generated report|Báo cáo đã tạo|已產生的報告
tokens · est. US$|token · ước tính US$|個詞元 · 估算 US$
(not settled billing)|(chưa phải phí quyết toán)|（並非結算費用）
Input hash|Mã băm đầu vào|輸入雜湊值
Export Markdown|Xuất Markdown|匯出 Markdown
Saved report snapshots|Các bản báo cáo đã lưu|已儲存的報告快照
finding(s) · hash|phát hiện · mã băm|項發現 · 雜湊值
Export|Xuất|匯出
Claims stay unverified until reviewed — including claims proposed by the model, whose quotes are re-checked against the page. Automated analysis runs only when the graph service answers; an empty result is shown as empty. A publication date is required for historical replay.|Phát biểu vẫn chưa xác minh cho đến khi được rà soát, kể cả khi mô hình đề xuất và đoạn trích đã được đối chiếu. Phân tích tự động chỉ hiển thị kết quả do đồ thị trả về, kể cả kết quả rỗng. Phát lại lịch sử yêu cầu ngày công bố.|陳述在覆核前維持未核實，包括模型提出且已與頁面核對引文的陳述。自動分析只顯示圖譜服務傳回的結果，空白結果亦如實顯示。歷史重播需要公布日期。
Model:|Mô hình:|模型：
· rules|· quy tắc|· 規則
· schema|· lược đồ|· 結構版本
Checking the extraction service…|Đang kiểm tra dịch vụ trích xuất…|正在檢查擷取服務…
No model key is configured on the server. Set SCNET_API_KEY (deploy) or .grok/scnet.local.json (local), then reopen this dialog.|Máy chủ chưa có khóa mô hình. Hãy cấu hình SCNET_API_KEY (triển khai) hoặc .grok/scnet.local.json (cục bộ), rồi mở lại hộp thoại.|伺服器尚未設定模型金鑰。請設定 SCNET_API_KEY（部署）或 .grok/scnet.local.json（本機），再開啟此視窗。
Pages to extract ·|Trang cần trích xuất ·|待擷取頁面 ·
Select all text pages|Chọn tất cả trang có văn bản|全選有文字的頁面
Only page|Chỉ trang|只選第
Clear|Xóa lựa chọn|清除
Same page text, model, prompt and rules: no paid call needed|Văn bản trang, mô hình, chỉ dẫn và quy tắc không đổi: không cần yêu cầu tính phí|頁面文字、模型、提示詞及規則相同，無須付費呼叫
Cached|Đã lưu đệm|已有快取
Budget before running|Ngân sách trước khi chạy|執行前預算
Checking cache…|Đang kiểm tra bộ nhớ đệm…|正在檢查快取…
Pages to call|Số trang cần gửi|須發送的頁數
Cache hits (no paid call)|Có trong bộ nhớ đệm (không tính phí gọi)|命中快取（無須付費呼叫）
Characters to send|Số ký tự gửi đi|發送字元數
Est. tokens in / out|Ước tính token vào / ra|估算輸入／輸出詞元
Est. cost (USD)|Chi phí ước tính (USD)|估算費用（USD）
Budget remaining (USD)|Ngân sách còn lại (USD)|剩餘預算（USD）
Budget for this batch (USD)|Ngân sách cho lô này (USD)|此批次預算（USD）
The run stops before any call that would exceed this budget.|Lượt chạy sẽ dừng trước khi gửi yêu cầu vượt ngân sách.|系統會在發出超出預算的請求前停止。
Batch status:|Trạng thái lô:|批次狀態：
Batch|Lô|批次
Estimated spend so far: US$|Chi phí ước tính đến lúc này: US$|目前估算開支：US$
page(s) pending in this batch.|trang đang chờ trong lô này.|頁仍待處理。
Legal issuer name|Tên pháp lý của tổ chức phát hành|發行人法定名稱
Issuer legal entity|Pháp nhân phát hành|發行法律實體
Bond name|Tên trái phiếu|債券名稱
Issue, currency, amount, maturity|Đợt phát hành, tiền tệ, giá trị, kỳ hạn|發行資料、貨幣、金額及到期日
ISIN, if sourced|ISIN, nếu có nguồn|ISIN（如有來源）
Identity source / items to confirm|Nguồn xác định danh tính / mục cần xác nhận|識別資料來源／待確認事項
PDF file|Tệp PDF|PDF 檔案
Issuer|Tổ chức phát hành|發行人
Document title|Tiêu đề tài liệu|文件標題
Uses the filename if left empty|Dùng tên tệp nếu để trống|留空則使用檔案名稱
Document type|Loại tài liệu|文件類型
Publisher|Đơn vị công bố|發布機構
Original source URL|URL nguồn gốc|原始來源網址
Publication date|Ngày công bố|公布日期
Leave blank if unknown; not the assurance signing date.|Để trống nếu chưa biết; ngày ký đảm bảo không phải ngày công bố.|日期不明請留空；不可使用鑒證簽署日期代替。
Reporting period|Kỳ báo cáo|報告期
As stated in the source|Như trong tài liệu nguồn|按來源所載
Claim|Phát biểu|陳述
A single checkable statement, preserving estimated/reported wording|Một phát biểu có thể kiểm tra, giữ nguyên cách diễn đạt ước tính hoặc báo cáo|一項可查證的陳述，保留「估算」或「已披露」等原有用語
Monitoring category|Nhóm theo dõi|監察類別
Scope|Phạm vi|涵蓋範圍
Claim basis|Cơ sở của phát biểu|陳述依據
Scope description|Mô tả phạm vi|範圍說明
Name the bond, portfolio or project covered|Nêu tên trái phiếu, danh mục hoặc dự án liên quan|列明所涵蓋的債券、投資組合或項目
Event / effective date|Ngày sự kiện / ngày hiệu lực|事件／生效日期
Optional metric fields|Thông tin chỉ số (không bắt buộc)|指標資料（選填）
Metric name|Tên chỉ số|指標名稱
Value as reported|Giá trị theo báo cáo|披露數值
Unit / currency|Đơn vị / tiền tệ|單位／貨幣
Relationship|Mối quan hệ|關係
The quote must occur on this source page. Include the necessary table headings and units.|Đoạn trích phải nằm trên trang nguồn này. Hãy kèm tiêu đề bảng và đơn vị cần thiết.|引文須出現在此來源頁面，並包含所需的表格標題及單位。
Only documents published on or before this day are included. UNKNOWN dates are excluded from replay. Human review decisions are never sent to analysis.|Chỉ gồm tài liệu công bố đến hết ngày này. Tài liệu chưa rõ ngày không được phát lại. Quyết định rà soát thủ công không được gửi đi phân tích.|只納入於該日或之前公布的文件。日期不明的文件不納入重播。人工覆核決定不會傳送至分析服務。
A related bond does not turn project or portfolio figures into bond figures.|Liên kết trái phiếu không biến số liệu của dự án hay danh mục thành số liệu cấp trái phiếu.|即使有相關債券，項目或投資組合的數據也不會成為債券層面的數據。
Not assigned|Chưa chọn|未指派
Extraction ambiguity only — not a verification confidence|Chỉ mô tả điểm chưa rõ khi trích xuất, không phải mức tin cậy xác minh|只反映擷取歧義，並非核實信心
Extraction uncertainty:|Điểm chưa rõ khi trích xuất:|擷取不確定性：
Run|Lượt chạy|執行紀錄
Describes source ambiguity only; it is not a verification confidence or review decision.|Chỉ mô tả điểm chưa rõ của nguồn, không thể hiện mức tin cậy hay quyết định rà soát.|只說明來源歧義，並非核實信心或覆核決定。
Reconciliation — for human review (claim unchanged)|Đối chiếu để rà soát (giữ nguyên phát biểu)|對照結果供人工覆核（陳述不變）
Review:|Rà soát:|覆核：
Review history (|Lịch sử rà soát (|覆核歷史（
Documents|Tài liệu|文件
Evidence|Bằng chứng|證據
Review queue|Hàng chờ rà soát|待覆核
Findings|Phát hiện|分析發現
Report|Báo cáo|報告
Bond workspace|Không gian trái phiếu|債券工作區
Evidence starts here.|Bắt đầu từ bằng chứng.|由證據開始。
Collect source documents, capture what they say, and keep each review tied to its evidence.|Thu thập tài liệu nguồn, ghi nhận nội dung và liên kết mỗi quyết định rà soát với bằng chứng.|收集原始文件、擷取披露內容，並把每項覆核與證據連結。
Finance|Tài chính|金融
Use of proceeds|Sử dụng vốn thu được|募集資金用途
Mixed|Hỗn hợp|混合
Select all text pages|Chọn tất cả trang có văn bản|全選有文字的頁面
Same page text, model, prompt and rules: no paid call needed|Văn bản trang, mô hình, chỉ dẫn và quy tắc không đổi: không cần yêu cầu tính phí|頁面文字、模型、提示詞及規則相同，無須付費呼叫
image-only page|trang chỉ có ảnh|純圖像頁
New bond|Trái phiếu mới|新債券
Bond scope|Phạm vi trái phiếu|債券範圍
Evidence|Bằng chứng|證據
Estimated|Ước tính|估算
Reported|Được báo cáo|已披露
Commitment|Cam kết|承諾
Project|Dự án|項目
Portfolio|Danh mục|投資組合
Issuer|Tổ chức phát hành|發行人
Publication date UNKNOWN|Chưa rõ ngày công bố|公布日期不明
Another page|Trang khác|其他頁面
Reporting period|Kỳ báo cáo|報告期
Supported|Được hỗ trợ|獲證據支持
Contradicted|Bị bác bỏ|有矛盾
Unverified|Chưa xác minh|未核實
Outdated|Lỗi thời|已過時
Alert raised|Cảnh báo: có mâu thuẫn|警報：發現矛盾
No alert|Không cảnh báo|不發出警報
Needs human review|Cần người rà soát|待人工覆核
Machine signal|Tín hiệu tự động|自動訊號
Machine proposal|Đề xuất của máy|機器建議
Machine proposal - the rule engine's status; not a human decision|Đề xuất của máy - trạng thái do bộ luật đưa ra, chưa phải quyết định của người rà soát|機器建議 - 由規則引擎產生的狀態，並非人工決定
Machine proposals are ordered for triage: contradictions first, then items that need human review, then supported or no-alert findings. A human decision never changes this order.|Các đề xuất của máy được xếp theo thứ tự ưu tiên rà soát: mâu thuẫn trước, sau đó đến các mục cần người rà soát, rồi đến phát hiện được hỗ trợ hoặc không cảnh báo. Quyết định của người rà soát không làm thay đổi thứ tự này.|機器建議按覆核優先次序排列：先顯示矛盾，再顯示需要人工覆核的項目，然後是獲支持或無警報的發現。人工決定不會改變此順序。
Human decision|Quyết định của người rà soát|覆核人員決定
Machine + human|Máy đề xuất · người rà soát quyết định|機器建議 · 人工決定
Translated|Đã dịch|已翻譯
and|và|及
or|hoặc|或
Language|Ngôn ngữ|語言
Quick guide|Hướng dẫn nhanh|快速指南
Close dialog|Đóng hộp thoại|關閉視窗
Green bond disclosure review|Rà soát công bố trái phiếu xanh|綠色債券披露覆核
Loading AAHK documents…|Đang nạp tài liệu AAHK…|正在載入 AAHK 文件…
Three pinned AAHK PDFs added. Publication dates and bond applicability await review.|Đã thêm ba PDF AAHK. Ngày công bố và phạm vi áp dụng cho trái phiếu còn chờ rà soát.|已加入三份 AAHK PDF。公布日期和債券適用性仍待覆核。
Loading the AAHK DEV package…|Đang nạp gói DEV AAHK…|正在載入 AAHK 開發示範…
Loaded the AAHK DEV sample: 5 documents, 16 claims.|Đã nạp gói DEV AAHK: 5 tài liệu, 16 phát biểu.|已載入 AAHK 開發示範：5 份文件、16 項陳述。
The AAHK DEV sample is already loaded: 5 documents, 16 claims.|Gói DEV AAHK đã có sẵn: 5 tài liệu, 16 phát biểu.|AAHK 開發示範已載入：5 份文件、16 項陳述。
Importing records…|Đang nhập gói hồ sơ…|正在匯入紀錄…
Running graph analysis…|Đang phân tích đồ thị…|正在執行圖譜分析…
graph service|dịch vụ đồ thị|圖譜服務
approved file|tệp đã duyệt|已審閱的檔案
ISIN not recorded|Chưa ghi ISIN|尚未記錄 ISIN
not recorded|chưa ghi nhận|未記錄
no model|không có mô hình|無模型
No selectable text on this page. OCR is needed before capturing evidence.|Trang này không có văn bản để chọn. Cần OCR trước khi ghi nhận bằng chứng.|此頁無可選取文字。擷取證據前須先進行 OCR。
OCR this page|OCR trang này|對此頁執行 OCR
OCR text|Văn bản OCR|OCR 文字
confidence|độ tin cậy|信心度
flagged for review — check against the PDF|được đánh dấu cần rà soát — đối chiếu với PDF|已標記待覆核 — 請對照 PDF
check against the PDF|đối chiếu với PDF|對照 PDF
OCR for scanned pages|OCR cho trang quét|掃描頁面 OCR
Runs on this device only. The OCR text is shown for your confirmation before it is saved.|Chỉ chạy trên thiết bị này. Văn bản OCR được hiển thị để bạn xác nhận trước khi lưu.|僅在此裝置上執行。儲存前會先顯示 OCR 文字供你確認。
OCR preview|Xem trước OCR|OCR 預覽
Low confidence — review carefully|Độ tin cậy thấp — hãy rà soát kỹ|信心度低 — 請仔細覆核
Use this OCR text|Dùng văn bản OCR này|使用此 OCR 文字
Discard|Bỏ qua|捨棄
OCR text is machine-generated and is not verified evidence. Confirm it against the PDF before capturing claims.|Văn bản OCR do máy tạo ra và không phải bằng chứng đã xác minh. Hãy đối chiếu với PDF trước khi ghi nhận bằng chứng.|OCR 文字由機器產生，並非已核實證據。擷取陳述前請對照 PDF。
OCR found no readable text on this page. Try a clearer scan or enter the passage manually.|OCR không tìm thấy văn bản đọc được trên trang này. Hãy thử bản quét rõ hơn hoặc nhập đoạn văn thủ công.|此頁 OCR 找不到可讀文字。請嘗試更清晰的掃描檔或手動輸入段落。
OCR could not run in this browser.|Không thể chạy OCR trong trình duyệt này.|此瀏覽器無法執行 OCR。
Saving OCR text…|Đang lưu văn bản OCR…|正在儲存 OCR 文字…
OCR text saved with a review flag (low confidence). Check it against the PDF before capturing claims.|Đã lưu văn bản OCR với cờ rà soát (độ tin cậy thấp). Hãy đối chiếu với PDF trước khi ghi nhận bằng chứng.|OCR 文字已以覆核旗標儲存（低信心度）。擷取陳述前請對照 PDF。
OCR text saved. Check it against the PDF before capturing claims.|Đã lưu văn bản OCR. Hãy đối chiếu với PDF trước khi ghi nhận bằng chứng.|OCR 文字已儲存。擷取陳述前請對照 PDF。
PDF saved with page text. Capture evidence to create a claim.|Đã lưu PDF kèm văn bản theo trang. Hãy ghi nhận bằng chứng để tạo phát biểu.|PDF 已儲存並含頁面文字。請擷取證據以建立陳述。
PDF saved. No selectable text found; this document needs OCR before claims can be captured.|Đã lưu PDF. Không tìm thấy văn bản có thể chọn; tài liệu này cần OCR trước khi ghi nhận phát biểu.|PDF 已儲存。找不到可選取文字；此文件須先進行 OCR 才能擷取陳述。
Review pending|Chờ rà soát|待覆核
Batch stopped:|Đã dừng lô:|批次已停止：
Accepted claims from finished pages were saved.|Các phát biểu đã chấp nhận từ những trang hoàn tất đã được lưu.|已完成頁面所接受的陳述已儲存。
Review reminder|Nhắc rà soát|覆核提醒
Off|Tắt|關閉
Daily|Hằng ngày|每日
Weekly|Hằng tuần|每週
Monthly|Hằng tháng|每月
Review cycle due|Đến kỳ rà soát|到覆核週期
Next reminder|Nhắc tiếp theo|下次提醒
Reminders are off.|Đang tắt nhắc.|提醒已關閉。
Run one cycle to start the reminder clock.|Chạy một chu kỳ để bắt đầu đếm nhắc.|執行一次循環以開始計算提醒。
This is a local reminder, not a background job: nothing is sent anywhere until you press Run monitoring cycle.|Đây là nhắc cục bộ, không phải tác vụ chạy nền: không có gì được gửi đi cho đến khi bạn nhấn Chạy chu kỳ giám sát.|這只是本機提醒，並非背景工作：按下執行監察循環前不會傳送任何內容。
Sign in to open and save your workspace. Sign-in is enabled for this deployment, so a signed-out browser cannot read or change review records.|Hãy đăng nhập để mở và lưu không gian làm việc. Bản triển khai này đã bật đăng nhập, nên trình duyệt chưa đăng nhập không thể đọc hay thay đổi hồ sơ rà soát.|請登入以開啟並儲存工作區。此部署已啟用登入，未登入的瀏覽器無法讀取或更改覆核紀錄。
Audit log|Nhật ký kiểm toán|稽核日誌
Export audit log|Xuất nhật ký kiểm toán|匯出稽核日誌
no figure|không có số liệu|無數值
Generating report…|Đang tạo báo cáo…|正在產生報告…
unknown model|chưa rõ mô hình|模型不明
Batch extraction plan|Kế hoạch trích xuất theo lô|批次擷取計劃
Add a green bond|Thêm trái phiếu xanh|新增綠色債券
Import a source PDF|Nhập PDF nguồn|匯入原始 PDF
Capture a source-backed claim|Ghi nhận phát biểu kèm nguồn|擷取附來源的陳述
Document metadata|Thông tin tài liệu|文件資料
Propose a document–bond link|Đề xuất liên kết tài liệu với trái phiếu|建議文件與債券的連結
Choose pages and review the page budget, cache hits and estimated cost before starting. No call is made on page load.|Chọn trang và xem ngân sách, dữ liệu đệm, chi phí dự kiến trước khi chạy. Mở hộp thoại không gửi yêu cầu.|開始前請選取頁面並查看預算、快取及估算費用。開啟視窗不會發出請求。
Read and save the PDF in this browser. Up to 25 MB and 250 pages; text extraction does not run OCR.|Đọc và lưu PDF trong trình duyệt này. Tối đa 25 MB và 250 trang; không chạy OCR khi trích xuất văn bản.|在此瀏覽器讀取及儲存 PDF。上限為 25 MB 及 250 頁；擷取文字不會執行 OCR。
Download a versioned input package for the analysis integration. Leave the date blank for document review.|Tải gói đầu vào có phiên bản để tích hợp phân tích. Để trống ngày nếu chỉ rà soát tài liệu.|下載附版本的分析輸入資料包。只覆核文件時可留空日期。
Record only what the source establishes. Unknown fields can stay empty.|Chỉ ghi nội dung có căn cứ từ nguồn. Có thể để trống trường chưa rõ.|只記錄來源可確立的內容。未知欄位可留空。
no text|không có văn bản|無文字
Working…|Đang xử lý…|正在處理…
Download input package|Tải gói đầu vào|下載輸入資料包
Read and save PDF|Đọc và lưu PDF|讀取及儲存 PDF
Save|Lưu|儲存
Captured manually by an analyst|Do người phân tích ghi nhận thủ công|由分析員手動擷取
AI-extracted|Trích xuất bằng AI|由 AI 擷取
Manual|Thủ công|手動
model unknown|chưa rõ mô hình|模型不明
prompt unknown|chưa rõ chỉ dẫn|提示詞不明
Period not recorded|Chưa ghi kỳ báo cáo|未記錄報告期
Saving…|Đang lưu…|正在儲存…
Saving review…|Đang lưu quyết định rà soát…|正在儲存覆核決定…
Human review recorded. Earlier decisions remain in the history.|Đã lưu quyết định rà soát. Các quyết định trước vẫn có trong lịch sử.|已記錄人工覆核決定。過往決定仍保留於歷史紀錄。
Bond added. Identity awaits source review.|Đã thêm trái phiếu. Thông tin định danh còn chờ đối chiếu nguồn.|已新增債券。識別資料仍待來源覆核。
Evidence-backed claim saved. Human review pending.|Đã lưu phát biểu kèm bằng chứng. Đang chờ rà soát.|已儲存附證據的陳述，仍待人工覆核。
Document metadata saved.|Đã lưu thông tin tài liệu.|已儲存文件資料。
Document–bond link proposed with source evidence. Confirmation pending.|Đã đề xuất liên kết tài liệu với trái phiếu kèm bằng chứng. Đang chờ xác nhận.|已提出文件與債券的連結並附來源證據，仍待確認。
Evidence pack exported with page text and review history. Original uploaded PDF bytes remain on this device.|Đã xuất gói bằng chứng gồm văn bản các trang và lịch sử rà soát. Tệp PDF gốc vẫn lưu trên thiết bị này.|已匯出含頁面文字及覆核歷史的證據包。上載的原始 PDF 仍儲存在此裝置。
UNKNOWN|Chưa rõ|不明
Quick guide|Hướng dẫn nhanh|快速指南
First time using VeriGreen?|Bạn dùng VeriGreen lần đầu?|首次使用 VeriGreen？
Follow a short guide to load the sample, replay a disclosure review and check the evidence.|Xem hướng dẫn ngắn để nạp dữ liệu mẫu, phát lại phân tích và kiểm tra bằng chứng.|透過簡短指南載入示範、重播披露分析，並核對來源證據。
Yes, show me around|Có, xem hướng dẫn|是，查看指南
No, go to workspace|Không, vào không gian làm việc|否，前往工作區
Skip guide|Bỏ qua hướng dẫn|略過指南
Back|Quay lại|上一步
Next|Tiếp theo|下一步
Finish guide|Hoàn tất hướng dẫn|完成指南
Step|Bước|步驟
Load the sample|Nạp dữ liệu mẫu|載入示範資料
Choose Load DEV sample (AAHK 2023) in the sidebar. It includes five source documents and 16 claims for the AAHK 2023 green bond. For your own review, choose Add bond, then Import PDF.|Chọn Nạp gói DEV (AAHK 2023) ở thanh bên. Gói gồm 5 tài liệu nguồn và 16 phát biểu về trái phiếu xanh AAHK 2023. Nếu dùng tài liệu riêng, chọn Thêm trái phiếu rồi Nhập PDF.|在側欄選擇「載入開發示範（AAHK 2023）」。示範包括 AAHK 2023 綠色債券的 5 份原始文件和 16 項陳述。如要覆核自己的資料，請先選擇「新增債券」，再選擇「匯入 PDF」。
Replay a disclosure review|Phát lại phân tích công bố|重播披露分析
Open Findings, set the replay date to 2025-12-31, and choose Run analysis. Try 2024-09-01 or 2023-01-15 to see how the results change based on what had been published by then.|Mở mục Phát hiện, đặt ngày chốt là 2025-12-31 rồi chọn Chạy phân tích. Thử 2024-09-01 hoặc 2023-01-15 để xem kết quả thay đổi thế nào theo thông tin đã công bố đến từng ngày.|開啟「分析發現」，將重播截點日期設為 2025-12-31，再選擇「執行分析」。試用 2024-09-01 或 2023-01-15，看看截至各日期的已披露資料如何影響結果。
Check the evidence|Kiểm tra bằng chứng|核對證據
Open a claim ID or a quotation from a finding to jump to the cited PDF page. Check the original wording before recording a human review. Missing evidence alone does not establish greenwashing.|Chọn mã phát biểu hoặc đoạn trích trong một phát hiện để mở đúng trang PDF được dẫn. Kiểm tra nguyên văn trước khi lưu quyết định rà soát. Thiếu bằng chứng không đủ để kết luận tẩy xanh.|選擇分析發現中的陳述編號或引文，跳到所引的 PDF 頁面。記錄人工覆核前請先核對原文。單憑證據不足不能判定漂綠。
Load the sample|Nạp dữ liệu mẫu|載入示範資料
Choose Load DEV sample (AAHK 2023) in the sidebar. It includes five source documents and 16 claims for the AAHK 2023 green bond. For your own review, choose Add bond, then Import PDF.|Chọn Nạp gói DEV (AAHK 2023) ở thanh bên. Gói gồm 5 tài liệu nguồn và 16 phát biểu về trái phiếu xanh AAHK 2023. Nếu dùng tài liệu riêng, chọn Thêm trái phiếu rồi Nhập PDF.|在側欄選擇「載入開發示範（AAHK 2023）」。示範包括 AAHK 2023 綠色債券的 5 份原始文件和 16 項陳述。如要覆核自己的資料，請先選擇「新增債券」，再選擇「匯入 PDF」。
Each selected page is sent as its own bounded request (API limits: max|Mỗi trang được gửi bằng một yêu cầu riêng có giới hạn (giới hạn API: tối đa|每個所選頁面都會以獨立且有上限的請求傳送（API 限制：最多
pages per call,|trang mỗi lần gọi,|頁／次呼叫，
characters per page,|ký tự mỗi trang,|字元／頁，
total). Per-page calls keep failures isolated and let you retry only failed pages. Image-only pages are skipped. Bond-scoped claims are still dropped unless this document is linked to a bond.|tổng cộng). Gọi riêng từng trang giúp cô lập lỗi và chỉ chạy lại trang thất bại. Trang chỉ có hình ảnh sẽ bị bỏ qua. Phát biểu thuộc phạm vi trái phiếu sẽ bị loại nếu tài liệu chưa liên kết với trái phiếu.|總計）。逐頁呼叫可隔離失敗，只重試失敗頁面。純圖像頁會略過。文件尚未連結債券時，債券範圍的陳述仍會被剔除。
Estimate only, using assumed price US$|Chỉ là ước tính, dựa trên đơn giá giả định US$|僅供估算，採用假設價格 US$
/M input|/M token đầu vào|／百萬輸入詞元
/M output tokens. Per-page usage is recorded as an estimated cost; settled billing comes from the provider invoice.|/M token đầu ra. Mức sử dụng theo trang được ghi là chi phí ước tính; hóa đơn quyết toán do nhà cung cấp phát hành.|／百萬輸出詞元。逐頁用量會記錄為估算費用；實際結算以服務提供者的帳單為準。
VeriGreen|VeriGreen|VeriGreen
Source library ·|Thư viện nguồn ·|來源文件庫 ·
Publication date|Ngày công bố|公布日期
Cannot restore browser workspace:|Không thể khôi phục không gian làm việc trên trình duyệt:|無法還原瀏覽器工作區：
Something went wrong.|Đã xảy ra lỗi.|發生錯誤。
No findings yet. Capture or extract claims first.|Chưa có phát hiện. Hãy ghi nhận hoặc trích xuất phát biểu trước.|尚無發現。請先擷取陳述。
Documents below belong to this issuer. Applicability to this bond needs its own source evidence.|Các tài liệu bên dưới thuộc tổ chức phát hành này. Cần bằng chứng riêng để xác định tài liệu áp dụng cho trái phiếu này.|下列文件屬於此發行人。是否適用於此債券，須有獨立的來源證據。
Green bond disclosure workspace|Không gian rà soát công bố trái phiếu xanh|綠色債券披露工作台
Disclosures|Công bố thông tin|披露資料
Reason and source references|Lý do và nguồn tham chiếu|理由及來源引文
Extraction run|Lượt trích xuất|擷取紀錄
Evidence begins here.|Bắt đầu từ bằng chứng.|由證據開始。
No selectable text on this page. OCR is needed before capturing evidence.|Trang này không có văn bản để chọn. Cần OCR trước khi ghi nhận bằng chứng.|此頁無可選取文字。擷取證據前須先進行 OCR。
Capturing claim|Ghi nhận phát biểu|擷取陳述
Search workspace|Tìm trong không gian làm việc|搜尋工作區
Search documents or claims|Tìm tài liệu hoặc phát biểu|搜尋文件或陳述
Documents|Tài liệu|文件
Evidence|Bằng chứng|證據
Review queue|Hàng chờ rà soát|待覆核
Findings|Phát hiện|分析發現
Report|Báo cáo|報告
Open a source document and capture a claim with its exact passage and page.|Mở tài liệu nguồn và ghi nhận phát biểu kèm nguyên văn và số trang.|開啟原始文件，擷取陳述時附上原文及頁碼。
Human review · decisions keep their reason and history|Rà soát thủ công · lưu lý do và lịch sử quyết định|人工覆核 · 保留決定理由及歷史
Captured claims will appear here for review. No analysis findings have been generated.|Các phát biểu đã ghi nhận sẽ hiện ở đây để rà soát. Chưa tạo phát hiện phân tích nào.|已擷取的陳述會在此顯示以供覆核。尚未產生分析發現。
For contradiction or replacement, record the comparable sources and their locations.|Nếu có mâu thuẫn hoặc thay thế, hãy ghi rõ các nguồn so sánh được và vị trí của chúng.|如有矛盾或替代，請記錄可比較的來源及所在位置。
Explain what the evidence establishes and any remaining uncertainty.|Giải thích bằng chứng cho thấy điều gì và những điểm còn chưa chắc chắn.|說明證據能確立的內容及仍未確定之處。
The model writes only from the selected claims and their source quotes. Every factual statement is cited with document and page; reported facts, commitments, estimates and reviewer opinions stay distinct. A claim without human review stays pending and is never turned into a verification conclusion. This report is separate from automated graph analysis.|Mô hình chỉ dùng các phát biểu đã chọn và nguyên văn nguồn. Mỗi thông tin thực tế đều dẫn tài liệu và số trang, đồng thời phân biệt nội dung được báo cáo, cam kết, ước tính và ý kiến rà soát. Phát biểu chưa được rà soát vẫn ở trạng thái chờ. Báo cáo này tách riêng với phân tích đồ thị tự động.|模型只根據所選陳述及其原文撰寫。每項事實陳述均附文件及頁碼，並區分已披露事實、承諾、估算及覆核意見。尚未經人工覆核的陳述維持待覆核，不會視為核實結論。此報告與自動圖譜分析分開。
Open a source document and capture a claim with its exact passage and page.|Mở tài liệu nguồn và ghi nhận phát biểu kèm nguyên văn và số trang.|開啟原始文件，擷取陳述時附上原文及頁碼。
Supported|Được bằng chứng hỗ trợ|獲證據支持
Contradicted|Bị bác bỏ|有矛盾
Unverified|Chưa xác minh|未核實
Outdated|Lỗi thời|已過時
Budget stop|Đã dừng do ngân sách|因預算而停止
Not run (stopped)|Chưa chạy (đã dừng)|未執行（已停止）
from cache|từ bộ đệm|來自快取
tokens|token|詞元
est.|ước tính|估計
rules|luật|規則
schema|lược đồ|結構定義
page hash|băm trang|頁面雜湊
chars|ký tự|字元
truncated to|đã cắt còn|已截斷至
Pinned PDF path is missing for|Thiếu đường dẫn PDF đã ghim cho|找不到已固定的 PDF 路徑：
Replayed from cache; no paid call.|Phát lại từ bộ đệm; không gọi trả phí.|從快取重播；沒有付費呼叫。
same metric · next period|cùng chỉ số · kỳ tiếp theo|同一指標 · 下一期
same metric · multiple scopes|cùng chỉ số · nhiều phạm vi|同一指標 · 多個範圍
same metric · same period|cùng chỉ số · cùng kỳ|同一指標 · 同期
EVIDENCE_FOR → page text|EVIDENCE_FOR → văn bản trang|EVIDENCE_FOR → 頁面文字
COMMITMENT vs REPORTED_ACTUAL|CAM KẾT so với THỰC TẾ BÁO CÁO|承諾 vs 實際報告
PUBLISHES → Document|CÔNG BỐ → Tài liệu|發佈 → 文件
missing EVIDENCE_FOR|thiếu EVIDENCE_FOR|缺少 EVIDENCE_FOR
PROCEEDS_ALLOCATION (by date)|PHÂN BỔ SỐ TIỀN (theo ngày)|所得款項分配（按日期）
Completed|Hoàn tất|已完成
Partial|Một phần|部分完成
Failed|Thất bại|失敗
Green bond disclosure workspace|Không gian rà soát công bố trái phiếu xanh|綠色債券披露工作台
Analysis loaded from|Đã tải kết quả phân tích từ|已載入分析結果，來源：
Analysis loaded from graph service.|Đã tải kết quả phân tích từ dịch vụ đồ thị.|已載入分析結果，來源：圖譜服務。
Imported|Đã nhập|已匯入
review decisions.|quyết định rà soát.|項覆核決定。
documents have metadata only and need the original PDF to verify.|tài liệu chỉ có metadata, cần PDF gốc để đối chiếu.|份文件只有中繼資料，須原始 PDF 核對。
AnalysisResult.requestId does not match the current request.|AnalysisResult.requestId không khớp với request hiện tại.|AnalysisResult.requestId 與目前請求不符。
No analysis result yet: the graph is not ready. The manual workflow still works.|Chưa có kết quả phân tích: đồ thị chưa sẵn sàng. Quy trình thủ công vẫn dùng được.|尚無分析結果：圖譜服務未就緒。仍可使用手動流程。
Select a claim to review in this finding.|Chọn phát biểu cần rà soát trong phát hiện này.|請在此發現中選擇待覆核陳述。
Every selected page is already finished or cached. Nothing was sent.|Mọi trang được chọn đã xong hoặc có trong bộ nhớ đệm. Không có yêu cầu nào được gửi.|所有已選頁面均已完成或已在快取中，未有發出請求。
The batch failed. No claims were saved; check the message and retry the failed pages.|Lô trích xuất thất bại. Không có phát biểu nào được lưu; hãy xem thông báo và thử lại các trang lỗi.|批次擷取失敗。未儲存任何陳述；請查看訊息並重試失敗頁面。
Extracting selected pages…|Đang trích xuất các trang đã chọn…|正在擷取所選頁面…
Local storage is unavailable. Reload before editing to protect existing data.|Không thể dùng bộ nhớ trình duyệt. Hãy tải lại trước khi chỉnh sửa để bảo vệ dữ liệu hiện có.|瀏覽器儲存空間不可用。編輯前請重新載入以保護現有資料。
Local storage is unavailable. Reload before restoring records.|Không thể dùng bộ nhớ trình duyệt. Hãy tải lại trước khi khôi phục hồ sơ.|瀏覽器儲存空間不可用。還原紀錄前請重新載入。
Local storage is unavailable. Reload before generating a report.|Không thể dùng bộ nhớ trình duyệt. Hãy tải lại trước khi tạo báo cáo.|瀏覽器儲存空間不可用。產生報告前請重新載入。
The extraction service is not available right now.|Dịch vụ trích xuất hiện không khả dụng.|擷取服務目前不可用。
The extraction service is not configured or not reachable yet.|Dịch vụ trích xuất chưa được cấu hình hoặc chưa kết nối được.|擷取服務尚未設定或未能連接。
Enter a budget of 0 or more US dollars.|Hãy nhập ngân sách từ 0 USD trở lên.|請輸入 0 美元或以上的預算。
Choose a PDF to import.|Hãy chọn một PDF để nhập.|請選擇要匯入的 PDF。
Select at least one finding to generate a report.|Hãy chọn ít nhất một phát hiện để tạo báo cáo.|請至少選擇一項發現以產生報告。
This PDF is already in the library. A second copy is not an independent source.|PDF này đã có trong thư viện. Bản sao thứ hai không phải nguồn độc lập.|此 PDF 已在文件庫中。第二份副本並非獨立來源。
The pinned pilot package could not be loaded.|Không tải được gói thử AAHK đã ghim.|無法載入已預先提供的 AAHK 試用資料。
These pinned pilot documents are already in your library.|Các tài liệu thử AAHK này đã có trong thư viện.|這些預先提供的 AAHK 試用文件已在文件庫中。
Pilot IDs conflict with records already in this workspace.|Mã của gói thử trùng với hồ sơ đã có trong không gian làm việc.|試用資料的編號與工作區現有紀錄衝突。
The pinned AAHK DEV package could not be loaded.|Không tải được gói DEV AAHK đã ghim.|無法載入已預先提供的 AAHK 開發示範。
The pinned legacy pilot could not be verified.|Không xác minh được gói thử AAHK cũ đã ghim.|無法驗證已預先提供的舊版 AAHK 試用資料。
Local storage is unavailable. Reload before loading the DEV package.|Không thể dùng bộ nhớ trình duyệt. Hãy tải lại trước khi nạp gói DEV.|瀏覽器儲存空間不可用。載入開發示範前請重新載入。
AAHK DEV record IDs already exist. Clear the duplicate pack before loading it again.|Mã hồ sơ DEV AAHK đã tồn tại. Hãy xóa gói trùng trước khi nạp lại.|AAHK 開發紀錄編號已存在。重新載入前請清除重複資料包。
The report could not be generated.|Không thể tạo báo cáo.|無法產生報告。
The generated report was rejected:|Báo cáo đã tạo bị từ chối:|產生的報告未通過檢查：
Checking agent model availability…|Đang kiểm tra khả năng kết nối mô hình agent…|正在檢查智能體模型是否可用……
Agent planner is connected. Each cycle makes one bounded model request.|Mô hình lập kế hoạch của agent đã kết nối. Mỗi lượt gửi một yêu cầu có giới hạn.|智能體規劃模型已連接。每個週期只會發出一個有界限的模型請求。
Agent planner is not configured on this server. Add a server-side SCNet key to run the agent.|Máy chủ chưa cấu hình mô hình lập kế hoạch cho agent. Cần khóa SCNet phía máy chủ để chạy agent.|此伺服器尚未設定智能體規劃模型。請在伺服器端設定 SCNet 金鑰以執行智能體。
Agent-led monitoring|Giám sát do agent điều phối|由智能體協調監察
Set a monitoring objective, then let the agent coordinate the available review tools.|Đặt mục tiêu giám sát để agent điều phối các công cụ rà soát hiện có.|設定監察目標，讓智能體協調現有覆核工具。
Agent workspace|Không gian agent|智能體工作區
This objective is sent with workspace counts to the configured planning model. Source discovery is not connected in this prototype.|Mục tiêu này cùng số lượng hồ sơ được gửi tới mô hình lập kế hoạch đã cấu hình. Bản thử nghiệm chưa kết nối chức năng tự tìm nguồn.|此目標及工作區數量會傳送至已設定的規劃模型。本原型尚未連接自動搜尋來源功能。
Agent is planning this cycle with the configured model.|Agent đang dùng mô hình đã cấu hình để lập kế hoạch cho lượt này.|智能體正在使用已設定的模型規劃此週期。
Agent plan|Kế hoạch của agent|智能體計劃
Agent planning is unavailable. No review cycle was started.|Không thể lập kế hoạch cho agent. Chưa bắt đầu lượt rà soát.|智能體無法制定計劃，未有開始覆核週期。
Agent planning is unavailable.|Chức năng lập kế hoạch của agent hiện không khả dụng.|智能體規劃功能目前不可用。
Human handoff prepared:|Đã chuẩn bị bàn giao cho người rà soát:|已準備交由人員覆核：
findings need human review|phát hiện cần người rà soát|項發現需要人工覆核
No review decision was made automatically. Open the review queue to resolve any flagged item.|Không có quyết định rà soát nào được tự động đưa ra. Mở hàng đợi để xử lý các mục được gắn cờ.|未有自動作出覆核決定。請開啟覆核佇列處理已標記項目。
Agent|Agent|智能體
Monitoring agent|Agent giám sát|監察智能體
What changed, and what needs attention?|Có thay đổi gì và việc nào cần xử lý?|有甚麼變化？哪些事項需要跟進？
The agent checks the saved source workspace, verifies evidence references, compares reporting periods with the graph tool, and routes uncertain items to a person.|Agent kiểm tra nguồn đã lưu, đối chiếu tham chiếu bằng chứng, so sánh kỳ báo cáo bằng công cụ đồ thị và chuyển điểm chưa chắc chắn cho người rà soát.|智能體會檢查已儲存的來源工作區、核對證據引用、使用圖譜工具比較報告期，並把未確定事項交由人員覆核。
Ready for a review cycle|Sẵn sàng chạy lượt rà soát|可開始覆核週期
Waiting for sources|Đang chờ nguồn|等待來源
Monitoring objective|Mục tiêu giám sát|監察目標
This objective guides the review. Source discovery is not connected in this prototype.|Mục tiêu này định hướng việc rà soát. Bản thử nghiệm chưa kết nối chức năng tự tìm nguồn.|此目標用於引導覆核。本原型尚未連接自動搜尋來源功能。
Run monitoring cycle|Chạy lượt giám sát|執行監察週期
Agent activity|Hoạt động của agent|智能體活動
Last run|Lần chạy gần nhất|上次執行
Set the monitoring objective and start a cycle. The agent will show each tool step and its result here.|Đặt mục tiêu rồi chạy một lượt. Agent sẽ hiển thị từng bước dùng công cụ và kết quả tại đây.|設定監察目標並開始週期。智能體會在此顯示各工具步驟及結果。
Available tools|Công cụ sẵn có|可用工具
Source inventory|Kiểm kê nguồn|來源清單
Counts documents and claims already in this workspace.|Đếm tài liệu và phát biểu đã có trong không gian làm việc.|統計工作區內現有文件及陳述。
Evidence checks|Kiểm tra bằng chứng|證據核對
Checks recorded values, units, periods and scopes against cited page text.|Đối chiếu giá trị, đơn vị, kỳ và phạm vi với văn bản trang được dẫn.|按引用頁面文字核對已記錄的數值、單位、期間及範圍。
Temporal graph|Đồ thị theo thời gian|時序圖譜
Compares linked claims and returns validated, source-linked findings.|So sánh các phát biểu có liên kết và trả về phát hiện đã kiểm tra, gắn với nguồn.|比較已連結的陳述，並傳回經驗證及連結來源的發現。
Human review|Người rà soát|人工覆核
Keeps uncertain cases in the review queue for a person to decide.|Giữ trường hợp chưa chắc chắn trong hàng đợi để con người quyết định.|把未確定個案留在覆核佇列，由人員決定。
Current handoff|Bàn giao hiện tại|目前交接
findings|phát hiện|項發現
YES alerts|cảnh báo YES|YES 警示
need human review|cần người rà soát|需要人工覆核
No graph result is attached to this cycle yet.|Lượt này chưa có kết quả đồ thị.|此週期尚未附有圖譜結果。
Open findings and review|Mở phát hiện và rà soát|查看發現並覆核
Agent interpreted the monitoring objective and prepared a bounded review plan.|Agent đã hiểu mục tiêu giám sát và lập kế hoạch rà soát có giới hạn.|智能體已理解監察目標並制定有界限的覆核計劃。
Source inventory checked:|Đã kiểm kê nguồn:|已檢查來源清單：
evidence records|bản ghi bằng chứng|項證據紀錄
Evidence checks complete:|Đã kiểm tra bằng chứng:|已完成證據核對：
items need source review|mục cần rà nguồn|項目需要覆核來源
Temporal graph comparison is running for the selected replay date.|Phân tích đồ thị đang chạy theo ngày phát lại đã chọn.|正在按所選重播日期執行圖譜分析。
Risk classification and human follow-up are waiting.|Đang chờ phân loại rủi ro và người xử lý tiếp.|等待風險分類及人員跟進。
Graph analysis is unavailable. Keep the source checks; no finding was created.|Phân tích đồ thị hiện không khả dụng. Giữ kết quả kiểm tra nguồn; không tạo phát hiện.|圖譜分析目前不可用。保留來源核對結果；未有建立發現。
Connect a graph provider or use a matching approved replay, then review any returned items.|Kết nối provider đồ thị hoặc dùng replay đã duyệt khớp workspace, sau đó rà soát kết quả trả về.|連接圖譜服務，或使用與工作區相符的已核准重播，再覆核傳回項目。
Graph analysis produced|Phân tích đồ thị tạo ra|圖譜分析產生
Findings are classified and source-linked. Human review remains the next decision.|Các phát hiện đã được phân loại và gắn nguồn. Bước quyết định tiếp theo thuộc về người rà soát.|發現已分類並連結來源。下一步仍由人員作出覆核決定。
Engine status|Trạng thái engine|引擎狀態
Check graph connection|Kiểm tra kết nối đồ thị|檢查圖譜連接
Agent planner|Bộ lập kế hoạch agent|智能體規劃器
checking…|đang kiểm tra…|檢查中…
connected|đã kết nối|已連接
not configured|chưa cấu hình|未設定
Graph engine|Engine đồ thị|圖譜引擎
unavailable|không khả dụng|不可用
not queried yet|chưa kiểm tra|尚未查詢
Evidence integrity|Toàn vẹn bằng chứng|證據完整性
no evidence yet|chưa có bằng chứng|尚無證據
passed|đạt|通過
incomplete|chưa đạt|未通過
quotes verified on cited page|trích dẫn khớp trang được dẫn|引文已在引用頁面核實
claims carry evidence|phát biểu có bằng chứng|項陳述附有證據
Findings source|Nguồn phát hiện|發現來源
live analysis|phân tích trực tiếp|即時分析
approved replay file|tệp phát lại đã duyệt|已核准重播檔案
no analysis yet|chưa phân tích|尚未分析
generic rules|luật tổng quát|通用規則
active|đang bật|已啟用
skipped for pinned replay|bỏ qua cho bản phát lại cố định|固定重播時略過
nodes|nút|節點
edges|cạnh|邊
Monitoring story|Câu chuyện giám sát|監察脈絡
Before|Trước|之前
After|Sau|之後
Change|Thay đổi|變化
Conclusion|Kết luận|結論
Contradiction — alert raised|Mâu thuẫn — đã phát cảnh báo|矛盾——已發出警示
Uncertain — human review required|Chưa chắc chắn — cần người rà soát|未確定——需要人工覆核
Status update — no alert|Cập nhật trạng thái — không cảnh báo|狀況更新——不發出警示
Open cited page|Mở trang được dẫn|開啟引用頁面
Handled by|Người xử lý|處理人
Pending human review|Chờ người rà soát|等待人工覆核
Audit trail|Dấu vết kiểm toán|審計軌跡
Rule|Luật|規則
Request ID|Mã yêu cầu|請求編號
Provider|Nhà cung cấp|供應方
Provider version|Phiên bản nhà cung cấp|供應方版本
Graph size|Kích thước đồ thị|圖譜規模
PDF SHA-256|SHA-256 của PDF|PDF 的 SHA-256
Imported|Đã nhập|已匯入
Extraction model|Mô hình trích xuất|擷取模型
manual capture|ghi nhận thủ công|手動擷取
Prompt version|Phiên bản chỉ dẫn|提示詞版本
Human decision history|Lịch sử quyết định của người rà soát|人工決定紀錄
No human decision yet|Chưa có quyết định của người rà soát|尚無人工決定
Evidence quote|Trích dẫn bằng chứng|證據引文
Quote SHA-256|SHA-256 của trích dẫn|引文的 SHA-256
Timeline|Dòng thời gian|時間線
Claims in this finding|Các phát biểu trong phát hiện này|此發現中的陳述
Findings source:|Nguồn phát hiện:|發現來源：
live graph service|dịch vụ đồ thị trực tiếp|即時圖譜服務
model not recorded|chưa ghi nhận mô hình|未記錄模型
Explain selection|Giải thích đoạn đã chọn|解釋已選取段落
Passage helper|Trợ lý đoạn văn|段落輔助工具
What does this mean?|Đoạn này có nghĩa là gì?|這段文字是什麼意思？
Explain the terms|Giải thích các thuật ngữ|解釋相關術語
Why does it matter?|Vì sao điều này quan trọng?|為何重要？
Not sent to the model|Không gửi tới mô hình|沒有發送給模型
Static glossary definition · 0 model calls|Định nghĩa thuật ngữ tĩnh · 0 lượt gọi mô hình|靜態詞彙定義 · 0 次模型呼叫
Glossary only — live AI explanation is not configured on this server.|Chỉ có thuật ngữ — máy chủ này chưa cấu hình phần giải thích AI trực tiếp.|僅提供詞彙解釋——此伺服器未設定即時 AI 解釋。
No glossary term matched this passage. Live AI explanation is not configured on this server.|Không có thuật ngữ nào khớp với đoạn này. Máy chủ này chưa cấu hình phần giải thích AI trực tiếp.|此段落沒有符合的詞彙。此伺服器未設定即時 AI 解釋。
Glossary only|Chỉ có thuật ngữ|僅詞彙解釋
The explanation service could not be reached. Nothing in the workspace was changed.|Không thể kết nối dịch vụ giải thích. Không có gì trong không gian làm việc bị thay đổi.|無法連接解釋服務。工作區內沒有任何變更。
Grounded only in the selected passage · Does not change any claim, review or finding status.|Chỉ dựa trên đoạn văn đã chọn · Không thay đổi trạng thái phát biểu, rà soát hay phát hiện nào.|僅根據已選取段落 · 不會更改任何陳述、覆核或發現的狀態。
Model declined: outside the selected passage|Mô hình từ chối: nằm ngoài đoạn văn đã chọn|模型拒絕：超出已選取段落
Reply discarded by the output check|Câu trả lời bị loại bởi kiểm tra đầu ra|回覆未通過輸出檢查而被捨棄
Checking helper availability.|Đang kiểm tra khả dụng của trợ lý.|正在檢查輔助工具是否可用。
Glossary + scoped AI|Thuật ngữ + AI trong phạm vi|詞彙＋範圍受限的 AI
Close passage helper|Đóng trợ lý đoạn văn|關閉段落輔助工具
Open a source document|Mở một tài liệu nguồn|開啟原始文件
Selected passage|Đoạn văn đã chọn|已選取段落
Green-bond glossary|Thuật ngữ trái phiếu xanh|綠色債券詞彙
Why it matters:|Vì sao quan trọng:|為何重要：
No glossary term matched this passage.|Không có thuật ngữ nào khớp với đoạn này.|此段落沒有符合的詞彙。
Browse green-bond glossary|Xem toàn bộ thuật ngữ trái phiếu xanh|瀏覽綠色債券詞彙
Select a passage in the PDF text or a claim/evidence quote, then ask what it means.|Chọn một đoạn trong văn bản PDF hoặc trích dẫn của phát biểu/bằng chứng, rồi hỏi nội dung đó có nghĩa gì.|在 PDF 文字或陳述／證據引文中選取一段，然後詢問其意思。
Open a document with “Read document” (or a claim/quote).|Mở tài liệu bằng “Đọc tài liệu” (hoặc mở một phát biểu/trích dẫn nguồn).|以「查閱文件」開啟文件（或開啟一項陳述／來源引文）。
Drag over a sentence to select it.|Kéo chuột qua một câu để chọn nó.|用滑鼠拖曳選取一句話。
The corner button turns amber: click “Explain selection”.|Nút ở góc sẽ chuyển màu cam: bấm “Giải thích phần đã chọn”.|角落按鈕會變成琥珀色：按下「解釋所選內容」。
Selected passage|Đoạn văn đã chọn|已選取段落
Checking scope and requesting one bounded explanation.|Đang kiểm tra phạm vi và yêu cầu một giải thích có giới hạn.|正在檢查範圍並要求一則有界解釋。
Glossary explanation|Giải thích bằng thuật ngữ|詞彙解釋
Scoped AI explanation|Giải thích AI trong phạm vi|範圍受限的 AI 解釋
Cached — no new model call|Đã lưu đệm — không gọi mô hình mới|已快取——沒有新的模型呼叫
Ask the model for a scoped explanation|Hỏi mô hình giải thích trong phạm vi|請模型提供範圍受限的解釋
Question about the selected passage|Câu hỏi về đoạn văn đã chọn|關於已選取段落的問題
Ask about only this passage…|Chỉ hỏi về đoạn văn này…|只詢問此段落……
Explain|Giải thích|解釋
Explanations are a reading aid only. They never change claim, review or finding statuses.|Giải thích chỉ là hỗ trợ đọc hiểu. Không bao giờ thay đổi trạng thái phát biểu, rà soát hay phát hiện.|解釋僅供閱讀輔助，絕不會更改陳述、覆核或發現的狀態。
Open PDF reader|Mở trình đọc PDF|開啟 PDF 閱讀器
claim|phát biểu|項陳述
finding|phát hiện|項發現
document|tài liệu|份文件
page|trang|頁
pages|trang|頁
reconciliation issue|vấn đề đối chiếu|項核對問題
reconciliation issues|vấn đề đối chiếu|項核對問題
page finished|trang hoàn tất|頁完成
pages finished|trang hoàn tất|頁完成
page failed|trang lỗi|頁失敗
pages failed|trang lỗi|頁失敗
Accepted claims are saved as review-pending; every page attempt is in the run history.|Các phát biểu được chấp nhận được lưu ở trạng thái chờ rà soát; mọi lần thử từng trang đều có trong lịch sử chạy.|已接受的陳述會以待覆核狀態儲存；每次頁面嘗試均記錄於執行歷史。
Select at most|Chọn tối đa|最多選擇
findings for one report.|phát hiện cho một báo cáo.|項發現以產生一份報告。
Report generated from|Đã tạo báo cáo từ|已產生報告，根據
findings. Each finding is a machine proposal with its citations checked; unreviewed claims remain pending and are not verification conclusions.|phát hiện. Mỗi phát hiện là đề xuất của máy với trích dẫn đã được kiểm tra; các phát biểu chưa rà soát vẫn ở trạng thái chờ và không phải kết luận xác minh.|項發現。每項發現均為機器建議並已核對引用；未經覆核的陳述維持待處理，並非驗證結論。
Cannot open the stored PDF. The extracted page text is still available.|Không thể mở PDF đã lưu. Văn bản trang đã trích vẫn còn.|無法開啟已儲存的 PDF。已擷取的頁面文字仍然可用。
Agent planning timed out. No review cycle was started.|Lập kế hoạch cho agent quá thời gian. Chưa bắt đầu lượt rà soát nào.|智能體規劃逾時，未有開始任何覆核週期。
This saved analysis does not match the current workspace and cannot be restored.|Kết quả phân tích đã lưu không khớp với không gian làm việc hiện tại và không thể khôi phục.|已儲存的分析結果與目前工作區不符，無法還原。
Marked stale — the workspace or review decisions changed since this analysis.|Đã đánh dấu cũ — không gian làm việc hoặc quyết định rà soát đã thay đổi kể từ lần phân tích này.|已標記為過時——自此次分析後，工作區或覆核決定已變更。
pending human review|đang chờ người rà soát|待人工覆核
finding. Each finding is a machine proposal with its citations checked; unreviewed claims remain pending and are not verification conclusions.|phát hiện. Mỗi phát hiện là đề xuất của máy với trích dẫn đã được kiểm tra; các phát biểu chưa rà soát vẫn ở trạng thái chờ và không phải kết luận xác minh.|項發現。每項發現均為機器建議並已核對引用；未經覆核的陳述維持待處理，並非驗證結論。
pending in this batch.|đang chờ trong lô này.|仍待處理。
Existing data has not been overwritten.|Dữ liệu hiện có chưa bị ghi đè.|現有資料未被覆寫。
Estimate only, using assumed price|Chỉ là ước tính, dùng đơn giá giả định|僅為估算，採用假設價格
input tokens and|token đầu vào và|輸入 token 及
output tokens. Per-page usage is recorded as an estimated cost; settled billing comes from the provider invoice.|token đầu ra. Mức dùng từng trang được ghi là chi phí ước tính; hóa đơn quyết toán lấy từ nhà cung cấp.|輸出 token。逐頁用量記錄為估算成本；最終結算以供應商帳單為準。
Run due review cycles automatically while this tab is open|Tự động chạy lượt rà soát đến hạn khi thẻ này còn mở|此分頁開啟時自動執行到期的覆核週期
Auto-run is waiting for graph consent. Allow graph analysis, or run cycles manually.|Tự động chạy đang chờ bạn đồng ý phân tích đồ thị. Hãy cho phép phân tích, hoặc chạy lượt thủ công.|自動執行正等待圖譜分析同意。請允許圖譜分析，或手動執行週期。
Scheduled review cycle due — starting one bounded cycle.|Lượt rà soát theo lịch đã đến hạn — đang bắt đầu một lượt có giới hạn.|排定的覆核週期已到期——正在開始一個有界限的週期。
Local scheduler: reminders and opt-in auto-run work only while this tab is open; nothing runs in the background or when the tab is closed.|Bộ lập lịch cục bộ: nhắc nhở và tự động chạy (tuỳ chọn) chỉ hoạt động khi thẻ này còn mở; không có gì chạy ngầm hay khi đóng thẻ.|本機排程器：提醒及選擇性自動執行僅在此分頁開啟時運作；分頁關閉或背景時不會執行任何工作。
Detected table-like rows (check against the PDF):|Các hàng dạng bảng được phát hiện (hãy đối chiếu PDF):|偵測到類似表格的列（請對照 PDF 核對）：
Table confidence|Độ tin cậy bảng|表格信心度
requires human review|cần người rà soát|需要人工覆核
Allow graph analysis?|Cho phép phân tích đồ thị?|允許圖譜分析？
Attached analysis:|Phân tích đính kèm:|已附分析：
Back to previous view|Quay lại chế độ xem trước|返回上一檢視
Clear result|Xóa kết quả|清除結果
Delete|Xóa|刪除
Generate report from selected claims and analysis findings|Tạo báo cáo từ các phát biểu và phát hiện phân tích đã chọn|從所選陳述及分析發現產生報告
Graph analysis needs your permission before any workspace text is sent. Nothing was sent.|Phân tích đồ thị cần bạn cho phép trước khi gửi bất kỳ văn bản nào trong không gian làm việc. Chưa có gì được gửi.|傳送任何工作區文字前，圖譜分析需要你的許可。尚未傳送任何內容。
Graph analysis sends only the claim text, evidence quotes, cited page text and metadata described below to the configured graph service. Nothing is sent until you allow it.|Phân tích đồ thị chỉ gửi văn bản phát biểu, trích dẫn bằng chứng, văn bản trang được trích và siêu dữ liệu mô tả bên dưới tới dịch vụ đồ thị đã cấu hình. Chưa có gì được gửi cho đến khi bạn cho phép.|圖譜分析只會將下方所述的陳述文字、證據引文、所引頁面文字及中繼資料傳送至已設定的圖譜服務。在你允許前不會傳送任何內容。
I understand — allow graph analysis|Tôi hiểu — cho phép phân tích đồ thị|我明白——允許圖譜分析
Load|Tải|載入
No claims yet. Capture or extract claims first.|Chưa có phát biểu. Hãy chụp hoặc trích xuất phát biểu trước.|尚未有陳述。請先擷取或抽取陳述。
No model key is configured on the server.|Máy chủ chưa cấu hình khóa mô hình.|伺服器未設定模型金鑰。
Not now — keep manual workflow|Chưa phải lúc này — giữ quy trình thủ công|暫不——保留手動流程
Open source library|Mở thư viện nguồn|開啟來源庫
Purpose: deterministic rule analysis produces findings for you to review; it never makes the final decision.|Mục đích: phân tích quy tắc xác định tạo ra các phát hiện để bạn rà soát; hệ thống không bao giờ đưa ra quyết định cuối cùng.|目的：確定性規則分析產生發現供你覆核；系統絕不作出最終決定。
Re-run analysis|Chạy lại phân tích|重新執行分析
Running OCR on this device…|Đang chạy OCR trên thiết bị này…|正在此裝置執行 OCR……
Saved analysis history|Lịch sử phân tích đã lưu|已儲存分析記錄
Stale|Cũ|已過時
Auto-run paused after a failed cycle. Check the error and retry manually.|Đã tạm dừng tự động chạy vì lượt rà soát thất bại. Kiểm tra lỗi và thử lại thủ công.|覆核週期失敗，已暫停自動執行。請檢查錯誤並手動重試。
Stale findings are excluded. Re-run analysis to include them.|Các phát hiện cũ sẽ bị loại khỏi báo cáo. Chạy lại phân tích để đưa chúng vào.|已排除過時的發現。請重新執行分析以將其納入報告。
Only findings with all cited claims selected are included.|Báo cáo chỉ đưa vào các phát hiện có đủ các nhận định được trích dẫn trong phần đã chọn.|只有已選取所有引用陳述的發現才會納入報告。
The model writes only from the selected claims, their source quotes and — when present — the automated graph findings shown above. Every factual statement is cited with document and page; reported facts, commitments, estimates and reviewer opinions stay distinct. A finding without human review stays pending and is never turned into a verification conclusion.|Mô hình chỉ viết từ các phát biểu đã chọn, trích dẫn nguồn của chúng và — nếu có — các phát hiện đồ thị tự động được hiển thị ở trên. Mọi câu thực tế đều được trích dẫn tài liệu và trang; số liệu báo cáo, cam kết, ước tính và ý kiến người rà soát được giữ tách biệt. Phát hiện chưa có người rà soát vẫn ở trạng thái chờ và không bao giờ bị biến thành kết luận xác minh.|模型僅根據所選陳述、其來源引文，以及上方顯示的自動化圖譜發現（如有）撰寫。每項事實陳述均附文件及頁碼引用；已報告事實、承諾、估算及覆核意見保持區分。未經人工覆核的發現維持待處理，絕不會變成驗證結論。
What is sent: claim text, evidence quotes and the text of the pages those quotes cite, plus issuer/bond/document metadata.|Được gửi: văn bản phát biểu, trích dẫn bằng chứng và văn bản các trang được trích dẫn, cùng siêu dữ liệu tổ chức phát hành/trái phiếu/tài liệu.|傳送內容：陳述文字、證據引文、該等引文所引頁面的文字，以及發行人／債券／文件中繼資料。
What stays local: PDF bytes, the local browser database and your review decisions.|Ở lại cục bộ: dữ liệu byte PDF, cơ sở dữ liệu trình duyệt cục bộ và các quyết định rà soát của bạn.|保留在本機：PDF 位元組、本機瀏覽器資料庫及你的覆核決定。
Where: the configured graph endpoint|Nơi gửi: điểm cuối đồ thị đã cấu hình|傳送至：已設定的圖譜端點
Workspace changed since this analysis — re-run to refresh, or clear it.|Không gian làm việc đã thay đổi kể từ lần phân tích này — hãy chạy lại để làm mới hoặc xóa kết quả.|自此次分析後工作區已變更——請重新執行以更新，或清除結果。
hash|băm|雜湊
Start extraction|Bắt đầu trích xuất|開始擷取
Retry unfinished pages|Thử lại các trang chưa xong|重試未完成的頁面
Exact source passage|Đoạn nguồn chính xác|精確來源段落
Related bond|Trái phiếu liên quan|相關債券
(required)|(bắt buộc)|（必填）
(optional)|(tuỳ chọn)|（選填）
Extracted by|Được trích xuất bởi|抽取者：
batch|lô|批次
empty|trống|空白
cached|đã lưu đệm|已快取
No claim kept. First rejection:|Không giữ phát biểu nào. Lý do từ chối đầu tiên:|未保留任何陳述。首個拒絕原因：
No disclosure claim on this page. Nothing was invented to fill the gap.|Không có phát biểu công bố nào trên trang này. Không có nội dung nào được bịa ra để lấp chỗ trống.|此頁沒有披露陳述。沒有虛構內容填補空白。
Bond-scoped claims were dropped: this document is not linked to a bond yet. Use Link bond, then retry this page. Nothing bond-scoped was saved.|Các phát biểu theo phạm vi trái phiếu đã bị loại: tài liệu này chưa được liên kết với trái phiếu. Hãy dùng Liên kết trái phiếu rồi thử lại trang này. Không có nội dung theo trái phiếu nào được lưu.|已捨棄債券範圍的陳述：此文件尚未連結至債券。請使用「連結債券」後重試此頁。未儲存任何債券範圍內容。
Budget limit|Giới hạn ngân sách|預算上限
would be exceeded by page|sẽ bị vượt quá bởi trang|將會超出於頁
estimated|ước tính|估算
estimated spend so far|chi tiêu ước tính đến nay|目前估算支出
Raise the budget or deselect pages, then retry the unfinished pages.|Hãy tăng ngân sách hoặc bỏ chọn trang, rồi thử lại các trang chưa xong.|請提高預算或取消選取頁面，然後重試未完成的頁面。
Analysis input exported:|Đã xuất dữ liệu đầu vào phân tích:|已匯出分析輸入資料：
documents excluded by publication date.|tài liệu bị loại theo ngày công bố.|份文件因發布日期被排除。
Human review decisions are excluded.|Các quyết định rà soát của con người được loại trừ.|人工覆核決定已排除。
Keep the quote, scope and claim basis faithful to the source.|Giữ nguyên trích dẫn, phạm vi và cơ sở phát biểu trung thực với nguồn.|保留引文、範圍及陳述依據與來源一致。
Queued|Đang chờ|排隊中
Running|Đang chạy|執行中
Empty|Trống|空白
max|tối đa|上限`;

const messages = new Map(rows.split("\n").map((row) => {
  const [en, vi, zh] = row.split("|");
  return [en, { vi, zh }] as const;
}));

const findingRows = `Trạng thái vốn của B001 cập nhật từ fully allocated or earmarked (tại 2023-03-31) sang fully allocated (tại 2025-03-31). Tổng phân bổ được báo cáo tại 2025-03-31 là 7,850 HK$ million. Đây là cập nhật trạng thái, không phải mâu thuẫn.|Tình trạng vốn của B001 được cập nhật từ fully allocated or earmarked (tại 2023-03-31) sang fully allocated (tại 2025-03-31). Tổng vốn phân bổ được báo cáo tại 2025-03-31 là 7.850 triệu HK$. Đây là cập nhật trạng thái, không phải mâu thuẫn.|B001 的資金狀況由 fully allocated or earmarked（截至 2023-03-31）更新為 fully allocated（截至 2025-03-31）。截至 2025-03-31 的已披露分配總額為 7,850 百萬港元。這是狀況更新，並非矛盾。
Phân bổ cho T2 Concourse (riêng B001): 6,051 → 6,177 HK$ million, tăng +126 (+2.1%) từ 2024-03-31 đến 2025-03-31. Không cộng số của lô khác.|Vốn phân bổ cho T2 Concourse (chỉ B001): 6.051 → 6.177 triệu HK$, tăng 126 triệu HK$ (+2,1%) từ 2024-03-31 đến 2025-03-31. Không cộng số liệu của đợt phát hành khác.|T2 Concourse（只限 B001）的已分配金額由 2024-03-31 至 2025-03-31 從 6,051 增至 6,177 百萬港元，增加 126 百萬港元（2.1%）。沒有合併其他批次的數據。
Điện tiết kiệm ước tính giữ nguyên 45,000 MWh/year; CO₂e tránh được ước tính 17,500 → 17,100 tCO2e/year (-400, -2.3%) từ 2024-03-31 đến 2025-03-31. Các claim này chưa đủ khẳng định nguyên nhân duy nhất hay hiệu quả thực đo giảm.|Lượng điện tiết kiệm ước tính giữ nguyên ở mức 45.000 MWh/năm; lượng CO₂e tránh phát thải ước tính giảm từ 17.500 xuống 17.100 tCO₂e/năm (-400; -2,3%) từ 2024-03-31 đến 2025-03-31. Các phát biểu này chưa đủ để xác định nguyên nhân duy nhất hoặc kết luận hiệu quả thực tế đã giảm.|估算節省電量維持在每年 45,000 MWh；估算避免的 CO₂e 排放量由 2024-03-31 至 2025-03-31 從每年 17,500 降至 17,100 tCO2e（-400，-2.3%）。這些陳述不足以證明單一成因，亦不足以斷定實際成效下降。
Trong gói claim hiện tại, tỷ lệ tài trợ mới/tái tài trợ được ghi tại 2023-03-31 (51, 49), còn claim phân bổ của B001 cập nhật đến 2025-03-31. Gói này không có claim xác nhận tỷ lệ ở kỳ 2025-03-31; điều đó chưa chứng minh báo cáo gốc không có thông tin ấy.|Trong gói phát biểu hiện có, tỷ lệ vốn tài trợ mới/tái tài trợ được ghi nhận tại 2023-03-31 (51, 49), còn phát biểu về phân bổ của B001 được cập nhật đến 2025-03-31. Gói này không có phát biểu xác nhận tỷ lệ ở kỳ 2025-03-31; điều đó không chứng minh báo cáo gốc thiếu thông tin.|在現有陳述資料包中，新融資／再融資比例只記錄於 2023-03-31（51、49），而 B001 的分配陳述更新至 2025-03-31。資料包沒有陳述確認 2025-03-31 期末比例；這並不證明原始報告沒有該資料。
Trong gói claim hiện tại, tỷ lệ tài trợ mới/tái tài trợ được ghi tại 2023-03-31 (51, 49), còn claim phân bổ của B001 cập nhật đến 2024-03-31. Gói này không có claim xác nhận tỷ lệ ở kỳ 2024-03-31; điều đó chưa chứng minh báo cáo gốc không có thông tin ấy.|Trong gói phát biểu hiện có, tỷ lệ vốn tài trợ mới/tái tài trợ được ghi nhận tại 2023-03-31 (51, 49), còn phát biểu về phân bổ của B001 được cập nhật đến 2024-03-31. Gói này không có phát biểu xác nhận tỷ lệ ở kỳ 2024-03-31; điều đó không chứng minh báo cáo gốc thiếu thông tin.|在現有陳述資料包中，新融資／再融資比例只記錄於 2023-03-31（51、49），而 B001 的分配陳述更新至 2024-03-31。資料包沒有陳述確認 2024-03-31 期末比例；這並不證明原始報告沒有該資料。
Không phát cảnh báo mới; theo dõi kỳ báo cáo tiếp theo; tỷ lệ tài trợ/tái tài trợ cuối kỳ xem R4.|Không phát cảnh báo mới; tiếp tục theo dõi kỳ báo cáo tiếp theo. Xem R4 về tỷ lệ tài trợ/tái tài trợ cuối kỳ.|不發出新警示；繼續跟進下一報告期。期末新融資／再融資比例請參閱 R4。
Không cần cảnh báo; theo dõi kỳ tiếp theo.|Không cần cảnh báo; tiếp tục theo dõi kỳ tiếp theo.|無須警示；繼續跟進下一期。
Không kết luận hiệu quả thực đo giảm; theo dõi khi có số đo thực tế hoặc giải trình của tổ chức phát hành.|Không kết luận hiệu quả đo lường thực tế đã giảm; chờ số liệu thực đo hoặc giải trình từ tổ chức phát hành.|不應斷定實際成效下降；待取得實測數據或發行人解釋後再跟進。
Giữ CHƯA ĐỦ/NEEDS_REVIEW; hỏi tổ chức phát hành tỷ lệ cuối kỳ hoặc bổ sung báo cáo có bảng tính lại.|Giữ trạng thái CHƯA ĐỦ/NEEDS_REVIEW; yêu cầu tổ chức phát hành cung cấp tỷ lệ cuối kỳ hoặc báo cáo cập nhật có bảng tính mới.|維持資料不足／NEEDS_REVIEW；向發行人索取期末比例，或補充附有更新表格的報告。`;

const findingMessages = new Map(findingRows.split("\n").map((row) => {
  const [en, vi, zh] = row.split("|");
  return [en, { vi, zh }] as const;
}));

// The pinned DEV fixtures carry the rule engine's Vietnamese reason/nextAction
// strings (the shared graph spec fixes that wording). The English locale must
// still present English copy, so map the same keys to English as well.
const findingEnglishRows = `Trạng thái vốn của B001 cập nhật từ fully allocated or earmarked (tại 2023-03-31) sang fully allocated (tại 2025-03-31). Tổng phân bổ được báo cáo tại 2025-03-31 là 7,850 HK$ million. Đây là cập nhật trạng thái, không phải mâu thuẫn.|The allocation status of B001 moved from fully allocated or earmarked (as of 2023-03-31) to fully allocated (as of 2025-03-31). Total proceeds reported as allocated at 2025-03-31 were HK$7,850 million. This is a status update, not a contradiction.
Không phát cảnh báo mới; theo dõi kỳ báo cáo tiếp theo; tỷ lệ tài trợ/tái tài trợ cuối kỳ xem R4.|No new alert; monitor the next reporting period; see R4 for the latest financing/refinancing ratio.
Phân bổ cho T2 Concourse (riêng B001): 6,051 → 6,177 HK$ million, tăng +126 (+2.1%) từ 2024-03-31 đến 2025-03-31. Không cộng số của lô khác.|Allocation to T2 Concourse (2023 Green Bond only): HK$6,051m → HK$6,177m, up +126 (+2.1%) from 2024-03-31 to 2025-03-31. Do not add figures from other tranches.
Không cần cảnh báo; theo dõi kỳ tiếp theo.|No alert needed; monitor the next period.
Điện tiết kiệm ước tính giữ nguyên 45,000 MWh/year; CO₂e tránh được ước tính 17,500 → 17,100 tCO2e/year (-400, -2.3%) từ 2024-03-31 đến 2025-03-31. Các claim này chưa đủ khẳng định nguyên nhân duy nhất hay hiệu quả thực đo giảm.|Estimated annual energy savings are unchanged at 45,000 MWh/year; estimated avoided CO₂e is 17,500 → 17,100 tCO2e/year (-400, -2.3%) from 2024-03-31 to 2025-03-31. These claims do not establish a sole cause or measured performance improvement.
Không kết luận hiệu quả thực đo giảm; theo dõi khi có số đo thực tế hoặc giải trình của tổ chức phát hành.|Do not conclude that measured performance improved; monitor when measured data or an issuer explanation is available.
Trong gói claim hiện tại, tỷ lệ tài trợ mới/tái tài trợ được ghi tại 2023-03-31 (51, 49), còn claim phân bổ của B001 cập nhật đến 2025-03-31. Gói này không có claim xác nhận tỷ lệ ở kỳ 2025-03-31; điều đó chưa chứng minh báo cáo gốc không có thông tin ấy.|In the current claim pack, the new financing/refinancing ratio is recorded at 2023-03-31 (51, 49), while B001 allocation claims are updated through 2025-03-31. The pack has no claim confirming the ratio for 2025-03-31; that does not prove the original report omitted it.
Trong gói claim hiện tại, tỷ lệ tài trợ mới/tái tài trợ được ghi tại 2023-03-31 (51, 49), còn claim phân bổ của B001 cập nhật đến 2024-03-31. Gói này không có claim xác nhận tỷ lệ ở kỳ 2024-03-31; điều đó chưa chứng minh báo cáo gốc không có thông tin ấy.|In the current claim pack, the new financing/refinancing ratio is recorded at 2023-03-31 (51, 49), while B001 allocation claims are updated through 2024-03-31. The pack has no claim confirming the ratio for 2024-03-31; that does not prove the original report omitted it.
Giữ CHƯA ĐỦ/NEEDS_REVIEW; hỏi tổ chức phát hành tỷ lệ cuối kỳ hoặc bổ sung báo cáo có bảng tính lại.|Keep CHƯA ĐỦ/NEEDS_REVIEW; ask the issuer for the period-end ratio or add a report with a reconciliation table.`;

const findingEnglish = new Map(findingEnglishRows.split("\n").map((row) => {
  const [key, en] = row.split("|");
  return [key, en] as const;
}));

export function translate(locale: Locale, text: string) {
  if (locale === "en") return text;
  return messages.get(text)?.[locale] ?? labels.get(text.toLowerCase())?.[locale] ?? text;
}

const labelRows = `framework|khung trái phiếu|框架
issuance terms|điều khoản phát hành|發行條款
listing evidence|bằng chứng niêm yết|上市證據
external review|ý kiến đánh giá độc lập|外部評估
allocation report|báo cáo phân bổ vốn|資金分配報告
impact report|báo cáo tác động|影響報告
combined report|báo cáo kết hợp|綜合報告
other|khác|其他
bond|trái phiếu|債券
programme|chương trình|計劃
portfolio|danh mục|投資組合
issuer|tổ chức phát hành|發行人
project|dự án|項目
unknown|chưa rõ|不明
proceeds allocation|phân bổ vốn thu được|募集資金分配
reporting evidence|bằng chứng báo cáo|報告證據
commitment change inconsistency|điểm chưa nhất quán trong thay đổi cam kết|承諾變更不一致
commitment|cam kết|承諾
reported actual|số liệu thực tế được báo cáo|已披露實際數據
estimate|ước tính|估算
review opinion|ý kiến rà soát|覆核意見
search observation|ghi nhận từ hoạt động tìm kiếm|搜尋觀察
terms for|điều khoản áp dụng cho|適用條款
framework applies to|khung áp dụng cho|框架適用於
review covers|phạm vi rà soát|覆核涵蓋
report covers|báo cáo đề cập|報告涵蓋
confirmed|đã xác nhận|已確認
needs review|cần rà soát|待覆核
rejected|bị từ chối|已拒絕
extraction ambiguous|trích xuất chưa rõ|擷取有歧義
source incomplete|nguồn chưa đầy đủ|來源不完整
scope ambiguous|phạm vi chưa rõ|範圍有歧義
idle|chưa chạy|未執行
running|đang chạy|執行中
completed|hoàn tất|已完成
partial|một phần|部分完成
failed|thất bại|失敗
stopped|đã dừng|已停止
budget stop|đã dừng do ngân sách|因預算而停止
not run (stopped)|chưa chạy (đã dừng)|未執行（已停止）`;

const labels = new Map(labelRows.split("\n").map((row) => {
  const [en, vi, zh] = row.split("|");
  return [en, { vi, zh }] as const;
}));

export function translateLabel(locale: Locale, text: string) {
  return translate(locale, text);
}

// Generic rules G1-G8 (07_Analysis_Service/generic_rules.py) quote variable
// metadata (metric names, IDs, dates, values) inside fixed Vietnamese
// sentences. Match the fixed skeleton and localise it, leaving quoted
// metadata untouched. Slots {1}..{7} are positional capture groups.
type DynamicTemplate = { pattern: RegExp; en: string; vi: string; zh: string };

const dynamicFindingTemplates: DynamicTemplate[] = [
  {
    pattern: /^Đơn vị đo của metric "(.+?)" \(bond (.+?)\) đổi từ "(.+?)" sang "(.+?)" giữa (\S+) và (\S+)\. Cần rà soát trước khi so sánh số liệu\.$/,
    en: 'The unit of metric "{1}" (bond {2}) changed from "{3}" to "{4}" between {5} and {6}. Review before comparing figures.',
    vi: 'Đơn vị đo của metric "{1}" (bond {2}) đổi từ "{3}" sang "{4}" giữa {5} và {6}. Cần rà soát trước khi so sánh số liệu.',
    zh: '指標「{1}」（債券 {2}）的計量單位由「{3}」改為「{4}」（{5} 至 {6}）。比較數字前須先覆核。',
  },
  {
    pattern: /^Metric "(.+?)" của bond (.+?) xuất hiện ở nhiều phạm vi: (.+?)\. So sánh theo thời gian có thể nối sai phạm vi\.$/,
    en: 'Metric "{1}" for bond {2} appears under several scopes: {3}. A time comparison could chain the wrong scope.',
    vi: 'Metric "{1}" của bond {2} xuất hiện ở nhiều phạm vi: {3}. So sánh theo thời gian có thể nối sai phạm vi.',
    zh: '指標「{1}」（債券 {2}）出現在多個範圍：{3}。按時間比較可能錯誤連接範圍。',
  },
  {
    pattern: /^Cơ sở số liệu của metric "(.+?)" \(bond (.+?)\) đổi từ (\S+) sang (\S+) giữa (\S+) và (\S+)\. Số ước tính và số thực đo không so sánh trực tiếp\.$/,
    en: 'The basis of metric "{1}" (bond {2}) changed from {3} to {4} between {5} and {6}. Estimates and reported actuals are not directly comparable.',
    vi: 'Cơ sở số liệu của metric "{1}" (bond {2}) đổi từ {3} sang {4} giữa {5} và {6}. Số ước tính và số thực đo không so sánh trực tiếp.',
    zh: '指標「{1}」（債券 {2}）的數據基礎由 {3} 改為 {4}（{5} 至 {6}）。估算數字與實測數字不可直接比較。',
  },
  {
    pattern: /^Các claim sau của bond (.+?) chưa có bản ghi bằng chứng: (.+?)\.$/,
    en: 'The following claims of bond {1} have no evidence record yet: {2}.',
    vi: 'Các claim sau của bond {1} chưa có bản ghi bằng chứng: {2}.',
    zh: '債券 {1} 的以下陳述尚未有證據紀錄：{2}。',
  },
  {
    pattern: /^Tài liệu nguồn của các claim (.+?) \(bond (.+?)\) chưa xác định ngày công bố nên bị loại khỏi phát lại lịch sử\.$/,
    en: 'The source documents of claims {1} (bond {2}) have no publication date, so they are excluded from historical replay.',
    vi: 'Tài liệu nguồn của các claim {1} (bond {2}) chưa xác định ngày công bố nên bị loại khỏi phát lại lịch sử.',
    zh: '陳述 {1}（債券 {2}）的來源文件未確定發布日期，因此不納入歷史重播。',
  },
  {
    pattern: /^Hai claim cùng kỳ (\S+) của metric "(.+?)" \(bond (.+?)\) ghi giá trị khác nhau: (.+?) \(tại (\S+)\) và (.+?) \(tại (\S+)\)\.$/,
    en: 'Two claims for the same period {1} of metric "{2}" (bond {3}) report different values: {4} (at {5}) and {6} (at {7}).',
    vi: 'Hai claim cùng kỳ {1} của metric "{2}" (bond {3}) ghi giá trị khác nhau: {4} (tại {5}) và {6} (tại {7}).',
    zh: '同一期間 {1} 的指標「{2}」（債券 {3}）有兩項陳述記載不同數值：{4}（{5}）及 {6}（{7}）。',
  },
  {
    pattern: /^Trích dẫn bằng chứng của các cặp claim ← evidence sau \(bond (.+?)\) không tìm thấy trong văn bản của trang đã trích: (.+?)\. Trích dẫn có thể bị lỗi trích xuất hoặc đã bị thay đổi sau khi chụp\.$/,
    en: 'The evidence quotes of the following claim ← evidence pairs (bond {1}) were not found in the cited page text: {2}. The quote may be an extraction error or was changed after capture.',
    vi: 'Trích dẫn bằng chứng của các cặp claim ← evidence sau (bond {1}) không tìm thấy trong văn bản của trang đã trích: {2}. Trích dẫn có thể bị lỗi trích xuất hoặc đã bị thay đổi sau khi chụp.',
    zh: '債券 {1} 的以下「陳述 ← 證據」配對，其引文未見於所引頁面的文字：{2}。引文可能為擷取錯誤，或在擷取後曾被更改。',
  },
  {
    pattern: /^Cam kết "(.+?)" \(bond (.+?), kỳ (.+?)\) là (.+?) nhưng số báo cáo thực tế cùng kỳ chỉ là (.+?)\. Khoảng cách cam kết – thực tế cần người thẩm định\.$/,
    en: 'The commitment "{1}" (bond {2}, period {3}) is {4} but the reported actual for the same period is only {5}. The commitment-vs-actual gap needs human review.',
    vi: 'Cam kết "{1}" (bond {2}, kỳ {3}) là {4} nhưng số báo cáo thực tế cùng kỳ chỉ là {5}. Khoảng cách cam kết – thực tế cần người thẩm định.',
    zh: '「{1}」的承諾（債券 {2}，期間 {3}）為 {4}，但同期實際申報數字僅為 {5}。承諾與實際的差距須由人員審核。',
  },
];

const dynamicNextTemplates: DynamicTemplate[] = [
  {
    pattern: /^Chuẩn hoá đơn vị hoặc ghi nhận chuyển đổi trước khi so sánh\.$/,
    en: "Normalise units or record the conversion before comparing.",
    vi: "Chuẩn hoá đơn vị hoặc ghi nhận chuyển đổi trước khi so sánh.",
    zh: "比較前先統一計量單位或記錄換算。",
  },
  {
    pattern: /^Xác nhận phạm vi đúng của từng claim rồi mới nối chuỗi thời gian\.$/,
    en: "Confirm the correct scope of each claim before linking the time chain.",
    vi: "Xác nhận phạm vi đúng của từng claim rồi mới nối chuỗi thời gian.",
    zh: "先確認每項陳述的正確範圍，再連接時序鏈。",
  },
  {
    pattern: /^So sánh riêng số ước tính và số thực đo; không trộn basis\.$/,
    en: "Compare estimates and reported actuals separately; do not mix bases.",
    vi: "So sánh riêng số ước tính và số thực đo; không trộn basis.",
    zh: "分別比較估算數字與實測數字；不要混合數據基礎。",
  },
  {
    pattern: /^Bổ sung evidence trích trang PDF cho từng claim rồi chạy lại phân tích\.$/,
    en: "Add a page-level PDF evidence quote for each claim, then run the analysis again.",
    vi: "Bổ sung evidence trích trang PDF cho từng claim rồi chạy lại phân tích.",
    zh: "為每項陳述補充 PDF 頁面證據引文，然後重新執行分析。",
  },
  {
    pattern: /^Xác minh ngày công bố từ nguồn gốc rồi cập nhật tài liệu\.$/,
    en: "Verify the publication date from the original source and update the document.",
    vi: "Xác minh ngày công bố từ nguồn gốc rồi cập nhật tài liệu.",
    zh: "從原始來源核實發布日期，然後更新文件。",
  },
  {
    pattern: /^Rà báo cáo gốc để xác định giá trị đúng; giữ NEEDS_REVIEW đến khi xử lý\.$/,
    en: "Check the original report to confirm the correct value; keep NEEDS_REVIEW until resolved.",
    vi: "Rà báo cáo gốc để xác định giá trị đúng; giữ NEEDS_REVIEW đến khi xử lý.",
    zh: "核對原始報告以確定正確數值；處理前維持 NEEDS_REVIEW。",
  },
  {
    pattern: /^Mở lại PDF tại trang đã trích, chụp lại đúng đoạn văn gốc rồi chạy lại phân tích\.$/,
    en: "Reopen the PDF at the cited page, re-capture the exact original passage, then run the analysis again.",
    vi: "Mở lại PDF tại trang đã trích, chụp lại đúng đoạn văn gốc rồi chạy lại phân tích.",
    zh: "重新開啟 PDF 至所引頁面，重新擷取原文段落，然後再次執行分析。",
  },
  {
    pattern: /^Soát cam kết trong framework và số thực tế trong báo cáo; ghi nhận lý do chênh lệch hoặc nâng mức cảnh báo\.$/,
    en: "Check the framework commitment against the reported actual; record why they differ or escalate the alert.",
    vi: "Soát cam kết trong framework và số thực tế trong báo cáo; ghi nhận lý do chênh lệch hoặc nâng mức cảnh báo.",
    zh: "核對框架承諾與申報實際數字；記錄差異原因或提升警報層級。",
  },
  {
    pattern: /^Metric "(.+?)" \(bond (.+?)\) thay đổi từ (.+?) \((.+?)\) sang (.+?) \((.+?)\): (.+?) \((.+?)%\)\. Đây là thông tin thay đổi theo kỳ, không phải mâu thuẫn\.$/,
    en: 'Metric "{1}" (bond {2}) changed from {3} ({4}) to {5} ({6}): {7} ({8}%). This is a period-over-period change, not a contradiction.',
    vi: 'Metric "{1}" (bond {2}) thay đổi từ {3} ({4}) sang {5} ({6}): {7} ({8}%). Đây là thông tin thay đổi theo kỳ, không phải mâu thuẫn.',
    zh: '指標「{1}」（債券 {2}）由 {3}（{4}）變為 {5}（{6}）：{7}（{8}%）。此為期間變動資訊，並非矛盾。',
  },
  {
    pattern: /^Ghi nhận thay đổi theo kỳ khi viết báo cáo; không đổi finding này thành cảnh báo mâu thuẫn\.$/,
    en: "Note the period change in the report; do not turn this finding into a contradiction alert.",
    vi: "Ghi nhận thay đổi theo kỳ khi viết báo cáo; không đổi finding này thành cảnh báo mâu thuẫn.",
    zh: "在報告中記錄期間變動；不要把此發現當作矛盾警報。",
  },
];

function translateDynamic(locale: Locale, text: string): string | null {
  for (const template of [...dynamicFindingTemplates, ...dynamicNextTemplates]) {
    const match = template.pattern.exec(text);
    if (!match) continue;
    let output = template[locale];
    for (let index = 1; index < match.length; index += 1)
      output = output.replaceAll(`{${index}}`, match[index]);
    return output;
  }
  return null;
}

export function translateFinding(locale: Locale, text: string) {
  if (locale === "en") return findingEnglish.get(text) ?? translateDynamic(locale, text) ?? text;
  return findingMessages.get(text)?.[locale] ?? translateDynamic(locale, text) ?? text;
}

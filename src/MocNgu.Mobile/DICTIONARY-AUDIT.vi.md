# Kiểm tra Tra cứu từ điển trên Mộc Ngữ Mobile

> Đây là kết quả trước khi sửa. Xem [bảng tiến độ và kết quả kiểm thử sau sửa](DICTIONARY-PROGRESS.vi.md) để biết trạng thái hiện tại của T01–T14.

**Ưu tiên sửa độ chính xác của kết quả, liên kết bài học và cách xử lý phản hồi AI.** Người học có thể nhập đúng Pinyin nhưng thiếu từ cần tìm, mở nhầm bài hoặc nhận một mục từ không có nghĩa tiếng Việt.

Đợt kiểm tra này bổ sung công cụ chẩn đoán và báo cáo. Mã chạy trong ứng dụng và dữ liệu học của người dùng được giữ nguyên.

## Phạm vi và cách đọc kết quả

- Chạy trực tiếp hàm tìm kiếm, tra chi tiết, đối chiếu bài học và nhận dạng nét trong ứng dụng với dữ liệu đóng gói. Kho có 5.408 mục HSK 1–6 và 270 mục chuyên ngành, tổng cộng 5.678 mục, 5.512 mặt chữ khác nhau sau chuẩn hóa và 1.949 chữ Hán riêng lẻ.
- Với mỗi mặt chữ, tìm trên toàn kho và mở dữ liệu chi tiết. Với từng mục, thử tìm trong nhóm tương ứng và tìm toàn kho bằng Pinyin gốc. Giới hạn hiển thị là 42 như màn hình hiện có. Một lượt Pinyin bị tính là thiếu nếu kết quả không có mặt chữ cần tìm. Phép đo này chưa kiểm tra đầy đủ các nghĩa của từ đồng tự.
- Kiểm tra 28 bộ thủ với 4 lựa chọn số nét, gồm cả “Tất cả”. So sánh mặt chữ đích với từ thực có ở trang học. Cùng một từ có thể xuất hiện trong nhiều danh sách.
- Dựng giao diện React với mô-đun thiết bị mô phỏng. Dùng bộ nhớ tạm riêng và phản hồi giả lập cho máy chủ, AI, ghi âm, phát âm và sao chép. Không gửi dữ liệu ra ngoài. Chưa xác nhận bố cục, độ trễ, chất lượng âm thanh hoặc chữ viết tay tự nhiên trên iPhone và Android thật. Chưa thử tài khoản máy chủ thật.

## 1. Lỗi ảnh hưởng trực tiếp đến nội dung học

| Mã | Cách tái hiện và kết quả | Tiêu chí sau khi sửa |
|---|---|---|
| T01 | Tìm Pinyin gốc của từng mục khi ngoại tuyến. **298/5.678 lượt (5,25%)** thiếu mặt chữ cần tìm. Với `xǐ`, chữ 洗 đứng thứ 44 trong tập khớp ban đầu. Ứng dụng cắt ở 42 rồi mới xếp hạng. Với `shì`, 十 (shí) đứng trước các từ đúng thanh. | Xếp hạng toàn bộ ứng viên trước khi giới hạn. Ưu tiên đúng âm và thanh, sau đó đến dạng không dấu và khớp một phần. Có cách xem tiếp khi nhiều từ trùng âm. |
| T02 | Tìm 重 trong HSK 4. Chỉ còn chóng, thiếu zhòng. Tìm 得 trong HSK 3 chỉ còn dé, thiếu děi. Dữ liệu có 164 mặt chữ lặp, 111 có chuỗi nghĩa khác nhau và 42 có chuỗi Pinyin khác nhau. Hai nhóm có thể giao nhau. | Nhóm theo mặt chữ, giữ các cách đọc, nghĩa, cấp độ và ví dụ theo từng mục. Không dùng mặt chữ làm khóa duy nhất cho mọi nghĩa. |
| T03 | Mở từ gợi ý khi mới vào rồi chọn “Xem từ này trong bài”. **4/8** gợi ý sai trang. Qua bộ thủ, có **523/2.578** lượt liên kết trỏ tới trang thiếu từ đích, tương ứng **201/1.470** mặt chữ có liên kết. | Dùng chung bản đồ bài HSK 1 đã sắp xếp cho gợi ý, từ ghép, bộ thủ và kết quả tìm. Nếu không tìm thấy từ ở bài đích, thông báo rõ và tránh tự mở từ đầu tiên. |
| T04 | Mở 谢谢 thấy 12 nét thay vì 24, 妈妈 là 6 thay vì 12. Có **43** mặt chữ bị tính thiếu. Giao diện cộng từ danh sách chiết tự đã loại ký tự lặp. | Tính tổng theo từng vị trí trong từ. Có thể giữ phần giải thích chiết tự một lần cho mỗi chữ. |
| T05 | Mô phỏng AI trả trạng thái bảo trì khi tra 星际探测器. Ứng dụng điền chính 星际探测器 vào phần nghĩa, giữ trong bộ nhớ đệm và tiếp tục trả kết quả này khi dịch vụ đã phục hồi. Tài khoản thứ hai trên cùng thiết bị cũng đọc lại được mục đã lưu. | Chỉ nhận phản hồi thành công có nghĩa hợp lệ. Bỏ qua bản ghi lỗi cũ, cho thử lại và tách bộ nhớ đệm theo tài khoản. |
| T06 | Bắt đầu tra AI cho 太空站, đổi sang 电脑 trước khi AI trả lời. Mục 太空站 vẫn mở đè lên kết quả hiện tại. | Chỉ mở và lưu lịch sử khi yêu cầu còn khớp người dùng, từ khóa, chế độ và bộ lọc hiện tại. |

### Đối chiếu gợi ý khi mới mở

| Từ | Trang gợi ý đang mở | Bài HSK 1 có từ |
|---|---:|---:|
| 学习 | 17 | 14 |
| 朋友 | 11 | 3 |
| 电脑 | 3 | 18 |
| 医院 | 18 | 19 |

Khi đã gõ tra một từ, dữ liệu tra cứu trong bộ nhớ có thể ghi đè gợi ý, khiến lỗi khó tái hiện. Nên thử lại từ lúc khởi động mới. Trong lượt quét bằng cách gõ từng mặt chữ, tất cả 5.512 mặt chữ đều có kết quả đầy đủ cho ít nhất một mục tương ứng và trang đích có chứa mặt chữ đó.

## 2. Lỗi thao tác và tính nhất quán

| Mã | Hiện tượng đã thử | Cách xử lý đề xuất |
|---|---|---|
| T07 | Lưu 学习, mở Sổ tay, gõ `xue xi` không thấy từ, còn `xuexi` tìm được. Từ điển nhận cả hai. | Chia sẻ cùng bộ chuẩn hóa và xếp hạng với Từ điển. |
| T08 | Mô phỏng Sổ tay chứa 早上好 lưu bởi Dịch thuật. Mục có ID 0, cả hàng lẫn trang chi tiết đều thiếu nút bỏ lưu. Với 学习 lưu cùng nguồn, mất đường dẫn sang bài học. | Cho bỏ lưu mọi mục đã lưu. Gắn lại thông tin bài từ kho gốc khi có. Dùng mã mục ổn định cho từ tự thêm. |
| T09 | Chọn HSK 6 lúc ô tìm trống vẫn thấy gợi ý HSK 1 như 学习. Khi có từ khóa, bộ lọc hoạt động. | Lọc cả gợi ý hoặc phân biệt rõ gợi ý chung với danh sách theo cấp. |
| T10 | Gõ `xin chào`, mở bảng viết tay rồi chọn 好. Ô nhập thành `xin chào好`. | Cho chọn viết tiếp hoặc tra từ mới. Khi có tiếng Việt, ưu tiên tra mới. |
| T11 | Cho thao tác sao chép trên iOS mô phỏng trả lỗi. Giao diện vẫn báo “Đã chép ✓”. | Chỉ báo thành công nếu ghi được vào bộ nhớ tạm. Nếu lỗi, cho phép chọn văn bản để chép thủ công. |
| T12 | Gửi hai lần lưu lịch sử đồng thời cho hai từ khác nhau. Chỉ một từ được giữ lại. Lưu tuần tự, giới hạn 12 mục và phân tách lịch sử theo tài khoản hoạt động. | Xếp hàng thao tác ghi và xóa theo người dùng, kiểm tra lại khi mở ứng dụng. |
| T13 | Máy chủ mô phỏng trả danh sách rỗng khi tìm 你好. Chỉ còn 你 và 好. Nếu máy chủ báo lỗi kết nối thì lại có cả 你好. | Bổ sung khớp chính xác từ kho cục bộ ngay cả khi máy chủ trả rỗng. Giữ nguyên phạm vi cấp độ. |
| T14 | Ở tài khoản khách trên iOS mô phỏng, ứng dụng vẫn bắt đầu ghi âm rồi mới báo cần mạng. Sau khi dừng, màn hình không gọi trả chế độ ghi âm về trạng thái phát. | Báo điều kiện trước khi xin quyền hoặc ghi âm. Dừng và hoàn nguyên âm thanh khi kết thúc, lỗi, quay lại hoặc rời màn hình. Cần thử loa và mic thật. |

## 3. Dữ liệu và tính năng còn thiếu

- **Ví dụ và từ liên quan.** 2.080/5.678 mục thiếu ví dụ riêng. Sau khi tìm thêm trong kho, vẫn có 1.345/5.512 mặt chữ không hiện ví dụ và 240 mặt chữ không có từ liên quan. Ưu tiên ví dụ song ngữ có Pinyin cho các từ thiếu như 爱人, 班级, 笔记本. Kiểm tra ví dụ theo đúng nghĩa, tránh chỉ dựa vào việc câu chứa cùng chữ.
- **Chất lượng phiên âm.** Dữ liệu HSK 3, ID 5680, ghi 还 là huán nhưng ví dụ trả tiền ghi hái. HSK 5, ID 7474, ghi 好 là hào nhưng phần nghĩa và ví dụ lại dùng hǎo. Đây là hai mẫu cần duyệt, chưa phải thống kê toàn bộ lỗi ngôn ngữ.
- **Nhập từ linh hoạt.** `ni hao` và `nǐ hǎo` tìm được 你好. `ni3 hao3` chưa tìm được. `你好！` và `你 好` chỉ hiện từng chữ. Nên nhận số thanh điệu, dấu câu cuối từ, khoảng trắng và cách gõ `v` thay cho `ü`.
- **Bộ thủ.** 68/112 tổ hợp chạm mức 40 kết quả. Chưa có phân trang. Ba nhóm tối đa 5 nét trống ở ⺮, ⻊ và 雨 là hợp lý theo số nét. Cần hiển thị thông báo nhóm trống và cho đổi nhóm nhanh. Tách danh sách chữ đơn khỏi từ chứa chữ đó, phân biệt số nét của chữ khớp với tổng nét của từ.
- **Chiết tự và luyện viết.** Thiếu chiết tự cho 唛 và 逾 trong kho được quét. Chữ riêng như 谢 thiếu Pinyin và nút lưu. Từ điển đã có nút chuyển sang luyện viết. Nên cho xem hoạt ảnh thứ tự nét và luyện ngay trong mục từ như Dịch thuật, giữ nguyên kết quả khi quay lại.
- **Trải nghiệm thiết bị.** Cần thử bàn phím, bảng vẽ với 14 ứng viên, màn hình nhỏ, cỡ chữ lớn, loa sau khi dùng mic, từ chối quyền mic, mất mạng giữa lượt và chuyển từ chi tiết sang màn hình luyện nói/viết. Đây là các bước kiểm tra còn lại trên máy thật.

## 4. Những phần đã hoạt động trong phạm vi thử

- Tra chữ Hán chính xác trên toàn kho và tra trong từng cấp HSK hoặc nhóm chuyên ngành đều tìm thấy mặt chữ. Không phát hiện khóa lặp trong các danh sách kết quả đã quét.
- Tra tiếng Việt có dấu và không dấu với các mẫu “cảm ơn”, “cam on”, “máy tính”, “may tinh” trả về đúng từ mong đợi.
- Cả 1.949 mẫu nét chuẩn đều trả đúng chữ đầu tiên khi đưa quỹ đạo chuẩn vào bộ nhận dạng. Đã mô phỏng vẽ lần lượt 你 và 好 trên bảng viết và chọn ra 你好. Độ chính xác với nét người dùng tự viết vẫn cần đo riêng.
- Đã kiểm tra thao tác mở chiết tự, chọn từ ghép, lưu và bỏ lưu từ HSK, xóa lịch sử, chọn bộ Thủy và lọc số nét. Nút nghe chuẩn, nghe chậm, luyện nói và luyện viết truyền đúng từ 学习 đến hàm xử lý. Phản hồi giọng nói giả lập “你好。” được chuyển thành truy vấn 你好.
- 46/46 bài kiểm thử sẵn có của ứng dụng đạt. TypeScript đạt. Lint còn một cảnh báo kiểu mảng ở màn hình Chat. Bộ kiểm thử chung chưa bao phủ các tình huống T01–T14.

## 5. Chạy lại và vị trí mã cần xem

Từ thư mục `src/MocNgu.Mobile`, chạy từng lệnh trong tiến trình riêng để dữ liệu gợi ý khởi đầu ở cùng trạng thái.

```powershell
node scripts/audit_dictionary.cjs
node scripts/audit_dictionary.cjs --full
$env:NODE_PATH = (Resolve-Path '../../artifacts/translation-ui-test/node_modules').Path
node scripts/audit_dictionary_ui.cjs
npm.cmd test
npm.cmd exec --offline -- tsc --noEmit
npm.cmd run lint
```

Hai lệnh đầu tạo thống kê nhanh và quét toàn kho. Kịch bản giao diện dùng `react-test-renderer@19.3.0` đặt riêng trong thư mục kiểm thử tạm của máy này, cùng phiên bản React với ứng dụng. Thư viện có cảnh báo ngừng khuyến nghị. Trên máy khác cần cung cấp thư viện kiểm thử tương ứng qua `NODE_PATH`. Các kịch bản chẩn đoán in số liệu và tình huống bất thường, không tự đánh dấu mọi phát hiện là lỗi của lệnh chạy.

| Khu vực | Tệp và điểm kiểm tra |
|---|---|
| Truy vấn | [studyApi.ts](src/services/studyApi.ts#L493) giới hạn kết quả ngoại tuyến. [dictionaryEngine.ts](src/features/dictionary/dictionaryEngine.ts#L308) chấm điểm, gộp theo chữ và ghép nguồn. |
| Điều hướng bài | [dictionaryEngine.ts](src/features/dictionary/dictionaryEngine.ts#L156) tính trang theo nhóm 15 từ. [VocabScreen.tsx](src/screens/VocabScreen.tsx#L162) chọn mục đầu nếu không tìm thấy từ. |
| Chi tiết | [dictionaryEngine.ts](src/features/dictionary/dictionaryEngine.ts#L634) loại ký tự lặp. [DictionaryDetailModal.tsx](src/features/dictionary/DictionaryDetailModal.tsx#L307) cộng số nét. |
| AI và lịch sử | [dictionaryEngine.ts](src/features/dictionary/dictionaryEngine.ts#L744) xử lý bộ nhớ đệm và phản hồi. [DictionaryView.tsx](src/features/dictionary/DictionaryView.tsx#L218) nhận kết quả bất đồng bộ. |
| Sổ tay | [useNotebook.ts](src/features/dictionary/useNotebook.ts) nhận cả mục không có ID dương. [DictionaryView.tsx](src/features/dictionary/DictionaryView.tsx#L443) và [DictionaryDetailModal.tsx](src/features/dictionary/DictionaryDetailModal.tsx#L169) giới hạn nút lưu. |
| Kiểm tra lại | [Quét dữ liệu](scripts/audit_dictionary.cjs) và [mô phỏng giao diện](scripts/audit_dictionary_ui.cjs). |

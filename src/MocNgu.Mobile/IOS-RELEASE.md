# Mộc Ngữ · Kiểm tra trước TestFlight

**Khuyến nghị phát hành** — Ưu tiên hành trình học HSK 1–2 cho người Việt. HSK 3–6 hiện phù hợp với ôn từ theo cấp. Giới thiệu rõ các đề mô phỏng do Mộc Ngữ tự biên soạn và phiên bản cấu trúc thi. Chưa có kết quả trên iOS đã ký hoặc xác nhận từ App Review.

## Những thay đổi có thể kiểm tra

| Hạng mục | Hiện tại | Cần kiểm chứng tiếp |
|---|---|---|
| Ý tưởng sản phẩm | Từ học, luyện tập, đấu với máy đến ôn lại từ sai | Mời người mới học tự hoàn thành bài đầu và quay lại ôn vào hôm sau. Ghi lại chỗ họ phải hỏi. |
| Giao diện | Bảy mục luyện tập, lịch ôn theo hạn, bảng điểm theo kỹ năng, biểu tượng Bông | Thử chữ lớn, VoiceOver, vùng an toàn, iPhone nhỏ và iPad. |
| Game và linh thú | Giải thích đối thủ máy và đưa từ sai vào lịch ôn. Giữ cơ chế sao của Bông | Kiểm tra phiên chơi dài, âm thanh, nhiệt và tốc độ khung hình trên máy thật. |
| HSK 1 | 21 bài, 308 mục có ví dụ song ngữ kèm pinyin | Duyệt nghĩa trong ngữ cảnh, phát âm và thứ tự kiến thức. |
| HSK 2–6 | Thêm kho 5.100 mục ngoại tuyến. 200 mục HSK 2 có đủ ví dụ | Còn 2.080 mục HSK 3–6 thiếu ví dụ. Kiểm tra thứ tự bài với API đang chạy. |
| Luyện nói | Xin micro khi nhấn ghi. Làm rõ điểm tham khảo và trạng thái chưa chấm được | So sánh với giáo viên, gồm thanh điệu, tiếng ồn, im lặng và giọng địa phương. Thử từ chối quyền và ngắt ghi. |
| Luyện nghe | 3 hội thoại mỗi cấp, tốc độ phát và phần câu hỏi | Nghe thử bằng loa và tai nghe. Kiểm tra máy chưa cài giọng Trung. Cần thêm giọng người thật. |
| Đọc hiểu | Luồng đọc riêng, câu hỏi và giải thích, có thể ẩn gợi ý | Hiện dùng chung 18 hội thoại với luyện nghe. Cần văn bản độc lập, thông báo, thư và bài đọc dài. |
| Luyện viết | Hoàn tác nét cuối khi viết theo bài. Giữ chế độ hướng dẫn nét | Thử viết nhanh và chạm nhiều ngón. Mở rộng danh mục hướng dẫn. |
| Từ điển và dịch | Sổ tay độc lập với trạng thái thuộc, ghi nguồn bản dịch, có thể xóa lịch sử | Duyệt từ đa nghĩa và kết quả khi mất mạng. Sổ tay lưu trên thiết bị. |
| Đề luyện | 60 đề luyện HSK 3.0, mỗi cấp có 10 ô chọn đề. Lưu bài dở, phiếu trả lời, lịch sử, lời giải và làm lại câu sai hoặc bỏ trống | Duyệt từng câu và quyền sử dụng hình. Kiểm tra âm thanh, bàn phím và thời hạn khi khóa máy trên iPhone thật. |
| Cá nhân hóa | Ôn từ nhầm sau 1, 3 và 7 ngày. Có thể đưa từ chưa nhớ về mốc một ngày | Kiểm tra qua nửa đêm và đổi múi giờ. Lịch ôn hiện lưu theo tài khoản trên máy. |
| Tài khoản và đồng bộ | Mã phiên dùng SecureStore trên thiết bị và sessionStorage trên web. Tiến độ và hàng đợi tách theo tài khoản. Xóa tài khoản có xác nhận bằng mật khẩu | Chạy thử bằng tài khoản dùng một lần trên bản sao SQL và hai thiết bị. Kiểm tra hết hạn phiên, đăng nhập lại, mất mạng sau khi máy chủ nhận yêu cầu. |
| App Store | Biểu tượng, mô tả micro, liên kết và trang quyền riêng tư, API xóa tài khoản | Cần máy chủ thật, liên hệ hỗ trợ công khai, khai báo dữ liệu và bản ký chạy trên TestFlight. |

## Kiểm tra đề luyện trên TestFlight

Mở **Luyện tập → Đề luyện HSK**. Chọn cấp, chạm một ô từ Đề 01 đến Đề 10 để chọn chế độ hoặc tiếp tục bài dở. Kiểm tra bộ lọc Chưa làm, Đang làm và Đã nộp cùng tiến độ hiển thị trên từng ô.

| Mẫu mô phỏng | Nghe | Soát nghe | Đọc | Viết | Phút làm bài |
|---|---|---|---|---|---|
| [HSK 1 · 3.0](https://www.chinesetest.cn/HSK/1) | 20 câu · 12 phút | 3 phút | 20 câu · 20 phút | — | 35 |
| [HSK 2 · 3.0](https://www.chinesetest.cn/HSK/2) | 25 câu · 17 phút | 3 phút | 25 câu · 25 phút | 10 câu · 10 phút | 55 |
| [HSK 3 · 3.0](https://www.chinesetest.cn/HSK/3) | 30 câu · 23 phút | 5 phút | 30 câu · 30 phút | 10 câu · 20 phút | 78 |
| [HSK 4 · 3.0](https://www.chinesetest.cn/HSK/4) | 32 câu · 20 phút | 5 phút | 32 câu · 30 phút | 6 câu · 25 phút | 80 |
| [HSK 5 · 3.0](https://www.chinesetest.cn/HSK/5) | 35 câu · 25 phút | 5 phút | 35 câu · 35 phút | 2 câu · 40 phút | 105 |
| [HSK 6 · 3.0](https://www.chinesetest.cn/HSK/6) | 40 câu · 30 phút | 5 phút | 40 câu · 40 phút | 2 câu · 45 phút | 120 |

Câu hỏi tự biên soạn, đảo trong từng nhóm khi tạo lượt mới. Xem [nguồn và kiểm tra trùng nội dung](../../docs/HSK30-SOURCES.md). Chế độ mô phỏng dùng giọng tổng hợp của thiết bị và tự chuyển câu. Kiểm tra cả chế độ phát thủ công. Cấp 1–2 ước tính điểm theo tỉ lệ đúng ở mỗi kỹ năng. Ở cấp 3–6, bài tự luận được lưu riêng để người học tự đối chiếu. Chỉ các câu có đáp án xác định được tính vào số câu đúng. Điểm này chỉ phục vụ ôn tập.

1. Thử âm thanh tiếng Trung trước khi thi. Thử tai nghe, chế độ im lặng và thiết bị thiếu giọng Quan thoại. Kiểm tra giới hạn của app khi bấm giờ. Cấp 1–3 có hai lượt, cấp 4–6 có một lượt. Các câu chung đoạn nghe chỉ phát đoạn chung ở câu đầu tiên người học chọn nghe. Khi soát chỉ được sửa câu trả lời.
2. Đánh dấu, bỏ chọn, nhảy câu, lưu và mở lại. Kiểm tra câu hiện tại, số lượt nghe còn lại, đồng hồ và bài dở của đề khác. Đóng hẳn ứng dụng qua mốc hết giờ, mở lại mục đề và kiểm tra chỉ một lần nộp cho lượt đó.
3. Ở HSK 2 mẫu 3.0, kiểm tra khi sang viết sẽ khóa phần đọc. Thử câu 51–55 chọn thành phần chữ và câu 56–60 gõ chữ giản thể bằng bàn phím pinyin hoặc viết tay của máy. Kiểm tra cả chữ sai, chữ đúng và để trống. Ứng dụng chỉ so khớp chữ, chưa chấm nét viết.
4. Xem lại từng nhóm câu, chọn số câu, nghe lại và làm lại câu cần ôn. Kiểm tra giới hạn lưu 100 lượt theo tài khoản, mục tiêu và sổ câu sai sau khi làm đúng lại.
5. HSK 3–6 có bài luyện nói riêng. Thử từ chối quyền micro, ghi âm, nghe lại và hết giờ. Phần này chưa tính điểm. Cần giáo viên duyệt đề, bài tự luận và tiêu chí chấm.
6. Thử đồng bộ thủ công qua HTTPS trên hai máy với cùng tài khoản. Nộp một đề mới rồi đồng bộ hai lần. Kiểm tra chỉ có một kết quả, bài dở và bản ghi âm vẫn ở máy ban đầu. Thử mất mạng rồi đăng nhập lại.

## Học liệu ngoại tuyến

| Cấp | Mục từ | Có ví dụ, pinyin và dịch | Thiếu ví dụ |
|---|---:|---:|---:|
| HSK 1 | 308 | 308 | 0 |
| HSK 2 | 200 | 200 | 0 |
| HSK 3 | 500 | 292 | 208 |
| HSK 4 | 1.000 | 613 | 387 |
| HSK 5 | 1.600 | 1.009 | 591 |
| HSK 6 | 1.800 | 906 | 894 |
| **Tổng** | **5.408** | **3.328** | **2.080** |

Số mục được tính theo ID. Một chữ Hán có thể có nhiều mục do cách đọc hoặc nghĩa khác nhau. Các kiểm tra tự động xác nhận cấu trúc, độ phủ và một số cách đọc cụ thể. Chưa có thẩm định ngôn ngữ độc lập cho từng mục.

Kho cài sẵn HSK 2–6 lấy các dòng dùng chung HSK 3.0, giữ ID của cơ sở dữ liệu nguồn. API có thể phối hợp bộ cũ và mới nên thứ tự, ví dụ và số bài khi đăng nhập có thể khác. Trước khi đồng bộ thật cần đối chiếu ID, chữ Hán và pinyin trên cơ sở dữ liệu đích. Xem [nguồn và giấy phép](../../shared/hsk30/NOTICE.md).

Tiến độ và hàng đợi cũ dùng chung thiết bị không tự nhập vào tài khoản mới. Dữ liệu cũ không rõ chủ sở hữu có thể không hiện sau cập nhật. Cần thử nâng cấp từ bản cũ và chỉ nhập dữ liệu khi xác định được đúng chủ sở hữu. Mã phiên cũ được chuyển sang kho lưu trữ mới.

## Các bước còn lại trước khi gửi duyệt

1. Triển khai API trên máy chủ HTTPS hoạt động độc lập với máy phát triển. Đặt `EXPO_PUBLIC_API_URL` đúng tên miền trước khi xuất bản. Nếu thiếu cấu hình, iOS hiện còn dùng địa chỉ đường hầm HTTPS cũ. Kiểm tra đăng nhập, nghe, chấm nói và đồng bộ bằng mạng di động khi máy phát triển tắt.
2. Kiểm tra bảng, khóa ngoại, dữ liệu mẫu và rollback trên bản sao SQL. Tạo hai tài khoản thử, ghi tiến độ, đổi phiên trong lúc mất mạng, xác nhận không gửi chéo dữ liệu. Với một tài khoản thử, kiểm tra mật khẩu sai, xóa thành công và phiên cũ bị từ chối. Không dùng tài khoản thật cho thử nghiệm xóa.
3. Đối chiếu [bản chính sách](../MocNgu.Web/wwwroot/privacy.html) với vận hành thực tế. Hoàn thiện thông tin đơn vị quản lý, địa chỉ hỗ trợ, thời gian giữ nhật ký và bản sao lưu, bên xử lý dữ liệu nếu có. Trang hiện trỏ người dùng tới mục hỗ trợ App Store, cần thiết lập kênh này trước khi phát hành. Mặc định app mở `/privacy.html` trên máy chủ API, có thể đặt `EXPO_PUBLIC_PRIVACY_URL` nếu lưu ở nơi khác.
4. Xác nhận URL công khai mở được khi chưa đăng nhập và khai báo dữ liệu trong App Store Connect. Đối chiếu [quy định quyền riêng tư](https://developer.apple.com/app-store/review/guidelines/#privacy), [xóa tài khoản](https://developer.apple.com/support/offering-account-deletion-in-your-app/) và [cách khai báo dữ liệu](https://developer.apple.com/app-store/app-privacy-details/).
5. Tạo bản iOS đã ký có mô-đun SecureStore, thử qua TestFlight cả cài mới và nâng cấp. Kiểm tra Keychain, âm thanh, quyền micro, chế độ im lặng, lưu bài, hoạt ảnh đấu trường, sự cố và bộ nhớ. Chuẩn bị ảnh chụp thật cùng tài khoản duyệt riêng nếu cần truy cập tính năng đăng nhập.

## Bằng chứng kiểm tra trên máy phát triển

- Chạy từ `src/MocNgu.Mobile` với `npm test`, `npx tsc --noEmit`, `npx expo lint` và `npx eslint App.tsx index.ts src --max-warnings 0`. [Bộ kiểm thử](tests/learning.cjs) dùng bộ nhớ giả lập cho lưu trữ và mạng.
- Đã xuất gói JavaScript iOS bằng `npx expo export --platform ios`. Đây là kiểm tra đóng gói. Chưa tạo IPA và chưa tải lên App Store Connect.
- Web với khung 390 × 820 đã thử đổi HSK 2 bài 2 sang HSK 4 bài 3, viết rồi hoàn tác một nét, vuốt thẻ HSK 1, lưu và bỏ từ trong Sổ tay, đọc hiểu, lưu và mở lại đề HSK 6, nộp đề HSK 4 và mở lại bảy câu sai. Các thao tác dùng dữ liệu khách thử. Chưa đánh giá chất lượng phát âm thanh.
- Trên web 390 × 820 đã thử tải lại ở câu 6, tiếp tục bài, chuyển phần, nộp, xem lịch sử, mở lượt ôn và chuyển giữa hai phiên bản. Với HSK 2 mẫu 3.0, thử 1/25 câu nghe đúng, 0/25 câu đọc đúng và 2/10 câu viết đúng cho kết quả ước tính 24/300. Cần xác minh thêm trên máy thật.
- Máy chủ .NET biên dịch thành công. Trên máy chủ thử dùng bộ nhớ, trang chính sách trả HTTP 200, xác nhận mật khẩu sai trả 400, xóa người dùng thử thành công và phiên cũ trả 401. Chưa chạy lệnh xóa trên SQL.

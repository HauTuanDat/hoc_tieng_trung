# Nguồn đề thi thử HSK 3.0 của Mộc Ngữ

## Tài liệu đã thu thập

Các tệp đối chiếu nằm trong `artifacts/HSK30-References/` trên máy biên soạn, ngoài gói ứng dụng và ngoài Git. Nếu chuyển máy, tải lại theo liên kết và kiểm tra mã SHA-256. Các tài liệu này phục vụ đối chiếu. Chưa xác minh quyền phân phối lại trong sản phẩm.

| Nguồn | Dùng để kiểm tra | Bản lưu |
|---|---|---|
| [Chinese Test](https://www.chinesetest.cn/HSK/2?lang=cn) · [Gói mẫu](https://hsk-sample-1409982902.cos.ap-beijing.myqcloud.com/HSK3.0.zip) | Dạng bài, cách nhóm tranh và lựa chọn, thứ tự kỹ năng, số câu, thời lượng | MocNgu-HSK30-reference.zip |
| [Viện Khổng Tử Groningen](https://www.confuciusgroningen.nl/hskhskk-test/sample-test-papers) · [PDF 44 trang](https://confuciusinstituut.sites.kirra.nl/uploads/fckconnector/177baf27-d7e6-5e86-a013-452224356c53) | Bảng cấu trúc và ví dụ HSK 1–6 do CTI phát hành, Groningen đăng lại. Cùng nguồn gốc với tài liệu chính thức | MocNgu-HSK30-Groningen.pdf |
| Chinese Language Institute · [HSK 1](https://studycli.org/chinese-tools/hsk-1-practice-test/) · [HSK 2](https://studycli.org/chinese-tools/hsk-2-practice-test/) | Đối chiếu độc lập hướng dẫn nghe, câu và hội thoại, mỗi tranh dùng một lần trong nhóm | Tra cứu trực tuyến |

SHA-256 của ZIP là `EAC959EFB3AC4D16F15585E7A955A414252E5A8ED89392B5FE7607FB3D8A946A`. PDF có SHA-256 `28D712CB0DF6713A7F96145E06A8BC329A7216482C4F5897429453417241ED09`.

ZIP qua kiểm tra CRC. Tệp `inventory.json` liệt kê 30 tệp, dung lượng, SHA-256, số trang PDF và số thứ tự đáp án cấp 1–2. Tên tệp ZIP dùng GBK.

## Cảnh báo khi đối chiếu

Trong bản ZIP trên, HSK（二级）样卷.pdf trang PDF 18–19 đánh số câu viết 51–60. HSK（二级）样卷答案.pdf trang 2 ghi 54–58 và 59–63. Xem `answer-numbering.png`. Không nhập tự động khóa đáp án phần này. Cần kiểm từng chữ và từng lựa chọn với đề gốc trước khi sử dụng. HSK 1 có dãy đáp án liên tục 1–40.

## Phạm vi ngân hàng Mobile

Mộc Ngữ tự biên soạn câu, đáp án và lời giải trong `src/MocNgu.Mobile/src/features/practice/mockPapers.ts`. Hai mẫu 3.0 dùng cấu trúc sau.

| Cấp | Nghe | Đọc | Viết |
|---|---|---|---|
| 1 | 1–5 cụm từ và tranh, 6–10 chọn lời đáp, 11–15 hội thoại và tranh, 16–20 câu kể kèm câu hỏi | 21–25 tranh, 26–30 ghép lời đáp, 31–35 điền từ, 36–40 đọc hiểu | Không có |
| 2 | 1–5 câu và tranh, 6–15 hội thoại và tranh, 16–25 hội thoại kèm câu hỏi | 26–30 tranh, 31–35 điền từ, 36–45 ghép lời đáp, 46–50 đọc hiểu | 51–55 chọn thành phần chữ, 56–60 điền chữ |

Chạy `npm test` trong `src/MocNgu.Mobile` để kiểm tra bốn đề đầy đủ 2.0 và 3.0. So văn bản sau chuẩn hóa NFKC và bỏ dấu câu, ký hiệu, khoảng trắng. Với hai câu dài từ 5 ký tự, kiểm tra thêm hệ số Dice trên cặp ký tự liên tiếp, ngưỡng 0,8. Kiểm tra này có thể bỏ sót câu diễn đạt lại cùng ý. Khi duyệt đề, đối chiếu thủ công tình huống, dữ kiện và điều được hỏi, độ tự nhiên của tiếng Trung, từ vượt cấp, pinyin, tranh và tính duy nhất của đáp án.

## 60 đề bổ sung

Mỗi cấp 1–6 có 10 đề HSK 3.0 trong `src/MocNgu.Mobile/src/features/practice/examBank.json`. Mã nội bộ 2–11 tương ứng đề hiển thị 01–10. Mã 1 là mẫu 3.0 bổ sung ở cấp 1–2. Mã 0 dành cho bản lưu HSK 2.0 từ các phiên bản trước. Cấu trúc từng phần và thời gian tham khảo [bảng đối chiếu](../src/MocNgu.Mobile/IOS-RELEASE.md).

Từ `src/MocNgu.Mobile`, chạy `python scripts/build_exam_bank.py` với Python 3.12 và pypinyin 0.55.0 để biên soạn lại dữ liệu ngoại tuyến, sau đó chạy `npm test`. Trình tạo dùng bộ quy tắc có hạt giống cố định, ngữ liệu biên soạn, các ảnh sẵn có trong exam-scenes và ví dụ từ hsk1CompleteCatalog.ts và hsk2to6.json. Không cần Python khi sử dụng app.

Kiểm thử 3.940 câu mới so văn bản chuẩn hóa, loại một số tên nhân vật, kiểm tra thứ tự phần, nhóm, mốc đồng hồ, lưu và mở lại. Kiểm thử Dice nói trên chỉ chạy với bốn mẫu cũ. Các đề dùng lại tranh, khuôn câu, chủ đề và một số tình huống. Cần giáo viên duyệt ngữ nghĩa, độ khó và đáp án nhiễu trước khi công bố điểm tương đương thi thật. Các câu viết tự luận được tách khỏi điểm chấm tự động. Giọng đọc là TTS của thiết bị. Bộ này chưa mô phỏng phần thi nói.

 Hoán vị trong nhóm tối đa 5 câu chỉ áp dụng cho lượt mới. Khi mở lại bài đã lưu, giữ nguyên câu và vị trí cũ. Không tính lượt thi lại là một đề độc lập. Các đề nhanh và lượt ôn sai nằm ngoài phép so trùng toàn ngân hàng này. Chưa có xác nhận chuyên môn của giáo viên.

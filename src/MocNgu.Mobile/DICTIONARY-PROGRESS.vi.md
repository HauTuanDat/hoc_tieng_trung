# Tiến độ sửa lỗi Tra cứu từ điển · Mộc Ngữ Mobile

**14/14 nhóm lỗi đã được sửa trong mã và vượt qua các tình huống kiểm thử tương ứng.** Còn bước xác nhận trên điện thoại và máy chủ thật. Kết quả dưới đây dùng cùng tiêu chí với [báo cáo ban đầu](DICTIONARY-AUDIT.vi.md), có bổ sung kiểm tra theo mã mục từ và mô phỏng lỗi thiết bị.

## Bảng tiến độ

| Mã | Hạng mục | Trước khi sửa | Kết quả kiểm tra sau sửa | Trạng thái |
|---|---|---|---|---|
| T01 | Xếp hạng Pinyin | Thiếu 298/5.678 lượt | 0 lượt thiếu. Tìm cả bằng số thanh điệu, viết cách, gõ liền hoặc có dấu câu. | Đạt |
| T02 | Từ đa âm, đa nghĩa | Mất cách đọc khi gộp cùng mặt chữ | Tìm đủ từng mã từ theo cấp và Pinyin. Có thể chuyển giữa chóng và zhòng của 重, dé và děi của 得. | Đạt |
| T03 | Mở bài học | Sai 4/8 gợi ý và 523/2.578 lượt liên kết bộ thủ | Sai 0/8 và 0/2.578. HSK 1 mở 学习 ở bài 14, 朋友 ở bài 3, 电脑 ở bài 18, 医院 ở bài 19. | Đạt |
| T04 | Tổng nét | Thiếu nét ở 43 từ có chữ lặp | Đối chiếu mẫu nét theo từng vị trí, còn 0 từ sai. 谢谢 có 24 nét và 妈妈 có 12 nét. | Đạt |
| T05 | Xử lý lỗi AI | Lấy từ gốc làm nghĩa khi bảo trì, dùng chung dữ liệu đệm | Bỏ phản hồi lỗi hoặc thiếu trường bắt buộc, gọi lại khi dịch vụ phục hồi. Hai tài khoản sử dụng hai bộ nhớ đệm riêng. | Đạt mô phỏng |
| T06 | AI phản hồi muộn | Đang xem 电脑 lại hiện 太空站 | Bỏ kết quả cũ khi đổi truy vấn, bộ lọc, chế độ hoặc rời màn hình. Đã thử đổi từ khi AI đang trả lời. | Đạt mô phỏng |
| T07 | Tìm trong Sổ tay | Gõ `xue xi` không ra 学习 | Đã tìm được bằng `xue xi`, `xuexi`, `xué xí` và `xue2 xi2`. | Đạt |
| T08 | Lưu và gỡ từ | Không gỡ được 早上好, thiếu liên kết bài của 学习 lưu từ Dịch thuật | Gỡ được mục có ID 0, khôi phục trang bài 14 cho dữ liệu cũ và cho phép lưu chữ đơn. | Đạt mô phỏng |
| T09 | Lọc gợi ý | Chọn HSK 6 lúc ô trống vẫn thấy từ HSK 1 | Gợi ý tuân theo bộ lọc HSK 1–6 và Chuyên ngành. | Đạt |
| T10 | Nhập chữ viết tay | Ghép thành `xin chào好` | Mặc định thay nội dung tiếng Việt bằng 好. Vẫn viết tiếp được 你 → 你好 và có nút tra từ mới. | Đạt mô phỏng |
| T11 | Sao chép | Vẫn thông báo thành công khi thất bại | Cả nhánh lỗi và thành công đều đã thử. Khi lỗi có thể nhấn giữ để chép thủ công. | Đạt mô phỏng |
| T12 | Lịch sử | Hai lần ghi đồng thời chỉ giữ một từ | Giữ đủ hai từ. Ghi và xóa theo thứ tự, tách tài khoản, giữ tối đa 12 mục. | Đạt |
| T13 | Máy chủ thiếu dữ liệu | Máy chủ trả rỗng chỉ thấy 你, 好 | 你好 đứng đầu khi máy chủ trả rỗng, thiếu mục hoặc lỗi mạng. | Đạt mô phỏng |
| T14 | Micro | Tài khoản khách vẫn ghi âm, chế độ ghi không được trả lại | Khách không bật mic trong mô phỏng iOS. Với tài khoản đăng nhập, đã thử dừng bình thường, lỗi chuẩn bị và rời màn hình lúc đang ghi. Cả ba đều trả về chế độ phát. | Đạt mô phỏng |

## Kết quả kỹ thuật

| Kiểm tra | Kết quả |
|---|---|
| Dữ liệu | Quét 5.408 mục HSK, 270 mục chuyên ngành, 5.512 mặt chữ khác nhau, 1.949 ký tự và 28 bộ thủ |
| Kiểm thử tự động | 54/54 đạt, gồm 46 bài cũ và [8 bài mới](tests/dictionary.cjs) |
| Giao diện | [Mô phỏng tương tác](scripts/audit_dictionary_ui.cjs) đạt. Có kiểm tra thao tác ghi âm, viết tay, Sổ tay, chép từ và phản hồi muộn |
| TypeScript | 0 lỗi |
| Expo lint | 0 lỗi. Còn 1 cảnh báo kiểu mảng có sẵn tại `ChatWelcomeAndRoleplay.tsx` dòng 196, ngoài Từ điển |
| Đóng gói | Expo xuất thành công gói JavaScript cho iOS và Android. Chưa tạo bản cài đặt hoặc phát hành lên cửa hàng |

## Dữ liệu bổ sung và giới hạn

- Đã sửa ví dụ Pinyin của 还 (huán) và nghĩa cùng ví dụ của 好 (hào), bổ sung chiết tự 唛 và 逾, thêm 6 ví dụ song ngữ và tận dụng câu có sẵn từ phần xếp câu cùng hội thoại. Từ điển và bộ thủ có thể xem thêm kết quả. Chữ lặp được giải thích một lần và tính đủ số nét.
- Sau quét, **1.295/5.512** mặt chữ chưa có ví dụ hiển thị và **240/5.512** chưa có từ liên quan. Đây là phần dữ liệu còn thiếu ngoài 14 nhóm lỗi. Độ chính xác ngôn ngữ của toàn bộ kho chưa được người biên tập duyệt thủ công.
- Kiểm tra viết tay dựa trên quỹ đạo chuẩn. Cần thử chữ viết tự nhiên, loa, quyền micro, sao chép và phản hồi AI trên điện thoại với dịch vụ thật. Bộ kiểm tra sử dụng dữ liệu cục bộ và mô phỏng, không thay đổi dữ liệu tài khoản thật.

## Cách kiểm tra lại

Chạy tại `src/MocNgu.Mobile` với các thư viện sẵn có. Hai lệnh chẩn đoán dùng hai tiến trình riêng để kiểm tra cả trạng thái lúc mới vào.

```powershell
npm.cmd test
node scripts/audit_dictionary.cjs
node scripts/audit_dictionary.cjs --full
$env:NODE_PATH = (Resolve-Path '../../artifacts/translation-ui-test/node_modules').Path
node scripts/audit_dictionary_ui.cjs
npm.cmd exec --offline -- tsc --noEmit
npm.cmd run lint
```

Kịch bản giao diện dùng `react-test-renderer@19.3.0` trong thư mục tạm. Khi chạy trên máy khác cần cung cấp đúng phiên bản này qua `NODE_PATH`. Trong kết quả quét, trường `radicalAtCap` đo trang đầu theo giới hạn 40 của đợt kiểm tra cũ. Giao diện cho phép bấm “Xem thêm” để tải các mục sau.

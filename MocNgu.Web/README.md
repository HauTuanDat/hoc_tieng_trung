# Mộc Ngữ Web

Bản ASP.NET Core MVC đầu tiên hỗ trợ đăng ký, đăng nhập, chọn HSK 1–6, học từ vựng theo trang và đánh dấu đã học theo tài khoản.

## Chạy thử nhanh

Từ thư mục gốc của repo, chạy trong PowerShell:

```powershell
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$env:Study__UseDemoData = 'true'
dotnet run --project .\MocNgu.Web\MocNgu.Web.csproj --urls http://localhost:5080
```

Mở http://localhost:5080, tạo tài khoản và chọn HSK 1. Demo có bảy từ mẫu, gồm 大 (dà), và ba bài nghe. Tài khoản và tiến độ demo được giữ trong bộ nhớ đến khi máy chủ dừng.


Màn Luyện từ vựng có danh sách từ theo bài, thẻ chữ Hán và Pinyin, nghĩa, câu ví dụ, ảnh minh họa cho 大, bài chọn nghĩa và tiến độ theo tài khoản. Nút nghe mẫu và các bài luyện nghe sử dụng giọng tiếng Trung của trình duyệt. Trang web có thêm Luyện viết tay, Sắp xếp câu và Luyện nói.

## Chấm phát âm

Trên máy Windows chạy web, cài Python 3.12 rồi chạy `./MocNgu.Web/Install-Pronunciation.ps1` nếu máy chưa có bộ chấm. Mở trang qua localhost hoặc HTTPS và cấp quyền microphone. File WAV được xóa sau khi xử lý. Trang hiển thị nhận xét và chỉ hiển thị điểm tổng nếu bộ chấm trả đủ dữ liệu. Bản web hiện chấm bài đọc từ bằng bộ chấm Python và mô hình Mandarin IPA của dự án. Tài khoản và tiến độ nói của WPF chưa được chuyển sang web.

## Dùng dữ liệu QuizDb

1. Mở **QuizDb** trong SSMS và chạy script `MocNgu.Web/DatabaseSetup.sql` để tạo hai bảng cho tài khoản web và tiến độ web. Bảng `dbo.ChineseVocabularies` hiện có được dùng làm nguồn từ vựng.
2. Đặt `ConnectionStrings__QuizDb` trong môi trường nếu instance SQL Server khác `.\SQLEXPRESS`. Cấu hình mặc định dành cho SQL Server cục bộ với Windows Authentication.
3. Chạy hai lệnh dưới đây trong PowerShell, rồi tạo tài khoản web tại http://localhost:5080.

```powershell
$env:Study__UseDemoData = 'false'
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet run --project .\MocNgu.Web\MocNgu.Web.csproj --urls http://localhost:5080
```

Tài khoản và tiến độ web dùng bảng riêng, còn phần nội dung từ vựng dùng chung với desktop. Chế độ demo chỉ được bật trong Development. Cấu hình mặc định chỉ dành cho chạy cục bộ.
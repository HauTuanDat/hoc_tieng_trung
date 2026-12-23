# Đồng bộ tài khoản Mộc Ngữ Desktop

## Trước khi nâng cấp

1. Đóng các phiên Mộc Ngữ cũ. Sao lưu cơ sở dữ liệu QuizDb và thư mục %LOCALAPPDATA%\QuizApp của từng người dùng Windows.
2. Dùng bản desktop mới trên máy đang giữ dữ liệu gốc, với cấu hình mặc định .\SQLEXPRESS và QuizDb. Đăng nhập lần lượt từng tài khoản đã học. Kiểm tra thông báo đồng bộ ở đầu cửa sổ, bài đang học, từ yêu thích và lịch ôn.
3. Đổi mật khẩu tài khoản mẫu cũ nếu vẫn dùng. Bản mới bỏ nút đăng nhập nhanh và dừng tạo tài khoản mẫu. Tài khoản có sẵn được giữ nguyên. Khi đăng nhập thành công, mật khẩu dạng SHA-256 cũ được nâng cấp sang PBKDF2-SHA256 có salt riêng. Hãy cập nhật tất cả bản ứng dụng cùng dùng cơ sở dữ liệu vì bản cũ không đọc được định dạng mới.

## Phạm vi dữ liệu

- SQL lưu hồ sơ, từ cá nhân, tiến độ từ, lịch sử luyện tập và kết quả trắc nghiệm theo mã người dùng.
- Bảng dbo.UserDocuments lưu từng bài học, lượt ôn, khóa gần nhất, từ yêu thích và lịch sử tra cứu. Mỗi bản ghi có mã người dùng, khóa dữ liệu và phiên bản.
- Ứng dụng tải dữ liệu khi đăng nhập và gửi thay đổi sau khi lưu. Muốn nhận cập nhật từ máy khác, đăng xuất rồi đăng nhập lại. Khi mất kết nối giữa phiên, bài học và sổ tay còn bản trên máy để thử gửi lại. Có thể gửi lại dữ liệu đang chờ trong Hồ sơ. Các sự kiện thống kê và kết quả trắc nghiệm cần kết nối SQL khi ghi.
- Khi hai máy sửa cùng bản ghi, máy chủ giữ phiên bản đã nhận trước. Lần đăng nhập tiếp theo, ứng dụng sao lưu bản xung đột vào thư mục Conflicts dưới %LOCALAPPDATA%\QuizApp\Accounts\<mã cơ sở dữ liệu>\<mã người dùng>, rồi tải bản máy chủ. Không tự gộp hai bản.
- Các tệp cũ trong Notebook và GuidedLessons được giữ nguyên. Việc nhập tự động dựa vào mã người dùng cũ và chỉ áp dụng với cơ sở dữ liệu mặc định ban đầu. Nếu đã thay QuizDb bằng cơ sở dữ liệu khác có mã người dùng trùng nhau, cần đối chiếu bản sao trước khi đăng nhập.
- Tùy chọn thiết bị, âm lượng và hội thoại AI không thuộc phạm vi đồng bộ này.

## Nhiều máy trong mạng nội bộ được quản lý

Mặc định mỗi máy kết nối SQL Express của chính máy đó. Để dùng chung, sau khi nhập dữ liệu cũ hãy chuyển bản sao đầy đủ của cùng QuizDb lên SQL Server nội bộ, giữ nguyên các mã người dùng và từ vựng. Hai cơ sở dữ liệu độc lập không tự gộp theo email.

Ví dụ chạy thử trong PowerShell từ thư mục dự án, thay tên máy chủ bằng tên phù hợp với chứng chỉ của hệ thống.

```powershell
$env:MOCNGU_SQL_CONNECTION = 'Server=sql.example.local;Database=QuizDb;Integrated Security=True;Encrypt=True;TrustServerCertificate=False'
dotnet run --project .\src\MocNgu.Desktop\MocNgu.Desktop.csproj
```

Biến trên chỉ áp dụng cho phiên PowerShell hiện tại và các tiến trình con. Để dùng khi mở trực tiếp ứng dụng, cấu hình biến môi trường người dùng trên từng máy rồi mở lại ứng dụng. Xem máy chủ và tên cơ sở dữ liệu trong Hồ sơ. Bỏ biến để quay lại mặc định.

Bản này kết nối SQL trực tiếp. Tài khoản Windows cần quyền phù hợp trên cơ sở dữ liệu, gồm quyền khởi tạo bảng khi nâng cấp. Không mở SQL Server ra Internet hoặc cấp quyền SQL trực tiếp cho người dùng công cộng. Việc lọc UserId trong ứng dụng không ngăn người có quyền SQL đọc dữ liệu bằng công cụ khác. Tệp cục bộ cũng có thể được đọc bởi người dùng chung tài khoản Windows. Khi phát hành rộng rãi cần dịch vụ xác thực và phân quyền phía máy chủ.

Nếu gặp lỗi TLS hoặc SSPI, kiểm tra kết nối bằng SSMS trong cùng phiên Windows, tên máy chủ, chứng chỉ và quyền của tài khoản Windows. Giữ mã hóa kết nối.

## Kiểm thử

Chạy mô phỏng tách tài khoản, khôi phục, mất kết nối, xung đột và mật khẩu từ thư mục dự án.

```powershell
dotnet run --project .\tests\MocNgu.DesktopChecks\MocNgu.DesktopChecks.csproj
```

Để chạy cả kiểm thử SQL, chuẩn bị một cơ sở dữ liệu thử riêng tên MocNguChecks. Bộ kiểm tra tạo hai tài khoản ngẫu nhiên, bảng và kết quả thử trong cơ sở dữ liệu đó. Dữ liệu thử được giữ lại để đối chiếu.

```powershell
$env:MOCNGU_CHECK_SQL = 'Server=.\SQLEXPRESS;Database=MocNguChecks;Integrated Security=True;Encrypt=True;TrustServerCertificate=True'
dotnet run --project .\tests\MocNgu.DesktopChecks\MocNgu.DesktopChecks.csproj
```

Kiểm tra cuối cùng trên hai máy thật cùng trỏ tới một cơ sở dữ liệu thử. Học một phần bài bằng A, đánh dấu từ, đăng xuất, mở B và xác nhận B không nhìn thấy sổ tay A. Đăng nhập A ở máy thứ hai, đối chiếu bài, chặng, từ đã lưu và số mục đến hạn. Bảng điểm chung hiển thị mã học viên và tổng số câu đúng của các bài trắc nghiệm đã hoàn thành trong kỳ.

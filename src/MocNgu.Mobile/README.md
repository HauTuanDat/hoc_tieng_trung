# Hướng Dẫn Chi Tiết Sử Dụng Mộc Ngữ Mobile

Ứng dụng **Mộc Ngữ Mobile** (`React Native + Expo`) chạy được theo **3 cách**:
1. **Trên điện thoại thật (Android / iPhone)** qua ứng dụng **Expo Go** (khuyên dùng để test cảm ứng viết chữ & thu âm micro).
2. **Ngay trên trình duyệt máy tính** (Chrome / Edge) để xem và kiểm tra nhanh mà chưa cần cầm điện thoại.
3. **Chế độ Offline không cần bật Server** (dùng bộ từ vựng HSK 1–6 tích hợp sẵn trong app).

---

## Phần 1: Chuẩn bị lần đầu (Chỉ làm 1 lần nếu dùng SQL Server)

Nếu bạn muốn dùng **toàn bộ 5.002 từ vựng HSK 1–6 từ SQL Server (`QuizDb`)** thay vì dữ liệu mẫu:
1. Mở **SQL Server Management Studio (SSMS)**, chọn database **`QuizDb`**.
2. Mở lần lượt `E:\qz\database\01_schema_core.sql` và `E:\qz\database\02_unified_auth_and_hsk_enrichment.sql` rồi bấm **Execute (F5)** để đồng bộ đầy đủ bảng tài khoản & tiến độ học đa nền tảng.
3. Kiểm tra tên SQL Server trong `E:\qz\src\MocNgu.Web\appsettings.json` (mặc định là `Server=.\SQLEXPRESS;Database=QuizDb;...` — nếu máy bạn dùng bản SQL mặc định thì đổi `.\SQLEXPRESS` thành `.` hoặc `(localdb)\MSSQLLocalDB`).

*(Nếu chưa muốn cấu hình SQL Server, bạn vẫn chạy được ngay bằng cờ `-DemoData` ở Phần 2 hoặc nút **Học thử ngay Offline** trên màn hình đăng nhập).*

---

## Phần 2: Cách khởi động hệ thống

### Cách A — Khởi động tự động bằng 1 lệnh (Nhanh nhất)
Mở **PowerShell**, chạy:

```powershell
cd E:\qz

# Nếu dùng dữ liệu SQL Server (QuizDb):
powershell -ExecutionPolicy Bypass -File .\scripts\Start-Mobile.ps1

# HOẶC nếu muốn chạy nhanh bằng dữ liệu Demo trong RAM (không cần SQL Server):
powershell -ExecutionPolicy Bypass -File .\scripts\Start-Mobile.ps1 -DemoData
```
Script chạy API LAN trên cổng 5080 ở nền. Mã QR Expo xuất hiện sau khi API xác nhận truy cập được kho tài khoản. Nhật ký nằm trong `artifacts/mocngu-api/lan`.

Nếu dùng đường dẫn HTTPS công khai, chạy `.\scripts\Start-PublicLink.ps1` để mở máy chủ cổng 5081 và kiểm tra kho tài khoản trước khi bật Funnel. Nhật ký nằm trong `artifacts/mocngu-api/public`. Màn hình đăng nhập có nút **Kiểm tra kết nối máy chủ** khi gặp lỗi.

---

### Cách B — Khởi động thủ công từng cửa sổ

1. **Cửa sổ PowerShell 1 (Chạy Backend API `MocNgu.Web`):**
   ```powershell
   cd E:\qz
   .\scripts\Start-Web.ps1            # Thêm -DemoData nếu chưa cấu hình SQL Server
   ```

2. **Cửa sổ PowerShell 2 (Chạy Mobile App `MocNgu.Mobile`):**
   ```powershell
   cd E:\qz\src\MocNgu.Mobile
   npx expo start
   ```

---

## Phần 3: Mở ứng dụng trên Điện thoại hoặc Máy tính

### 1. Mở trên Điện thoại thật (Android & iPhone)
1. Vào **Google Play (Android)** hoặc **App Store (iPhone)** tìm và cài ứng dụng **Expo Go**.
2. Kết nối điện thoại vào **cùng mạng Wi-Fi** với máy tính của bạn.
3. Quét mã QR trên màn hình PowerShell:
   - **Android:** Mở app **Expo Go** ➔ bấm **Scan QR code**.
   - **iPhone:** Mở ứng dụng **Camera** mặc định của iOS ➔ soi vào mã QR ➔ chạm vào thông báo mở trong **Expo Go**.

> **Lưu ý Tường lửa Windows (Nếu điện thoại báo không kết nối được cổng 5080):**
> Mở PowerShell với quyền **Run as Administrator** và chạy 1 lần lệnh mở cổng nội bộ `5080`:
> ```powershell
> New-NetFirewallRule -DisplayName "MocNgu Mobile API 5080" -Direction Inbound -LocalPort 5080 -Protocol TCP -Action Allow
> ```
> Hoặc khi quét QR bị chặn bởi mạng Wi-Fi công cộng/ký túc xá, hãy chạy `npx expo start --tunnel`.

### 2. Mở xem ngay trên Trình duyệt máy tính
- Tại cửa sổ đang chạy `npx expo start`, nhấn phím **`w`**.
- Trình duyệt sẽ tự mở giao diện Mobile tại `http://localhost:8081` (nhấn `F12` ➔ chọn biểu tượng điện thoại `Toggle device toolbar` để xem khung màn hình iPhone/Samsung chuẩn nhất).

---

## Phần 4: Hướng dẫn sử dụng từng màn hình trong ứng dụng

### 1. Màn hình Đăng nhập / Cấu hình Server
- **Học Offline ngay:** Bấm nút màu xanh lá **⚡ Học thử ngay (Chế độ Offline không cần Server)** để vào thẳng app với bộ từ vựng HSK 1–6 có sẵn, lưu tiến độ ngay trên bộ nhớ điện thoại.
- **Đồng bộ với Server máy tính:**
  1. Bấm **⚙️ Cấu hình địa chỉ Server** ➔ kiểm tra đúng IP Wi-Fi của máy tính (ví dụ `http://192.168.0.102:5080`, xem IP máy bạn bằng lệnh `ipconfig`).
  2. Bấm **🔌 Kiểm tra kết nối Server** ➔ hiện thông báo `✅ Đã kết nối Server` là thành công.
  3. Chọn tab **Đăng ký mới**, tạo tài khoản (tên đăng nhập 3–40 ký tự không dấu, mật khẩu từ 6 ký tự) rồi đăng nhập.

### 2. Tab `🏠 Tổng quan` (Bản đồ HSK)
- Xem **Chuỗi ngày học (Streak 🔥)** từ Thứ 2 đến Chủ Nhật.
- Chạm vào các đảo bài học (*Bài 11 • Sở thích*, *Bài 12 • Gia đình*, *Bài 13 • Bạn bè*) hoặc danh sách **HSK 1 ~ 6** ở cuối trang để nhảy vào cấp độ tương ứng.
- Thẻ **🎙 Thử thách phát âm (`家庭 jiātíng`)**: Bấm **🔊 Nghe mẫu** để nghe phát âm tiếng Trung hoặc bấm **🎙 Thu âm AI** để chuyển sang màn chấm điểm giọng nói.
- Thanh **⚡ Luyện nhanh 4 kỹ năng**: Chuyển nhanh tới *Nghe & Từ vựng*, *Trắc nghiệm*, *Tập viết tay*, *Sắp xếp câu*.

### 3. Tab `📖 Học tập` (Thẻ từ vựng Flashcard HSK 1 ~ 6)
- Vuốt thanh ngang trên cùng để chọn cấp độ **HSK 1 → HSK 6**.
- **Chạm vào giữa thẻ chữ Hán** để lật xem nghĩa tiếng Việt và câu ví dụ (chạm vào hộp câu ví dụ để nghe máy đọc cả câu).
- **🔊 Đọc chuẩn** / **🐢 Đọc chậm**: Nghe giọng phát âm phổ thông tốc độ bình thường hoặc chậm 0.6x.
- **☆ Đánh dấu đã thuộc**: Lưu trạng thái từ đã thuộc (tự động đồng bộ lên SQL Server nếu đang đăng nhập, đồng thời lưu bản sao Offline).
- Kéo xuống dưới để xem danh sách toàn bộ từ trong trang bài học và chuyển trang (`« Trang trước` / `Trang sau »`).

### 4. Tab `⚡ Bài tập` (3 chế độ luyện tập tương tác)
Chọn 1 trong 3 nút trên đầu màn hình:
- **🎯 Trắc nghiệm:** Nhìn chữ Hán + Pinyin (chạm vào để nghe lại âm), chọn 1 trong 4 đáp án tiếng Việt; máy tự chấm đúng/sai, tính tỉ lệ câu đúng và đọc lại từ.
- **🧩 Sắp xếp câu:** Đọc câu nghĩa tiếng Việt (hoặc bấm **🔊 Nghe câu mẫu gợi ý**), chạm lần lượt vào các ô chữ Hán rời bên dưới để ghép thành câu hoàn chỉnh rồi bấm **✓ Kiểm tra** (chạm vào chữ đã chọn ở khung trên nếu muốn bỏ chữ đó ra).
- **✍️ Tập viết (Ô Điền Tự Cách 田字格):**
  - Dùng ngón tay (hoặc chuột trên web) viết trực tiếp từng nét chữ Hán lên ô vuông kẻ lưới.
  - Bấm **🙈 Ẩn chữ mờ / 👁 Hiện chữ mờ** để tập viết nhớ mặt chữ không nhìn mẫu.
  - Bấm **↩ Hoàn tác** để xóa nét vừa viết sai, hoặc **🗑 Xóa** để viết lại từ đầu.

### 5. Tab `🎙 Luyện nói` (Chấm điểm phát âm AI 5 tiêu chí)
1. Chọn chế độ **Đọc từ vựng** hoặc **Đọc cả câu mẫu** ở thanh trên cùng.
2. Bấm **🔊 Nghe mẫu** để nghe cách phát âm chuẩn trước.
3. Bấm **🎙 Bắt đầu thu**: Ứng dụng sẽ **đếm ngược `3 → 2 → 1`** để bạn chuẩn bị hơi (tránh bị mất âm đầu), khi hiện dòng **🔴 Đang lắng nghe...** thì đọc to, rõ chữ Hán trên thẻ.
4. Đọc xong bấm **⏹ Dừng thu âm**:
   - Bấm **▶ Nghe lại giọng bạn** hoặc **🎧 Nghe đối chiếu A/B** (máy tự phát *Giọng mẫu* rồi phát nối tiếp *Giọng của bạn* để bạn tự nhận ra độ chênh thanh điệu).
   - Khi đang đăng nhập Server `MocNgu.Web` (trên máy tính đã cài `./Install-Pronunciation.ps1`), bản thu được gửi về máy tính chấm và trả về **Tổng điểm /100**, **Âm Pinyin nghe được**, điểm chi tiết 5 tiêu chí (*Thanh mẫu, Vận mẫu, Thanh điệu F0, Độ chính xác âm tiết, Độ tự nhiên*) cùng lời khuyên sửa từng âm tiết.

### 6. Tab `👤 Cá nhân`
- Xem tài khoản đang đăng nhập và chế độ hoạt động (*Online Server* hay *Offline*).
- Đổi địa chỉ IP máy chủ khi bạn chuyển sang mạng Wi-Fi khác và bấm **🔌 Lưu & Kiểm tra kết nối Server**, hoặc đăng xuất để đổi tài khoản.

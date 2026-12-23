# Qz • Chinh Phục Tiếng Trung HSK 1 ~ 6 & Luyện Tập Từ Vựng (WPF C# & SQL Server)

Ứng dụng desktop **Qz** được xây dựng bằng công nghệ **WPF (.NET 9 C#)** kết hợp cơ sở dữ liệu **Microsoft SQL Server Localhost**, áp dụng mô hình chuẩn kiến trúc **MVVM (Model - View - ViewModel)**.

Ứng dụng cung cấp **Trang tổng quan (Dashboard)** lộ trình học tiếng Trung bài bản theo **HSK 1 đến HSK 6**, tích hợp nạp tự động toàn bộ hơn **5,000 từ vựng** từ file Excel `11.LUYỆN GÕ HSK 1~6 new.xlsx` vào cơ sở dữ liệu localhost, đồng thời hỗ trợ luyện thi trắc nghiệm theo đúng giao diện mẫu và chế độ luyện gõ câu ví dụ.

---

## 🌟 Các Tính Năng Nổi Bật

### 1. 🇨🇳 Trang Tổng Quan Lộ Trình Học Tiếng Trung (HSK Dashboard)
- **Hero Banner Truyền Cảm Hứng**: Thống kê nhanh tổng từ vựng (**5,002 từ**), số từ đã thuộc, chuỗi ngày học liên tiếp (**Streak 🔥**).
- **Mục Lục & Lộ Trình HSK 1 ~ 6 Bài Bản**:
  - **HSK 1 (🌱 149 từ)**: Khởi đầu sơ cấp - Chào hỏi, số đếm, gia đình, thời gian...
  - **HSK 2 (🌿 150 từ)**: Giao tiếp thường nhật - Mua sắm, hỏi đường, ăn uống, sở thích...
  - **HSK 3 (🎋 295 từ)**: Tự tin đàm thoại - Công việc, du lịch, cảm xúc, biểu đạt suy nghĩ...
  - **HSK 4 (🌸 600 từ)**: Trung cấp thành thạo - Thảo luận chủ đề xã hội, văn phòng, văn hóa...
  - **HSK 5 (🏯 1,295 từ)**: Đọc hiểu & Luận bàn - Báo chí, thuyết trình, phim ảnh chuyên sâu...
  - **HSK 6 (🐉 2,513 từ)**: Tinh hoa cao cấp - Thành ngữ, văn bản học thuật, giao tiếp như người bản xứ.
- Mỗi cấp độ có **thanh tiến độ học**, số từ đã thuộc và các nút hành động: **🎯 Luyện tập trắc nghiệm**, **⌨ Luyện gõ**, **📖 Xem từ vựng**.

### 2. 🗄 Nạp Dữ Liệu Từ Excel Vào SQL Server Localhost
- **Nguồn dữ liệu**: File `C:\Users\Tuan Dat PC\Downloads\11.LUYỆN GÕ HSK 1~6 new.xlsx`.
- **Cơ sở dữ liệu**: Bảng `ChineseVocabularies` trong CSDL `QuizDb` trên SQL Server localhost (`Server=.`).
- Sử dụng công nghệ **`SqlBulkCopy`** kết hợp **`ExcelDataReader`** cho tốc độ nạp siêu tốc: **5,002 từ vựng nạp xong chỉ trong 1-2 giây**.
- Hỗ trợ nút **"🔄 Đồng bộ lại từ Excel"** trực tiếp trên giao diện để cập nhật lại dữ liệu bất cứ lúc nào.

### 3. 🎯 Luyện Tập Trắc Nghiệm Đợt 20 Câu & Vòng Ôn Tập Câu Sai (Sư Phạm Chuẩn)
- **Quản lý theo đợt 20 câu**: Mỗi lượt làm bài trắc nghiệm gồm chính xác **20 từ vựng**.
- **Vòng hỏi lại câu sai (Review Round)**:
  - Khi người dùng trả lời xong 20 câu ban đầu, nếu có bất kỳ câu nào chọn sai, ứng dụng **sẽ không kết thúc ngay** mà tự động chuyển sang **Vòng ôn tập câu sai**.
  - Người dùng được hỏi lại toàn bộ các câu đã làm sai cho đến khi trả lời đúng để khắc sâu kiến thức.
- **Đánh giá điểm số theo điều kiện 70%**:
  - **Dưới 70% (< 14/20 câu đúng ở lượt đầu)**:
    - Bắt buộc phải thi lại lượt 20 từ này, không cho phép mở 20 từ tiếp theo.
    - Nút hành động chính: `🔄 Bắt buộc thi lại 20 câu này ➔`.
  - **Từ 70% trở lên (≥ 14/20 câu đúng ở lượt đầu)**:
    - Đạt chuẩn! Toàn bộ 20 từ đã hoàn thành được **lưu trực tiếp vào CSDL localhost** (`PracticeCount + 1`, `IsMastered = 1`).
    - Cho người dùng quyền lựa chọn:
      - `🚀 Tiếp tục với 20 từ tiếp theo ➔`: Bắt đầu đợt mới với 20 từ tiếp theo chưa làm từ CSDL!
      - `🏠 Dừng lại & Về trang chính`: Quay về trang tổng quan, tiến độ học được cập nhật ngay lập tức.

### 4. ⌨ Phòng Luyện Gõ HSK (Theo Chuẩn File Excel)
- Bám sát cấu trúc của file Excel luyện gõ:
  - Ô 1: **Luyện gõ từ mới** (Chữ Hán hoặc Pinyin) ➔ Tự động kiểm tra đúng/sai tức thì (Tick xanh ✓).
  - Ô 2: **Luyện gõ cả câu ví dụ** ➔ Đánh giá độ chính xác khi gõ câu.
- Nút **"💡 Gợi ý / Tự điền"** và tự động ghi nhận số lần luyện tập vào cơ sở dữ liệu.

### 5. 📚 Sổ Tay Từ Vựng & Tra Cứu HSK
- Tra cứu danh sách từ vựng theo từng cấp độ HSK 1 đến 6 hoặc toàn bộ.
- Tìm kiếm tức thì theo chữ Hán, Pinyin hoặc nghĩa tiếng Việt.
- Nút **"✓ Đánh dấu đã thuộc"** cập nhật trực tiếp vào SQL Server để theo dõi tiến độ thực tế.

### 6. Luyện nói tiếng Trung với FunASR

- Bản PC dùng giọng nữ Phổ thông **Microsoft Yaoyao** của Windows để phát mẫu ngoại tuyến. Chọn **Đọc bình thường** để nghe tốc độ gốc hoặc **Đọc chậm** để nghe ở mức 0,7×. Trên máy chưa có Yaoyao, cài tính năng chuyển văn bản thành giọng nói tiếng Trung giản thể trong cài đặt ngôn ngữ của Windows, rồi mở lại ứng dụng.
- Mở **Luyện nói AI**, bấm **Thu âm**, đọc từ hoặc câu tiếng Trung, rồi bấm **Dừng thu âm**. Kết quả xuất hiện trong ô **Văn bản nhận dạng** và có thể sao chép. Nút **Nghe lại giọng của bạn** phát lại bản thu gần nhất.
- Ứng dụng tải mô hình FunASR Paraformer bản ONNX INT8 khoảng 243 MB khi xử lý bản thu có âm thanh đầu tiên. Mô hình được lưu ở `%LOCALAPPDATA%\QuizApp\FunASR\paraformer-zh-2023-09-14`. Các lần nhận dạng sau chạy trên CPU bằng sherpa-onnx ngay trên máy. [Mô hình Paraformer](https://k2-fsa.github.io/sherpa/onnx/pretrained_models/offline-paraformer/paraformer-models.html)
- Chọn **Đọc từ** hoặc **Đọc cả câu**. Ứng dụng thu từ microphone mặc định của Windows qua WASAPI và ưu tiên chế độ xử lý giọng nói nếu thiết bị hỗ trợ. Bộ lọc giảm tiếng ù và tiếng nền đều, rồi cắt khoảng chờ ở hai đầu. Nếu bản thu có đỉnh tín hiệu bị cắt hoặc [Silero VAD v6.3](https://github.com/snakers4/silero-vad/releases/tag/v6.3) chưa phát hiện giọng nói, ứng dụng báo thu lại trước khi nhận dạng. Nút **Nghe lại giọng của bạn** phát bản đã lọc và cân âm lượng. Nếu chưa tạo được bản lọc, ứng dụng hiện nút **Nghe bản thu gốc**. Mỗi bản thu dài tối đa 30 giây.
- Ứng dụng dùng thêm [Zipformer tiếng Trung](https://huggingface.co/csukuangfj/sherpa-onnx-zipformer-ctc-small-zh-int8-2025-07-16) khoảng 63 MB cho bài đọc từ ngắn hoặc khi FunASR cho kết quả khác nhau giữa bản gốc và bản lọc. Mục **Văn bản nhận dạng** ưu tiên phương án khớp với âm, thanh điệu và các mô hình, đồng thời báo khi chữ nhận dạng còn chưa chắc. Dòng **Âm nghe được** hiển thị Pinyin do mô hình âm vị nhận ra từ bản thu, kể cả khi âm đó khác mẫu trên thẻ.
- Bộ chấm dùng [Mandarin IPA ASR](https://github.com/chenhongwen2005/mandarin-ipa-asr) và đo F0 bằng [Praat qua Parselmouth](https://parselmouth.readthedocs.io/). Mô hình IPA có giấy phép **CC BY-NC-SA 4.0** và được dùng trong Qz để học tập phi thương mại. Bản thu được xử lý trên máy.
- Trên máy mới, cài Python 3.12 x64 rồi chạy `./scripts/Install-Pronunciation.ps1` từ thư mục gốc dự án. Script cài môi trường riêng và tải khoảng 940 MB trọng số IPA vào `%LOCALAPPDATA%\QuizApp\Pronunciation`. Chạy lại script khi cập nhật từ bộ chấm cũ để cài thư viện đo F0. Bản desktop bắt đầu nạp mô hình IPA ở nền khi mở Luyện nói AI. Nếu bản thu xong trước khi bộ chấm sẵn sàng, ứng dụng hiển thị trạng thái đang chuẩn bị. Các mô hình nhận dạng chữ được nạp khi cần xử lý bản thu.

| Tiêu chí | Điểm tối đa | Quy tắc |
| --- | ---: | --- |
| Thanh mẫu (声母) | 20 | So phụ âm đầu của từng âm tiết đã đối chiếu với Pinyin mẫu. |
| Vận mẫu (韵母) | 20 | So nguyên âm, âm đệm và âm cuối của từng âm tiết. |
| Thanh điệu (声调) | 25 | Kết hợp đường cao độ F0 với thanh do mô hình IPA nhận dạng. Khi hai nguồn cho kết quả mâu thuẫn, ứng dụng báo chưa chắc và để trống điểm thanh đó. Xét một số biến điệu phổ biến của thanh 3, 一 và 不. Thanh nhẹ dùng thêm thời lượng phát âm tương đối. |
| Độ chính xác âm tiết (音节准确度) | 25 | Đối chiếu đúng thứ tự và trừ điểm âm tiết sai, thiếu hoặc đọc thêm. |
| Độ tự nhiên (自然度) | 10 | Ước tính nhịp đọc qua thời lượng âm tiết và khoảng ngắt, có tính đến dấu câu. |

Ở chế độ **đọc từ trên desktop**, ứng dụng bỏ tiêu chí nhịp đọc với từ một âm tiết. Thanh mẫu chỉ tính trên các âm có phụ âm đầu. Điểm được quy đổi về thang 10 theo tổng trọng số áp dụng. Sai thanh đã xác nhận làm mất điểm chính xác của âm đó và giới hạn điểm từ ở 6,9/10. Một số cặp dễ nhầm như zh/z, b/p và an/ang được nửa điểm thành phần khi nhận ra rõ, nhưng vẫn được đánh dấu cần luyện.

- Với nhiều cách đọc phân cách bằng dấu /, ứng dụng so từng cách với âm nhận dạng. Mô hình hiện thiếu âm vị riêng cho diū, shéi và gǹ. Ứng dụng tạo được mẫu đối chiếu nhưng chỉ chấm phần có bằng chứng cho các cách đọc này.
- Với đuôi -r viết liền, ứng dụng xem sự thay đổi của hai tần số cộng hưởng F2 và F3 ở cuối nguyên âm. Nhận xét này mang tính tham khảo và tách khỏi điểm âm chính. Chữ 儿 đọc riêng như trong 女儿 vẫn được tính như một âm tiết.
- Nút nghe từ trên PC dùng cách đọc đầu tiên ghi trên thẻ. Khi chữ Hán và Pinyin khớp một trong [29 bản thu Shtooka](shared/hsk30/ReferenceAudio/NOTICE.md), ứng dụng phát bản thu ở tốc độ đã chọn. Nếu không có bản thu, ứng dụng gửi âm tiết kèm số thanh cho giọng Windows, [Azure](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-ssml-phonetic-sets#zh-cn) hoặc [Google Cloud](https://docs.cloud.google.com/text-to-speech/docs/phonemes). Bộ nhớ đệm phân biệt chữ, cách đọc, giọng và tốc độ. Các câu mẫu vẫn dùng ngữ cảnh cả câu.
- Ứng dụng áp dụng biến điệu ở chuỗi thanh 3, 一 và 不. Đuôi -r được xấp xỉ bằng er thanh nhẹ khi không có bản thu. Với Pinyin không thể chuyển sang âm vị như 嗯 (gǹ) ở HSK 4, ứng dụng không đoán cách đọc.

Ở chế độ đọc câu trên desktop, bộ chấm tìm ranh giới các âm tiết cùng lúc, dựa vào thời gian nhận dạng, khoảng ngắt và thay đổi cao độ. Khi đọc liền, một số thanh lên hoặc xuống nhẹ có thể được công nhận nếu mô hình đủ chắc và đường cao độ có hướng rõ. Các chữ đồng âm có thể cho cùng điểm phát âm.

- Bộ chấm xét chuỗi thanh 3, dấu ngắt, số thứ tự với 第, cách đọc 一 trước 个 và các cấu trúc lặp như 看一看, 好不好. Với các âm yếu như 的, 了, 着, ứng dụng có thể kiểm tra lại ở tốc độ khác nếu nhận dạng chữ và tín hiệu gốc cùng hỗ trợ cách đọc đó. Cao độ vẫn lấy từ bản thu ban đầu.
- Phản hồi ngữ điệu cho biết hướng giọng, độ thay đổi cao độ và âm nổi bật khi đủ dữ liệu. Dấu câu giúp chọn lời hướng dẫn. Câu hỏi có thể kết thúc bằng giọng đi xuống. Ứng dụng chưa có mẫu trọng âm chuẩn cho từng câu. Khi đo được ít nhất bốn âm và bao phủ ít nhất 75% số âm, giọng rất đều cả về cao độ lẫn âm lượng có thể bị trừ tối đa 2 trong 10 điểm tự nhiên. Chuỗi toàn thanh 1 được miễn phần trừ này.
- Trong bài học, lỗi sai thanh, sai âm, thiếu hoặc thừa âm đã xác định được sẽ vào lịch ôn ngay cả khi có âm khác chưa rõ. Khi mở lại bài, người học có thể xem lỗi đã lưu. Lượt chỉ có âm chưa rõ và âm đúng giữ nguyên kết quả trước. Đọc đúng toàn bộ sẽ xóa danh sách lỗi của mục đó.
- Khi một âm yếu xuất hiện sau đoạn có tiếng nói, ứng dụng có thể kiểm tra lại ở hai tốc độ. Nếu cả hai lần đều không còn âm đó nhưng các bản nhận dạng chữ chưa thống nhất, chỉ giới hạn dưới của khoảng điểm tính khả năng đọc thừa. Bài học không ghi lỗi cho âm còn nghi ngờ này.

- **Tổng điểm** cộng năm tiêu chí khi đủ dữ liệu. Với câu, âm đọc thêm được trừ một lần sau khi cộng. Mức trừ trên thang 100 là số lớn hơn giữa `12 + 4 × (số âm thêm − 1)` và `90 × số âm thêm / (số âm mẫu + số âm thêm)` làm tròn, tối đa 90. Không trừ khi không có âm thêm. Điểm thấp nhất là 0.
- **Khoảng điểm** cho biết hai giới hạn khi các phần chưa xác định lần lượt nhận 0 hoặc đủ điểm. Âm xác nhận đọc thiếu luôn nhận 0. Bộ chấm cần xác định được ít nhất hai phần ba số âm tiết, có số đo cao độ và chấm được nhịp để đưa ra khoảng này.
- **Điểm ước tính** là trung điểm làm tròn của khoảng trên khi khoảng rộng tối đa 20/100 và ít nhất một phần ba số mục thanh điệu đã có kết quả. Điểm này không tự động làm bài học được đánh dấu đạt. Khi thiếu thêm dữ liệu, ứng dụng chỉ hiện các phần có thể chấm.

---

## 🏗 Cấu Trúc Dự Án (Kiến Trúc Monorepo)

```text
e:/qz/
├── MocNgu.slnx                      # Solution tổng quản lý toàn bộ 6 project .NET
├── README.md                        # Tài liệu tổng quan dự án
├── docs/                            # Tài liệu kiến trúc (PROJECT_CONTEXT.md, SYNC_GUIDE.md...)
├── database/                        # Kịch bản SQL Server (01_schema_core.sql, 02_unified_auth...)
├── shared/                          # Tài nguyên phi-mã-nguồn dùng chung đa nền tảng
│   ├── hsk30/                       # Từ vựng, bảng nghĩa tiếng Việt HSK 3.0 & ReferenceAudio
│   └── pronunciation/               # Engine Python chấm phát âm (assess.py, acoustics.py...)
├── scripts/                         # Kịch bản cài đặt & khởi chạy nhanh
│   ├── Install-Pronunciation.ps1    # Cài đặt môi trường Python 3.12 & mô hình Mandarin IPA
│   ├── Start-Desktop.ps1            # Mở Ollama (nếu có) & khởi chạy ứng dụng Desktop
│   ├── Start-Web.ps1                # Khởi chạy Web MVC & Unified Mobile REST API
│   └── Start-Mobile.ps1             # Tự mở Backend API & hiện mã QR Expo Mobile
├── src/
│   ├── MocNgu.Core/                 # Thư viện lõi .NET 9 (Models, Chat AI, FunASR, Pronunciation, Dictionary)
│   ├── MocNgu.Desktop/              # Ứng dụng Windows WPF (.NET 9 MVVM)
│   │   ├── Assets/                  # Hình ảnh & phông chữ giao diện Desktop
│   │   ├── Controls/                # Các UserControl tái sử dụng
│   │   ├── Converters/              # ValueConverters cho XAML
│   │   ├── Models/                  # UI Models đặc thù của WPF
│   │   ├── Services/                # Chia theo nhóm: Arena/, Audio/, Database/, Study/
│   │   ├── Styles/                  # Bảng màu & ResourceDictionary giao diện
│   │   ├── ViewModels/              # Chia theo nhóm: Core/, Auth/, Dashboard/, Study/, Practice/, Arena/
│   │   └── Views/                   # Chia theo nhóm: Auth/, Dashboard/, Study/, Practice/, Arena/
│   ├── MocNgu.Web/                  # Ứng dụng ASP.NET Core MVC & Mobile REST API
│   │   ├── Api/                     # Các module endpoint /api/mobile/*
│   │   ├── Controllers/             # MVC Controllers
│   │   ├── Models/                  # DTOs & Request contracts
│   │   ├── Services/                # StudyStore (partial modules), DemoStudyStore, LessonBuilder
│   │   ├── Views/                   # Razor Views (.cshtml)
│   │   └── wwwroot/                 # Tài nguyên JS/CSS phía trình duyệt
│   └── MocNgu.Mobile/               # Ứng dụng di động React Native (Expo + TypeScript)
│       └── src/                     # Chia theo navigation/, screens/, features/*, services/*, components/
├── game/                            # Bản build Unity PetBattle & Tools runtime/patch
└── tests/
    └── MocNgu.DesktopChecks/        # Bộ kiểm thử tự động cho Desktop & dịch vụ phát âm
```

---

## 🚀 Hướng Dẫn Chạy Hệ Thống

Tại thư mục gốc `E:\qz`, mở PowerShell:

### 1. Chạy ứng dụng Desktop (WPF)
```powershell
.\scripts\Start-Desktop.ps1
```
*(Hoặc chạy trực tiếp `dotnet run --project .\src\MocNgu.Desktop\MocNgu.Desktop.csproj`)*

### 2. Chạy Web MVC & Mobile API Server
```powershell
.\scripts\Start-Web.ps1              # Kết nối SQL Server QuizDb
.\scripts\Start-Web.ps1 -DemoData    # Hoặc chạy nhanh bằng dữ liệu Demo trong RAM
```

### 3. Chạy ứng dụng Mobile (Expo Android / iOS / Web)
```powershell
.\scripts\Start-Mobile.ps1
```

### Desktop trên máy Windows mới

1. Cài .NET Desktop Runtime 9 x64 và SQL Server Express. Mặc định Mộc Ngữ kết nối `.\SQLEXPRESS` bằng tài khoản Windows.
2. Giải nén thư mục xuất bản rồi mở `QuizApp.exe`. Mộc Ngữ tạo cơ sở dữ liệu khi đăng ký hoặc đăng nhập nếu tài khoản Windows có quyền. Có thể chạy các file trong `database/` (`01_schema_core.sql`, `02_unified_auth_and_hsk_enrichment.sql`) bằng tài khoản quản trị SQL để chuẩn bị trước.
3. Đăng ký và mở **Bài học → HSK 1 → Gia đình và cách xưng hô**. Hai bài đầu có câu mẫu và nút **Nghe người bản xứ** trên các từ có bản thu đi kèm. [Nguồn của bản thu](shared/hsk30/ReferenceAudio/NOTICE.md)
4. Để chấm bản thu micro, cài Python 3.12 x64 và chạy `.\scripts\Install-Pronunciation.ps1` (hoặc `Install-Pronunciation.ps1` trong thư mục xuất bản). Có thể chọn **Luyện nói sau** trong khi chuẩn bị mô hình.

Tiến độ từ vựng, luyện gõ và lịch sử bài kiểm tra mới được lưu theo tài khoản. Các bản ghi dùng chung từ phiên bản cũ vẫn nằm trong cơ sở dữ liệu để tra cứu.

### Trợ lý AI Mộc Ngữ

Mở **Trợ lý AI** từ Tổng quan hoặc thanh bên. Ứng dụng gửi câu hỏi và ngữ cảnh gần nhất đến Ollama trên máy qua `127.0.0.1:11434`. Lịch sử chat nằm trong phiên đăng nhập. Bạn có thể xóa đoạn chat ngay trên màn hình.

Nếu đã chuẩn bị Ollama portable trong `artifacts/chat-runtime`, chạy `.\scripts\Start-Desktop.ps1` để mở Ollama cùng ứng dụng. Trên máy khác, [cài Ollama cho Windows](https://docs.ollama.com/windows), mở Ollama và tải mô hình bằng PowerShell:

```powershell
ollama pull qwen2.5:1.5b
dotnet run --project .\src\MocNgu.Desktop\MocNgu.Desktop.csproj
```

### Kiểm thử chấm phát âm

Để đo chất lượng bộ lọc mic trên PC, dùng các cặp WAV cùng độ dài và tần số lấy mẫu. Trong tệp JSON, mỗi mục có `id` trùng tên tệp bỏ đuôi WAV và `hanzi` là câu chuẩn. Bản có nhiễu dùng hậu tố như `-snr10`. Bộ mẫu AISHELL kiểm thử nằm ngoài Git. Ví dụ chạy bằng PowerShell 7 khi đã cài bộ chấm và có bộ mẫu trên máy

```powershell
$python = Join-Path $env:LOCALAPPDATA 'QuizApp/Pronunciation/venv/Scripts/python.exe'
$cases = '.\artifacts\PronunciationFixtures\aishell-cases-with-noise.json'
$output = '.\artifacts\AudioFilter\current'
& $python -B .\shared\pronunciation\benchmark_filter.py $cases $output
dotnet run --project .\tests\MocNgu.DesktopChecks\MocNgu.DesktopChecks.csproj -- --filter-transcripts $cases $output
```

Trong `quality.csv`, chỉ số SI-SDR cao hơn nghĩa là tín hiệu sau khi cân mức âm lượng gần với bản gốc hơn. Cột `full` đo toàn dải, `voice` đo dải 80–7.600 Hz với tệp 16 kHz. Kiểm tra thêm `retained_percent` để biết đoạn còn lại sau khi cắt giữ được bao nhiêu năng lượng giọng nói. Lệnh thứ hai in tên tệp, câu chuẩn, kết quả FunASR của bản đầu vào và của bản đã lọc. Các tệp `-replay.wav` là bản nghe lại.

Để kiểm tra riêng chức năng nghe mẫu, chạy `dotnet run --project .\tests\MocNgu.DesktopChecks\MocNgu.DesktopChecks.csproj -- --card-audio`. Lệnh kiểm tra cách tách Pinyin, bản thu, biến điệu, định dạng gửi đến giọng đọc và cách phân biệt tệp đệm.

Trên máy có Yaoyao và bộ chấm đã cài, dùng PowerShell 7 chạy `.\shared\pronunciation\Test-CardAudio.ps1` để kiểm tra HSK 3.0 cấp 1–6. Thêm `-Database` để đọc cả từ HSK cũ và HSK 3.0 trong QuizDb. Truy vấn chỉ đọc cấp, số thứ tự, chữ và Pinyin. Mỗi cách đọc trên thẻ được kiểm tra riêng. Mẫu trùng được dùng lại. Kết quả nằm trong `artifacts/CardAudioAudit`. Mở `report.html` cạnh các tệp WAV để tìm từ, lọc cảnh báo và nghe lại. Hai bảng `report.tsv` và `review.tsv` chứa toàn bộ dữ liệu và các hàng cần xem lại.

Mô hình IPA so sánh thanh mẫu, vận mẫu và thanh điệu với Pinyin sau biến điệu. Khi số âm tiết không khớp hoặc độ tin cậy thấp hơn 0,80, báo cáo tách riêng trường hợp này. Cảnh báo thanh mẫu được thử lại ở tốc độ 0,7×. Nếu cùng âm đầu bị nhận lệch tại cùng vị trí hai lần, bộ kiểm tra chạy thêm quy trình nhận dạng chữ và chấm âm. Nhóm **Ưu tiên nghe lại** gồm những trường hợp vẫn bị báo lệch sau bước này. Cần nghe đối chiếu trước khi kết luận hay sửa thẻ. Khi thay mô hình IPA, chọn thư mục mới qua `-OutputDirectory` để tính lại kết quả.

Trên máy đã cài Yaoyao và bộ nhận dạng, chạy `dotnet run --project .\tests\MocNgu.DesktopChecks\MocNgu.DesktopChecks.csproj -- --words` để kiểm tra tách mẫu và chấm từ qua các dịch vụ desktop.

Mở `shared/pronunciation/evaluation-cases.json` để xem chữ và Pinyin trên thẻ, nội dung cần đọc, cùng lỗi hoặc trạng thái mong đợi. Thu mỗi trường hợp vào file WAV mang tên `<id>.wav` trong một thư mục riêng. Với các mẫu đọc đúng lặp lại, hãy thu thành các lượt riêng để so độ ổn định. Mẫu `quiet` cần tín hiệu WAV rất nhỏ (đỉnh từ 0,0001 đến dưới 0,001 so với mức tối đa). Dùng hai hoặc nhiều người đọc nếu có thể và giữ bản thu kiểm thử ngoài Git.

Chạy bằng PowerShell 7 sau khi cài bộ chấm:

```powershell
.\shared\pronunciation\Test-Pronunciation.ps1 -AudioDirectory .\du-lieu-kiem-thu
```

Bảng kết quả hiển thị riêng điểm tổng, ước tính, khoảng điểm và mức trừ khi đọc thêm. Dùng `-RequireAll` để yêu cầu đủ WAV, hoặc `-Cases` để chọn danh sách riêng. Đặt `sentence_mode` thành `true` cho từng câu hoặc thêm `-SentenceMode` để chấm cả bộ theo chế độ câu. Script gọi bộ lọc và bộ chấm Python. Có thể thêm trường `transcripts` để chạy lại với các phương án nhận dạng đã lưu.

Để chạy cả nhận dạng chữ và chấm câu như trên desktop, đặt danh sách JSON chỉ gồm câu cạnh các WAV tương ứng rồi chạy lệnh sau. Trường `expected` hỗ trợ `correct`, `missing` (kèm vị trí `syllable` tính từ 1), `extra`, `observe` và `speech_detected`. Hai loại cuối kiểm tra có kết quả hợp lệ, chưa đánh giá độ chính xác so với giáo viên.

```powershell
dotnet run --project .\tests\MocNgu.DesktopChecks\MocNgu.DesktopChecks.csproj -- --sentences .\du-lieu-kiem-thu\cau.json
```

Trên Windows có giọng Microsoft Yaoyao, chạy `.\shared\pronunciation\Test-SentenceSpeed.ps1` bằng PowerShell 7 để tạo 9 câu ở 3 tốc độ rồi kiểm tra qua các dịch vụ desktop. Script in đường dẫn thư mục tạm chứa WAV và JSON. Có thể chọn giọng khác với `-Voice`. Mỗi nhóm phải có phản hồi ngữ điệu, chấm được ít nhất một thanh ở mỗi tốc độ và chênh tối đa một âm được chấm giữa các tốc độ. Ba câu kiểm tra trợ từ còn yêu cầu nhận đúng 的, 了 hoặc 着 ở vị trí tương ứng. Đây là kiểm thử độ ổn định với giọng tổng hợp.

Chạy kiểm thử nhanh cho nhiễu ngắt quãng, vỡ tiếng và trường hợp mô hình mâu thuẫn với đường cao độ:

```powershell
& (Join-Path $env:LOCALAPPDATA 'QuizApp/Pronunciation/venv/Scripts/python.exe') -B .\shared\pronunciation\test_pronunciation.py
```

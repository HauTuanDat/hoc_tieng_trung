# Bối cảnh dự án Mộc Ngữ (Monorepo)

Tài liệu này giúp nhà phát triển và AI nắm nhanh kiến trúc Monorepo của **Mộc Ngữ**, công nghệ sử dụng và nơi bắt đầu đọc mã.

## Hệ sinh thái ứng dụng hiện tại

**Mộc Ngữ** là hệ thống học tiếng Trung bằng tiếng Việt đa nền tảng (**Desktop Windows**, **Web MVC**, **Mobile iOS/Android**), tổ chức xoay quanh giáo trình HSK 1–6 và HSK 3.0:

- **Học và tra cứu từ vựng:** Chữ Hán, Pinyin, nghĩa tiếng Việt, câu ví dụ, từ điển tích hợp và sổ tay ôn tập theo tài khoản.
- **Luyện tập đa kỹ năng:** Trắc nghiệm phản xạ theo đợt, vòng ôn câu sai, luyện nghe hội thoại, luyện gõ, viết chữ Hán trên ô Điền Tự Cách (田字格) và sắp xếp câu.
- **Luyện nói AI 5 tiêu chí:** Nghe mẫu chuẩn, thu âm qua micro, khử nhiễu/tiếng ù và chấm điểm **Thanh mẫu (20) · Vận mẫu (20) · Thanh điệu F0 (25) · Độ chính xác âm tiết (25) · Độ tự nhiên (10)**.
- **Trợ lý AI & Đấu trường Pet Battle:** Hỏi đáp ngữ pháp/từ vựng cùng Ollama (`qwen2.5:1.5b`) và thi đấu xếp hạng phản xạ từ vựng.

## Kiến trúc Monorepo

| Thư mục / Tệp | Công nghệ | Vai trò |
| --- | --- | --- |
| `MocNgu.slnx` | .NET 9 Solution | Solution tổng quản lý toàn bộ 6 project `.NET` |
| `src/MocNgu.Core/` | C#, .NET 9 Class Library | Models dùng chung, dịch vụ Trợ lý AI (`ChatService`), FunASR (`sherpa-onnx`), chấm phát âm (`LocalPronunciationService`), xử lý tín hiệu micro và từ điển |
| `src/MocNgu.Desktop/` | C#, .NET 9 WPF/XAML, MVVM | Ứng dụng Desktop Windows (`Controls/`, `Converters/`, `Views/`, `ViewModels/`, `Services/` chia theo nhóm tính năng) |
| `src/MocNgu.Web/` | ASP.NET Core MVC & Minimal API | Ứng dụng Web học trực tuyến kiêm Unified Backend REST API (`/api/mobile/*`) cho ứng dụng di động |
| `src/MocNgu.Mobile/` | React Native, Expo, TypeScript | Ứng dụng di động Android/iOS/Web (`navigation/`, `screens/`, `features/`, `services/`) hỗ trợ cả Online lẫn Offline Sync |
| `shared/hsk30/` | JSON, TSV, WAV | Dữ liệu từ vựng, bảng nghĩa tiếng Việt HSK 3.0 và bản thu âm mẫu người bản xứ dùng chung cho Desktop & Web |
| `shared/pronunciation/` | Python 3.12, Mandarin IPA, Praat/Parselmouth | Bộ lọc âm thanh và chấm điểm phát âm tiếng Trung theo âm vị & đường cao độ F0 |
| `database/` | T-SQL (SQL Server) | Kịch bản khởi tạo `01_schema_core.sql` và đồng bộ đa nền tảng `02_unified_auth_and_hsk_enrichment.sql` |
| `game/` | Unity Runtime & C# Patch Tools | Bản build `PetBattle` và mã điều khiển runtime (`PetBattleRuntime`, `PetBattlePatch`) |
| `tests/MocNgu.DesktopChecks/` | C#, .NET 9 Runner | Bộ kiểm thử đồng bộ tài khoản, âm thanh thẻ từ, tách bài học và tốc độ chấm câu |
| `scripts/` | PowerShell | Kịch bản cài đặt Python AI (`Install-Pronunciation.ps1`) và khởi chạy nhanh (`Start-Desktop.ps1`, `Start-Web.ps1`, `Start-Mobile.ps1`) |

## Bắt đầu đọc mã

| Muốn làm việc với | Đọc trước |
| --- | --- |
| Mô hình dữ liệu & AI lõi | `src/MocNgu.Core/Models/`, `src/MocNgu.Core/Services/` |
| Điều hướng & giao diện Desktop | `src/MocNgu.Desktop/ViewModels/Core/MainViewModel.cs`, `src/MocNgu.Desktop/Views/`, `src/MocNgu.Desktop/Controls/` |
| Từ vựng, bài học HSK 3.0 & tiến độ Desktop | `src/MocNgu.Desktop/Services/Study/HskService.cs`, `Hsk30Lessons.cs` |
| Web MVC & Unified Mobile REST API | `src/MocNgu.Web/Program.cs`, `src/MocNgu.Web/Api/`, `src/MocNgu.Web/Services/` |
| Giao diện & luồng Mobile (Expo) | `src/MocNgu.Mobile/App.tsx`, `src/MocNgu.Mobile/src/features/`, `src/MocNgu.Mobile/src/services/` |
| Bộ chấm phát âm Python | `shared/pronunciation/assess.py`, `acoustics.py`, `recording.py` |
| Cơ sở dữ liệu SQL Server | `database/01_schema_core.sql`, `database/02_unified_auth_and_hsk_enrichment.sql` |

## Chạy nhanh dự án

Từ thư mục gốc `e:\qz`:

- **Build toàn bộ hệ thống .NET:** `dotnet build .\MocNgu.slnx`
- **Chạy Desktop (kèm Ollama nếu có):** `.\scripts\Start-Desktop.ps1`
- **Chạy Web & Mobile API Server:** `.\scripts\Start-Web.ps1` (thêm `-DemoData` nếu chạy không cần SQL Server)
- **Chạy Mobile (tự bật API + QR Expo):** `.\scripts\Start-Mobile.ps1`
- **Cài môi trường Python chấm phát âm:** `.\scripts\Install-Pronunciation.ps1`

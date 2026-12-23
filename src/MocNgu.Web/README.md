# Mộc Ngữ Web & Unified Mobile API

Ứng dụng ASP.NET Core MVC kết hợp REST API hợp nhất (`/api/mobile/*`) phục vụ cả trình duyệt Web lẫn ứng dụng di động `MocNgu.Mobile`.

## Cấu trúc thư mục `src/MocNgu.Web`

```text
src/MocNgu.Web/
├── Program.cs                  # Khởi tạo DI, Auth Cookie, Rate Limiting & Middleware
├── Api/                        # Các nhóm endpoint REST API cho Mobile (/api/mobile/*)
│   ├── MobileApiEndpoints.cs
│   ├── MobileAuthHelper.cs
│   ├── MobileAuthAndProfileEndpoints.cs
│   ├── MobileStudyAndChatEndpoints.cs
│   ├── MobileArenaEndpoints.cs
│   ├── MobilePronunciationEndpoints.cs
│   └── MobilePronunciationAudioHelper.cs
├── Controllers/                # MVC Controllers cho giao diện Web
├── Models/                     # DTOs, Request contracts & Domain records của Web/API
├── Services/                   # Nghiệp vụ lưu trữ SQL (StudyStore.*), DemoStore, LessonBuilder
├── Views/                      # Giao diện Razor Views (.cshtml)
└── wwwroot/                    # Tài nguyên tĩnh JS/CSS cho thu âm, tập viết, ghép câu
```

## Chạy thử nhanh (Chế độ Demo RAM không cần SQL Server)

Từ thư mục gốc `e:\qz`, chạy trong PowerShell:

```powershell
.\scripts\Start-Web.ps1 -DemoData
```

Mở `http://localhost:5080`, tạo tài khoản và chọn HSK 1 để trải nghiệm học từ vựng, luyện nghe, tập viết tay, sắp xếp câu và luyện nói.

## Dùng dữ liệu SQL Server (`QuizDb`)

1. Mở **SSMS**, chạy lần lượt `database/01_schema_core.sql` và `database/02_unified_auth_and_hsk_enrichment.sql`.
2. Kiểm tra chuỗi kết nối `ConnectionStrings:QuizDb` trong `src/MocNgu.Web/appsettings.json` (mặc định `.\SQLEXPRESS` với Windows Authentication).
3. Từ thư mục gốc `e:\qz`, chạy:

```powershell
.\scripts\Start-Web.ps1
```

## Chấm phát âm AI trên máy chủ Web

Cài Python 3.12 x64 trên máy Windows chạy server, sau đó chạy một lần:

```powershell
.\scripts\Install-Pronunciation.ps1
```

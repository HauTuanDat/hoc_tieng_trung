# Cơ Sở Dữ Liệu Mộc Ngữ (`QuizDb`)

Thư mục này chứa toàn bộ kịch bản khởi tạo và đồng bộ schema SQL Server dùng chung cho **Desktop**, **Web** và **Mobile API**.

## Thứ tự chạy trên SQL Server (SSMS / `sqlcmd`)

1. **`01_schema_core.sql`**
   - Tạo database `QuizDb` (collation `Vietnamese_CI_AS`) nếu chưa tồn tại.
   - Khởi tạo các bảng nền tảng (`ChineseVocabularies`, `Questions`, `QuizResults`...).
2. **`02_unified_auth_and_hsk_enrichment.sql`**
   - Tạo và đồng bộ các bảng tài khoản & tiến độ đa nền tảng (`Users`, `UserWordProgress`, `UserStudyEvents`, `SpeakingWordProgress`, `UserDocuments`...).
   - Bổ sung câu ví dụ chuẩn hóa tiếng Việt cho từ vựng HSK 3.0.
3. **`04_mobile_exam_results.sql`** tạo bảng `dbo.MobileExamResults` trong `QuizDb` sau khi có `dbo.Users`. Chạy trước khi triển khai API đồng bộ kết quả đề thi. Dữ liệu có thể chứa bài viết của người học. Xóa tài khoản sẽ xóa các kết quả đi kèm.

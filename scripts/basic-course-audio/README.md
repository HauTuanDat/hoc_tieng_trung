# Tạo mẫu phát âm cho Học cơ bản

Từ thư mục gốc, chạy `node scripts/basic-course-audio/generate.cjs` trên Windows có .NET 9 SDK và hai giọng tiếng Trung Yaoyao, Kangkang. Script đọc từ và hội thoại trực tiếp từ giáo trình, xuất hai bản MP3 tốc độ gốc và cập nhật danh mục audio của Expo. Ứng dụng điều chỉnh tốc độ khi phát để dùng chung một bản cho bốn tốc độ.

Để tạo đúng giọng Azure Xiaoxiao Neural và Yunxi Neural, chạy cùng lệnh với `--azure` trong môi trường build có `SPEECH_KEY` và `SPEECH_REGION`. Khóa dùng riêng khi tạo tệp. Bản chạy trên điện thoại chỉ nhận MP3 và danh mục, vì vậy việc lặp âm thanh cũng hoạt động ngoại tuyến.

Script ghi âm toàn bộ danh mục vào thư mục tạm trước khi cập nhật tài nguyên ứng dụng. Chạy lại sau khi sửa từ vựng hoặc hội thoại.

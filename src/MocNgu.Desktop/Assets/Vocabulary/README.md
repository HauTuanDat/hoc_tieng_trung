# Hình từ vựng HSK

Sáu thư mục HSK1–HSK6 chứa PNG theo danh sách HSK 2.0, tạo từ dữ liệu [marpalo/hsk-vocabulary-dataset](https://github.com/marpalo/hsk-vocabulary-dataset) (CC BY 4.0). Thẻ giữ chữ Hán, Pinyin và nghĩa tiếng Anh của nguồn. Ứng dụng hiển thị nghĩa tiếng Việt từ QuizDb ở cột bên phải.

Danh mục catalog.json đối chiếu cấp độ, từ và tên file. Mỗi tên file là SHA-256 của chữ Hán đã chuẩn hóa NFC. Trường type bằng icon nếu ảnh có thêm biểu tượng gợi nghĩa hoặc typography nếu ảnh dùng chữ và nghĩa.

Ảnh da-large.png là hình minh họa riêng của Mộc Ngữ.

## Ảnh minh họa nghĩa

Ứng dụng desktop tra ảnh trong `illustrations.json`. Mỗi mục ghi cấp HSK, chữ Hán,
các cách ghi nghĩa tiếng Việt, đường dẫn ảnh, mô tả và nguồn. Chỉ bật
`DefaultForWord` khi ảnh có thể dùng cho mục từ đó dù cách ghi nghĩa thay đổi.
Với từ đa nghĩa, thêm một mục riêng cho mỗi nghĩa được minh họa và đặt
`DefaultForWord` thành `false`.

Ảnh được lưu dưới `HSK{n}/illustrations/` và nhúng vào ứng dụng. Quy trình bổ sung
mỗi lô gồm đối chiếu danh sách từ và nghĩa trong QuizDb, tạo hoặc chọn ảnh có
nguồn rõ ràng, kiểm tra trực quan, lưu JPG và thêm mục vào danh mục. Kiểm tra
ảnh trên thẻ từ sau khi build. Thẻ chữ và biểu tượng trong `catalog.json` là
tài nguyên cũ. Tiến độ tranh minh họa được tính theo các mục có ảnh riêng trong
`illustrations.json`.

Các ảnh theo ngữ cảnh của HSK 1 kết hợp bố cục và sơ đồ của Mộc Ngữ với
biểu tượng 3D từ Microsoft Fluent Emoji. Bộ biểu tượng được
lấy tại bản sửa đổi `1ffb34c752ecf5d402f04cfb4b392c77f57c54bc` và sử dụng
theo giấy phép MIT. [Mã nguồn Fluent Emoji](https://github.com/microsoft/fluentui-emoji/tree/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc)
· [Giấy phép MIT](HSK1/illustrations/FLUENT-EMOJI-LICENSE.txt)

Màn hình học đặt ảnh trong một khung thống nhất và hiển thị
`ExampleHanzi` cùng `ExampleMeaning` dưới ảnh nếu có. Với ảnh
`context-*.jpg` đã có chú thích in sẵn, `HasEmbeddedCaption` giúp ứng dụng
chỉ lấy vùng minh họa khi hiển thị. Ảnh `photo-*.jpg` mô tả người, vật
và tình huống đời thường. [Prompt ImageGen](HSK1/illustrations/photo-prompts.md)

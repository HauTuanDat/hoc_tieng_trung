namespace QuizApp.Models
{
    public sealed class ArenaCompanion
    {
        public string Id { get; }
        public string Name { get; }
        public string Role { get; }
        public int X { get; }
        public int Y { get; }
        public int Width { get; }
        public int Height { get; }

        private ArenaCompanion(string id, string name, string role, int x, int y, int width, int height)
        {
            Id = id;
            Name = name;
            Role = role;
            X = x;
            Y = y;
            Width = width;
            Height = height;
        }

        public static readonly ArenaCompanion[] All =
        {
            new("FireFox", "Hỏa Hồ Ly", "Hệ Lửa · Nhanh nhẹn", 33, 8, 419, 477),
            new("WaterDragon", "Thủy Long", "Hệ Nước · Phòng thủ", 577, 17, 413, 465),
            new("IceWolf", "Băng Lang", "Hệ Băng · Khống chế", 23, 509, 442, 456),
            new("GoldPhoenix", "Kim Phượng", "Hệ Ánh Sáng · Hỗ trợ", 522, 511, 476, 454),
            new("ForestStag", "Lộc Linh", "Hệ Mộc · Hồi phục", 58, 985, 389, 507),
            new("ShadowCat", "Ảnh Miêu", "Hệ Bóng Tối · Linh hoạt", 537, 1032, 458, 445)
        };
    }
}

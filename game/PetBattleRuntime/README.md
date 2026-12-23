# Mã điều khiển Pet Battle trên Windows

Mã C# trong thư mục này được khôi phục từ `Assembly-CSharp` của bản Unity đi kèm Mộc Ngữ. Project biên dịch lại phần điều khiển trận bằng các thư viện trong `game/PetBattle/PetBattle_Data/Managed`. Scene, prefab và hình ảnh vẫn lấy từ bản build Unity.

Từ thư mục gốc `e:\qz`, build gói cập nhật và chép DLL vào thư mục `game/PetBattle`:

```powershell
dotnet build .\game\PetBattleRuntime\PetBattleRuntime.csproj -c Release
Copy-Item .\game\PetBattleRuntime\bin\Release\netstandard2.1\Assembly-CSharp.dll .\game\PetBattle\PetBattle_Data\Managed\Assembly-CSharp.dll
dotnet build .\src\MocNgu.Desktop\MocNgu.Desktop.csproj
```

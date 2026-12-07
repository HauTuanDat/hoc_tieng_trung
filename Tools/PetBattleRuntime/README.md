# Mã điều khiển Pet Battle trên Windows

Mã C# trong thư mục này được khôi phục từ Assembly-CSharp của bản Unity đi kèm
Mộc Ngữ. Project biên dịch lại phần điều khiển trận bằng các thư viện trong
`Game/PetBattle_Data/Managed`. Scene, prefab và hình ảnh vẫn lấy từ bản build Unity.

Từ thư mục gốc của repo, build gói cập nhật và chép DLL vào thư mục Game:

```powershell
dotnet build .\Tools\PetBattleRuntime\PetBattleRuntime.csproj -c Release
Copy-Item .\Tools\PetBattleRuntime\bin\Release\netstandard2.1\Assembly-CSharp.dll .\Game\PetBattle_Data\Managed\Assembly-CSharp.dll
dotnet build .\QuizApp.csproj
```

Nếu sau này có project Unity gốc, hãy chuyển thay đổi của mã điều khiển vào
project đó, rồi build lại scene và runtime cùng nhau.

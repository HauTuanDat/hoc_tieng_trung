using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Mvc;

namespace MocNgu.Web;

public sealed class Credentials
{
    [Required(ErrorMessage = "Nhập tên đăng nhập hoặc Email.")]
    [StringLength(200, MinimumLength = 3, ErrorMessage = "Nhập từ 3 đến 200 ký tự.")]
    public string Username { get; set; } = "";

    [Required(ErrorMessage = "Nhập mật khẩu.")]
    [StringLength(128, MinimumLength = 6, ErrorMessage = "Mật khẩu phải có từ 6 đến 128 ký tự.")]
    [DataType(DataType.Password)]
    public string Password { get; set; } = "";
}

[Route("account")]
public sealed class AccountController(IStudyStore store) : Controller
{
    [HttpGet("login")]
    public IActionResult Login() => View("Access", new Credentials());

    [HttpGet("register")]
    public IActionResult Register()
    {
        ViewData["Register"] = true;
        return View("Access", new Credentials());
    }

    [HttpPost("register")]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("account")]
    public async Task<IActionResult> Register(Credentials input, CancellationToken token)
    {
        ViewData["Register"] = true;
        if (!ModelState.IsValid) return View("Access", input);
        var (created, error, _) = await store.CreateAccountAsync(input.Username, input.Password, null, token);
        if (created)
            return RedirectToAction(nameof(Login));

        ModelState.AddModelError(nameof(input.Username), error ?? "Tên đăng nhập này đã được sử dụng.");
        return View("Access", input);
    }

    [HttpPost("login")]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("account")]
    public async Task<IActionResult> Login(Credentials input, CancellationToken token)
    {
        if (!ModelState.IsValid) return View("Access", input);
        var account = await store.FindAccountAsync(input.Username, token);
        if (account is null || !UnifiedPassword.Verify(account.Username, input.Password, account.PasswordHash, out bool shouldUpgrade))
        {
            ModelState.AddModelError("", "Tên đăng nhập hoặc mật khẩu chưa đúng.");
            return View("Access", input);
        }

        await store.UpgradePasswordAndTouchLoginAsync(account.Id, shouldUpgrade ? UnifiedPassword.Hash(input.Password) : null, token);

        var identity = new ClaimsIdentity(
            [new Claim(ClaimTypes.NameIdentifier, account.Id.ToString()), new Claim(ClaimTypes.Name, account.Username)],
            CookieAuthenticationDefaults.AuthenticationScheme);
        await HttpContext.SignInAsync(new ClaimsPrincipal(identity));
        return RedirectToAction("Index", "Study");
    }

    [HttpPost("logout")]
    [Microsoft.AspNetCore.Authorization.Authorize]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync();
        return RedirectToAction(nameof(Login));
    }
}

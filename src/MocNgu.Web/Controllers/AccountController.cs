using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using QuizApp.Services;

namespace MocNgu.Web;

public sealed class Credentials
{
    [Required(ErrorMessage = "Nhập tên đăng nhập hoặc Email.")]
    [StringLength(AccountRegistration.EmailLimit, ErrorMessage = "Email hoặc tên tài khoản dài tối đa 200 ký tự.")]
    public string Username { get; set; } = "";

    [Required(ErrorMessage = "Nhập mật khẩu.")]
    [DataType(DataType.Password)]
    public string Password { get; set; } = "";

    public string? ReturnUrl { get; set; }
}

[Route("account")]
public sealed class AccountController(IStudyStore store, ILogger<AccountController> logger) : Controller
{
    private const string ServiceUnavailable = "Chưa kết nối được dịch vụ tài khoản. Vui lòng thử lại sau.";

    [HttpGet("login")]
    public IActionResult Login(string? returnUrl) => View("Access", new Credentials
    {
        Username = TempData["RegisteredUsername"] as string ?? "",
        ReturnUrl = Url.IsLocalUrl(returnUrl) ? returnUrl : null
    });

    [HttpGet("register")]
    public IActionResult Register(string? returnUrl)
    {
        ViewData["ReturnUrl"] = Url.IsLocalUrl(returnUrl) ? returnUrl : null;
        return View(new AccountRegistration());
    }

    [HttpPost("register")]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("account")]
    public async Task<IActionResult> Register(AccountRegistration input, string? returnUrl, CancellationToken token)
    {
        returnUrl = Url.IsLocalUrl(returnUrl) ? returnUrl : null;
        ViewData["ReturnUrl"] = returnUrl;
        ModelState.Clear();
        foreach (var error in input.Validate())
            ModelState.AddModelError(error.MemberNames.FirstOrDefault() ?? "", error.ErrorMessage!);
        if (!ModelState.IsValid) return View(input);

        try
        {
            if (await store.CreateAccountAsync(input, token) is not null)
            {
                TempData["RegisteredUsername"] = input.Username;
                TempData["RegistrationSuccess"] = "Đăng ký thành công. Bạn có thể đăng nhập ngay.";
                return RedirectToAction(nameof(Login), new { returnUrl });
            }

            ModelState.AddModelError("", AccountRegistration.DuplicateMessage);
        }
        catch (SqlException ex)
        {
            logger.LogWarning(ex, "Account registration could not reach the account store.");
            ModelState.AddModelError("", ServiceUnavailable);
        }
        return View(input);
    }

    [HttpPost("login")]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("account")]
    public async Task<IActionResult> Login(Credentials input, CancellationToken token)
    {
        if (!ModelState.IsValid) return View("Access", input);
        try
        {
            var account = await store.FindAccountAsync(input.Username, token);
            if (account is null ||
                !UnifiedPassword.Verify(account.Username, input.Password, account.PasswordHash, out bool shouldUpgrade) ||
                !await store.UpgradePasswordAndTouchLoginAsync(
                    account.Id, account.PasswordHash, shouldUpgrade ? UnifiedPassword.Hash(input.Password) : null, token))
            {
                ModelState.AddModelError("", "Email, tên tài khoản hoặc mật khẩu chưa đúng.");
                return View("Access", input);
            }

            var identity = new ClaimsIdentity(
                [new Claim(ClaimTypes.NameIdentifier, account.Id.ToString()), new Claim(ClaimTypes.Name, account.Username)],
                CookieAuthenticationDefaults.AuthenticationScheme);
            await HttpContext.SignInAsync(new ClaimsPrincipal(identity));
            return Url.IsLocalUrl(input.ReturnUrl) ? LocalRedirect(input.ReturnUrl) : RedirectToAction("Index", "Study");
        }
        catch (SqlException ex)
        {
            logger.LogWarning(ex, "Sign-in could not reach the account store.");
            ModelState.AddModelError("", ServiceUnavailable);
            return View("Access", input);
        }
    }

    [HttpPost("logout")]
    [Microsoft.AspNetCore.Authorization.Authorize]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync();
        return RedirectToAction(nameof(Login));
    }
}

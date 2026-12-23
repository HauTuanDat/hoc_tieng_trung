using System.ComponentModel.DataAnnotations;

namespace QuizApp.Services;

public sealed class AccountRegistration
{
    public const int UsernameLimit = 100;
    public const int EmailLimit = 200;
    public const int PasswordLimit = 128;
    public const int MinimumPasswordLength = 6;
    public const string DuplicateMessage = "Tên tài khoản hoặc email đã được sử dụng.";

    [Required(ErrorMessage = "Nhập tên tài khoản.")]
    [RegularExpression(@"[a-zA-Z0-9_.-]{3,100}", ErrorMessage = "Tên tài khoản gồm 3–100 ký tự, chỉ dùng chữ cái không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.")]
    public string Username { get; set; } = "";

    [Required(ErrorMessage = "Nhập email.")]
    [StringLength(EmailLimit, ErrorMessage = "Email dài tối đa 200 ký tự.")]
    [EmailAddress(ErrorMessage = "Nhập địa chỉ email hợp lệ.")]
    [RegularExpression(@"[^\s@]+@[^\s@]+\.[^\s@]+", ErrorMessage = "Nhập địa chỉ email hợp lệ.")]
    public string Email { get; set; } = "";

    [StringLength(200, ErrorMessage = "Tên hiển thị dài tối đa 200 ký tự.")]
    public string? FullName { get; set; }

    [Required(ErrorMessage = "Nhập mật khẩu.")]
    [StringLength(PasswordLimit, MinimumLength = MinimumPasswordLength, ErrorMessage = "Mật khẩu phải có từ 6 đến 128 ký tự.")]
    [DataType(DataType.Password)]
    public string Password { get; set; } = "";

    [Required(ErrorMessage = "Nhập lại mật khẩu.")]
    [Compare(nameof(Password), ErrorMessage = "Mật khẩu nhập lại không khớp.")]
    [DataType(DataType.Password)]
    public string ConfirmPassword { get; set; } = "";

    public IReadOnlyList<ValidationResult> Validate()
    {
        Username = Username?.Trim() ?? "";
        Email = Email?.Trim() ?? "";
        Password ??= "";
        ConfirmPassword ??= "";
        FullName = FullName?.Trim();
        var errors = new List<ValidationResult>();
        Validator.TryValidateObject(this, new ValidationContext(this), errors, validateAllProperties: true);
        return errors;
    }

    public string DisplayName => string.IsNullOrWhiteSpace(FullName) ? Username : FullName;
}

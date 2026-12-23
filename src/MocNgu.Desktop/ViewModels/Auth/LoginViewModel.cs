using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public class LoginViewModel : ViewModelBase
{
    private readonly IDatabaseService _databaseService;
    private readonly Func<User, Task> _onLoginSuccess;

    private bool _isMobileMode = false;
    private bool _isLoginTab = true;
    private string _loginUsername = "";
    private string _loginPassword = "";
    private string _registerEmail = "";
    private string _registerUsername = "";
    private string _registerPassword = "";
    private string _registerConfirmPassword = "";

    private string _errorMessage = "";
    private string _successMessage = "";
    private bool _isLoading;
    private bool _isPasswordVisible = false;

    public LoginViewModel(IDatabaseService databaseService, Func<User, Task> onLoginSuccess)
    {
        _databaseService = databaseService;
        _onLoginSuccess = onLoginSuccess;

        SwitchToLoginTabCommand = new RelayCommand(() =>
        {
            IsLoginTab = true;
            ErrorMessage = "";
            SuccessMessage = "";
        }, () => !IsLoading);

        SwitchToRegisterTabCommand = new RelayCommand(() =>
        {
            IsLoginTab = false;
            ErrorMessage = "";
            SuccessMessage = "";
        }, () => !IsLoading);

        TogglePasswordVisibilityCommand = new RelayCommand(() =>
        {
            IsPasswordVisible = !IsPasswordVisible;
        });

        LoginCommand = new RelayCommand(async () => await ExecuteLoginAsync(), () => !IsLoading);
        RegisterCommand = new RelayCommand(async () => await ExecuteRegisterAsync(), () => !IsLoading);
        SwitchToDesktopModeCommand = new RelayCommand(() => IsMobileMode = false);
        SwitchToMobileModeCommand = new RelayCommand(() => IsMobileMode = true);
        ToggleDeviceModeCommand = new RelayCommand(() => IsMobileMode = !IsMobileMode);

    }

    public bool IsMobileMode
    {
        get => _isMobileMode;
        set
        {
            if (SetProperty(ref _isMobileMode, value))
            {
                OnPropertyChanged(nameof(IsDesktopMode));
            }
        }
    }

    public bool IsDesktopMode => !IsMobileMode;

    public bool IsLoginTab
    {
        get => _isLoginTab;
        set
        {
            if (SetProperty(ref _isLoginTab, value))
            {
                OnPropertyChanged(nameof(IsRegisterTab));
            }
        }
    }

    public bool IsRegisterTab => !IsLoginTab;

    public string LoginUsername
    {
        get => _loginUsername;
        set => SetProperty(ref _loginUsername, value);
    }

    public string LoginPassword
    {
        get => _loginPassword;
        set => SetProperty(ref _loginPassword, value);
    }

    public string RegisterEmail
    {
        get => _registerEmail;
        set => SetProperty(ref _registerEmail, value);
    }

    public string RegisterUsername
    {
        get => _registerUsername;
        set => SetProperty(ref _registerUsername, value);
    }

    public string RegisterPassword
    {
        get => _registerPassword;
        set => SetProperty(ref _registerPassword, value);
    }

    public string RegisterConfirmPassword
    {
        get => _registerConfirmPassword;
        set => SetProperty(ref _registerConfirmPassword, value);
    }

    public string ErrorMessage
    {
        get => _errorMessage;
        set
        {
            if (SetProperty(ref _errorMessage, value))
            {
                OnPropertyChanged(nameof(HasError));
            }
        }
    }

    public bool HasError => !string.IsNullOrWhiteSpace(ErrorMessage);

    public string SuccessMessage
    {
        get => _successMessage;
        set
        {
            if (SetProperty(ref _successMessage, value))
            {
                OnPropertyChanged(nameof(HasSuccess));
            }
        }
    }

    public bool HasSuccess => !string.IsNullOrWhiteSpace(SuccessMessage);

    public bool IsLoading
    {
        get => _isLoading;
        set
        {
            if (SetProperty(ref _isLoading, value)) CommandManager.InvalidateRequerySuggested();
        }
    }

    public bool IsPasswordVisible
    {
        get => _isPasswordVisible;
        set => SetProperty(ref _isPasswordVisible, value);
    }

    public ICommand SwitchToLoginTabCommand { get; }
    public ICommand SwitchToRegisterTabCommand { get; }
    public ICommand TogglePasswordVisibilityCommand { get; }
    public ICommand LoginCommand { get; }
    public ICommand RegisterCommand { get; }
    public ICommand SwitchToDesktopModeCommand { get; }
    public ICommand SwitchToMobileModeCommand { get; }
    public ICommand ToggleDeviceModeCommand { get; }

    public async Task ExecuteLoginAsync()
    {
        if (IsLoading) return;
        ErrorMessage = "";
        SuccessMessage = "";

        if (string.IsNullOrWhiteSpace(LoginUsername))
        {
            ErrorMessage = "Vui lòng nhập email hoặc tên tài khoản.";
            return;
        }

        if (string.IsNullOrEmpty(LoginPassword))
        {
            ErrorMessage = "Vui lòng nhập mật khẩu!";
            return;
        }

        IsLoading = true;
        try
        {
            var (success, message, user) = await _databaseService.LoginAsync(LoginUsername, LoginPassword);
            if (success && user != null)
            {
                SuccessMessage = "Đăng nhập thành công! Đang chuyển hướng...";
                await _onLoginSuccess(user);
            }
            else
            {
                ErrorMessage = message;
            }
        }
        catch (Exception ex)
        {
            System.Diagnostics.Debug.WriteLine(ex);
            SuccessMessage = "";
            ErrorMessage = "Chưa mở được hồ sơ học tập. Vui lòng thử đăng nhập lại.";
        }
        finally
        {
            IsLoading = false;
        }
    }

    public async Task ExecuteRegisterAsync()
    {
        if (IsLoading) return;
        ErrorMessage = "";
        SuccessMessage = "";

        var input = new AccountRegistration
        {
            Email = RegisterEmail,
            Username = RegisterUsername,
            Password = RegisterPassword,
            ConfirmPassword = RegisterConfirmPassword
        };

        IsLoading = true;
        try
        {
            var (success, message, newUser) = await _databaseService.RegisterAsync(input);
            if (success && newUser != null)
            {
                SuccessMessage = "Đăng ký thành công! Đang đăng nhập...";
                await _onLoginSuccess(newUser);
            }
            else
            {
                ErrorMessage = message;
            }
        }
        catch (Exception ex)
        {
            System.Diagnostics.Debug.WriteLine(ex);
            SuccessMessage = "";
            ErrorMessage = "Chưa mở được hồ sơ học tập. Nếu tài khoản đã được tạo, hãy đăng nhập lại.";
        }
        finally
        {
            IsLoading = false;
        }
    }
}


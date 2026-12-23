using System.Windows.Input;
using Microsoft.Data.SqlClient;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public class DatabaseSettingsViewModel : ViewModelBase
{
    private readonly IDatabaseService _databaseService;
    private readonly Action<bool> _onBack;
    private readonly string _initialConnectionString;

    private string _connectionString = string.Empty;
    private string _serverHost = string.Empty;
    private string _databaseName = "QuizDb";
    private bool _useWindowsAuth = true;
    private string _sqlUsername = string.Empty;
    private string _sqlPassword = string.Empty;
    private bool _encryptConnection = true;
    private bool _trustServerCertificate = true;
    private bool _isSyncingFields;

    private bool _isTesting;
    private bool? _isConnectionSuccessful;
    private string _statusMessage = string.Empty;
    private bool _hasConnectionChanged;

    public ICommand BackCommand { get; }
    public ICommand TestConnectionCommand { get; }
    public ICommand SaveAndInitCommand { get; }
    public ICommand ResetToLocalCommand { get; }

    public DatabaseSettingsViewModel(IDatabaseService databaseService, Action onBack)
        : this(databaseService, _ => onBack())
    {
    }

    public DatabaseSettingsViewModel(IDatabaseService databaseService, Action<bool> onBack)
    {
        _databaseService = databaseService;
        _onBack = onBack;
        _initialConnectionString = _databaseService.ConnectionString;
        LoadFromConnectionString(_initialConnectionString);

        BackCommand = new RelayCommand(() => _onBack(HasConnectionChanged), () => !IsTesting);
        TestConnectionCommand = new RelayCommand(async () => await TestConnectionAsync(), () => !IsTesting);
        SaveAndInitCommand = new RelayCommand(async () => await SaveAndInitAsync(), () => !IsTesting);
        ResetToLocalCommand = new RelayCommand(ResetToLocal, () => !IsTesting);
    }

    public string ConnectionSourceLabel => _databaseService.ConnectionSourceLabel;

    public string ConnectionString
    {
        get => _connectionString;
        set
        {
            if (!SetProperty(ref _connectionString, value)) return;
            if (!_isSyncingFields)
                TryParseIntoFields(value);
        }
    }

    public string ServerHost
    {
        get => _serverHost;
        set
        {
            if (SetProperty(ref _serverHost, value) && !_isSyncingFields)
                RebuildConnectionStringFromFields();
        }
    }

    public string DatabaseName
    {
        get => _databaseName;
        set
        {
            if (SetProperty(ref _databaseName, value) && !_isSyncingFields)
                RebuildConnectionStringFromFields();
        }
    }

    public bool UseWindowsAuth
    {
        get => _useWindowsAuth;
        set
        {
            if (!SetProperty(ref _useWindowsAuth, value)) return;
            OnPropertyChanged(nameof(UseSqlAuth));
            if (!_isSyncingFields)
                RebuildConnectionStringFromFields();
        }
    }

    public bool UseSqlAuth => !UseWindowsAuth;

    public string SqlUsername
    {
        get => _sqlUsername;
        set
        {
            if (SetProperty(ref _sqlUsername, value) && !_isSyncingFields)
                RebuildConnectionStringFromFields();
        }
    }

    public string SqlPassword
    {
        get => _sqlPassword;
        set
        {
            if (SetProperty(ref _sqlPassword, value) && !_isSyncingFields)
                RebuildConnectionStringFromFields();
        }
    }

    public bool EncryptConnection
    {
        get => _encryptConnection;
        set
        {
            if (SetProperty(ref _encryptConnection, value) && !_isSyncingFields)
                RebuildConnectionStringFromFields();
        }
    }

    public bool TrustServerCertificate
    {
        get => _trustServerCertificate;
        set
        {
            if (SetProperty(ref _trustServerCertificate, value) && !_isSyncingFields)
                RebuildConnectionStringFromFields();
        }
    }

    public bool IsTesting
    {
        get => _isTesting;
        set
        {
            if (SetProperty(ref _isTesting, value))
                CommandManager.InvalidateRequerySuggested();
        }
    }

    public bool? IsConnectionSuccessful
    {
        get => _isConnectionSuccessful;
        set => SetProperty(ref _isConnectionSuccessful, value);
    }

    public string StatusMessage
    {
        get => _statusMessage;
        set => SetProperty(ref _statusMessage, value);
    }

    public bool HasConnectionChanged
    {
        get => _hasConnectionChanged;
        private set => SetProperty(ref _hasConnectionChanged, value);
    }

    private void LoadFromConnectionString(string raw)
    {
        _isSyncingFields = true;
        try
        {
            _connectionString = raw;
            OnPropertyChanged(nameof(ConnectionString));
            TryParseIntoFieldsCore(raw);
            OnPropertyChanged(nameof(ConnectionSourceLabel));
        }
        finally
        {
            _isSyncingFields = false;
        }
    }

    private void TryParseIntoFields(string raw)
    {
        _isSyncingFields = true;
        try
        {
            TryParseIntoFieldsCore(raw);
        }
        finally
        {
            _isSyncingFields = false;
        }
    }

    private void TryParseIntoFieldsCore(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return;
        try
        {
            var builder = new SqlConnectionStringBuilder(raw);
            _serverHost = builder.DataSource;
            _databaseName = string.IsNullOrWhiteSpace(builder.InitialCatalog) ? "QuizDb" : builder.InitialCatalog;
            _useWindowsAuth = builder.IntegratedSecurity || string.IsNullOrWhiteSpace(builder.UserID);
            _sqlUsername = builder.UserID;
            _sqlPassword = builder.Password;
            _encryptConnection = builder.Encrypt != SqlConnectionEncryptOption.Optional;
            _trustServerCertificate = builder.TrustServerCertificate;

            OnPropertyChanged(nameof(ServerHost));
            OnPropertyChanged(nameof(DatabaseName));
            OnPropertyChanged(nameof(UseWindowsAuth));
            OnPropertyChanged(nameof(UseSqlAuth));
            OnPropertyChanged(nameof(SqlUsername));
            OnPropertyChanged(nameof(SqlPassword));
            OnPropertyChanged(nameof(EncryptConnection));
            OnPropertyChanged(nameof(TrustServerCertificate));
        }
        catch
        {
            // Keep raw ConnectionString intact while user is editing it manually.
        }
    }

    private void RebuildConnectionStringFromFields()
    {
        _isSyncingFields = true;
        try
        {
            var builder = new SqlConnectionStringBuilder
            {
                DataSource = ServerHost.Trim(),
                InitialCatalog = string.IsNullOrWhiteSpace(DatabaseName) ? "QuizDb" : DatabaseName.Trim(),
                Encrypt = EncryptConnection ? SqlConnectionEncryptOption.Mandatory : SqlConnectionEncryptOption.Optional,
                TrustServerCertificate = TrustServerCertificate
            };

            if (UseWindowsAuth)
            {
                builder.IntegratedSecurity = true;
            }
            else
            {
                builder.IntegratedSecurity = false;
                builder.UserID = SqlUsername.Trim();
                builder.Password = SqlPassword;
            }

            _connectionString = builder.ConnectionString;
            OnPropertyChanged(nameof(ConnectionString));
        }
        finally
        {
            _isSyncingFields = false;
        }
    }

    private async Task TestConnectionAsync()
    {
        try
        {
            IsTesting = true;
            StatusMessage = "Đang kiểm tra kết nối...";
            IsConnectionSuccessful = null;

            var (success, message) = await _databaseService.TestConnectionAsync(ConnectionString);

            IsConnectionSuccessful = success;
            StatusMessage = message;
        }
        catch (Exception ex)
        {
            IsConnectionSuccessful = false;
            StatusMessage = $"Lỗi: {ex.Message}";
        }
        finally
        {
            IsTesting = false;
        }
    }

    private async Task SaveAndInitAsync()
    {
        try
        {
            IsTesting = true;
            IsConnectionSuccessful = null;
            StatusMessage = "Đang kết nối, khởi tạo bảng và lưu cấu hình máy chủ...";

            await _databaseService.SaveAndInitializeAsync(ConnectionString);
            LoadFromConnectionString(_databaseService.ConnectionString);
            HasConnectionChanged = !string.Equals(_initialConnectionString, _databaseService.ConnectionString, StringComparison.Ordinal);

            IsConnectionSuccessful = true;
            StatusMessage = "Đã lưu cấu hình máy chủ và khởi tạo cơ sở dữ liệu thành công! Mọi máy dùng chung máy chủ này sẽ tự động đồng bộ tài khoản và tiến độ.";
        }
        catch (Exception ex)
        {
            IsConnectionSuccessful = false;
            StatusMessage = $"Không lưu được cấu hình CSDL: {ex.Message}";
        }
        finally
        {
            IsTesting = false;
        }
    }

    private void ResetToLocal()
    {
        _databaseService.ResetToLocalDefault();
        LoadFromConnectionString(_databaseService.ConnectionString);
        HasConnectionChanged = !string.Equals(_initialConnectionString, _databaseService.ConnectionString, StringComparison.Ordinal);
        IsConnectionSuccessful = null;
        StatusMessage = "Đã khôi phục cấu hình SQL Server cục bộ mặc định trên máy.";
    }
}

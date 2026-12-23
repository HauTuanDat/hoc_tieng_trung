using System.Windows;
using System.Windows.Controls;
using QuizApp.ViewModels;

namespace QuizApp.Views;

public partial class DatabaseSettingsView : UserControl
{
    private bool _isSyncingPassword;

    public DatabaseSettingsView()
    {
        InitializeComponent();
        DataContextChanged += OnDataContextChanged;
    }

    private void UserControl_Loaded(object sender, RoutedEventArgs e)
    {
        SyncPasswordBox();
    }

    private void OnDataContextChanged(object sender, DependencyPropertyChangedEventArgs e)
    {
        if (e.OldValue is DatabaseSettingsViewModel oldVm)
            oldVm.PropertyChanged -= ViewModel_PropertyChanged;
        if (e.NewValue is DatabaseSettingsViewModel newVm)
            newVm.PropertyChanged += ViewModel_PropertyChanged;

        SyncPasswordBox();
    }

    private void ViewModel_PropertyChanged(object? sender, System.ComponentModel.PropertyChangedEventArgs e)
    {
        if (e.PropertyName == nameof(DatabaseSettingsViewModel.SqlPassword))
            SyncPasswordBox();
    }

    private void SyncPasswordBox()
    {
        if (DataContext is not DatabaseSettingsViewModel vm) return;
        if (SqlPasswordBox.Password == vm.SqlPassword) return;

        _isSyncingPassword = true;
        try
        {
            SqlPasswordBox.Password = vm.SqlPassword;
        }
        finally
        {
            _isSyncingPassword = false;
        }
    }

    private void SqlPasswordBox_PasswordChanged(object sender, RoutedEventArgs e)
    {
        if (_isSyncingPassword || DataContext is not DatabaseSettingsViewModel vm) return;
        vm.SqlPassword = SqlPasswordBox.Password;
    }
}

using System;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media.Imaging;
using QuizApp.ViewModels;

namespace QuizApp.Views;

public partial class LoginView : UserControl
{
    private bool _isUpdatingPassword = false;

    public LoginView()
    {
        InitializeComponent();
    }

    private void UserControl_Loaded(object sender, RoutedEventArgs e)
    {
        TryLoadImages();
        UpdateResponsiveMode(ActualWidth, ActualHeight);
    }

    private void UserControl_SizeChanged(object sender, SizeChangedEventArgs e)
    {
        UpdateResponsiveMode(e.NewSize.Width, e.NewSize.Height);
    }

    private void UpdateResponsiveMode(double width, double height)
    {
        if (width <= 0 || height <= 0) return;

        if (DataContext is LoginViewModel vm)
        {
            bool shouldBeMobile = width < 940 || (height > width * 1.05);
            if (vm.IsMobileMode != shouldBeMobile)
            {
                vm.IsMobileMode = shouldBeMobile;
            }
        }
    }

    private void TryLoadImages()
    {
        LoadImage(BackgroundImage, "mocngu_login_bg_new.jpg");
        LoadImage(PandaImage, "mocngu_login_panda.png");
        LoadImage(WavingPandaImage, "mocngu_panda_waving.png");
        LoadImage(MobilePandaImage, "mocngu_login_panda.png");
    }

    private void LoadImage(Image? targetImage, string fileName)
    {
        if (targetImage == null) return;

        // 1. Try application pack URI
        try
        {
            var packUri = new Uri($"pack://application:,,,/Assets/{fileName}", UriKind.Absolute);
            var bi = new BitmapImage();
            bi.BeginInit();
            bi.UriSource = packUri;
            bi.CacheOption = BitmapCacheOption.OnLoad;
            bi.EndInit();
            targetImage.Source = bi;
            return;
        }
        catch
        {
        }

        // 2. Try bin output folder
        try
        {
            string basePath = AppDomain.CurrentDomain.BaseDirectory;
            string localPath = Path.Combine(basePath, "Assets", fileName);
            if (File.Exists(localPath))
            {
                var bi = new BitmapImage();
                bi.BeginInit();
                bi.UriSource = new Uri(localPath, UriKind.Absolute);
                bi.CacheOption = BitmapCacheOption.OnLoad;
                bi.EndInit();
                targetImage.Source = bi;
                return;
            }
        }
        catch
        {
        }

        // 3. Try project directory relative path
        try
        {
            string relPath = Path.GetFullPath($"Assets/{fileName}");
            if (File.Exists(relPath))
            {
                var bi = new BitmapImage();
                bi.BeginInit();
                bi.UriSource = new Uri(relPath, UriKind.Absolute);
                bi.CacheOption = BitmapCacheOption.OnLoad;
                bi.EndInit();
                targetImage.Source = bi;
            }
        }
        catch
        {
        }
    }

    private void LoginInput_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter && DataContext is LoginViewModel vm && vm.LoginCommand.CanExecute(null))
        {
            e.Handled = true;
            vm.LoginCommand.Execute(null);
        }
    }

    private void RegisterInput_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter && DataContext is LoginViewModel vm && vm.RegisterCommand.CanExecute(null))
        {
            e.Handled = true;
            vm.RegisterCommand.Execute(null);
        }
    }

    private void LoginPasswordBox_PasswordChanged(object sender, RoutedEventArgs e)
    {
        if (_isUpdatingPassword) return;

        if (DataContext is LoginViewModel vm && sender is PasswordBox pb)
        {
            _isUpdatingPassword = true;
            vm.LoginPassword = pb.Password;
            if (LoginPasswordTextBox != null && LoginPasswordTextBox.Text != pb.Password)
            {
                LoginPasswordTextBox.Text = pb.Password;
            }
            if (MobileLoginPasswordTextBox != null && MobileLoginPasswordTextBox.Text != pb.Password)
            {
                MobileLoginPasswordTextBox.Text = pb.Password;
            }
            if (LoginPasswordBox != null && LoginPasswordBox != pb && LoginPasswordBox.Password != pb.Password)
            {
                LoginPasswordBox.Password = pb.Password;
            }
            if (MobileLoginPasswordBox != null && MobileLoginPasswordBox != pb && MobileLoginPasswordBox.Password != pb.Password)
            {
                MobileLoginPasswordBox.Password = pb.Password;
            }
            _isUpdatingPassword = false;
        }
    }

    private void LoginPasswordTextBox_TextChanged(object sender, TextChangedEventArgs e)
    {
        if (_isUpdatingPassword) return;

        if (DataContext is LoginViewModel vm && sender is TextBox tb)
        {
            _isUpdatingPassword = true;
            vm.LoginPassword = tb.Text;
            if (LoginPasswordBox != null && LoginPasswordBox.Password != tb.Text)
            {
                LoginPasswordBox.Password = tb.Text;
            }
            if (MobileLoginPasswordBox != null && MobileLoginPasswordBox.Password != tb.Text)
            {
                MobileLoginPasswordBox.Password = tb.Text;
            }
            if (LoginPasswordTextBox != null && LoginPasswordTextBox != tb && LoginPasswordTextBox.Text != tb.Text)
            {
                LoginPasswordTextBox.Text = tb.Text;
            }
            if (MobileLoginPasswordTextBox != null && MobileLoginPasswordTextBox != tb && MobileLoginPasswordTextBox.Text != tb.Text)
            {
                MobileLoginPasswordTextBox.Text = tb.Text;
            }
            _isUpdatingPassword = false;
        }
    }

    private void RegisterPasswordBox_PasswordChanged(object sender, RoutedEventArgs e)
    {
        if (_isUpdatingPassword || DataContext is not LoginViewModel vm || sender is not PasswordBox box) return;
        vm.RegisterPassword = box.Password;
        SyncPasswordBox(box == RegisterPasswordBox ? MobileRegisterPasswordBox : RegisterPasswordBox, box.Password);
    }

    private void RegisterConfirmPasswordBox_PasswordChanged(object sender, RoutedEventArgs e)
    {
        if (_isUpdatingPassword || DataContext is not LoginViewModel vm || sender is not PasswordBox box) return;
        vm.RegisterConfirmPassword = box.Password;
        SyncPasswordBox(box == RegisterConfirmPasswordBox ? MobileRegisterConfirmPasswordBox : RegisterConfirmPasswordBox, box.Password);
    }

    private void SyncPasswordBox(PasswordBox? box, string password)
    {
        if (box is null || box.Password == password) return;
        _isUpdatingPassword = true;
        try { box.Password = password; }
        finally { _isUpdatingPassword = false; }
    }
}

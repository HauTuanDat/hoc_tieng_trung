using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;
using QuizApp.Services;
using QuizApp.ViewModels;

namespace QuizApp;

/// <summary>
/// Interaction logic for MainWindow.xaml
/// </summary>
public partial class MainWindow : Window
{
    public MainWindow()
    {
        InitializeComponent();
    }

    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);
        IntPtr hwnd = new WindowInteropHelper(this).Handle;
        PetBattlePreloader.Instance.Initialize(hwnd);
    }

    protected override void OnClosed(EventArgs e)
    {
        if (DataContext is MainViewModel { CurrentViewModel: SpeakingPracticeViewModel speaking })
        {
            speaking.Deactivate();
        }
        if (DataContext is MainViewModel { CurrentViewModel: FamilyLessonViewModel lesson })
            lesson.Deactivate();

        PetBattlePreloader.Instance.Dispose();
        base.OnClosed(e);
    }

    private void Window_KeyDown(object sender, KeyEventArgs e)
    {
        // Avoid handling shortcuts when focused on text boxes
        if (e.OriginalSource is System.Windows.Controls.TextBox)
        {
            return;
        }

        if (DataContext is MainViewModel mainVm)
        {
            mainVm.HandleKeyDown(e.Key);
        }
    }
}

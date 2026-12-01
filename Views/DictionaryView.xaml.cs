using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Threading;
using QuizApp.ViewModels;

namespace QuizApp.Views;

public partial class DictionaryView : UserControl
{
    public DictionaryView()
    {
        InitializeComponent();
    }

    private void SearchTextBox_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter)
        {
            if (DataContext is DictionaryViewModel vm && vm.SearchCommand.CanExecute(null))
            {
                vm.SearchCommand.Execute(null);
            }
        }
    }

    private void QuickModalOverlay_IsVisibleChanged(object sender, DependencyPropertyChangedEventArgs e)
    {
        if (e.NewValue is true)
        {
            Dispatcher.BeginInvoke(() => QuickLookupInputBox.Focus(), DispatcherPriority.Input);
        }
    }

    private void QuickModalBackdrop_MouseLeftButtonDown(object sender, MouseButtonEventArgs e)
    {
        if (DataContext is DictionaryViewModel vm && vm.IsQuickLookupModalOpen)
        {
            vm.CloseQuickLookupCommand.Execute(null);
        }
    }

    private void QuickModalCard_MouseLeftButtonDown(object sender, MouseButtonEventArgs e)
    {
        e.Handled = true;
    }

    private void UserControl_PreviewKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Escape && DataContext is DictionaryViewModel vm && vm.IsQuickLookupModalOpen)
        {
            vm.CloseQuickLookupCommand.Execute(null);
            e.Handled = true;
        }
    }
}

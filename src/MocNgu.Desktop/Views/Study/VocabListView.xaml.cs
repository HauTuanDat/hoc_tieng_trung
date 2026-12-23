using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Threading;
using QuizApp.ViewModels;

namespace QuizApp.Views;

public partial class VocabListView : UserControl
{
    public VocabListView()
    {
        InitializeComponent();
    }

    private void AddModalOverlay_IsVisibleChanged(object sender, DependencyPropertyChangedEventArgs e)
    {
        if (e.NewValue is true)
        {
            Dispatcher.BeginInvoke(() => ChineseInputBox.Focus(), DispatcherPriority.Input);
        }
    }

    private void ModalBackdrop_MouseLeftButtonDown(object sender, MouseButtonEventArgs e)
    {
        if (DataContext is VocabListViewModel vm && vm.IsAddModalOpen)
        {
            vm.CloseAddModalCommand.Execute(null);
        }
    }

    private void ModalCard_MouseLeftButtonDown(object sender, MouseButtonEventArgs e)
    {
        e.Handled = true;
    }

    private void UserControl_PreviewKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Escape && DataContext is VocabListViewModel vm && vm.IsAddModalOpen)
        {
            vm.CloseAddModalCommand.Execute(null);
            e.Handled = true;
        }
    }
}

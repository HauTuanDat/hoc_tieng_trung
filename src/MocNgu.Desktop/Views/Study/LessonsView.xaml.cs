using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using QuizApp.ViewModels;

namespace QuizApp.Views;

public partial class LessonsView : UserControl
{
    public LessonsView() => InitializeComponent();

    private void OpenLessonOnClick(object sender, MouseButtonEventArgs e)
    {
        if (sender is ListBox list && e.OriginalSource is DependencyObject source &&
            ItemsControl.ContainerFromElement(list, source) is ListBoxItem { Content: LessonRow row })
            Open(row, e);
    }

    private void OpenLessonOnEnter(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter && sender is ListBox { SelectedItem: LessonRow row })
            Open(row, e);
    }

    private void Open(LessonRow row, RoutedEventArgs e)
    {
        if (DataContext is not LessonsViewModel vm) return;
        vm.Selected = row;
        if (!vm.VocabularyCommand.CanExecute(null)) return;
        e.Handled = true;
        vm.VocabularyCommand.Execute(null);
    }
}

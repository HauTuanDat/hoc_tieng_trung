using System.Windows.Controls;

namespace QuizApp.Views;

public partial class ChatView : UserControl
{
    public ChatView()
    {
        InitializeComponent();
    }

    private void OnChatScrollChanged(object sender, ScrollChangedEventArgs e)
    {
        const double bottomThreshold = 36;
        if (sender is ScrollViewer scroll && ReferenceEquals(e.OriginalSource, scroll) &&
            e.ExtentHeightChange > 0 && e.VerticalOffset + e.ViewportHeight + bottomThreshold >=
            e.ExtentHeight - e.ExtentHeightChange)
        {
            scroll.ScrollToEnd();
        }
    }
}

using System.Windows;
using System.Windows.Controls;

namespace QuizApp.Views;

public partial class SpeakingPracticeView : UserControl
{
    public SpeakingPracticeView()
    {
        InitializeComponent();
    }

    private void PracticeLayout_SizeChanged(object sender, SizeChangedEventArgs e)
    {
        if (ResultCard is null || SyllableDetails is null) return;

        bool compact = e.NewSize.Width < 650;
        ResultColumn.Width = new GridLength(compact ? 0 : 320);
        Grid.SetColumn(ResultCard, compact ? 0 : 1);
        Grid.SetRow(ResultCard, compact ? 1 : 0);
        Grid.SetRowSpan(ResultCard, compact ? 1 : 2);
        Grid.SetRow(SyllableDetails, compact ? 2 : 1);
        PromptCard.Margin = new Thickness(0, 0, compact ? 0 : 20, 0);
        ResultCard.Margin = new Thickness(0, compact ? 14 : 0, 0, 0);
        SyllableDetails.Margin = new Thickness(0, 16, compact ? 0 : 20, 0);
    }
}

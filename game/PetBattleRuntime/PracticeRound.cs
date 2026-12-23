using System.Collections.Generic;
using System.Linq;

namespace PetBattle;

internal sealed class PracticeRound
{
    private int[] _questions;
    private readonly List<int> _retry = new();
    private int _position;

    internal PracticeRound(int count) => _questions = Enumerable.Range(0, count).ToArray();
    internal int Question => _questions[_position];
    internal int Number => _position + 1;
    internal int Count => _questions.Length;
    internal int FirstAnswered { get; private set; }
    internal int FirstCorrect { get; private set; }
    internal int Skipped { get; private set; }
    internal int PassCorrect { get; private set; }
    internal IReadOnlyList<int> Retry => _retry;
    internal bool IsRetry { get; private set; }

    internal void Record(bool? correct)
    {
        if (correct == true) PassCorrect++;
        else _retry.Add(Question);
        if (!correct.HasValue) Skipped++;
        if (IsRetry || !correct.HasValue) return;
        FirstAnswered++;
        if (correct.Value) FirstCorrect++;
    }

    internal bool Advance() => ++_position < Count;

    internal void RetryMissed()
    {
        _questions = _retry.ToArray();
        _retry.Clear();
        _position = PassCorrect = Skipped = 0;
        IsRetry = true;
    }
}

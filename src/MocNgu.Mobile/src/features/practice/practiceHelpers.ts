import { VocabWord } from '../../types';
import { PracticeMode } from './practiceStyles';
import { ScrambledTile } from './SentenceScrambleView';

export function normalizePracticeMode(raw?: string): PracticeMode {
  if (
    raw === 'review' ||
    raw === 'reading' ||
    raw === 'listening' ||
    raw === 'quiz' ||
    raw === 'writing' ||
    raw === 'sentence' ||
    raw === 'translate' ||
    raw === 'exam' ||
    raw === 'hub'
  ) {
    return raw;
  }
  return 'hub';
}

export function buildQuizOptions(
  currentQuizWord: VocabWord | undefined,
  words: VocabWord[],
  extraSentences: VocabWord[],
  qIndex: number
): VocabWord[] {
  if (!currentQuizWord || words.length === 0) return [];
  const targetNorm = currentQuizWord.meaning.trim().toLowerCase();
  const seenMeanings = new Set<string>([targetNorm]);
  const uniquePool: VocabWord[] = [];
  for (const candidate of [...words, ...extraSentences]) {
    const norm = candidate.meaning.trim().toLowerCase();
    if (candidate.id !== currentQuizWord.id && !seenMeanings.has(norm)) {
      seenMeanings.add(norm);
      uniquePool.push(candidate);
    }
  }
  const shuffledOthers = [...uniquePool].sort(
    (a, b) =>
      ((a.id * 31 + qIndex * 17) % 97) - ((b.id * 31 + qIndex * 17) % 97)
  );
  const four = [currentQuizWord, ...shuffledOthers.slice(0, 3)];
  return four.sort(
    (a, b) => ((a.id * 13 + qIndex * 7) % 53) - ((b.id * 13 + qIndex * 7) % 53)
  );
}

export function buildSentenceWords(
  words: VocabWord[],
  extraSentences: VocabWord[]
): VocabWord[] {
  const primary = words.filter(
    (w) => w.example && w.example.replace(/[^\u4e00-\u9fff]/g, '').length >= 3
  );
  if (primary.length >= 3) return primary;
  const seenEx = new Set(primary.map((w) => w.example));
  const bonus = extraSentences.filter(
    (w) =>
      w.example &&
      !seenEx.has(w.example) &&
      w.example.replace(/[^\u4e00-\u9fff]/g, '').length >= 3
  );
  return [...primary, ...bonus];
}

export function extractTargetChars(example?: string | null): string[] {
  if (!example) return [];
  return Array.from(example).filter((ch) =>
    /[\u4e00-\u9fffA-Za-z0-9]/.test(ch)
  );
}

export function buildScrambledTiles(
  targetChars: string[],
  sIndex: number,
  alternatives: string[] = []
): ScrambledTile[] {
  const sorted = targetChars
    .map((ch, idx) => ({ ch, origIdx: idx }))
    .sort(
      (a, b) =>
        ((a.origIdx * 29 + sIndex * 11 + 5) % 47) -
        ((b.origIdx * 29 + sIndex * 11 + 5) % 47)
    );
  if (
    sorted.length > 1 &&
    sorted.every((item, idx) => item.ch === targetChars[idx])
  ) {
    for (let j = sorted.length - 1; j > 0; j--) {
      if (sorted[j].ch !== sorted[0].ch) {
        const tmp = sorted[0];
        sorted[0] = sorted[j];
        sorted[j] = tmp;
        break;
      }
    }
  }
  if (alternatives.includes(sorted.map(tile => tile.ch).join(''))) sorted.reverse();
  return sorted;
}

export function getModeHeaderLabel(
  mode: Exclude<PracticeMode, 'hub'>,
  writeSubMode: 'lesson' | 'guided' = 'lesson'
): string {
  switch (mode) {
    case 'writing':
      return writeSubMode === 'guided' ? 'Nét chuẩn' : 'Tập viết';
    case 'quiz':
      return 'Trắc nghiệm';
    case 'review':
      return 'Ôn từ';
    case 'reading':
      return 'Đọc hiểu';
    case 'listening':
      return 'Luyện nghe';
    case 'sentence':
      return 'Ghép câu';
    case 'exam':
      return 'Luyện đề thi';
    case 'translate':
      return 'Dịch thuật';
  }
}

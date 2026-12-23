export const HANZI_REGEX = /[\u4e00-\u9fff]/;
export const VIET_LATIN_REGEX = /[a-zA-ZÀ-ỹ]/;

export type ParsedAiBlock =
  | {
      kind: 'plain';
      lines: string[];
      chineseToSpeak: '';
    }
  | {
      kind: 'chineseCard';
      lines: string[];
      chineseToSpeak: string;
    }
  | {
      kind: 'scoreCard';
      scoreValue: number;
      scoreText: string;
      tier: 'excellent' | 'good' | 'improve';
      tierLabel: string;
      comment: string;
      chineseToSpeak: '';
    };

/**
 * Strips raw Markdown tokens emitted by small local LLMs (e.g., **bold**, ### heading, __underline__, backticks)
 * so learners read clean Vietnamese typography instead of literal asterisks.
 */
export function stripRawMarkdown(line: string): string {
  return (line || '')
    .replace(/^#{1,6}\s+/, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\*\s+/, '• ')
    .replace(/\*\*/g, '')
    .trim();
}

/**
 * Extracts clean Chinese speech text from a block of lines:
 * prefers pure Chinese sentence lines if present, otherwise joins Chinese phrases.
 */
export function extractChineseSpeechFromLines(lines: string[]): string {
  const pureChineseLines: string[] = [];
  for (const rawLine of lines) {
    const cleaned = stripRawMarkdown(rawLine);
    const trimmed = cleaned.replace(/^[\d]+[\.\)]\s*|^[-•*]\s*/, '').trim();
    if (HANZI_REGEX.test(trimmed) && !VIET_LATIN_REGEX.test(trimmed)) {
      pureChineseLines.push(trimmed);
    }
  }
  if (pureChineseLines.length > 0) {
    return pureChineseLines.join(' ');
  }

  const joined = lines.map(stripRawMarkdown).join(' ');
  const matches = joined.match(
    /[\u4e00-\u9fff]+(?:[，。！？、；：][\u4e00-\u9fff]+)*/g
  );
  if (!matches) return '';
  const unique: string[] = [];
  for (const m of matches) {
    const clean = m.trim();
    if (clean && !unique.includes(clean)) {
      unique.push(clean);
    }
  }
  return unique.join('，');
}

const SCORE_LINE_REGEX =
  /^(?:💡\s*|⭐\s*|✨\s*)?(?:chấm\s*câu|điểm\s*(?:câu|diễn\s*đạt)?)\s*[:：]\s*(\d+(?:[.,]\d+)?)\s*(?:\/\s*10)?(?:\s*[—–\-:|·]\s*(.+))?$/i;

function parseScoreLine(
  line: string
): Extract<ParsedAiBlock, { kind: 'scoreCard' }> | null {
  const clean = stripRawMarkdown(line);
  const match = clean.match(SCORE_LINE_REGEX);
  if (!match) return null;

  const rawNum = parseFloat(match[1].replace(',', '.'));
  if (!Number.isFinite(rawNum)) return null;
  const scoreValue = Math.max(0, Math.min(10, rawNum > 10 ? rawNum / 10 : rawNum));
  const scoreText =
    Number.isInteger(scoreValue) ? `${scoreValue}.0` : scoreValue.toFixed(1);
  const tier =
    scoreValue >= 8.5 ? 'excellent' : scoreValue >= 6.0 ? 'good' : 'improve';
  const tierLabel =
    tier === 'excellent'
      ? 'Rất tốt'
      : tier === 'good'
        ? 'Khá tốt'
        : 'Cần cải thiện';
  const comment = (match[2] || '').trim() || 'Câu diễn đạt phù hợp ngữ cảnh.';

  return {
    kind: 'scoreCard',
    scoreValue,
    scoreText,
    tier,
    tierLabel,
    comment,
    chineseToSpeak: '',
  };
}

const VIETNAMESE_ONLY_REGEX =
  /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

const PINYIN_TONE_ONLY_REGEX = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/;

export function looksLikeVietnameseLine(line: string): boolean {
  const clean = stripRawMarkdown(line);
  if (VIETNAMESE_ONLY_REGEX.test(clean)) return true;
  if (/\b(không|của|là|với|và|trong|tôi|bạn|mình|đây|rồi|chưa|người|nhà|ăn|uống)\b/i.test(clean)) {
    return true;
  }
  return false;
}

export function looksLikePinyinLine(line: string): boolean {
  const clean = stripRawMarkdown(line);
  if (!clean || HANZI_REGEX.test(clean)) return false;
  if (looksLikeVietnameseLine(clean)) return false;
  return PINYIN_TONE_ONLY_REGEX.test(clean);
}

/**
 * Splits an AI reply into:
 *  - `plain`: clean Vietnamese explanation text (markdown markers stripped)
 *  - `chineseCard`: WarmPaper touch-to-speak Chinese example blocks
 *  - `scoreCard`: highlighted /10 grading card for roleplay feedback lines
 */
export function parseAiMessageBlocks(content: string): ParsedAiBlock[] {
  const normalized = (content || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const rawParagraphs = normalized.split(/\n\s*\n/);
  const logicalGroups: string[][] = [];

  for (const para of rawParagraphs) {
    const lines = para
      .split('\n')
      .map((l) => stripRawMarkdown(l))
      .filter(Boolean);
    if (lines.length === 0) continue;

    let current: string[] = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const isScoreLine = Boolean(parseScoreLine(line));

      if (isScoreLine) {
        if (current.length > 0) {
          logicalGroups.push(current);
          current = [];
        }
        logicalGroups.push([line]);
        continue;
      }

      const startsNewItem = /^(\d+[\.\)]|[-•*])\s+/.test(line);
      const isVietIntroWithColon =
        line.endsWith(':') && looksLikeVietnameseLine(line);
      const currentIsPureIntro =
        current.length > 0 &&
        current[current.length - 1].endsWith(':') &&
        looksLikeVietnameseLine(current[current.length - 1]);

      if (current.length > 0 && startsNewItem) {
        logicalGroups.push(current);
        current = [line];
      } else if (isVietIntroWithColon) {
        if (current.length > 0) {
          logicalGroups.push(current);
        }
        logicalGroups.push([line]);
        current = [];
      } else if (currentIsPureIntro) {
        logicalGroups.push(current);
        current = [line];
      } else {
        current.push(line);
      }
    }
    if (current.length > 0) {
      logicalGroups.push(current);
    }
  }

  return logicalGroups.map((lines) => {
    if (lines.length === 1) {
      const scoreBlock = parseScoreLine(lines[0]);
      if (scoreBlock) return scoreBlock;

      // Single Vietnamese explanation line that mentions Hanzi inline & ends with ':' stays plain text
      if (lines[0].endsWith(':') && looksLikeVietnameseLine(lines[0])) {
        return {
          kind: 'plain',
          lines,
          chineseToSpeak: '',
        };
      }
    }

    const chineseToSpeak = extractChineseSpeechFromLines(lines);
    if (chineseToSpeak.length > 0) {
      return {
        kind: 'chineseCard',
        lines,
        chineseToSpeak,
      };
    }
    return {
      kind: 'plain',
      lines,
      chineseToSpeak: '',
    };
  });
}

/**
 * Extracts all spoken Chinese content from an AI message for the footer quick-listen button.
 */
export function extractAllChineseForPlayback(content: string): string {
  const blocks = parseAiMessageBlocks(content);
  return blocks
    .filter((b): b is Extract<ParsedAiBlock, { kind: 'chineseCard' }> => b.kind === 'chineseCard')
    .map((b) => b.chineseToSpeak)
    .filter(Boolean)
    .join('。');
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { HANZI_DECOMP } from '../../data/hanziDecomposition';
import { HANZI_GLYPH_SIGNATURES } from '../../data/hanziGlyphSignatures';
import { OFFLINE_VOCAB_BY_LEVEL } from '../../data/offlineVocab';
import dialogues from '../../data/listeningDialogues.json';
import sentencePractice from '../../data/sentencePractice.json';
import { findOptimizedHsk1LessonForWord } from '../../data/hsk1OptimizedRoadmap';
import { getOfflineLearnedSet, localKey } from '../../services/storageAndClient';
import { searchVocabulary, sendAiChatMessage } from '../../services/api';
import { UserProfile, VocabSearchItem, VocabWord } from '../../types';
import {
  compareStrokeSignatures,
  encodeStrokesToSignature,
  getExpectedStrokeCount,
  GUIDED_STROKE_CHARACTERS,
  measurePathLength,
  parseSvgPathPoints,
} from '../../utils/handwritingEval';
import {
  buildSpecialtyLesson,
  getCourseMeta,
  getSpecialtyCatalog,
} from '../courses/courseCatalog';

export type DictionaryFilterScope =
  | 'all'
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 'specialty';

export interface DictionaryItem {
  key: string;
  id: number;
  levelNum: number; // 1..6 = HSK, 101..103 = Specialty, 0 = Hanzi/AI extended
  badgeLabel: string;
  lessonPage?: number;
  lessonTitle?: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
  partOfSpeech?: string;
  example?: string | null;
  examplePinyin?: string | null;
  translation?: string | null;
  learned: boolean;
  sourceType: 'hsk' | 'specialty' | 'hanzi_char' | 'ai';
}

export interface HanziCharBreakdown {
  char: string;
  strokeCount: number;
  decomposition: string;
  mnemonicTip: string;
}

export interface DictionaryExampleSentence {
  zh: string;
  pinyin?: string;
  vi: string;
  sourceBadge?: string;
}

export interface DictionaryEntryDetail {
  item: DictionaryItem;
  senses: string[];
  characters: HanziCharBreakdown[];
  totalStrokes: number | null;
  examples: DictionaryExampleSentence[];
  compounds: DictionaryItem[];
}

export interface RadicalSpec {
  radical: string;
  variants: string[];
  nameVi: string;
  meaningVi: string;
  strokes: number;
}

export const COMMON_RADICALS: RadicalSpec[] = [
  { radical: '亻', variants: ['亻', '人'], nameVi: 'Nhân', meaningVi: 'người', strokes: 2 },
  { radical: '氵', variants: ['氵', '水'], nameVi: 'Thủy', meaningVi: 'nước', strokes: 3 },
  { radical: '口', variants: ['口'], nameVi: 'Khẩu', meaningVi: 'miệng, lời nói', strokes: 3 },
  { radical: '扌', variants: ['扌', '手'], nameVi: 'Thủ', meaningVi: 'tay, động tác', strokes: 3 },
  { radical: '木', variants: ['木'], nameVi: 'Mộc', meaningVi: 'cây, gỗ', strokes: 4 },
  { radical: '女', variants: ['女'], nameVi: 'Nữ', meaningVi: 'phụ nữ', strokes: 3 },
  { radical: '讠', variants: ['讠', '言'], nameVi: 'Ngôn', meaningVi: 'ngôn ngữ, nói', strokes: 2 },
  { radical: '忄', variants: ['忄', '心'], nameVi: 'Tâm', meaningVi: 'trái tim, cảm xúc', strokes: 3 },
  { radical: '艹', variants: ['艹', '草'], nameVi: 'Thảo', meaningVi: 'cỏ cây, hoa', strokes: 3 },
  { radical: '宀', variants: ['宀'], nameVi: 'Miên', meaningVi: 'mái nhà', strokes: 3 },
  { radical: '辶', variants: ['辶'], nameVi: 'Sước', meaningVi: 'bước đi, đường', strokes: 3 },
  { radical: '日', variants: ['日'], nameVi: 'Nhật', meaningVi: 'mặt trời, ngày', strokes: 4 },
  { radical: '月', variants: ['月'], nameVi: 'Nguyệt', meaningVi: 'mặt trăng, cơ thể', strokes: 4 },
  { radical: '火', variants: ['火', '灬'], nameVi: 'Hỏa', meaningVi: 'lửa, nhiệt', strokes: 4 },
  { radical: '土', variants: ['土'], nameVi: 'Thổ', meaningVi: 'đất đai', strokes: 3 },
  { radical: '钅', variants: ['钅', '金'], nameVi: 'Kim', meaningVi: 'kim loại, tiền', strokes: 5 },
  { radical: '饣', variants: ['饣', '食'], nameVi: 'Thực', meaningVi: 'ăn uống', strokes: 3 },
  { radical: '纟', variants: ['纟', '糸'], nameVi: 'Mịch', meaningVi: 'sợi tơ, dệt', strokes: 3 },
  { radical: '贝', variants: ['贝'], nameVi: 'Bối', meaningVi: 'tiền bạc, giá trị', strokes: 4 },
  { radical: '车', variants: ['车'], nameVi: 'Xa', meaningVi: 'xe cộ', strokes: 4 },
  { radical: '门', variants: ['门'], nameVi: 'Môn', meaningVi: 'cánh cửa', strokes: 3 },
  { radical: '⺮', variants: ['⺮', '竹'], nameVi: 'Trúc', meaningVi: 'tre trúc', strokes: 6 },
  { radical: '目', variants: ['目'], nameVi: 'Mục', meaningVi: 'con mắt, nhìn', strokes: 5 },
  { radical: '⻊', variants: ['⻊', '足'], nameVi: 'Túc', meaningVi: 'bàn chân', strokes: 7 },
  { radical: '衤', variants: ['衤', '衣'], nameVi: 'Y', meaningVi: 'áo quần', strokes: 5 },
  { radical: '雨', variants: ['雨'], nameVi: 'Vũ', meaningVi: 'mưa, thời tiết', strokes: 8 },
  { radical: '疒', variants: ['疒'], nameVi: 'Nạch', meaningVi: 'bệnh tật', strokes: 5 },
  { radical: '力', variants: ['力'], nameVi: 'Lực', meaningVi: 'sức mạnh', strokes: 2 },
];

const RECENT_HISTORY_PREFIX = '@mocngu/dictRecent_v1:';
const aiCacheKey = (id: number) => localKey(id, 'aiDictCache_v2');
const CJK_CHAR_RX = /[\u4e00-\u9fff]/;

const TONE_VOWEL_MAP: Record<string, string> = {
  ā: 'a', á: 'a', ǎ: 'a', à: 'a',
  ē: 'e', é: 'e', ě: 'e', è: 'e',
  ī: 'i', í: 'i', ǐ: 'i', ì: 'i',
  ō: 'o', ó: 'o', ǒ: 'o', ò: 'o',
  ū: 'u', ú: 'u', ǔ: 'u', ù: 'u',
  ǖ: 'u', ǘ: 'u', ǚ: 'u', ǜ: 'u', ü: 'u', Ü: 'u',
};

export function cleanHanziWord(raw: string): string {
  return (raw || '').split('(')[0].split('（')[0].trim();
}

export function foldTextForSearch(input: string): string {
  let out = '';
  for (const ch of (input || '').trim()) {
    out += TONE_VOWEL_MAP[ch] ?? ch;
  }
  return out
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[0-9]/g, '')
    .replace(/['’.,!?;:()（）\-]/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function compactPinyin(input: string): string {
  return foldTextForSearch(input).replace(/\s+/g, '');
}

interface LocalPoolCache {
  hskOffline: DictionaryItem[];
  specialty: DictionaryItem[];
  byHanzi: Map<string, DictionaryItem>;
  byId: Map<number, DictionaryItem>;
  variants: Map<string, DictionaryItem[]>;
}

let localPoolCache: LocalPoolCache | null = null;


function buildLocalPool(): LocalPoolCache {
  if (localPoolCache) return localPoolCache;

  const hskOffline: DictionaryItem[] = [];
  const specialty: DictionaryItem[] = [];
  const byHanzi = new Map<string, DictionaryItem>();

  for (const lv of [1, 2, 3, 4, 5, 6]) {
    const words = OFFLINE_VOCAB_BY_LEVEL[lv] || [];
    words.forEach((w, idx) => {
      const hanzi = cleanHanziWord(w.hanzi);
      const mapped = lv === 1 ? findOptimizedHsk1LessonForWord(w.hanzi) : null;
      const lessonPage = mapped?.page ?? Math.floor(idx / 15) + 1;
      const item: DictionaryItem = {
        key: `hsk-${lv}-${w.id}-${hanzi}`,
        id: w.id,
        levelNum: lv,
        badgeLabel: `HSK ${lv}`,
        lessonPage,
        lessonTitle: mapped?.fullTitle ?? `Bài ${lessonPage}`,
        hanzi,
        pinyin: w.pinyin,
        meaning: w.meaning,
        example: w.example,
        examplePinyin: w.examplePinyin,
        translation: w.translation,
        learned: false,
        sourceType: 'hsk',
      };
      hskOffline.push(item);
      if (hanzi && !byHanzi.has(hanzi)) {
        byHanzi.set(hanzi, item);
      }
    });
  }

  const emptySet = new Set<number>();
  for (const courseId of [101, 102, 103]) {
    const meta = getCourseMeta(courseId);
    const shortCourseBadge =
      courseId === 101
        ? 'Công xưởng'
        : courseId === 102
          ? 'Xuất nhập khẩu'
          : 'Kế toán';
    const catalog = getSpecialtyCatalog(courseId, emptySet);
    for (const cat of catalog) {
      const page = cat.page;
      const lesson = buildSpecialtyLesson(courseId, page, emptySet);
      if (!lesson) continue;
      for (const w of lesson.words) {
        const hanzi = cleanHanziWord(w.hanzi);
        const item: DictionaryItem = {
          key: `sp-${courseId}-${w.id}-${hanzi}`,
          id: w.id,
          levelNum: courseId,
          badgeLabel: shortCourseBadge,
          lessonPage: page,
          lessonTitle: `${meta?.name || shortCourseBadge} · ${lesson.lessonTitle || `Bài ${page}`}`,
          hanzi,
          pinyin: w.pinyin,
          meaning: w.meaning,
          example: w.example,
          examplePinyin: w.examplePinyin,
          translation: w.translation,
          learned: false,
          sourceType: 'specialty',
        };
        specialty.push(item);
        if (hanzi && !byHanzi.has(hanzi)) {
          byHanzi.set(hanzi, item);
        }
      }
    }
  }

  const variants = new Map<string, DictionaryItem[]>();
  const byId = new Map<number, DictionaryItem>();
  for (const item of [...hskOffline, ...specialty]) {
    byId.set(item.id, item);
    const group = variants.get(item.hanzi) ?? [];
    group.push(item);
    variants.set(item.hanzi, group);
  }
  localPoolCache = { hskOffline, specialty, byHanzi, byId, variants };
  return localPoolCache;
}

export function vocabSearchItemToDictionaryItem(
  hit: VocabSearchItem
): DictionaryItem {
  const hanzi = cleanHanziWord(hit.hanzi);
  const lv = hit.levelNum || 1;
  const isSpec = lv >= 100;
  const badgeLabel = isSpec
    ? lv === 101
      ? 'Công xưởng'
      : lv === 102
        ? 'Xuất nhập khẩu'
        : 'Kế toán'
    : `HSK ${lv}`;
  const item: DictionaryItem = {
    key: `sql-${lv}-${hit.id}-${hanzi}`,
    id: hit.id,
    levelNum: lv,
    badgeLabel,
    lessonPage: hit.lessonPage || 1,
    lessonTitle: hit.lessonTitle || `Bài ${hit.lessonPage || 1}`,
    hanzi,
    pinyin: hit.pinyin || '',
    meaning: hit.meaning || '',
    example: hit.example,
    examplePinyin: hit.examplePinyin,
    translation: hit.translation,
    learned: Boolean(hit.learned),
    sourceType: isSpec ? 'specialty' : 'hsk',
  };
  const mapped = lv === 1 ? findOptimizedHsk1LessonForWord(hit.hanzi) : null;
  return mapped ? { ...item, lessonPage: mapped.page, lessonTitle: mapped.fullTitle } : item;
}

export function vocabWordToDictionaryItem(
  word: VocabWord,
  levelNum = 1
): DictionaryItem {
  const hanzi = cleanHanziWord(word.hanzi);
  const original = buildLocalPool().byId.get(word.id);
  if (original?.hanzi === hanzi) return { ...original, learned: word.learned };
  const isSpec = levelNum >= 100;
  const badgeLabel = isSpec
    ? levelNum === 101
      ? 'Công xưởng'
      : levelNum === 102
        ? 'Xuất nhập khẩu'
        : 'Kế toán'
    : `HSK ${levelNum}`;
  return {
    key: `word-${levelNum}-${word.id}-${hanzi}`,
    id: word.id,
    levelNum,
    badgeLabel,
    hanzi,
    pinyin: word.pinyin || '',
    meaning: word.meaning || '',
    example: word.example,
    examplePinyin: word.examplePinyin,
    translation: word.translation,
    learned: Boolean(word.learned),
    sourceType: isSpec ? 'specialty' : 'hsk',
  };
}

function extractMeaningFromDecompTip(char: string, tip: string): string {
  // Matches "Chiết tự chữ X (nghĩa): ..."
  const match = tip.match(/Chiết tự (?:chữ|bộ)\s+\S+\s*\(([^)]+)\)/i);
  if (match && match[1]) {
    return match[1].trim();
  }
  return `Chữ Hán «${char}»`;
}

// Lookup terms are normalized once per item, including when the notebook is filtered.
export function cleanDictionaryQuery(input: string) {
  const text = input.normalize('NFC').trim();
  return CJK_CHAR_RX.test(text)
    ? text.replace(/[\s。！？、：；，,.!?;:“”"'‘’（）()《》]/g, '')
    : text;
}

function toneKey(text: string) {
  return text.toLowerCase().replace(/u:|v/g, 'ü')
    .replace(/([a-zü]+)([1-5])/g, (_, syllable: string, tone: string) => {
      const marks = ['', '\u0304', '\u0301', '\u030c', '\u0300', ''];
      const primary = syllable.search(/[ae]|ou/);
      const i = primary >= 0 ? primary : Math.max(...[...'iouü'].map(v => syllable.lastIndexOf(v)));
      return i < 0 ? syllable : syllable.slice(0, i+1) + marks[Number(tone)] + syllable.slice(i+1);
    }).normalize('NFC').replace(/[\s'’\-]/g, '');
}

function queryTerms(raw: string) {
  const text = cleanDictionaryQuery(raw);
  const tone = toneKey(text);
  return { text, chinese: CJK_CHAR_RX.test(text), tone, py: compactPinyin(tone),
    lower: text.toLowerCase(), vi: foldTextForSearch(text) };
}

function indexWord(item: DictionaryItem) {
  return {
    tone: toneKey(item.pinyin), py: compactPinyin(item.pinyin),
    lower: item.meaning.toLowerCase(), vi: foldTextForSearch(item.meaning),
    senses: item.meaning.split(/[;,]/).map(foldTextForSearch),
  };
}
const terms = new WeakMap<DictionaryItem, ReturnType<typeof indexWord>>();

function scoreMatch(item: DictionaryItem, q: ReturnType<typeof queryTerms>): number {
  if (!q.text) return 1;
  if (q.chinese) {
    if (item.hanzi === q.text) return 140;
    if (item.hanzi.startsWith(q.text)) return 105;
    return item.hanzi.includes(q.text) ? 92 : 0;
  }
  let word = terms.get(item);
  if (!word) {
    word = indexWord(item);
    terms.set(item, word);
  }
  if (q.tone && word.tone === q.tone) return 130;
  if (word.lower === q.lower) return 125;
  if (q.py && word.py === q.py) return 115;
  if (q.vi && word.senses.includes(q.vi)) return 110;
  if (q.py && word.py.startsWith(q.py)) return 84;
  if (q.vi && word.vi.startsWith(q.vi)) return 82;
  if (q.vi && word.vi.includes(q.vi)) return 68;
  if (q.py.length > 1 && word.py.includes(q.py)) return 60;
  return 0;
}

function inScope(item: DictionaryItem, scope: DictionaryFilterScope) {
  return scope === 'all' || (scope === 'specialty' ? item.levelNum >= 100 : scope === item.levelNum);
}

export function filterNotebook(items: DictionaryItem[], query: string, scope: DictionaryFilterScope) {
  const q = queryTerms(query);
  return items.filter(item => inScope(item, scope) && scoreMatch(item, q) > 0);
}

export function dictionaryIdentity(item: Pick<DictionaryItem, 'id' | 'hanzi'>) {
  return item.id > 0 ? 'word-' + item.id : 'text-' + item.hanzi;
}

// Repair snapshots saved before lesson links and the optimized HSK 1 roadmap existed.
export function resolveDictionaryItem(item: DictionaryItem): DictionaryItem {
  const local = item.id > 0 ? buildLocalPool().byId.get(item.id) : undefined;
  if (!local || local.hanzi !== item.hanzi) return item;
  return { ...local, learned: item.learned };
}

export function otherReadings(item: DictionaryItem) {
  return (buildLocalPool().variants.get(item.hanzi) ?? []).filter(w =>
    w.id !== item.id && (w.meaning !== item.meaning || w.pinyin !== item.pinyin));
}

const charReadings: Record<string, string> = {
  ...Object.fromEntries(GUIDED_STROKE_CHARACTERS.map(w => [w.hanzi, w.pinyin])),
  谢: 'xiè', 爸: 'bà', 妈: 'mā', 哥: 'gē', 姐: 'jiě', 妹: 'mèi', 弟: 'dì',
  木: 'mù', 氵: 'shuǐ', 明: 'míng', 习: 'xí', 唛: 'mài', 逾: 'yú',
};

let meaningsIndex: Map<string, string[]> | undefined;
function charactersWithMeaning(meaning: string) {
  if (!meaningsIndex) {
    meaningsIndex = new Map();
    for (const [ch, [, tip]] of Object.entries(HANZI_DECOMP)) {
      const gloss = extractMeaningFromDecompTip(ch, tip);
      for (const part of new Set([gloss, ...gloss.split(/[;,]/)].map(foldTextForSearch))) {
        if (!part) continue;
        const chars = meaningsIndex.get(part) ?? [];
        chars.push(ch);
        meaningsIndex.set(part, chars);
      }
    }
  }
  return meaningsIndex.get(meaning) ?? [];
}

export async function searchUnifiedDictionary(
  user: UserProfile,
  query: string,
  options: {
    scope?: DictionaryFilterScope;
    specialtyLearned?: Set<number>;
    onlyNotebook?: boolean;
    limit?: number;
  } = {}
): Promise<DictionaryItem[]> {
  const q = queryTerms(query);
  const cleanQ = q.text;
  if (!cleanQ && query.trim()) return [];
  const scope = options.scope ?? 'all';
  const onlyNotebook = Boolean(options.onlyNotebook);
  const limit = options.limit ?? 40;
  const pool = buildLocalPool();
  const resultsMap = new Map<string, { item: DictionaryItem; score: number }>();
  const found = new Set<string>();
  const pushCandidate = (item: DictionaryItem, score: number) => {
    if (!score) return;
    const key = dictionaryIdentity(item);
    if (score >= (resultsMap.get(key)?.score ?? 0)) {
      resultsMap.set(key, { item, score });
      found.add(item.hanzi);
    }
  };

  // Score all local entries before limiting, even when the server returned a partial list.
  if (scope !== 'specialty') {
    const learned = await getOfflineLearnedSet(user.id).catch(() => new Set<number>());
    for (const item of pool.hskOffline) {
      if (!inScope(item, scope) || (onlyNotebook && !learned.has(item.id))) continue;
      const score = scoreMatch(item, q);
      if (score) pushCandidate(learned.has(item.id) ? { ...item, learned: true } : item, score);
    }
    if (!user.isOffline) {
      try {
        const hits = await searchVocabulary(user, cleanQ, {
          level: typeof scope === 'number' ? scope : undefined,
          onlyLearned: onlyNotebook, limit: Math.max(limit, 42),
        });
        for (const hit of hits) {
          const item = vocabSearchItemToDictionaryItem(hit);
          if (inScope(item, scope)) pushCandidate(item, scoreMatch(item, q));
        }
      } catch {
        // Results from the local catalog remain available.
      }
    }
  }
  if (scope === 'all' || scope === 'specialty') {
    for (const item of pool.specialty) {
      const learned = options.specialtyLearned?.has(item.id);
      if (onlyNotebook && !learned) continue;
      const score = scoreMatch(item, q);
      if (score) pushCandidate(learned ? { ...item, learned: true } : item, score);
    }
  }

  // 3. Direct Single-Character Hanzi Etymology Lookup (character data in HANZI_DECOMP)
  if (cleanQ && !onlyNotebook && scope === 'all') {
    const uniqueCjk = Array.from(new Set(cleanQ.match(/[\u4e00-\u9fff]/g) || []));
    for (const ch of uniqueCjk) {
      if (!found.has(ch) && HANZI_DECOMP[ch]) {
        const [decomp, tip] = HANZI_DECOMP[ch];
        const charEntry: DictionaryItem = {
          key: `char-${ch}`,
          id: 0,
          levelNum: 0,
          badgeLabel: 'Hán tự gốc',
          hanzi: ch,
          pinyin: charReadings[ch] ?? '',
          meaning: extractMeaningFromDecompTip(ch, tip),
          example: decomp,
          translation: tip,
          learned: false,
          sourceType: 'hanzi_char',
        };
        pushCandidate(charEntry, cleanQ === ch ? 115 : 74);
      }
    }

    if (resultsMap.size < 6 && q.vi.length >= 2 && !q.chinese) {
      for (const ch of charactersWithMeaning(q.vi).slice(0, 8)) {
        if (found.has(ch)) continue;
        const [decomp, tip] = HANZI_DECOMP[ch];
        pushCandidate({
          key: 'char-' + ch, id: 0, levelNum: 0, badgeLabel: 'Hán tự gốc',
          hanzi: ch, pinyin: charReadings[ch] ?? '', meaning: extractMeaningFromDecompTip(ch, tip),
          example: decomp, translation: tip, learned: false, sourceType: 'hanzi_char',
        }, 72);
      }
    }
  }

  return Array.from(resultsMap.values())
    .sort((a, b) => b.score - a.score || a.item.hanzi.length - b.item.hanzi.length)
    .slice(0, limit)
    .map((entry) => entry.item);
}

/**
 * Curated starter words displayed when the search box is empty.
 */
export function getFeaturedDictionaryItems(
  specialtyLearned?: Set<number>,
  scope: DictionaryFilterScope = 'all'
): DictionaryItem[] {
  const pool = buildLocalPool();
  const spSet = specialtyLearned ?? new Set<number>();
  const picks = ['学习', '朋友', '咖啡', '质量', '发票', '海关', '电脑', '医院'];
  const list: DictionaryItem[] = [];
  for (const hz of picks) {
    const found = pool.byHanzi.get(hz);
    if (found) {
      list.push(
        found.sourceType === 'specialty'
          ? { ...found, learned: spSet.has(found.id) }
          : found
      );
    }
  }
  if (scope === 'all') return list;
  const choices = scope === 'specialty' ? pool.specialty : pool.hskOffline;
  return choices.filter(item => inScope(item, scope)).slice(0, 8);
}

function getStrokeCountSafe(ch: string): number {
  return getExpectedStrokeCount(ch) ?? 0;
}

function countWordStrokes(text: string) {
  const chars = text.match(/[\u3400-\u9fff]/g) ?? [];
  const counts = chars.map(getStrokeCountSafe);
  return counts.length && counts.every(Boolean) ? counts.reduce((a, b) => a + b, 0) : null;
}

/**
 * Looks up characters & vocabulary words containing a given Kangxi radical.
 */
export function searchByRadical(
  radicalSpec: RadicalSpec,
  strokeBucket: 'all' | '1-5' | '6-8' | '9+' = 'all',
  expanded = false
): DictionaryItem[] {
  const pool = buildLocalPool();
  const matchedChars = new Set<string>();

  for (const [ch, [decomp]] of Object.entries(HANZI_DECOMP)) {
    const hasVariant = radicalSpec.variants.some(
      (v) => ch === v || decomp.includes(v)
    );
    if (!hasVariant) continue;

    const strokes = getStrokeCountSafe(ch);
    if (strokeBucket === '1-5' && strokes > 5) continue;
    if (strokeBucket === '6-8' && (strokes < 6 || strokes > 8)) continue;
    if (strokeBucket === '9+' && strokes < 9) continue;

    matchedChars.add(ch);
  }

  const out: DictionaryItem[] = [];
  const seen = new Set<string>();

  // First prioritize HSK & Specialty words containing those radical characters
  for (const item of [...pool.hskOffline, ...pool.specialty]) {
    if (!expanded && out.length >= 28) break;
    const chars = item.hanzi.match(/[\u4e00-\u9fff]/g) || [];
    if (chars.some((c) => matchedChars.has(c)) && !seen.has(item.hanzi)) {
      seen.add(item.hanzi);
      out.push(item);
    }
  }

  // Append standalone Hanzi characters with that radical
  for (const ch of matchedChars) {
    if (!expanded && out.length >= 40) break;
    if (seen.has(ch)) continue;
    const [decomp, tip] = HANZI_DECOMP[ch];
    seen.add(ch);
    out.push({
      key: `rad-char-${ch}`,
      id: 0,
      levelNum: 0,
      badgeLabel: `${getStrokeCountSafe(ch)} nét`,
      hanzi: ch,
      pinyin: charReadings[ch] ?? '',
      meaning: extractMeaningFromDecompTip(ch, tip),
      example: decomp,
      translation: tip,
      learned: false,
      sourceType: 'hanzi_char',
    });
  }

  return out;
}

/**
 * Recognizes hand-drawn SVG stroke paths on the 224x224 canvas and returns top candidate characters.
 */
export function recognizeHandwrittenCandidates(
  svgStrokes: string[],
  canvasSize = 224
): { char: string; meaning: string; score: number }[] {
  if (!svgStrokes.length) return [];

  const scaleTo240 = 240 / canvasSize;
  const parsedStrokes = svgStrokes
    .map((d) =>
      parseSvgPathPoints(d).map((p) => ({
        x: p.x * scaleTo240,
        y: p.y * scaleTo240,
      }))
    )
    .filter((pts) => pts.length >= 2 && measurePathLength(pts) >= 7);

  if (parsedStrokes.length === 0) return [];
  const strokeCount = parsedStrokes.length;
  const userSig = encodeStrokesToSignature(parsedStrokes);
  if (!userSig) return [];

  const pool = buildLocalPool();
  const singleCharMap = new Map<string, string>();
  for (const spec of GUIDED_STROKE_CHARACTERS) {
    singleCharMap.set(spec.hanzi, spec.meaning);
  }
  for (const item of [...pool.hskOffline, ...pool.specialty]) {
    for (const ch of item.hanzi.match(/[\u4e00-\u9fff]/g) || []) {
      if (!singleCharMap.has(ch)) {
        const decompEntry = HANZI_DECOMP[ch];
        const shortVi = decompEntry
          ? extractMeaningFromDecompTip(ch, decompEntry[1])
          : item.meaning.split(/[;,]/)[0].trim();
        singleCharMap.set(ch, shortVi);
      }
    }
  }
  for (const [ch, [, tip]] of Object.entries(HANZI_DECOMP)) {
    if (!singleCharMap.has(ch) && /[\u4e00-\u9fff]/.test(ch)) {
      singleCharMap.set(ch, extractMeaningFromDecompTip(ch, tip));
    }
  }

  const candidates: { char: string; meaning: string; score: number }[] = [];
  for (const [ch, meaning] of singleCharMap.entries()) {
    const refSig = HANZI_GLYPH_SIGNATURES[ch];
    if (!refSig || refSig.length < 6) continue;
    const expected = Math.floor(refSig.length / 6);
    const diff = Math.abs(expected - strokeCount);
    if (diff > 2) continue;

    const { shapeSim, orderSim } = compareStrokeSignatures(userSig, refSig);
    if (shapeSim < 0.36) continue;

    const strokeBonus = diff === 0 ? 14 : diff === 1 ? 7 : 0;
    const score = Math.round(shapeSim * 78 + orderSim * 12 + strokeBonus);
    candidates.push({ char: ch, meaning, score });
  }

  return candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 14);
}

/**
 * Builds rich multi-tab Dictionary Detail Entry (meanings, character-by-character radical breakdown,
 * bilingual examples, and related compound words) in < 2ms.
 */
export function buildDictionaryEntryDetail(
  item: DictionaryItem
): DictionaryEntryDetail {
  const pool = buildLocalPool();

  // 1. Split distinct Vietnamese senses cleanly
  const senses = (item.meaning || '')
    .split(/[;]/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Explain repeated characters once, but count strokes at every position.
  const uniqueChars = Array.from(
    new Set(item.hanzi.match(/[\u4e00-\u9fff]/g) || [])
  );
  const characters: HanziCharBreakdown[] = uniqueChars.map((ch) => {
    const decompPair = HANZI_DECOMP[ch];
    const stCount = getStrokeCountSafe(ch);
    return {
      char: ch,
      strokeCount: stCount,
      decomposition: decompPair
        ? decompPair[0]
        : stCount ? `Chữ Hán thông dụng (${stCount} nét)` : 'Chưa có dữ liệu chiết tự',
      mnemonicTip: decompPair
        ? decompPair[1]
        : `Luyện viết từng nét từ trái sang phải, từ trên xuống dưới để ghi nhớ mặt chữ «${ch}».`,
    };
  });

  // 3. Collect bilingual example sentences (item's own + corpus matches)
  const examples: DictionaryExampleSentence[] = [];
  const seenEx = new Set<string>();

  if (
    item.example &&
    item.translation &&
    item.sourceType !== 'hanzi_char'
  ) {
    seenEx.add(item.example.trim());
    examples.push({
      zh: item.example.trim(),
      pinyin: item.examplePinyin || undefined,
      vi: item.translation.trim(),
      sourceBadge: item.badgeLabel,
    });
  }

  const allKnown = [
    ...pool.specialty,
    ...pool.hskOffline,
  ];

  const multiReading = otherReadings(item).some(w => w.pinyin !== item.pinyin);
  for (const w of allKnown) {
    if (examples.length >= 3) break;
    if (w.hanzi === item.hanzi && w.id !== item.id && (w.pinyin !== item.pinyin || w.meaning !== item.meaning)) continue;
    if (
      w.example &&
      w.translation &&
      w.example.includes(item.hanzi) &&
      (!multiReading || toneKey(w.examplePinyin || '').includes(toneKey(item.pinyin))) &&
      !seenEx.has(w.example.trim())
    ) {
      seenEx.add(w.example.trim());
      examples.push({
        zh: w.example.trim(),
        pinyin: w.examplePinyin || undefined,
        vi: w.translation.trim(),
        sourceBadge: w.badgeLabel,
      });
    }
  }

  // Use existing bilingual lessons for gaps. Avoid assigning an arbitrary reading
  // to a single character found inside an unrelated compound.
  if (!examples.length && !multiReading) {
    for (const topic of sentencePractice) {
      const match = topic.items.find(row => row.tiles.includes(item.hanzi));
      if (match) {
        examples.push({ zh: match.zh, pinyin: match.readings.join(' '), vi: match.vi, sourceBadge: 'Xếp câu' });
        break;
      }
    }
    if (!examples.length && item.hanzi.length >= 2) {
      for (const dialogue of dialogues) {
        const match = dialogue.turns.find(turn => turn.hanzi.includes(item.hanzi));
        if (match) {
          examples.push({ zh: match.hanzi, pinyin: match.pinyin, vi: match.vi, sourceBadge: 'Hội thoại' });
          break;
        }
      }
    }
  }

  // 4. Related compound words sharing any root Hanzi character
  const compounds: DictionaryItem[] = [];
  const seenComp = new Set<string>([item.hanzi]);

  for (const w of allKnown) {
    if (compounds.length >= 8) break;
    if (!w.hanzi || seenComp.has(w.hanzi)) continue;
    if (uniqueChars.some((ch) => w.hanzi.includes(ch))) {
      seenComp.add(w.hanzi);
      compounds.push(w);
    }
  }

  return {
    item,
    senses: senses.length > 0 ? senses : [item.meaning],
    characters,
    totalStrokes: countWordStrokes(item.hanzi),
    examples,
    compounds,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('AI_DICT_TIMEOUT')), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

function validAiEntry(item?: DictionaryItem) {
  return item?.sourceType === 'ai' && typeof item.hanzi === 'string' && CJK_CHAR_RX.test(item.hanzi) &&
    typeof item.pinyin === 'string' && /[a-züāēīōūǖáéíóúǘǎěǐǒǔǚàèìòùǜ]/i.test(item.pinyin) &&
    typeof item.meaning === 'string' && /[a-zđ]/i.test(foldTextForSearch(item.meaning)) &&
    item.meaning.trim() !== item.hanzi;
}

async function readAiDictCache(userId: number): Promise<Record<string, DictionaryItem>> {
  try {
    const raw = await AsyncStorage.getItem(aiCacheKey(userId));
    const value = raw ? JSON.parse(raw) : null;
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

async function writeAiDictCacheEntry(
  userId: number,
  queryKey: string,
  entry: DictionaryItem
): Promise<void> {
  try {
    const cache = await readAiDictCache(userId);
    cache[queryKey] = entry;
    if (entry.hanzi) {
      cache[entry.hanzi] = entry;
    }
    const entries = Object.entries(cache).slice(-80);
    await AsyncStorage.setItem(
      aiCacheKey(userId),
      JSON.stringify(Object.fromEntries(entries))
    );
  } catch {
    // Best effort cache
  }
}

/**
 * Layer 3: AI Dynamic Dictionary Lookup for ANY out-of-HSK word, slang, idiom, or Vietnamese term,
 * with automatic local caching so subsequent lookups are 0ms.
 */
export async function lookupOutOfVocabularyWithAi(
  user: UserProfile,
  rawQuery: string,
  isCurrent: () => boolean = () => true
): Promise<DictionaryItem | null> {
  const trimmed = (rawQuery || '').trim();
  if (!trimmed) return null;

  const cacheKey = trimmed.toLowerCase();
  const cachedMap = await readAiDictCache(user.id);
  if (!isCurrent()) return null;
  if (validAiEntry(cachedMap[cacheKey])) {
    return cachedMap[cacheKey];
  }

  if (user.isOffline) return null;

  try {
    const prompt = `Bạn là Từ điển Trung-Việt chuẩn Hanzii. Hãy tra mục từ "${trimmed}" và chỉ trả lời ĐÚNG 7 dòng theo nhãn sau, tuyệt đối KHÔNG chào hỏi:
CHỮ_HÁN: <từ chữ Hán giản thể chuẩn>
PINYIN: <phiên âm Pinyin có dấu thanh>
TỪ_LOẠI: <Danh từ / Động từ / Tính từ / Cụm từ>
NGHĨA: <các nghĩa tiếng Việt ngắn gọn, cách nhau dấu chấm phẩy>
VÍ_DỤ_ZH: <1 câu ví dụ chữ Hán ngắn gọn tự nhiên>
VÍ_DỤ_PY: <Pinyin câu ví dụ>
VÍ_DỤ_VI: <Nghĩa tiếng Việt câu ví dụ>`;

    const res = await withTimeout(sendAiChatMessage(prompt, []), 8500);
    if (!isCurrent() || res.status !== 'ok') return null;
    const text = res.reply?.trim();
    if (!text) return null;

    const lines = text
      .split(/\r?\n/)
      .map((l) =>
        l
          .replace(/^\s*[-*•\d.)]+\s*/, '')
          .replace(/\*\*/g, '')
          .replace(/`/g, '')
          .trim()
      )
      .filter(Boolean);

    const getTag = (rx: RegExp): string => {
      const hit = lines.find((l) => rx.test(l));
      return hit
        ? hit.replace(rx, '').replace(/^["«“]|["»”]$/g, '').trim()
        : '';
    };

    const hanzi = cleanHanziWord(
      getTag(/^(?:chữ[_\s]*hán|từ[_\s]*vựng|tiếng[_\s]*trung)\s*[:：\-]\s*/i)
    );
    if (!CJK_CHAR_RX.test(hanzi)) return null;

    const pinyin = getTag(/^(?:pinyin|phiên[_\s]*âm)\s*[:：\-]\s*/i);
    const pos = getTag(/^(?:từ[_\s]*loại|loại[_\s]*từ)\s*[:：\-]\s*/i);
    const meaning =
      getTag(/^(?:nghĩa(?:\s*tiếng\s*việt)?|dịch[_\s]*nghĩa)\s*[:：\-]\s*/i);
    const exZh = getTag(/^ví[_\s]*dụ[_\s]*(?:zh|trung|chữ\s*hán)?\s*[:：\-]\s*/i);
    const exPy = getTag(/^ví[_\s]*dụ[_\s]*(?:py|pinyin)\s*[:：\-]\s*/i);
    const exVi = getTag(/^ví[_\s]*dụ[_\s]*(?:vi|việt|nghĩa)\s*[:：\-]\s*/i);

    const item: DictionaryItem = {
      key: `ai-${hanzi}`,
      id: 0,
      levelNum: 0,
      badgeLabel: 'Từ điển mở rộng',
      hanzi,
      pinyin,
      partOfSpeech: pos || undefined,
      meaning,
      example: CJK_CHAR_RX.test(exZh) ? exZh : null,
      examplePinyin: exPy || null,
      translation: exVi || null,
      learned: false,
      sourceType: 'ai',
    };

    if (!validAiEntry(item) || !isCurrent()) return null;
    await writeAiDictCacheEntry(user.id, cacheKey, item);
    return item;
  } catch {
    return null;
  }
}

export async function loadRecentDictionarySearches(
  userId: number
): Promise<DictionaryItem[]> {
  try {
    const raw = await AsyncStorage.getItem(`${RECENT_HISTORY_PREFIX}${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as DictionaryItem[];
      if (Array.isArray(parsed)) return parsed.filter(item => item &&
        typeof item.hanzi === 'string' && typeof item.meaning === 'string' &&
        (item.sourceType !== 'ai' || validAiEntry(item))).map(resolveDictionaryItem);
    }
  } catch {
    // Ignore
  }
  return [];
}

// Keep reads and writes ordered even when the user opens another entry immediately.
const historyQueues = new Map<number, Promise<void>>();
function queueHistory<T>(userId: number, task: () => Promise<T>) {
  const result = (historyQueues.get(userId) ?? Promise.resolve()).then(task);
  const tail = result.then(() => {}, () => {});
  historyQueues.set(userId, tail);
  void tail.then(() => {
    if (historyQueues.get(userId) === tail) historyQueues.delete(userId);
  });
  return result;
}

export function pushRecentDictionarySearch(userId: number, item: DictionaryItem) {
  return queueHistory(userId, async () => {
    const current = await loadRecentDictionarySearches(userId);
    const filtered = current.filter(x => dictionaryIdentity(x) !== dictionaryIdentity(item));
    const next = [item, ...filtered].slice(0, 12);
    await AsyncStorage.setItem(RECENT_HISTORY_PREFIX + userId, JSON.stringify(next));
    return next;
  });
}

export function clearRecentDictionarySearches(userId: number) {
  return queueHistory(userId, () => AsyncStorage.removeItem(RECENT_HISTORY_PREFIX + userId));
}

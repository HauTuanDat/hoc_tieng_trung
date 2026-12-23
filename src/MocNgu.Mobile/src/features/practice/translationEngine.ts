import AsyncStorage from '@react-native-async-storage/async-storage';
import dialogues from '../../data/listeningDialogues.json';
import { OFFLINE_VOCAB_BY_LEVEL } from '../../data/offlineVocab';
import {
  searchVocabulary,
  sendAiChatMessage,
} from '../../services/api';
import { UserProfile, VocabSearchItem } from '../../types';
import {
  buildSpecialtyLesson,
  getSpecialtyCatalog,
} from '../courses/courseCatalog';

export type TranslateDirection = 'zh-vi' | 'vi-zh';

export interface TranslationWordChip {
  id: number;
  levelNum: number;
  hanzi: string;
  pinyin: string;
  meaning: string;
  learned?: boolean;
}

export interface TranslationHistoryItem {
  id: string;
  direction: TranslateDirection;
  sourceText: string;
  translatedText: string;
  pinyin?: string;
  sourceKind?: TranslationResult['sourceKind'];
  saved: boolean;
  createdAt: number;
}

export interface TranslationResult {
  translatedText: string;
  message?: string;
  pinyin?: string;
  effectiveDirection: TranslateDirection;
  autoSwitchedFrom?: TranslateDirection;
  sourceKind: 'exact' | 'sql_vocab' | 'ai' | 'segmented';
  breakdown: TranslationWordChip[];
}

export interface BilingualSeedPhrase {
  zh: string;
  pinyin: string;
  vi: string;
  category: string;
}

export const SAMPLE_PHRASE_CATEGORIES = [
  'Tất cả',
  'Giao tiếp',
  'Mua sắm',
  'Du lịch',
  'Công xưởng',
  'Xuất nhập khẩu',
  'Kế toán',
] as const;

export const QUICK_SAMPLE_PHRASES: BilingualSeedPhrase[] = [
  {
    zh: '你好',
    pinyin: 'Nǐ hǎo',
    vi: 'Xin chào',
    category: 'Giao tiếp',
  },
  {
    zh: '你好吗？我很好，谢谢！',
    pinyin: 'Nǐ hǎo ma? Wǒ hěn hǎo, xièxie!',
    vi: 'Bạn khỏe không? Tôi rất khỏe, cảm ơn!',
    category: 'Giao tiếp',
  },
  {
    zh: '今天天气怎么样？',
    pinyin: 'Jīntiān tiānqì zěnmeyàng?',
    vi: 'Hôm nay thời tiết thế nào?',
    category: 'Giao tiếp',
  },
  {
    zh: '我是越南人，正在学习汉语。',
    pinyin: 'Wǒ shì Yuènánrén, zhèngzài xuéxí Hànyǔ.',
    vi: 'Tôi là người Việt Nam, đang học tiếng Trung.',
    category: 'Giao tiếp',
  },
  {
    zh: '请说慢一点，我还没听懂。',
    pinyin: 'Qǐng shuō màn yìdiǎn, wǒ hái méi tīngdǒng.',
    vi: 'Xin hãy nói chậm một chút, tôi vẫn chưa nghe hiểu.',
    category: 'Giao tiếp',
  },
  {
    zh: '我想买一杯咖啡。',
    pinyin: 'Wǒ xiǎng mǎi yì bēi kāfēi.',
    vi: 'Tôi muốn mua một cốc cà phê.',
    category: 'Mua sắm',
  },
  {
    zh: '这个多少钱？可以便宜一点吗？',
    pinyin: 'Zhège duōshao qián? Kěyǐ piányi yìdiǎn ma?',
    vi: 'Cái này bao nhiêu tiền? Có thể bớt một chút được không?',
    category: 'Mua sắm',
  },
  {
    zh: '我可以试穿一下这件衣服吗？',
    pinyin: 'Wǒ kěyǐ shìchuān yíxià zhè jiàn yīfu ma?',
    vi: 'Tôi có thể mặc thử bộ quần áo này một chút không?',
    category: 'Mua sắm',
  },
  {
    zh: '请问可以用现金或者转账付款吗？',
    pinyin: 'Qǐngwèn kěyǐ yòng xiànjīn huòzhě zhuǎnzhàng fùkuǎn ma?',
    vi: 'Xin hỏi có thể thanh toán bằng tiền mặt hoặc chuyển khoản không?',
    category: 'Mua sắm',
  },
  {
    zh: '请问洗手间在哪里？',
    pinyin: 'Qǐngwèn xǐshǒujiān zài nǎlǐ?',
    vi: 'Xin hỏi nhà vệ sinh ở đâu?',
    category: 'Du lịch',
  },
  {
    zh: '去机场怎么走？坐出租车要多久？',
    pinyin: 'Qù jīchǎng zěnme zǒu? Zuò chūzūchē yào duōjiǔ?',
    vi: 'Đi sân bay đi thế nào? Đi taxi mất bao lâu?',
    category: 'Du lịch',
  },
  {
    zh: '我已经预订了一个房间。',
    pinyin: 'Wǒ yǐjīng yùdìng le yí gè fángjiān.',
    vi: 'Tôi đã đặt trước một phòng rồi.',
    category: 'Du lịch',
  },
  {
    zh: '这批产品明天发货，请检查质量。',
    pinyin: 'Zhè pī chǎnpǐn míngtiān fāhuò, qǐng jiǎnchá zhìliàng.',
    vi: 'Lô hàng này ngày mai xuất xưởng, vui lòng kiểm tra chất lượng.',
    category: 'Công xưởng',
  },
  {
    zh: '机器出问题要马上停机并叫维修。',
    pinyin: 'Jīqì chū wèntí yào mǎshàng tíngjī bìng jiào wéixiū.',
    vi: 'Máy gặp sự cố phải dừng máy ngay và gọi bảo trì.',
    category: 'Công xưởng',
  },
  {
    zh: '不良品要分开放，上班时注意安全。',
    pinyin: 'Bùliángpǐn yào fēnkāi fàng, shàngbān shí zhùyì ānquán.',
    vi: 'Hàng lỗi phải để riêng, khi vào ca chú ý an toàn.',
    category: 'Công xưởng',
  },
  {
    zh: '请开一张商业发票并把提单发给我。',
    pinyin: 'Qǐng kāi yì zhāng shāngyè fāpiào bìng bǎ tídān fā gěi wǒ.',
    vi: 'Vui lòng xuất hóa đơn thương mại và gửi vận đơn cho tôi.',
    category: 'Xuất nhập khẩu',
  },
  {
    zh: '货物已经到海防港口，明天开始清关。',
    pinyin: 'Huòwù yǐjīng dào Hǎifáng gǎngkǒu, míngtiān kāishǐ qīngguān.',
    vi: 'Hàng hóa đã đến cảng Hải Phòng, ngày mai bắt đầu thông quan.',
    category: 'Xuất nhập khẩu',
  },
  {
    zh: '客户需要装箱单和原产地证。',
    pinyin: 'Kèhù xūyào zhuāngxiāngdān hé yuánchǎndì zhèng.',
    vi: 'Khách hàng cần phiếu đóng gói và giấy chứng nhận xuất xứ.',
    category: 'Xuất nhập khẩu',
  },
  {
    zh: '月底我们要结账并提交财务报表。',
    pinyin: 'Yuèdǐ wǒmen yào jiézhàng bìng tíjiāo cáiwù bàobiǎo.',
    vi: 'Cuối tháng chúng ta phải khóa sổ và nộp báo cáo tài chính.',
    category: 'Kế toán',
  },
  {
    zh: '这个报价不含增值税，请和银行对账。',
    pinyin: 'Zhège bàojià bù hán zēngzhíshuì, qǐng hé yínháng duìzhàng.',
    vi: 'Báo giá này chưa gồm thuế VAT, vui lòng đối chiếu với ngân hàng.',
    category: 'Kế toán',
  },
];

// Additional high-frequency conversational & grammatical entries for instant 0ms lookup
const EXTRA_BILINGUAL_SEEDS: { zh: string; pinyin: string; vi: string }[] = [
  { zh: '你好吗？', pinyin: 'Nǐ hǎo ma?', vi: 'Bạn khỏe không?' },
  { zh: '你好吗？', pinyin: 'Nǐ hǎo ma?', vi: 'Bạn có khỏe không?' },
  { zh: '我很好。', pinyin: 'Wǒ hěn hǎo.', vi: 'Tôi rất khỏe.' },
  { zh: '你在哪里？', pinyin: 'Nǐ zài nǎlǐ?', vi: 'Bạn đang ở đâu?' },
  { zh: '我在哪里？', pinyin: 'Wǒ zài nǎlǐ?', vi: 'Tôi đang ở đâu?' },
  { zh: '今天天气真好！', pinyin: 'Jīntiān tiānqì zhēn hǎo!', vi: 'Hôm nay trời đẹp quá!' },
  { zh: '请再说一遍。', pinyin: 'Qǐng zài shuō yí biàn.', vi: 'Vui lòng nói lại một lần nữa.' },
  { zh: '请说慢一点。', pinyin: 'Qǐng shuō màn yìdiǎn.', vi: 'Vui lòng nói chậm một chút.' },
  { zh: '这个词是什么意思？', pinyin: 'Zhège cí shì shénme yìsi?', vi: 'Từ này có nghĩa là gì?' },
  { zh: '这个字怎么读？', pinyin: 'Zhège zì zěnme dú?', vi: 'Chữ này đọc thế nào?' },
  { zh: '谢谢你', pinyin: 'Xièxie nǐ', vi: 'Cảm ơn bạn' },
  { zh: '谢谢', pinyin: 'Xièxie', vi: 'Cảm ơn' },
  { zh: '非常感谢', pinyin: 'Fēicháng gǎnxiè', vi: 'Vô cùng cảm ơn' },
  { zh: '不客气', pinyin: 'Bú kèqi', vi: 'Không có gì' },
  { zh: '对不起', pinyin: 'Duìbuqǐ', vi: 'Xin lỗi' },
  { zh: '没关系', pinyin: 'Méi guānxi', vi: 'Không sao đâu' },
  { zh: '再见', pinyin: 'Zàijiàn', vi: 'Tạm biệt' },
  { zh: '早上好', pinyin: 'Zǎoshang hǎo', vi: 'Chào buổi sáng' },
  { zh: '晚上好', pinyin: 'Wǎnshang hǎo', vi: 'Chào buổi tối' },
  { zh: '晚安', pinyin: 'Wǎn’ān', vi: 'Chúc ngủ ngon' },
  { zh: '很高兴认识你', pinyin: 'Hěn gāoxìng rènshi nǐ', vi: 'Rất vui được làm quen với bạn' },
  { zh: '你叫什么名字？', pinyin: 'Nǐ jiào shénme míngzi?', vi: 'Bạn tên là gì?' },
  { zh: '多少钱？', pinyin: 'Duōshao qián?', vi: 'Bao nhiêu tiền?' },
  { zh: '我听不懂', pinyin: 'Wǒ tīng bù dǒng', vi: 'Tôi nghe không hiểu' },
  { zh: '我知道了', pinyin: 'Wǒ zhīdào le', vi: 'Tôi biết rồi' },
  { zh: '请稍等一下', pinyin: 'Qǐng shāoděng yíxià', vi: 'Xin vui lòng đợi một chút' },
  { zh: '祝你工作顺利', pinyin: 'Zhù nǐ gōngzuò shùnlì', vi: 'Chúc bạn công việc thuận lợi' },
  { zh: '我喜欢学习中文', pinyin: 'Wǒ xǐhuan xuéxí Zhōngwén', vi: 'Tôi thích học tiếng Trung' },
  { zh: '你吃饭了吗？', pinyin: 'Nǐ chīfàn le ma?', vi: 'Bạn ăn cơm chưa?' },
  { zh: '现在几点了？', pinyin: 'Xiànzài jǐ diǎn le?', vi: 'Bây giờ là mấy giờ rồi?' },
  { zh: '明天见', pinyin: 'Míngtiān jiàn', vi: 'Hẹn gặp ngày mai' },
  { zh: '咖啡', pinyin: 'kāfēi', vi: 'cà phê' },
  { zh: '越南', pinyin: 'Yuènán', vi: 'Việt Nam' },
  { zh: '汉语', pinyin: 'Hànyǔ', vi: 'tiếng Trung' },
  { zh: '中文', pinyin: 'Zhōngwén', vi: 'tiếng Trung Quốc' },
];

const STORAGE_KEY_PREFIX = '@mocngu/translationHistory_v1:';
const CJK_REGEX = /[\u4e00-\u9fff\u3400-\u4dbf]/;
const CJK_GLOBAL_REGEX = /[\u4e00-\u9fff\u3400-\u4dbf]/g;
const LATIN_GLOBAL_REGEX = /[a-zA-ZÀ-ỹ]/g;

export function containsChineseCharacters(text: string): boolean {
  return CJK_REGEX.test(text || '');
}

/**
 * Automatically detects whether the user's input is Chinese ('zh-vi')
 * or Vietnamese/Latin ('vi-zh') so they never get stuck translating in the wrong direction.
 */
export function detectInputDirection(
  rawInput: string,
  fallbackDirection: TranslateDirection
): TranslateDirection {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return fallbackDirection;

  const cjkCount = (trimmed.match(CJK_GLOBAL_REGEX) || []).length;
  const latinCount = (trimmed.match(LATIN_GLOBAL_REGEX) || []).length;

  if (cjkCount > 0 && cjkCount >= latinCount * 0.25) {
    return 'zh-vi';
  }
  if (cjkCount === 0 && latinCount >= 1) {
    return 'vi-zh';
  }
  return fallbackDirection;
}

function normalizeLookupKey(text: string): string {
  return (text || '')
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1')
    .replace(/[。！？!?.,，；;：:""''“”‘’（）()【】\[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function foldVietnamese(text: string): string {
  return normalizeLookupKey(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd');
}

interface IndexedWordEntry {
  id: number;
  levelNum: number;
  zh: string;
  vi: string;
  fullVi: string;
  pinyin: string;
}

interface DictIndex {
  zhMap: Map<string, { vi: string; pinyin: string }>;
  viMap: Map<string, { zh: string; pinyin: string }>;
  viFoldMap: Map<string, string | null>;
  zhWordLookup: Map<string, IndexedWordEntry>;
  maxWordLength: number;
}

let cachedDictIndex: DictIndex | null = null;

function cleanHanziHead(rawHanzi: string): string {
  return (rawHanzi || '').split('(')[0].split('（')[0].trim();
}

// Commas inside usage notes, e.g. "hấp dẫn (phim, sách)", do not separate meanings.
function splitMeanings(meaning: string) {
  return (meaning || '')
    .replace(/\([^)]*\)|（[^）]*）/g, ' ')
    .split(/[;,；，]/)
    .map(part => part.trim())
    .filter(Boolean);
}

function sqlWord(item: VocabSearchItem): IndexedWordEntry | null {
  const cleanZh = cleanHanziHead(item.hanzi);
  if (!cleanZh) return null;
  const firstMeaning = splitMeanings(item.meaning)[0];
  const entry: IndexedWordEntry = {
    id: item.id,
    levelNum: item.levelNum || 1,
    zh: cleanZh,
    vi: firstMeaning || item.meaning,
    fullVi: item.meaning,
    pinyin: item.pinyin || '',
  };
  return entry;
}

function getDictIndex(): DictIndex {
  if (cachedDictIndex) return cachedDictIndex;

  const zhMap = new Map<string, { vi: string; pinyin: string }>();
  const viMap = new Map<string, { zh: string; pinyin: string }>();
  const viFoldMap = new Map<string, string | null>();
  const zhWordLookup = new Map<string, IndexedWordEntry>();
  let maxWordLength = 1;

  const registerVietnamese = (vi: string, zh: string, pinyin: string) => {
    const key = normalizeLookupKey(vi);
    if (!key || viMap.has(key)) return;
    viMap.set(key, { zh, pinyin });
    const folded = foldVietnamese(key);
    // A spelling without accents may stand for several unrelated words.
    viFoldMap.set(folded, viFoldMap.has(folded) ? null : key);
  };

  const registerPhrase = (zh: string, pinyin: string, vi: string) => {
    const zhKey = normalizeLookupKey(zh);
    if (zhKey && !zhMap.has(zhKey)) {
      zhMap.set(zhKey, { vi, pinyin });
    }
    registerVietnamese(vi, zh, pinyin);
  };

  for (const phrase of QUICK_SAMPLE_PHRASES) {
    registerPhrase(phrase.zh, phrase.pinyin, phrase.vi);
  }
  for (const seed of EXTRA_BILINGUAL_SEEDS) {
    registerPhrase(seed.zh, seed.pinyin, seed.vi);
    if (seed.zh.length <= 4 && !zhWordLookup.has(seed.zh)) {
      const entry: IndexedWordEntry = {
        id: 0,
        levelNum: 1,
        zh: seed.zh,
        vi: seed.vi,
        fullVi: seed.vi,
        pinyin: seed.pinyin,
      };
      zhWordLookup.set(seed.zh, entry);
      maxWordLength = Math.max(maxWordLength, entry.zh.length);
    }
  }
  for (const dialogue of dialogues) {
    for (const turn of dialogue.turns) {
      registerPhrase(turn.hanzi, turn.pinyin, turn.vi);
    }
  }

  const registerVocabWord = (
    id: number,
    levelNum: number,
    hanzi: string,
    pinyin: string,
    meaning: string,
    example?: string | null,
    examplePinyin?: string | null,
    translation?: string | null
  ) => {
    const cleanZh = cleanHanziHead(hanzi);
    if (!cleanZh) return;
    const rawParts = splitMeanings(meaning);
    const firstMeaning = rawParts[0];

    const zhKey = normalizeLookupKey(cleanZh);
    if (zhKey && !zhMap.has(zhKey)) {
      zhMap.set(zhKey, { vi: meaning, pinyin });
    }
    if (!zhWordLookup.get(cleanZh)?.id) {
      const entry: IndexedWordEntry = {
        id,
        levelNum,
        zh: cleanZh,
        vi: firstMeaning || meaning,
        fullVi: meaning,
        pinyin,
      };
      zhWordLookup.set(cleanZh, entry);
      maxWordLength = Math.max(maxWordLength, entry.zh.length);
    }

    for (const part of rawParts) {
      registerVietnamese(part, cleanZh, pinyin);
    }

    if (example && translation) {
      registerPhrase(example, examplePinyin || '', translation);
    }
  };

  // 1. Index HSK 1-6 offline vocabulary & example sentences
  for (const lv of [1, 2, 3, 4, 5, 6]) {
    const list = OFFLINE_VOCAB_BY_LEVEL[lv] || [];
    for (const w of list) {
      registerVocabWord(
        w.id,
        lv,
        w.hanzi,
        w.pinyin,
        w.meaning,
        w.example,
        w.examplePinyin,
        w.translation
      );
    }
  }

  // 2. Index 3 Specialty Workplace Courses (Công xưởng 101, XNK 102, Kế toán 103 — 270 words across 18 lessons)
  const emptySet = new Set<number>();
  for (const courseId of [101, 102, 103]) {
    const catalog = getSpecialtyCatalog(courseId, emptySet);
    for (const cat of catalog) {
      const lesson = buildSpecialtyLesson(courseId, cat.page, emptySet);
      if (!lesson) continue;
      for (const w of lesson.words) {
        registerVocabWord(
          w.id,
          courseId,
          w.hanzi,
          w.pinyin,
          w.meaning,
          w.example,
          w.examplePinyin,
          w.translation
        );
      }
    }
  }

  cachedDictIndex = {
    zhMap,
    viMap,
    viFoldMap,
    zhWordLookup,
    maxWordLength,
  };
  return cachedDictIndex;
}

function lookupVietnamese(dict: DictIndex, key: string) {
  const exact = dict.viMap.get(key);
  if (exact || !/^[\x00-\x7f]+$/.test(key)) return exact;
  const spelling = dict.viFoldMap.get(key);
  return spelling ? dict.viMap.get(spelling) : undefined;
}

function longestWord(dict: DictIndex, text: string, start: number, extra?: IndexedWordEntry) {
  const max = Math.min(text.length - start, Math.max(dict.maxWordLength, extra?.zh.length ?? 0));
  for (let size = max; size > 0; size--) {
    const part = text.slice(start, start + size);
    if (part === extra?.zh) return extra;
    const word = dict.zhWordLookup.get(part);
    if (word) return word;
  }
}

export function extractChineseWordBreakdown(
  chineseText: string,
  extraItems?: VocabSearchItem[]
): { chips: TranslationWordChip[]; synthesizedPinyin: string } {
  const clean = (chineseText || '').trim();
  if (!clean || !containsChineseCharacters(clean)) {
    return { chips: [], synthesizedPinyin: '' };
  }

  const dict = getDictIndex();
  const extra = extraItems?.map(sqlWord).filter((w): w is IndexedWordEntry => !!w)
    .sort((a, b) => b.zh.length - a.zh.length);
  const chips: TranslationWordChip[] = [];
  const seen = new Set<string>();
  const pinyinParts: string[] = [];

  let i = 0;
  while (i < clean.length) {
    const ch = clean[i];
    if (/\s/.test(ch) || /[，,。！？!?；;：:“”"''‘’（）()、]/.test(ch)) {
      i += 1;
      continue;
    }

    const matched = longestWord(dict, clean, i, extra?.find(w => clean.startsWith(w.zh, i)));
    if (matched) {
      if (matched.pinyin) pinyinParts.push(matched.pinyin);
      if (!seen.has(matched.zh) && chips.length < 8) {
        seen.add(matched.zh);
        chips.push({
          id: matched.id,
          levelNum: matched.levelNum,
          hanzi: matched.zh,
          pinyin: matched.pinyin,
          meaning: matched.vi,
        });
      }
      i += matched.zh.length;
    } else {
      i += 1;
    }
  }

  return {
    chips,
    synthesizedPinyin: pinyinParts.join(' ').trim(),
  };
}

function greedySegmentChineseToVietnamese(
  input: string,
  dict: DictIndex
): { translatedText: string; pinyin: string } | null {
  const clean = input.trim();
  if (!clean) return null;
  const meanings: string[] = [];
  const pinyins: string[] = [];
  let matchedChars = 0;
  let i = 0;
  while (i < clean.length) {
    const ch = clean[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[，,。！？!?；;：:]/.test(ch)) {
      meanings.push(ch === '。' ? '.' : ch.normalize('NFKC'));
      i += 1;
      continue;
    }

    const matched = longestWord(dict, clean, i);
    if (matched) {
      meanings.push(matched.vi);
      if (matched.pinyin) pinyins.push(matched.pinyin);
      matchedChars += matched.zh.length;
      i += matched.zh.length;
    } else {
      meanings.push(ch);
      i += 1;
    }
  }

  if (matchedChars === 0) return null;
  const joined = meanings
    .join(' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const capitalized = joined.charAt(0).toUpperCase() + joined.slice(1);
  return {
    translatedText: capitalized,
    pinyin: pinyins.join(' ').trim(),
  };
}

const VI_PHRASES = new Map<string, [string, string]>([
  ['xin hỏi', ['请问', 'qǐngwèn']],
  ['vui lòng', ['请', 'qǐng']],
  ['làm ơn', ['请', 'qǐng']],
  ['tôi muốn', ['我想', 'wǒ xiǎng']],
  ['tôi cần', ['我需要', 'wǒ xūyào']],
  ['tôi đang', ['我正在', 'wǒ zhèngzài']],
  ['tôi đã', ['我已经', 'wǒ yǐjīng']],
  ['tôi không', ['我不', 'wǒ bù']],
  ['chúng tôi', ['我们', 'wǒmen']],
  ['chúng ta', ['我们', 'wǒmen']],
  ['các bạn', ['你们', 'nǐmen']],
  ['bạn có', ['你有', 'nǐ yǒu']],
  ['bạn có thể', ['你可以', 'nǐ kěyǐ']],
  ['bạn đã', ['你已经', 'nǐ yǐjīng']],
  ['ăn cơm', ['吃饭', 'chīfàn']],
  ['có thể', ['可以', 'kěyǐ']],
  ['bao nhiêu tiền', ['多少钱', 'duōshao qián']],
  ['ở đâu', ['在哪里', 'zài nǎlǐ']],
  ['thế nào', ['怎么样', 'zěnmeyàng']],
  ['rất tốt', ['很好', 'hěn hǎo']],
  ['một chút', ['一点', 'yìdiǎn']],
]);

function offlineSynthesizeVietnameseToChinese(
  input: string,
  dict: DictIndex
): { translatedText: string; pinyin?: string } | null {
  const working = input.trim().normalize('NFC');
  const words = working.replace(/[.,!?，。！？；;：:]/g, ' ').split(/\s+/).filter(Boolean);
  if (!words.length) return null;

  // In a yes/no question, "có" before a verb is a question marker.
  // Keep the possessive verb in "Bạn có sách không?".
  const last = words[words.length - 1].toLowerCase();
  const particle = words.length > 1 && ['không', 'chưa'].includes(last) ? words.pop() : undefined;
  if (particle && words[1]?.toLowerCase() === 'có' &&
      /^(thích|muốn|cần|biết|hiểu|học|ăn|uống|nghe|đọc|viết|nói|đi|đến|xem|mua|bán|làm|nhớ|thấy|rảnh)$/i.test(words[2])) {
    words.splice(1, 1);
  }
  const endIsQuestion = !!particle || /[?？]$/.test(working) || /(?:^|\s)(sao|gì|đâu|nào)$/i.test(working);

  const zhTokens: string[] = [];
  const pyTokens: string[] = [];
  let hits = 0;
  let idx = 0;

  while (idx < words.length) {
    let matchedLen = 0;
    for (let span = Math.min(5, words.length - idx); span >= 1; span--) {
      const sliceRaw = words.slice(idx, idx + span).join(' ');
      const candidate = normalizeLookupKey(sliceRaw);

      const phrase = VI_PHRASES.get(candidate);
      if (phrase) {
        zhTokens.push(phrase[0]);
        pyTokens.push(phrase[1]);
        hits++;
        matchedLen = span;
        break;
      }

      const hit = lookupVietnamese(dict, candidate);
      if (hit) {
        zhTokens.push(hit.zh);
        if (hit.pinyin) pyTokens.push(hit.pinyin);
        hits += 1;
        matchedLen = span;
        break;
      }
    }

    if (matchedLen > 0) {
      idx += matchedLen;
    } else {
      zhTokens.push(words[idx]);
      idx += 1;
    }
  }

  if (hits === 0) return null;
  let out = zhTokens.join('');
  if (particle && !/[吗？?]$/.test(out)) {
    const addLe = last === 'chưa' && !out.endsWith('了');
    out += addLe ? '了吗' : '吗';
    pyTokens.push(addLe ? 'le ma' : 'ma');
  }
  if (endIsQuestion && !/[？?]$/.test(out)) {
    out += '？';
  }
  return {
    translatedText: out,
    pinyin: pyTokens.join(' ').trim() || undefined,
  };
}

/**
 * Hardened parser that strips qwen2.5 TutorPrompt conversational greetings,
 * markdown bullets, and validates target-language script accurately.
 */
export function parseAiTranslationReply(
  reply: string,
  direction: TranslateDirection,
  sourceInput: string
): { translatedText: string; pinyin?: string } | null {
  const rawLines = (reply || '')
    .split(/\r?\n/)
    .map((l) =>
      l
        .replace(/^\s*[-*•\d.)]+\s*/, '')
        .replace(/\*\*/g, '')
        .replace(/`/g, '')
        .trim()
    )
    .filter(Boolean);

  if (rawLines.length === 0) return null;

  const isChatterLine = (line: string): boolean =>
    /^(xin\s*chào|chào\s*bạn|dưới\s*đây\s*là|đây\s*là\s*bản\s*dịch|tất\s*nhiên|câu\s*(tiếng\s*(trung|việt)\s*)?(này|trên|của\s*bạn)|hy\s*vọng|nếu\s*bạn\s*(cần|có)|lưu\s*ý\s*[:：]|giải\s*thích\s*[:：])/i.test(
      line
    );

  let labeledTrans = '';
  let labeledPinyin = '';

  for (const line of rawLines) {
    const transMatch = line.match(
      /^(?:bản[_\s]*dịch|dịch(?:\s*nghĩa)?|nghĩa(?:\s*tiếng\s*việt)?|tiếng\s*trung(?:\s*giản\s*thể)?|chữ\s*hán|tiếng\s*việt|kết\s*quả)\s*[:：\-]\s*(.+)$/i
    );
    if (transMatch && !labeledTrans) {
      labeledTrans = transMatch[1].replace(/^["«“]|["»”]$/g, '').trim();
      continue;
    }

    const pyMatch = line.match(/^(?:pinyin|phiên\s*âm)\s*[:：\-]\s*(.+)$/i);
    if (pyMatch && !labeledPinyin) {
      labeledPinyin = pyMatch[1]
        .replace(/^["(（\[]|[")）\]]$/g, '')
        .trim();
    }
  }

  const cleanLines = rawLines.filter(
    (l) =>
      !isChatterLine(l) &&
      !/^(?:pinyin|phiên\s*âm)\s*[:：\-]/i.test(l)
  );

  if (direction === 'vi-zh') {
    // Must extract genuine Chinese characters for vi -> zh
    let candidate = labeledTrans;
    if (!containsChineseCharacters(candidate)) {
      candidate =
        cleanLines.find((l) => containsChineseCharacters(l)) ||
        rawLines.find((l) => containsChineseCharacters(l)) ||
        '';
    }
    if (!containsChineseCharacters(candidate)) {
      return null;
    }

    // Strip inline "(pinyin)" or " - Vietnamese gloss" that qwen2.5 sometimes appends
    const inlineParen = candidate.match(/^(.+?[\u4e00-\u9fff][。！？!?]?)\s*[（(]([a-zA-ZāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüÜ\s,.?!']+)[)）]/);
    if (inlineParen) {
      candidate = inlineParen[1].trim();
      if (!labeledPinyin) {
        labeledPinyin = inlineParen[2].trim();
      }
    }
    candidate = candidate
      .replace(/^(?:chữ\s*hán|tiếng\s*trung|bản[_\s]*dịch|dịch)\s*[:：\-]\s*/i, '')
      .split(/\s+[-–—]\s+(?=[A-ZÀ-Ỹa-zà-ỹ])/)[0]
      .replace(/^["«“]|["»”]$/g, '')
      .trim();

    if (!labeledPinyin) {
      const pyLine = cleanLines.find(
        (l) =>
          !containsChineseCharacters(l) &&
          /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(l)
      );
      if (pyLine) {
        labeledPinyin = pyLine.replace(/^[（(\[]|[）)\]]$/g, '').trim();
      }
    }

    return containsChineseCharacters(candidate)
      ? { translatedText: candidate, pinyin: labeledPinyin || undefined }
      : null;
  }

  // direction === 'zh-vi'
  let viCandidate = labeledTrans;
  if (!viCandidate || containsChineseCharacters(viCandidate)) {
    // Check if a line has "汉字 - Nghĩa tiếng Việt" format
    for (const line of cleanLines) {
      const strippedLabel = line
        .replace(/^(?:bản[_\s]*dịch|dịch|nghĩa(?:\s*tiếng\s*việt)?)\s*[:：\-]\s*/i, '')
        .trim();
      if (!containsChineseCharacters(strippedLabel) && strippedLabel.length > 0) {
        // Skip pure Pinyin lines when looking for Vietnamese translation
        const looksLikeOnlyPinyin =
          /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(strippedLabel) &&
          !/[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹđĐ]/i.test(
            strippedLabel
          );
        if (!looksLikeOnlyPinyin) {
          viCandidate = strippedLabel;
          break;
        }
      }
      const splitAfterZh = strippedLabel.match(
        /[\u4e00-\u9fff][）)]?\s*[:：\-–—]\s*([^-\u4e00-\u9fff]+)$/
      );
      if (splitAfterZh && splitAfterZh[1].trim()) {
        viCandidate = splitAfterZh[1].trim();
        break;
      }
    }
  }

  viCandidate = (viCandidate || '')
    .replace(/^["«“]|["»”]$/g, '')
    .trim();

  if (!viCandidate || viCandidate === sourceInput.trim() || containsChineseCharacters(viCandidate)) {
    return null;
  }

  if (!labeledPinyin) {
    const pyLine = rawLines.find(
      (l) =>
        !containsChineseCharacters(l) && !l.includes(viCandidate) &&
        /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(l)
    );
    if (pyLine) {
      labeledPinyin = pyLine
        .replace(/^(?:pinyin|phiên\s*âm)\s*[:：\-]\s*/i, '')
        .replace(/^[（(\[]|[）)\]]$/g, '')
        .trim();
    }
  }

  return {
    translatedText: viCandidate,
    pinyin: labeledPinyin || undefined,
  };
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('TRANSLATE_TIMEOUT')), timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function tryExactSqlVocabLookup(
  user: UserProfile,
  trimmed: string,
  direction: TranslateDirection
): Promise<{
  translatedText: string;
  pinyin?: string;
  matchedItems: VocabSearchItem[];
} | null> {
  if (user.isOffline) return null;

  const isShortQuery =
    direction === 'zh-vi'
      ? trimmed.length <= 8 && !/[，,。！？!?]/.test(trimmed)
      : trimmed.split(/\s+/).length <= 4 && !/[.,!?]/.test(trimmed);

  if (!isShortQuery) return null;

  try {
    const items = await withTimeout(
      searchVocabulary(user, trimmed, { limit: 15 }),
      2800
    );
    if (!items.length) return null;

    const key = normalizeLookupKey(trimmed);

    if (direction === 'zh-vi') {
      const exact = items.find(
        (it) => normalizeLookupKey(cleanHanziHead(it.hanzi)) === key
      );
      if (exact) {
        return {
          translatedText: exact.meaning,
          pinyin: exact.pinyin || undefined,
          matchedItems: [exact],
        };
      }
    } else {
      const exact = items.find((it) => {
        const parts = splitMeanings(it.meaning);
        return parts.some((p) => normalizeLookupKey(p) === key);
      });
      if (exact) {
        return {
          translatedText: cleanHanziHead(exact.hanzi),
          pinyin: exact.pinyin || undefined,
          matchedItems: [exact],
        };
      }
    }
  } catch {
    // Ignore transient search API failure
  }
  return null;
}

export async function translateTextBilingual(
  user: UserProfile,
  rawInput: string,
  requestedDirection: TranslateDirection,
  options?: { autoDetect?: boolean; isCurrent?: () => boolean }
): Promise<TranslationResult> {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return {
      translatedText: '',
      effectiveDirection: requestedDirection,
      sourceKind: 'exact',
      breakdown: [],
    };
  }

  const autoDetect = options?.autoDetect !== false;
  const effectiveDirection = autoDetect
    ? detectInputDirection(trimmed, requestedDirection)
    : requestedDirection;
  const autoSwitchedFrom =
    effectiveDirection !== requestedDirection ? requestedDirection : undefined;

  const dict = getDictIndex();
  const finalizeResult = (
    translatedText: string,
    pinyin: string | undefined,
    sourceKind: TranslationResult['sourceKind'],
    extraItems?: VocabSearchItem[]
  ): TranslationResult => {
    const chineseSentence =
      effectiveDirection === 'zh-vi' ? trimmed : translatedText;
    const { chips, synthesizedPinyin } = extractChineseWordBreakdown(
      chineseSentence,
      extraItems
    );

    return {
      translatedText,
      pinyin: pinyin || synthesizedPinyin || undefined,
      effectiveDirection,
      autoSwitchedFrom,
      sourceKind,
      breakdown: chips,
    };
  };

  const lookupLine = (line: string) => {
    const key = normalizeLookupKey(line);
    if (effectiveDirection === 'zh-vi') {
      const hit = dict.zhMap.get(key);
      return hit && { text: hit.vi, pinyin: hit.pinyin };
    }
    const hit = lookupVietnamese(dict, key);
    return hit && { text: hit.zh, pinyin: hit.pinyin };
  };

  // Translate pasted dialogue lines locally only when every line is known.
  const lines = trimmed.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const matches = lines.map(lookupLine);
  if (matches.every(hit => !!hit)) {
    return finalizeResult(
      matches.map(hit => hit.text).join('\n'),
      matches.every(hit => hit.pinyin) ? matches.map(hit => hit.pinyin).join('\n') : undefined,
      'exact'
    );
  }

  // Only query online vocabulary for a short, unknown term.
  const sqlHit = await tryExactSqlVocabLookup(user, trimmed, effectiveDirection);
  if (options?.isCurrent?.() === false) {
    return { translatedText: '', effectiveDirection, sourceKind: 'segmented', breakdown: [] };
  }
  if (sqlHit) {
    return finalizeResult(
      sqlHit.translatedText,
      sqlHit.pinyin,
      'sql_vocab',
      sqlHit.matchedItems
    );
  }

  // 3. Online AI Translation (hardened prompt + strict parser + 8.5s timeout guard)
  if (!user.isOffline) {
    try {
      const prompt =
        effectiveDirection === 'zh-vi'
          ? `Bạn đang ở chế độ máy dịch Trung-Việt. Chỉ trả lời ĐÚNG 2 dòng theo mẫu sau, tuyệt đối KHÔNG chào hỏi, KHÔNG giải thích thêm:\nBẢN_DỊCH: <nghĩa tiếng Việt tự nhiên, chính xác>\nPINYIN: <phiên âm Pinyin có dấu thanh của câu gốc>\nCâu tiếng Trung cần dịch: "${trimmed}"`
          : `Bạn đang ở chế độ máy dịch Việt-Trung. Chỉ trả lời ĐÚNG 2 dòng theo mẫu sau, tuyệt đối KHÔNG chào hỏi, KHÔNG giải thích thêm:\nBẢN_DỊCH: <câu chữ Hán giản thể tự nhiên, chính xác>\nPINYIN: <phiên âm Pinyin có dấu thanh>\nCâu tiếng Việt cần dịch: "${trimmed}"`;

      const res = await withTimeout(sendAiChatMessage(prompt, []), 8500);
      // The chat endpoint also returns HTTP 200 for an unavailable service.
      const text = res.status === 'ok' ? res.reply?.trim() : undefined;
      if (text) {
        const parsed = parseAiTranslationReply(
          text,
          effectiveDirection,
          trimmed
        );
        if (parsed && parsed.translatedText) {
          return finalizeResult(
            parsed.translatedText,
            parsed.pinyin,
            'ai'
          );
        }
      }
    } catch {
      // Fall through cleanly to dictionary/clause segmentation
    }
  }

  // 4. Smart Offline / Fallback Dictionary & Clause Segmentation
  if (effectiveDirection === 'zh-vi') {
    const seg = greedySegmentChineseToVietnamese(trimmed, dict);
    if (seg) {
      return finalizeResult(seg.translatedText, seg.pinyin, 'segmented');
    }
  } else {
    const seg = offlineSynthesizeVietnameseToChinese(trimmed, dict);
    if (seg) {
      return finalizeResult(seg.translatedText, seg.pinyin, 'segmented');
    }
  }

  return {
    translatedText: '',
    message: 'Chưa tìm thấy bản dịch. Hãy kiểm tra dấu, thử cụm ngắn hơn hoặc kết nối mạng để dịch bằng AI.',
    effectiveDirection,
    autoSwitchedFrom,
    sourceKind: 'segmented',
    breakdown: [],
  };
}

export function limitTranslationHistory(items: TranslationHistoryItem[]) {
  let recent = 0;
  return items.filter(item => item.saved || ++recent <= 30);
}

export async function loadTranslationHistory(
  userId: number
): Promise<TranslationHistoryItem[]> {
  try {
    const raw = await AsyncStorage.getItem(`${STORAGE_KEY_PREFIX}${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as TranslationHistoryItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter(item => !item.id.startsWith('seed-'));
      }
    }
  } catch {
    // Ignore storage read error
  }
  return [];
}

export async function saveTranslationHistory(
  userId: number,
  items: TranslationHistoryItem[]
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      `${STORAGE_KEY_PREFIX}${userId}`,
      JSON.stringify(limitTranslationHistory(items))
    );
  } catch {
    // Ignore storage write error
  }
}

import { ImageSourcePropType } from 'react-native';
import { VocabWord } from '../../types';
import arenaSentences from '../../data/arenaSentences.json';

const examples: Readonly<Record<string, string>> = arenaSentences;

export const ARENA_HERO_BG: ImageSourcePropType = require('../../../assets/arena/arena-hero.jpg');
export const ARENA_COURT_BG: ImageSourcePropType = require('../../../assets/arena/arena-court.jpg');
export const ARENA_BATTLE_PORTRAIT_BG: ImageSourcePropType = require('../../../assets/arena/arena-battle-portrait.jpg');
export const ARENA_GATE_BANNER_BG: ImageSourcePropType = require('../../../assets/arena/arena-gate-banner.jpg');
export const FIRE_CLAW_FX: ImageSourcePropType = require('../../../assets/arena/fire-claw.png');

export interface CompanionMeta {
  id: string;
  name: string;
  role: string;
  skillName: string;
  elementEmoji: string;
  passiveShort: string;
  ultimateDesc: string;
  ultimateColor: string;
  ultimateBurstDmg: number;
  baseAtk: number;
  baseDef: number;
  baseHp: number;
  accent: string;
  softBg: string;
  facesRight: boolean;
  thumbnail: ImageSourcePropType;
  sprite: ImageSourcePropType;
}

export function hasBattleModel(id: string): id is 'Bong' | 'ForestStag' {
  return id === 'Bong' || id === 'ForestStag';
}

// Official 7 Companions: Bông Hộ Vệ + 6 Arena Companions synced with Desktop Models/ArenaCompanion.cs
export const COMPANIONS: CompanionMeta[] = [
  {
    id: 'Bong',
    name: 'Bông Hộ Vệ',
    role: 'Linh thú Mộc Ngữ · Đồng hành',
    skillName: 'Trảo Sao Chăm Chỉ',
    elementEmoji: '⭐',
    passiveShort: 'Thắng trận thưởng thêm +2 ⭐',
    ultimateDesc: 'Gây 24 DMG sao vàng & hồi +8 HP',
    ultimateColor: '#F59E0B',
    ultimateBurstDmg: 24,
    baseAtk: 74,
    baseDef: 76,
    baseHp: 82,
    accent: '#D97706',
    softBg: '#FFF7E0',
    facesRight: true,
    thumbnail: require('../../../assets/arena/pet-bong-thumb.png'),
    sprite: require('../../../assets/arena/pet-bong-hd.png'),
  },
  {
    id: 'FireFox',
    name: 'Hỏa Hồ Ly',
    role: 'Hệ Lửa · Nhanh nhẹn',
    skillName: 'Hỏa Trảo Liên Kích',
    elementEmoji: '🔥',
    passiveShort: 'Combo ≥ 3 tăng thêm +6 DMG chí mạng',
    ultimateDesc: 'Bùng nổ hỏa trảo gây 28 DMG',
    ultimateColor: '#EF4444',
    ultimateBurstDmg: 28,
    baseAtk: 92,
    baseDef: 62,
    baseHp: 74,
    accent: '#B42E0E',
    softBg: '#FFF1E6',
    facesRight: true,
    thumbnail: require('../../../assets/arena/pet-firefox-thumb.png'),
    sprite: require('../../../assets/arena/pet-firefox-hd.png'),
  },
  {
    id: 'WaterDragon',
    name: 'Thủy Long',
    role: 'Hệ Nước · Phòng thủ',
    skillName: 'Thủy Long Xung Kích',
    elementEmoji: '💧',
    passiveShort: 'Khiên nước: đòn phản công gây ít sát thương hơn',
    ultimateDesc: 'Sóng thủy triều gây 22 DMG & hồi +10 HP',
    ultimateColor: '#0EA5E9',
    ultimateBurstDmg: 22,
    baseAtk: 70,
    baseDef: 92,
    baseHp: 84,
    accent: '#0369A1',
    softBg: '#E6F5FF',
    facesRight: false,
    thumbnail: require('../../../assets/arena/pet-waterdragon-thumb.png'),
    sprite: require('../../../assets/arena/pet-waterdragon-hd.png'),
  },
  {
    id: 'IceWolf',
    name: 'Băng Lang',
    role: 'Hệ Băng · Khống chế',
    skillName: 'Băng Nha Phá Trận',
    elementEmoji: '❄️',
    passiveShort: 'Đóng băng giờ: +3s mỗi câu (18s)',
    ultimateDesc: 'Mưa băng 24 DMG & cộng +5s câu hiện tại',
    ultimateColor: '#38BDF8',
    ultimateBurstDmg: 24,
    baseAtk: 78,
    baseDef: 74,
    baseHp: 76,
    accent: '#1D4ED8',
    softBg: '#ECF2FF',
    facesRight: true,
    thumbnail: require('../../../assets/arena/pet-icewolf-thumb.png'),
    sprite: require('../../../assets/arena/pet-icewolf-hd.png'),
  },
  {
    id: 'GoldPhoenix',
    name: 'Kim Phượng',
    role: 'Hệ Ánh Sáng · Hỗ trợ',
    skillName: 'Kim Vũ Quang Diệm',
    elementEmoji: '✨',
    passiveShort: '1 lần/trận trợ giúp 50/50 bỏ 2 đáp án sai',
    ultimateDesc: 'Quang diệm 26 DMG & hồi lại 50/50',
    ultimateColor: '#EAB308',
    ultimateBurstDmg: 26,
    baseAtk: 84,
    baseDef: 72,
    baseHp: 80,
    accent: '#9A4A06',
    softBg: '#FEF7E0',
    facesRight: true,
    thumbnail: require('../../../assets/arena/pet-goldphoenix-thumb.png'),
    sprite: require('../../../assets/arena/pet-goldphoenix-hd.png'),
  },
  {
    id: 'ForestStag',
    name: 'Lộc Linh',
    role: 'Hệ Mộc · Hồi phục',
    skillName: 'Mộc Linh Xung Phong',
    elementEmoji: '🌿',
    passiveShort: 'Đúng chuỗi 3 câu tự hồi +10 HP',
    ultimateDesc: 'Mộc linh gây 20 DMG & hồi +18 HP',
    ultimateColor: '#22C55E',
    ultimateBurstDmg: 20,
    baseAtk: 68,
    baseDef: 80,
    baseHp: 94,
    accent: '#085838',
    softBg: '#E7F8EE',
    facesRight: false,
    thumbnail: require('../../../assets/arena/pet-foreststag-thumb.png'),
    sprite: require('../../../assets/arena/pet-foreststag-hd.png'),
  },
  {
    id: 'ShadowCat',
    name: 'Ảnh Miêu',
    role: 'Hệ Bóng Tối · Linh hoạt',
    skillName: 'Ảnh Trảo Tốc Kích',
    elementEmoji: '🌙',
    passiveShort: '1 lần/trận né hoàn toàn đòn phản công đầu',
    ultimateDesc: 'Ảnh trảo 26 DMG & nạp lại khiên Né Đòn',
    ultimateColor: '#8B5CF6',
    ultimateBurstDmg: 26,
    baseAtk: 86,
    baseDef: 78,
    baseHp: 72,
    accent: '#5B21B6',
    softBg: '#F3EBFF',
    facesRight: false,
    thumbnail: require('../../../assets/arena/pet-shadowcat-thumb.png'),
    sprite: require('../../../assets/arena/pet-shadowcat-hd.png'),
  },
];

export type QuizBattleMode = 'Mixed' | QuestionKind;

export type QuestionKind =
  | 'Cloze'
  | 'HanziToPinyin'
  | 'HanziToMeaning'
  | 'MeaningToHanzi'
  | 'ListeningToMeaning'
  | 'PinyinToMeaning';

export type ArenaPeriod = 'week' | 'month' | 'all';

export interface ArenaDamagePopup {
  side: 'player' | 'bot';
  text: string;
  crit?: boolean;
}

export interface BattleModeConfig {
  mode: QuizBattleMode;
  tag: string;
  title: string;
  desc: string;
  accent: string;
  bg: string;
  border: string;
}

// WCAG AA >= 4.5:1 text accents on pastel surfaces
export const BATTLE_MODES: BattleModeConfig[] = [
  {
    mode: 'Mixed',
    tag: 'TỔNG HỢP',
    title: 'Thử thách tổng hợp',
    desc: 'Đổi dạng mỗi lượt · Chữ Hán, nghĩa, Pinyin và điền từ',
    accent: '#075985',
    bg: '#ECF8FF',
    border: '#B8E3F9',
  },
  {
    mode: 'Cloze',
    tag: 'NGỮ CẢNH',
    title: 'Điền từ vào câu',
    desc: 'Dựa vào nghĩa gợi ý để hoàn thành câu tiếng Trung',
    accent: '#9D174D',
    bg: '#FFF1F5',
    border: '#FBCFE8',
  },
  {
    mode: 'HanziToPinyin',
    tag: 'CÁCH ĐỌC',
    title: 'Chọn Pinyin',
    desc: 'Nhìn chữ Hán, chọn cách đọc đúng dấu thanh',
    accent: '#115E59',
    bg: '#F0FDFA',
    border: '#99F6E4',
  },
  {
    mode: 'HanziToMeaning',
    tag: 'CHỮ HÁN',
    title: 'Đấu Nhanh Chữ Hán',
    desc: 'Nhìn chữ Hán, chạm nhanh nghĩa Việt',
    accent: '#085838',
    bg: '#ECF8F1',
    border: '#CBE7D7',
  },
  {
    mode: 'MeaningToHanzi',
    tag: 'PHẢN XẠ TỪ',
    title: 'Truy Tìm Chữ Hán',
    desc: 'Đọc nghĩa Việt, chọn đúng mặt chữ',
    accent: '#1E4FAD',
    bg: '#EFF5FF',
    border: '#CDDEFA',
  },
  {
    mode: 'ListeningToMeaning',
    tag: 'THÍNH ÂM',
    title: 'Nghe Âm Đối Quyết',
    desc: 'Nghe phát âm và chọn từ tiếng Trung',
    accent: '#9A4A06',
    bg: '#FFF6EA',
    border: '#F3DAB5',
  },
  {
    mode: 'PinyinToMeaning',
    tag: 'PHIÊN ÂM',
    title: 'Đọc Pinyin',
    desc: 'Đọc phiên âm và chọn nghĩa tiếng Việt',
    accent: '#5B21B6',
    bg: '#F5EFFD',
    border: '#DBC9FA',
  },
];

export interface ArenaQuestion {
  kind: QuestionKind;
  word: VocabWord;
  instruction: string;
  prompt: string;
  subHint: string;
  options: string[];
  correctIndex: number;
  isAudioMode: boolean;
}

export const ROUND_LIMIT = 10;
export const RANKED_QUESTION_SECONDS = 15;
export const MAX_HP = 100;
export const PLAYER_DMG_ON_MISTAKE = 25;
export const WATER_SHIELD_DMG = 15;
export const ULTIMATE_MAX_CHARGE = 3;
export const BASE_BOT_DMG = 10;
export const CRIT_BOT_DMG = 14;

export function getCompanionCombatStats(pet: CompanionMeta, bonusHp = 0, bonusDamage = 0) {
  const starter = COMPANIONS[0];
  return {
    hp: MAX_HP + pet.baseHp - starter.baseHp + bonusHp,
    attack: BASE_BOT_DMG + Math.round((pet.baseAtk - starter.baseAtk) / 5) + bonusDamage,
    defense: pet.baseDef,
  };
}

export function getCounterDamage(attacker: CompanionMeta, defender: CompanionMeta) {
  const base = defender.id === 'WaterDragon' ? WATER_SHIELD_DMG : PLAYER_DMG_ON_MISTAKE;
  return Math.max(5, base + Math.round((attacker.baseAtk - COMPANIONS[0].baseAtk) / 5)
    - Math.round((defender.baseDef - COMPANIONS[0].baseDef) / 5));
}

export function makeGuidHex(): string {
  const hex = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 32; i++) {
    out += hex[Math.floor(Math.random() * 16)];
  }
  return out;
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

const mixedKinds: QuestionKind[] = [
  'Cloze', 'HanziToMeaning', 'MeaningToHanzi', 'HanziToPinyin', 'PinyinToMeaning',
];

function clean(text?: string | null) {
  return (text ?? '').normalize().trim().replace(/\s+/g, ' ');
}

function gapSentence(word: VocabWord) {
  const sentences = [examples[word.hanzi], clean(word.example)].filter(Boolean);
  for (const sentence of shuffleArray(sentences)) {
    const parts = sentence.split(word.hanzi);
    if (parts.length === 2 && sentence.length <= 24 && /[\u3400-\u9fff]/.test(parts.join(''))) {
      return parts.join('___');
    }
  }
  return '';
}

function readingKey(word: VocabWord) {
  return word.pinyin.toLowerCase().replace(/\s/g, '');
}

function glosses(word: VocabWord) {
  return word.meaning.toLowerCase().split(/\s*[,;/]\s*/).filter(Boolean);
}

function makeQuestion(
  word: VocabWord,
  kind: QuestionKind,
  pool: VocabWord[]
): ArenaQuestion | null {
  const audio = kind === 'ListeningToMeaning';
  const characters = audio || kind === 'MeaningToHanzi' || kind === 'Cloze';
  const reading = kind === 'HanziToPinyin';
  const bySound = audio || kind === 'PinyinToMeaning';
  if ((reading || kind === 'PinyinToMeaning') && !word.pinyin) return null;
  const prompt = kind === 'Cloze' ? gapSentence(word)
    : kind === 'MeaningToHanzi' ? word.meaning
    : kind === 'PinyinToMeaning' ? word.pinyin
    : audio ? 'Chạm để nghe phát âm' : word.hanzi;
  if (!prompt) return null;

  const answer = (w: VocabWord) => characters ? w.hanzi : reading ? w.pinyin : w.meaning;
  const correct = answer(word);
  const key = (w: VocabWord) => reading ? readingKey(w) : answer(w).toLowerCase();
  const seen = new Set([key(word)]);
  const meanings = new Set(glosses(word));
  const options = [correct];
  for (const other of shuffleArray(pool)) {
    if (!answer(other) || other.hanzi === word.hanzi || seen.has(key(other))) continue;
    if (bySound && readingKey(other) === readingKey(word)) continue;
    if (!reading && glosses(other).some((g) => meanings.has(g))) continue;
    seen.add(key(other));
    options.push(answer(other));
    if (options.length === 4) break;
  }
  if (options.length !== 4) return null;
  const shuffled = shuffleArray(options);
  return {
    kind, word, prompt,
    instruction: kind === 'Cloze' ? 'Điền từ vào chỗ trống'
      : reading ? 'Chọn Pinyin của chữ Hán'
      : audio ? 'Nghe và chọn từ tiếng Trung đúng'
      : characters ? 'Chọn chữ Hán đúng'
      : bySound ? 'Chọn nghĩa của phiên âm này' : 'Chữ Hán này có nghĩa gì?',
    subHint: kind === 'Cloze' ? word.meaning : kind === 'HanziToMeaning' ? word.pinyin : '',
    options: shuffled,
    correctIndex: shuffled.indexOf(correct),
    isAudioMode: audio,
  };
}

export function buildArenaQuestions(
  pool: VocabWord[],
  mode: QuizBattleMode,
  count = ROUND_LIMIT,
  previous: readonly ArenaQuestion[] = [],
  extraOptions: readonly VocabWord[] = []
): ArenaQuestion[] {
  const unique = new Map<string, VocabWord>();
  const selected = new Set(pool.map((w) => clean(w.hanzi)));
  for (const raw of [...pool, ...extraOptions]) {
    const hanzi = clean(raw.hanzi);
    const meaning = clean(raw.meaning);
    if (!hanzi || !meaning || /^(\[EN\]|Chưa có nghĩa trong bộ dữ liệu)/i.test(meaning)) continue;
    if (!unique.has(hanzi)) unique.set(hanzi, { ...raw, hanzi, meaning, pinyin: clean(raw.pinyin) });
  }
  const words = [...unique.values()];
  if (words.length < 4) return [];

  const recent = new Set(previous.map((q) => q.word.hanzi));
  const targets = shuffleArray(words.filter((w) => selected.has(w.hanzi)))
    .sort((a, b) => Number(recent.has(a.hanzi)) - Number(recent.has(b.hanzi)));
  const kinds = mode === 'Mixed' ? shuffleArray(mixedKinds) : [mode];
  const result: ArenaQuestion[] = [];
  const prompts = new Set<string>();
  // Rotate formats, dropping those that no remaining word supports.
  while (targets.length && result.length < count && kinds.length) {
    const kind = kinds.shift()!;
    for (const [index, word] of targets.entries()) {
      const question = makeQuestion(word, kind, words);
      if (!question) continue;
      const key = question.isAudioMode || kind === 'PinyinToMeaning'
        ? readingKey(word) || word.hanzi : question.prompt.toLowerCase();
      if (prompts.has(key)) continue;
      prompts.add(key);
      result.push(question);
      targets.splice(index, 1);
      kinds.push(kind);
      break;
    }
  }
  return result;
}

export function retryArenaQuestions(questions: ArenaQuestion[], missed: VocabWord[]) {
  const targets = new Set(missed.map((word) => word.hanzi));
  return shuffleArray(questions.filter((q) => targets.has(q.word.hanzi))).map((q) => {
    const options = shuffleArray(q.options);
    return { ...q, options, correctIndex: options.indexOf(q.options[q.correctIndex]) };
  });
}

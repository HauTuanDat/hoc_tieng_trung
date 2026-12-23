import { ImageSourcePropType } from 'react-native';
import { VocabWord } from '../../types';
import catalogue from '../../data/listeningDialogues.json';

export interface DialogueTurn {
  speaker: string;
  roleLabel: string;
  gender: 'male' | 'female';
  hanzi: string;
  pinyin: string;
  vi: string;
}

export interface DialogueQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string]; // without A./B./C./D. prefix
  optionsZh: [string, string, string, string];
  correctIndex: number; // 0..3
  explanation: string;
}

export interface DialogueVocabItem {
  hanzi: string;
  pinyin: string;
  meaning: string;
}

export interface ListeningDialogueUnit {
  id: string;
  level: number;
  lessonBadge: string;
  topicTitle: string;
  durationSec: number;
  cover: ImageSourcePropType;
  turns: DialogueTurn[];
  questions: DialogueQuestion[];
  vocab: DialogueVocabItem[];
}

const COVER_DIALOGUE_SHOP: ImageSourcePropType = require('../../../assets/lesson-covers/dialogue-shop.jpg');
const COVER_SHOPPING: ImageSourcePropType = require('../../../assets/lesson-covers/shopping.jpg');
const COVER_FOOD: ImageSourcePropType = require('../../../assets/lesson-covers/food.jpg');
const COVER_SCHOOL: ImageSourcePropType = require('../../../assets/lesson-covers/school.jpg');
const COVER_FAMILY: ImageSourcePropType = require('../../../assets/lesson-covers/family.jpg');
const COVER_TRAVEL: ImageSourcePropType = require('../../../assets/lesson-covers/travel.jpg');
const COVER_OFFICE: ImageSourcePropType = require('../../../assets/lesson-covers/office.jpg');

export const DIALOGUE_SHOP_ART_FALLBACK = COVER_SHOPPING;

const covers: Record<string, ImageSourcePropType> = {
  'dialogue-shop': COVER_DIALOGUE_SHOP,
  shopping: COVER_SHOPPING,
  food: COVER_FOOD,
  school: COVER_SCHOOL,
  family: COVER_FAMILY,
  travel: COVER_TRAVEL,
  office: COVER_OFFICE,
};

const byLevel = new Map<number, ListeningDialogueUnit[]>();
for (const item of catalogue) {
  const units = byLevel.get(item.level) ?? [];
  units.push({
    ...item,
    cover: covers[item.cover] ?? DIALOGUE_SHOP_ART_FALLBACK,
    turns: item.turns.map(t => ({ ...t, gender: t.gender === 'male' ? 'male' : 'female' })),
    questions: item.questions.map(q => ({
      ...q, options: q.options as DialogueQuestion['options'],
      optionsZh: q.optionsZh as DialogueQuestion['optionsZh'],
    })),
  });
  byLevel.set(item.level, units);
}

export function getListeningDialoguesForLevel(
  level: number,
  lessonWords: VocabWord[] = [],
  shopArtOverride?: ImageSourcePropType
): ListeningDialogueUnit[] {
  const units = byLevel.get(level) ?? byLevel.get(1)!;
  return units.map((unit, index) => {
    const vocab = [...unit.vocab];
    for (const { hanzi, pinyin, meaning } of lessonWords) {
      if (vocab.length >= 8) break;
      if (hanzi && unit.turns.some(turn => turn.hanzi.includes(hanzi))
          && !vocab.some(v => v.hanzi === hanzi)) {
        vocab.push({ hanzi, pinyin, meaning });
      }
    }
    return { ...unit, cover: index === 0 && shopArtOverride ? shopArtOverride : unit.cover, vocab };
  });
}

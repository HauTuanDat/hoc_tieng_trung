import type { VocabWord } from '../types';
import { COMPLETE_HSK1_WORDS } from './hsk1CompleteCatalog';
import levels from './hsk2to6.json';

// Public HSK 3.0 rows from QuizDb. Preserve database IDs for progress sync.
// Vietnamese glosses and attribution: shared/hsk30/NOTICE.md.
export const OFFLINE_VOCAB_BY_LEVEL: Record<number, Omit<VocabWord, 'learned'>[]> = {
  1: COMPLETE_HSK1_WORDS,
  ...levels,
};

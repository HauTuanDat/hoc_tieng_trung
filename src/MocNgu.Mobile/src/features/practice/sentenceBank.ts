import topics from '../../data/sentencePractice.json';
import type { VocabWord } from '../../types';

type PracticeItem = typeof topics[number]['items'][number];
export interface PracticeSentence extends VocabWord {
  item?: PracticeItem;
}

export function sentenceTopics(level: number) {
  return topics.filter(topic => topic.level === level);
}

export function buildTopicSentences(level: number, index: number): PracticeSentence[] {
  const topic = sentenceTopics(level)[index];
  if (!topic) return [];
  return topic.items.map((item, i) => ({
    id: -(level * 1000 + index * 100 + i + 1),
    hanzi: item.zh,
    meaning: item.vi,
    pinyin: item.readings.join(' '),
    example: item.zh,
    examplePinyin: item.readings.join(' '),
    translation: item.vi,
    learned: false,
    item,
  }));
}

export function matchesSentence(tiles: string[], picked: string[], alternatives: string[] = []) {
  if (picked.length !== tiles.length) return false;
  const answer = picked.join('');
  return answer === tiles.join('') || alternatives.includes(answer);
}

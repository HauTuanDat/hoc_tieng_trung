import React, { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import type { PracticeSentence } from './sentenceBank';
import { SENTENCE_SPEECH_RATE, speakChineseAtRate } from '../../utils/speech';
import {
  ArrangeTileItem,
  SentenceArrangeStage,
} from '../vocab/SentenceArrangeStage';

export interface ScrambledTile {
  ch: string;
  origIdx: number;
}

export interface SentenceScrambleViewProps {
  currentSentenceWord: PracticeSentence;
  topicTitles: string[];
  topicIndex: number;
  level: number;
  hint?: string;
  onTopic: (index: number) => void;
  onReset: () => void;
  scrambledTiles: ScrambledTile[];
  selectedTileIndices: number[];
  sentenceChecked: boolean | null;
  onRemovePickedTile: (pos: number) => void;
  onSelectPoolTile: (poolIdx: number) => void;
  onCheckSentence: () => void;
  onNextSentence: () => void;
}

export function SentenceScrambleView({
  topicTitles, topicIndex, level, hint, onTopic, onReset,
  currentSentenceWord,
  scrambledTiles,
  selectedTileIndices,
  sentenceChecked,
  onRemovePickedTile,
  onSelectPoolTile,
  onCheckSentence,
  onNextSentence,
}: SentenceScrambleViewProps) {
  const [showTopics, setShowTopics] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [reveal, setReveal] = useState(false);
  const bankTiles = useMemo<ArrangeTileItem[]>(
    () =>
      scrambledTiles.map((item, idx) => ({
        id: `sc-${idx}-${item.origIdx}`,
        text: item.ch,
      })),
    [scrambledTiles]
  );

  const pickedTiles = useMemo<ArrangeTileItem[]>(
    () =>
      selectedTileIndices
        .map((poolIdx) => bankTiles[poolIdx])
        .filter((item): item is ArrangeTileItem => Boolean(item)),
    [selectedTileIndices, bankTiles]
  );

  const pickedIdSet = useMemo(
    () => new Set(pickedTiles.map((t) => t.id)),
    [pickedTiles]
  );

  const item = currentSentenceWord.item;
  const reading = item && sentenceChecked
    ? selectedTileIndices.map(i => item.readings[scrambledTiles[i]?.origIdx]).join(' ')
    : currentSentenceWord.examplePinyin;
  return (
    <>
    {topicTitles.length > 0 && (
      <View style={{ borderRadius: 14, backgroundColor: '#E6F4EF', marginVertical: 6 }}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ expanded: showTopics }}
          onPress={() => setShowTopics(open => !open)}
          style={{ flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10 }}
        >
          <Text style={{ fontWeight: '800', color: '#166554' }}>HSK {level}</Text>
          <Text style={{ flex: 1, fontWeight: '700', color: '#164439' }}>
            {topicTitles[topicIndex] ?? 'Theo bài từ vựng'}
          </Text>
          <Text style={{ color: '#166554' }}>{showTopics ? 'Đóng ▴' : 'Đổi bài ▾'}</Text>
        </TouchableOpacity>
        {showTopics && [...topicTitles, 'Theo bài từ vựng'].map((title, i) => {
          const index = i === topicTitles.length ? -1 : i;
          const active = topicIndex === index;
          return (
            <TouchableOpacity
              key={title}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setShowTopics(false);
                if (!active) onTopic(index);
              }}
              style={{ padding: 13, borderTopWidth: 1, borderColor: '#CEE5DC' }}
            >
              <Text style={{ fontWeight: active ? '800' : '500', color: '#15594A' }}>
                {active ? '✓ ' : ''}{title}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    )}
    {!sentenceChecked && (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ flex: 1, color: '#475569' }}>Đã xếp {pickedTiles.length}/{bankTiles.length} thẻ</Text>
        {hint && <TouchableOpacity accessibilityRole="button" onPress={() => setShowHint(v => !v)}>
          <Text style={{ paddingVertical: 12, color: '#166554', fontWeight: '700' }}>{showHint ? 'Ẩn gợi ý' : 'Gợi ý'}</Text>
        </TouchableOpacity>}
        <TouchableOpacity accessibilityRole="button" onPress={onReset} disabled={!pickedTiles.length}>
          <Text style={{ paddingVertical: 12, color: pickedTiles.length ? '#6D3FE8' : '#64748B' }}>Xếp lại</Text>
        </TouchableOpacity>
      </View>
    )}
    {hint && (showHint || sentenceChecked !== null) &&
      <Text style={{ padding: 10, color: '#15594A', backgroundColor: '#E6F4EF', borderRadius: 10 }}>{hint}</Text>}
    <SentenceArrangeStage
      vietnamesePrompt={
        currentSentenceWord.translation || currentSentenceWord.meaning
      }
      hanziSentence={sentenceChecked ? pickedTiles.map(t => t.text).join('') : currentSentenceWord.example || currentSentenceWord.hanzi}
      pinyin={reading || undefined}
      onRevealModel={() => setReveal(true)}
      revealedAnswer={reveal ? [currentSentenceWord.example, currentSentenceWord.examplePinyin].filter(Boolean).join('\n') : undefined}
      status={
        sentenceChecked === true
          ? 'correct'
          : sentenceChecked === false
            ? 'wrong'
            : 'assembling'
      }
      pickedTiles={pickedTiles}
      bankTiles={bankTiles}
      pickedIds={pickedIdSet}
      onTapBankTile={(tile, idx) => {
        speakChineseAtRate(tile.text, SENTENCE_SPEECH_RATE);
        onSelectPoolTile(idx);
      }}
      onRemovePickedTile={(_tile, pos) => onRemovePickedTile(pos)}
      onCheck={onCheckSentence}
      onContinue={onNextSentence}
    />
    </>
  );
}

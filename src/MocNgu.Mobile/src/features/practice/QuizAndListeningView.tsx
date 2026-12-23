import React from 'react';
import {
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  getAdaptiveHanziSize,
  getHanziLineHeight,
  HitSlop,
  Zen,
} from '../../theme';
import { VocabWord } from '../../types';
import { speakChinese } from '../../utils/speech';
import {
  CheckCircleIcon,
  SpeakerIcon,
  TurtleIcon,
  WarningIcon,
} from '../../components/Icons';
import { practiceStyles as styles } from './practiceStyles';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export interface QuizAndListeningViewProps {
  mode: 'listening' | 'quiz';
  currentQuizWord: VocabWord;
  quizOptions: VocabWord[];
  pickedId: number | null;
  onPickOption: (opt: VocabWord) => void;
  revealAfterPick?: boolean;
}

export function QuizAndListeningView({
  mode,
  currentQuizWord,
  quizOptions,
  pickedId,
  onPickOption,
  revealAfterPick = true,
}: QuizAndListeningViewProps) {
  const { width: screenWidth } = useWindowDimensions();
  const hanziSize = getAdaptiveHanziSize(
    currentQuizWord.hanzi,
    screenWidth,
    'hero'
  );
  const hanziLineHeight = getHanziLineHeight(hanziSize);
  const revealAnswer = pickedId !== null && revealAfterPick;

  return (
    <View style={styles.exerciseBody}>
      <View style={styles.promptSurfaceCard}>
        {mode === 'listening' ? (
          <>
            <View style={styles.listenControlsRow}>
              <TouchableOpacity
                activeOpacity={0.82}
                style={styles.listenPrimaryBtn}
                onPress={() => speakChinese(currentQuizWord.hanzi, false)}
                accessibilityRole="button"
                accessibilityLabel="Nghe âm mẫu tốc độ chuẩn"
              >
                <SpeakerIcon size={19} color={Zen.onPrimary} />
                <Text style={styles.listenPrimaryBtnText}>Nghe âm mẫu</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.82}
                style={styles.listenSlowBtn}
                onPress={() => speakChinese(currentQuizWord.hanzi, true)}
                accessibilityRole="button"
                accessibilityLabel="Nghe chậm 0,7 lần"
              >
                <TurtleIcon size={18} color={Zen.onPrimarySoft} />
                <Text style={styles.listenSlowBtnText}>0,7×</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.quizRevealSlot}>
              {revealAnswer ? (
                <Text style={styles.revealedAnswerText}>
                  {currentQuizWord.hanzi} · {currentQuizWord.pinyin} —{' '}
                  {currentQuizWord.meaning}
                </Text>
              ) : (
                <Text style={styles.quizSubtlePrompt}>
                  Nghe và chạm chọn từ đúng bên dưới
                </Text>
              )}
            </View>
          </>
        ) : (
          <>
            <TouchableOpacity
              activeOpacity={0.78}
              onPress={() => speakChinese(currentQuizWord.hanzi, false)}
              accessibilityRole="button"
              accessibilityLabel={`Chữ Hán ${currentQuizWord.hanzi}, chạm để nghe phát âm`}
            >
              <Text
                style={[
                  styles.quizHanziHero,
                  { fontSize: hanziSize, lineHeight: hanziLineHeight },
                ]}
              >
                {currentQuizWord.hanzi}
              </Text>
            </TouchableOpacity>

            {/* Hide Pinyin before answering to reinforce character recall; reveal after selection */}
            <View style={styles.quizRevealSlot}>
              {revealAnswer ? (
                <TouchableOpacity
                  activeOpacity={0.8}
                  hitSlop={HitSlop.sm}
                  style={styles.quizPinyinPill}
                  onPress={() => speakChinese(currentQuizWord.hanzi, false)}
                  accessibilityRole="button"
                  accessibilityLabel={`Nghe phát âm ${currentQuizWord.pinyin}`}
                >
                  <SpeakerIcon size={15} color={Zen.onPrimarySoft} />
                  <Text style={styles.quizPinyinText}>
                    {currentQuizWord.pinyin}
                  </Text>
                </TouchableOpacity>
              ) : (
                <Text style={styles.quizSubtlePrompt}>
                  Chọn nghĩa tiếng Việt đúng
                </Text>
              )}
            </View>
          </>
        )}
      </View>

      <View style={styles.optionsList}>
        {quizOptions.map((opt, idx) => {
          const isPicked = pickedId === opt.id;
          const isAnswer = opt.id === currentQuizWord.id;
          const showCorrect = revealAnswer && isAnswer;
          const showWrong = revealAnswer && isPicked && !isAnswer;

          return (
            <TouchableOpacity
              key={`${opt.id}-${idx}`}
              activeOpacity={0.82}
              disabled={pickedId !== null}
              style={[
                styles.optionRow,
                showCorrect && styles.optionCorrect,
                !revealAfterPick && isPicked && styles.optionSelected,
                showWrong && styles.optionWrong,
              ]}
              onPress={() => onPickOption(opt)}
              accessibilityRole="button"
              accessibilityState={{
                disabled: pickedId !== null,
                selected: isPicked,
              }}
            >
              <View
                style={[
                  styles.optionLetterCircle,
                  showCorrect && {
                    backgroundColor: Zen.primary,
                    borderColor: Zen.primary,
                  },
                  showWrong && {
                    backgroundColor: Zen.danger,
                    borderColor: Zen.danger,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.optionLetterText,
                    (showCorrect || showWrong) && { color: Zen.onPrimary },
                  ]}
                >
                  {OPTION_LETTERS[idx] || '•'}
                </Text>
              </View>

              <View style={{ flex: 1 }}>
                {mode === 'listening' ? (
                  <>
                    <Text style={styles.optionHanziLine}>{opt.hanzi}</Text>
                    <Text style={styles.optionSubMeaning} numberOfLines={1}>
                      {pickedId !== null
                        ? `${opt.pinyin} · ${opt.meaning}`
                        : opt.meaning}
                    </Text>
                  </>
                ) : (
                  <Text style={styles.optionMeaningText}>{opt.meaning}</Text>
                )}
              </View>

              {showCorrect ? (
                <CheckCircleIcon size={19} color={Zen.primary} />
              ) : null}
              {showWrong ? <WarningIcon size={19} color={Zen.danger} /> : null}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

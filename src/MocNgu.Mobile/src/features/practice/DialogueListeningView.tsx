import * as Speech from 'expo-speech';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { HitSlop } from '../../theme';
import { UserProfile, VocabWord } from '../../types';
import { recordSkillActivity } from '../../services/api';
import {
  LISTENING_SPEECH_RATE,
  listeningSpeechOptions,
  prepareListeningVoice,
  speakChinese,
  speakChineseAtRate,
  speakListeningChinese,
  stopSpeech,
} from '../../utils/speech';
import { SpeakerIcon } from '../../components/Icons';
import { awardLearningStars } from '../pet/bongProgressStore';
import {
  getListeningDialoguesForLevel,
  ListeningDialogueUnit,
} from './listeningDialoguesData';

const PURPLE = '#6C3CE9';
const PURPLE_SOFT = '#EFEAFE';
const PURPLE_TRACK = '#E6E1F8';
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

type ListeningTab = 'questions' | 'transcript' | 'vocab';

function BilingualTranslateSvg({ color = '#1E1B4B' }: { color?: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4.2 14L7.8 4.8L11.4 14M5.3 11.4H10.3"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M12.6 10.6H20.5M16.5 8.5V10.6M18.8 10.6C18.3 14.3 15.8 17.3 12.6 18.8M14.2 13.2C15.5 15.4 17.6 17.4 20.4 18.8"
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function TabQuestionBubbleSvg({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 4.5H19C20.1 4.5 21 5.4 21 6.5V15.5C21 16.6 20.1 17.5 19 17.5H14L12 20.2L10 17.5H5C3.9 17.5 3 16.6 3 15.5V6.5C3 5.4 3.9 4.5 5 4.5Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={11} r={2} fill={color} />
    </Svg>
  );
}

function TabChatDotsSvg({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4.5 5.5H19.5C20.3 5.5 21 6.2 21 7V15.5C21 16.3 20.3 17 19.5 17H9L4.5 20.2V17C3.7 17 3 16.3 3 15.5V7C3 6.2 3.7 5.5 4.5 5.5Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Circle cx={8.5} cy={11.2} r={1.2} fill={color} />
      <Circle cx={12} cy={11.2} r={1.2} fill={color} />
      <Circle cx={15.5} cy={11.2} r={1.2} fill={color} />
    </Svg>
  );
}

function TabBookSvg({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 5H9.5C11 5 12 6 12 7.5V19.5C12 18.4 11 17.6 9.5 17.6H3V5Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M21 5H14.5C13 5 12 6 12 7.5V19.5C12 18.4 13 17.6 14.5 17.6H21V5Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function PlayPauseGlyph({ playing }: { playing: boolean }) {
  if (playing) {
    return (
      <Svg width={16} height={16} viewBox="0 0 20 20" fill="none">
        <Rect x={4.5} y={3.5} width={3.6} height={13} rx={1.4} fill="#FFFFFF" />
        <Rect x={11.9} y={3.5} width={3.6} height={13} rx={1.4} fill="#FFFFFF" />
      </Svg>
    );
  }
  return (
    <Svg width={16} height={16} viewBox="0 0 20 20" fill="none">
      <Path d="M6 3.8L16.2 10L6 16.2V3.8Z" fill="#FFFFFF" />
    </Svg>
  );
}

export interface DialogueListeningViewProps {
  user: UserProfile;
  level: number;
  lessonWords: VocabWord[];
  reading: boolean;
  isActive: boolean;
  onBack: () => void;
}

export function DialogueListeningView({
  user,
  level,
  lessonWords,
  reading,
  isActive,
  onBack,
}: DialogueListeningViewProps) {
  const { width: screenWidth } = useWindowDimensions();
  const isNarrow = screenWidth < 375;

  const [practiceLevel, setPracticeLevel] = useState(level >= 1 && level <= 6 ? level : 1);
  const [pickerOpen, setPickerOpen] = useState(false);
  const openPicker = () => {
    setIsPlaying(false);
    stopSpeech();
    setPickerOpen(true);
  };
  const dialogues: ListeningDialogueUnit[] = useMemo(
    () => getListeningDialoguesForLevel(practiceLevel, level === practiceLevel ? lessonWords : []),
    [practiceLevel, level, lessonWords]
  );

  const [dialogueIdx, setDialogueIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<ListeningTab>(reading ? 'transcript' : 'questions');
  const [showBilingual, setShowBilingual] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const rate = slow ? 0.63 : LISTENING_SPEECH_RATE;
  useEffect(() => {
    if (isActive && !reading) prepareListeningVoice();
  }, [isActive, reading]);
  const [audioError, setAudioError] = useState(false);
  const [activeTurnIdx, setActiveTurnIdx] = useState(0);
  const [answersByDialogue, setAnswersByDialogue] = useState<
    Record<string, Record<string, number>>
  >({});
  const [rewardedDialogues, setRewardedDialogues] = useState<
    Record<string, boolean>
  >({});

  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const safeDialogueIdx = Math.min(
    Math.max(0, dialogueIdx),
    Math.max(0, dialogues.length - 1)
  );
  const dialogue = dialogues[safeDialogueIdx] || dialogues[0];

  const title = reading ? 'Đọc hiểu' : 'Luyện nghe hội thoại';
  const turnCount = dialogue.turns.length;
  const changeDialogue = (index: number) => {
    setIsPlaying(false);
    setActiveTurnIdx(0);
    setDialogueIdx(index);
    setActiveTab(reading ? 'transcript' : 'questions');
    setShowBilingual(false);
    setAudioError(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
    stopSpeech();
  };

  // Advance on the actual speech callback. A cancelled turn cannot start the next.
  useEffect(() => {
    if (!isPlaying || !isActive || reading) return;
    let alive = true;
    const fail = () => {
      if (!alive) return;
      setIsPlaying(false);
      setAudioError(true);
    };
    const play = async () => {
      await Speech.stop();
      if (!alive) return;
      const turn = dialogue.turns[activeTurnIdx];
      Speech.speak(turn.hanzi, {
        ...listeningSpeechOptions(rate),
        onError: fail,
        onStopped: () => { if (alive) setIsPlaying(false); },
        onDone: () => {
          if (!alive) return;
          if (activeTurnIdx + 1 >= turnCount) setIsPlaying(false);
          setActiveTurnIdx(activeTurnIdx + 1);
        },
      });
    };
    void play().catch(fail);
    return () => { alive = false; void Speech.stop().catch(() => {}); };
  }, [activeTurnIdx, dialogue, isActive, isPlaying, reading, rate, turnCount]);

  useEffect(() => () => stopSpeech(), []);
  const handleTogglePlay = () => {
    setAudioError(false);
    stopSpeech();
    if (activeTurnIdx >= turnCount) setActiveTurnIdx(0);
    setIsPlaying(!isPlaying);
  };

  const currentAnswers = answersByDialogue[dialogue.id] || {};
  const allQuestionsAnswered = dialogue.questions.every(
    (q) => typeof currentAnswers[q.id] === 'number'
  );
  const allQuestionsCorrect =
    allQuestionsAnswered &&
    dialogue.questions.every((q) => currentAnswers[q.id] === q.correctIndex);

  const handlePickAnswer = (questionId: string, optionIdx: number) => {
    const nextDialogueMap = {
      ...currentAnswers,
      [questionId]: optionIdx,
    };
    setAnswersByDialogue((prev) => ({
      ...prev,
      [dialogue.id]: nextDialogueMap,
    }));

    const completedNow = dialogue.questions.every(
      (q) => typeof nextDialogueMap[q.id] === 'number'
    );
    if (completedNow && !rewardedDialogues[dialogue.id]) {
      const correctCnt = dialogue.questions.filter(
        (q) => nextDialogueMap[q.id] === q.correctIndex
      ).length;
      setRewardedDialogues((prev) => ({ ...prev, [dialogue.id]: true }));
      void recordSkillActivity(
        user,
        reading ? 'Reading' : 'Listening',
        correctCnt,
        dialogue.questions.length,
        `${reading ? 'read' : 'listen'}:${dialogue.id}`
      );
      if (correctCnt === dialogue.questions.length) {
        void awardLearningStars(user, 3, title);
      }
    }
  };

  const progressPct = Math.round(100 * activeTurnIdx / turnCount);

  const canGoPrev = safeDialogueIdx > 0;
  const canGoNext = safeDialogueIdx < dialogues.length - 1;

  return (
    <View style={styles.root}>
      {/* 1. Top Header Bar: [<]   Luyện nghe hội thoại / HSK X • Bài Y   [A文] */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          activeOpacity={0.8}
          hitSlop={HitSlop.sm}
          style={styles.headerSquareBtn}
          onPress={() => {
            stopSpeech();
            onBack();
          }}
          accessibilityRole="button"
          accessibilityLabel="Về sảnh Luyện tập"
        >
          <Text style={styles.backChevronGlyph}>‹</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.78}
          style={styles.headerCenterCol}
          onPress={openPicker}
          accessibilityRole="button"
          accessibilityLabel={`${title} HSK ${dialogue.level} ${dialogue.lessonBadge}: ${dialogue.topicTitle}`}
        >
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title} ▾
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            HSK {dialogue.level} • {dialogue.lessonBadge}: {dialogue.topicTitle}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.82}
          hitSlop={HitSlop.sm}
          style={[
            styles.headerSquareBtn,
            showBilingual && styles.headerSquareBtnActive,
          ]}
          onPress={() => setShowBilingual((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ selected: showBilingual }}
          accessibilityLabel={
            showBilingual
              ? 'Ẩn Pinyin và bản dịch tiếng Việt'
              : 'Hiện Pinyin và bản dịch tiếng Việt'
          }
        >
          <BilingualTranslateSvg
            color={showBilingual ? PURPLE : '#1E1B4B'}
          />
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scroll}
        style={styles.scrollArea}
        contentContainerStyle={[
          styles.scrollContent,
          isNarrow && { paddingHorizontal: 12 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* 2. Dialogue Audio Player Card */}
        {!reading && <View style={styles.playerCard}>
          <Image
            source={dialogue.cover}
            style={[
              styles.playerThumb,
              isNarrow && styles.playerThumbNarrow,
            ]}
            resizeMode="cover"
          />

          <View style={styles.playerRightCol}>
            <Text style={styles.playerTitle}>Đoạn hội thoại</Text>
            <Text style={styles.playerSubtitle} numberOfLines={2}>
              Nghe rồi trả lời câu hỏi.
            </Text>

            <View style={styles.scrubberRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                hitSlop={HitSlop.sm}
                style={styles.playCircleBtn}
                onPress={handleTogglePlay}
                accessibilityRole="button"
                accessibilityLabel={
                  isPlaying ? 'Tạm dừng đoạn hội thoại' : 'Phát đoạn hội thoại'
                }
              >
                <PlayPauseGlyph playing={isPlaying} />
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.9}
                style={styles.trackTouchArea}
                onPress={() =>
                  setActiveTurnIdx((activeTurnIdx + 1) % turnCount)
                }
                accessibilityRole="button"
                accessibilityLabel="Chuyển sang câu tiếp theo"
              >
                <View style={styles.trackBg}>
                  <View
                    style={[
                      styles.trackFill,
                      { width: `${progressPct}%` },
                    ]}
                  />
                </View>
                <View
                  style={[
                    styles.trackThumb,
                    { left: `${progressPct}%` },
                  ]}
                />
              </TouchableOpacity>

              <Text style={styles.timeText} numberOfLines={1}>
                {Math.min(activeTurnIdx + 1, turnCount)} / {turnCount}
              </Text>
            </View>
            <TouchableOpacity accessibilityRole="button" onPress={() => setSlow(!slow)} style={{ paddingVertical: 10 }}>
              <Text style={{ color: PURPLE, fontWeight: '700' }}>{slow ? '0,63× · Đổi về 0,9×' : '0,9× · Nghe chậm'}</Text>
            </TouchableOpacity>
            {audioError && <Text accessibilityRole="alert">Không phát được. Hãy kiểm tra giọng tiếng Trung trên thiết bị.</Text>}
          </View>
        </View>}

        {/* 3. Main White Card with 3-Segment Tabs: [Câu hỏi] [Lời thoại] [Từ vựng] */}
        <View style={styles.mainContentCard}>
          <View style={styles.segmentedBar} accessibilityRole="tablist">
            {(
              [
                {
                  key: 'questions',
                  label: 'Câu hỏi',
                  icon: (c: string) => <TabQuestionBubbleSvg color={c} />,
                },
                {
                  key: 'transcript',
                  label: 'Lời thoại',
                  icon: (c: string) => <TabChatDotsSvg color={c} />,
                },
                {
                  key: 'vocab',
                  label: 'Từ vựng',
                  icon: (c: string) => <TabBookSvg color={c} />,
                },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              const iconColor = active ? '#FFFFFF' : '#475569';
              return (
                <TouchableOpacity
                  key={tab.key}
                  activeOpacity={0.84}
                  style={[
                    styles.segmentBtn,
                    active && styles.segmentBtnActive,
                  ]}
                  onPress={() => setActiveTab(tab.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={tab.label}
                >
                  {tab.icon(iconColor)}
                  <Text
                    style={[
                      styles.segmentText,
                      active && styles.segmentTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* TAB 1: CÂU HỎI */}
          {activeTab === 'questions' ? (
            <View style={styles.questionsStack}>
              {dialogue.questions.map((q, qIndex) => {
                const picked = currentAnswers[q.id];
                const hasPicked = typeof picked === 'number';

                return (
                  <View key={q.id} style={styles.questionBlock}>
                    <View style={styles.questionHeaderRow}>
                      <View style={styles.questionNumBadge}>
                        <Text style={styles.questionNumText}>
                          {qIndex + 1}
                        </Text>
                      </View>
                      <Text style={styles.questionPromptText}>
                        {q.prompt}
                      </Text>
                    </View>

                    <View style={styles.radioOptionsStack}>
                      {(reading ? q.options : q.optionsZh).map((optLabel, optIdx) => {
                        const isSelected = picked === optIdx;
                        const isWrongAfterComplete =
                          allQuestionsAnswered &&
                          isSelected &&
                          optIdx !== q.correctIndex;
                        const isRightRevealAfterWrong =
                          allQuestionsAnswered &&
                          picked !== q.correctIndex &&
                          optIdx === q.correctIndex;

                        return (
                          <TouchableOpacity
                            key={`${q.id}-${optIdx}`}
                            activeOpacity={0.84}
                            style={[
                              styles.radioOptionRow,
                              isSelected && styles.radioOptionRowSelected,
                              isWrongAfterComplete &&
                                styles.radioOptionRowWrong,
                              isRightRevealAfterWrong &&
                                styles.radioOptionRowRightHint,
                            ]}
                            disabled={allQuestionsAnswered}
                            onPress={() => handlePickAnswer(q.id, optIdx)}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: isSelected }}
                            accessibilityLabel={`${OPTION_LETTERS[optIdx]}. ${optLabel}`}
                          >
                            <View
                              style={[
                                styles.radioOuter,
                                isSelected && styles.radioOuterSelected,
                                isWrongAfterComplete && styles.radioOuterWrong,
                                isRightRevealAfterWrong &&
                                  styles.radioOuterRight,
                              ]}
                            >
                              {isSelected || isRightRevealAfterWrong ? (
                                <View style={styles.radioInnerDot} />
                              ) : null}
                            </View>

                            <Text
                              style={[
                                styles.radioOptionText,
                                isSelected && styles.radioOptionTextSelected,
                                isWrongAfterComplete &&
                                  styles.radioOptionTextWrong,
                              ]}
                            >
                              {OPTION_LETTERS[optIdx]}. {optLabel}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {allQuestionsAnswered && hasPicked ? (
                      <Text
                        style={[
                          styles.explanationText,
                          picked === q.correctIndex
                            ? styles.explanationCorrect
                            : styles.explanationWrong,
                        ]}
                      >
                        {picked === q.correctIndex ? '✓ ' : '💡 '}
                        {q.explanation}
                      </Text>
                    ) : null}
                  </View>
                );
              })}

              {allQuestionsAnswered ? (
                <View
                  style={[
                    styles.resultBanner,
                    allQuestionsCorrect
                      ? styles.resultBannerPerfect
                      : styles.resultBannerReview,
                  ]}
                >
                  <Text
                    style={[
                      styles.resultBannerText,
                      allQuestionsCorrect
                        ? styles.resultBannerTextPerfect
                        : styles.resultBannerTextReview,
                    ]}
                  >
                    {allQuestionsCorrect
                      ? '🎉 Xuất sắc! Bạn trả lời đúng tất cả câu hỏi'
                      : '💡 Bạn có thể nghe lại hội thoại hoặc xem tab Lời thoại để kiểm tra.'}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {allQuestionsAnswered && activeTab === 'questions' && <TouchableOpacity accessibilityRole="button" style={{ padding: 16 }} onPress={() => setAnswersByDialogue(prev => ({ ...prev, [dialogue.id]: {} }))}><Text style={{ color: PURPLE, fontWeight: '700' }}>Làm lại câu hỏi</Text></TouchableOpacity>}
          {/* TAB 2: LỜI THOẠI */}
          {activeTab === 'transcript' ? (
            <View style={styles.transcriptStack}>
              {dialogue.turns.map((turn, idx) => {
                const speakingThis = isPlaying && activeTurnIdx === idx;
                return (
                  <TouchableOpacity
                    key={`${dialogue.id}-t-${idx}`}
                    activeOpacity={0.82}
                    style={[
                      styles.transcriptRow,
                      speakingThis && styles.transcriptRowActive,
                    ]}
                    onPress={() => { setIsPlaying(false); (reading ? speakChineseAtRate : speakListeningChinese)(turn.hanzi, rate); }}
                    accessibilityRole="button"
                    accessibilityLabel={`${turn.roleLabel}: ${turn.hanzi}`}
                  >
                    <View style={styles.transcriptTopLine}>
                      <View style={styles.speakerTagPill}>
                        <Text style={styles.speakerTagText}>
                          {turn.roleLabel === 'Người ' + turn.speaker ? turn.roleLabel : turn.speaker + ' · ' + turn.roleLabel}
                        </Text>
                      </View>
                      <View style={styles.miniAudioCircle}>
                        <SpeakerIcon size={15} color={PURPLE} />
                      </View>
                    </View>

                    <Text style={styles.transcriptHanzi}>{turn.hanzi}</Text>
                    {showBilingual ? (
                      <>
                        <Text style={styles.transcriptPinyin}>
                          {turn.pinyin}
                        </Text>
                        <Text style={styles.transcriptVi}>{turn.vi}</Text>
                      </>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity accessibilityRole="button" style={{ backgroundColor: PURPLE, padding: 15, borderRadius: 14 }} onPress={() => { setActiveTab('questions'); scroll.current?.scrollTo({ y: 0 }); }}>
                <Text style={{ color: '#fff', textAlign: 'center', fontWeight: '700' }}>Trả lời câu hỏi</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {/* TAB 3: TỪ VỰNG */}
          {activeTab === 'vocab' ? (
            <View style={styles.vocabStack}>
              {dialogue.vocab.map((v, idx) => (
                <TouchableOpacity
                  key={`${v.hanzi}-${idx}`}
                  activeOpacity={0.82}
                  style={styles.vocabRow}
                  onPress={() => {
                    setIsPlaying(false);
                    if (reading) speakChinese(v.hanzi);
                    else speakListeningChinese(v.hanzi, rate);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${v.hanzi}, ${v.pinyin}, ${v.meaning}`}
                >
                  <View style={styles.vocabTextCol}>
                    <View style={styles.vocabHeadLine}>
                      <Text style={styles.vocabHanzi}>{v.hanzi}</Text>
                      {showBilingual ? (
                        <Text style={styles.vocabPinyin}>{v.pinyin}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.vocabMeaning}>{v.meaning}</Text>
                  </View>

                  <View style={styles.miniAudioCircle}>
                    <SpeakerIcon size={16} color={PURPLE} />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* 4. Bottom 3-Part Pagination Bar: [< Bài trước]   1/3 + dots   [Bài tiếp >] */}
      <View
        style={[
          styles.bottomNavRow,
          isNarrow && { paddingHorizontal: 12 },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.84}
          disabled={!canGoPrev}
          style={[
            styles.prevDialogueBtn,
            isNarrow && { paddingHorizontal: 13 },
            !canGoPrev && styles.prevDialogueBtnDisabled,
          ]}
          onPress={() => {
            if (canGoPrev) changeDialogue(safeDialogueIdx - 1);
          }}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canGoPrev }}
          accessibilityLabel="Bài trước"
        >
          <Text style={styles.prevDialogueText} numberOfLines={1}>
            ‹  Bài trước
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.pickerButton} onPress={openPicker}
          accessibilityRole="button" accessibilityLabel="Chọn cấp HSK và chủ đề">
          <Text style={styles.pageCountText}>{safeDialogueIdx + 1} / {dialogues.length}</Text>
          <Text style={styles.pickerLabel}>Chọn bài</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.86}
          style={[
            styles.nextDialogueBtn,
            isNarrow && { paddingHorizontal: 15 },
          ]}
          onPress={() => {
            if (canGoNext) {
              changeDialogue(safeDialogueIdx + 1);
            } else {
              changeDialogue(0);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={reading ? 'Bài đọc tiếp theo' : 'Bài nghe tiếp theo'}
        >
          <Text style={styles.nextDialogueText} numberOfLines={1}>
            {canGoNext ? 'Bài tiếp  ›' : 'Bài 1  ›'}
          </Text>
        </TouchableOpacity>
      </View>
      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <View style={styles.pickerBackdrop}>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setPickerOpen(false)} accessible={false} />
          <View style={styles.pickerSheet}>
            <View style={styles.pickerHeading}>
              <Text style={styles.headerTitle}>{reading ? 'Chọn bài đọc' : 'Chọn bài nghe'}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => setPickerOpen(false)} hitSlop={HitSlop.sm}>
                <Text style={styles.pickerLabel}>Đóng</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.levelRow}>
              {[1, 2, 3, 4, 5, 6].map(n => (
                <TouchableOpacity key={n} style={[styles.levelChoice, n === practiceLevel && styles.picked]}
                  accessibilityRole="button" accessibilityState={{ selected: n === practiceLevel }}
                  onPress={() => { if (n !== practiceLevel) { changeDialogue(0); setPracticeLevel(n); } }}>
                  <Text style={styles.pickerLabel}>HSK {n}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <ScrollView>
              {dialogues.map((unit, idx) => (
                <TouchableOpacity key={unit.id} style={[styles.topicRow, safeDialogueIdx === idx && styles.picked]}
                  accessibilityRole="button" accessibilityState={{ selected: safeDialogueIdx === idx }}
                  onPress={() => { changeDialogue(idx); setPickerOpen(false); }}>
                  <Text style={styles.pickerLabel}>{idx + 1}</Text>
                  <Text style={styles.topicText}>{unit.topicTitle}</Text>
                  {rewardedDialogues[unit.id] && <Text accessibilityLabel="Đã làm" style={styles.pickerLabel}>✓</Text>}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const softShadow = Platform.select({
  ios: {
    shadowColor: '#1E1B4B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  android: { elevation: 2 },
  default: {},
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F7F6FC',
  },
  headerRow: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerSquareBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECE9F8',
    alignItems: 'center',
    justifyContent: 'center',
    ...softShadow,
  },
  headerSquareBtnActive: {
    backgroundColor: PURPLE_SOFT,
    borderColor: '#C4B5FD',
  },
  backChevronGlyph: {
    fontSize: 23,
    lineHeight: 25,
    fontWeight: '700',
    color: '#1E1B4B',
    marginTop: -2,
  },
  headerCenterCol: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 19.5,
    lineHeight: 24,
    fontWeight: '900',
    color: '#0F172A',
  },
  headerSubtitle: {
    marginTop: 2,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
    color: '#475569',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 18,
    gap: 14,
  },

  // 2. Dialogue Audio Player Card
  playerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#EEEAF9',
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...softShadow,
  },
  playerThumb: {
    width: 86,
    height: 86,
    borderRadius: 15,
    backgroundColor: '#F3EFFD',
  },
  playerThumbNarrow: {
    width: 74,
    height: 74,
    borderRadius: 13,
  },
  playerRightCol: {
    flex: 1,
    minWidth: 0,
  },
  playerTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '900',
    color: '#0F172A',
  },
  playerSubtitle: {
    marginTop: 2,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
    color: '#475569',
  },
  scrubberRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackTouchArea: {
    flex: 1,
    height: 22,
    justifyContent: 'center',
    position: 'relative',
  },
  trackBg: {
    height: 6,
    borderRadius: 999,
    backgroundColor: PURPLE_TRACK,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: PURPLE,
  },
  trackThumb: {
    position: 'absolute',
    marginLeft: -7,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: PURPLE,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  timeText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#334155',
  },

  // 3. Main Content Card + 3-Segment Tabs
  mainContentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#EEEAF9',
    padding: 14,
    gap: 16,
    ...softShadow,
  },
  segmentedBar: {
    backgroundColor: '#F4F2FA',
    borderRadius: 15,
    padding: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  segmentBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  segmentBtnActive: {
    backgroundColor: PURPLE,
  },
  segmentText: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '700',
    color: '#334155',
  },
  segmentTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },

  // Tab 1: Questions
  questionsStack: {
    gap: 18,
  },
  questionBlock: {
    gap: 10,
  },
  questionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  questionNumBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questionNumText: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  questionPromptText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  radioOptionsStack: {
    paddingLeft: 10,
    gap: 8,
  },
  radioOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#FAFAFD',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
  },
  radioOptionRowSelected: {
    backgroundColor: PURPLE_SOFT,
    borderColor: PURPLE,
    borderWidth: 1.4,
  },
  radioOptionRowWrong: {
    backgroundColor: '#FEF2F2',
    borderColor: '#EF4444',
  },
  radioOptionRowRightHint: {
    backgroundColor: '#ECFDF5',
    borderColor: '#16A34A',
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.6,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: PURPLE,
    backgroundColor: PURPLE,
  },
  radioOuterWrong: {
    borderColor: '#EF4444',
    backgroundColor: '#EF4444',
  },
  radioOuterRight: {
    borderColor: '#16A34A',
    backgroundColor: '#16A34A',
  },
  radioInnerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  radioOptionText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
    color: '#1E293B',
  },
  radioOptionTextSelected: {
    fontWeight: '800',
    color: '#1E1B4B',
  },
  radioOptionTextWrong: {
    color: '#B91C1C',
  },
  explanationText: {
    marginLeft: 10,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
  },
  explanationCorrect: {
    color: '#15803D',
  },
  explanationWrong: {
    color: '#B45309',
  },
  resultBanner: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
  resultBannerPerfect: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  resultBannerReview: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  resultBannerText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  resultBannerTextPerfect: {
    color: '#15803D',
  },
  resultBannerTextReview: {
    color: '#92400E',
  },

  // Tab 2: Transcript
  transcriptStack: {
    gap: 10,
  },
  transcriptRow: {
    backgroundColor: '#FAFAFD',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#ECE9F8',
    padding: 12,
    gap: 4,
  },
  transcriptRowActive: {
    backgroundColor: PURPLE_SOFT,
    borderColor: PURPLE,
  },
  transcriptTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  speakerTagPill: {
    backgroundColor: '#EDE9FE',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  speakerTagText: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '800',
    color: '#5B21B6',
  },
  miniAudioCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F3EFFD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  transcriptHanzi: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  transcriptPinyin: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: PURPLE,
  },
  transcriptVi: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: '#475569',
  },

  // Tab 3: Vocab
  vocabStack: {
    gap: 9,
  },
  vocabRow: {
    backgroundColor: '#FAFAFD',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ECE9F8',
    paddingHorizontal: 13,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  vocabTextCol: {
    flex: 1,
    gap: 2,
  },
  vocabHeadLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 8,
  },
  vocabHanzi: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '900',
    color: '#0F172A',
  },
  vocabPinyin: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '700',
    color: PURPLE,
  },
  vocabMeaning: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '500',
    color: '#475569',
  },

  // 4. Bottom Pagination Bar
  bottomNavRow: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 16,
    backgroundColor: '#F7F6FC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  prevDialogueBtn: {
    minHeight: 46,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    ...softShadow,
  },
  prevDialogueBtnDisabled: {
    opacity: 0.44,
  },
  prevDialogueText: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '700',
    color: '#0F172A',
  },
  pickerButton: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  pageCountText: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  pickerLabel: { fontSize: 13, color: '#5325BB', fontWeight: '700', textAlign: 'center' },
  pickerBackdrop: { flex: 1, backgroundColor: '#11142A70', justifyContent: 'flex-end' },
  pickerSheet: {
    backgroundColor: 'white', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 18, paddingBottom: 32, maxHeight: '85%', gap: 12,
  },
  pickerHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 38 },
  levelRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  levelChoice: {
    minWidth: '30%', flexGrow: 1, padding: 12, borderRadius: 12, backgroundColor: '#F5F5FA',
  },
  picked: { backgroundColor: PURPLE_SOFT, borderWidth: 1, borderColor: '#AE96EB' },
  topicRow: { flexDirection: 'row', gap: 14, alignItems: 'center', padding: 14, borderRadius: 12 },
  topicText: { flex: 1, color: '#1E1B4B', fontSize: 15, fontWeight: '600' },
  nextDialogueBtn: {
    minHeight: 46,
    borderRadius: 999,
    backgroundColor: PURPLE,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: PURPLE,
    shadowOpacity: 0.24,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  nextDialogueText: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});

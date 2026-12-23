import React, { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AudioQuality,
  IOSOutputFormat,
  RecordingOptions,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { HitSlop, Zen, ZenRadius, ZenSpace } from '../../theme';
import { PronunciationResult, UserProfile, VocabWord } from '../../types';
import {
  SENTENCE_SPEECH_RATE,
  speakChinese,
  speakChineseAtRate,
  stopSpeech,
} from '../../utils/speech';
import { SentenceArrangeStage } from './SentenceArrangeStage';
import {
  getCachedToken,
  recordSkillActivity,
  uploadPronunciationRecording,
} from '../../services/api';
import {
  evaluateLearnerChineseSentence,
  SentenceAiEvaluation,
} from '../../services/aiScoringService';
import {
  CheckCircleIcon,
  MicIcon,
  SpeakerIcon,
  TurtleIcon,
} from '../../components/Icons';
import { SpeakingAssessmentResult } from '../speaking/SpeakingAssessmentResult';
import { useVocabularyPronunciation } from './useVocabularyPronunciation';
import {
  classifySpeakingScore,
  SpeakingStudioStage,
} from '../speaking/SpeakingStudioStage';
import { SimpleSentenceChallenge } from './simpleSentenceEngine';
import { LessonApplicationTask } from './mobileGuidedSession';

const INLINE_RECORDING_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 128000,
  android: {
    ...RecordingPresets.HIGH_QUALITY.android,
    extension: '.m4a',
    sampleRate: 16000,
  },
  ios: {
    extension: '.wav',
    outputFormat: IOSOutputFormat.LINEARPCM,
    audioQuality: AudioQuality.MAX,
    sampleRate: 16000,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
};

function cleanShortMeaning(raw: string): string {
  return (raw || '').split(/[;；]/)[0].trim();
}

// ============================================================================
// 1. Guided Quiz Card (Meaning | Listen | Recall Hanzi | Final Mastery)
// ============================================================================
export interface GuidedQuizCardProps {
  isActive: boolean;
  word: VocabWord;
  poolWords: VocabWord[];
  quizMode: 'meaning' | 'listen' | 'recall_hanzi' | 'final';
  stepKey: string;
  allowConfident: boolean;
  onComplete: (correct: boolean, confident?: boolean) => void;
}

export function GuidedQuizCard(props: GuidedQuizCardProps) {
  return <GuidedQuizCardContent key={props.stepKey} {...props} />;
}

const guidedQuizFeedbackMs = 2000;

function GuidedQuizCardContent({
  isActive,
  word,
  poolWords,
  quizMode,
  stepKey,
  allowConfident,
  onComplete,
}: GuidedQuizCardProps) {
  const [answer, setAnswer] = useState<{ selectedId: number | null } | null>(null);
  const [revealListenText, setRevealListenText] = useState(false);

  const answered = answer !== null;
  const isCorrect = answer?.selectedId === word.id;
  const canRepeat = !answered && quizMode !== 'recall_hanzi';
  const { available, repeat, playOnce, stop } = useVocabularyPronunciation({ active: isActive, id: stepKey,
    text: canRepeat ? word.hanzi : undefined });
  const picked = useRef(false);
  const advanced = useRef(false);
  const remaining = useRef(guidedQuizFeedbackMs);
  const finish = (confident = false) => {
    if (!available || advanced.current) return;
    advanced.current = true;
    stop();
    onComplete(isCorrect, confident);
  };
  const autoAdvance = useEffectEvent(() => finish());
  useLayoutEffect(() => {
    if (!answered || !available) return;
    const deadline = Date.now() + remaining.current;
    const timer = setTimeout(() => autoAdvance(), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, deadline - Date.now());
    };
  }, [answered, available]);

  const feedbackRead = useRef(false);
  useEffect(() => {
    if (!answered || !available || feedbackRead.current || advanced.current) return;
    feedbackRead.current = true;
    playOnce(word.hanzi);
  }, [answered, available, playOnce, word.hanzi]);
  const listen = (slow = false) => {
    if (canRepeat) repeat(true, 0, slow);
    else playOnce(word.hanzi, slow);
  };

  const options = useMemo(() => {
    const targetMeaning = cleanShortMeaning(word.meaning).toLowerCase();
    const seenM = new Set<string>([targetMeaning]);
    const seenHz = new Set<string>([word.hanzi]);
    const distractors: VocabWord[] = [];

    const sortedCandidates = [...poolWords].sort(
      (a, b) => ((a.id * 31 + word.id * 17) % 97) - ((b.id * 31 + word.id * 17) % 97)
    );
    for (const c of sortedCandidates) {
      const m = cleanShortMeaning(c.meaning).toLowerCase();
      if (c.id !== word.id && !seenHz.has(c.hanzi) && !seenM.has(m)) {
        seenM.add(m);
        seenHz.add(c.hanzi);
        distractors.push(c);
        if (distractors.length >= 3) break;
      }
    }

    const four = [word, ...distractors];
    return four.sort(
      (a, b) =>
        ((a.id * 19 + stepKey.length * 13) % 59) -
        ((b.id * 19 + stepKey.length * 13) % 59)
    );
  }, [word, poolWords, stepKey]);

  const badgeText =
    quizMode === 'listen'
      ? '🎧 Nghe âm chọn nghĩa'
      : quizMode === 'recall_hanzi'
        ? '✍️ Nhớ chữ Hán từ nghĩa'
        : quizMode === 'final'
          ? '🏆 Kiểm tra chốt bài'
          : '🔍 Kiểm tra nhớ nghĩa';

  const handlePick = (selectedId: number | null) => {
    if (!available || picked.current) return;
    picked.current = true;
    stop();
    setAnswer({ selectedId });
  };

  return (
    <View style={styles.outerWrap}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <View style={styles.phasePill}>
            <Text style={styles.phasePillText}>{badgeText}</Text>
          </View>

          {quizMode === 'listen' ? (
            <View style={styles.promptCenter}>
              <Text style={styles.promptHint}>
                Nghe âm thanh và chọn nghĩa đúng của từ
              </Text>
              <View style={styles.audioActionRow}>
                <TouchableOpacity
                  activeOpacity={0.84}
                  style={styles.bigListenBtn}
                  onPress={() => listen()}
                  accessibilityRole="button"
                  accessibilityLabel="Nghe âm mẫu tốc độ chuẩn"
                >
                  <SpeakerIcon size={22} color={Zen.onPrimary} />
                  <Text style={styles.bigListenBtnText}>Nghe âm mẫu</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.84}
                  style={styles.slowPill}
                  onPress={() => listen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Nghe chậm 0.7x"
                >
                  <TurtleIcon size={16} color={Zen.primary} />
                  <Text style={styles.slowPillText}>0,7×</Text>
                </TouchableOpacity>
              </View>

              {answered || revealListenText ? (
                <Text style={styles.revealedHanzi}>
                  {word.hanzi} · {word.pinyin}
                </Text>
              ) : (
                <TouchableOpacity
                  activeOpacity={0.8}
                  hitSlop={HitSlop.sm}
                  onPress={() => setRevealListenText(true)}
                >
                  <Text style={styles.revealLinkText}>Hiện gợi ý chữ Hán</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : quizMode === 'recall_hanzi' ? (
            <View style={styles.promptCenter}>
              <Text style={styles.promptHint}>
                Từ tiếng Trung nào mang nghĩa dưới đây?
              </Text>
              <Text style={styles.heroViPrompt}>
                {cleanShortMeaning(word.meaning)}
              </Text>
            </View>
          ) : (
            <View style={styles.promptCenter}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => listen()}
              >
                <Text style={styles.heroHanziPrompt}>{word.hanzi}</Text>
              </TouchableOpacity>
              <View style={styles.pinyinInlineRow}>
                <Text style={styles.pinyinText}>{word.pinyin}</Text>
                <TouchableOpacity
                  activeOpacity={0.82}
                  style={styles.smallAudioCircle}
                  onPress={() => listen()}
                >
                  <SpeakerIcon size={15} color={Zen.primary} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* 4 Touch Option Cards */}
          <View style={styles.optionList} accessibilityLabel="Các đáp án">
            {options.map((opt) => {
              const isTarget = opt.id === word.id;
              const isChosen = opt.id === answer?.selectedId;
              const showRight = answered && isTarget;
              const showWrong = answered && isChosen && !isTarget;

              return (
                <TouchableOpacity
                  key={opt.id}
                  activeOpacity={0.85}
                  disabled={answered}
                  style={[
                    styles.optionBtn,
                    showRight && styles.optionBtnRight,
                    showWrong && styles.optionBtnWrong,
                  ]}
                  onPress={() => handlePick(opt.id)}
                  accessibilityRole="button"
                >
                  {quizMode === 'recall_hanzi' ? (
                    <View style={styles.optionHanziRow}>
                      <Text
                        style={[
                          styles.optionHanziText,
                          showRight && styles.optionTextRight,
                          showWrong && styles.optionTextWrong,
                        ]}
                      >
                        {opt.hanzi}
                      </Text>
                      <Text style={styles.optionPinyinSub}>{opt.pinyin}</Text>
                    </View>
                  ) : (
                    <Text
                      style={[
                        styles.optionMeaningText,
                        showRight && styles.optionTextRight,
                        showWrong && styles.optionTextWrong,
                      ]}
                    >
                      {cleanShortMeaning(opt.meaning)}
                    </Text>
                  )}

                  {showRight ? (
                    <Text style={styles.optionStatusRight}>✓ Đúng</Text>
                  ) : showWrong ? (
                    <Text style={styles.optionStatusWrong}>✕ Đã chọn</Text>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>

          {answered ? (
            <View
              accessibilityLiveRegion="polite"
              aria-live="polite"
              style={[
                styles.feedbackBanner,
                isCorrect ? styles.feedbackOk : styles.feedbackRetry,
              ]}
            >
              <Text
                style={[
                  styles.feedbackTitle,
                  isCorrect ? styles.feedbackTitleOk : styles.feedbackTitleRetry,
                ]}
              >
                {isCorrect
                  ? '✓ Chính xác!'
                  : '↻ Chưa đúng — Sẽ ôn lại sau 2 lượt'}
              </Text>
              <Text style={styles.feedbackDetail}>
                {word.hanzi} ({word.pinyin}) — {cleanShortMeaning(word.meaning)}
              </Text>
              <Text style={styles.feedbackDetail}>Đang tự chuyển…</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {(!answered || (allowConfident && isCorrect)) && (
        <View style={styles.bottomDock}>
          {!answered ? (
            <TouchableOpacity
              activeOpacity={0.84}
              style={styles.secondaryBtn}
              onPress={() => handlePick(null)}
            >
              <Text style={styles.secondaryBtnText}>Chưa nhớ · Xem đáp án</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              activeOpacity={0.86}
              style={styles.secondaryBtn}
              onPress={() => finish(true)}
            >
              <Text style={styles.secondaryBtnText}>Đã chắc ✓</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

// ============================================================================
// 2. Guided Simple Sentence Card (Ghép & Gặp từ bằng Câu đơn với từ đã học)
// ============================================================================
export interface GuidedSimpleSentenceCardProps {
  challenge: SimpleSentenceChallenge;
  onComplete: () => void;
}

export function GuidedSimpleSentenceCard(props: GuidedSimpleSentenceCardProps) {
  return <GuidedSimpleSentenceCardContent key={props.challenge.id} {...props} />;
}

function GuidedSimpleSentenceCardContent({
  challenge,
  onComplete,
}: GuidedSimpleSentenceCardProps) {
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [checked, setChecked] = useState<'correct' | 'wrong' | null>(null);

  useEffect(() => {
    speakChineseAtRate(challenge.hanziSentence, SENTENCE_SPEECH_RATE);
  }, [challenge.id, challenge.hanziSentence]);

  const tileById = useMemo(() => {
    const map = new Map<string, { id: string; text: string; isTarget: boolean }>();
    for (const t of challenge.bankTiles) map.set(t.id, t);
    return map;
  }, [challenge.bankTiles]);

  const pickedTiles = pickedIds
    .map((id) => tileById.get(id))
    .filter((x): x is { id: string; text: string; isTarget: boolean } => Boolean(x));

  const handleTapBankTile = (id: string) => {
    if (checked === 'correct') return;
    if (checked === 'wrong') setChecked(null);
    if (pickedIds.includes(id)) return;
    const t = tileById.get(id);
    if (t) speakChineseAtRate(t.text, SENTENCE_SPEECH_RATE);
    setPickedIds((prev) => [...prev, id]);
  };

  const handleRemovePicked = (id: string) => {
    if (checked === 'correct') return;
    if (checked === 'wrong') setChecked(null);
    setPickedIds((prev) => prev.filter((x) => x !== id));
  };

  const handleCheck = () => {
    const built = pickedTiles.map((t) => t.text).join('');
    const expected = challenge.targetTiles.join('');
    if (built === expected) {
      setChecked('correct');
      speakChineseAtRate(challenge.hanziSentence, SENTENCE_SPEECH_RATE);
    } else {
      setChecked('wrong');
    }
  };

  const handleRevealModel = () => {
    // Auto-fill exact target tiles in order so learner sees & hears the right simple sentence
    const used = new Set<string>();
    const orderedIds: string[] = [];
    for (const targetText of challenge.targetTiles) {
      const hit = challenge.bankTiles.find(
        (b) => b.text === targetText && !used.has(b.id)
      );
      if (hit) {
        used.add(hit.id);
        orderedIds.push(hit.id);
      }
    }
    setPickedIds(orderedIds);
    setChecked('correct');
    speakChineseAtRate(challenge.hanziSentence, SENTENCE_SPEECH_RATE);
  };

  return (
    <View style={styles.outerWrap}>
      <SentenceArrangeStage
        vietnamesePrompt={challenge.vietnamese}
        hanziSentence={challenge.hanziSentence}
        pinyin={challenge.pinyin}
        status={
          checked === 'correct'
            ? 'correct'
            : checked === 'wrong'
              ? 'wrong'
              : 'assembling'
        }
        pickedTiles={pickedTiles}
        bankTiles={challenge.bankTiles}
        pickedIds={pickedIds}
        featuredWords={challenge.featuredWords}
        onTapBankTile={(tile) => handleTapBankTile(tile.id)}
        onRemovePickedTile={(tile) => handleRemovePicked(tile.id)}
        onCheck={handleCheck}
        onContinue={onComplete}
        onRevealModel={handleRevealModel}
      />
    </View>
  );
}

// ============================================================================
// 3. Guided Inline AI Speaking Card (Chấm phát âm từng âm tiết + Để nói sau)
// ============================================================================
export interface GuidedInlineSpeakCardProps {
  user: UserProfile;
  levelName: string;
  word: VocabWord;
  isSentence: boolean;
  stepKey: string;
  onDefer: () => void;
  onComplete: (passed: boolean, issueSummary?: string) => void;
}

export function GuidedInlineSpeakCard(props: GuidedInlineSpeakCardProps) {
  return <GuidedInlineSpeakCardContent key={props.stepKey + ':' + props.word.hanzi} {...props} />;
}

function GuidedInlineSpeakCardContent({
  user,
  levelName,
  word,
  isSentence,
  stepKey,
  onDefer,
  onComplete,
}: GuidedInlineSpeakCardProps) {
  const targetHanzi =
    isSentence && word.example ? word.example : word.hanzi;
  const targetPinyin =
    isSentence && word.examplePinyin ? word.examplePinyin : word.pinyin;
  const targetVi =
    isSentence && word.translation
      ? word.translation
      : cleanShortMeaning(word.meaning);

  const recorder = useAudioRecorder(INLINE_RECORDING_OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 200);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [assessing, setAssessing] = useState(false);
  const [result, setResult] = useState<PronunciationResult | null>(null);
  const [selectedSylIdx, setSelectedSylIdx] = useState<number | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [offlineSelfChecked, setOfflineSelfChecked] = useState(false);
  const userPlayer = useAudioPlayer(recordedUri ? { uri: recordedUri } : null);

  useEffect(() => {
    speakChinese(targetHanzi, false);
  }, [stepKey, targetHanzi]);

  const handleToggleRecord = async () => {
    if (assessing) return;
    stopSpeech();

    if (recorderState.isRecording) {
      try {
        await recorder.stop();
        const uri = recorder.uri;
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        }).catch(() => {});

        if (!uri) {
          setStatusNote('Chưa thu được âm thanh, bạn thử bấm thu lại nhé.');
          return;
        }
        setRecordedUri(uri);

        if (user.isOffline || !getCachedToken()) {
          setOfflineSelfChecked(true);
          setStatusNote(
            'Đã thu âm giọng bạn! Bấm «Nghe lại giọng bạn» để đối chiếu với âm mẫu nhé.'
          );
          return;
        }

        setAssessing(true);
        setStatusNote(null);
        const assessment = await uploadPronunciationRecording(
          targetHanzi,
          targetPinyin,
          uri,
          levelName,
          isSentence
        );
        setResult(assessment);
        void recordSkillActivity(
          user,
          'Sentence',
          (assessment.totalScore ?? 75) >= 65 ? 1 : 0,
          1,
          `guided-speak:${targetHanzi}`
        ).catch(() => {});
      } catch (err: any) {
        setOfflineSelfChecked(true);
        setStatusNote(
          err?.message ||
            'Đã lưu bản thu tại máy. Bạn có thể nghe đối chiếu với mẫu rồi tiếp tục.'
        );
      } finally {
        setAssessing(false);
      }
      return;
    }

    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setStatusNote(
          'Ứng dụng cần quyền Micro để thu âm. Bạn có thể cấp quyền hoặc bấm «Để nói sau».'
        );
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      setResult(null);
      setOfflineSelfChecked(false);
      setStatusNote(null);
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      setStatusNote(
        'Thiết bị hiện chưa mở được Micro. Bạn có thể bấm «Để nói sau» để tiếp tục bài học.'
      );
    }
  };

  const playUserRecording = () => {
    if (!recordedUri) return;
    try {
      userPlayer.seekTo(0);
      userPlayer.play();
    } catch {
      // Ignore playback error
    }
  };

  const scoreMeta = result ? classifySpeakingScore(result) : null;
  const hasValidPronunciationScore = Boolean(scoreMeta?.hasValidScore);
  const hasCompletedAttempt = hasValidPronunciationScore || offlineSelfChecked;
  const score10 = scoreMeta?.score10 ?? null;
  const passed = offlineSelfChecked || (score10 !== null && score10 >= 6.0);

  const extractIssueSummary = (): string | undefined => {
    const bad = (result?.syllables || []).filter((s) => s.outcome !== 'match');
    if (bad.length === 0) return undefined;
    return bad
      .slice(0, 2)
      .map((s) => `${s.hanzi || ''} (${s.pinyin || ''})`)
      .join(', ');
  };

  return (
    <View style={styles.outerWrap}>
      <SpeakingStudioStage
        level={Number(word.level) || 1}
        currentWord={word}
        sentenceMode={isSentence}
        targetHanzi={targetHanzi}
        targetPinyin={targetPinyin}
        targetMeaning={targetVi}
        isRecording={recorderState.isRecording}
        assessing={assessing}
        durationMillis={recorderState.durationMillis}
        meteringDb={recorderState.metering}
        recordedUri={recordedUri}
        result={result}
        errorText={statusNote || undefined}
        leftActionLabel={hasCompletedAttempt ? 'Thử lại' : 'Để nói sau'}
        rightActionLabel="Tiếp tục →"
        rightActionDisabled={!hasCompletedAttempt || recorderState.isRecording || assessing}
        onToggleRecord={() => void handleToggleRecord()}
        onPlayUserAudio={playUserRecording}
        onPressLeftAction={() => {
          if (hasCompletedAttempt) {
            setResult(null);
            setOfflineSelfChecked(false);
            setStatusNote(null);
            void handleToggleRecord();
          } else {
            onDefer();
          }
        }}
        onPressRightAction={() => {
          if (hasCompletedAttempt) {
            onComplete(passed, extractIssueSummary());
          } else {
            onDefer();
          }
        }}
        renderDetailExtras={() =>
          result ? (
            <SpeakingAssessmentResult
              embedded
              result={result}
              recordedUri={recordedUri}
              selectedSylIdx={selectedSylIdx}
              onSelectSyllable={setSelectedSylIdx}
              onPlayUserAudio={playUserRecording}
            />
          ) : null
        }
      />
    </View>
  );
}

// ============================================================================
// 4. Chapter Summary, Situational Application & Lesson Summary Views
// ============================================================================
export function GuidedChapterSummaryCard({
  chapterIdx,
  chapterCount,
  chapterWords,
  onContinue,
}: {
  chapterIdx: number;
  chapterCount: number;
  chapterWords: VocabWord[];
  onContinue: () => void;
}) {
  return (
    <View style={styles.outerWrap}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <View style={styles.summaryBadgeWrap}>
            <CheckCircleIcon size={34} color={Zen.primary} />
          </View>
          <Text style={styles.summaryTitle}>
            Hoàn thành Chặng {chapterIdx + 1}/{chapterCount}!
          </Text>
          <Text style={styles.summarySub}>
            Bạn đã nạp từ, vượt qua kiểm tra Nghe – Đọc, ghép câu đơn và luyện phát âm cho {chapterWords.length} từ trong chặng này:
          </Text>

          <View style={styles.summaryWordList}>
            {chapterWords.map((w) => (
              <TouchableOpacity
                key={w.id}
                activeOpacity={0.82}
                style={styles.summaryWordItem}
                onPress={() => speakChinese(w.hanzi, false)}
              >
                <View style={styles.summaryWordLeft}>
                  <Text style={styles.summaryWordHz}>{w.hanzi}</Text>
                  <Text style={styles.summaryWordPy}>{w.pinyin}</Text>
                </View>
                <Text style={styles.summaryWordVi} numberOfLines={1}>
                  {cleanShortMeaning(w.meaning)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>

      <View style={styles.bottomDock}>
        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.primaryBtn}
          onPress={onContinue}
        >
          <Text style={styles.primaryBtnText}>
            {chapterIdx + 1 < chapterCount
              ? `Sang Chặng ${chapterIdx + 2}/${chapterCount} →`
              : 'Tổng kết bài học →'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function GuidedApplicationCard({
  task,
  onStartRoleplay,
  onComplete,
}: {
  task: LessonApplicationTask;
  onStartRoleplay?: (scenarioId: string) => void;
  onComplete: () => void;
}) {
  const [showTranscript, setShowTranscript] = useState(!task.listenFirst);
  const [showVi, setShowVi] = useState(false);
  const [pickedChoice, setPickedChoice] = useState<string | null>(null);
  const [userResponse, setUserResponse] = useState('');
  const [showSample, setShowSample] = useState(false);
  const [gradingSentence, setGradingSentence] = useState(false);
  const [sentenceEval, setSentenceEval] =
    useState<SentenceAiEvaluation | null>(null);

  const isChoiceCorrect = pickedChoice === task.correctChoice;

  const handleGradeSentence = async () => {
    const clean = userResponse.trim();
    if (!clean || gradingSentence) return;
    setGradingSentence(true);
    try {
      const graded = await evaluateLearnerChineseSentence({
        userSentence: clean,
        questionPrompt: task.responseTask,
        checklistHint: task.checklist,
        sampleHanzi: task.sampleHanzi,
        sampleVi: task.sampleVi,
      });
      setSentenceEval(graded);
    } finally {
      setGradingSentence(false);
    }
  };

  return (
    <View style={styles.outerWrap}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <View style={styles.phasePill}>
            <Text style={styles.phasePillText}>
              {task.stageTag || `💬 Vận dụng tình huống · ${task.title}`}
            </Text>
          </View>

          {task.stageTag ? (
            <Text style={styles.appQuestionTitle}>{task.title}</Text>
          ) : null}

          <Text style={styles.speakMeaningSub}>{task.objective}</Text>

          <View style={styles.audioActionRow}>
            <TouchableOpacity
              activeOpacity={0.84}
              style={styles.listenSentencePill}
              onPress={() => speakChinese(task.contextHanzi, false)}
            >
              <SpeakerIcon size={16} color={Zen.primary} />
              <Text style={styles.listenSentenceText}>Nghe hội thoại</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.84}
              style={styles.slowPill}
              onPress={() => speakChinese(task.contextHanzi, true)}
            >
              <TurtleIcon size={15} color={Zen.primary} />
              <Text style={styles.slowPillText}>0,7×</Text>
            </TouchableOpacity>

            {task.listenFirst ? (
              <TouchableOpacity
                activeOpacity={0.82}
                style={styles.slowPill}
                onPress={() => setShowTranscript((v) => !v)}
              >
                <Text style={styles.slowPillText}>
                  {showTranscript ? 'Ẩn lời thoại' : 'Xem lời thoại'}
                </Text>
              </TouchableOpacity>
            ) : null}

            {showTranscript ? (
              <TouchableOpacity
                activeOpacity={0.82}
                style={styles.slowPill}
                onPress={() => setShowVi((v) => !v)}
              >
                <Text style={styles.slowPillText}>
                  {showVi ? 'Ẩn dịch' : 'Xem dịch'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {showTranscript ? (
            <View style={styles.dialogueBox}>
              <Text style={styles.dialogueHanzi}>{task.contextHanzi}</Text>
              {showVi ? (
                <Text style={styles.dialogueVi}>{task.contextVi}</Text>
              ) : null}
            </View>
          ) : null}

          <Text style={styles.appQuestionTitle}>{task.question}</Text>
          <View style={styles.optionList}>
            {task.choices.map((ch) => {
              const chosen = pickedChoice === ch;
              const right = chosen && ch === task.correctChoice;
              const wrong = chosen && ch !== task.correctChoice;
              return (
                <TouchableOpacity
                  key={ch}
                  activeOpacity={0.85}
                  disabled={isChoiceCorrect}
                  style={[
                    styles.optionBtn,
                    right && styles.optionBtnRight,
                    wrong && styles.optionBtnWrong,
                  ]}
                  onPress={() => setPickedChoice(ch)}
                >
                  <Text style={styles.optionMeaningText}>{ch}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {pickedChoice ? (
            <View
              style={[
                styles.feedbackBanner,
                isChoiceCorrect ? styles.feedbackOk : styles.feedbackRetry,
              ]}
            >
              <Text
                style={
                  isChoiceCorrect
                    ? styles.feedbackTitleOk
                    : styles.feedbackTitleRetry
                }
              >
                {isChoiceCorrect
                  ? `✓ ${task.explanation}`
                  : 'Chưa đúng, bạn nghe hoặc đọc lại hội thoại rồi chọn đáp án khác nhé.'}
              </Text>
            </View>
          ) : null}

          {isChoiceCorrect ? (
            <View style={styles.responseSection}>
              <Text style={styles.appQuestionTitle}>{task.responseTask}</Text>
              <Text style={styles.checklistText}>Gợi ý: {task.checklist}</Text>
              <TextInput
                value={userResponse}
                onChangeText={(txt) => {
                  setUserResponse(txt);
                  if (sentenceEval) setSentenceEval(null);
                }}
                placeholder="Nhập câu trả lời tiếng Trung của bạn…"
                placeholderTextColor={Zen.inkSubtle}
                style={styles.responseInput}
                multiline
              />
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <TouchableOpacity
                  activeOpacity={0.86}
                  disabled={!userResponse.trim() || gradingSentence}
                  style={[
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: 999,
                      backgroundColor: '#15803D',
                    },
                    (!userResponse.trim() || gradingSentence) && {
                      opacity: 0.48,
                    },
                  ]}
                  onPress={() => void handleGradeSentence()}
                  accessibilityRole="button"
                  accessibilityLabel="AI Chấm điểm câu trả lời"
                >
                  {gradingSentence ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : null}
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: '800',
                      color: '#FFFFFF',
                    }}
                  >
                    {gradingSentence ? 'AI đang chấm…' : '✨ AI Chấm câu'}
                  </Text>
                </TouchableOpacity>

                {!showSample ? (
                  <TouchableOpacity
                    activeOpacity={0.84}
                    style={styles.listenSentencePill}
                    onPress={() => {
                      setShowSample(true);
                      speakChinese(task.sampleHanzi, false);
                    }}
                  >
                    <Text style={styles.listenSentenceText}>
                      Đối chiếu câu mẫu
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {sentenceEval ? (
                <View
                  style={{
                    borderRadius: 16,
                    borderWidth: 1,
                    padding: 13,
                    gap: 8,
                    backgroundColor:
                      sentenceEval.tier === 'excellent'
                        ? '#ECF9F0'
                        : sentenceEval.tier === 'good'
                          ? '#FEF7E6'
                          : '#FEF0EE',
                    borderColor:
                      sentenceEval.tier === 'excellent'
                        ? '#BBF7D0'
                        : sentenceEval.tier === 'good'
                          ? '#FDE68A'
                          : '#FECACA',
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <View
                      style={{ flexDirection: 'row', alignItems: 'baseline' }}
                    >
                      <Text
                        style={{
                          fontSize: 24,
                          fontWeight: '900',
                          color:
                            sentenceEval.tier === 'excellent'
                              ? '#16A34A'
                              : sentenceEval.tier === 'good'
                                ? '#D97706'
                                : '#DC2626',
                        }}
                      >
                        {sentenceEval.score10Text}
                      </Text>
                      <Text
                        style={{
                          fontSize: 13.5,
                          fontWeight: '700',
                          color: '#475569',
                        }}
                      >
                        {' '}
                        / 10
                      </Text>
                    </View>

                    <View
                      style={{
                        paddingHorizontal: 11,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor:
                          sentenceEval.tier === 'excellent'
                            ? '#DCFCE7'
                            : sentenceEval.tier === 'good'
                              ? '#FEF0C7'
                              : '#FEE2E2',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: '800',
                          color:
                            sentenceEval.tier === 'excellent'
                              ? '#15803D'
                              : sentenceEval.tier === 'good'
                                ? '#B45309'
                                : '#B91C1C',
                        }}
                      >
                        {sentenceEval.tierLabel}
                      </Text>
                    </View>
                  </View>

                  <Text
                    style={{
                      fontSize: 13.5,
                      lineHeight: 19,
                      fontWeight: '600',
                      color: '#1E293B',
                    }}
                  >
                    {sentenceEval.feedbackVi}
                  </Text>

                  <TouchableOpacity
                    activeOpacity={0.82}
                    onPress={() =>
                      speakChinese(sentenceEval.suggestedHanzi, false)
                    }
                    style={{
                      backgroundColor: '#FFFFFF',
                      borderRadius: 12,
                      padding: 10,
                      borderWidth: 1,
                      borderColor: '#E2E8F0',
                      gap: 3,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '700',
                        color: '#15803D',
                      }}
                    >
                      🔊 Câu gợi ý chuẩn (chạm để nghe):
                    </Text>
                    <Text
                      style={{
                        fontSize: 16.5,
                        fontWeight: '800',
                        color: '#0F172A',
                      }}
                    >
                      {sentenceEval.suggestedHanzi}
                    </Text>
                    {sentenceEval.suggestedPinyin ? (
                      <Text style={{ fontSize: 12.5, color: '#475569' }}>
                        {sentenceEval.suggestedPinyin}
                      </Text>
                    ) : null}
                    <Text style={{ fontSize: 13, color: '#334155' }}>
                      {sentenceEval.suggestedVi}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              {showSample && !sentenceEval ? (
                <View style={[styles.feedbackBanner, styles.feedbackOk]}>
                  <Text style={styles.feedbackTitleOk}>Câu phản hồi mẫu:</Text>
                  <Text style={styles.completedSentenceHanzi}>
                    {task.sampleHanzi}
                  </Text>
                  <Text style={styles.feedbackDetail}>{task.sampleVi}</Text>
                </View>
              ) : null}
              {task.roleplayScenarioId && onStartRoleplay ? (
                <TouchableOpacity
                  activeOpacity={0.86}
                  style={styles.deferredSpeechBtn}
                  onPress={() => onStartRoleplay(task.roleplayScenarioId!)}
                  accessibilityRole="button"
                >
                  <MicIcon size={17} color={Zen.primary} />
                  <Text style={styles.deferredSpeechText}>
                    🎙️ Nói nhập vai trực tiếp với Gia sư AI →
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={styles.bottomDock}>
        <TouchableOpacity
          activeOpacity={0.88}
          disabled={!isChoiceCorrect}
          style={[styles.primaryBtn, !isChoiceCorrect && styles.btnDisabled]}
          onPress={onComplete}
        >
          <Text style={styles.primaryBtnText}>Hoàn thành vận dụng ✓</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function GuidedLessonSummaryCard({
  lessonTitle,
  totalWords,
  deferredSpeechCount,
  scheduledSrsCount,
  hasNextLesson,
  onReplayDeferredSpeech,
  onRestartLesson,
  onNextLesson,
  onBackRoadmap,
}: {
  lessonTitle: string;
  totalWords: number;
  deferredSpeechCount: number;
  scheduledSrsCount: number;
  hasNextLesson: boolean;
  onReplayDeferredSpeech: () => void;
  onRestartLesson: () => void;
  onNextLesson: () => void;
  onBackRoadmap: () => void;
}) {
  return (
    <View style={styles.outerWrap}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <View style={styles.summaryBadgeWrap}>
            <CheckCircleIcon size={40} color={Zen.primary} />
          </View>
          <Text style={styles.summaryTitle}>Chúc mừng hoàn thành bài học!</Text>
          <Text style={styles.summarySub}>
            {lessonTitle} · Bạn đã hoàn tất trọn vẹn {totalWords} từ vựng cùng phần ghép câu đơn thực tế.
          </Text>

          {scheduledSrsCount > 0 ? (
            <View style={styles.srsInfoBox}>
              <Text style={styles.srsInfoTitle}>
                📅 Đã lên lịch ôn ngắt quãng (1 → 3 → 7 ngày)
              </Text>
              <Text style={styles.srsInfoSub}>
                {scheduledSrsCount} mục cần củng cố thêm đã được hẹn lịch nhắc ôn tự động trong Sổ tay & Lộ trình.
              </Text>
            </View>
          ) : (
            <View style={styles.srsInfoBox}>
              <Text style={styles.srsInfoTitle}>🌟 Độ chính xác tuyệt vời</Text>
              <Text style={styles.srsInfoSub}>
                Toàn bộ từ trong bài đã được lưu vào Sổ tay từ đã thuộc.
              </Text>
            </View>
          )}

          {deferredSpeechCount > 0 ? (
            <TouchableOpacity
              activeOpacity={0.86}
              style={styles.deferredSpeechBtn}
              onPress={onReplayDeferredSpeech}
            >
              <MicIcon size={18} color={Zen.primary} />
              <Text style={styles.deferredSpeechText}>
                Nói bù {deferredSpeechCount} mục đã hoãn trong bài
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </ScrollView>

      <View style={styles.bottomDock}>
        <TouchableOpacity
          activeOpacity={0.84}
          style={styles.secondaryBtn}
          onPress={onRestartLesson}
        >
          <Text style={styles.secondaryBtnText}>Ôn lại bài</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.primaryBtn}
          onPress={hasNextLesson ? onNextLesson : onBackRoadmap}
        >
          <Text style={styles.primaryBtnText}>
            {hasNextLesson ? 'Bài tiếp theo →' : 'Về lộ trình ✓'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: ZenSpace.md,
    paddingTop: 6,
    paddingBottom: ZenSpace.lg,
  },
  card: {
    backgroundColor: Zen.surface,
    borderRadius: 28,
    padding: 18,
    borderWidth: 1,
    borderColor: Zen.border,
    gap: 14,
  },
  phasePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primarySoft,
    borderWidth: 1,
    borderColor: '#C5E4D3',
  },
  phasePillText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  promptCenter: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  promptHint: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    color: Zen.inkMuted,
    textAlign: 'center',
  },
  heroHanziPrompt: {
    fontSize: 44,
    lineHeight: 54,
    fontWeight: '800',
    color: Zen.ink,
    textAlign: 'center',
  },
  speakSentenceHanzi: {
    fontSize: 26,
    lineHeight: 36,
    fontWeight: '800',
    color: Zen.ink,
    textAlign: 'center',
  },
  heroViPrompt: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: '800',
    color: Zen.ink,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  pinyinInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pinyinText: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    color: Zen.primary,
    textAlign: 'center',
  },
  speakMeaningSub: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    color: Zen.inkMuted,
    textAlign: 'center',
  },
  smallAudioCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Zen.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  bigListenBtn: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bigListenBtnText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: Zen.onPrimary,
  },
  listenSentencePill: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primarySoft,
    borderWidth: 1,
    borderColor: '#C5E4D3',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  listenSentenceText: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  slowPill: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.paper,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  slowPillText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: Zen.primary,
  },
  revealLinkText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: Zen.primary,
    textDecorationLine: 'underline',
  },
  revealedHanzi: {
    fontSize: 20,
    lineHeight: 27,
    fontWeight: '800',
    color: Zen.ink,
  },
  optionList: {
    gap: 10,
  },
  optionBtn: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: ZenRadius.lg,
    backgroundColor: Zen.paper,
    borderWidth: 1.5,
    borderColor: Zen.paperBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  optionBtnRight: {
    backgroundColor: '#E4F5EC',
    borderColor: Zen.primary,
  },
  optionBtnWrong: {
    backgroundColor: '#FCEBE6',
    borderColor: Zen.coral,
  },
  optionMeaningText: {
    flex: 1,
    fontSize: 15.5,
    lineHeight: 22,
    fontWeight: '700',
    color: Zen.ink,
  },
  optionHanziRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 10,
  },
  optionHanziText: {
    fontSize: 21,
    lineHeight: 28,
    fontWeight: '800',
    color: Zen.ink,
  },
  optionPinyinSub: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
    color: Zen.inkMuted,
  },
  optionTextRight: {
    color: Zen.primaryPressed,
  },
  optionTextWrong: {
    color: '#B42318',
  },
  optionStatusRight: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
    color: Zen.primary,
  },
  optionStatusWrong: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
    color: '#B42318',
  },
  feedbackBanner: {
    borderRadius: ZenRadius.md,
    padding: 13,
    gap: 5,
    borderWidth: 1,
  },
  feedbackOk: {
    backgroundColor: '#EAF6EF',
    borderColor: '#B8E0C8',
  },
  feedbackRetry: {
    backgroundColor: '#FDF0EC',
    borderColor: '#F4C6B8',
  },
  feedbackTitle: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '800',
  },
  feedbackTitleOk: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  feedbackTitleRetry: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '800',
    color: '#B42318',
  },
  feedbackDetail: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: Zen.ink,
  },
  sentencePromptVi: {
    fontSize: 18.5,
    lineHeight: 26,
    fontWeight: '800',
    color: Zen.ink,
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  answerTray: {
    minHeight: 74,
    borderRadius: ZenRadius.lg,
    backgroundColor: Zen.paper,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Zen.borderStrong,
    padding: 12,
    justifyContent: 'center',
  },
  answerTrayOk: {
    borderStyle: 'solid',
    borderColor: Zen.primary,
    backgroundColor: '#EDF8F1',
  },
  answerTrayWrong: {
    borderStyle: 'solid',
    borderColor: Zen.coral,
    backgroundColor: '#FEF3EF',
  },
  answerPlaceholder: {
    fontSize: 13.5,
    lineHeight: 19,
    color: Zen.inkSubtle,
    textAlign: 'center',
    fontWeight: '600',
  },
  tileWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  wordTilePicked: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: Zen.surface,
    borderWidth: 1.5,
    borderColor: Zen.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordTilePickedOk: {
    backgroundColor: Zen.primary,
  },
  wordTilePickedText: {
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '800',
    color: Zen.ink,
  },
  bankWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 9,
    paddingVertical: 4,
  },
  wordTileBank: {
    minHeight: 46,
    minWidth: 52,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 13,
    backgroundColor: Zen.surface,
    borderWidth: 1.5,
    borderColor: Zen.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordTileBankUsed: {
    backgroundColor: Zen.border,
    borderColor: Zen.border,
    opacity: 0.35,
  },
  wordTileBankText: {
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '800',
    color: Zen.ink,
  },
  wordTileBankTextUsed: {
    color: 'transparent',
  },
  inlineRevealBtn: {
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  completedSentenceHanzi: {
    fontSize: 21,
    lineHeight: 29,
    fontWeight: '800',
    color: Zen.ink,
    marginTop: 2,
  },
  completedSentencePinyin: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '600',
    color: Zen.primary,
  },
  featuredWordsBox: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#CBE7D6',
    gap: 6,
  },
  featuredWordsHeader: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
    color: Zen.inkMuted,
  },
  featuredChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  featuredWordChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: '#B8E0C8',
  },
  featuredWordHz: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  featuredWordVi: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
    color: Zen.inkMuted,
  },
  assessingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  assessingText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    color: Zen.primary,
  },
  noteBox: {
    padding: 12,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.paper,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
  },
  noteBoxText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    color: Zen.inkMuted,
    textAlign: 'center',
  },
  summaryBadgeWrap: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Zen.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTitle: {
    fontSize: 21,
    lineHeight: 28,
    fontWeight: '800',
    color: Zen.ink,
    textAlign: 'center',
  },
  summarySub: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    color: Zen.inkMuted,
    textAlign: 'center',
  },
  summaryWordList: {
    gap: 8,
    marginTop: 4,
  },
  summaryWordItem: {
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.paper,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  summaryWordLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  summaryWordHz: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    color: Zen.ink,
  },
  summaryWordPy: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '600',
    color: Zen.primary,
  },
  summaryWordVi: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '600',
    color: Zen.inkMuted,
    textAlign: 'right',
  },
  dialogueBox: {
    padding: 14,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.paper,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
    gap: 8,
  },
  dialogueHanzi: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '700',
    color: Zen.ink,
  },
  dialogueVi: {
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '500',
    color: Zen.inkMuted,
  },
  appQuestionTitle: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '800',
    color: Zen.ink,
  },
  responseSection: {
    gap: 8,
    marginTop: 4,
  },
  checklistText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: Zen.inkMuted,
  },
  responseInput: {
    minHeight: 68,
    borderRadius: ZenRadius.md,
    borderWidth: 1,
    borderColor: Zen.borderStrong,
    backgroundColor: Zen.paper,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    lineHeight: 21,
    color: Zen.ink,
    textAlignVertical: 'top',
  },
  srsInfoBox: {
    padding: 14,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.paper,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
    gap: 4,
  },
  srsInfoTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '800',
    color: Zen.ink,
  },
  srsInfoSub: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
    color: Zen.inkMuted,
  },
  deferredSpeechBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: ZenRadius.lg,
    backgroundColor: Zen.primarySoft,
    borderWidth: 1,
    borderColor: '#B8E0C8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  deferredSpeechText: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  bottomDock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: ZenSpace.md,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: Zen.canvas,
    borderTopWidth: 1,
    borderTopColor: Zen.border,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.surface,
    borderWidth: 1.5,
    borderColor: Zen.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: Zen.ink,
  },
  primaryBtn: {
    flex: 1.35,
    minHeight: 52,
    paddingHorizontal: 18,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingActiveBtn: {
    backgroundColor: Zen.coral,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  primaryBtnText: {
    fontSize: 15.5,
    lineHeight: 21,
    fontWeight: '800',
    color: Zen.onPrimary,
  },
  btnInlineIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  stopSquareShape: {
    width: 13,
    height: 13,
    borderRadius: 3,
    backgroundColor: Zen.onPrimary,
  },
});

import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AudioQuality,
  getRecordingPermissionsAsync,
  IOSOutputFormat,
  RecordingOptions,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { Colors } from '../theme';
import {
  PronunciationResult,
  SyllableFeedback,
  UserProfile,
  VocabWord,
} from '../types';
import { fetchLesson, uploadPronunciationRecording } from '../services/api';
import { speakChinese, stopSpeech } from '../utils/speech';
import { LessonHeaderBar } from '../components/LessonHeaderBar';
import {
  BambooCardWatermark,
  CheckCircleIcon,
  MicIcon,
  PlayIcon,
  RetryIcon,
  SpeakerIcon,
  StopIcon,
  WarningIcon,
  WaveformStrip,
} from '../components/Icons';

interface Props {
  user: UserProfile;
  level: number;
  page: number;
  onChangeLevel: (lv: number) => void;
  onChangePage: (p: number) => void;
  initialWord?: VocabWord | null;
  onBackHome?: () => void;
}

const SPEAKING_RECORDING_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 64000,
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

export function SpeakingScreen({
  user,
  level,
  page,
  onChangeLevel,
  onChangePage,
  initialWord,
  onBackHome,
}: Props) {
  const [words, setWords] = useState<VocabWord[]>([]);
  const [lastPage, setLastPage] = useState(1);
  const [lessonTitle, setLessonTitle] = useState('');
  const [index, setIndex] = useState(0);
  const [sentenceMode, setSentenceMode] = useState(false);
  const [recordingActive, setRecordingActive] = useState(false);
  const [startingMic, setStartingMic] = useState(false);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [assessing, setAssessing] = useState(false);
  const [result, setResult] = useState<PronunciationResult | null>(null);
  const [selectedSylIdx, setSelectedSylIdx] = useState<number | null>(null);
  const [errorText, setErrorText] = useState('');

  const recordStartedAtRef = useRef<number>(0);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const isPreparedRef = useRef<boolean>(false);
  const warmPromiseRef = useRef<Promise<boolean> | null>(null);
  const audioModeReadyRef = useRef<boolean>(false);

  const recorder = useAudioRecorder(SPEAKING_RECORDING_OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 100);
  const player = useAudioPlayer(recordedUri, { keepAudioSessionActive: true });

  const warmRecorderAsync = async (
    requestPermission: boolean
  ): Promise<boolean> => {
    if (Platform.OS === 'web') return false;

    if (isPreparedRef.current) {
      try {
        const st = recorder.getStatus();
        if (st.canRecord && !st.mediaServicesDidReset && !st.isRecording) {
          return true;
        }
      } catch {
        // Fall through to re-prepare
      }
      isPreparedRef.current = false;
    }

    if (warmPromiseRef.current) {
      return warmPromiseRef.current;
    }

    const job = (async () => {
      try {
        let perm = await getRecordingPermissionsAsync();
        if (!perm.granted) {
          if (!requestPermission) return false;
          perm = await requestRecordingPermissionsAsync();
          if (!perm.granted) return false;
        }

        if (!audioModeReadyRef.current) {
          await setAudioModeAsync({
            allowsRecording: true,
            playsInSilentMode: true,
            shouldRouteThroughEarpiece: false,
          });
          audioModeReadyRef.current = true;
        }

        await recorder.prepareToRecordAsync();
        isPreparedRef.current = true;
        return true;
      } catch {
        audioModeReadyRef.current = false;
        isPreparedRef.current = false;
        return false;
      } finally {
        warmPromiseRef.current = null;
      }
    })();

    warmPromiseRef.current = job;
    return job;
  };

  useEffect(() => {
    void warmRecorderAsync(true);
    return () => {
      audioModeReadyRef.current = false;
      isPreparedRef.current = false;
      if (Platform.OS !== 'web') {
        setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        }).catch(() => {});
      }
    };
  }, [recorder]);

  useEffect(() => {
    let active = true;
    (async () => {
      const lesson = await fetchLesson(user, level, page);
      if (!active) return;
      setLastPage(lesson.lastPage || 1);
      setLessonTitle(lesson.lessonTitle || `Bài ${page}`);
      let list = lesson.words;
      if (initialWord) {
        const existingIdx = list.findIndex(
          (w) => w.hanzi === initialWord.hanzi
        );
        if (existingIdx >= 0) {
          setIndex(existingIdx);
        } else {
          list = [initialWord, ...list];
          setIndex(0);
        }
      } else {
        setIndex(0);
      }
      setWords(list);
      setSentenceMode(false);
      setResult(null);
      setSelectedSylIdx(null);
      setRecordedUri(null);
      setErrorText('');
    })();
    return () => {
      active = false;
    };
  }, [user, level, page, initialWord]);

  const current = words[index] ||
    initialWord || {
      id: 101,
      hanzi: '家庭',
      pinyin: 'jiātíng',
      meaning: 'Gia đình',
      example: '我爱我的家庭。',
      translation: 'Tôi yêu gia đình của tôi.',
      learned: false,
    };

  const targetHanzi =
    sentenceMode && current.example ? current.example : current.hanzi;
  const targetPinyin =
    sentenceMode && current.example
      ? current.examplePinyin || ''
      : current.pinyin;
  const targetMeaning =
    sentenceMode && current.translation ? current.translation : current.meaning;

  const isCurrentlyRecording = recordingActive || recorderState.isRecording;

  const handleToggleRecord = async () => {
    if (startingMic || assessing) return;
    setErrorText('');

    if (isCurrentlyRecording || recorder.isRecording) {
      try {
        const elapsedMs = Date.now() - recordStartedAtRef.current;
        if (elapsedMs < 200) {
          await new Promise((r) => setTimeout(r, 200 - elapsedMs));
        }
        await recorder.stop();
        isPreparedRef.current = false;
        setRecordingActive(false);

        const uri = recorder.uri || recorderState.url;
        void warmRecorderAsync(false);

        if (!uri) {
          setErrorText('Chưa lưu được âm thanh, bạn hãy thử bấm đọc lại nhé.');
          return;
        }
        setRecordedUri(uri);
        await evaluateAudio(uri);
      } catch (err: any) {
        isPreparedRef.current = false;
        setRecordingActive(false);
        void warmRecorderAsync(false);
        setErrorText(err?.message || 'Lỗi khi dừng thu âm.');
      }
      return;
    }

    // FAST PATH: Zero-await synchronous start (< 5ms, identical to Desktop!)
    if (Platform.OS !== 'web') {
      try {
        const st = recorder.getStatus();
        if (isPreparedRef.current && st.canRecord && !st.mediaServicesDidReset) {
          stopSpeech();
          if (player.playing) {
            player.pause();
          }
          setSelectedSylIdx(null);
          setResult(null);
          recorder.record();
          isPreparedRef.current = false;
          recordStartedAtRef.current = Date.now();
          setRecordingActive(true);
          return;
        }
      } catch {
        isPreparedRef.current = false;
        audioModeReadyRef.current = false;
      }
    }

    // Fallback path (first-ever permission prompt, Web, or after OS phone-call interruption)
    setStartingMic(true);
    try {
      stopSpeech();
      if (player.playing) {
        player.pause();
      }

      if (Platform.OS === 'web') {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) {
          setErrorText(
            'Bạn hãy cho phép ứng dụng dùng Micro để tập phát âm nhé.'
          );
          return;
        }
        await recorder.prepareToRecordAsync();
      } else {
        const ready = await warmRecorderAsync(true);
        if (!ready) {
          const perm = await getRecordingPermissionsAsync();
          setErrorText(
            !perm.granted
              ? 'Bạn hãy cho phép ứng dụng dùng Micro để tập phát âm nhé.'
              : 'Không thể bật micro trên điện thoại.'
          );
          return;
        }
      }

      setSelectedSylIdx(null);
      setResult(null);
      recorder.record();
      isPreparedRef.current = false;
      recordStartedAtRef.current = Date.now();
      setRecordingActive(true);
    } catch (err: any) {
      isPreparedRef.current = false;
      audioModeReadyRef.current = false;
      setRecordingActive(false);
      setErrorText(err?.message || 'Không thể bật micro trên điện thoại.');
    } finally {
      setStartingMic(false);
    }
  };

  const evaluateAudio = async (uri: string) => {
    if (user.isOffline) {
      setErrorText(
        'Đã ghi âm xong! Bạn bấm "Nghe bản thu" bên dưới để nghe lại nhé.'
      );
      return;
    }
    setAssessing(true);
    setErrorText('');
    try {
      const res = await uploadPronunciationRecording(
        targetHanzi,
        sentenceMode ? targetPinyin : current.pinyin,
        uri,
        `HSK ${level}`,
        sentenceMode
      );
      setSelectedSylIdx(null);
      setResult(res);
    } catch (err: any) {
      setErrorText(err?.message || 'Chưa kết nối được máy chủ chấm điểm.');
    } finally {
      setAssessing(false);
    }
  };

  const handlePlayUserAudio = async () => {
    if (!recordedUri) return;
    stopSpeech();
    await player.seekTo(0).catch(() => {});
    player.play();
  };

  const selectWordAt = (nextIdx: number) => {
    const targetWord = words[nextIdx];
    setIndex(nextIdx);
    if (!targetWord?.example) {
      setSentenceMode(false);
    }
    setResult(null);
    setSelectedSylIdx(null);
    setRecordedUri(null);
    setErrorText('');
  };

  const selectPrevWord = () => {
    if (words.length === 0) return;
    if (index > 0) {
      selectWordAt(index - 1);
    } else if (page > 1) {
      onChangePage(page - 1);
    }
  };

  const selectNextWord = () => {
    if (words.length === 0) return;
    if (index < words.length - 1) {
      selectWordAt(index + 1);
    } else if (page < lastPage) {
      onChangePage(page + 1);
    } else {
      selectWordAt(0);
    }
  };

  const syllables: SyllableFeedback[] = result?.syllables || [];
  const scoreVal = result?.totalScore ?? result?.estimatedScore ?? null;
  const hasScore = scoreVal !== null && scoreVal !== undefined;
  const hasRangeOnly =
    !hasScore &&
    result?.scoreLower !== null &&
    result?.scoreLower !== undefined &&
    result?.scoreUpper !== null &&
    result?.scoreUpper !== undefined;
  const issueSyllables = syllables.filter((s) => s.outcome !== 'match');
  const applicableCriteria = result?.scores
    ? [
        { label: 'Thanh mẫu', item: result.scores.initials },
        { label: 'Vận mẫu', item: result.scores.finals },
        { label: 'Thanh điệu', item: result.scores.tones },
        { label: 'Âm tiết', item: result.scores.syllables },
        { label: 'Tự nhiên', item: result.scores.naturalness },
      ].filter(
        (c) =>
          (c.item?.targets ?? c.item?.maximum ?? 0) > 0 &&
          (c.item?.maximum ?? 0) > 0
      )
    : [];
  const hasResult = Boolean(result);
  const isWarmScore = !hasScore || scoreVal < 70;

  return (
    <View style={styles.screenRoot}>
      <ScrollView
        ref={scrollRef}
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Compact Single-Row Lesson Header */}
        <LessonHeaderBar
          user={user}
          level={level}
          page={page}
          lastPage={lastPage}
          lessonTitle={lessonTitle}
          rightBadgeText={
            words.length > 0 ? `${index + 1}/${words.length}` : undefined
          }
          disabled={isCurrentlyRecording || assessing}
          onBack={onBackHome}
          onChangeLevel={onChangeLevel}
          onChangePage={onChangePage}
        />

        {/* 2. 1-Tap Horizontal Word Strip */}
        {words.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.wordStrip}
          >
            {words.map((w, idx) => {
              const active = idx === index;
              return (
                <TouchableOpacity
                  key={`${w.id}-${idx}`}
                  activeOpacity={0.82}
                  disabled={isCurrentlyRecording || assessing}
                  style={[styles.wordChip, active && styles.wordChipActive]}
                  onPress={() => selectWordAt(idx)}
                >
                  <Text
                    style={[
                      styles.wordChipText,
                      active && styles.wordChipTextActive,
                    ]}
                  >
                    {w.hanzi}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* 3. Botanical White Prompt Card (Compacts smoothly when AI Score Card opens) */}
        <View style={[styles.promptCard, hasResult && styles.promptCardCompact]}>
          <View pointerEvents="none" style={styles.watermarkLeft}>
            <BambooCardWatermark side="left" />
          </View>
          <View pointerEvents="none" style={styles.watermarkRight}>
            <BambooCardWatermark side="right" />
          </View>

          {/* Top Controls inside Prompt Card */}
          <View style={styles.cardTopControls}>
            {current.example ? (
              <View style={styles.modeToggle}>
                <TouchableOpacity
                  activeOpacity={0.82}
                  disabled={isCurrentlyRecording || assessing}
                  style={[
                    styles.modeToggleBtn,
                    !sentenceMode && styles.modeToggleBtnActive,
                  ]}
                  onPress={() => {
                    setSentenceMode(false);
                    setSelectedSylIdx(null);
                    setResult(null);
                  }}
                >
                  <Text
                    style={[
                      styles.modeToggleText,
                      !sentenceMode && styles.modeToggleTextActive,
                    ]}
                  >
                    Đọc từ
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.82}
                  disabled={isCurrentlyRecording || assessing}
                  style={[
                    styles.modeToggleBtn,
                    sentenceMode && styles.modeToggleBtnActive,
                  ]}
                  onPress={() => {
                    setSentenceMode(true);
                    setSelectedSylIdx(null);
                    setResult(null);
                  }}
                >
                  <Text
                    style={[
                      styles.modeToggleText,
                      sentenceMode && styles.modeToggleTextActive,
                    ]}
                  >
                    Đọc câu
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.modeBadgeStatic}>
                <Text style={styles.modeBadgeStaticText}>Luyện phát âm AI</Text>
              </View>
            )}

            <View style={styles.sampleBtnsRow}>
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={isCurrentlyRecording || startingMic}
                style={styles.samplePillBtn}
                onPress={() => speakChinese(targetHanzi, false)}
              >
                <SpeakerIcon size={14} color="#157A50" />
                <Text style={styles.samplePillText}>Mẫu</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                disabled={isCurrentlyRecording || startingMic}
                style={styles.slowPillBtn}
                onPress={() => speakChinese(targetHanzi, true)}
              >
                <Text style={styles.slowPillText}>0,7×</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Center Target Hanzi + Speaker/Pinyin + Meaning */}
          <View
            style={[
              styles.promptCenterBlock,
              hasResult && styles.promptCenterCompact,
            ]}
          >
            <Text
              style={[
                styles.hanziHero,
                sentenceMode && styles.hanziSentence,
                hasResult &&
                  (sentenceMode
                    ? styles.hanziSentenceCompact
                    : styles.hanziCompact),
              ]}
            >
              {targetHanzi}
            </Text>

            {targetPinyin ? (
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={isCurrentlyRecording || startingMic}
                style={styles.pinyinTapRow}
                onPress={() => speakChinese(targetHanzi, false)}
              >
                {!hasResult ? (
                  <View style={styles.speakerCircle}>
                    <SpeakerIcon size={15} color="#157A50" />
                  </View>
                ) : null}
                <Text
                  style={[
                    styles.pinyinHero,
                    hasResult && styles.pinyinCompact,
                  ]}
                >
                  {targetPinyin}
                </Text>
              </TouchableOpacity>
            ) : null}

            <Text
              style={[styles.meaningHero, hasResult && styles.meaningCompact]}
              numberOfLines={2}
            >
              {targetMeaning}
            </Text>
          </View>

          {/* Integrated Status Strip when no Result Card is open */}
          {!hasResult && (
            <View
              style={[
                styles.liveStagePill,
                isCurrentlyRecording && styles.liveStageRecording,
              ]}
            >
              {isCurrentlyRecording ? (
                <>
                  <View style={styles.redPulseDot} />
                  <WaveformStrip
                    active
                    color="#DC2626"
                    width={76}
                    height={18}
                  />
                  <Text style={styles.liveRecordingLabel}>
                    Đang thu{' '}
                    {Math.max(0.1, recorderState.durationMillis / 1000).toFixed(
                      1
                    )}
                    s · Bấm Dừng khi xong
                  </Text>
                </>
              ) : assessing ? (
                <>
                  <ActivityIndicator size="small" color="#157A50" />
                  <Text style={styles.liveAssessingLabel}>
                    AI đang chấm thanh điệu & âm tiết...
                  </Text>
                </>
              ) : recordedUri ? (
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={styles.replayInlineRow}
                  onPress={handlePlayUserAudio}
                >
                  <PlayIcon size={14} color="#125E40" />
                  <Text style={styles.liveHintLabel}>Nghe lại bản thu vừa đọc</Text>
                </TouchableOpacity>
              ) : (
                <>
                  <WaveformStrip
                    active={false}
                    color="#5B9E77"
                    width={64}
                    height={16}
                  />
                  <Text style={styles.liveHintLabel}>
                    Nghe mẫu rồi bấm nút Micro bên dưới để đọc
                  </Text>
                </>
              )}
            </View>
          )}
        </View>

        {/* Live Recording or Assessing Strip when Result Card IS already on screen */}
        {hasResult && isCurrentlyRecording && (
          <View style={styles.compactStatusBanner}>
            <View style={styles.redPulseDot} />
            <Text style={styles.liveRecordingLabel}>
              Đang thu{' '}
              {Math.max(0.1, recorderState.durationMillis / 1000).toFixed(1)}s ·
              Bấm Dừng khi xong
            </Text>
          </View>
        )}

        {hasResult && assessing && (
          <View style={styles.compactAssessingBanner}>
            <ActivityIndicator size="small" color="#157A50" />
            <Text style={styles.liveAssessingLabel}>
              AI đang phân tích bản thu mới...
            </Text>
          </View>
        )}

        {/* Friendly Error / Hint Notice */}
        {errorText ? (
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>{errorText}</Text>
          </View>
        ) : null}

        {/* 4. Botanical AI Pronunciation Result Card */}
        {result && !assessing && (
          <View style={styles.resultCard}>
            {/* Score Badge + Feedback Message */}
            <View style={styles.scoreHeaderRow}>
              <View
                style={[
                  styles.scoreBadgeBox,
                  isWarmScore && styles.scoreBadgeBoxAmber,
                ]}
              >
                <Text
                  style={[
                    styles.scoreBig,
                    isWarmScore && styles.scoreBigAmber,
                  ]}
                >
                  {hasScore
                    ? `${result.isEstimated ? '~' : ''}${scoreVal}`
                    : hasRangeOnly
                      ? `${result.scoreLower}–${result.scoreUpper}`
                      : '—'}
                </Text>
              </View>

              <View style={styles.scoreSummaryCol}>
                <Text style={styles.scoreOutOf}>
                  {hasScore
                    ? result.isEstimated &&
                      result.scoreLower != null &&
                      result.scoreUpper != null &&
                      result.scoreLower !== result.scoreUpper
                      ? `Điểm ước tính (${result.scoreLower}–${result.scoreUpper}/100)`
                      : result.isEstimated
                        ? 'Điểm ước tính / 100'
                        : 'Tổng điểm / 100'
                    : hasRangeOnly
                      ? 'Khoảng điểm ước tính / 100'
                      : 'Chưa đủ tín hiệu điểm'}
                </Text>
                <Text style={styles.friendlyFeedback}>
                  {result.message &&
                  result.message !== 'Đã chấm điểm phát âm thành công.'
                    ? result.message
                    : hasScore
                      ? issueSyllables.length > 0
                        ? 'Xem chỉ dẫn sửa thanh điệu/âm tiết bên dưới.'
                        : scoreVal >= 80
                          ? 'Phát âm rất chuẩn và rõ thanh điệu!'
                          : scoreVal >= 60
                            ? 'Khá tốt! Chạm vào từng chữ để nghe lại.'
                            : 'Hãy bấm Nghe mẫu rồi đọc chậm, rõ hơn nhé.'
                      : 'Chưa đủ tín hiệu rõ để tính tổng điểm, hãy thử thu âm lại.'}
                </Text>
              </View>
            </View>

            {/* Quick Compare Audio Row + Heard Transcript Pill */}
            <View style={styles.compareAndHeardRow}>
              <TouchableOpacity
                activeOpacity={0.82}
                style={styles.compareCapsule}
                onPress={() => speakChinese(targetHanzi, false)}
              >
                <SpeakerIcon size={14} color="#124B36" />
                <Text style={styles.compareCapsuleText}>Nghe mẫu</Text>
              </TouchableOpacity>

              {recordedUri ? (
                <TouchableOpacity
                  activeOpacity={0.82}
                  style={styles.compareCapsule}
                  onPress={handlePlayUserAudio}
                >
                  <PlayIcon size={13} color="#157A50" />
                  <Text style={styles.compareCapsuleText}>Giọng bạn</Text>
                </TouchableOpacity>
              ) : null}

              {result.preferredTranscript || result.heardPinyin ? (
                <View style={styles.heardInlinePill}>
                  <Text style={styles.heardInlineText} numberOfLines={1}>
                    Nghe: {result.preferredTranscript || ''}
                    {result.heardPinyin ? ` (${result.heardPinyin})` : ''}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Color-Coded Syllable Chips (Tap any syllable to play & inspect) */}
            {syllables.length > 0 && (
              <View style={styles.syllablesWrap}>
                {syllables.map((syl, idx) => {
                  const ok = syl.outcome === 'match';
                  const active = selectedSylIdx === idx;
                  return (
                    <TouchableOpacity
                      key={idx}
                      activeOpacity={0.8}
                      style={[
                        styles.syllableChip,
                        ok ? styles.syllableOk : styles.syllableWarn,
                        active && styles.syllableChipSelected,
                      ]}
                      onPress={() => {
                        setSelectedSylIdx((prev) =>
                          prev === idx ? null : idx
                        );
                        if (syl.hanzi) speakChinese(syl.hanzi);
                      }}
                    >
                      {ok ? (
                        <CheckCircleIcon size={14} color="#1E9E5A" />
                      ) : (
                        <WarningIcon size={14} color={Colors.amber} />
                      )}
                      <Text style={styles.syllableChipText}>
                        {syl.hanzi || ''} {syl.pinyin || ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Focused Per-Syllable Tone & Segment Guidance */}
            {issueSyllables.length > 0 ? (
              <View style={styles.coachBox}>
                {issueSyllables.map((syl, idx) => {
                  const primaryNote =
                    syl.coachNote ||
                    `${syl.hanzi || ''} (${syl.pinyin || ''}): ${syl.feedback}`;
                  const subDetail =
                    syl.outcome === 'syllable_mismatch'
                      ? syl.segmentFeedback
                      : syl.toneDetail;
                  return (
                    <View
                      key={`${syl.target}-${idx}`}
                      style={[
                        styles.coachItem,
                        idx > 0 && styles.coachItemDivider,
                      ]}
                    >
                      <Text style={styles.coachPrimaryText}>{primaryNote}</Text>
                      {subDetail ? (
                        <Text style={styles.coachSubText}>{subDetail}</Text>
                      ) : null}
                      {issueSyllables.length === 1 && syl.practiceTip ? (
                        <Text style={styles.coachTipText}>{syl.practiceTip}</Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : selectedSylIdx !== null && syllables[selectedSylIdx] ? (
              <View style={styles.coachBoxOk}>
                <Text style={styles.coachOkTitle}>
                  {syllables[selectedSylIdx].hanzi || ''}{' '}
                  {syllables[selectedSylIdx].pinyin
                    ? `(${syllables[selectedSylIdx].pinyin})`
                    : ''}{' '}
                  · {syllables[selectedSylIdx].feedback}
                </Text>
                {syllables[selectedSylIdx].toneDetail ||
                syllables[selectedSylIdx].segmentFeedback ? (
                  <Text style={styles.coachSubText}>
                    {[
                      syllables[selectedSylIdx].segmentFeedback,
                      syllables[selectedSylIdx].toneDetail,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {/* Applicable Criteria Breakdown (hides 0/0 non-applicable items) */}
            {applicableCriteria.length > 0 && (
              <View style={styles.criteriaGrid}>
                {applicableCriteria.map((c) => (
                  <View key={c.label} style={styles.criteriaPill}>
                    <Text style={styles.criteriaName} numberOfLines={1}>
                      {c.label}
                    </Text>
                    <Text style={styles.criteriaVal}>
                      {c.item?.score ?? '—'}/{c.item?.maximum ?? 0}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* 5. Floating Botanical Thumb-Zone Microphone Dock */}
      <View style={styles.bottomDock}>
        <TouchableOpacity
          activeOpacity={0.8}
          style={[
            styles.prevCircleBtn,
            (isCurrentlyRecording ||
              startingMic ||
              assessing ||
              (index === 0 && page <= 1)) &&
              styles.disabledOpt,
          ]}
          disabled={
            isCurrentlyRecording ||
            startingMic ||
            assessing ||
            (index === 0 && page <= 1)
          }
          onPress={selectPrevWord}
        >
          <Text style={styles.prevCircleText}>←</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.88}
          disabled={assessing || startingMic}
          style={[
            styles.recordCapsuleBtn,
            isCurrentlyRecording && styles.recordStopCapsule,
            startingMic && styles.recordStartingCapsule,
          ]}
          onPress={handleToggleRecord}
        >
          {isCurrentlyRecording ? (
            <StopIcon size={18} color={Colors.white} />
          ) : result ? (
            <RetryIcon size={18} color={Colors.white} />
          ) : (
            <MicIcon size={20} color={Colors.white} />
          )}
          <Text style={styles.recordCapsuleText}>
            {startingMic
              ? 'Đang mở mic...'
              : isCurrentlyRecording
                ? 'Dừng & Chấm điểm'
                : result
                  ? 'Thu âm lại'
                  : 'Bấm để nói'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.82}
          style={[
            styles.nextCapsuleBtn,
            (isCurrentlyRecording ||
              startingMic ||
              assessing ||
              words.length <= 1) &&
              styles.disabledOpt,
          ]}
          disabled={
            isCurrentlyRecording ||
            startingMic ||
            assessing ||
            words.length <= 1
          }
          onPress={selectNextWord}
        >
          <Text style={styles.nextCapsuleText}>Tiếp ›</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const softShadow = Platform.select({
  ios: {
    shadowColor: '#0E3F2B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
  },
  android: { elevation: 2 },
  default: {},
});

const heroCardShadow = Platform.select({
  ios: {
    shadowColor: '#0C3B28',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.09,
    shadowRadius: 16,
  },
  android: { elevation: 4 },
  default: {},
});

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#EAF5ED',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 15,
    paddingTop: 6,
    paddingBottom: 14,
  },
  wordStrip: {
    gap: 6,
    paddingBottom: 10,
  },
  wordChip: {
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
  },
  wordChipActive: {
    backgroundColor: '#0A694D',
    borderColor: '#0A694D',
  },
  wordChipText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1C3A2D',
  },
  wordChipTextActive: {
    color: '#FFFFFF',
  },

  // Botanical Prompt Card
  promptCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 15,
    paddingBottom: 17,
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#D9ECE0',
    ...heroCardShadow,
  },
  promptCardCompact: {
    paddingTop: 12,
    paddingBottom: 12,
    borderRadius: 22,
  },
  watermarkLeft: {
    position: 'absolute',
    left: -6,
    top: 52,
    opacity: 0.85,
  },
  watermarkRight: {
    position: 'absolute',
    right: -6,
    top: 44,
    opacity: 0.85,
  },
  cardTopControls: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modeToggle: {
    flexDirection: 'row',
    backgroundColor: '#EDF7F0',
    borderRadius: 16,
    padding: 3,
    borderWidth: 1,
    borderColor: '#D4E8DA',
  },
  modeToggleBtn: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 13,
  },
  modeToggleBtnActive: {
    backgroundColor: '#0A694D',
  },
  modeToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#486858',
  },
  modeToggleTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  modeBadgeStatic: {
    backgroundColor: '#EEF8F1',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  modeBadgeStaticText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#236347',
  },
  sampleBtnsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  samplePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EAF6EE',
    borderWidth: 1,
    borderColor: '#CBE5D4',
    paddingHorizontal: 11,
    paddingVertical: 5.5,
    borderRadius: 999,
  },
  samplePillText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#12533A',
  },
  slowPillBtn: {
    backgroundColor: '#F5FAF7',
    borderWidth: 1,
    borderColor: '#D6E8DC',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5.5,
  },
  slowPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#28644A',
  },

  promptCenterBlock: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  promptCenterCompact: {
    paddingVertical: 6,
  },
  hanziHero: {
    fontSize: 56,
    fontWeight: '800',
    color: '#0C4F36',
    textAlign: 'center',
    letterSpacing: 1,
  },
  hanziSentence: {
    fontSize: 25,
    lineHeight: 34,
    letterSpacing: 0.4,
    paddingHorizontal: 4,
  },
  hanziCompact: {
    fontSize: 38,
  },
  hanziSentenceCompact: {
    fontSize: 20,
    lineHeight: 27,
  },
  pinyinTapRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  speakerCircle: {
    width: 31,
    height: 31,
    borderRadius: 15.5,
    backgroundColor: '#D5F0DF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinyinHero: {
    fontSize: 20.5,
    fontWeight: '700',
    color: '#1A7B53',
    textAlign: 'center',
  },
  pinyinCompact: {
    fontSize: 16.5,
    marginTop: -2,
  },
  meaningHero: {
    marginTop: 5,
    fontSize: 16,
    fontWeight: '600',
    color: '#2F463B',
    textAlign: 'center',
    lineHeight: 22,
  },
  meaningCompact: {
    fontSize: 13.5,
    marginTop: 2,
    lineHeight: 18,
  },

  // Integrated Live Stage Pill inside Prompt Card
  liveStagePill: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F2FAF4',
    borderWidth: 1,
    borderColor: '#DAECE0',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  liveStageRecording: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  redPulseDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#DC2626',
  },
  liveRecordingLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#C81E1E',
  },
  liveAssessingLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#166547',
  },
  replayInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  liveHintLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#3D6250',
  },
  compactStatusBanner: {
    marginTop: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 15,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  compactAssessingBanner: {
    marginTop: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    borderRadius: 15,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  noticeBox: {
    backgroundColor: Colors.amberSoft,
    borderWidth: 1,
    borderColor: Colors.amberBorder,
    borderRadius: 15,
    paddingHorizontal: 13,
    paddingVertical: 10,
    marginTop: 10,
  },
  noticeText: {
    fontSize: 13,
    color: Colors.amberInk,
    fontWeight: '600',
    lineHeight: 18.5,
  },

  // Botanical AI Result Card
  resultCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 15,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#D9ECE0',
    ...heroCardShadow,
  },
  scoreHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  scoreBadgeBox: {
    minWidth: 64,
    height: 60,
    paddingHorizontal: 10,
    borderRadius: 18,
    backgroundColor: '#E3F5EA',
    borderWidth: 1,
    borderColor: '#C1E6D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreBadgeBoxAmber: {
    backgroundColor: '#FEF4E2',
    borderColor: '#F5CFA0',
  },
  scoreBig: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0A694D',
  },
  scoreBigAmber: {
    color: '#C76A06',
  },
  scoreSummaryCol: {
    flex: 1,
  },
  scoreOutOf: {
    fontSize: 12,
    fontWeight: '800',
    color: '#567364',
  },
  friendlyFeedback: {
    fontSize: 13.5,
    color: '#183629',
    marginTop: 2,
    lineHeight: 18.5,
    fontWeight: '700',
  },

  // Compare Audio & Heard Transcript Row
  compareAndHeardRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
    marginTop: 11,
  },
  compareCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 17,
    backgroundColor: '#EFF8F2',
    borderWidth: 1,
    borderColor: '#CFE6D7',
  },
  compareCapsuleText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#124B36',
  },
  heardInlinePill: {
    flexShrink: 1,
    height: 34,
    justifyContent: 'center',
    paddingHorizontal: 11,
    borderRadius: 17,
    backgroundColor: '#F6FAF7',
    borderWidth: 1,
    borderColor: '#DFECE3',
  },
  heardInlineText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#295C44',
  },

  // Syllable Chips & Coach Box
  syllablesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 10,
  },
  syllableChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 14,
    borderWidth: 1,
  },
  syllableOk: {
    backgroundColor: '#E6F6EC',
    borderColor: '#BFE5CE',
  },
  syllableWarn: {
    backgroundColor: Colors.amberSoft,
    borderColor: Colors.amberBorder,
  },
  syllableChipSelected: {
    borderWidth: 1.8,
    borderColor: '#0A694D',
  },
  syllableChipText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1A362A',
  },
  coachBox: {
    marginTop: 9,
    backgroundColor: Colors.amberSoft,
    borderWidth: 1,
    borderColor: Colors.amberBorder,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  coachBoxOk: {
    marginTop: 9,
    backgroundColor: '#EAF7EF',
    borderWidth: 1,
    borderColor: '#C2E6D0',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  coachItem: {
    gap: 2,
  },
  coachItemDivider: {
    marginTop: 7,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: Colors.amberBorder,
  },
  coachPrimaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.amberInk,
    lineHeight: 18,
  },
  coachOkTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0E5C3E',
    lineHeight: 18,
  },
  coachSubText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#546E60',
    lineHeight: 16.5,
  },
  coachTipText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#5C7367',
    lineHeight: 16,
    marginTop: 1,
  },

  // Criteria Strip
  criteriaGrid: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
  },
  criteriaPill: {
    flex: 1,
    backgroundColor: '#F3FAF5',
    borderWidth: 1,
    borderColor: '#DCECE0',
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 3,
    alignItems: 'center',
  },
  criteriaName: {
    fontSize: 10,
    fontWeight: '700',
    color: '#4F6C5D',
  },
  criteriaVal: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F4D35',
    marginTop: 2,
  },

  // Floating Botanical Bottom Dock
  bottomDock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 15,
    paddingTop: 6,
    paddingBottom: 10,
    backgroundColor: '#EAF5ED',
  },
  prevCircleBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    alignItems: 'center',
    justifyContent: 'center',
    ...softShadow,
  },
  prevCircleText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#123D2C',
  },
  recordCapsuleBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0A694D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#074B36',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.24,
        shadowRadius: 8,
      },
      android: { elevation: 3 },
      default: {},
    }),
  },
  recordStartingCapsule: {
    backgroundColor: Colors.amber,
  },
  recordStopCapsule: {
    backgroundColor: Colors.danger,
  },
  recordCapsuleText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
  nextCapsuleBtn: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    alignItems: 'center',
    justifyContent: 'center',
    ...softShadow,
  },
  nextCapsuleText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#123D2C',
  },
  disabledOpt: {
    opacity: 0.35,
  },
});

import { useLessonCatalog } from '../features/courses/useLessonCatalog';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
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
import { HitSlop, HskColors, Zen } from '../theme';
import {
  PronunciationResult,
  UserProfile,
  VocabWord,
} from '../types';
import {
  fetchLesson,
  peekCachedLesson,
  uploadPronunciationRecording,
} from '../services/api';
import { stopSpeech } from '../utils/speech';
import {
  BackArrowIcon,
  CheckCircleIcon,
  CloseIcon,
} from '../components/Icons';
import {
  AppEmptyState,
  AppErrorState,
  AppSkeletonLoader,
  useSuccessToast,
} from '../components/feedback/AppStateViews';
import { speakingStyles as styles } from '../features/speaking/speakingStyles';
import { SpeakingStudioStage } from '../features/speaking/SpeakingStudioStage';
import { SpeakingAssessmentResult } from '../features/speaking/SpeakingAssessmentResult';
import {
  SPECIALTY_COURSES,
  buildSpecialtyLesson,
  getCourseMeta,
  getSpecialtyCatalog,
  isSpecialtyCourse,
  loadSpecialtyLearned,
} from '../features/courses/courseCatalog';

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

const FALLBACK_WORD: VocabWord = {
  id: 101,
  hanzi: '家庭',
  pinyin: 'jiātíng',
  meaning: 'Gia đình',
  example: '我爱我的家庭。',
  translation: 'Tôi yêu gia đình của tôi.',
  learned: false,
};

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function SpeakingScreen({
  user,
  level,
  page,
  onChangeLevel,
  onChangePage,
  initialWord,
  onBackHome,
}: Props) {
  const initialCachedLesson = peekCachedLesson(level, page);
  const [words, setWords] = useState<VocabWord[]>(() => {
    const base = initialCachedLesson?.words || [];
    if (initialWord && !base.some((w) => w.hanzi === initialWord.hanzi)) {
      return [initialWord, ...base];
    }
    return base;
  });
  const [lastPage, setLastPage] = useState(
    () => initialCachedLesson?.lastPage || 1
  );
  const [lessonTitle, setLessonTitle] = useState(
    () => initialCachedLesson?.lessonTitle || `Bài ${page}`
  );
  const [index, setIndex] = useState(() => {
    if (!initialWord || !initialCachedLesson?.words?.length) return 0;
    const idx = initialCachedLesson.words.findIndex(
      (w) => w.hanzi === initialWord.hanzi
    );
    return idx >= 0 ? idx : 0;
  });

  const [loadingLesson, setLoadingLesson] = useState<boolean>(
    () => !initialCachedLesson?.words?.length && !initialWord
  );
  const [lessonError, setLessonError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [sentenceMode, setSentenceMode] = useState(false);
  const [recordingActive, setRecordingActive] = useState(false);
  const [startingMic, setStartingMic] = useState(false);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [assessing, setAssessing] = useState(false);
  const [result, setResult] = useState<PronunciationResult | null>(null);
  const [selectedSylIdx, setSelectedSylIdx] = useState<number | null>(null);
  const [errorText, setErrorText] = useState('');
  const [evalFailed, setEvalFailed] = useState(false);

  const [activeCourseId, setActiveCourseId] = useState<number>(level);
  const [activePage, setActivePage] = useState<number>(page);
  const [ignoreInitialWord, setIgnoreInitialWord] = useState<boolean>(false);
  const [specialtyLearned, setSpecialtyLearned] = useState<Set<number>>(
    () => new Set()
  );
  const [autoStopEnabled, setAutoStopEnabled] = useState<boolean>(
    Platform.OS !== 'web'
  );

  // Quick Word & Lesson Picker Bottom Sheet state (triggered by tapping "3 / 15")
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<'words' | 'lessons'>('words');
  const [previewLevel, setPreviewLevel] = useState(level);

  const { showToast, toastElement } = useSuccessToast({ bottomOffset: 102 });

  const recordStartedAtRef = useRef<number>(0);
  const spokeDetectedAtRef = useRef<number>(0);
  const lastLoudAtRef = useRef<number>(0);
  const autoStoppingRef = useRef<boolean>(false);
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
    // Only request recording permission when the learner presses Record.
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
    void loadSpecialtyLearned(user).then(setSpecialtyLearned);
  }, [user]);

  const [route, setRoute] = useState({ level, page, hanzi: initialWord?.hanzi });
  if (route.level !== level || route.page !== page || route.hanzi !== initialWord?.hanzi) {
    setRoute({ level, page, hanzi: initialWord?.hanzi });
    if (route.hanzi !== initialWord?.hanzi) setIgnoreInitialWord(false);
    if (route.level !== level || route.page !== page) {
      setActiveCourseId(level);
      setActivePage(page);
    }
  }

  const effectiveInitialWord = ignoreInitialWord ? null : initialWord;

  useEffect(() => {
    let active = true;
    const cached = peekCachedLesson(activeCourseId, activePage);
    (async () => {
      try {
        const lesson = await (isSpecialtyCourse(activeCourseId)
          ? buildSpecialtyLesson(activeCourseId, activePage, specialtyLearned)
          : fetchLesson(user, activeCourseId, activePage));
        if (!active) return;
        if (!lesson) throw new Error('Không tìm thấy bài học đã chọn.');
        setLessonError(null);
        setLastPage(lesson.lastPage || 1);
        setLessonTitle(lesson.lessonTitle || `Bài ${activePage}`);
        let list = lesson.words || [];
        if (effectiveInitialWord) {
          const existingIdx = list.findIndex(
            (w) => w.hanzi === effectiveInitialWord.hanzi
          );
          if (existingIdx >= 0) {
            setIndex(existingIdx);
          } else {
            list = [effectiveInitialWord, ...list];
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
        setEvalFailed(false);
      } catch (err: unknown) {
        if (!active) return;
        const msg = getErrorMessage(
          err,
          'Không tải được danh sách từ của bài học.'
        );
        if (cached?.words?.length || effectiveInitialWord) {
          showToast('Đang mở bài học ngoại tuyến', 'info');
        } else {
          setLessonError(msg);
        }
      } finally {
        if (active) {
          setLoadingLesson(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [
    user,
    activeCourseId,
    activePage,
    specialtyLearned,
    effectiveInitialWord,
    reloadTick,
    showToast,
  ]);

  const specialtyPreview = isSpecialtyCourse(previewLevel);
  const { catalog: hskCatalog, loading: loadingCatalog } = useLessonCatalog(
    user, previewLevel, pickerOpen && pickerTab === 'lessons' && !specialtyPreview,
    previewLevel === activeCourseId ? lastPage : 1
  );
  const catalog = specialtyPreview ? getSpecialtyCatalog(previewLevel, specialtyLearned) : hskCatalog;

  const current = words[index] || initialWord || FALLBACK_WORD;
  const hasExampleSentence = Boolean(current.example);

  const targetHanzi =
    sentenceMode && current.example ? current.example : current.hanzi;
  const targetPinyin =
    sentenceMode && current.example
      ? current.examplePinyin || ''
      : current.pinyin;
  const targetMeaning =
    sentenceMode && current.translation ? current.translation : current.meaning;

  const isCurrentlyRecording = recordingActive || recorderState.isRecording;
  const interactionLocked = isCurrentlyRecording || startingMic || assessing;

  const evaluateAudio = async (uri: string) => {
    if (user.isOffline) {
      setEvalFailed(false);
      setErrorText(
        'Đã thu âm xong ở chế độ ngoại tuyến! Bạn có thể bấm nghe lại giọng mình bên dưới.'
      );
      return;
    }
    setAssessing(true);
    setErrorText('');
    setEvalFailed(false);
    try {
      const courseLabel = isSpecialtyCourse(activeCourseId)
        ? getCourseMeta(activeCourseId)?.name || 'Chuyên ngành'
        : `HSK ${activeCourseId}`;
      const res = await uploadPronunciationRecording(
        targetHanzi,
        sentenceMode ? targetPinyin : current.pinyin,
        uri,
        courseLabel,
        sentenceMode
      );
      setSelectedSylIdx(null);
      setResult(res);
    } catch (err: unknown) {
      setEvalFailed(true);
      setErrorText(
        getErrorMessage(
          err,
          'Chưa kết nối được máy chủ AI chấm điểm. Bản thu đã lưu sẵn — hãy bấm Chấm thử lại.'
        )
      );
    } finally {
      setAssessing(false);
    }
  };

  const handleToggleRecord = async () => {
    if (startingMic || assessing) return;
    setErrorText('');
    setEvalFailed(false);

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
      } catch (err: unknown) {
        isPreparedRef.current = false;
        setRecordingActive(false);
        void warmRecorderAsync(false);
        setErrorText(getErrorMessage(err, 'Lỗi khi dừng thu âm.'));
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
          spokeDetectedAtRef.current = 0;
          lastLoudAtRef.current = 0;
          autoStoppingRef.current = false;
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
      spokeDetectedAtRef.current = 0;
      lastLoudAtRef.current = 0;
      autoStoppingRef.current = false;
      setRecordingActive(true);
    } catch (err: unknown) {
      isPreparedRef.current = false;
      audioModeReadyRef.current = false;
      setRecordingActive(false);
      setErrorText(
        getErrorMessage(err, 'Không thể bật micro trên điện thoại.')
      );
    } finally {
      setStartingMic(false);
    }
  };

  // Smart Voice Activity Auto-Stop (VAD) + 22s safety cutoff on mobile devices
  useEffect(() => {
    if (!isCurrentlyRecording || autoStoppingRef.current) return;
    const now = Date.now();
    const elapsed = now - recordStartedAtRef.current;

    if (elapsed >= 22000) {
      autoStoppingRef.current = true;
      void handleToggleRecord();
      return;
    }

    if (!autoStopEnabled || elapsed < 260) return;
    const db = recorderState.metering;
    if (typeof db !== 'number' || !Number.isFinite(db)) return;

    if (db >= -36) {
      if (spokeDetectedAtRef.current === 0) {
        spokeDetectedAtRef.current = now;
      }
      lastLoudAtRef.current = now;
      return;
    }

    const silenceThresholdMs = sentenceMode ? 1450 : 1150;
    if (
      spokeDetectedAtRef.current > 0 &&
      lastLoudAtRef.current - spokeDetectedAtRef.current >= 220 &&
      now - lastLoudAtRef.current >= silenceThresholdMs &&
      db < -42
    ) {
      autoStoppingRef.current = true;
      void handleToggleRecord();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isCurrentlyRecording,
    recorderState.metering,
    recorderState.durationMillis,
    autoStopEnabled,
    sentenceMode,
  ]);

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
    setEvalFailed(false);
  };

  const changeSpeakingPage = (nextPage: number) => {
    setIgnoreInitialWord(true);
    setActivePage(nextPage);
    if (!isSpecialtyCourse(activeCourseId)) {
      onChangePage(nextPage);
    }
  };

  const selectNextWord = () => {
    if (words.length === 0) return;
    if (index < words.length - 1) {
      selectWordAt(index + 1);
    } else if (activePage < lastPage) {
      changeSpeakingPage(activePage + 1);
    } else {
      selectWordAt(0);
    }
  };

  const openQuickPicker = () => {
    if (interactionLocked) return;
    setPreviewLevel(activeCourseId);
    setPickerTab(words.length > 0 ? 'words' : 'lessons');
    setPickerOpen(true);
  };

  const nextDisabled =
    interactionLocked || (words.length <= 1 && activePage >= lastPage);

  const handleRetrySpeak = () => {
    if (interactionLocked) return;
    setResult(null);
    setSelectedSylIdx(null);
    setErrorText('');
    setEvalFailed(false);
    void handleToggleRecord();
  };

  const activeCourseLabel = isSpecialtyCourse(activeCourseId)
    ? (getCourseMeta(activeCourseId)?.name || 'Chuyên ngành').replace(
        'Tiếng Trung ',
        ''
      )
    : `HSK ${activeCourseId}`;
  const totalCount = words.length > 0 ? words.length : initialWord ? 1 : 0;
  const activeStepNum = totalCount > 0 ? Math.min(index + 1, totalCount) : 1;
  const progressText =
    totalCount > 0 ? `${activeStepNum} / ${totalCount}` : activeCourseLabel;
  const progressPct =
    totalCount > 0 ? Math.max(6, Math.round((activeStepNum / totalCount) * 100)) : 20;
  const cleanTopic = (lessonTitle || '').replace(/^Bài\s+\d+\s*:\s*/i, '');

  const showSkeleton = loadingLesson && words.length === 0 && !initialWord;
  const showLoadError =
    Boolean(lessonError) && !loadingLesson && words.length === 0 && !initialWord;
  const showEmpty =
    !loadingLesson && !lessonError && words.length === 0 && !initialWord;

  return (
    <View style={[styles.screenRoot, { backgroundColor: '#F8FBFA' }]}>
      {/* Top 2-Row Clean Header: [←]  Luyện phát âm  [Đọc câu] + Green Progress Bar + 5 / 20 */}
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: 6,
          gap: 10,
          backgroundColor: '#F8FBFA',
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 40,
          }}
        >
          <View style={{ minWidth: 74, alignItems: 'flex-start' }}>
            {onBackHome ? (
              <TouchableOpacity
                activeOpacity={0.78}
                disabled={interactionLocked}
                hitSlop={HitSlop.md}
                style={[
                  {
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                  interactionLocked && styles.disabledOpt,
                ]}
                onPress={() => {
                  stopSpeech();
                  onBackHome();
                }}
                accessibilityRole="button"
                accessibilityLabel="Đóng luyện nói"
              >
                <BackArrowIcon size={22} color="#111827" />
              </TouchableOpacity>
            ) : null}
          </View>

          <Text
            style={{
              fontSize: 19,
              lineHeight: 24,
              fontWeight: '800',
              color: '#111827',
              textAlign: 'center',
            }}
            numberOfLines={1}
          >
            Luyện phát âm
          </Text>

          <View style={{ minWidth: 74, alignItems: 'flex-end' }}>
            {hasExampleSentence && !showSkeleton && !showLoadError && !showEmpty ? (
              <TouchableOpacity
                activeOpacity={0.82}
                disabled={interactionLocked}
                hitSlop={HitSlop.sm}
                style={[
                  styles.modeSwitchPill,
                  sentenceMode && styles.modeSwitchPillActive,
                  interactionLocked && styles.disabledOpt,
                ]}
                onPress={() => {
                  setSentenceMode((prev) => !prev);
                  setSelectedSylIdx(null);
                  setResult(null);
                  setErrorText('');
                  setEvalFailed(false);
                }}
                accessibilityRole="button"
                accessibilityLabel={
                  sentenceMode
                    ? 'Chuyển sang đọc từ vựng'
                    : 'Chuyển sang đọc câu ví dụ'
                }
              >
                <Text
                  style={[
                    styles.modeSwitchText,
                    sentenceMode && styles.modeSwitchTextActive,
                  ]}
                >
                  {sentenceMode ? 'Đọc từ' : 'Đọc câu'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.78}
          disabled={interactionLocked}
          onPress={openQuickPicker}
          accessibilityRole="button"
          accessibilityLabel={`Tiến độ ${progressText}. Chạm để chọn từ hoặc đổi bài học`}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <View
            style={{
              flex: 1,
              height: 8,
              borderRadius: 999,
              backgroundColor: '#E5E7EB',
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${progressPct}%`,
                height: '100%',
                borderRadius: 999,
                backgroundColor: '#16A34A',
              }}
            />
          </View>
          <Text
            style={{
              fontSize: 13.5,
              lineHeight: 18,
              fontWeight: '800',
              color: '#1F2937',
            }}
          >
            {progressText}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Main Content Area with Skeleton / Error / Empty / SpeakingStudioStage */}
      {showSkeleton ? (
        <AppSkeletonLoader
          rows={3}
          showHero
          label="Đang tải từ luyện nói…"
        />
      ) : showLoadError ? (
        <AppErrorState
          message={lessonError || undefined}
          onRetry={() => setReloadTick((n) => n + 1)}
          onOffline={() => {
            setWords([FALLBACK_WORD]);
            setIndex(0);
            setLessonError(null);
          }}
        />
      ) : showEmpty ? (
        <AppEmptyState
          icon="🎤"
          title="Chưa có từ trong bài học này"
          message="Chạm bên dưới để chọn cấp độ hoặc bài học khác."
          actionLabel="Chọn bài học"
          onAction={() => {
            setPreviewLevel(level);
            setPickerTab('lessons');
            setPickerOpen(true);
          }}
        />
      ) : (
        <SpeakingStudioStage
          level={isSpecialtyCourse(activeCourseId) ? 6 : activeCourseId}
          currentWord={current}
          sentenceMode={sentenceMode}
          targetHanzi={targetHanzi}
          targetPinyin={targetPinyin}
          targetMeaning={targetMeaning}
          isRecording={isCurrentlyRecording}
          startingMic={startingMic}
          assessing={assessing}
          durationMillis={recorderState.durationMillis}
          meteringDb={recorderState.metering}
          autoStopEnabled={Platform.OS !== 'web' ? autoStopEnabled : undefined}
          onToggleAutoStop={
            Platform.OS !== 'web'
              ? () => setAutoStopEnabled((v) => !v)
              : undefined
          }
          recordedUri={recordedUri}
          result={result}
          errorText={errorText || (user.isOffline ? 'Ngoại tuyến · Bạn có thể thu và nghe lại. Đăng nhập để chấm phát âm.' : '')}
          canRetryEvaluate={evalFailed && Boolean(recordedUri)}
          leftActionLabel="Thử lại"
          rightActionLabel="Từ tiếp theo →"
          rightActionDisabled={nextDisabled}
          onToggleRecord={() => void handleToggleRecord()}
          onPlayUserAudio={() => void handlePlayUserAudio()}
          onRetryEvaluate={() => {
            if (recordedUri) {
              void evaluateAudio(recordedUri);
            }
          }}
          onPressLeftAction={handleRetrySpeak}
          onPressRightAction={selectNextWord}
          renderDetailExtras={() =>
            result ? (
              <SpeakingAssessmentResult
                embedded
                result={result}
                recordedUri={recordedUri}
                selectedSylIdx={selectedSylIdx}
                onSelectSyllable={setSelectedSylIdx}
                onPlayUserAudio={handlePlayUserAudio}
              />
            ) : null
          }
        />
      )}

      {/* Quick Word & Lesson Bottom Sheet (replaces 15-Hanzi bar & top dropdown) */}
      <Modal
        visible={pickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={styles.backdropDismiss}
            activeOpacity={1}
            onPress={() => setPickerOpen(false)}
            accessibilityLabel="Đóng bảng chọn"
          />
          <View style={styles.sheetContainer}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitleCol}>
                <Text style={styles.sheetTitle} numberOfLines={1}>
                  {activeCourseLabel} · Bài {activePage}
                  {cleanTopic ? ` · ${cleanTopic}` : ''}
                </Text>
                <Text style={styles.sheetSubtitle}>
                  Chọn nhanh từ trong bài hoặc đổi cấp/bài học
                </Text>
              </View>
              <TouchableOpacity
                style={styles.sheetCloseBtn}
                hitSlop={HitSlop.md}
                onPress={() => setPickerOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
              >
                <CloseIcon size={17} color={Zen.inkMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.sheetTabsRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  styles.sheetTabBtn,
                  pickerTab === 'words' && styles.sheetTabBtnActive,
                ]}
                onPress={() => setPickerTab('words')}
                accessibilityRole="tab"
                accessibilityState={{ selected: pickerTab === 'words' }}
              >
                <Text
                  style={[
                    styles.sheetTabText,
                    pickerTab === 'words' && styles.sheetTabTextActive,
                  ]}
                >
                  Từ trong bài ({words.length})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  styles.sheetTabBtn,
                  pickerTab === 'lessons' && styles.sheetTabBtnActive,
                ]}
                onPress={() => setPickerTab('lessons')}
                accessibilityRole="tab"
                accessibilityState={{ selected: pickerTab === 'lessons' }}
              >
                <Text
                  style={[
                    styles.sheetTabText,
                    pickerTab === 'lessons' && styles.sheetTabTextActive,
                  ]}
                >
                  Đổi cấp & bài
                </Text>
              </TouchableOpacity>
            </View>

            {pickerTab === 'words' ? (
              <ScrollView
                style={styles.sheetScroll}
                contentContainerStyle={styles.sheetListContent}
                showsVerticalScrollIndicator={false}
              >
                {words.map((w, idx) => {
                  const active = idx === index;
                  return (
                    <TouchableOpacity
                      key={`${w.id}-${idx}`}
                      activeOpacity={0.8}
                      style={[
                        styles.wordRowItem,
                        active && styles.wordRowItemActive,
                      ]}
                      onPress={() => {
                        selectWordAt(idx);
                        setPickerOpen(false);
                      }}
                    >
                      <View
                        style={[
                          styles.wordIndexBadge,
                          active && styles.wordIndexBadgeActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.wordIndexText,
                            active && styles.wordIndexTextActive,
                          ]}
                        >
                          {idx + 1}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.wordRowHanzi} numberOfLines={1}>
                          {w.hanzi} · {w.pinyin}
                        </Text>
                        <Text style={styles.wordRowMeta} numberOfLines={1}>
                          {w.meaning}
                        </Text>
                      </View>
                      {active ? (
                        <CheckCircleIcon size={18} color={Zen.primary} />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : (
              <>
                {lastPage > 1 && previewLevel === activeCourseId ? (
                  <View style={styles.stepLessonRow}>
                    <TouchableOpacity
                      disabled={activePage <= 1}
                      style={[
                        styles.stepLessonBtn,
                        activePage <= 1 && styles.disabledOpt,
                      ]}
                      onPress={() => {
                        changeSpeakingPage(activePage - 1);
                        setPickerOpen(false);
                      }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.stepLessonBtnText}>‹ Bài trước</Text>
                    </TouchableOpacity>
                    <Text style={styles.stepLessonMeta}>
                      Bài {activePage}/{lastPage}
                    </Text>
                    <TouchableOpacity
                      disabled={activePage >= lastPage}
                      style={[
                        styles.stepLessonBtn,
                        activePage >= lastPage && styles.disabledOpt,
                      ]}
                      onPress={() => {
                        changeSpeakingPage(activePage + 1);
                        setPickerOpen(false);
                      }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.stepLessonBtnText}>Bài sau ›</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                <View style={styles.levelGrid}>
                  {[1, 2, 3, 4, 5, 6].map((lv) => {
                    const active = lv === previewLevel;
                    const c = HskColors[lv]?.main || Zen.primary;
                    return (
                      <TouchableOpacity
                        key={lv}
                        style={[
                          styles.levelChoiceBtn,
                          active && { backgroundColor: c, borderColor: c },
                        ]}
                        onPress={() => setPreviewLevel(lv)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                      >
                        <Text
                          style={[
                            styles.levelChoiceText,
                            active && styles.levelChoiceTextActive,
                          ]}
                        >
                          HSK {lv}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  {SPECIALTY_COURSES.map((sp) => {
                    const active = sp.id === previewLevel;
                    const shortLabel =
                      sp.id === 101
                        ? '🏭 Công xưởng'
                        : sp.id === 103
                          ? '📊 Kế toán'
                          : '🚢 XNK';
                    return (
                      <TouchableOpacity
                        key={sp.id}
                        style={[
                          styles.levelChoiceBtn,
                          active && {
                            backgroundColor: sp.color,
                            borderColor: sp.color,
                          },
                        ]}
                        onPress={() => setPreviewLevel(sp.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                      >
                        <Text
                          style={[
                            styles.levelChoiceText,
                            active && styles.levelChoiceTextActive,
                          ]}
                        >
                          {shortLabel}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {loadingCatalog ? (
                  <View style={styles.sheetLoadingWrap}>
                    <ActivityIndicator size="small" color={Zen.primary} />
                    <Text style={styles.sheetLoadingText}>
                      Đang tải danh sách bài…
                    </Text>
                  </View>
                ) : (
                  <ScrollView
                    style={styles.sheetScroll}
                    contentContainerStyle={styles.sheetListContent}
                    showsVerticalScrollIndicator={false}
                  >
                    {catalog.length === 0 ? (
                      <Text style={styles.sheetLoadingText}>
                        Chưa có danh sách bài cho khóa học này.
                      </Text>
                    ) : null}
                    {catalog.map((item) => {
                      const isCurrent =
                        previewLevel === activeCourseId &&
                        item.page === activePage;
                      const isDone =
                        item.totalWords > 0 &&
                        item.learnedWords >= item.totalWords;
                      return (
                        <TouchableOpacity
                          key={item.page}
                          activeOpacity={0.8}
                          style={[
                            styles.wordRowItem,
                            isCurrent && styles.wordRowItemActive,
                          ]}
                          onPress={() => {
                            setIgnoreInitialWord(true);
                            setActiveCourseId(previewLevel);
                            setActivePage(item.page);
                            if (!isSpecialtyCourse(previewLevel)) {
                              if (previewLevel !== level) {
                                onChangeLevel(previewLevel);
                              }
                              onChangePage(item.page);
                            }
                            setPickerOpen(false);
                          }}
                        >
                          <View
                            style={[
                              styles.wordIndexBadge,
                              isCurrent && styles.wordIndexBadgeActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.wordIndexText,
                                isCurrent && styles.wordIndexTextActive,
                              ]}
                            >
                              {item.page}
                            </Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.wordRowHanzi} numberOfLines={1}>
                              {item.title.replace(/^Bài\s+\d+\s*:\s*/i, '')}
                            </Text>
                            <Text style={styles.wordRowMeta}>
                              {item.learnedWords}/{item.totalWords} từ
                            </Text>
                          </View>
                          {isDone ? (
                            <CheckCircleIcon size={18} color={Zen.primary} />
                          ) : isCurrent ? (
                            <Text style={styles.currentTagText}>Đang mở</Text>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}
              </>
            )}
          </View>
        </View>
      </Modal>

      {toastElement}
    </View>
  );
}

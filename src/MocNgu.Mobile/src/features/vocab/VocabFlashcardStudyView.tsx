import { useNotebook } from '../dictionary/useNotebook';
import { vocabWordToDictionaryItem } from '../dictionary/dictionaryEngine';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  HitSlop,
  Zen,
  ZenRadius,
} from '../../theme';
import { LessonResponse, UserProfile, VocabWord } from '../../types';
import { OFFLINE_VOCAB_BY_LEVEL } from '../../data/offlineVocab';
import { speakChinese } from '../../utils/speech';
import {
  AiChatIcon,
  BackArrowIcon,
  CalligraphyBrushIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  CloseIcon,
  EyeIcon,
  MicIcon,
  MoreDotsIcon,
  SpeakerIcon,
  StarFilledIcon,
} from '../../components/Icons';
import {
  AppEmptyState,
  AppErrorState,
  AppSkeletonLoader,
} from '../../components/feedback/AppStateViews';
import { styles } from './vocabStyles';
import { WordThumbAvatar } from './VocabVisualCard';
import {
  SingleWordStudyHeader,
  SingleWordStudyStage,
  WordTools,
} from './SingleWordStudyCard';
import { buildSimpleSentenceForLearnedWords } from './simpleSentenceEngine';
import {
  AdaptiveSessionState,
  ChaptersSessionState,
  getLessonApplication,
  getMechanismForCourse,
  GuidedSessionState,
  hydrateUserSrs,
  loadGuidedSession,
  peekScheduledSrsItems,
  resetGuidedSession,
  resolveNextAdaptiveStep,
  resolveNextChapterStep,
  saveGuidedSession,
  scheduleSrsReview,
  WORDS_PER_CHAPTER,
} from './mobileGuidedSession';
import {
  GuidedApplicationCard,
  GuidedChapterSummaryCard,
  GuidedInlineSpeakCard,
  GuidedLessonSummaryCard,
  GuidedQuizCard,
  GuidedSimpleSentenceCard,
} from './GuidedExercisesViews';
import {
  awardLearningStars,
  hydrateBongProgress,
  peekBongProgress,
  subscribeBongProgress,
} from '../pet/bongProgressStore';

export interface VocabFlashcardStudyViewProps {
  user: UserProfile;
  isActive: boolean;
  level: number;
  page: number;
  lesson: LessonResponse | null;
  loadingLesson: boolean;
  lessonError?: string | null;
  onRetryLesson?: () => void;
  selectedIdx: number;
  completionBanner?: string;
  onSelectIdx: (idx: number) => void;
  onBackToRoadmap: () => void;
  onChangeLevel: (lv: number) => void;
  onChangePage: (p: number) => void;
  onToggleLearned: (word: VocabWord) => void;
  /** Silent auto-mark learned when learner masters a word in Guided mode */
  onEnsureWordLearned?: (word: VocabWord) => void;
  onAdvanceWord: (markCurrentLearned: boolean) => void;
  onPracticeSpeaking: (word: VocabWord) => void;
  onPracticeWriting: (word: VocabWord) => void;
  onAskAi?: (word: VocabWord, autoPrompt?: string) => void;
  onStartRoleplay?: (scenarioId: string) => void;
  /** Label shown instead of "HSK {level}" (e.g. specialty courses). */
  courseLabel?: string;
  /** Hide the HSK 1–6 level chips in the [•••] sheet. */
  hideLevelSwitcher?: boolean;
}

function createSwipeController() {
  let actions = { enabled: false, canPrev: false, goPrev: () => {}, goNext: () => {} };
  const responder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) =>
      actions.enabled &&
      Math.abs(gesture.dx) > 36 &&
      Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.7,
    onPanResponderRelease: (_, gesture) => {
      if (!actions.enabled) return;
      if (gesture.dx > 52 && actions.canPrev) {
        actions.goPrev();
      } else if (gesture.dx < -52) {
        actions.goNext();
      }
    },
  });
  return {
    panHandlers: responder.panHandlers,
    configure(next: typeof actions) { actions = next; },
  };
}

export function VocabFlashcardStudyView({
  user,
  isActive,
  level,
  page,
  lesson,
  loadingLesson,
  lessonError,
  onRetryLesson,
  selectedIdx,
  onSelectIdx,
  onBackToRoadmap,
  onChangeLevel,
  onChangePage,
  onToggleLearned,
  onEnsureWordLearned,
  onAdvanceWord,
  onPracticeSpeaking,
  onPracticeWriting,
  onAskAi,
  onStartRoleplay,
  courseLabel,
  hideLevelSwitcher = false,
}: VocabFlashcardStudyViewProps) {
  const courseOrLevelId = lesson?.level || level;
  const notebook = useNotebook(user.id);
  const saveWord = (word: VocabWord) => {
    void notebook.toggle(vocabWordToDictionaryItem(word, courseOrLevelId))
      .catch(() => Alert.alert('Chưa lưu được từ. Hãy thử lại.'));
  };
  const levelLabel = courseLabel || `HSK ${level}`;
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [hiddenForRecall, setHiddenForRecall] = useState(false);
  const [studyStyle, setStudyStyle] = useState<'guided' | 'browse'>('guided');
  const [guidedState, setGuidedState] = useState<GuidedSessionState | null>(
    null
  );
  const [replayingDeferred, setReplayingDeferred] = useState(false);
  const [reviewPrevIdx, setReviewPrevIdx] = useState<number | null>(null);
  const [bongStars, setBongStars] = useState<number>(
    () => peekBongProgress(user?.id || 0).stars
  );
  const [starNotice, setStarNotice] = useState<string | null>(null);
  const starTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void hydrateBongProgress(user).then((st) => setBongStars(st.stars));
    return subscribeBongProgress(() =>
      setBongStars(peekBongProgress(user?.id || 0).stars)
    );
  }, [user]);

  useEffect(() => {
    return () => {
      if (starTimerRef.current) clearTimeout(starTimerRef.current);
    };
  }, []);

  const triggerStarAward = (amount: number, reason: string) => {
    void awardLearningStars(user, amount, reason).then((st) => {
      setBongStars(st.stars);
      setStarNotice(`+${amount} ⭐ · ${reason}`);
      if (starTimerRef.current) clearTimeout(starTimerRef.current);
      starTimerRef.current = setTimeout(() => setStarNotice(null), 2200);
    });
  };

  const words = useMemo(() => lesson?.words || [], [lesson?.words]);
  const safeIdx =
    words.length > 0 ? Math.min(Math.max(0, selectedIdx), words.length - 1) : 0;
  const learnedCount = words.filter((w) => w.learned).length;
  const lastPage = Math.max(1, lesson?.lastPage || page);
  const mechanism = getMechanismForCourse(courseOrLevelId);
  const appTask = useMemo(
    () => getLessonApplication(courseOrLevelId, page),
    [courseOrLevelId, page]
  );

  const wordsSig = useMemo(() => words.map((w) => w.hanzi).join('|'), [words]);

  const distractorPool = useMemo(() => {
    if (words.length >= 6) return words;
    const extra = OFFLINE_VOCAB_BY_LEVEL[Math.min(6, Math.max(1, level))] || [];
    const extraWords: VocabWord[] = extra.slice(0, 30).map((w) => ({
      ...w,
      learned: false,
    }));
    return [...words, ...extraWords];
  }, [words, level]);

  const sessionKey = [user.id, courseOrLevelId, page, wordsSig].join(':');
  const [loadedSession, setLoadedSession] = useState(sessionKey);
  if (loadedSession !== sessionKey) {
    setLoadedSession(sessionKey);
    setGuidedState(null);
    setReplayingDeferred(false);
  }
  // Changes to a learned flag do not change the lesson or restart its session.
  const readSession = React.useEffectEvent(() => {
    void hydrateUserSrs(user);
    return loadGuidedSession(user, courseOrLevelId, page, words);
  });
  useEffect(() => {
    if (!wordsSig) return;
    let alive = true;
    void readSession().then(st => { if (alive) setGuidedState(st); });
    return () => { alive = false; };
  }, [sessionKey, wordsSig]);

  const activeGuidedStep = useMemo(() => {
    if (!guidedState || words.length === 0) return null;
    return guidedState.kind === 'chapters'
      ? resolveNextChapterStep(guidedState, words, appTask, replayingDeferred)
      : resolveNextAdaptiveStep(guidedState, words, appTask);
  }, [guidedState, words, appTask, replayingDeferred]);

  const reviewKey = [sessionKey, studyStyle, activeGuidedStep?.type].join(':');
  const [lastReviewKey, setLastReviewKey] = useState(reviewKey);
  if (reviewKey !== lastReviewKey) {
    setLastReviewKey(reviewKey);
    setReviewPrevIdx(null);
  }

  // Auto-skip sentence step cleanly if no valid multi-tile sentence could be formed
  const activeSentenceChallenge = useMemo(() => {
    if (!activeGuidedStep || activeGuidedStep.type !== 'sentence' || !guidedState) {
      return null;
    }
    const chapterWords = activeGuidedStep.chapterWordIndices
      .map((i) => words[i])
      .filter(Boolean);
    const seenLessonWords = words.filter((_, i) => guidedState.words[i]?.seen);
    return buildSimpleSentenceForLearnedWords({
      levelOrCourseId: courseOrLevelId,
      page,
      chapterIndex: activeGuidedStep.chapterIdx,
      chapterWords,
      seenLessonWords,
    });
  }, [activeGuidedStep, guidedState, words, courseOrLevelId, page]);

  useEffect(() => {
    if (
      studyStyle === 'guided' &&
      activeGuidedStep?.type === 'sentence' &&
      !activeSentenceChallenge &&
      guidedState
    ) {
      const idx = activeGuidedStep.chapterIdx;
      const next: GuidedSessionState = guidedState.kind === 'chapters'
        ? { ...guidedState, chapterSentenceDone: guidedState.chapterSentenceDone.map((done, i) => i === idx || done) }
        : { ...guidedState, completedSentenceBatches: [...guidedState.completedSentenceBatches, idx] };
      let alive = true;
      void saveGuidedSession(user, courseOrLevelId, page, words, next).then(() => {
        if (alive) setGuidedState(next);
      });
      return () => { alive = false; };
    }
  }, [studyStyle, activeGuidedStep, activeSentenceChallenge, guidedState, user, courseOrLevelId, page, words]);

  const markWordMastered = (w?: VocabWord) => {
    if (!w || w.learned) return;
    if (onEnsureWordLearned) {
      onEnsureWordLearned(w);
    } else {
      onToggleLearned(w);
    }
  };

  // Determine if currently showing Single-Word Vocabulary Card (Guided 'learn' OR Browse mode)
  const isSingleWordCard = !(
    studyStyle === 'guided' &&
    activeGuidedStep &&
    activeGuidedStep.type !== 'learn'
  );
  const guidedLearnWordIdx =
    studyStyle === 'guided' && activeGuidedStep?.type === 'learn'
      ? activeGuidedStep.wordIdx
      : safeIdx;
  const singleWordIdx =
    studyStyle === 'browse'
      ? safeIdx
      : reviewPrevIdx !== null
        ? Math.min(reviewPrevIdx, guidedLearnWordIdx)
        : guidedLearnWordIdx;

  // Determine the active word for header [★] & [•••] context
  const activeWordIdx = isSingleWordCard
    ? singleWordIdx
    : studyStyle === 'guided' && activeGuidedStep
      ? 'wordIdx' in activeGuidedStep
        ? activeGuidedStep.wordIdx
        : safeIdx
      : safeIdx;
  const activeWord: VocabWord | undefined = words[activeWordIdx] || words[0];

  const handleSingleWordPrev = () => {
    if (studyStyle === 'browse') {
      if (safeIdx > 0) onSelectIdx(safeIdx - 1);
      return;
    }
    if (singleWordIdx > 0) {
      setReviewPrevIdx(singleWordIdx - 1);
    }
  };

  const [panResponder] = useState(createSwipeController);

  // Guided handlers
  const handleCompleteLearnCard = () => {
    if (!guidedState || !activeGuidedStep || activeGuidedStep.type !== 'learn') {
      return;
    }
    const idx = activeGuidedStep.wordIdx;
    if (guidedState.kind === 'chapters') {
      const nextWords = guidedState.words.map((w, i) =>
        i === idx ? { ...w, seen: true } : w
      );
      const next: ChaptersSessionState = {
        ...guidedState,
        turn: guidedState.turn + 1,
        words: nextWords,
      };
      setGuidedState(next);
      void saveGuidedSession(user, courseOrLevelId, page, words, next);
    } else {
      const nextWords = guidedState.words.map((w, i) =>
        i === idx ? { ...w, seen: true, due: guidedState.turn + 3 } : w
      );
      const next: AdaptiveSessionState = {
        ...guidedState,
        turn: guidedState.turn + 1,
        words: nextWords,
      };
      setGuidedState(next);
      void saveGuidedSession(user, courseOrLevelId, page, words, next);
    }
  };

  const handleCompleteQuizCard = (correct: boolean, confident = false) => {
    if (!guidedState || !activeGuidedStep || activeGuidedStep.type !== 'quiz') {
      return;
    }
    const idx = activeGuidedStep.wordIdx;
    const targetWord = words[idx];

    if (targetWord && !correct) {
      void scheduleSrsReview({
        user,
        level: courseOrLevelId,
        page,
        word: targetWord,
        kind: 'word',
        passed: false,
        isReviewAttempt: false,
      });
    }

    if (guidedState.kind === 'chapters') {
      const nextTurn = guidedState.turn + 1;
      const prevW = guidedState.words[idx];
      const nextAttempts = prevW.attempts + 1;
      const masteredNow = correct || nextAttempts >= 2;
      if (correct && targetWord) {
        markWordMastered(targetWord);
      }
      const nextWords = guidedState.words.map((w, i) =>
        i === idx
          ? {
              ...w,
              remembered: correct,
              attempts: nextAttempts,
              retryAt: nextTurn + 2,
            }
          : w
      );
      if (masteredNow && targetWord && correct) {
        markWordMastered(targetWord);
      }
      const next: ChaptersSessionState = {
        ...guidedState,
        turn: nextTurn,
        words: nextWords,
      };
      setGuidedState(next);
      void saveGuidedSession(user, courseOrLevelId, page, words, next);
    } else {
      const nextTurn = guidedState.turn + 1;
      if (activeGuidedStep.quizMode === 'final') {
        if (correct && targetWord) {
          markWordMastered(targetWord);
        }
        const nextWords = guidedState.words.map((w, i) =>
          i === idx
            ? correct
              ? { ...w, finalPassed: true }
              : {
                  ...w,
                  finalPassed: false,
                  needsReview: true,
                  correct: 1,
                  due: nextTurn + 2,
                }
            : w
        );
        const next: AdaptiveSessionState = {
          ...guidedState,
          turn: nextTurn,
          words: nextWords,
        };
        setGuidedState(next);
        void saveGuidedSession(user, courseOrLevelId, page, words, next);
      } else {
        const prevW = guidedState.words[idx];
        const newCorrect = prevW.correct + (correct ? 1 : 0);
        const newAttempts = prevW.attempts + 1;
        if (newCorrect >= 2 && targetWord) {
          markWordMastered(targetWord);
        }
        const spacing = correct ? (confident ? 6 : 4) : 2;
        const nextWords = guidedState.words.map((w, i) =>
          i === idx
            ? {
                ...w,
                attempts: newAttempts,
                correct: newCorrect,
                needsReview: w.needsReview || !correct,
                due: nextTurn + spacing,
              }
            : w
        );
        const next: AdaptiveSessionState = {
          ...guidedState,
          turn: nextTurn,
          words: nextWords,
        };
        setGuidedState(next);
        void saveGuidedSession(user, courseOrLevelId, page, words, next);
      }
    }
  };

  const handleCompleteSentenceCard = () => {
    if (
      !guidedState ||
      !activeGuidedStep ||
      activeGuidedStep.type !== 'sentence'
    ) {
      return;
    }
    if (guidedState.kind === 'chapters') {
      const nextDone = [...guidedState.chapterSentenceDone];
      nextDone[activeGuidedStep.chapterIdx] = true;
      const next: ChaptersSessionState = {
        ...guidedState,
        turn: guidedState.turn + 1,
        chapterSentenceDone: nextDone,
      };
      setGuidedState(next);
      void saveGuidedSession(user, courseOrLevelId, page, words, next);
    } else {
      const next: AdaptiveSessionState = {
        ...guidedState,
        turn: guidedState.turn + 1,
        completedSentenceBatches: [
          ...guidedState.completedSentenceBatches,
          activeGuidedStep.chapterIdx,
        ],
      };
      setGuidedState(next);
      void saveGuidedSession(user, courseOrLevelId, page, words, next);
    }
    triggerStarAward(3, 'Ghép câu đơn chuẩn');
  };

  const handleDeferSpeak = () => {
    if (
      !guidedState ||
      guidedState.kind !== 'chapters' ||
      !activeGuidedStep ||
      activeGuidedStep.type !== 'speak'
    ) {
      return;
    }
    const nextTargets = guidedState.speechTargets.map((s, i) =>
      i === activeGuidedStep.speechIdx
        ? { ...s, handled: true, deferred: true }
        : s
    );
    const next: ChaptersSessionState = {
      ...guidedState,
      speechTargets: nextTargets,
    };
    setGuidedState(next);
    void saveGuidedSession(user, courseOrLevelId, page, words, next);
  };

  const handleCompleteSpeak = (passed: boolean, issueSummary?: string) => {
    if (
      !guidedState ||
      guidedState.kind !== 'chapters' ||
      !activeGuidedStep ||
      activeGuidedStep.type !== 'speak'
    ) {
      return;
    }
    const targetWord = words[activeGuidedStep.wordIdx];
    if (targetWord && !passed) {
      void scheduleSrsReview({
        user,
        level: courseOrLevelId,
        page,
        word: targetWord,
        kind: 'speech',
        passed: false,
        isReviewAttempt: false,
        issueNote: issueSummary,
      });
    }
    const nextTargets = guidedState.speechTargets.map((s, i) =>
      i === activeGuidedStep.speechIdx
        ? {
            ...s,
            handled: true,
            deferred: false,
            passed,
            issueSummary,
          }
        : s
    );
    const stillHasDeferred = nextTargets.some((s) => s.deferred);
    if (replayingDeferred && !stillHasDeferred) {
      setReplayingDeferred(false);
    }
    const next: ChaptersSessionState = {
      ...guidedState,
      speechTargets: nextTargets,
    };
    setGuidedState(next);
    void saveGuidedSession(user, courseOrLevelId, page, words, next);
    if (passed) {
      triggerStarAward(4, 'Phát âm chuẩn AI');
    }
  };

  const handleAdvanceChapter = () => {
    if (!guidedState || guidedState.kind !== 'chapters') return;
    const chapterCount = Math.max(1, Math.ceil(words.length / WORDS_PER_CHAPTER));
    const nextChapter = guidedState.chapterIdx + 1;
    // Mark all words of the completed chapter as learned
    const start = guidedState.chapterIdx * WORDS_PER_CHAPTER;
    const end = Math.min(words.length, start + WORDS_PER_CHAPTER);
    for (let i = start; i < end; i++) {
      markWordMastered(words[i]);
    }
    const next: ChaptersSessionState = {
      ...guidedState,
      chapterIdx: Math.min(chapterCount, nextChapter),
    };
    setGuidedState(next);
    void saveGuidedSession(user, courseOrLevelId, page, words, next);
    triggerStarAward(5, `Xong Chặng ${guidedState.chapterIdx + 1}`);
  };

  const handleCompleteApplication = () => {
    if (!guidedState) return;
    const next = { ...guidedState, applicationDone: true };
    setGuidedState(next);
    void saveGuidedSession(user, courseOrLevelId, page, words, next);
    triggerStarAward(6, 'Vận dụng hội thoại');
  };

  const canGoPrevSingleWord = singleWordIdx > 0;

  const handleSingleWordNext = () => {
    if (studyStyle === 'browse') {
      onAdvanceWord(true);
      return;
    }
    if (reviewPrevIdx !== null && reviewPrevIdx < guidedLearnWordIdx) {
      if (reviewPrevIdx + 1 >= guidedLearnWordIdx) {
        setReviewPrevIdx(null);
      } else {
        setReviewPrevIdx(reviewPrevIdx + 1);
      }
      return;
    }
    handleCompleteLearnCard();
  };

  React.useLayoutEffect(() => {
    panResponder.configure({
      enabled: isSingleWordCard,
      canPrev: canGoPrevSingleWord,
      goPrev: handleSingleWordPrev,
      goNext: handleSingleWordNext,
    });
  });

  // Loading state
  if (loadingLesson && !lesson) {
    return (
      <View style={styles.screenRoot}>
        <View style={styles.studyHeaderRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            hitSlop={HitSlop.md}
            style={styles.headerIconBtn}
            onPress={onBackToRoadmap}
            accessibilityRole="button"
            accessibilityLabel="Quay lại lộ trình"
          >
            <CloseIcon size={18} color={Zen.ink} />
          </TouchableOpacity>
        </View>
        <AppSkeletonLoader
          rows={3}
          showHero
          label={`Đang mở bài học ${levelLabel}...`}
        />
      </View>
    );
  }

  // Error state
  if (lessonError && !lesson) {
    return (
      <View style={styles.screenRoot}>
        <View style={styles.studyHeaderRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            hitSlop={HitSlop.md}
            style={styles.headerIconBtn}
            onPress={onBackToRoadmap}
            accessibilityRole="button"
            accessibilityLabel="Quay lại lộ trình"
          >
            <CloseIcon size={18} color={Zen.ink} />
          </TouchableOpacity>
        </View>
        <AppErrorState
          message={lessonError}
          onRetry={() => onRetryLesson?.()}
        />
      </View>
    );
  }

  if (!activeWord || words.length === 0) {
    return (
      <View style={styles.screenRoot}>
        <View style={styles.studyHeaderRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            hitSlop={HitSlop.md}
            style={styles.headerIconBtn}
            onPress={onBackToRoadmap}
            accessibilityRole="button"
            accessibilityLabel="Quay lại lộ trình"
          >
            <CloseIcon size={18} color={Zen.ink} />
          </TouchableOpacity>
        </View>
        <AppEmptyState
          icon="📖"
          title="Chưa có từ vựng trong bài này"
          message="Hãy quay lại lộ trình để chọn một bài học khác nhé."
          actionLabel="Về lộ trình"
          onAction={onBackToRoadmap}
        />
      </View>
    );
  }

  // Compute progress percentage & compact header label
  let progressPct = Math.min(
    100,
    Math.max(6, Math.round(((safeIdx + 1) / words.length) * 100))
  );
  let headerBadgeLabel = `${safeIdx + 1}/${words.length}`;

  if (studyStyle === 'guided' && guidedState && activeGuidedStep) {
    if (guidedState.kind === 'chapters') {
      const chCount = Math.max(1, Math.ceil(words.length / WORDS_PER_CHAPTER));
      const seenCnt = guidedState.words.filter((w) => w.seen).length;
      const remCnt = guidedState.words.filter((w) => w.remembered).length;
      const sentCnt = guidedState.chapterSentenceDone.filter(Boolean).length;
      const totalUnits = words.length * 2 + chCount;
      const doneUnits =
        activeGuidedStep.type === 'lessonSummary'
          ? totalUnits
          : seenCnt + remCnt + sentCnt;
      progressPct = Math.min(100, Math.max(8, Math.round((doneUnits / totalUnits) * 100)));
      headerBadgeLabel =
        activeGuidedStep.type === 'lessonSummary'
          ? 'Hoàn tất'
          : activeGuidedStep.type === 'application'
            ? 'Vận dụng'
            : `Chặng ${Math.min(chCount, guidedState.chapterIdx + 1)}/${chCount}`;
    } else {
      const totalUnits = words.length * 4;
      const doneUnits = guidedState.words.reduce(
        (s, w) =>
          s +
          (w.seen ? 1 : 0) +
          Math.min(2, w.correct) +
          (w.finalPassed ? 1 : 0),
        0
      );
      progressPct = Math.min(100, Math.max(8, Math.round((doneUnits / totalUnits) * 100)));
      headerBadgeLabel =
        activeGuidedStep.type === 'lessonSummary'
          ? 'Hoàn tất'
          : activeGuidedStep.type === 'quiz' &&
              activeGuidedStep.quizMode === 'final'
            ? 'Vòng chốt'
            : `${guidedState.words.filter((w) => w.seen).length}/${words.length} từ`;
    }
  }

  const displayWord = words[singleWordIdx] || activeWord;
  const singleWordPos = singleWordIdx + 1;
  const isLastWord = safeIdx >= words.length - 1;
  const scheduledSrsCount = peekScheduledSrsItems(
    user?.id || 0,
    courseOrLevelId,
    page
  ).length;

  // Chapter step indicator for Guided Learn mode
  let learnStepPillText: string | null = null;
  if (
    studyStyle === 'guided' &&
    activeGuidedStep &&
    activeGuidedStep.type === 'learn'
  ) {
    if (mechanism === 'chapters') {
      learnStepPillText = `Chặng ${activeGuidedStep.chapterIdx + 1}/${activeGuidedStep.chapterCount} · Nạp từ mới`;
    } else {
      learnStepPillText = `Nạp từ mới · Mục tiêu bài ${page}`;
    }
  }

  return (
    <View style={styles.screenRoot}>
      {/* 1. Header: 2-row clean header for Single-Word card, compact bar for Guided exercises */}
      {isSingleWordCard ? (
        <SingleWordStudyHeader
          title={`${levelLabel} - Bài ${page}`}
          subtitle="Học từ vựng"
          currentPos={singleWordPos}
          totalWords={words.length}
          onBack={onBackToRoadmap}
          onOpenMore={() => setMoreSheetOpen(true)}
        />
      ) : (
        <View style={styles.studyHeaderRow}>
          <TouchableOpacity
            activeOpacity={0.82}
            hitSlop={HitSlop.md}
            style={styles.headerIconBtn}
            onPress={onBackToRoadmap}
            accessibilityRole="button"
            accessibilityLabel="Đóng thẻ học về lộ trình"
          >
            <CloseIcon size={18} color={Zen.ink} />
          </TouchableOpacity>

          <View
            style={styles.studyProgressTrack}
            accessibilityRole="progressbar"
            accessibilityValue={{
              min: 0,
              max: 100,
              now: progressPct,
            }}
          >
            <View
              style={[styles.studyProgressFill, { width: `${progressPct}%` }]}
            />
          </View>

          <Text style={styles.studyCounterText}>{headerBadgeLabel}</Text>

          <View
            style={guidedHeaderStyles.starMiniPill}
            accessibilityLabel={`Đang có ${bongStars} sao học tập`}
          >
            <Text style={guidedHeaderStyles.starMiniText}>⭐ {bongStars}</Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.82}
            hitSlop={HitSlop.md}
            style={[
              styles.headerIconBtn,
              notebook.has(activeWord) && styles.headerStarBtnActive,
            ]}
            onPress={() => saveWord(activeWord)}
            accessibilityRole="button"
            accessibilityState={{ selected: notebook.has(activeWord) }}
            accessibilityLabel={
              notebook.has(activeWord)
                ? 'Đã lưu trong Sổ tay'
                : 'Lưu từ này vào Sổ tay'
            }
          >
            <StarFilledIcon size={18} active={notebook.has(activeWord)} />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.82}
            hitSlop={HitSlop.md}
            style={styles.headerIconBtn}
            onPress={() => setMoreSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Luyện sâu và danh sách từ trong bài"
          >
            <MoreDotsIcon size={18} color={Zen.ink} />
          </TouchableOpacity>
        </View>
      )}

      {starNotice ? (
        <View style={guidedHeaderStyles.modeSwitchBar}>
          <View style={guidedHeaderStyles.starToastPill}>
            <Text style={guidedHeaderStyles.starToastText}>{starNotice}</Text>
          </View>
        </View>
      ) : null}

      {/* 2. Guided Non-Learn Steps (Quiz | Simple Sentence | Speak | Chapter/Lesson Summary | Application) */}
      {studyStyle === 'guided' &&
      activeGuidedStep &&
      activeGuidedStep.type === 'quiz' ? (
        <GuidedQuizCard
          isActive={isActive && !moreSheetOpen}
          word={words[activeGuidedStep.wordIdx] || activeWord}
          poolWords={distractorPool}
          quizMode={activeGuidedStep.quizMode}
          stepKey={`q-${courseOrLevelId}-${page}-${guidedState?.turn || 0}-${activeGuidedStep.wordIdx}-${activeGuidedStep.quizMode}`}
          allowConfident={activeGuidedStep.allowConfident}
          onComplete={handleCompleteQuizCard}
        />
      ) : studyStyle === 'guided' &&
        activeGuidedStep &&
        activeGuidedStep.type === 'sentence' &&
        activeSentenceChallenge ? (
        <GuidedSimpleSentenceCard
          challenge={activeSentenceChallenge}
          onComplete={handleCompleteSentenceCard}
        />
      ) : studyStyle === 'guided' &&
        activeGuidedStep &&
        activeGuidedStep.type === 'speak' ? (
        <GuidedInlineSpeakCard
          user={user}
          levelName={levelLabel}
          word={words[activeGuidedStep.wordIdx] || activeWord}
          isSentence={activeGuidedStep.isSentence}
          stepKey={`sp-${courseOrLevelId}-${page}-${activeGuidedStep.speechIdx}`}
          onDefer={handleDeferSpeak}
          onComplete={handleCompleteSpeak}
        />
      ) : studyStyle === 'guided' &&
        activeGuidedStep &&
        activeGuidedStep.type === 'chapterSummary' ? (
        <GuidedChapterSummaryCard
          chapterIdx={activeGuidedStep.chapterIdx}
          chapterCount={activeGuidedStep.chapterCount}
          chapterWords={words.slice(
            activeGuidedStep.chapterIdx * WORDS_PER_CHAPTER,
            Math.min(
              words.length,
              (activeGuidedStep.chapterIdx + 1) * WORDS_PER_CHAPTER
            )
          )}
          onContinue={handleAdvanceChapter}
        />
      ) : studyStyle === 'guided' &&
        activeGuidedStep &&
        activeGuidedStep.type === 'application' ? (
        <GuidedApplicationCard
          task={activeGuidedStep.task}
          onStartRoleplay={onStartRoleplay}
          onComplete={handleCompleteApplication}
        />
      ) : studyStyle === 'guided' &&
        activeGuidedStep &&
        activeGuidedStep.type === 'lessonSummary' ? (
        <GuidedLessonSummaryCard
          lessonTitle={lesson?.lessonTitle || `${levelLabel} · Bài ${page}`}
          totalWords={words.length}
          deferredSpeechCount={activeGuidedStep.deferredSpeechCount}
          scheduledSrsCount={scheduledSrsCount}
          hasNextLesson={page < lastPage}
          onReplayDeferredSpeech={() => setReplayingDeferred(true)}
          onRestartLesson={() => {
            void resetGuidedSession(user, courseOrLevelId, page, words).then(
              (fresh) => setGuidedState(fresh)
            );
          }}
          onNextLesson={() => onChangePage(page + 1)}
          onBackRoadmap={onBackToRoadmap}
        />
      ) : (
        <SingleWordStudyStage
          isActive={isActive && !moreSheetOpen && (studyStyle === 'browse' || !!guidedState)}
          word={displayWord}
          level={level}
          lessonWords={words}
          currentPos={singleWordPos}
          totalWords={words.length}
          canGoPrev={canGoPrevSingleWord}
          nextLabel={
            studyStyle === 'browse' && isLastWord
              ? 'Hoàn thành ✓'
              : 'Từ tiếp theo'
          }
          hiddenForRecall={hiddenForRecall}
          onRevealRecall={() => setHiddenForRecall(false)}
          onPrev={handleSingleWordPrev}
          onNext={handleSingleWordNext}
          panHandlers={panResponder.panHandlers}
          browseBanner={
            studyStyle === 'browse' ? (
              <View style={guidedHeaderStyles.modeSwitchBar}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={guidedHeaderStyles.modeSwitchPill}
                  onPress={() => setStudyStyle('guided')}
                >
                  <Text style={guidedHeaderStyles.modeSwitchText}>
                    🎯 Quay lại học theo chặng & ghép câu đơn →
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null
          }
        />
      )}

      {/* 4. Bottom Sheet Modal "Luyện sâu & Danh sách từ" (Preserves 100% Features + Mode Switch) */}
      <Modal
        visible={moreSheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMoreSheetOpen(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setMoreSheetOpen(false)}
        >
          <Pressable style={styles.sheetContainer} onPress={() => {}}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle} numberOfLines={1}>
                {activeWord.hanzi} · {activeWord.pinyin}
              </Text>
              <TouchableOpacity
                activeOpacity={0.8}
                hitSlop={HitSlop.md}
                style={styles.sheetCloseBtn}
                onPress={() => setMoreSheetOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Đóng bảng luyện sâu"
              >
                <CloseIcon size={18} color={Zen.ink} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {isSingleWordCard && (
                <>
                  {learnStepPillText && (
                    <Text style={styles.sheetActionSub}>{learnStepPillText}</Text>
                  )}
                  <WordTools
                    key={activeWord.id}
                    word={{ ...activeWord, learned: notebook.has(activeWord) }}
                    level={level}
                    hiddenForRecall={hiddenForRecall}
                    onToggleLearned={() => saveWord(activeWord)}
                  />
                </>
              )}
              <View style={styles.sheetActionList}>
                {/* 1-Tap Switch between Guided Mastery & Free Flashcard Browse */}
                <TouchableOpacity
                  activeOpacity={0.84}
                  style={styles.sheetActionItem}
                  onPress={() => {
                    setStudyStyle((prev) =>
                      prev === 'guided' ? 'browse' : 'guided'
                    );
                    setMoreSheetOpen(false);
                  }}
                >
                  <View style={styles.sheetActionIconWrap}>
                    <CheckCircleIcon size={18} color={Zen.primary} />
                  </View>
                  <View style={styles.sheetActionTextCol}>
                    <Text style={styles.sheetActionTitle}>
                      {studyStyle === 'guided'
                        ? 'Xem thẻ từ tự do (Lật thẻ nhanh)'
                        : 'Học dẫn dắt theo chặng & câu đơn'}
                    </Text>
                    <Text style={styles.sheetActionSub}>
                      {studyStyle === 'guided'
                        ? 'Tạm chuyển sang xem toàn bộ thẻ từ tự do'
                        : 'Nạp 5 từ/chặng → Trắc nghiệm → Ghép câu đơn → Nói AI'}
                    </Text>
                  </View>
                  <ChevronRightIcon size={16} color={Zen.inkSubtle} />
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.84}
                  style={styles.sheetActionItem}
                  onPress={() => {
                    setMoreSheetOpen(false);
                    onPracticeSpeaking(activeWord);
                  }}
                >
                  <View style={styles.sheetActionIconWrap}>
                    <MicIcon size={18} color={Zen.primary} />
                  </View>
                  <View style={styles.sheetActionTextCol}>
                    <Text style={styles.sheetActionTitle}>
                      Luyện phát âm AI từ này
                    </Text>
                    <Text style={styles.sheetActionSub}>
                      Thu âm và chấm điểm thanh điệu «{activeWord.hanzi}»
                    </Text>
                  </View>
                  <ChevronRightIcon size={16} color={Zen.inkSubtle} />
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.84}
                  style={styles.sheetActionItem}
                  onPress={() => {
                    setMoreSheetOpen(false);
                    onPracticeWriting(activeWord);
                  }}
                >
                  <View style={styles.sheetActionIconWrap}>
                    <CalligraphyBrushIcon size={18} color={Zen.primary} />
                  </View>
                  <View style={styles.sheetActionTextCol}>
                    <Text style={styles.sheetActionTitle}>
                      Tập viết Điền Tự Cách
                    </Text>
                    <Text style={styles.sheetActionSub}>
                      Luyện thứ tự nét bút chuẩn chữ «{activeWord.hanzi}»
                    </Text>
                  </View>
                  <ChevronRightIcon size={16} color={Zen.inkSubtle} />
                </TouchableOpacity>

                {onAskAi ? (
                  <TouchableOpacity
                    activeOpacity={0.84}
                    style={styles.sheetActionItem}
                    onPress={() => {
                      setMoreSheetOpen(false);
                      onAskAi(
                        activeWord,
                        `Giải thích ngắn gọn cách dùng từ ${activeWord.hanzi} (${activeWord.pinyin} - ${activeWord.meaning}) và đặt 2 câu ví dụ ${levelLabel}.`
                      );
                    }}
                  >
                    <View style={styles.sheetActionIconWrap}>
                      <AiChatIcon size={18} color={Zen.primary} />
                    </View>
                    <View style={styles.sheetActionTextCol}>
                      <Text style={styles.sheetActionTitle}>
                        Hỏi Gia sư AI
                      </Text>
                      <Text style={styles.sheetActionSub}>
                        Giải thích ngữ pháp, mẹo nhớ và câu ví dụ mở rộng
                      </Text>
                    </View>
                    <ChevronRightIcon size={16} color={Zen.inkSubtle} />
                  </TouchableOpacity>
                ) : null}

                <TouchableOpacity
                  activeOpacity={0.84}
                  style={styles.sheetActionItem}
                  onPress={() => {
                    setHiddenForRecall((v) => !v);
                    setMoreSheetOpen(false);
                  }}
                >
                  <View style={styles.sheetActionIconWrap}>
                    <EyeIcon
                      size={18}
                      color={Zen.primary}
                      off={!hiddenForRecall}
                    />
                  </View>
                  <View style={styles.sheetActionTextCol}>
                    <Text style={styles.sheetActionTitle}>
                      {hiddenForRecall
                        ? 'Hiện lại tranh minh họa'
                        : 'Chế độ ẩn tranh tự kiểm tra'}
                    </Text>
                    <Text style={styles.sheetActionSub}>
                      {hiddenForRecall
                        ? 'Đang ẩn tranh trên thẻ học'
                        : 'Tạm che hình ảnh để tự nhớ nghĩa từ chữ Hán'}
                    </Text>
                  </View>
                  <ChevronRightIcon size={16} color={Zen.inkSubtle} />
                </TouchableOpacity>

                {studyStyle === 'browse' && safeIdx > 0 ? (
                  <TouchableOpacity
                    activeOpacity={0.84}
                    style={styles.sheetActionItem}
                    onPress={() => {
                      onSelectIdx(safeIdx - 1);
                      setMoreSheetOpen(false);
                    }}
                  >
                    <View style={styles.sheetActionIconWrap}>
                      <BackArrowIcon size={17} color={Zen.primary} />
                    </View>
                    <View style={styles.sheetActionTextCol}>
                      <Text style={styles.sheetActionTitle}>
                        Quay lại từ trước ({words[safeIdx - 1]?.hanzi})
                      </Text>
                      <Text style={styles.sheetActionSub}>
                        Hoặc vuốt sang phải ngay trên thẻ từ
                      </Text>
                    </View>
                    <ChevronRightIcon size={16} color={Zen.inkSubtle} />
                  </TouchableOpacity>
                ) : null}
              </View>

              {/* Quick Word List in Current Lesson + Lesson/Level Switcher */}
              <View style={styles.sheetSectionHeader}>
                <Text style={styles.sheetSectionTitle}>
                  {levelLabel} · Bài {page} ({learnedCount}/{words.length} đã
                  thuộc)
                </Text>

                <View style={styles.sheetPageNavGroup}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    disabled={page <= 1}
                    style={[
                      styles.sheetPageNavBtn,
                      page <= 1 && styles.sheetPageNavBtnDisabled,
                    ]}
                    onPress={() => onChangePage(Math.max(1, page - 1))}
                  >
                    <Text style={styles.sheetPageNavText}>‹ Bài trước</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.8}
                    disabled={page >= lastPage}
                    style={[
                      styles.sheetPageNavBtn,
                      page >= lastPage && styles.sheetPageNavBtnDisabled,
                    ]}
                    onPress={() => onChangePage(Math.min(lastPage, page + 1))}
                  >
                    <Text style={styles.sheetPageNavText}>Bài sau ›</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {hideLevelSwitcher ? null : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6, paddingBottom: 10 }}
                >
                  {[1, 2, 3, 4, 5, 6].map((lv) => {
                    const activeLv = lv === level;
                    return (
                      <TouchableOpacity
                        key={lv}
                        activeOpacity={0.8}
                        style={[
                          styles.scopeChip,
                          activeLv && styles.scopeChipActive,
                        ]}
                        onPress={() => {
                          if (lv !== level) {
                            onChangeLevel(lv);
                          }
                        }}
                      >
                        <Text
                          style={[
                            styles.scopeChipText,
                            activeLv && styles.scopeChipTextActive,
                          ]}
                        >
                          HSK {lv}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {moreSheetOpen
                ? words.map((w, idx) => {
                    const isCurrent = idx === activeWordIdx;
                    return (
                      <View
                        key={`${w.id}-${idx}`}
                        style={[
                          styles.sheetWordRow,
                          isCurrent && styles.sheetWordRowActive,
                        ]}
                      >
                        <TouchableOpacity
                          activeOpacity={0.82}
                          style={styles.sheetWordMainTap}
                          onPress={() => {
                            setStudyStyle('browse');
                            onSelectIdx(idx);
                            speakChinese(w.hanzi, false);
                            setMoreSheetOpen(false);
                          }}
                        >
                          <WordThumbAvatar word={w} level={level} size={42} />

                          <View style={styles.sheetWordTextCol}>
                            <View style={styles.sheetWordHanziLine}>
                              <Text style={styles.sheetWordHanzi}>
                                {w.hanzi}
                              </Text>
                              <Text style={styles.sheetWordPinyin}>
                                {w.pinyin}
                              </Text>
                            </View>
                            <Text
                              style={styles.sheetWordMeaning}
                              numberOfLines={1}
                            >
                              {w.meaning}
                            </Text>
                          </View>
                        </TouchableOpacity>

                        <View style={styles.searchHitRightActions}>
                          <TouchableOpacity
                            activeOpacity={0.8}
                            hitSlop={HitSlop.sm}
                            style={styles.searchIconCircleBtn}
                            onPress={() => speakChinese(w.hanzi, false)}
                          >
                            <SpeakerIcon size={15} color={Zen.primary} />
                          </TouchableOpacity>

                          <TouchableOpacity
                            activeOpacity={0.8}
                            hitSlop={HitSlop.sm}
                            style={styles.searchIconCircleBtn}
                            onPress={() => saveWord(w)}
                          >
                            <StarFilledIcon size={16} active={notebook.has(w)} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })
                : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const guidedHeaderStyles = StyleSheet.create({
  modeSwitchBar: {
    paddingHorizontal: 16,
    paddingBottom: 6,
    alignItems: 'center',
  },
  modeSwitchPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primarySoft,
    borderWidth: 1,
    borderColor: '#C5E4D3',
  },
  modeSwitchText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  learnPhaseBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primarySoft,
    borderWidth: 1,
    borderColor: '#C5E4D3',
    marginBottom: 4,
  },
  learnPhaseBadgeText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  starMiniPill: {
    minHeight: 30,
    paddingHorizontal: 8,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  starMiniText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
    color: '#92400E',
  },
  starToastPill: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  starToastText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: '#92400E',
  },
});

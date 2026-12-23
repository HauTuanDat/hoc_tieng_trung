import { WordReview } from '../features/practice/WordReview';
import { scheduleSrsReview } from '../features/vocab/mobileGuidedSession';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { UserProfile, VocabWord } from '../types';
import {
  fetchLesson,
  peekCachedLesson,
  recordSkillActivity,
} from '../services/api';
import { OFFLINE_VOCAB_BY_LEVEL } from '../data/offlineVocab';
import {
  SENTENCE_SPEECH_RATE,
  speakChinese,
  speakChineseAtRate,
} from '../utils/speech';
import { awardLearningStars } from '../features/pet/bongProgressStore';
import {
  evaluateCharacterHandwriting,
  getExpectedStrokeCount,
  GUIDED_STROKE_CHARACTERS,
  HandwritingEvaluation,
  matchesGuidedStroke,
  parseSvgPathPoints,
} from '../utils/handwritingEval';
import { useFocusModeWhile } from '../navigation/FocusModeContext';
import {
  AppEmptyState,
  AppErrorState,
  AppSkeletonLoader,
  useSuccessToast,
} from '../components/feedback/AppStateViews';
import {
  CANVAS_SIZE,
  PracticeMode,
  practiceStyles as styles,
} from '../features/practice/practiceStyles';
import {
  buildQuizOptions,
  buildScrambledTiles,
  buildSentenceWords,
  extractTargetChars,
  normalizePracticeMode,
} from '../features/practice/practiceHelpers';
import { PracticeExamView } from '../features/practice/PracticeExamView';
import { PracticeHubView } from '../features/practice/PracticeHubView';
import { QuizAndListeningView } from '../features/practice/QuizAndListeningView';
import { DialogueListeningView } from '../features/practice/DialogueListeningView';
import { TranslationView } from '../features/practice/TranslationView';
import {
  GuidedStrokeHint,
  HandwritingPracticeView,
} from '../features/practice/HandwritingPracticeView';
import { SentenceScrambleView } from '../features/practice/SentenceScrambleView';
import { buildTopicSentences, matchesSentence, PracticeSentence, sentenceTopics } from '../features/practice/sentenceBank';
import {
  PracticeBottomBar,
  PracticeConfigSheet,
  PracticeSessionHeader,
} from '../features/practice/PracticeBottomBar';

interface Props {
  user: UserProfile;
  isActive?: boolean;
  level: number;
  page: number;
  onChangeLevel: (lv: number) => void;
  onChangePage: (p: number) => void;
  initialMode?: string;
  onTranslationChange: (active: boolean) => void;
  modeNonce?: number;
  initialWord?: VocabWord | null;
  onOpenVocabStudy?: () => void;
  onOpenSpeaking?: (word?: VocabWord) => void;
  onOpenAiChat?: (word?: VocabWord) => void;
  onOpenArena?: () => void;
  onBackHome?: () => void;
}

export function PracticeScreen({
  user,
  isActive = true,
  level,
  page,
  onChangeLevel,
  onChangePage,
  initialMode,
  onTranslationChange,
  modeNonce = 0,
  initialWord,
  onOpenSpeaking,
}: Props) {
  const initialCachedLesson = peekCachedLesson(level, page);
  const [mode, setMode] = useState<PracticeMode>(
    normalizePracticeMode(initialMode)
  );
  const [words, setWords] = useState<VocabWord[]>(
    () => initialCachedLesson?.words || []
  );
  const [extraSentences, setExtraSentences] = useState<VocabWord[]>([]);
  const [lastPage, setLastPage] = useState(
    () => initialCachedLesson?.lastPage || 1
  );
  const [lessonLoading, setLoading] = useState<boolean>(
    () => !(initialCachedLesson?.words && initialCachedLesson.words.length > 0)
  );
  const [lessonError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [configSheetOpen, setConfigSheetOpen] = useState(false);

  // Quiz & Listening state
  const [qIndex, setQIndex] = useState(0);
  const [pickedId, setPickedId] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const autoNextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sentence scramble state
  const [sIndex, setSIndex] = useState(0);
  const [topicIndex, setTopicIndex] = useState(initialWord ? -1 : 0);
  const topics = useMemo(() => sentenceTopics(level), [level]);
  const topic = topics[topicIndex];
  const usingTopic = mode === 'sentence' && !!topic;
  const loading = !usingTopic && lessonLoading;
  const loadError = usingTopic ? null : lessonError;
  const [selectedTileIndices, setSelectedTileIndices] = useState<number[]>([]);
  const [sentenceChecked, setSentenceChecked] = useState<boolean | null>(null);

  // Touch handwriting state
  const [writeSubMode, setWriteSubMode] = useState<'lesson' | 'guided'>(
    'lesson'
  );
  const [wIndex, setWIndex] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const [guidedCharIdx, setGuidedCharIdx] = useState(0);
  const [guidedStrokeIdx, setGuidedStrokeIdx] = useState(0);
  const [guidedHint, setGuidedHint] = useState<GuidedStrokeHint | null>(null);
  const [strokes, setStrokes] = useState<string[]>([]);
  const [showGuide, setShowGuide] = useState(true);
  const [touchingPad, setTouchingPad] = useState(false);
  const [writeEval, setWriteEval] = useState<HandwritingEvaluation | null>(
    null
  );

  const { showToast, toastElement } = useSuccessToast({ bottomOffset: 84 });

  const clearAutoNextTimer = useCallback(() => {
    if (autoNextTimerRef.current !== null) {
      clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
  }, []);

  const exitToHub = useCallback(() => {
    clearAutoNextTimer();
    setConfigSheetOpen(false);
    setPickedId(null);
    setMode('hub');
  }, [clearAutoNextTimer]);

  useFocusModeWhile(isActive && mode !== 'hub' && mode !== 'translate' && mode !== 'exam', exitToHub);
  useEffect(() => {
    onTranslationChange(mode === 'translate');
  }, [mode, onTranslationChange]);

  useEffect(() => {
    return () => {
      clearAutoNextTimer();
    };
  }, [clearAutoNextTimer]);

  const [sentenceLevel, setSentenceLevel] = useState(level);
  if (sentenceLevel !== level) {
    setSentenceLevel(level);
    setSIndex(0);
    setSelectedTileIndices([]);
    setSentenceChecked(null);
  }

  const [route, setRoute] = useState({ initialMode, modeNonce });
  if (route.initialMode !== initialMode || route.modeNonce !== modeNonce) {
    setRoute({ initialMode, modeNonce });
    setMode(normalizePracticeMode(initialMode));
  }
  useEffect(() => clearAutoNextTimer(), [initialMode, modeNonce, clearAutoNextTimer]);

  const getFallbackPool = useCallback(
    (lv: number): VocabWord[] =>
      (OFFLINE_VOCAB_BY_LEVEL[lv] || OFFLINE_VOCAB_BY_LEVEL[1] || []).map(
        (w) => ({
          ...w,
          learned: false,
        })
      ),
    []
  );

  const resetExerciseCursors = useCallback(
    (pool: VocabWord[]) => {
      clearAutoNextTimer();
      setQIndex(0);
      setPickedId(null);
      setSIndex(0);
      setSelectedTileIndices([]);
      setSentenceChecked(null);
      const foundWriteIdx = initialWord
        ? Math.max(
            0,
            pool.findIndex((w) => w.hanzi === initialWord.hanzi)
          )
        : 0;
      setWIndex(foundWriteIdx);
      setCharIdx(0);
      setStrokes([]);
      setWriteEval(null);
      setGuidedStrokeIdx(0);
      setGuidedHint(null);
    },
    [clearAutoNextTimer, initialWord]
  );

  const applyOfflineFallback = useCallback(() => {
    const fallback = getFallbackPool(level);
    const sliceStart = Math.max(0, (page - 1) * 15);
    let pool = fallback.slice(sliceStart, sliceStart + 15);
    if (pool.length === 0) pool = fallback.slice(0, 15);
    if (initialWord && !pool.some((w) => w.hanzi === initialWord.hanzi)) {
      pool = [initialWord, ...pool];
    }
    setWords(pool);
    setExtraSentences(fallback);
    setLastPage(Math.max(1, Math.ceil(fallback.length / 15)));
    setLoadError(null);
    setLoading(false);
    resetExerciseCursors(pool);
    showToast('Đang luyện tập với bộ từ ngoại tuyến', 'info');
  }, [
    getFallbackPool,
    initialWord,
    level,
    page,
    resetExerciseCursors,
    showToast,
  ]);

  useEffect(() => {
    if (usingTopic) return;
    let active = true;

    (async () => {
      try {
        const lesson = await fetchLesson(user, level, page, reloadTick > 0);
        if (!active) return;

        setLastPage(lesson.lastPage || 1);
        let pool = lesson.words || [];
        const fallback = getFallbackPool(level);

        if (pool.length < 4 && fallback.length > 0) {
          const existingIds = new Set(pool.map((w) => w.id));
          pool = [
            ...pool,
            ...fallback.filter((w) => !existingIds.has(w.id)).slice(0, 4 - pool.length),
          ];
        }
        if (initialWord && !pool.some((w) => w.hanzi === initialWord.hanzi)) {
          pool = [initialWord, ...pool];
        }

        const validExamplesInPage = pool.filter(
          (w) =>
            w.example && w.example.replace(/[^\u4e00-\u9fff]/g, '').length >= 3
        );
        if (validExamplesInPage.length < 3 && page !== 1) {
          try {
            const p1 = await fetchLesson(user, level, 1);
            if (active) setExtraSentences([...(p1.words || []), ...fallback]);
          } catch {
            if (active) setExtraSentences(fallback);
          }
        } else {
          setExtraSentences(fallback);
        }

        if (!active) return;
        setWords(pool);
        setLoadError(null);
        resetExerciseCursors(pool);
      } catch {
        if (!active) return;
        setLoadError(
          'Không thể tải dữ liệu bài luyện tập. Kiểm tra mạng rồi thử lại nhé.'
        );
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [
    user,
    level,
    page,
    initialWord,
    reloadTick,
    usingTopic,
    getFallbackPool,
    resetExerciseCursors,
  ]);

  const currentQuizWord = words[qIndex % Math.max(1, words.length)];

  const quizOptions = useMemo(
    () => buildQuizOptions(currentQuizWord, words, extraSentences, qIndex),
    [currentQuizWord, words, extraSentences, qIndex]
  );

  const sentenceWords = useMemo<PracticeSentence[]>(
    () => topic ? buildTopicSentences(level, topicIndex) : buildSentenceWords(words, extraSentences),
    [topic, level, topicIndex, words, extraSentences]
  );

  const currentSentenceWord =
    sentenceWords[sIndex % Math.max(1, sentenceWords.length)];

  useEffect(() => {
    if (
      mode === 'sentence' &&
      !loading &&
      !loadError &&
      currentSentenceWord?.example
    ) {
      speakChineseAtRate(currentSentenceWord.example, SENTENCE_SPEECH_RATE);
    }
  }, [mode, sIndex, currentSentenceWord?.id, currentSentenceWord?.example, loading, loadError]);
  const targetChars = useMemo(
    () => currentSentenceWord?.item?.tiles ?? extractTargetChars(currentSentenceWord?.example),
    [currentSentenceWord]
  );
  const scrambledTiles = useMemo(
    () => buildScrambledTiles(targetChars, sIndex, currentSentenceWord?.item?.alternatives),
    [targetChars, sIndex, currentSentenceWord?.item]
  );

  const currentWriteWord = words[wIndex % Math.max(1, words.length)];
  const writeChars = useMemo(
    () =>
      currentWriteWord
        ? Array.from(currentWriteWord.hanzi).filter((c) => c.trim().length > 0)
        : ['汉'],
    [currentWriteWord]
  );
  const activeLessonChar =
    writeChars[Math.min(charIdx, writeChars.length - 1)] || '汉';
  const currentGuidedSpec =
    GUIDED_STROKE_CHARACTERS[guidedCharIdx % GUIDED_STROKE_CHARACTERS.length];
  const activeWriteChar =
    writeSubMode === 'guided' ? currentGuidedSpec.hanzi : activeLessonChar;
  const expectedStrokeCount =
    writeSubMode === 'guided'
      ? currentGuidedSpec.strokes.length
      : getExpectedStrokeCount(activeLessonChar);

  const handleFinishStroke = (finishedPath: string) => {
    if (writeSubMode !== 'guided') {
      setStrokes((prev) => [...prev, finishedPath]);
      return;
    }
    const tpl = currentGuidedSpec;
    if (guidedStrokeIdx >= tpl.strokes.length) return;

    const pts = parseSvgPathPoints(finishedPath);
    const check = matchesGuidedStroke(pts, tpl.strokes[guidedStrokeIdx]);
    if (!check.ok) {
      setGuidedHint({ ok: false, text: check.hint });
      return;
    }

    const nextStrokeIdx = guidedStrokeIdx + 1;
    setStrokes((prev) => [...prev, finishedPath]);
    setGuidedStrokeIdx(nextStrokeIdx);

    if (nextStrokeIdx >= tpl.strokes.length) {
      setGuidedHint({
        ok: true,
        text: `Hoàn thành chữ «${tpl.hanzi}» (${tpl.strokes.length}/${tpl.strokes.length} nét chuẩn thứ tự)!`,
      });
      speakChinese(tpl.hanzi, false);
      void recordSkillActivity(
        user,
        'Handwriting',
        1,
        1,
        `guided:${tpl.hanzi}:100`
      );
    } else {
      setGuidedHint({
        ok: true,
        text: `Đúng nét ${nextStrokeIdx}/${tpl.strokes.length}! Hãy kéo tiếp nét ${nextStrokeIdx + 1}.`,
      });
    }
  };

  const handlePickOption = (opt: VocabWord) => {
    if (pickedId !== null || !currentQuizWord) return;
    clearAutoNextTimer();
    setPickedId(opt.id);
    setAnsweredCount((c) => c + 1);
    const ok = opt.id === currentQuizWord.id;
    const skillName = 'Quiz';
    if (!ok) void scheduleSrsReview({ user, level, page, word: currentQuizWord, kind: 'word', passed: false, isReviewAttempt: false });

    void recordSkillActivity(
      user,
      skillName,
      ok ? 1 : 0,
      1,
      `${skillName.toLowerCase()}:${currentQuizWord.hanzi}`
    );

    if (ok) {
      setCorrectCount((c) => c + 1);
      speakChinese(currentQuizWord.hanzi, false);
      // 1-tap smart flow: auto-advance to next question after 550ms when RIGHT
      autoNextTimerRef.current = setTimeout(() => {
        autoNextTimerRef.current = null;
        setPickedId(null);
        setQIndex((prev) => prev + 1);
      }, 550);
    }
  };

  const handleNextQuestion = () => {
    clearAutoNextTimer();
    setPickedId(null);
    setQIndex((prev) => prev + 1);
  };

  const handleCheckSentence = () => {
    if (!currentSentenceWord || sentenceChecked !== null) return;
    if (selectedTileIndices.length !== targetChars.length) {
      showToast('Hãy dùng hết các thẻ rồi kiểm tra nhé.', 'info');
      return;
    }
    const picked = selectedTileIndices.map(i => scrambledTiles[i]?.ch ?? '');
    const ok = matchesSentence(targetChars, picked, currentSentenceWord.item?.alternatives);
    setSentenceChecked(ok);
    if (ok && currentSentenceWord.example) {
      speakChineseAtRate(picked.join(''), SENTENCE_SPEECH_RATE);
    }
    if (ok) {
      void awardLearningStars(user, 2, 'Luyện xếp câu đúng');
      showToast('+2 ⭐ cho linh thú Bông!', 'success');
    }
    void recordSkillActivity(
      user,
      'Sentence',
      ok ? 1 : 0,
      1,
      `sentence:${currentSentenceWord.hanzi}`
    );
  };

  const selectTopic = (index: number) => {
    setTopicIndex(index);
    setSIndex(0);
    setSelectedTileIndices([]);
    setSentenceChecked(null);
  };

  const handleNextSentence = () => {
    if (topic && sIndex + 1 === sentenceWords.length) {
      showToast(`Đã hoàn thành chủ đề ${topic.title}!`, 'success');
      selectTopic((topicIndex + 1) % topics.length);
      return;
    }
    setSelectedTileIndices([]);
    setSentenceChecked(null);
    setSIndex((prev) => prev + 1);
  };

  const handleNextWriteTarget = () => {
    setStrokes([]);
    setWriteEval(null);
    setGuidedStrokeIdx(0);
    setGuidedHint(null);
    if (writeSubMode === 'guided') {
      setGuidedCharIdx((prev) => (prev + 1) % GUIDED_STROKE_CHARACTERS.length);
      return;
    }
    if (charIdx < writeChars.length - 1) {
      setCharIdx((c) => c + 1);
    } else {
      setCharIdx(0);
      setWIndex((prev) => prev + 1);
    }
  };

  const handleEvaluateWriting = () => {
    if (writeSubMode === 'guided') {
      const tpl = currentGuidedSpec;
      if (guidedStrokeIdx >= tpl.strokes.length) {
        handleNextWriteTarget();
      } else {
        setGuidedHint({
          ok: false,
          text: `Chữ «${tpl.hanzi}» cần đủ ${tpl.strokes.length} nét theo thứ tự (đã viết ${guidedStrokeIdx}/${tpl.strokes.length} nét).`,
        });
      }
      return;
    }

    if (strokes.length === 0 || !currentWriteWord) return;
    const ev = evaluateCharacterHandwriting(
      activeLessonChar,
      strokes,
      CANVAS_SIZE
    );
    setWriteEval(ev);
    if (ev.passed) {
      speakChinese(currentWriteWord.hanzi, false);
    }
    void recordSkillActivity(
      user,
      'Handwriting',
      ev.passed ? 1 : 0,
      1,
      `write:${activeLessonChar}:${ev.score}`
    );
  };

  const openMode = (nextMode: PracticeMode) => {
    clearAutoNextTimer();
    setPickedId(null);
    setSelectedTileIndices([]);
    setSentenceChecked(null);
    setWriteEval(null);
    setGuidedHint(null);
    setMode(nextMode);
  };

  if (mode === 'hub') {
    return (
      <View style={styles.screenRoot}>
        <PracticeHubView
          user={user}
          level={level}
          page={page}
          lastPage={lastPage}
          firstWord={words[0]}
          onChangeLevel={onChangeLevel}
          onChangePage={onChangePage}
          onOpenMode={openMode}
          onOpenSpeaking={onOpenSpeaking}
        />
        {toastElement}
      </View>
    );
  }

  if (mode === 'review') return <WordReview user={user} onBack={exitToHub} />;

  if (mode === 'exam') {
    return <PracticeExamView speak={() => { if (onOpenSpeaking) onOpenSpeaking(); else exitToHub(); }} key={user.id} user={user} isActive={isActive} onBack={exitToHub} />;
  }

  if (mode === 'listening' || mode === 'reading') {
    return (
      <View style={styles.screenRoot}>
        <DialogueListeningView
          key={mode + level}
          reading={mode === 'reading'}
          isActive={isActive}
          user={user}
          level={level}
          lessonWords={words}
          onBack={exitToHub}
        />
        {toastElement}
      </View>
    );
  }

  if (mode === 'translate') {
    return (
      <View style={styles.screenRoot}>
        <TranslationView key={`translation-${user.id}`} user={user} onBack={exitToHub} />
        {toastElement}
      </View>
    );
  }

  const totalSteps =
    mode === 'writing'
      ? writeSubMode === 'guided'
        ? GUIDED_STROKE_CHARACTERS.length
        : Math.max(1, words.length)
      : mode === 'sentence'
      ? Math.max(1, sentenceWords.length)
      : Math.max(1, words.length);

  const currentStep =
    mode === 'writing'
      ? writeSubMode === 'guided'
        ? (guidedCharIdx % GUIDED_STROKE_CHARACTERS.length) + 1
        : (wIndex % Math.max(1, words.length)) + 1
      : mode === 'sentence'
      ? (sIndex % Math.max(1, sentenceWords.length)) + 1
      : (qIndex % Math.max(1, words.length)) + 1;

  const isQuizSelectionCorrect =
    pickedId !== null &&
    Boolean(currentQuizWord) &&
    pickedId === currentQuizWord.id;

  const showLoadingSkeleton = loading && words.length === 0;
  const showErrorView = !loading && Boolean(loadError) && words.length === 0;
  const showEmptyView =
    !loading &&
    !loadError &&
    (mode === 'sentence'
      ? sentenceWords.length === 0
      : mode === 'writing' && writeSubMode === 'guided'
      ? false
      : words.length === 0);

  return (
    <View style={styles.screenRoot}>
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.exerciseContent}
        scrollEnabled={!touchingPad}
        showsVerticalScrollIndicator={false}
      >
        <PracticeSessionHeader
          mode={mode}
          writeSubMode={writeSubMode}
          currentStep={currentStep}
          totalSteps={totalSteps}
          showGuide={showGuide}
          correctCount={correctCount}
          answeredCount={answeredCount}
          hasSentenceAudio={Boolean(currentSentenceWord?.example)}
          onBackHub={exitToHub}
          onPressTitle={() => setConfigSheetOpen(true)}
          onToggleGuide={() => setShowGuide((g) => !g)}
          onPlaySentenceAudio={() => {
            if (currentSentenceWord?.example) {
              speakChineseAtRate(
                currentSentenceWord.example,
                SENTENCE_SPEECH_RATE
              );
            }
          }}
        />

        {showLoadingSkeleton ? (
          <AppSkeletonLoader
            rows={4}
            showHero
            label="Đang tải bài luyện tập…"
          />
        ) : showErrorView ? (
          <AppErrorState
            message={loadError || undefined}
            onRetry={() => { setLoading(true); setLoadError(null); setReloadTick((n) => n + 1); }}
            onOffline={applyOfflineFallback}
          />
        ) : showEmptyView ? (
          <AppEmptyState
            icon="📭"
            title="Chưa có câu hỏi cho bài này"
            message="Hãy chạm tiêu đề phía trên để chọn bài học khác hoặc quay về Sảnh luyện tập."
            actionLabel="Về Sảnh Luyện tập"
            onAction={exitToHub}
          />
        ) : (
          <>
            {mode === 'quiz' && currentQuizWord ? (
              <QuizAndListeningView
                mode="quiz"
                currentQuizWord={currentQuizWord}
                quizOptions={quizOptions}
                pickedId={pickedId}
                onPickOption={handlePickOption}
              />
            ) : null}

            {mode === 'writing' &&
            (writeSubMode === 'guided' || currentWriteWord) ? (
              <HandwritingPracticeView
                writeSubMode={writeSubMode}
                currentWriteWord={
                  currentWriteWord || {
                    id: 0,
                    hanzi: currentGuidedSpec.hanzi,
                    pinyin: currentGuidedSpec.pinyin,
                    meaning: currentGuidedSpec.meaning,
                    learned: false,
                  }
                }
                writeChars={writeChars}
                charIdx={charIdx}
                guidedStrokeIdx={guidedStrokeIdx}
                currentGuidedSpec={currentGuidedSpec}
                activeWriteChar={activeWriteChar}
                expectedStrokeCount={expectedStrokeCount}
                strokes={strokes}
                showGuide={showGuide}
                writeEval={writeEval}
                guidedHint={guidedHint}
                onSelectLessonChar={(idx) => {
                  setCharIdx(idx);
                  setStrokes([]);
                  setWriteEval(null);
                }}
                onUndoStroke={() => {
                  setStrokes(previous => previous.slice(0, -1));
                  setWriteEval(null);
                }}
                onClearStrokes={() => {
                  setStrokes([]);
                  setWriteEval(null);
                  setGuidedStrokeIdx(0);
                  setGuidedHint(null);
                }}
                onTouchStart={() => {
                  setTouchingPad(true);
                  setWriteEval(null);
                }}
                onTouchEnd={() => {
                  setTouchingPad(false);
                }}
                onStrokeFinished={handleFinishStroke}
              />
            ) : null}

            {mode === 'sentence' && currentSentenceWord ? (
              <SentenceScrambleView
                key={`${level}-${topicIndex}-${sIndex}`}
                topicTitles={topics.map(t => t.title)}
                level={level}
                topicIndex={topicIndex}
                hint={topic?.hint}
                onTopic={selectTopic}
                onReset={() => { setSelectedTileIndices([]); setSentenceChecked(null); }}
                currentSentenceWord={currentSentenceWord}
                scrambledTiles={scrambledTiles}
                selectedTileIndices={selectedTileIndices}
                sentenceChecked={sentenceChecked}
                onRemovePickedTile={(pos) => {
                  setSentenceChecked(null);
                  setSelectedTileIndices((prev) =>
                    prev.filter((_, i) => i !== pos)
                  );
                }}
                onSelectPoolTile={(poolIdx) => {
                  setSentenceChecked(null);
                  setSelectedTileIndices(prev => prev.includes(poolIdx) ? prev : [...prev, poolIdx]);
                }}
                onCheckSentence={handleCheckSentence}
                onNextSentence={handleNextSentence}
              />
            ) : null}
          </>
        )}
      </ScrollView>

      {!showLoadingSkeleton && !showErrorView && !showEmptyView ? (
        <PracticeBottomBar
          mode={mode}
          pickedId={pickedId}
          isQuizSelectionCorrect={isQuizSelectionCorrect}
          writeSubMode={writeSubMode}
          strokesCount={strokes.length}
          guidedStrokeIdx={guidedStrokeIdx}
          guidedTotalStrokes={currentGuidedSpec.strokes.length}
          writeEval={writeEval}
          sentenceChecked={sentenceChecked}
          selectedTilesCount={selectedTileIndices.length}
          onNextQuestion={handleNextQuestion}
          onEvaluateWriting={handleEvaluateWriting}
          onNextWriteTarget={handleNextWriteTarget}
          onCheckSentence={handleCheckSentence}
          onNextSentence={handleNextSentence}
        />
      ) : null}

      <PracticeConfigSheet
        visible={configSheetOpen}
        onClose={() => setConfigSheetOpen(false)}
        user={user}
        level={level}
        page={page}
        lastPage={lastPage}
        onChangeLevel={onChangeLevel}
        onChangePage={onChangePage}
        writingOptions={
          mode === 'writing'
            ? {
                writeSubMode,
                guidedCharIdx,
                onSelectSubMode: (subMode) => {
                  setWriteSubMode(subMode);
                  setStrokes([]);
                  setWriteEval(null);
                  setGuidedStrokeIdx(0);
                  setGuidedHint(null);
                  showToast(
                    subMode === 'guided'
                      ? 'Chế độ Luyện nét chuẩn theo thứ tự bút'
                      : 'Chế độ Tập viết từ vựng bài học',
                    'info'
                  );
                },
                onSelectGuidedChar: (idx) => {
                  setGuidedCharIdx(idx);
                  setGuidedStrokeIdx(0);
                  setStrokes([]);
                  setGuidedHint(null);
                },
              }
            : undefined
        }
      />

      {toastElement}
    </View>
  );
}

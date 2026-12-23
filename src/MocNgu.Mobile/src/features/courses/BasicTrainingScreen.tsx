import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, ScrollView, Text, View } from 'react-native';
import { BackArrowIcon, GearIcon, PlayIcon } from '../../components/Icons';
import type { BasicLesson } from '../../data/basicCourse';
import { useFocusModeWhile } from '../../navigation/FocusModeContext';
import { matchesSentence } from '../practice/sentenceBank';
import { CourseButton, CourseProgressBar, nativeMotion } from './BasicCourseUi';
import {
  LearnWord, TrainingIconButton, TrainingIntro, TrainingOrder, TrainingQuestion, TrainingSettings, TrainingSummary,
} from './BasicTrainingContent';
import {
  advanceTraining, answerTraining, exposeWord, feedbackMs, isQuiz, memoryStatus, questionFor, recordRecall, wordKey,
  type CourseMemory, type StudyStep, type TrainingRun,
} from './basicTraining';
import type { VoiceSettings } from './basicTrainingProgress';
import { trainingColors as c, trainingStyles as s } from './basicTrainingStyles';
import { useTrainingAudio, useUpcomingAudio } from './useTrainingAudio';

function useForeground() {
  const [foreground, setForeground] = useState(() => (AppState.currentState == null || AppState.currentState === 'active') &&
    (Platform.OS !== 'web' || typeof document === 'undefined' || !document.hidden));
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const changed = () => setForeground(!document.hidden);
      document.addEventListener('visibilitychange', changed);
      return () => document.removeEventListener('visibilitychange', changed);
    }
    const listener = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => listener.remove();
  }, []);
  return foreground;
}

function useActiveTime(stepId: string, running: boolean, initialElapsed: number) {
  const reading = useRef({ id: stepId, started: 0, elapsed: initialElapsed });
  useLayoutEffect(() => {
    const clock = reading.current;
    if (clock.id !== stepId) {
      clock.id = stepId;
      clock.elapsed = initialElapsed;
    }
    if (!running) return;
    clock.started = Date.now();
    return () => {
      clock.elapsed += Date.now() - clock.started;
      clock.started = 0;
    };
  }, [initialElapsed, running, stepId]);
  return () => reading.current.elapsed + (reading.current.started ? Date.now() - reading.current.started : 0);
}

function useFeedbackClock({ id, feedback, running, motion, onElapsed }: {
  id: string; feedback?: TrainingRun['feedback']; running: boolean; motion: boolean; onElapsed: () => void;
}) {
  const [value] = useState(() => new Animated.Value(1));
  const onElapsedRef = useRef(onElapsed);
  const clock = useRef({ id: '', remaining: 0, deadline: 0 });
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startAt = useRef<{ id: string; time: number } | null>(null);
  const correct = feedback?.correct;
  const duration = correct ? feedbackMs.correct : feedbackMs.wrong;
  const remaining = feedback?.remaining;
  const hasFeedback = !!feedback;
  useLayoutEffect(() => { onElapsedRef.current = onElapsed; });
  const start = (key: string, now: number) => { startAt.current = { id: key, time: now }; };
  useLayoutEffect(() => {
    if (!hasFeedback || remaining === undefined) return;
    const current = clock.current;
    if (current.id !== id) {
      current.id = id;
      current.remaining = remaining;
      if (startAt.current?.id === id) {
        current.remaining = Math.max(0, remaining - (Date.now() - startAt.current.time));
        startAt.current = null;
      }
    }
    if (!running) return;
    current.deadline = Date.now() + current.remaining;
    value.setValue(current.remaining / duration);
    const animation = motion ? Animated.timing(value, {
      toValue: 0, duration: current.remaining, easing: Easing.linear, useNativeDriver: nativeMotion, isInteraction: false,
    }) : null;
    animation?.start();
    timeout.current = setTimeout(() => {
      current.remaining = 0;
      current.deadline = 0;
      timeout.current = null;
      onElapsedRef.current();
    }, current.remaining);
    return () => {
      if (current.deadline) current.remaining = Math.max(0, current.deadline - Date.now());
      current.deadline = 0;
      if (timeout.current !== null) clearTimeout(timeout.current);
      timeout.current = null;
      animation?.stop();
    };
  }, [duration, hasFeedback, id, motion, remaining, running, value]);
  return { value, start, remaining: () => clock.current.deadline ? Math.max(0, clock.current.deadline - Date.now()) : clock.current.remaining };
}

function StudyReveal({ variant, motion, children }: {
  variant: 'question' | 'page' | 'chapter' | 'summary'; motion: boolean; children: React.ReactNode;
}) {
  const [value] = useState(() => new Animated.Value(motion ? 0 : 1));
  useLayoutEffect(() => {
    if (!motion) {
      value.setValue(1);
      return;
    }
    const duration = variant === 'chapter' ? 500 : variant === 'page' ? 450 : variant === 'summary' ? 650 : 300;
    const animation = Animated.timing(value, {
      toValue: 1, duration, easing: Easing.out(Easing.cubic), useNativeDriver: nativeMotion, isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [motion, value, variant]);
  const paper = variant === 'chapter' || variant === 'page';
  return (
    <Animated.View style={[s.canvas, motion && {
      opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.58, 1] }),
      transform: paper ? [
        { perspective: 1050 },
        { rotateY: value.interpolate({ inputRange: [0, 1], outputRange: [variant === 'chapter' ? '-20deg' : '-11deg', '0deg'] }) },
      ] : [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [variant === 'summary' ? 0 : 14, 0] }) }],
    }]}>{children}</Animated.View>
  );
}

function TrainingCountdown({ value, final }: { value: Animated.Value; final: boolean }) {
  const [width, setWidth] = useState(0);
  return <>
    <View style={s.countdown} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <Animated.View style={[s.countdownFill, {
        transform: [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }],
      }]} />
    </View>
    <Text style={s.countdownLabel}>{final ? 'Đang mở tổng kết' : 'Tự chuyển sang câu tiếp theo'}</Text>
  </>;
}

function autoText(lesson: BasicLesson, step: StudyStep | undefined, seed: number) {
  if (!step) return undefined;
  if (step.kind === 'learn') return lesson.vocabulary[step.word][0];
  return isQuiz(step) ? questionFor(lesson, step, seed).audio : undefined;
}

export function BasicTrainingScreen({ lesson, initial, memory, active, motion, chapter, review, settings, completed, total,
  onSave, onSettings, onBack, onBook, onComplete, onReview, onNext, saveIssue }: {
  lesson: BasicLesson; initial: TrainingRun; memory: CourseMemory; active: boolean; motion: boolean; chapter: boolean;
  review: boolean; settings: VoiceSettings; completed: number; total: number;
  onSave: (run: TrainingRun, memory: CourseMemory) => void; onSettings: (settings: VoiceSettings) => void;
  onBack: () => void; onBook: () => void; onComplete: () => Promise<void>;
  onReview: (words: number[]) => void; onNext?: () => void; saveIssue: React.ReactNode;
}) {
  const [run, setRun] = useState(initial);
  const latest = useRef(initial);
  const memoryRef = useRef(memory);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [textHint, setTextHint] = useState<string | null>(null);
  const [showWords, setShowWords] = useState(false);
  const [completeError, setCompleteError] = useState(false);
  const [completionAttempt, setCompletionAttempt] = useState(0);
  const [saved, setSaved] = useState(review);
  const foreground = useForeground();
  const available = active && foreground && !paused && !settingsOpen;
  const step = run.steps[run.index];
  const summary = step.kind === 'summary';
  const question = useMemo(() => isQuiz(step) ? questionFor(lesson, step, run.seed) : null, [lesson, run.seed, step]);
  const audible = available && !muted;
  const audio = useTrainingAudio();
  const applyAudio = audio.apply;
  const stopAudio = audio.stop;
  const measure = useActiveTime(step.id, available && !run.feedback && !summary, run.stepMs);

  useLayoutEffect(() => { memoryRef.current = memory; }, [memory]);
  const save = (next: TrainingRun, updated = memoryRef.current) => {
    latest.current = next;
    memoryRef.current = updated;
    setRun(next);
    onSave(next, updated);
  };

  const nextStep = (fromFeedback = false) => {
    const current = latest.current;
    if (current.index !== run.index || !!current.feedback !== fromFeedback || !available) return;
    const elapsed = fromFeedback ? (current.feedback?.correct ? feedbackMs.correct : feedbackMs.wrong) : measure();
    const next = advanceTraining(current, elapsed, Date.now());
    const nextPage = next.steps[next.index];
    let updated = memoryRef.current;
    if (nextPage.kind === 'learn' && !next.seen.includes(nextPage.word)) {
      next.seen = [...next.seen, nextPage.word];
      updated = exposeWord(updated, lesson.vocabulary[nextPage.word]);
    }
    const text = audible && settings.auto ? autoText(lesson, nextPage, next.seed) : undefined;
    if (text) applyAudio({ id: nextPage.id, text, settings });
    else stopAudio();
    save(next, updated);
  };

  const count = useFeedbackClock({
    id: step.id, feedback: run.feedback, running: available, motion, onElapsed: () => nextStep(true),
  });
  const freeze = () => {
    stopAudio();
    const current = latest.current;
    if (current.feedback) save({ ...current, feedback: { ...current.feedback, remaining: count.remaining() } });
    else if (!summary) save({ ...current, stepMs: measure() });
  };
  const back = () => { freeze(); onBack(); };
  useFocusModeWhile(active, back);

  const choose = (choice: number, tiles?: number[]) => {
    const current = latest.current;
    if (!available || !question || !isQuiz(step) || current.feedback || current.index !== run.index) return;
    const timestamp = Date.now();
    const correct = question.order && tiles
      ? matchesSentence(question.order.target, tiles.map(index => question.order!.tiles[index]), question.order.alternatives)
      : choice === question.answer;
    const elapsed = measure();
    count.start(step.id, timestamp);
    stopAudio();
    const updated = 'word' in step ? recordRecall(memoryRef.current, lesson.vocabulary[step.word], step.kind, correct, elapsed, timestamp)
      : memoryRef.current;
    if (!correct && question.hint && audible && settings.auto) {
      applyAudio({ id: step.id + '/feedback', text: question.hint[0], settings, once: true });
    }
    const snapshot = tiles ? { ...current, picked: tiles } : current;
    save(answerTraining(snapshot, step, choice, correct, elapsed, timestamp), updated);
  };
  const pickTile = (index: number) => {
    if (!available || !question?.order || latest.current.feedback || latest.current.picked.includes(index)) return;
    const picked = [...latest.current.picked, index];
    if (picked.length === question.order.tiles.length) choose(0, picked);
    else save({ ...latest.current, picked });
  };

  const learnLine = step.kind === 'learn' ? lesson.vocabulary[step.word] : undefined;
  const autoClip = learnLine?.[0] ?? question?.audio;
  const hasFeedback = !!run.feedback;
  useEffect(() => {
    if (!audible || summary || paused) stopAudio();
    else if (!hasFeedback && settings.auto && autoClip) applyAudio({ id: step.id, text: autoClip, settings });
  }, [applyAudio, audible, autoClip, hasFeedback, paused, settings, step.id, stopAudio, summary]);

  const nextClip = autoText(lesson, run.steps[run.index + 1], run.seed);
  useUpcomingAudio(nextClip, settings, audible && settings.auto);
  const manualPlay = () => {
    if (!available) return;
    const text = learnLine?.[0] ?? question?.audio ?? question?.hint?.[0];
    if (!text) return;
    if (muted) setMuted(false);
    const repeat = settings.auto && text === autoClip && !hasFeedback;
    applyAudio({ id: repeat ? step.id : step.id + '/manual', text, settings, once: repeat ? undefined : true }, true);
  };

  const onCompleteRef = useRef(onComplete);
  useLayoutEffect(() => { onCompleteRef.current = onComplete; });
  useEffect(() => {
    if (!summary || review) return;
    let alive = true;
    void onCompleteRef.current().then(() => { if (alive) setSaved(true); })
      .catch(() => { if (alive) setCompleteError(true); });
    return () => { alive = false; };
  }, [completionAttempt, review, summary]);

  const quizTotal = run.steps.filter(isQuiz).length;
  const quizNumber = run.steps.slice(0, run.index + 1).filter(isQuiz).length;
  const progressValue = summary ? quizTotal : run.right + run.wrong;
  const wordsToReview = run.missed.filter(index => memoryStatus(memory[wordKey(lesson.vocabulary[index])]) === 'Cần ôn tập');
  const voiceUi = { ...audio, motion, onReplay: manualPlay };
  const variant = summary ? 'summary' : question ? 'question' : chapter && step.kind === 'intro' ? 'chapter' : 'page';

  return (
    <View style={s.root}>
      <View style={s.top}>
        <View style={s.header}>
          <TrainingIconButton label="Về lộ trình Học cơ bản" onPress={back}><BackArrowIcon color={c.jade} size={21} /></TrainingIconButton>
          <View style={s.heading}>
            <Text style={s.headerCaption}>{review ? 'ÔN TẬP' : 'BÀI ' + lesson.id + ' · HỌC CƠ BẢN'}</Text>
            <Text style={s.headerTitle} numberOfLines={2}>{lesson.title}</Text>
          </View>
          <TrainingIconButton label="Cài đặt âm thanh" soft onPress={() => { freeze(); setSettingsOpen(true); }}>
            <GearIcon color={c.jade} size={21} />
          </TrainingIconButton>
          {!summary && <TrainingIconButton label={paused ? 'Tiếp tục bài học' : 'Tạm dừng bài học'} onPress={() => {
            if (!paused) freeze();
            setPaused(!paused);
          }}>
            {paused ? <PlayIcon size={19} color={c.jade} /> : <View style={s.pauseMark}><View style={s.pauseBar} /><View style={s.pauseBar} /></View>}
          </TrainingIconButton>}
        </View>
        <View style={s.progress}>
          <View style={s.progressMeta}>
            <Text style={s.progressLabel}>{summary ? 'Đã hoàn thành phiên học' : paused ? 'Đã tạm dừng' : 'Tiến độ bài học'}</Text>
            <Text style={s.progressCount}>{question ? 'Câu ' + quizNumber + '/' + quizTotal : summary ? '100%' : quizTotal + ' câu luyện tập'}</Text>
          </View>
          <CourseProgressBar label="Tiến độ bài học" value={progressValue} max={Math.max(1, quizTotal)} motion={motion} />
        </View>
      </View>

      <ScrollView key={step.id} testID="basic-training-page" style={s.scroll} contentContainerStyle={s.scrollContent}>
        {paused ? (
          <View style={s.canvas}>
            <Text accessibilityRole="header" style={s.title}>Đã tạm dừng</Text>
            <Text style={s.body}>Vị trí học của bạn đã được giữ lại.</Text>
            <CourseButton label="Tiếp tục bài học" primary onPress={() => setPaused(false)} />
            <CourseButton label="Đọc giáo trình" onPress={() => { freeze(); onBook(); }} />
          </View>
        ) : <StudyReveal key={step.id} motion={motion} variant={variant}>
          {step.kind === 'intro' && <TrainingIntro lesson={lesson} run={run} review={review} />}
          {step.kind === 'learn' && learnLine && <LearnWord line={learnLine} position={step.word + 1}
            total={lesson.vocabulary.length} group={step.group} audio={voiceUi} />}
          {question?.order && <TrainingOrder question={{ ...question, order: question.order }} feedback={run.feedback} picked={run.picked}
            onPick={pickTile} onUndo={() => { if (!latest.current.feedback) save({ ...latest.current, picked: latest.current.picked.slice(0, -1) }); }} />}
          {question && !question.order && <TrainingQuestion question={question} feedback={run.feedback} audio={voiceUi}
            listenText={textHint === step.id} pausedAudio={!settings.auto || muted} review={review || ('retry' in step && !!step.retry)}
            onAnswer={choose} onTextHint={() => setTextHint(step.id)} />}
          {summary && <TrainingSummary lesson={lesson} run={run} memory={memory} completed={completed} total={total} showWords={showWords} />}
        </StudyReveal>}
      </ScrollView>

      {!paused && (step.kind === 'learn' || step.kind === 'intro' || summary || hasFeedback || saveIssue) && (
        <View style={s.footer}><View style={s.footerInner}>
          {saveIssue}
          {hasFeedback && <TrainingCountdown value={count.value} final={run.steps[run.index + 1]?.kind === 'summary'} />}
          {step.kind === 'intro' && <View style={s.footerButtons}>
            <CourseButton label="Đọc giáo trình" style={s.flexible} onPress={() => { freeze(); onBook(); }} />
            <CourseButton label={review ? 'Bắt đầu ôn' : 'Bắt đầu bài'} primary arrow="forward" style={s.flexible} onPress={() => nextStep()} />
          </View>}
          {step.kind === 'learn' && <CourseButton label={run.steps[run.index + 1]?.kind === 'learn' ? 'Từ tiếp theo' : 'Luyện ghi nhớ'}
            primary arrow="forward" onPress={() => nextStep()} />}
          {summary && (
            <>
              {completeError ? <CourseButton label="Thử lưu kết quả lại" onPress={() => { setCompleteError(false); setCompletionAttempt(value => value + 1); }} />
                : !saved ? <Text style={s.countdownLabel}>Đang lưu kết quả…</Text> : null}
              <View style={s.footerButtons}>
                <CourseButton label={wordsToReview.length ? 'Ôn từ chưa nhớ' : showWords ? 'Ẩn danh sách từ' : 'Xem từ đã học'}
                  style={s.flexible} onPress={() => wordsToReview.length ? onReview(wordsToReview) : setShowWords(!showWords)} />
                <CourseButton label={onNext ? 'Bài tiếp theo' : 'Về lộ trình'} style={s.flexible} primary arrow="forward"
                  disabled={!saved} onPress={onNext ?? back} />
              </View>
              {!!wordsToReview.length && <CourseButton label={showWords ? 'Ẩn danh sách từ' : 'Xem từ đã học'} onPress={() => setShowWords(!showWords)} />}
            </>
          )}
        </View></View>
      )}

      {settingsOpen && <TrainingSettings settings={settings} muted={muted} onSettings={onSettings}
        onMute={() => setMuted(value => !value)} onClose={() => setSettingsOpen(false)} />}
    </View>
  );
}

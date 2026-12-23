import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { CheckCircleIcon, ChevronRightIcon } from '../../components/Icons';
import { BASIC_COURSE_TITLE, BASIC_LESSONS, type BasicLesson } from '../../data/basicCourse';
import { useFocusModeWhile } from '../../navigation/FocusModeContext';
import { Zen } from '../../theme';
import type { UserProfile } from '../../types';
import { buildBook, type BookBookmark, type CourseAnswers } from './basicCourseBook';
import { loadCourseProgress, markBasicLessonComplete, saveBookBookmark, saveTrainingProgress, type CourseProgress } from './basicCourseStorage';
import { BasicBookReader } from './BasicBookReader';
import { BasicTrainingScreen } from './BasicTrainingScreen';
import { isQuiz, memoryStatus, startTraining, wordKey, type CourseMemory, type TrainingRun } from './basicTraining';
import { type TrainingProgress } from './basicTrainingProgress';
import { CourseBack, CourseButton, CourseProgressBar, courseLandscape, useCourseMotion } from './BasicCourseUi';
import { styles } from './basicCourseStyles';

const chapters = [
  { title: 'Những cuộc gặp đầu tiên', lessons: BASIC_LESSONS.slice(0, 3) },
  { title: 'Giao tiếp hằng ngày', lessons: BASIC_LESSONS.slice(3, 6) },
  { title: 'Mở rộng hội thoại', lessons: BASIC_LESSONS.slice(6) },
];

function Roadmap({ progress, failed, resume, wide, motion, onRetry, onOpen, onBook, onDue, saveIssue }: {
  progress: CourseProgress | null; failed: boolean; resume?: BasicLesson; wide: boolean; motion: boolean;
  onRetry: () => void; onOpen: (lesson: BasicLesson) => void; onBook: (lesson: BasicLesson) => void;
  onDue?: () => void; saveIssue: React.ReactNode;
}) {
  const total = BASIC_LESSONS.length;
  const count = progress?.completed.length ?? 0;
  const bookmark = resume && progress?.bookmarks[resume.id];
  const training = resume && progress?.training.lessons[resume.id];
  const nextQuestion = training?.steps[training.index];
  const questionNumber = training?.steps.slice(0, training.index + 1).filter(isQuiz).length;
  const pageNumber = bookmark && resume ? buildBook(resume).findIndex(page => page.id === bookmark.pageId) + 1 : 0;
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.roadmapContent} showsVerticalScrollIndicator={wide}>
      <View style={[styles.cover, wide && styles.coverWide]}>
        <View style={[styles.coverCopy, wide && styles.coverCopyWide]}>
          <Text style={styles.coverEyebrow}>Giáo trình nhập môn</Text>
          <Text accessibilityRole="header" style={[styles.coverTitle, wide && styles.coverTitleWide]}>Tiếng Trung cho người mới</Text>
          <Text style={styles.coverLead}>Làm quen với chữ Hán, luyện phát âm và trò chuyện theo chủ đề gần gũi.</Text>
          <Text style={styles.coverMeta}>{chapters.filter(chapter => chapter.lessons.length).length} chương · {total} bài học</Text>
        </View>
        <View style={wide ? styles.coverArtWide : undefined}>
          <Image source={courseLandscape} accessible={false} resizeMode="cover" style={[styles.coverImage, wide && styles.coverImageWide]} />
        </View>
      </View>
      <View style={[styles.roadmapLayout, wide && styles.roadmapColumns]}>
        <View style={[styles.roadmapAside, wide && styles.asideWide]}>
          <Text accessibilityRole="header" style={styles.progressCardTitle}>Tiến độ của bạn</Text>
          {saveIssue}
          {failed ? (
            <>
              <Text aria-live="polite" style={styles.errorText}>Chưa đọc được tiến độ đã lưu.</Text>
              <CourseButton label="Thử lại" primary onPress={onRetry} />
            </>
          ) : !progress ? (
            <View style={styles.loading}>
              <ActivityIndicator color={Zen.primary} />
              <Text style={styles.muted}>Đang mở tiến độ…</Text>
            </View>
          ) : !total ? <Text style={styles.muted}>Khóa học chưa có bài học.</Text> : (
            <>
              <View style={styles.progressMeta}>
                <Text style={styles.progressCount}>Đã hoàn thành {count}/{total} bài</Text>
                <Text style={styles.progressPercent}>{Math.round(count * 100 / total)}%</Text>
              </View>
              <CourseProgressBar label="Tiến độ khóa học" value={count} max={total} motion={motion} />
              {resume ? (
                <>
                  <Text style={styles.continueTitle}>Bài {resume.id} · {resume.title}</Text>
                  <CourseButton primary arrow="forward" onPress={() => onOpen(resume)}
                    label={training && training.index > 0 ? (nextQuestion && isQuiz(nextQuestion)
                      ? `Tiếp tục học · Câu ${questionNumber}` : 'Tiếp tục học') : count ? 'Học bài tiếp theo' : 'Bắt đầu học'} />
                  {!!bookmark && <CourseButton label={`Đọc giáo trình · Trang ${pageNumber}`} onPress={() => onBook(resume)} />}
                </>
              ) : (
                <>
                  <Text style={styles.continueTitle}>Bạn đã hoàn thành khóa học!</Text>
                  <Text style={styles.muted}>Chọn một bài trong lộ trình để ôn lại.</Text>
                </>
              )}
              {onDue && <CourseButton label="Ôn từ cần nhớ" onPress={onDue} />}
            </>
          )}
        </View>
        {!!progress && total > 0 && (
          <View style={styles.roadmap}>
            <Text accessibilityRole="header" style={styles.roadmapTitle}>Lộ trình học</Text>
            {chapters.map((chapter, chapterIndex) => !!chapter.lessons.length && (
              <View key={chapter.title} style={styles.chapter}>
                <View style={styles.chapterHeading}>
                  <Text style={styles.chapterNumber}>Chương {chapterIndex + 1}</Text>
                  <Text accessibilityRole="header" style={styles.chapterTitle}>{chapter.title}</Text>
                </View>
                <View style={styles.chapterRows}>
                  {chapter.lessons.map((lesson, index) => {
                    const done = progress.completed.includes(lesson.id);
                    const current = lesson.id === resume?.id;
                    const started = progress.bookmarks[lesson.id] || progress.training.lessons[lesson.id]?.index > 0;
                    const state = done ? 'Đã hoàn thành · Ôn tập' : started ? 'Đang học' : current ? 'Bài tiếp theo' : 'Chưa học';
                    return (
                      <Pressable key={lesson.id} accessibilityRole="button"
                        accessibilityLabel={`Bài ${lesson.id}: ${lesson.title} · ${state}`}
                        aria-current={current ? 'step' : undefined} onPress={() => onOpen(lesson)}
                        style={({ pressed }) => [styles.row, index > 0 && styles.rowDivider, current && styles.rowCurrent, pressed && styles.pressed]}>
                        <View style={[styles.lessonNo, current && styles.lessonNoCurrent, done && styles.lessonNoDone]}>
                          {done ? <CheckCircleIcon color={Zen.primary} size={21} /> : (
                            <Text style={[styles.rowNumber, current && styles.rowNumberCurrent]}>{String(lesson.id).padStart(2, '0')}</Text>
                          )}
                        </View>
                        <View style={styles.rowCopy}>
                          <Text style={styles.rowTitle}>{lesson.title}</Text>
                          <Text style={[styles.rowSubtitle, current && styles.rowCurrentSubtitle]}>{state}</Text>
                        </View>
                        <ChevronRightIcon color={current ? Zen.primary : Zen.inkSubtle} size={18} />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

export function BasicCourseScreen({ user, isActive, onBack }: {
  user: UserProfile; isActive: boolean; onBack: () => void;
}) {
  const { width } = useWindowDimensions();
  const motion = useCourseMotion() && isActive;
  const [progress, setProgress] = useState<CourseProgress | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [session, setSession] = useState<{
    lesson: BasicLesson; bookmark?: BookBookmark; chapter: boolean; serial: number;
    mode: 'book' | 'training' | 'review'; run?: TrainingRun;
  } | null>(null);
  const [failedWrites, setFailedWrites] = useState<Record<number, BookBookmark>>({});
  const [trainingFailed, setTrainingFailed] = useState(false);
  const trainingRef = useRef<TrainingProgress | null>(null);
  const pending = useRef<Record<number, BookBookmark>>({});
  const latestTouch = useRef(0);
  const back = () => session ? setSession(null) : onBack();
  useFocusModeWhile(isActive, back);

  useEffect(() => {
    let current = true;
    void loadCourseProgress(user.id).then(result => {
      if (current) {
        trainingRef.current = result.training;
        setProgress(result);
      }
    }).catch(() => { if (current) setReadFailed(true); });
    return () => { current = false; };
  }, [reload, user.id]);

  const persist = (lessonId: number, checkpoint: BookBookmark) => {
    pending.current[lessonId] = checkpoint;
    void saveBookBookmark(user.id, lessonId, checkpoint).then(() => {
      if (pending.current[lessonId] !== checkpoint) return;
      setFailedWrites(old => {
        if (!old[lessonId]) return old;
        const next = { ...old };
        delete next[lessonId];
        return next;
      });
    }).catch(() => {
      if (pending.current[lessonId] === checkpoint) setFailedWrites(old => ({ ...old, [lessonId]: checkpoint }));
    });
  };

  const remember = (lessonId: number, pageId: string, answers: CourseAnswers) => {
    if (!progress || progress.completed.includes(lessonId)) return;
    latestTouch.current = Math.max(Date.now(), latestTouch.current + 1);
    const checkpoint: BookBookmark = { pageId, answers, touched: latestTouch.current };
    setProgress(old => old && { ...old, bookmarks: { ...old.bookmarks, [lessonId]: checkpoint } });
    persist(lessonId, checkpoint);
  };

  const openBook = (lesson: BasicLesson, chapter = false, review = false) => {
    const bookmark = !review ? progress?.bookmarks[lesson.id] : undefined;
    remember(lesson.id, bookmark?.pageId ?? 'intro', bookmark?.answers ?? {});
    setSession(previous => ({ lesson, bookmark, chapter, serial: (previous?.serial ?? 0) + 1, mode: 'book' }));
  };

  const writeTraining = (training: TrainingProgress) => {
    trainingRef.current = training;
    setProgress(old => old && { ...old, training });
    void saveTrainingProgress(user.id, training).then(() => {
      if (trainingRef.current === training) setTrainingFailed(false);
    }).catch(() => { if (trainingRef.current === training) setTrainingFailed(true); });
  };

  const saveRun = (lessonId: number, mode: 'training' | 'review', run: TrainingRun, memory: CourseMemory) => {
    const previous = trainingRef.current;
    if (!previous) return;
    const key = mode === 'review' ? 'reviews' : 'lessons';
    writeTraining({ ...previous, [key]: { ...previous[key], [lessonId]: run }, memory });
  };

  const dueWords = (lesson: BasicLesson, memory: CourseMemory) => lesson.vocabulary
    .map((line, index) => ({ index, entry: memory[wordKey(line)] }))
    .filter(({ entry }) => memoryStatus(entry) === 'Cần ôn tập')
    .sort((a, b) => Number(b.entry.streak === 0) - Number(a.entry.streak === 0) || a.entry.due - b.entry.due)
    .map(({ index }) => index);

  const openTraining = (lesson: BasicLesson, chapter = false, reviewWords?: number[]) => {
    const training = trainingRef.current;
    if (!training) return;
    const review = !!reviewWords || !!progress?.completed.includes(lesson.id);
    const existing = review ? training.reviews[lesson.id] : training.lessons[lesson.id];
    const due = dueWords(lesson, training.memory);
    const leastPracticed = () => lesson.vocabulary.map((line, index) => ({
      index, appearances: training.memory[wordKey(line)]?.seen ?? 0,
    })).sort((a, b) => a.appearances - b.appearances).map(({ index }) => index);
    const targets = review ? (reviewWords?.length ? reviewWords : due.length ? due : leastPracticed()) : undefined;
    const run = !reviewWords && existing && (existing.index < existing.steps.length - 1 || !review)
      ? existing : startTraining(lesson, Date.now(), training.memory, targets);
    const mode = review ? 'review' : 'training';
    saveRun(lesson.id, mode, run, training.memory);
    setSession(previous => ({ lesson, chapter, serial: (previous?.serial ?? 0) + 1, mode, run }));
  };

  const complete = async (lessonId: number) => {
    if (progress?.completed.includes(lessonId)) return;
    await markBasicLessonComplete(user.id, lessonId);
    delete pending.current[lessonId];
    setFailedWrites(old => {
      const next = { ...old };
      delete next[lessonId];
      return next;
    });
    setProgress(old => {
      if (!old || old.completed.includes(lessonId)) return old;
      const bookmarks = { ...old.bookmarks };
      delete bookmarks[lessonId];
      return { ...old, bookmarks, completed: [...old.completed, lessonId] };
    });
  };

  const resume = progress && BASIC_LESSONS
    .filter(lesson => !progress.completed.includes(lesson.id))
    .reduce<BasicLesson | undefined>((latest, lesson) =>
      !latest || Math.max(progress.bookmarks[lesson.id]?.touched ?? 0, progress.training.lessons[lesson.id]?.touched ?? 0) >
        Math.max(progress.bookmarks[latest.id]?.touched ?? 0, progress.training.lessons[latest.id]?.touched ?? 0)
        ? lesson : latest, undefined);
  const dueLesson = progress && BASIC_LESSONS.find(lesson => dueWords(lesson, progress.training.memory).length > 0);
  const nextLesson = session && session.mode !== 'review' && BASIC_LESSONS[BASIC_LESSONS.indexOf(session.lesson) + 1];
  const failedId = session?.lesson.id ?? Number(Object.keys(failedWrites)[0]);
  const failedWrite = failedWrites[failedId];
  const bookSaveIssue = failedWrite && (
    <View style={styles.saveIssue}>
      <Text aria-live="polite" style={[styles.errorText, styles.rowCopy]}>Chưa lưu được vị trí đọc.</Text>
      <CourseButton label="Lưu lại" onPress={() => persist(failedId, failedWrite)} />
    </View>
  );
  const trainingIssue = trainingFailed && (
    <View style={styles.saveIssue}>
      <Text aria-live="polite" style={[styles.errorText, styles.rowCopy]}>Chưa lưu được phiên học.</Text>
      <CourseButton label="Lưu lại" onPress={() => { if (trainingRef.current) writeTraining(trainingRef.current); }} />
    </View>
  );

  return (
    <View style={styles.screen}>
      {session?.mode === 'book' ? (
        <BasicBookReader key={session.serial} lesson={session.lesson} bookmark={session.bookmark}
          active={isActive} wide={width >= 900} motion={motion} chapter={session.chapter}
          autoPronounce={progress?.training.settings.auto ?? true}
          onBack={back} onCheckpoint={(pageId, answers) => remember(session.lesson.id, pageId, answers)}
          onComplete={() => complete(session.lesson.id)} onReview={() => openBook(session.lesson, false, true)}
          onNextLesson={nextLesson ? () => openTraining(nextLesson, true) : undefined} saveIssue={bookSaveIssue} />
      ) : session?.run && progress ? (
        <BasicTrainingScreen key={session.serial} lesson={session.lesson} initial={session.run} memory={progress.training.memory}
          active={isActive} motion={motion} chapter={session.chapter} review={session.mode === 'review'}
          settings={progress.training.settings} completed={progress.completed.length} total={BASIC_LESSONS.length}
          onSave={(run, memory) => saveRun(session.lesson.id, session.mode === 'review' ? 'review' : 'training', run, memory)}
          onSettings={settings => { if (trainingRef.current) writeTraining({ ...trainingRef.current, settings }); }}
          onBack={back} onBook={() => openBook(session.lesson)} onComplete={() => complete(session.lesson.id)}
          onReview={words => openTraining(session.lesson, false, words)}
          onNext={nextLesson ? () => openTraining(nextLesson, true) : undefined} saveIssue={trainingIssue} />
      ) : (
        <>
          <View style={styles.top}>
            <View style={styles.topInner}>
              <CourseBack label="Về danh sách khóa học" onPress={onBack} />
              <Text style={styles.topTitle}>{BASIC_COURSE_TITLE}</Text>
            </View>
          </View>
          <Roadmap progress={progress} failed={readFailed} resume={resume ?? undefined} wide={width >= 780} motion={motion}
            onOpen={openTraining} onBook={openBook}
            onDue={dueLesson && progress ? () => openTraining(dueLesson, false, dueWords(dueLesson, progress.training.memory)) : undefined}
            saveIssue={<>{bookSaveIssue}{trainingIssue}</>} onRetry={() => { setReadFailed(false); setReload(value => value + 1); }} />
        </>
      )}
    </View>
  );
}

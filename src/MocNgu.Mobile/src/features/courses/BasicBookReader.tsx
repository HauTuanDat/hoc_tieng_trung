import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { CheckCircleIcon } from '../../components/Icons';
import type { BasicLesson } from '../../data/basicCourse';
import { speakChinese, stopSpeech } from '../../utils/speech';
import { Zen } from '../../theme';
import { bookSections, buildBook, pageSection, type BookBookmark, type BookPage, type CourseAnswers } from './basicCourseBook';
import { CourseBack, CourseButton, CourseProgressBar, CourseReveal } from './BasicCourseUi';
import { BookPageContent } from './BasicBookPage';
import { BookSurface, useBookTurn } from './BasicBookTurn';
import { styles } from './basicCourseStyles';

function BookOutline({ pages, index }: { pages: BookPage[]; index: number }) {
  const sections = pages.map(pageSection);
  const activeSection = sections[index];
  return (
    <ScrollView style={styles.readerAside}>
      <View style={styles.outline}>
        <Text accessibilityRole="header" style={styles.outlineHeading}>Trong bài này</Text>
        <View style={styles.outlineList}>
          {[...new Set(sections)].map(section => {
            const active = section === activeSection;
            const passed = sections.lastIndexOf(section) < index;
            return (
              <View key={section} style={[styles.outlineRow, active && styles.outlineRowActive]} aria-current={active ? 'step' : undefined}>
                {passed ? <CheckCircleIcon size={13} color={Zen.primary} /> : <View style={[styles.outlineDot, active && styles.outlineDotActive]} />}
                <Text style={[styles.outlineText, active && styles.outlineTextActive]}>{bookSections[section]}</Text>
              </View>
            );
          })}
        </View>
        {Platform.OS === 'web' && <Text style={styles.outlineTip}>← → để lật trang</Text>}
      </View>
    </ScrollView>
  );
}

export function BasicBookReader({ lesson, bookmark, active, motion, chapter, wide, onBack, onCheckpoint, onComplete, onReview, onNextLesson, saveIssue }: {
  lesson: BasicLesson; bookmark?: BookBookmark; active: boolean; motion: boolean; chapter: boolean; wide: boolean;
  onBack: () => void; onCheckpoint: (pageId: string, answers: CourseAnswers) => void;
  onComplete: () => Promise<void>; onReview: () => void; onNextLesson?: () => void;
  saveIssue: React.ReactNode;
}) {
  const pages = useMemo(() => buildBook(lesson), [lesson]);
  const [index, setIndex] = useState(() => Math.max(0, pages.findIndex(page => page.id === bookmark?.pageId)));
  const [answers, setAnswers] = useState<CourseAnswers>(() => bookmark?.answers ?? {});
  const latestAnswers = useRef(answers);
  const [playing, setPlaying] = useState<number | null>(null);
  const audioOwner = useRef(false);
  const [saving, setSaving] = useState(false);
  const [completeError, setCompleteError] = useState(false);
  const mounted = useRef(true);
  const page = pages[index];
  const summary = page.kind === 'summary';
  const allCorrect = lesson.questions.every((question, i) => answers[i] === question.answer);

  const stopAudio = () => {
    if (!audioOwner.current) return;
    audioOwner.current = false;
    stopSpeech();
    setPlaying(null);
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (audioOwner.current) {
        audioOwner.current = false;
        stopSpeech();
      }
    };
  }, []);
  useEffect(() => {
    if (!active && audioOwner.current) {
      audioOwner.current = false;
      stopSpeech();
      setPlaying(null);
    }
  }, [active]);

  const canTurn = (to: number) => {
    if (summary || to < 0 || to >= pages.length) return false;
    if (to < index) return true;
    if (page.kind === 'question' && answers[page.index] !== lesson.questions[page.index].answer) return false;
    return pages[to].kind !== 'summary' || allCorrect;
  };
  const closeLesson = async () => {
    stopAudio();
    setSaving(true);
    setCompleteError(false);
    try {
      await onComplete();
      return true;
    } catch {
      if (mounted.current) setCompleteError(true);
      return false;
    } finally {
      if (mounted.current) setSaving(false);
    }
  };
  const book = useBookTurn({
    page: index, motion, active, canTurn,
    onLeave: stopAudio,
    beforeTurn: to => pages[to].kind === 'summary' ? closeLesson() : true,
    onCommit: to => {
      setIndex(to);
      setCompleteError(false);
      if (pages[to].kind !== 'summary') onCheckpoint(pages[to].id, latestAnswers.current);
    },
  });

  const keyHandler = useRef<(direction: -1 | 1) => void>(() => {});
  useEffect(() => { keyHandler.current = book.move; }, [book.move]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !active) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]'))) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      keyHandler.current(event.key === 'ArrowLeft' ? -1 : 1);
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [active]);

  const play = (row: number, text: string) => {
    if (book.busy()) return;
    if (playing === row) {
      stopAudio();
      return;
    }
    speakChinese(text, false, undefined, undefined, nowPlaying => {
      if (!mounted.current) return;
      setPlaying(nowPlaying ? row : null);
      audioOwner.current = nowPlaying;
    });
    // Own the request while media is loading too, so a late fallback cannot play on the next page.
    audioOwner.current = true;
  };

  const answer = (question: number, choice: number) => {
    if (book.busy() || latestAnswers.current[question] === lesson.questions[question].answer) return;
    const next = { ...latestAnswers.current, [question]: choice };
    latestAnswers.current = next;
    setAnswers(next);
    onCheckpoint(page.id, next);
  };

  const finishing = pages[index + 1]?.kind === 'summary';
  const forwardLabel = saving ? 'Đang lưu…' : finishing ? 'Hoàn thành bài' : page.kind === 'intro' ? 'Bắt đầu bài' : 'Tiếp tục';
  return (
    <>
      <View style={styles.top}>
        <View style={styles.topInner}>
          <CourseBack label="Về lộ trình Học cơ bản" onPress={() => { stopAudio(); onBack(); }} />
          <Text numberOfLines={2} style={styles.topTitle}>Bài {lesson.id} · {lesson.title}</Text>
          <Text accessibilityLiveRegion="polite" aria-live="polite" style={styles.topMeta}>
            {summary ? '100% · ' : ''}{index + 1}/{pages.length} trang
          </Text>
        </View>
        <View style={styles.topProgress}>
          <CourseProgressBar label="Tiến độ bài học" value={index + 1} max={pages.length} motion={motion} />
        </View>
      </View>
      <View style={[styles.readerFrame, wide && styles.readerFrameWide]}>
        {wide && <BookOutline pages={pages} index={index} />}
        <View style={styles.readerMain}>
          <CourseReveal style={styles.readerReveal} motion={motion} chapter={chapter}>
            <BookSurface book={book} page={index} wide={wide}
              preview={index + 1 < pages.length ? index + 1 : undefined}
              render={(position, interactive) => (
                <BookPageContent page={pages[position]} lesson={lesson} answers={answers} interactive={interactive}
                  motion={motion} wide={wide} playing={interactive ? playing : null} onPlay={play} onAnswer={answer} />
              )} />
          </CourseReveal>
          <View style={styles.footer}>
            {saveIssue}
            {completeError && <Text aria-live="polite" style={styles.errorText}>Chưa lưu được bài. Hãy thử hoàn thành lại.</Text>}
            <View style={styles.footerButtons}>
              {summary ? (
                <>
                  <CourseButton label="Ôn tập" style={styles.footerSecondary} onPress={onReview} />
                  <CourseButton label={onNextLesson ? 'Bài tiếp theo' : 'Về lộ trình'} style={styles.footerPrimary}
                    primary arrow="forward" onPress={onNextLesson ?? onBack} />
                </>
              ) : (
                <>
                  <CourseButton label="Trang trước" arrow="back" style={styles.footerSecondary} disabled={index === 0 || saving} onPress={() => book.move(-1)} />
                  <CourseButton label={forwardLabel} primary arrow="forward" style={styles.footerPrimary}
                    disabled={saving || !canTurn(index + 1)} onPress={() => book.move(1)} />
                </>
              )}
            </View>
          </View>
        </View>
      </View>
    </>
  );
}

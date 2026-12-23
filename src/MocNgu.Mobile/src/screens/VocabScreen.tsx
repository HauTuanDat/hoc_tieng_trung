import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  LessonResponse,
  UserProfile,
  VocabWord,
} from '../types';
import {
  fetchLesson,
  peekCachedLesson,
  toggleWordLearned,
} from '../services/api';
import { useFocusModeWhile } from '../navigation/FocusModeContext';
import { useSuccessToast } from '../components/feedback/AppStateViews';
import { Zen, ZenRadius } from '../theme';
import { VocabFlashcardStudyView } from '../features/vocab/VocabFlashcardStudyView';
import { CourseCatalogView } from '../features/courses/CourseCatalogView';
import { BasicCourseScreen } from '../features/courses/BasicCourseScreen';
import { DictionaryView } from '../features/dictionary/DictionaryView';
import { cleanHanziWord, DictionaryItem } from '../features/dictionary/dictionaryEngine';
import {
  buildSpecialtyLesson,
  getCourseMeta,
  loadSpecialtyLearned,
  saveSpecialtyLearned,
} from '../features/courses/courseCatalog';

interface Props {
  user: UserProfile;
  isActive?: boolean;
  level: number;
  page: number;
  initialViewMode?: 'roadmap' | 'study';
  /** Navigation intent from Home search or notebook shortcuts (nonce re-triggers). */
  roadmapIntent?: {
    mode: 'roadmap' | 'search' | 'notebook' | 'study';
    nonce: number;
  };
  onOpenProfile: () => void;
  /** Fired whenever the learner actually opens a lesson's flashcards. */
  onLessonStarted?: (level: number, page: number) => void;
  onChangeLevel: (lv: number) => void;
  onChangePage: (p: number) => void;
  onBackHome?: () => void;
  onPracticeSpeaking: (word: VocabWord) => void;
  onPracticeWriting: (word: VocabWord) => void;
  onAskAi?: (word: VocabWord, autoPrompt?: string) => void;
  onStartRoleplay?: (scenarioId: string) => void;
}

export function VocabScreen({
  user,
  isActive = true,
  level,
  page,
  initialViewMode = 'roadmap',
  roadmapIntent,
  onOpenProfile,
  onLessonStarted,
  onChangeLevel,
  onChangePage,
  onBackHome,
  onPracticeSpeaking,
  onPracticeWriting,
  onAskAi,
  onStartRoleplay,
}: Props) {
  const [viewMode, setViewMode] = useState<'roadmap' | 'study' | 'basic'>(
    initialViewMode
  );
  const [lesson, setLesson] = useState<LessonResponse | null>(() =>
    peekCachedLesson(level, page)
  );
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [focus, setFocus] = useState<{ level: number; page: number; hanzi: string; id: number } | null>(null);
  const [loadedKey, setLoadedKey] = useState(() => peekCachedLesson(level, page) ? level + ':' + page : '');
  const loadingLesson = loadedKey !== level + ':' + page;
  const [lessonError, setLessonError] = useState<string | null>(null);

  // Quick Dictionary Search & Learned Notebook (Sổ tay từ vựng HSK 1–6)
  const [notebookOnly, setNotebookOnly] = useState(false);
  // "Khóa học" grid vs. search/notebook list, and local specialty courses
  const [searchMode, setSearchMode] = useState(false);
  const [specialty, setSpecialty] = useState<{ courseId: number; page: number } | null>(
    null
  );
  const [specialtyLearned, setSpecialtyLearned] = useState<Set<number>>(
    () => new Set()
  );

  const specialtySnapshot = useRef(specialtyLearned);
  const specialtySave = useRef(Promise.resolve());
  useEffect(() => {
    let alive = true;
    loadSpecialtyLearned(user).then((set) => {
      if (!alive) return;
      specialtySnapshot.current = set;
      setSpecialtyLearned(set);
    });
    return () => {
      alive = false;
    };
  }, [user]);

  const specialtyLesson = useMemo(
    () =>
      specialty
        ? buildSpecialtyLesson(specialty.courseId, specialty.page, specialtyLearned)
        : null,
    [specialty, specialtyLearned]
  );

  // Auto-hide bottom bar in Flashcard Study mode & support Android Back -> Roadmap
  useFocusModeWhile(Boolean(isActive && viewMode === 'study'), () =>
    setViewMode('roadmap')
  );

  const { showToast, toastElement } = useSuccessToast({
    bottomOffset: viewMode === 'study' ? 84 : 20,
  });

  const [initialMode, setInitialMode] = useState(initialViewMode);
  if (initialMode !== initialViewMode) {
    setInitialMode(initialViewMode);
    setViewMode(initialViewMode);
  }

  // Apply navigation intents (Home search, Học tập, Sổ tay)
  const [searchFocusKey, setSearchFocusKey] = useState(0);
  const [openedDictFromHome, setOpenedDictFromHome] = useState(false);
  const [handledIntent, setHandledIntent] = useState(0);
  if (roadmapIntent?.nonce && roadmapIntent.nonce !== handledIntent) {
    setHandledIntent(roadmapIntent.nonce);
    const intent = roadmapIntent.mode;
    if (intent === 'study') setSpecialty(null);
    setViewMode(intent === 'study' ? 'study' : 'roadmap');
    setOpenedDictFromHome(intent === 'notebook' || intent === 'search');
    setSearchMode(intent === 'search');
    setNotebookOnly(intent === 'notebook');
    if (intent === 'search') setSearchFocusKey(k => k + 1);
  }

  const lessonStartedCbRef = useRef(onLessonStarted);
  React.useLayoutEffect(() => { lessonStartedCbRef.current = onLessonStarted; });
  useEffect(() => {
    if (isActive && viewMode === 'study' && !specialty) {
      lessonStartedCbRef.current?.(level, page);
    }
  }, [isActive, viewMode, level, page, specialty]);

  const [reload, setReload] = useState(0);
  const onResolvedPage = React.useEffectEvent((nextPage: number) => {
    if (isActive && viewMode === 'study' && !specialty) onChangePage(nextPage);
  });
  useEffect(() => {
    let active = true;
    const key = level + ':' + page;
    fetchLesson(user, level, page, reload > 0).then(res => {
      if (!active) return;
      setLessonError(null);
      setLesson(res);
      if (res.page !== page) onResolvedPage(res.page);
      const target = focus?.level === level && focus.page === page ? focus : null;
      let idx = target
        ? res.words.findIndex(word => word.id === target.id && cleanHanziWord(word.hanzi) === target.hanzi)
        : res.words.findIndex(word => !word.learned);
      if (target && idx < 0) {
        idx = res.words.findIndex(word => cleanHanziWord(word.hanzi) === target.hanzi);
        if (idx < 0) {
          setLesson(null);
          setLessonError('Không tìm thấy ' + target.hanzi + ' trong bài này. Hãy tải lại bài học.');
          return;
        }
      }
      setSelectedIdx(Math.max(0, idx));
    }).catch(() => {
      if (!active) return;
      setLesson(peekCachedLesson(level, page));
      setLessonError('Không thể mở bài học lúc này. Kiểm tra kết nối mạng rồi thử lại nhé.');
    }).finally(() => { if (active) setLoadedKey(key); });
    return () => { active = false; };
  }, [user, level, page, focus, reload]);

  const handleToggleLearned = async (word: VocabWord, forceValue?: boolean) => {
    if (!lesson) return;
    const prevLearned = word.learned;
    const nextState = forceValue !== undefined ? forceValue : !prevLearned;
    if (nextState === prevLearned) return;

    setLesson(prev => {
      if (!prev || prev.page !== lesson.page || prev.level !== lesson.level) return prev;
      const target = prev.words.find(w => w.id === word.id);
      if (!target || target.learned === nextState) return prev;
      return {
        ...prev,
        learnedInLevel: Math.max(0, (prev.learnedInLevel ?? prev.words.filter(w => w.learned).length) + (nextState ? 1 : -1)),
        words: prev.words.map(w => w.id === word.id ? { ...w, learned: nextState } : w),
      };
    });

    try {
      await toggleWordLearned(user, word.id, level, nextState, word.hanzi);
    } catch {
      showToast('Chưa đồng bộ được trạng thái từ vựng', 'error');
    }
  };

  const handleToggleSpecialtyLearned = async (
    word: VocabWord,
    forceValue?: boolean
  ) => {
    const nextState = forceValue !== undefined ? forceValue : !word.learned;
    const nextSet = new Set(specialtySnapshot.current);
    if (nextState) {
      nextSet.add(word.id);
    } else {
      nextSet.delete(word.id);
    }
    specialtySnapshot.current = nextSet;
    setSpecialtyLearned(nextSet);
    specialtySave.current = specialtySave.current.then(() => saveSpecialtyLearned(user, nextSet));
    await specialtySave.current;
    if (specialty?.courseId) {
      void toggleWordLearned(
        user,
        word.id,
        specialty.courseId,
        nextState,
        word.hanzi
      ).catch(() => {});
    }
  };

  const advanceSpecialtyWord = async (markCurrentLearned: boolean) => {
    if (!specialty || !specialtyLesson || specialtyLesson.words.length === 0) {
      return;
    }
    const safeIdx = Math.min(
      Math.max(0, selectedIdx),
      specialtyLesson.words.length - 1
    );
    const current =
      specialtyLesson.words[safeIdx] || specialtyLesson.words[0];

    if (markCurrentLearned && !current.learned) {
      await handleToggleSpecialtyLearned(current, true);
    }

    if (safeIdx < specialtyLesson.words.length - 1) {
      setSelectedIdx(safeIdx + 1);
    } else if (specialty.page < specialtyLesson.lastPage) {
      const nextPage = specialty.page + 1;
      showToast(
        `Hoàn thành Bài ${specialty.page} · Chuyển sang Bài ${nextPage}`,
        'success'
      );
      setSpecialty({ courseId: specialty.courseId, page: nextPage });
      setSelectedIdx(0);
    } else {
      const meta = getCourseMeta(specialty.courseId);
      showToast(
        `Chúc mừng! Bạn đã hoàn thành khóa ${meta?.fullName || 'nâng cao'}`,
        'success'
      );
    }
  };

  const advanceToNextWord = async (markCurrentLearned: boolean) => {
    if (!lesson || lesson.words.length === 0) return;
    const safeIdx = Math.min(
      Math.max(0, selectedIdx),
      lesson.words.length - 1
    );
    const current = lesson.words[safeIdx] || lesson.words[0];

    if (markCurrentLearned && !current.learned) {
      await handleToggleLearned(current, true);
    }

    if (safeIdx < lesson.words.length - 1) {
      setSelectedIdx(safeIdx + 1);
    } else if (page < lesson.lastPage) {
      showToast(
        `Hoàn thành Bài ${page} · Chuyển sang Bài ${page + 1}`,
        'success'
      );
      onChangePage(page + 1);
    } else {
      showToast(
        `Chúc mừng! Bạn đã hoàn thành toàn bộ HSK ${level}`,
        'success'
      );
    }
  };

  const showSearchOrNotebookView =
    searchMode || notebookOnly;
  const activeSpecialtyMeta = specialty
    ? getCourseMeta(specialty.courseId)
    : undefined;

  return (
    <View style={localStyles.root}>
      {viewMode === 'basic' ? (
        <BasicCourseScreen
          key={`basic-course-${user.id}`}
          user={user}
          isActive={isActive}
          onBack={() => setViewMode('roadmap')}
        />
      ) : viewMode === 'roadmap' ? (
        showSearchOrNotebookView ? (
          <DictionaryView
            key={(notebookOnly ? "notebook-" : "dictionary-") + user.id}
            user={user}
            isActive={isActive}
            initialNotebookMode={notebookOnly}
            autoFocusKey={searchFocusKey}
            specialtyLearned={specialtyLearned}
            onBack={() => {
              const returnHome = openedDictFromHome;
              setOpenedDictFromHome(false);
              setSearchMode(false);
              setNotebookOnly(false);
              if (returnHome && onBackHome) {
                onBackHome();
              }
            }}
            onOpenLessonCard={(item: DictionaryItem) => {
              if (item.sourceType === 'hsk' && item.lessonPage) {
                setSearchMode(false);
                setNotebookOnly(false);
                setSpecialty(null);
                setFocus({ level: item.levelNum, page: item.lessonPage, hanzi: item.hanzi, id: item.id });
                if (item.levelNum !== level) {
                  onChangeLevel(item.levelNum);
                }
                onChangePage(item.lessonPage);
                setViewMode('study');
              } else if (
                item.sourceType === 'specialty' &&
                item.levelNum >= 100 &&
                item.lessonPage
              ) {
                setSearchMode(false);
                setNotebookOnly(false);
                const target = buildSpecialtyLesson(
                  item.levelNum,
                  item.lessonPage,
                  specialtyLearned
                );
                const hitIdx = target
                  ? target.words.findIndex((w) => w.hanzi === item.hanzi)
                  : 0;
                setSpecialty({
                  courseId: item.levelNum,
                  page: item.lessonPage,
                });
                setSelectedIdx(hitIdx >= 0 ? hitIdx : 0);
                setViewMode('study');
              }
            }}
            onPracticeSpeaking={onPracticeSpeaking}
            onPracticeWriting={onPracticeWriting}
          />
        ) : (
          <CourseCatalogView
            user={user}
            hskLevel={level}
            hskPage={page}
            activeSpecialty={specialty}
            specialtyLearned={specialtyLearned}
            onBack={onBackHome}
            onOpenProfile={onOpenProfile}
            onOpenBasicCourse={() => setViewMode('basic')}
            onSelectHskCourse={(lv) => {
              onChangeLevel(lv);
            }}
            onOpenHskLesson={(lv, pg) => {
              setFocus(null);
              setSpecialty(null);
              if (lv !== level) {
                onChangeLevel(lv);
              }
              onChangePage(pg);
              setViewMode('study');
            }}
            onOpenSpecialtyLesson={(courseId, pg) => {
              const target = buildSpecialtyLesson(
                courseId,
                pg,
                specialtyLearned
              );
              const firstUnlearned = target
                ? target.words.findIndex((w) => !w.learned)
                : 0;
              setSpecialty({ courseId, page: pg });
              setSelectedIdx(firstUnlearned >= 0 ? firstUnlearned : 0);
              setViewMode('study');
            }}
            onOpenSearch={() => {
              setOpenedDictFromHome(false);
              setNotebookOnly(false);
              setSearchMode(true);
              setSearchFocusKey(0);
            }}
            onOpenNotebook={() => {
              setOpenedDictFromHome(false);
              setSearchMode(false);
              setNotebookOnly(true);
            }}
          />
        )
      ) : specialty && specialtyLesson ? (
        <VocabFlashcardStudyView
          user={user}
          isActive={isActive}
          level={6}
          page={specialty.page}
          lesson={specialtyLesson}
          loadingLesson={false}
          lessonError={null}
          selectedIdx={selectedIdx}
          onSelectIdx={setSelectedIdx}
          onBackToRoadmap={() => setViewMode('roadmap')}
          onChangeLevel={() => {}}
          onChangePage={(nextPage) => {
            const target = buildSpecialtyLesson(
              specialty.courseId,
              nextPage,
              specialtyLearned
            );
            const firstUnlearned = target
              ? target.words.findIndex((w) => !w.learned)
              : 0;
            setSpecialty({ courseId: specialty.courseId, page: nextPage });
            setSelectedIdx(firstUnlearned >= 0 ? firstUnlearned : 0);
          }}
          courseLabel={activeSpecialtyMeta?.fullName}
          hideLevelSwitcher
          onToggleLearned={(word) => {
            const willLearn = !word.learned;
            void handleToggleSpecialtyLearned(word).then(() => {
              showToast(
                willLearn
                  ? `Đã học «${word.hanzi}»`
                  : `Đã bỏ đánh dấu «${word.hanzi}»`,
                'success'
              );
            });
          }}
          onEnsureWordLearned={(word) => {
            if (!word.learned) {
              void handleToggleSpecialtyLearned(word, true);
            }
          }}
          onAdvanceWord={(markLearned) => {
            void advanceSpecialtyWord(markLearned);
          }}
          onPracticeSpeaking={onPracticeSpeaking}
          onPracticeWriting={onPracticeWriting}
          onAskAi={onAskAi}
          onStartRoleplay={onStartRoleplay}
        />
      ) : (
        <VocabFlashcardStudyView
          user={user}
          isActive={isActive}
          level={level}
          page={page}
          lesson={loadingLesson ? null : lesson}
          loadingLesson={loadingLesson}
          lessonError={lessonError}
          onRetryLesson={() => { setLoadedKey(""); setReload(n => n + 1); }}
          selectedIdx={selectedIdx}
          onSelectIdx={setSelectedIdx}
          onBackToRoadmap={() => setViewMode('roadmap')}
          onChangeLevel={onChangeLevel}
          onChangePage={onChangePage}
          onToggleLearned={(word) => {
            const willLearn = !word.learned;
            void handleToggleLearned(word).then(() => {
              showToast(
                willLearn
                  ? `Đã học «${word.hanzi}»`
                  : `Đã chuyển «${word.hanzi}» về chưa học`,
                'success'
              );
            });
          }}
          onEnsureWordLearned={(word) => {
            if (!word.learned) {
              void handleToggleLearned(word, true);
            }
          }}
          onAdvanceWord={(markLearned) => {
            void advanceToNextWord(markLearned);
          }}
          onPracticeSpeaking={onPracticeSpeaking}
          onPracticeWriting={onPracticeWriting}
          onAskAi={onAskAi}
          onStartRoleplay={onStartRoleplay}
        />
      )}

      {toastElement}
    </View>
  );
}

const localStyles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Zen.canvas,
  },
  backCoursesBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 2,
    flexDirection: 'row',
  },
  backCoursesBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backCoursesText: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
    color: Zen.primary,
  },
});

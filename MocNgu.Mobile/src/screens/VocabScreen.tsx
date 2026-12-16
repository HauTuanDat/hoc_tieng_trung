import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Colors, HskColors } from '../theme';
import {
  LessonCatalogItem,
  LessonResponse,
  UserProfile,
  VocabSearchItem,
  VocabWord,
} from '../types';
import {
  fetchLesson,
  fetchLessonCatalog,
  searchVocabulary,
  toggleWordLearned,
} from '../services/api';
import { speakChinese } from '../utils/speech';
import { LessonHeaderBar } from '../components/LessonHeaderBar';
import {
  AiChatIcon,
  ArrowRightIcon,
  BambooCardWatermark,
  CalligraphyBrushIcon,
  CheckCircleIcon,
  MicIcon,
  MocNguBookSproutIcon,
  PlayIcon,
  SearchIcon,
  SpeakerIcon,
  StarFilledIcon,
} from '../components/Icons';

interface Props {
  user: UserProfile;
  level: number;
  page: number;
  initialViewMode?: 'roadmap' | 'study';
  onChangeLevel: (lv: number) => void;
  onChangePage: (p: number) => void;
  onBackHome?: () => void;
  onPracticeSpeaking: (word: VocabWord) => void;
  onPracticeWriting: (word: VocabWord) => void;
  onAskAi?: (word: VocabWord, autoPrompt?: string) => void;
}

type LessonFilter = 'all' | 'todo' | 'done';

export function VocabScreen({
  user,
  level,
  page,
  initialViewMode = 'roadmap',
  onChangeLevel,
  onChangePage,
  onPracticeSpeaking,
  onPracticeWriting,
  onAskAi,
}: Props) {
  const [viewMode, setViewMode] = useState<'roadmap' | 'study'>(
    initialViewMode
  );
  const [lessonFilter, setLessonFilter] = useState<LessonFilter>('all');
  const [catalog, setCatalog] = useState<LessonCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const [lesson, setLesson] = useState<LessonResponse | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [pendingFocusHanzi, setPendingFocusHanzi] = useState<string | null>(
    null
  );
  const [loadingLesson, setLoadingLesson] = useState(true);
  const [completionBanner, setCompletionBanner] = useState('');

  // Quick Dictionary Search & Learned Notebook (Sổ tay từ vựng HSK 1–6)
  const [searchQuery, setSearchQuery] = useState('');
  const [notebookOnly, setNotebookOnly] = useState(false);
  const [searchAllLevels, setSearchAllLevels] = useState(true);
  const [searchResults, setSearchResults] = useState<VocabSearchItem[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setViewMode(initialViewMode);
  }, [initialViewMode]);

  const loadCatalog = async (targetLevel: number, fallbackLast = 28) => {
    setLoadingCatalog(true);
    try {
      const list = await fetchLessonCatalog(user, targetLevel, fallbackLast);
      setCatalog(list);
    } finally {
      setLoadingCatalog(false);
    }
  };

  const loadLesson = async (targetLevel: number, targetPage: number) => {
    setLoadingLesson(true);
    try {
      const res = await fetchLesson(user, targetLevel, targetPage);
      setLesson(res);
      if (res.page !== targetPage) {
        onChangePage(res.page);
      }
      if (pendingFocusHanzi) {
        const hitIdx = res.words.findIndex(
          (w) => w.hanzi === pendingFocusHanzi
        );
        setSelectedIdx(hitIdx >= 0 ? hitIdx : 0);
        setPendingFocusHanzi(null);
      } else {
        const firstUnlearned = res.words.findIndex((w) => !w.learned);
        setSelectedIdx(firstUnlearned >= 0 ? firstUnlearned : 0);
      }
    } finally {
      setLoadingLesson(false);
    }
  };

  useEffect(() => {
    void loadLesson(level, page);
  }, [user, level, page]);

  useEffect(() => {
    if (viewMode === 'roadmap') {
      void loadCatalog(level, lesson?.lastPage || 28);
    }
  }, [user, level, viewMode]);

  useEffect(() => {
    const clean = searchQuery.trim();
    if (!clean && !notebookOnly) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
      searchVocabulary(user, clean, {
        level: searchAllLevels ? undefined : level,
        onlyLearned: notebookOnly,
        limit: 40,
      })
        .then((items) => {
          if (active) setSearchResults(items);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, clean ? 200 : 20);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [user, searchQuery, notebookOnly, searchAllLevels, level]);

  const handleToggleLearned = async (word: VocabWord, forceValue?: boolean) => {
    if (!lesson) return;
    const nextState = forceValue !== undefined ? forceValue : !word.learned;
    const updatedWords = lesson.words.map((w) =>
      w.id === word.id ? { ...w, learned: nextState } : w
    );
    const delta = nextState === word.learned ? 0 : nextState ? 1 : -1;
    setLesson({
      ...lesson,
      learnedInLevel: Math.max(0, (lesson.learnedInLevel ?? 0) + delta),
      words: updatedWords,
    });
    await toggleWordLearned(user, word.id, level, nextState, word.hanzi);
  };

  const advanceToNextWord = async (markCurrentLearned: boolean) => {
    if (!lesson || lesson.words.length === 0) return;
    const current = lesson.words[selectedIdx] || lesson.words[0];
    if (markCurrentLearned && !current.learned) {
      await handleToggleLearned(current, true);
    }

    if (selectedIdx < lesson.words.length - 1) {
      setSelectedIdx(selectedIdx + 1);
      setCompletionBanner('');
    } else if (page < lesson.lastPage) {
      setCompletionBanner(`Hoàn thành Bài ${page}! Đang chuyển sang Bài ${page + 1}...`);
      onChangePage(page + 1);
      setTimeout(() => setCompletionBanner(''), 2400);
    } else {
      setCompletionBanner(`Chúc mừng! Bạn đã hoàn thành toàn bộ HSK ${level}!`);
      setTimeout(() => setCompletionBanner(''), 3000);
    }
  };

  const lvTheme = HskColors[level] || HskColors[1];

  // ============================================================================
  // MODE A: BOTANICAL COURSE ROADMAP (Synced visually with Home Screen)
  // ============================================================================
  if (viewMode === 'roadmap') {
    const totalLearned = catalog.reduce(
      (acc, item) => acc + (item.learnedWords || 0),
      0
    );
    const totalWords = catalog.reduce(
      (acc, item) => acc + (item.totalWords || 0),
      0
    );
    const levelPct =
      totalWords > 0
        ? Math.min(100, Math.round((totalLearned / totalWords) * 100))
        : 0;
    const doneLessonsCount = catalog.filter(
      (c) => c.totalWords > 0 && c.learnedWords >= c.totalWords
    ).length;

    const selectedCatalogItem =
      catalog.find((c) => c.page === page) || catalog[0];
    const activeLearned = selectedCatalogItem?.learnedWords ?? 0;
    const activeTotal =
      selectedCatalogItem?.totalWords ?? lesson?.words?.length ?? 15;
    const activePct =
      activeTotal > 0
        ? Math.min(100, Math.round((activeLearned / activeTotal) * 100))
        : 0;
    const firstWord =
      lesson?.words?.find((w) => !w.learned) || lesson?.words?.[0];

    const filteredCatalog = catalog.filter((item) => {
      const isDone = item.totalWords > 0 && item.learnedWords >= item.totalWords;
      if (lessonFilter === 'done') return isDone;
      if (lessonFilter === 'todo') return !isDone;
      return true;
    });

    return (
      <View style={styles.screenRoot}>
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.roadmapScroll}
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Botanical Brand Header + Overall Progress Pill */}
          <View style={styles.topHeaderRow}>
            <View style={styles.brandRow}>
              <MocNguBookSproutIcon size={27} />
              <Text style={styles.pageHeading}>Khóa học</Text>
            </View>

            {totalWords > 0 ? (
              <View style={styles.overallSummaryPill}>
                <Text style={styles.overallSummaryText}>
                  {totalLearned}/{totalWords} từ · {levelPct}%
                </Text>
              </View>
            ) : null}
          </View>

          {/* 1B. Quick Dictionary Search & Learned Notebook Bar (HSK 1–6) */}
          <View style={styles.searchBarRow}>
            <View style={styles.searchInputCapsule}>
              <SearchIcon size={17} color="#157A50" />
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Tra nhanh chữ Hán, Pinyin, nghĩa Việt..."
                placeholderTextColor="#7A9486"
                returnKeyType="search"
                autoCorrect={false}
              />
              {searchQuery.length > 0 ? (
                <TouchableOpacity
                  style={styles.clearSearchBtn}
                  onPress={() => setSearchQuery('')}
                >
                  <Text style={styles.clearSearchText}>✕</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <TouchableOpacity
              activeOpacity={0.82}
              style={[
                styles.notebookTogglePill,
                notebookOnly && styles.notebookTogglePillActive,
              ]}
              onPress={() => setNotebookOnly((v) => !v)}
            >
              <StarFilledIcon size={15} active={notebookOnly} />
              <Text
                style={[
                  styles.notebookToggleText,
                  notebookOnly && styles.notebookToggleTextActive,
                ]}
              >
                Sổ tay
              </Text>
            </TouchableOpacity>
          </View>

          {/* Search / Notebook Results Panel */}
          {searchQuery.trim().length > 0 || notebookOnly ? (
            <View style={styles.searchPanel}>
              <View style={styles.searchScopeRow}>
                <Text style={styles.searchResultCount}>
                  {searching
                    ? 'Đang tra từ...'
                    : notebookOnly && !searchQuery.trim()
                      ? `Sổ tay đã thuộc (${searchResults.length} từ)`
                      : `Tìm thấy ${searchResults.length} từ phù hợp`}
                </Text>

                <View style={styles.scopeSwitchGroup}>
                  <TouchableOpacity
                    style={[
                      styles.scopeChip,
                      searchAllLevels && styles.scopeChipActive,
                    ]}
                    onPress={() => setSearchAllLevels(true)}
                  >
                    <Text
                      style={[
                        styles.scopeChipText,
                        searchAllLevels && styles.scopeChipTextActive,
                      ]}
                    >
                      HSK 1–6
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.scopeChip,
                      !searchAllLevels && styles.scopeChipActive,
                    ]}
                    onPress={() => setSearchAllLevels(false)}
                  >
                    <Text
                      style={[
                        styles.scopeChipText,
                        !searchAllLevels && styles.scopeChipTextActive,
                      ]}
                    >
                      HSK {level}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {searching ? (
                <View style={styles.catalogLoader}>
                  <ActivityIndicator size="small" color={Colors.primary} />
                </View>
              ) : searchResults.length === 0 ? (
                <View style={styles.emptyFilterBox}>
                  <Text style={styles.emptyFilterText}>
                    {notebookOnly && !searchQuery.trim()
                      ? 'Chưa có từ nào được đánh dấu thuộc trong phạm vi này.'
                      : 'Không tìm thấy từ khớp. Bạn có thể gõ tiếng Việt không dấu, Pinyin không dấu hoặc chữ Hán.'}
                  </Text>
                </View>
              ) : (
                <View style={styles.searchCardsCol}>
                  {searchResults.map((hit) => (
                    <View
                      key={`${hit.levelNum}-${hit.id}-${hit.hanzi}`}
                      style={styles.searchHitCard}
                    >
                      <View style={styles.searchHitTop}>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          style={styles.searchWordCluster}
                          onPress={() => speakChinese(hit.hanzi, false)}
                        >
                          <Text style={styles.searchHitHanzi}>{hit.hanzi}</Text>
                          <View style={styles.searchSpeakerMini}>
                            <SpeakerIcon size={13} color="#157A50" />
                          </View>
                          <Text style={styles.searchHitPinyin}>
                            {hit.pinyin}
                          </Text>
                        </TouchableOpacity>

                        <View style={styles.searchHitBadges}>
                          <View style={styles.searchLevelBadge}>
                            <Text style={styles.searchLevelText}>
                              HSK {hit.levelNum} · B{hit.lessonPage}
                            </Text>
                          </View>

                          <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={async () => {
                              const nextLearned = !hit.learned;
                              setSearchResults((prev) =>
                                prev.map((r) =>
                                  r.id === hit.id && r.hanzi === hit.hanzi
                                    ? { ...r, learned: nextLearned }
                                    : r
                                )
                              );
                              await toggleWordLearned(
                                user,
                                hit.id,
                                hit.levelNum,
                                nextLearned,
                                hit.hanzi
                              );
                            }}
                          >
                            <StarFilledIcon size={18} active={hit.learned} />
                          </TouchableOpacity>
                        </View>
                      </View>

                      <Text style={styles.searchHitMeaning}>{hit.meaning}</Text>

                      <View style={styles.searchHitActions}>
                        <TouchableOpacity
                          activeOpacity={0.84}
                          style={styles.searchOpenLessonBtn}
                          onPress={() => {
                            setPendingFocusHanzi(hit.hanzi);
                            if (hit.levelNum !== level) {
                              onChangeLevel(hit.levelNum);
                            }
                            onChangePage(hit.lessonPage);
                            setViewMode('study');
                          }}
                        >
                          <Text style={styles.searchOpenLessonText}>
                            Mở thẻ học
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          activeOpacity={0.82}
                          style={styles.searchMiniActionBtn}
                          onPress={() => onPracticeSpeaking(hit)}
                        >
                          <MicIcon size={14} color="#12583D" />
                          <Text style={styles.searchMiniActionText}>Nói</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          activeOpacity={0.82}
                          style={styles.searchMiniActionBtn}
                          onPress={() => onPracticeWriting(hit)}
                        >
                          <CalligraphyBrushIcon size={14} color="#12583D" />
                          <Text style={styles.searchMiniActionText}>Viết</Text>
                        </TouchableOpacity>

                        {onAskAi ? (
                          <TouchableOpacity
                            activeOpacity={0.82}
                            style={styles.searchMiniActionBtn}
                            onPress={() =>
                              onAskAi(
                                hit,
                                `Giải thích ngắn gọn cách dùng từ ${hit.hanzi} (${hit.pinyin} - ${hit.meaning}) và đặt 2 câu ví dụ.`
                              )
                            }
                          >
                            <AiChatIcon size={14} color="#12583D" />
                            <Text style={styles.searchMiniActionText}>AI</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}

          {/* 2. Sleek Single-Line HSK 1–6 Capsule Strip */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hskStrip}
          >
            {[1, 2, 3, 4, 5, 6].map((lv) => {
              const t = HskColors[lv] || HskColors[1];
              const active = lv === level;
              return (
                <TouchableOpacity
                  key={lv}
                  activeOpacity={0.84}
                  style={[
                    styles.hskCapsule,
                    active && styles.hskCapsuleActive,
                  ]}
                  onPress={() => {
                    if (lv !== level) {
                      onChangeLevel(lv);
                      onChangePage(1);
                    }
                  }}
                >
                  <View
                    style={[
                      styles.hskDot,
                      { backgroundColor: active ? '#7CF2B3' : t.main },
                    ]}
                  />
                  <Text
                    style={[
                      styles.hskCapsuleText,
                      active && styles.hskCapsuleTextActive,
                    ]}
                  >
                    HSK {lv}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* 3. Active Lesson Spotlight Card (with Bamboo Leaf Watermarks) */}
          <View style={styles.spotlightCard}>
            <View pointerEvents="none" style={styles.watermarkLeft}>
              <BambooCardWatermark side="left" />
            </View>
            <View pointerEvents="none" style={styles.watermarkRight}>
              <BambooCardWatermark side="right" />
            </View>

            <View style={styles.spotlightTopRow}>
              <View style={styles.spotlightBadge}>
                <Text style={styles.spotlightBadgeText}>
                  HSK {level} · BÀI {page}/{catalog.length || lesson?.lastPage || 1}
                </Text>
              </View>
              <Text style={styles.spotlightCountText}>
                {activeLearned}/{activeTotal} từ
              </Text>
            </View>

            <Text style={styles.spotlightTitle} numberOfLines={2}>
              {(
                selectedCatalogItem?.title ||
                lesson?.lessonTitle ||
                `Chủ đề ${page}`
              ).replace(/^Bài\s+\d+\s*:\s*/i, '')}
            </Text>

            <View style={styles.spotlightBarTrack}>
              <View
                style={[
                  styles.spotlightBarFill,
                  {
                    width: `${activeLearned > 0 ? Math.max(8, activePct) : 0}%`,
                  },
                ]}
              />
            </View>

            <View style={styles.spotlightActions}>
              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.spotlightPrimaryBtn}
                onPress={() => setViewMode('study')}
              >
                <Text style={styles.spotlightPrimaryText}>
                  {activeLearned > 0 ? 'Tiếp tục học' : 'Bắt đầu học'}
                </Text>
                <ArrowRightIcon size={18} color={Colors.white} />
              </TouchableOpacity>

              {firstWord ? (
                <TouchableOpacity
                  activeOpacity={0.84}
                  style={styles.spotlightSpeakBtn}
                  onPress={() => onPracticeSpeaking(firstWord)}
                >
                  <MicIcon size={17} color="#0E5C3E" />
                  <Text style={styles.spotlightSpeakText}>Luyện nói</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* 4. Lesson List Filter Header */}
          <View style={styles.listHeaderRow}>
            <Text style={styles.listSectionTitle}>
              Lộ trình ({doneLessonsCount}/{catalog.length || 0} bài)
            </Text>

            <View style={styles.filterGroup}>
              {(
                [
                  { key: 'all', label: 'Tất cả' },
                  { key: 'todo', label: 'Đang học' },
                  { key: 'done', label: 'Đã xong' },
                ] as const
              ).map((f) => {
                const active = lessonFilter === f.key;
                return (
                  <TouchableOpacity
                    key={f.key}
                    activeOpacity={0.8}
                    style={[
                      styles.filterChip,
                      active && styles.filterChipActive,
                    ]}
                    onPress={() => setLessonFilter(f.key)}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        active && styles.filterChipTextActive,
                      ]}
                    >
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* 5. Clean Botanical Lesson Cards */}
          {loadingCatalog && catalog.length === 0 ? (
            <View style={styles.catalogLoader}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <Text style={styles.loadingText}>Đang tải lộ trình bài học...</Text>
            </View>
          ) : filteredCatalog.length === 0 ? (
            <View style={styles.emptyFilterBox}>
              <Text style={styles.emptyFilterText}>
                {lessonFilter === 'done'
                  ? 'Chưa có bài học nào hoàn thành 100%. Hãy bắt đầu bài đầu tiên nhé!'
                  : 'Tuyệt vời! Bạn đã hoàn thành tất cả các bài trong cấp độ này.'}
              </Text>
            </View>
          ) : (
            <View style={styles.lessonCardsList}>
              {filteredCatalog.map((item) => {
                const isCurrent = item.page === page;
                const isDone =
                  item.totalWords > 0 && item.learnedWords >= item.totalWords;
                const itemPct =
                  item.totalWords > 0
                    ? Math.min(
                        100,
                        Math.round((item.learnedWords / item.totalWords) * 100)
                      )
                    : 0;
                const cleanTitle = item.title.replace(/^Bài\s+\d+\s*:\s*/i, '');

                return (
                  <TouchableOpacity
                    key={item.page}
                    activeOpacity={0.84}
                    style={[
                      styles.lessonCard,
                      isCurrent && styles.lessonCardCurrent,
                    ]}
                    onPress={() => {
                      if (item.page !== page) {
                        onChangePage(item.page);
                      }
                      setViewMode('study');
                    }}
                  >
                    <View
                      style={[
                        styles.lessonCircleBadge,
                        isDone && styles.lessonCircleDone,
                        isCurrent && !isDone && styles.lessonCircleCurrent,
                      ]}
                    >
                      <Text
                        style={[
                          styles.lessonCircleText,
                          (isDone || isCurrent) && styles.lessonCircleTextWhite,
                        ]}
                      >
                        {isDone ? '✓' : item.page}
                      </Text>
                    </View>

                    <View style={styles.lessonCardCenter}>
                      <Text
                        style={[
                          styles.lessonCardTitle,
                          isCurrent && styles.lessonCardTitleCurrent,
                        ]}
                        numberOfLines={1}
                      >
                        Bài {item.page} · {cleanTitle}
                      </Text>

                      <View style={styles.lessonMiniMetaRow}>
                        <View style={styles.lessonMiniTrack}>
                          <View
                            style={[
                              styles.lessonMiniFill,
                              {
                                width: `${
                                  item.learnedWords > 0
                                    ? Math.max(10, itemPct)
                                    : 0
                                }%`,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.lessonMiniCount}>
                          {item.learnedWords}/{item.totalWords} từ
                        </Text>
                      </View>
                    </View>

                    {isCurrent ? (
                      <View style={styles.currentPill}>
                        <Text style={styles.currentPillText}>Học</Text>
                      </View>
                    ) : (
                      <Text style={styles.rowChevron}>›</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </ScrollView>
      </View>
    );
  }

  // ============================================================================
  // MODE B: SINGLE-SCREEN BOTANICAL FLASHCARD STUDY
  // ============================================================================
  if (loadingLesson && !lesson) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Đang mở bài học HSK {level}...</Text>
      </View>
    );
  }

  const words = lesson?.words || [];
  const activeWord = words[selectedIdx] || words[0];
  const learnedInThisLesson = words.filter((w) => w.learned).length;
  const lessonProgressRatio =
    words.length > 0 ? learnedInThisLesson / words.length : 0;

  return (
    <View style={styles.screenRoot}>
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.studyScroll}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Compact Single-Row Lesson Header */}
        <LessonHeaderBar
          user={user}
          level={level}
          page={page}
          lastPage={lesson?.lastPage || 1}
          lessonTitle={lesson?.lessonTitle}
          rightBadgeText={
            words.length > 0 ? `${selectedIdx + 1}/${words.length}` : undefined
          }
          onBack={() => setViewMode('roadmap')}
          onChangeLevel={onChangeLevel}
          onChangePage={onChangePage}
        />

        {/* Thin Emerald Lesson Progress Bar */}
        <View style={styles.lessonBarTrack}>
          <View
            style={[
              styles.lessonBarFill,
              {
                width: `${Math.max(
                  lessonProgressRatio > 0 ? 6 : 0,
                  Math.round(lessonProgressRatio * 100)
                )}%`,
              },
            ]}
          />
        </View>

        {/* 2. Compact 1-Tap Word Selector Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.wordStrip}
        >
          {words.map((w, idx) => {
            const selected = idx === selectedIdx;
            return (
              <TouchableOpacity
                key={w.id}
                activeOpacity={0.82}
                style={[
                  styles.wordChip,
                  w.learned && !selected && styles.wordChipLearned,
                  selected && styles.wordChipActive,
                ]}
                onPress={() => setSelectedIdx(idx)}
              >
                <Text
                  style={[
                    styles.wordChipText,
                    w.learned && !selected && styles.wordChipTextLearned,
                    selected && styles.wordChipTextActive,
                  ]}
                >
                  {w.hanzi}
                </Text>
                {w.learned ? (
                  <CheckCircleIcon
                    size={12}
                    color={selected ? '#9EF3C3' : '#1E9E5A'}
                  />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {completionBanner ? (
          <View style={styles.bannerBox}>
            <CheckCircleIcon size={16} color={Colors.primary} />
            <Text style={styles.bannerText}>{completionBanner}</Text>
          </View>
        ) : null}

        {/* 3. Unified Botanical White Flashcard (No double-nested boxes!) */}
        {activeWord ? (
          <>
            <View style={styles.flashcard}>
              <View pointerEvents="none" style={styles.watermarkLeft}>
                <BambooCardWatermark side="left" />
              </View>
              <View pointerEvents="none" style={styles.watermarkRight}>
                <BambooCardWatermark side="right" />
              </View>

              {/* Card Top Meta: Mastery Counter + Star Toggle */}
              <View style={styles.cardTopMeta}>
                <View style={styles.masteryCountPill}>
                  <Text style={styles.masteryCountText}>
                    Đã thuộc {learnedInThisLesson}/{words.length} từ
                  </Text>
                </View>

                <TouchableOpacity
                  activeOpacity={0.82}
                  style={[
                    styles.starTogglePill,
                    activeWord.learned && styles.starTogglePillActive,
                  ]}
                  onPress={() => handleToggleLearned(activeWord)}
                >
                  <StarFilledIcon size={16} active={activeWord.learned} />
                  <Text
                    style={[
                      styles.starToggleText,
                      activeWord.learned && styles.starToggleTextActive,
                    ]}
                  >
                    {activeWord.learned ? 'Đã thuộc' : 'Lưu thuộc'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Hero Hanzi + Unified Speaker/Pinyin/0.7x Row + Meaning */}
              <View style={styles.wordCenterArea}>
                <Text style={styles.bigHanzi}>{activeWord.hanzi}</Text>

                <View style={styles.pinyinAudioRow}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.pinyinMainBtn}
                    onPress={() => speakChinese(activeWord.hanzi, false)}
                  >
                    <View style={styles.speakerCircle}>
                      <SpeakerIcon size={16} color="#157A50" />
                    </View>
                    <Text style={styles.bigPinyin}>{activeWord.pinyin}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.slowMiniPill}
                    onPress={() => speakChinese(activeWord.hanzi, true)}
                  >
                    <Text style={styles.slowMiniText}>0,7×</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.bigMeaning}>{activeWord.meaning}</Text>
              </View>

              {/* Integrated Example Sentence Surface */}
              {activeWord.example ? (
                <TouchableOpacity
                  activeOpacity={0.84}
                  style={styles.exampleSurface}
                  onPress={() => speakChinese(activeWord.example!, false)}
                >
                  <View style={styles.exampleTopRow}>
                    <Text style={styles.exampleLabel}>VÍ DỤ NGỮ CẢNH</Text>
                    <View style={styles.examplePlayBadge}>
                      <PlayIcon size={11} color="#157A50" />
                      <Text style={styles.examplePlayText}>Nghe câu</Text>
                    </View>
                  </View>
                  <Text style={styles.exampleHanzi}>{activeWord.example}</Text>
                  {activeWord.examplePinyin ? (
                    <Text style={styles.examplePinyin}>
                      {activeWord.examplePinyin}
                    </Text>
                  ) : null}
                  {activeWord.translation ? (
                    <Text style={styles.exampleVi}>
                      {activeWord.translation}
                    </Text>
                  ) : null}
                </TouchableOpacity>
              ) : null}
            </View>

            {/* 4. Quick Skill Practice Tiles (Synced with Home Screen Tiles) */}
            <View style={styles.quickPracticeRow}>
              <TouchableOpacity
                activeOpacity={0.84}
                style={styles.quickPracticeTile}
                onPress={() => onPracticeSpeaking(activeWord)}
              >
                <MicIcon size={17} color="#157A50" strokeWidth={2.1} />
                <Text style={styles.quickPracticeText}>Luyện nói</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.84}
                style={styles.quickPracticeTile}
                onPress={() => onPracticeWriting(activeWord)}
              >
                <CalligraphyBrushIcon
                  size={17}
                  color="#157A50"
                  strokeWidth={2.1}
                />
                <Text style={styles.quickPracticeText}>Tập viết</Text>
              </TouchableOpacity>

              {onAskAi ? (
                <TouchableOpacity
                  activeOpacity={0.84}
                  style={styles.quickPracticeTile}
                  onPress={() =>
                    onAskAi(
                      activeWord,
                      `Giải thích ngắn gọn cách dùng từ ${activeWord.hanzi} (${activeWord.pinyin} - ${activeWord.meaning}) và đặt 2 câu ví dụ HSK ${level}.`
                    )
                  }
                >
                  <AiChatIcon size={17} color="#157A50" strokeWidth={2.1} />
                  <Text style={styles.quickPracticeText}>Hỏi AI</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </>
        ) : null}
      </ScrollView>

      {/* 5. Floating Botanical Thumb-Zone Action Row */}
      {activeWord ? (
        <View style={styles.bottomDock}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[
              styles.prevCircleBtn,
              selectedIdx === 0 && styles.disabledBtn,
            ]}
            disabled={selectedIdx === 0}
            onPress={() => setSelectedIdx(Math.max(0, selectedIdx - 1))}
          >
            <Text style={styles.prevCircleText}>←</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.82}
            style={styles.skipCapsuleBtn}
            onPress={() => advanceToNextWord(false)}
          >
            <Text style={styles.skipCapsuleText}>Qua từ ›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.masterCapsuleBtn}
            onPress={() => advanceToNextWord(true)}
          >
            <CheckCircleIcon size={17} color={Colors.white} />
            <Text style={styles.masterCapsuleText}>
              {selectedIdx === words.length - 1
                ? 'Hoàn thành bài'
                : 'Đã thuộc · Tiếp'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}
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
  roadmapScroll: {
    paddingHorizontal: 15,
    paddingTop: 8,
    paddingBottom: 24,
  },
  studyScroll: {
    paddingHorizontal: 15,
    paddingTop: 6,
    paddingBottom: 12,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EAF5ED',
  },
  loadingText: {
    marginTop: 8,
    color: '#4E6B5D',
    fontSize: 13,
    fontWeight: '600',
  },

  // Mode A: Roadmap Header & HSK Strip
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pageHeading: {
    fontSize: 21,
    fontWeight: '900',
    color: '#0E5238',
    letterSpacing: -0.2,
  },
  overallSummaryPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    ...softShadow,
  },
  overallSummaryText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#14533C',
  },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 11,
  },
  searchInputCapsule: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    ...softShadow,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#14382A',
    paddingVertical: 0,
  },
  clearSearchBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#EAF4ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearSearchText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#466857',
  },
  notebookTogglePill: {
    height: 42,
    paddingHorizontal: 12,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    ...softShadow,
  },
  notebookTogglePillActive: {
    backgroundColor: '#FFF6D6',
    borderColor: '#F3D47A',
  },
  notebookToggleText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#295541',
  },
  notebookToggleTextActive: {
    color: '#8C5808',
  },
  searchPanel: {
    marginBottom: 15,
  },
  searchScopeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 9,
    gap: 8,
  },
  searchResultCount: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#154F38',
  },
  scopeSwitchGroup: {
    flexDirection: 'row',
    gap: 5,
  },
  scopeChip: {
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 12,
    backgroundColor: '#F4FAF6',
    borderWidth: 1,
    borderColor: '#D6E9DA',
  },
  scopeChipActive: {
    backgroundColor: '#0A694D',
    borderColor: '#0A694D',
  },
  scopeChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#476657',
  },
  scopeChipTextActive: {
    color: '#FFFFFF',
  },
  searchCardsCol: {
    gap: 8,
  },
  searchHitCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#D9ECE0',
    padding: 13,
    ...softShadow,
  },
  searchHitTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  searchWordCluster: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  searchHitHanzi: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0C4F36',
  },
  searchSpeakerMini: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#DDF3E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchHitPinyin: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1A7B53',
  },
  searchHitBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchLevelBadge: {
    backgroundColor: '#EAF6EE',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
  },
  searchLevelText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#125B3F',
  },
  searchHitMeaning: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: '600',
    color: '#2B4237',
    lineHeight: 19,
  },
  searchHitActions: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  searchOpenLessonBtn: {
    backgroundColor: '#0A694D',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6.5,
  },
  searchOpenLessonText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  searchMiniActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF8F2',
    borderWidth: 1,
    borderColor: '#CFE6D7',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  searchMiniActionText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#12533A',
  },
  hskStrip: {
    gap: 7,
    paddingBottom: 12,
  },
  hskCapsule: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    ...softShadow,
  },
  hskCapsuleActive: {
    backgroundColor: '#0A694D',
    borderColor: '#0A694D',
  },
  hskDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  hskCapsuleText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#173F2E',
  },
  hskCapsuleTextActive: {
    color: '#FFFFFF',
  },

  // Active Lesson Spotlight Card
  spotlightCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 17,
    marginBottom: 14,
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#D9ECE0',
    ...heroCardShadow,
  },
  watermarkLeft: {
    position: 'absolute',
    left: -6,
    top: 48,
    opacity: 0.85,
  },
  watermarkRight: {
    position: 'absolute',
    right: -6,
    top: 40,
    opacity: 0.85,
  },
  spotlightTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  spotlightBadge: {
    backgroundColor: '#E3F5EA',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  spotlightBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0E6244',
    letterSpacing: 0.3,
  },
  spotlightCountText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#166547',
  },
  spotlightTitle: {
    fontSize: 18.5,
    fontWeight: '800',
    color: '#0C4F36',
    lineHeight: 24,
    marginBottom: 10,
  },
  spotlightBarTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#DFEFE4',
    overflow: 'hidden',
    marginBottom: 13,
  },
  spotlightBarFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#28A959',
  },
  spotlightActions: {
    flexDirection: 'row',
    gap: 9,
  },
  spotlightPrimaryBtn: {
    flex: 1.35,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#0A694D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  spotlightPrimaryText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  spotlightSpeakBtn: {
    flex: 0.9,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#EDF7F0',
    borderWidth: 1,
    borderColor: '#CBE4D3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  spotlightSpeakText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0E5C3E',
  },

  // Roadmap Filter & Lesson Cards
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  listSectionTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#133F2E',
  },
  filterGroup: {
    flexDirection: 'row',
    gap: 5,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#F5FBF7',
    borderWidth: 1,
    borderColor: '#D6E9DA',
  },
  filterChipActive: {
    backgroundColor: '#157A50',
    borderColor: '#157A50',
  },
  filterChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#466556',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  catalogLoader: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  emptyFilterBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    alignItems: 'center',
  },
  emptyFilterText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#4B6759',
    textAlign: 'center',
    lineHeight: 19,
  },
  lessonCardsList: {
    gap: 8,
  },
  lessonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#DBEBE0',
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 11,
    ...softShadow,
  },
  lessonCardCurrent: {
    backgroundColor: '#F4FBF6',
    borderColor: '#198754',
    borderWidth: 1.5,
  },
  lessonCircleBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EAF5ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonCircleCurrent: {
    backgroundColor: '#0A694D',
  },
  lessonCircleDone: {
    backgroundColor: '#22A05B',
  },
  lessonCircleText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#19543D',
  },
  lessonCircleTextWhite: {
    color: '#FFFFFF',
  },
  lessonCardCenter: {
    flex: 1,
    gap: 5,
  },
  lessonCardTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#1B382C',
  },
  lessonCardTitleCurrent: {
    color: '#0C4F36',
    fontWeight: '800',
  },
  lessonMiniMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lessonMiniTrack: {
    flex: 1,
    maxWidth: 110,
    height: 4.5,
    borderRadius: 999,
    backgroundColor: '#E3F0E7',
    overflow: 'hidden',
  },
  lessonMiniFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#28A959',
  },
  lessonMiniCount: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#577365',
  },
  currentPill: {
    backgroundColor: '#DDF2E5',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  currentPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0C5A3E',
  },
  rowChevron: {
    fontSize: 20,
    fontWeight: '600',
    color: '#7A9486',
  },

  // Mode B: Study Flashcard Screen
  lessonBarTrack: {
    height: 4.5,
    borderRadius: 999,
    backgroundColor: '#D4E8DA',
    overflow: 'hidden',
    marginBottom: 9,
  },
  lessonBarFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#28A959',
  },
  wordStrip: {
    gap: 6,
    paddingBottom: 10,
  },
  wordChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderWidth: 1,
    borderColor: '#D6E9DA',
  },
  wordChipLearned: {
    backgroundColor: '#E2F4E9',
    borderColor: '#BCE2CA',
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
  wordChipTextLearned: {
    color: '#125E40',
  },
  wordChipTextActive: {
    color: '#FFFFFF',
  },
  bannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BCE2CA',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 9,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#0E5238',
  },
  flashcard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 15,
    paddingBottom: 16,
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#D9ECE0',
    ...heroCardShadow,
  },
  cardTopMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  masteryCountPill: {
    backgroundColor: '#EEF8F1',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  masteryCountText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2B5B45',
  },
  starTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F7FAF8',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5.5,
    borderWidth: 1,
    borderColor: '#DCEAE0',
  },
  starTogglePillActive: {
    backgroundColor: '#FFF6D6',
    borderColor: '#F5DC8B',
  },
  starToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#587063',
  },
  starToggleTextActive: {
    color: '#8C5808',
    fontWeight: '800',
  },
  wordCenterArea: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  bigHanzi: {
    fontSize: 54,
    fontWeight: '800',
    color: '#0C4F36',
    textAlign: 'center',
    letterSpacing: 1,
  },
  pinyinAudioRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pinyinMainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  speakerCircle: {
    width: 33,
    height: 33,
    borderRadius: 16.5,
    backgroundColor: '#D5F0DF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigPinyin: {
    fontSize: 20.5,
    fontWeight: '700',
    color: '#1A7B53',
  },
  slowMiniPill: {
    backgroundColor: '#EEF8F1',
    borderWidth: 1,
    borderColor: '#CFE6D6',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  slowMiniText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#1A6B49',
  },
  bigMeaning: {
    marginTop: 5,
    fontSize: 16.5,
    fontWeight: '600',
    color: '#2A4035',
    textAlign: 'center',
    lineHeight: 22,
  },
  exampleSurface: {
    marginTop: 6,
    backgroundColor: '#F3FAF5',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#DAEBE0',
  },
  exampleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  exampleLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#5C7B6B',
    letterSpacing: 0.4,
  },
  examplePlayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E1F3E7',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
  },
  examplePlayText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#136947',
  },
  exampleHanzi: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#123A2A',
    lineHeight: 21,
  },
  examplePinyin: {
    marginTop: 2,
    fontSize: 12.5,
    color: '#1A7B53',
    fontWeight: '600',
  },
  exampleVi: {
    marginTop: 2,
    fontSize: 13,
    color: '#4D6659',
    lineHeight: 18,
  },
  quickPracticeRow: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 10,
  },
  quickPracticeTile: {
    flex: 1,
    height: 44,
    borderRadius: 16,
    backgroundColor: '#F5FBF7',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    ...softShadow,
  },
  quickPracticeText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#134230',
  },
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
    width: 46,
    height: 46,
    borderRadius: 23,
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
  skipCapsuleBtn: {
    height: 46,
    paddingHorizontal: 15,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    alignItems: 'center',
    justifyContent: 'center',
    ...softShadow,
  },
  skipCapsuleText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#3D5C4D',
  },
  masterCapsuleBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#0A694D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    ...Platform.select({
      ios: {
        shadowColor: '#074B36',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.22,
        shadowRadius: 8,
      },
      android: { elevation: 3 },
      default: {},
    }),
  },
  masterCapsuleText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  disabledBtn: {
    opacity: 0.38,
  },
});

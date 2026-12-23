import { ReviewLink } from '../features/practice/WordReview';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { HitSlop, Zen, ZenRadius, ZenSpace, ZenType } from '../theme';
import {
  DashboardResponse,
  LevelSummary,
  TabKey,
  UserProfile,
  VocabWord,
} from '../types';
import {
  fetchDashboard,
  fetchLesson,
  peekCachedDashboard,
  peekCachedLesson,
  prefetchTabBundle,
} from '../services/api';
import { speakChinese } from '../utils/speech';
import { LessonCoverThumb } from '../features/courses/lessonCoverArt';
import { HomeRoadmapDropdown } from '../features/home/HomeRoadmapDropdown';
import {
  AppErrorState,
  AppSkeletonLoader,
} from '../components/feedback/AppStateViews';
import {
  AiChatIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  FlameIcon,
  MocNguBookSproutIcon,
  PlayIcon,
  SearchIcon,
} from '../components/Icons';
import { GraduationCapIcon } from '../components/HomeIcons';
import {
  BongProgressState,
  getBongLevelMeta,
  getEquippedAccessoryMeta,
  hydrateBongProgress,
  peekBongProgress,
  subscribeBongProgress,
} from '../features/pet/bongProgressStore';
import { BongHouseModal } from '../features/pet/BongHouseModal';

const PET_WAVE = require('../../assets/pets/pet-bong-wave.jpg');
const HOME_LANDSCAPE = require('../../assets/home-landscape.jpg');
const ARENA_COURT = require('../../assets/arena/arena-court.jpg');
const PET_FIREFOX = require('../../assets/arena/pet-firefox.png');
const PET_ICEWOLF = require('../../assets/arena/pet-icewolf.png');

const PET_NAME = 'Bông';
const WEEK_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/** Home has 3 states: chưa chọn khóa học → đã chọn, chưa học → đang học. */
type HomeMode = 'new' | 'chosen' | 'learning';

interface Props {
  user: UserProfile;
  isActive?: boolean;
  selectedLevel: number;
  /** Learner has picked a course (HSK level) at least once. */
  courseChosen?: boolean;
  /** Last lesson the learner opened (same level as selectedLevel), to resume. */
  resumeLesson?: { level: number; page: number } | null;
  onSelectLevel: (level: number) => void;
  onSyncActivePage?: (page: number) => void;
  onNavigateTab: (tab: TabKey, subMode?: string, targetPage?: number) => void;
  onPracticeSpeakingWord: (word: VocabWord, activePage?: number) => void;
  onOpenAiChat?: (word?: VocabWord) => void;
}

interface ActiveLessonSnapshot {
  level: number;
  page: number;
  title?: string;
  learned: number;
  total: number;
  coverWord?: VocabWord;
  preview?: string;
}

function computeTargetLessonPage(levelSummary?: LevelSummary): number {
  if (!levelSummary) return 1;
  if (levelSummary.activeLessonPage && levelSummary.activeLessonPage > 0) {
    return Math.max(1, levelSummary.activeLessonPage);
  }
  const maxPage = Math.max(
    1,
    levelSummary.totalPages || Math.ceil(levelSummary.totalWords / 15)
  );
  return Math.max(
    1,
    Math.min(maxPage, Math.floor(levelSummary.learnedWords / 15) + 1)
  );
}

/** Vietnamese names put the given name last: "Nguyễn Văn Minh" → "Minh". */
function getGreetingName(user: UserProfile): string {
  const full = (user.fullName || '').trim();
  if (full && !/^học viên/i.test(full)) {
    const parts = full.split(/\s+/);
    return parts[parts.length - 1];
  }
  const handle = (user.username || '').split('@')[0].trim();
  if (handle && !/offline|guest|khach/i.test(handle)) return handle;
  return 'bạn';
}

function getCurrentWeekDates(): string[] {
  const now = new Date();
  const day = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() + (day === 0 ? -6 : 1 - day));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
  });
}

function getTodayIndex(): number {
  const day = new Date().getDay();
  return day === 0 ? 6 : day - 1;
}

/** Gentle looping bob used for the mascot & arena pets (paused when hidden). */
function useBobAnimation(enabled: boolean, duration: number, delay = 0) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!enabled) {
      value.stopAnimation();
      value.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(value, {
          toValue: 1,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(value, {
          toValue: 0,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [enabled, duration, delay, value]);
  return value;
}

export function DashboardScreen({
  user,
  isActive = true,
  selectedLevel,
  courseChosen = false,
  resumeLesson = null,
  onSelectLevel,
  onSyncActivePage,
  onNavigateTab,
  onOpenAiChat,
}: Props) {
  const { width: screenWidth } = useWindowDimensions();
  const isCompact = screenWidth < 375;
  const contentWidth = Math.min(screenWidth, 440) - (isCompact ? 28 : 32);

  // Resume the lesson the learner last opened; otherwise follow server progress
  const resumePage = resumeLesson?.level === selectedLevel ? resumeLesson.page : null;
  const resolvePage = React.useCallback((summary?: LevelSummary) =>
    resumePage ?? computeTargetLessonPage(summary), [resumePage]);

  const initialDash = peekCachedDashboard();
  const [data, setData] = useState<DashboardResponse | null>(initialDash);
  const [lessonSnap, setLessonSnap] = useState<ActiveLessonSnapshot | null>(
    () => {
      const initSummary = initialDash?.levels?.find(
        (l) => l.level === selectedLevel
      );
      const initPage = resolvePage(initSummary);
      const cachedLesson = peekCachedLesson(selectedLevel, initPage);
      if (!cachedLesson?.words?.length) return null;
      return {
        level: selectedLevel,
        page: initPage,
        title: cachedLesson.lessonTitle,
        learned: cachedLesson.words.filter((w) => w.learned).length,
        total: cachedLesson.words.length,
        coverWord: cachedLesson.words[0],
        preview: cachedLesson.words.slice(0, 3).map((w) => w.hanzi).join(' · '),
      };
    }
  );
  const [nextWord, setNextWord] = useState<VocabWord | null>(null);
  const [loading, setLoading] = useState(!initialDash);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [motionPaused, setMotionPaused] = useState(false);
  const [petSaysHello, setPetSaysHello] = useState(false);
  const [levelSheetOpen, setLevelSheetOpen] = useState(false);
  const [bongHouseOpen, setBongHouseOpen] = useState(false);
  const [bong, setBong] = useState<BongProgressState>(() =>
    peekBongProgress(user?.id || 0)
  );

  useEffect(() => {
    void hydrateBongProgress(user).then(setBong);
    return subscribeBongProgress(() =>
      setBong(peekBongProgress(user?.id || 0))
    );
  }, [user]);

  const syncPageRef = useRef(onSyncActivePage);
  React.useLayoutEffect(() => { syncPageRef.current = onSyncActivePage; });
  const helloTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => mounted && setReduceMotion(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      (v: boolean) => setReduceMotion(v)
    );
    return () => {
      mounted = false;
      sub?.remove?.();
      if (helloTimerRef.current) clearTimeout(helloTimerRef.current);
    };
  }, []);

  const animate = isActive && !reduceMotion && !motionPaused;
  const petBob = useBobAnimation(animate, 1400);
  const foxBob = useBobAnimation(animate, 1100);
  const wolfBob = useBobAnimation(animate, 1100, 550);
  const [helloPop] = useState(() => new Animated.Value(0));

  const loadLessonFor = React.useCallback(async (dash: DashboardResponse, isLive: () => boolean) => {
    const levelSummary = dash.levels.find((l) => l.level === selectedLevel);
    const targetPage = resolvePage(levelSummary);
    syncPageRef.current?.(targetPage);
    prefetchTabBundle(user, selectedLevel, targetPage);
    const lesson = await fetchLesson(user, selectedLevel, targetPage);
    if (!isLive()) return;
    setNextWord(lesson.words.find((w) => !w.learned) || lesson.words[0] || null);
    setLessonSnap({
      level: selectedLevel,
      page: targetPage,
      title: lesson.lessonTitle,
      learned: lesson.words.filter((w) => w.learned).length,
      total: lesson.words.length,
      coverWord: lesson.words[0],
      preview: lesson.words.slice(0, 3).map((w) => w.hanzi).join(' · '),
    });
  }, [user, selectedLevel, resolvePage]);

  useEffect(() => {
    // Hidden tabs stay mounted. Only Home may select its suggested page while visible.
    if (!isActive) return;
    let active = true;
    (async () => {
      setLoadError(null);
      try {
        const dash = await fetchDashboard(user);
        if (!active) return;
        setData(dash);
        try {
          await loadLessonFor(dash, () => active);
        } catch {
          // Home stays usable even if the secondary lesson call fails
        }
      } catch (err: any) {
        if (!active) return;
        setLoadError(
          err?.message ||
            'Không thể tải dữ liệu hôm nay. Kiểm tra kết nối mạng rồi thử lại nhé.'
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isActive, user, reloadTick, loadLessonFor]);

  const weekDates = useMemo(() => getCurrentWeekDates(), []);
  const studiedSet = useMemo(
    () => new Set(data?.studiedDates || []),
    [data?.studiedDates]
  );

  if (loading && !data) {
    return (
      <View style={styles.root}>
        <View style={styles.skeletonContainer}>
          <AppSkeletonLoader rows={4} showHero label="Đang tải trang chủ…" />
        </View>
      </View>
    );
  }

  if (!data && loadError) {
    return (
      <View style={[styles.root, styles.stateCenter]}>
        <AppErrorState
          title="Chưa tải được trang chủ"
          message={loadError}
          onRetry={() => setReloadTick((prev) => prev + 1)}
        />
      </View>
    );
  }

  const levels = data?.levels || [];
  const currentSummary: LevelSummary = levels.find(
    (l) => l.level === selectedLevel
  ) || {
    level: selectedLevel,
    title: `HSK ${selectedLevel}`,
    totalWords: 0,
    totalPages: 1,
    learnedWords: 0,
    activeLessonPage: 1,
  };

  const activePage = resolvePage(currentSummary);
  const snap =
    lessonSnap && lessonSnap.level === selectedLevel && lessonSnap.page === activePage
      ? lessonSnap
      : null;
  const rawTopic = snap?.title || currentSummary.activeLessonTitle || '';
  const cleanTopic = rawTopic.replace(/^Bài\s+\d+\s*[:·-]\s*/i, '').trim();
  // Generic offline titles ("Từ vựng HSK 1") → show the lesson's first words like the roadmap
  const lessonTopic =
    cleanTopic && !/^từ vựng hsk/i.test(cleanTopic)
      ? cleanTopic
      : snap?.preview || cleanTopic || `Bài học ${activePage}`;
  const lessonTotal = snap?.total || currentSummary.activeLessonTotal || 15;
  const lessonLearned = Math.min(
    lessonTotal,
    snap?.learned ?? currentSummary.activeLessonLearned ?? 0
  );
  const lessonPct = lessonTotal > 0 ? Math.round((lessonLearned / lessonTotal) * 100) : 0;
  const lessonDone = lessonTotal > 0 && lessonLearned >= lessonTotal;

  const anyProgress = levels.some((l) => l.learnedWords > 0);
  const levelProgress = currentSummary.learnedWords > 0 || lessonLearned > 0;
  const mode: HomeMode =
    resumeLesson || levelProgress
      ? 'learning'
      : courseChosen || anyProgress
        ? 'chosen'
        : 'new';

  const streakDays = data?.streakDays ?? user.streakDays ?? 0;
  const learnedToday = Boolean(data?.learnedToday);
  const greetingName = getGreetingName(user);
  const todayIdx = getTodayIndex();
  const focusWord: VocabWord | undefined = nextWord || undefined;

  const bongLevelMeta = getBongLevelMeta(bong.bongXp);
  const equippedAcc = getEquippedAccessoryMeta(bong);

  const petLine = petSaysHello
    ? '你好！nǐ hǎo — nghĩa là "Xin chào" đó!'
    : mode === 'new'
      ? 'Chọn một khóa học để mình cùng bắt đầu nhé!'
      : mode === 'chosen'
        ? `Bắt đầu Bài 1 HSK ${selectedLevel} thôi nào!`
        : learnedToday
          ? `Hôm nay bạn học rồi, giỏi quá! Bông Lv.${bongLevelMeta.level} đang cổ vũ bạn!`
          : lessonDone
            ? `Bài ${activePage} xong rồi! Sang bài tiếp theo kiếm thêm ⭐ nhé!`
            : `Học tiếp Bài ${activePage} nhé, còn ${lessonTotal - lessonLearned} từ thôi!`;

  const handlePetTap = () => {
    speakChinese('你好', false);
    setPetSaysHello(true);
    helloPop.setValue(0);
    Animated.spring(helloPop, {
      toValue: 1,
      friction: 4,
      tension: 140,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(() => helloPop.setValue(0));
    if (helloTimerRef.current) clearTimeout(helloTimerRef.current);
    helloTimerRef.current = setTimeout(() => setPetSaysHello(false), 4000);
  };

  const continueLesson = () =>
    lessonDone
      ? onNavigateTab('vocab', 'study', activePage + 1)
      : onNavigateTab('vocab', 'study', activePage);

  const courseImageHeight = Math.round(contentWidth * 0.5);
  const arenaImageHeight = Math.round(contentWidth * 0.52);
  const arenaPetSize = Math.round(Math.min(150, contentWidth * 0.36));
  const petAvatarSize = isCompact ? 62 : 70;

  const petTranslate = petBob.interpolate({ inputRange: [0, 1], outputRange: [0, -3] });
  const petScale = helloPop.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 1.12, 1],
  });
  const foxTranslate = foxBob.interpolate({ inputRange: [0, 1], outputRange: [0, -7] });
  const wolfTranslate = wolfBob.interpolate({ inputRange: [0, 1], outputRange: [0, -7] });

  const courseSubtitle =
    mode === 'new' ? 'Chọn lộ trình từ HSK 1 đến HSK 6' : `HSK ${selectedLevel} · Xem lộ trình`;

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isCompact && styles.scrollContentCompact,
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Header: brand + ⭐ Nhà của Bông + avatar (→ Cá nhân) */}
        <View style={styles.headerRow}>
          <View style={styles.brandRow}>
            <MocNguBookSproutIcon size={24} />
            <Text style={styles.brandText}>Mộc Ngữ</Text>
          </View>
          <View style={styles.headerActionsRight}>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.bongStarPill}
              hitSlop={HitSlop.sm}
              onPress={() => setBongHouseOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Nhà của Bông cấp ${bongLevelMeta.level}, đang có ${bong.stars} sao. Chạm để chăm Bông và nâng cấp`}
            >
              <Text style={styles.bongStarPillText}>
                ⭐ {bong.stars} · Lv.{bongLevelMeta.level}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.avatarBtn}
              hitSlop={HitSlop.sm}
              onPress={() => onNavigateTab('profile')}
              accessibilityRole="button"
              accessibilityLabel="Mở trang cá nhân và cài đặt"
            >
              <Text style={styles.avatarInitial}>
                {(greetingName === 'bạn' ? 'M' : greetingName.charAt(0)).toUpperCase()}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. Greeting row: linh thú vẫy tay + "Chào Minh!" + [HSK X] */}
        <View style={styles.greetRow}>
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={handlePetTap}
            style={styles.petAvatarOuter}
            accessibilityRole="button"
            accessibilityLabel={`Linh thú ${PET_NAME} đang vẫy tay chào. Chạm để nghe 你好, xin chào`}
          >
            <View
              style={[
                styles.petAvatar,
                { width: petAvatarSize, height: petAvatarSize, borderRadius: petAvatarSize / 2 },
              ]}
            >
              <Animated.Image
                source={PET_WAVE}
                resizeMode="cover"
                style={{
                  position: 'absolute',
                  top: -2,
                  left: 0,
                  width: petAvatarSize,
                  height: Math.round(petAvatarSize * 1.34),
                  transform: [{ translateY: petTranslate }, { scale: petScale }],
                }}
              />
            </View>
            {equippedAcc.id !== 'scarf_red' ? (
              <View style={styles.petAccFloatBadge}>
                <Text style={styles.petAccFloatEmoji}>{equippedAcc.emoji}</Text>
              </View>
            ) : null}
          </TouchableOpacity>

          <View style={styles.greetTextCol}>
            <Text
              style={[styles.greetTitle, isCompact && styles.greetTitleCompact]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              Chào {greetingName}!
            </Text>
            <Text style={styles.petLine} numberOfLines={2}>
              <Text style={styles.petName}>🐾 {PET_NAME}: </Text>
              {petLine}
            </Text>
          </View>

          {mode !== 'new' ? (
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.hskChip}
              hitSlop={HitSlop.sm}
              onPress={() => setLevelSheetOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Đang học HSK ${selectedLevel}. Chạm để xem lộ trình và đổi khóa học`}
            >
              <Text style={styles.hskChipText}>HSK {selectedLevel}</Text>
              <View style={levelSheetOpen ? styles.chevronOpen : undefined}>
                <ChevronDownIcon size={13} color={Zen.primaryPressed} />
              </View>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* 3. Weekly streak */}
        <View style={styles.streakCard}>
          <View style={styles.streakDaysCol}>
            <Text style={styles.cardLabel}>Chuỗi học trong tuần</Text>
            <View style={styles.weekRow}>
              {WEEK_LABELS.map((label, idx) => {
                const done = studiedSet.has(weekDates[idx]);
                const isToday = idx === todayIdx;
                return (
                  <View
                    key={label}
                    style={styles.dayCol}
                    accessibilityLabel={`${label}${done ? ', đã học' : ', chưa học'}${isToday ? ', hôm nay' : ''}`}
                  >
                    <Text style={[styles.dayLabel, isToday && styles.dayLabelToday]}>
                      {label}
                    </Text>
                    <View
                      style={[
                        styles.dayDot,
                        done && styles.dayDotDone,
                        !done && isToday && styles.dayDotToday,
                      ]}
                    >
                      {done ? <Text style={styles.dayCheck}>✓</Text> : null}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
          <View
            style={styles.flameBadge}
            accessibilityLabel={`Chuỗi ${streakDays} ngày học liên tiếp`}
          >
            <FlameIcon size={22} color={Zen.coral} />
            <Text style={styles.flameCount}>{streakDays}</Text>
            <Text style={styles.flameUnit}>ngày</Text>
          </View>
        </View>

        {/* 4. Search → Học tập (tra từ) + Dịch thuật nhanh */}
        <View style={styles.searchTranslateRow}>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.searchBar, { flex: 1 }]}
            onPress={() => onNavigateTab('vocab', 'search')}
            accessibilityRole="search"
            accessibilityLabel="Tra từ điển Hán ngữ, Pinyin, bộ thủ"
          >
            <SearchIcon size={19} color={Zen.inkMuted} />
            <Text style={styles.searchPlaceholder} numberOfLines={1}>
              Tra từ điển...
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.translateQuickBtn}
            onPress={() => onNavigateTab('practice', 'translate')}
            accessibilityRole="button"
            accessibilityLabel="Mở Dịch thuật Trung Việt"
          >
            <Text style={styles.translateQuickGlyph}>文A</Text>
            <Text style={styles.translateQuickLabel}>Dịch thuật</Text>
          </TouchableOpacity>
        </View>

        {/* 5a. Đang học: thẻ tiếp tục bài + khóa học thu gọn */}
        {mode === 'learning' ? (
          <>
            <View style={styles.continueCard}>
              <View style={styles.continueTopRow}>
                <View style={styles.continueTextCol}>
                  <Text style={styles.continueEyebrow} numberOfLines={1}>
                    HSK {selectedLevel} · Bài {activePage} ·{' '}
                    {lessonDone ? 'Đã hoàn thành' : 'Đang học'}
                  </Text>
                  <Text style={styles.continueTitle} numberOfLines={2}>
                    {lessonTopic}
                  </Text>
                  <Text style={styles.continueMeta}>
                    Đã thuộc {lessonLearned}/{lessonTotal} từ
                  </Text>
                </View>
                <View style={styles.continueThumb}>
                  <LessonCoverThumb
                    courseOrLevel={selectedLevel}
                    page={activePage}
                    title={lessonTopic}
                    size={isCompact ? 64 : 72}
                  />
                </View>
              </View>

              <View
                style={styles.continueTrack}
                accessibilityLabel={`Tiến độ bài ${lessonPct} phần trăm`}
              >
                <View
                  style={[
                    styles.continueFill,
                    { width: `${lessonLearned > 0 ? Math.max(4, lessonPct) : 0}%` },
                  ]}
                />
              </View>

              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.continueBtn}
                onPress={continueLesson}
                accessibilityRole="button"
                accessibilityLabel={
                  lessonDone ? `Học bài ${activePage + 1}` : `Tiếp tục học bài ${activePage}`
                }
              >
                <Text style={styles.continueBtnText}>
                  {lessonDone ? 'Học bài tiếp theo' : 'Tiếp tục học'}
                </Text>
                <ArrowRightIcon size={17} color={Zen.primaryPressed} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.88}
              style={styles.courseRowCard}
              onPress={() => onNavigateTab('vocab', 'roadmap')}
              accessibilityRole="button"
              accessibilityLabel={`Khóa học HSK ${selectedLevel}. Xem lộ trình`}
            >
              <View style={styles.courseIconSoft}>
                <GraduationCapIcon size={21} color={Zen.primary} />
              </View>
              <View style={styles.courseTextCol}>
                <Text style={styles.featureTitle}>Khóa học</Text>
                <Text style={styles.featureDesc}>{courseSubtitle}</Text>
              </View>
              <ChevronRightIcon size={18} color={Zen.inkSubtle} />
            </TouchableOpacity>
          </>
        ) : (
          /* 5b. Chưa chọn / đã chọn chưa học: thẻ khóa học lớn có ảnh */
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.featureCard}
            onPress={() => onNavigateTab('vocab', 'roadmap')}
            accessibilityRole="button"
            accessibilityLabel={`Khóa học. ${courseSubtitle}`}
          >
            <View style={{ height: courseImageHeight }}>
              <Image source={HOME_LANDSCAPE} style={styles.coverImage} resizeMode="cover" />
            </View>
            <View style={styles.courseInfoRow}>
              <View style={styles.courseIconBox}>
                <GraduationCapIcon size={22} color={Zen.onPrimary} />
              </View>
              <View style={styles.courseTextCol}>
                <Text style={styles.featureTitle}>Khóa học</Text>
                <Text style={styles.featureDesc} numberOfLines={2}>
                  {courseSubtitle}
                </Text>
              </View>
              <ChevronRightIcon size={18} color={Zen.inkSubtle} />
            </View>
          </TouchableOpacity>
        )}

        <ReviewLink user={user} open={() => onNavigateTab('practice', 'review')} />

        {/* 6. Arena card (+ nút dừng/chạy chuyển động) */}
        <View>
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.featureCard}
            onPress={() => onNavigateTab('arena')}
            accessibilityRole="button"
            accessibilityLabel="Đấu trường linh thú. Vào lộ trình vượt màn"
          >
            <View style={[styles.arenaStage, { height: arenaImageHeight }]}>
              <Image source={ARENA_COURT} style={styles.coverImage} resizeMode="cover" />
              <Animated.Image
                source={PET_FIREFOX}
                resizeMode="contain"
                style={[
                  styles.arenaPet,
                  styles.arenaPetLeft,
                  {
                    width: arenaPetSize,
                    height: arenaPetSize,
                    transform: [{ translateY: foxTranslate }],
                  },
                ]}
              />
              <Animated.Image
                source={PET_ICEWOLF}
                resizeMode="contain"
                style={[
                  styles.arenaPet,
                  styles.arenaPetRight,
                  {
                    width: arenaPetSize,
                    height: arenaPetSize,
                    transform: [{ translateY: wolfTranslate }],
                  },
                ]}
              />
            </View>
            <View style={styles.arenaInfo}>
              <Text style={styles.featureTitle}>Đấu trường linh thú</Text>
              <Text style={styles.featureDesc}>
                Trả lời câu hỏi để linh thú ra đòn, vượt màn và nhận sao.
              </Text>
              <View style={styles.arenaLinkRow}>
                <Text style={styles.arenaLinkText}>Vào đấu trường</Text>
                <ArrowRightIcon size={16} color={Zen.primary} />
              </View>
            </View>
          </TouchableOpacity>

          {!reduceMotion ? (
            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.motionToggle}
              hitSlop={HitSlop.md}
              onPress={() => setMotionPaused((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={motionPaused ? 'Chạy chuyển động linh thú' : 'Dừng chuyển động linh thú'}
            >
              {motionPaused ? (
                <PlayIcon size={14} color="#FFFFFF" />
              ) : (
                <View style={styles.pauseGlyph}>
                  <View style={styles.pauseBar} />
                  <View style={styles.pauseBar} />
                </View>
              )}
            </TouchableOpacity>
          ) : null}
        </View>
      </ScrollView>

      {/* 7. Floating AI tutor */}
      <TouchableOpacity
        activeOpacity={0.88}
        style={styles.fabWrap}
        onPress={() =>
          onOpenAiChat ? onOpenAiChat(focusWord) : onNavigateTab('chat')
        }
        accessibilityRole="button"
        accessibilityLabel="Mở Gia sư AI"
      >
        <View style={styles.fabCircle}>
          <AiChatIcon size={24} color={Zen.onPrimary} />
        </View>
        <View style={styles.fabLabel}>
          <Text style={styles.fabLabelText}>Gia sư AI</Text>
        </View>
      </TouchableOpacity>

      {/* HSK chip → dropdown "Lộ trình HSK X" (timeline of lessons) */}
      <HomeRoadmapDropdown
        visible={levelSheetOpen}
        onClose={() => setLevelSheetOpen(false)}
        user={user}
        activeLevel={selectedLevel}
        activePage={activePage}
        levels={levels}
        onOpenLesson={(lv, pg) => {
          setLevelSheetOpen(false);
          onSelectLevel(lv);
          onNavigateTab('vocab', 'study', pg);
        }}
      />

      {/* Nhà của Bông & Nâng cấp linh thú */}
      <BongHouseModal
        visible={bongHouseOpen}
        user={user}
        initialTab="bong"
        onClose={() => setBongHouseOpen(false)}
      />
    </View>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#0C3B28',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
  },
  android: { elevation: 2 },
  default: {},
});

const fabShadow = Platform.select({
  ios: {
    shadowColor: '#084C37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
  },
  android: { elevation: 6 },
  default: {},
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Zen.canvas,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: ZenSpace.lg,
    paddingTop: ZenSpace.md,
    paddingBottom: 104,
    gap: 14,
  },
  scrollContentCompact: {
    paddingHorizontal: 14,
    gap: 12,
  },
  skeletonContainer: {
    flex: 1,
    paddingTop: ZenSpace.xl,
  },
  stateCenter: {
    justifyContent: 'center',
  },

  // 1. Header
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ZenSpace.sm,
  },
  brandText: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    color: Zen.ink,
  },
  headerActionsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bongStarPill: {
    minHeight: 36,
    paddingHorizontal: 11,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bongStarPillText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: '#92400E',
  },
  avatarBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Zen.primarySoft,
    borderWidth: 1,
    borderColor: Zen.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    color: Zen.primary,
  },

  // 2. Greeting row
  greetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  petAvatarOuter: {
    position: 'relative',
  },
  petAvatar: {
    overflow: 'hidden',
    backgroundColor: '#DCEBFA',
    borderWidth: 2,
    borderColor: Zen.surface,
    ...cardShadow,
  },
  petAccFloatBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  petAccFloatEmoji: {
    fontSize: 13,
    lineHeight: 16,
  },
  greetTextCol: {
    flex: 1,
    gap: 2,
  },
  greetTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
    color: Zen.ink,
  },
  greetTitleCompact: {
    fontSize: 24,
    lineHeight: 30,
  },
  petLine: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: Zen.inkMuted,
  },
  petName: {
    fontWeight: '800',
    color: Zen.primary,
  },
  hskChip: {
    minHeight: 36,
    paddingHorizontal: 12,
    flexDirection: 'row',
    gap: 4,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  hskChipText: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  chevronOpen: {
    transform: [{ rotate: '180deg' }],
  },

  // 3. Weekly streak
  streakCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ZenSpace.md,
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.lg,
    borderWidth: 1,
    borderColor: Zen.border,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  streakDaysCol: {
    flex: 1,
    gap: 10,
  },
  cardLabel: {
    ...ZenType.label,
    color: Zen.ink,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayCol: {
    alignItems: 'center',
    gap: 6,
    minWidth: 28,
  },
  dayLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: Zen.inkSubtle,
  },
  dayLabelToday: {
    color: Zen.coralInk,
    fontWeight: '800',
  },
  dayDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: Zen.border,
    backgroundColor: Zen.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDotDone: {
    backgroundColor: Zen.primarySoft,
    borderColor: Zen.primary,
  },
  dayDotToday: {
    borderColor: Zen.coral,
    borderWidth: 2,
  },
  dayCheck: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '800',
    color: Zen.primary,
  },
  flameBadge: {
    width: 56,
    paddingVertical: 8,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.coralSoft,
    borderWidth: 1,
    borderColor: '#F7D5C8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flameCount: {
    fontSize: 17,
    lineHeight: 21,
    fontWeight: '800',
    color: Zen.coralInk,
  },
  flameUnit: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '700',
    color: Zen.coralInk,
  },

  // 4. Search + Quick Translate
  searchTranslateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  searchBar: {
    minHeight: 50,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  searchPlaceholder: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
    color: Zen.inkSubtle,
  },
  translateQuickBtn: {
    minHeight: 50,
    borderRadius: ZenRadius.md,
    backgroundColor: '#EFEAFE',
    borderWidth: 1,
    borderColor: '#C4B5FD',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 13,
  },
  translateQuickGlyph: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '900',
    color: '#6D3FE8',
  },
  translateQuickLabel: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
    color: '#4C1D95',
  },

  // 5a. Continue lesson card (dark jade)
  continueCard: {
    backgroundColor: '#0E4A36',
    borderRadius: ZenRadius.xl,
    padding: 16,
    gap: 14,
    ...cardShadow,
  },
  continueTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  continueTextCol: {
    flex: 1,
    gap: 4,
  },
  continueEyebrow: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: '#9FE3C2',
  },
  continueTitle: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  continueMeta: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: '#D3EEE1',
  },
  continueThumb: {
    borderRadius: 16,
    padding: 3,
    backgroundColor: '#FFF6E5',
  },
  continueTrack: {
    height: 6,
    borderRadius: ZenRadius.pill,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  continueFill: {
    height: '100%',
    borderRadius: ZenRadius.pill,
    backgroundColor: '#8EE0B8',
  },
  continueBtn: {
    minHeight: 50,
    borderRadius: ZenRadius.md,
    backgroundColor: '#F4FBF7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  continueBtnText: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  courseRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.lg,
    borderWidth: 1,
    borderColor: Zen.border,
  },
  courseIconSoft: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Zen.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // 5b–6. Feature cards
  featureCard: {
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.xl,
    borderWidth: 1,
    borderColor: Zen.border,
    overflow: 'hidden',
    ...cardShadow,
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  courseInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  courseIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Zen.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseTextCol: {
    flex: 1,
    gap: 2,
  },
  featureTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    color: Zen.ink,
  },
  featureDesc: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    color: Zen.inkMuted,
  },
  arenaStage: {
    overflow: 'hidden',
  },
  arenaPet: {
    position: 'absolute',
    bottom: 2,
  },
  arenaPetLeft: {
    left: '6%',
  },
  arenaPetRight: {
    right: '6%',
  },
  arenaInfo: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 6,
  },
  arenaLinkRow: {
    marginTop: 4,
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  arenaLinkText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: Zen.primary,
  },
  motionToggle: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(17,46,34,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseGlyph: {
    flexDirection: 'row',
    gap: 4,
  },
  pauseBar: {
    width: 4,
    height: 13,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },

  // 7. Floating AI tutor
  fabWrap: {
    position: 'absolute',
    right: 16,
    bottom: 14,
    alignItems: 'center',
    gap: 4,
  },
  fabCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Zen.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: Zen.surface,
    ...fabShadow,
  },
  fabLabel: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
  },
  fabLabelText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
    color: Zen.ink,
  },

  // HSK sheet
  modalBackdrop: {
    flex: 1,
    backgroundColor: Zen.overlay,
    justifyContent: 'flex-end',
  },
  backdropDismiss: {
    flex: 1,
  },
  sheet: {
    backgroundColor: Zen.surface,
    borderTopLeftRadius: ZenRadius.xl,
    borderTopRightRadius: ZenRadius.xl,
    paddingHorizontal: ZenSpace.lg,
    paddingTop: 10,
    paddingBottom: ZenSpace.xxl,
    maxHeight: '78%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Zen.borderStrong,
    alignSelf: 'center',
    marginBottom: ZenSpace.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: ZenSpace.md,
  },
  sheetTitle: {
    ...ZenType.title,
    color: Zen.ink,
  },
  sheetCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Zen.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: {
    maxHeight: 420,
  },
  levelList: {
    gap: ZenSpace.sm,
    paddingBottom: ZenSpace.xs,
  },
  levelRowCard: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ZenSpace.md,
    backgroundColor: Zen.surfaceSubtle,
    borderRadius: ZenRadius.md,
    borderWidth: 1,
    borderColor: Zen.border,
    paddingHorizontal: ZenSpace.md,
    paddingVertical: 10,
  },
  levelRowCardActive: {
    backgroundColor: Zen.primarySoft,
    borderColor: Zen.primary,
  },
  levelBadge: {
    minWidth: 56,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelBadgeText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
  },
  levelInfoCol: {
    flex: 1,
    gap: 2,
  },
  levelNameText: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '700',
    color: Zen.ink,
  },
  levelCountMeta: {
    ...ZenType.caption,
    color: Zen.inkMuted,
  },
});

import { useLessonCatalog } from '../courses/useLessonCatalog';
import { OFFLINE_VOCAB_BY_LEVEL } from '../../data/offlineVocab';
import { BASIC_COURSE_TITLE, BASIC_LESSONS } from '../../data/basicCourse';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutAnimation,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
  useWindowDimensions,
} from 'react-native';
import { Gloss, Meter } from '../../components/Gloss';
import { LearnerBar } from '../../components/LearnerBar';
import { Cap } from '../../components/StudyIcons';
import { NotebookPenIcon } from '../../components/HomeIcons';
import { HitSlop, Zen, ZenRadius } from '../../theme';
import { UserProfile } from '../../types';
import {
  peekCachedDashboard,
} from '../../services/api';
import {
  AppErrorState,
  AppSkeletonLoader,
} from '../../components/feedback/AppStateViews';
import {
  BookOpenIcon,
  BackArrowIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  MocNguBookSproutIcon,
  SearchIcon,
} from '../../components/Icons';
import {
  CourseMeta,
  HSK_COURSES,
  SPECIALTY_COURSES,
  getSpecialtyCatalog,
  getSpecialtyTotals,
  isSpecialtyCourse,
} from './courseCatalog';
import { CourseTileIcon, CrownSvg } from './CourseTileIcons';
import { LessonTimelineRow } from './LessonTimeline';
import {
  hydrateUserSrs,
  peekDueSrsItems,
  subscribeSrsUpdates,
} from '../vocab/mobileGuidedSession';
import { getStageApplicationScenario } from '../vocab/roleplayScenarios';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const PREVIEW_COUNT = 5;

function formatViNumber(value: number): string {
  const n = Math.max(0, Math.round(value));
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export interface CourseCatalogViewProps {
  user: UserProfile;
  /** HSK level & page currently being studied. */
  hskLevel: number;
  hskPage: number;
  /** Specialty course + lesson last opened (if any). */
  activeSpecialty: { courseId: number; page: number } | null;
  specialtyLearned: Set<number>;
  onBack?: () => void;
  onOpenProfile: () => void;
  onSelectHskCourse?: (level: number) => void;
  onOpenHskLesson: (level: number, page: number) => void;
  onOpenSpecialtyLesson: (courseId: number, page: number) => void;
  onOpenBasicCourse: () => void;
  onOpenSearch: () => void;
  onOpenNotebook: () => void;
}

export function CourseCatalogView({
  user,
  hskLevel,
  hskPage,
  activeSpecialty,
  specialtyLearned,
  onBack,
  onSelectHskCourse,
  onOpenHskLesson,
  onOpenSpecialtyLesson,
  onOpenBasicCourse,
  onOpenSearch,
  onOpenNotebook,
  onOpenProfile,
}: CourseCatalogViewProps) {
  const { width: screenWidth } = useWindowDimensions();
  const isNarrow = screenWidth < 375;

  const [expandedId, setExpandedId] = useState<number | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [showAll, setShowAll] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [, setSrsTick] = useState(0);
  const [panelAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    void hydrateUserSrs(user);
    return subscribeSrsUpdates(() => setSrsTick((n) => n + 1));
  }, [user]);

  const dashLevels = peekCachedDashboard()?.levels || [];

  const { catalog: hskCatalog, loading, error } = useLessonCatalog(
    user, expandedId ?? hskLevel, expandedId != null && !isSpecialtyCourse(expandedId),
    dashLevels.find(l => l.level === expandedId)?.totalPages || 28, reloadKey
  );

  useEffect(() => {
    if (expandedId == null) return;
    panelAnim.stopAnimation();
    panelAnim.setValue(0);
    Animated.timing(panelAnim, {
      toValue: 1,
      duration: 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [expandedId, panelAnim]);

  const toggleCourse = (id: number) => {
    if (Platform.OS !== 'web') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setShowAll(false);
    const willExpand = expandedId !== id;
    setExpandedId(willExpand ? id : null);
    if (willExpand && !isSpecialtyCourse(id)) {
      onSelectHskCourse?.(id);
    }
  };

  const progressOf = (course: CourseMeta) => {
    if (isSpecialtyCourse(course.id)) {
      const sp = getSpecialtyTotals(course.id, specialtyLearned);
      return {
        learned: sp.learned,
        totalWords: sp.total || course.defaultWords,
        totalLessons: course.defaultLessons,
      };
    }
    const s = dashLevels.find((l) => l.level === course.id);
    const totalWords = s?.totalWords || OFFLINE_VOCAB_BY_LEVEL[course.id].length;
    const totalLessons = s?.totalPages || (course.id === 1 ? 21 : Math.ceil(totalWords / 15));
    return {
      learned: s?.learnedWords ?? 0,
      totalWords,
      totalLessons,
    };
  };

  const renderPanel = (course: CourseMeta) => {
    const specialty = isSpecialtyCourse(course.id);
    const catalog = specialty
      ? getSpecialtyCatalog(course.id, specialtyLearned)
      : hskCatalog;
    const currentPage = specialty
      ? activeSpecialty?.courseId === course.id
        ? activeSpecialty.page
        : 0
      : course.id === hskLevel
        ? hskPage
        : 0;
    const currentIdx = Math.max(
      0,
      catalog.findIndex((c) => c.page === currentPage)
    );
    const start = Math.max(
      0,
      Math.min(currentIdx - 1, catalog.length - PREVIEW_COUNT)
    );
    const visible =
      showAll || catalog.length <= PREVIEW_COUNT + 1
        ? catalog
        : catalog.slice(start, start + PREVIEW_COUNT);
    const totals = catalog.reduce(
      (acc, c) => ({
        learned: acc.learned + c.learnedWords,
        total: acc.total + c.totalWords,
      }),
      { learned: 0, total: 0 }
    );
    const translateY = panelAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [-8, 0],
    });

    return (
      <Animated.View
        key={`panel-${course.id}`}
        style={[
          styles.panelWrap,
          { opacity: panelAnim, transform: [{ translateY }] },
        ]}
      >
        <View style={[styles.panel, { borderColor: course.color }]}>
          <View style={styles.panelTopRow}>
            <View style={styles.brandCoursePill}>
              <MocNguBookSproutIcon size={17} />
              <Text style={styles.brandCoursePillText}>
                Mộc Ngữ · {course.name}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.panelCloseBtn}
              hitSlop={HitSlop.sm}
              onPress={() => toggleCourse(course.id)}
              accessibilityRole="button"
              accessibilityLabel={`Thu gọn lộ trình ${course.fullName}`}
            >
              <CloseIcon size={16} color={Zen.inkMuted} />
            </TouchableOpacity>
          </View>

          <Text style={styles.panelTitle}>Lộ trình {course.fullName}</Text>
          <Text style={styles.panelSub}>
            {catalog.length > 0
              ? `${catalog.length} bài · ${totals.learned}/${totals.total} từ đã thuộc`
              : course.subtitle}
          </Text>

          {!specialty && loading && catalog.length === 0 ? (
            <AppSkeletonLoader
              rows={3}
              showHero={false}
              label="Đang tải lộ trình…"
            />
          ) : !specialty && error && catalog.length === 0 ? (
            <AppErrorState
              title="Chưa tải được lộ trình"
              message={error}
              onRetry={() => setReloadKey((k) => k + 1)}
            />
          ) : (
            <View style={styles.timeline}>
              {visible.map((item, vIdx) => {
                const idx = catalog.indexOf(item);
                const prevVisible = vIdx > 0 ? visible[vIdx - 1] : null;
                const isNewStage =
                  Boolean(item.stageLabel) &&
                  (!prevVisible || prevVisible.stageLabel !== item.stageLabel);
                let stageProgressText: string | undefined;
                if (isNewStage && item.stageLabel) {
                  const stageItems = catalog.filter(
                    (c) => c.stageLabel === item.stageLabel
                  );
                  const stLearned = stageItems.reduce(
                    (s, c) => s + (c.learnedWords || 0),
                    0
                  );
                  const stTotal = stageItems.reduce(
                    (s, c) => s + (c.totalWords || 0),
                    0
                  );
                  stageProgressText = `${stageItems.length} bài · ${stLearned}/${stTotal} từ`;
                }
                const dueSrs = peekDueSrsItems(
                  user?.id || 0,
                  course.id,
                  item.page
                ).length;
                return (
                  <LessonTimelineRow
                    key={`${course.id}-${item.page}`}
                    item={item}
                    isFirst={idx === 0}
                    isLast={idx === catalog.length - 1}
                    isCurrent={item.page === currentPage}
                    thumbLevel={course.id}
                    showStageHeader={isNewStage}
                    stageProgressText={stageProgressText}
                    dueReviewCount={dueSrs}
                    hasStageDialogue={Boolean(
                      getStageApplicationScenario(course.id, item.page)
                    )}
                    accent={course.color}
                    onPress={(pg) =>
                      specialty
                        ? onOpenSpecialtyLesson(course.id, pg)
                        : onOpenHskLesson(course.id, pg)
                    }
                  />
                );
              })}
            </View>
          )}

          {catalog.length > visible.length ||
          (showAll && catalog.length > PREVIEW_COUNT + 1) ? (
            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.showAllBtn}
              onPress={() => {
                if (Platform.OS !== 'web') {
                  LayoutAnimation.configureNext(
                    LayoutAnimation.Presets.easeInEaseOut
                  );
                }
                setShowAll((v) => !v);
              }}
              accessibilityRole="button"
            >
              <Text style={styles.showAllText}>
                {showAll ? 'Thu gọn' : `Xem tất cả ${catalog.length} bài`}
              </Text>
              <View style={showAll ? styles.rotate180 : undefined}>
                <ChevronDownIcon size={14} color={Zen.primary} />
              </View>
            </TouchableOpacity>
          ) : null}
        </View>
      </Animated.View>
    );
  };

  const advanced = SPECIALTY_COURSES.find((course) => course.id === expandedId);
  return (
    <View style={styles.root}>
      <Gloss colors={['#E6E6FF', '#F6F7FF', '#F0F1FF']} />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <LearnerBar user={user} onProfile={onOpenProfile} />
        <View style={styles.titleRow}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={
              expandedId ? 'Thu gọn lộ trình' : 'Về Trang chủ'
            }
            style={styles.tool}
            onPress={() => (expandedId ? setExpandedId(null) : onBack?.())}
          >
            <BackArrowIcon size={19} color="#404A79" />
          </TouchableOpacity>
          <View style={styles.title}>
            <Cap color="#394174" size={36} />
            <Text style={styles.heading}>Khóa học</Text>
          </View>
          <View style={styles.tools}>
            <TouchableOpacity
              style={styles.tool}
              accessibilityRole="button"
              accessibilityLabel="Tra từ vựng"
              onPress={onOpenSearch}
            >
              <SearchIcon size={19} color="#404A79" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.tool}
              accessibilityRole="button"
              accessibilityLabel="Sổ tay"
              onPress={onOpenNotebook}
            >
              <NotebookPenIcon size={19} color="#404A79" />
            </TouchableOpacity>
          </View>
        </View>
        <Text style={styles.subtitle}>
          Chọn khóa học phù hợp với mục tiêu của bạn
        </Text>
        <TouchableOpacity
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel={`${BASIC_COURSE_TITLE}, ${BASIC_LESSONS.length} bài`}
          onPress={onOpenBasicCourse}
          style={styles.basicCourse}
        >
          <View style={styles.basicIcon}>
            <MocNguBookSproutIcon size={25} />
          </View>
          <View style={styles.basicCopy}>
            <Text style={styles.basicTitle}>{BASIC_COURSE_TITLE}</Text>
            <Text style={styles.basicDescription}>
              {BASIC_LESSONS.length} bài · Phát âm, ngữ pháp và giao tiếp
            </Text>
          </View>
          <ChevronRightIcon size={19} color={Zen.primary} />
        </TouchableOpacity>
        <View style={styles.section}>
          <BookOpenIcon color="#652DDA" size={22} />
          <Text style={styles.sectionTitle}>
            Khóa học HSK <Text style={styles.standard}>· Từ vựng theo cấp độ</Text>
          </Text>
        </View>
        {HSK_COURSES.map((course) => {
          const selected = course.id === expandedId;
          const { learned, totalWords, totalLessons } = progressOf(course);
          const pct = totalWords
            ? Math.min(100, Math.round((100 * learned) / totalWords))
            : 0;
          return (
            <View
              key={course.id}
              style={styles.rowBlock}
              onLayout={
                selected
                  ? (e) =>
                      scrollRef.current?.scrollTo({
                        y: e.nativeEvent.layout.y - 6,
                        animated: true,
                      })
                  : undefined
              }
            >
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => toggleCourse(course.id)}
                accessibilityRole="button"
                accessibilityState={{ expanded: selected }}
                accessibilityLabel={`${course.name}, ${formatViNumber(totalWords)} từ vựng, ${totalLessons} bài, tiến độ ${pct}%`}
                style={[
                  styles.card,
                  isNarrow && { gap: 7, paddingHorizontal: 8 },
                  selected && styles.selected,
                ]}
              >
                <View style={styles.badge}>
                  <Gloss colors={course.gradient} />
                  <Text style={styles.badgeText}>{course.name}</Text>
                </View>
                <View style={styles.meta}>
                  <Text style={styles.name}>{course.name}</Text>
                  <Text style={styles.words}>
                    {formatViNumber(totalWords)} từ vựng
                  </Text>
                </View>
                <Meter percent={pct} />
                <Text style={styles.percent}>{pct}%</Text>
                <View style={selected && styles.rotate90}>
                  <ChevronRightIcon size={18} color="#384574" />
                </View>
              </TouchableOpacity>
              {selected && renderPanel(course)}
            </View>
          );
        })}
        <View style={styles.section}>
          <CrownSvg size={22} />
          <Text style={styles.sectionTitle}>Khóa nâng cao</Text>
        </View>
        <View style={styles.specialties}>
          {SPECIALTY_COURSES.map((course) => {
            const selected = course.id === expandedId;
            const { learned, totalWords } = progressOf(course);
            return (
              <TouchableOpacity
                key={course.id}
                activeOpacity={0.82}
                onPress={() => toggleCourse(course.id)}
                style={[styles.specialty, selected && styles.selected]}
                accessibilityLabel={`${course.fullName}. ${course.description}`}
                accessibilityRole="button"
                accessibilityState={{ expanded: selected }}
              >
                <CourseTileIcon iconKey={course.iconKey} size={29} />
                <Text
                  style={[styles.specialtyTitle, isNarrow && { fontSize: 11 }]}
                >
                  {course.name
                    .replace('Tiếng Trung ', 'Tiếng Trung\n')
                    .replace(' (XNK)', '')}
                </Text>
                <View style={styles.specialtyBottom}>
                  <Text style={styles.description}>
                    {learned
                      ? `Đã thuộc ${learned}/${totalWords} từ`
                      : course.subtitle}
                  </Text>
                  <View style={selected && styles.rotate90}>
                    <ChevronRightIcon size={15} color="#414A79" />
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
        {advanced && (
          <View
            key={advanced.id}
            onLayout={(e) =>
              scrollRef.current?.scrollTo({
                y: e.nativeEvent.layout.y - 118,
                animated: true,
              })
            }
          >
            {renderPanel(advanced)}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const cardShadow = { boxShadow: '0 3px 8px #4B559418' };
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F3F4FF' },
  content: {
    paddingHorizontal: 9,
    paddingTop: 7,
    paddingBottom: 24,
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    minHeight: 42,
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    justifyContent: 'center',
    position: 'absolute',
    left: 64,
    right: 64,
  },
  heading: { fontWeight: '900', fontSize: 24, color: '#182254' },
  tool: {
    height: 40,
    width: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tools: { flexDirection: 'row' },
  subtitle: { fontSize: 12, textAlign: 'center', color: '#3B4773' },
  basicCourse: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 74,
    padding: 12,
    marginTop: 14,
    gap: 12,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.borderStrong,
    borderRadius: ZenRadius.md,
  },
  basicIcon: {
    width: 43,
    height: 43,
    borderRadius: ZenRadius.sm,
    backgroundColor: Zen.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  basicCopy: { flex: 1, minWidth: 0, gap: 3 },
  basicTitle: { color: Zen.ink, fontSize: 17, lineHeight: 22, fontWeight: '800' },
  basicDescription: { color: Zen.inkMuted, fontSize: 13, lineHeight: 18 },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 3,
    marginTop: 17,
    marginBottom: 9,
  },
  sectionTitle: {
    fontWeight: '800',
    fontSize: 16,
    color: '#3C15A2',
    flexShrink: 1,
  },
  standard: { fontSize: 13 },
  rowBlock: { marginBottom: 3 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 11,
    paddingVertical: 6,
    minHeight: 49,
    backgroundColor: '#FFFFFFEE',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    ...cardShadow,
  },
  selected: { borderColor: '#8257EF', backgroundColor: '#F6F2FF' },
  badge: {
    borderRadius: 10,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    width: 55,
    minHeight: 33,
  },
  badgeText: {
    color: 'white',
    fontWeight: '900',
    fontSize: 13.5,
    textShadowColor: '#41210142',
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
  meta: { flex: 1.14, minWidth: 84 },
  name: { fontWeight: '800', fontSize: 14, color: '#111B43' },
  words: { fontSize: 11, color: '#38436A', marginTop: 1 },
  percent: {
    fontSize: 11.5,
    color: '#293361',
    fontWeight: '700',
    width: 32,
    textAlign: 'center',
  },
  specialties: { flexDirection: 'row', gap: 5, marginBottom: 6 },
  specialty: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    backgroundColor: '#FBFAFF',
    borderColor: '#DCD9FF',
    borderRadius: 16,
    borderWidth: 1,
    ...cardShadow,
  },
  specialtyTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#241267',
    textAlign: 'center',
    marginVertical: 5,
    flexGrow: 1,
  },
  specialtyBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 6,
  },
  description: {
    fontSize: 10.5,
    fontWeight: '500',
    color: '#404A72',
    flex: 1,
    textAlign: 'center',
  },
  rotate90: {
    transform: [{ rotate: '90deg' }],
  },

  // Expanded Lesson Roadmap Panel
  panelWrap: {
    marginTop: 2,
    marginBottom: 4,
  },
  panel: {
    backgroundColor: '#FFFFFF',
    borderRadius: ZenRadius.xl,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingTop: 14,
    paddingBottom: 10,
    ...cardShadow,
  },
  panelTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 10,
  },
  brandCoursePill: {
    flexShrink: 1,
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.surfaceSubtle,
    borderWidth: 1,
    borderColor: Zen.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  brandCoursePillText: {
    flexShrink: 1,
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
    color: Zen.ink,
  },
  panelCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Zen.surfaceSubtle,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelTitle: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '800',
    color: Zen.ink,
    paddingHorizontal: 4,
  },
  panelSub: {
    marginTop: 2,
    marginBottom: 12,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: Zen.inkMuted,
    paddingHorizontal: 4,
  },
  timeline: {
    paddingTop: 2,
  },
  showAllBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.surfaceSubtle,
    marginBottom: 6,
  },
  showAllText: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '800',
    color: Zen.primary,
  },
  rotate180: {
    transform: [{ rotate: '180deg' }],
  },
});

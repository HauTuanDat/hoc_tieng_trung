import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  ListRenderItemInfo,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HitSlop, HskColors, Zen, ZenRadius } from '../../theme';
import { LessonCatalogItem, LevelSummary, UserProfile } from '../../types';
import { useLessonCatalog } from '../courses/useLessonCatalog';
import {
  LessonTimelineRow,
  STAGE_HEADER_HEIGHT,
  TIMELINE_ITEM_HEIGHT,
} from '../courses/LessonTimeline';
import {
  AppEmptyState,
  AppErrorState,
  AppSkeletonLoader,
} from '../../components/feedback/AppStateViews';
import {
  ChevronDownIcon,
  CloseIcon,
  MocNguBookSproutIcon,
} from '../../components/Icons';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const ITEM_HEIGHT = TIMELINE_ITEM_HEIGHT;

export interface HomeRoadmapDropdownProps {
  visible: boolean;
  onClose: () => void;
  user: UserProfile;
  /** Level currently being studied (the chip on Home). */
  activeLevel: number;
  /** Lesson page currently being studied in activeLevel. */
  activePage: number;
  /** Dashboard level summaries (for counts on the HSK chips). */
  levels: LevelSummary[];
  onOpenLesson: (level: number, page: number) => void;
}

export function HomeRoadmapDropdown(props: HomeRoadmapDropdownProps) {
  return props.visible ? <HomeRoadmapDropdownContent key={props.activeLevel} {...props} /> : null;
}

function HomeRoadmapDropdownContent({
  visible,
  onClose,
  user,
  activeLevel,
  activePage,
  levels,
  onOpenLesson,
}: HomeRoadmapDropdownProps) {
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const [viewLevel, setViewLevel] = useState(activeLevel);
  const [reloadKey, setReloadKey] = useState(0);
  const [drop] = useState(() => new Animated.Value(0));
  const listRef = useRef<FlatList<LessonCatalogItem>>(null);

  // Each time the dropdown opens, start from the level being studied
  useEffect(() => {
    if (!visible) return;
    drop.setValue(0);
    Animated.timing(drop, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [visible, activeLevel, drop]);

  const { catalog, loading, error } = useLessonCatalog(user, viewLevel, visible,
    levels.find(l => l.level === viewLevel)?.totalPages || 28, reloadKey);

  const currentPage = viewLevel === activeLevel ? activePage : 0;
  const currentIndex = useMemo(
    () => catalog.findIndex((c) => c.page === currentPage),
    [catalog, currentPage]
  );

  const totals = useMemo(
    () =>
      catalog.reduce(
        (acc, c) => ({
          learned: acc.learned + (c.learnedWords || 0),
          total: acc.total + (c.totalWords || 0),
        }),
        { learned: 0, total: 0 }
      ),
    [catalog]
  );

  const stageLayoutMeta = useMemo(() => {
    const stageStats = new Map<string, string>();
    for (const c of catalog) {
      if (c.stageLabel && !stageStats.has(c.stageLabel)) {
        const group = catalog.filter((x) => x.stageLabel === c.stageLabel);
        const stLearned = group.reduce((s, x) => s + (x.learnedWords || 0), 0);
        const stTotal = group.reduce((s, x) => s + (x.totalWords || 0), 0);
        stageStats.set(c.stageLabel, `${group.length} bài · ${stLearned}/${stTotal} từ`);
      }
    }

    let runningOffset = 0;
    const layout = [];
    for (const [idx, item] of catalog.entries()) {
      const showStage =
        Boolean(item.stageLabel) &&
        (idx === 0 || catalog[idx - 1]?.stageLabel !== item.stageLabel);
      const length =
        TIMELINE_ITEM_HEIGHT + (showStage ? STAGE_HEADER_HEIGHT : 0);
      const offset = runningOffset;
      runningOffset += length;
      layout.push({
        showStage,
        stageText:
          showStage && item.stageLabel
            ? stageStats.get(item.stageLabel)
            : undefined,
        length,
        offset,
      });
    }
    return layout;
  }, [catalog]);

  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<LessonCatalogItem>) => {
      const meta = stageLayoutMeta[index];
      return (
        <LessonTimelineRow
          item={item}
          isFirst={index === 0}
          isLast={index === catalog.length - 1}
          isCurrent={item.page === currentPage}
          thumbLevel={viewLevel}
          showStageHeader={meta?.showStage}
          stageProgressText={meta?.stageText}
          onPress={(pg) => onOpenLesson(viewLevel, pg)}
        />
      );
    },
    [catalog.length, currentPage, viewLevel, onOpenLesson, stageLayoutMeta]
  );

  const getItemLayout = useCallback(
    (_: ArrayLike<LessonCatalogItem> | null | undefined, index: number) => {
      const meta = stageLayoutMeta[index];
      if (meta) {
        return { length: meta.length, offset: meta.offset, index };
      }
      return {
        length: ITEM_HEIGHT,
        offset: ITEM_HEIGHT * index,
        index,
      };
    },
    [stageLayoutMeta]
  );

  const panelMaxHeight = Math.round((screenHeight - insets.top) * 0.86);
  const translateY = drop.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Animated.View
          style={[
            styles.panel,
            {
              paddingTop: insets.top + 10,
              maxHeight: panelMaxHeight + insets.top,
              opacity: drop,
              transform: [{ translateY }],
            },
          ]}
        >
          {/* Header: [🌱 Mộc Ngữ · HSK X ▴]  [✕] */}
          <View style={styles.headerRow}>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.brandPill}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={`Mộc Ngữ, HSK ${viewLevel}. Chạm để thu gọn`}
            >
              <MocNguBookSproutIcon size={18} />
              <Text style={styles.brandPillText}>Mộc Ngữ · HSK {viewLevel}</Text>
              <View style={styles.chevronUp}>
                <ChevronDownIcon size={13} color={Zen.inkMuted} />
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.closeBtn}
              hitSlop={HitSlop.md}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Đóng lộ trình"
            >
              <CloseIcon size={18} color={Zen.inkMuted} />
            </TouchableOpacity>
          </View>

          {/* HSK 1–6 switcher */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.levelChips}
            style={styles.levelChipsScroll}
          >
            {[1, 2, 3, 4, 5, 6].map((lv) => {
              const selected = lv === viewLevel;
              const meta = HskColors[lv] || HskColors[1];
              return (
                <TouchableOpacity
                  key={lv}
                  activeOpacity={0.85}
                  style={[
                    styles.levelChip,
                    selected && { backgroundColor: Zen.primary, borderColor: Zen.primary },
                  ]}
                  onPress={() => setViewLevel(lv)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`HSK ${lv}, ${meta.label}`}
                >
                  <Text style={[styles.levelChipText, selected && styles.levelChipTextActive]}>
                    HSK {lv}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={styles.title}>Lộ trình HSK {viewLevel}</Text>
          <Text style={styles.subtitle}>
            {catalog.length > 0
              ? `${catalog.length} bài · ${totals.learned}/${totals.total} từ đã thuộc`
              : (HskColors[viewLevel] || HskColors[1]).desc}
          </Text>

          {loading && catalog.length === 0 ? (
            <View style={styles.stateBox}>
              <AppSkeletonLoader rows={3} showHero={false} label="Đang tải lộ trình…" />
            </View>
          ) : error && catalog.length === 0 ? (
            <View style={styles.stateBox}>
              <AppErrorState
                title="Chưa tải được lộ trình"
                message={error}
                onRetry={() => setReloadKey((k) => k + 1)}
              />
            </View>
          ) : catalog.length === 0 ? (
            <View style={styles.stateBox}>
              <AppEmptyState
                icon="📚"
                title="Chưa có bài học"
                message={`Lộ trình HSK ${viewLevel} đang được cập nhật.`}
              />
            </View>
          ) : (
            <FlatList
              ref={listRef}
              key={`roadmap-${viewLevel}`}
              data={catalog}
              keyExtractor={(item) => `home-roadmap-${viewLevel}-${item.page}`}
              renderItem={renderItem}
              getItemLayout={getItemLayout}
              initialScrollIndex={currentIndex > 2 ? currentIndex - 1 : 0}
              initialNumToRender={8}
              windowSize={7}
              showsVerticalScrollIndicator={false}
              style={styles.list}
              contentContainerStyle={styles.listContent}
            />
          )}
        </Animated.View>

        <TouchableOpacity
          style={styles.backdropDismiss}
          activeOpacity={1}
          onPress={onClose}
          accessibilityLabel="Đóng lộ trình"
        />
      </View>
    </Modal>
  );
}

const panelShadow = Platform.select({
  ios: {
    shadowColor: '#0C3B28',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 22,
  },
  android: { elevation: 10 },
  default: {},
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Zen.overlay,
  },
  backdropDismiss: {
    flex: 1,
    minHeight: 40,
  },
  panel: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: Zen.canvas,
    borderBottomLeftRadius: ZenRadius.xl,
    borderBottomRightRadius: ZenRadius.xl,
    paddingHorizontal: 16,
    paddingBottom: 8,
    ...panelShadow,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandPill: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
  },
  brandPillText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: Zen.ink,
  },
  chevronUp: {
    transform: [{ rotate: '180deg' }],
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelChipsScroll: {
    marginTop: 12,
    flexGrow: 0,
    flexShrink: 0,
    minHeight: 38,
  },
  levelChips: {
    gap: 8,
    paddingRight: 8,
    alignItems: 'center',
  },
  levelChip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelChipText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
    color: Zen.inkMuted,
  },
  levelChipTextActive: {
    color: Zen.onPrimary,
  },
  title: {
    marginTop: 14,
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '800',
    color: Zen.ink,
  },
  subtitle: {
    marginTop: 2,
    marginBottom: 14,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    color: Zen.inkMuted,
  },
  stateBox: {
    paddingVertical: 12,
    minHeight: 200,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingBottom: 8,
  },
});

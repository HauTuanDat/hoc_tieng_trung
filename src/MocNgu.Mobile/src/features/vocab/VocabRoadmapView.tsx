import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  ListRenderItemInfo,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { HitSlop, HskColors, Zen } from '../../theme';
import {
  LessonCatalogItem,
  LessonResponse,
  VocabSearchItem,
  VocabWord,
} from '../../types';
import { speakChinese } from '../../utils/speech';
import {
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  SearchIcon,
  SpeakerIcon,
  StarFilledIcon,
} from '../../components/Icons';
import {
  AppEmptyState,
  AppErrorState,
  AppSkeletonLoader,
} from '../../components/feedback/AppStateViews';
import { LessonFilter, styles } from './vocabStyles';
import { WordThumbAvatar } from './VocabVisualCard';

export interface VocabRoadmapViewProps {
  level: number;
  page: number;
  catalog: LessonCatalogItem[];
  loadingCatalog: boolean;
  catalogError?: string | null;
  onRetryCatalog?: () => void;
  lesson: LessonResponse | null;
  lessonFilter?: LessonFilter;
  onChangeLessonFilter?: (filter: LessonFilter) => void;
  searchQuery: string;
  /** Increment to programmatically focus the search box (Home "Tra từ vựng…"). */
  searchFocusKey?: number;
  onChangeSearchQuery: (query: string) => void;
  notebookOnly: boolean;
  onToggleNotebookOnly: () => void;
  searchAllLevels: boolean;
  onChangeSearchAllLevels: (allLevels: boolean) => void;
  searchResults: VocabSearchItem[];
  searching: boolean;
  searchError?: string | null;
  onRetrySearch?: () => void;
  onToggleSearchHitLearned: (hit: VocabSearchItem) => void;
  onOpenSearchHitCard: (hit: VocabSearchItem) => void;
  onSelectLevel: (lv: number) => void;
  onStartCurrentLesson?: () => void;
  onOpenLessonWord?: (wordIdx: number) => void;
  onSelectLessonPage: (targetPage: number) => void;
  onPracticeSpeaking?: (word: VocabWord) => void;
  onPracticeWriting?: (word: VocabWord) => void;
  onAskAi?: (word: VocabWord, autoPrompt?: string) => void;
}

const RING_SIZE = 42;
const RING_STROKE = 2.8;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function LessonProgressRing({
  isDone,
  isCurrent,
  pct,
  pageNumber,
}: {
  isDone: boolean;
  isCurrent: boolean;
  pct: number;
  pageNumber: number;
}) {
  if (isDone) {
    return (
      <View style={styles.lessonProgressRingWrap}>
        <Svg width={RING_SIZE} height={RING_SIZE} viewBox="0 0 42 42">
          <Circle
            cx="21"
            cy="21"
            r={RING_RADIUS}
            fill={Zen.primarySoft}
            stroke={Zen.primary}
            strokeWidth={2}
          />
          <Path
            d="M14.8 21.4l4.1 4.2 8.5-8.8"
            fill="none"
            stroke={Zen.primary}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
    );
  }

  const clamped = Math.max(0, Math.min(100, pct));
  const strokeDashoffset =
    RING_CIRCUMFERENCE - (RING_CIRCUMFERENCE * clamped) / 100;
  const showPct = isCurrent || clamped > 0;

  return (
    <View style={styles.lessonProgressRingWrap}>
      <Svg width={RING_SIZE} height={RING_SIZE} viewBox="0 0 42 42">
        <Circle
          cx="21"
          cy="21"
          r={RING_RADIUS}
          fill="none"
          stroke={Zen.border}
          strokeWidth={RING_STROKE}
        />
        {clamped > 0 ? (
          <Circle
            cx="21"
            cy="21"
            r={RING_RADIUS}
            fill="none"
            stroke={Zen.primary}
            strokeWidth={RING_STROKE}
            strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            rotation="-90"
            origin="21, 21"
          />
        ) : null}
      </Svg>
      <View style={styles.lessonRingCenterLabel}>
        <Text
          style={[
            styles.lessonRingPctText,
            (isCurrent || clamped > 0) && styles.lessonRingPctTextCurrent,
          ]}
        >
          {showPct ? `${clamped}%` : pageNumber}
        </Text>
      </View>
    </View>
  );
}

interface LessonRowProps {
  item: LessonCatalogItem;
  isCurrent: boolean;
  previewSampleText?: string;
  onPressPage: (targetPage: number) => void;
}

const LessonCardRow = memo(function LessonCardRow({
  item,
  isCurrent,
  previewSampleText,
  onPressPage,
}: LessonRowProps) {
  const isDone = item.totalWords > 0 && item.learnedWords >= item.totalWords;
  const itemPct =
    item.totalWords > 0
      ? Math.min(100, Math.round((item.learnedWords / item.totalWords) * 100))
      : 0;
  const cleanTitle = item.title.replace(/^Bài\s+\d+\s*[:·-]?\s*/i, '').trim();

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      style={[styles.lessonCard, isCurrent && styles.lessonCardCurrent]}
      onPress={() => onPressPage(item.page)}
      accessibilityRole="button"
      accessibilityLabel={`Bài ${item.page}: ${cleanTitle}, đã thuộc ${item.learnedWords} trên ${item.totalWords} từ`}
    >
      <LessonProgressRing
        isDone={isDone}
        isCurrent={isCurrent}
        pct={itemPct}
        pageNumber={item.page}
      />

      <View style={styles.lessonCardCenter}>
        {isDone || isCurrent ? (
          <Text
            style={[
              styles.lessonKickerText,
              isCurrent && styles.lessonKickerTextCurrent,
              isDone && !isCurrent && styles.lessonKickerTextDone,
            ]}
            numberOfLines={1}
          >
            {isCurrent
              ? `BÀI ${item.page} · ĐANG HỌC`
              : `BÀI ${item.page} · HOÀN THÀNH`}
          </Text>
        ) : null}

        <Text style={styles.lessonCardTitle} numberOfLines={1}>
          {isDone || isCurrent
            ? cleanTitle || `Chủ đề ${item.page}`
            : `Bài ${item.page} · ${cleanTitle || `Chủ đề ${item.page}`}`}
        </Text>

        <Text style={styles.lessonCardMeta} numberOfLines={1}>
          {previewSampleText
            ? `${previewSampleText} · ${item.learnedWords}/${item.totalWords} từ đã thuộc`
            : `${item.learnedWords}/${item.totalWords} từ đã thuộc`}
        </Text>
      </View>

      <ChevronRightIcon
        size={18}
        color={isCurrent ? Zen.primary : Zen.inkSubtle}
      />
    </TouchableOpacity>
  );
});

interface SearchHitRowProps {
  hit: VocabSearchItem;
  onToggleLearned: (hit: VocabSearchItem) => void;
  onOpenCard: (hit: VocabSearchItem) => void;
}

const SearchHitRow = memo(function SearchHitRow({
  hit,
  onToggleLearned,
  onOpenCard,
}: SearchHitRowProps) {
  return (
    <View style={styles.searchHitCard}>
      <TouchableOpacity
        activeOpacity={0.82}
        style={styles.searchHitTapArea}
        onPress={() => speakChinese(hit.hanzi, false)}
        accessibilityRole="button"
        accessibilityLabel={`Nghe phát âm ${hit.hanzi} ${hit.pinyin}, nghĩa ${hit.meaning}`}
      >
        <WordThumbAvatar word={hit} level={hit.levelNum} size={50} />

        <View style={styles.searchHitTextCol}>
          <View style={styles.searchHitTopLine}>
            <Text style={styles.searchHitHanzi}>{hit.hanzi}</Text>
            <View style={styles.searchHitPinyinRow}>
              <Text style={styles.searchHitPinyin}>{hit.pinyin}</Text>
              <SpeakerIcon size={14} color={Zen.primary} />
            </View>
            <View style={styles.searchLevelPill}>
              <Text style={styles.searchLevelPillText}>
                HSK {hit.levelNum} · B{hit.lessonPage}
              </Text>
            </View>
          </View>

          <Text style={styles.searchHitMeaning} numberOfLines={1}>
            {hit.meaning}
          </Text>
        </View>
      </TouchableOpacity>

      <View style={styles.searchHitRightActions}>
        <TouchableOpacity
          activeOpacity={0.8}
          hitSlop={HitSlop.sm}
          style={styles.searchIconCircleBtn}
          onPress={() => onToggleLearned(hit)}
          accessibilityRole="button"
          accessibilityLabel={
            hit.learned ? 'Bỏ khỏi Sổ tay đã thuộc' : 'Lưu vào Sổ tay đã thuộc'
          }
        >
          <StarFilledIcon size={17} active={hit.learned} />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          hitSlop={HitSlop.sm}
          style={styles.searchIconCircleBtn}
          onPress={() => onOpenCard(hit)}
          accessibilityRole="button"
          accessibilityLabel={`Mở thẻ học từ ${hit.hanzi}`}
        >
          <ChevronRightIcon size={18} color={Zen.primary} />
        </TouchableOpacity>
      </View>
    </View>
  );
});

export function VocabRoadmapView({
  level,
  page,
  catalog,
  loadingCatalog,
  catalogError,
  onRetryCatalog,
  lesson,
  searchQuery,
  searchFocusKey = 0,
  onChangeSearchQuery,
  notebookOnly,
  onToggleNotebookOnly,
  searchAllLevels,
  onChangeSearchAllLevels,
  searchResults,
  searching,
  searchError,
  onRetrySearch,
  onToggleSearchHitLearned,
  onOpenSearchHitCard,
  onSelectLevel,
  onSelectLessonPage,
}: VocabRoadmapViewProps) {
  const [hskSheetOpen, setHskSheetOpen] = useState(false);
  const searchInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (!searchFocusKey) return;
    const t = setTimeout(() => searchInputRef.current?.focus(), 150);
    return () => clearTimeout(t);
  }, [searchFocusKey]);

  const isSearchOrNotebook = searchQuery.trim().length > 0 || notebookOnly;

  const currentLessonSample =
    lesson && lesson.page === page && lesson.words.length > 0
      ? lesson.words
          .slice(0, 3)
          .map((w) => w.hanzi)
          .join(' · ')
      : undefined;

  const renderLessonItem = useCallback(
    ({ item }: ListRenderItemInfo<LessonCatalogItem>) => {
      const isCurrent = item.page === page;
      return (
        <LessonCardRow
          item={item}
          isCurrent={isCurrent}
          previewSampleText={isCurrent ? currentLessonSample : undefined}
          onPressPage={onSelectLessonPage}
        />
      );
    },
    [page, currentLessonSample, onSelectLessonPage]
  );

  const renderSearchHitItem = useCallback(
    ({ item }: ListRenderItemInfo<VocabSearchItem>) => (
      <SearchHitRow
        hit={item}
        onToggleLearned={onToggleSearchHitLearned}
        onOpenCard={onOpenSearchHitCard}
      />
    ),
    [onToggleSearchHitLearned, onOpenSearchHitCard]
  );

  const lessonKeyExtractor = useCallback(
    (item: LessonCatalogItem) => `lesson-${level}-${item.page}`,
    [level]
  );

  const searchKeyExtractor = useCallback(
    (item: VocabSearchItem) => `${item.levelNum}-${item.id}-${item.hanzi}`,
    []
  );

  return (
    <View style={styles.screenRoot}>
      {/* 1. Single Unified Top Toolbar (minHeight: 46) — [HSK X ▾] + [🔍 Tìm từ vựng... ★] */}
      <View style={styles.roadmapToolbarWrap}>
        <View style={styles.roadmapToolbarRow}>
          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.hskPickerPill}
            onPress={() => setHskSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Đang chọn HSK ${level}. Chạm để đổi cấp độ`}
          >
            <Text style={styles.hskPickerPillText}>HSK {level}</Text>
            <ChevronDownIcon size={14} color={Zen.onPrimary} />
          </TouchableOpacity>

          <View style={styles.searchInputCapsule}>
            <SearchIcon size={17} color={Zen.inkSubtle} />

            <TextInput
              ref={searchInputRef}
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={onChangeSearchQuery}
              placeholder="Tìm từ vựng..."
              placeholderTextColor={Zen.inkSubtle}
              returnKeyType="search"
              autoCorrect={false}
            />

            {searchQuery.length > 0 ? (
              <TouchableOpacity
                activeOpacity={0.8}
                hitSlop={HitSlop.sm}
                style={styles.clearSearchBtn}
                onPress={() => onChangeSearchQuery('')}
                accessibilityRole="button"
                accessibilityLabel="Xóa từ khóa tìm kiếm"
              >
                <Text style={styles.clearSearchText}>✕</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              activeOpacity={0.82}
              hitSlop={HitSlop.sm}
              style={[
                styles.embeddedStarBtn,
                notebookOnly && styles.embeddedStarBtnActive,
              ]}
              onPress={onToggleNotebookOnly}
              accessibilityRole="button"
              accessibilityState={{ selected: notebookOnly }}
              accessibilityLabel="Lọc Sổ tay từ đã thuộc"
            >
              <StarFilledIcon size={17} active={notebookOnly} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* 2. Body: Either Virtualized Search/Notebook FlatList OR Virtualized Lesson FlatList */}
      {isSearchOrNotebook ? (
        <View style={styles.scrollArea}>
          <View style={styles.searchMetaHeader}>
            <Text style={styles.searchResultCount} numberOfLines={1}>
              {searching
                ? 'Đang tra từ...'
                : notebookOnly && !searchQuery.trim()
                  ? `Sổ tay đã thuộc · ${searchResults.length} từ`
                  : `Tìm thấy ${searchResults.length} từ`}
            </Text>

            <View style={styles.scopeSwitchGroup}>
              <TouchableOpacity
                activeOpacity={0.8}
                hitSlop={HitSlop.sm}
                style={[
                  styles.scopeChip,
                  searchAllLevels && styles.scopeChipActive,
                ]}
                onPress={() => onChangeSearchAllLevels(true)}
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
                activeOpacity={0.8}
                hitSlop={HitSlop.sm}
                style={[
                  styles.scopeChip,
                  !searchAllLevels && styles.scopeChipActive,
                ]}
                onPress={() => onChangeSearchAllLevels(false)}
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

          {searching && searchResults.length === 0 ? (
            <AppSkeletonLoader
              rows={4}
              showHero={false}
              label="Đang tra cứu từ vựng..."
            />
          ) : searchError && searchResults.length === 0 ? (
            <AppErrorState
              message={searchError}
              onRetry={() => onRetrySearch?.()}
            />
          ) : searchResults.length === 0 ? (
            <AppEmptyState
              icon={notebookOnly && !searchQuery.trim() ? '⭐' : '🔍'}
              title={
                notebookOnly && !searchQuery.trim()
                  ? 'Sổ tay chưa có từ đã thuộc'
                  : 'Không tìm thấy từ phù hợp'
              }
              message={
                notebookOnly && !searchQuery.trim()
                  ? 'Khi học thẻ từ, bấm Đã thuộc hoặc đánh dấu ★ để lưu từ vào Sổ tay ôn tập.'
                  : 'Bạn có thể thử gõ chữ Hán, Pinyin không dấu hoặc nghĩa tiếng Việt ngắn gọn.'
              }
              actionLabel={
                notebookOnly && !searchQuery.trim()
                  ? 'Về danh sách bài học'
                  : 'Xóa tìm kiếm'
              }
              onAction={
                notebookOnly && !searchQuery.trim()
                  ? onToggleNotebookOnly
                  : () => onChangeSearchQuery('')
              }
            />
          ) : (
            <FlatList
              data={searchResults}
              keyExtractor={searchKeyExtractor}
              renderItem={renderSearchHitItem}
              contentContainerStyle={styles.roadmapListContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
              removeClippedSubviews={Platform.OS === 'android'}
            />
          )}
        </View>
      ) : loadingCatalog && catalog.length === 0 ? (
        <AppSkeletonLoader
          rows={5}
          showHero={false}
          label={`Đang tải lộ trình HSK ${level}...`}
        />
      ) : catalogError && catalog.length === 0 ? (
        <AppErrorState
          message={catalogError}
          onRetry={() => onRetryCatalog?.()}
        />
      ) : catalog.length === 0 ? (
        <AppEmptyState
          icon="📚"
          title="Chưa có bài học"
          message={`Lộ trình HSK ${level} hiện chưa có dữ liệu bài học.`}
          actionLabel={onRetryCatalog ? 'Tải lại' : undefined}
          onAction={onRetryCatalog}
        />
      ) : (
        <FlatList
          data={catalog}
          keyExtractor={lessonKeyExtractor}
          renderItem={renderLessonItem}
          contentContainerStyle={styles.roadmapListContent}
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
        />
      )}

      {/* 3. Clean HSK 1–6 Bottom Sheet Modal */}
      <Modal
        visible={hskSheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHskSheetOpen(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setHskSheetOpen(false)}
        >
          <Pressable style={styles.sheetContainer} onPress={() => {}}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle}>Chọn cấp độ HSK</Text>
              <TouchableOpacity
                activeOpacity={0.8}
                hitSlop={HitSlop.md}
                style={styles.sheetCloseBtn}
                onPress={() => setHskSheetOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Đóng bảng chọn cấp độ"
              >
                <CloseIcon size={18} color={Zen.ink} />
              </TouchableOpacity>
            </View>

            <View style={styles.hskModalGrid}>
              {[1, 2, 3, 4, 5, 6].map((lv) => {
                const meta = HskColors[lv] || HskColors[1];
                const active = lv === level;
                return (
                  <TouchableOpacity
                    key={lv}
                    activeOpacity={0.85}
                    style={[
                      styles.hskModalRow,
                      active && styles.hskModalRowActive,
                    ]}
                    onPress={() => {
                      setHskSheetOpen(false);
                      onSelectLevel(lv);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <View style={styles.hskModalLeft}>
                      <View
                        style={[
                          styles.hskModalColorDot,
                          { backgroundColor: meta.main },
                        ]}
                      />
                      <View>
                        <Text style={styles.hskModalLevelTitle}>
                          HSK {lv} · {meta.label}
                        </Text>
                        <Text style={styles.hskModalLevelDesc}>
                          {meta.desc}
                        </Text>
                      </View>
                    </View>

                    {active ? (
                      <CheckCircleIcon size={20} color={Zen.primary} />
                    ) : (
                      <ChevronRightIcon size={17} color={Zen.inkSubtle} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

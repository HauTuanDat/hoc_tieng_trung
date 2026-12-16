import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Colors, HskColors } from '../theme';
import {
  DashboardResponse,
  LessonCatalogItem,
  TabKey,
  UserProfile,
  VocabWord,
} from '../types';
import {
  fetchDashboard,
  fetchLesson,
  fetchLessonCatalog,
  toggleWordLearned,
} from '../services/api';
import { speakChinese } from '../utils/speech';
import {
  AiChatIcon,
  ArrowRightIcon,
  BambooCardWatermark,
  CalligraphyBrushIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  FlameIcon,
  HeadphonesIcon,
  MicIcon,
  MocNguBookSproutIcon,
  PracticeIcon,
  PuzzleIcon,
  SearchIcon,
  SpeakerIcon,
  StarFilledIcon,
} from '../components/Icons';

const HERO_LANDSCAPE = require('../../assets/home-landscape.jpg');

interface Props {
  user: UserProfile;
  selectedLevel: number;
  onSelectLevel: (level: number) => void;
  onSyncActivePage?: (page: number) => void;
  onNavigateTab: (tab: TabKey, subMode?: string, targetPage?: number) => void;
  onPracticeSpeakingWord: (word: VocabWord, activePage?: number) => void;
  onOpenAiChat?: (word?: VocabWord) => void;
}

export function DashboardScreen({
  user,
  selectedLevel,
  onSelectLevel,
  onSyncActivePage,
  onNavigateTab,
  onPracticeSpeakingWord,
  onOpenAiChat,
}: Props) {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [nextWord, setNextWord] = useState<VocabWord | null>(null);
  const [loading, setLoading] = useState(true);
  const [starred, setStarred] = useState(true);

  // HSK & Lesson Quick Picker Bottom Sheet
  const [pickerOpen, setPickerOpen] = useState(false);
  const [previewLevel, setPreviewLevel] = useState(selectedLevel);
  const [catalog, setCatalog] = useState<LessonCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const dash = await fetchDashboard(user);
        if (!active) return;
        setData(dash);

        const levelSummary = dash.levels.find((l) => l.level === selectedLevel);
        const targetPage = levelSummary?.activeLessonPage
          ? Math.max(1, levelSummary.activeLessonPage)
          : levelSummary
          ? Math.max(
              1,
              Math.min(
                Math.max(
                  1,
                  levelSummary.totalPages ||
                    Math.ceil(levelSummary.totalWords / 15)
                ),
                Math.floor(levelSummary.learnedWords / 15) + 1
              )
            )
          : 1;

        onSyncActivePage?.(targetPage);
        const lesson = await fetchLesson(user, selectedLevel, targetPage);
        if (!active) return;
        const unlearned = lesson.words.find((w) => !w.learned);
        const chosen = unlearned || lesson.words[0] || null;
        setNextWord(chosen);
        setStarred(Boolean(chosen?.learned) || true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, selectedLevel]);

  useEffect(() => {
    if (!pickerOpen) return;
    let active = true;
    setLoadingCatalog(true);
    fetchLessonCatalog(user, previewLevel, 28)
      .then((list) => {
        if (active) setCatalog(list);
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, [pickerOpen, previewLevel, user]);

  if (loading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  const levels = data?.levels || [];
  const currentSummary = levels.find((l) => l.level === selectedLevel) || {
    level: selectedLevel,
    title: `HSK ${selectedLevel}`,
    totalWords: 449,
    totalPages: 28,
    learnedWords: 0,
    activeLessonPage: 1,
    activeLessonTitle: 'Gia đình và cách xưng hô',
    activeLessonLearned: 0,
    activeLessonTotal: 15,
  };

  const activePage = currentSummary.activeLessonPage
    ? Math.max(1, currentSummary.activeLessonPage)
    : Math.max(1, Math.floor(currentSummary.learnedWords / 15) + 1);

  const cleanLessonTopic = (
    currentSummary.activeLessonTitle || `Chủ đề ${activePage}`
  ).replace(/^Bài\s+\d+\s*:\s*/i, '');

  const pct =
    currentSummary.totalWords > 0
      ? Math.min(
          100,
          Math.round(
            (currentSummary.learnedWords / currentSummary.totalWords) * 100
          )
        )
      : 0;

  const streakDays = data?.streakDays ?? user.streakDays ?? 0;
  const reviewCount =
    currentSummary.learnedWords > 0
      ? currentSummary.learnedWords
      : currentSummary.activeLessonTotal || 15;

  const focusWord: VocabWord = nextWord || {
    id: 101,
    hanzi: data?.challengeWord?.hanzi || '多少',
    pinyin: data?.challengeWord?.pinyin || 'duōshao',
    meaning: data?.challengeWord?.meaning || 'bao nhiêu',
    learned: false,
  };

  const openLevelPicker = () => {
    setPreviewLevel(selectedLevel);
    setPickerOpen(true);
  };

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* 1. Scenic Botanical Landscape Header + Overlaid Brand & Streak */}
        <View style={styles.heroArtContainer}>
          <Image
            source={HERO_LANDSCAPE}
            style={styles.heroImage}
            resizeMode="cover"
          />

          {/* Soft Top Sky & Bottom Meadow Seamless Gradient Blend */}
          <Svg
            width="100%"
            height="100%"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <LinearGradient id="heroFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#EAF6ED" stopOpacity="0.62" />
                <Stop offset="0.26" stopColor="#EAF6ED" stopOpacity="0.0" />
                <Stop offset="0.76" stopColor="#CFE7D4" stopOpacity="0.0" />
                <Stop offset="1" stopColor="#CFE7D4" stopOpacity="0.96" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#heroFade)" />
          </Svg>

          {/* Top Bar: Book-Sprout Logo "Mộc Ngữ" + Streak Pill */}
          <View style={styles.topOverlayBar}>
            <View style={styles.brandCluster}>
              <MocNguBookSproutIcon size={30} />
              <Text style={styles.brandWordmark}>Mộc Ngữ</Text>
            </View>

            <View style={styles.topRightPills}>
              <TouchableOpacity
                activeOpacity={0.84}
                style={styles.searchTopBtn}
                onPress={() => onNavigateTab('vocab', 'roadmap')}
              >
                <SearchIcon size={16} color="#0E5238" />
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.84}
                style={styles.aiTopPill}
                onPress={() =>
                  onOpenAiChat
                    ? onOpenAiChat(focusWord)
                    : onNavigateTab('chat')
                }
              >
                <Text style={styles.aiTopEmoji}>🐼</Text>
                <Text style={styles.aiTopText}>AI</Text>
              </TouchableOpacity>

              <View style={styles.streakPill}>
                <FlameIcon size={18} color="#F97316" />
                <Text style={styles.streakText}>{streakDays} ngày</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Main Body over Soft Sage-Mint Gradient Canvas */}
        <View style={styles.bodyArea}>
          {/* 2. HSK Level Dropdown Pill + Progress Bar Pill */}
          <View style={styles.levelProgressRow}>
            <TouchableOpacity
              activeOpacity={0.84}
              style={styles.hskDropdownPill}
              onPress={openLevelPicker}
            >
              <Text style={styles.hskDropdownText}>HSK {selectedLevel}</Text>
              <ChevronDownIcon size={15} color="#123E2D" />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.88}
              style={styles.progressPill}
              onPress={openLevelPicker}
            >
              <Text style={styles.progressCountText}>
                {currentSummary.learnedWords}/{currentSummary.totalWords} từ
              </Text>
              <View style={styles.progressBarRow}>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${
                          currentSummary.learnedWords > 0
                            ? Math.max(6, pct)
                            : 0
                        }%`,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.progressPctText}>{pct}%</Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* 3. Centerpiece White Flashcard with Subtle Bamboo Watermarks */}
          <View style={styles.mainWordCard}>
            {/* Left & Right Subtle Bamboo Leaf Watermarks */}
            <View pointerEvents="none" style={styles.watermarkLeft}>
              <BambooCardWatermark side="left" />
            </View>
            <View pointerEvents="none" style={styles.watermarkRight}>
              <BambooCardWatermark side="right" />
            </View>

            {/* Card Top Row: Lesson Title + Star Badge */}
            <View style={styles.cardHeaderRow}>
              <TouchableOpacity
                activeOpacity={0.78}
                style={{ flex: 1, paddingRight: 8 }}
                onPress={openLevelPicker}
              >
                <Text style={styles.cardLessonTitle} numberOfLines={1}>
                  Bài {activePage} · {cleanLessonTopic}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.starSquareBadge}
                onPress={async () => {
                  const next = !starred;
                  setStarred(next);
                  if (focusWord.id) {
                    await toggleWordLearned(
                      user,
                      focusWord.id,
                      selectedLevel,
                      next,
                      focusWord.hanzi
                    );
                  }
                }}
              >
                <StarFilledIcon size={19} active={starred} />
              </TouchableOpacity>
            </View>

            {/* Center Hanzi + Speaker/Pinyin + Meaning */}
            <View style={styles.wordCenterBlock}>
              <Text style={styles.heroHanzi}>{focusWord.hanzi}</Text>

              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.pinyinSpeakerRow}
                onPress={() => speakChinese(focusWord.hanzi, false)}
              >
                <View style={styles.speakerCircle}>
                  <SpeakerIcon size={17} color="#157A50" />
                </View>
                <Text style={styles.heroPinyin}>{focusWord.pinyin}</Text>
              </TouchableOpacity>

              <Text style={styles.heroMeaning} numberOfLines={1}>
                {focusWord.meaning.toLowerCase()}
              </Text>
            </View>

            {/* Primary Deep-Emerald Pill CTA Button */}
            <TouchableOpacity
              activeOpacity={0.88}
              style={styles.continueCtaBtn}
              onPress={() => onNavigateTab('vocab', 'study', activePage)}
            >
              <Text style={styles.continueCtaText}>Tiếp tục học</Text>
              <ArrowRightIcon size={20} color={Colors.white} />
            </TouchableOpacity>
          </View>

          {/* 4. Review Capsule Pill ("Ôn tập X từ ->") */}
          <TouchableOpacity
            activeOpacity={0.84}
            style={styles.reviewStripCard}
            onPress={() => onNavigateTab('practice', 'quiz', activePage)}
          >
            <View style={styles.reviewLeftCluster}>
              <PracticeIcon size={21} color="#136F4E" />
              <Text style={styles.reviewTitle}>Ôn tập {reviewCount} từ</Text>
            </View>
            <ArrowRightIcon size={19} color="#154734" />
          </TouchableOpacity>

          {/* 5. 4 Square Quick-Skill Tiles: Luyện nói | Tập viết | Nghe | Ghép câu */}
          <View style={styles.fourSkillsRow}>
            <TouchableOpacity
              activeOpacity={0.84}
              style={styles.skillSquareTile}
              onPress={() => onPracticeSpeakingWord(focusWord, activePage)}
            >
              <MicIcon size={25} color="#157A50" strokeWidth={2.1} />
              <Text style={styles.skillTileLabel}>Luyện nói</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.84}
              style={styles.skillSquareTile}
              onPress={() => onNavigateTab('practice', 'writing', activePage)}
            >
              <CalligraphyBrushIcon
                size={25}
                color="#157A50"
                strokeWidth={2.1}
              />
              <Text style={styles.skillTileLabel}>Tập viết</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.84}
              style={styles.skillSquareTile}
              onPress={() => onNavigateTab('practice', 'listening', activePage)}
            >
              <HeadphonesIcon size={25} color="#157A50" strokeWidth={2.1} />
              <Text style={styles.skillTileLabel}>Nghe</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.84}
              style={styles.skillSquareTile}
              onPress={() => onNavigateTab('practice', 'sentence', activePage)}
            >
              <PuzzleIcon size={25} color="#157A50" strokeWidth={2.1} />
              <Text style={styles.skillTileLabel}>Ghép câu</Text>
            </TouchableOpacity>
          </View>

          {/* 6. Botanical AI Tutor Capsule Card */}
          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.aiTutorStripCard}
            onPress={() =>
              onOpenAiChat ? onOpenAiChat(focusWord) : onNavigateTab('chat')
            }
          >
            <View style={styles.aiTutorLeftCluster}>
              <View style={styles.aiTutorIconCircle}>
                <AiChatIcon size={18} color="#0E5C3E" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.aiTutorTitle}>Trợ lý AI Mộc Ngữ</Text>
                <Text style={styles.aiTutorSub} numberOfLines={1}>
                  Dịch câu, giải thích ngữ pháp & hội thoại HSK
                </Text>
              </View>
            </View>
            <ArrowRightIcon size={18} color="#154734" />
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Bottom Sheet for Selecting HSK 1–6 & Any Lesson Directly from Home */}
      <Modal
        visible={pickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={styles.backdropDismiss}
            activeOpacity={1}
            onPress={() => setPickerOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Chọn cấp độ & bài học</Text>
              <TouchableOpacity
                style={styles.sheetCloseBtn}
                onPress={() => setPickerOpen(false)}
              >
                <Text style={styles.sheetCloseText}>Đóng</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.levelGrid}>
              {[1, 2, 3, 4, 5, 6].map((lv) => {
                const active = lv === previewLevel;
                const c = HskColors[lv]?.main || Colors.primary;
                return (
                  <TouchableOpacity
                    key={lv}
                    style={[
                      styles.levelChoice,
                      active && { backgroundColor: c, borderColor: c },
                    ]}
                    onPress={() => {
                      setPreviewLevel(lv);
                      if (lv !== selectedLevel) {
                        onSelectLevel(lv);
                      }
                    }}
                  >
                    <Text
                      style={[
                        styles.levelChoiceText,
                        active && { color: Colors.white },
                      ]}
                    >
                      HSK {lv}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {loadingCatalog ? (
              <View style={styles.sheetLoader}>
                <ActivityIndicator size="small" color={Colors.primary} />
              </View>
            ) : (
              <ScrollView
                style={styles.sheetList}
                showsVerticalScrollIndicator={false}
              >
                {catalog.map((item) => {
                  const isCurrent =
                    previewLevel === selectedLevel && item.page === activePage;
                  const isDone =
                    item.totalWords > 0 && item.learnedWords >= item.totalWords;
                  return (
                    <TouchableOpacity
                      key={item.page}
                      style={[
                        styles.lessonItem,
                        isCurrent && styles.lessonItemActive,
                      ]}
                      onPress={() => {
                        setPickerOpen(false);
                        if (previewLevel !== selectedLevel) {
                          onSelectLevel(previewLevel);
                        }
                        onNavigateTab('vocab', 'study', item.page);
                      }}
                    >
                      <View
                        style={[
                          styles.lessonNumBadge,
                          isCurrent && { backgroundColor: Colors.primary },
                        ]}
                      >
                        <Text
                          style={[
                            styles.lessonNumText,
                            isCurrent && { color: Colors.white },
                          ]}
                        >
                          {item.page}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lessonItemTitle} numberOfLines={1}>
                          {item.title.replace(/^Bài\s+\d+\s*:\s*/i, '')}
                        </Text>
                        <Text style={styles.lessonItemMeta}>
                          {item.learnedWords}/{item.totalWords} từ
                        </Text>
                      </View>
                      {isDone ? (
                        <CheckCircleIcon size={18} color={Colors.primary} />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const softPillShadow = Platform.select({
  ios: {
    shadowColor: '#0E3F2B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  android: {
    elevation: 2,
  },
  default: {},
});

const mainCardShadow = Platform.select({
  ios: {
    shadowColor: '#0C3B28',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
  },
  android: {
    elevation: 4,
  },
  default: {},
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#E5F3E8',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 14,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E5F3E8',
  },
  // 1. Scenic Top Hero Banner
  heroArtContainer: {
    width: '100%',
    height: 196,
    position: 'relative',
    backgroundColor: '#D5ECD9',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  topOverlayBar: {
    position: 'absolute',
    top: 6,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandWordmark: {
    fontSize: 23,
    fontWeight: '900',
    color: '#0E5238',
    letterSpacing: -0.2,
  },
  topRightPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  searchTopBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...softPillShadow,
  },
  aiTopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    ...softPillShadow,
  },
  aiTopEmoji: {
    fontSize: 14,
  },
  aiTopText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0E5238',
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 6.5,
    ...softPillShadow,
  },
  streakText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#20332B',
  },
  // Lower Canvas blending smoothly from bottom of meadow
  bodyArea: {
    flex: 1,
    paddingHorizontal: 15,
    marginTop: -14,
    backgroundColor: 'transparent',
  },
  // 2. HSK Dropdown + Progress Bar Row
  levelProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  hskDropdownPill: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: '#F7FCF8',
    borderWidth: 1,
    borderColor: '#DCECE0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    ...softPillShadow,
  },
  hskDropdownText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#123D2C',
  },
  progressPill: {
    flex: 1,
    height: 46,
    borderRadius: 20,
    backgroundColor: '#F7FCF8',
    borderWidth: 1,
    borderColor: '#DCECE0',
    paddingHorizontal: 14,
    justifyContent: 'center',
    ...softPillShadow,
  },
  progressCountText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1C352A',
    marginBottom: 3,
  },
  progressBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressTrack: {
    flex: 1,
    height: 6.5,
    borderRadius: 999,
    backgroundColor: '#DCEBE0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#28A959',
  },
  progressPctText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1C352A',
  },
  // 3. Centerpiece White Flashcard
  mainWordCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 18,
    marginBottom: 11,
    position: 'relative',
    overflow: 'hidden',
    ...mainCardShadow,
  },
  watermarkLeft: {
    position: 'absolute',
    left: -4,
    top: 66,
    opacity: 0.9,
  },
  watermarkRight: {
    position: 'absolute',
    right: -4,
    top: 56,
    opacity: 0.9,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardLessonTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#124B36',
  },
  starSquareBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#FFF3C4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordCenterBlock: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  heroHanzi: {
    fontSize: 54,
    fontWeight: '800',
    color: '#0C4F36',
    letterSpacing: 1,
  },
  pinyinSpeakerRow: {
    marginTop: 6,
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
  heroPinyin: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1A7B53',
  },
  heroMeaning: {
    marginTop: 4,
    fontSize: 16,
    fontWeight: '500',
    color: '#34473E',
  },
  continueCtaBtn: {
    marginTop: 10,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#0A694D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#074B36',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
      },
      android: { elevation: 3 },
      default: {},
    }),
  },
  continueCtaText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  // 4. Review Capsule Pill ("Ôn tập X từ ->")
  reviewStripCard: {
    height: 50,
    borderRadius: 25,
    backgroundColor: '#F7FCF8',
    borderWidth: 1,
    borderColor: '#DAEADD',
    paddingHorizontal: 18,
    marginBottom: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...softPillShadow,
  },
  reviewLeftCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reviewTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#123D2C',
  },
  // 5. 4 Square Quick-Skill Tiles
  fourSkillsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 9,
  },
  skillSquareTile: {
    flex: 1,
    height: 88,
    borderRadius: 18,
    backgroundColor: '#F4FAF5',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...softPillShadow,
  },
  skillTileLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#133F2E',
  },
  aiTutorStripCard: {
    marginTop: 11,
    borderRadius: 22,
    backgroundColor: '#F7FCF8',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...softPillShadow,
  },
  aiTutorLeftCluster: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  aiTutorIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#DFF3E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiTutorTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#103E2D',
  },
  aiTutorSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4F6C5D',
    marginTop: 1,
  },
  // Bottom Sheet Picker Styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 38, 28, 0.42)',
    justifyContent: 'flex-end',
  },
  backdropDismiss: {
    flex: 1,
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: '76%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#C5CFC7',
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  sheetCloseBtn: {
    backgroundColor: Colors.card,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sheetCloseText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  levelGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 12,
  },
  levelChoice: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 11,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  levelChoiceText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  sheetLoader: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  sheetList: {
    maxHeight: 340,
  },
  lessonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.card,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 11,
    marginBottom: 7,
  },
  lessonItemActive: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },
  lessonNumBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: Colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonNumText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  lessonItemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  lessonItemMeta: {
    fontSize: 11.5,
    color: Colors.textSecondary,
    marginTop: 1,
  },
});

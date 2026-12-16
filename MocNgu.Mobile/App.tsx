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
import { StatusBar } from 'expo-status-bar';
import {
  getRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Colors, HskColors, SkillThemes } from './src/theme';
import { DashboardResponse, TabKey, UserProfile, VocabWord } from './src/types';
import {
  checkServerHealth,
  fetchDashboard,
  getLocalTodayString,
  initApiStorage,
  logoutSession,
} from './src/services/api';
import {
  BookOpenIcon,
  CheckCircleIcon,
  FlameIcon,
  HomeIcon,
  MicIcon,
  PenBrushIcon,
  PracticeIcon,
  TrophyIcon,
  UserIcon,
} from './src/components/Icons';
import { AuthScreen } from './src/screens/AuthScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { VocabScreen } from './src/screens/VocabScreen';
import { PracticeScreen } from './src/screens/PracticeScreen';
import { SpeakingScreen } from './src/screens/SpeakingScreen';
import { ChatScreen } from './src/screens/ChatScreen';

const WEEK_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function getCurrentWeekDatesStrings(): string[] {
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);

  const result: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    result.push(`${yyyy}-${mm}-${dd}`);
  }
  return result;
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [tab, setTab] = useState<TabKey>('dashboard');
  const [currentLevel, setCurrentLevel] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [vocabViewMode, setVocabViewMode] = useState<'roadmap' | 'study'>('roadmap');
  const [practiceSubMode, setPracticeSubMode] = useState<string>('hub');
  const [focusedWord, setFocusedWord] = useState<VocabWord | null>(null);
  const [chatReturnTab, setChatReturnTab] = useState<TabKey>('dashboard');
  const [chatInitialPrompt, setChatInitialPrompt] = useState<string | null>(
    null
  );

  // Profile screen state
  const [dashInfo, setDashInfo] = useState<DashboardResponse | null>(null);
  const [healthStatus, setHealthStatus] = useState('');

  useEffect(() => {
    (async () => {
      const state = await initApiStorage();
      if (state.user) {
        setUser(state.user);
      }
      setBooting(false);
    })();
  }, []);

  useEffect(() => {
    if (!user || Platform.OS === 'web') return;
    getRecordingPermissionsAsync()
      .then((perm) => {
        if (perm.granted) {
          return setAudioModeAsync({
            allowsRecording: true,
            playsInSilentMode: true,
            shouldRouteThroughEarpiece: false,
          });
        }
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (user && tab === 'profile') {
      fetchDashboard(user).then(setDashInfo).catch(() => {});
    }
  }, [user, tab]);

  if (booting) {
    return (
      <View style={styles.bootCenter}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!user) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <SafeAreaView style={styles.safeRoot} edges={['top', 'bottom', 'left', 'right']}>
          <AuthScreen
            onAuthenticated={(loggedInUser) => {
              setUser(loggedInUser);
              setTab('dashboard');
            }}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  const handleSelectLevel = (lv: number) => {
    if (lv !== currentLevel) {
      setCurrentLevel(lv);
      setCurrentPage(1);
      setFocusedWord(null);
    }
  };

  const handleChangePage = (nextPage: number) => {
    setCurrentPage(Math.max(1, nextPage));
    setFocusedWord(null);
  };

  const handleNavigateTab = (
    nextTab: TabKey,
    subMode?: string,
    targetPage?: number
  ) => {
    if (nextTab === 'vocab') {
      setVocabViewMode(subMode === 'study' ? 'study' : 'roadmap');
    } else if (nextTab === 'practice') {
      setPracticeSubMode(subMode || 'hub');
    }
    if (targetPage && targetPage > 0) setCurrentPage(targetPage);
    setFocusedWord(null);
    setTab(nextTab);
  };

  const openAiChat = (word?: VocabWord | null, autoPrompt?: string) => {
    if (tab !== 'chat') {
      setChatReturnTab(tab);
    }
    if (word) {
      setFocusedWord(word);
    }
    setChatInitialPrompt(autoPrompt || null);
    setTab('chat');
  };

  const weekDates = getCurrentWeekDatesStrings();
  const studiedSet = new Set(dashInfo?.studiedDates || []);
  const todayStr = getLocalTodayString();

  const listenTotal =
    (dashInfo?.user?.listeningCount ?? user.listeningCount ?? 0) +
    (dashInfo?.user?.speakingCount ?? user.speakingCount ?? 0);
  const quizTotal = dashInfo?.user?.readingCount ?? user.readingCount ?? 0;
  const writeTotal = dashInfo?.user?.writingCount ?? user.writingCount ?? 0;
  const sentenceTotal =
    dashInfo?.user?.sentenceCount ?? user.sentenceCount ?? 0;
  const todayWords = dashInfo?.todayWords ?? dashInfo?.user?.todayWords ?? 0;
  const todayExercises =
    dashInfo?.todayExercises ?? dashInfo?.user?.todayExercises ?? 0;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView
        style={[
          styles.safeRoot,
          tab === 'dashboard' && { backgroundColor: '#E5F3E8' },
          (tab === 'vocab' || tab === 'speaking' || tab === 'chat') && {
            backgroundColor: '#EAF5ED',
          },
        ]}
        edges={['top', 'left', 'right']}
      >
        <View style={styles.body}>
          {tab === 'dashboard' && (
            <DashboardScreen
              user={user}
              selectedLevel={currentLevel}
              onSelectLevel={handleSelectLevel}
              onSyncActivePage={(activePage) => setCurrentPage(activePage)}
              onNavigateTab={handleNavigateTab}
              onPracticeSpeakingWord={(word, activePage) => {
                if (activePage) setCurrentPage(activePage);
                setFocusedWord(word);
                setTab('speaking');
              }}
              onOpenAiChat={(word) => openAiChat(word)}
            />
          )}

          {tab === 'vocab' && (
            <VocabScreen
              user={user}
              level={currentLevel}
              page={currentPage}
              initialViewMode={vocabViewMode}
              onChangeLevel={handleSelectLevel}
              onChangePage={handleChangePage}
              onBackHome={() => handleNavigateTab('dashboard')}
              onPracticeSpeaking={(word) => {
                setFocusedWord(word);
                setTab('speaking');
              }}
              onPracticeWriting={(word) => {
                setFocusedWord(word);
                setPracticeSubMode('writing');
                setTab('practice');
              }}
              onAskAi={(word, prompt) => openAiChat(word, prompt)}
            />
          )}

          {tab === 'practice' && (
            <PracticeScreen
              user={user}
              level={currentLevel}
              page={currentPage}
              onChangeLevel={handleSelectLevel}
              onChangePage={handleChangePage}
              initialMode={practiceSubMode}
              initialWord={focusedWord}
              onOpenVocabStudy={() => {
                setVocabViewMode('study');
                setTab('vocab');
              }}
              onOpenSpeaking={(word) => {
                if (word) setFocusedWord(word);
                setTab('speaking');
              }}
              onOpenAiChat={(word) => openAiChat(word)}
              onBackHome={() => handleNavigateTab('dashboard')}
            />
          )}

          {tab === 'chat' && (
            <ChatScreen
              user={user}
              level={currentLevel}
              contextWord={focusedWord}
              initialPrompt={chatInitialPrompt}
              onConsumeInitialPrompt={() => setChatInitialPrompt(null)}
              onBack={() => setTab(chatReturnTab)}
            />
          )}

          {tab === 'speaking' && (
            <SpeakingScreen
              user={user}
              level={currentLevel}
              page={currentPage}
              onChangeLevel={handleSelectLevel}
              onChangePage={handleChangePage}
              initialWord={focusedWord}
              onBackHome={() => handleNavigateTab('dashboard')}
            />
          )}

          {tab === 'profile' && (
            <ScrollView
              style={styles.profileScroll}
              contentContainerStyle={styles.profileContent}
              showsVerticalScrollIndicator={false}
            >
              {/* 1. User Identity & Core Summary Card */}
              <View style={styles.card}>
                <View style={styles.profileRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {(user.fullName || user.username || 'M')
                        .trim()
                        .charAt(0)
                        .toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.profileName} numberOfLines={1}>
                      {user.fullName || user.username}
                    </Text>
                    <Text style={styles.profileSub} numberOfLines={1}>
                      {user.isOffline
                        ? 'Học ngoại tuyến'
                        : user.email || user.username}
                    </Text>
                  </View>

                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.syncStatusChip}
                    onPress={async () => {
                      const res = await checkServerHealth();
                      setHealthStatus(res.message);
                    }}
                  >
                    <Text style={styles.syncStatusChipText}>
                      {user.isOffline ? 'Ngoại tuyến' : 'Đã đồng bộ ✓'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {healthStatus ? (
                  <Text style={[styles.healthNote, { marginBottom: 10 }]}>
                    {healthStatus}
                  </Text>
                ) : null}

                <View style={styles.todaySummaryBar}>
                  <Text style={styles.todaySummaryText}>
                    Hôm nay: {todayWords} từ · {todayExercises} bài tập
                  </Text>
                </View>

                <View style={styles.twoStatsRow}>
                  <View style={styles.statBox}>
                    <Text style={styles.statBig}>
                      {dashInfo?.user?.wordsLearnedCount ??
                        user.wordsLearnedCount ??
                        0}
                    </Text>
                    <Text style={styles.statLabel}>Từ đã thuộc</Text>
                  </View>
                  <View style={styles.statBox}>
                    <View style={styles.streakRowCenter}>
                      <FlameIcon size={19} color={Colors.terracotta} />
                      <Text style={styles.statBig}>
                        {dashInfo?.streakDays ?? user.streakDays ?? 0}
                      </Text>
                    </View>
                    <Text style={styles.statLabel}>Chuỗi ngày</Text>
                  </View>
                </View>

                {/* Monday-Sunday Study Calendar */}
                <Text style={styles.weekTitle}>Tuần này</Text>
                <View style={styles.weekRow}>
                  {WEEK_LABELS.map((label, idx) => {
                    const dateStr = weekDates[idx];
                    const done = studiedSet.has(dateStr);
                    const isToday = dateStr === todayStr;
                    return (
                      <View key={label} style={styles.dayCol}>
                        <Text
                          style={[
                            styles.dayLabel,
                            isToday && styles.dayLabelToday,
                          ]}
                        >
                          {label}
                        </Text>
                        <View
                          style={[
                            styles.dayCircle,
                            done && styles.dayCircleDone,
                            !done && isToday && styles.dayCircleToday,
                          ]}
                        >
                          <Text
                            style={[
                              styles.dayTick,
                              done && styles.dayTickDone,
                            ]}
                          >
                            {done ? '✓' : ''}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* 2. Symmetrical 2x2 Pastel Skill Breakdown Grid */}
              <Text style={styles.sectionHeading}>Kỹ năng</Text>
              <View style={styles.skillGrid}>
                <View
                  style={[
                    styles.skillCard,
                    {
                      backgroundColor: SkillThemes.speaking.bg,
                      borderColor: SkillThemes.speaking.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.skillIconBox,
                      { backgroundColor: SkillThemes.speaking.iconBg },
                    ]}
                  >
                    <MicIcon size={18} color={SkillThemes.speaking.accent} />
                  </View>
                  <View>
                    <Text style={styles.skillCardNum}>{listenTotal}</Text>
                    <Text style={styles.skillCardLabel}>Nghe & Phát âm</Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.skillCard,
                    {
                      backgroundColor: SkillThemes.reading.bg,
                      borderColor: SkillThemes.reading.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.skillIconBox,
                      { backgroundColor: SkillThemes.reading.iconBg },
                    ]}
                  >
                    <CheckCircleIcon
                      size={18}
                      color={SkillThemes.reading.accent}
                    />
                  </View>
                  <View>
                    <Text style={styles.skillCardNum}>{quizTotal}</Text>
                    <Text style={styles.skillCardLabel}>Trắc nghiệm</Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.skillCard,
                    {
                      backgroundColor: SkillThemes.writing.bg,
                      borderColor: SkillThemes.writing.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.skillIconBox,
                      { backgroundColor: SkillThemes.writing.iconBg },
                    ]}
                  >
                    <PenBrushIcon
                      size={17}
                      color={SkillThemes.writing.accent}
                    />
                  </View>
                  <View>
                    <Text style={styles.skillCardNum}>{writeTotal}</Text>
                    <Text style={styles.skillCardLabel}>Tập viết</Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.skillCard,
                    {
                      backgroundColor: SkillThemes.grammar.bg,
                      borderColor: SkillThemes.grammar.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.skillIconBox,
                      { backgroundColor: SkillThemes.grammar.iconBg },
                    ]}
                  >
                    <PracticeIcon
                      size={17}
                      color={SkillThemes.grammar.accent}
                    />
                  </View>
                  <View>
                    <Text style={styles.skillCardNum}>{sentenceTotal}</Text>
                    <Text style={styles.skillCardLabel}>Sắp xếp câu</Text>
                  </View>
                </View>
              </View>

              {/* HSK 1-6 Progress Bars (Desktop CourseSelectionView Colors) */}
              {dashInfo?.levels && dashInfo.levels.length > 0 && (
                <View style={styles.card}>
                  <Text style={[styles.sectionHeading, { marginBottom: 10 }]}>
                    Tiến độ HSK 1 – 6
                  </Text>
                  {dashInfo.levels.map((lv) => {
                    const t = HskColors[lv.level] || HskColors[1];
                    const pct =
                      lv.totalWords > 0
                        ? Math.min(
                            100,
                            Math.round((lv.learnedWords / lv.totalWords) * 100)
                          )
                        : 0;
                    return (
                      <TouchableOpacity
                        key={lv.level}
                        activeOpacity={0.82}
                        style={styles.hskProgRow}
                        onPress={() => {
                          handleSelectLevel(lv.level);
                          handleNavigateTab('vocab', 'roadmap');
                        }}
                      >
                        <View
                          style={[
                            styles.hskProgBadge,
                            { backgroundColor: t.soft },
                          ]}
                        >
                          <Text
                            style={[styles.hskProgBadgeText, { color: t.main }]}
                          >
                            HSK {lv.level}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.hskProgMeta}>
                            <Text style={styles.hskProgTitle}>{t.label}</Text>
                            <Text style={styles.hskProgCount}>
                              {lv.learnedWords}/{lv.totalWords} từ
                            </Text>
                          </View>
                          <View style={styles.hskProgTrack}>
                            <View
                              style={[
                                styles.hskProgFill,
                                {
                                  backgroundColor: t.main,
                                  width: `${
                                    lv.learnedWords > 0 ? Math.max(5, pct) : 0
                                  }%`,
                                },
                              ]}
                            />
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              <TouchableOpacity
                activeOpacity={0.82}
                style={styles.logoutBtn}
                onPress={async () => {
                  await logoutSession();
                  setUser(null);
                }}
              >
                <Text style={styles.logoutBtnText}>
                  {user.isOffline ? 'Đăng nhập' : 'Đăng xuất'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>

        {/* Bottom Navigation Bar — Matches Home Mockup 1:1 */}
        <SafeAreaView edges={['bottom']} style={styles.bottomBarSafe}>
          <View style={styles.bottomBar}>
            <NavTab
              label="Trang chủ"
              active={tab === 'dashboard'}
              onPress={() => handleNavigateTab('dashboard')}
              renderIcon={(c) => <HomeIcon size={21} color={c} />}
            />
            <NavTab
              label="Khóa học"
              active={tab === 'vocab'}
              onPress={() => handleNavigateTab('vocab', 'roadmap')}
              renderIcon={(c) => <BookOpenIcon size={21} color={c} />}
            />
            <NavTab
              label="Ôn tập"
              active={tab === 'practice'}
              onPress={() => handleNavigateTab('practice', 'hub')}
              renderIcon={(c) => <PracticeIcon size={21} color={c} />}
            />
            <NavTab
              label="Thử thách"
              active={tab === 'speaking'}
              onPress={() => handleNavigateTab('speaking')}
              renderIcon={(c) => <TrophyIcon size={21} color={c} />}
            />
            <NavTab
              label="Cá nhân"
              active={tab === 'profile'}
              onPress={() => handleNavigateTab('profile')}
              renderIcon={(c) => <UserIcon size={21} color={c} />}
            />
          </View>
        </SafeAreaView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function NavTab({
  label,
  active,
  onPress,
  renderIcon,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  renderIcon: (color: string) => React.ReactNode;
}) {
  const color = active ? Colors.primaryDark : Colors.textMuted;
  return (
    <TouchableOpacity
      style={styles.navItem}
      activeOpacity={0.75}
      onPress={onPress}
    >
      <View style={[styles.navPill, active && styles.navPillActive]}>
        {renderIcon(color)}
      </View>
      <Text style={[styles.navLabel, active && styles.navLabelActive]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#12382B',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  android: {
    elevation: 2,
  },
  default: {},
});

const styles = StyleSheet.create({
  bootCenter: {
    flex: 1,
    backgroundColor: Colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  safeRoot: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  body: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  bottomBarSafe: {
    backgroundColor: Colors.card,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  bottomBar: {
    flexDirection: 'row',
    paddingTop: 6,
    paddingBottom: 5,
    backgroundColor: Colors.card,
  },
  navItem: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  navPill: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 14,
  },
  navPillActive: {
    backgroundColor: Colors.primarySoft,
  },
  navLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  navLabelActive: {
    color: Colors.primaryDark,
    fontWeight: '800',
  },
  profileScroll: {
    flex: 1,
  },
  profileContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
  },
  profileTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  profileYuBadge: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileYuChar: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.white,
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  pageSub: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textMuted,
  },
  hskProgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 8,
  },
  hskProgBadge: {
    width: 56,
    paddingVertical: 5,
    borderRadius: 9,
    alignItems: 'center',
  },
  hskProgBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  hskProgMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  hskProgTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  hskProgCount: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  hskProgTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#EDF1F6',
    overflow: 'hidden',
  },
  hskProgFill: {
    height: '100%',
    borderRadius: 999,
  },
  syncStatusChip: {
    backgroundColor: Colors.primarySoft,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  syncStatusChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    ...cardShadow,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: Colors.white,
    fontSize: 21,
    fontWeight: '800',
  },
  profileName: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  profileSub: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  todaySummaryBar: {
    backgroundColor: Colors.primarySoft,
    borderRadius: 11,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 14,
    alignItems: 'center',
  },
  todaySummaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  twoStatsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  statBox: {
    flex: 1,
    backgroundColor: Colors.subCard,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  streakRowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statBig: {
    fontSize: 25,
    fontWeight: '800',
    color: Colors.forestDark,
  },
  statLabel: {
    fontSize: 12.5,
    color: Colors.textSecondary,
    fontWeight: '600',
    marginTop: 2,
  },
  weekTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 10,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayCol: {
    alignItems: 'center',
    gap: 6,
  },
  dayLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  dayLabelToday: {
    color: Colors.primaryDark,
    fontWeight: '800',
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.subCard,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleDone: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  dayCircleToday: {
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  dayTick: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMuted,
  },
  dayTickDone: {
    color: Colors.white,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 10,
  },
  skillGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginBottom: 14,
  },
  skillCard: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 12,
    ...cardShadow,
  },
  skillIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skillCardNum: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.forestDark,
  },
  skillCardLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 1,
  },
  settingToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 28,
  },
  settingToggleTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  settingToggleArrow: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  serverInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.subCard,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 44,
    paddingVertical: 10,
    fontSize: 14.5,
    color: Colors.textPrimary,
  },
  checkServerBtn: {
    backgroundColor: Colors.primarySoft,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  checkServerText: {
    color: Colors.primaryDark,
    fontWeight: '700',
    fontSize: 13.5,
  },
  healthNote: {
    marginTop: 8,
    fontSize: 12.5,
    color: Colors.textSecondary,
  },
  logoutBtn: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 14,
    alignItems: 'center',
  },
  logoutBtnText: {
    color: Colors.danger,
    fontWeight: '700',
    fontSize: 15,
  },
});

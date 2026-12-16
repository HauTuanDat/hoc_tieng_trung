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
import { setAudioModeAsync } from 'expo-audio';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Colors, HskColors, SkillThemes } from './src/theme';
import { DashboardResponse, TabKey, UserProfile, VocabWord } from './src/types';
import {
  changeUserPassword,
  checkServerHealth,
  fetchDashboard,
  flushPendingOfflineSync,
  getLocalTodayString,
  initApiStorage,
  logoutSession,
  updateUserProfile,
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
import { ArenaScreen } from './src/screens/ArenaScreen';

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
  const [speakingReturnTab, setSpeakingReturnTab] =
    useState<TabKey>('dashboard');
  const [chatReturnTab, setChatReturnTab] = useState<TabKey>('dashboard');
  const [chatInitialPrompt, setChatInitialPrompt] = useState<string | null>(
    null
  );

  // Profile screen state
  const [dashInfo, setDashInfo] = useState<DashboardResponse | null>(null);
  const [healthStatus, setHealthStatus] = useState('');
  const [accountPanel, setAccountPanel] = useState<'none' | 'profile' | 'password'>('none');
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountMsg, setAccountMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      const state = await initApiStorage();
      if (state.user) {
        setUser(state.user);
        if (!state.user.isOffline) {
          void flushPendingOfflineSync();
        }
      }
      setBooting(false);
    })();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    // Keep full-volume iOS loudspeaker playback (AVAudioSessionCategoryPlayback)
    // everywhere outside SpeakingScreen; SpeakingScreen arms recording on mount.
    if (tab !== 'speaking') {
      setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      }).catch(() => {});
    }
  }, [user, tab]);

  useEffect(() => {
    if (user && tab === 'profile') {
      setEditFullName(user.fullName || user.username || '');
      setEditEmail(user.email || '');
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

  const openSpeaking = (word?: VocabWord | null, targetPage?: number) => {
    if (tab !== 'speaking') {
      setSpeakingReturnTab(tab);
    }
    if (targetPage && targetPage > 0) setCurrentPage(targetPage);
    if (word !== undefined) setFocusedWord(word);
    setTab('speaking');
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
              onPracticeSpeakingWord={(word, activePage) =>
                openSpeaking(word, activePage)
              }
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
              onPracticeSpeaking={(word) => openSpeaking(word)}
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
              onOpenSpeaking={(word) => openSpeaking(word || null)}
              onOpenArena={() => handleNavigateTab('arena')}
              onOpenAiChat={(word) => openAiChat(word)}
              onBackHome={() => handleNavigateTab('dashboard')}
            />
          )}

          {tab === 'arena' && (
            <ArenaScreen
              user={user}
              level={currentLevel}
              page={currentPage}
              onChangeLevel={handleSelectLevel}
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
              onBackHome={() => setTab(speakingReturnTab)}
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

                {/* Quick Account Edit Pills: Edit Profile & Change Password */}
                <View style={styles.accountActionsRow}>
                  <TouchableOpacity
                    activeOpacity={0.84}
                    style={[
                      styles.accountActionPill,
                      accountPanel === 'profile' &&
                        styles.accountActionPillActive,
                    ]}
                    onPress={() => {
                      setAccountMsg(null);
                      setEditFullName(user.fullName || user.username || '');
                      setEditEmail(user.email || '');
                      setAccountPanel((p) =>
                        p === 'profile' ? 'none' : 'profile'
                      );
                    }}
                  >
                    <Text
                      style={[
                        styles.accountActionText,
                        accountPanel === 'profile' &&
                          styles.accountActionTextActive,
                      ]}
                    >
                      ✎ Đổi họ tên / Email
                    </Text>
                  </TouchableOpacity>

                  {!user.isOffline ? (
                    <TouchableOpacity
                      activeOpacity={0.84}
                      style={[
                        styles.accountActionPill,
                        accountPanel === 'password' &&
                          styles.accountActionPillActive,
                      ]}
                      onPress={() => {
                        setAccountMsg(null);
                        setOldPassword('');
                        setNewPassword('');
                        setConfirmPassword('');
                        setAccountPanel((p) =>
                          p === 'password' ? 'none' : 'password'
                        );
                      }}
                    >
                      <Text
                        style={[
                          styles.accountActionText,
                          accountPanel === 'password' &&
                            styles.accountActionTextActive,
                        ]}
                      >
                        🔒 Đổi mật khẩu
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {accountPanel === 'profile' ? (
                  <View style={styles.accountEditBox}>
                    <Text style={styles.accountFieldLabel}>Họ và tên</Text>
                    <TextInput
                      style={styles.accountInput}
                      value={editFullName}
                      onChangeText={setEditFullName}
                      placeholder="Nhập họ và tên hiển thị"
                      placeholderTextColor="#7A9787"
                    />
                    <Text style={styles.accountFieldLabel}>Email liên hệ</Text>
                    <TextInput
                      style={styles.accountInput}
                      value={editEmail}
                      onChangeText={setEditEmail}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      placeholder="Nhập địa chỉ email"
                      placeholderTextColor="#7A9787"
                    />

                    {accountMsg ? (
                      <Text
                        style={[
                          styles.accountFeedbackText,
                          { color: accountMsg.ok ? '#0A694D' : Colors.danger },
                        ]}
                      >
                        {accountMsg.text}
                      </Text>
                    ) : null}

                    <TouchableOpacity
                      activeOpacity={0.86}
                      disabled={savingAccount}
                      style={styles.accountSaveBtn}
                      onPress={async () => {
                        if (!editFullName.trim()) {
                          setAccountMsg({
                            ok: false,
                            text: 'Vui lòng nhập họ và tên hiển thị.',
                          });
                          return;
                        }
                        setSavingAccount(true);
                        setAccountMsg(null);
                        try {
                          const res = await updateUserProfile(
                            user,
                            editFullName.trim(),
                            editEmail.trim()
                          );
                          if (res.user) {
                            setUser(res.user);
                          }
                          setAccountMsg({ ok: true, text: res.message });
                        } catch (err: any) {
                          setAccountMsg({
                            ok: false,
                            text:
                              err?.message ||
                              'Chưa cập nhật được hồ sơ. Hãy thử lại sau.',
                          });
                        } finally {
                          setSavingAccount(false);
                        }
                      }}
                    >
                      {savingAccount ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.accountSaveBtnText}>
                          Lưu thông tin hồ sơ
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                ) : null}

                {accountPanel === 'password' && !user.isOffline ? (
                  <View style={styles.accountEditBox}>
                    <Text style={styles.accountFieldLabel}>
                      Mật khẩu hiện tại
                    </Text>
                    <TextInput
                      style={styles.accountInput}
                      value={oldPassword}
                      onChangeText={setOldPassword}
                      secureTextEntry
                      placeholder="Nhập mật khẩu hiện tại"
                      placeholderTextColor="#7A9787"
                    />
                    <Text style={styles.accountFieldLabel}>Mật khẩu mới</Text>
                    <TextInput
                      style={styles.accountInput}
                      value={newPassword}
                      onChangeText={setNewPassword}
                      secureTextEntry
                      placeholder="Tối thiểu 6 ký tự"
                      placeholderTextColor="#7A9787"
                    />
                    <Text style={styles.accountFieldLabel}>
                      Xác nhận mật khẩu mới
                    </Text>
                    <TextInput
                      style={styles.accountInput}
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry
                      placeholder="Nhập lại mật khẩu mới"
                      placeholderTextColor="#7A9787"
                    />

                    {accountMsg ? (
                      <Text
                        style={[
                          styles.accountFeedbackText,
                          { color: accountMsg.ok ? '#0A694D' : Colors.danger },
                        ]}
                      >
                        {accountMsg.text}
                      </Text>
                    ) : null}

                    <TouchableOpacity
                      activeOpacity={0.86}
                      disabled={savingAccount}
                      style={styles.accountSaveBtn}
                      onPress={async () => {
                        if (!oldPassword || !newPassword) {
                          setAccountMsg({
                            ok: false,
                            text: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.',
                          });
                          return;
                        }
                        if (newPassword.length < 6) {
                          setAccountMsg({
                            ok: false,
                            text: 'Mật khẩu mới cần có ít nhất 6 ký tự.',
                          });
                          return;
                        }
                        if (newPassword !== confirmPassword) {
                          setAccountMsg({
                            ok: false,
                            text: 'Mật khẩu xác nhận chưa trùng khớp.',
                          });
                          return;
                        }
                        setSavingAccount(true);
                        setAccountMsg(null);
                        try {
                          const res = await changeUserPassword(
                            oldPassword,
                            newPassword
                          );
                          setOldPassword('');
                          setNewPassword('');
                          setConfirmPassword('');
                          setAccountMsg({ ok: true, text: res.message });
                        } catch (err: any) {
                          setAccountMsg({
                            ok: false,
                            text:
                              err?.message ||
                              'Chưa đổi được mật khẩu. Hãy kiểm tra lại mật khẩu hiện tại.',
                          });
                        } finally {
                          setSavingAccount(false);
                        }
                      }}
                    >
                      {savingAccount ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.accountSaveBtnText}>
                          Cập nhật mật khẩu
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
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
              active={tab === 'arena'}
              onPress={() => handleNavigateTab('arena')}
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
  const color = active ? '#0A694D' : '#678273';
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
    shadowColor: '#0A4733',
    shadowOpacity: 0.06,
    shadowRadius: 13,
    shadowOffset: { width: 0, height: 5 },
  },
  android: {
    elevation: 2,
  },
  default: {},
});

const styles = StyleSheet.create({
  bootCenter: {
    flex: 1,
    backgroundColor: '#EAF5ED',
    justifyContent: 'center',
    alignItems: 'center',
  },
  safeRoot: {
    flex: 1,
    backgroundColor: '#EAF5ED',
  },
  body: {
    flex: 1,
    backgroundColor: '#EAF5ED',
  },
  bottomBarSafe: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#D6E9DA',
  },
  bottomBar: {
    flexDirection: 'row',
    paddingTop: 6,
    paddingBottom: 5,
    backgroundColor: '#FFFFFF',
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
    backgroundColor: '#DFF2E5',
  },
  navLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#678273',
  },
  navLabelActive: {
    color: '#0A694D',
    fontWeight: '800',
  },
  profileScroll: {
    flex: 1,
  },
  profileContent: {
    paddingHorizontal: 15,
    paddingTop: 10,
    paddingBottom: 28,
  },
  hskProgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 8,
  },
  hskProgBadge: {
    width: 58,
    paddingVertical: 5,
    borderRadius: 10,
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
    fontWeight: '800',
    color: '#153628',
  },
  hskProgCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B6B5A',
  },
  hskProgTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#E6F2EA',
    overflow: 'hidden',
  },
  hskProgFill: {
    height: '100%',
    borderRadius: 999,
  },
  syncStatusChip: {
    backgroundColor: '#E1F3E7',
    borderWidth: 1,
    borderColor: '#BFE0C9',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  syncStatusChipText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0A694D',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 17,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    ...cardShadow,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    marginBottom: 12,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#0A694D',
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
    color: '#133426',
  },
  profileSub: {
    fontSize: 13,
    color: '#4D6D5C',
    marginTop: 2,
  },
  accountActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  accountActionPill: {
    backgroundColor: '#F1F9F4',
    borderWidth: 1,
    borderColor: '#CCE2D3',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  accountActionPillActive: {
    backgroundColor: '#0A694D',
    borderColor: '#0A694D',
  },
  accountActionText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#184331',
  },
  accountActionTextActive: {
    color: '#FFFFFF',
  },
  accountEditBox: {
    backgroundColor: '#F4FAF6',
    borderWidth: 1,
    borderColor: '#D3E7D8',
    borderRadius: 18,
    padding: 13,
    marginBottom: 14,
  },
  accountFieldLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1B3F2F',
    marginBottom: 5,
  },
  accountInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CCE2D2',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#133325',
    marginBottom: 10,
  },
  accountFeedbackText: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 9,
    lineHeight: 18,
  },
  accountSaveBtn: {
    backgroundColor: '#0A694D',
    borderRadius: 22,
    minHeight: 43,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  accountSaveBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  todaySummaryBar: {
    backgroundColor: '#E6F5EC',
    borderRadius: 13,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 13,
    alignItems: 'center',
  },
  todaySummaryText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0A694D',
  },
  twoStatsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#F5FBF7',
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D5E8DA',
  },
  streakRowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statBig: {
    fontSize: 25,
    fontWeight: '800',
    color: '#0E4833',
  },
  statLabel: {
    fontSize: 12.5,
    color: '#4B6B5A',
    fontWeight: '700',
    marginTop: 2,
  },
  weekTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#3D5F4E',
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
    fontWeight: '700',
    color: '#6E897A',
  },
  dayLabelToday: {
    color: '#0A694D',
    fontWeight: '800',
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3FAF5',
    borderWidth: 1,
    borderColor: '#CFE3D4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleDone: {
    backgroundColor: '#0A694D',
    borderColor: '#0A694D',
  },
  dayCircleToday: {
    borderWidth: 2,
    borderColor: '#0A694D',
  },
  dayTick: {
    fontSize: 14,
    fontWeight: '800',
    color: '#6E897A',
  },
  dayTickDone: {
    color: Colors.white,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#133527',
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
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    borderRadius: 18,
    paddingVertical: 13,
    paddingHorizontal: 12,
    ...cardShadow,
  },
  skillIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skillCardNum: {
    fontSize: 18,
    fontWeight: '800',
    color: '#123A2A',
  },
  skillCardLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B6B5A',
    marginTop: 1,
  },
  healthNote: {
    marginTop: 4,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#345847',
  },
  logoutBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: Colors.dangerBorder,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 24,
    alignItems: 'center',
    ...cardShadow,
  },
  logoutBtnText: {
    color: Colors.danger,
    fontWeight: '800',
    fontSize: 15,
  },
});

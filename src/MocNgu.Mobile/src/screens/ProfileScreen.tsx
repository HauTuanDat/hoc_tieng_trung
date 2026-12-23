import { PrivacySettings } from '../components/PrivacySettings';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { HitSlop, HskColors, Zen } from '../theme';
import {
  DashboardResponse,
  LevelSummary,
  TabKey,
  UserProfile,
} from '../types';
import {
  changeUserPassword,
  checkServerHealth,
  fetchDashboard,
  getLocalTodayString,
  logoutSession,
  peekCachedDashboard,
  updateUserProfile,
} from '../services/api';
import { OFFLINE_VOCAB_BY_LEVEL } from '../data/offlineVocab';
import {
  ChevronRightIcon,
  CloseIcon,
  FlameIcon,
  GearIcon,
} from '../components/Icons';
import {
  AppErrorState,
  AppSkeletonLoader,
  useSuccessToast,
} from '../components/feedback/AppStateViews';
import { profileStyles as styles } from '../features/profile/profileStyles';

const WEEK_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/**
 * WCAG AA (>= 4.5:1) dark ink tokens for HSK 1-6 badges on their pastel tints
 */
const HSK_AA_INK: Record<number, string> = {
  1: '#085838',
  2: '#0B4F8A',
  3: '#9A3E06',
  4: '#5B21B6',
  5: '#065F68',
  6: '#9F1239',
};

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

function buildFallbackLevels(): LevelSummary[] {
  return [1, 2, 3, 4, 5, 6].map((lv) => {
    const words = OFFLINE_VOCAB_BY_LEVEL[lv] || [];
    return {
      level: lv,
      title: `HSK ${lv}`,
      totalWords: words.length,
      totalPages: Math.max(1, Math.ceil(words.length / 15)),
      learnedWords: 0,
    };
  });
}

export interface ProfileScreenProps {
  user: UserProfile;
  isActive?: boolean;
  onUpdateUser: (updatedUser: UserProfile) => void;
  onSelectLevel: (level: number) => void;
  onNavigateTab: (
    nextTab: TabKey,
    subMode?: string,
    targetPage?: number
  ) => void;
  onLoggedOut: () => void;
}

export function ProfileScreen({
  user,
  isActive = true,
  onUpdateUser,
  onSelectLevel,
  onNavigateTab,
  onLoggedOut,
}: ProfileScreenProps) {
  const [dashInfo, setDashInfo] = useState<DashboardResponse | null>(() =>
    peekCachedDashboard()
  );
  const [loadingDash, setLoadingDash] = useState(() => !peekCachedDashboard());
  const [dashError, setDashError] = useState<string | null>(null);

  // Settings [⚙️] Bottom Sheet state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountPanel, setAccountPanel] = useState<
    'none' | 'profile' | 'password'
  >('none');
  const [editFullName, setEditFullName] = useState(
    user.fullName || user.username || ''
  );
  const [editEmail, setEditEmail] = useState(user.email || '');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);
  const [formError, setFormError] = useState('');
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [healthResult, setHealthResult] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const { showToast: showScreenToast, toastElement: screenToast } =
    useSuccessToast({ bottomOffset: 20 });
  const { showToast: showSheetToast, toastElement: sheetToast } =
    useSuccessToast({ bottomOffset: 24 });

  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!isActive) return;
    let active = true;
    fetchDashboard(user, reload > 0)
      .then(fresh => {
        if (!active) return;
        setDashInfo(fresh);
        setDashError(null);
      })
      .catch(err => {
        if (active && !peekCachedDashboard()) {
          setDashError(err?.message || 'Chưa tải được dữ liệu tiến độ học tập.');
        }
      })
      .finally(() => { if (active) setLoadingDash(false); });
    return () => { active = false; };
  }, [isActive, user, reload]);

  const weekDates = useMemo(() => getCurrentWeekDatesStrings(), []);
  const studiedSet = useMemo(
    () => new Set(dashInfo?.studiedDates || []),
    [dashInfo?.studiedDates]
  );
  const todayStr = getLocalTodayString();

  // Always guarantee all 6 HSK levels 1-6 are displayed
  const sixLevels: LevelSummary[] = useMemo(() => {
    const fallback = buildFallbackLevels();
    const byLv = new Map<number, LevelSummary>();
    for (const f of fallback) byLv.set(f.level, f);
    if (dashInfo?.levels) {
      for (const item of dashInfo.levels) {
        if (item.level >= 1 && item.level <= 6) {
          byLv.set(item.level, item);
        }
      }
    }
    return [1, 2, 3, 4, 5, 6].map((lv) => byLv.get(lv)!);
  }, [dashInfo]);

  // Active level for the Unified Bento progress bar (in-progress level or HSK 1)
  const activeLevelStat = useMemo(() => {
    const inProgress = sixLevels.find(
      (l) => l.learnedWords > 0 && l.learnedWords < l.totalWords
    );
    if (inProgress) return inProgress;
    const anyStarted = [...sixLevels]
      .reverse()
      .find((l) => l.learnedWords > 0);
    return anyStarted || sixLevels[0];
  }, [sixLevels]);

  const activeLevelPct =
    activeLevelStat.totalWords > 0
      ? Math.min(
          100,
          Math.round(
            (activeLevelStat.learnedWords / activeLevelStat.totalWords) * 100
          )
        )
      : 0;

  const totalLearned =
    dashInfo?.user?.wordsLearnedCount ?? user.wordsLearnedCount ?? 0;
  const streakDays = dashInfo?.streakDays ?? user.streakDays ?? 0;
  const displayName = (user.fullName || user.username || 'Người học').trim();

  const openSettingsSheet = () => {
    setFormError('');
    setHealthResult(null);
    setAccountPanel('none');
    setEditFullName(user.fullName || user.username || '');
    setEditEmail(user.email || '');
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setSettingsOpen(true);
  };

  const handleSaveProfile = async () => {
    if (!editFullName.trim()) {
      setFormError('Vui lòng nhập tên hiển thị.');
      return;
    }
    setSavingAccount(true);
    setFormError('');
    try {
      const res = await updateUserProfile(
        user,
        editFullName.trim(),
        editEmail.trim()
      );
      if (res.user) {
        onUpdateUser(res.user);
      }
      setAccountPanel('none');
      setSettingsOpen(false);
      showScreenToast(res.message || 'Đã lưu thông tin hồ sơ', 'success');
    } catch (err: any) {
      const msg =
        err?.message || 'Chưa cập nhật được hồ sơ. Hãy thử lại sau.';
      setFormError(msg);
      showSheetToast(msg, 'error');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleSavePassword = async () => {
    if (!oldPassword || !newPassword) {
      setFormError('Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.');
      return;
    }
    if (newPassword.length < 6) {
      setFormError('Mật khẩu mới cần có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('Mật khẩu xác nhận chưa trùng khớp.');
      return;
    }
    setSavingAccount(true);
    setFormError('');
    try {
      const res = await changeUserPassword(oldPassword, newPassword);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setAccountPanel('none');
      setSettingsOpen(false);
      showScreenToast(res.message || 'Đã cập nhật mật khẩu', 'success');
    } catch (err: any) {
      const msg =
        err?.message ||
        'Chưa đổi được mật khẩu. Hãy kiểm tra lại mật khẩu hiện tại.';
      setFormError(msg);
      showSheetToast(msg, 'error');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleCheckServer = async () => {
    if (checkingHealth) return;
    setCheckingHealth(true);
    try {
      const res = await checkServerHealth();
      setHealthResult({ ok: res.ok, text: res.message });
      showSheetToast(res.message, res.ok ? 'success' : 'error');
    } catch (err: any) {
      const msg = err?.message || 'Chưa kết nối được tới máy chủ.';
      setHealthResult({ ok: false, text: msg });
      showSheetToast(msg, 'error');
    } finally {
      setCheckingHealth(false);
    }
  };

  const performLogout = async () => {
    setSettingsOpen(false);
    await logoutSession();
    onLoggedOut();
  };

  const handleConfirmLogout = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (
        window.confirm(
          'Bạn có chắc muốn đăng xuất tài khoản? Tiến độ đã đồng bộ vẫn được lưu an toàn.'
        )
      ) {
        void performLogout();
      }
      return;
    }

    Alert.alert(
      'Đăng xuất tài khoản?',
      'Tiến độ học tập đã đồng bộ của bạn vẫn được giữ an toàn trên máy chủ.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Đăng xuất',
          style: 'destructive',
          onPress: () => {
            void performLogout();
          },
        },
      ]
    );
  };

  return (
    <View style={styles.screenRoot}>
      <ScrollView
        style={styles.profileScroll}
        contentContainerStyle={styles.profileContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Clean Top Identity Row: Avatar + Name + Sync Status (Left) & ONLY 1 [⚙️] 44x44 (Right) */}
        <View style={styles.identityHeaderRow}>
          <View style={styles.identityLeftCluster}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {displayName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.profileName} numberOfLines={1}>
                {displayName}
              </Text>
              <Text
                style={[
                  styles.syncStatusLine,
                  user.isOffline && styles.syncStatusOffline,
                ]}
                numberOfLines={1}
              >
                {user.isOffline ? 'Chế độ ngoại tuyến' : 'Đã đồng bộ ✓'}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            hitSlop={HitSlop.sm}
            style={styles.gearCircleBtn}
            onPress={openSettingsSheet}
            accessibilityRole="button"
            accessibilityLabel="Cài đặt tài khoản"
          >
            <GearIcon size={20} color={Zen.ink} />
          </TouchableOpacity>
        </View>

        {loadingDash && !dashInfo ? (
          <AppSkeletonLoader
            rows={4}
            showHero
            label="Đang tải hồ sơ học tập…"
          />
        ) : dashError && !dashInfo ? (
          <AppErrorState
            message={dashError}
            onRetry={() => {
              setLoadingDash(true);
              setDashError(null);
              setReload(n => n + 1);
            }}
          />
        ) : (
          <>
            {/* 2. Unified Achievement Bento Card (0 TextInputs on facade!) */}
            <View style={styles.bentoCard}>
              <View style={styles.twoStatsRow}>
                <View style={styles.statBoxLearned}>
                  <Text style={styles.statBigLearned}>{totalLearned}</Text>
                  <Text style={styles.statLabel}>Từ đã thuộc</Text>
                </View>

                <View style={styles.statBoxStreak}>
                  <View style={styles.streakValueRow}>
                    <FlameIcon size={21} color={Zen.coral} />
                    <Text style={styles.statBigStreak}>{streakDays}</Text>
                  </View>
                  <Text style={styles.statLabel}>Ngày liên tiếp</Text>
                </View>
              </View>

              {/* Active Level Progress Bar */}
              <TouchableOpacity
                activeOpacity={0.84}
                style={styles.activeLevelBlock}
                onPress={() => {
                  onSelectLevel(activeLevelStat.level);
                  onNavigateTab('vocab', 'roadmap');
                }}
                accessibilityRole="button"
                accessibilityLabel={`Tiến độ HSK ${activeLevelStat.level}: ${activeLevelStat.learnedWords} trên ${activeLevelStat.totalWords} từ`}
              >
                <View style={styles.activeLevelHeader}>
                  <Text style={styles.activeLevelTitle}>
                    Tiến độ HSK {activeLevelStat.level}
                  </Text>
                  <Text style={styles.activeLevelCount}>
                    {activeLevelStat.learnedWords} /{' '}
                    {activeLevelStat.totalWords} từ ({activeLevelPct}%)
                  </Text>
                </View>
                <View style={styles.activeLevelTrack}>
                  <View
                    style={[
                      styles.activeLevelFill,
                      {
                        width: `${
                          activeLevelStat.learnedWords > 0
                            ? Math.max(4, activeLevelPct)
                            : 0
                        }%`,
                      },
                    ]}
                  />
                </View>
              </TouchableOpacity>

              <View style={styles.bentoDivider} />

              {/* 7-Day Study Calendar T2 - CN */}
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
                          isToday &&
                            (done
                              ? styles.dayLabelTodayDone
                              : styles.dayLabelToday),
                        ]}
                      >
                        {label}
                      </Text>
                      <View
                        style={[
                          styles.dayCircle,
                          done && styles.dayCircleDone,
                          !done && isToday && styles.dayCircleTodayPending,
                        ]}
                      >
                        {done ? (
                          <Text style={styles.dayTickDone}>✓</Text>
                        ) : isToday ? (
                          <View style={styles.dayTodayDot} />
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* 3. HSK 1 - 6 Progress Card (WCAG AA Ink) + AI Panda Tutor Shortcut */}
            <View style={styles.hskCard}>
              <Text style={styles.cardSectionTitle}>Tiến độ HSK 1 – 6</Text>

              {sixLevels.map((lv) => {
                const t = HskColors[lv.level] || HskColors[1];
                const aaInk = HSK_AA_INK[lv.level] || Zen.onPrimarySoft;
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
                      onSelectLevel(lv.level);
                      onNavigateTab('vocab', 'roadmap');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Mở lộ trình HSK ${lv.level}, đã thuộc ${lv.learnedWords} trên ${lv.totalWords} từ`}
                  >
                    <View
                      style={[
                        styles.hskProgBadge,
                        { backgroundColor: t.soft, borderColor: t.border },
                      ]}
                    >
                      <Text
                        style={[styles.hskProgBadgeText, { color: aaInk }]}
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

              {/* Light Shortcut to AI Panda Tutor */}
              <TouchableOpacity
                activeOpacity={0.82}
                style={styles.aiShortcutRow}
                onPress={() => onNavigateTab('chat')}
                accessibilityRole="button"
                accessibilityLabel="Mở Gia sư AI"
              >
                <View style={styles.aiShortcutLeft}>
                  <Text style={styles.aiShortcutEmoji}>🐼</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.aiShortcutTitle}>Mở Gia sư AI</Text>
                    <Text style={styles.aiShortcutSub}>
                      Hỏi đáp từ vựng & ngữ pháp HSK
                    </Text>
                  </View>
                </View>
                <ChevronRightIcon size={17} color={Zen.inkMuted} />
              </TouchableOpacity>
            </View>
          </>
        )}
      </ScrollView>

      {/* Settings [⚙️] Bottom Sheet Modal (100% Account Features Preserved) */}
      <Modal
        visible={settingsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setSettingsOpen(false)}
          />

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.sheetKeyboardWrap}
          >
            <View style={styles.settingsSheet}>
              <View style={styles.sheetHandle} />

              <View style={styles.sheetHeaderRow}>
                <Text style={styles.sheetTitle}>Cài đặt tài khoản</Text>
                <TouchableOpacity
                  activeOpacity={0.8}
                  hitSlop={HitSlop.md}
                  style={styles.sheetCloseBtn}
                  onPress={() => setSettingsOpen(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Đóng cài đặt"
                >
                  <CloseIcon size={18} color={Zen.ink} />
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.sheetScrollContent}
              >
                <View style={styles.sheetAccountSummary}>
                  <Text style={styles.sheetAccountName} numberOfLines={1}>
                    {displayName}
                  </Text>
                  <Text style={styles.sheetAccountEmail} numberOfLines={1}>
                    {user.isOffline
                      ? 'Đang học ngoại tuyến trên thiết bị này'
                      : user.email || user.username}
                  </Text>
                </View>

                {/* If Offline: Primary Sign-in / Sync Account CTA */}
                {user.isOffline ? (
                  <TouchableOpacity
                    activeOpacity={0.86}
                    style={styles.offlineSyncPrimaryBtn}
                    onPress={() => {
                      void performLogout();
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.offlineSyncPrimaryText}>
                      Đăng nhập / Đồng bộ tài khoản
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {/* 1. Expandable: Edit Display Name / Email */}
                <TouchableOpacity
                  activeOpacity={0.84}
                  style={[
                    styles.sheetMenuItem,
                    accountPanel === 'profile' && styles.sheetMenuItemActive,
                  ]}
                  onPress={() => {
                    setFormError('');
                    setEditFullName(user.fullName || user.username || '');
                    setEditEmail(user.email || '');
                    setAccountPanel((p) =>
                      p === 'profile' ? 'none' : 'profile'
                    );
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.sheetMenuLabel}>
                    ✎ Đổi tên hiển thị / Email
                  </Text>
                  <Text style={styles.sheetMenuChevron}>
                    {accountPanel === 'profile' ? '▴' : '▾'}
                  </Text>
                </TouchableOpacity>

                {accountPanel === 'profile' ? (
                  <View style={styles.sheetExpandBox}>
                    <Text style={styles.fieldLabel}>Tên hiển thị</Text>
                    <TextInput
                      style={styles.fieldInput}
                      value={editFullName}
                      onChangeText={setEditFullName}
                      placeholder="Nhập tên hiển thị"
                      placeholderTextColor={Zen.inkSubtle}
                    />

                    <Text style={styles.fieldLabel}>Email liên hệ</Text>
                    <TextInput
                      style={styles.fieldInput}
                      value={editEmail}
                      onChangeText={setEditEmail}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      placeholder="Nhập địa chỉ email"
                      placeholderTextColor={Zen.inkSubtle}
                    />

                    {formError ? (
                      <Text style={styles.inlineErrorText}>{formError}</Text>
                    ) : null}

                    <TouchableOpacity
                      activeOpacity={0.86}
                      disabled={savingAccount}
                      style={styles.saveActionBtn}
                      onPress={() => {
                        void handleSaveProfile();
                      }}
                    >
                      {savingAccount ? (
                        <ActivityIndicator size="small" color={Zen.onPrimary} />
                      ) : (
                        <Text style={styles.saveActionBtnText}>
                          Lưu thông tin hồ sơ
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                ) : null}

                {/* 2. Expandable: Change Password (Online accounts) */}
                {!user.isOffline ? (
                  <>
                    <TouchableOpacity
                      activeOpacity={0.84}
                      style={[
                        styles.sheetMenuItem,
                        accountPanel === 'password' &&
                          styles.sheetMenuItemActive,
                      ]}
                      onPress={() => {
                        setFormError('');
                        setOldPassword('');
                        setNewPassword('');
                        setConfirmPassword('');
                        setAccountPanel((p) =>
                          p === 'password' ? 'none' : 'password'
                        );
                      }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.sheetMenuLabel}>🔒 Đổi mật khẩu</Text>
                      <Text style={styles.sheetMenuChevron}>
                        {accountPanel === 'password' ? '▴' : '▾'}
                      </Text>
                    </TouchableOpacity>

                    {accountPanel === 'password' ? (
                      <View style={styles.sheetExpandBox}>
                        <Text style={styles.fieldLabel}>Mật khẩu hiện tại</Text>
                        <TextInput
                          style={styles.fieldInput}
                          value={oldPassword}
                          onChangeText={setOldPassword}
                          secureTextEntry
                          placeholder="Nhập mật khẩu hiện tại"
                          placeholderTextColor={Zen.inkSubtle}
                        />

                        <Text style={styles.fieldLabel}>Mật khẩu mới</Text>
                        <TextInput
                          style={styles.fieldInput}
                          value={newPassword}
                          onChangeText={setNewPassword}
                          secureTextEntry
                          placeholder="Tối thiểu 6 ký tự"
                          placeholderTextColor={Zen.inkSubtle}
                        />

                        <Text style={styles.fieldLabel}>
                          Xác nhận mật khẩu mới
                        </Text>
                        <TextInput
                          style={styles.fieldInput}
                          value={confirmPassword}
                          onChangeText={setConfirmPassword}
                          secureTextEntry
                          placeholder="Nhập lại mật khẩu mới"
                          placeholderTextColor={Zen.inkSubtle}
                        />

                        {formError ? (
                          <Text style={styles.inlineErrorText}>
                            {formError}
                          </Text>
                        ) : null}

                        <TouchableOpacity
                          activeOpacity={0.86}
                          disabled={savingAccount}
                          style={styles.saveActionBtn}
                          onPress={() => {
                            void handleSavePassword();
                          }}
                        >
                          {savingAccount ? (
                            <ActivityIndicator
                              size="small"
                              color={Zen.onPrimary}
                            />
                          ) : (
                            <Text style={styles.saveActionBtnText}>
                              Cập nhật mật khẩu
                            </Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </>
                ) : null}

                {/* 3. Check Server Health */}
                <TouchableOpacity
                  activeOpacity={0.84}
                  disabled={checkingHealth}
                  style={styles.sheetMenuItem}
                  onPress={() => {
                    void handleCheckServer();
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.sheetMenuLabel}>
                    ☁️ Kiểm tra kết nối máy chủ
                  </Text>
                  {checkingHealth ? (
                    <ActivityIndicator size="small" color={Zen.primary} />
                  ) : (
                    <ChevronRightIcon size={16} color={Zen.inkMuted} />
                  )}
                </TouchableOpacity>

                {healthResult ? (
                  <View
                    style={[
                      styles.healthStatusBox,
                      !healthResult.ok && styles.healthStatusBoxErr,
                    ]}
                  >
                    <Text
                      style={[
                        styles.healthStatusText,
                        !healthResult.ok && styles.healthStatusTextErr,
                      ]}
                    >
                      {healthResult.text}
                    </Text>
                  </View>
                ) : null}

                {settingsOpen && <PrivacySettings user={user} onDeleted={performLogout} />}
                {/* 4. Sign Out with Alert.alert Confirmation */}
                {!user.isOffline ? (
                  <TouchableOpacity
                    activeOpacity={0.84}
                    style={styles.logoutMenuBtn}
                    onPress={handleConfirmLogout}
                    accessibilityRole="button"
                  >
                    <Text style={styles.logoutMenuText}>Đăng xuất</Text>
                  </TouchableOpacity>
                ) : null}
              </ScrollView>

              {sheetToast}
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {screenToast}
    </View>
  );
}

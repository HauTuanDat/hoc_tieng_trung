import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Keyboard,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { setAudioModeAsync } from 'expo-audio';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Zen } from './src/theme';
import { TabKey, UserProfile, VocabWord } from './src/types';
import {
  flushPendingOfflineSync,
  initApiStorage,
  prefetchTabBundle,
} from './src/services/api';
import { BottomNavBar } from './src/navigation/BottomNavBar';
import {
  FocusModeProvider,
  FocusScope,
  useFocusEntriesForTab,
} from './src/navigation/FocusModeContext';
import { AuthScreen } from './src/screens/AuthScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { VocabScreen } from './src/screens/VocabScreen';
import { PracticeScreen } from './src/screens/PracticeScreen';
import { SpeakingScreen } from './src/screens/SpeakingScreen';
import { ChatScreen } from './src/screens/ChatScreen';
import { ArenaScreen } from './src/screens/ArenaScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';

/** Full-screen session tabs: bottom bar always hidden there (v3.0 auto-hide). */
const FULLSCREEN_TABS: TabKey[] = ['chat', 'speaking'];

/** Remembers which course / lesson the learner picked so Home can resume it next login. */
export interface HomeProgress {
  courseChosen: boolean;
  lessonStarted: boolean;
  level?: number;
  page?: number;
}
const EMPTY_HOME_PROGRESS: HomeProgress = {
  courseChosen: false,
  lessonStarted: false,
};
const homeProgressKey = (u: UserProfile) =>
  `mocngu.home.progress.v1:${u.id}:${u.username}`;

export default function App() {
  return (
    <FocusModeProvider>
      <AppShell />
    </FocusModeProvider>
  );
}

function AppShell() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [tab, setTab] = useState<TabKey>('dashboard');
  const [visitedTabs, setVisitedTabs] = useState<Record<TabKey, boolean>>({
    dashboard: true,
    vocab: false,
    practice: false,
    arena: false,
    speaking: false,
    profile: false,
    chat: false,
  });
  const [currentLevel, setCurrentLevel] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [vocabViewMode, setVocabViewMode] = useState<'roadmap' | 'study'>(
    'roadmap'
  );
  const [practiceSubMode, setPracticeSubMode] = useState<string>('hub');
  const [practiceNonce, setPracticeNonce] = useState<number>(0);
  // Home search bar and notebook shortcuts ask the vocab roadmap to open a specific section
  const [vocabIntent, setVocabIntent] = useState<{
    mode: 'roadmap' | 'search' | 'notebook' | 'study';
    nonce: number;
  }>({ mode: 'roadmap', nonce: 0 });
  const [translating, setTranslating] = useState(false);
  const [focusedWord, setFocusedWord] = useState<VocabWord | null>(null);
  const [speakingReturnTab, setSpeakingReturnTab] =
    useState<TabKey>('dashboard');
  const [chatReturnTab, setChatReturnTab] = useState<TabKey>('dashboard');
  const [chatInitialPrompt, setChatInitialPrompt] = useState<string | null>(
    null
  );
  const [chatRoleplayId, setChatRoleplayId] = useState<string | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [homeProgress, setHomeProgress] =
    useState<HomeProgress>(EMPTY_HOME_PROGRESS);
  const homeProgressRef = useRef<HomeProgress>(EMPTY_HOME_PROGRESS);

  const progressKey = user ? homeProgressKey(user) : null;
  // Restore the learner's chosen course & last lesson (per account)
  useEffect(() => {
    if (!progressKey) {
      homeProgressRef.current = EMPTY_HOME_PROGRESS;
      return;
    }
    let alive = true;
    AsyncStorage.getItem(progressKey)
      .then((raw) => {
        if (!alive) return;
        const saved: HomeProgress = raw
          ? { ...EMPTY_HOME_PROGRESS, ...JSON.parse(raw) }
          : EMPTY_HOME_PROGRESS;
        homeProgressRef.current = saved;
        setHomeProgress(saved);
        if (saved.level && saved.level >= 1 && saved.level <= 6) {
          setCurrentLevel(saved.level);
          setCurrentPage(saved.page && saved.page > 0 ? saved.page : 1);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [progressKey]);

  const saveHomeProgress = (patch: Partial<HomeProgress>) => {
    const next = { ...homeProgressRef.current, ...patch };
    const prev = homeProgressRef.current;
    if (
      prev.courseChosen === next.courseChosen &&
      prev.lessonStarted === next.lessonStarted &&
      prev.level === next.level &&
      prev.page === next.page
    ) {
      return;
    }
    homeProgressRef.current = next;
    setHomeProgress(next);
    if (user) {
      AsyncStorage.setItem(homeProgressKey(user), JSON.stringify(next)).catch(
        () => {}
      );
    }
  };

  const prevTabRef = useRef<TabKey>('dashboard');
  const audioBootedRef = useRef(false);

  // v3.0 focus mode: entries requested by screens inside the current tab
  const focusEntries = useFocusEntriesForTab(tab);
  const isFocusMode = focusEntries.length > 0;
  const isFullscreenTab = FULLSCREEN_TABS.includes(tab);
  const tabBarHidden = isFocusMode || isFullscreenTab || keyboardOpen;

  const activateTab = (nextTab: TabKey) => {
    setVisitedTabs((prev) =>
      prev[nextTab] ? prev : { ...prev, [nextTab]: true }
    );
    setTab(nextTab);
  };

  useEffect(() => {
    (async () => {
      const state = await initApiStorage();
      if (state.user) {
        setUser(state.user);
        prefetchTabBundle(state.user, 1, 1);
        if (!state.user.isOffline) {
          void flushPendingOfflineSync();
        }
      }
      setBooting(false);
    })();
  }, []);

  // Pre-warm primary tabs & background data shortly after Dashboard paints
  useEffect(() => {
    if (!user) return;
    prefetchTabBundle(user, currentLevel, currentPage);

    const idleTimer = setTimeout(() => {
      setVisitedTabs((prev) =>
        prev.vocab && prev.practice && prev.profile
          ? prev
          : { ...prev, vocab: true, practice: true, profile: true }
      );
    }, 750);
    return () => clearTimeout(idleTimer);
  }, [user, currentLevel, currentPage]);

  useEffect(() => {
    if (Platform.OS === 'web' || !user) return;
    // Only reconfigure native AVAudioSession on initial boot or when leaving SpeakingScreen
    // so normal tab switches never stall on native audio session reconfiguration.
    const leavingSpeaking =
      prevTabRef.current === 'speaking' && tab !== 'speaking';
    if ((!audioBootedRef.current || leavingSpeaking) && tab !== 'speaking') {
      audioBootedRef.current = true;
      setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      }).catch(() => {});
    }
    prevTabRef.current = tab;
  }, [user, tab]);

  // v3.0 auto-hide: hide the tab bar while the soft keyboard is open
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const showEvt =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEvt, () => setKeyboardOpen(true));
    const s2 = Keyboard.addListener(hideEvt, () => setKeyboardOpen(false));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  // Android hardware Back: exit focus mode → leave full-screen session → go Home.
  // Registered once (reads latest state via ref) so screen-level BackHandlers
  // added later still take precedence.
  const backStateRef = useRef({
    tab,
    focusEntries,
    chatReturnTab,
    speakingReturnTab,
    hasUser: !!user,
  });
  React.useLayoutEffect(() => {
    backStateRef.current = {
    tab,
    focusEntries,
    chatReturnTab,
    speakingReturnTab,
    hasUser: !!user,
    };
  });
  const activateTabRef = useRef(activateTab);
  React.useLayoutEffect(() => { activateTabRef.current = activateTab; });

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const s = backStateRef.current;
      if (!s.hasUser) return false;
      const latest = s.focusEntries[s.focusEntries.length - 1];
      if (latest?.onExit) {
        latest.onExit();
        return true;
      }
      if (s.tab === 'chat') {
        activateTabRef.current(s.chatReturnTab);
        return true;
      }
      if (s.tab === 'speaking') {
        activateTabRef.current(s.speakingReturnTab);
        return true;
      }
      if (s.tab !== 'dashboard') {
        activateTabRef.current('dashboard');
        return true;
      }
      return false; // default: exit app from Home
    });
    return () => sub.remove();
  }, []);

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
        <SafeAreaView
          style={styles.safeRoot}
          edges={['top', 'bottom', 'left', 'right']}
        >
          <AuthScreen
            onAuthenticated={(loggedInUser) => {
              setUser(loggedInUser);
              setVisitedTabs({
                dashboard: true,
                vocab: false,
                practice: false,
                arena: false,
                speaking: false,
                profile: false,
                chat: false,
              });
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
      saveHomeProgress({
        courseChosen: true,
        lessonStarted: false,
        level: lv,
        page: 1,
      });
    } else {
      saveHomeProgress({ courseChosen: true, level: lv });
    }
  };

  const handleChangePage = (nextPage: number) => {
    const clamped = Math.max(1, nextPage);
    setCurrentPage(clamped);
    setFocusedWord(null);
  };

  const handleNavigateTab = (
    nextTab: TabKey,
    subMode?: string,
    targetPage?: number
  ) => {
    if (nextTab === 'vocab') {
      setVocabViewMode(subMode === 'study' ? 'study' : 'roadmap');
      const mode =
        subMode === 'notebook' || subMode === 'search' || subMode === 'study'
          ? subMode
          : 'roadmap';
      setVocabIntent((prev) => ({ mode, nonce: prev.nonce + 1 }));
    } else if (nextTab === 'practice') {
      setPracticeSubMode(subMode || 'hub');
      setPracticeNonce((n) => n + 1);
    }
    if (targetPage && targetPage > 0) setCurrentPage(targetPage);
    setFocusedWord(null);
    activateTab(nextTab);
  };

  const openSpeaking = (word?: VocabWord | null, targetPage?: number) => {
    if (tab !== 'speaking') {
      setSpeakingReturnTab(tab);
    }
    if (targetPage && targetPage > 0) setCurrentPage(targetPage);
    if (word !== undefined) setFocusedWord(word);
    activateTab('speaking');
  };

  const openAiChat = (word?: VocabWord | null, autoPrompt?: string) => {
    if (tab !== 'chat') {
      setChatReturnTab(tab);
    }
    if (word) {
      setFocusedWord(word);
    }
    setChatRoleplayId(null);
    setChatInitialPrompt(autoPrompt || null);
    activateTab('chat');
  };

  const openAiRoleplay = (scenarioId: string) => {
    if (tab !== 'chat') {
      setChatReturnTab(tab);
    }
    setChatInitialPrompt(null);
    setChatRoleplayId(scenarioId);
    activateTab('chat');
  };

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView
        style={[
          styles.safeRoot,
          tab === 'vocab' && { backgroundColor: tabBarHidden ? 'white' : '#F3F4FF' },
          tab === 'arena' && { backgroundColor: '#8FD8FF' },
        ]}
        edges={
          tabBarHidden
            ? ['top', 'bottom', 'left', 'right']
            : ['top', 'left', 'right']
        }
      >
        {tab === 'arena' && !tabBarHidden && (
          <Image
            source={require('./assets/arena/lobby-valley.jpg')}
            style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
            resizeMode="cover"
          />
        )}
        <View style={styles.body}>
          {visitedTabs.dashboard && (
            <View
              style={
                tab === 'dashboard' ? styles.tabVisible : styles.tabHidden
              }
            >
              <FocusScope tab="dashboard">
                <DashboardScreen
                  user={user}
                  isActive={tab === 'dashboard'}
                  selectedLevel={currentLevel}
                  courseChosen={homeProgress.courseChosen}
                  resumeLesson={
                    homeProgress.lessonStarted &&
                    homeProgress.level === currentLevel &&
                    homeProgress.page
                      ? { level: homeProgress.level, page: homeProgress.page }
                      : null
                  }
                  onSelectLevel={handleSelectLevel}
                  onSyncActivePage={(activePage) => setCurrentPage(activePage)}
                  onNavigateTab={handleNavigateTab}
                  onPracticeSpeakingWord={(word, activePage) =>
                    openSpeaking(word, activePage)
                  }
                  onOpenAiChat={(word) => openAiChat(word)}
                />
              </FocusScope>
            </View>
          )}

          {visitedTabs.vocab && (
            <View
              style={tab === 'vocab' ? styles.tabVisible : styles.tabHidden}
            >
              <FocusScope tab="vocab">
                <VocabScreen
                  user={user}
                  isActive={tab === 'vocab'}
                  level={currentLevel}
                  page={currentPage}
                  initialViewMode={vocabViewMode}
                  roadmapIntent={vocabIntent}
                  onOpenProfile={() => handleNavigateTab('profile')}
                  onLessonStarted={(lv, pg) =>
                    saveHomeProgress({
                      courseChosen: true,
                      lessonStarted: true,
                      level: lv,
                      page: pg,
                    })
                  }
                  onChangeLevel={handleSelectLevel}
                  onChangePage={handleChangePage}
                  onBackHome={() => handleNavigateTab('dashboard')}
                  onPracticeSpeaking={(word) => openSpeaking(word)}
                  onPracticeWriting={(word) => {
                    setFocusedWord(word);
                    setPracticeSubMode('writing');
                    setPracticeNonce((n) => n + 1);
                    activateTab('practice');
                  }}
                  onAskAi={(word, prompt) => openAiChat(word, prompt)}
                  onStartRoleplay={(scenarioId) => openAiRoleplay(scenarioId)}
                />
              </FocusScope>
            </View>
          )}

          {visitedTabs.practice && (
            <View
              style={tab === 'practice' ? styles.tabVisible : styles.tabHidden}
            >
              <FocusScope tab="practice">
                <PracticeScreen
                  user={user}
                  isActive={tab === 'practice'}
                  level={currentLevel}
                  page={currentPage}
                  onChangeLevel={handleSelectLevel}
                  onChangePage={handleChangePage}
                  initialMode={practiceSubMode}
                  onTranslationChange={setTranslating}
                  modeNonce={practiceNonce}
                  initialWord={focusedWord}
                  onOpenVocabStudy={() => {
                    setVocabViewMode('study');
                    activateTab('vocab');
                  }}
                  onOpenSpeaking={(word) => openSpeaking(word || null)}
                  onOpenArena={() => handleNavigateTab('arena')}
                  onOpenAiChat={(word) => openAiChat(word)}
                  onBackHome={() => handleNavigateTab('dashboard')}
                />
              </FocusScope>
            </View>
          )}

          {visitedTabs.arena && (
            <View
              style={tab === 'arena' ? styles.tabVisible : styles.tabHidden}
            >
              <FocusScope tab="arena">
                <ArenaScreen
                  user={user}
                  isActive={tab === 'arena'}
                  level={currentLevel}
                  page={currentPage}
                  onChangeLevel={handleSelectLevel}
                  onOpenProfile={() => handleNavigateTab('profile')}
                />
              </FocusScope>
            </View>
          )}

          {visitedTabs.profile && (
            <View
              style={tab === 'profile' ? styles.tabVisible : styles.tabHidden}
            >
              <FocusScope tab="profile">
                <ProfileScreen
                  user={user}
                  isActive={tab === 'profile'}
                  onUpdateUser={setUser}
                  onSelectLevel={handleSelectLevel}
                  onNavigateTab={handleNavigateTab}
                  onLoggedOut={() => {
                    setHomeProgress(EMPTY_HOME_PROGRESS);
                    setCurrentLevel(1);
                    setCurrentPage(1);
                    setPracticeSubMode('hub');
                    activateTab('dashboard');
                    setUser(null);
                  }}
                />
              </FocusScope>
            </View>
          )}

          {tab === 'chat' && (
            <FocusScope tab="chat">
              <ChatScreen
                user={user}
                level={currentLevel}
                contextWord={focusedWord}
                initialPrompt={chatInitialPrompt}
                initialRoleplayId={chatRoleplayId}
                onConsumeInitialPrompt={() => setChatInitialPrompt(null)}
                onConsumeInitialRoleplay={() => setChatRoleplayId(null)}
                onBack={() => activateTab(chatReturnTab)}
              />
            </FocusScope>
          )}

          {tab === 'speaking' && (
            <FocusScope tab="speaking">
              <SpeakingScreen
                user={user}
                level={currentLevel}
                page={currentPage}
                onChangeLevel={handleSelectLevel}
                onChangePage={handleChangePage}
                initialWord={focusedWord}
                onBackHome={() => activateTab(speakingReturnTab)}
              />
            </FocusScope>
          )}
        </View>

        <BottomNavBar
          activeTab={tab}
          onNavigateTab={handleNavigateTab}
          hidden={tabBarHidden}
          translating={translating}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  bootCenter: {
    flex: 1,
    backgroundColor: Zen.canvas,
    justifyContent: 'center',
    alignItems: 'center',
  },
  safeRoot: {
    flex: 1,
    backgroundColor: Zen.canvas,
  },
  body: {
    flex: 1,
  },
  tabVisible: {
    flex: 1,
  },
  tabHidden: {
    display: 'none',
  },
});

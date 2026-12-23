import { useNotebook } from './useNotebook';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  AudioQuality,
  getRecordingPermissionsAsync,
  IOSOutputFormat,
  RecordingOptions,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import Svg, { Polygon } from 'react-native-svg';
import { Bamboo, DictionaryLandscape, RecentIcon } from './DictionaryArt';
import { Zen } from '../../theme';
import { UserProfile, VocabWord } from '../../types';
import { speakChinese, stopSpeech } from '../../utils/speech';
import {
  CloseIcon,
  ChevronRightIcon,
  GearIcon,
  MicIcon,
  PenBrushIcon,
  SearchIcon,
  SpeakerIcon,
} from '../../components/Icons';
import { WordThumbAvatar } from '../vocab/VocabVisualCard';
import {
  clearRecentDictionarySearches,
  dictionaryIdentity,
  filterNotebook,
  DictionaryFilterScope,
  DictionaryItem,
  getFeaturedDictionaryItems,
  loadRecentDictionarySearches,
  lookupOutOfVocabularyWithAi,
  pushRecentDictionarySearch,
  searchUnifiedDictionary,
} from './dictionaryEngine';
import { transcribeFreeChineseSpeech } from '../../services/aiScoringService';
import { DictionaryDetailModal } from './DictionaryDetailModal';
import { DictionaryHandwritingModal } from './DictionaryHandwritingModal';

const VOICE_REC_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 64000,
  ios: {
    extension: '.wav',
    outputFormat: IOSOutputFormat.LINEARPCM,
    audioQuality: AudioQuality.MAX,
    sampleRate: 16000,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
};

const SCOPE_FILTERS: { key: DictionaryFilterScope; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 1, label: 'HSK 1' },
  { key: 2, label: 'HSK 2' },
  { key: 3, label: 'HSK 3' },
  { key: 4, label: 'HSK 4' },
  { key: 5, label: 'HSK 5' },
  { key: 6, label: 'HSK 6' },
  { key: 'specialty', label: 'Chuyên ngành' },
];

function StarOutlineGlyph({
  filled,
  size = 18,
}: {
  filled: boolean;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polygon
        points="12,3.2 14.8,8.8 21,9.7 16.5,14.1 17.6,20.2 12,17.3 6.4,20.2 7.5,14.1 3,9.7 9.2,8.8"
        fill={filled ? '#F59E0B' : 'none'}
        stroke={filled ? '#D97706' : '#77857e'}
        strokeWidth={1.85}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export interface DictionaryViewProps {
  user: UserProfile;
  isActive?: boolean;
  initialNotebookMode?: boolean;
  autoFocusKey?: number;
  specialtyLearned: Set<number>;
  onBack: () => void;
  onOpenLessonCard?: (item: DictionaryItem) => void;
  onPracticeSpeaking?: (word: VocabWord) => void;
  onPracticeWriting?: (word: VocabWord) => void;
}

export function DictionaryView({
  user,
  isActive = true,
  initialNotebookMode = false,
  autoFocusKey = 0,
  specialtyLearned,
  onBack,
  onOpenLessonCard,
  onPracticeSpeaking,
  onPracticeWriting,
}: DictionaryViewProps) {
  const notebook = useNotebook(user.id);
  const [notebookMode, setNotebookMode] = useState(initialNotebookMode);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<DictionaryFilterScope>('all');
  const [search, setSearch] = useState<{ key: string; items: DictionaryItem[] } | null>(null);
  const [recentItems, setRecentItems] = useState<DictionaryItem[]>([]);
  const [activeEntry, setActiveEntry] = useState<DictionaryItem | null>(null);

  // Handwriting & Radical modal state
  const [appendCharacter, setAppendCharacter] = useState(false);
  const [drawModalOpen, setDrawModalOpen] = useState(false);
  const [drawInitialTab, setDrawInitialTab] = useState<'draw' | 'radical'>(
    'draw'
  );

  // AI out-of-HSK lookup state
  const aiVersion = useRef(0);
  const recentVersion = useRef(0);
  const [pageSize, setPageSize] = useState(42);
  const [aiLoading, setAiLoading] = useState(false);

  // Voice search state
  const [webListening, setWebListening] = useState(false);
  const [nativeRec, setNativeRec] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const inputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const recognitionRef = useRef<any>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const recorder = useAudioRecorder(VOICE_REC_OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 120);
  const micActive = webListening || nativeRec || recorderState.isRecording;

  useEffect(() => {
    if (autoFocusKey > 0 && !initialNotebookMode) {
      const t = setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
      return () => clearTimeout(t);
    }
  }, [autoFocusKey, initialNotebookMode]);

  useEffect(() => {
    const recent = recentVersion;
    const version = ++recent.current;
    void loadRecentDictionarySearches(user.id).then(items => {
      if (version === recentVersion.current) setRecentItems(items);
    });
    return () => {
      recent.current++;
      stopSpeech();
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, [user.id]);

  const flashNotice = (msg: string, ms = 2500) => {
    setNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(null), ms);
  };

  const searchKey = JSON.stringify([user.id, query.trim(), scope]);
  const viewKey = JSON.stringify([searchKey, notebookMode, isActive]);
  const [lastView, setLastView] = useState(viewKey);
  if (lastView !== viewKey) {
    setLastView(viewKey);
    setAiLoading(false);
    setPageSize(42);
    if (!isActive) {
      setNativeRec(false);
      setTranscribing(false);
      setWebListening(false);
    }
  }
  React.useLayoutEffect(() => {
    const version = aiVersion;
    return () => { version.current++; };
  }, [viewKey]);

  const results = notebookMode
    ? filterNotebook(notebook.items, query, scope)
    : search?.key === searchKey ? search.items : [];
  const searching = !notebookMode && Boolean(query.trim()) && search?.key !== searchKey;

  useEffect(() => {
    if (!isActive || notebookMode || !query.trim()) return;
    let alive = true;
    const timer = setTimeout(() => {
      searchUnifiedDictionary(user, query.trim(), { scope, specialtyLearned, limit: pageSize + 1 })
        .then(items => { if (alive) setSearch({ key: searchKey, items }); })
        .catch(() => { if (alive) setSearch({ key: searchKey, items: [] }); });
    }, 160);
    return () => { alive = false; clearTimeout(timer); };
  }, [user, query, scope, notebookMode, specialtyLearned, searchKey, isActive, pageSize]);

  const handleOpenEntry = (item: DictionaryItem) => {
    aiVersion.current++;
    setAiLoading(false);
    setActiveEntry(item);
    const version = ++recentVersion.current;
    void pushRecentDictionarySearch(user.id, item).then(items => {
      if (version === recentVersion.current) setRecentItems(items);
    }).catch(() => {
      if (version === recentVersion.current) flashNotice('Chưa lưu được lịch sử tra cứu.');
    });
  };

  const handleToggleItemSaved = async (item: DictionaryItem) => {
    try {
      const added = await notebook.toggle(item);
      flashNotice(added ? 'Đã lưu vào Sổ tay' : 'Đã bỏ khỏi Sổ tay');
    } catch {
      flashNotice('Chưa lưu được thay đổi trên thiết bị.');
    }
  };

  const handleAiLookup = async () => {
    const clean = query.trim();
    if (!clean || aiLoading) return;
    if (user.isOffline) {
      flashNotice(
        'Tra từ ngoài HSK bằng AI cần đăng nhập kết nối máy chủ.'
      );
      return;
    }

    const version = ++aiVersion.current;
    const isCurrent = () => version === aiVersion.current;
    setAiLoading(true);
    try {
      const aiItem = await lookupOutOfVocabularyWithAi(user, clean, isCurrent);
      if (!isCurrent()) return;
      if (aiItem) {
        handleOpenEntry(aiItem);
      } else {
        flashNotice(
          `Chưa tạo được mục từ AI cho «${clean}», bạn hãy thử lại nhé.`
        );
      }
    } finally {
      if (isCurrent()) setAiLoading(false);
    }
  };

  const recording = useRef(false);
  const busyMic = useRef(false);
  const voiceVersion = useRef(0);
  const ownsAudioMode = useRef(false);

  const restorePlayback = React.useCallback(async () => {
    if (!ownsAudioMode.current) return;
    ownsAudioMode.current = false;
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isActive) return;
    const version = voiceVersion;
    return () => {
      version.current++;
      const web = recognitionRef.current;
      recognitionRef.current = null;
      if (web) {
        web.onresult = web.onerror = web.onend = null;
        try { web.stop(); } catch { /* Already stopped. */ }
      }
      if (recording.current) {
        recording.current = false;
        void (async () => {
          try { await recorder.stop(); } catch { /* Recorder was released. */ }
          await restorePlayback();
        })();
      } else {
        void restorePlayback();
      }
    };
  }, [isActive, recorder, restorePlayback, user.id]);

  const handleVoiceSearch = async () => {
    if (transcribing || busyMic.current || !isActive) return;
    if (webListening && recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* Already stopped. */ }
      setWebListening(false);
      return;
    }

    const version = ++voiceVersion.current;
    const current = () => version === voiceVersion.current;
    const applySpeech = (result: string) => {
      const heard = result.replace(/[。！？!?.,，\s]/g, '').trim();
      if (current() && heard) {
        setNotebookMode(false);
        setQuery(heard);
        setNotice(null);
        return true;
      }
      return false;
    };

    if (recording.current) {
      busyMic.current = true;
      try {
        const elapsed = recorderState.durationMillis ?? 0;
        if (elapsed < 220) await new Promise(resolve => setTimeout(resolve, 220 - elapsed));
        if (!current()) return;
        recording.current = false;
        await recorder.stop();
        await restorePlayback();
        if (!current()) return;
        setNativeRec(false);
        const uri = recorder.uri || recorderState.url;
        if (!uri) {
          flashNotice('Chưa thu được âm thanh. Hãy thử lại.');
          return;
        }
        setTranscribing(true);
        flashNotice('Đang nhận diện từ vừa đọc…', 3500);
        const stt = await transcribeFreeChineseSpeech(uri);
        if (current() && !(stt.ok && applySpeech(stt.transcript || ''))) {
          flashNotice(stt.message || 'Chưa nghe rõ. Hãy đọc lại từ tiếng Trung.');
        }
      } catch {
        if (current()) flashNotice('Chưa nhận diện được giọng nói. Hãy thử lại.');
      } finally {
        await restorePlayback();
        busyMic.current = false;
        if (current()) {
          setNativeRec(false);
          setTranscribing(false);
        }
      }
      return;
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          stopSpeech();
          const rec = new SpeechRec();
          rec.lang = 'zh-CN';
          rec.interimResults = false;
          rec.maxAlternatives = 1;
          rec.onresult = (evt: any) => applySpeech(evt?.results?.[0]?.[0]?.transcript || '');
          rec.onerror = () => {
            setWebListening(false);
            flashNotice('Không thu được giọng nói trên trình duyệt.');
          };
          rec.onend = () => setWebListening(false);
          recognitionRef.current = rec;
          rec.start();
          setWebListening(true);
          flashNotice('Hãy đọc từ tiếng Trung cần tra…');
          return;
        } catch {
          setWebListening(false);
        }
      }
    }

    if (user.isOffline) {
      flashNotice('Hãy đăng nhập và kết nối mạng để tra bằng giọng nói.');
      return;
    }
    busyMic.current = true;
    try {
      stopSpeech();
      let perm = await getRecordingPermissionsAsync();
      if (!current()) return;
      if (!perm.granted) perm = await requestRecordingPermissionsAsync();
      if (!current()) return;
      if (!perm.granted) {
        flashNotice('Bạn hãy cấp quyền Micro để tra từ bằng giọng nói.');
        return;
      }
      if (Platform.OS !== 'web') {
        await setAudioModeAsync({
          allowsRecording: true, playsInSilentMode: true, shouldRouteThroughEarpiece: false,
        });
        ownsAudioMode.current = true;
      }
      if (!current()) return;
      await recorder.prepareToRecordAsync();
      if (!current()) {
        await recorder.stop();
        return;
      }
      recorder.record();
      recording.current = true;
      setNativeRec(true);
      flashNotice('Đang thu âm. Chạm lại nút Micro để tìm từ.', 5500);
    } catch {
      if (current()) flashNotice('Thiết bị chưa sẵn sàng bật Micro.');
    } finally {
      if (!recording.current) await restorePlayback();
      busyMic.current = false;
    }
  };

  const { width, height, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 360;
  const stacked = width / fontScale < 305;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const cleanQuery = query.trim();
  const discovery = !notebookMode && !cleanQuery;
  const featuredItems = React.useMemo(
    () => getFeaturedDictionaryItems(specialtyLearned, scope),
    [specialtyLearned, scope]
  );
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [scope, notebookMode, cleanQuery]);

  const openInputTool = (tab: 'draw' | 'radical') => {
    inputRef.current?.blur();
    setAppendCharacter(/^[\u3400-\u9fff]+$/.test(cleanQuery));
    setDrawInitialTab(tab);
    setDrawModalOpen(true);
  };

  const renderWordRow = (item: DictionaryItem) => {
    const saved = notebook.has(item);
    return (
      <View key={item.key} style={styles.wordRowCard}>
        <TouchableOpacity
          activeOpacity={0.76}
          style={styles.wordRowMainTap}
          onPress={() => handleOpenEntry(item)}
          accessibilityRole="button"
          accessibilityLabel={`Xem chi tiết từ ${item.hanzi} ${item.pinyin}, ${item.meaning}`}
        >
          <WordThumbAvatar word={item} level={item.levelNum >= 1 && item.levelNum <= 6 ? item.levelNum : 1}
            size={compact ? 44 : 52} />
          <View style={styles.wordRowTextCol}>
            <View style={styles.wordLine}>
              <Text style={styles.wordHanziText}>{item.hanzi}</Text>
              {!!item.pinyin && <Text style={styles.wordPinyinText}>{item.pinyin}</Text>}
            </View>
            <View style={styles.wordLine}>
              <Text style={styles.wordMeaningText} numberOfLines={2}>
                {item.meaning.charAt(0).toUpperCase() + item.meaning.slice(1)}
              </Text>
              <View style={[styles.wordBadgePill, item.sourceType === 'specialty' && styles.specialty]}>
                <Text style={[styles.wordBadgeText, item.sourceType === 'specialty' && styles.specialtyText]}>
                  {item.badgeLabel}
                </Text>
              </View>
            </View>
          </View>
        </TouchableOpacity>
        <TouchableOpacity style={styles.iconButton} onPress={() => speakChinese(item.hanzi, false)}
          accessibilityRole="button" accessibilityLabel={`Phát âm ${item.hanzi}`}>
          <SpeakerIcon size={20} strokeWidth={1.8} color="#204939" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.iconButton} onPress={() => void handleToggleItemSaved(item)}
          accessibilityRole="button" accessibilityState={{ selected: saved }}
          accessibilityLabel={saved ? `Bỏ ${item.hanzi} khỏi Sổ tay` : `Lưu ${item.hanzi} vào Sổ tay`}>
          <StarOutlineGlyph filled={saved} size={21} />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <DictionaryLandscape short={height < 680} />
      <View style={styles.page}>
        <View style={[styles.headerBar, height < 680 && styles.shortHeader]}>
          <TouchableOpacity style={styles.iconButton} accessibilityRole="button" accessibilityLabel="Quay lại"
            onPress={() => { stopSpeech(); onBack(); }}>
            <View style={styles.backChevron}><ChevronRightIcon size={27} color="#152d26" strokeWidth={2.3} /></View>
          </TouchableOpacity>
          <Text accessibilityRole="header" style={styles.title}>Từ điển</Text>
          <TouchableOpacity style={[styles.iconButton, filtersOpen && styles.gearOpen]}
            accessibilityRole="button" accessibilityLabel="Cài đặt bộ lọc từ điển"
            accessibilityState={{ expanded: filtersOpen }}
            onPress={() => { inputRef.current?.blur(); setFiltersOpen(open => !open); }}>
            <GearIcon size={23} color="#164d39" />
          </TouchableOpacity>
        </View>

        <View style={styles.topModeSegment} accessibilityRole="tablist">
          {['Từ điển', 'Sổ tay'].map((label, i) => {
            const selected = notebookMode === (i === 1);
            return (
              <TouchableOpacity key={label} activeOpacity={0.84}
                style={[styles.topModeTab, selected && styles.topModeTabActive]}
                onPress={() => setNotebookMode(i === 1)}
                accessibilityRole="tab" accessibilityState={{ selected }}>
                <Text style={[styles.topModeText, selected && styles.topModeTextActive]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={[styles.searchInputBox, inputFocused && styles.searchFocused]}>
          <SearchIcon size={21} color="#3d6254" />
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={setQuery}
            onFocus={() => { setInputFocused(true); setFiltersOpen(false); }}
            onBlur={() => setInputFocused(false)}
            placeholder={notebookMode ? 'Tìm từ đã lưu trong Sổ tay' : 'Chữ Hán, Pinyin, nghĩa Việt'}
            placeholderTextColor="#596361"
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            style={[styles.searchInput, compact && styles.smallInput, Platform.OS === 'web' && styles.webInput]}
            accessibilityLabel="Ô nhập tra cứu từ điển"
          />
          {!!query && (
            <TouchableOpacity style={styles.clearQueryBtn} onPress={() => setQuery('')}
              accessibilityRole="button" accessibilityLabel="Xóa từ khóa đang tìm">
              <CloseIcon size={16} color="#627970" />
            </TouchableOpacity>
          )}
          {!discovery && (
            <TouchableOpacity style={styles.clearQueryBtn} onPress={() => openInputTool('draw')}
              accessibilityRole="button" accessibilityLabel="Viết tay hoặc tra theo bộ thủ">
              <PenBrushIcon size={19} color="#226249" />
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[styles.micButton, micActive && styles.micActive]}
            onPress={() => void handleVoiceSearch()} accessibilityRole="button"
            accessibilityLabel={micActive ? 'Dừng thu âm để tìm từ' : 'Tra từ bằng giọng nói'}>
            {transcribing ? <ActivityIndicator size="small" color={Zen.primary} />
              : <MicIcon size={20} color={micActive ? '#fff' : '#1b6348'} />}
          </TouchableOpacity>
        </View>

        {scope !== 'all' && !filtersOpen && (
          <TouchableOpacity style={styles.activeScope} onPress={() => setScope('all')}
            accessibilityRole="button" accessibilityLabel="Bỏ bộ lọc từ điển">
            <Text style={styles.scopeChipText}>{SCOPE_FILTERS.find(f => f.key === scope)?.label}</Text>
            <CloseIcon color="#235640" size={13} />
          </TouchableOpacity>
        )}
        {filtersOpen && (
          <View style={styles.filters}>
            <Text style={styles.filterTitle}>Phạm vi tra cứu</Text>
            <View style={styles.scopeFilterRow}>
              {SCOPE_FILTERS.map(f => (
                <TouchableOpacity key={f.key} style={[styles.scopeChip, scope === f.key && styles.scopeChipActive]}
                  onPress={() => { setScope(f.key); setFiltersOpen(false); }}
                  accessibilityRole="button" accessibilityState={{ selected: scope === f.key }}>
                  <Text style={[styles.scopeChipText, scope === f.key && styles.scopeChipTextActive]}>{f.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
        {!!notice && <View style={styles.noticeBanner}>
          <Text accessibilityLiveRegion="polite" style={styles.noticeBannerText}>{notice}</Text>
        </View>}

        <ScrollView ref={scrollRef}
          style={styles.scrollBody}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {discovery ? (
            <>
              <View style={[styles.tools, stacked && styles.stacked]}>
                {(['draw', 'radical'] as const).map(tab => {
                  const warm = tab === 'radical';
                  return (
                    <TouchableOpacity key={tab} activeOpacity={0.74} accessibilityRole="button"
                      accessibilityLabel={warm ? 'Bộ thủ, tra theo bộ' : 'Viết tay, tra theo nét'}
                      style={[styles.tool, compact && styles.compactTool, stacked && styles.fullTool]}
                      onPress={() => openInputTool(tab)}>
                      <Bamboo warm={warm} />
                      {warm ? <Text style={styles.radical}>部</Text> : (
                        <View>
                          <PenBrushIcon size={27} color="#125237" />
                          <View style={styles.penStroke} />
                        </View>
                      )}
                      <View style={styles.toolText}>
                        <Text style={styles.toolTitle}>{warm ? 'Bộ thủ' : 'Viết tay'}</Text>
                        <Text style={styles.toolSub}>{warm ? 'Tra theo bộ' : 'Tra theo nét'}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {recentItems.length > 0 && (
                <View style={styles.history}>
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Tra cứu gần đây</Text>
                    <TouchableOpacity style={styles.link} accessibilityRole="button" accessibilityLabel="Xóa lịch sử tra cứu"
                      onPress={() => {
                        const version = ++recentVersion.current;
                        void clearRecentDictionarySearches(user.id).then(() => {
                          if (version === recentVersion.current) setRecentItems([]);
                        }).catch(() => flashNotice('Chưa xóa được lịch sử.'));
                      }}>
                      <Text style={styles.linkText}>Xóa</Text>
                    </TouchableOpacity>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.recentChips}>
                    {recentItems.map(rec => (
                      <TouchableOpacity key={dictionaryIdentity(rec)} activeOpacity={0.8} style={styles.recentChip}
                        onPress={() => handleOpenEntry(rec)} accessibilityRole="button">
                        <RecentIcon />
                        <Text style={styles.recentText} numberOfLines={1}>
                          {rec.hanzi} · {rec.meaning.split(/[;,]/)[0].trim()}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Khám phá từ vựng</Text>
                {featuredItems.length > 4 && (
                  <TouchableOpacity style={styles.link} onPress={() => setShowAll(all => !all)}
                    accessibilityRole="button" accessibilityState={{ expanded: showAll }}>
                    <Text style={styles.linkText}>{showAll ? 'Thu gọn' : 'Xem tất cả'}</Text>
                    <View style={showAll && styles.chevronUp}><ChevronRightIcon size={17} color="#245d45" /></View>
                  </TouchableOpacity>
                )}
              </View>
              {featuredItems.slice(0, showAll ? featuredItems.length : 4).map(renderWordRow)}
            </>
          ) : (
            /* Active Search Results or Saved Notebook List */
            <View style={styles.listSectionWrap}>
              <View style={styles.resultMetaRow}>
                <Text style={styles.sectionEyebrow}>
                  {notebookMode
                    ? `Sổ tay từ đã lưu (${results.length} từ)`
                    : searching
                      ? 'Đang tìm kiếm...'
                      : `Kết quả cho «${cleanQuery}» (${results.length > pageSize ? pageSize + '+' : results.length})`}
                </Text>
                {searching ? (
                  <ActivityIndicator size="small" color={Zen.primary} />
                ) : null}
              </View>

              {results.length > 0 ? (
                <View>
                  {results.slice(0, pageSize).map(renderWordRow)}
                  {results.length > pageSize && (
                    <TouchableOpacity accessibilityRole="button" style={styles.aiLookupCardBtn}
                      onPress={() => setPageSize(n => n + 42)}>
                      <Text style={styles.aiLookupTitle}>Xem thêm kết quả</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : !searching ? (
                <View style={styles.emptyStateBox}>
                  <Text style={styles.emptyStateTitle}>
                    {notebookMode
                      ? 'Chưa có từ vựng nào trong Sổ tay ở bộ lọc này'
                      : `Chưa thấy «${cleanQuery}» trong kho từ HSK & Chuyên ngành`}
                  </Text>
                  <Text style={styles.emptyStateSub}>
                    {notebookMode
                      ? 'Hãy bấm biểu tượng ngôi sao ☆ ở bất kỳ mục từ điển hoặc kết quả dịch thuật nào để lưu từ về ôn tập.'
                      : 'Bạn có thể dùng Từ điển mở rộng AI bên dưới để tra ngay mọi từ đời sống, tiếng lóng hoặc thuật ngữ mới.'}
                  </Text>
                </View>
              ) : null}

              {/* Layer 3: AI Dynamic Dictionary Lookup CTA for ANY out-of-HSK word */}
              {!notebookMode && cleanQuery.length >= 1 ? (
                <TouchableOpacity
                  activeOpacity={0.86}
                  disabled={aiLoading}
                  style={styles.aiLookupCardBtn}
                  onPress={() => void handleAiLookup()}
                  accessibilityRole="button"
                  accessibilityLabel={`Tra từ điển AI mở rộng cho ${cleanQuery}`}
                >
                  <View style={styles.aiSparkleBadge}>
                    {aiLoading ? (
                      <ActivityIndicator size="small" color="#6D3FE8" />
                    ) : (
                      <Text style={styles.aiSparkleGlyph}>✨</Text>
                    )}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.aiLookupTitle}>
                      {aiLoading
                        ? `Đang phân tích mục từ «${cleanQuery}»...`
                        : `Tra từ điển AI mở rộng cho «${cleanQuery}»`}
                    </Text>
                    <Text style={styles.aiLookupSub}>
                      Giải nghĩa mọi từ ngoài HSK, tiếng lóng, cụm từ mới kèm
                      chiết tự bộ thủ & câu ví dụ
                    </Text>
                  </View>
                </TouchableOpacity>
              ) : null}
            </View>
          )}
        </ScrollView>
      </View>

      {/* Rich Dictionary Entry Detail Sheet */}
      <DictionaryDetailModal
        visible={Boolean(activeEntry)}
        entry={activeEntry ? { ...activeEntry, learned: notebook.has(activeEntry) } : null}
        onClose={() => setActiveEntry(null)}
        onSelectEntry={(next) => handleOpenEntry(next)}
        onToggleSaveNotebook={(item) => void handleToggleItemSaved(item)}
        onOpenLessonCard={onOpenLessonCard}
        onPracticeSpeaking={onPracticeSpeaking}
        onPracticeWriting={onPracticeWriting}
      />

      {/* Handwriting Recognition & 28 Kangxi Radicals Sheet */}
      <DictionaryHandwritingModal
        visible={drawModalOpen}
        headerTitle={drawInitialTab === 'radical' ? 'Tra theo bộ thủ' : appendCharacter && query.trim() ? 'Viết tiếp “' + query.trim() + '”' : 'Viết tay để tra từ'}
        headerAction={query.trim() ? (
          <TouchableOpacity accessibilityRole="button" style={styles.scopeChip}
            onPress={() => setAppendCharacter(!appendCharacter)}>
            <Text style={styles.scopeChipText}>{appendCharacter ? 'Tra từ mới' : 'Viết tiếp'}</Text>
          </TouchableOpacity>
        ) : null}
        initialTab={drawInitialTab}
        onClose={() => setDrawModalOpen(false)}
        onPickCharacter={(ch) => {
          setNotebookMode(false);
          setQuery(prev => appendCharacter ? prev.trim() + ch : ch);
        }}
        onPickDictionaryItem={(item) => handleOpenEntry(item)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f6faf9' },
  page: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 16 },
  headerBar: { flexDirection: 'row', alignItems: 'center', paddingTop: 26, marginHorizontal: -8, marginBottom: 8 },
  shortHeader: { paddingTop: 8, marginBottom: 4 },
  iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  gearOpen: { backgroundColor: '#d7ecdf' },
  backChevron: { transform: [{ rotate: '180deg' }] },
  chevronUp: { transform: [{ rotate: '-90deg' }] },
  title: { flex: 1, fontSize: 26, letterSpacing: -0.6, fontWeight: '700', color: '#153f2e' },
  topModeSegment: { flexDirection: 'row', backgroundColor: '#e1ede7', borderRadius: 14, padding: 3, marginHorizontal: 2 },
  topModeTab: { flex: 1, minHeight: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 11 },
  topModeTabActive: { backgroundColor: '#226346' },
  topModeText: { color: '#43524f', fontSize: 16, fontWeight: '500' },
  topModeTextActive: { color: '#fff', fontWeight: '600' },
  searchInputBox: {
    marginTop: 14, minHeight: 46, paddingLeft: 13, paddingRight: 3, borderRadius: 14,
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#d5dfdc', backgroundColor: '#fff',
  },
  searchFocused: { borderColor: '#50856b' },
  webInput: { outlineStyle: 'solid', outlineColor: 'transparent', outlineWidth: 0 },
  searchInput: { flex: 1, minWidth: 0, paddingHorizontal: 8, paddingVertical: 9, fontSize: 15.5, color: '#182d25' },
  smallInput: { fontSize: 14 },
  clearQueryBtn: { width: 36, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  micButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  micActive: { backgroundColor: '#bc4048' },
  filters: { paddingTop: 12, gap: 10 },
  filterTitle: { fontSize: 15, fontWeight: '700', color: '#1b3d31' },
  scopeFilterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  scopeChip: { paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 12, backgroundColor: '#e6f1ea' },
  scopeChipActive: { backgroundColor: '#226346' },
  scopeChipText: { fontSize: 13, color: '#21543c', fontWeight: '600' },
  scopeChipTextActive: { color: '#fff' },
  activeScope: { flexDirection: 'row', gap: 6, alignItems: 'center', alignSelf: 'flex-start', marginTop: 10,
    paddingHorizontal: 12, minHeight: 34, backgroundColor: '#e5f2e8', borderRadius: 10 },
  noticeBanner: { backgroundColor: '#e4f1e6', padding: 10, borderRadius: 12, marginTop: 8 },
  noticeBannerText: { fontSize: 14, color: '#164932', textAlign: 'center', fontWeight: '500' },

  scrollBody: { flex: 1 },
  scrollContent: { paddingTop: 15, paddingBottom: 26 },
  tools: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  stacked: { flexDirection: 'column' },
  tool: { position: 'relative', overflow: 'hidden', flex: 1, flexDirection: 'row', minHeight: 72,
    alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 16 },
  compactTool: { paddingHorizontal: 10, gap: 8 },
  fullTool: { flex: 0, minHeight: 62 },
  toolText: { flex: 1, gap: 1 },
  toolTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.25, color: '#15251e' },
  toolSub: { fontSize: 14, color: '#3f4a45' },
  radical: { fontSize: 28, fontWeight: '600', color: '#815b1f' },
  penStroke: { position: 'absolute', bottom: 2, right: 0, width: 13, height: 2.3, backgroundColor: '#125237', borderRadius: 2 },

  history: { paddingBottom: 15, marginBottom: 9, borderBottomWidth: 1, borderBottomColor: '#c8d6d0' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, minHeight: 40 },
  sectionTitle: { flexShrink: 1, fontSize: 18, fontWeight: '700', letterSpacing: -0.35, color: '#11251f' },
  link: { minHeight: 40, minWidth: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2 },
  linkText: { color: '#1a5b3c', fontSize: 14, fontWeight: '500' },
  recentChips: { gap: 12, paddingVertical: 3 },
  recentChip: { flexDirection: 'row', alignItems: 'center', maxWidth: 234, gap: 7, paddingHorizontal: 11,
    minHeight: 33, borderRadius: 10, backgroundColor: '#e8f3ea' },
  recentText: { color: '#293e33', fontSize: 14, flexShrink: 1 },

  listSectionWrap: { gap: 8 },
  resultMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sectionEyebrow: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: '#17392a' },
  wordRowCard: { flexDirection: 'row', alignItems: 'center', minHeight: 68, borderBottomColor: '#dbe4e0', borderBottomWidth: 1 },
  wordRowMainTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 7, paddingLeft: 1 },
  wordRowTextCol: { flex: 1, gap: 1 },
  wordLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 9, rowGap: 2 },
  wordHanziText: { color: '#102720', fontSize: 20, fontWeight: '700', flexShrink: 1 },
  wordPinyinText: { fontSize: 15.5, color: '#147a36', fontWeight: '500', fontStyle: 'italic', flexShrink: 1 },
  wordMeaningText: { color: '#414e4a', fontSize: 14, flexShrink: 1 },
  wordBadgePill: { borderRadius: 8, paddingVertical: 1, paddingHorizontal: 8, backgroundColor: '#e5f5e8', maxWidth: '100%' },
  wordBadgeText: { color: '#176335', fontWeight: '700', fontSize: 11.5 },
  specialty: { backgroundColor: '#f5eddd' },
  specialtyText: { color: '#754f1a' },

  // Empty & AI Lookup CTA
  emptyStateBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    alignItems: 'center',
    gap: 6,
  },
  emptyStateTitle: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  emptyStateSub: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: '#64748B',
    textAlign: 'center',
  },
  aiLookupCardBtn: {
    marginTop: 4,
    backgroundColor: '#F3F0FF',
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#DDD6FE',
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  aiSparkleBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiSparkleGlyph: {
    fontSize: 19,
    lineHeight: 22,
  },
  aiLookupTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '800',
    color: '#4C1D95',
  },
  aiLookupSub: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: '#6D28D9',
  },
});

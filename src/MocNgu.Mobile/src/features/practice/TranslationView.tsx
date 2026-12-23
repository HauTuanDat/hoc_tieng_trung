import { useNotebook } from '../dictionary/useNotebook';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Speech from 'expo-speech';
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
import Svg, { Circle, Line, Path, Polygon, Rect } from 'react-native-svg';
import { HitSlop } from '../../theme';
import { UserProfile } from '../../types';
import { speakChinese, stopSpeech } from '../../utils/speech';
import { transcribeFreeChineseSpeech } from '../../services/aiScoringService';
import {
  ChevronDownIcon,
  CloseIcon,
  MicIcon,
  PenBrushIcon,
  SpeakerIcon,
} from '../../components/Icons';
import {
  detectInputDirection,
  extractChineseWordBreakdown,
  limitTranslationHistory,
  loadTranslationHistory,
  QUICK_SAMPLE_PHRASES,
  SAMPLE_PHRASE_CATEGORIES,
  saveTranslationHistory,
  TranslateDirection,
  translateTextBilingual,
  TranslationHistoryItem,
  TranslationWordChip,
} from './translationEngine';
import { DictionaryDetailModal } from '../dictionary/DictionaryDetailModal';
import { DictionaryHandwritingModal } from '../dictionary/DictionaryHandwritingModal';
import { TranslationWritingModal, type WritingTarget } from './TranslationWritingModal';
import { writingCharacters, type WritingMode } from './translationWriting';
import { DictionaryItem, vocabWordToDictionaryItem } from '../dictionary/dictionaryEngine';

const PURPLE = '#6D3FE8';
const PURPLE_SOFT = '#EDE8FD';
const MAX_CHARS = 500;

const TRANSLATION_RECORDING_OPTIONS: RecordingOptions = {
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

function FlagChinaSvg() {
  return (
    <Svg width={20} height={14} viewBox="0 0 24 17" fill="none">
      <Rect x={0} y={0} width={24} height={17} rx={3.5} fill="#EE1C25" />
      <Polygon
        points="5.2,2.6 5.9,4.7 8.1,4.7 6.3,6 7,8.1 5.2,6.8 3.4,8.1 4.1,6 2.3,4.7 4.5,4.7"
        fill="#FFFF00"
      />
      <Circle cx={9.8} cy={2.4} r={0.75} fill="#FFFF00" />
      <Circle cx={11.2} cy={4.2} r={0.75} fill="#FFFF00" />
      <Circle cx={11.1} cy={6.5} r={0.75} fill="#FFFF00" />
      <Circle cx={9.6} cy={8.2} r={0.75} fill="#FFFF00" />
    </Svg>
  );
}

function FlagVietnamSvg() {
  return (
    <Svg width={20} height={14} viewBox="0 0 24 17" fill="none">
      <Rect x={0} y={0} width={24} height={17} rx={3.5} fill="#DA251D" />
      <Polygon
        points="12,3.4 13.1,6.8 16.7,6.8 13.8,8.9 14.9,12.3 12,10.2 9.1,12.3 10.2,8.9 7.3,6.8 10.9,6.8"
        fill="#FFFF00"
      />
    </Svg>
  );
}

function SwapArrowsSvg() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 8.5H18.5M15 5L18.5 8.5L15 12"
        stroke="#3B1D8F"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M18 15.5H5.5M9 12L5.5 15.5L9 19"
        stroke="#3B1D8F"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function ScanSampleFrameSvg() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 8V5.5C4 4.7 4.7 4 5.5 4H8M16 4H18.5C19.3 4 20 4.7 20 5.5V8M20 16V18.5C20 19.3 19.3 20 18.5 20H16M8 20H5.5C4.7 20 4 19.3 4 18.5V16"
        stroke="#1E1B4B"
        strokeWidth={1.9}
        strokeLinecap="round"
      />
      <Path
        d="M7.5 15.5L10.5 12L13 14.5L15 12.5L17 15.5H7.5Z"
        stroke="#1E1B4B"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Circle cx={9.5} cy={9.2} r={1.2} fill="#1E1B4B" />
    </Svg>
  );
}

function TranslateCtaGlyphSvg() {
  return (
    <Svg width={21} height={21} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3.2 7.2H12.5M7.8 4.5V7.2M10.8 7.2C10.1 11.2 7.5 14.3 3.6 16M5.4 9.8C6.9 12.1 9.2 14.2 12 15.6"
        stroke="#FFFFFF"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M13.5 19.2L17.1 10.2L20.7 19.2M14.7 16.6H19.5"
        stroke="#FFFFFF"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function CopyOutlineSvg({ color = '#1E1B4B' }: { color?: string }) {
  return (
    <Svg width={19} height={19} viewBox="0 0 24 24" fill="none">
      <Rect
        x={8.5}
        y={8.5}
        width={11}
        height={11}
        rx={2.4}
        stroke={color}
        strokeWidth={1.85}
      />
      <Path
        d="M15.5 8.5V6.6C15.5 5.4 14.6 4.5 13.4 4.5H6.6C5.4 4.5 4.5 5.4 4.5 6.6V13.4C4.5 14.6 5.4 15.5 6.6 15.5H8.5"
        stroke={color}
        strokeWidth={1.85}
      />
    </Svg>
  );
}

function StarOutlineSvg({
  filled = false,
  color = '#1E1B4B',
  size = 19,
}: {
  filled?: boolean;
  color?: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polygon
        points="12,3.3 14.7,8.8 20.8,9.7 16.4,14 17.4,20.1 12,17.2 6.6,20.1 7.6,14 3.2,9.7 9.3,8.8"
        fill={filled ? '#F59E0B' : 'none'}
        stroke={filled ? '#D97706' : color}
        strokeWidth={1.85}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function ShareNodesSvg({ color = '#1E1B4B' }: { color?: string }) {
  return (
    <Svg width={19} height={19} viewBox="0 0 24 24" fill="none">
      <Circle cx={17.5} cy={5.5} r={2.6} stroke={color} strokeWidth={1.85} />
      <Circle cx={6.5} cy={12} r={2.6} stroke={color} strokeWidth={1.85} />
      <Circle cx={17.5} cy={18.5} r={2.6} stroke={color} strokeWidth={1.85} />
      <Line
        x1={8.8}
        y1={10.7}
        x2={15.2}
        y2={6.8}
        stroke={color}
        strokeWidth={1.85}
      />
      <Line
        x1={8.8}
        y1={13.3}
        x2={15.2}
        y2={17.2}
        stroke={color}
        strokeWidth={1.85}
      />
    </Svg>
  );
}

function ClockOutlineSvg({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={2} />
      <Path
        d="M12 7.5V12L15 13.8"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function CheckMarkSvg({
  size = 14,
  color = '#FFFFFF',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12.5L9.8 17.3L19 7.5"
        stroke={color}
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function speakLocalizedText(
  text: string,
  isChinese: boolean,
  onNotice?: (msg: string) => void
): void {
  const clean = (text || '').trim();
  if (!clean) {
    onNotice?.('Chưa có văn bản để phát âm.');
    return;
  }
  if (isChinese) {
    speakChinese(clean, false);
    return;
  }
  stopSpeech();
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    'speechSynthesis' in window
  ) {
    try {
      window.speechSynthesis.cancel();
      const voices = window.speechSynthesis.getVoices?.() || [];
      const viVoice = voices.find((v) =>
        /^vi(-|_|$)/i.test(v.lang || '') || /vietnam/i.test(v.name || '')
      );
      if (voices.length > 0 && !viVoice) {
        onNotice?.(
          'Trình duyệt chưa cài gói giọng đọc Tiếng Việt — bạn hãy nghe phát âm câu Tiếng Trung nhé.'
        );
      }
      const utter = new SpeechSynthesisUtterance(clean);
      utter.lang = 'vi-VN';
      if (viVoice) utter.voice = viVoice;
      utter.rate = 0.96;
      window.speechSynthesis.speak(utter);
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    Speech.speak(clean, {
      language: 'vi-VN',
      rate: 0.96,
      onError: () => {
        onNotice?.(
          'Thiết bị chưa cài gói giọng đọc Tiếng Việt — hãy bấm loa ở khung Tiếng Trung.'
        );
      },
    });
  } catch {
    onNotice?.('Không thể phát âm Tiếng Việt trên thiết bị này.');
  }
}

async function copyStringDirectAsync(value: string): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(value);
    return true;
  } catch {
    // Web fallback
  }
  if (
    Platform.OS === 'web' &&
    typeof navigator !== 'undefined' &&
    navigator.clipboard
  ) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fallback to hidden textarea
    }
  }
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    try {
      const area = document.createElement('textarea');
      area.value = value;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

export interface TranslationViewProps {
  user: UserProfile;
  onBack: () => void;
}

export function TranslationView({ user, onBack }: TranslationViewProps) {
  const { width: screenWidth } = useWindowDimensions();
  const isNarrow = screenWidth < 385;

  const [direction, setDirection] = useState<TranslateDirection>('zh-vi');
  const [autoDetect, setAutoDetect] = useState<boolean>(true);
  const [sourceText, setSourceText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [translationMessage, setTranslationMessage] = useState('');
  const requestId = useRef(0);
  const historyRef = useRef<TranslationHistoryItem[]>([]);
  const historyReady = useRef(Promise.resolve());
  const [historyLimit, setHistoryLimit] = useState(10);
  const [translatedPinyin, setTranslatedPinyin] = useState<string | undefined>(
    undefined
  );
  const [wordBreakdown, setWordBreakdown] = useState<TranslationWordChip[]>([]);
  const notebook = useNotebook(user.id);
  const [sourceKind, setSourceKind] = useState<TranslationHistoryItem['sourceKind']>();

  const [translating, setTranslating] = useState(false);
  const [transcribingAudio, setTranscribingAudio] = useState(false);
  const [historyTab, setHistoryTab] = useState<'history' | 'saved'>('history');
  const [historyItems, setHistoryItems] = useState<TranslationHistoryItem[]>(
    []
  );

  const [langModalOpen, setLangModalOpen] = useState(false);
  const [sampleModalOpen, setSampleModalOpen] = useState(false);
  const [handwritingOpen, setHandwritingOpen] = useState(false);
  const [appendHandwriting, setAppendHandwriting] = useState(false);
  const [writing, setWriting] = useState<WritingTarget | null>(null);
  const [sampleCategory, setSampleCategory] = useState<string>('Tất cả');
  const [popupDictEntry, setPopupDictEntry] = useState<DictionaryItem | null>(
    null
  );
  const [listeningMic, setListeningMic] = useState(false);
  const [nativeRecording, setNativeRecording] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recognitionRef = useRef<any>(null);
  const recordStartedAtRef = useRef<number>(0);

  const recorder = useAudioRecorder(TRANSLATION_RECORDING_OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 120);
  const isMicActive =
    listeningMic || nativeRecording || recorderState.isRecording;

  useEffect(() => {
    let active = true;
    const requests = requestId;
    historyReady.current = loadTranslationHistory(user.id).then(items => {
      if (!active) return;
      historyRef.current = items;
      setHistoryItems(items);
    });
    return () => {
      active = false;
      requests.current++;
      stopSpeech();
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore
        }
      }
      if (Platform.OS !== 'web') {
        setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        }).catch(() => {});
      }
    };
  }, [user.id]);

  const flashNotice = (msg: string, durationMs = 2600) => {
    setStatusNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setStatusNotice(null), durationMs);
  };

  const persistHistory = (next: TranslationHistoryItem[]) => {
    const kept = limitTranslationHistory(next);
    historyRef.current = kept;
    setHistoryItems(kept);
    void saveTranslationHistory(user.id, kept);
  };

  const resetResult = () => {
    requestId.current++;
    setTranslating(false);
    setTranslationMessage('');
    setSourceKind(undefined);
    setTranslatedText('');
    setTranslatedPinyin(undefined);
    setWordBreakdown([]);
  };

  const editSource = (value: string) => {
    resetResult();
    setSourceText(value.slice(0, MAX_CHARS));
  };

  const applyDirectionManually = (
    nextDir: TranslateDirection,
    swapExisting = false
  ) => {
    if (nextDir === direction) return;
    setDirection(nextDir);
    if (swapExisting && translatedText && translatedText.length <= MAX_CHARS) {
      requestId.current++;
      setTranslating(false);
      setSourceText(translatedText);
      setTranslatedText(sourceText);
      // Both pinyin and vocabulary still describe the same Chinese text.
    } else {
      resetResult();
    }
  };

  const handleSwapDirection = () => {
    const nextDir: TranslateDirection =
      direction === 'zh-vi' ? 'vi-zh' : 'zh-vi';
    applyDirectionManually(nextDir, true);
  };

  const runTranslation = async (
    overrideText?: string,
    overrideDirection?: TranslateDirection,
    forceExactDirection = false
  ) => {
    const requestedDir = overrideDirection || direction;
    const input = (
      overrideText !== undefined ? overrideText : sourceText
    ).trim();
    if (!input) {
      flashNotice('Hãy nhập văn bản hoặc chọn mẫu câu bên dưới để dịch.');
      return;
    }

    resetResult();
    const id = requestId.current;
    setTranslating(true);
    try {
      const res = await translateTextBilingual(user, input, requestedDir, {
        autoDetect: forceExactDirection ? false : autoDetect,
        isCurrent: () => id === requestId.current,
      });

      if (id !== requestId.current) return;
      const finalDir = res.effectiveDirection;
      if (finalDir !== direction) {
        setDirection(finalDir);
      }
      if (res.autoSwitchedFrom) {
        flashNotice(
          finalDir === 'vi-zh'
            ? '✨ Đã tự nhận diện: Tiếng Việt → Tiếng Trung'
            : '✨ Đã tự nhận diện: Tiếng Trung → Tiếng Việt'
        );
      }

      setTranslationMessage(res.message || '');
      if (!res.translatedText) return;
      setSourceKind(res.sourceKind);
      setTranslatedText(res.translatedText);
      setTranslatedPinyin(res.pinyin);
      setWordBreakdown(res.breakdown);

      await historyReady.current;
      if (id !== requestId.current) return;
      const items = historyRef.current;
      const existing = items.find(item =>
        item.direction === finalDir &&
        item.sourceText.trim().toLowerCase() === input.toLowerCase()
      );
      const now = Date.now();
      persistHistory([{
        id: existing?.id ?? `tr-${now}`,
        direction: finalDir,
        sourceText: input,
        translatedText: res.translatedText,
        sourceKind: res.sourceKind,
        pinyin: res.pinyin,
        saved: existing?.saved ?? false,
        createdAt: now,
      }, ...items.filter(item => item !== existing)]);
    } catch {
      if (id === requestId.current) {
        setTranslationMessage('Không thể dịch lúc này. Hãy thử lại hoặc chọn một câu mẫu.');
      }
    } finally {
      if (id === requestId.current) setTranslating(false);
    }
  };

  const stopAndTranscribeExpoRecording = async () => {
    const id = requestId.current;
    try {
      const elapsedMs = Date.now() - recordStartedAtRef.current;
      if (elapsedMs < 240) {
        await new Promise((r) => setTimeout(r, 240 - elapsedMs));
      }
      await recorder.stop();
      setNativeRecording(false);
      const uri = recorder.uri || recorderState.url;
      if (!uri) {
        flashNotice('Chưa thu được âm thanh, bạn hãy bấm Micro thử lại nhé.');
        return;
      }
      if (user.isOffline) {
        flashNotice(
          'Nhận diện giọng nói AI cần kết nối máy chủ. Hãy chọn mẫu câu hoặc nhập chữ nhé.'
        );
        return;
      }

      setTranscribingAudio(true);
      flashNotice('⏳ Đang nhận diện giọng nói tiếng Trung...', 4000);
      try {
        const stt = await transcribeFreeChineseSpeech(uri);
        if (id !== requestId.current) return;
        const transcript = stt.transcript.trim();
        if (stt.ok && transcript) {
          const clipped = transcript.slice(0, MAX_CHARS);
          setSourceText(clipped);
          await runTranslation(clipped, 'zh-vi', true);
        } else {
          flashNotice(
            stt.message ||
              'Chưa nghe rõ câu tiếng Trung. Bạn hãy nói sát micro hơn nhé.'
          );
        }
      } catch {
        flashNotice(
          'Không kết nối được dịch vụ nhận diện giọng nói (hãy đăng nhập tài khoản online).'
        );
      } finally {
        setTranscribingAudio(false);
      }
    } catch {
      setNativeRecording(false);
      flashNotice('Đã dừng thu âm.');
    }
  };

  const handleVoiceDictation = async () => {
    if (transcribingAudio) return;

    // 1. Stop Web SpeechRecognition if running
    if (listeningMic && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      setListeningMic(false);
      return;
    }

    // 2. Stop Native / Fallback Expo Audio Recorder if currently recording
    if (nativeRecording || recorderState.isRecording) {
      await stopAndTranscribeExpoRecording();
      return;
    }

    // 3. Web browser instant SpeechRecognition when available
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const SpeechRec =
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          stopSpeech();
          const id = requestId.current;
          const rec = new SpeechRec();
          rec.lang = direction === 'zh-vi' ? 'zh-CN' : 'vi-VN';
          rec.interimResults = false;
          rec.maxAlternatives = 1;
          rec.onresult = (evt: any) => {
            const spoken = evt?.results?.[0]?.[0]?.transcript || '';
            if (spoken && id === requestId.current) {
              const clipped = spoken.slice(0, MAX_CHARS);
              setSourceText(clipped);
              void runTranslation(clipped, direction);
            }
          };
          rec.onerror = () => {
            setListeningMic(false);
            flashNotice('Không nhận được giọng nói, bạn hãy kiểm tra quyền Micro.');
          };
          rec.onend = () => {
            setListeningMic(false);
          };
          recognitionRef.current = rec;
          setListeningMic(true);
          rec.start();
          flashNotice(
            direction === 'zh-vi'
              ? '🎤 Đang nghe tiếng Trung...'
              : '🎤 Đang nghe tiếng Việt...'
          );
          return;
        } catch {
          setListeningMic(false);
        }
      }
    }

    // 4. Real Mobile Native Recording (Expo Go iOS/Android) -> FunASR Speech-to-Text
    try {
      stopSpeech();
      let perm = await getRecordingPermissionsAsync();
      if (!perm.granted) {
        perm = await requestRecordingPermissionsAsync();
      }
      if (!perm.granted) {
        flashNotice('Bạn hãy cấp quyền Micro để nhập văn bản bằng giọng nói.');
        return;
      }

      if (Platform.OS !== 'web') {
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
          shouldRouteThroughEarpiece: false,
        });
      }

      await recorder.prepareToRecordAsync();
      recorder.record();
      recordStartedAtRef.current = Date.now();
      setNativeRecording(true);
      flashNotice(
        '🎤 Đang thu âm tiếng Trung... Chạm lại nút Micro để dịch ngay',
        6000
      );
    } catch {
      setNativeRecording(false);
      flashNotice('Thiết bị chưa sẵn sàng thu âm, bạn có thể chọn mẫu câu nhanh.');
      setSampleModalOpen(true);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const id = requestId.current;
      const clip = (await Clipboard.getStringAsync()).trim();
      if (id !== requestId.current) return;
      if (!clip) {
        flashNotice('Bộ nhớ tạm hiện đang trống.');
        return;
      }
      const clipped = clip.slice(0, MAX_CHARS);
      setSampleModalOpen(false);
      setSourceText(clipped);
      await runTranslation(clipped);
    } catch {
      flashNotice('Trình duyệt yêu cầu dán trực tiếp vào ô văn bản (Ctrl+V).');
    }
  };

  const handleToggleChipNotebook = async (chip: TranslationWordChip) => {
    try {
      const item = vocabWordToDictionaryItem({ ...chip, learned: false }, chip.levelNum);
      const added = await notebook.toggle(item);
      flashNotice(added ? 'Đã lưu vào Sổ tay' : 'Đã bỏ khỏi Sổ tay');
    } catch {
      flashNotice('Chưa lưu được từ. Hãy thử lại.');
    }
  };

  const currentPairSaved = Boolean(
    sourceText.trim() &&
      translatedText.trim() &&
      historyItems.some(
        (item) =>
          item.saved && item.direction === direction &&
          item.sourceText.trim().toLowerCase() ===
            sourceText.trim().toLowerCase()
      )
  );

  const handleToggleSaveCurrent = () => {
    const cleanSrc = sourceText.trim();
    const cleanOut = translatedText.trim();
    if (!cleanSrc || !cleanOut) {
      flashNotice('Hãy dịch một câu trước khi lưu vào mục Đã lưu.');
      return;
    }
    const idx = historyItems.findIndex(
      (i) => i.direction === direction && i.sourceText.trim().toLowerCase() === cleanSrc.toLowerCase()
    );
    if (idx >= 0) {
      const willSave = !historyItems[idx].saved;
      const next = historyItems.map((item, i) =>
        i === idx ? { ...item, saved: willSave } : item
      );
      persistHistory(next);
      flashNotice(willSave ? '⭐ Đã lưu bản dịch' : 'Đã bỏ lưu bản dịch');
    } else {
      const fresh: TranslationHistoryItem = {
        id: `tr-${Date.now()}`,
        direction,
        sourceText: cleanSrc,
        translatedText: cleanOut,
        sourceKind,
        pinyin: translatedPinyin,
        saved: true,
        createdAt: Date.now(),
      };
      persistHistory([fresh, ...historyItems]);
      flashNotice('⭐ Đã lưu bản dịch');
    }
  };

  const handleToggleHistoryItemStar = (id: string) => {
    const next = historyItems.map((item) =>
      item.id === id ? { ...item, saved: !item.saved } : item
    );
    persistHistory(next);
  };

  const handleCopyOutput = async () => {
    if (!translatedText.trim()) {
      flashNotice('Chưa có bản dịch để sao chép.');
      return;
    }
    const ok = await copyStringDirectAsync(translatedText.trim());
    flashNotice(
      ok
        ? '✓ Đã sao chép bản dịch vào bộ nhớ tạm'
        : 'Không thể truy cập bộ nhớ tạm trên trình duyệt này.'
    );
  };

  const handleShareOutput = async () => {
    if (!translatedText.trim()) {
      flashNotice('Chưa có bản dịch để chia sẻ.');
      return;
    }
    const payload = `${sourceText.trim()}\n→ ${translatedText.trim()}${
      translatedPinyin ? `\n(${translatedPinyin})` : ''
    }`;
    try {
      await Share.share({ message: payload });
    } catch {
      await copyStringDirectAsync(payload);
      flashNotice('✓ Đã sao chép cặp câu dịch để chia sẻ');
    }
  };

  const sourceIsZh = direction === 'zh-vi';
  const resultChars = translatedText || translationMessage
    ? writingCharacters(direction, sourceText, translatedText) : [];

  function openWriting(mode: WritingMode, word?: string) {
    const chars = word ? writingCharacters('zh-vi', word, '') : resultChars;
    if (!chars.length) return;
    Keyboard.dismiss();
    stopSpeech();
    setWriting({ mode, chars });
  }

  function insertHandwriting(hanzi: string) {
    const input = appendHandwriting ? sourceText + hanzi : hanzi;
    if (input.length > MAX_CHARS) {
      flashNotice('Đã đạt giới hạn ký tự. Hãy rút ngắn nội dung trước khi viết thêm.');
      return;
    }
    setSourceText(input);
    setDirection('zh-vi');
    void runTranslation(input, 'zh-vi', true);
  }
  const zhChipLabel =
    screenWidth < 410 ? 'Tiếng Trung (简体)' : 'Tiếng Trung (简体中文)';

  // Live direction hint if user types opposite language while autoDetect is on
  const detectedLiveDir =
    sourceText.trim().length > 0
      ? detectInputDirection(sourceText, direction)
      : direction;
  const mismatchSuggestedDir =
    detectedLiveDir !== direction ? detectedLiveDir : null;

  const visibleHistory =
    historyTab === 'saved'
      ? historyItems.filter((i) => i.saved)
      : historyItems;

  const filteredSamples =
    sampleCategory === 'Tất cả'
      ? QUICK_SAMPLE_PHRASES
      : QUICK_SAMPLE_PHRASES.filter((p) => p.category === sampleCategory);

  return (
    <View style={styles.root}>
      {/* 1. Top Header Bar: [<]   Dịch thuật   [spacer] */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          activeOpacity={0.8}
          hitSlop={HitSlop.sm}
          style={styles.backCircleBtn}
          onPress={() => {
            stopSpeech();
            onBack();
          }}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Text style={styles.backChevronGlyph}>‹</Text>
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Dịch thuật</Text>

        <View style={styles.headerRightSpacer} />
      </View>

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={[
          styles.scrollContent,
          isNarrow && { paddingHorizontal: 12 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* 2. Language Selector & Swap Row */}
        <View style={styles.langSelectorRow}>
          <TouchableOpacity
            activeOpacity={0.84}
            style={[
              styles.langPill,
              { flex: sourceIsZh ? 1.38 : 1.0 },
            ]}
            onPress={() => setLangModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Chọn ngôn ngữ nguồn: ${
              sourceIsZh ? 'Tiếng Trung giản thể' : 'Tiếng Việt'
            }`}
          >
            {sourceIsZh ? <FlagChinaSvg /> : <FlagVietnamSvg />}
            <Text style={styles.langPillText} numberOfLines={1}>
              {sourceIsZh ? zhChipLabel : 'Tiếng Việt'}
            </Text>
            <ChevronDownIcon size={11} color="#334155" />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.84}
            hitSlop={HitSlop.sm}
            style={styles.swapSquareBtn}
            onPress={handleSwapDirection}
            accessibilityRole="button"
            accessibilityLabel="Đổi chiều dịch Trung Việt"
          >
            <SwapArrowsSvg />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.84}
            style={[
              styles.langPill,
              { flex: sourceIsZh ? 1.0 : 1.38 },
            ]}
            onPress={() => setLangModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Chọn ngôn ngữ đích: ${
              sourceIsZh ? 'Tiếng Việt' : 'Tiếng Trung giản thể'
            }`}
          >
            {sourceIsZh ? <FlagVietnamSvg /> : <FlagChinaSvg />}
            <Text style={styles.langPillText} numberOfLines={1}>
              {sourceIsZh ? 'Tiếng Việt' : zhChipLabel}
            </Text>
            <ChevronDownIcon size={11} color="#334155" />
          </TouchableOpacity>
        </View>

        {/* 3. Source Input Card */}
        <View style={styles.ioCard}>
          <View style={styles.ioCardTopRow}>
            <View style={styles.ioLangTitleWrap}>
              <Text style={styles.ioLangLabel}>
                {sourceIsZh ? 'Tiếng Trung' : 'Tiếng Việt'}
              </Text>
              {mismatchSuggestedDir ? (
                <TouchableOpacity
                  activeOpacity={0.82}
                  style={styles.autoDetectHintChip}
                  onPress={() => applyDirectionManually(mismatchSuggestedDir)}
                  accessibilityRole="button"
                  accessibilityLabel="Đổi sang ngôn ngữ vừa nhập"
                >
                  <Text style={styles.autoDetectHintText}>
                    {mismatchSuggestedDir === 'vi-zh'
                      ? '✨ Tiếng Việt ⇄'
                      : '✨ Tiếng Trung ⇄'}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <Text style={styles.charCounterText}>
              {sourceText.length} / {MAX_CHARS}
            </Text>
          </View>

          <TextInput
            value={sourceText}
            onChangeText={editSource}
            placeholder="Nhập văn bản cần dịch..."
            placeholderTextColor="#94A3B8"
            multiline
            maxLength={MAX_CHARS}
            style={[
              styles.sourceInput,
              Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
            ]}
            accessibilityLabel="Ô nhập văn bản cần dịch"
          />

          <View style={styles.sourceBottomActions}>
            <View style={styles.sourceLeftTools}>
              <TouchableOpacity
                activeOpacity={0.82}
                hitSlop={HitSlop.sm}
                style={styles.softToolBtn}
                onPress={() =>
                  speakLocalizedText(
                    sourceText,
                    mismatchSuggestedDir
                      ? mismatchSuggestedDir === 'zh-vi'
                      : sourceIsZh,
                    flashNotice
                  )
                }
                accessibilityRole="button"
                accessibilityLabel="Nghe văn bản nguồn"
              >
                <SpeakerIcon size={18} color="#1E1B4B" />
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.82}
                hitSlop={HitSlop.sm}
                style={[
                  styles.softToolBtn,
                  isMicActive && styles.softToolBtnListening,
                ]}
                onPress={() => void handleVoiceDictation()}
                accessibilityRole="button"
                accessibilityState={{ busy: transcribingAudio }}
                accessibilityLabel={
                  isMicActive
                    ? 'Đang thu âm, chạm để dừng và dịch'
                    : 'Nhập văn bản bằng giọng nói'
                }
              >
                {transcribingAudio ? (
                  <ActivityIndicator size="small" color={PURPLE} />
                ) : (
                  <MicIcon
                    size={18}
                    color={isMicActive ? '#FFFFFF' : '#1E1B4B'}
                  />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.82}
                hitSlop={HitSlop.sm}
                style={styles.softToolBtn}
                onPress={() => setSampleModalOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Dán nhanh hoặc chọn mẫu câu thực tế"
              >
                <ScanSampleFrameSvg />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.handwriteButton}
                disabled={isMicActive || transcribingAudio}
                accessibilityRole="button"
                accessibilityLabel="Nhập chữ Hán bằng cách viết tay"
                onPress={() => {
                  Keyboard.dismiss();
                  stopSpeech();
                  setAppendHandwriting(detectInputDirection(sourceText, direction) === 'zh-vi');
                  setHandwritingOpen(true);
                }}
              >
                <PenBrushIcon size={17} color={PURPLE} />
                <Text style={styles.writeLabel}>Viết tay</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.78}
              hitSlop={HitSlop.md}
              style={[
                styles.clearInputBtn,
                !sourceText && { opacity: 0.36 },
              ]}
              disabled={!sourceText}
              onPress={() => editSource('')}
              accessibilityRole="button"
              accessibilityLabel="Xóa văn bản đang nhập"
            >
              <CloseIcon size={18} color="#334155" />
            </TouchableOpacity>
          </View>
        </View>

        {/* 4. Primary Purple CTA Button: [文A  Dịch ngay] */}
        <TouchableOpacity
          activeOpacity={0.88}
          disabled={translating || transcribingAudio}
          style={[
            styles.translateCtaBtn,
            (translating || transcribingAudio) && { opacity: 0.8 },
          ]}
          onPress={() => void runTranslation()}
          accessibilityRole="button"
          accessibilityLabel="Dịch ngay"
        >
          {translating ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <TranslateCtaGlyphSvg />
          )}
          <Text style={styles.translateCtaText}>
            {translating ? 'Đang dịch...' : 'Dịch ngay'}
          </Text>
        </TouchableOpacity>

        {statusNotice ? (
          <View style={styles.noticePill}>
            <Text style={styles.noticePillText}>{statusNotice}</Text>
          </View>
        ) : null}

        {/* 5. Translation Output Card */}
        <View style={styles.ioCard}>
          <View style={styles.ioCardTopRow}>
            <Text style={styles.ioLangLabel}>
              {sourceIsZh ? 'Tiếng Việt' : 'Tiếng Trung'}
            </Text>

            <TouchableOpacity
              activeOpacity={0.82}
              hitSlop={HitSlop.sm}
              style={styles.softToolBtn}
              onPress={() =>
                speakLocalizedText(translatedText, !sourceIsZh, flashNotice)
              }
              accessibilityRole="button"
              accessibilityLabel="Nghe văn bản bản dịch"
            >
              <SpeakerIcon size={18} color="#1E1B4B" />
            </TouchableOpacity>
          </View>

          <View style={styles.outputBodyBox}>
            {translatedText ? (
              <>
                {sourceKind && <Text style={{ fontWeight: '700', marginBottom: 6, color: sourceKind === 'segmented' ? '#92400E' : '#155E57' }}>
                  {{ exact: 'Từ điển · Mẫu câu', sql_vocab: 'Từ điển trực tuyến', ai: 'Dịch AI · Kiểm tra lại theo ngữ cảnh', segmented: 'Nghĩa từng phần · Có thể sai trật tự câu' }[sourceKind]}
                </Text>}
                <Text style={styles.outputTranslatedText}>
                  {translatedText}
                </Text>
                {translatedPinyin ? (
                  <Text style={styles.outputPinyinText}>
                    {translatedPinyin}
                  </Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.outputPlaceholderText}>
                {translationMessage || (translating ? 'Đang dịch…' : 'Nhập hoặc dán văn bản để dịch. Mỗi lượt thoại có thể đặt trên một dòng.')}
              </Text>
            )}
          </View>

          {resultChars.length > 0 && (
            <View style={styles.writeActions}>
              <TouchableOpacity accessibilityRole="button" style={styles.writeButton}
                onPress={() => openWriting('demo')}>
                <Text style={styles.writeLabel}>Xem cách viết</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={[styles.writeButton, { backgroundColor: PURPLE }]}
                onPress={() => openWriting('practice')}>
                <PenBrushIcon size={17} color="#FFFFFF" />
                <Text style={[styles.writeLabel, { color: '#FFFFFF' }]}>Luyện viết</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Interactive Word-by-Word Breakdown & Save to Sổ tay */}
          {translatedText && wordBreakdown.length > 0 ? (
            <View style={styles.breakdownSection}>
              <Text style={styles.breakdownHeaderLabel}>
                Từ vựng · Chạm từ để tra nghĩa, chạm bút để viết
              </Text>
              <View style={styles.breakdownChipsWrap}>
                {wordBreakdown.map((chip) => {
                  const isSaved = notebook.has(chip);
                  return (
                    <View key={chip.hanzi} style={styles.wordChipCard}>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        style={styles.wordChipSpeakArea}
                        onPress={() => {
                          speakChinese(chip.hanzi, false);
                          const isSpec = chip.levelNum >= 100;
                          setPopupDictEntry({
                            key: `tr-chip-${chip.hanzi}`,
                            id: chip.id,
                            levelNum: chip.levelNum || 1,
                            badgeLabel: isSpec
                              ? chip.levelNum === 101
                                ? 'Công xưởng'
                                : chip.levelNum === 102
                                  ? 'Xuất nhập khẩu'
                                  : 'Kế toán'
                              : chip.id > 0
                                ? `HSK ${chip.levelNum || 1}`
                                : 'Từ điển',
                            hanzi: chip.hanzi,
                            pinyin: chip.pinyin,
                            meaning: chip.meaning,
                            learned: isSaved,
                            sourceType: isSpec
                              ? 'specialty'
                              : chip.id > 0
                                ? 'hsk'
                                : 'hanzi_char',
                          });
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Mở từ điển cho từ ${chip.hanzi} ${chip.pinyin}: ${chip.meaning}`}
                      >
                        <Text style={styles.wordChipHanzi}>{chip.hanzi}</Text>
                        {chip.pinyin ? (
                          <Text style={styles.wordChipPinyin}>
                            {chip.pinyin}
                          </Text>
                        ) : null}
                        <Text
                          style={styles.wordChipMeaning}
                          numberOfLines={1}
                        >
                          · {chip.meaning}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Luyện viết từ ${chip.hanzi}`}
                        style={styles.chipPen} onPress={() => openWriting('practice', chip.hanzi)}>
                        <PenBrushIcon size={17} color={PURPLE} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        hitSlop={HitSlop.sm}
                        style={[
                          styles.wordChipSaveBtn,
                          isSaved && styles.wordChipSaveBtnActive,
                        ]}
                        onPress={() => void handleToggleChipNotebook(chip)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSaved }}
                        accessibilityLabel={
                          isSaved
                            ? `Đã lưu ${chip.hanzi} vào Sổ tay`
                            : `Lưu từ ${chip.hanzi} vào Sổ tay`
                        }
                      >
                        {isSaved ? (
                          <CheckMarkSvg size={12} color="#FFFFFF" />
                        ) : (
                          <Text style={styles.wordChipPlusText}>+</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          <View style={styles.outputBottomActions}>
            <TouchableOpacity
              activeOpacity={0.78}
              hitSlop={HitSlop.sm}
              style={styles.outputIconTouch}
              onPress={() => void handleCopyOutput()}
              accessibilityRole="button"
              accessibilityLabel="Sao chép bản dịch"
            >
              <CopyOutlineSvg />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.78}
              hitSlop={HitSlop.sm}
              style={styles.outputIconTouch}
              onPress={handleToggleSaveCurrent}
              accessibilityRole="button"
              accessibilityState={{ selected: currentPairSaved }}
              accessibilityLabel={
                currentPairSaved ? 'Bỏ lưu bản dịch' : 'Lưu bản dịch này'
              }
            >
              <StarOutlineSvg filled={currentPairSaved} />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.78}
              hitSlop={HitSlop.sm}
              style={styles.outputIconTouch}
              onPress={() => void handleShareOutput()}
              accessibilityRole="button"
              accessibilityLabel="Chia sẻ bản dịch"
            >
              <ShareNodesSvg />
            </TouchableOpacity>
          </View>
        </View>

        {/* 6. History & Saved Card ([🕒 Lịch sử] | [☆ Đã lưu]) */}
        <View style={styles.historyCard}>
          <View style={styles.historyTabsRow} accessibilityRole="tablist">
            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.historyTabPill,
                historyTab === 'history' && styles.historyTabPillActive,
              ]}
              onPress={() => setHistoryTab('history')}
              accessibilityRole="tab"
              accessibilityState={{ selected: historyTab === 'history' }}
              accessibilityLabel="Lịch sử dịch thuật"
            >
              <ClockOutlineSvg
                color={historyTab === 'history' ? '#FFFFFF' : '#334155'}
              />
              <Text
                style={[
                  styles.historyTabText,
                  historyTab === 'history' && styles.historyTabTextActive,
                ]}
              >
                Lịch sử
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.historyTabPill,
                historyTab === 'saved' && styles.historyTabPillActive,
              ]}
              onPress={() => setHistoryTab('saved')}
              accessibilityRole="tab"
              accessibilityState={{ selected: historyTab === 'saved' }}
              accessibilityLabel="Bản dịch đã lưu"
            >
              <StarOutlineSvg
                size={16}
                filled={false}
                color={historyTab === 'saved' ? '#FFFFFF' : '#334155'}
              />
              <Text
                style={[
                  styles.historyTabText,
                  historyTab === 'saved' && styles.historyTabTextActive,
                ]}
              >
                Đã lưu
              </Text>
            </TouchableOpacity>
          </View>

          {historyTab === 'history' && historyItems.some(item => !item.saved) &&
            <TouchableOpacity accessibilityRole="button" style={{ paddingVertical: 13 }} onPress={() => {
              const previous = historyItems;
              persistHistory(previous.filter(item => item.saved));
              flashNotice('Đã xóa lịch sử, giữ lại mục có sao');
            }}>
              <Text style={{ color: '#9B3434', textAlign: 'center' }}>Xóa lịch sử chưa đánh sao</Text>
            </TouchableOpacity>}
          {visibleHistory.length === 0 ? (
            <View style={styles.emptyHistoryBox}>
              <Text style={styles.emptyHistoryText}>
                {historyTab === 'saved'
                  ? 'Chưa có câu dịch nào được đánh dấu sao ☆.'
                  : 'Chưa có lịch sử dịch thuật.'}
              </Text>
            </View>
          ) : (
            <View style={styles.historyListStack}>
              {visibleHistory.slice(0, historyLimit).map((item) => {
                const chineseLine =
                  item.direction === 'zh-vi'
                    ? item.sourceText
                    : item.translatedText;
                return (
                  <View key={item.id} style={styles.historyItemRow}>
                    <TouchableOpacity
                      activeOpacity={0.82}
                      style={styles.historyItemMainTap}
                      onPress={() => {
                        resetResult();
                        setDirection(item.direction);
                        setSourceText(item.sourceText);
                        setSourceKind(item.sourceKind);
                        setTranslatedText(item.translatedText);
                        const { chips, synthesizedPinyin } =
                          extractChineseWordBreakdown(chineseLine);
                        setTranslatedPinyin(item.pinyin || synthesizedPinyin || undefined);
                        setWordBreakdown(chips);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.sourceText}: ${item.translatedText}`}
                    >
                      <Text style={styles.historySourceText} numberOfLines={2}>
                        {item.sourceText}
                      </Text>
                      <Text style={styles.historyTargetText} numberOfLines={2}>
                        {item.translatedText}
                      </Text>
                    </TouchableOpacity>

                    <View style={styles.historyRightIcons}>
                      <TouchableOpacity
                        activeOpacity={0.78}
                        hitSlop={HitSlop.sm}
                        style={styles.historyIconBtn}
                        onPress={() => speakChinese(chineseLine, false)}
                        accessibilityRole="button"
                        accessibilityLabel={`Phát âm ${chineseLine}`}
                      >
                        <SpeakerIcon size={18} color="#1E1B4B" />
                      </TouchableOpacity>

                      <TouchableOpacity
                        activeOpacity={0.78}
                        hitSlop={HitSlop.sm}
                        style={styles.historyIconBtn}
                        onPress={() => handleToggleHistoryItemStar(item.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: item.saved }}
                        accessibilityLabel={
                          item.saved
                            ? 'Bỏ lưu khỏi danh sách đã lưu'
                            : 'Lưu câu dịch này'
                        }
                      >
                        <StarOutlineSvg
                          size={18}
                          filled={item.saved}
                          color="#475569"
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
              {visibleHistory.length > historyLimit && (
                <TouchableOpacity accessibilityRole="button" onPress={() => setHistoryLimit(n => n + 10)}>
                  <Text style={{ color: PURPLE, textAlign: 'center', padding: 12 }}>Xem thêm bản dịch</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Modal 1: Language & Auto-Detect Picker Sheet (opened by tapping language pills ▾) */}
      <Modal
        visible={langModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLangModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setLangModalOpen(false)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Chọn chiều dịch & Ngôn ngữ</Text>
              <TouchableOpacity
                hitSlop={HitSlop.sm}
                style={styles.modalCloseBtn}
                onPress={() => setLangModalOpen(false)}
                accessibilityLabel="Đóng bảng chọn ngôn ngữ"
              >
                <CloseIcon size={17} color="#1E293B" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.langOptionRow,
                autoDetect && styles.langOptionRowActive,
              ]}
              onPress={() => {
                const next = !autoDetect;
                if (translating) resetResult();
                setAutoDetect(next);
                flashNotice(
                  next
                    ? '✨ Đã bật tự động nhận diện ngôn ngữ'
                    : 'Đã tắt tự động nhận diện ngôn ngữ'
                );
              }}
              accessibilityRole="switch"
              accessibilityState={{ checked: autoDetect }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.langOptionTitle}>
                  ✨ Tự động phát hiện ngôn ngữ
                </Text>
                <Text style={styles.langOptionSub}>
                  Tự nhận biết chữ Hán hoặc Tiếng Việt khi bấm Dịch ngay
                </Text>
              </View>
              <View
                style={[
                  styles.langCheckBadge,
                  autoDetect && styles.langCheckBadgeOn,
                ]}
              >
                {autoDetect ? <CheckMarkSvg size={14} color="#FFFFFF" /> : null}
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.langOptionRow,
                direction === 'zh-vi' && styles.langOptionRowActive,
              ]}
              onPress={() => {
                setLangModalOpen(false);
                applyDirectionManually('zh-vi', true);
              }}
              accessibilityRole="button"
            >
              <View style={styles.langFlagsPair}>
                <FlagChinaSvg />
                <Text style={styles.langArrowText}>→</Text>
                <FlagVietnamSvg />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.langOptionTitle}>
                  Tiếng Trung (简体中文) → Tiếng Việt
                </Text>
              </View>
              {direction === 'zh-vi' ? (
                <View style={[styles.langCheckBadge, styles.langCheckBadgeOn]}>
                  <CheckMarkSvg size={14} color="#FFFFFF" />
                </View>
              ) : null}
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.langOptionRow,
                direction === 'vi-zh' && styles.langOptionRowActive,
              ]}
              onPress={() => {
                setLangModalOpen(false);
                applyDirectionManually('vi-zh', true);
              }}
              accessibilityRole="button"
            >
              <View style={styles.langFlagsPair}>
                <FlagVietnamSvg />
                <Text style={styles.langArrowText}>→</Text>
                <FlagChinaSvg />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.langOptionTitle}>
                  Tiếng Việt → Tiếng Trung (简体中文)
                </Text>
              </View>
              {direction === 'vi-zh' ? (
                <View style={[styles.langCheckBadge, styles.langCheckBadgeOn]}>
                  <CheckMarkSvg size={14} color="#FFFFFF" />
                </View>
              ) : null}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal 2: Quick Paste Clipboard & Categorized Sample Phrase Sheet (opened by [🖼️]) */}
      <Modal
        visible={sampleModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSampleModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setSampleModalOpen(false)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>
                Dán nhanh & Kho mẫu câu thực tế
              </Text>
              <TouchableOpacity
                hitSlop={HitSlop.sm}
                style={styles.modalCloseBtn}
                onPress={() => setSampleModalOpen(false)}
                accessibilityLabel="Đóng mẫu câu nhanh"
              >
                <CloseIcon size={17} color="#1E293B" />
              </TouchableOpacity>
            </View>

            {/* Instant Paste from Clipboard CTA */}
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.pasteClipboardBtn}
              onPress={() => void handlePasteFromClipboard()}
              accessibilityRole="button"
              accessibilityLabel="Dán văn bản từ bộ nhớ tạm và dịch ngay"
            >
              <CopyOutlineSvg color={PURPLE} />
              <View style={{ flex: 1 }}>
                <Text style={styles.pasteClipboardTitle}>
                  Dán văn bản từ Bộ nhớ tạm & Dịch ngay
                </Text>
                <Text style={styles.pasteClipboardSub}>
                  Dán nhanh tin nhắn tiếng Trung / tiếng Việt vừa sao chép
                </Text>
              </View>
            </TouchableOpacity>

            {/* Category Filter Pills */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryFilterRow}
            >
              {SAMPLE_PHRASE_CATEGORIES.map((cat) => {
                const active = sampleCategory === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    activeOpacity={0.84}
                    style={[
                      styles.categoryFilterPill,
                      active && styles.categoryFilterPillActive,
                    ]}
                    onPress={() => setSampleCategory(cat)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                  >
                    <Text
                      style={[
                        styles.categoryFilterText,
                        active && styles.categoryFilterTextActive,
                      ]}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <ScrollView
              style={{ maxHeight: 330 }}
              showsVerticalScrollIndicator={false}
            >
              <View style={{ gap: 8 }}>
                {filteredSamples.map((p, idx) => {
                  const sampleInput = direction === 'zh-vi' ? p.zh : p.vi;
                  return (
                    <TouchableOpacity
                      key={`${p.category}-${idx}`}
                      activeOpacity={0.84}
                      style={styles.samplePhraseRow}
                      onPress={() => {
                        setSampleModalOpen(false);
                        setSourceText(sampleInput);
                        void runTranslation(sampleInput, direction, true);
                      }}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.sampleCategoryTag}>
                          {p.category}
                        </Text>
                        <Text style={styles.historySourceText}>{p.zh}</Text>
                        <Text style={styles.samplePinyinLine}>{p.pinyin}</Text>
                        <Text style={styles.historyTargetText}>{p.vi}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Inline Popup Dictionary Detail when tapping any word chip */}
      <DictionaryDetailModal
        visible={Boolean(popupDictEntry)}
        entry={popupDictEntry}
        onClose={() => setPopupDictEntry(null)}
        onSelectEntry={(next) => setPopupDictEntry(next)}
        onPracticeWriting={word => openWriting('practice', word.hanzi)}
      />
      <DictionaryHandwritingModal
        visible={handwritingOpen}
        headerTitle={appendHandwriting && sourceText ? `Viết tiếp “${sourceText}”` : 'Viết tay để dịch'}
        headerAction={sourceText ? (
          <TouchableOpacity accessibilityRole="button" style={styles.handwriteButton}
            onPress={() => setAppendHandwriting(!appendHandwriting)}>
            <Text style={styles.writeLabel}>{appendHandwriting ? 'Dịch từ mới' : 'Viết tiếp'}</Text>
          </TouchableOpacity>
        ) : null}
        onClose={() => setHandwritingOpen(false)}
        onPickCharacter={insertHandwriting}
        onPickDictionaryItem={item => insertHandwriting(item.hanzi)}
      />
      {writing && <TranslationWritingModal target={writing} user={user} onClose={() => setWriting(null)} />}
    </View>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#1E1B4B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  android: { elevation: 2 },
  default: {},
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F6F5FC',
  },
  headerRow: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECEAF8',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  backChevronGlyph: {
    fontSize: 23,
    lineHeight: 25,
    fontWeight: '700',
    color: '#1E1B4B',
    marginTop: -2,
  },
  headerTitle: {
    fontSize: 20.5,
    lineHeight: 26,
    fontWeight: '900',
    color: '#0F172A',
  },
  headerRightSpacer: {
    width: 40,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 26,
    gap: 13,
  },

  // 2. Language Selector Bar
  langSelectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  langPill: {
    minWidth: 0,
    minHeight: 42,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ECEAF8',
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    ...cardShadow,
  },
  langPillText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  swapSquareBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#EAE4FD',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // 3 & 5. Source / Output White Cards
  ioCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#ECEAF8',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 8,
    ...cardShadow,
  },
  ioCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  ioLangTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  ioLangLabel: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  autoDetectHintChip: {
    backgroundColor: PURPLE_SOFT,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  autoDetectHintText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: PURPLE,
  },
  charCounterText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
    color: '#64748B',
  },
  sourceInput: {
    minHeight: 74,
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '500',
    color: '#0F172A',
    textAlignVertical: 'top',
    paddingVertical: 2,
  },
  sourceBottomActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  sourceLeftTools: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    flexWrap: 'wrap',
    gap: 9,
  },
  handwriteButton: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: PURPLE_SOFT,
    paddingHorizontal: 8, minHeight: 38, borderRadius: 12,
  },
  writeActions: { flexDirection: 'row', gap: 9, paddingVertical: 4 },
  writeButton: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: PURPLE_SOFT, gap: 6, minHeight: 46, padding: 8, borderRadius: 14,
  },
  writeLabel: { fontSize: 14, fontWeight: '700', color: '#5931C0', textAlign: 'center', flexShrink: 1 },
  chipPen: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  softToolBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#F3F2FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  softToolBtnListening: {
    backgroundColor: PURPLE,
  },
  clearInputBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // 4. Purple CTA Pill
  translateCtaBtn: {
    minHeight: 50,
    borderRadius: 999,
    backgroundColor: PURPLE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    shadowColor: PURPLE,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  translateCtaText: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  noticePill: {
    alignSelf: 'center',
    backgroundColor: PURPLE_SOFT,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  noticePillText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
    color: '#4C1D95',
    textAlign: 'center',
  },

  // 5. Output Body & Word Breakdown Chips
  outputBodyBox: {
    minHeight: 66,
    justifyContent: 'flex-start',
    gap: 4,
  },
  outputPlaceholderText: {
    fontSize: 15.5,
    lineHeight: 22,
    fontWeight: '500',
    color: '#94A3B8',
  },
  outputTranslatedText: {
    fontSize: 16.5,
    lineHeight: 23,
    fontWeight: '700',
    color: '#0F172A',
  },
  outputPinyinText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    color: PURPLE,
  },
  breakdownSection: {
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1EFFA',
    gap: 7,
  },
  breakdownHeaderLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#64748B',
  },
  breakdownChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  wordChipCard: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F6F5FB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E9E6F8',
    paddingLeft: 9,
    paddingRight: 5,
    paddingVertical: 5,
    gap: 6,
  },
  wordChipSpeakArea: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  wordChipHanzi: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  wordChipPinyin: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: PURPLE,
  },
  wordChipMeaning: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: '#475569',
  },
  wordChipSaveBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#EAE4FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordChipSaveBtnActive: {
    backgroundColor: '#16A34A',
  },
  wordChipPlusText: {
    fontSize: 14,
    lineHeight: 16,
    fontWeight: '800',
    color: PURPLE,
  },
  outputBottomActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 14,
    paddingTop: 2,
  },
  outputIconTouch: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // 6. History & Saved Card
  historyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#ECEAF8',
    padding: 13,
    gap: 12,
    ...cardShadow,
  },
  historyTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  historyTabPill: {
    minHeight: 38,
    borderRadius: 12,
    backgroundColor: '#F3F2FA',
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  historyTabPillActive: {
    backgroundColor: PURPLE,
  },
  historyTabText: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
    color: '#334155',
  },
  historyTabTextActive: {
    color: '#FFFFFF',
  },
  historyListStack: {
    gap: 9,
  },
  historyItemRow: {
    backgroundColor: '#F6F5FB',
    borderRadius: 15,
    paddingHorizontal: 13,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  historyItemMainTap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  historySourceText: {
    fontSize: 15.5,
    lineHeight: 21,
    fontWeight: '800',
    color: '#0F172A',
  },
  historyTargetText: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '500',
    color: '#475569',
  },
  historyRightIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  historyIconBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyHistoryBox: {
    paddingVertical: 18,
    alignItems: 'center',
  },
  emptyHistoryText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },

  // Bottom Sheets (Language Picker & Sample Phrasebook)
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 28,
    gap: 11,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modalTitle: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '900',
    color: '#0F172A',
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3F2FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  langOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#F6F5FB',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#ECEAF8',
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  langOptionRowActive: {
    backgroundColor: '#F2EEFE',
    borderColor: PURPLE,
  },
  langFlagsPair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  langArrowText: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '800',
    color: '#475569',
  },
  langOptionTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  langOptionSub: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: '#64748B',
  },
  langCheckBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  langCheckBadgeOn: {
    backgroundColor: PURPLE,
    borderColor: PURPLE,
  },
  pasteClipboardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#F3F0FF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#DDD6FE',
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  pasteClipboardTitle: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
    color: '#4C1D95',
  },
  pasteClipboardSub: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: '#6D28D9',
  },
  categoryFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 2,
  },
  categoryFilterPill: {
    minHeight: 33,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: '#F3F2FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryFilterPillActive: {
    backgroundColor: PURPLE,
  },
  categoryFilterText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
    color: '#334155',
  },
  categoryFilterTextActive: {
    color: '#FFFFFF',
  },
  samplePhraseRow: {
    backgroundColor: '#F6F5FB',
    borderRadius: 14,
    padding: 12,
  },
  sampleCategoryTag: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
    color: PURPLE,
  },
  samplePinyinLine: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
    color: '#6D3FE8',
  },
});

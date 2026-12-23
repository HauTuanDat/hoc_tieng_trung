import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AudioQuality,
  IOSOutputFormat,
  RecordingOptions,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import {
  HitSlop,
  Zen,
  ZenIconButton,
  ZenRadius,
  ZenSpace,
} from '../theme';
import { AiChatTurn, UserProfile, VocabWord } from '../types';
import {
  sendAiChatMessage,
  uploadPronunciationRecording,
} from '../services/api';
import { transcribeFreeChineseSpeech } from '../services/aiScoringService';
import { speakChinese, stopSpeech } from '../utils/speech';
import {
  BackArrowIcon,
  MicIcon,
  ResetIcon,
  SendPlaneIcon,
  SpeakerIcon,
} from '../components/Icons';
import {
  getRoleplayScenarioById,
  RoleplayScenario,
} from '../features/vocab/roleplayScenarios';
import { awardLearningStars } from '../features/pet/bongProgressStore';
import { extractChineseSpeechFromLines } from '../features/chat/chatMessageParser';
import {
  ChatMessageBubble,
  ChatTypingBubble,
} from '../features/chat/ChatMessageBubble';
import {
  ActiveRoleplayCompactBar,
  ChatWelcomeHero,
  RoleplayScenarioPicker,
} from '../features/chat/ChatWelcomeAndRoleplay';

const BONG_AVATAR = require('../../assets/pets/pet-bong-wave.jpg');

const CHAT_RECORDING_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 128000,
  android: {
    ...RecordingPresets.HIGH_QUALITY.android,
    extension: '.m4a',
    sampleRate: 16000,
  },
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

type ChatModeTab = 'ask' | 'roleplay';

interface Props {
  user: UserProfile;
  level: number;
  contextWord?: VocabWord | null;
  initialPrompt?: string | null;
  initialRoleplayId?: string | null;
  onConsumeInitialPrompt?: () => void;
  onConsumeInitialRoleplay?: () => void;
  onBack?: () => void;
}

function nowHHmm(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

export function ChatScreen({
  user,
  level,
  contextWord,
  initialPrompt,
  initialRoleplayId,
  onConsumeInitialPrompt,
  onConsumeInitialRoleplay,
  onBack,
}: Props) {
  const [modeTab, setModeTab] = useState<ChatModeTab>('ask');
  const [messages, setMessages] = useState<AiChatTurn[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [activeScenario, setActiveScenario] = useState<RoleplayScenario | null>(
    null
  );
  const [roleplayTurns, setRoleplayTurns] = useState(0);
  const [roleplayRewarded, setRoleplayRewarded] = useState(false);
  const [listeningVoice, setListeningVoice] = useState(false);
  const [transcribingVoice, setTranscribingVoice] = useState(false);

  const webRecognitionRef = useRef<any>(null);
  const nativeRecorder = useAudioRecorder(CHAT_RECORDING_OPTIONS);
  const nativeRecState = useAudioRecorderState(nativeRecorder, 180);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const sendingRef = useRef(false);

  const isMicActive = listeningVoice || nativeRecState.isRecording;

  const hasUserAsked = useMemo(
    () => messages.some((m) => m.sender === 'User'),
    [messages]
  );

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 80);
  };

  const stopVoiceInput = () => {
    if (webRecognitionRef.current) {
      try {
        webRecognitionRef.current.stop();
      } catch {
        // Ignore
      }
      webRecognitionRef.current = null;
    }
    setListeningVoice(false);
  };

  const startScenario = (scenario: RoleplayScenario) => {
    stopVoiceInput();
    stopSpeech();
    setSending(false);
    sendingRef.current = false;
    setInputText('');
    setStatusError('');
    setModeTab('roleplay');
    setActiveScenario(scenario);
    setRoleplayTurns(0);
    setRoleplayRewarded(false);
    const openTurn: AiChatTurn = {
      id: `rp-open-${scenario.id}-${Date.now()}`,
      sender: 'AI',
      content: `${scenario.openingHanzi}\n${scenario.openingPinyin}\n${scenario.openingVi}`,
      timeFormatted: nowHHmm(),
    };
    setMessages([openTurn]);
    speakChinese(scenario.openingHanzi, false);
    scrollToBottom();
  };

  const exitScenario = () => {
    stopVoiceInput();
    stopSpeech();
    setActiveScenario(null);
    setRoleplayTurns(0);
    setRoleplayRewarded(false);
    setMessages([]);
    setModeTab('ask');
  };

  const changeScenario = () => {
    stopVoiceInput();
    stopSpeech();
    setActiveScenario(null);
    setRoleplayTurns(0);
    setRoleplayRewarded(false);
    setMessages([]);
    setModeTab('roleplay');
  };

  const handleSwitchModeTab = (next: ChatModeTab) => {
    if (next === modeTab) return;
    stopVoiceInput();
    stopSpeech();
    setStatusError('');
    if (next === 'ask') {
      if (activeScenario) {
        setActiveScenario(null);
        setRoleplayTurns(0);
        setRoleplayRewarded(false);
        setMessages([]);
      }
      setModeTab('ask');
      return;
    }
    setModeTab('roleplay');
    if (!activeScenario) {
      setMessages([]);
    }
  };

  const handleResetChat = () => {
    if (activeScenario) {
      startScenario(activeScenario);
      return;
    }
    stopVoiceInput();
    stopSpeech();
    setSending(false);
    sendingRef.current = false;
    setInputText('');
    setStatusError('');
    setMessages([]);
  };

  const completeRoleplayTurn = (
    scenario: RoleplayScenario,
    nextCount: number
  ) => {
    setRoleplayTurns(nextCount);
    if (nextCount >= 3 && !roleplayRewarded) {
      setRoleplayRewarded(true);
      void awardLearningStars(user, 5, `Nhập vai AI: ${scenario.shortLabel}`);
    }
  };

  const handleSend = async (rawText?: string, voiceBadge?: string) => {
    const prompt = (rawText !== undefined ? rawText : inputText).trim();
    if (!prompt || sendingRef.current) return;

    if (rawText === undefined || prompt === inputText.trim()) {
      setInputText('');
    }
    setStatusError('');

    const userTurn: AiChatTurn = {
      id: `u-${Date.now()}`,
      sender: 'User',
      content: prompt,
      timeFormatted: nowHHmm(),
      voiceScoreBadge: voiceBadge,
    };

    const historyForApi = messages
      .filter((m) => m.id !== 'welcome-0')
      .map((m) => ({ sender: m.sender, content: m.content }));

    setMessages((prev) => [...prev, userTurn]);
    setSending(true);
    sendingRef.current = true;
    scrollToBottom();

    const scenario = activeScenario;
    const nextTurnCount = scenario ? roleplayTurns + 1 : 0;

    if (user.isOffline) {
      setSending(false);
      sendingRef.current = false;
      if (scenario) {
        const followIdx = Math.min(
          Math.max(0, nextTurnCount - 1),
          scenario.offlineFollowUps.length - 1
        );
        const replyItem = scenario.offlineFollowUps[followIdx];
        const aiTurn: AiChatTurn = {
          id: `ai-rp-${Date.now()}`,
          sender: 'AI',
          content: `${replyItem.hanzi}\n${replyItem.pinyin}\n${replyItem.vi}`,
          timeFormatted: nowHHmm(),
        };
        setMessages((prev) => [...prev, aiTurn]);
        completeRoleplayTurn(scenario, nextTurnCount);
        speakChinese(replyItem.hanzi, false);
        scrollToBottom();
        return;
      }
      const offlineReply: AiChatTurn = {
        id: `ai-${Date.now()}`,
        sender: 'AI',
        content:
          'Bạn đang ở chế độ ngoại tuyến nên chưa kết nối tới Gia sư AI. Hãy chuyển sang tab «🎭 Nhập vai» ở phía trên để luyện hội thoại ngoại tuyến hoặc đăng nhập đồng bộ khi có mạng nhé!',
        timeFormatted: nowHHmm(),
      };
      setMessages((prev) => [...prev, offlineReply]);
      scrollToBottom();
      return;
    }

    const effectivePrompt = scenario
      ? `[NHẬP VAI: ${scenario.title} | Vai của bạn: ${scenario.aiRole} | ${scenario.systemRoleInstruction}]\nHọc viên nói: "${prompt}".\nHãy trả lời đúng vai tự nhiên bằng 1–2 câu tiếng Trung ngắn (mỗi câu kèm Pinyin và nghĩa tiếng Việt ngay dưới), sau đó thêm 1 dòng cuối nhận xét & chấm điểm diễn đạt câu của học viên theo mẫu: "💡 Chấm câu: <X>/10 — <nhận xét ngắn gọn tiếng Việt>".`
      : prompt;

    try {
      const res = await sendAiChatMessage(effectivePrompt, historyForApi);
      if (res.status === 'ok' && res.reply) {
        const aiTurn: AiChatTurn = {
          id: `ai-${Date.now()}`,
          sender: 'AI',
          content: res.reply,
          timeFormatted: res.timeFormatted || nowHHmm(),
        };
        setMessages((prev) => [...prev, aiTurn]);
        if (scenario) {
          completeRoleplayTurn(scenario, nextTurnCount);
          const zhToSpeak = extractChineseSpeechFromLines(res.reply.split('\n'));
          if (zhToSpeak) speakChinese(zhToSpeak, false);
        }
        scrollToBottom();
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== userTurn.id));
        setInputText((curr) => curr || prompt);
        setStatusError(
          res.message ||
            'Gia sư AI đang khởi động, bạn vui lòng thử gửi lại sau vài giây nhé.'
        );
      }
    } catch (err: any) {
      if (scenario) {
        const followIdx = Math.min(
          Math.max(0, nextTurnCount - 1),
          scenario.offlineFollowUps.length - 1
        );
        const replyItem = scenario.offlineFollowUps[followIdx];
        const fallbackTurn: AiChatTurn = {
          id: `ai-rp-${Date.now()}`,
          sender: 'AI',
          content: `${replyItem.hanzi}\n${replyItem.pinyin}\n${replyItem.vi}`,
          timeFormatted: nowHHmm(),
        };
        setMessages((prev) => [...prev, fallbackTurn]);
        completeRoleplayTurn(scenario, nextTurnCount);
        speakChinese(replyItem.hanzi, false);
        scrollToBottom();
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== userTurn.id));
        setInputText((curr) => curr || prompt);
        setStatusError(
          err?.message || 'Chưa nhận được phản hồi từ Gia sư AI. Hãy thử lại.'
        );
      }
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  };

  const handleToggleVoiceInput = async () => {
    setStatusError('');
    if (Platform.OS === 'web') {
      if (listeningVoice) {
        stopVoiceInput();
        return;
      }
      const win = typeof window !== 'undefined' ? (window as any) : null;
      const RecCtor =
        win?.SpeechRecognition || win?.webkitSpeechRecognition || null;
      if (!RecCtor) {
        setStatusError(
          activeScenario
            ? 'Trình duyệt này chưa hỗ trợ micro web — bạn hãy chạm câu thoại gợi ý phía trên hoặc gõ câu tiếng Trung nhé.'
            : 'Trình duyệt này chưa hỗ trợ nhận dạng giọng nói trực tiếp.'
        );
        return;
      }
      try {
        stopSpeech();
        const rec = new RecCtor();
        rec.lang = 'zh-CN';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        webRecognitionRef.current = rec;
        setListeningVoice(true);
        rec.onresult = (evt: any) => {
          const transcript = evt?.results?.[0]?.[0]?.transcript?.trim() || '';
          setListeningVoice(false);
          webRecognitionRef.current = null;
          if (transcript) {
            void handleSend(transcript);
          }
        };
        rec.onerror = () => {
          setListeningVoice(false);
          webRecognitionRef.current = null;
          setStatusError(
            'Chưa nghe rõ giọng tiếng Trung — bạn hãy nói lại gần micro hơn hoặc chạm câu gợi ý nhé.'
          );
        };
        rec.onend = () => {
          setListeningVoice(false);
          webRecognitionRef.current = null;
        };
        rec.start();
      } catch {
        setListeningVoice(false);
        setStatusError('Không khởi động được micro trình duyệt lúc này.');
      }
      return;
    }

    // Native iOS / Android voice recording -> pure STT endpoint
    if (nativeRecState.isRecording) {
      setListeningVoice(false);
      setTranscribingVoice(true);
      try {
        await nativeRecorder.stop();
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        });
        const uri = nativeRecorder.uri;
        if (!uri) throw new Error('Không tìm thấy tệp ghi âm.');
        if (user.isOffline) {
          setStatusError(
            'Bạn đang ngoại tuyến nên hãy chạm trực tiếp một câu gợi ý bên trên để đối thoại nhé.'
          );
          return;
        }
        const stt = await transcribeFreeChineseSpeech(uri);
        const recognized = stt.transcript.trim();
        if (recognized) {
          let voiceBadge = '🎙️ AI đã nhận giọng nói';
          if (activeScenario) {
            const cleanHeard = recognized.replace(/[，。！？、\s.!?]/g, '');
            const matchedQuick = activeScenario.quickReplies?.find((q) => {
              const cleanRef = q.hanzi.replace(/[，。！？、\s.!?]/g, '');
              return (
                cleanRef === cleanHeard ||
                (cleanHeard.length >= 3 && cleanRef.includes(cleanHeard))
              );
            });
            if (matchedQuick) {
              try {
                const pron = await uploadPronunciationRecording(
                  matchedQuick.hanzi,
                  matchedQuick.pinyin,
                  uri,
                  `HSK ${level}`,
                  true
                );
                const raw = pron.totalScore ?? pron.estimatedScore;
                if (raw !== null && raw !== undefined) {
                  voiceBadge = `🎙️ Phát âm ${(Math.round(raw) / 10).toFixed(1)}/10`;
                }
              } catch {
                // Keep STT badge
              }
            } else {
              voiceBadge = '🎙️ Phản xạ nói tự do';
            }
          }
          void handleSend(recognized, voiceBadge);
        } else {
          setStatusError(
            stt.message ||
              'Chưa nghe rõ câu tiếng Trung — bạn thử nói lại gần micro hơn hoặc chạm câu gợi ý nhé.'
          );
        }
      } catch {
        setStatusError(
          'Không nhận được giọng nói — bạn hãy chạm câu gợi ý hoặc dùng bàn phím nhé.'
        );
      } finally {
        setTranscribingVoice(false);
      }
      return;
    }

    try {
      stopSpeech();
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setStatusError('Cần cấp quyền Micro để luyện nói trực tiếp với AI.');
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await nativeRecorder.prepareToRecordAsync();
      nativeRecorder.record();
      setListeningVoice(true);
    } catch {
      setListeningVoice(false);
      setStatusError('Không mở được micro trên thiết bị lúc này.');
    }
  };

  const consumeRequest = React.useEffectEvent(() => {
    if (initialRoleplayId) {
      const target = getRoleplayScenarioById(initialRoleplayId);
      onConsumeInitialRoleplay?.();
      if (target) {
        startScenario(target);
        return;
      }
    }
    if (initialPrompt && initialPrompt.trim().length > 0) {
      const p = initialPrompt.trim();
      setModeTab('ask');
      onConsumeInitialPrompt?.();
      void handleSend(p);
    }
  });

  useEffect(() => {
    if (!initialPrompt && !initialRoleplayId) return;
    const frame = requestAnimationFrame(() => consumeRequest());
    return () => cancelAnimationFrame(frame);
  }, [initialPrompt, initialRoleplayId]);

  useEffect(() => {
    return () => {
      stopVoiceInput();
      stopSpeech();
    };
  }, []);

  const showWelcomeHero =
    modeTab === 'ask' && !activeScenario && !hasUserAsked && !sending && messages.length === 0;
  const showRoleplayPicker = modeTab === 'roleplay' && !activeScenario;
  const showInputDock = !showRoleplayPicker;
  const liveRecSeconds = Math.max(0.1, nativeRecState.durationMillis / 1000).toFixed(1);

  return (
    <KeyboardAvoidingView
      style={styles.screenRoot}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 48 : 0}
    >
      {/* 1. Compact Header with Bông Avatar + Online Dot */}
      <View style={styles.headerBar}>
        {onBack ? (
          <TouchableOpacity
            activeOpacity={0.78}
            hitSlop={HitSlop.md}
            style={styles.headerIconBtn}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
          >
            <BackArrowIcon size={19} color={Zen.ink} />
          </TouchableOpacity>
        ) : (
          <View style={styles.headerSpacer} />
        )}

        <View style={styles.headerCenter}>
          <Image source={BONG_AVATAR} style={styles.headerAvatar} />
          <View style={styles.headerTitleCol}>
            <Text style={styles.headerTitleText} numberOfLines={1}>
              Gia sư AI
            </Text>
            <View style={styles.headerStatusRow}>
              <View
                style={[
                  styles.headerStatusDot,
                  { backgroundColor: user.isOffline ? '#F59E0B' : '#16A34A' },
                ]}
              />
              <Text style={styles.headerStatusLabel} numberOfLines={1}>
                {user.isOffline ? 'Ngoại tuyến' : 'Trực tuyến'}
              </Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          hitSlop={HitSlop.md}
          style={styles.headerIconBtn}
          onPress={handleResetChat}
          accessibilityRole="button"
          accessibilityLabel="Làm mới cuộc trò chuyện"
        >
          <ResetIcon size={18} color={Zen.ink} />
        </TouchableOpacity>
      </View>

      {/* 2. Clean 2-Mode Segmented Pill Switch */}
      <View style={styles.segmentWrap}>
        <View style={styles.segmentTrack}>
          <TouchableOpacity
            activeOpacity={0.84}
            style={[
              styles.segmentBtn,
              modeTab === 'ask' && styles.segmentBtnActive,
            ]}
            onPress={() => handleSwitchModeTab('ask')}
            accessibilityRole="tab"
            accessibilityState={{ selected: modeTab === 'ask' }}
          >
            <Text
              style={[
                styles.segmentText,
                modeTab === 'ask' && styles.segmentTextActive,
              ]}
            >
              💬 Hỏi Gia sư
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.84}
            style={[
              styles.segmentBtn,
              modeTab === 'roleplay' && styles.segmentBtnActive,
            ]}
            onPress={() => handleSwitchModeTab('roleplay')}
            accessibilityRole="tab"
            accessibilityState={{ selected: modeTab === 'roleplay' }}
          >
            <Text
              style={[
                styles.segmentText,
                modeTab === 'roleplay' && styles.segmentTextActive,
              ]}
            >
              🎭 Nhập vai
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 3. Compact 1-Row Active Roleplay Progress Bar */}
      {activeScenario ? (
        <ActiveRoleplayCompactBar
          scenario={activeScenario}
          turns={roleplayTurns}
          rewarded={roleplayRewarded}
          onChangeScenario={changeScenario}
          onExit={exitScenario}
        />
      ) : null}

      {/* 4. Main Scroll Area: Welcome Hero | Roleplay Picker | Message Stream */}
      <ScrollView
        ref={scrollRef}
        style={styles.messagesScroll}
        contentContainerStyle={styles.messagesContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {showWelcomeHero ? (
          <ChatWelcomeHero
            userName={user.fullName}
            username={user.username}
            level={level}
            isOffline={user.isOffline}
            contextWord={contextWord}
            onSelectPrompt={(prompt) => {
              void handleSend(prompt);
            }}
            onOpenRoleplayTab={() => handleSwitchModeTab('roleplay')}
          />
        ) : showRoleplayPicker ? (
          <RoleplayScenarioPicker onSelectScenario={startScenario} />
        ) : (
          <>
            {messages.map((msg) => (
              <ChatMessageBubble
                key={msg.id}
                message={msg}
                hideActions={msg.id === 'welcome-0'}
              />
            ))}
            {sending ? <ChatTypingBubble /> : null}
          </>
        )}
      </ScrollView>

      {/* Recoverable Error Banner with Quick Retry */}
      {statusError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText} numberOfLines={2}>
            {statusError}
          </Text>
          {inputText.trim() ? (
            <TouchableOpacity
              activeOpacity={0.82}
              hitSlop={HitSlop.sm}
              style={styles.errorRetryBtn}
              onPress={() => {
                void handleSend();
              }}
            >
              <Text style={styles.errorRetryText}>↻ Thử lại</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {/* Roleplay Quick Reply Strip with separated Listen & Send actions */}
      {activeScenario && activeScenario.quickReplies.length > 0 ? (
        <View style={styles.quickReplyStripWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickReplyStripContent}
          >
            {activeScenario.quickReplies.map((qr) => (
              <View key={qr.hanzi} style={styles.quickReplyCard}>
                <TouchableOpacity
                  activeOpacity={0.82}
                  disabled={sending}
                  style={styles.quickReplyBody}
                  onPress={() => {
                    speakChinese(qr.hanzi, false);
                    void handleSend(qr.hanzi);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Gửi câu gợi ý: ${qr.hanzi}, ${qr.vi}`}
                >
                  <Text style={styles.quickReplyHz} numberOfLines={1}>
                    {qr.hanzi}
                  </Text>
                  <Text style={styles.quickReplyVi} numberOfLines={1}>
                    {qr.vi}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.78}
                  hitSlop={HitSlop.sm}
                  style={styles.quickReplyAudioBtn}
                  onPress={() => speakChinese(qr.hanzi, false)}
                  accessibilityRole="button"
                  accessibilityLabel={`Nghe mẫu ${qr.hanzi}`}
                >
                  <SpeakerIcon size={14} color={Zen.primary} />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* 5. Thumb-Zone Recording Banner + Capsule Input Dock */}
      {showInputDock ? (
        <View style={styles.inputDock}>
          {isMicActive ? (
            <View style={styles.recordingStrip}>
              <View style={styles.recordingDot} />
              <Text style={styles.recordingStripText} numberOfLines={1}>
                Đang thu âm tiếng Trung ({liveRecSeconds}s) · Chạm Micro để gửi
              </Text>
            </View>
          ) : null}

          <View style={styles.inputCapsule}>
            <TouchableOpacity
              activeOpacity={0.85}
              hitSlop={HitSlop.sm}
              disabled={sending || transcribingVoice}
              style={[
                styles.micCircleBtn,
                isMicActive && styles.micCircleBtnActive,
              ]}
              onPress={() => void handleToggleVoiceInput()}
              accessibilityRole="button"
              accessibilityLabel={
                isMicActive
                  ? 'Dừng nói tiếng Trung'
                  : 'Bấm để nói tiếng Trung trực tiếp'
              }
            >
              <MicIcon
                size={18}
                color={isMicActive ? Zen.onPrimary : Zen.primary}
              />
            </TouchableOpacity>

            <TextInput
              style={styles.textInput}
              value={inputText}
              onChangeText={setInputText}
              placeholder={
                isMicActive
                  ? 'Đang nghe tiếng Trung…'
                  : transcribingVoice
                    ? 'Đang nhận dạng giọng nói…'
                    : activeScenario
                      ? 'Nói hoặc gõ tiếng Trung…'
                      : 'Hỏi Bông tiếng Trung…'
              }
              placeholderTextColor={isMicActive ? Zen.coral : Zen.inkSubtle}
              multiline
              maxLength={600}
              editable={!sending}
              returnKeyType="send"
              blurOnSubmit={false}
              onSubmitEditing={() => {
                if (Platform.OS === 'web') {
                  void handleSend();
                }
              }}
            />

            <TouchableOpacity
              activeOpacity={0.86}
              hitSlop={HitSlop.sm}
              disabled={sending || !inputText.trim()}
              style={[
                styles.sendCircleBtn,
                (sending || !inputText.trim()) && styles.sendCircleDisabled,
              ]}
              onPress={() => {
                void handleSend();
              }}
              accessibilityRole="button"
              accessibilityLabel="Gửi tin nhắn"
            >
              <SendPlaneIcon size={17} color={Zen.onPrimary} />
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const softShadow = Platform.select({
  ios: {
    shadowColor: '#0E3F2B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 7,
  },
  android: { elevation: 1 },
  default: {},
});

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#F6FAF7',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 6,
    minHeight: 54,
  },
  headerIconBtn: {
    width: ZenIconButton.lg,
    height: ZenIconButton.lg,
    borderRadius: ZenIconButton.lg / 2,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: '#DCE8E1',
    alignItems: 'center',
    justifyContent: 'center',
    ...softShadow,
  },
  headerSpacer: {
    width: ZenIconButton.lg,
    height: ZenIconButton.lg,
  },
  headerCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  headerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
  },
  headerTitleCol: {
    alignItems: 'flex-start',
  },
  headerTitleText: {
    fontSize: 16.5,
    lineHeight: 20,
    fontWeight: '900',
    color: Zen.ink,
  },
  headerStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerStatusDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.5,
  },
  headerStatusLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: '#52655C',
  },

  segmentWrap: {
    paddingHorizontal: 14,
    paddingBottom: 8,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: '#E7F0EA',
    borderRadius: ZenRadius.pill,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: ZenRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    ...softShadow,
  },
  segmentText: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '800',
    color: '#52655C',
  },
  segmentTextActive: {
    color: Zen.primary,
  },

  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 16,
    gap: 12,
  },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginHorizontal: 14,
    marginBottom: 6,
    backgroundColor: Zen.dangerSoft,
    borderWidth: 1,
    borderColor: Zen.dangerBorder,
    borderRadius: ZenRadius.md,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
    color: Zen.danger,
  },
  errorRetryBtn: {
    backgroundColor: Zen.danger,
    borderRadius: ZenRadius.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  errorRetryText: {
    fontSize: 12,
    fontWeight: '800',
    color: Zen.onPrimary,
  },

  quickReplyStripWrap: {
    paddingBottom: 6,
  },
  quickReplyStripContent: {
    paddingHorizontal: 14,
    gap: 8,
  },
  quickReplyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: 262,
    paddingLeft: 12,
    paddingRight: 7,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: '#FFFBF2',
    borderWidth: 1,
    borderColor: '#F3E6C8',
    gap: 8,
  },
  quickReplyBody: {
    flexShrink: 1,
    gap: 2,
  },
  quickReplyHz: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
    color: Zen.ink,
  },
  quickReplyVi: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '500',
    color: Zen.inkMuted,
  },
  quickReplyAudioBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#C6E7D3',
    alignItems: 'center',
    justifyContent: 'center',
  },

  inputDock: {
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: ZenSpace.md,
    backgroundColor: '#F6FAF7',
    gap: 6,
  },
  recordingStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  recordingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
  recordingStripText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#B91C1C',
  },
  inputCapsule: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.xxl,
    borderWidth: 1,
    borderColor: '#D0DFD7',
    paddingLeft: 6,
    paddingRight: 6,
    paddingVertical: 6,
    ...softShadow,
  },
  micCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Zen.primarySoft,
    borderWidth: 1,
    borderColor: '#BCE0CA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micCircleBtnActive: {
    backgroundColor: Zen.coral,
    borderColor: Zen.coral,
  },
  textInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 104,
    paddingTop: Platform.OS === 'ios' ? 10 : 8,
    paddingBottom: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 15,
    color: Zen.ink,
  },
  sendCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Zen.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCircleDisabled: {
    backgroundColor: '#C4D3CB',
  },
});

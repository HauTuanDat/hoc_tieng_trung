import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Colors } from '../theme';
import { AiChatTurn, UserProfile, VocabWord } from '../types';
import { sendAiChatMessage } from '../services/api';
import { speakChinese, stopSpeech } from '../utils/speech';
import {
  AiChatIcon,
  RetryIcon,
  SendPlaneIcon,
  SpeakerIcon,
} from '../components/Icons';

interface Props {
  user: UserProfile;
  level: number;
  contextWord?: VocabWord | null;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
  onBack?: () => void;
}

function nowHHmm(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

function makeWelcomeTurn(contextWord?: VocabWord | null): AiChatTurn {
  const wordHint = contextWord?.hanzi
    ? `\nBạn cũng có thể bấm gợi ý bên dưới để hỏi ngay về từ «${contextWord.hanzi} (${contextWord.pinyin})»!`
    : '';
  return {
    id: 'welcome-0',
    sender: 'AI',
    content: `Xin chào! Mình là Trợ lý AI Mộc Ngữ 🐼\nBạn có thể hỏi mình nghĩa từ vựng HSK, cách đặt câu, phân biệt ngữ pháp hoặc luyện hội thoại tiếng Trung.${wordHint}`,
    timeFormatted: nowHHmm(),
  };
}

/**
 * Extract up to 4 distinct Chinese snippets from an AI reply so learners can tap to listen!
 */
function extractChinesePhrases(text: string): string[] {
  const matches = text.match(/[\u4e00-\u9fff]{1,18}/g);
  if (!matches) return [];
  const seen = new Set<string>();
  const list: string[] = [];
  for (const raw of matches) {
    const clean = raw.trim();
    if (clean.length > 0 && !seen.has(clean)) {
      seen.add(clean);
      list.push(clean);
      if (list.length >= 4) break;
    }
  }
  return list;
}

export function ChatScreen({
  user,
  level,
  contextWord,
  initialPrompt,
  onConsumeInitialPrompt,
  onBack,
}: Props) {
  const [messages, setMessages] = useState<AiChatTurn[]>(() => [
    makeWelcomeTurn(contextWord),
  ]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [statusError, setStatusError] = useState('');
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const sendingRef = useRef(false);

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 80);
  };

  const handleResetChat = () => {
    stopSpeech();
    setSending(false);
    sendingRef.current = false;
    setInputText('');
    setStatusError('');
    setMessages([makeWelcomeTurn(contextWord)]);
  };

  const handleSend = async (rawText?: string) => {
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
    };

    const historyForApi = messages
      .filter((m) => m.id !== 'welcome-0')
      .map((m) => ({ sender: m.sender, content: m.content }));

    setMessages((prev) => [...prev, userTurn]);
    setSending(true);
    sendingRef.current = true;
    scrollToBottom();

    if (user.isOffline) {
      setSending(false);
      sendingRef.current = false;
      const offlineReply: AiChatTurn = {
        id: `ai-${Date.now()}`,
        sender: 'AI',
        content:
          'Bạn đang ở chế độ Học ngoại tuyến nên chưa kết nối trực tiếp tới Trợ lý AI. Hãy đăng nhập tài khoản đồng bộ qua Wi-Fi để hỏi đáp ngữ pháp và luyện hội thoại nhé!',
        timeFormatted: nowHHmm(),
      };
      setMessages((prev) => [...prev, offlineReply]);
      scrollToBottom();
      return;
    }

    try {
      const res = await sendAiChatMessage(prompt, historyForApi);
      if (res.status === 'ok' && res.reply) {
        const aiTurn: AiChatTurn = {
          id: `ai-${Date.now()}`,
          sender: 'AI',
          content: res.reply,
          timeFormatted: res.timeFormatted || nowHHmm(),
        };
        setMessages((prev) => [...prev, aiTurn]);
        scrollToBottom();
      } else {
        // Restore user question into input box on recoverable engine warmup, matching Desktop ChatViewModel
        setMessages((prev) => prev.filter((m) => m.id !== userTurn.id));
        setInputText((curr) => curr || prompt);
        setStatusError(
          res.message ||
            'Trợ lý AI đang khởi động, bạn vui lòng thử gửi lại sau vài giây nhé.'
        );
      }
    } catch (err: any) {
      setMessages((prev) => prev.filter((m) => m.id !== userTurn.id));
      setInputText((curr) => curr || prompt);
      setStatusError(
        err?.message || 'Chưa nhận được phản hồi từ Trợ lý AI. Hãy thử lại.'
      );
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  };

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim().length > 0) {
      const p = initialPrompt.trim();
      onConsumeInitialPrompt?.();
      void handleSend(p);
    }
  }, [initialPrompt]);

  const suggestions = [
    ...(contextWord?.hanzi
      ? [
          {
            label: `✨ Cách dùng ${contextWord.hanzi}`,
            prompt: `Giải thích ngắn gọn cách dùng từ ${contextWord.hanzi} (${contextWord.pinyin} - ${contextWord.meaning}) và cho 2 câu ví dụ HSK ${level}.`,
          },
        ]
      : []),
    {
      label: '💡 Dịch câu chào hỏi',
      prompt: 'Dịch sang tiếng Trung kèm Pinyin: Hôm nay bạn khỏe không?',
    },
    {
      label: '📖 Phân biệt 不 và 没',
      prompt:
        'Giải thích ngắn gọn cách phân biệt 不 (bù) và 没 (méi) kèm ví dụ.',
    },
    {
      label: `🗣 Hội thoại HSK ${level}`,
      prompt: `Cho mình 4 mẫu câu giao tiếp thông dụng ở HSK ${level} kèm chữ Hán, Pinyin và nghĩa tiếng Việt.`,
    },
  ];

  return (
    <KeyboardAvoidingView
      style={styles.screenRoot}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 50 : 0}
    >
      {/* 1. Botanical Top Header */}
      <View style={styles.headerCard}>
        {onBack ? (
          <TouchableOpacity
            activeOpacity={0.78}
            style={styles.backCircleBtn}
            onPress={onBack}
          >
            <Text style={styles.backCircleText}>←</Text>
          </TouchableOpacity>
        ) : null}

        <View style={styles.pandaAvatar}>
          <Text style={styles.pandaEmoji}>🐼</Text>
        </View>

        <View style={styles.headerTitleCol}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Trợ lý AI Mộc Ngữ
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Dịch câu · Ngữ pháp · Hội thoại HSK
          </Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.clearPillBtn}
          onPress={handleResetChat}
        >
          <RetryIcon size={13} color="#14533C" />
          <Text style={styles.clearPillText}>Mới</Text>
        </TouchableOpacity>
      </View>

      {/* 2. 1-Tap Quick Suggestion Chips (Synced with Desktop ChatView.xaml) */}
      <View style={styles.suggestionsContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.suggestionsStrip}
          keyboardShouldPersistTaps="handled"
        >
          {suggestions.map((s) => (
            <TouchableOpacity
              key={s.label}
              activeOpacity={0.82}
              disabled={sending}
              style={[styles.suggestionChip, sending && styles.disabledOpt]}
              onPress={() => handleSend(s.prompt)}
            >
              <Text style={styles.suggestionText}>{s.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* 3. Chat Conversation Stream */}
      <ScrollView
        ref={scrollRef}
        style={styles.messagesScroll}
        contentContainerStyle={styles.messagesContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {messages.map((msg) => {
          const isUser = msg.sender === 'User';
          const chineseSnippets = !isUser
            ? extractChinesePhrases(msg.content)
            : [];

          return (
            <View
              key={msg.id}
              style={[
                styles.messageRow,
                isUser ? styles.messageRowUser : styles.messageRowAi,
              ]}
            >
              {!isUser ? (
                <View style={styles.aiMiniBadge}>
                  <AiChatIcon size={15} color="#0E5C3E" />
                </View>
              ) : null}

              <View
                style={[
                  styles.bubble,
                  isUser ? styles.bubbleUser : styles.bubbleAi,
                ]}
              >
                <Text
                  selectable
                  style={[
                    styles.bubbleText,
                    isUser ? styles.bubbleTextUser : styles.bubbleTextAi,
                  ]}
                >
                  {msg.content}
                </Text>

                {/* 1-Tap Audio Chips for any Chinese phrases inside AI reply */}
                {chineseSnippets.length > 0 ? (
                  <View style={styles.speakChipsWrap}>
                    {chineseSnippets.map((hz) => (
                      <TouchableOpacity
                        key={hz}
                        activeOpacity={0.78}
                        style={styles.speakPhraseChip}
                        onPress={() => speakChinese(hz, false)}
                      >
                        <SpeakerIcon size={12} color="#157A50" />
                        <Text style={styles.speakPhraseText}>{hz}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : null}

                <Text
                  style={[
                    styles.timeLabel,
                    isUser ? styles.timeLabelUser : styles.timeLabelAi,
                  ]}
                >
                  {msg.timeFormatted}
                </Text>
              </View>
            </View>
          );
        })}

        {sending ? (
          <View style={[styles.messageRow, styles.messageRowAi]}>
            <View style={styles.aiMiniBadge}>
              <AiChatIcon size={15} color="#0E5C3E" />
            </View>
            <View style={styles.typingBubble}>
              <ActivityIndicator size="small" color="#157A50" />
              <Text style={styles.typingText}>
                Trợ lý AI đang tạo câu trả lời...
              </Text>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Friendly Status / Error Notice */}
      {statusError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{statusError}</Text>
        </View>
      ) : null}

      {/* 4. Botanical Thumb-Zone Input Dock */}
      <View style={styles.inputDock}>
        <View style={styles.inputCapsule}>
          <TextInput
            style={styles.textInput}
            value={inputText}
            onChangeText={setInputText}
            placeholder="Hỏi từ vựng, dịch câu, ngữ pháp tiếng Trung..."
            placeholderTextColor="#7A9386"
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
            disabled={sending || !inputText.trim()}
            style={[
              styles.sendCircleBtn,
              (sending || !inputText.trim()) && styles.sendCircleDisabled,
            ]}
            onPress={() => handleSend()}
          >
            <SendPlaneIcon size={17} color={Colors.white} />
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const softShadow = Platform.select({
  ios: {
    shadowColor: '#0E3F2B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
  },
  android: { elevation: 2 },
  default: {},
});

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#EAF5ED',
  },
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 15,
    marginTop: 6,
    marginBottom: 8,
    paddingHorizontal: 13,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    ...softShadow,
  },
  backCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EFF8F2',
    borderWidth: 1,
    borderColor: '#D4E8DA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backCircleText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#123D2C',
  },
  pandaAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E1F4E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pandaEmoji: {
    fontSize: 20,
  },
  headerTitleCol: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0D4E35',
  },
  headerSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#557263',
    marginTop: 1,
  },
  clearPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EEF8F1',
    borderWidth: 1,
    borderColor: '#CEE6D6',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  clearPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#14533C',
  },

  suggestionsContainer: {
    marginBottom: 6,
  },
  suggestionsStrip: {
    paddingHorizontal: 15,
    gap: 7,
  },
  suggestionChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D4E8DA',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  suggestionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#15523B',
  },

  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: 15,
    paddingTop: 6,
    paddingBottom: 14,
    gap: 10,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 7,
  },
  messageRowUser: {
    justifyContent: 'flex-end',
  },
  messageRowAi: {
    justifyContent: 'flex-start',
  },
  aiMiniBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#DDF2E5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  bubble: {
    maxWidth: '83%',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  bubbleUser: {
    backgroundColor: '#0A694D',
    borderBottomRightRadius: 6,
  },
  bubbleAi: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: '#D9ECE0',
    ...softShadow,
  },
  bubbleText: {
    fontSize: 14.5,
    lineHeight: 21,
  },
  bubbleTextUser: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  bubbleTextAi: {
    color: '#1A3429',
    fontWeight: '500',
  },
  speakChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 9,
  },
  speakPhraseChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECF8F0',
    borderWidth: 1,
    borderColor: '#C9E6D4',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
  },
  speakPhraseText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#11583C',
  },
  timeLabel: {
    fontSize: 10.5,
    marginTop: 5,
    alignSelf: 'flex-end',
    fontWeight: '600',
  },
  timeLabelUser: {
    color: '#CBECE0',
  },
  timeLabelAi: {
    color: '#7D9688',
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: '#D9ECE0',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  typingText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#3C6250',
  },
  errorBanner: {
    marginHorizontal: 15,
    marginBottom: 6,
    backgroundColor: Colors.amberSoft,
    borderWidth: 1,
    borderColor: Colors.amberBorder,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errorBannerText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.amberInk,
    lineHeight: 17.5,
  },

  inputDock: {
    paddingHorizontal: 15,
    paddingTop: 4,
    paddingBottom: 10,
    backgroundColor: '#EAF5ED',
  },
  inputCapsule: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#CFE4D5',
    paddingLeft: 15,
    paddingRight: 6,
    paddingVertical: 6,
    ...softShadow,
  },
  textInput: {
    flex: 1,
    minHeight: 36,
    maxHeight: 96,
    paddingTop: Platform.OS === 'ios' ? 8 : 6,
    paddingBottom: Platform.OS === 'ios' ? 8 : 6,
    fontSize: 14.5,
    color: '#173428',
  },
  sendCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#0A694D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCircleDisabled: {
    backgroundColor: '#A9C8B8',
  },
  disabledOpt: {
    opacity: 0.45,
  },
});

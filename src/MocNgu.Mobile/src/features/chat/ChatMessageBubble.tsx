import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Svg, { Path, Rect } from 'react-native-svg';
import { HitSlop, Zen, ZenRadius, ZenType } from '../../theme';
import { AiChatTurn } from '../../types';
import {
  SENTENCE_SPEECH_RATE,
  speakChinese,
  speakChineseAtRate,
} from '../../utils/speech';
import { SpeakerIcon, TurtleIcon } from '../../components/Icons';
import {
  extractAllChineseForPlayback,
  HANZI_REGEX,
  looksLikePinyinLine,
  parseAiMessageBlocks,
  VIET_LATIN_REGEX,
} from './chatMessageParser';

const BONG_AVATAR = require('../../../assets/pets/pet-bong-wave.jpg');

function CopyIconSvg({ color = '#5D7066' }: { color?: string }) {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
      <Rect
        x={8.5}
        y={8.5}
        width={11}
        height={11}
        rx={2.2}
        stroke={color}
        strokeWidth={2}
      />
      <Path
        d="M15.5 8.5V6.5C15.5 5.4 14.6 4.5 13.5 4.5H6.5C5.4 4.5 4.5 5.4 4.5 6.5V13.5C4.5 14.6 5.4 15.5 6.5 15.5H8.5"
        stroke={color}
        strokeWidth={2}
      />
    </Svg>
  );
}

function CheckMiniSvg({ color = '#15803D' }: { color?: string }) {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12.5L9.5 17L19 7.5"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export interface ChatMessageBubbleProps {
  message: AiChatTurn;
  /** Hide footer action row for the default greeting turn if desired. */
  hideActions?: boolean;
}

export function ChatMessageBubble({
  message,
  hideActions = false,
}: ChatMessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    const text = (message.content || '').trim();
    if (!text) return;
    try {
      await Clipboard.setStringAsync(text);
    } catch {
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard
      ) {
        await navigator.clipboard.writeText(text).catch(() => {});
      }
    }
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1600);
  };

  if (message.sender === 'User') {
    return (
      <View style={[styles.row, styles.rowUser]}>
        <View style={styles.userCol}>
          <View style={styles.bubbleUser}>
            <Text selectable style={styles.bubbleTextUser}>
              {message.content}
            </Text>
          </View>
          <View style={styles.userMetaRow}>
            {message.voiceScoreBadge ? (
              <View style={styles.voiceBadgePill}>
                <Text style={styles.voiceBadgeText}>
                  {message.voiceScoreBadge}
                </Text>
              </View>
            ) : null}
            {message.timeFormatted ? (
              <Text style={styles.timeMetaText}>{message.timeFormatted}</Text>
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  const blocks = parseAiMessageBlocks(message.content);
  const allChinese = extractAllChineseForPlayback(message.content);

  return (
    <View style={[styles.row, styles.rowAi]}>
      <Image
        source={BONG_AVATAR}
        style={styles.bongAvatar}
        accessibilityLabel="Linh thú Bông Gia sư AI"
      />

      <View style={styles.aiCol}>
        <View style={styles.bubbleAi}>
          <View style={styles.aiBlocksStack}>
            {blocks.map((block, bIdx) => {
              if (block.kind === 'scoreCard') {
                const isGreat = block.tier === 'excellent';
                const isMid = block.tier === 'good';
                return (
                  <View
                    key={bIdx}
                    style={[
                      styles.scoreCard,
                      isGreat
                        ? styles.scoreCardGood
                        : isMid
                          ? styles.scoreCardMid
                          : styles.scoreCardLow,
                    ]}
                  >
                    <View
                      style={[
                        styles.scoreBadgeCircle,
                        isGreat
                          ? styles.scoreBadgeGood
                          : isMid
                            ? styles.scoreBadgeMid
                            : styles.scoreBadgeLow,
                      ]}
                    >
                      <Text
                        style={[
                          styles.scoreBadgeNum,
                          isGreat
                            ? styles.scoreTextGood
                            : isMid
                              ? styles.scoreTextMid
                              : styles.scoreTextLow,
                        ]}
                      >
                        {block.scoreText}
                      </Text>
                      <Text style={styles.scoreBadgeUnit}>/10</Text>
                    </View>
                    <View style={styles.scoreTextCol}>
                      <View style={styles.scoreLabelRow}>
                        <Text
                          style={[
                            styles.scoreTitleText,
                            isGreat
                              ? styles.scoreTextGood
                              : isMid
                                ? styles.scoreTextMid
                                : styles.scoreTextLow,
                          ]}
                        >
                          💡 Chấm câu · {block.tierLabel}
                        </Text>
                      </View>
                      <Text style={styles.scoreCommentText}>
                        {block.comment}
                      </Text>
                    </View>
                  </View>
                );
              }

              if (block.kind === 'plain') {
                return (
                  <Text key={bIdx} selectable style={styles.bubbleTextAi}>
                    {block.lines.join('\n')}
                  </Text>
                );
              }

              return (
                <View key={bIdx} style={styles.chineseCard}>
                  <TouchableOpacity
                    activeOpacity={0.82}
                    style={styles.chineseCardMain}
                    onPress={() => speakChinese(block.chineseToSpeak, false)}
                    accessibilityRole="button"
                    accessibilityLabel={`Chạm để nghe phát âm ${block.chineseToSpeak}`}
                  >
                    {block.lines.map((line, lIdx) => {
                      const isNumberedHeading =
                        /^(\d+[\.\)]|[-•*])\s+/.test(line) &&
                        VIET_LATIN_REGEX.test(line);
                      const isPureHanzi =
                        HANZI_REGEX.test(line) && !VIET_LATIN_REGEX.test(line);
                      const looksLikePinyin = looksLikePinyinLine(line);

                      if (isNumberedHeading) {
                        return (
                          <Text key={lIdx} style={styles.exampleHeadingLine}>
                            {line}
                          </Text>
                        );
                      }
                      if (isPureHanzi) {
                        return (
                          <Text
                            key={lIdx}
                            selectable
                            style={styles.exampleHanziLine}
                          >
                            {line}
                          </Text>
                        );
                      }
                      if (looksLikePinyin) {
                        return (
                          <Text key={lIdx} style={styles.examplePinyinLine}>
                            {line}
                          </Text>
                        );
                      }
                      if (HANZI_REGEX.test(line)) {
                        return (
                          <Text key={lIdx} style={styles.exampleMixedLine}>
                            {line}
                          </Text>
                        );
                      }
                      return (
                        <Text key={lIdx} style={styles.exampleMeaningLine}>
                          {line}
                        </Text>
                      );
                    })}
                  </TouchableOpacity>

                  <View style={styles.chineseCardControls}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      hitSlop={HitSlop.sm}
                      style={styles.audioPillBtn}
                      onPress={() => speakChinese(block.chineseToSpeak, false)}
                      accessibilityRole="button"
                      accessibilityLabel="Nghe tốc độ chuẩn"
                    >
                      <SpeakerIcon size={14} color={Zen.primary} />
                      <Text style={styles.audioPillText}>Nghe</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      hitSlop={HitSlop.sm}
                      style={styles.audioSlowPillBtn}
                      onPress={() =>
                        speakChineseAtRate(
                          block.chineseToSpeak,
                          SENTENCE_SPEECH_RATE
                        )
                      }
                      accessibilityRole="button"
                      accessibilityLabel="Nghe chậm 0.7 lần"
                    >
                      <TurtleIcon size={13} color="#0F766E" />
                      <Text style={styles.audioSlowPillText}>0.7×</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {!hideActions ? (
          <View style={styles.aiFooterBar}>
            {message.timeFormatted ? (
              <Text style={styles.timeMetaText}>{message.timeFormatted}</Text>
            ) : null}

            <View style={styles.aiFooterActions}>
              {allChinese ? (
                <TouchableOpacity
                  activeOpacity={0.78}
                  hitSlop={HitSlop.sm}
                  style={styles.footerChipBtn}
                  onPress={() => speakChinese(allChinese, false)}
                  accessibilityRole="button"
                  accessibilityLabel="Nghe toàn bộ tiếng Trung trong tin nhắn"
                >
                  <SpeakerIcon size={12} color="#15803D" />
                  <Text style={styles.footerChipText}>Nghe</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                activeOpacity={0.78}
                hitSlop={HitSlop.sm}
                style={[
                  styles.footerChipBtn,
                  copied && styles.footerChipBtnCopied,
                ]}
                onPress={() => void handleCopy()}
                accessibilityRole="button"
                accessibilityLabel={
                  copied ? 'Đã sao chép nội dung' : 'Sao chép câu trả lời'
                }
              >
                {copied ? (
                  <CheckMiniSvg color="#15803D" />
                ) : (
                  <CopyIconSvg color="#52655C" />
                )}
                <Text
                  style={[
                    styles.footerChipText,
                    copied && styles.footerChipTextCopied,
                  ]}
                >
                  {copied ? 'Đã chép' : 'Sao chép'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function ChatTypingBubble() {
  return (
    <View style={[styles.row, styles.rowAi]}>
      <Image source={BONG_AVATAR} style={styles.bongAvatar} />
      <View style={styles.typingBubble}>
        <ActivityIndicator size="small" color={Zen.primary} />
        <Text style={styles.typingText}>Bông đang suy nghĩ…</Text>
      </View>
    </View>
  );
}

const softShadow = Platform.select({
  ios: {
    shadowColor: '#0E3F2B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  android: { elevation: 1 },
  default: {},
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  rowUser: {
    justifyContent: 'flex-end',
  },
  rowAi: {
    justifyContent: 'flex-start',
    gap: 8,
  },
  bongAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#C6E7D3',
    backgroundColor: '#ECFDF5',
    marginTop: 2,
  },
  userCol: {
    maxWidth: '84%',
    alignItems: 'flex-end',
    gap: 4,
  },
  bubbleUser: {
    backgroundColor: Zen.primary,
    borderRadius: 20,
    borderBottomRightRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  bubbleTextUser: {
    ...ZenType.body,
    color: Zen.onPrimary,
    fontWeight: '600',
  },
  userMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
    paddingHorizontal: 2,
  },
  voiceBadgePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  voiceBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  timeMetaText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: '#7A8E84',
  },
  aiCol: {
    flex: 1,
    maxWidth: '87%',
    gap: 4,
  },
  bubbleAi: {
    backgroundColor: Zen.surface,
    borderRadius: 20,
    borderTopLeftRadius: 6,
    borderWidth: 1,
    borderColor: '#E2ECE6',
    paddingHorizontal: 13,
    paddingVertical: 11,
    ...softShadow,
  },
  aiBlocksStack: {
    gap: 9,
  },
  bubbleTextAi: {
    ...ZenType.body,
    color: Zen.ink,
    fontSize: 14.5,
    lineHeight: 21,
  },
  chineseCard: {
    backgroundColor: '#FFFBF2',
    borderWidth: 1,
    borderColor: '#F3E6C8',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  chineseCardMain: {
    gap: 2,
  },
  exampleHeadingLine: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '800',
    color: Zen.goldInk,
  },
  exampleHanziLine: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '800',
    color: '#0F2A1E',
  },
  examplePinyinLine: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: '#0A694D',
  },
  exampleMixedLine: {
    fontSize: 14.5,
    lineHeight: 21,
    fontWeight: '700',
    color: Zen.ink,
  },
  exampleMeaningLine: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: '#52655C',
  },
  chineseCardControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 2,
    borderTopWidth: 1,
    borderTopColor: '#F5EBD4',
  },
  audioPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#C6E7D3',
  },
  audioPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: Zen.primary,
  },
  audioSlowPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#B8EAE3',
  },
  audioSlowPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
  },
  scoreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  scoreCardGood: {
    backgroundColor: '#ECFDF5',
    borderColor: '#BBF7D0',
  },
  scoreCardMid: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  scoreCardLow: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  scoreBadgeCircle: {
    minWidth: 50,
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreBadgeGood: {
    backgroundColor: '#DCFCE7',
  },
  scoreBadgeMid: {
    backgroundColor: '#FEF3C7',
  },
  scoreBadgeLow: {
    backgroundColor: '#FEE2E2',
  },
  scoreBadgeNum: {
    fontSize: 16,
    lineHeight: 19,
    fontWeight: '900',
  },
  scoreBadgeUnit: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    color: '#52655C',
  },
  scoreTextGood: {
    color: '#15803D',
  },
  scoreTextMid: {
    color: '#B45309',
  },
  scoreTextLow: {
    color: '#B91C1C',
  },
  scoreTextCol: {
    flex: 1,
    gap: 2,
  },
  scoreLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  scoreTitleText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
  },
  scoreCommentText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
    color: '#1E293B',
  },
  aiFooterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    gap: 8,
  },
  aiFooterActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#F3F7F5',
    borderWidth: 1,
    borderColor: '#E1EAE5',
  },
  footerChipBtnCopied: {
    backgroundColor: '#ECFDF5',
    borderColor: '#BBF7D0',
  },
  footerChipText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: '#52655C',
  },
  footerChipTextCopied: {
    color: '#15803D',
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: Zen.surface,
    borderRadius: 18,
    borderTopLeftRadius: 6,
    borderWidth: 1,
    borderColor: '#E2ECE6',
    paddingHorizontal: 13,
    paddingVertical: 10,
    ...softShadow,
  },
  typingText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Zen.inkMuted,
  },
});

import React from 'react';
import {
  ActivityIndicator,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  getAdaptiveHanziSize,
  getHanziLineHeight,
  HitSlop,
  Zen,
} from '../../theme';
import { VocabWord } from '../../types';
import { speakChinese } from '../../utils/speech';
import {
  PlayIcon,
  SpeakerIcon,
  TurtleIcon,
  WaveformStrip,
} from '../../components/Icons';
import { WordThumbAvatar } from '../vocab/VocabVisualCard';
import { speakingStyles as styles } from './speakingStyles';

export interface SpeakingPromptSectionProps {
  level?: number;
  currentWord: VocabWord;
  sentenceMode: boolean;
  targetHanzi: string;
  targetPinyin: string;
  targetMeaning: string;
  hasResult: boolean;
  isCurrentlyRecording: boolean;
  startingMic: boolean;
  assessing: boolean;
  durationMillis: number;
  recordedUri: string | null;
  errorText: string;
  canRetryEvaluate?: boolean;
  onRetryEvaluate?: () => void;
  onPlayUserAudio: () => void;
}

export function SpeakingPromptSection({
  level = 1,
  currentWord,
  sentenceMode,
  targetHanzi,
  targetPinyin,
  targetMeaning,
  hasResult,
  isCurrentlyRecording,
  startingMic,
  assessing,
  durationMillis,
  recordedUri,
  errorText,
  canRetryEvaluate = false,
  onRetryEvaluate,
  onPlayUserAudio,
}: SpeakingPromptSectionProps) {
  const { width: screenWidth } = useWindowDimensions();
  const isNarrow = screenWidth < 375;

  const charCount = Array.from((targetHanzi || '').replace(/\s+/g, '')).length;
  const baseHanziSize = getAdaptiveHanziSize(targetHanzi, screenWidth, 'card');
  const wordHanziSize =
    charCount >= 4
      ? Math.min(baseHanziSize, isNarrow ? 28 : 32)
      : charCount === 3
        ? Math.min(baseHanziSize, isNarrow ? 34 : 38)
        : Math.min(baseHanziSize, isNarrow ? 40 : 44);
  const wordHanziLineHeight = getHanziLineHeight(wordHanziSize);

  const audioDisabled = isCurrentlyRecording || startingMic;

  return (
    <>
      {/* Minimalist Zen Jade Prompt Card (Mockup 03A) */}
      <View style={[styles.promptCard, isNarrow && styles.promptCardNarrow]}>
        <View
          style={[
            styles.promptRow,
            sentenceMode && styles.promptRowSentence,
          ]}
        >
          {!sentenceMode ? (
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={audioDisabled}
              onPress={() => speakChinese(targetHanzi, false)}
              accessibilityRole="button"
              accessibilityLabel={`Nghe từ ${targetHanzi}`}
            >
              <WordThumbAvatar
                word={currentWord}
                level={level}
                size={isNarrow ? 58 : 66}
              />
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            activeOpacity={0.82}
            disabled={audioDisabled}
            style={styles.promptTextCol}
            onPress={() => speakChinese(targetHanzi, false)}
            accessibilityRole="button"
            accessibilityLabel={`${targetHanzi}, ${targetPinyin}, ${targetMeaning}. Chạm để nghe mẫu`}
          >
            <Text
              style={
                sentenceMode
                  ? styles.hanziSentenceText
                  : [
                      styles.hanziWordText,
                      {
                        fontSize: wordHanziSize,
                        lineHeight: wordHanziLineHeight,
                      },
                    ]
              }
            >
              {targetHanzi}
            </Text>

            {targetPinyin ? (
              <Text style={styles.pinyinText}>{targetPinyin}</Text>
            ) : null}

            {targetMeaning ? (
              <Text
                style={styles.meaningText}
                numberOfLines={sentenceMode ? 3 : 2}
              >
                {targetMeaning}
              </Text>
            ) : null}
          </TouchableOpacity>

          {/* 2 Circular Sample Audio Buttons: [🔊] 1.0x and [🐢] 0.7x */}
          <View style={styles.audioBtnsRow}>
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={audioDisabled}
              hitSlop={HitSlop.md}
              style={[
                styles.audioCirclePrimary,
                audioDisabled && styles.disabledOpt,
              ]}
              onPress={() => speakChinese(targetHanzi, false)}
              accessibilityRole="button"
              accessibilityLabel="Nghe âm mẫu tốc độ chuẩn"
            >
              <SpeakerIcon size={18} color={Zen.primary} />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              disabled={audioDisabled}
              hitSlop={HitSlop.md}
              style={[
                styles.audioCircleSlow,
                audioDisabled && styles.disabledOpt,
              ]}
              onPress={() => speakChinese(targetHanzi, true)}
              accessibilityRole="button"
              accessibilityLabel="Nghe âm mẫu chậm 0.7 lần"
            >
              <TurtleIcon size={19} color={Zen.primary} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Gentle Red Waveform Strip directly below Prompt Card while recording */}
      {isCurrentlyRecording ? (
        <View style={styles.recordingWaveStrip}>
          <View style={styles.redPulseDot} />
          <WaveformStrip active color="#DC2626" width={88} height={20} />
          <Text style={styles.recordingWaveText}>
            Đang thu {Math.max(0.1, durationMillis / 1000).toFixed(1)}s · Chạm
            mic để dừng
          </Text>
        </View>
      ) : assessing ? (
        <View style={styles.assessingStrip}>
          <ActivityIndicator size="small" color={Zen.primary} />
          <Text style={styles.assessingText}>
            AI đang chấm thanh điệu & âm tiết…
          </Text>
        </View>
      ) : null}

      {/* Error / Offline Notice + 1-Tap Retry Scoring without re-recording */}
      {errorText && !isCurrentlyRecording && !assessing ? (
        <View
          style={[
            styles.noticeBox,
            canRetryEvaluate && styles.noticeBoxError,
          ]}
          accessibilityRole="alert"
        >
          <Text
            style={[
              styles.noticeText,
              canRetryEvaluate && styles.noticeTextError,
            ]}
          >
            {errorText}
          </Text>

          {(canRetryEvaluate && recordedUri && onRetryEvaluate) ||
          recordedUri ? (
            <View style={styles.retryActionsRow}>
              {canRetryEvaluate && recordedUri && onRetryEvaluate ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.retryEvalBtn}
                  onPress={onRetryEvaluate}
                  accessibilityRole="button"
                  accessibilityLabel="Chấm thử lại bản thu vừa đọc"
                >
                  <Text style={styles.retryEvalBtnText}>↻ Chấm thử lại</Text>
                </TouchableOpacity>
              ) : null}

              {recordedUri ? (
                <TouchableOpacity
                  activeOpacity={0.82}
                  style={styles.retryListenBtn}
                  onPress={onPlayUserAudio}
                  accessibilityRole="button"
                  accessibilityLabel="Nghe giọng bạn"
                >
                  <PlayIcon size={13} color={Zen.primary} />
                  <Text style={styles.retryListenBtnText}>Nghe giọng bạn</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Minimal Idle Hint before first recording */}
      {!hasResult && !isCurrentlyRecording && !assessing && !errorText ? (
        <View style={styles.idleHintWrap}>
          {recordedUri ? (
            <TouchableOpacity
              activeOpacity={0.82}
              style={styles.offlineReplayBtn}
              onPress={onPlayUserAudio}
              accessibilityRole="button"
            >
              <PlayIcon size={13} color={Zen.primary} />
              <Text style={styles.offlineReplayText}>Nghe giọng bạn</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.idleHintText}>
              Nghe âm mẫu rồi chạm nút Micro bên dưới để đọc
            </Text>
          )}
        </View>
      ) : null}
    </>
  );
}

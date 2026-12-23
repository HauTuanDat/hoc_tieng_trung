import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { HitSlop, Zen } from '../../theme';
import { PronunciationResult, VocabWord } from '../../types';
import { speakChinese } from '../../utils/speech';
import {
  MicIcon,
  PlayIcon,
  SpeakerIcon,
  StopIcon,
  TurtleIcon,
} from '../../components/Icons';
import { WordThumbAvatar } from '../vocab/VocabVisualCard';

export type SpeakingTier = 'excellent' | 'good' | 'improve' | 'unscored';

export interface SpeakingScoreStyleMeta {
  hasValidScore: boolean;
  isSignalWarning: boolean;
  score10: number | null;
  score10Text: string;
  tier: SpeakingTier;
  label: string;
  coachingHeadline: string;
  bannerBg: string;
  bannerBorder: string;
  dividerColor: string;
  scoreColor: string;
  pillBg: string;
  pillTextColor: string;
}

const SIGNAL_WARNING_STATUSES = new Set([
  'no_speech',
  'too_short',
  'too_quiet',
  'too_long',
  'low_frequency_noise',
  'noise_only',
  'clipped',
  'timeout',
  'not_installed',
  'engine_unavailable',
  'ipa_uncertain',
]);

/**
 * Classifies a 0-100 pronunciation result onto the 0-10 /10 scale,
 * separating unmeasurable audio/signal issues from actual pronunciation grades:
 *  - Unscored / Mic issue: Amber/Blue guidance banner (never false Red 0/10!)
 *  - >= 8.5: Green ("Rất tốt")
 *  - 6.0 - 8.4: Yellow/Amber ("Khá")
 *  - < 6.0: Red ("Cần cải thiện")
 */
export function classifySpeakingScore(
  result: PronunciationResult
): SpeakingScoreStyleMeta {
  const direct = result.totalScore ?? result.estimatedScore ?? null;
  let raw100: number | null =
    direct !== null && direct !== undefined ? Number(direct) : null;

  if (
    raw100 === null &&
    result.scoreLower !== null &&
    result.scoreLower !== undefined &&
    result.scoreUpper !== null &&
    result.scoreUpper !== undefined
  ) {
    raw100 = (Number(result.scoreLower) + Number(result.scoreUpper)) / 2;
  }

  const statusKey = (result.status || '').toLowerCase();
  const isSignalWarning =
    raw100 === null || SIGNAL_WARNING_STATUSES.has(statusKey);

  if (raw100 === null || isSignalWarning || Number.isNaN(raw100)) {
    const isServerBusy =
      statusKey === 'not_installed' ||
      statusKey === 'engine_unavailable' ||
      statusKey === 'timeout';
    const defaultMsg =
      result.message ||
      (isServerBusy
        ? 'Bộ chấm phát âm AI đang khởi động, bạn thử bấm thu lại sau vài giây nhé.'
        : 'Chưa thu rõ tiếng nói. Hãy giữ điện thoại cách miệng 15–20 cm ở nơi yên tĩnh rồi đọc lại nhé.');

    return {
      hasValidScore: false,
      isSignalWarning: true,
      score10: null,
      score10Text: '—',
      tier: 'unscored',
      label: isServerBusy ? 'Đang khởi động AI' : 'Chưa rõ tín hiệu',
      coachingHeadline: defaultMsg,
      bannerBg: isServerBusy ? '#EFF6FF' : '#FFFBEB',
      bannerBorder: isServerBusy ? '#BFDBFE' : '#FDE68A',
      dividerColor: isServerBusy ? '#BFDBFE' : '#FCD34D',
      scoreColor: isServerBusy ? '#1D4ED8' : '#D97706',
      pillBg: isServerBusy ? '#DBEAFE' : '#FEF3C7',
      pillTextColor: isServerBusy ? '#1E40AF' : '#B45309',
    };
  }

  const score10 = Math.max(0, Math.min(10, Math.round(raw100) / 10));
  const score10Text = (result.isEstimated || result.totalScore == null ? '≈' : '') + score10.toFixed(1);
  const firstIssue = (result.syllables || []).find(
    (s) => s.outcome !== 'match'
  );
  const coachingHeadline =
    (result.isEstimated || result.totalScore == null ? 'Điểm ước tính. ' : '') + (firstIssue?.coachNote ||
    result.message ||
    (score10 >= 8.5
      ? 'Phát âm rất chuẩn và rõ thanh điệu!'
      : score10 >= 6.0
        ? 'Âm tiết khá rõ, chạm chi tiết bên dưới để chỉnh thanh điệu chuẩn hơn.'
        : 'Hãy bấm loa nghe mẫu chậm rồi đọc rõ từng âm tiết nhé.'));

  if (score10 >= 8.5) {
    return {
      hasValidScore: true,
      isSignalWarning: false,
      score10,
      score10Text,
      tier: 'excellent',
      label: 'Rất tốt',
      coachingHeadline,
      bannerBg: '#ECF9F0',
      bannerBorder: '#D2F0DC',
      dividerColor: '#CBEAD5',
      scoreColor: '#16A34A',
      pillBg: '#DCFCE7',
      pillTextColor: '#15803D',
    };
  }
  if (score10 >= 6.0) {
    return {
      hasValidScore: true,
      isSignalWarning: false,
      score10,
      score10Text,
      tier: 'good',
      label: 'Khá',
      coachingHeadline,
      bannerBg: '#FEF7E6',
      bannerBorder: '#FCE7B2',
      dividerColor: '#F3DFAC',
      scoreColor: '#E59500',
      pillBg: '#FEF0C7',
      pillTextColor: '#B45309',
    };
  }
  return {
    hasValidScore: true,
    isSignalWarning: false,
    score10,
    score10Text,
    tier: 'improve',
    label: 'Cần cải thiện',
    coachingHeadline,
    bannerBg: '#FEF0EE',
    bannerBorder: '#FAD4CE',
    dividerColor: '#F4C7C0',
    scoreColor: '#E53935',
    pillBg: '#FEE2E2',
    pillTextColor: '#B91C1C',
  };
}

function TierStatusIcon({ tier }: { tier: SpeakingTier }) {
  if (tier === 'excellent') {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={10} fill="#16A34A" />
        <Path
          d="M7.5 12.2L10.6 15.2L16.8 9"
          stroke="#FFFFFF"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  if (tier === 'good') {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 2.8L14.8 8.6L21.2 9.5L16.6 14L17.7 20.4L12 17.3L6.3 20.4L7.4 14L2.8 9.5L9.2 8.6L12 2.8Z"
          fill="#F59E0B"
          stroke="#D97706"
          strokeWidth={1.1}
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  if (tier === 'unscored') {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={10} fill="#F59E0B" />
        <Path
          d="M12 7.2V12.8"
          stroke="#FFFFFF"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <Circle cx={12} cy={16.5} r={1.35} fill="#FFFFFF" />
      </Svg>
    );
  }
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={10} fill="#E53935" />
      <Path
        d="M12 7.2V12.8"
        stroke="#FFFFFF"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <Circle cx={12} cy={16.5} r={1.35} fill="#FFFFFF" />
    </Svg>
  );
}

function RetryLoopIcon({ color = '#111827' }: { color?: string }) {
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3.5 12A8.5 8.5 0 1 0 6.2 5.8L3.5 8.2"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M3.5 4V8.5H8"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export interface SpeakingStudioStageProps {
  level?: number;
  currentWord: VocabWord;
  sentenceMode?: boolean;
  targetHanzi: string;
  targetPinyin: string;
  targetMeaning: string;
  isRecording: boolean;
  startingMic?: boolean;
  assessing: boolean;
  durationMillis?: number;
  /** Live dBFS audio level (-160..0) from expo-audio when recording on iOS/Android. */
  meteringDb?: number;
  autoStopEnabled?: boolean;
  onToggleAutoStop?: () => void;
  recordedUri: string | null;
  result: PronunciationResult | null;
  errorText?: string;
  canRetryEvaluate?: boolean;
  leftActionLabel?: string;
  leftActionDisabled?: boolean;
  rightActionLabel?: string;
  rightActionDisabled?: boolean;
  onToggleRecord: () => void;
  onPlayUserAudio: () => void;
  onRetryEvaluate?: () => void;
  onPressLeftAction: () => void;
  onPressRightAction: () => void;
  renderDetailExtras?: () => React.ReactNode;
}

/**
 * Clean 3-state (/10 scale) Pronunciation Studio shared by SpeakingScreen & Guided Lesson Speaking.
 */
export function SpeakingStudioStage({
  level = 1,
  currentWord,
  sentenceMode = false,
  targetHanzi,
  targetPinyin,
  targetMeaning,
  isRecording,
  startingMic = false,
  assessing,
  durationMillis = 0,
  meteringDb,
  autoStopEnabled,
  onToggleAutoStop,
  recordedUri,
  result,
  errorText,
  canRetryEvaluate = false,
  leftActionLabel = 'Thử lại',
  leftActionDisabled = false,
  rightActionLabel = 'Từ tiếp theo →',
  rightActionDisabled = false,
  onToggleRecord,
  onPlayUserAudio,
  onRetryEvaluate,
  onPressLeftAction,
  onPressRightAction,
  renderDetailExtras,
}: SpeakingStudioStageProps) {
  const { width: screenWidth } = useWindowDimensions();
  const isNarrow = screenWidth < 375;
  const [expanded, setExpanded] = useState<{ result: typeof result; target: string } | null>(null);
  const showDetails = expanded !== null && expanded.result === result && expanded.target === targetHanzi;

  const audioDisabled = isRecording || startingMic;
  const micBusy = assessing || startingMic;
  const cleanChars = Array.from((targetHanzi || '').replace(/\s+/g, '')).length;
  const hanziSize = sentenceMode || cleanChars >= 7
    ? isNarrow ? 24 : 27
    : cleanChars >= 4
      ? isNarrow ? 30 : 34
      : isNarrow ? 38 : 42;

  const scoreMeta = result ? classifySpeakingScore(result) : null;
  const hasSyllables = Boolean(result?.syllables && result.syllables.length > 0);

  // Normalize dBFS (-60..0) into 0..1 level for live 7-bar voice meter
  const hasLiveMeter =
    isRecording && typeof meteringDb === 'number' && Number.isFinite(meteringDb);
  const meterNorm = hasLiveMeter
    ? Math.max(0.08, Math.min(1, ((meteringDb as number) + 58) / 52))
    : isRecording
      ? 0.35 + 0.25 * Math.abs(Math.sin(durationMillis / 180))
      : 0;
  const meterLevelHint = !isRecording
    ? ''
    : hasLiveMeter && (meteringDb as number) < -48 && durationMillis > 500
      ? 'Giọng hơi nhỏ · Đưa mic gần miệng 15–20 cm'
      : hasLiveMeter && (meteringDb as number) > -3
        ? 'Âm lượng hơi sát mic · Đưa xa một chút để tránh rè'
        : 'Đang thu rõ giọng đọc…';

  const micPromptLabel = isRecording
    ? `Đang thu ${Math.max(0.1, durationMillis / 1000).toFixed(1)}s · Nhấn để dừng`
    : assessing
      ? 'AI đang phân tích thanh mẫu & thanh điệu…'
      : startingMic
        ? 'Đang bật micro…'
        : 'Nhấn để nói';

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isNarrow && styles.scrollContentNarrow,
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Centered Flashcard-Style Word Prompt Card */}
        <View style={[styles.wordCard, isNarrow && styles.wordCardNarrow]}>
          {!sentenceMode ? (
            <TouchableOpacity
              activeOpacity={0.86}
              disabled={audioDisabled}
              onPress={() => speakChinese(targetHanzi, false)}
              style={[
                styles.artCircleWrap,
                isNarrow && styles.artCircleWrapNarrow,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Nghe phát âm ${targetHanzi}`}
            >
              <WordThumbAvatar
                word={currentWord}
                level={level}
                size={isNarrow ? 106 : 122}
              />
            </TouchableOpacity>
          ) : null}

          <View style={styles.hanziSpeakerRow}>
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={audioDisabled}
              onPress={() => speakChinese(targetHanzi, false)}
              style={styles.hanziTapWrap}
              accessibilityRole="button"
              accessibilityLabel={targetHanzi}
            >
              <Text
                style={[
                  styles.hanziText,
                  {
                    fontSize: hanziSize,
                    lineHeight: Math.round(hanziSize * 1.24),
                  },
                ]}
              >
                {targetHanzi}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.82}
              disabled={audioDisabled}
              hitSlop={HitSlop.sm}
              style={[styles.speakerCircle, audioDisabled && styles.disabled]}
              onPress={() => speakChinese(targetHanzi, false)}
              accessibilityRole="button"
              accessibilityLabel="Nghe âm mẫu chuẩn"
            >
              <SpeakerIcon size={19} color="#16A34A" />
            </TouchableOpacity>

            {sentenceMode ? (
              <TouchableOpacity
                activeOpacity={0.82}
                disabled={audioDisabled}
                hitSlop={HitSlop.sm}
                style={[styles.slowCircle, audioDisabled && styles.disabled]}
                onPress={() => speakChinese(targetHanzi, true)}
                accessibilityRole="button"
                accessibilityLabel="Nghe chậm 0.7 lần"
              >
                <TurtleIcon size={18} color="#16A34A" />
              </TouchableOpacity>
            ) : null}
          </View>

          {targetPinyin ? (
            <Text style={styles.pinyinText}>{targetPinyin}</Text>
          ) : null}

          {targetMeaning ? (
            <View style={styles.meaningPill}>
              <Text style={styles.meaningPillText} numberOfLines={2}>
                {targetMeaning}
              </Text>
            </View>
          ) : null}
        </View>

        {/* 2. Prominent Centered Green Microphone Button + Halo */}
        <View style={styles.micSection}>
          <View
            style={[
              styles.micOuterHalo,
              isRecording && styles.micOuterHaloRecording,
            ]}
          >
            <View
              style={[
                styles.micInnerHalo,
                isRecording && styles.micInnerHaloRecording,
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.86}
                disabled={micBusy}
                onPress={onToggleRecord}
                style={[
                  styles.micBtnCore,
                  isRecording && styles.micBtnCoreRecording,
                ]}
                accessibilityRole="button"
                accessibilityLabel={micPromptLabel}
              >
                <View style={styles.micIconCenter}>
                  {micBusy ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : isRecording ? (
                    <StopIcon size={24} color="#FFFFFF" />
                  ) : (
                    <MicIcon size={32} color="#FFFFFF" strokeWidth={2.2} />
                  )}
                </View>
              </TouchableOpacity>
            </View>
          </View>

          <Text
            style={[
              styles.micHintText,
              isRecording && { color: '#DC2626', fontWeight: '700' },
            ]}
          >
            {micPromptLabel}
          </Text>

          {/* Live 7-Bar Audio Waveform Meter while recording */}
          {isRecording ? (
            <View style={styles.waveformWrap}>
              <View style={styles.waveformBarsRow}>
                {[0.45, 0.72, 0.92, 1.0, 0.88, 0.68, 0.42].map((weight, i) => {
                  const wobble =
                    0.82 + 0.18 * Math.sin(durationMillis / 130 + i * 1.1);
                  const barH = Math.round(
                    Math.max(5, Math.min(28, 28 * meterNorm * weight * wobble))
                  );
                  return (
                    <View
                      key={i}
                      style={[
                        styles.waveformBar,
                        {
                          height: barH,
                          backgroundColor:
                            hasLiveMeter && (meteringDb as number) < -48
                              ? '#F59E0B'
                              : '#16A34A',
                        },
                      ]}
                    />
                  );
                })}
              </View>
              {meterLevelHint ? (
                <Text style={styles.waveformHintText}>{meterLevelHint}</Text>
              ) : null}
            </View>
          ) : onToggleAutoStop ? (
            <TouchableOpacity
              activeOpacity={0.8}
              hitSlop={HitSlop.sm}
              style={[
                styles.autoStopToggleChip,
                autoStopEnabled && styles.autoStopToggleChipOn,
              ]}
              onPress={onToggleAutoStop}
              accessibilityRole="switch"
              accessibilityState={{ checked: Boolean(autoStopEnabled) }}
            >
              <Text
                style={[
                  styles.autoStopToggleText,
                  autoStopEnabled && styles.autoStopToggleTextOn,
                ]}
              >
                {autoStopEnabled
                  ? '⚡ Tự ngắt khi đọc xong: Bật'
                  : '⚡ Tự ngắt khi đọc xong: Tắt'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* 3. Result Area: Distinct Unscored Mic-Guidance Card vs 3-Tier /10 Score Banner */}
        {scoreMeta && !isRecording && !assessing ? (
          <View style={styles.resultSectionWrap}>
            {!scoreMeta.hasValidScore ? (
              <View
                style={[
                  styles.unscoredGuideCard,
                  {
                    backgroundColor: scoreMeta.bannerBg,
                    borderColor: scoreMeta.bannerBorder,
                  },
                ]}
              >
                <View style={styles.unscoredTopRow}>
                  <View
                    style={[
                      styles.tierBadgePill,
                      { backgroundColor: scoreMeta.pillBg },
                    ]}
                  >
                    <TierStatusIcon tier={scoreMeta.tier} />
                    <Text
                      style={[
                        styles.tierBadgeLabel,
                        { color: scoreMeta.pillTextColor },
                      ]}
                    >
                      {scoreMeta.label}
                    </Text>
                  </View>
                </View>
                <Text style={styles.unscoredBodyText}>
                  {scoreMeta.coachingHeadline}
                </Text>
              </View>
            ) : (
              <>
                <View
                  style={[
                    styles.scoreBanner,
                    {
                      backgroundColor: scoreMeta.bannerBg,
                      borderColor: scoreMeta.bannerBorder,
                    },
                  ]}
                >
                  <View style={styles.scoreLeftCol}>
                    <Text
                      style={[
                        styles.scoreBigNum,
                        { color: scoreMeta.scoreColor },
                      ]}
                    >
                      {scoreMeta.score10Text}
                    </Text>
                    <Text style={styles.scoreOutOfTen}> / 10</Text>
                  </View>

                  <View
                    style={[
                      styles.scoreVerticalDivider,
                      { backgroundColor: scoreMeta.dividerColor },
                    ]}
                  />

                  <View style={styles.scoreRightCol}>
                    <View
                      style={[
                        styles.tierBadgePill,
                        { backgroundColor: scoreMeta.pillBg },
                      ]}
                    >
                      <TierStatusIcon tier={scoreMeta.tier} />
                      <Text
                        style={[
                          styles.tierBadgeLabel,
                          { color: scoreMeta.pillTextColor },
                        ]}
                        numberOfLines={1}
                      >
                        {scoreMeta.label}
                      </Text>
                    </View>
                  </View>
                </View>

                {scoreMeta.coachingHeadline ? (
                  <Text style={styles.inlineCoachHeadline}>
                    {scoreMeta.coachingHeadline}
                  </Text>
                ) : null}
              </>
            )}

            {/* Compact secondary actions: listen back + syllable details */}
            {(recordedUri || hasSyllables || Boolean(result?.message)) ? (
              <View style={styles.subLinksRow}>
                {recordedUri ? (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.subLinkChip}
                    onPress={onPlayUserAudio}
                    accessibilityRole="button"
                  >
                    <PlayIcon size={13} color={Zen.primary} />
                    <Text style={styles.subLinkText}>Nghe giọng bạn</Text>
                  </TouchableOpacity>
                ) : null}

                {(scoreMeta.hasValidScore && (hasSyllables || renderDetailExtras)) ? (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.subLinkChip}
                    onPress={() => setExpanded(showDetails ? null : { result, target: targetHanzi })}
                    accessibilityRole="button"
                  >
                    <Text style={styles.subLinkText}>
                      {showDetails ? 'Ẩn chi tiết ▴' : 'Chi tiết 5 tiêu chí ▾'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            {showDetails && renderDetailExtras ? (
              <View style={styles.detailsExpandWrap}>{renderDetailExtras()}</View>
            ) : null}
          </View>
        ) : null}

        {/* Error / Offline / Permission Banner */}
        {errorText && !isRecording && !assessing ? (
          <View style={styles.noticeCard}>
            <Text style={styles.noticeText}>{errorText}</Text>
            {(canRetryEvaluate && recordedUri && onRetryEvaluate) || recordedUri ? (
              <View style={styles.subLinksRow}>
                {canRetryEvaluate && recordedUri && onRetryEvaluate ? (
                  <TouchableOpacity
                    activeOpacity={0.84}
                    style={styles.subLinkChip}
                    onPress={onRetryEvaluate}
                  >
                    <Text style={styles.subLinkText}>↻ Chấm thử lại</Text>
                  </TouchableOpacity>
                ) : null}
                {recordedUri ? (
                  <TouchableOpacity
                    activeOpacity={0.84}
                    style={styles.subLinkChip}
                    onPress={onPlayUserAudio}
                  >
                    <PlayIcon size={13} color={Zen.primary} />
                    <Text style={styles.subLinkText}>Nghe giọng bạn</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      {/* 4. Bottom Twin Pill Buttons: [↻ Thử lại] & [Từ tiếp theo →] */}
      <View style={styles.bottomActionBar}>
        <TouchableOpacity
          activeOpacity={0.84}
          disabled={leftActionDisabled || isRecording || assessing}
          style={[
            styles.retryOutlineBtn,
            (leftActionDisabled || isRecording || assessing) && styles.disabled,
          ]}
          onPress={onPressLeftAction}
          accessibilityRole="button"
          accessibilityLabel={leftActionLabel}
        >
          <RetryLoopIcon color="#111827" />
          <Text style={styles.retryOutlineText} numberOfLines={1}>
            {leftActionLabel}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.88}
          disabled={rightActionDisabled || isRecording || assessing}
          style={[
            styles.nextGreenBtn,
            (rightActionDisabled || isRecording || assessing) && styles.disabled,
          ]}
          onPress={onPressRightAction}
          accessibilityRole="button"
          accessibilityLabel={rightActionLabel}
        >
          <Text style={styles.nextGreenText} numberOfLines={1}>
            {rightActionLabel}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FBFA',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 18,
    gap: 16,
  },
  scrollContentNarrow: {
    paddingHorizontal: 12,
    gap: 12,
  },
  wordCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#ECF2EE',
    shadowColor: '#0E4534',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 2,
  },
  wordCardNarrow: {
    paddingVertical: 14,
    gap: 6,
  },
  artCircleWrap: {
    width: 126,
    height: 126,
    borderRadius: 63,
    backgroundColor: '#FFF8ED',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 2,
  },
  artCircleWrapNarrow: {
    width: 108,
    height: 108,
    borderRadius: 54,
  },
  hanziSpeakerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  hanziTapWrap: {
    alignItems: 'center',
  },
  hanziText: {
    fontWeight: '900',
    color: '#111827',
    textAlign: 'center',
  },
  speakerCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slowCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinyinText: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: '#4B5563',
    textAlign: 'center',
  },
  meaningPill: {
    marginTop: 2,
    minWidth: 120,
    paddingHorizontal: 22,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#EFF3F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  meaningPillText: {
    fontSize: 15.5,
    lineHeight: 21,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  micSection: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  micOuterHalo: {
    width: 106,
    height: 106,
    borderRadius: 53,
    backgroundColor: '#EFFAF2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micOuterHaloRecording: {
    backgroundColor: '#FEE2E2',
  },
  micInnerHalo: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#D1F4DC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micInnerHaloRecording: {
    backgroundColor: '#FECACA',
  },
  micBtnCore: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#16A34A',
    borderBottomWidth: 3,
    borderBottomColor: '#0E7B31',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 5,
  },
  micBtnCoreRecording: {
    backgroundColor: '#EF4444',
    borderBottomColor: '#B91C1C',
    shadowColor: '#DC2626',
  },
  micIconCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  micHintText: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
    color: '#4B5563',
    textAlign: 'center',
  },
  waveformWrap: {
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  waveformBarsRow: {
    height: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  waveformBar: {
    width: 5,
    borderRadius: 999,
  },
  waveformHintText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  autoStopToggleChip: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  autoStopToggleChipOn: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  autoStopToggleText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#64748B',
  },
  autoStopToggleTextOn: {
    color: '#15803D',
  },
  unscoredGuideCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
    alignItems: 'center',
  },
  unscoredTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unscoredBodyText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    color: '#334155',
    textAlign: 'center',
  },
  inlineCoachHeadline: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    color: '#374151',
    textAlign: 'center',
    paddingHorizontal: 6,
  },
  resultSectionWrap: {
    gap: 8,
  },
  scoreBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 12,
  },
  scoreLeftCol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  scoreBigNum: {
    fontSize: 32,
    lineHeight: 37,
    fontWeight: '900',
  },
  scoreOutOfTen: {
    fontSize: 15.5,
    lineHeight: 20,
    fontWeight: '700',
    color: '#4B5563',
  },
  scoreVerticalDivider: {
    width: 1,
    height: 34,
  },
  scoreRightCol: {
    flex: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
  },
  tierBadgeLabel: {
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '800',
  },
  subLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  subLinkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  subLinkText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
    color: Zen.primary,
  },
  detailsExpandWrap: {
    marginTop: 2,
  },
  noticeCard: {
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 8,
  },
  noticeText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    color: '#4B5563',
    textAlign: 'center',
  },
  bottomActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: '#F8FBFA',
    borderTopWidth: 1,
    borderTopColor: '#EDF2EE',
  },
  retryOutlineBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
  },
  retryOutlineText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: '#111827',
  },
  nextGreenBtn: {
    flex: 1.15,
    minHeight: 50,
    borderRadius: 999,
    backgroundColor: '#159B3E',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  nextGreenText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  disabled: {
    opacity: 0.45,
  },
});

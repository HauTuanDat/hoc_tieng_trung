import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { HitSlop, Zen } from '../../theme';
import {
  CriterionScore,
  PronunciationResult,
  SyllableFeedback,
} from '../../types';
import { speakChinese } from '../../utils/speech';
import { PlayIcon } from '../../components/Icons';
import { speakingStyles as styles } from './speakingStyles';

interface CriterionEntry {
  key: string;
  label: string;
  item?: CriterionScore | null;
}

export interface SpeakingAssessmentResultProps {
  result: PronunciationResult;
  recordedUri: string | null;
  selectedSylIdx: number | null;
  onSelectSyllable: (idx: number | null) => void;
  onPlayUserAudio: () => void;
  /** When true, hides duplicate top score ring & play button inside SpeakingStudioStage. */
  embedded?: boolean;
}

const RING_SIZE = 112;
const RING_STROKE = 8;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function buildSyllableCoachSentence(syl: SyllableFeedback): string {
  const base =
    syl.coachNote ||
    `${syl.hanzi || ''}${syl.pinyin ? ` «${syl.pinyin}»` : ''}: ${syl.feedback}`.trim();
  const detail =
    syl.practiceTip ||
    (syl.outcome === 'syllable_mismatch'
      ? syl.segmentFeedback
      : syl.toneDetail);
  if (detail && !base.includes(detail)) {
    return `${base} ${detail}`;
  }
  return base;
}

export function SpeakingAssessmentResult({
  result,
  recordedUri,
  selectedSylIdx,
  onSelectSyllable,
  onPlayUserAudio,
  embedded = false,
}: SpeakingAssessmentResultProps) {
  const [choice, setChoice] = useState<{ result: typeof result; embedded: boolean; open: boolean } | null>(null);
  const criteriaExpanded = choice?.result === result && choice.embedded === embedded ? choice.open : embedded;

  const syllables: SyllableFeedback[] = result.syllables || [];
  const scoreVal = result.totalScore ?? result.estimatedScore ?? null;
  const hasScore = scoreVal !== null && scoreVal !== undefined;
  const hasRangeOnly =
    !hasScore &&
    result.scoreLower !== null &&
    result.scoreLower !== undefined &&
    result.scoreUpper !== null &&
    result.scoreUpper !== undefined;

  const numericForRing = hasScore
    ? Math.max(0, Math.min(100, scoreVal))
    : hasRangeOnly
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(((result.scoreLower ?? 0) + (result.scoreUpper ?? 0)) / 2)
          )
        )
      : 0;

  const isGoodScore = hasScore && scoreVal >= 80;
  const isMidScore =
    (hasScore && scoreVal >= 60 && scoreVal < 80) ||
    (!hasScore && hasRangeOnly && numericForRing >= 60);

  const ringColor = isGoodScore
    ? Zen.primary
    : isMidScore
      ? '#D97706'
      : Zen.coral;
  const ringTrackColor = isGoodScore
    ? Zen.primarySoft
    : isMidScore
      ? '#FDECC8'
      : '#FADCD4';

  const gradeLabel = hasScore
    ? scoreVal >= 92
      ? 'Xuất sắc'
      : scoreVal >= 80
        ? 'Rất tốt'
        : scoreVal >= 60
          ? 'Khá tốt'
          : 'Luyện thêm'
    : hasRangeOnly
      ? 'Ước tính'
      : 'Thử lại';

  const strokeDashoffset =
    RING_CIRCUMFERENCE * (1 - Math.max(0.06, numericForRing / 100));

  const issueSyllables = syllables.filter((s) => s.outcome !== 'match');
  const selectedSyllable =
    selectedSylIdx !== null && syllables[selectedSylIdx]
      ? syllables[selectedSylIdx]
      : null;

  let coachSentence = '';
  if (selectedSyllable) {
    coachSentence = buildSyllableCoachSentence(selectedSyllable);
  } else if (issueSyllables.length > 0) {
    coachSentence = buildSyllableCoachSentence(issueSyllables[0]);
  } else if (
    result.message &&
    result.message !== 'Đã chấm điểm phát âm thành công.'
  ) {
    coachSentence = result.message;
  } else if (result.prosodyText || result.paceFeedback) {
    coachSentence = (result.prosodyText || result.paceFeedback) as string;
  } else if (hasScore) {
    coachSentence =
      scoreVal >= 80
        ? 'Phát âm rất chuẩn và rõ thanh điệu! Chạm từng âm tiết để xem nhận xét.'
        : scoreVal >= 60
          ? 'Khá tốt! Chạm vào từng âm tiết để nghe và điều chỉnh thanh điệu.'
          : 'Hãy nghe mẫu chậm 🐢 phía trên rồi đọc rõ từng âm tiết nhé.';
  } else {
    coachSentence =
      'Chưa đủ tín hiệu âm thanh rõ để tính điểm, bạn hãy thử đọc gần micro hơn nhé.';
  }

  const fiveCriteria: CriterionEntry[] = result.scores
    ? [
        { key: 'initials', label: 'Thanh mẫu', item: result.scores.initials },
        { key: 'finals', label: 'Vận mẫu', item: result.scores.finals },
        { key: 'tones', label: 'Thanh điệu', item: result.scores.tones },
        { key: 'syllables', label: 'Âm tiết', item: result.scores.syllables },
        {
          key: 'naturalness',
          label: 'Tự nhiên',
          item: result.scores.naturalness,
        },
      ]
    : [];

  const scoreDisplay = hasScore
    ? `${result.isEstimated ? '~' : ''}${scoreVal}`
    : hasRangeOnly
      ? `${result.scoreLower}–${result.scoreUpper}`
      : '—';

  return (
    <View style={styles.resultCard}>
      {/* Center Circular Score Ring (shown only in standalone mode, hidden when embedded under /10 banner) */}
      {!embedded ? (
        <View style={styles.ringSection}>
          <View style={styles.ringBox}>
            <Svg width={RING_SIZE} height={RING_SIZE}>
              <Circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                stroke={ringTrackColor}
                strokeWidth={RING_STROKE}
                fill="none"
              />
              {(hasScore || hasRangeOnly) && (
                <Circle
                  cx={RING_SIZE / 2}
                  cy={RING_SIZE / 2}
                  r={RING_RADIUS}
                  stroke={ringColor}
                  strokeWidth={RING_STROKE}
                  strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  fill="none"
                  rotation="-90"
                  origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
                />
              )}
            </Svg>

            <View style={styles.ringCenterOverlay}>
              <Text
                style={[
                  hasRangeOnly ? styles.ringScoreRangeText : styles.ringScoreText,
                  { color: ringColor },
                ]}
              >
                {scoreDisplay}
              </Text>
              <Text style={styles.ringGradeLabel}>{gradeLabel}</Text>
            </View>
          </View>
        </View>
      ) : null}

      {/* Color-Coded Syllable Chips (Tap syllable to hear & inspect its feedback) */}
      {syllables.length > 0 ? (
        <View style={styles.syllablesWrap}>
          {syllables.map((syl, idx) => {
            const ok = syl.outcome === 'match';
            const selected = selectedSylIdx === idx;
            const chipText = `${syl.hanzi || ''}${syl.pinyin ? ` ${syl.pinyin}` : ''}${ok ? ' ✓' : ''}`.trim();
            return (
              <TouchableOpacity
                key={`${syl.target}-${idx}`}
                activeOpacity={0.8}
                hitSlop={HitSlop.sm}
                style={[
                  styles.syllableChip,
                  ok ? styles.syllableOk : styles.syllableWarn,
                  selected &&
                    (ok
                      ? styles.syllableSelectedOk
                      : styles.syllableSelectedWarn),
                ]}
                onPress={() => {
                  onSelectSyllable(selected ? null : idx);
                  if (syl.hanzi) {
                    speakChinese(syl.hanzi, false);
                  }
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Âm tiết ${syl.hanzi || ''} ${syl.pinyin || ''}, ${ok ? 'đạt' : 'cần sửa'}`}
              >
                <Text
                  style={ok ? styles.syllableTextOk : styles.syllableTextWarn}
                >
                  {chipText}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}

      {/* Concise 1-Sentence Pronunciation Coaching Tip */}
      {coachSentence ? (
        <Text style={styles.coachSentence}>{coachSentence}</Text>
      ) : null}

      {/* Clean Action Row: standalone shows [▶ Nghe giọng bạn] + [5 tiêu chí]; embedded hides duplicate buttons */}
      {!embedded ? (
        <View style={styles.resultActionRow}>
          <TouchableOpacity
            activeOpacity={0.82}
            disabled={!recordedUri}
            hitSlop={HitSlop.sm}
            style={[styles.playUserBtn, !recordedUri && styles.disabledOpt]}
            onPress={onPlayUserAudio}
            accessibilityRole="button"
            accessibilityLabel="Nghe giọng bạn"
          >
            <PlayIcon size={13} color={Zen.ink} />
            <Text style={styles.playUserBtnText}>Nghe giọng bạn</Text>
          </TouchableOpacity>

          {fiveCriteria.length > 0 ? (
            <TouchableOpacity
              activeOpacity={0.75}
              hitSlop={HitSlop.md}
              style={styles.expandCriteriaBtn}
              onPress={() => setChoice({ result, embedded, open: !criteriaExpanded })}
              accessibilityRole="button"
              accessibilityState={{ expanded: criteriaExpanded }}
            >
              <Text style={styles.expandCriteriaText}>
                {criteriaExpanded
                  ? 'Thu gọn 5 tiêu chí ▴'
                  : 'Xem chi tiết 5 tiêu chí ▾'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {/* Progressive Disclosure: 5 Horizontal Criteria Bars (WCAG AA >= 12px) */}
      {criteriaExpanded && fiveCriteria.length > 0 ? (
        <View style={styles.criteriaExpandedBox}>
          {result.preferredTranscript || result.heardPinyin ? (
            <View style={styles.heardCaptionRow}>
              <Text style={styles.heardCaptionText}>
                AI nhận diện: {result.preferredTranscript || ''}
                {result.heardPinyin ? ` (${result.heardPinyin})` : ''}
              </Text>
            </View>
          ) : null}

          {fiveCriteria.map((c) => {
            const max = c.item?.maximum ?? 0;
            const targets = c.item?.targets ?? max;
            const rawScore = c.item?.score;
            const applicable =
              targets > 0 && max > 0 && rawScore !== null && rawScore !== undefined;
            const ratio = applicable
              ? Math.max(0, Math.min(1, (rawScore as number) / max))
              : 0;
            const barColor = !applicable
              ? Zen.borderStrong
              : ratio >= 0.78
                ? Zen.primary
                : ratio >= 0.55
                  ? '#D97706'
                  : Zen.coral;

            return (
              <View key={c.key} style={styles.criterionRow}>
                <View style={styles.criterionHeader}>
                  <Text style={styles.criterionLabel}>{c.label}</Text>
                  <Text style={styles.criterionValue}>
                    {applicable ? `${rawScore}/${max}` : '—'}
                  </Text>
                </View>
                <View style={styles.criterionTrack}>
                  <View
                    style={[
                      styles.criterionFill,
                      {
                        width: `${Math.round(ratio * 100)}%`,
                        backgroundColor: barColor,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

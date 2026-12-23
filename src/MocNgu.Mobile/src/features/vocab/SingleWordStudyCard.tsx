import React, { useState } from 'react';
import {
  GestureResponderHandlers,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  BackArrowIcon,
  MoreDotsIcon,
  SpeakerIcon,
  StarFilledIcon,
  TurtleIcon,
} from '../../components/Icons';
import { HitSlop } from '../../theme';
import { VocabWord } from '../../types';
import { speakChinese } from '../../utils/speech';
import { VocabVisualCard } from './VocabVisualCard';
import { peekWordVisual } from './vocabImageService';
import { useVocabularyPronunciation } from './useVocabularyPronunciation';

export interface SingleWordStudyHeaderProps {
  title: string;
  subtitle?: string;
  currentPos: number;
  totalWords: number;
  onBack: () => void;
  onOpenMore: () => void;
}

export function SingleWordStudyHeader({
  title,
  subtitle = 'Học từ vựng',
  currentPos,
  totalWords,
  onBack,
  onOpenMore,
}: SingleWordStudyHeaderProps) {
  const safeTotal = Math.max(1, totalWords);
  const clampedPos = Math.min(safeTotal, Math.max(1, currentPos));
  const progressPct = Math.round((clampedPos / safeTotal) * 100);

  return (
    <View style={styles.headerWrapper}>
      <View style={styles.headerTopRow}>
        <View style={styles.headerSideLeft}>
          <TouchableOpacity
            activeOpacity={0.78}
            hitSlop={HitSlop.md}
            style={styles.backIconBtn}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Đóng thẻ học về lộ trình"
          >
            <BackArrowIcon size={22} color="#091C36" />
          </TouchableOpacity>
        </View>

        <View style={styles.headerCenterCol}>
          <Text
            style={styles.headerTitle}
            numberOfLines={2}
            adjustsFontSizeToFit
          >
            {title}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>

        <View style={styles.headerSideRight}>
          <TouchableOpacity
            activeOpacity={0.8}
            hitSlop={HitSlop.sm}
            style={styles.circleActionBtn}
            onPress={onOpenMore}
            accessibilityRole="button"
            accessibilityLabel="Luyện sâu và danh sách từ trong bài"
          >
            <MoreDotsIcon size={16} color="#091C36" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.progressBarRow}>
        <Text style={styles.progressWordLabel}>
          Từ {clampedPos} / {safeTotal}
        </Text>

        <View
          style={styles.progressTrack}
          accessibilityRole="progressbar"
          accessibilityValue={{
            min: 0,
            max: 100,
            now: progressPct,
          }}
        >
          <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
        </View>

        <Text style={styles.progressPctLabel}>{progressPct}%</Text>
      </View>
    </View>
  );
}

export interface SingleWordStudyStageProps {
  isActive: boolean;
  word: VocabWord;
  level: number;
  lessonWords: VocabWord[];
  currentPos: number;
  totalWords: number;
  canGoPrev: boolean;
  nextLabel?: string;
  hiddenForRecall?: boolean;
  onRevealRecall?: () => void;
  onPrev: () => void;
  onNext: () => void;
  panHandlers?: GestureResponderHandlers;
  browseBanner?: React.ReactNode;
}

/**
 * Airy pure-white single-word vocabulary flashcard + collapsible example/tip drawer +
 * 3-part ergonomic bottom navigation bar (`← Từ trước` | `X / N` | `Từ tiếp theo →`).
 */
export function SingleWordStudyStage({
  isActive,
  word,
  level,
  lessonWords,
  currentPos,
  totalWords,
  canGoPrev,
  nextLabel = 'Từ tiếp theo',
  hiddenForRecall = false,
  onRevealRecall,
  onPrev,
  onNext,
  panHandlers,
  browseBanner,
}: SingleWordStudyStageProps) {
  const { width: screenWidth } = useWindowDimensions();
  const pronunciation = useVocabularyPronunciation({
    active: isActive && !hiddenForRecall,
    id: String(word.id),
    text: word.hanzi,
  });
  const pronounce = () => pronunciation.repeat(true);
  const safeTotal = Math.max(1, totalWords);
  const clampedPos = Math.min(safeTotal, Math.max(1, currentPos));
  const isCompactWidth = screenWidth < 375;

  const charCount = (word.hanzi || '').trim().length;
  const hanziFontSize = Math.min(
    isCompactWidth ? 52 : 62,
    Math.max(
      24,
      Math.floor((Math.min(screenWidth, 480) - 133) / Math.max(1, charCount))
    )
  );
  const hanziLineHeight = Math.round(hanziFontSize * 1.18);

  const rightButtonText =
    nextLabel.includes('✓') || nextLabel.includes('→')
      ? nextLabel
      : `${nextLabel} →`;

  return (
    <View style={styles.stageRoot}>
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={[
          styles.scrollContent,
          isCompactWidth && { paddingHorizontal: 14 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {browseBanner}

        {/* Central Pure-White Rounded Vocabulary Card */}
        <View style={styles.heroCard} {...(panHandlers || {})}>
          <VocabVisualCard
            key={word.id}
            word={word}
            level={level}
            lessonWords={lessonWords}
            hiddenForRecall={hiddenForRecall}
            onRevealRecall={onRevealRecall}
            onPronounce={pronounce}
            hideRadicalTip
            cleanFrame
          >
            <View style={styles.wordBlock}>
              <View style={styles.hanziSpeakerRow}>
                <TouchableOpacity
                  activeOpacity={0.76}
                  style={styles.hanziPressable}
                  onPress={pronounce}
                  accessibilityRole="button"
                  accessibilityLabel={`Phát âm chữ Hán ${word.hanzi}`}
                >
                  <Text
                    style={[
                      styles.hanziText,
                      {
                        fontSize: hanziFontSize,
                        lineHeight: hanziLineHeight,
                      },
                    ]}
                  >
                    {word.hanzi}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.82}
                  hitSlop={HitSlop.sm}
                  style={styles.pastelSpeakerBtn}
                  onPress={pronounce}
                  accessibilityRole="button"
                  accessibilityLabel="Phát âm tốc độ chuẩn 1.0x"
                >
                  <SpeakerIcon size={28} color="#079520" />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                activeOpacity={0.78}
                hitSlop={HitSlop.sm}
                onPress={pronounce}
              >
                <Text style={styles.pinyinText}>{word.pinyin}</Text>
              </TouchableOpacity>

              <View style={styles.meaningPill}>
                <Text
                  style={[
                    styles.meaningPillText,
                    word.meaning.length > 20 && {
                      fontSize: 17,
                      lineHeight: 22,
                    },
                  ]}
                >
                  {word.meaning.charAt(0).toLocaleUpperCase('vi') +
                    word.meaning.slice(1)}
                </Text>
              </View>
            </View>
          </VocabVisualCard>
        </View>
      </ScrollView>

      {/* Bottom 3-Part Navigation Bar: [← Từ trước]  5 / 20  [Từ tiếp theo →] */}
      <View
        style={[
          styles.bottomBar,
          isCompactWidth && { paddingHorizontal: 12, gap: 6 },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.84}
          disabled={!canGoPrev}
          style={[
            styles.prevPillBtn,
            isCompactWidth && { paddingHorizontal: 12 },
            !canGoPrev && styles.prevPillBtnDisabled,
          ]}
          onPress={onPrev}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canGoPrev }}
          accessibilityLabel="Quay lại từ trước"
        >
          <Text
            style={[
              styles.prevPillText,
              isCompactWidth && { fontSize: 13 },
              !canGoPrev && styles.prevPillTextDisabled,
            ]}
            numberOfLines={1}
          >
            ← Từ trước
          </Text>
        </TouchableOpacity>

        <Text style={styles.bottomCounterText} numberOfLines={1}>
          {clampedPos} / {safeTotal}
        </Text>

        <TouchableOpacity
          activeOpacity={0.88}
          style={[
            styles.nextPillBtn,
            isCompactWidth && { paddingHorizontal: 9 },
          ]}
          onPress={onNext}
          accessibilityRole="button"
          accessibilityLabel="Chuyển sang từ tiếp theo"
        >
          <Text
            style={[styles.nextPillText, isCompactWidth && { fontSize: 13 }]}
            numberOfLines={1}
          >
            {rightButtonText}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function WordTools({
  word,
  level,
  hiddenForRecall,
  onToggleLearned,
}: {
  word: VocabWord;
  level: number;
  hiddenForRecall: boolean;
  onToggleLearned: () => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const visual = peekWordVisual(word, level);
  const hasSecondaryDetails = Boolean(
    word.example || (!hiddenForRecall && visual.radicalMemoryTip)
  );
  return (
    <View style={{ marginBottom: 12 }}>
      <TouchableOpacity
        style={styles.secondaryPillBtn}
        onPress={onToggleLearned}
        accessibilityRole="button"
      >
        <StarFilledIcon active={word.learned} size={18} />
        <Text style={styles.secondaryPillText}>
          {word.learned ? 'Bỏ khỏi Sổ tay' : 'Lưu vào Sổ tay'}
        </Text>
      </TouchableOpacity>
      {/* Secondary Compact Row Below Main White Card */}
      <View style={styles.secondaryActionRow}>
        <TouchableOpacity
          activeOpacity={0.82}
          hitSlop={HitSlop.sm}
          style={styles.secondaryPillBtn}
          onPress={() => speakChinese(word.hanzi, true)}
          accessibilityRole="button"
          accessibilityLabel="Phát âm chậm 0.7x"
        >
          <TurtleIcon size={15} color="#079820" />
          <Text style={styles.secondaryPillText}>Nghe chậm 0,7×</Text>
        </TouchableOpacity>

        {hasSecondaryDetails ? (
          <TouchableOpacity
            activeOpacity={0.82}
            hitSlop={HitSlop.sm}
            style={[
              styles.secondaryPillBtn,
              detailsOpen && styles.secondaryPillBtnOpen,
            ]}
            onPress={() => setDetailsOpen((open) => !open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: detailsOpen }}
            accessibilityLabel={
              detailsOpen
                ? 'Ẩn câu ví dụ và mẹo nhớ'
                : 'Xem câu ví dụ và mẹo nhớ'
            }
          >
            <Text
              style={[
                styles.secondaryPillText,
                detailsOpen && styles.secondaryPillTextOpen,
              ]}
            >
              {detailsOpen ? 'Ẩn ví dụ & mẹo nhớ ▴' : '💡 Ví dụ & mẹo nhớ ▾'}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Collapsible Details Drawer (Example Sentence + Radical Memory Tip) */}
      {detailsOpen && hasSecondaryDetails ? (
        <View style={styles.detailsDrawer}>
          {word.example ? (
            <TouchableOpacity
              activeOpacity={0.84}
              style={styles.exampleCard}
              onPress={() => speakChinese(word.example!, false)}
              accessibilityRole="button"
              accessibilityLabel={`Nghe câu ví dụ: ${word.example}`}
            >
              <View style={styles.exampleIconCircle}>
                <SpeakerIcon size={17} color="#079820" />
              </View>

              <View style={styles.exampleBody}>
                <Text style={styles.exampleHanzi}>{word.example}</Text>
                {word.examplePinyin ? (
                  <Text style={styles.examplePinyin}>{word.examplePinyin}</Text>
                ) : null}
                {word.translation ? (
                  <Text style={styles.exampleMeaning}>{word.translation}</Text>
                ) : null}
              </View>
            </TouchableOpacity>
          ) : null}

          {!hiddenForRecall && visual.radicalMemoryTip ? (
            <View style={styles.radicalTipCard}>
              <Text style={styles.radicalTipText}>
                💡 {visual.radicalMemoryTip}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headerWrapper: {
    backgroundColor: '#F8FAFC',
  },
  headerTopRow: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
  },
  headerSideLeft: {
    width: 44,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  backIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerCenterCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 19,
    lineHeight: 22,
    fontWeight: '800',
    color: '#091C36',
  },
  headerSubtitle: {
    fontSize: 15,
    lineHeight: 17,
    fontWeight: '500',
    color: '#6B7280',
    marginTop: 1,
  },
  headerSideRight: {
    width: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  circleActionBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 17,
    gap: 12,
  },
  progressWordLabel: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '700',
    color: '#091C36',
  },
  progressTrack: {
    flex: 1,
    height: 11,
    borderRadius: 999,
    backgroundColor: '#E5E7EB',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#079820',
  },
  progressPctLabel: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '700',
    color: '#091C36',
    minWidth: 38,
    textAlign: 'right',
  },
  stageRoot: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  heroCard: {
    flexGrow: 1,
    justifyContent: 'center',
    maxHeight: 640,
    boxShadow: '0 6px 16px #15315710',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E9EDF4',
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  wordBlock: {
    alignItems: 'center',
    paddingTop: 12,
  },
  hanziSpeakerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    maxWidth: '100%',
  },
  hanziPressable: {
    flexShrink: 1,
  },
  hanziText: {
    fontWeight: '900',
    color: '#091C36',
    letterSpacing: 1,
    textAlign: 'center',
  },
  pastelSpeakerBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinyinText: {
    marginTop: 6,
    fontSize: 22,
    lineHeight: 30,
    fontWeight: '600',
    color: '#6B7280',
    textAlign: 'center',
  },
  meaningPill: {
    marginTop: 14,
    backgroundColor: '#D5F6D6',
    borderRadius: 999,
    paddingHorizontal: 21,
    paddingVertical: 11,
    minWidth: 165,
    maxWidth: '94%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  meaningPillText: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '700',
    color: '#091C36',
    textAlign: 'center',
  },
  secondaryActionRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  secondaryPillBtn: {
    minHeight: 38,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryPillBtnOpen: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  secondaryPillText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: '#1F2937',
  },
  secondaryPillTextOpen: {
    color: '#15803D',
  },
  detailsDrawer: {
    marginTop: 10,
    gap: 10,
  },
  exampleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  exampleIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  exampleBody: {
    flex: 1,
    gap: 3,
  },
  exampleHanzi: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: '#091C36',
  },
  examplePinyin: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    color: '#079820',
  },
  exampleMeaning: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    color: '#4B5563',
  },
  radicalTipCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DCFCE7',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  radicalTipText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
    color: '#14532D',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingTop: 18,
    paddingBottom: 18,
    backgroundColor: '#F8FAFC',
    gap: 8,
  },
  prevPillBtn: {
    flexShrink: 1,
    boxShadow: '0 3px 7px #253F6418',
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#091C36',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  prevPillBtnDisabled: {
    opacity: 0.42,
  },
  prevPillText: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '700',
    color: '#091C36',
  },
  prevPillTextDisabled: {
    color: '#6B7280',
  },
  bottomCounterText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: '#091C36',
    textAlign: 'center',
    minWidth: 45,
  },
  nextPillBtn: {
    flexShrink: 1,
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: '#079820',
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#079820',
    shadowOpacity: 0.24,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  nextPillText: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});

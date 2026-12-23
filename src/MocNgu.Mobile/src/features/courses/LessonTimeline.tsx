import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Zen, ZenRadius } from '../../theme';
import { LessonCatalogItem, VocabWord } from '../../types';
import { peekCachedLesson } from '../../services/api';
import { OFFLINE_VOCAB_BY_LEVEL } from '../../data/offlineVocab';
import { ChevronRightIcon } from '../../components/Icons';
import { LessonCoverThumb } from './lessonCoverArt';

/** Shared "Lộ trình" timeline row (Home dropdown + Khóa học screen). */

export const TIMELINE_CARD_HEIGHT = 108;
export const TIMELINE_CARD_GAP = 12;
export const TIMELINE_ITEM_HEIGHT = TIMELINE_CARD_HEIGHT + TIMELINE_CARD_GAP;
export const STAGE_HEADER_HEIGHT = 40;
const THUMB_SIZE = 60;

export function cleanLessonTitle(item: LessonCatalogItem): string {
  return item.title.replace(/^Bài\s+\d+\s*[:·-]?\s*/i, '').trim();
}

/** Representative word for an HSK lesson thumbnail (cache → offline list). */
export function pickHskCoverWord(level: number, item: LessonCatalogItem): VocabWord | null {
  const cached = peekCachedLesson(level, item.page);
  if (cached?.words?.length) return cached.words[0];
  const list = OFFLINE_VOCAB_BY_LEVEL[level] || [];
  if (!list.length) return null;
  const firstToken = cleanLessonTitle(item).split(/\s*·\s*/)[0];
  const byTitle = firstToken ? list.find((x) => x.hanzi === firstToken) : undefined;
  const fallback = list[(item.page - 1) * 15];
  const word = byTitle || fallback;
  return word ? { ...word, learned: false } : null;
}

export interface LessonTimelineRowProps {
  item: LessonCatalogItem;
  isFirst: boolean;
  isLast: boolean;
  isCurrent: boolean;
  /** Level / course id used for the thematic lesson cover painting. */
  thumbLevel: number;
  /** Render a 5-stage milestone banner directly above this lesson row. */
  showStageHeader?: boolean;
  stageProgressText?: string;
  dueReviewCount?: number;
  hasStageDialogue?: boolean;
  cover?: VocabWord | null;
  accent?: string;
  onPress: (page: number) => void;
}

export const LessonTimelineRow = memo(function LessonTimelineRow({
  item,
  isFirst,
  isLast,
  isCurrent,
  thumbLevel,
  showStageHeader = false,
  stageProgressText,
  dueReviewCount = 0,
  hasStageDialogue = false,
  accent = Zen.primary,
  onPress,
}: LessonTimelineRowProps) {
  const total = item.totalWords || 0;
  const learned = Math.min(total, item.learnedWords || 0);
  const done = total > 0 && learned >= total;
  const pct = total > 0 ? Math.round((learned / total) * 100) : 0;
  const title = cleanLessonTitle(item) || `Bài ${item.page}`;
  const action = isCurrent
    ? 'Tiếp tục học'
    : done
      ? 'Ôn lại'
      : learned > 0
        ? 'Học tiếp'
        : 'Bắt đầu học';

  return (
    <View>
      {showStageHeader && item.stageLabel ? (
        <View style={styles.stageHeaderRow}>
          <View style={styles.stagePill}>
            <Text style={styles.stagePillText} numberOfLines={1}>
              {item.stageLabel}
            </Text>
          </View>
          {stageProgressText ? (
            <Text style={styles.stageProgressText}>{stageProgressText}</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.itemRow}>
      <View style={styles.timelineCol}>
        <View
          style={[
            styles.timelineLine,
            isFirst && styles.timelineLineFirst,
            isLast && styles.timelineLineLast,
          ]}
        />
        <View
          style={[
            styles.stepDot,
            isCurrent && { backgroundColor: accent, borderColor: accent },
            !isCurrent && done && { backgroundColor: Zen.primarySoft, borderColor: Zen.primary },
          ]}
        >
          <Text
            style={[
              styles.stepText,
              isCurrent && styles.stepTextCurrent,
              !isCurrent && done && styles.stepTextDone,
            ]}
          >
            {!isCurrent && done ? '✓' : item.page}
          </Text>
        </View>
      </View>

      <TouchableOpacity
        activeOpacity={0.86}
        style={[styles.card, isCurrent && styles.cardCurrent, isCurrent && { borderColor: accent }]}
        onPress={() => onPress(item.page)}
        accessibilityRole="button"
        accessibilityLabel={`Bài ${item.page}: ${title}. Đã thuộc ${learned} trên ${total} từ. ${action}`}
      >
        <View style={styles.cardTextCol}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.cardMeta} numberOfLines={1}>
            {learned}/{total} từ đã thuộc
            {dueReviewCount > 0 ? ` · ⏰ Ôn ${dueReviewCount}` : ''}
          </Text>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                { width: `${learned > 0 ? Math.max(5, pct) : 0}%` },
              ]}
            />
          </View>
          <View style={styles.actionRow}>
            <Text style={styles.actionText} numberOfLines={1}>
              {action}
            </Text>
            <ChevronRightIcon size={14} color={Zen.primaryPressed} />
            {hasStageDialogue ? (
              <Text style={styles.stageDialogueHint} numberOfLines={1}>
                · 💬 Hội thoại
              </Text>
            ) : null}
          </View>
        </View>
        <View style={styles.thumbBox}>
          <LessonCoverThumb
            courseOrLevel={thumbLevel}
            page={item.page}
            title={title}
            size={THUMB_SIZE}
          />
        </View>
      </TouchableOpacity>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  stageHeaderRow: {
    height: STAGE_HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 6,
    paddingTop: 2,
    gap: 8,
  },
  stagePill: {
    flexShrink: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primarySoft,
    borderWidth: 1,
    borderColor: '#C5E4D3',
  },
  stagePillText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  stageProgressText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: Zen.inkMuted,
  },
  itemRow: {
    flexDirection: 'row',
    height: TIMELINE_ITEM_HEIGHT,
  },
  timelineCol: {
    width: 40,
    alignItems: 'center',
  },
  timelineLine: {
    position: 'absolute',
    left: 19,
    width: 2,
    top: 0,
    bottom: 0,
    backgroundColor: Zen.border,
  },
  timelineLineFirst: {
    top: 28,
  },
  timelineLineLast: {
    bottom: TIMELINE_ITEM_HEIGHT - 28,
  },
  stepDot: {
    marginTop: 14,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Zen.surface,
    borderWidth: 1.5,
    borderColor: Zen.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '800',
    color: Zen.ink,
  },
  stepTextCurrent: {
    color: Zen.onPrimary,
  },
  stepTextDone: {
    color: Zen.primary,
  },
  card: {
    flex: 1,
    height: TIMELINE_CARD_HEIGHT,
    marginLeft: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.lg,
    borderWidth: 1,
    borderColor: Zen.border,
  },
  cardCurrent: {
    backgroundColor: '#E4F4EA',
    borderWidth: 1.5,
  },
  cardTextCol: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: Zen.ink,
  },
  cardMeta: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: Zen.inkMuted,
  },
  track: {
    marginTop: 2,
    height: 5,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.border,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primary,
  },
  actionRow: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    overflow: 'hidden',
  },
  actionText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '800',
    color: Zen.primaryPressed,
    flexShrink: 0,
  },
  stageDialogueHint: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
    color: '#0E7490',
    flexShrink: 1,
  },
  thumbBox: {
    borderRadius: 14,
    padding: 2,
    backgroundColor: Zen.paper,
  },
});

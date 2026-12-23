import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { HitSlop, HskColors, Zen, ZenRadius, ZenSpace } from '../theme';
import { UserProfile } from '../types';
import { useLessonCatalog } from '../features/courses/useLessonCatalog';
import {
  BackArrowIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  CloseIcon,
} from './Icons';

/**
 * v3.0 Minimal 1-row session header:
 *   [✕/←]  HSK 1 · Bài 3 ▾ / ▬▬▬▬▬───── thin progress   3/15   [optional action]
 *
 * - Lesson/level picker is no longer on the facade: tap the title/progress area
 *   to open the bottom sheet (HSK 1–6 + full lesson list + Bài trước/Bài sau).
 * - Backward compatible: `rightBadgeText` in "x/y" form is auto-parsed into
 *   the thin progress bar + counter.
 */
interface Props {
  user: UserProfile;
  level: number;
  page: number;
  lastPage: number;
  lessonTitle?: string;
  /** Counter text; "x/y" is parsed into the progress bar. Other text is shown as-is. */
  rightBadgeText?: string;
  disabled?: boolean;
  onBack?: () => void;
  onChangeLevel: (lv: number) => void;
  onChangePage: (p: number) => void;
  // ── v3.0 optional ──
  /** 'close' (✕, default for focus sessions) or 'back' (←). Default 'back'. */
  backIcon?: 'back' | 'close';
  /** Explicit progress (overrides parsing rightBadgeText) */
  progress?: { current: number; total: number };
  /** Short title shown above the progress bar (default "HSK {level} · Bài {page}") */
  title?: string;
  /** Optional compact right action (e.g. ★, 👁 Mẫu). Use hitSlop={HitSlop.md}. */
  rightAction?: React.ReactNode;
  /** Allow opening the lesson picker sheet by tapping the title (default true) */
  showLessonPicker?: boolean;
}

function parseCounter(text?: string): { current: number; total: number } | null {
  if (!text) return null;
  const m = text.trim().match(/^(\d+)\s*\/\s*(\d+)$/);
  if (!m) return null;
  const current = Number(m[1]);
  const total = Number(m[2]);
  if (!total) return null;
  return { current, total };
}

export function LessonHeaderBar({
  user,
  level,
  page,
  lastPage,
  lessonTitle,
  rightBadgeText,
  disabled = false,
  onBack,
  onChangeLevel,
  onChangePage,
  backIcon = 'back',
  progress,
  title,
  rightAction,
  showLessonPicker = true,
}: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const [previewLevel, setPreviewLevel] = useState(level);

  const levelColor = HskColors[level]?.main || Zen.primary;
  const cleanTopic = (lessonTitle || '').replace(/^Bài\s+\d+\s*:\s*/i, '');
  const headerTitle =
    title || `HSK ${level} · Bài ${page}${cleanTopic ? ` · ${cleanTopic}` : ''}`;

  const prog = progress || parseCounter(rightBadgeText);
  const counterText = prog
    ? `${Math.min(prog.current, prog.total)}/${prog.total}`
    : rightBadgeText;
  const ratio = prog
    ? Math.max(0, Math.min(1, prog.current / Math.max(1, prog.total)))
    : 0;

  const { catalog, loading: loadingCatalog } = useLessonCatalog(
    user, previewLevel, modalOpen, previewLevel === level ? lastPage : 1
  );

  const openPicker = () => {
    if (disabled || !showLessonPicker) return;
    setPreviewLevel(level);
    setModalOpen(true);
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.row}>
        {onBack ? (
          <TouchableOpacity
            activeOpacity={0.7}
            disabled={disabled}
            style={[styles.iconBtn, disabled && styles.dimmed]}
            hitSlop={HitSlop.md}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel={backIcon === 'close' ? 'Đóng' : 'Quay lại'}
          >
            {backIcon === 'close' ? (
              <CloseIcon size={20} color={Zen.ink} />
            ) : (
              <BackArrowIcon size={20} color={Zen.ink} />
            )}
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          activeOpacity={showLessonPicker ? 0.7 : 1}
          disabled={disabled || !showLessonPicker}
          style={styles.center}
          onPress={openPicker}
          accessibilityRole={showLessonPicker ? 'button' : undefined}
          accessibilityLabel={`${headerTitle}${
            showLessonPicker ? ', chạm để đổi bài' : ''
          }`}
        >
          <View style={styles.titleLine}>
            <View style={[styles.levelDot, { backgroundColor: levelColor }]} />
            <Text style={styles.titleText} numberOfLines={1}>
              {headerTitle}
            </Text>
            {showLessonPicker ? (
              <ChevronDownIcon size={12} color={Zen.inkMuted} />
            ) : null}
          </View>
          {prog ? (
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
            </View>
          ) : null}
        </TouchableOpacity>

        {counterText ? (
          <Text style={styles.counter} numberOfLines={1}>
            {counterText}
          </Text>
        ) : null}

        {rightAction ? <View style={styles.rightSlot}>{rightAction}</View> : null}
      </View>

      {/* Bottom sheet: HSK level + full lesson list + prev/next (moved off the facade) */}
      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={styles.backdropDismiss}
            activeOpacity={1}
            onPress={() => setModalOpen(false)}
            accessibilityLabel="Đóng"
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Chọn cấp độ & bài học</Text>
              <TouchableOpacity
                style={styles.sheetClose}
                hitSlop={HitSlop.md}
                onPress={() => setModalOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
              >
                <CloseIcon size={18} color={Zen.inkMuted} />
              </TouchableOpacity>
            </View>

            {lastPage > 1 && previewLevel === level ? (
              <View style={styles.stepRow}>
                <TouchableOpacity
                  disabled={page <= 1}
                  style={[styles.stepBtn, page <= 1 && styles.dimmed]}
                  onPress={() => {
                    onChangePage(page - 1);
                    setModalOpen(false);
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.stepText}>‹ Bài trước</Text>
                </TouchableOpacity>
                <Text style={styles.stepMeta}>
                  Bài {page}/{lastPage}
                </Text>
                <TouchableOpacity
                  disabled={page >= lastPage}
                  style={[styles.stepBtn, page >= lastPage && styles.dimmed]}
                  onPress={() => {
                    onChangePage(page + 1);
                    setModalOpen(false);
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.stepText}>Bài sau ›</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={styles.levelGrid}>
              {[1, 2, 3, 4, 5, 6].map((lv) => {
                const active = lv === previewLevel;
                const c = HskColors[lv]?.main || Zen.primary;
                return (
                  <TouchableOpacity
                    key={lv}
                    style={[
                      styles.levelChoice,
                      active && { backgroundColor: c, borderColor: c },
                    ]}
                    onPress={() => setPreviewLevel(lv)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text
                      style={[
                        styles.levelChoiceText,
                        active && styles.levelChoiceTextActive,
                      ]}
                    >
                      HSK {lv}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {loadingCatalog ? (
              <View style={styles.loadingArea}>
                <ActivityIndicator size="small" color={Zen.primary} />
                <Text style={styles.loadingLabel}>
                  Đang tải danh sách bài HSK {previewLevel}...
                </Text>
              </View>
            ) : (
              <ScrollView
                style={styles.lessonList}
                contentContainerStyle={styles.lessonListContent}
                showsVerticalScrollIndicator={false}
              >
                {catalog.length === 0 ? (
                  <Text style={styles.loadingLabel}>
                    Chưa có danh sách bài cho HSK {previewLevel}.
                  </Text>
                ) : null}
                {catalog.map((item) => {
                  const isCurrent =
                    previewLevel === level && item.page === page;
                  const isDone =
                    item.totalWords > 0 &&
                    item.learnedWords >= item.totalWords;
                  return (
                    <TouchableOpacity
                      key={item.page}
                      activeOpacity={0.8}
                      style={[
                        styles.lessonItem,
                        isCurrent && styles.lessonItemActive,
                      ]}
                      onPress={() => {
                        if (previewLevel !== level) {
                          onChangeLevel(previewLevel);
                        }
                        onChangePage(item.page);
                        setModalOpen(false);
                      }}
                    >
                      <View
                        style={[
                          styles.lessonNumBadge,
                          isCurrent && styles.lessonNumBadgeActive,
                          !isCurrent && isDone && styles.lessonNumBadgeDone,
                        ]}
                      >
                        <Text
                          style={[
                            styles.lessonNumText,
                            isCurrent && styles.lessonNumTextActive,
                            !isCurrent && isDone && styles.lessonNumTextDone,
                          ]}
                        >
                          {item.page}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.lessonItemTitle,
                            isCurrent && styles.lessonItemTitleActive,
                          ]}
                          numberOfLines={1}
                        >
                          {item.title.replace(/^Bài\s+\d+\s*:\s*/i, '')}
                        </Text>
                        <Text style={styles.lessonItemMeta}>
                          {item.learnedWords}/{item.totalWords} từ
                        </Text>
                      </View>
                      {isDone ? (
                        <CheckCircleIcon size={18} color={Zen.primary} />
                      ) : isCurrent ? (
                        <Text style={styles.playingTag}>Đang mở</Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: ZenSpace.sm,
  },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ZenSpace.md,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: {
    opacity: 0.4,
  },
  center: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    gap: 6,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  levelDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  titleText: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: Zen.inkMuted,
  },
  track: {
    height: 5,
    borderRadius: 3,
    backgroundColor: Zen.border,
    overflow: 'hidden',
  },
  fill: {
    height: 5,
    borderRadius: 3,
    backgroundColor: Zen.primary,
  },
  counter: {
    fontSize: 13,
    fontWeight: '800',
    color: Zen.ink,
    minWidth: 32,
    textAlign: 'right',
  },
  rightSlot: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: Zen.overlay,
    justifyContent: 'flex-end',
  },
  backdropDismiss: {
    flex: 1,
  },
  sheet: {
    backgroundColor: Zen.canvas,
    borderTopLeftRadius: ZenRadius.xl,
    borderTopRightRadius: ZenRadius.xl,
    paddingHorizontal: ZenSpace.lg,
    paddingTop: ZenSpace.sm,
    paddingBottom: ZenSpace.xxl + 4,
    maxHeight: '80%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Zen.borderStrong,
    alignSelf: 'center',
    marginBottom: ZenSpace.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: ZenSpace.md,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Zen.ink,
  },
  sheetClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Zen.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: ZenSpace.md,
    gap: ZenSpace.sm,
  },
  stepBtn: {
    minHeight: 44,
    paddingHorizontal: ZenSpace.lg,
    borderRadius: ZenRadius.sm,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    fontSize: 14,
    fontWeight: '700',
    color: Zen.onPrimarySoft,
  },
  stepMeta: {
    fontSize: 13,
    fontWeight: '700',
    color: Zen.inkMuted,
  },
  levelGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: ZenSpace.md,
  },
  levelChoice: {
    width: '31.5%',
    minHeight: 44,
    borderRadius: ZenRadius.sm,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelChoiceText: {
    fontSize: 14,
    fontWeight: '700',
    color: Zen.inkMuted,
  },
  levelChoiceTextActive: {
    color: '#FFFFFF',
  },
  loadingArea: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 8,
  },
  loadingLabel: {
    fontSize: 13,
    color: Zen.inkMuted,
    fontWeight: '600',
    textAlign: 'center',
  },
  lessonList: {
    maxHeight: 380,
  },
  lessonListContent: {
    gap: ZenSpace.sm,
    paddingBottom: ZenSpace.md,
  },
  lessonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ZenSpace.md,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    borderRadius: ZenRadius.md,
    paddingHorizontal: ZenSpace.md,
    paddingVertical: 11,
    minHeight: 56,
  },
  lessonItemActive: {
    borderColor: Zen.primary,
    backgroundColor: Zen.primarySoft,
  },
  lessonNumBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Zen.surfaceSubtle,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonNumBadgeActive: {
    backgroundColor: Zen.primary,
    borderColor: Zen.primary,
  },
  lessonNumBadgeDone: {
    backgroundColor: Zen.primarySoft,
    borderColor: Zen.borderStrong,
  },
  lessonNumText: {
    fontSize: 13,
    fontWeight: '800',
    color: Zen.inkMuted,
  },
  lessonNumTextActive: {
    color: '#FFFFFF',
  },
  lessonNumTextDone: {
    color: Zen.onPrimarySoft,
  },
  lessonItemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Zen.ink,
  },
  lessonItemTitleActive: {
    color: Zen.onPrimarySoft,
    fontWeight: '800',
  },
  lessonItemMeta: {
    fontSize: 12,
    color: Zen.inkMuted,
    marginTop: 2,
    fontWeight: '600',
  },
  playingTag: {
    fontSize: 12,
    fontWeight: '800',
    color: Zen.primary,
  },
});

import { Platform, StyleSheet } from 'react-native';
import { Zen, ZenRadius, ZenSpace, ZenType } from '../../theme';

export type PracticeMode =
  | 'hub'
  | 'review'
  | 'reading'
  | 'listening'
  | 'quiz'
  | 'writing'
  | 'sentence'
  | 'translate'
  | 'exam';

/** Normalized logical coordinate space for handwriting evaluation & SVG viewBox */
export const CANVAS_SIZE = 240;

/** Dynamic responsive Mi-Zi-Ge size: never overflows 360x800, scales up to 312dp on wider phones */
export function getResponsiveCanvasSize(screenWidth: number): number {
  const safeWidth = screenWidth > 0 ? screenWidth : 360;
  return Math.round(Math.min(312, Math.max(244, safeWidth - 64)));
}

export const zenCardShadow = Platform.select({
  ios: {
    shadowColor: '#0A3D2C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
  },
  android: {
    elevation: 1.5,
  },
  default: {},
});

export const practiceStyles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: Zen.canvas,
  },
  scrollArea: {
    flex: 1,
  },
  exerciseContent: {
    flexGrow: 1,
    paddingHorizontal: ZenSpace.lg,
    paddingTop: ZenSpace.sm,
    paddingBottom: ZenSpace.lg,
  },

  // ─────────────────────────────────────────────────────────
  // Minimalist 1-Row Session Header (All 4 Exercise Modes)
  // ─────────────────────────────────────────────────────────
  sessionHeaderRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ZenSpace.sm,
    marginBottom: ZenSpace.md,
  },
  headerCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenterBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: ZenSpace.xs,
  },
  headerCenterTitle: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '800',
    color: Zen.ink,
    textAlign: 'center',
    flexShrink: 1,
  },
  headerRightSlot: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  guidePillBtn: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.pill,
    borderWidth: 1,
    borderColor: Zen.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  guidePillBtnActive: {
    backgroundColor: Zen.primarySoft,
    borderColor: Zen.borderStrong,
  },
  guidePillText: {
    ...ZenType.label,
    color: Zen.inkMuted,
  },
  guidePillTextActive: {
    color: Zen.primary,
  },
  scoreMiniPill: {
    minHeight: 32,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreMiniPillText: {
    ...ZenType.caption,
    fontWeight: '800',
    color: Zen.onPrimarySoft,
  },

  // ─────────────────────────────────────────────────────────
  // Mockup 03B: Zen Handwriting (Điền Tự Cách)
  // ─────────────────────────────────────────────────────────
  writingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: ZenSpace.xs,
    gap: ZenSpace.md,
  },
  writingPromptWrap: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: ZenSpace.sm,
  },
  writingTargetTouch: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: ZenSpace.md,
    paddingVertical: 4,
  },
  writingTargetHanzi: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '800',
    color: Zen.ink,
  },
  writingTargetMeta: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '700',
    color: Zen.primary,
  },
  writingSubHint: {
    ...ZenType.caption,
    fontSize: 13,
    lineHeight: 19,
    color: Zen.inkMuted,
    textAlign: 'center',
    maxWidth: 310,
  },
  charChipStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: ZenSpace.sm,
    marginTop: 2,
  },
  charIndexChip: {
    minHeight: 32,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  charIndexChipActive: {
    backgroundColor: Zen.primarySoft,
    borderColor: Zen.primary,
  },
  charIndexChipText: {
    ...ZenType.caption,
    fontWeight: '700',
    color: Zen.inkMuted,
  },
  charIndexChipTextActive: {
    color: Zen.onPrimarySoft,
    fontWeight: '800',
  },
  mizigeOuter: {
    backgroundColor: Zen.paper,
    borderRadius: ZenRadius.xl,
    borderWidth: 1.5,
    borderColor: Zen.borderStrong,
    overflow: 'hidden',
    position: 'relative',
    ...zenCardShadow,
  },
  watermarkCenter: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watermarkChar: {
    fontWeight: '700',
    color: 'rgba(17, 46, 34, 0.11)',
  },
  canvasResetBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  canvasResetBtnIdle: {
    opacity: 0.42,
  },
  writingFeedbackArea: {
    minHeight: 28,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: ZenSpace.md,
  },
  writingFeedbackPass: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '800',
    color: Zen.primary,
    textAlign: 'center',
  },
  writingFeedbackWarn: {
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '700',
    color: Zen.coralInk,
    textAlign: 'center',
  },
  writingFeedbackNeutral: {
    ...ZenType.caption,
    fontSize: 13,
    color: Zen.inkSubtle,
    textAlign: 'center',
  },

  // ─────────────────────────────────────────────────────────
  // 1-Tap Smart Quiz & Listening
  // ─────────────────────────────────────────────────────────
  exerciseBody: {
    gap: ZenSpace.lg,
  },
  promptSurfaceCard: {
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.xl,
    borderWidth: 1,
    borderColor: Zen.border,
    paddingHorizontal: ZenSpace.xl,
    paddingVertical: ZenSpace.xl,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 156,
    gap: ZenSpace.sm,
    ...zenCardShadow,
  },
  quizHanziHero: {
    fontWeight: '800',
    color: Zen.ink,
    textAlign: 'center',
  },
  quizRevealSlot: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quizPinyinPill: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Zen.primarySoft,
    borderRadius: ZenRadius.pill,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  quizPinyinText: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '700',
    color: Zen.onPrimarySoft,
  },
  quizSubtlePrompt: {
    ...ZenType.caption,
    fontSize: 13,
    color: Zen.inkSubtle,
  },
  listenControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: ZenSpace.sm,
  },
  listenPrimaryBtn: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Zen.primary,
    borderRadius: ZenRadius.pill,
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  listenPrimaryBtnText: {
    ...ZenType.bodyStrong,
    color: Zen.onPrimary,
  },
  listenSlowBtn: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Zen.surfaceSubtle,
    borderRadius: ZenRadius.pill,
    borderWidth: 1,
    borderColor: Zen.borderStrong,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  listenSlowBtnText: {
    ...ZenType.label,
    color: Zen.onPrimarySoft,
  },
  revealedAnswerText: {
    marginTop: 4,
    fontSize: 15,
    lineHeight: 23,
    fontWeight: '700',
    color: Zen.ink,
    textAlign: 'center',
  },
  optionsList: {
    gap: 10,
  },
  optionRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ZenSpace.md,
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.md,
    borderWidth: 1.2,
    borderColor: Zen.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    ...zenCardShadow,
  },
  optionSelected: { borderColor: Zen.borderStrong, backgroundColor: Zen.primarySoft },
  optionCorrect: {
    backgroundColor: Zen.primarySoft,
    borderColor: Zen.primary,
  },
  optionWrong: {
    backgroundColor: Zen.dangerSoft,
    borderColor: Zen.danger,
  },
  optionLetterCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Zen.surfaceSubtle,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLetterText: {
    ...ZenType.caption,
    fontWeight: '800',
    color: Zen.inkMuted,
  },
  optionHanziLine: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    color: Zen.ink,
  },
  optionSubMeaning: {
    ...ZenType.caption,
    fontSize: 13,
    color: Zen.inkMuted,
  },
  optionMeaningText: {
    ...ZenType.bodyStrong,
    color: Zen.ink,
  },

  // ─────────────────────────────────────────────────────────
  // Sentence Scramble
  // ─────────────────────────────────────────────────────────
  sentenceCard: {
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.xl,
    borderWidth: 1,
    borderColor: Zen.border,
    padding: ZenSpace.lg,
    gap: ZenSpace.lg,
    ...zenCardShadow,
  },
  sentencePromptBox: {
    backgroundColor: Zen.paper,
    borderRadius: ZenRadius.lg,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
    padding: ZenSpace.lg,
    gap: 6,
  },
  sentencePromptCaption: {
    ...ZenType.caption,
    color: Zen.inkSubtle,
  },
  sentenceViPrompt: {
    ...ZenType.meaning,
    fontWeight: '700',
    color: Zen.ink,
  },
  answerSlotBox: {
    minHeight: 76,
    backgroundColor: Zen.surfaceSubtle,
    borderRadius: ZenRadius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Zen.borderStrong,
    padding: ZenSpace.md,
    justifyContent: 'center',
  },
  answerSlotOk: {
    backgroundColor: Zen.primarySoft,
    borderColor: Zen.primary,
    borderStyle: 'solid',
  },
  answerSlotErr: {
    backgroundColor: Zen.dangerSoft,
    borderColor: Zen.danger,
    borderStyle: 'solid',
  },
  slotPlaceholder: {
    ...ZenType.caption,
    fontSize: 13,
    color: Zen.inkSubtle,
    textAlign: 'center',
  },
  tilesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ZenSpace.sm,
  },
  pickedTile: {
    minHeight: 46,
    minWidth: 46,
    backgroundColor: Zen.primary,
    borderRadius: ZenRadius.sm,
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickedTileText: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    color: Zen.onPrimary,
  },
  poolTile: {
    minHeight: 46,
    minWidth: 46,
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.sm,
    borderWidth: 1.2,
    borderColor: Zen.borderStrong,
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  poolTileUsed: {
    opacity: 0.28,
  },
  poolTileText: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    color: Zen.ink,
  },
  poolTileTextUsed: {
    color: Zen.inkSubtle,
  },
  feedbackStrip: {
    borderRadius: ZenRadius.md,
    paddingHorizontal: ZenSpace.md,
    paddingVertical: 11,
    borderWidth: 1,
  },
  feedbackStripOk: {
    backgroundColor: Zen.primarySoft,
    borderColor: Zen.borderStrong,
  },
  feedbackStripErr: {
    backgroundColor: Zen.dangerSoft,
    borderColor: Zen.dangerBorder,
  },
  feedbackStripText: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '700',
  },

  // ─────────────────────────────────────────────────────────
  // Single Primary CTA Bottom Bar (minHeight: 52dp)
  // ─────────────────────────────────────────────────────────
  bottomBar: {
    paddingHorizontal: ZenSpace.lg,
    paddingTop: ZenSpace.sm,
    paddingBottom: ZenSpace.md,
    backgroundColor: Zen.canvas,
  },
  primaryBottomBtn: {
    minHeight: 52,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: ZenSpace.sm,
    paddingHorizontal: ZenSpace.xl,
    ...zenCardShadow,
  },
  primaryBottomText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '800',
    color: Zen.onPrimary,
  },
  disabledBtn: {
    opacity: 0.42,
  },

  // ─────────────────────────────────────────────────────────
  // Shared Zen Bottom Sheet (Lesson / Writing Sub-mode Picker)
  // ─────────────────────────────────────────────────────────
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
    maxHeight: '82%',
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
    ...ZenType.title,
    color: Zen.ink,
  },
  sheetCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetSectionLabel: {
    ...ZenType.caption,
    color: Zen.inkMuted,
    marginBottom: ZenSpace.sm,
  },
  sheetSegmentRow: {
    flexDirection: 'row',
    gap: ZenSpace.sm,
    marginBottom: ZenSpace.lg,
  },
  sheetSegmentBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: ZenRadius.sm,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: ZenSpace.sm,
  },
  sheetSegmentBtnActive: {
    backgroundColor: Zen.primary,
    borderColor: Zen.primary,
  },
  sheetSegmentText: {
    ...ZenType.label,
    color: Zen.inkMuted,
  },
  sheetSegmentTextActive: {
    color: Zen.onPrimary,
  },
  guidedGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ZenSpace.sm,
    paddingBottom: ZenSpace.md,
  },
  guidedCharTile: {
    width: '17.6%',
    minHeight: 52,
    borderRadius: ZenRadius.sm,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  guidedCharTileActive: {
    backgroundColor: Zen.primarySoft,
    borderColor: Zen.primary,
  },
  guidedCharTileHanzi: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '800',
    color: Zen.ink,
  },
  guidedCharTileHanziActive: {
    color: Zen.onPrimarySoft,
  },
  guidedCharTilePinyin: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: Zen.inkSubtle,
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
    ...ZenType.label,
    color: Zen.onPrimarySoft,
  },
  stepMeta: {
    ...ZenType.label,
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
    ...ZenType.label,
    color: Zen.inkMuted,
  },
  levelChoiceTextActive: {
    color: Zen.onPrimary,
  },
  lessonList: {
    maxHeight: 340,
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
    ...ZenType.label,
    color: Zen.inkMuted,
  },
  lessonNumTextActive: {
    color: Zen.onPrimary,
  },
  lessonNumTextDone: {
    color: Zen.onPrimarySoft,
  },
  lessonItemTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    color: Zen.ink,
  },
  lessonItemTitleActive: {
    color: Zen.onPrimarySoft,
    fontWeight: '800',
  },
  lessonItemMeta: {
    ...ZenType.caption,
    color: Zen.inkMuted,
    marginTop: 2,
  },
  playingTag: {
    ...ZenType.caption,
    fontWeight: '800',
    color: Zen.primary,
  },
});

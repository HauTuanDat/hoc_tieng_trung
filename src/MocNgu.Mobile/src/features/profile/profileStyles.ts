import { Platform, StyleSheet } from 'react-native';
import { Zen, ZenIconButton, ZenRadius, ZenSpace, ZenType } from '../../theme';

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#0A4733',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  android: {
    elevation: 2,
  },
  default: {},
});

export const profileStyles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: Zen.canvas,
  },
  profileScroll: {
    flex: 1,
  },
  profileContent: {
    paddingHorizontal: ZenSpace.lg,
    paddingTop: ZenSpace.md,
    paddingBottom: ZenSpace.xxxl,
    gap: ZenSpace.lg,
  },

  // 1. Top Identity Row (Avatar + Name + Sync Status on left, ONLY 1 [⚙️] 44x44 on right)
  identityHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ZenSpace.md,
  },
  identityLeftCluster: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: Zen.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  avatarText: {
    color: Zen.onPrimary,
    fontSize: 21,
    fontWeight: '800',
  },
  profileName: {
    ...ZenType.headline,
    fontSize: 19,
    lineHeight: 25,
    color: Zen.ink,
  },
  syncStatusLine: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: Zen.primary,
    marginTop: 1,
  },
  syncStatusOffline: {
    color: Zen.goldInk,
  },
  gearCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },

  // 2. Unified Achievement Bento Card (Mockup 04C)
  bentoCard: {
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.xl,
    padding: 18,
    borderWidth: 1,
    borderColor: Zen.border,
    gap: 16,
    ...cardShadow,
  },
  twoStatsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statBoxLearned: {
    flex: 1,
    backgroundColor: Zen.surfaceSubtle,
    borderRadius: ZenRadius.lg,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Zen.border,
    justifyContent: 'center',
  },
  statBoxStreak: {
    flex: 1,
    backgroundColor: Zen.coralSoft,
    borderRadius: ZenRadius.lg,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#FAD7CB',
    justifyContent: 'center',
  },
  streakValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statBigLearned: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    color: Zen.ink,
  },
  statBigStreak: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    color: Zen.coralInk,
  },
  statLabel: {
    fontSize: 13,
    lineHeight: 18,
    color: Zen.inkMuted,
    fontWeight: '600',
    marginTop: 3,
  },

  // Active Level Progress inside Bento Card (Mockup 04C)
  activeLevelBlock: {
    gap: 8,
  },
  activeLevelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  activeLevelTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Zen.ink,
  },
  activeLevelCount: {
    fontSize: 13,
    fontWeight: '800',
    color: Zen.primary,
  },
  activeLevelTrack: {
    height: 7,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#E5EFE8',
    overflow: 'hidden',
  },
  activeLevelFill: {
    height: '100%',
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primary,
  },

  // 7-Day Study Calendar Strip inside Bento Card
  bentoDivider: {
    height: 1,
    backgroundColor: Zen.border,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayCol: {
    alignItems: 'center',
    gap: 6,
  },
  dayLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Zen.inkSubtle,
  },
  dayLabelToday: {
    color: Zen.coralInk,
    fontWeight: '800',
  },
  dayLabelTodayDone: {
    color: Zen.primary,
    fontWeight: '800',
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Zen.surfaceSubtle,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleDone: {
    backgroundColor: Zen.primary,
    borderColor: Zen.primary,
  },
  dayCircleTodayPending: {
    backgroundColor: Zen.coralSoft,
    borderWidth: 2,
    borderColor: Zen.coral,
  },
  dayTickDone: {
    fontSize: 14,
    fontWeight: '800',
    color: Zen.onPrimary,
  },
  dayTodayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Zen.coral,
  },

  // 3. HSK 1-6 Progress Card + Panda AI Tutor Shortcut
  hskCard: {
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.xl,
    padding: 18,
    borderWidth: 1,
    borderColor: Zen.border,
    gap: 10,
    ...cardShadow,
  },
  cardSectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: Zen.ink,
    marginBottom: 2,
  },
  hskProgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 7,
    minHeight: 46,
  },
  hskProgBadge: {
    width: 60,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hskProgBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  hskProgMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  hskProgTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: Zen.ink,
  },
  hskProgCount: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Zen.inkMuted,
  },
  hskProgTrack: {
    height: 6,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#E8F1EB',
    overflow: 'hidden',
  },
  hskProgFill: {
    height: '100%',
    borderRadius: ZenRadius.pill,
  },

  // Light AI Panda Tutor Shortcut Row
  aiShortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: ZenRadius.lg,
    backgroundColor: Zen.surfaceSubtle,
    borderWidth: 1,
    borderColor: Zen.border,
  },
  aiShortcutLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  aiShortcutEmoji: {
    fontSize: 20,
  },
  aiShortcutTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: Zen.ink,
  },
  aiShortcutSub: {
    fontSize: 12,
    fontWeight: '600',
    color: Zen.inkMuted,
  },

  // ==========================================================================
  // SETTINGS [⚙️] BOTTOM SHEET MODAL (Preserves 100% Account Actions)
  // ==========================================================================
  modalOverlay: {
    flex: 1,
    backgroundColor: Zen.overlay,
    justifyContent: 'flex-end',
  },
  sheetKeyboardWrap: {
    justifyContent: 'flex-end',
    maxHeight: '88%',
  },
  settingsSheet: {
    backgroundColor: Zen.surface,
    borderTopLeftRadius: ZenRadius.xxl,
    borderTopRightRadius: ZenRadius.xxl,
    paddingHorizontal: ZenSpace.lg,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: '100%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Zen.borderStrong,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: {
    ...ZenType.title,
    color: Zen.ink,
  },
  sheetCloseBtn: {
    width: ZenIconButton.lg,
    height: ZenIconButton.lg,
    borderRadius: ZenIconButton.lg / 2,
    backgroundColor: Zen.surfaceSubtle,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScrollContent: {
    paddingBottom: 12,
    gap: 10,
  },
  sheetAccountSummary: {
    backgroundColor: Zen.surfaceSubtle,
    borderRadius: ZenRadius.md,
    borderWidth: 1,
    borderColor: Zen.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 2,
  },
  sheetAccountName: {
    fontSize: 15,
    fontWeight: '800',
    color: Zen.ink,
  },
  sheetAccountEmail: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Zen.inkMuted,
    marginTop: 2,
  },

  offlineSyncPrimaryBtn: {
    minHeight: 50,
    borderRadius: ZenRadius.lg,
    backgroundColor: Zen.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  offlineSyncPrimaryText: {
    fontSize: 15,
    fontWeight: '800',
    color: Zen.onPrimary,
  },

  sheetMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.surfaceSubtle,
    borderWidth: 1,
    borderColor: Zen.border,
  },
  sheetMenuItemActive: {
    backgroundColor: Zen.primarySoft,
    borderColor: Zen.borderStrong,
  },
  sheetMenuLabel: {
    fontSize: 14.5,
    fontWeight: '700',
    color: Zen.ink,
  },
  sheetMenuChevron: {
    fontSize: 13,
    fontWeight: '800',
    color: Zen.inkMuted,
  },

  sheetExpandBox: {
    backgroundColor: Zen.surfaceSubtle,
    borderWidth: 1,
    borderColor: Zen.border,
    borderRadius: ZenRadius.lg,
    padding: 14,
    gap: 8,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: Zen.ink,
  },
  fieldInput: {
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.borderStrong,
    borderRadius: ZenRadius.sm,
    paddingHorizontal: 13,
    paddingVertical: 10,
    minHeight: 46,
    fontSize: 14.5,
    color: Zen.ink,
    marginBottom: 4,
  },
  inlineErrorText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '700',
    color: Zen.danger,
  },
  saveActionBtn: {
    backgroundColor: Zen.primary,
    borderRadius: ZenRadius.pill,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveActionBtnText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: Zen.onPrimary,
  },

  healthStatusBox: {
    backgroundColor: Zen.primarySoft,
    borderRadius: ZenRadius.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  healthStatusBoxErr: {
    backgroundColor: Zen.dangerSoft,
  },
  healthStatusText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '700',
    color: Zen.onPrimarySoft,
  },
  healthStatusTextErr: {
    color: Zen.danger,
  },

  logoutMenuBtn: {
    minHeight: 50,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.dangerSoft,
    borderWidth: 1,
    borderColor: Zen.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  logoutMenuText: {
    fontSize: 15,
    fontWeight: '800',
    color: Zen.danger,
  },
});

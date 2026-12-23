// Design System synced 1:1 with Desktop Mộc Ngữ:
// - Styles/Themes/LightTheme.xaml (#198754 Jade, #F7F6F1 Rice-Paper, #FAF6F0 Prompt Card)
// - ViewModels/CourseSelectionViewModel.cs (6 HSK Level Accents)
// - ViewModels/PracticeCenterViewModel.cs (6 Pastel Skill Card Palettes)

export const Colors = {
  // Desktop Neutral Surfaces (LightTheme.xaml)
  background: '#F7F6F1',
  paper: '#FAF6F0',
  card: '#FFFFFF',
  subCard: '#FAF8F3',
  border: '#E2DDD3',
  borderSubtle: '#ECE8DF',

  // Desktop Hero & Accent Tints (DashboardView.xaml & LoginView.xaml)
  heroSkyBg: '#ECF5FF',
  heroSkyBorder: '#CFE3FA',
  heroNavyInk: '#18345C',
  heroSlateInk: '#4A6382',
  loginMintBg: '#EBF5F0',

  // Brand Jade Green (MainWindow.xaml & LightTheme.xaml)
  forestDark: '#123B2A',
  forestHero: '#157347',
  // v3.0 Zen Jade: primary darkened to #0A694D (6.70:1 on white, WCAG AA)
  primary: '#0A694D',
  primaryDark: '#084C37',
  primarySoft: '#E8F5EE',
  primaryBorder: '#BEE5D0',
  goldCream: '#FFF9ED',
  goldInk: '#26352D',

  // Typography Hierarchy (LightTheme.xaml: #26352D / #59685F / #78867D)
  textPrimary: '#26352D',
  textSecondary: '#59685F',
  textMuted: '#78867D',
  white: '#FFFFFF',

  // Streak Flame & Amber Accents (DashboardView.xaml)
  terracotta: '#EA580C',
  terracottaSoft: '#FFF7ED',
  amber: '#D97706',
  amberSoft: '#FEF4E2',
  amberBorder: '#F5CFA0',
  amberInk: '#8C4A08',

  // Semantic Feedback (LightTheme.xaml)
  success: '#198754',
  successSoft: '#E8F5EE',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',

  // Pitch Contour Chart
  pitchSampleTeal: '#0D9488',
  pitchLearnerAmber: '#E68A00',
};

// ─────────────────────────────────────────────────────────────
// v3.0 "Minimalist Zen Jade" design tokens (preferred for new code)
// ─────────────────────────────────────────────────────────────
export const Zen = {
  canvas: '#F2F7F4',
  surface: '#FFFFFF',
  surfaceSubtle: '#F6FAF7',
  paper: '#FAF6EC',
  paperBorder: '#EAE3D0',
  border: '#DFECE3',
  borderStrong: '#B5D3C0',
  primary: '#0A694D',
  primaryPressed: '#084C37',
  primarySoft: '#E1F3E8',
  onPrimarySoft: '#084C37',
  onPrimary: '#FFFFFF',
  ink: '#112E22',
  inkMuted: '#426052',
  inkSubtle: '#557365',
  coral: '#EA4922',
  coralInk: '#B42E0E',
  coralSoft: '#FFF1EC',
  gold: '#F59E0B',
  goldSoft: '#FFF8E1',
  goldInk: '#8A4B06',
  danger: '#B91C1C',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  success: '#0A694D',
  successSoft: '#E1F3E8',
  overlay: 'rgba(17,46,34,0.42)',
} as const;

export const ZenRadius = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 18,
  xl: 24,
  xxl: 28,
  pill: 999,
} as const;

/** 4/8 spacing grid. Block gap between main sections = lg (16). */
export const ZenSpace = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

/** Typography scale. Floor is 12px. Pinyin lineHeight >= 1.45x. */
export const ZenType = {
  caption: { fontSize: 12, lineHeight: 17, fontWeight: '600' as const },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '700' as const },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '500' as const },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '700' as const },
  title: { fontSize: 17, lineHeight: 24, fontWeight: '800' as const },
  headline: { fontSize: 20, lineHeight: 28, fontWeight: '800' as const },
  display: { fontSize: 28, lineHeight: 36, fontWeight: '800' as const },
  pinyin: { fontSize: 19, lineHeight: 28, fontWeight: '600' as const },
  pinyinSmall: { fontSize: 14, lineHeight: 21, fontWeight: '600' as const },
  meaning: { fontSize: 16, lineHeight: 23, fontWeight: '600' as const },
} as const;

/** Standard hitSlop so 36–40dp icon buttons reach >= 48dp touch area. */
export const HitSlop = {
  sm: { top: 6, bottom: 6, left: 6, right: 6 },
  md: { top: 8, bottom: 8, left: 8, right: 8 },
  lg: { top: 12, bottom: 12, left: 12, right: 12 },
} as const;

/** Visual size for compact icon buttons (wrap with HitSlop.md). */
export const ZenIconButton = {
  sm: 34,
  md: 36,
  lg: 40,
} as const;

export type HanziSizeContext = 'hero' | 'card' | 'list' | 'compact';

/**
 * Adaptive Hanzi font size so 1–4+ char words never overflow on 360px screens.
 * hero/card: 1–2 chars 44–50, 3 chars 36–42, >=4 chars 32–36.
 * Screens narrower than 375 drop one step. 'list'/'compact' scale down further.
 */
export function getAdaptiveHanziSize(
  text: string | null | undefined,
  screenWidth: number = 375,
  context: HanziSizeContext = 'card'
): number {
  const len = Array.from((text || '').replace(/\s+/g, '')).length || 1;
  const narrow = screenWidth < 375;
  const wide = screenWidth >= 414;

  let size: number;
  if (len <= 2) size = wide ? 50 : 46;
  else if (len === 3) size = wide ? 42 : 38;
  else if (len === 4) size = wide ? 36 : 34;
  else size = 32;

  if (narrow) {
    // drop one step
    if (len <= 2) size = 44;
    else if (len === 3) size = 36;
    else size = 32;
  }

  if (context === 'hero') size += 2;
  else if (context === 'list') size = Math.round(size * 0.62);
  else if (context === 'compact') size = Math.round(size * 0.5);

  return Math.max(context === 'compact' ? 18 : 22, Math.min(52, size));
}

/** lineHeight helper for Hanzi (≈1.25x) */
export function getHanziLineHeight(fontSize: number): number {
  return Math.round(fontSize * 1.25);
}

// Official 6 HSK Course Colors synced 1:1 with Desktop CourseSelectionViewModel.cs
export const HskColors: Record<
  number,
  { main: string; soft: string; border: string; label: string; desc: string }
> = {
  1: {
    main: '#16A765',
    soft: '#E2F9EC',
    border: '#B8ECCF',
    label: 'Cơ bản',
    desc: 'Giao tiếp hằng ngày',
  },
  2: {
    main: '#168DE5',
    soft: '#E2F2FF',
    border: '#BDDDFB',
    label: 'Sơ cấp',
    desc: 'Hội thoại thông dụng',
  },
  3: {
    main: '#F07824',
    soft: '#FFF0E3',
    border: '#FDD5B5',
    label: 'Trung cấp',
    desc: 'Đọc hiểu & đời sống',
  },
  4: {
    main: '#883FE5',
    soft: '#F1E5FF',
    border: '#DBC2FC',
    label: 'Trung cao cấp',
    desc: 'Thảo luận đa chủ đề',
  },
  5: {
    main: '#079EAA',
    soft: '#DDF8F7',
    border: '#B2ECEB',
    label: 'Nâng cao',
    desc: 'Báo chí & công việc',
  },
  6: {
    main: '#E83D61',
    soft: '#FFE5EB',
    border: '#FCC2CF',
    label: 'Cao cấp',
    desc: 'Thành thạo học thuật',
  },
};

// Official 6 Pastel Skill Palettes synced 1:1 with Desktop PracticeCenterViewModel.cs
export const SkillThemes = {
  vocab: {
    bg: '#FFF1F0',
    border: '#FFC6C3',
    iconBg: '#FFDCDC',
    accent: '#EE5656',
  },
  listening: {
    bg: '#EFF5FF',
    border: '#C0D5FF',
    iconBg: '#DCE8FF',
    accent: '#347DE9',
  },
  reading: {
    bg: '#EFFAF1',
    border: '#BDE7C5',
    iconBg: '#D5F0DA',
    accent: '#35975C',
  },
  writing: {
    bg: '#FFF5EA',
    border: '#FFD2A6',
    iconBg: '#FFE2C2',
    accent: '#ED871C',
  },
  speaking: {
    bg: '#F6F0FF',
    border: '#D6C5FF',
    iconBg: '#E5D7FF',
    accent: '#8550D8',
  },
  grammar: {
    bg: '#E9F9FA',
    border: '#B8E6E9',
    iconBg: '#CEF0F1',
    accent: '#118F91',
  },
};

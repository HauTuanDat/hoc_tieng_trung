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
  primary: '#198754',
  primaryDark: '#146C43',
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

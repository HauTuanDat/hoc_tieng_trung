import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  SPECIALTY_COURSES_DATA,
  SpecialtySeedLesson,
} from '../../data/specialtyCoursesData';
import { LessonCatalogItem, LessonResponse, UserProfile, VocabWord } from '../../types';

/**
 * Course catalogue shown on the "Khóa học" screen:
 *  - 6 HSK vocabulary courses (levels 1–6, data from the existing API)
 *  - 3 advanced professional courses (local starter content, ids 101–103)
 */

export type CourseKind = 'hsk' | 'specialty';

export type CourseIconKey =
  | 'sprout'
  | 'sun'
  | 'rocket'
  | 'lantern'
  | 'mountain'
  | 'trophy'
  | 'briefcase'
  | 'ship'
  | 'chart'
  | 'factory'
  | 'calculator'
  | 'cargoship';

export interface CourseMeta {
  id: number; // 1–6 = HSK level, 101+ = specialty course
  kind: CourseKind;
  name: string; // short title
  fullName: string; // display & roadmap title
  subtitle: string;
  description?: string; // 2-line specialty description
  defaultWords: number;
  defaultLessons: number;
  badgeBg: string;
  badgeText: string;
  emoji: string;
  color: string; // primary accent & roadmap border color
  gradient: [string, string, string]; // 3-stop vibrant card fill
  lipColor: string; // 3D bottom lip border color
  iconKey: CourseIconKey;
}

export const HSK_COURSES: CourseMeta[] = [
  {
    id: 1,
    kind: 'hsk',
    name: 'HSK 1',
    fullName: 'HSK 1',
    subtitle: 'Cơ bản',
    defaultWords: 150,
    defaultLessons: 20,
    badgeBg: '#DCEEFF',
    badgeText: '#1D5BBF',
    emoji: '🌱',
    color: '#1D5BBF',
    gradient: ['#FFBE73', '#F9A14D', '#F08C2F'],
    lipColor: '#127034',
    iconKey: 'sprout',
  },
  {
    id: 2,
    kind: 'hsk',
    name: 'HSK 2',
    fullName: 'HSK 2',
    subtitle: 'Sơ cấp',
    defaultWords: 300,
    defaultLessons: 25,
    badgeBg: '#DCF5E4',
    badgeText: '#1B8746',
    emoji: '🌿',
    color: '#1B8746',
    gradient: ['#95D669', '#76C651', '#51B542'],
    lipColor: '#1640B0',
    iconKey: 'sun',
  },
  {
    id: 3,
    kind: 'hsk',
    name: 'HSK 3',
    fullName: 'HSK 3',
    subtitle: 'Trung cấp',
    defaultWords: 600,
    defaultLessons: 30,
    badgeBg: '#FDF3CE',
    badgeText: '#A16207',
    emoji: '🎋',
    color: '#B45309',
    gradient: ['#62BBFF', '#339EFF', '#1485EF'],
    lipColor: '#C2410C',
    iconKey: 'rocket',
  },
  {
    id: 4,
    kind: 'hsk',
    name: 'HSK 4',
    fullName: 'HSK 4',
    subtitle: 'Trung cao cấp',
    defaultWords: 1200,
    defaultLessons: 40,
    badgeBg: '#FDE8D3',
    badgeText: '#B45318',
    emoji: '🏯',
    color: '#C2410C',
    gradient: ['#B084FA', '#9D60F7', '#8243DB'],
    lipColor: '#6319A6',
    iconKey: 'lantern',
  },
  {
    id: 5,
    kind: 'hsk',
    name: 'HSK 5',
    fullName: 'HSK 5',
    subtitle: 'Nâng cao',
    defaultWords: 2500,
    defaultLessons: 50,
    badgeBg: '#EDE4FF',
    badgeText: '#6D28D9',
    emoji: '🐉',
    color: '#6D28D9',
    gradient: ['#FF8ABB', '#FC66A8', '#E9468E'],
    lipColor: '#0A5C56',
    iconKey: 'mountain',
  },
  {
    id: 6,
    kind: 'hsk',
    name: 'HSK 6',
    fullName: 'HSK 6',
    subtitle: 'Cao cấp',
    defaultWords: 5000,
    defaultLessons: 60,
    badgeBg: '#FCE2E6',
    badgeText: '#BE123C',
    emoji: '🏆',
    color: '#BE123C',
    gradient: ['#FFCC56', '#FFB820', '#F39C0B'],
    lipColor: '#B81339',
    iconKey: 'trophy',
  },
];

export const SPECIALTY_COURSES: CourseMeta[] = [
  {
    id: 101,
    kind: 'specialty',
    name: 'Tiếng Trung Công Xưởng',
    fullName: 'Tiếng Trung Công Xưởng',
    subtitle: 'Nhà máy',
    description:
      '90 từ vựng, mẫu câu và giao tiếp thực chiến trong nhà máy, sản xuất',
    defaultWords: 90,
    defaultLessons: 6,
    badgeBg: '#E6EDFF',
    badgeText: '#3B5BDB',
    emoji: '🏭',
    color: '#3B5BDB',
    gradient: ['#7F94AE', '#526580', '#3C4D65'],
    lipColor: '#2B384B',
    iconKey: 'factory',
  },
  {
    id: 103,
    kind: 'specialty',
    name: 'Tiếng Trung Kế Toán',
    fullName: 'Tiếng Trung Kế Toán',
    subtitle: 'Tài chính',
    description: '90 từ vựng chứng từ, thuế và giao tiếp kế toán doanh nghiệp',
    defaultWords: 90,
    defaultLessons: 6,
    badgeBg: '#E1F7E7',
    badgeText: '#16A34A',
    emoji: '📊',
    color: '#16A34A',
    gradient: ['#C026D3', '#9634F5', '#7C3AED'],
    lipColor: '#5C1EB8',
    iconKey: 'calculator',
  },
  {
    id: 102,
    kind: 'specialty',
    name: 'Tiếng Trung Xuất Nhập Khẩu (XNK)',
    fullName: 'Tiếng Trung Xuất Nhập Khẩu (XNK)',
    subtitle: 'Thương mại',
    description:
      '90 từ vựng logistics, hải quan, chứng từ và thanh toán quốc tế',
    defaultWords: 90,
    defaultLessons: 6,
    badgeBg: '#FDEFD9',
    badgeText: '#B45309',
    emoji: '🚢',
    color: '#B45309',
    gradient: ['#F59E0B', '#D05A12', '#9A3412'],
    lipColor: '#7A270B',
    iconKey: 'cargoship',
  },
];

export const ALL_COURSES: CourseMeta[] = [...HSK_COURSES, ...SPECIALTY_COURSES];

export function isSpecialtyCourse(id: number): boolean {
  return id >= 100;
}

export function getCourseMeta(id: number): CourseMeta | undefined {
  return ALL_COURSES.find((c) => c.id === id);
}

function legacyWordId(courseId: number, page: number, idx: number): number {
  return courseId * 10000 + page * 100 + idx + 1;
}

function isSpecialtyWordLearned(
  learned: Set<number>,
  realSqlId: number,
  courseId: number,
  page: number,
  idx: number
): boolean {
  return (
    learned.has(realSqlId) || learned.has(legacyWordId(courseId, page, idx))
  );
}

export function getSpecialtyCatalog(
  courseId: number,
  learned: Set<number>
): LessonCatalogItem[] {
  const lessons: SpecialtySeedLesson[] = SPECIALTY_COURSES_DATA[courseId] || [];
  return lessons.map((lesson, i) => {
    const page = i + 1;
    const learnedWords = lesson.words.filter((raw, idx) =>
      isSpecialtyWordLearned(learned, raw.id, courseId, page, idx)
    ).length;
    return {
      page,
      title: `Bài ${page}: ${lesson.title}`,
      totalWords: lesson.words.length,
      learnedWords,
    };
  });
}

export function buildSpecialtyLesson(
  courseId: number,
  page: number,
  learned: Set<number>
): LessonResponse | null {
  const lessons: SpecialtySeedLesson[] = SPECIALTY_COURSES_DATA[courseId] || [];
  const lesson = lessons[page - 1];
  if (!lesson) return null;
  const meta = getCourseMeta(courseId);
  const words: VocabWord[] = lesson.words.map((raw, idx) => ({
    id: raw.id,
    hanzi: raw.hanzi,
    pinyin: raw.pinyin,
    meaning: raw.meaning,
    example: raw.example,
    examplePinyin: raw.examplePinyin,
    translation: raw.translation,
    learned: isSpecialtyWordLearned(learned, raw.id, courseId, page, idx),
    level: meta?.name,
    orderNumber: raw.orderNumber,
  }));
  return {
    level: courseId,
    page,
    lastPage: lessons.length,
    total: lessons.reduce((sum, l) => sum + l.words.length, 0),
    learnedInLevel: lessons.reduce(
      (sum, l, i) =>
        sum +
        l.words.filter((raw, idx) =>
          isSpecialtyWordLearned(learned, raw.id, courseId, i + 1, idx)
        ).length,
      0
    ),
    lessonTitle: `Bài ${page}: ${lesson.title}`,
    words,
  };
}

export function getSpecialtyTotals(courseId: number, learned: Set<number>) {
  const catalog = getSpecialtyCatalog(courseId, learned);
  return catalog.reduce(
    (acc, c) => ({ learned: acc.learned + c.learnedWords, total: acc.total + c.totalWords }),
    { learned: 0, total: 0 }
  );
}

// Learned state for specialty words is kept on-device (no backend change).
const learnedKey = (u: UserProfile) => `mocngu.specialty.learned.v1:${u.id}:${u.username}`;

export async function loadSpecialtyLearned(user: UserProfile): Promise<Set<number>> {
  try {
    const raw = await AsyncStorage.getItem(learnedKey(user));
    const ids: number[] = raw ? JSON.parse(raw) : [];
    return new Set(ids.filter((n) => typeof n === 'number'));
  } catch {
    return new Set();
  }
}

export async function saveSpecialtyLearned(user: UserProfile, learned: Set<number>) {
  try {
    await AsyncStorage.setItem(learnedKey(user), JSON.stringify(Array.from(learned)));
  } catch {
    // best effort
  }
}

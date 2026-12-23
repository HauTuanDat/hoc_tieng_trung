import React, { memo } from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { Zen } from '../../theme';

/**
 * Text-free, 1:1 square watercolor lesson cover paintings bundled locally (0ms render).
 * Designed specifically for 60×60 – 72×72 roadmap & home lesson thumbnails so lesson
 * lists never crop multi-box text diagrams or tiny word-arrow labels.
 */

export type LessonCoverKey =
  | 'home'
  | 'family'
  | 'food'
  | 'noodles'
  | 'tea'
  | 'reading'
  | 'school'
  | 'heritage'
  | 'travel'
  | 'shopping'
  | 'health'
  | 'nature'
  | 'culture'
  | 'office'
  | 'factoryBuilding'
  | 'factoryLine'
  | 'qualitySafety'
  | 'dealContract'
  | 'seaPort'
  | 'customsGlobe'
  | 'accounting';

const COVER_SOURCES: Record<LessonCoverKey, ImageSourcePropType> = {
  home: require('../../../assets/lesson-covers/home.jpg'),
  family: require('../../../assets/lesson-covers/family.jpg'),
  food: require('../../../assets/lesson-covers/food.jpg'),
  noodles: require('../../../assets/lesson-covers/noodles.jpg'),
  tea: require('../../../assets/lesson-covers/tea.jpg'),
  reading: require('../../../assets/lesson-covers/reading.jpg'),
  school: require('../../../assets/lesson-covers/school.jpg'),
  heritage: require('../../../assets/lesson-covers/heritage.jpg'),
  travel: require('../../../assets/lesson-covers/travel.jpg'),
  shopping: require('../../../assets/lesson-covers/shopping.jpg'),
  health: require('../../../assets/lesson-covers/health.jpg'),
  nature: require('../../../assets/lesson-covers/nature.jpg'),
  culture: require('../../../assets/lesson-covers/culture.jpg'),
  office: require('../../../assets/lesson-covers/office.jpg'),
  factoryBuilding: require('../../../assets/lesson-covers/factory-building.jpg'),
  factoryLine: require('../../../assets/lesson-covers/factory-line.jpg'),
  qualitySafety: require('../../../assets/lesson-covers/quality-safety.jpg'),
  dealContract: require('../../../assets/lesson-covers/deal-contract.jpg'),
  seaPort: require('../../../assets/lesson-covers/sea-port.jpg'),
  customsGlobe: require('../../../assets/lesson-covers/customs-globe.jpg'),
  accounting: require('../../../assets/lesson-covers/accounting.jpg'),
};

const SPECIALTY_COVERS: Record<string, LessonCoverKey> = {
  // 101: Công xưởng (6 bài)
  '101:1': 'factoryBuilding',
  '101:2': 'factoryLine',
  '101:3': 'health',
  '101:4': 'qualitySafety',
  '101:5': 'factoryBuilding',
  '101:6': 'office',
  // 102: Xuất nhập khẩu (6 bài)
  '102:1': 'seaPort',
  '102:2': 'customsGlobe',
  '102:3': 'dealContract',
  '102:4': 'accounting',
  '102:5': 'shopping',
  '102:6': 'qualitySafety',
  // 103: Kế toán (6 bài)
  '103:1': 'accounting',
  '103:2': 'reading',
  '103:3': 'office',
  '103:4': 'shopping',
  '103:5': 'dealContract',
  '103:6': 'customsGlobe',
  // HSK 1 Optimized 21 Thematic Lessons (5 Stages)
  '1:1': 'home',
  '1:2': 'reading',
  '1:3': 'heritage',
  '1:4': 'family',
  '1:5': 'accounting',
  '1:6': 'nature',
  '1:7': 'office',
  '1:8': 'food',
  '1:9': 'tea',
  '1:10': 'shopping',
  '1:11': 'home',
  '1:12': 'office',
  '1:13': 'school',
  '1:14': 'reading',
  '1:15': 'dealContract',
  '1:16': 'customsGlobe',
  '1:17': 'travel',
  '1:18': 'culture',
  '1:19': 'health',
  '1:20': 'qualitySafety',
  '1:21': 'noodles',
};

const HSK_CYCLE: LessonCoverKey[] = [
  'home',
  'food',
  'family',
  'reading',
  'office',
  'tea',
  'school',
  'travel',
  'shopping',
  'heritage',
  'noodles',
  'nature',
  'health',
  'culture',
];

const KEYWORD_RULES: [RegExp, LessonCoverKey][] = [
  [/gia đình|xưng hô|bố|mẹ|anh|chị|em|爸爸|妈妈|弟弟|姐姐|妹妹|儿子|女儿|爱/, 'family'],
  [/nhà|phòng|tổ ấm|家|住|房/, 'home'],
  [/món ăn|ẩm thực|ăn|cơm|bánh|菜|吃|饭|肉|包/, 'food'],
  [/mì|sữa|trứng|牛奶|面|蛋/, 'noodles'],
  [/trà|đồ uống|uống|nước|茶|喝|水|杯/, 'tea'],
  [/công việc|công ty|văn phòng|工作|公司|办公|忙/, 'office'],
  [/trường|giáo viên|học sinh|đại học|老师|学校|学生|大学|班/, 'school'],
  [/đọc|sách|từ|ngôn ngữ|chữ|书|读|写|字|汉语/, 'reading'],
  [/du lịch|xe|tàu|đi|đến|sân bay|去|来|车|飞|火车|路|旅游/, 'travel'],
  [/mua|siêu thị|cửa hàng|tiền|买|卖|店|钱|块|商/, 'shopping'],
  [/bắc kinh|trung quốc|danh thắng|北京|中国|国|城/, 'heritage'],
  [/thời tiết|mưa|nắng|mùa|trời|天气|雨|冷|热|年|月/, 'nature'],
  [/bác sĩ|bệnh viện|sức khỏe|khỏe|医|病|药|身体/, 'health'],
  [/phim|nhạc|hát|giải trí|văn hóa|电影|唱|看|听|乐/, 'culture'],
  [/xưởng|máy|sản xuất|工厂|车间|机器/, 'factoryLine'],
  [/cảng|hàng hóa|hải quan|港口|货物|海关/, 'seaPort'],
  [/kế toán|tài chính|thuế|lợi nhuận|会计|财务|税|利润/, 'accounting'],
];

/**
 * Deterministically picks a clean, text-free watercolor cover for any lesson.
 * Adjacent lessons in the same course get distinct covers for clear visual scanning.
 */
export function pickLessonCoverKey(
  courseOrLevel: number,
  page: number,
  lessonTitle = ''
): LessonCoverKey {
  const sp = SPECIALTY_COVERS[`${courseOrLevel}:${page}`];
  if (sp) return sp;

  const text = (lessonTitle || '').toLowerCase();

  // Keep Lesson 1 of HSK 1 with the warm cottage/family scene matching Home mockup
  if (courseOrLevel === 1 && page === 1) return 'home';
  if (courseOrLevel === 1 && page === 2) return 'food';

  for (const [pattern, key] of KEYWORD_RULES) {
    if (pattern.test(text)) {
      // Avoid repeating the exact same key on consecutive pages when possible
      const prevIdx = ((courseOrLevel - 1) * 5 + Math.max(0, page - 2)) % HSK_CYCLE.length;
      if (page > 1 && HSK_CYCLE[prevIdx] === key) {
        return HSK_CYCLE[(prevIdx + 1) % HSK_CYCLE.length];
      }
      return key;
    }
  }

  const idx = ((courseOrLevel - 1) * 5 + Math.max(0, page - 1)) % HSK_CYCLE.length;
  return HSK_CYCLE[idx];
}

export function getLessonCoverSource(
  courseOrLevel: number,
  page: number,
  lessonTitle = ''
): ImageSourcePropType {
  return COVER_SOURCES[pickLessonCoverKey(courseOrLevel, page, lessonTitle)];
}

export interface LessonCoverThumbProps {
  courseOrLevel: number;
  page: number;
  title?: string;
  size?: number;
}

export const LessonCoverThumb = memo(function LessonCoverThumb({
  courseOrLevel,
  page,
  title = '',
  size = 60,
}: LessonCoverThumbProps) {
  const source = getLessonCoverSource(courseOrLevel, page, title);
  const radius = Math.round(size * 0.23);
  return (
    <View
      style={[
        styles.wrap,
        { width: size, height: size, borderRadius: radius },
      ]}
    >
      <Image source={source} style={styles.img} resizeMode="cover" />
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: Zen.paper,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
  },
  img: {
    width: '100%',
    height: '100%',
  },
});

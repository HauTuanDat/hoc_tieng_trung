import { LessonCatalogItem, LessonResponse, VocabWord } from '../types';
import { COMPLETE_HSK1_WORDS } from './hsk1CompleteCatalog';
import type { LessonCoverKey } from '../features/courses/lessonCoverArt';

export interface Hsk1StageLessonDef {
  page: number;
  stageNum: 1 | 2 | 3 | 4 | 5;
  stageLabel: string;
  title: string;
  goal: string;
  coverKey: LessonCoverKey;
  words: string[];
}

type RawBaseWord = Omit<VocabWord, 'learned'>;

/**
 * Refined beginner-friendly examples for core HSK 1 words (replaces stiff machine glosses).
 */
const NATURAL_EXAMPLE_OVERRIDES: Record<
  string,
  { example: string; examplePinyin: string; translation: string }
> = {
  你好: {
    example: '你好！认识你很高兴。',
    examplePinyin: 'Nǐ hǎo! Rènshi nǐ hěn gāoxìng.',
    translation: 'Xin chào! Rất vui được làm quen với bạn.',
  },
  爱: {
    example: '我爱我的家人。',
    examplePinyin: 'Wǒ ài wǒ de jiārén.',
    translation: 'Mình yêu gia đình của mình.',
  },
  爸爸: {
    example: '这是我爸爸。',
    examplePinyin: 'Zhè shì wǒ bàba.',
    translation: 'Đây là bố mình.',
  },
  妈妈: {
    example: '这是我妈妈。',
    examplePinyin: 'Zhè shì wǒ māma.',
    translation: 'Đây là mẹ mình.',
  },
  哥哥: {
    example: '他是我哥哥。',
    examplePinyin: 'Tā shì wǒ gēge.',
    translation: 'Anh ấy là anh trai mình.',
  },
  弟弟: {
    example: '他是我弟弟。',
    examplePinyin: 'Tā shì wǒ dìdi.',
    translation: 'Em ấy là em trai mình.',
  },
  姐姐: {
    example: '她是我姐姐。',
    examplePinyin: 'Tā shì wǒ jiějie.',
    translation: 'Chị ấy là chị gái mình.',
  },
  妹妹: {
    example: '我有一个妹妹。',
    examplePinyin: 'Wǒ yǒu yí ge mèimei.',
    translation: 'Mình có một em gái.',
  },
  包子: {
    example: '早饭我想吃包子。',
    examplePinyin: 'Zǎofàn wǒ xiǎng chī bāozi.',
    translation: 'Bữa sáng mình muốn ăn bánh bao.',
  },
  饺子: {
    example: '我们一起吃饺子吧。',
    examplePinyin: 'Wǒmen yìqǐ chī jiǎozi ba.',
    translation: 'Chúng mình cùng ăn sủi cảo nhé.',
  },
};

const STAGE_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: '🌱 Chặng 1 · Nhập môn giao tiếp',
  2: '🕒 Chặng 2 · Con số & Thời gian',
  3: '🍜 Chặng 3 · Đời sống hằng ngày',
  4: '🚆 Chặng 4 · Học tập & Di chuyển',
  5: '💬 Chặng 5 · Kết nối & Mở rộng câu',
};

/**
 * Approved Spiral Communicative HSK 1 Roadmap (i + 1):
 * 5 Stages · 21 Thematic Lessons · 308/308 Unique HSK 1 Words (13–16 words/lesson).
 */
export const HSK1_OPTIMIZED_LESSONS: Hsk1StageLessonDef[] = [
  // ───────────── CHẶNG 1: NHẬP MÔN GIAO TIẾP (Bài 1–4 · 58 từ) ─────────────
  {
    page: 1,
    stageNum: 1,
    stageLabel: STAGE_LABELS[1],
    title: 'Chào hỏi và phép lịch sự',
    goal: 'Mở lời chào, cảm ơn, xin lỗi và hỏi thăm sức khỏe ngay buổi đầu.',
    coverKey: 'home',
    words: [
      '你好', '您', '好', '吗', '很', '谢谢', '不客气',
      '对不起', '没关系', '没事', '请', '请问', '再见', '早',
    ],
  },
  {
    page: 2,
    stageNum: 1,
    stageLabel: STAGE_LABELS[1],
    title: 'Đại từ xưng hô và giới thiệu tên',
    goal: 'Tự giới thiệu tên mình, hỏi tên bạn và phân biệt số ít – số nhiều.',
    coverKey: 'reading',
    words: [
      '我', '你', '他', '她', '它', '们', '我们', '你们',
      '他们', '她们', '它们', '大家', '叫', '名字', '是', '呢',
    ],
  },
  {
    page: 3,
    stageNum: 1,
    stageLabel: STAGE_LABELS[1],
    title: 'Quốc tịch, con người và làm quen',
    goal: 'Giới thiệu quốc tịch, cách gọi lịch sự và kết bạn mới.',
    coverKey: 'heritage',
    words: [
      '人', '男', '女', '先生', '小姐', '女士', '朋友',
      '小朋友', '男朋友', '女朋友', '认识', '国', '中国', '北京',
    ],
  },
  {
    page: 4,
    stageNum: 1,
    stageLabel: STAGE_LABELS[1],
    title: 'Gia đình và người thân',
    goal: 'Kể về các thành viên trong gia đình và tình cảm người thân.',
    coverKey: 'family',
    words: [
      '家', '家人', '爸爸', '妈妈', '哥哥', '弟弟', '姐姐',
      '妹妹', '儿子', '女儿', '孩子', '爱', '有', '的',
    ],
  },

  // ───────────── CHẶNG 2: CON SỐ & THỜI GIAN (Bài 5–7 · 46 từ) ─────────────
  {
    page: 5,
    stageNum: 2,
    stageLabel: STAGE_LABELS[2],
    title: 'Con số đếm và thứ tự (0 – 1000)',
    goal: 'Đếm số lượng, đọc số phòng, số điện thoại và số thứ tự.',
    coverKey: 'accounting',
    words: [
      '零', '一', '二', '两', '三', '四', '五', '六',
      '七', '八', '九', '十', '百', '千', '第', '号',
    ],
  },
  {
    page: 6,
    stageNum: 2,
    stageLabel: STAGE_LABELS[2],
    title: 'Ngày tháng, thứ tuần và tuổi tác',
    goal: 'Hỏi đáp hôm nay thứ mấy, ngày tháng năm và hỏi tuổi.',
    coverKey: 'nature',
    words: [
      '年', '月', '日', '天', '今天', '明天', '昨天', '今年',
      '明年', '去年', '星期', '星期日', '星期天', '岁', '几',
    ],
  },
  {
    page: 7,
    stageNum: 2,
    stageLabel: STAGE_LABELS[2],
    title: 'Giờ giấc và các buổi trong ngày',
    goal: 'Xem đồng hồ, nói giờ phút và hẹn lịch sáng – trưa – chiều – tối.',
    coverKey: 'office',
    words: [
      '现在', '点', '半', '一半', '分', '分钟', '小时', '时间',
      '时候', '早上', '上午', '中午', '下午', '晚上', '白天',
    ],
  },

  // ───────────── CHẶNG 3: ĐỜI SỐNG HẰNG NGÀY (Bài 8–12 · 72 từ) ─────────────
  {
    page: 8,
    stageNum: 3,
    stageLabel: STAGE_LABELS[3],
    title: 'Món ăn ngon và ba bữa cơm',
    goal: 'Gọi tên các món ăn quen thuộc và khen đồ ăn ngon.',
    coverKey: 'food',
    words: [
      '吃', '饭', '早饭', '午饭', '晚饭', '做饭', '米饭',
      '菜', '包子', '饺子', '面包', '面条儿', '鸡蛋', '好吃',
    ],
  },
  {
    page: 9,
    stageNum: 3,
    stageLabel: STAGE_LABELS[3],
    title: 'Đồ uống, trái cây và vào nhà hàng',
    goal: 'Gọi trà, sữa, trái cây và bày tỏ món muốn dùng tại quán.',
    coverKey: 'tea',
    words: [
      '喝', '水', '茶', '牛奶', '杯子', '水果', '苹果',
      '饭店', '饭馆', '坐', '要', '想', '一点儿', '吧',
    ],
  },
  {
    page: 10,
    stageNum: 3,
    stageLabel: STAGE_LABELS[3],
    title: 'Mua sắm, tiền tệ và hỏi giá',
    goal: 'Hỏi giá bao nhiêu tiền, khen đắt – rẻ khi đi cửa hàng, siêu thị.',
    coverKey: 'shopping',
    words: [
      '买', '卖', '商店', '超市', '店', '东西', '钱', '块',
      '元', '贵', '便宜', '多少', '个', '口', '给',
    ],
  },
  {
    page: 11,
    stageNum: 3,
    stageLabel: STAGE_LABELS[3],
    title: 'Trang phục, đồ đạc và thú cưng',
    goal: 'Mô tả quần áo, bàn ghế trong phòng và thú cưng nuôi ở nhà.',
    coverKey: 'home',
    words: [
      '衣服', '穿', '件', '新', '漂亮', '大', '小',
      '房间', '桌子', '椅子', '猫', '狗', '只', '真',
    ],
  },
  {
    page: 12,
    stageNum: 3,
    stageLabel: STAGE_LABELS[3],
    title: 'Sinh hoạt, công việc và nghỉ ngơi',
    goal: 'Kể lịch trình từ lúc thức dậy, đi làm ở công ty đến giờ đi ngủ.',
    coverKey: 'office',
    words: [
      '起床', '睡', '睡觉', '休息', '忙', '晚', '工作', '公司',
      '上班', '下班', '做', '事', '住', '回', '到',
    ],
  },

  // ───────────── CHẶNG 4: HỌC TẬP & DI CHUYỂN (Bài 13–17 · 74 từ) ─────────────
  {
    page: 13,
    stageNum: 4,
    stageLabel: STAGE_LABELS[4],
    title: 'Trường lớp, thầy cô và bạn học',
    goal: 'Nói về các cấp học, thầy cô, bạn cùng lớp và giờ lên lớp.',
    coverKey: 'school',
    words: [
      '学校', '小学', '中学', '大学', '学生', '小学生', '中学生',
      '大学生', '老师', '同学', '上学', '上课', '下课', '课',
    ],
  },
  {
    page: 14,
    stageNum: 4,
    stageLabel: STAGE_LABELS[4],
    title: 'Học tiếng Trung: Nghe, nói, đọc, viết',
    goal: 'Diễn đạt 4 kỹ năng học chữ Hán, đọc sách và đi hiệu sách.',
    coverKey: 'reading',
    words: [
      '学', '学习', '汉语', '中文', '字', '汉字', '书', '本',
      '书店', '读', '读书', '写', '说', '说话', '听', '听见',
    ],
  },
  {
    page: 15,
    stageNum: 4,
    stageLabel: STAGE_LABELS[4],
    title: 'Chỉ định đây – đó và đặt câu hỏi',
    goal: 'Phân biệt cái này/cái kia và đặt câu hỏi Ai, Cái gì, Thế nào.',
    coverKey: 'dealContract',
    words: [
      '这', '这个', '这些', '那', '那个', '那些', '哪', '哪个',
      '哪些', '谁', '什么', '怎么', '怎么样', '问', '问题',
    ],
  },
  {
    page: 16,
    stageNum: 4,
    stageLabel: STAGE_LABELS[4],
    title: 'Vị trí và phương hướng quanh ta',
    goal: 'Chỉ rõ vị trí ở đâu, trên – dưới – trong – ngoài.',
    coverKey: 'customsGlobe',
    words: [
      '在', '这里', '这儿', '这边', '那里', '那儿', '那边', '哪里',
      '哪儿', '哪里 (哪儿)', '上', '下', '里', '外', '外边',
    ],
  },
  {
    page: 17,
    stageNum: 4,
    stageLabel: STAGE_LABELS[4],
    title: 'Đường đi và phương tiện giao thông',
    goal: 'Hỏi hướng trước/sau và bắt taxi, tàu hỏa, máy bay đi lại.',
    coverKey: 'travel',
    words: [
      '前', '前面', '后', '后面', '边', '去', '来',
      '车', '出租车', '火车', '火车站', '飞机', '开', '开车',
    ],
  },

  // ───────────── CHẶNG 5: KẾT NỐI & MỞ RỘNG CÂU (Bài 18–21 · 58 từ) ─────────────
  {
    page: 18,
    stageNum: 5,
    stageLabel: STAGE_LABELS[5],
    title: 'Điện thoại, máy tính và giải trí',
    goal: 'Gọi điện thoại, xem phim, nghe nhạc và chia sẻ sở thích.',
    coverKey: 'culture',
    words: [
      '喂', '电话', '打电话', '手机', '电脑', '电视', '电影', '电影院',
      '歌', '唱', '玩', '喜欢', '好看', '好听', '好玩儿',
    ],
  },
  {
    page: 19,
    stageNum: 5,
    stageLabel: STAGE_LABELS[5],
    title: 'Thời tiết và chăm sóc sức khỏe',
    goal: 'Miêu tả trời nóng/lạnh/mưa/tuyết và giao tiếp khi đi khám bệnh.',
    coverKey: 'health',
    words: [
      '天气', '冷', '热', '雨', '下雨', '雪', '医院', '医生',
      '病', '生病', '看病', '看', '看见', '见', '找',
    ],
  },
  {
    page: 20,
    stageNum: 5,
    stageLabel: STAGE_LABELS[5],
    title: 'Khả năng, phủ định và mức độ',
    goal: 'Nói việc biết làm/có thể làm, phủ định và nhấn mạnh cảm xúc.',
    coverKey: 'qualitySafety',
    words: [
      '会', '能', '可以', '不', '没', '没有', '不要', '太',
      '非常', '多', '少', '有点儿', '高兴', '觉得', '知道',
    ],
  },
  {
    page: 21,
    stageNum: 5,
    stageLabel: STAGE_LABELS[5],
    title: 'Liên kết câu và lượng từ linh hoạt',
    goal: 'Nối câu tự nhiên với Đã, Đang, Cũng, Đều, Và để nói trôi chảy.',
    coverKey: 'noodles',
    words: [
      '了', '和', '也', '都', '还', '再', '正在',
      '对', '一下', '一些', '些', '有的', '有些',
    ],
  },
];

// Build O(1) index over COMPLETE_HSK1_WORDS
const HSK1_WORD_MAP = new Map<string, RawBaseWord>();
for (const w of COMPLETE_HSK1_WORDS) {
  const ov = NATURAL_EXAMPLE_OVERRIDES[w.hanzi];
  HSK1_WORD_MAP.set(w.hanzi, ov ? { ...w, ...ov } : w);
}

// O(1) lookup of which lesson owns a given HSK 1 word
const WORD_TO_LESSON_PAGE = new Map<string, { page: number; fullTitle: string }>();
const ORDERED_HSK1_RAW_LESSONS: {
  def: Hsk1StageLessonDef;
  fullTitle: string;
  rawWords: RawBaseWord[];
}[] = [];

for (const def of HSK1_OPTIMIZED_LESSONS) {
  const fullTitle = `Bài ${def.page}: ${def.title}`;
  const rawWords: RawBaseWord[] = [];
  for (const hz of def.words) {
    const found = HSK1_WORD_MAP.get(hz);
    if (found) {
      rawWords.push(found);
      WORD_TO_LESSON_PAGE.set(hz, { page: def.page, fullTitle });
    }
  }
  ORDERED_HSK1_RAW_LESSONS.push({ def, fullTitle, rawWords });
}

export const TOTAL_OPTIMIZED_HSK1_WORDS = ORDERED_HSK1_RAW_LESSONS.reduce(
  (sum, l) => sum + l.rawWords.length,
  0
);

function isWordMarkedLearned(
  w: RawBaseWord,
  learnedIds: Set<number>,
  learnedHanzis?: Set<string>
): boolean {
  return (
    learnedIds.has(w.id) ||
    Boolean(learnedHanzis && learnedHanzis.has(w.hanzi))
  );
}

export function getHsk1LessonCoverKey(page: number): LessonCoverKey | null {
  const item = HSK1_OPTIMIZED_LESSONS[page - 1];
  return item ? item.coverKey : null;
}

export function findOptimizedHsk1LessonForWord(
  hanzi: string
): { page: number; fullTitle: string } | null {
  return WORD_TO_LESSON_PAGE.get(hanzi) || null;
}

export function buildOptimizedHsk1Catalog(
  learnedIds: Set<number>,
  learnedHanzis?: Set<string>
): LessonCatalogItem[] {
  return ORDERED_HSK1_RAW_LESSONS.map(({ def, fullTitle, rawWords }) => {
    const learnedWords = rawWords.filter((w) =>
      isWordMarkedLearned(w, learnedIds, learnedHanzis)
    ).length;
    return {
      page: def.page,
      title: fullTitle,
      totalWords: rawWords.length,
      learnedWords,
      stageLabel: def.stageLabel,
      goal: def.goal,
    };
  });
}

export function buildOptimizedHsk1Lesson(
  page: number,
  learnedIds: Set<number>,
  learnedHanzis?: Set<string>
): LessonResponse {
  const clampedPage = Math.max(
    1,
    Math.min(page, ORDERED_HSK1_RAW_LESSONS.length)
  );
  const target = ORDERED_HSK1_RAW_LESSONS[clampedPage - 1];
  let totalLearned = 0;
  for (const l of ORDERED_HSK1_RAW_LESSONS) {
    for (const w of l.rawWords) {
      if (isWordMarkedLearned(w, learnedIds, learnedHanzis)) {
        totalLearned += 1;
      }
    }
  }

  const words: VocabWord[] = target.rawWords.map((w, idx) => ({
    ...w,
    level: 'HSK 1',
    orderNumber: idx + 1,
    learned: isWordMarkedLearned(w, learnedIds, learnedHanzis),
  }));

  return {
    level: 1,
    page: clampedPage,
    lastPage: ORDERED_HSK1_RAW_LESSONS.length,
    total: TOTAL_OPTIMIZED_HSK1_WORDS,
    learnedInLevel: totalLearned,
    lessonTitle: target.fullTitle,
    words,
  };
}

export function getOptimizedHsk1LevelSummary(
  learnedIds: Set<number>,
  learnedHanzis?: Set<string>
) {
  const catalog = buildOptimizedHsk1Catalog(learnedIds, learnedHanzis);
  const learnedWords = catalog.reduce((s, c) => s + c.learnedWords, 0);
  const firstIncomplete =
    catalog.find((c) => c.learnedWords < c.totalWords) ||
    catalog[catalog.length - 1];

  return {
    level: 1,
    title: 'HSK 1',
    totalWords: TOTAL_OPTIMIZED_HSK1_WORDS,
    totalPages: catalog.length,
    learnedWords,
    activeLessonPage: firstIncomplete?.page ?? 1,
    activeLessonTitle: firstIncomplete?.title ?? 'Bài 1: Chào hỏi và phép lịch sự',
    activeLessonLearned: firstIncomplete?.learnedWords ?? 0,
    activeLessonTotal: firstIncomplete?.totalWords ?? 14,
  };
}

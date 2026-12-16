export interface Point2D {
  x: number;
  y: number;
}

export interface GuidedCharacterSpec {
  hanzi: string;
  pinyin: string;
  meaning: string;
  // Coordinates normalized for 240x240 Mi-Zi-Ge canvas (scaled 1:1 from Desktop 280x280 templates)
  strokes: Point2D[][];
}

const S = 240 / 280;
const pt = (x280: number, y280: number): Point2D => ({
  x: Math.round(x280 * S * 10) / 10,
  y: Math.round(y280 * S * 10) / 10,
});

// Ported directly from Desktop Views/HandwritingPracticeView.xaml.cs + foundational HSK 1 characters
export const GUIDED_STROKE_CHARACTERS: GuidedCharacterSpec[] = [
  {
    hanzi: '一',
    pinyin: 'yī',
    meaning: 'một',
    strokes: [[pt(54, 146), pt(226, 135)]],
  },
  {
    hanzi: '二',
    pinyin: 'èr',
    meaning: 'hai',
    strokes: [
      [pt(84, 93), pt(196, 87)],
      [pt(50, 192), pt(230, 181)],
    ],
  },
  {
    hanzi: '三',
    pinyin: 'sān',
    meaning: 'ba',
    strokes: [
      [pt(79, 76), pt(202, 69)],
      [pt(94, 133), pt(186, 128)],
      [pt(46, 208), pt(234, 196)],
    ],
  },
  {
    hanzi: '十',
    pinyin: 'shí',
    meaning: 'mười',
    strokes: [
      [pt(54, 121), pt(227, 111)],
      [pt(141, 47), pt(136, 230)],
    ],
  },
  {
    hanzi: '人',
    pinyin: 'rén',
    meaning: 'người',
    strokes: [
      [pt(144, 50), pt(137, 112), pt(109, 170), pt(53, 221)],
      [pt(138, 109), pt(166, 158), pt(223, 219)],
    ],
  },
  {
    hanzi: '大',
    pinyin: 'dà',
    meaning: 'lớn, to',
    strokes: [
      [pt(56, 114), pt(224, 106)],
      [pt(140, 46), pt(134, 126), pt(104, 182), pt(52, 226)],
      [pt(140, 122), pt(176, 176), pt(228, 224)],
    ],
  },
  {
    hanzi: '口',
    pinyin: 'kǒu',
    meaning: 'miệng',
    strokes: [
      [pt(76, 82), pt(84, 205)],
      [pt(76, 82), pt(207, 75), pt(193, 195)],
      [pt(84, 197), pt(193, 192)],
    ],
  },
  {
    hanzi: '木',
    pinyin: 'mù',
    meaning: 'cây, gỗ',
    strokes: [
      [pt(52, 105), pt(228, 97)],
      [pt(143, 45), pt(138, 235)],
      [pt(135, 106), pt(104, 155), pt(52, 198)],
      [pt(143, 108), pt(174, 155), pt(224, 197)],
    ],
  },
  {
    hanzi: '土',
    pinyin: 'tǔ',
    meaning: 'đất',
    strokes: [
      [pt(78, 118), pt(202, 110)],
      [pt(140, 52), pt(140, 204)],
      [pt(46, 206), pt(234, 198)],
    ],
  },
  {
    hanzi: '王',
    pinyin: 'wáng',
    meaning: 'vua, họ Vương',
    strokes: [
      [pt(74, 72), pt(206, 66)],
      [pt(86, 136), pt(194, 130)],
      [pt(140, 70), pt(140, 204)],
      [pt(48, 206), pt(232, 198)],
    ],
  },
];

// Standard CJK stroke counts for core HSK vocabulary characters (unique keys)
const HSK_STROKE_COUNTS: Record<string, number> = {
  // 1-2 strokes
  一: 1, 乙: 1,
  二: 2, 十: 2, 人: 2, 八: 2, 入: 2, 儿: 2, 九: 2, 几: 2, 了: 2, 七: 2, 力: 2, 又: 2, 厂: 2,
  // 3 strokes
  三: 3, 口: 3, 大: 3, 小: 3, 山: 3, 土: 3, 工: 3, 女: 3, 子: 3, 习: 3, 上: 3, 下: 3, 个: 3, 么: 3, 久: 3, 千: 3, 万: 3, 门: 3, 飞: 3, 马: 3, 也: 3, 才: 3, 丈: 3, 寸: 3, 己: 3, 已: 3, 广: 3, 卫: 3, 乡: 3,
  // 4 strokes
  木: 4, 王: 4, 天: 4, 日: 4, 月: 4, 水: 4, 火: 4, 中: 4, 少: 4, 不: 4, 太: 4, 五: 4, 六: 4, 今: 4, 什: 4, 元: 4, 公: 4, 分: 4, 友: 4, 双: 4, 心: 4, 手: 4, 文: 4, 方: 4, 比: 4, 毛: 4, 气: 4, 牛: 4, 车: 4, 风: 4, 书: 4, 见: 4, 贝: 4, 长: 4, 从: 4, 办: 4, 为: 4, 队: 4, 认: 4, 午: 4, 区: 4, 斤: 4, 化: 4, 专: 4, 云: 4, 艺: 4,
  // 5 strokes
  四: 5, 生: 5, 白: 5, 电: 5, 田: 5, 目: 5, 石: 5, 禾: 5, 立: 5, 包: 5, 北: 5, 半: 5, 去: 5, 右: 5, 左: 5, 号: 5, 叫: 5, 可: 5, 外: 5, 奶: 5, 他: 5, 它: 5, 们: 5, 写: 5, 出: 5, 冬: 5, 加: 5, 发: 5, 只: 5, 兄: 5, 台: 5, 对: 5, 布: 5, 平: 5, 打: 5, 本: 5, 正: 5, 母: 5, 民: 5, 永: 5, 用: 5, 边: 5, 东: 5, 鸟: 5, 让: 5, 记: 5, 讨: 5, 业: 5, 节: 5, 术: 5, 汉: 5, 头: 5, 必: 5, 市: 5, 主: 5,
  // 6 strokes
  百: 6, 吃: 6, 她: 6, 好: 6, 多: 6, 妈: 6, 老: 6, 师: 6, 欢: 6, 米: 6, 买: 6, 在: 6, 有: 6, 会: 6, 同: 6, 名: 6, 后: 6, 回: 6, 因: 6, 地: 6, 场: 6, 字: 6, 年: 6, 成: 6, 早: 6, 机: 6, 次: 6, 此: 6, 死: 6, 江: 6, 汤: 6, 红: 6, 级: 6, 肉: 6, 自: 6, 色: 6, 行: 6, 西: 6, 那: 6, 问: 6, 羊: 6, 衣: 6, 岁: 6, 刚: 6, 休: 6, 件: 6, 先: 6, 共: 6, 关: 6, 兴: 6, 再: 6, 农: 6, 动: 6, 华: 6, 安: 6, 忙: 6, 收: 6, 朵: 6, 考: 6, 讲: 6, 达: 6, 过: 6,
  // 7 strokes
  你: 7, 弟: 7, 饭: 7, 块: 7, 我: 7, 男: 7, 花: 7, 听: 7, 坐: 7, 声: 7, 找: 7, 把: 7, 时: 7, 来: 7, 条: 7, 没: 7, 汽: 7, 冷: 7, 别: 7, 医: 7, 吧: 7, 告: 7, 员: 7, 完: 7, 快: 7, 忘: 7, 近: 7, 远: 7, 还: 7, 这: 7, 进: 7, 里: 7, 身: 7, 鸡: 7, 住: 7, 纸: 7, 体: 7, 位: 7, 低: 7, 何: 7, 作: 7, 但: 7, 努: 7, 助: 7, 吹: 7, 园: 7, 步: 7, 每: 7, 求: 7, 沙: 7, 社: 7, 词: 7, 识: 7, 诉: 7, 走: 7, 连: 7, 迎: 7, 运: 7, 间: 7,
  // 8 strokes
  爸: 8, 呢: 8, 姐: 8, 妹: 8, 学: 8, 卖: 8, 苹: 8, 果: 8, 朋: 8, 国: 8, 店: 8, 房: 8, 明: 8, 杯: 8, 知: 8, 狗: 8, 玩: 8, 现: 8, 画: 8, 的: 8, 和: 8, 咖: 8, 事: 8, 些: 8, 京: 8, 服: 8, 雨: 8, 鱼: 8, 视: 8, 到: 8, 刷: 8, 刻: 8, 周: 8, 味: 8, 呼: 8, 命: 8, 夜: 8, 奇: 8, 定: 8, 宜: 8, 实: 8, 往: 8, 念: 8, 性: 8, 怪: 8, 所: 8, 拉: 8, 拍: 8, 放: 8, 易: 8, 林: 8, 板: 8, 河: 8, 法: 8, 泳: 8, 注: 8, 物: 8, 直: 8, 空: 8, 经: 8, 练: 8, 育: 8, 表: 8, 话: 8, 试: 8, 姓: 8, 金: 8, 青: 8, 非: 8,
  // 9 strokes
  茶: 9, 亮: 9, 面: 9, 庭: 9, 是: 9, 星: 9, 春: 9, 昨: 9, 看: 9, 秋: 9, 穿: 9, 客: 9, 室: 9, 孩: 9, 帮: 9, 思: 9, 急: 9, 怎: 9, 指: 9, 故: 9, 树: 9, 洗: 9, 活: 9, 点: 9, 美: 9, 要: 9, 说: 9, 语: 9, 送: 9, 重: 9, 钟: 9, 香: 9, 食: 9, 差: 9, 贵: 9, 统: 9, 信: 9, 便: 9, 保: 9, 南: 9, 响: 9, 哪: 9, 城: 9, 度: 9, 建: 9, 待: 9, 很: 9, 律: 9, 总: 9, 持: 9, 段: 9, 洲: 9, 济: 9, 洁: 9, 界: 9, 科: 9, 种: 9, 胖: 9, 草: 9, 药: 9, 觉: 9, 计: 9, 订: 9, 选: 9, 除: 9, 院: 9, 音: 9, 页: 9,
  // 10 strokes
  拿: 10, 家: 10, 哥: 10, 校: 10, 爱: 10, 钱: 10, 请: 10, 读: 10, 课: 10, 谁: 10, 高: 10, 候: 10, 借: 10, 准: 10, 凉: 10, 原: 10, 哭: 10, 夏: 10, 容: 10, 宾: 10, 展: 10, 席: 10, 座: 10, 弱: 10, 息: 10, 旅: 10, 旁: 10, 桌: 10, 桃: 10, 病: 10, 真: 10, 眠: 10, 站: 10, 笑: 10, 笔: 10, 脑: 10, 能: 10, 起: 10, 都: 10, 酒: 10, 铁: 10, 难: 10, 饿: 10, 倒: 10, 值: 10, 健: 10, 剧: 10, 害: 10, 换: 10, 根: 10, 格: 10, 流: 10, 海: 10, 消: 10, 热: 10, 特: 10, 班: 10, 留: 10, 破: 10, 紧: 10, 航: 10, 被: 10, 谈: 10, 通: 10, 速: 10, 造: 10, 部: 10, 预: 10, 顾: 10, 验: 10,
  // 11 strokes
  菜: 11, 猫: 11, 啤: 11, 做: 11, 唱: 11, 晚: 11, 晨: 11, 票: 11, 累: 11, 绿: 11, 船: 11, 蛋: 11, 猪: 11, 球: 11, 理: 11, 甜: 11, 眼: 11, 着: 11, 教: 11, 掉: 11, 接: 11, 推: 11, 敢: 11, 望: 11, 梨: 11, 深: 11, 清: 11, 渐: 11, 情: 11, 惜: 11, 惊: 11, 惯: 11, 萄: 11, 馆: 11, 假: 11, 停: 11, 啡: 11, 商: 11, 基: 11, 堂: 11, 常: 11, 康: 11, 得: 11, 排: 11, 断: 11, 族: 11, 章: 11, 第: 11, 笨: 11, 脚: 11, 脱: 11, 脸: 11, 菊: 11, 袋: 11, 逛: 11, 银: 11, 雪: 11, 黄: 11,
  // 12 strokes
  街: 12, 谢: 12, 喜: 12, 喝: 12, 期: 12, 椅: 12, 跑: 12, 超: 12, 越: 12, 黑: 12, 晴: 12, 最: 12, 替: 12, 棉: 12, 游: 12, 渴: 12, 温: 12, 湖: 12, 湿: 12, 滑: 12, 短: 12, 程: 12, 答: 12, 等: 12, 舒: 12, 落: 12, 葡: 12, 装: 12, 遍: 12, 道: 12, 博: 12, 厨: 12, 善: 12, 喊: 12, 喂: 12, 寒: 12, 富: 12, 帽: 12, 提: 12, 握: 12, 散: 12, 景: 12, 智: 12, 棵: 12, 森: 12, 然: 12, 牌: 12, 琴: 12, 痛: 12, 登: 12, 确: 12, 窗: 12, 羡: 12, 联: 12, 脾: 12, 遇: 12,
  // 13 strokes
  解: 13, 新: 13, 想: 13, 意: 13, 感: 13, 路: 13, 跳: 13, 跟: 13, 错: 13, 零: 13, 蓝: 13, 楚: 13, 楼: 13, 满: 13, 照: 13, 碗: 13, 筷: 13, 简: 13, 腿: 13, 催: 13, 傻: 13, 嗓: 13, 填: 13, 微: 13, 数: 13, 暖: 13, 暗: 13, 源: 13, 矮: 13, 福: 13, 禁: 13, 慕: 14, 诚: 8, 输: 13, 辞: 13, 鼓: 13,
  // 14+ strokes
  睡: 14, 算: 14, 管: 14, 舞: 14, 慢: 14, 演: 14, 漂: 14, 赛: 14, 静: 14, 歌: 14, 鼻: 14, 墙: 14, 察: 14, 摘: 14, 摔: 14, 敲: 14, 熊: 14, 瘦: 14, 稳: 14, 精: 14, 赚: 14, 辣: 14,
  懂: 15, 影: 15, 鞋: 15, 题: 15, 颜: 15, 德: 15, 熟: 15, 躺: 15, 播: 15, 撞: 15, 篇: 15, 糊: 15, 靠: 15,
  餐: 16, 激: 16, 整: 16, 醒: 16, 嘴: 16, 器: 16, 镜: 16, 糖: 16, 糕: 16,
  擦: 17, 戴: 17, 赢: 17, 藏: 17,
  翻: 18,
};

export function getExpectedStrokeCount(char: string): number | null {
  return HSK_STROKE_COUNTS[char] ?? null;
}

export function getGuidedTemplate(char: string): GuidedCharacterSpec | null {
  return GUIDED_STROKE_CHARACTERS.find((c) => c.hanzi === char) || null;
}

export function parseSvgPathPoints(pathStr: string): Point2D[] {
  const tokens = pathStr.match(/-?\d+(?:\.\d+)?/g);
  if (!tokens || tokens.length < 2) return [];
  const pts: Point2D[] = [];
  for (let i = 0; i + 1 < tokens.length; i += 2) {
    pts.push({ x: parseFloat(tokens[i]), y: parseFloat(tokens[i + 1]) });
  }
  return pts;
}

export function pointsToSvgPolyline(pts: Point2D[]): string {
  if (pts.length === 0) return '';
  return pts
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function measurePathLength(points: Point2D[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += dist(points[i], points[i - 1]);
  }
  return len;
}

function resamplePoints(points: Point2D[], totalLength: number, n = 13): Point2D[] {
  if (points.length === 0) return [];
  if (points.length === 1 || totalLength <= 0.001) {
    return Array.from({ length: n }, () => points[0]);
  }
  const samples: Point2D[] = new Array(n);
  samples[0] = points[0];
  samples[n - 1] = points[points.length - 1];

  let seg = 1;
  let traveled = 0;
  let segLen = dist(points[1], points[0]);

  for (let i = 1; i < n - 1; i++) {
    const target = (totalLength * i) / (n - 1);
    while (seg < points.length - 1 && traveled + segLen < target) {
      traveled += segLen;
      seg++;
      segLen = dist(points[seg], points[seg - 1]);
    }
    const ratio = segLen > 0.0001 ? (target - traveled) / segLen : 0;
    const p0 = points[seg - 1];
    const p1 = points[seg];
    samples[i] = {
      x: p0.x + (p1.x - p0.x) * ratio,
      y: p0.y + (p1.y - p0.y) * ratio,
    };
  }
  return samples;
}

/**
 * Port of Desktop HandwritingPracticeView.MatchesStroke tuned for 240x240 touch finger input
 */
export function matchesGuidedStroke(
  input: Point2D[],
  template: Point2D[]
): { ok: boolean; hint: string } {
  const inputLen = measurePathLength(input);
  const tplLen = measurePathLength(template);

  if (input.length < 2 || inputLen < 12) {
    return {
      ok: false,
      hint: 'Nét vẽ quá ngắn. Hãy đặt ngón tay tại chấm tròn xanh và kéo hết nét.',
    };
  }
  if (inputLen < tplLen * 0.52 || inputLen > tplLen * 1.75) {
    return {
      ok: false,
      hint:
        inputLen < tplLen * 0.52
          ? 'Nét hơi ngắn so với chữ mẫu. Hãy kéo dài nét theo đường chấm xanh.'
          : 'Nét hơi dài quá khung mẫu. Hãy dừng bút đúng cuối đường chấm xanh.',
    };
  }

  const startErr = dist(input[0], template[0]);
  const endErr = dist(input[input.length - 1], template[template.length - 1]);
  const reverseStartErr = dist(
    input[0],
    template[template.length - 1]
  );

  if (startErr > 42) {
    if (reverseStartErr <= 34) {
      return {
        ok: false,
        hint: 'Ngược chiều bút! Hãy bắt đầu đặt bút từ chấm tròn màu xanh (trái sang phải, trên xuống dưới).',
      };
    }
    return {
      ok: false,
      hint: 'Điểm đặt bút chưa đúng vị trí. Hãy đặt ngón tay ngay chấm tròn xanh.',
    };
  }
  if (endErr > 44) {
    return {
      ok: false,
      hint: 'Điểm kết thúc nét lệch khỏi mẫu. Hãy kéo theo đường đứt nét màu xanh.',
    };
  }

  const actual = resamplePoints(input, inputLen);
  const expected = resamplePoints(template, tplLen);
  let sumD = 0;
  let maxD = 0;
  for (let i = 0; i < actual.length; i++) {
    const d = dist(actual[i], expected[i]);
    sumD += d;
    if (d > maxD) maxD = d;
  }
  const avgD = sumD / actual.length;

  if (avgD <= 27 && maxD <= 52) {
    return { ok: true, hint: 'Chuẩn hướng và vị trí nét!' };
  }
  return {
    ok: false,
    hint: 'Đường nét hơi lệch mẫu. Hãy viết sát theo đường dẫn màu xanh nhé.',
  };
}

export interface HandwritingEvaluation {
  passed: boolean;
  score: number;
  drawnStrokes: number;
  expectedStrokes: number | null;
  feedback: string;
}

/**
 * Evaluates stroke count, ink coverage, bounding-box proportion, and center balance on 240x240 Mi-Zi-Ge
 */
export function evaluateCharacterHandwriting(
  char: string,
  strokePaths: string[],
  canvasSize = 240
): HandwritingEvaluation {
  const parsedStrokes = strokePaths
    .map(parseSvgPathPoints)
    .filter((pts) => pts.length >= 2 && measurePathLength(pts) >= 9);

  const drawn = parsedStrokes.length;
  const expected = getExpectedStrokeCount(char);

  if (drawn === 0) {
    return {
      passed: false,
      score: 0,
      drawnStrokes: 0,
      expectedStrokes: expected,
      feedback: 'Hãy viết các nét chữ vào giữa ô Mễ Tự Cách trước khi chấm.',
    };
  }

  let minX = canvasSize;
  let maxX = 0;
  let minY = canvasSize;
  let maxY = 0;
  let sumX = 0;
  let sumY = 0;
  let ptCount = 0;
  let totalInk = 0;

  for (const pts of parsedStrokes) {
    totalInk += measurePathLength(pts);
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      sumX += p.x;
      sumY += p.y;
      ptCount++;
    }
  }

  if (totalInk < 45) {
    return {
      passed: false,
      score: 25,
      drawnStrokes: drawn,
      expectedStrokes: expected,
      feedback: 'Nét chữ quá ngắn hoặc nhỏ. Hãy viết rõ từng nét trong ô nhé.',
    };
  }

  // 1. Stroke Count Evaluation (50 points)
  let strokeScore = 44;
  let strokeNote = `Đã viết ${drawn} nét`;

  if (expected !== null) {
    const diff = drawn - expected;
    const absDiff = Math.abs(diff);

    if (expected >= 3 && drawn < Math.max(2, expected - 2)) {
      return {
        passed: false,
        score: Math.max(20, Math.round((drawn / expected) * 55)),
        drawnStrokes: drawn,
        expectedStrokes: expected,
        feedback: `Chữ «${char}» chuẩn gồm ${expected} nét (bạn mới viết ${drawn} nét). Hãy viết bổ sung đủ nét nhé!`,
      };
    }

    if (drawn > expected + 3) {
      return {
        passed: false,
        score: 48,
        drawnStrokes: drawn,
        expectedStrokes: expected,
        feedback: `Chữ «${char}» chuẩn gồm ${expected} nét (bạn viết ${drawn} nét, thừa ${diff} nét). Hãy bấm Xóa để viết gọn lại nhé!`,
      };
    }

    if (absDiff === 0) {
      strokeScore = 50;
      strokeNote = `Đúng chuẩn ${expected}/${expected} nét`;
    } else if (absDiff === 1) {
      strokeScore = 40;
      strokeNote =
        diff < 0
          ? `Gần đủ nét (${drawn}/${expected} nét — có thể bạn nối liền 2 nét)`
          : `Hơi dư 1 nét nhỏ (${drawn}/${expected} nét)`;
    } else {
      strokeScore = 30;
      strokeNote = `Lệch số nét (${drawn}/${expected} nét chuẩn)`;
    }
  }

  // 2. Spatial Proportion & Center Balance on Mi-Zi-Ge (50 points)
  const boxW = maxX - minX;
  const boxH = maxY - minY;
  const maxSpan = Math.max(boxW, boxH) / canvasSize;
  const centerX = ptCount > 0 ? sumX / ptCount : canvasSize / 2;
  const centerY = ptCount > 0 ? sumY / ptCount : canvasSize / 2;
  const dx = (centerX - canvasSize / 2) / canvasSize;
  const dy = (centerY - canvasSize / 2) / canvasSize;
  const centerDist = Math.hypot(dx, dy);

  let sizeScore = 25;
  let layoutHint = '';

  if (maxSpan < 0.28) {
    sizeScore = 13;
    layoutHint = 'Chữ hơi nhỏ, hãy mở rộng nét thoáng hơn.';
  } else if (maxSpan > 0.94) {
    sizeScore = 18;
    layoutHint = 'Chữ hơi sát mép khung ngoài.';
  } else {
    sizeScore = 25;
  }

  let balanceScore = 25;
  if (centerDist > 0.16) {
    balanceScore = Math.max(10, Math.round(25 - (centerDist - 0.1) * 75));
    const horiz = dx < -0.11 ? 'trái' : dx > 0.11 ? 'phải' : '';
    const vert = dy < -0.11 ? 'trên' : dy > 0.11 ? 'dưới' : '';
    const dir = [vert, horiz].filter(Boolean).join(' bên ');
    if (dir && !layoutHint) {
      layoutHint = `Chữ hơi lệch về phía ${dir}, hãy căn vào tâm chữ thập.`;
    }
  }

  const totalScore = Math.min(
    100,
    Math.max(0, strokeScore + sizeScore + balanceScore)
  );
  const passed = totalScore >= 60;
  const summaryFeedback = layoutHint
    ? `${strokeNote} (${totalScore}/100 điểm) · ${layoutHint}`
    : `${strokeNote} · Bố cục cân đối giữa tâm ô (${totalScore}/100 điểm)!`;

  return {
    passed,
    score: totalScore,
    drawnStrokes: drawn,
    expectedStrokes: expected,
    feedback: summaryFeedback,
  };
}

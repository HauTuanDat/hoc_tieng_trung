import { HANZI_GLYPH_SIGNATURES } from '../data/hanziGlyphSignatures';

export interface Point2D {
  x: number;
  y: number;
}

export interface GuidedCharacterSpec {
  hanzi: string;
  pinyin: string;
  meaning: string;
  // Coordinates normalized for 240x240 Mi-Zi-Ge canvas
  strokes: Point2D[][];
}

const S = 240 / 280;
const pt = (x280: number, y280: number): Point2D => ({
  x: Math.round(x280 * S * 10) / 10,
  y: Math.round(y280 * S * 10) / 10,
});
const mpt = (pairs: [number, number][]): Point2D[] =>
  pairs.map(([x, y]) => ({ x, y }));

// Ported from Desktop Views/HandwritingPracticeView.xaml.cs + 20 foundational HSK 1 MakeMeAHanzi templates (30 chars total)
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
  {
    hanzi: '小',
    pinyin: 'xiǎo',
    meaning: 'nhỏ, bé',
    strokes: [
      mpt([[113.4, 29.8], [123, 83.2], [123.8, 189.8], [107.6, 195], [83.9, 184.7]]),
      mpt([[65.6, 99.4], [59.5, 116], [39.8, 146.7]]),
      mpt([[166.2, 95.2], [187.5, 111.3], [206, 138]]),
    ],
  },
  {
    hanzi: '山',
    pinyin: 'shān',
    meaning: 'núi',
    strokes: [
      mpt([[110.6, 35.6], [123, 46.9], [120.5, 155.9]]),
      mpt([[45.9, 117.7], [56, 131.2], [54.6, 181.4], [134.8, 164.8], [184.7, 155.4]]),
      mpt([[189.8, 96.1], [199, 109.5], [187, 197.6]]),
    ],
  },
  {
    hanzi: '工',
    pinyin: 'gōng',
    meaning: 'công việc',
    strokes: [
      mpt([[69.4, 62.3], [120, 60.9], [180.2, 52.3]]),
      mpt([[113.7, 68.7], [125.2, 76.6], [115.3, 159.4]]),
      mpt([[24.8, 170.4], [99.4, 168.5], [222.2, 169.5]]),
    ],
  },
  {
    hanzi: '女',
    pinyin: 'nǚ',
    meaning: 'nữ, phụ nữ',
    strokes: [
      mpt([[103.6, 21.1], [106.2, 76.6], [85.5, 138.5], [158.2, 180], [184.5, 208.4]]),
      mpt([[147.2, 87.4], [137.6, 137.3], [105.9, 176.2], [55.8, 197.3]]),
      mpt([[16.4, 112.5], [89.8, 107.8], [222.7, 103.6]]),
    ],
  },
  {
    hanzi: '子',
    pinyin: 'zǐ',
    meaning: 'con, trẻ',
    strokes: [
      mpt([[68.9, 44.3], [108.3, 42.9], [158.2, 39.4], [125.6, 76.4]]),
      mpt([[110.6, 73.1], [128.9, 149.3], [122.6, 195.9], [82.7, 189.1]]),
      mpt([[27.9, 116], [96.1, 112.5], [219.6, 112]]),
    ],
  },
  {
    hanzi: '上',
    pinyin: 'shàng',
    meaning: 'trên, lên',
    strokes: [
      mpt([[104.5, 27.9], [116.7, 38.9], [110.6, 179.1]]),
      mpt([[124.5, 105.9], [147, 100.1], [180, 94.7]]),
      mpt([[31.4, 189.4], [107.3, 186.8], [218.4, 187.7]]),
    ],
  },
  {
    hanzi: '下',
    pinyin: 'xià',
    meaning: 'dưới, xuống',
    strokes: [
      mpt([[26.5, 51.1], [103.1, 45.5], [216.6, 44.5]]),
      mpt([[114.1, 51.3], [121.6, 98.7], [119.5, 211.4]]),
      mpt([[130.1, 89.3], [151.2, 101.7], [175.3, 122.6]]),
    ],
  },
  {
    hanzi: '中',
    pinyin: 'zhōng',
    meaning: 'ở giữa, Trung',
    strokes: [
      mpt([[45.5, 70.8], [55.3, 81.3], [69.1, 135.2]]),
      mpt([[61.4, 72.4], [168.5, 60.7], [182.1, 71.2], [164.5, 106.4]]),
      mpt([[74.1, 128.9], [161.5, 115.1], [180, 117.7]]),
      mpt([[105.2, 18], [120.2, 27.9], [117, 213.3]]),
    ],
  },
  {
    hanzi: '天',
    pinyin: 'tiān',
    meaning: 'trời, ngày',
    strokes: [
      mpt([[76.4, 47.3], [153.3, 37.3], [170.4, 36.6]]),
      mpt([[42, 112.3], [121.6, 102.7], [196.6, 100.3]]),
      mpt([[102.7, 55.3], [109.2, 117], [79.7, 173.9], [31.4, 196.2]]),
      mpt([[118.4, 109.9], [139.7, 147.7], [180.7, 192.7], [222, 202.7]]),
    ],
  },
  {
    hanzi: '日',
    pinyin: 'rì',
    meaning: 'mặt trời, ngày',
    strokes: [
      mpt([[66.6, 50.6], [76.9, 66.3], [70.8, 194.5]]),
      mpt([[84.1, 56.2], [148.8, 46.2], [161.7, 55.1], [161.2, 202.3]]),
      mpt([[83.7, 114.1], [125.2, 109.7], [136.2, 109.9]]),
      mpt([[79.7, 186.1], [137.1, 176.5], [148.1, 177.4]]),
    ],
  },
  {
    hanzi: '月',
    pinyin: 'yuè',
    meaning: 'mặt trăng, tháng',
    strokes: [
      mpt([[79.5, 29.8], [90.2, 92.8], [69.4, 171.3], [34, 207]]),
      mpt([[97.3, 31.9], [148.6, 24.4], [159.6, 33.3], [160.1, 189.1], [126.1, 186.6]]),
      mpt([[97.7, 83.9], [125.4, 78.3], [137.8, 78.8]]),
      mpt([[93.5, 124.7], [125.4, 118.6], [137.8, 119.1]]),
    ],
  },
  {
    hanzi: '水',
    pinyin: 'shuǐ',
    meaning: 'nước',
    strokes: [
      mpt([[110.9, 20.2], [119.1, 104.3], [113.7, 201.1], [83.9, 188]]),
      mpt([[34.5, 95.9], [89.3, 92.6], [65.6, 149.8], [26.5, 185.2]]),
      mpt([[172.7, 51.1], [169, 74.3], [138.3, 105]]),
      mpt([[126.3, 93.8], [170.9, 147.4], [232, 167.6]]),
    ],
  },
  {
    hanzi: '火',
    pinyin: 'huǒ',
    meaning: 'lửa',
    strokes: [
      mpt([[50.6, 85.8], [70.1, 107.8], [74.1, 119.3]]),
      mpt([[167.3, 66.1], [163.1, 88.6], [137.6, 109.5]]),
      mpt([[102.2, 29.8], [114.4, 107.1], [86.2, 178.6], [40.8, 202.5]]),
      mpt([[120.2, 123], [161.5, 181.2], [218.9, 205.1]]),
    ],
  },
  {
    hanzi: '手',
    pinyin: 'shǒu',
    meaning: 'tay',
    strokes: [
      mpt([[163.1, 28.8], [118.1, 36.8], [73.6, 49.2]]),
      mpt([[74.8, 79], [120.7, 75.5], [164.1, 68]]),
      mpt([[26, 126.1], [92.6, 119.5], [217, 114.4]]),
      mpt([[111.1, 44.5], [130.5, 145.1], [121.9, 200.2], [87.2, 192]]),
    ],
  },
  {
    hanzi: '心',
    pinyin: 'xīn',
    meaning: 'tim, tấm lòng',
    strokes: [
      mpt([[43.4, 102.7], [41.2, 123.8], [31.2, 155.6]]),
      mpt([[71.7, 100.1], [93.8, 146.7], [148.6, 168], [183.8, 156.1], [162, 118.8]]),
      mpt([[99.6, 54.6], [121.9, 74.8], [127, 85.8]]),
      mpt([[178.4, 68.7], [196.4, 80.2], [214.5, 103.8]]),
    ],
  },
  {
    hanzi: '田',
    pinyin: 'tián',
    meaning: 'ruộng',
    strokes: [
      mpt([[39.4, 63.3], [52.7, 79], [66.8, 181.9]]),
      mpt([[54.8, 66.1], [180.5, 52.7], [192.9, 62.3], [169.7, 185.6]]),
      mpt([[81.1, 119.1], [140.9, 110.9], [155.9, 111.8]]),
      mpt([[109.7, 68.4], [117.9, 74.5], [113.4, 157.5]]),
      mpt([[71.5, 170.9], [141.6, 160.3], [163.1, 160.1]]),
    ],
  },
  {
    hanzi: '目',
    pinyin: 'mù',
    meaning: 'mắt',
    strokes: [
      mpt([[65.9, 41.5], [75.2, 59.8], [72.2, 193.1]]),
      mpt([[79.2, 44.3], [149.1, 35.9], [161, 45.5], [160.1, 185.2]]),
      mpt([[81.6, 94.2], [120.9, 86.2], [135.5, 86.2]]),
      mpt([[81.1, 130.8], [126.6, 123.8], [136.2, 124.5]]),
      mpt([[78.5, 182.6], [135, 173.4], [146.7, 175.8]]),
    ],
  },
  {
    hanzi: '白',
    pinyin: 'bái',
    meaning: 'trắng',
    strokes: [
      mpt([[105.2, 21.3], [99.1, 55.1], [73.1, 85.3]]),
      mpt([[43.1, 85.8], [55.3, 100.5], [68.4, 190.3]]),
      mpt([[55.1, 87.2], [168.5, 75.5], [183.8, 85.3], [162.9, 199.9]]),
      mpt([[67.3, 132.4], [133.6, 125.4], [145.3, 127.7]]),
      mpt([[72.9, 175.8], [137.1, 173.4], [153.5, 173.2]]),
    ],
  },
  {
    hanzi: '生',
    pinyin: 'shēng',
    meaning: 'sinh, sống',
    strokes: [
      mpt([[70.1, 60], [65.4, 101.5], [40.1, 131]]),
      mpt([[75, 99.8], [117.7, 95.6], [175.8, 86.5]]),
      mpt([[79.2, 144.1], [130.8, 140.2], [164.8, 134.8]]),
      mpt([[113.9, 18.8], [126.1, 33], [116.7, 188.9]]),
      mpt([[33, 201.8], [96.3, 197.3], [216.3, 194.5]]),
    ],
  },
  {
    hanzi: '好',
    pinyin: 'hǎo',
    meaning: 'tốt, khỏe',
    strokes: [
      mpt([[66.1, 26.2], [50.6, 135.7], [99.4, 179.8]]),
      mpt([[91.4, 80.6], [79.2, 151.2], [32.1, 188.2]]),
      mpt([[13.8, 103.8], [52, 100], [89.1, 93.5]]),
      mpt([[115.5, 57.2], [174.1, 47.8], [155.4, 85.3]]),
      mpt([[143.7, 86.7], [166.6, 143.2], [157.5, 197.1], [129.1, 191]]),
      mpt([[105.2, 120.9], [165, 115], [225, 114.4]]),
    ],
  },
];

/**
 * Authoritative stroke count across 3,183 Hanzi characters (100% of HSK 1–6 + 270 Specialty words + Kangxi radicals).
 */
export function getExpectedStrokeCount(char: string): number | null {
  const sig = HANZI_GLYPH_SIGNATURES[char];
  if (sig && sig.length >= 6) {
    return Math.floor(sig.length / 6);
  }
  const tpl = GUIDED_STROKE_CHARACTERS.find((c) => c.hanzi === char);
  return tpl ? tpl.strokes.length : null;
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
    .map(
      (p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    )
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

function resamplePoints(
  points: Point2D[],
  totalLength: number,
  n = 13
): Point2D[] {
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
 * Encodes user-drawn strokes into the exact 6-nibble-per-stroke (sx, sy, mx, my, ex, ey)
 * 16x16 aspect-preserved signature used in HANZI_GLYPH_SIGNATURES.
 */
export function encodeStrokesToSignature(strokes: Point2D[][]): string {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let count = 0;

  for (const s of strokes) {
    for (const p of s) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      count++;
    }
  }
  if (count === 0) return '';

  const span = Math.max(maxX - minX, maxY - minY, 20);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;

  const q = (x: number, y: number): [number, number] => {
    const nx = Math.min(0.999, Math.max(0, 0.5 + ((x - cx) / span) * 0.88));
    const ny = Math.min(0.999, Math.max(0, 0.5 + ((y - cy) / span) * 0.88));
    return [Math.floor(nx * 16), Math.floor(ny * 16)];
  };

  const getMidpoint = (pts: Point2D[]): Point2D => {
    if (pts.length === 1) return pts[0];
    const total = measurePathLength(pts);
    if (total < 0.001) return pts[0];
    const half = total * 0.5;
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const sl = dist(pts[i + 1], pts[i]);
      if (acc + sl >= half) {
        const t = (half - acc) / Math.max(0.0001, sl);
        return {
          x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
          y: pts[i].y + (pts[i + 1].y - pts[i].y) * t,
        };
      }
      acc += sl;
    }
    return pts[pts.length - 1];
  };

  let out = '';
  for (const s of strokes) {
    if (s.length === 0) continue;
    const [sx, sy] = q(s[0].x, s[0].y);
    const mp = getMidpoint(s);
    const [mx, my] = q(mp.x, mp.y);
    const last = s[s.length - 1];
    const [ex, ey] = q(last.x, last.y);
    out +=
      sx.toString(16) +
      sy.toString(16) +
      mx.toString(16) +
      my.toString(16) +
      ex.toString(16) +
      ey.toString(16);
  }
  return out;
}

type QuantStroke = [number, number, number, number, number, number];

function decodeSignature(sig: string): QuantStroke[] {
  const list: QuantStroke[] = [];
  for (let i = 0; i + 6 <= sig.length; i += 6) {
    list.push([
      parseInt(sig[i], 16),
      parseInt(sig[i + 1], 16),
      parseInt(sig[i + 2], 16),
      parseInt(sig[i + 3], 16),
      parseInt(sig[i + 4], 16),
      parseInt(sig[i + 5], 16),
    ]);
  }
  return list;
}

/**
 * Compares user stroke signature against reference character signature,
 * measuring 2D geometric shape similarity (0..1), stroke-order accuracy (0..1),
 * and identifying the weakest user stroke index if mismatched.
 */
export function compareStrokeSignatures(
  userSig: string,
  refSig: string
): { shapeSim: number; orderSim: number; worstUserStrokeIdx: number } {
  const uList = decodeSignature(userSig);
  const rList = decodeSignature(refSig);
  if (uList.length === 0 || rList.length === 0) {
    return { shapeSim: 0, orderSim: 0, worstUserStrokeIdx: -1 };
  }

  const strokeSim = (u: QuantStroke, r: QuantStroke): number => {
    const dStart = Math.hypot(u[0] - r[0], u[1] - r[1]);
    const dMid = Math.hypot(u[2] - r[2], u[3] - r[3]);
    const dEnd = Math.hypot(u[4] - r[4], u[5] - r[5]);
    const posErr = (dStart + 1.2 * dMid + dEnd) / 3.2;

    const udx = u[4] - u[0];
    const udy = u[5] - u[1];
    const rdx = r[4] - r[0];
    const rdy = r[5] - r[1];
    const ulen = Math.hypot(udx, udy);
    const rlen = Math.hypot(rdx, rdy);

    let cosSim = 0.2;
    if (ulen >= 1.5 && rlen >= 1.5) {
      cosSim = (udx * rdx + udy * rdy) / (ulen * rlen);
    } else if (Math.abs(ulen - rlen) <= 3.0) {
      cosSim = 1.0;
    }

    const dirFactor = Math.max(0, (cosSim + 0.25) / 1.25);
    const posFactor = Math.max(0, 1 - posErr / 9.5);
    return posFactor * (0.45 + 0.55 * dirFactor);
  };

  const pairs: { sim: number; ri: number; ui: number }[] = [];
  for (let ri = 0; ri < rList.length; ri++) {
    for (let ui = 0; ui < uList.length; ui++) {
      pairs.push({ sim: strokeSim(uList[ui], rList[ri]), ri, ui });
    }
  }
  pairs.sort((a, b) => b.sim - a.sim);

  const matchedR = new Map<number, { ui: number; sim: number }>();
  const usedU = new Map<number, number>();

  for (const p of pairs) {
    if (!matchedR.has(p.ri) && !usedU.has(p.ui)) {
      matchedR.set(p.ri, { ui: p.ui, sim: p.sim });
      usedU.set(p.ui, p.sim);
    }
  }

  let totalSim = 0;
  let inOrder = 0;
  matchedR.forEach((val, ri) => {
    totalSim += val.sim;
    if (Math.abs(ri - val.ui) <= 1 && val.sim >= 0.45) {
      inOrder++;
    }
  });

  let worstIdx = -1;
  let worstSim = 2;
  for (let ui = 0; ui < uList.length; ui++) {
    const s = usedU.get(ui) ?? 0;
    if (s < worstSim) {
      worstSim = s;
      worstIdx = ui;
    }
  }

  const denom = Math.max(rList.length, uList.length);
  return {
    shapeSim: totalSim / denom,
    orderSim: inOrder / Math.max(1, rList.length),
    worstUserStrokeIdx: worstIdx,
  };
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

  if (input.length < 2 || inputLen < Math.min(12, tplLen * 0.5)) {
    return {
      ok: false,
      hint: 'Nét vẽ quá ngắn. Hãy đặt ngón tay tại chấm tròn và kéo hết nét.',
    };
  }
  if (inputLen < tplLen * 0.5 || inputLen > tplLen * 1.8) {
    return {
      ok: false,
      hint:
        inputLen < tplLen * 0.5
          ? 'Nét hơi ngắn so với chữ mẫu. Hãy kéo dài nét theo đường đứt nét.'
          : 'Nét hơi dài quá khung mẫu. Hãy dừng bút đúng cuối đường đứt nét.',
    };
  }

  const startErr = dist(input[0], template[0]);
  const endErr = dist(input[input.length - 1], template[template.length - 1]);
  const reverseStartErr = dist(input[0], template[template.length - 1]);
  const reverseEndErr = dist(input[input.length - 1], template[0]);
  if (reverseStartErr + reverseEndErr + 3 < startErr + endErr) {
    return { ok: false, hint: 'Nét đang đi ngược chiều. Hãy bắt đầu ở chấm cam.' };
  }

  if (startErr > 44) {
    if (reverseStartErr <= 34) {
      return {
        ok: false,
        hint: 'Ngược chiều bút! Hãy bắt đầu đặt bút từ chấm tròn (trái sang phải, trên xuống dưới).',
      };
    }
    return {
      ok: false,
      hint: 'Điểm đặt bút chưa đúng vị trí. Hãy đặt ngón tay ngay chấm tròn dẫn nét.',
    };
  }
  if (endErr > 46) {
    return {
      ok: false,
      hint: 'Điểm kết thúc nét lệch khỏi mẫu. Hãy kéo sát theo đường đứt nét.',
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

  if (avgD <= 29 && maxD <= 56) {
    return { ok: true, hint: 'Chuẩn hướng và vị trí nét!' };
  }
  return {
    ok: false,
    hint: 'Đường nét hơi lệch mẫu. Hãy viết sát theo đường dẫn nét nhé.',
  };
}

export interface HandwritingEvaluation {
  passed: boolean;
  score: number;
  drawnStrokes: number;
  expectedStrokes: number | null;
  feedback: string;
  shapeSimilarity?: number;
  orderSimilarity?: number;
}

/**
 * Evaluates stroke count (25 pts), 2D per-stroke geometric shape & direction against
 * MakeMeAHanzi medians (45 pts), stroke order (10 pts), and Mi-Zi-Ge balance (20 pts).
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
      feedback: 'Hãy viết các nét chữ vào giữa ô Điền Tự Cách trước khi chấm.',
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

  if (totalInk < 42) {
    return {
      passed: false,
      score: 22,
      drawnStrokes: drawn,
      expectedStrokes: expected,
      feedback: 'Nét chữ quá ngắn hoặc quá nhỏ. Hãy viết rõ từng nét trong ô nhé.',
    };
  }

  // 1. Stroke Count Check (25 points)
  let strokeScore = 22;
  let strokeNote = `Đã viết ${drawn} nét`;

  if (expected !== null) {
    const diff = drawn - expected;
    const absDiff = Math.abs(diff);

    if (expected >= 3 && drawn < Math.max(2, expected - 2)) {
      return {
        passed: false,
        score: Math.max(18, Math.round((drawn / expected) * 48)),
        drawnStrokes: drawn,
        expectedStrokes: expected,
        feedback: `Chữ «${char}» chuẩn gồm ${expected} nét (bạn mới viết ${drawn} nét). Hãy viết đủ các bộ phận của chữ nhé!`,
      };
    }

    if (drawn > expected + 3) {
      return {
        passed: false,
        score: 42,
        drawnStrokes: drawn,
        expectedStrokes: expected,
        feedback: `Chữ «${char}» chuẩn gồm ${expected} nét (bạn viết ${drawn} nét, thừa ${diff} nét). Hãy xóa viết gọn lại nhé!`,
      };
    }

    if (absDiff === 0) {
      strokeScore = 25;
      strokeNote = `Đúng ${expected}/${expected} nét`;
    } else if (absDiff === 1) {
      strokeScore = 19;
      strokeNote =
        diff < 0
          ? `Nối liền nét (${drawn}/${expected} nét chuẩn)`
          : `Dư 1 nét nhỏ (${drawn}/${expected} nét chuẩn)`;
    } else {
      strokeScore = 12;
      strokeNote = `Lệch số nét (${drawn}/${expected} nét chuẩn)`;
    }
  }

  // 2. Per-Stroke 2D Shape & Direction Matching + Stroke Order (45 + 10 = 55 points)
  const refSig = HANZI_GLYPH_SIGNATURES[char];
  let shapePoints = 38;
  let orderPoints = 8;
  let shapeSim = 0.85;
  let orderSim = 0.8;
  let orderHint = '';

  if (refSig && refSig.length >= 6) {
    const userSig = encodeStrokesToSignature(parsedStrokes);
    const cmp = compareStrokeSignatures(userSig, refSig);
    shapeSim = cmp.shapeSim;
    orderSim = cmp.orderSim;

    // Strict geometric gate: rejects wrong characters or random scribbles with the same stroke count
    const minRequiredShape = expected === 1 ? 0.62 : 0.54;
    if (shapeSim < minRequiredShape) {
      const failScore = Math.max(
        18,
        Math.min(54, Math.round(shapeSim * 78 + strokeScore * 0.45))
      );
      const badStrokeNote =
        cmp.worstUserStrokeIdx >= 0 && drawn > 1
          ? ` (kiểm tra vị trí/hướng nét thứ ${cmp.worstUserStrokeIdx + 1})`
          : '';
      return {
        passed: false,
        score: failScore,
        drawnStrokes: drawn,
        expectedStrokes: expected,
        shapeSimilarity: shapeSim,
        orderSimilarity: orderSim,
        feedback: `Hình dáng và hướng nét chưa khớp chữ «${char}»${badStrokeNote} · ${failScore}/100 điểm. Hãy bật chữ mờ để đối chiếu cấu trúc chữ nhé!`,
      };
    }

    shapePoints = Math.round(
      Math.min(45, Math.max(24, 24 + ((shapeSim - 0.52) / 0.42) * 21))
    );
    orderPoints = Math.round(orderSim * 10);
    if (drawn >= 2 && orderSim < 0.5) {
      orderHint = 'Lưu ý thứ tự bút thuận (trên trước dưới sau, trái trước phải sau).';
    }
  }

  // 3. Spatial Proportion & Center Balance on Mi-Zi-Ge (20 points)
  const boxW = maxX - minX;
  const boxH = maxY - minY;
  const maxSpan = Math.max(boxW, boxH) / canvasSize;
  const centerX = ptCount > 0 ? sumX / ptCount : canvasSize / 2;
  const centerY = ptCount > 0 ? sumY / ptCount : canvasSize / 2;
  const dx = (centerX - canvasSize / 2) / canvasSize;
  const dy = (centerY - canvasSize / 2) / canvasSize;
  const centerDist = Math.hypot(dx, dy);

  let sizeScore = 10;
  let layoutHint = '';

  if (maxSpan < 0.28) {
    sizeScore = 5;
    layoutHint = 'Chữ hơi nhỏ, hãy mở rộng nét thoáng hơn.';
  } else if (maxSpan > 0.95) {
    sizeScore = 7;
    layoutHint = 'Chữ hơi sát mép khung ngoài.';
  }

  let balanceScore = 10;
  if (centerDist > 0.16) {
    balanceScore = Math.max(4, Math.round(10 - (centerDist - 0.1) * 30));
    const horiz = dx < -0.11 ? 'trái' : dx > 0.11 ? 'phải' : '';
    const vert = dy < -0.11 ? 'trên' : dy > 0.11 ? 'dưới' : '';
    const dir = [vert, horiz].filter(Boolean).join(' bên ');
    if (dir && !layoutHint) {
      layoutHint = `Chữ hơi lệch về phía ${dir}, hãy căn vào tâm ô.`;
    }
  }

  const totalScore = Math.min(
    100,
    Math.max(0, strokeScore + shapePoints + orderPoints + sizeScore + balanceScore)
  );
  const passed = totalScore >= 62;
  const extraHint = [orderHint, layoutHint].filter(Boolean).join(' ');
  const summaryFeedback = extraHint
    ? `${strokeNote} · Hình chữ khớp (${totalScore}/100 điểm). ${extraHint}`
    : `${strokeNote} · Cấu trúc & thứ tự nét chuẩn đẹp (${totalScore}/100 điểm)!`;

  return {
    passed,
    score: totalScore,
    drawnStrokes: drawn,
    expectedStrokes: expected,
    shapeSimilarity: shapeSim,
    orderSimilarity: orderSim,
    feedback: summaryFeedback,
  };
}

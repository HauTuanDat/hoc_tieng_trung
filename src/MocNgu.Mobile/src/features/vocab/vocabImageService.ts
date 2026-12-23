import { Image } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { hskVisual, type HskVisual } from '../../data/hskPhotos';
import { VocabWord } from '../../types';
import {
  CURATED_ILLUSTRATIONS,
  CuratedIllustrationEntry,
} from '../../data/curatedIllustrations';
import { buildWordDecompositionTip } from '../../data/hanziDecomposition';
import {
  getMediaBaseUrls,
  subscribeMediaServerResolved,
} from '../../services/storageAndClient';

export interface VocabVisualInfo {
  kind: 'curated' | 'photo' | 'mnemonic';
  local?: HskVisual;
  imageUrl: string | null;
  fallbackImageUrl?: string | null;
  caption: string;
  sourceLabel: string;
  /** True for 384x384 context-*.jpg scenes that contain embedded bottom text */
  cropContextScene?: boolean;
  /** True for 1:1 square illustrations (known synchronously at 0ms without Image.getSize) */
  isSquare?: boolean;
  /** Radical / character visual memory hook to remember Hanzi faster & longer */
  radicalMemoryTip: string;
  /** Thematic emoji for instant visual anchoring */
  visualEmoji: string;
}

type CuratedEntryWithMemoryTip = CuratedIllustrationEntry & {
  /** Optional word-specific morphological / radical memory tip */
  mt?: string;
};

const MEDIA_CACHE_VERSION = 'v=5';
const LEGACY_WIKI_STORAGE_KEY = '@mocngu/vocabPhotoCache_v1';
const VISUAL_STATE_STORAGE_KEY = '@mocngu/vocabVisualState_v2';
let legacyCachePurged = false;

// O(1) index of curated illustrations grouped by clean Hanzi
const CURATED_BY_WORD = new Map<string, CuratedEntryWithMemoryTip[]>();

// Compound phrase aliases mapped to verified curated HSK 1 illustrations
const COMPOUND_CURATED_ALIASES: CuratedEntryWithMemoryTip[] = [
  {
    l: 'HSK1',
    w: '家庭',
    m: ['gia đình'],
    f: 'HSK30-1/illustrations/family.jpg',
    d: true,
    a: 'Gia đình sum họp ấm áp bên nhau',
    mt: 'Chiết tự: 家 (mái nhà 宀 che chở thành viên) + 庭 (sân nhà rộng 广) — tổ ấm gia đình quây quần.',
  },
  {
    l: 'HSK1',
    w: '你好',
    m: ['xin chào', 'chào bạn'],
    f: 'HSK1/illustrations/photo-hello.jpg',
    d: true,
    a: 'Hai người mỉm cười vẫy tay chào nhau',
    mt: 'Chiết tự: 你 (bộ Nhân 亻 · bạn đối diện) + 好 (phụ nữ 女 bên con 子 · tốt lành) — lời chúc bạn tốt lành khi gặp mặt.',
  },
  {
    l: 'HSK1',
    w: '喝茶',
    m: ['uống trà'],
    f: 'HSK1/illustrations/tea.jpg',
    d: true,
    a: 'Thưởng thức tách trà xanh ấm nóng',
    mt: 'Chiết tự: 喝 (bộ Khẩu 口 · dùng miệng uống) + 茶 (bộ Thảo 艹 trên cây Mộc 木 · búp trà xanh).',
  },
  // 23 Specialty professional compound illustrations (Công xưởng · XNK · Kế toán)
  { l: 'HSK101', w: '车间', m: ['phân xưởng'], f: 'SPECIALTY/illustrations/chejian.jpg', d: true, a: 'Phân xưởng sản xuất với công nhân và máy móc vận hành' },
  { l: 'HSK101', w: '组长', m: ['tổ trưởng'], f: 'SPECIALTY/illustrations/zuzhang.jpg', d: true, a: 'Người tổ trưởng điều phối nhóm công nhân trong xưởng' },
  { l: 'HSK101', w: '不良品', m: ['hàng lỗi'], f: 'SPECIALTY/illustrations/buliangpin.jpg', d: true, a: 'Phân loại sản phẩm lỗi cần tách riêng kiểm tra' },
  { l: 'HSK101', w: '停机', m: ['dừng máy'], f: 'SPECIALTY/illustrations/tingji.jpg', d: true, a: 'Dừng máy khẩn cấp để kiểm tra bảo trì an toàn' },
  { l: 'HSK102', w: '报价', m: ['báo giá'], f: 'SPECIALTY/illustrations/baojia.jpg', d: true, a: 'Bảng báo giá thương mại gửi cho đối tác khách hàng' },
  { l: 'HSK102', w: '物流', m: ['logistics', 'vận chuyển'], f: 'SPECIALTY/illustrations/wuliu.jpg', d: true, a: 'Chuỗi vận chuyển hàng hóa logistics đến điểm giao nhận' },
  { l: 'HSK102', w: '发货', m: ['gửi hàng', 'giao hàng'], f: 'SPECIALTY/illustrations/fahuo.jpg', d: true, a: 'Xuất kho gửi kiện hàng đi giao cho khách' },
  { l: 'HSK102', w: '海运', m: ['vận tải đường biển'], f: 'SPECIALTY/illustrations/haiyun.jpg', d: true, a: 'Tàu chở hàng vận tải đường biển vượt đại dương' },
  { l: 'HSK102', w: '空运', m: ['vận tải hàng không'], f: 'SPECIALTY/illustrations/kongyun.jpg', d: true, a: 'Máy bay vận chuyển kiện hàng nhanh qua đường hàng không' },
  { l: 'HSK102', w: '集装箱', m: ['container'], f: 'SPECIALTY/illustrations/jizhuangxiang.jpg', d: true, a: 'Thùng container xếp dỡ hàng hóa tại cảng biển' },
  { l: 'HSK102', w: '提单', m: ['vận đơn'], f: 'SPECIALTY/illustrations/tidan.jpg', d: true, a: 'Chứng từ vận đơn đường biển (Bill of Lading)' },
  { l: 'HSK102', w: '报关', m: ['khai báo hải quan'], f: 'SPECIALTY/illustrations/baoguan.jpg', d: true, a: 'Nộp hồ sơ khai báo thủ tục tại cơ quan hải quan' },
  { l: 'HSK102', w: '清关', m: ['thông quan'], f: 'SPECIALTY/illustrations/qingguan.jpg', d: true, a: 'Hàng hóa hoàn tất kiểm tra và được phép thông quan' },
  { l: 'HSK102', w: '关税', m: ['thuế quan'], f: 'SPECIALTY/illustrations/guanshui.jpg', d: true, a: 'Khoản thuế quan xuất nhập khẩu theo biểu thuế hải quan' },
  { l: 'HSK102', w: '装箱单', m: ['phiếu đóng gói'], f: 'SPECIALTY/illustrations/zhuangxiangdan.jpg', d: true, a: 'Phiếu đóng gói kê khai quy cách và trọng lượng kiện hàng' },
  { l: 'HSK102', w: '原产地证', m: ['giấy chứng nhận xuất xứ'], f: 'SPECIALTY/illustrations/yuanchandizheng.jpg', d: true, a: 'Giấy chứng nhận xuất xứ hàng hóa quốc tế (C/O)' },
  { l: 'HSK103', w: '凭证', m: ['chứng từ'], f: 'SPECIALTY/illustrations/pingzheng.jpg', d: true, a: 'Chứng từ kế toán lưu trữ cho từng nghiệp vụ thu chi' },
  { l: 'HSK103', w: '转账', m: ['chuyển khoản'], f: 'SPECIALTY/illustrations/zhuanzhang.jpg', d: true, a: 'Giao dịch chuyển khoản tiền giữa các tài khoản ngân hàng' },
  { l: 'HSK103', w: '报表', m: ['báo cáo'], f: 'SPECIALTY/illustrations/baobiao.jpg', d: true, a: 'Báo cáo biểu đồ tài chính tổng kết cuối kỳ' },
  { l: 'HSK103', w: '负债', m: ['nợ phải trả'], f: 'SPECIALTY/illustrations/fuzhai.jpg', d: true, a: 'Khoản nợ phải trả cân đối trên bảng tài chính' },
  { l: 'HSK103', w: '增值税', m: ['thuế giá trị gia tăng'], f: 'SPECIALTY/illustrations/zengzhishui.jpg', d: true, a: 'Hóa đơn và biểu thuế giá trị gia tăng (VAT)' },
  { l: 'HSK103', w: '审计', m: ['kiểm toán'], f: 'SPECIALTY/illustrations/shenji.jpg', d: true, a: 'Rà soát kiểm toán độc lập báo cáo tài chính doanh nghiệp' },
  { l: 'HSK103', w: '对账', m: ['đối chiếu sổ sách'], f: 'SPECIALTY/illustrations/duizhang.jpg', d: true, a: 'Đối chiếu khớp số liệu sổ sách kế toán với ngân hàng' },
];

for (const entry of [
  ...(CURATED_ILLUSTRATIONS as CuratedEntryWithMemoryTip[]),
  ...COMPOUND_CURATED_ALIASES,
]) {
  const clean = entry.w.trim().normalize('NFC');
  const list = CURATED_BY_WORD.get(clean);
  if (list) list.push(entry);
  else CURATED_BY_WORD.set(clean, [entry]);
}

const listeners = new Set<() => void>();
const prefetchedUrlSet = new Set<string>();
let prefetchChain: Promise<void> = Promise.resolve();

function notifyVisualListeners(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore
    }
  });
}

// Re-emit immediately when the fast LAN/Funnel health probe locks onto the fastest host
subscribeMediaServerResolved(() => {
  notifyVisualListeners();
});

export function subscribeVocabVisuals(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function purgeLegacyWikipediaPhotoCacheOnce(): Promise<void> {
  if (legacyCachePurged) return;
  legacyCachePurged = true;
  try {
    await AsyncStorage.removeItem(LEGACY_WIKI_STORAGE_KEY);
    await AsyncStorage.setItem(VISUAL_STATE_STORAGE_KEY, 'curated_only_v2');
  } catch {
    // Ignore storage errors
  }
}

function cleanHanziWord(raw: string): string {
  return (raw || '').replace(/[0-9]+$/, '').trim().normalize('NFC');
}

function splitMeaningTokens(rawMeaning: string): string[] {
  let clean = (rawMeaning || '').trim().normalize('NFC');
  if (clean.toUpperCase().startsWith('[EN] ')) {
    clean = clean.slice(5).trim();
  }
  return clean
    .split(/[,;/()：:，；]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function normalizePinyinKey(py?: string): string {
  return (py || '')
    .trim()
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s'’]+/g, '');
}

function matchCuratedIllustration(
  word: VocabWord,
  levelNum: number
): CuratedEntryWithMemoryTip | null {
  const hanzi = cleanHanziWord(word.hanzi);
  const allForWord = CURATED_BY_WORD.get(hanzi);
  if (!allForWord || allForWord.length === 0) return null;

  const targetLevels = new Set<string>([
    `HSK${levelNum}`,
    `HSK3.0-${levelNum}`,
  ]);

  const levelCandidates = allForWord.filter((c) => targetLevels.has(c.l));
  const pool = levelCandidates.length > 0 ? levelCandidates : allForWord;

  // 1. Disambiguate heteronyms by exact Pinyin when present
  const wordPyParts = (word.pinyin || '')
    .split('/')
    .map((s) => normalizePinyinKey(s))
    .filter(Boolean);
  if (wordPyParts.length > 0) {
    const pyMatches = pool.filter((candidate) => {
      if (!candidate.p) return false;
      const candParts = candidate.p
        .split('/')
        .map((s) => normalizePinyinKey(s))
        .filter(Boolean);
      return candParts.some((cp) => wordPyParts.includes(cp));
    });
    if (pyMatches.length === 1) return pyMatches[0];
  }

  // 2. Match by Vietnamese meaning alias
  const meaningRaw = (word.meaning || '').trim().normalize('NFC').toLowerCase();
  const tokens = splitMeaningTokens(word.meaning).map((t) => t.toLowerCase());

  const aliasMatches = pool.filter((candidate) =>
    candidate.m.some((alias) => {
      const normAlias = alias.trim().normalize('NFC').toLowerCase();
      return (
        normAlias === meaningRaw ||
        tokens.includes(normAlias) ||
        (normAlias.length >= 3 && meaningRaw.includes(normAlias))
      );
    })
  );

  if (aliasMatches.length >= 1) return aliasMatches[0];

  const defaults = pool.filter((c) => c.d);
  if (defaults.length >= 1) return defaults[0];
  if (pool.length >= 1) return pool[0];
  return null;
}

// Specific character & core word morphological explanations (eliminates generic fallback)
const SPECIFIC_CHAR_TIPS: Record<string, { emoji: string; decomp: string }> = {
  哥: {
    emoji: '👦',
    decomp:
      'Chữ 哥 gồm hai chữ Khả (可 · vững vàng) xếp chồng lên nhau — người anh trai lớn cao hơn, là chỗ dựa che chở cho em.',
  },
  弟: {
    emoji: '🧒',
    decomp:
      'Chữ 弟 có bộ Cung (弓) với nét dây quấn thứ bậc từ nhỏ đến lớn — chỉ người em trai nhỏ tuổi hơn trong nhà.',
  },
  姐: {
    emoji: '👧',
    decomp:
      'Chữ 姐 ghép bộ Nữ (女 · phái nữ) + chữ Thả (且 · xếp cao vững chãi) — chỉ người chị gái lớn trong gia đình.',
  },
  妹: {
    emoji: '👧',
    decomp:
      'Chữ 妹 ghép bộ Nữ (女 · phái nữ) + chữ Vị (未 · cành non chưa lớn hẳn) — chỉ người em gái nhỏ tuổi hơn.',
  },
  爸: {
    emoji: '👨',
    decomp:
      'Chữ 爸 ghép bộ Phụ (父 · người cha ở trên) + chữ Ba (巴 · gợi âm bà/bố gần gũi) — người bố trụ cột gia đình.',
  },
  妈: {
    emoji: '👩',
    decomp:
      'Chữ 妈 ghép bộ Nữ (女 · người mẹ) + chữ Mã (马 · gợi âm mǎ và sự tần tảo) — người mẹ hiền chăm lo cho con.',
  },
  儿: {
    emoji: '🧒',
    decomp:
      'Chữ 儿 là nét tượng hình đôi chân đứa trẻ chập chững bước đi — gắn với con cái, nhi đồng.',
  },
  子: {
    emoji: '👶',
    decomp:
      'Chữ 子 tượng hình em bé dang hai tay — chỉ con cái, hạt giống hoặc đồ vật nhỏ quen thuộc.',
  },
  师: {
    emoji: '👩‍🏫',
    decomp:
      'Chữ 师 có bộ Cân (巾 · chuẩn mực khuôn phép) — người thầy, bậc chuyên gia dẫn dắt học trò.',
  },
  生: {
    emoji: '🌱',
    decomp:
      'Chữ 生 vẽ mầm cây mọc vươn lên từ mặt đất (土) — chỉ sự sinh trưởng, cuộc sống và người học trò.',
  },
  医: {
    emoji: '🩺',
    decomp:
      'Chữ 医 vẽ hộp dụng cụ (匚) cất giữ kim châm/mũi tên (矢) chữa trị — liên quan tới bác sĩ và y học.',
  },
  院: {
    emoji: '🏥',
    decomp:
      'Chữ 院 ghép bộ Phụ (阝 · tường bao) + chữ Hoàn (完 · hoàn chỉnh kín đáo) — khuôn viên bệnh viện, học viện hoặc sân nhà.',
  },
  校: {
    emoji: '🏫',
    decomp:
      'Chữ 校 ghép bộ Mộc (木 · bóng cây xanh) + chữ Giao (交 · giao lưu học hỏi) — ngôi trường nơi thầy trò gặp gỡ.',
  },
  学: {
    emoji: '📚',
    decomp:
      'Chữ 学 vẽ đứa trẻ (子) ngồi dưới mái trường (冖) tiếp thu tri thức bằng hai tay ở phía trên.',
  },
  习: {
    emoji: '🪶',
    decomp:
      'Chữ 习 mô phỏng cánh chim non đập cánh tập bay lặp đi lặp lại — nghĩa là ôn tập, thực hành.',
  },
  家: {
    emoji: '🏠',
    decomp:
      'Chữ 家 có bộ Miên (宀 · mái nhà) che chở bên trên — biểu tượng của ngôi nhà và tổ ấm gia đình.',
  },
  国: {
    emoji: '🗺️',
    decomp:
      'Chữ 国 gồm khung biên cương (囗) bảo vệ viên ngọc quý (玉) bên trong — nghĩa là đất nước, quốc gia.',
  },
  中: {
    emoji: '🎯',
    decomp:
      'Chữ 中 là nét sổ thẳng xuyên đúng chính tâm khung hình chữ nhật — nghĩa là ở giữa, trung tâm.',
  },
  大: {
    emoji: '🌟',
    decomp:
      'Chữ 大 tượng hình một người đứng dang rộng cả hai tay và hai chân — biểu thị sự to lớn, rộng mở.',
  },
  小: {
    emoji: '🔹',
    decomp:
      'Chữ 小 gồm một nét móc chính giữa tách đôi hai chấm nhỏ hai bên — biểu thị kích thước nhỏ nhắn.',
  },
  上: {
    emoji: '⬆️',
    decomp:
      'Chữ 上 là chữ chỉ sự: nét thẳng đứng và vạch ngắn nằm PHÍA TRÊN đường mốc ngang — nghĩa là ở trên, đi lên.',
  },
  下: {
    emoji: '⬇️',
    decomp:
      'Chữ 下 là chữ chỉ sự: nét sổ và dấu chấm nằm PHÍA DƯỚI đường mốc ngang — nghĩa là ở dưới, đi xuống.',
  },
  不: {
    emoji: '🚫',
    decomp:
      'Chữ 不 vẽ cánh chim bay vút thẳng chạm bầu trời không quay xuống — dùng để phủ định ("không").',
  },
  了: {
    emoji: '✅',
    decomp:
      'Chữ 了 nét bút gọn khép lại — đánh dấu hành động đã hoàn tất hoặc trạng thái vừa thay đổi.',
  },
  一: { emoji: '1️⃣', decomp: 'Chữ 一 là một nét gạch ngang duy nhất — biểu thị số 1 và sự khởi đầu.' },
  二: { emoji: '2️⃣', decomp: 'Chữ 二 gồm hai nét ngang song song (trời & đất) — biểu thị số 2.' },
  三: { emoji: '3️⃣', decomp: 'Chữ 三 gồm ba nét ngang(trời, người, đất) — biểu thị số 3.' },
  四: { emoji: '4️⃣', decomp: 'Chữ 四 có khung bốn cạnh bao quanh nét tách đôi bên trong — biểu thị số 4.' },
  五: { emoji: '5️⃣', decomp: 'Chữ 五 đan nét ngang dọc giao hòa giữa trời và đất — biểu thị số 5.' },
  六: { emoji: '6️⃣', decomp: 'Chữ 六 có mái chấm ngang phía trên hai nét chân xòe — biểu thị số 6.' },
  七: { emoji: '7️⃣', decomp: 'Chữ 七 gồm nét ngang cắt qua nét sổ cong móc lên — biểu thị số 7.' },
  八: { emoji: '8️⃣', decomp: 'Chữ 八 gồm hai nét phẩy - mác tách mở sang hai bên — biểu thị số 8.' },
  九: { emoji: '9️⃣', decomp: 'Chữ 九 vẽ cánh tay vươn dài uốn móc tới cực điểm — biểu thị số 9.' },
  十: { emoji: '🔟', decomp: 'Chữ 十 giao nét ngang (Đông-Tây) và nét sổ (Nam-Bắc) đủ bốn phương — biểu thị số 10.' },
  百: { emoji: '💯', decomp: 'Chữ 百 ghép nét Nhất (一) trên chữ Bạch (白) — đơn vị hàng trăm (100).' },
  千: { emoji: '🔢', decomp: 'Chữ 千 đặt nét phẩy trên chữ Thập (十) nhân lên gấp bội — đơn vị hàng nghìn (1.000).' },
  万: { emoji: '🔢', decomp: 'Chữ 万 nét móc vững chãi vươn dài — đơn vị hàng vạn (10.000).' },
  零: { emoji: '0️⃣', decomp: 'Chữ 零 có bộ Vũ (雨 · hạt mưa lẻ rơi) — biểu thị con số 0 hoặc phần lẻ.' },
  半: { emoji: '🌓', decomp: 'Chữ 半 có nét sổ giữa chia đôi đều hai nét ngang và hai chấm — nghĩa là một nửa (1/2).' },
};

interface RadicalHintRule {
  name: string;
  emoji: string;
  shortHint: string;
  test: RegExp;
}

const RADICAL_MEMORY_RULES: RadicalHintRule[] = [
  {
    name: 'Bộ Thủy (氵/水 · dòng nước)',
    emoji: '💧',
    shortHint: 'nước, chất lỏng, độ sâu hoặc sự trôi chảy',
    test: /[氵水氺江河湖海波浪流洗游汤汁汽渴湿泪汗洁浅深满清楚温港湾源演漫漂漏滴消涨注泳洲活派济浑浓涂浴涉涌液淡添渐渡滑溪滋滚滩潜潮激灌溜没法]/,
  },
  {
    name: 'Bộ Băng (冫 · băng lạnh)',
    emoji: '❄️',
    shortHint: 'hơi lạnh, mát mẻ, đóng băng hoặc sự chuẩn xác',
    test: /[冫冰冻冷凉准净减冲决况冶凄凌凛凝]/,
  },
  {
    name: 'Bộ Khẩu (口 · cái miệng)',
    emoji: '🗣️',
    shortHint: 'ăn uống, giọng nói, âm thanh hoặc trợ từ ngữ khí',
    test: /[口吃喝唱叫听吹味嘴咖啡啤酒吗呢吧啊啦呀哦哈哄响哭哲唇唐唯售商善喜喧喷喻器吵吸呼命和周味咸品员哥哭唉唤唾啃问启善喊喘嗅嗓嘱嘲嘿噪只号句可右台司各合同名后向否吧吩含吵吸吹吻吼吾告呐员呛呜呢周味呵呼命咀呻咄咆咋和咎咏咐咒咔咕咖咙咚咛咝咣咤咦咧咨咩咪咫咬咯咱咳咸哀品哂哄哆哇哈哉哌响哎哏哐哑哒哓哔哕哗哙哚哜哝哞哟哥哦哨哩哪哭哮哲哳哺哼哽哿唁唆唇唉唏唐唑唔唠唢唣唤唧唪唬售唯唰唱唳唷唼唾唿啁啃啄商啉啊啐啕啖啜啡啤啥啦啧啪啬啭啮啰啸啼啾喀喂喃善喇喈喉喊喋喏喑喔喘喙喜喝喟喧喱喳喵喷喹喻喽喾嗄嗅呛嗉嗌嗍嗑嗒嗓嗔嗖嗜嗝嗟嗡嗣嗤嗥嗦嗨嗪嗫嗬嗯嗲嗳嗵哔嗷嗽嗾嘀嘁嘈嘉嘌嘎嘏嘘嘛嘞嘟嘣嘤嘧嘬嘭嘱嘲嘴嘶嘹嘻嘿噌噍噎噔噗噘噙噜噢噤器噩噪噫噬噱噶噻噼嚎嚏嚓嚣嚷嚼囊]/,
  },
  {
    name: 'Bộ Thủ (扌/手 · bàn tay)',
    emoji: '✋',
    shortHint: 'động tác dùng tay cầm, nắm, đẩy, quét, sắp xếp',
    test: /[扌手拿打找拉推接换抱擦拍握提把报抬抽担拆拌拒拔拖招拜括拭拱拳拴拷拼拾持挂指按挑挖挡挤挥挪振挺挽捂捅捆捉捍捎捏捐捕捞损捡捣捧据捶捷捻掀扫掉掌掏排掘挣掠探控掩措描插揖扬揣揩揪揭援揽搀搁搂搅搏搓搔搜搞搪搬搭携摄摆摇摊摔摘摧摩摸撇撑撒撕撞撤撩撬播撮撰扑扒扔托扛扣执扩扭扮扯扰扶批扼技抄抉抑抒抓投抖抗折抚抛抠抡抢护披抵抹押拂拇拎拐拓拗拘拙拟拢拣拥拦拧拨择拯拽挚挡挨挫掣揞攀攒]/,
  },
  {
    name: 'Bộ Tâm (忄/心 · trái tim)',
    emoji: '💚',
    shortHint: 'cảm xúc, tâm trạng, ý chí và suy nghĩ trong lòng',
    test: /[心忄想念忘忙怕急快慢懂情爱感恋怒怀态思怨总恐恒恢恨恩恭息恳恶恼悄悉悔悟悠患悦您悬悲悼惊惑惜惠惧惨惩惭惯惰愁愉意愚愤愧愿慈慌慎慕慧慨慰慷憋憎憔憾懈懊懒懦忧怔怜怠恍恤耻恬恰悍悖悚悯悴悸悻凄惆惋惕惘惚惟惦惫惬惮惴惶惹惺恻愆愈愍愕愠愣愫慑慝恸怂虑慵庆憧憨憩憬勤]/,
  },
  {
    name: 'Bộ Sước/Tẩu (辶/走 · bước chân)',
    emoji: '🚶',
    shortHint: 'sự di chuyển, con đường, khoảng cách hoặc tiến trình',
    test: /[辶廴走跑路远近进出送追退迷选通逛边达过迈迎运还这违连迟迢迪迫述迹适逃逅逆逊逍透逐递途逗逝逞速造逢逮逸逻逼逾遁遂遇遍遏道遗遣遥遭遮遵迁辽赴赶起趁超越趋趣趟建延廷]/,
  },
  {
    name: 'Bộ Ngôn (讠/言 · ngôn từ)',
    emoji: '💬',
    shortHint: 'lời nói, ngôn ngữ, giao tiếp, học hỏi và trao đổi',
    test: /[讠言说讲话语读课词认识请谢谁诉议论计订认讨让训讯记讳讶许讹讼讽设访诀证评诅诈诊诋诏译试诗诘诚诛诞诠诡询诣该详诧诫诬误诰诱诲诵诸诺诽诿谀调谄谅谆谈谊谋谍谎谏谐谑谒谓谔谕谗谙谚谛谜谟嫡谢谣谤谥谦谨谩谬谭谱谴警譬誉誓]/,
  },
  {
    name: 'Bộ Nhân (亻/人 · con người)',
    emoji: '🧑',
    shortHint: 'con người, đại từ, tư thế hoặc hoạt động xã hội',
    test: /[亻人你他们休住作件位体信借假仁仆仇今介仍从仑仓仔仕他仗付仙代令以仪仰仲价任份仿企伊伍伎伏伐众优伙会伟传伤伦伪伯估伴伶伸伺似但低佐佑何余佛佩佬佳佼使侄侈例侍供依侠侣侥侦侧侨侮侯侵便促俄俊俏俐俗俘保侠信俩俭修俯俱俳俸俺倍倒倔倘候倚借倡倦倩倪债值倾偃偎偏偕做停健偶偷偿傅傍储催傲傻像僚僧僵僻儒]/,
  },
  {
    name: 'Bộ Nữ (女 · phái nữ)',
    emoji: '👩',
    shortHint: 'phụ nữ, thành viên gia đình hoặc sự dịu dàng tốt đẹp',
    test: /[女妈姐妹妹她奶姓婚嫁娘姑姨奴妇好如妃妄妆妊妒妙妥妨妮妻妾姆姊始委姚姜姥姬姻姿威娃娇娑娓娜娟娥娱娶婆婉婕婢婪婴婶婷婿媒媚媛媳嫂嫉嫌嫩嫡嬉]/,
  },
  {
    name: 'Bộ Mộc (木 · cây gỗ)',
    emoji: '🌳',
    shortHint: 'cây cối, thiên nhiên, gỗ hoặc cấu trúc nâng đỡ',
    test: /[木树林森桌椅床桥楼校果桃杯板未末本术朵机朽杀杂权杆杉李杏材村杖杜束杠条来杨杭杰松极构析枕枚枝枢枣枪枫枯架柄柏某柑染柔柚柜查柬柯柱柳柴柿标栈栋栏栓栖栗株样核根格栽桂框案桐桑桔档桦桨桩桶梁梅梓梗梢梦梧梨梭梯械梳检棉棋棍棒棕棚棠棵棺植椒椰楚楠楷楸概榄榆槐槟槽模樟横樱橄橘橙橡橱檀檐檬]/,
  },
  {
    name: 'Bộ Thảo (艹 · cỏ hoa)',
    emoji: '🌿',
    shortHint: 'hoa lá, trà, rau quả, thảo mộc và sức sống',
    test: /[艹草花茶药菜蓝苹蕉葡萄蔬艺节芒芙芝芥芦芬芭芯芳芹芽苍苏苑苗苛苞苟若苦英茂范茄茅茉茎茗茨茫茵茸茹荆荐荒荔荚荞荟荡荣荤荧荫荷荻荼莉莎莓莲获莹莺莽菇菊菌菠菩菱菲萌萍萎萝萤营萦萧萨落著葛葡董葩葬葱葵荤蒂蒜蒲蒸蓄蓉蓑蓓蓝蓟蓬蔑蔓蔗蔚蔡蔫蔬蔷蔼蔽蕃蕈蕊蕴蕾薄薇薏薛薪薯薰藏藐藓藕黎藤藻蘑蘸]/,
  },
  {
    name: 'Bộ Nhật (日 · mặt trời)',
    emoji: '☀️',
    shortHint: 'thời gian, ngày tháng, ánh sáng và sự rõ ràng',
    test: /[日明早晚昨时晴晒暖春星景暗旦旧旨旬旭旱旷旺昂昆昌昏易昔映昧昭是昼显晃晋晌晏晓晔晕晖晟晤晦晨普晰晶智晾暂暄暇曜曝曦]/,
  },
  {
    name: 'Bộ Nguyệt/Nhục (月 · mặt trăng / cơ thể)',
    emoji: '🌙',
    shortHint: 'chu kỳ thời gian trăng sáng hoặc bộ phận cơ thể sống',
    test: /[月有朋服朔朗望朝期朦胧肌肋肝肚肠股肢肥肩肪肯育肺胃胆背胎胖胜胞胡胤胥胳胶胸胺能脂胁脆脉脊脏脐脑脓脖脚脯脱脸脾腆腊腋腌腐腑腓腔腕腥腮腰腱腹腺腻腾腿膀膂膈膊膏膘肤膛膜膝胶膨膳膺臀臂臃臆臊臌臣]/,
  },
  {
    name: 'Bộ Hỏa (火/灬 · ngọn lửa)',
    emoji: '🔥',
    shortHint: 'sức nóng, nấu nướng, ánh sáng hoặc nhiệt huyết',
    test: /[火灬热烧烤灯烟烦炒煮照熟灭灰灵灶灾灿炉炊炎炖炫炬炭炮炳炸点炼炽烁烂烃烈烘烙烛烩烫烬烯烹焊焕焙焚焦焰然煌煎煞煤煦煨煲煽熄熊熏熔熙熠熨熬熹燃燎燕燥爆]/,
  },
  {
    name: 'Bộ Kim (钅/金 · kim loại)',
    emoji: '🪙',
    shortHint: 'kim khí, tiền bạc, máy móc hoặc vật dụng sắc bền',
    test: /[钅金钱银铁钟钢镜钥匙错针钉钓钗钙钛钝钞钠钡钤钦钧钨钩钮钰钲钳钴钵钻钾铀铂铃铄铅铆铜铝铠铣铤铨铬铭铮铰铲铵铸铺链铿销锁锂锄锅锈锉锋锌锐锑锚锡锢锣锤锥锦锭键锯锰锹锻镀镁镂镇镉镊镌镍镐镑镕镖镗镛镝镣镭镯镰镶]/,
  },
  {
    name: 'Bộ Thực (饣/食 · ẩm thực)',
    emoji: '🍜',
    shortHint: 'lương thực, món ăn, bữa cơm và dinh dưỡng',
    test: /[饣食饭菜饼饺包饿饱餐馆饮饥饨饪饬饯饰饲饴饵饶饷饺饼饽馀馁馄馅馆馈馊馋馍馏馐馑馒馔囊]/,
  },
  {
    name: 'Bộ Thổ (土 · đất đá)',
    emoji: '⛰️',
    shortHint: 'mặt đất, nền móng, địa điểm và sự vững chãi',
    test: /[土圣在地场城坐块坏坚墙增塔境堂塞基址均坊坍坎坑坛坝坞坟坠坡坤坦坪坯坷垂垃垄型垒垛垢垣垦垫垮埃埋埔域埠培堆堕堡堤堪堰堵塑塘填塾墅墓墟墨墩壁壅壑压壕]/,
  },
  {
    name: 'Bộ Miên (宀 · mái nhà)',
    emoji: '🏠',
    shortHint: 'mái nhà che chở, căn phòng và sự bình an',
    test: /[宀家安字室宿客完定宝实害宽宾寂寄密富寒寓寝察寡宁它宅宇守宋宏宗官宙宛宜宠审宣宦宪宫宰宴宵宸容寇寐寞寤寥寨写]/,
  },
  {
    name: 'Bộ Mịch (纟 · sợi tơ)',
    emoji: '🧵',
    shortHint: 'tơ lụa, đường nét, sự gắn kết và tiếp nối',
    test: /[纟糸红纸线练组细织终经结给统继绿维缘编缩纠纤约级纪纫纬纯纱纲纳纵纶纷纹纺纽纾绊绍绎绑绒绕绘绚络绝绞统绢绣绥绦绩绪绫续绮绯绰绳绵绶绷绸综绽绾缀缄缅缆缉缎缓缔缕缚缜缝缠缢缤缥缦缨缪缭缮缰缴]/,
  },
  {
    name: 'Bộ Bối (贝 · tiền tài)',
    emoji: '💰',
    shortHint: 'tiền bạc, giá trị, mua bán và kinh tế',
    test: /[贝买贵货贸费贺贼贾资赋赌赏赐赔赖赚赛赞赠赢败账质贩贪贫贬购贮贯贱贴贷贻贿赁赂赃赊赎赡]/,
  },
  {
    name: 'Bộ Xa & Mã (车/马 · xe ngựa)',
    emoji: '🚗',
    shortHint: 'xe cộ, ngựa chạy, tốc độ vận chuyển và kiểm nghiệm',
    test: /[车轨轩转轮软轰轴轻载轿较辅辆辈辉辑输辖辙马驭驮驯驰驱驳驴驶驹驻驼驾驿骂骄骆骇骋验骏骑骗骚骤骥]/,
  },
  {
    name: 'Bộ Môn & Hộ (门/户 · cánh cửa)',
    emoji: '🚪',
    shortHint: 'khung cửa, căn phòng, đóng mở và giao tiếp',
    test: /[门闪闭问闯闲间闷闸闹闺闻闽阀阁阂阅阐阔阖阙户房所扁扇扈扉]/,
  },
  {
    name: 'Bộ Phụ/Ấp & Sơn (阝/山 · núi đồi, vùng đất)',
    emoji: '🏞️',
    shortHint: 'địa hình, bậc thang, tòa nhà hoặc vùng miền',
    test: /[阝队防阳阴阵阶阻阿附际陆陈陋陌降限陕陛升院除险陪陵陶陷隅隆随隐隔隘隙障山岁岗岛岩岭岳岸峡峰峻崇崖崩巅]/,
  },
  {
    name: 'Bộ Mục & Kiến (目/见 · đôi mắt, tầm nhìn)',
    emoji: '👀',
    shortHint: 'đôi mắt, quan sát, giấc ngủ và góc nhìn',
    test: /[目眼看睡睛眉眼镜瞭盼盲直相盹盼盾省眉看真眠眨眩眶眷眸眺眼着睁睐睡督睦睫睬睹瞄瞌瞎瞒瞪瞬瞧瞩瞪见观规觅视览觉觑]/,
  },
  {
    name: 'Bộ Hòa, Mễ & Trúc (禾/米/⺮ · lúa gạo, tre trúc)',
    emoji: '🌾',
    shortHint: 'mùa màng, tích lũy, sách vở và đồ dùng tre trúc',
    test: /[禾秀私秆秉秋种科秒秘租秤秧秩积称移稀程稍税稳稻稿稼穆穗米类粉粒粗粘粟粥粮粱粹精糊糕糖糟糠竹竿笋笑笔笙笛笠符笨第笼等筋筏筐筑筒答策筛筝筷筹签简箍箕算管箩箫箭箱篇篮篱篷簇簿籍]/,
  },
  {
    name: 'Bộ Túc & Xích (⻊/足/彳 · bước chân, hành trình)',
    emoji: '🦶',
    shortHint: 'bước chân, chạy nhảy, đường đi và hành động tuần tự',
    test: /[足⻊趴距跟跨路跳踏踢踩踪跑跌跛迹跺踊践踱踹蹂蹄蹈蹦蹬蹲躇躁跃彳行往征径待很律后徐徒得徘徙御循微德彻]/,
  },
  {
    name: 'Bộ Đao, Lực & Phộc (刂/刀/力/攵 · sức lực & thao tác)',
    emoji: '💪',
    shortHint: 'sức mạnh, nỗ lực hành động, phân định rõ ràng',
    test: /[刀刂切分列则刚创初判别利刮到制刷券刹刺刻剂剃削前剑剖剥剧剩剪副割劈力劝办功加务劣动助努劫励劲劳势勃勇勉勋勒勤攵收改攻放政故效敌敏救教敢散敬数敲整敷]/,
  },
  {
    name: 'Bộ Nghiễm, Hán & Thi (广/厂/尸 · kiến trúc, tầng lớp)',
    emoji: '🏛️',
    shortHint: 'không gian tòa nhà, cửa tiệm, nhà xưởng và vị trí',
    test: /[广庄庆庇床序库应底店庙府庞废度座庭康庸廉廊廓厂历厉压厌厕厘厚原厢厦厨尸尺尼尽尾局层居屈屉届屋屏展属屡履]/,
  },
  {
    name: 'Bộ Y & Cân (衤/衣/巾 · trang phục, khăn vải)',
    emoji: '👕',
    shortHint: 'quần áo, khăn mũ, trang phục và khuôn mẫu',
    test: /[衣衤补表衫衬衰袖袍被裁裂装裕裤裙褐襟巾币市布帅帆师希帐帕帖帘帚帛帜帝带席帮常帽幅幕]/,
  },
  {
    name: 'Bộ Vũ, Phong & Khí (雨/风/气 · thời tiết, khí quyển)',
    emoji: '🌧️',
    shortHint: 'mây mưa, sương tuyết, làn gió và bầu khí quyển',
    test: /[雨雪雳零雷雹雾需霄霆震霉霍霓霖霜霞露霸风飒飓台刮飘飙飞气氧氢氮氯氛汽]/,
  },
  {
    name: 'Bộ Nạch, Dậu & Huyết (疒/酉/血 · y tế & hương vị)',
    emoji: '🩺',
    shortHint: 'chăm sóc sức khỏe, sự tỉnh táo hoặc hương vị lên men',
    test: /[疒病症疼疾痛瘦疯疲痒痕痉瘫痴瘟疮疫疹痊痔酸痰瘾癌酉配酒醋醒醉酬酱酷酿醇血]/,
  },
  {
    name: 'Bộ Động vật (犭/牜/虫/鱼/鸟/羊/羽)',
    emoji: '🐾',
    shortHint: 'thế giới động vật, chim cá hoặc đặc tính tự nhiên',
    test: /[犬犭犯状犹狂狐狗狠狡独狭狮狱狸狼猎猛猜猪猫献猴猿牛牜牟牡牢牧物牲牵特牺犀犁虫虹虽虾蚁蚊蚕蛇蛋蛙蜂蜜蝶融蟹蠢鱼鲁鲜鲤鲨鲸鸟鸠鸡鸣鸥鸦鸭鸳鸵鸽鸿鹅鹏鹤鹰羊美羞群羡义羽翁翅翊翌翎翔翘翻翼]/,
  },
  {
    name: 'Bộ Ngọc, Thạch, Điền & Huyệt (王/石/田/穴/立/页/耳)',
    emoji: '💎',
    shortHint: 'giá trị cốt lõi, nền đá vững, không gian và nhận thức',
    test: /[王玉弄皇呈全现玲珍珊玻班珠球理琉琢琴琼瑞瑟瑰瑶璃璧环玩石矿码砂砖砚砍研碎碑碗碟硕碰碱碳确磁磨础破硬碍田由甲申电男画畅界畏留畜略番疆穴究穷空穿突窃窄窍窑窗窝立竖站竞竟章竣童竭端亲页顶顷项顺须顽顾顿颁颂预颅领颇颈颊颐频颓颖颗题颜额颠颤耳耶耻耽聊聋职联聘聚聪]/,
  },
];

export function buildRadicalMemoryCue(word: VocabWord): {
  emoji: string;
  tip: string;
} {
  const hanzi = cleanHanziWord(word.hanzi);
  const chars = Array.from(hanzi);

  // Pick thematic emoji from specific character map or 32 radical families
  let chosenEmoji = '';
  for (const ch of chars) {
    const sp = SPECIFIC_CHAR_TIPS[ch];
    if (sp) {
      chosenEmoji = sp.emoji;
      break;
    }
    for (const rule of RADICAL_MEMORY_RULES) {
      if (rule.test.test(ch)) {
        chosenEmoji = rule.emoji;
        break;
      }
    }
    if (chosenEmoji) break;
  }

  // 0. Full 2,771-character Vietnamese decomposition dictionary (100% HSK 1–6 coverage)
  const dictTip = buildWordDecompositionTip(hanzi);
  if (dictTip) {
    return {
      emoji: chosenEmoji || '💡',
      tip: dictTip,
    };
  }

  // 1. Check exact character morphological explanations first
  const exactParts: string[] = [];
  for (const ch of chars) {
    const sp = SPECIFIC_CHAR_TIPS[ch];
    if (sp) {
      if (!chosenEmoji) chosenEmoji = sp.emoji;
      exactParts.push(sp.decomp);
    }
  }
  if (exactParts.length > 0 && exactParts.length === chars.length) {
    return {
      emoji: chosenEmoji || '💡',
      tip: exactParts.slice(0, 2).join(' '),
    };
  }

  // 2. Multi-character radical decomposition across the characters of the word
  const charDecomps: string[] = [];
  for (const ch of chars.slice(0, 3)) {
    const sp = SPECIFIC_CHAR_TIPS[ch];
    if (sp) {
      if (!chosenEmoji) chosenEmoji = sp.emoji;
      charDecomps.push(`${ch}: ${sp.decomp}`);
      continue;
    }
    for (const rule of RADICAL_MEMORY_RULES) {
      if (rule.test.test(ch)) {
        if (!chosenEmoji) chosenEmoji = rule.emoji;
        charDecomps.push(`${ch} (${rule.name} — gợi ý ${rule.shortHint})`);
        break;
      }
    }
  }

  if (charDecomps.length > 0) {
    const cleanMeaning = (word.meaning || '').split(/[;；]/)[0].trim();
    return {
      emoji: chosenEmoji || '💡',
      tip: `Chiết tự «${hanzi}» (${word.pinyin} · ${cleanMeaning}): ${charDecomps.join(' + ')}.`,
    };
  }

  // 3. Structural / semantic cue for pure indicative / grammatical characters (never generic boilerplate)
  const lower = (word.meaning || '').toLowerCase();
  if (/hỏi|gì|nào|đâu|sao|bao nhiêu|mấy/.test(lower)) {
    return {
      emoji: '❓',
      tip: `Từ nghi vấn «${hanzi}» (${word.pinyin}): đặt trực tiếp vào vị trí thông tin cần hỏi trong câu tiếng Trung (không đảo trật tự từ).`,
    };
  }
  return {
    emoji: '✍️',
    tip: `Cấu tạo chữ «${hanzi}» (${word.pinyin}): ghi nhớ mặt chữ qua thứ tự nét chuẩn từ trái sang phải, từ trên xuống dưới gắn với nghĩa «${(word.meaning || '').split(/[;；]/)[0].trim()}».`,
  };
}

/**
 * Synchronous 0ms lookup of visual info for a vocabulary word.
 * Uses 100% curated & semantic Mộc Ngữ illustrations (no ambiguous Wikipedia fallback).
 */
export function peekWordVisual(
  word: VocabWord,
  levelNum: number
): VocabVisualInfo {
  const cue = buildRadicalMemoryCue(word);
  const local = hskVisual(word, levelNum);
  if (local) {
    const meaning = word.hanzi + ' · ' + word.meaning;
    const example = local.usage !== 'scene' && local.cue === word.example?.trim();
    return {
      kind: 'photo', local, imageUrl: null, isSquare: true,
      caption: example ? [local.cue, word.translation].filter(Boolean).join(' · ')
        : local.usage === 'board' ? meaning : local.photo.caption || meaning,
      sourceLabel: 'Ảnh minh họa AI · Mộc Ngữ',
      radicalMemoryTip: cue.tip,
      visualEmoji: cue.emoji,
    };
  }
  const curated = matchCuratedIllustration(word, levelNum);

  if (curated) {
    const { primary, fallback } = getMediaBaseUrls();
    const primaryUrl = `${primary}/vocab-media/${curated.f}?${MEDIA_CACHE_VERSION}`;
    const backupUrl = fallback
      ? `${fallback}/vocab-media/${curated.f}?${MEDIA_CACHE_VERSION}`
      : null;
    const isBareHanziAlt =
      !curated.a || curated.a.trim() === cleanHanziWord(word.hanzi);
    const caption = isBareHanziAlt
      ? `${word.hanzi} (${word.pinyin}) — ${word.meaning}`
      : curated.a!;

    const isSquare =
      (curated.f.startsWith('HSK1/') || curated.f.startsWith('HSK30-1/')) &&
      !curated.f.includes('/clear-');

    return {
      kind: 'curated',
      imageUrl: primaryUrl,
      fallbackImageUrl: backupUrl,
      caption,
      sourceLabel: 'Minh họa Mộc Ngữ',
      cropContextScene: Boolean(curated.c),
      isSquare,
      radicalMemoryTip: curated.mt || cue.tip,
      visualEmoji: cue.emoji,
    };
  }

  return {
    kind: 'mnemonic',
    imageUrl: null,
    caption: `${word.hanzi} (${word.pinyin}) — ${word.meaning}`,
    sourceLabel: 'Chiết tự & Gợi nhớ Mộc Ngữ',
    radicalMemoryTip: cue.tip,
    visualEmoji: cue.emoji,
  };
}

/**
 * Gently prefetches only the next `maxCount` (default 3) upcoming word illustrations
 * ONE BY ONE sequentially, with session-wide URL deduplication so background prefetches
 * NEVER saturate the 6-socket mobile connection pool or block the currently visible card.
 */
export async function prefetchLessonVisuals(
  words: VocabWord[],
  levelNum: number,
  startIndex = 0,
  maxCount = 3
): Promise<void> {
  if (levelNum >= 1 && levelNum <= 6) return;
  await purgeLegacyWikipediaPhotoCacheOnce();
  if (!words || words.length === 0) return;

  const { primary } = getMediaBaseUrls();
  const slice = words.slice(Math.max(0, startIndex), Math.max(0, startIndex) + maxCount);
  const urlsToQueue: string[] = [];

  for (const w of slice) {
    const curated = matchCuratedIllustration(w, levelNum);
    if (curated) {
      const url = `${primary}/vocab-media/${curated.f}?${MEDIA_CACHE_VERSION}`;
      if (!prefetchedUrlSet.has(url)) {
        prefetchedUrlSet.add(url);
        urlsToQueue.push(url);
      }
    }
  }

  if (urlsToQueue.length === 0) return;

  prefetchChain = prefetchChain.then(async () => {
    for (const url of urlsToQueue) {
      try {
        await Image.prefetch(url);
      } catch {
        prefetchedUrlSet.delete(url);
      }
    }
  });
}

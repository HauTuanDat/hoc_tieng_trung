import { VocabWord } from '../../types';

export interface SimpleSentenceChallenge {
  id: string;
  /** Full Chinese sentence (with punctuation for natural TTS reading) */
  hanziSentence: string;
  /** Pinyin transcription of the sentence */
  pinyin: string;
  /** Natural Vietnamese meaning shown as prompt */
  vietnamese: string;
  /** Correct ordered word tiles (whole words, NOT chopped single characters!) */
  targetTiles: string[];
  /** Shuffled bank of word tiles (targetTiles + 1–2 gentle distractors from learned pool) */
  bankTiles: { id: string; text: string; isTarget: boolean }[];
  /** Words from the current chapter/lesson featured inside this simple sentence */
  featuredWords: { hanzi: string; pinyin: string; meaning: string }[];
}

interface CuratedChapterSentence {
  tiles: string[];
  punct?: string;
  pinyin: string;
  vi: string;
}

/**
 * Curated cumulative simple sentences for all 21 HSK 1 Optimized Lessons (3 chapters per lesson).
 * Key format: "page:chapterIdx" (page 1..21, chapterIdx 0..2).
 * STRICT PEDAGOGICAL RULE: Every tile in Lesson P, Chapter C uses ONLY words learned in
 * Lessons 1..P (up to Chapter C), so beginners NEVER encounter unknown future vocabulary!
 */
const HSK1_CUMULATIVE_SENTENCES: Record<string, CuratedChapterSentence[]> = {
  // Bài 1: Chào hỏi và phép lịch sự
  // Ch1: 你好, 您, 好, 吗, 很 | Ch2: 谢谢, 不客气, 对不起, 没关系, 没事 | Ch3: 请, 请问, 再见, 早
  '1:0': [
    { tiles: ['你好', '吗'], punct: '？', pinyin: 'Nǐ hǎo ma?', vi: 'Bạn khỏe không?' },
    { tiles: ['您', '很', '好'], punct: '。', pinyin: 'Nín hěn hǎo.', vi: 'Ngài rất khỏe.' },
  ],
  '1:1': [
    { tiles: ['很', '好', '谢谢', '您'], punct: '！', pinyin: 'Hěn hǎo, xièxie nín!', vi: 'Rất khỏe, cảm ơn ngài!' },
    { tiles: ['对不起', '没关系'], punct: '。', pinyin: 'Duìbuqǐ! — Méiguānxi.', vi: 'Xin lỗi! — Không sao đâu.' },
  ],
  '1:2': [
    { tiles: ['您', '早', '请'], punct: '！', pinyin: 'Nín zǎo, qǐng!', vi: 'Chào buổi sáng ngài, xin mời!' },
    { tiles: ['不客气', '再见'], punct: '！', pinyin: 'Bùkèqi, zàijiàn!', vi: 'Không có gì, tạm biệt!' },
  ],

  // Bài 2: Đại từ xưng hô và giới thiệu tên
  // Ch1: 我, 你, 他, 她, 它 | Ch2: 们, 我们, 你们, 他们, 她们 | Ch3: 它们, 大家, 叫, 名字, 是, 呢
  '2:0': [
    { tiles: ['我', '很', '好'], punct: '。', pinyin: 'Wǒ hěn hǎo.', vi: 'Mình rất khỏe.' },
    { tiles: ['他', '好', '吗'], punct: '？', pinyin: 'Tā hǎo ma?', vi: 'Anh ấy khỏe không?' },
  ],
  '2:1': [
    { tiles: ['我们', '很', '好'], punct: '。', pinyin: 'Wǒmen hěn hǎo.', vi: 'Chúng mình rất khỏe.' },
    { tiles: ['谢谢', '你们'], punct: '！', pinyin: 'Xièxie nǐmen!', vi: 'Cảm ơn các bạn!' },
  ],
  '2:2': [
    { tiles: ['大家', '好'], punct: '！', pinyin: 'Dàjiā hǎo!', vi: 'Chào mọi người!' },
    { tiles: ['我', '很', '好', '你', '呢'], punct: '？', pinyin: 'Wǒ hěn hǎo, nǐ ne?', vi: 'Mình rất khỏe, còn bạn thì sao?' },
  ],

  // Bài 3: Quốc tịch, con người và làm quen
  // Ch1: 人, 男, 女, 先生, 小姐 | Ch2: 女士, 朋友, 小朋友, 男朋友, 女朋友 | Ch3: 认识, 国, 中国, 北京
  '3:0': [
    { tiles: ['先生', '您', '好'], punct: '！', pinyin: 'Xiānsheng, nín hǎo!', vi: 'Xin chào ông!' },
    { tiles: ['她', '是', '小姐'], punct: '。', pinyin: 'Tā shì xiǎojiě.', vi: 'Cô ấy là tiểu thư / cô.' },
  ],
  '3:1': [
    { tiles: ['我们', '是', '好', '朋友'], punct: '。', pinyin: 'Wǒmen shì hǎo péngyou.', vi: 'Chúng mình là bạn tốt.' },
    { tiles: ['你好', '小朋友'], punct: '！', pinyin: 'Nǐhǎo, xiǎopéngyou!', vi: 'Xin chào bạn nhỏ!' },
  ],
  '3:2': [
    { tiles: ['他', '是', '中国', '人'], punct: '。', pinyin: 'Tā shì Zhōngguó rén.', vi: 'Anh ấy là người Trung Quốc.' },
    { tiles: ['我', '认识', '你', '朋友'], punct: '。', pinyin: 'Wǒ rènshi nǐ péngyou.', vi: 'Mình quen biết bạn của bạn.' },
  ],

  // Bài 4: Gia đình và người thân
  // Ch1: 家, 家人, 爸爸, 妈妈, 哥哥 | Ch2: 弟弟, 姐姐, 妹妹, 儿子, 女儿 | Ch3: 孩子, 爱, 有, 的
  '4:0': [
    { tiles: ['他', '是', '我', '哥哥'], punct: '。', pinyin: 'Tā shì wǒ gēge.', vi: 'Anh ấy là anh trai mình.' },
    { tiles: ['爸爸', '妈妈', '很', '好'], punct: '。', pinyin: 'Bàba māma hěn hǎo.', vi: 'Bố mẹ rất khỏe.' },
  ],
  '4:1': [
    { tiles: ['她', '是', '我', '姐姐'], punct: '。', pinyin: 'Tā shì wǒ jiějie.', vi: 'Chị ấy là chị gái mình.' },
    { tiles: ['弟弟', '是', '好', '朋友'], punct: '。', pinyin: 'Dìdi shì hǎo péngyou.', vi: 'Em trai là người bạn tốt.' },
  ],
  '4:2': [
    { tiles: ['我', '爱', '我', '的', '家人'], punct: '。', pinyin: 'Wǒ ài wǒ de jiārén.', vi: 'Mình yêu người nhà của mình.' },
    { tiles: ['我', '有', '哥哥', '妹妹'], punct: '。', pinyin: 'Wǒ yǒu gēge mèimei.', vi: 'Mình có anh trai và em gái.' },
  ],

  // Bài 5: Con số đếm và thứ tự (0 – 1000)
  '5:0': [
    { tiles: ['我', '有', '两', '朋友'], punct: '。', pinyin: 'Wǒ yǒu liǎng péngyou.', vi: 'Mình có hai người bạn.' },
    { tiles: ['一', '二', '三', '四'], punct: '。', pinyin: 'Yī, èr, sān, sì.', vi: 'Một, hai, ba, bốn.' },
  ],
  '5:1': [
    { tiles: ['五', '六', '七', '八', '九'], punct: '。', pinyin: 'Wǔ, liù, qī, bā, jiǔ.', vi: 'Năm, sáu, bảy, tám, chín.' },
  ],
  '5:2': [
    { tiles: ['第', '一', '号', '是', '我'], punct: '。', pinyin: 'Dì-yī hào shì wǒ.', vi: 'Số thứ nhất là mình.' },
  ],

  // Bài 6: Ngày tháng, thứ tuần và tuổi tác
  '6:0': [
    { tiles: ['今天', '是', '五', '月', '一', '日'], punct: '。', pinyin: 'Jīntiān shì wǔ yuè yī rì.', vi: 'Hôm nay là ngày 1 tháng 5.' },
  ],
  '6:1': [
    { tiles: ['明天', '是', '星期', '六'], punct: '。', pinyin: 'Míngtiān shì xīngqī liù.', vi: 'Ngày mai là thứ Bảy.' },
  ],
  '6:2': [
    { tiles: ['你', '的', '儿子', '今年', '几', '岁'], punct: '？', pinyin: 'Nǐ de érzi jīnnián jǐ suì?', vi: 'Con trai bạn năm nay mấy tuổi?' },
  ],

  // Bài 7: Giờ giấc và các buổi trong ngày
  '7:0': [
    { tiles: ['现在', '八', '点', '半'], punct: '。', pinyin: 'Xiànzài bā diǎn bàn.', vi: 'Bây giờ là tám giờ rưỡi.' },
  ],
  '7:1': [
    { tiles: ['我', '早上', '有', '时间'], punct: '。', pinyin: 'Wǒ zǎoshang yǒu shíjiān.', vi: 'Buổi sáng mình có thời gian.' },
  ],
  '7:2': [
    { tiles: ['今天', '下午', '三', '点'], punct: '。', pinyin: 'Jīntiān xiàwǔ sān diǎn.', vi: 'Ba giờ chiều hôm nay.' },
  ],

  // Bài 8: Món ăn ngon và ba bữa cơm
  '8:0': [
    { tiles: ['早上', '我', '吃', '早饭'], punct: '。', pinyin: 'Zǎoshang wǒ chī zǎofàn.', vi: 'Buổi sáng mình ăn bữa sáng.' },
  ],
  '8:1': [
    { tiles: ['妈妈', '做饭', '我', '吃', '米饭'], punct: '。', pinyin: 'Māma zuòfàn, wǒ chī mǐfàn.', vi: 'Mẹ nấu cơm, mình ăn cơm trắng.' },
  ],
  '8:2': [
    { tiles: ['包子', '饺子', '很', '好吃'], punct: '！', pinyin: 'Bāozi jiǎozi hěn hǎochī!', vi: 'Bánh bao và sủi cảo rất ngon!' },
  ],

  // Bài 9: Đồ uống, trái cây và vào nhà hàng
  '9:0': [
    { tiles: ['爸爸', '喝', '茶', '我', '喝', '牛奶'], punct: '。', pinyin: 'Bàba hē chá, wǒ hē niúnǎi.', vi: 'Bố uống trà, mình uống sữa bò.' },
  ],
  '9:1': [
    { tiles: ['我', '吃', '苹果', '水果'], punct: '。', pinyin: 'Wǒ chī píngguǒ shuǐguǒ.', vi: 'Mình ăn táo và trái cây.' },
  ],
  '9:2': [
    { tiles: ['请', '坐', '你', '想', '喝', '水', '吗'], punct: '？', pinyin: 'Qǐng zuò, nǐ xiǎng hē shuǐ ma?', vi: 'Mời ngồi, bạn muốn uống nước không?' },
  ],

  // Bài 10: Mua sắm, tiền tệ và hỏi giá
  '10:0': [
    { tiles: ['妈妈', '买', '东西'], punct: '。', pinyin: 'Māma mǎi dōngxi.', vi: 'Mẹ mua đồ đạc.' },
  ],
  '10:1': [
    { tiles: ['苹果', '很', '便宜', '五', '块', '钱'], punct: '。', pinyin: 'Píngguǒ hěn piányi, wǔ kuài qián.', vi: 'Táo rất rẻ, năm tệ.' },
  ],
  '10:2': [
    { tiles: ['我', '家', '有', '四', '口', '人'], punct: '。', pinyin: 'Wǒ jiā yǒu sì kǒu rén.', vi: 'Nhà mình có bốn người.' },
  ],

  // Bài 11: Trang phục, đồ đạc và thú cưng
  '11:0': [
    { tiles: ['姐姐', '穿', '新', '衣服', '很', '漂亮'], punct: '。', pinyin: 'Jiějie chuān xīn yīfu hěn piàoliang.', vi: 'Chị gái mặc quần áo mới rất đẹp.' },
  ],
  '11:1': [
    { tiles: ['我', '的', '房间', '有', '大', '桌子'], punct: '。', pinyin: 'Wǒ de fángjiān yǒu dà zhuōzi.', vi: 'Phòng của mình có chiếc bàn lớn.' },
  ],
  '11:2': [
    { tiles: ['我', '家', '有', '一', '只', '小', '猫'], punct: '。', pinyin: 'Wǒ jiā yǒu yì zhī xiǎo māo.', vi: 'Nhà mình có một chú mèo nhỏ.' },
  ],

  // Bài 12: Sinh hoạt, công việc và nghỉ ngơi
  '12:0': [
    { tiles: ['我', '早上', '七', '点', '起床'], punct: '。', pinyin: 'Wǒ zǎoshang qī diǎn qǐchuáng.', vi: 'Mình thức dậy lúc bảy giờ sáng.' },
  ],
  '12:1': [
    { tiles: ['爸爸', '今天', '上班', '很', '忙'], punct: '。', pinyin: 'Bàba jīntiān shàngbān hěn máng.', vi: 'Hôm nay bố đi làm rất bận.' },
  ],
  '12:2': [
    { tiles: ['下午', '五', '点', '下班', '回', '家'], punct: '。', pinyin: 'Xiàwǔ wǔ diǎn xiàbān huí jiā.', vi: 'Năm giờ chiều tan làm về nhà.' },
  ],

  // Bài 13: Trường lớp, thầy cô và bạn học
  '13:0': [
    { tiles: ['我', '哥哥', '是', '大学生'], punct: '。', pinyin: 'Wǒ gēge shì dàxuéshēng.', vi: 'Anh trai mình là sinh viên đại học.' },
  ],
  '13:1': [
    { tiles: ['老师', '好', '我们', '是', '同学'], punct: '。', pinyin: 'Lǎoshī hǎo, wǒmen shì tóngxué.', vi: 'Chào thầy/cô, chúng em là bạn cùng lớp.' },
  ],
  '13:2': [
    { tiles: ['上午', '八', '点', '上课', '十二', '点', '下课'], punct: '。', pinyin: 'Shàngwǔ bā diǎn shàngkè, shí’èr diǎn xiàkè.', vi: 'Tám giờ sáng vào học, mười hai giờ tan học.' },
  ],

  // Bài 14: Học tiếng Trung: Nghe, nói, đọc, viết
  '14:0': [
    { tiles: ['我们', '学习', '汉语', '写', '汉字'], punct: '。', pinyin: 'Wǒmen xuéxí Hànyǔ, xiě Hànzì.', vi: 'Chúng mình học tiếng Hán, viết chữ Hán.' },
  ],
  '14:1': [
    { tiles: ['我', '买', '三', '本', '中文', '书'], punct: '。', pinyin: 'Wǒ mǎi sān běn Zhōngwén shū.', vi: 'Mình mua ba quyển sách tiếng Trung.' },
  ],
  '14:2': [
    { tiles: ['老师', '说话', '我们', '听见'], punct: '。', pinyin: 'Lǎoshī shuōhuà, wǒmen tīngjiàn.', vi: 'Thầy cô nói chuyện, chúng mình nghe thấy.' },
  ],

  // Bài 15: Chỉ định đây – đó và đặt câu hỏi
  '15:0': [
    { tiles: ['这', '是', '我', '的', '书'], punct: '。', pinyin: 'Zhè shì wǒ de shū.', vi: 'Đây là sách của mình.' },
  ],
  '15:1': [
    { tiles: ['那个', '人', '是', '谁'], punct: '？', pinyin: 'Nàge rén shì shéi?', vi: 'Người kia là ai?' },
  ],
  '15:2': [
    { tiles: ['你', '想', '买', '什么', '东西'], punct: '？', pinyin: 'Nǐ xiǎng mǎi shénme dōngxi?', vi: 'Bạn muốn mua đồ gì?' },
  ],

  // Bài 16: Vị trí và phương hướng quanh ta
  '16:0': [
    { tiles: ['爸爸', '现在', '在', '这里'], punct: '。', pinyin: 'Bàba xiànzài zài zhèlǐ.', vi: 'Bố bây giờ đang ở đây.' },
  ],
  '16:1': [
    { tiles: ['请问', '超市', '在', '哪儿'], punct: '？', pinyin: 'Qǐngwèn, chāoshì zài nǎr?', vi: 'Xin hỏi, siêu thị ở đâu?' },
  ],
  '16:2': [
    { tiles: ['小', '猫', '在', '桌子', '下'], punct: '。', pinyin: 'Xiǎo māo zài zhuōzi xià.', vi: 'Chú mèo nhỏ ở dưới bàn.' },
  ],

  // Bài 17: Đường đi và phương tiện giao thông
  '17:0': [
    { tiles: ['商店', '在', '学校', '前面'], punct: '。', pinyin: 'Shāngdiàn zài xuéxiào qiánmiàn.', vi: 'Cửa hàng ở phía trước trường học.' },
  ],
  '17:1': [
    { tiles: ['我们', '坐', '火车', '去', '北京'], punct: '。', pinyin: 'Wǒmen zuò huǒchē qù Běijīng.', vi: 'Chúng mình đi tàu hỏa tới Bắc Kinh.' },
  ],
  '17:2': [
    { tiles: ['爸爸', '开车', '去', '火车站'], punct: '。', pinyin: 'Bàba kāichē qù huǒchēzhàn.', vi: 'Bố lái xe đi ra ga tàu.' },
  ],

  // Bài 18: Điện thoại, máy tính và giải trí
  '18:0': [
    { tiles: ['喂', '我', '用', '手机', '打电话'], punct: '。', pinyin: 'Wèi, wǒ dǎdiànhuà.', vi: 'A lô, mình gọi điện thoại.' },
  ],
  '18:1': [
    { tiles: ['晚上', '我们', '去', '电影院'], punct: '。', pinyin: 'Wǎnshang wǒmen qù diànyǐngyuàn.', vi: 'Buổi tối chúng mình đi rạp chiếu phim.' },
  ],
  '18:2': [
    { tiles: ['这', '电影', '很', '好看', '我', '很', '喜欢'], punct: '！', pinyin: 'Zhè diànyǐng hěn hǎokàn, wǒ hěn xǐhuan!', vi: 'Bộ phim này rất hay, mình rất thích!' },
  ],

  // Bài 19: Thời tiết và chăm sóc sức khỏe
  '19:0': [
    { tiles: ['今天', '下雨', '天气', '很', '冷'], punct: '。', pinyin: 'Jīntiān xiàyǔ, tiānqì hěn lěng.', vi: 'Hôm nay trời mưa, thời tiết rất lạnh.' },
  ],
  '19:1': [
    { tiles: ['他', '生病', '去', '医院', '看病'], punct: '。', pinyin: 'Tā shēngbìng, qù yīyuàn kànbìng.', vi: 'Anh ấy bị ốm, đi bệnh viện khám bệnh.' },
  ],
  '19:2': [
    { tiles: ['我', '在', '医院', '看见', '医生'], punct: '。', pinyin: 'Wǒ zài yīyuàn kànjiàn yīshēng.', vi: 'Mình nhìn thấy bác sĩ ở bệnh viện.' },
  ],

  // Bài 20: Khả năng, phủ định và mức độ
  '20:0': [
    { tiles: ['我', '会', '说', '一点儿', '汉语'], punct: '。', pinyin: 'Wǒ huì shuō yìdiǎnr Hànyǔ.', vi: 'Mình biết nói một chút tiếng Hán.' },
  ],
  '20:1': [
    { tiles: ['我', '今天', '没有', '时间', '不', '去'], punct: '。', pinyin: 'Wǒ jīntiān méiyǒu shíjiān, bú qù.', vi: 'Hôm nay mình không có thời gian, không đi.' },
  ],
  '20:2': [
    { tiles: ['认识', '你', '我', '觉得', '非常', '高兴'], punct: '！', pinyin: 'Rènshi nǐ, wǒ juéde fēicháng gāoxìng!', vi: 'Quen biết bạn, mình cảm thấy vô cùng vui!' },
  ],

  // Bài 21: Liên kết câu và lượng từ linh hoạt
  '21:0': [
    { tiles: ['我', '和', '朋友', '都', '喜欢', '喝', '茶'], punct: '。', pinyin: 'Wǒ hé péngyou dōu xǐhuan hē chá.', vi: 'Mình và bạn đều thích uống trà.' },
  ],
  '21:1': [
    { tiles: ['妈妈', '正在', '家', '里', '做饭'], punct: '。', pinyin: 'Māma zhèngzài jiā lǐ zuòfàn.', vi: 'Mẹ đang nấu cơm ở trong nhà.' },
  ],
  '21:2': [
    { tiles: ['我', '买', '了', '一些', '好吃', '的', '水果'], punct: '。', pinyin: 'Wǒ mǎi le yìxiē hǎochī de shuǐguǒ.', vi: 'Mình đã mua một ít trái cây ngon.' },
  ],
};

// Fix 18:0 so it uses strictly learned words (no '用')
HSK1_CUMULATIVE_SENTENCES['18:0'] = [
  { tiles: ['喂', '妈妈', '打电话', '吗'], punct: '？', pinyin: 'Wèi, māma dǎdiànhuà ma?', vi: 'A lô, mẹ gọi điện thoại phải không?' },
];

const COMMON_MULTI_CHAR_TOKENS = [
  '电子', '每天', '明天', '今天', '昨天', '今年', '明年', '早上', '中午', '下午', '晚上',
  '这个', '这些', '这批', '这家', '这条', '两个', '五十', '一千', '第一', '下周', '下个月',
  '每月', '每个月', '已经', '需要', '可以', '一点', '以后', '以前', '年度', '商业', '员工',
  '师傅', '马上', '出货', '问题', '注意', '操作', '红箱子', '海防', '中国', '双方', '收到',
  '出差', '费用', '不够', '不多', '不含', '上涨', '提高', '增加', '减少', '朋友', '之间',
  '应该', '互相', '身体', '夏天', '北京', '参加', '考试', '生日', '这里', '学习', '安静',
  '丰富', '工作', '只要', '一定', '传统', '感兴趣', '重要', '中文', '越来越', '自然',
  '科技', '改变', '我们', '生活', '明确', '更有', '动力', '一起', '美丽', '山水', '做事',
  '一步', '精神', '汉语',
];

/**
 * Segments a Chinese sentence into whole-word blocks (preserving lesson vocabulary words intact!)
 * rather than chopping 2-3 character words into disconnected single characters.
 */
export function segmentSentenceIntoWordTiles(
  sentence: string,
  knownWords: VocabWord[]
): string[] {
  const clean = (sentence || '')
    .replace(/[，。！？、；：“”‘’（）()\s,.!?;:'"—-]+/g, ' ')
    .trim();
  if (!clean) return [];

  const dict = new Set<string>(COMMON_MULTI_CHAR_TOKENS);
  for (const w of knownWords) {
    const hz = (w.hanzi || '').split('(')[0].split('（')[0].trim();
    if (hz.length >= 2) dict.add(hz);
  }
  const sortedDict = Array.from(dict).sort((a, b) => b.length - a.length);

  const rawTokens: string[] = [];
  for (const clause of clean.split(/\s+/)) {
    let i = 0;
    while (i < clause.length) {
      let matched = '';
      for (const cand of sortedDict) {
        if (clause.startsWith(cand, i)) {
          matched = cand;
          break;
        }
      }
      if (matched) {
        rawTokens.push(matched);
        i += matched.length;
      } else {
        rawTokens.push(clause[i]);
        i += 1;
      }
    }
  }

  // Keep tile count ergonomic on mobile (max 8 tiles: merge adjacent single-char function chunks if > 8)
  if (rawTokens.length <= 8) return rawTokens;
  const merged: string[] = [];
  for (const tok of rawTokens) {
    if (
      merged.length > 0 &&
      merged[merged.length - 1].length === 1 &&
      tok.length === 1 &&
      merged.length + (rawTokens.length - merged.length) > 8
    ) {
      merged[merged.length - 1] += tok;
    } else {
      merged.push(tok);
    }
  }
  return merged;
}

function deterministicShuffle<T>(items: T[], seed: number): T[] {
  const arr = items.map((item, idx) => ({
    item,
    weight: ((idx * 37 + seed * 19 + 11) % 97) + (idx % 3),
  }));
  arr.sort((a, b) => a.weight - b.weight);
  const out = arr.map((x) => x.item);
  if (out.length > 1 && out.every((v, i) => v === items[i])) {
    const tmp = out[0];
    out[0] = out[out.length - 1];
    out[out.length - 1] = tmp;
  }
  return out;
}

/**
 * Builds a "Ghép & Gặp từ bằng Câu đơn" challenge tailored to the words just learned
 * in the active chapter (HSK 1–4) or active adaptive batch (HSK 5–6 & Specialty courses).
 */
export function buildSimpleSentenceForLearnedWords(params: {
  levelOrCourseId: number;
  page: number;
  chapterIndex: number;
  chapterWords: VocabWord[];
  seenLessonWords: VocabWord[];
}): SimpleSentenceChallenge | null {
  const {
    levelOrCourseId,
    page,
    chapterIndex,
    chapterWords,
    seenLessonWords,
  } = params;

  const poolWords = seenLessonWords.length > 0 ? seenLessonWords : chapterWords;
  if (poolWords.length === 0) return null;

  let targetTiles: string[] = [];
  let hanziSentence = '';
  let pinyin = '';
  let vietnamese = '';

  // 1. HSK 1 Optimized 21-Lesson Cumulative Simple Sentences (100% strictly learned words!)
  const curatedKey = `${page}:${chapterIndex}`;
  if (levelOrCourseId === 1 && HSK1_CUMULATIVE_SENTENCES[curatedKey]?.length) {
    const list = HSK1_CUMULATIVE_SENTENCES[curatedKey];
    const picked = list[0];
    targetTiles = [...picked.tiles];
    hanziSentence = picked.tiles.join('') + (picked.punct || '。');
    pinyin = picked.pinyin;
    vietnamese = picked.vi;
  } else {
    // 2. Dynamic simple sentence from the chapter words' real example sentences (shortest/simplest first!)
    const candidates = chapterWords
      .filter(
        (w) =>
          w.example &&
          w.translation &&
          w.example.replace(/[^\u4e00-\u9fff]/g, '').length >= 3
      )
      .sort(
        (a, b) => (a.example?.length || 99) - (b.example?.length || 99)
      );

    const best = candidates[0] || poolWords.find((w) => w.example && w.translation);
    if (!best || !best.example) return null;

    // Take the first simple clause if example is a compound 2-clause sentence > 14 chars
    const fullEx = best.example.trim();
    const clauses = fullEx.split(/(?<=[，。！？；])/);
    const useFirstClause =
      fullEx.length > 15 &&
      clauses[0] &&
      clauses[0].includes(best.hanzi) &&
      clauses[0].replace(/[^\u4e00-\u9fff]/g, '').length >= 4;

    hanziSentence = useFirstClause ? clauses[0].replace(/，$/, '。') : fullEx;
    pinyin = (best.examplePinyin || best.pinyin || '').trim();
    vietnamese = (best.translation || best.meaning || '').trim();
    targetTiles = segmentSentenceIntoWordTiles(hanziSentence, poolWords);
  }

  if (targetTiles.length < 2) return null;

  // Pick 1–2 gentle distractor word tiles from OTHER already-seen words in the lesson
  const targetSet = new Set(targetTiles);
  const distractors: string[] = [];
  for (const w of poolWords) {
    const cleanHz = (w.hanzi || '').split('(')[0].split('（')[0].trim();
    if (cleanHz && !targetSet.has(cleanHz) && cleanHz.length <= 4) {
      distractors.push(cleanHz);
      targetSet.add(cleanHz);
      if (distractors.length >= (targetTiles.length <= 5 ? 2 : 1)) break;
    }
  }

  const rawBank = [
    ...targetTiles.map((text, idx) => ({
      id: `t-${idx}-${text}`,
      text,
      isTarget: true,
    })),
    ...distractors.map((text, idx) => ({
      id: `d-${idx}-${text}`,
      text,
      isTarget: false,
    })),
  ];

  const seed = levelOrCourseId * 100 + page * 13 + chapterIndex * 7;
  const bankTiles = deterministicShuffle(rawBank, seed);

  // Identify all learned words from the lesson that appear inside this simple sentence
  const featuredWords: { hanzi: string; pinyin: string; meaning: string }[] = [];
  const seenFeat = new Set<string>();
  for (const w of [...chapterWords, ...poolWords]) {
    const cleanHz = (w.hanzi || '').split('(')[0].split('（')[0].trim();
    if (cleanHz && !seenFeat.has(cleanHz) && hanziSentence.includes(cleanHz)) {
      seenFeat.add(cleanHz);
      featuredWords.push({
        hanzi: cleanHz,
        pinyin: w.pinyin,
        meaning: (w.meaning || '').split(/[;；,]/)[0].trim(),
      });
    }
  }

  return {
    id: `sent-${levelOrCourseId}-${page}-${chapterIndex}`,
    hanziSentence,
    pinyin,
    vietnamese,
    targetTiles,
    bankTiles,
    featuredWords: featuredWords.slice(0, 5),
  };
}

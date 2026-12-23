export const BASIC_COURSE_TITLE = 'Học cơ bản';

export type BasicChineseLine = readonly [hanzi: string, pinyin: string, vietnamese: string];

type KnowledgeBlock = {
  title: string;
  explanation: string;
  examples?: readonly BasicChineseLine[];
};

type CheckQuestion = {
  prompt: string;
  choices: readonly [string, string, string];
  answer: 0 | 1 | 2;
  explanation: string;
};

export type BasicLesson = {
  id: number;
  title: string;
  sourceTitle: string;
  goal: string;
  pronunciation: readonly KnowledgeBlock[];
  grammar?: readonly KnowledgeBlock[];
  vocabulary: readonly BasicChineseLine[];
  dialogue: { setting: string; lines: readonly BasicChineseLine[] };
  practice: readonly string[];
  questions: readonly CheckQuestion[];
};

// Chuyển thể lần lượt từ Chủ đề 1–9 trong bộ Bài giảng mẫu.
// Hội thoại và câu kiểm tra được biên soạn dựa trên các tình huống của mỗi chủ đề.
export const BASIC_LESSONS: readonly BasicLesson[] = [
  {
    id: 1,
    title: 'Chào hỏi và phát âm',
    sourceTitle: '你好 · 谢谢你',
    goal: 'Đọc Pinyin cơ bản và biết cách chào, cảm ơn, xin lỗi.',
    pronunciation: [
      {
        title: 'Thanh mẫu và vận mẫu',
        explanation: 'Thanh mẫu là âm đầu. Bắt đầu với b, p, m, f · d, t, n, l · g, k, h · j, q, x. Vận mẫu là phần vần. Thử ghép và phân biệt ba/pa, da/ta, bu/pu, bai/pai, bao/pao và dou/tou.\n\nVận mẫu để luyện đọc\na, o, e, i, u, ü, er · ai, ei, ao, ou · ia, ie, iao, iou (iu) · ua, uo, uai, uei (ui) · üe · an, en, ang, eng, ong · ian, in, iang, ing, iong · uan, uen (un), uang, ueng · üan, ün.',
        examples: [['八', 'bā', 'tám'], ['趴', 'pā', 'nằm sấp'], ['刀', 'dāo', 'dao'], ['掏', 'tāo', 'móc, moi ra']],
      },
      {
        title: 'Viết âm tiết bắt đầu bằng i, u, ü',
        explanation: 'Khi đứng riêng, i, u, ü viết là yi, wu, yu.\n• i, in, ing → yi, yin, ying.\n• ia, ie, iao, iou, ian, iang, iong → ya, ye, yao, you, yan, yang, yong.\n• u, ua, uo, uai, uei, uan, uang → wu, wa, wo, wai, wei, wan, wang.\n• ü, üe, üan, ün → yu, yue, yuan, yun.',
      },
      {
        title: 'Bốn thanh và biến điệu thanh 3',
        explanation: 'Thanh 1 cao và ngang, thanh 2 đi lên, thanh 3 hạ xuống rồi nhấc lên khi đọc riêng, thanh 4 đi xuống nhanh. Hai thanh 3 liền nhau thường đọc âm trước gần như thanh 2 (nǐ hǎo → ní hǎo), nhưng vẫn giữ dấu gốc khi viết. Khi đứng trước thanh 1, 2 hoặc 4, thanh 3 thường chỉ đọc phần thấp. Thử 你好, 你很好, 很高, 很难, 很大 và 米饭.',
        examples: [['妈', 'mā', 'mẹ'], ['麻', 'má', 'cây gai'], ['马', 'mǎ', 'ngựa'], ['骂', 'mà', 'mắng'], ['你好', 'nǐ hǎo', 'xin chào'], ['很难', 'hěn nán', 'rất khó']],
      },
      {
        title: 'Nhận diện nét chữ Hán',
        explanation: 'Nhóm cơ bản: ngang 横 héng (一), sổ 竖 shù (丨), phẩy 撇 piě (丿), chấm 点 diǎn (丶), mác 捺 nà (㇏) và hất 提 tí (㇀).\n\nNhóm gập, cong và móc: 横折 héngzhé, 竖钩 shùgōu, 竖折 shùzhé, 横折钩 héngzhégōu, 卧钩 wògōu, 竖弯钩 shùwāngōu, 横折弯钩 héngzhéwāngōu, 横撇 héngpiě, 撇点 piědiǎn, 撇折 piězhé, 斜钩 xiégōu và 横折折撇 héngzhézhépiě.',
      },
    ],
    vocabulary: [
      ['你', 'nǐ', 'bạn'], ['好', 'hǎo', 'tốt, khỏe'], ['您', 'nín', 'ông, bà, quý vị (lịch sự)'],
      ['你们', 'nǐmen', 'các bạn'], ['你好', 'nǐ hǎo', 'xin chào'], ['谢谢你', 'xièxie nǐ', 'cảm ơn bạn'],
      ['对不起', 'duìbuqǐ', 'xin lỗi'], ['没关系', 'méi guānxi', 'không sao'],
    ],
    dialogue: {
      setting: 'Gặp bạn mới trong lớp',
      lines: [['你好！', 'Nǐ hǎo!', 'Chào bạn!'], ['你好！', 'Nǐ hǎo!', 'Chào bạn!'], ['谢谢你！', 'Xièxie nǐ!', 'Cảm ơn bạn!'], ['不客气！', 'Bú kèqi!', 'Không có gì!'], ['对不起！', 'Duìbuqǐ!', 'Xin lỗi!'], ['没关系！', 'Méi guānxi!', 'Không sao!']],
    },
    practice: ['Đọc to mā, má, mǎ, mà rồi lặp lại với bā, bá, bǎ, bà.', 'Chào một bạn bằng 你好, chào giáo viên bằng 您好 và chào cả nhóm bằng 你们好.', 'Luyện đáp lại lời cảm ơn và lời xin lỗi.'],
    questions: [
      { prompt: 'Cách viết Pinyin của ü khi đứng riêng là gì?', choices: ['wu', 'yu', 'yi'], answer: 1, explanation: 'ü đứng riêng viết là yu. u viết là wu và i viết là yi.' },
      { prompt: 'Trong 你好 (nǐ hǎo), âm nǐ thường được đọc gần với thanh nào?', choices: ['Thanh 1', 'Thanh 3 đầy đủ', 'Thanh 2'], answer: 2, explanation: 'Hai thanh 3 liền nhau làm thanh 3 đầu đọc gần với thanh 2.' },
      { prompt: 'Đáp lại 对不起 thế nào?', choices: ['没关系', '再见', '谢谢你'], answer: 0, explanation: '对不起 là xin lỗi. 没关系 là không sao.' },
    ],
  },
  {
    id: 2,
    title: 'Hỏi tên, nghề và quốc tịch',
    sourceTitle: '谢谢你（续） · 你叫什么名字',
    goal: 'Tự giới thiệu và hỏi người khác về tên, nghề, quốc tịch.',
    pronunciation: [
      {
        title: 'Thanh mẫu zh, ch, sh, r và z, c, s',
        explanation: 'zh, ch, sh, r dùng đầu lưỡi lùi về phía sau. z, c, s dùng đầu lưỡi gần răng trên. Luyện theo cặp zā/zhā, cā/chā, sā/shā rồi đọc các vần an, en, ang, eng, ong với từng nhóm.',
        examples: [['早', 'zǎo', 'sớm'], ['找', 'zhǎo', 'tìm'], ['草', 'cǎo', 'cỏ'], ['炒', 'chǎo', 'xào'], ['四', 'sì', 'bốn'], ['是', 'shì', 'là']],
      },
      {
        title: 'Thanh nhẹ',
        explanation: 'Âm tiết thanh nhẹ ngắn hơn và không ghi dấu thanh. Cao độ phụ thuộc vào thanh đứng trước. Chú ý âm thứ hai trong māma, bàba, yéye, nǎinai, gēge và âm cuối ở tāmen, hǎo ma, lèi le.',
        examples: [['妈妈', 'māma', 'mẹ'], ['爷爷', 'yéye', 'ông nội'], ['奶奶', 'nǎinai', 'bà nội'], ['爸爸', 'bàba', 'bố']],
      },
      {
        title: 'Ghi dấu thanh, viết tắt và bỏ chấm ü',
        explanation: 'Ưu tiên đặt dấu vào a. Nếu không có a, chọn o hoặc e khi xuất hiện. Với iu và ui, đặt dấu trên nguyên âm sau (liú, guǐ). Sau thanh mẫu, iou, uei, uen rút gọn thành iu, ui, un. Sau j, q, x viết ü mà bỏ hai chấm (ju, qu, xu). Quy tắc này cũng áp dụng cho jue, juan, jun và các dạng tương ứng với q, x.',
        examples: [['好', 'hǎo', 'tốt'], ['飞', 'fēi', 'bay'], ['休息', 'xiūxi', 'nghỉ ngơi'], ['去', 'qù', 'đi']],
      },
      {
        title: 'Biến điệu của 不 và thứ tự nét',
        explanation: '不 đọc bù trước thanh 1, 2, 3. Trước thanh 4, đọc bú. Khi viết chữ Hán, luyện hai quy tắc ngang trước sổ sau (十) và phẩy trước mác sau (人).',
        examples: [['不好', 'bù hǎo', 'không tốt'], ['不吃', 'bù chī', 'không ăn'], ['不会', 'bú huì', 'không biết làm'], ['不是', 'bú shì', 'không phải']],
      },
    ],
    grammar: [
      {
        title: '叫, 是 và câu hỏi với 吗',
        explanation: 'Dùng 我叫… để nói tên và 我是… để nói mình là ai. Thêm 吗 ở cuối câu trần thuật để hỏi có hay không. Dùng 哪国人 để hỏi quốc tịch.',
        examples: [['你叫什么名字？', 'Nǐ jiào shénme míngzi?', 'Bạn tên gì?'], ['你是老师吗？', 'Nǐ shì lǎoshī ma?', 'Bạn là giáo viên phải không?'], ['你是哪国人？', 'Nǐ shì nǎ guó rén?', 'Bạn là người nước nào?']],
      },
    ],
    vocabulary: [
      ['谢谢', 'xièxie', 'cảm ơn'], ['不', 'bù', 'không'], ['不客气', 'bú kèqi', 'không có gì'], ['再见', 'zàijiàn', 'tạm biệt'],
      ['叫', 'jiào', 'gọi là'], ['什么', 'shénme', 'cái gì'], ['名字', 'míngzi', 'tên'], ['我', 'wǒ', 'tôi'],
      ['老师', 'lǎoshī', 'giáo viên'], ['是', 'shì', 'là'], ['吗', 'ma', 'trợ từ hỏi có hoặc không'], ['学生', 'xuésheng', 'học sinh'],
      ['中国', 'Zhōngguó', 'Trung Quốc'], ['人', 'rén', 'người'], ['美国', 'Měiguó', 'Mỹ'], ['越南', 'Yuènán', 'Việt Nam'],
      ['他', 'tā', 'anh ấy'], ['她', 'tā', 'cô ấy'], ['李月', 'Lǐ Yuè', 'Lý Nguyệt (tên riêng)'],
    ],
    dialogue: {
      setting: 'Tự giới thiệu trong lớp',
      lines: [['你好！你叫什么名字？', 'Nǐ hǎo! Nǐ jiào shénme míngzi?', 'Chào bạn! Bạn tên gì?'], ['我叫李月。你是老师吗？', 'Wǒ jiào Lǐ Yuè. Nǐ shì lǎoshī ma?', 'Tôi tên Lý Nguyệt. Bạn là giáo viên phải không?'], ['我不是老师，我是学生。你是哪国人？', 'Wǒ bú shì lǎoshī, wǒ shì xuésheng. Nǐ shì nǎ guó rén?', 'Tôi không phải giáo viên, tôi là học sinh. Bạn là người nước nào?'], ['我是越南人。', 'Wǒ shì Yuènán rén.', 'Tôi là người Việt Nam.']],
    },
    practice: ['Tự nói tên, quốc tịch và nghề nghiệp, rồi đổi vai hỏi bạn học.', 'Đọc 我不是老师 và 不好 để so sánh cách đọc 不.', 'Viết 十 và 人, đọc tên nét theo thứ tự.'],
    questions: [
      { prompt: '不 đọc thế nào trong 不是?', choices: ['bù', 'bǔ', 'bú'], answer: 2, explanation: '是 mang thanh 4 nên 不 chuyển sang thanh 2.' },
      { prompt: 'Câu nào hỏi tên?', choices: ['你叫什么名字？', '你是哪国人？', '你是老师吗？'], answer: 0, explanation: '叫……名字 hỏi tên gọi.' },
      { prompt: 'Trong qù, vận mẫu viết u nhưng đại diện cho âm nào?', choices: ['u', 'ü', 'ou'], answer: 1, explanation: 'Hai chấm trên ü được bỏ khi viết sau j, q, x.' },
    ],
  },
  {
    id: 3,
    title: 'Gia đình và tuổi tác',
    sourceTitle: '她是我的汉语老师 · 她女儿今年二十岁',
    goal: 'Đếm số và hỏi về tuổi, gia đình, bạn bè.',
    pronunciation: [
      {
        title: 'Phân biệt phụ âm và âm mũi cuối',
        explanation: 'Luyện zh, ch, sh, r trong zhīshi, chúshī, shēngrì và rènshi. Thử các cặp an/ang, en/eng, ian/iang, in/ing, uan/uang và uen/ueng. Với -n, đầu lưỡi chạm lợi trên. Với -ng, phần sau lưỡi nâng lên.',
        examples: [['知识', 'zhīshi', 'kiến thức'], ['厨师', 'chúshī', 'đầu bếp'], ['生日', 'shēngrì', 'sinh nhật'], ['认识', 'rènshi', 'quen biết']],
      },
      {
        title: 'Biến điệu của 一 và ôn y, w',
        explanation: 'Đọc yī khi nói riêng, đếm, đọc số thứ tự hoặc đứng cuối cụm số. Trước thanh 1, 2, 3 đọc yì. Trước thanh 4 đọc yí. Ôn cách viết yi, wu, yu và các dạng như yīn, wài, yuán. Dùng dấu tách âm khi một âm tiết bắt đầu bằng a, o, e dễ bị đọc liền (Xī’ān).',
        examples: [['第一', 'dì yī', 'thứ nhất'], ['一张', 'yì zhāng', 'một tờ'], ['一条', 'yì tiáo', 'một (lượng từ)'], ['一种', 'yì zhǒng', 'một loại'], ['一块', 'yí kuài', 'một tệ, một miếng']],
      },
    ],
    grammar: [
      {
        title: 'Đếm số và hỏi tuổi',
        explanation: 'Đếm từ 0 đến 10 bằng 零、一、二、三、四、五、六、七、八、九、十. Đọc 11 là 十一, 20 là 二十, 25 là 二十五 và 100 là 一百. Tuổi dùng 岁. Dùng 几岁 để hỏi tuổi trẻ nhỏ, 多大 để hỏi tuổi nói chung. 了 ở cuối câu có thể báo một mốc tuổi mới.',
        examples: [['你多大了？', 'Nǐ duō dà le?', 'Bạn bao nhiêu tuổi rồi?'], ['你女儿几岁了？', 'Nǐ nǚ’ér jǐ suì le?', 'Con gái bạn mấy tuổi rồi?'], ['她女儿今年二十岁了。', 'Tā nǚ’ér jīnnián èrshí suì le.', 'Con gái cô ấy năm nay 20 tuổi rồi.']],
      },
      {
        title: '谁 hỏi người, 哪 hỏi lựa chọn',
        explanation: 'Đặt 谁 vào chỗ người chưa biết. Dùng 哪 với lượng từ và danh từ để hỏi người hoặc vật nào. Với quốc tịch, hỏi 哪国人.',
        examples: [['他是谁？', 'Tā shì shéi?', 'Anh ấy là ai?'], ['哪本书？', 'Nǎ běn shū?', 'Quyển sách nào?'], ['你是哪国人？', 'Nǐ shì nǎ guó rén?', 'Bạn là người nước nào?']],
      },
      {
        title: 'Sở hữu với 的 và hỏi lại với 呢',
        explanation: 'Mẫu sở hữu là người sở hữu + 的 + danh từ. Trong quan hệ thân thuộc có thể lược 的, như 我妈妈 hoặc 我朋友. Đặt 呢 sau đối tượng khác để hỏi lại thông tin vừa nói.',
        examples: [['这是我的书。', 'Zhè shì wǒ de shū.', 'Đây là sách của tôi.'], ['她是我的汉语老师。', 'Tā shì wǒ de Hànyǔ lǎoshī.', 'Cô ấy là giáo viên tiếng Trung của tôi.'], ['我是学生，你呢？', 'Wǒ shì xuésheng, nǐ ne?', 'Tôi là học sinh, còn bạn?']],
      },
      {
        title: 'Hỏi số người trong nhà',
        explanation: '几 thường hỏi số lượng ít và đi với lượng từ. Dùng 口 khi đếm số người trong gia đình.',
        examples: [['你家有几口人？', 'Nǐ jiā yǒu jǐ kǒu rén?', 'Nhà bạn có mấy người?'], ['我家有三口人。', 'Wǒ jiā yǒu sān kǒu rén.', 'Nhà tôi có ba người.']],
      },
    ],
    vocabulary: [
      ['她', 'tā', 'cô ấy'], ['谁', 'shéi', 'ai'], ['的', 'de', 'trợ từ chỉ sở hữu hoặc nối định ngữ'],
      ['汉语', 'Hànyǔ', 'tiếng Trung'], ['哪', 'nǎ', 'nào'], ['国', 'guó', 'nước, quốc gia'], ['呢', 'ne', 'trợ từ cuối câu'],
      ['他', 'tā', 'anh ấy'], ['同学', 'tóngxué', 'bạn học'], ['朋友', 'péngyou', 'bạn bè'],
      ['家', 'jiā', 'nhà, gia đình'], ['有', 'yǒu', 'có'], ['口', 'kǒu', 'lượng từ chỉ số người trong gia đình'],
      ['女儿', 'nǚ’ér', 'con gái'], ['几', 'jǐ', 'mấy, vài'], ['岁', 'suì', 'tuổi'], ['了', 'le', 'trợ từ, có thể chỉ sự thay đổi'],
      ['今年', 'jīnnián', 'năm nay'], ['多', 'duō', 'nhiều'], ['大', 'dà', 'to, lớn'], ['数字', 'shùzì', 'chữ số'],
    ],
    dialogue: {
      setting: 'Xem ảnh gia đình',
      lines: [['她是谁？', 'Tā shì shéi?', 'Cô ấy là ai?'], ['她是我的汉语老师。', 'Tā shì wǒ de Hànyǔ lǎoshī.', 'Cô ấy là giáo viên tiếng Trung của tôi.'], ['她女儿今年多大了？', 'Tā nǚ’ér jīnnián duō dà le?', 'Con gái cô ấy năm nay bao nhiêu tuổi?'], ['她女儿今年二十岁了。', 'Tā nǚ’ér jīnnián èrshí suì le.', 'Con gái cô ấy năm nay 20 tuổi rồi.']],
    },
    practice: ['Đếm từ 0 đến 10, rồi đọc tuổi của mình và hai người thân.', 'Dịch rồi tự trả lời: Nhà bạn có mấy người? Bạn có bạn Trung Quốc không? Bạn học của bạn bao nhiêu tuổi?', 'Nhìn một ảnh gia đình và giới thiệu từng người bằng 他 / 她 là ai.'],
    questions: [
      { prompt: '一 được đọc thế nào trong 一张?', choices: ['yì', 'yí', 'yī'], answer: 0, explanation: '张 là thanh 1 nên 一 đọc yì.' },
      { prompt: 'Điền lượng từ: 你家有几___人？', choices: ['岁', '口', '本'], answer: 1, explanation: '口 dùng khi đếm số thành viên trong gia đình.' },
      { prompt: 'Câu nào hỏi tuổi?', choices: ['他是谁？', '你家有几口人？', '你多大了？'], answer: 2, explanation: '多大 dùng để hỏi tuổi trong ngữ cảnh nói về người.' },
    ],
  },
  {
    id: 4,
    title: 'Nói về khả năng',
    sourceTitle: '她女儿今年二十岁（续） · 我会说汉语',
    goal: 'Nói mình biết làm gì, mô tả món ăn và hỏi cách đọc, viết.',
    pronunciation: [
      {
        title: 'Âm cuốn lưỡi và dấu tách âm',
        explanation: 'Khi 儿 gắn vào âm tiết trước, Pinyin thêm r vào cuối âm tiết (儿化). Dùng dấu tách âm trước âm tiết bắt đầu bằng a, o, e để đọc đúng ranh giới, như xiān (trước) và Xī’ān (Tây An).',
        examples: [['小孩儿', 'xiǎoháir', 'trẻ em'], ['小鸟儿', 'xiǎoniǎor', 'chim nhỏ'], ['饭馆儿', 'fànguǎnr', 'quán ăn'], ['香水儿', 'xiāngshuǐr', 'nước hoa'], ['西安', 'Xī’ān', 'Tây An']],
      },
      {
        title: 'Vần có âm đệm và phụ âm bật hơi',
        explanation: 'Luyện a/ia/ua, e/ie/üe, ao/iao, ai/uai, ei/uei (ui), ou/iou (iu), an/ian/uan/üan, ang/iang/uang, en/uen (un)/ün, eng/ueng và ong/iong. Với b/p, d/t, g/k, j/q, z/c, zh/ch, âm thứ hai bật hơi mạnh hơn. Đặt một mẩu giấy trước miệng khi đọc để so sánh.',
      },
      {
        title: 'Ghép thanh 1 với bốn thanh',
        explanation: 'Giữ âm đầu cao, ngang rồi chuyển sang thanh đích ở âm thứ hai. Nghe lần lượt các cặp 1–1, 1–2, 1–3 và 1–4.',
        examples: [['咖啡', 'kāfēi', 'cà phê'], ['公园', 'gōngyuán', 'công viên'], ['机场', 'jīchǎng', 'sân bay'], ['车站', 'chēzhàn', 'nhà ga']],
      },
    ],
    grammar: [
      {
        title: '会 và 不会',
        explanation: '会 + động từ chỉ khả năng có được qua học tập. Phủ định bằng 不会.',
        examples: [['我会写汉字。', 'Wǒ huì xiě Hànzì.', 'Tôi biết viết chữ Hán.'], ['我不会做中国菜。', 'Wǒ bú huì zuò Zhōngguó cài.', 'Tôi không biết nấu món Trung Quốc.']],
      },
      {
        title: 'Vị ngữ tính từ',
        explanation: 'Dùng chủ ngữ + 很 + tính từ trong câu miêu tả cơ bản. Dạng phủ định là chủ ngữ + 不 + tính từ.',
        examples: [['中国菜很好吃。', 'Zhōngguó cài hěn hǎochī.', 'Món Trung Quốc ngon.'], ['我妈妈的汉语不好。', 'Wǒ māma de Hànyǔ bù hǎo.', 'Tiếng Trung của mẹ tôi không tốt.']],
      },
      {
        title: '怎么 + động từ',
        explanation: 'Đặt 怎么 trước động từ khi hỏi cách làm. Thử hỏi cách đọc một chữ, cách viết tên hay cách nấu một món.',
        examples: [['这个字怎么读？', 'Zhège zì zěnme dú?', 'Chữ này đọc thế nào?'], ['这个字怎么写？', 'Zhège zì zěnme xiě?', 'Chữ này viết thế nào?']],
      },
    ],
    vocabulary: [
      ['会', 'huì', 'biết làm'], ['说', 'shuō', 'nói'], ['妈妈', 'māma', 'mẹ'], ['菜', 'cài', 'món ăn, rau'],
      ['很', 'hěn', 'rất'], ['好吃', 'hǎochī', 'ngon'], ['做', 'zuò', 'làm, nấu'], ['写', 'xiě', 'viết'],
      ['汉字', 'Hànzì', 'chữ Hán'], ['字', 'zì', 'chữ'], ['怎么', 'zěnme', 'làm thế nào'], ['读', 'dú', 'đọc'],
    ],
    dialogue: {
      setting: 'Nói chuyện về học tiếng và nấu ăn',
      lines: [['你会说汉语吗？', 'Nǐ huì shuō Hànyǔ ma?', 'Bạn biết nói tiếng Trung không?'], ['我会说一点儿。这个字怎么读？', 'Wǒ huì shuō yìdiǎnr. Zhège zì zěnme dú?', 'Tôi biết nói một chút. Chữ này đọc thế nào?'], ['这个字读“菜”。你会做中国菜吗？', 'Zhège zì dú “cài”. Nǐ huì zuò Zhōngguó cài ma?', 'Chữ này đọc là “cài”. Bạn biết nấu món Trung Quốc không?'], ['我不会做，可是我觉得中国菜很好吃。', 'Wǒ bú huì zuò, kěshì wǒ juéde Zhōngguó cài hěn hǎochī.', 'Tôi không biết nấu, nhưng tôi thấy món Trung Quốc ngon.']],
    },
    practice: ['Hỏi và trả lời về khả năng nói tiếng Trung, viết chữ Hán, nấu món Việt và món Trung.', 'Chọn một chữ Hán rồi hỏi bạn học cách đọc và cách viết.', 'Mô tả bằng tiếng Trung một đầu bếp đang nấu ăn hoặc một người đang viết chữ.'],
    questions: [
      { prompt: 'Câu nào có nghĩa “Tôi biết viết chữ Hán”?', choices: ['我想写汉字。', '我会写汉字。', '我在写汉字呢。'], answer: 1, explanation: '会 đứng trước 写 để chỉ khả năng đã học được.' },
      { prompt: 'Câu nào hỏi cách đọc một chữ?', choices: ['这个字是谁的？', '这个字怎么写？', '这个字怎么读？'], answer: 2, explanation: '怎么读 là đọc như thế nào. 怎么写 hỏi cách viết.' },
      { prompt: 'Cách viết Pinyin của 饭馆儿 khi có âm cuốn lưỡi là gì?', choices: ['fànguǎnr', 'fànguǎn’ér', 'fànguǎn'], answer: 0, explanation: 'Âm 儿化 gắn r vào cuối âm tiết guǎn.' },
    ],
  },
  {
    id: 5,
    title: 'Ngày tháng và dự định',
    sourceTitle: '今天几号 · 我想喝茶',
    goal: 'Hỏi thứ, ngày, tháng và nói mình muốn làm gì, đi đâu.',
    pronunciation: [
      {
        title: 'Ghép thanh 2 với bốn thanh',
        explanation: 'Nâng âm đầu của từ rồi chuyển sang âm thứ hai. Nghe và đọc theo các cặp 2–1, 2–2, 2–3 và 2–4.',
        examples: [['时间', 'shíjiān', 'thời gian'], ['银行', 'yínháng', 'ngân hàng'], ['词典', 'cídiǎn', 'từ điển'], ['蓝色', 'lánsè', 'màu xanh lam']],
      },
    ],
    grammar: [
      {
        title: 'Năm, tháng, ngày và thứ',
        explanation: 'Đi từ đơn vị lớn đến nhỏ: 年 → 月 → 日 hoặc 号 → 星期. 号 phổ biến khi nói. 日 hay gặp trong văn bản, lịch và thông báo. Ngày, thứ và tuổi có thể làm vị ngữ trực tiếp, như 今天九月一号, 昨天星期三 và 他二十岁.',
        examples: [['今天几月几号，星期几？', 'Jīntiān jǐ yuè jǐ hào, xīngqī jǐ?', 'Hôm nay là ngày mấy, tháng mấy, thứ mấy?'], ['今天九月一号，星期三。', 'Jīntiān jiǔ yuè yī hào, xīngqī sān.', 'Hôm nay là thứ Tư, ngày 1 tháng 9.']],
      },
      {
        title: '去 + nơi chốn + việc sẽ làm',
        explanation: 'Trong câu liên động, động từ sau 去 + nơi chốn thường nêu mục đích của chuyến đi.',
        examples: [['我去学校看书。', 'Wǒ qù xuéxiào kàn shū.', 'Tôi đến trường đọc sách.'], ['我去中国学习汉语。', 'Wǒ qù Zhōngguó xuéxí Hànyǔ.', 'Tôi đi Trung Quốc học tiếng Trung.']],
      },
      {
        title: '想 và lượng từ 个, 口',
        explanation: '想 + động từ biểu đạt mong muốn hoặc dự định. 个 là lượng từ phổ biến, còn 口 dùng khi đếm người trong gia đình. Dùng 两 trước lượng từ để nói hai đơn vị, như 两个杯子.',
        examples: [['我想喝茶。', 'Wǒ xiǎng hē chá.', 'Tôi muốn uống trà.'], ['我想买一个杯子。', 'Wǒ xiǎng mǎi yí ge bēizi.', 'Tôi muốn mua một cái cốc.'], ['我家有三口人。', 'Wǒ jiā yǒu sān kǒu rén.', 'Nhà tôi có ba người.']],
      },
    ],
    vocabulary: [
      ['请', 'qǐng', 'mời, xin'], ['问', 'wèn', 'hỏi'], ['今天', 'jīntiān', 'hôm nay'], ['号', 'hào', 'ngày trong tháng'],
      ['月', 'yuè', 'tháng'], ['昨天', 'zuótiān', 'hôm qua'], ['明天', 'míngtiān', 'ngày mai'], ['去', 'qù', 'đi'],
      ['学校', 'xuéxiào', 'trường học'], ['看', 'kàn', 'xem, nhìn, thăm'], ['书', 'shū', 'sách'], ['想', 'xiǎng', 'muốn, nghĩ, nhớ'],
      ['喝', 'hē', 'uống'], ['感到', 'gǎndào', 'cảm thấy'], ['茶', 'chá', 'trà'], ['吃', 'chī', 'ăn'],
      ['米饭', 'mǐfàn', 'cơm'], ['下午', 'xiàwǔ', 'buổi chiều'], ['商店', 'shāngdiàn', 'cửa hàng'],
      ['买', 'mǎi', 'mua'], ['个', 'gè', 'lượng từ phổ biến'], ['杯子', 'bēizi', 'cốc, ly'],
      ['年', 'nián', 'năm'], ['日', 'rì', 'ngày'], ['星期', 'xīngqī', 'tuần, thứ trong tuần'],
    ],
    dialogue: {
      setting: 'Hỏi ngày và rủ bạn đi uống trà',
      lines: [['请问，今天几号？', 'Qǐngwèn, jīntiān jǐ hào?', 'Xin hỏi, hôm nay ngày mấy?'], ['今天九月一号，星期三。你下午去哪儿？', 'Jīntiān jiǔ yuè yī hào, xīngqī sān. Nǐ xiàwǔ qù nǎr?', 'Hôm nay là thứ Tư, ngày 1 tháng 9. Chiều bạn đi đâu?'], ['我想去咖啡馆儿喝茶，你呢？', 'Wǒ xiǎng qù kāfēiguǎnr hē chá, nǐ ne?', 'Tôi muốn đến quán cà phê uống trà, còn bạn?'], ['我去学校看书。', 'Wǒ qù xuéxiào kàn shū.', 'Tôi đến trường đọc sách.']],
    },
    practice: ['Nói thứ, ngày, tháng của hôm qua, hôm nay và ngày mai.', 'Trả lời: 明天你去哪儿做什么？ rồi nói dự định cho Chủ nhật.', 'Dùng câu liên động để nói đi đến trường học, đến quán ăn dùng bữa và đến cửa hàng mua cốc.'],
    questions: [
      { prompt: 'Cách nói tự nhiên của “thứ Tư, ngày 1 tháng 9” là gì?', choices: ['星期三一号九月', '一号九月星期三', '九月一号，星期三'], answer: 2, explanation: 'Trong câu này, tháng đứng trước ngày, thứ đứng sau.' },
      { prompt: 'Câu nào nói “Tôi muốn uống trà”?', choices: ['我想喝茶。', '我会喝茶。', '我在喝茶呢。'], answer: 0, explanation: '想 + 喝茶 biểu đạt mong muốn uống trà.' },
      { prompt: 'Trong 我去学校看书, 看书 cho biết điều gì?', choices: ['Thời gian đi', 'Mục đích đến trường', 'Người đi cùng'], answer: 1, explanation: 'Động từ sau 去学校 nêu mục đích là đọc sách.' },
    ],
  },
  {
    id: 6,
    title: 'Hỏi giá, vị trí và nơi làm việc',
    sourceTitle: '我想喝茶（续） · 你儿子在哪儿工作',
    goal: 'Mua hàng, hỏi giá và nói người hoặc vật đang ở đâu.',
    pronunciation: [
      {
        title: 'Ghép thanh 3 với bốn thanh',
        explanation: 'Âm đầu thanh 3 hạ thấp khi đứng trước thanh 1, 2 hoặc 4, và lên như thanh 2 trước một thanh 3 khác. Đọc theo thứ tự 3–1, 3–2, 3–3 và 3–4.',
        examples: [['手机', 'shǒujī', 'điện thoại di động'], ['手镯', 'shǒuzhuó', 'vòng tay'], ['手表', 'shǒubiǎo', 'đồng hồ đeo tay'], ['手套', 'shǒutào', 'găng tay']],
      },
      {
        title: 'Ghép thanh 4 với bốn thanh',
        explanation: 'Đọc rõ hướng đi xuống ở âm đầu. Khi hai thanh 4 nối nhau, âm đầu thường xuống ngắn hơn để chuyển sang âm thứ hai. Nghe lần lượt 4–1, 4–2, 4–3 và 4–4.',
        examples: [['面包', 'miànbāo', 'bánh mì'], ['面条', 'miàntiáo', 'mì sợi'], ['电脑', 'diànnǎo', 'máy tính'], ['电话', 'diànhuà', 'điện thoại']],
      },
    ],
    grammar: [
      {
        title: '多少 và cách nói giá',
        explanation: '多少 hỏi số lượng chưa biết. Lượng từ có thể lược bỏ trong nhiều trường hợp. Hỏi giá bằng 多少钱 và trả lời bằng số + 块, đơn vị khẩu ngữ của 人民币.',
        examples: [['你们学校有多少学生？', 'Nǐmen xuéxiào yǒu duōshao xuésheng?', 'Trường các bạn có bao nhiêu học sinh?'], ['这个杯子多少钱？', 'Zhège bēizi duōshao qián?', 'Cái cốc này bao nhiêu tiền?'], ['二十块。', 'Èrshí kuài.', 'Hai mươi tệ.']],
      },
      {
        title: '在 chỉ vị trí và nơi diễn ra hành động',
        explanation: 'Chủ ngữ + 在 + nơi chốn cho biết vị trí. Chủ ngữ + 在 + nơi chốn + động từ cho biết nơi thực hiện hành động.',
        examples: [['我妈妈在家。', 'Wǒ māma zài jiā.', 'Mẹ tôi ở nhà.'], ['小狗在椅子下面。', 'Xiǎogǒu zài yǐzi xiàmiàn.', 'Chú chó ở dưới ghế.'], ['我儿子在医院工作。', 'Wǒ érzi zài yīyuàn gōngzuò.', 'Con trai tôi làm ở bệnh viện.']],
      },
      {
        title: 'Hỏi chỗ với 哪儿 và 呢',
        explanation: '在 + 哪儿 hỏi ở đâu. Khi vị trí là thông tin đang cần tìm, có thể nói tên người hoặc vật + 呢 để hỏi gọn.',
        examples: [['小猫在哪儿？', 'Xiǎomāo zài nǎr?', 'Con mèo ở đâu?'], ['我的杯子呢？', 'Wǒ de bēizi ne?', 'Cốc của tôi đâu rồi?']],
      },
    ],
    vocabulary: [
      ['这', 'zhè', 'đây, này'], ['多少', 'duōshao', 'bao nhiêu'], ['钱', 'qián', 'tiền'], ['块', 'kuài', 'tệ (khẩu ngữ)'],
      ['那', 'nà', 'đó, kia'], ['小', 'xiǎo', 'nhỏ'], ['猫', 'māo', 'mèo'], ['在', 'zài', 'ở, tại, đang'], ['那儿', 'nàr', 'ở kia'],
      ['狗', 'gǒu', 'chó'], ['椅子', 'yǐzi', 'ghế'], ['下面', 'xiàmiàn', 'bên dưới'], ['下', 'xià', 'dưới, xuống'],
      ['哪儿', 'nǎr', 'ở đâu'], ['工作', 'gōngzuò', 'làm việc, công việc'], ['儿子', 'érzi', 'con trai'],
      ['医院', 'yīyuàn', 'bệnh viện'], ['医生', 'yīshēng', 'bác sĩ'], ['爸爸', 'bàba', 'bố'],
    ],
    dialogue: {
      setting: 'Hỏi giá ở cửa hàng rồi hỏi về nơi làm việc',
      lines: [['请问，这个杯子多少钱？', 'Qǐngwèn, zhège bēizi duōshao qián?', 'Xin hỏi, cái cốc này giá bao nhiêu?'], ['二十块。', 'Èrshí kuài.', 'Hai mươi tệ.'], ['我买一个。你儿子在哪儿工作？', 'Wǒ mǎi yí ge. Nǐ érzi zài nǎr gōngzuò?', 'Tôi mua một cái. Con trai bạn làm ở đâu?'], ['他在医院工作，他是医生。', 'Tā zài yīyuàn gōngzuò, tā shì yīshēng.', 'Anh ấy làm ở bệnh viện, anh ấy là bác sĩ.']],
    },
    practice: ['Đóng vai khách mua cốc, hỏi giá rồi đổi vai làm người bán.', 'Nói con chó ở dưới ghế rồi hỏi vị trí con mèo và cái cốc.', 'Hỏi nơi làm việc của một người, sau đó nói họ làm nghề gì. Ôn lại câu hỏi về ngày tháng và lịch ngày mai.'],
    questions: [
      { prompt: 'Câu nào hỏi giá?', choices: ['这个杯子在哪儿？', '这个杯子多少钱？', '这个杯子怎么样？'], answer: 1, explanation: '多少钱 hỏi bao nhiêu tiền.' },
      { prompt: 'Điền từ: 我儿子___医院工作。', choices: ['有', '是', '在'], answer: 2, explanation: '在医院 đứng trước 工作 để nêu nơi làm việc.' },
      { prompt: 'Ở nhà bạn, câu 我的小猫呢？ hỏi điều gì?', choices: ['Mèo của tôi ở đâu?', 'Mèo của tôi bao tuổi?', 'Mèo của tôi giá bao nhiêu?'], answer: 0, explanation: 'Tên con vật + 呢 có thể hỏi vị trí khi đang tìm nó.' },
    ],
  },
  {
    id: 7,
    title: 'Xin phép và nói giờ',
    sourceTitle: '我能坐这儿吗 · 现在几点',
    goal: 'Mô tả vị trí, xin phép lịch sự và nói giờ sinh hoạt.',
    pronunciation: [
      {
        title: 'Thanh nhẹ trong từ lặp và hậu tố',
        explanation: 'Đọc nhẹ âm tiết thứ hai trong từ lặp thường gặp như bàba, jiějie, mèimei, kànkan. Thanh nhẹ cũng thường gặp với hậu tố 们, 子, 头 trong nǐmen, zhuōzi, shítou. Nghe độ cao khác nhau của thanh nhẹ sau âm mang thanh 1, 2, 3 và 4.',
        examples: [['桌子', 'zhuōzi', 'cái bàn'], ['盘子', 'pánzi', 'cái đĩa'], ['椅子', 'yǐzi', 'cái ghế'], ['裤子', 'kùzi', 'quần'], ['石头', 'shítou', 'hòn đá']],
      },
      {
        title: 'Thanh nhẹ có thể đổi nghĩa',
        explanation: '买卖 đọc mǎimai khi chỉ việc buôn bán, mǎimài khi nhấn hai hành động mua và bán. 大意 đọc dàyi khi chỉ sự sơ ý, dàyì khi nói về đại ý. 老子 đọc Lǎozǐ khi gọi tên Lão Tử và lǎozi trong cách dùng khẩu ngữ.',
      },
    ],
    grammar: [
      {
        title: '有, 没有 và phương vị',
        explanation: 'Nơi chốn + 有 + người hoặc vật diễn tả sự tồn tại. Dùng 没有 để phủ định. Thử gắn 上, 里, 前面, 后面 và 下面 vào danh từ chỉ mốc vị trí.',
        examples: [['桌子上有一本书。', 'Zhuōzi shàng yǒu yì běn shū.', 'Trên bàn có một quyển sách.'], ['学校里没有商店。', 'Xuéxiào lǐ méiyǒu shāngdiàn.', 'Trong trường không có cửa hàng.']],
      },
      {
        title: '和 nối thành phần ngang hàng',
        explanation: 'Dùng 和 để nối danh từ hoặc cụm danh từ trong danh sách.',
        examples: [['桌子上有一台电脑和一本书。', 'Zhuōzi shàng yǒu yì tái diànnǎo hé yì běn shū.', 'Trên bàn có một máy tính và một quyển sách.']],
      },
      {
        title: 'Xin phép với 能 và mời với 请',
        explanation: '能 + động từ có thể diễn tả khả năng hoặc sự cho phép. Dùng 能……吗？ để xin phép. Dùng 请 + động từ khi mời hoặc đề nghị lịch sự.',
        examples: [['我能坐这儿吗？', 'Wǒ néng zuò zhèr ma?', 'Tôi ngồi đây được không?'], ['请坐。', 'Qǐng zuò.', 'Mời ngồi.'], ['请写您的名字。', 'Qǐng xiě nín de míngzi.', 'Xin viết tên của ông/bà.']],
      },
      {
        title: 'Giờ và phút, thời gian trong câu',
        explanation: 'Đọc giờ trước phút với 点 và 分. Dùng 两点 cho 2 giờ và thêm 零 trước phút 01–09. 上午 là buổi sáng, 下午 là buổi chiều, 中午 là buổi trưa. Trạng ngữ thời gian đứng trước động từ, thường sau chủ ngữ hoặc ở đầu câu.',
        examples: [['上午八点', 'shàngwǔ bā diǎn', '8 giờ sáng'], ['两点零五分', 'liǎng diǎn líng wǔ fēn', '2 giờ 05 phút'], ['妈妈六点做饭。', 'Māma liù diǎn zuò fàn.', 'Mẹ nấu cơm lúc 6 giờ.'], ['下午五点他们去看电影。', 'Xiàwǔ wǔ diǎn tāmen qù kàn diànyǐng.', '5 giờ chiều họ đi xem phim.']],
      },
    ],
    vocabulary: [
      ['桌子', 'zhuōzi', 'bàn'], ['上', 'shàng', 'trên, lên'], ['电脑', 'diànnǎo', 'máy tính'], ['和', 'hé', 'và'],
      ['本', 'běn', 'quyển, cuốn'], ['里', 'lǐ', 'trong'], ['前面', 'qiánmiàn', 'phía trước'], ['后面', 'hòumiàn', 'phía sau'],
      ['这儿', 'zhèr', 'ở đây'], ['没有', 'méiyǒu', 'không có'], ['能', 'néng', 'có thể, được phép'], ['坐', 'zuò', 'ngồi'],
      ['现在', 'xiànzài', 'bây giờ'], ['点', 'diǎn', 'giờ'], ['分', 'fēn', 'phút'], ['中午', 'zhōngwǔ', 'buổi trưa'],
      ['吃饭', 'chī fàn', 'ăn cơm'], ['时候', 'shíhou', 'lúc, thời điểm'], ['回', 'huí', 'về, trở lại'],
      ['我们', 'wǒmen', 'chúng tôi, chúng ta'], ['电影', 'diànyǐng', 'phim'], ['王方', 'Wáng Fāng', 'Vương Phương (tên riêng)'],
      ['谢朋', 'Xiè Péng', 'Tạ Bằng (tên riêng)'], ['上午', 'shàngwǔ', 'buổi sáng'],
    ],
    dialogue: {
      setting: 'Xin ngồi ở thư viện và hỏi giờ',
      lines: [['请问，我能坐这儿吗？', 'Qǐngwèn, wǒ néng zuò zhèr ma?', 'Xin hỏi, tôi ngồi đây được không?'], ['能，请坐。', 'Néng, qǐng zuò.', 'Được, mời ngồi.'], ['现在几点？', 'Xiànzài jǐ diǎn?', 'Bây giờ mấy giờ?'], ['现在十一点十分。我们中午十二点吃饭。', 'Xiànzài shíyī diǎn shí fēn. Wǒmen zhōngwǔ shí’èr diǎn chī fàn.', 'Bây giờ là 11 giờ 10. Chúng ta ăn cơm lúc 12 giờ trưa.']],
    },
    practice: ['Mô tả ba đồ vật quanh bạn bằng 有 hoặc 没有 và một từ chỉ vị trí.', 'Xin ngồi ở thư viện rồi đổi vai đáp lại bằng 请坐.', 'Đọc 2:00, 5:30, 11:10, 2:05 và kể lịch sinh hoạt theo giờ của bạn.'],
    questions: [
      { prompt: 'Câu nào có nghĩa “Trên bàn không có sách”?', choices: ['桌子上有书。', '书在桌子上。', '桌子上没有书。'], answer: 2, explanation: '桌子上 nêu nơi chốn và 没有书 nêu rằng ở đó không có sách.' },
      { prompt: 'Nói 2 giờ 05 phút thế nào?', choices: ['两点零五分', '五点零两分', '两点五十分'], answer: 0, explanation: '两点 là 2 giờ. 零五分 là 05 phút.' },
      { prompt: 'Mẫu câu xin phép ngồi ở đây là gì?', choices: ['我会坐这儿。', '我能坐这儿吗？', '我在这儿呢。'], answer: 1, explanation: '能……吗？ dùng để xin phép trong tình huống này.' },
    ],
  },
  {
    id: 8,
    title: 'Thời tiết và sức khỏe',
    sourceTitle: '现在几点（续） · 明天天气怎么样',
    goal: 'Hỏi thời tiết, hỏi thăm sức khỏe và nói về thời hạn.',
    pronunciation: [
      {
        title: 'Từ ba âm tiết bắt đầu bằng thanh 1',
        explanation: 'Giữ âm đầu cao và ngang, sau đó đọc rõ hai thanh còn lại theo nhịp tự nhiên. Thử đổi thanh thứ hai và thứ ba rồi đọc cả cụm liền mạch.',
        examples: [['星期一', 'xīngqīyī', 'thứ Hai'], ['冰激凌', 'bīngjīlíng', 'kem'], ['星期五', 'xīngqīwǔ', 'thứ Sáu'], ['星期六', 'xīngqīliù', 'thứ Bảy'], ['吃苹果', 'chī píngguǒ', 'ăn táo'], ['机器人', 'jīqìrén', 'rô-bốt'], ['吃米饭', 'chī mǐfàn', 'ăn cơm']],
      },
    ],
    grammar: [
      {
        title: 'Mốc thời gian + 前',
        explanation: 'Đặt 前 sau một khoảng thời gian (三天前) để nói bao lâu về trước, hoặc sau một mốc (八点前) để chỉ trước thời điểm đó.',
        examples: [['三天前', 'sān tiān qián', 'ba ngày trước'], ['星期五前能回家吗？', 'Xīngqīwǔ qián néng huí jiā ma?', 'Có thể về nhà trước thứ Sáu không?']],
      },
      {
        title: '怎么样 và vị ngữ chủ–vị',
        explanation: '怎么样 hỏi tình hình hoặc nhận xét. Trong 明天天气很好, 明天 là chủ đề, còn 天气很好 là cụm chủ–vị nêu tình hình. Tương tự, 身体不太好 nói về sức khỏe của 我.',
        examples: [['明天天气怎么样？', 'Míngtiān tiānqì zěnmeyàng?', 'Thời tiết ngày mai thế nào?'], ['你身体怎么样？', 'Nǐ shēntǐ zěnmeyàng?', 'Bạn thấy khỏe thế nào?'], ['我身体不太好。', 'Wǒ shēntǐ bú tài hǎo.', 'Sức khỏe của tôi không được tốt lắm.']],
      },
      {
        title: '太……了 và 不太……',
        explanation: '太 + tính từ + 了 nhấn mức độ cao. Dùng 不太 + tính từ để nói “không … lắm”.',
        examples: [['天气太冷了。', 'Tiānqì tài lěng le.', 'Trời lạnh quá.'], ['今天不太热。', 'Jīntiān bú tài rè.', 'Hôm nay không nóng lắm.']],
      },
      {
        title: '会 chỉ khả năng xảy ra',
        explanation: 'Dùng 会 để nói điều có thể xảy ra trong tương lai. Mẫu hỏi về khả năng có mưa là 会下雨吗？',
        examples: [['今天会下雨吗？', 'Jīntiān huì xiàyǔ ma?', 'Hôm nay liệu có mưa không?'], ['明天她会来。', 'Míngtiān tā huì lái.', 'Ngày mai cô ấy sẽ đến.']],
      },
    ],
    vocabulary: [
      ['住', 'zhù', 'sống, ở'], ['前', 'qián', 'trước'], ['北京', 'Běijīng', 'Bắc Kinh'], ['天气', 'tiānqì', 'thời tiết'],
      ['怎么样', 'zěnmeyàng', 'thế nào'], ['太', 'tài', 'quá'], ['热', 'rè', 'nóng'], ['冷', 'lěng', 'lạnh'],
      ['下午', 'xiàwǔ', 'buổi chiều'], ['下', 'xià', 'dưới, rơi, xuống'], ['雨', 'yǔ', 'mưa'], ['下雨', 'xià yǔ', 'trời mưa'],
      ['小姐', 'xiǎojiě', 'cô (cách xưng gọi)'], ['来', 'lái', 'đến'], ['身体', 'shēntǐ', 'cơ thể, sức khỏe'],
      ['爱', 'ài', 'yêu'], ['些', 'xiē', 'một số, một vài'], ['水果', 'shuǐguǒ', 'trái cây'], ['水', 'shuǐ', 'nước'],
    ],
    dialogue: {
      setting: 'Hỏi thăm sức khỏe và thời tiết',
      lines: [['你身体怎么样？', 'Nǐ shēntǐ zěnmeyàng?', 'Bạn thấy trong người thế nào?'], ['我身体不太好。今天太冷了。', 'Wǒ shēntǐ bú tài hǎo. Jīntiān tài lěng le.', 'Tôi không khỏe lắm. Hôm nay lạnh quá.'], ['明天天气怎么样？会下雨吗？', 'Míngtiān tiānqì zěnmeyàng? Huì xiàyǔ ma?', 'Thời tiết ngày mai thế nào? Có mưa không?'], ['明天不会下雨。我八点前来。', 'Míngtiān bú huì xiàyǔ. Wǒ bā diǎn qián lái.', 'Ngày mai sẽ không mưa. Tôi sẽ đến trước 8 giờ.']],
    },
    practice: ['Hỏi bạn học về sức khỏe, thời tiết và món ăn bằng 怎么样.', 'Chọn một thành phố rồi kể thời tiết hôm qua, hôm nay và dự báo cho ngày mai.', 'Hẹn giờ đến trước 8 giờ và đổi sang một hạn khác bằng 前.'],
    questions: [
      { prompt: '八点前 nghĩa là gì?', choices: ['Sau tám giờ', 'Đúng tám giờ', 'Trước tám giờ'], answer: 2, explanation: 'Mốc giờ đứng trước 前 để chỉ trước thời điểm đó.' },
      { prompt: 'Câu nào hỏi thời tiết ngày mai thế nào?', choices: ['明天天气怎么样？', '明天你去哪儿？', '现在几点？'], answer: 0, explanation: '怎么样 đặt sau 天气 để hỏi tình hình thời tiết.' },
      { prompt: 'Trong 明天会下雨, 会 diễn tả điều gì?', choices: ['Biết làm một việc', 'Khả năng xảy ra', 'Được phép làm một việc'], answer: 1, explanation: 'Ở đây 会 dự báo khả năng trời sẽ mưa.' },
    ],
  },
  {
    id: 9,
    title: 'Gọi điện và nói về sở thích',
    sourceTitle: '他在学做中国菜呢',
    goal: 'Mở đầu cuộc gọi, đọc số điện thoại và nói việc đang làm.',
    pronunciation: [
      {
        title: 'Từ ba âm tiết bắt đầu bằng thanh 2',
        explanation: 'Âm đầu đi lên, sau đó chuyển sang thanh kế tiếp. Nghe từng cụm, đọc lại chậm rồi đọc liền theo nhịp hội thoại.',
        examples: [['研究生', 'yánjiūshēng', 'học viên sau đại học'], ['弹钢琴', 'tán gāngqín', 'chơi đàn piano'], ['图书馆', 'túshūguǎn', 'thư viện'], ['维生素', 'wéishēngsù', 'vitamin'], ['银行家', 'yínhángjiā', 'chủ ngân hàng'], ['游泳衣', 'yóuyǒngyī', 'đồ bơi'], ['博物馆', 'bówùguǎn', 'bảo tàng']],
      },
    ],
    grammar: [
      {
        title: '喂 khi gọi điện',
        explanation: 'Dùng 喂 để bắt máy hoặc bắt đầu cuộc gọi. Có thể hỏi tên người nghe hoặc nhờ gọi một người khác.',
        examples: [['喂，李老师在家吗？', 'Wéi, Lǐ lǎoshī zài jiā ma?', 'A lô, cô Lý có ở nhà không?'], ['我给她打电话。', 'Wǒ gěi tā dǎ diànhuà.', 'Tôi gọi điện cho cô ấy.']],
      },
      {
        title: '在……呢 và 没在',
        explanation: '在 + động từ + 呢 diễn tả hành động đang diễn ra. Có thể bỏ 呢 nếu câu đã rõ. Phủ định hành động đang diễn ra bằng 没在 + động từ.',
        examples: [['你在做什么呢？', 'Nǐ zài zuò shénme ne?', 'Bạn đang làm gì vậy?'], ['他在学做中国菜呢。', 'Tā zài xué zuò Zhōngguó cài ne.', 'Anh ấy đang học nấu món Trung Quốc.'], ['我没在看电视。', 'Wǒ méi zài kàn diànshì.', 'Lúc này tôi không xem tivi.']],
      },
      {
        title: 'Đọc số điện thoại',
        explanation: 'Đọc lần lượt từng chữ số. Số 1 trong dãy số điện thoại thường đọc yāo (幺). Chẳng hạn dãy luyện 1086 đọc yāo líng bā liù.',
        examples: [['幺零八六', 'yāo líng bā liù', '1–0–8–6 (dãy luyện)'], ['八二三零四幺五六', 'bā èr sān líng sì yāo wǔ liù', '8–2–3–0–4–1–5–6 (dãy luyện)']],
      },
      {
        title: 'Lời đề nghị với 吧 và sở thích với 喜欢',
        explanation: 'Đặt 吧 cuối câu để làm lời mời hoặc đề nghị nhẹ hơn. Dùng 喜欢 + danh từ hoặc động từ để nói mình thích gì. Dùng 也 trước động từ để diễn đạt “cũng”.',
        examples: [['我们在家吃饭吧。', 'Wǒmen zài jiā chī fàn ba.', 'Chúng ta ăn cơm ở nhà nhé.'], ['我也喜欢做菜。', 'Wǒ yě xǐhuan zuò cài.', 'Tôi cũng thích nấu ăn.']],
      },
    ],
    vocabulary: [
      ['喂', 'wéi', 'a lô'], ['也', 'yě', 'cũng'], ['学习', 'xuéxí', 'học tập'], ['学', 'xué', 'học'],
      ['大卫', 'Dàwèi', 'Đại Vệ (tên riêng)'], ['上午', 'shàngwǔ', 'buổi sáng'], ['睡觉', 'shuìjiào', 'ngủ'],
      ['电视', 'diànshì', 'tivi'], ['喜欢', 'xǐhuan', 'thích'], ['给', 'gěi', 'cho, gọi cho'],
      ['打电话', 'dǎ diànhuà', 'gọi điện thoại'], ['吧', 'ba', 'nhé, đi (trợ từ cuối câu)'],
    ],
    dialogue: {
      setting: 'Gọi cho bạn đang nấu ăn',
      lines: [['喂，你是大卫吗？', 'Wéi, nǐ shì Dàwèi ma?', 'A lô, bạn có phải Đại Vệ không?'], ['对。你在做什么呢？', 'Duì. Nǐ zài zuò shénme ne?', 'Đúng rồi. Bạn đang làm gì vậy?'], ['我在学做中国菜呢。我喜欢做菜。', 'Wǒ zài xué zuò Zhōngguó cài ne. Wǒ xǐhuan zuò cài.', 'Tôi đang học nấu món Trung Quốc. Tôi thích nấu ăn.'], ['我也喜欢做菜。今天我们一起吃饭吧。', 'Wǒ yě xǐhuan zuò cài. Jīntiān wǒmen yìqǐ chī fàn ba.', 'Tôi cũng thích nấu ăn. Hôm nay mình ăn cơm cùng nhau nhé.']],
    },
    practice: ['Đóng vai gọi điện hỏi bạn đang làm gì và hẹn gọi lại vào buổi chiều.', 'Đọc chậm một dãy số tự đặt rồi nhờ người học cùng nhắc lại.', 'Mô tả bốn tình huống bằng 在……呢: xem tivi, ngủ, gọi điện và nấu ăn.'],
    questions: [
      { prompt: 'Từ nào dùng để mở đầu cuộc gọi?', choices: ['吧', '喂', '也'], answer: 1, explanation: '喂 tương đương “a lô” khi bắt máy hoặc gọi điện.' },
      { prompt: 'Câu nào nói “Anh ấy đang học nấu món Trung Quốc”?', choices: ['他会做中国菜。', '他喜欢吃中国菜。', '他在学做中国菜呢。'], answer: 2, explanation: '在……呢 mô tả việc đang diễn ra.' },
      { prompt: 'Khi đọc số điện thoại, số 1 thường đọc là gì?', choices: ['yāo', 'yào', 'liǎng'], answer: 0, explanation: 'Dùng yāo để đọc số 1 trong dãy số điện thoại.' },
    ],
  },
];

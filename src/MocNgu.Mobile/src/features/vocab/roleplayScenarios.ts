export interface StageApplicationTask {
  title: string;
  objective: string;
  contextHanzi: string;
  contextVi: string;
  listenFirst: boolean;
  question: string;
  choices: string[];
  correctChoice: string;
  explanation: string;
  responseTask: string;
  checklist: string;
  sampleHanzi: string;
  sampleVi: string;
  roleplayScenarioId?: string;
  stageTag?: string;
}

export interface RoleplayQuickReply {
  hanzi: string;
  pinyin: string;
  vi: string;
}

export interface RoleplayScenario {
  id: string;
  emoji: string;
  shortLabel: string;
  title: string;
  courseOrLevel: number;
  page: number;
  stageTag: string;
  aiRole: string;
  learnerGoal: string;
  openingHanzi: string;
  openingPinyin: string;
  openingVi: string;
  quickReplies: RoleplayQuickReply[];
  offlineFollowUps: RoleplayQuickReply[];
  systemRoleInstruction: string;
  applicationTask: StageApplicationTask;
}

export const ROLEPLAY_SCENARIOS: RoleplayScenario[] = [
  {
    id: 'hsk1_stage1',
    emoji: '👋',
    shortLabel: 'Làm quen & Gia đình',
    title: 'Làm quen bạn mới & giới thiệu gia đình',
    courseOrLevel: 1,
    page: 4,
    stageTag: '🌱 Vận dụng Chặng 1 · Giao tiếp & Gia đình',
    aiRole: 'Bạn học mới tên 小华 (Tiểu Hoa)',
    learnerGoal: 'Chào hỏi, giới thiệu tên, quốc tịch và gia đình có mấy người',
    openingHanzi: '你好！我叫小华，我是中国人。你叫什么名字？',
    openingPinyin: 'Nǐ hǎo! Wǒ jiào Xiǎohuá, wǒ shì Zhōngguórén. Nǐ jiào shénme míngzi?',
    openingVi: 'Xin chào! Mình tên là Tiểu Hoa, mình là người Trung Quốc. Bạn tên là gì?',
    quickReplies: [
      { hanzi: '你好！我叫明，我是越南人。', pinyin: 'Nǐ hǎo! Wǒ jiào Míng, wǒ shì Yuènánrén.', vi: 'Chào bạn! Mình tên Minh, mình là người Việt Nam.' },
      { hanzi: '我家有四口人：爸爸、妈妈、哥哥和我。', pinyin: 'Wǒ jiā yǒu sì kǒu rén: bàba, māma, gēge hé wǒ.', vi: 'Nhà mình có 4 người: bố, mẹ, anh trai và mình.' },
      { hanzi: '认识你很高兴！', pinyin: 'Rènshi nǐ hěn gāoxìng!', vi: 'Rất vui được quen biết bạn!' },
    ],
    offlineFollowUps: [
      { hanzi: '太好了！你家有几口人？你爱你的家人吗？', pinyin: 'Tài hǎo le! Nǐ jiā yǒu jǐ kǒu rén? Nǐ ài nǐ de jiārén ma?', vi: 'Tuyệt quá! Nhà bạn có mấy người? Bạn có yêu gia đình mình không?' },
      { hanzi: '认识你我也很高兴！我们是好朋友了。', pinyin: 'Rènshi nǐ wǒ yě hěn gāoxìng! Wǒmen shì hǎo péngyou le.', vi: 'Mình cũng rất vui được quen bạn! Chúng mình là bạn tốt rồi nhé.' },
      { hanzi: '欢迎你来我家玩，明天见！', pinyin: 'Huānyíng nǐ lái wǒ jiā wán, míngtiān jiàn!', vi: 'Hoan nghênh bạn đến nhà mình chơi, mai gặp lại!' },
    ],
    systemRoleInstruction: 'Bạn đóng vai Tiểu Hoa, một bạn học Trung Quốc thân thiện nói từ vựng HSK 1 đơn giản.',
    applicationTask: {
      title: 'Giới thiệu bản thân & gia đình với bạn mới',
      objective: 'Nghe hội thoại làm quen và giới thiệu lại gia đình bằng từ đã học ở Chặng 1.',
      stageTag: '🌱 Hội thoại cuối Chặng 1',
      roleplayScenarioId: 'hsk1_stage1',
      contextHanzi: '小华：你好！你叫什么名字？\n明：你好！我叫明，我是越南人。\n小华：你家有几口人？\n明：我家有四口人：爸爸、妈妈、哥哥和我。',
      contextVi: 'Tiểu Hoa: Chào bạn! Bạn tên là gì?\nMinh: Chào bạn! Mình tên Minh, mình là người Việt Nam.\nTiểu Hoa: Nhà bạn có mấy người?\nMinh: Nhà mình có 4 người: bố, mẹ, anh trai và mình.',
      listenFirst: true,
      question: 'Gia đình bạn Minh có những ai?',
      choices: ['Bố, mẹ, anh trai và Minh.', 'Bố, mẹ, em gái và Minh.', 'Ông, bà, bố và Minh.'],
      correctChoice: 'Bố, mẹ, anh trai và Minh.',
      explanation: 'Minh nói: «爸爸、妈妈、哥哥和我» (bố, mẹ, anh trai và mình).',
      responseTask: 'Viết hoặc nói 1 câu giới thiệu tên và một thành viên trong gia đình bạn.',
      checklist: 'Có «我叫...» hoặc «我家有...口人».',
      sampleHanzi: '我叫明，我家有爸爸、妈妈和妹妹。',
      sampleVi: 'Mình tên Minh, nhà mình có bố, mẹ và em gái.',
    },
  },
  {
    id: 'hsk1_stage2',
    emoji: '🕒',
    shortLabel: 'Hỏi tuổi & Hẹn giờ',
    title: 'Hỏi ngày giờ và hẹn gặp bạn',
    courseOrLevel: 1,
    page: 7,
    stageTag: '🕒 Vận dụng Chặng 2 · Con số & Thời gian',
    aiRole: 'Bạn cùng lớp hẹn đi học nhóm',
    learnerGoal: 'Hỏi hôm nay ngày mấy, thứ mấy và thống nhất giờ gặp',
    openingHanzi: '今天是星期六，我们几点见面？上午九点可以吗？',
    openingPinyin: 'Jīntiān shì xīngqīliù, wǒmen jǐ diǎn jiànmiàn? Shàngwǔ jiǔ diǎn kěyǐ ma?',
    openingVi: 'Hôm nay là thứ Bảy, mấy giờ chúng mình gặp nhau? 9 giờ sáng được không?',
    quickReplies: [
      { hanzi: '上午九点可以，今天天气很好。', pinyin: 'Shàngwǔ jiǔ diǎn kěyǐ, jīntiān tiānqì hěn hǎo.', vi: '9 giờ sáng được, hôm nay thời tiết rất đẹp.' },
      { hanzi: '我上午十点半有时间。', pinyin: 'Wǒ shàngwǔ shí diǎn bàn yǒu shíjiān.', vi: '10 rưỡi sáng mình mới có thời gian.' },
      { hanzi: '明天见，下午三点半不见不散！', pinyin: 'Míngtiān jiàn, xiàwǔ sān diǎn bàn bújiàn búsàn!', vi: 'Mai gặp, 3 rưỡi chiều đúng hẹn nhé!' },
    ],
    offlineFollowUps: [
      { hanzi: '好的，那就十点半吧！对了，你今年多大了？', pinyin: 'Hǎo de, nà jiù shí diǎn bàn ba! Duìle, nǐ jīnnián duō dà le?', vi: 'Được, vậy 10 rưỡi nhé! À này, năm nay bạn bao nhiêu tuổi rồi?' },
      { hanzi: '没问题！我们准时见面。', pinyin: 'Méi wèntí! Wǒmen zhǔnshí jiànmiàn.', vi: 'Không vấn đề! Chúng mình gặp nhau đúng giờ nhé.' },
      { hanzi: '太好了，待会儿见！', pinyin: 'Tài hǎo le, dāihuìr jiàn!', vi: 'Tuyệt quá, lát nữa gặp nhé!' },
    ],
    systemRoleInstruction: 'Bạn đóng vai bạn học Trung Quốc đang hẹn giờ gặp bằng từ vựng HSK 1 (thời gian, số đếm).',
    applicationTask: {
      title: 'Hẹn giờ và hỏi ngày trong tuần',
      objective: 'Xác định đúng ngày giờ trong hội thoại và tự nói lịch hẹn đơn giản.',
      stageTag: '🕒 Hội thoại cuối Chặng 2',
      roleplayScenarioId: 'hsk1_stage2',
      contextHanzi: 'A：明天是星期几？\nB：明天是星期天。我们上午十点一起看书，好吗？\nA：好，明天上午十点见！',
      contextVi: 'A: Ngày mai là thứ mấy?\nB: Ngày mai là Chủ nhật. 10 giờ sáng mai cùng đọc sách nhé?\nA: Được, 10 giờ sáng mai gặp!',
      listenFirst: true,
      question: 'Hai người hẹn đọc sách vào lúc nào?',
      choices: ['10 giờ sáng Chủ nhật.', '10 giờ tối thứ Bảy.', '3 giờ chiều thứ Hai.'],
      correctChoice: '10 giờ sáng Chủ nhật.',
      explanation: 'B nói «明天是星期天。我们上午十点...».',
      responseTask: 'Hãy nói hoặc gõ lịch hẹn một buổi trong ngày kèm giờ bằng tiếng Trung.',
      checklist: 'Dùng buổi (上午/下午) + số giờ (点).',
      sampleHanzi: '今天下午三点半我有时间。',
      sampleVi: 'Chiều nay lúc 3 rưỡi mình có thời gian.',
    },
  },
  {
    id: 'hsk1_stage3',
    emoji: '🍜',
    shortLabel: 'Gọi món ăn',
    title: 'Gọi món ăn & tính tiền tại quán',
    courseOrLevel: 1,
    page: 12,
    stageTag: '🍜 Vận dụng Chặng 3 · Đời sống hằng ngày',
    aiRole: 'Chủ quán ăn Trung Hoa nhiệt tình',
    learnerGoal: 'Gọi đồ ăn/uống (bánh bao, sủi cảo, trà, sữa) và hỏi giá tiền',
    openingHanzi: '欢迎光临！请问您想吃点儿什么？喝茶还是牛奶？',
    openingPinyin: 'Huānyíng guānglín! Qǐngwèn nín xiǎng chī diǎnr shénme? Hē chá háishi niúnǎi?',
    openingVi: 'Hoan nghênh quý khách! Xin hỏi bạn muốn ăn gì? Uống trà hay sữa bò?',
    quickReplies: [
      { hanzi: '我想吃包子和饺子，喝一杯热茶。', pinyin: 'Wǒ xiǎng chī bāozi hé jiǎozi, hē yì bēi rè chá.', vi: 'Mình muốn ăn bánh bao và sủi cảo, uống một cốc trà nóng.' },
      { hanzi: '请问，这些一共多少钱？', pinyin: 'Qǐngwèn, zhèxiē yígòng duōshao qián?', vi: 'Xin hỏi, những thứ này tổng cộng bao nhiêu tiền?' },
      { hanzi: '菜很好吃，谢谢老板！', pinyin: 'Cài hěn hǎochī, xièxie lǎobǎn!', vi: 'Món rất ngon, cảm ơn ông chủ!' },
    ],
    offlineFollowUps: [
      { hanzi: '好的！三个包子、一份饺子和一杯热茶。一共二十五块钱。', pinyin: 'Hǎo de! Sān gè bāozi, yí fèn jiǎozi hé yì bēi rè chá. Yígòng èrshíwǔ kuài qián.', vi: 'Được ngay! 3 bánh bao, 1 phần sủi cảo và 1 cốc trà nóng. Tổng cộng 25 tệ.' },
      { hanzi: '慢慢吃！不够可以再点水果。', pinyin: 'Mànman chī! Bú gòu kěyǐ zài diǎn shuǐguǒ.', vi: 'Chúc ăn ngon miệng! Chưa đủ có thể gọi thêm hoa quả nhé.' },
      { hanzi: '不客气，欢迎下次再来！', pinyin: 'Bú kèqi, huānyíng xià cì zài lái!', vi: 'Đừng khách sáo, lần sau lại ghé nhé!' },
    ],
    systemRoleInstruction: 'Bạn đóng vai chủ quán ăn Trung Quốc, dùng câu ngắn gọn HSK 1 để mời gọi món và báo giá.',
    applicationTask: {
      title: 'Đặt món và hỏi giá ở nhà hàng',
      objective: 'Nghe hội thoại gọi món và tự đặt một bữa ăn kèm đồ uống.',
      stageTag: '🍜 Hội thoại cuối Chặng 3',
      roleplayScenarioId: 'hsk1_stage3',
      contextHanzi: '服务员：请问您想喝什么？\n顾客：我要一杯茶。包子和米饭多少钱？\n服务员：一共十五块钱。',
      contextVi: 'Phục vụ: Xin hỏi bạn muốn uống gì?\nKhách: Tôi lấy một cốc trà. Bánh bao và cơm bao nhiêu tiền?\nPhục vụ: Tổng cộng 15 đồng tệ.',
      listenFirst: true,
      question: 'Khách đã gọi đồ uống gì và tổng tiền hết bao nhiêu?',
      choices: ['Một cốc trà · 15 đồng.', 'Một cốc sữa · 15 đồng.', 'Một cốc cà phê · 20 đồng.'],
      correctChoice: 'Một cốc trà · 15 đồng.',
      explanation: 'Khách gọi «一杯茶» và phục vụ báo «一共十五块钱».',
      responseTask: 'Đóng vai khách hàng, đặt 1 món ăn và 1 đồ uống bằng từ vựng Chặng 3.',
      checklist: 'Dùng «我想吃...» hoặc «我要...» + tên món/đồ uống.',
      sampleHanzi: '我想吃包子，喝一杯牛奶。',
      sampleVi: 'Mình muốn ăn bánh bao và uống một cốc sữa bò.',
    },
  },
  {
    id: 'hsk1_stage4',
    emoji: '🗺️',
    shortLabel: 'Hỏi đường',
    title: 'Hỏi đường ra ga tàu & phương tiện',
    courseOrLevel: 1,
    page: 17,
    stageTag: '🚆 Vận dụng Chặng 4 · Trường lớp & Di chuyển',
    aiRole: 'Người dân địa phương thân thiện ở Bắc Kinh',
    learnerGoal: 'Hỏi đường tới ga tàu/trường học và chọn phương tiện đi lại',
    openingHanzi: '你好！请问你要去哪儿？北京火车站就在前面不远。',
    openingPinyin: 'Nǐ hǎo! Qǐngwèn nǐ yào qù nǎr? Běijīng huǒchēzhàn jiù zài qiánmiàn bù yuǎn.',
    openingVi: 'Chào bạn! Xin hỏi bạn muốn đi đâu? Ga Bắc Kinh ngay phía trước không xa đâu.',
    quickReplies: [
      { hanzi: '请问，学校在火车站左边还是右边？', pinyin: 'Qǐngwèn, xuéxiào zài huǒchēzhàn zuǒbiān háishi yòubiān?', vi: 'Xin hỏi, trường học ở bên trái hay bên phải nhà ga ạ?' },
      { hanzi: '坐地铁去还是坐出租车快？', pinyin: 'Zuò dìtiě qù háishi zuò chūzūchē kuài?', vi: 'Đi tàu điện ngầm hay đi taxi nhanh hơn ạ?' },
      { hanzi: '太感谢您了，再见！', pinyin: 'Tài gǎnxiè nín le, zàijiàn!', vi: 'Cảm ơn bác nhiều lắm, chào bác ạ!' },
    ],
    offlineFollowUps: [
      { hanzi: '学校在火车站右边，旁边还有一个书店。', pinyin: 'Xuéxiào zài huǒchēzhàn yòubiān, pángbiān hái yǒu yí gè shūdiàn.', vi: 'Trường học ở bên phải nhà ga, bên cạnh còn có một hiệu sách nữa.' },
      { hanzi: '现在坐地铁很快，十分钟就到了！', pinyin: 'Xiànzài zuò dìtiě hěn kuài, shí fēnzhōng jiù dào le!', vi: 'Giờ đi tàu điện ngầm rất nhanh, 10 phút là tới rồi!' },
      { hanzi: '不客气，祝你一路平安！', pinyin: 'Bú kèqi, zhù nǐ yílù píngān!', vi: 'Đừng khách sáo, chúc bạn đi đường bình an!' },
    ],
    systemRoleInstruction: 'Bạn đóng vai người chỉ đường thân thiện ở Bắc Kinh, dùng từ chỉ phương hướng (前面, 左边, 右边, 地铁, 火车站).',
    applicationTask: {
      title: 'Hỏi đường & chọn phương tiện đi lại',
      objective: 'Nghe chỉ dẫn vị trí và biết hỏi đường đến địa điểm mong muốn.',
      stageTag: '🚆 Hội thoại cuối Chặng 4',
      roleplayScenarioId: 'hsk1_stage4',
      contextHanzi: '游客：请问，火车站在哪儿？\n路人：火车站在学校前面。你可以坐地铁去。\n游客：谢谢您！',
      contextVi: 'Du khách: Xin hỏi nhà ga ở đâu ạ?\nNgười qua đường: Nhà ga ở phía trước trường học. Bạn có thể đi tàu điện ngầm.\nDu khách: Cảm ơn ngài!',
      listenFirst: true,
      question: 'Nhà ga nằm ở vị trí nào so với trường học?',
      choices: ['Phía trước trường học.', 'Phía sau trường học.', 'Bên trong nhà hàng.'],
      correctChoice: 'Phía trước trường học.',
      explanation: 'Người chỉ đường nói «火车站在学校前面».',
      responseTask: 'Viết hoặc nói 1 câu hỏi đường hoặc nói cách bạn đi đến trường/công ty.',
      checklist: 'Có địa điểm hoặc phương tiện (学校, 火车站, 坐地铁/公共汽车).',
      sampleHanzi: '我每天坐地铁去学校，火车站在学校前面。',
      sampleVi: 'Mỗi ngày mình đi tàu điện đến trường, nhà ga ở phía trước trường.',
    },
  },
  {
    id: 'hsk1_stage5',
    emoji: '📞',
    shortLabel: 'Hỏi thăm & Kế hoạch',
    title: 'Gọi điện hỏi thăm sức khỏe & hẹn cuối tuần',
    courseOrLevel: 1,
    page: 21,
    stageTag: '💬 Vận dụng Chặng 5 · Tổng hợp giao tiếp HSK 1',
    aiRole: 'Bạn thân đang gọi điện hỏi thăm',
    learnerGoal: 'Hỏi thời tiết hôm nay, sức khỏe và thống nhất kế hoạch đi chơi/học bài',
    openingHanzi: '喂，你好！今天天气有点冷，你身体好吗？明天有空一起看电影吗？',
    openingPinyin: 'Wèi, nǐ hǎo! Jīntiān tiānqì yǒudiǎn lěng, nǐ shēntǐ hǎo ma? Míngtiān yǒukòng yìqǐ kàn diànyǐng ma?',
    openingVi: 'Alo chào bạn! Hôm nay trời hơi lạnh, sức khỏe bạn ổn không? Mai rảnh cùng đi xem phim nhé?',
    quickReplies: [
      { hanzi: '我身体很好！天气有点冷，我多穿一点衣服。', pinyin: 'Wǒ shēntǐ hěn hǎo! Tiānqì yǒudiǎn lěng, wǒ duō chuān yìdiǎn yīfu.', vi: 'Sức khỏe mình rất tốt! Trời hơi lạnh nên mình mặc thêm chút áo.' },
      { hanzi: '太好了！明天下午一起去看电影吧。', pinyin: 'Tài hǎo le! Míngtiān xiàwǔ yìqǐ qù kàn diànyǐng ba.', vi: 'Tuyệt quá! Chiều mai cùng đi xem phim nhé.' },
      { hanzi: '我现在能用汉语聊天了，真开心！', pinyin: 'Wǒ xiànzài néng yòng Hànyǔ liáotiān le, zhēn kāixīn!', vi: 'Giờ mình đã nói chuyện bằng tiếng Trung được rồi, vui thật!' },
    ],
    offlineFollowUps: [
      { hanzi: '太棒了！你的汉语说得越来越好了，明天下午两点电影院见！', pinyin: 'Tài bàng le! Nǐ de Hànyǔ shuō de yuèláiyuè hǎo le, míngtiān xiàwǔ liǎng diǎn diànyǐngyuàn jiàn!', vi: 'Tuyệt vời! Tiếng Trung của bạn ngày càng giỏi rồi, 2 giờ chiều mai gặp ở rạp phim nhé!' },
      { hanzi: '如果下雨，我们就在家里一起喝茶学习。', pinyin: 'Rúguǒ xiàyǔ, wǒmen jiù zài jiā lǐ yìqǐ hē chá xuéxí.', vi: 'Nếu trời mưa thì tụi mình ở nhà cùng uống trà học bài nhé.' },
      { hanzi: '一言为定！记得多喝热水，明天见！', pinyin: 'Yìyánwéidìng! Jìde duō hē rè shuǐ, míngtiān jiàn!', vi: 'Quyết định vậy nhé! Nhớ uống nhiều nước ấm, mai gặp!' },
    ],
    systemRoleInstruction: 'Bạn đóng vai người bạn thân gọi điện bằng từ vựng HSK 1 (thời tiết, sức khỏe, sở thích, rủ đi chơi).',
    applicationTask: {
      title: 'Tổng kết HSK 1 · Hỏi thăm & lên kế hoạch',
      objective: 'Hoàn thành bài nghe tổng hợp cuối chặng 5 và phản hồi tự nhiên bằng câu ghép.',
      stageTag: '💬 Hội thoại tổng kết Chặng 5',
      roleplayScenarioId: 'hsk1_stage5',
      contextHanzi: '朋友：今天天气很好，不冷也不热。你想去看电影还是买书？\n我：我先去书店买一本好书，然后我们一起看电影吧！',
      contextVi: 'Bạn: Hôm nay thời tiết đẹp quá, không lạnh cũng không nóng. Bạn muốn đi xem phim hay mua sách?\nMình: Mình ghé hiệu sách mua một cuốn sách hay trước, rồi tụi mình cùng đi xem phim nhé!',
      listenFirst: true,
      question: 'Bạn sẽ làm việc gì trước rồi mới đi xem phim?',
      choices: ['Ghé hiệu sách mua sách.', 'Đi ăn sủi cảo ở nhà hàng.', 'Đi ra sân bay đón bạn.'],
      correctChoice: 'Ghé hiệu sách mua sách.',
      explanation: 'Câu nói rõ «先去书店买一本好书，然后...看电影».',
      responseTask: 'Hãy tự nói hoặc gõ 1–2 câu tổng kết khả năng tiếng Trung hoặc dự định ngày mai của bạn.',
      checklist: 'Dùng liên kết thời gian hoặc năng lực (因为 / 先 / 会 / 能).',
      sampleHanzi: '我现在会说一点儿汉语了，明天想去书店买书。',
      sampleVi: 'Bây giờ mình đã biết nói chút tiếng Trung rồi, ngày mai muốn đi hiệu sách mua sách.',
    },
  },
  {
    id: 'spec_factory',
    emoji: '🏭',
    shortLabel: 'Gặp tổ trưởng xưởng',
    title: 'Báo lỗi máy, hàng lỗi & ca tăng ca với tổ trưởng',
    courseOrLevel: 101,
    page: 3,
    stageTag: '🏭 Vận dụng Chuyên ngành · Công xưởng',
    aiRole: 'Tổ trưởng xưởng (陈组长 — Tổ trưởng Trần)',
    learnerGoal: 'Báo cáo sự cố máy, xử lý hàng lỗi (不良品) và xác nhận lịch tăng ca',
    openingHanzi: '小陈，今天这条生产线的产量怎么样？有没有发现不良品？',
    openingPinyin: 'Xiǎo Chén, jīntiān zhè tiáo shēngchǎnxiàn de chǎnliàng zěnmeyàng? Yǒu méiyǒu fāxiàn bùliángpǐn?',
    openingVi: 'Tiểu Trần, hôm nay sản lượng dây chuyền này sao rồi? Có phát hiện hàng lỗi không?',
    quickReplies: [
      { hanzi: '组长，这台机器坏了，我已经停机，请叫维修师傅来检查。', pinyin: 'Zǔzhǎng, zhè tái jīqì huài le, wǒ yǐjīng tíngjī, qǐng jiào wéixiū shīfu lái jiǎnchá.', vi: 'Tổ trưởng ơi, máy này hỏng rồi, em đã dừng máy, anh gọi thợ bảo trì qua kiểm tra nhé.' },
      { hanzi: '不良品我已经放在红箱子里了，其他产品都合格。', pinyin: 'Bùliángpǐn wǒ yǐjīng fàng zài hóng xiāngzi lǐ le, qítā chǎnpǐn dōu hégé.', vi: 'Hàng lỗi em đã bỏ vào thùng đỏ rồi, các sản phẩm khác đều đạt chuẩn ạ.' },
      { hanzi: '今天晚上需要加班两个小时吗，组长？', pinyin: 'Jīntiān wǎnshang xūyào jiābān liǎng gè xiǎoshí ma, zǔzhǎng?', vi: 'Tối nay có cần tăng ca 2 tiếng không tổ trưởng?' },
    ],
    offlineFollowUps: [
      { hanzi: '做得很好！停机处理很正确，维修师傅五分钟后就到。注意戴好手套确保安全！', pinyin: 'Zuò de hěn hǎo! Tíngjī chǔlǐ hěn zhèngquè, wéixiū shīfu wǔ fēnzhōng hòu jiù dào. Zhùyì dài hǎo shǒutào quèbǎo ānquán!', vi: 'Làm tốt lắm! Dừng máy xử lý rất đúng quy trình, thợ bảo trì 5 phút nữa tới. Nhớ đeo găng tay đảm bảo an toàn nhé!' },
      { hanzi: '质量是第一位的！今晚这条线加班两小时，八点下班。', pinyin: 'Zhìliàng shì dì-yī wèi de! Jīnwǎn zhè tiáo xiàn jiābān liǎng xiǎoshí, bā diǎn xiàbān.', vi: 'Chất lượng là trên hết! Tối nay chuyền này tăng ca 2 tiếng, 8 giờ tan làm nhé.' },
      { hanzi: '收到，辛苦你了！有问题随时向我汇报。', pinyin: 'Shōudào, xīnkǔ nǐ le! Yǒu wèntí suíshí xiàng wǒ huìbào.', vi: 'Đã rõ, vất vả cho bạn rồi! Có vấn đề gì cứ báo ngay cho tôi.' },
    ],
    systemRoleInstruction: 'Bạn đóng vai Tổ trưởng phân xưởng Trung Quốc (陈组长), giao tiếp ngắn gọn thực tế dùng từ công xưởng (车间, 机器, 不良品, 合格, 停机, 维修, 加班).',
    applicationTask: {
      title: 'Trao đổi với tổ trưởng về chất lượng & an toàn xưởng',
      objective: 'Xử lý tình huống máy hỏng, hàng lỗi và nhắc an toàn lao động.',
      stageTag: '🏭 Vận dụng thực chiến Công xưởng',
      roleplayScenarioId: 'spec_factory',
      contextHanzi: '工人：组长，三号机器有点问题。\n组长：马上停机，我已经叫维修师傅了。不良品放到红箱子里。\n工人：好的，出货前我会再检查一遍。',
      contextVi: 'Công nhân: Tổ trưởng, máy số 3 có chút sự cố.\nTổ trưởng: Dừng máy ngay đi, tôi đã gọi thợ bảo trì rồi. Hàng lỗi bỏ vào thùng đỏ nhé.\nCông nhân: Vâng, trước khi xuất hàng em sẽ kiểm tra lại một lượt.',
      listenFirst: true,
      question: 'Khi phát hiện hàng lỗi (不良品), công nhân cần xử lý thế nào?',
      choices: ['Để riêng vào thùng màu đỏ.', 'Đóng gói xuất hàng ngay.', 'Giấu trong ký túc xá.'],
      correctChoice: 'Để riêng vào thùng màu đỏ.',
      explanation: 'Tổ trưởng dặn rõ «不良品放到红箱子里».',
      responseTask: 'Viết hoặc nói 1 câu báo cáo máy hỏng hoặc nhắc đeo găng tay an toàn trong xưởng.',
      checklist: 'Dùng từ công xưởng (机器, 停机, 维修, 安全 hoặc 手套).',
      sampleHanzi: '机器坏了，大家注意安全，操作时一定要戴手套。',
      sampleVi: 'Máy hỏng rồi, mọi người chú ý an toàn, khi thao tác nhất định phải đeo găng tay.',
    },
  },
  {
    id: 'spec_trade',
    emoji: '🚢',
    shortLabel: 'Chốt đơn XNK',
    title: 'Đàm phán báo giá & chốt đơn xuất nhập khẩu',
    courseOrLevel: 102,
    page: 3,
    stageTag: '🚢 Vận dụng Chuyên ngành · XNK',
    aiRole: 'Đối tác thu mua (王经理 — Giám đốc Vương)',
    learnerGoal: 'Báo giá, trao đổi gửi hàng mẫu, điều khoản thanh toán và ngày giao tàu',
    openingHanzi: '您好！我对贵公司的咖啡很感兴趣，请先发一份报价单和样品条件好吗？',
    openingPinyin: 'Nínhǎo! Wǒ duì guì gōngsī de kāfēi hěn gǎn xìngqù, qǐng xiān fā yí fèn bàojiàdān hé yàngpǐn tiáojiàn hǎo ma?',
    openingVi: 'Chào anh/chị! Tôi rất quan tâm cà phê bên công ty anh/chị, vui lòng gửi báo giá và điều kiện hàng mẫu trước nhé?',
    quickReplies: [
      { hanzi: '没问题！我们明天先寄样品，价格可以再优惠一点。', pinyin: 'Méi wèntí! Wǒmen míngtiān xiān jì yàngpǐn, jiàgé kěyǐ zài yōuhuì yìdiǎn.', vi: 'Không vấn đề! Ngày mai chúng tôi gửi hàng mẫu trước, giá có thể ưu đãi thêm một chút.' },
      { hanzi: '如果双方满意，我们下周签合同并安排报关装柜。', pinyin: 'Rúguǒ shuāngfāng mǎnyì, wǒmen xià zhōu qiān hétong bìng ānpái bàoguān zhuāngguì.', vi: 'Nếu hai bên hài lòng, tuần sau chúng ta ký hợp đồng và sắp xếp khai hải quan đóng container.' },
      { hanzi: '海运大概十天到港，收到提单后安排付款。', pinyin: 'Hǎiyùn dàgài shí tiān dào gǎng, shōudào tídān hòu ānpái fùkuǎn.', vi: 'Đường biển khoảng 10 ngày tới cảng, nhận vận đơn xong sẽ thanh toán.' },
    ],
    offlineFollowUps: [
      { hanzi: '价格很合理！样品确认合格后，我们就签第一个货柜的订单。', pinyin: 'Jiàgé hěn hélǐ! Yàngpǐn quèrèn hégé hòu, wǒmen jiù qiān dì-yī gè huòguì de dìngdān.', vi: 'Giá rất hợp lý! Sau khi xác nhận hàng mẫu đạt chuẩn, chúng tôi sẽ ký đơn 1 container đầu tiên.' },
      { hanzi: '请记得把发票、装箱单和原产地证随货准备好。', pinyin: 'Qǐng jìde bǎ fāpiào, zhuāngxiāngdān hé yuánchǎndìzhèng suí huò zhǔnbèi hǎo.', vi: 'Nhớ chuẩn bị đầy đủ hóa đơn, phiếu đóng gói và chứng nhận xuất xứ theo lô hàng nhé.' },
      { hanzi: '合作愉快！期待长期供货。', pinyin: 'Hézuò yúkuài! Qīdài chángqī gōnghuò.', vi: 'Hợp tác vui vẻ! Mong được hợp tác cung ứng lâu dài.' },
    ],
    systemRoleInstruction: 'Bạn đóng vai Giám đốc thu mua đối tác Trung Quốc (王经理), trao đổi ngắn gọn về XNK (报价, 样品, 订单, 合同, 付款, 海运).',
    applicationTask: {
      title: 'Đàm phán báo giá và ký hợp đồng xuất khẩu',
      objective: 'Nắm các bước gửi mẫu, ký hợp đồng và xác nhận lịch giao hàng XNK.',
      stageTag: '🚢 Vận dụng thực chiến XNK',
      roleplayScenarioId: 'spec_trade',
      contextHanzi: '客户：这个价格可以便宜一点吗？我们先要看看样品。\n销售：可以的，明天寄样品给您。满意的话我们下周签合同。',
      contextVi: 'Khách: Giá này rẻ hơn chút được không? Chúng tôi xem hàng mẫu trước.\nSales: Được ạ, ngày mai gửi mẫu qua. Nếu ưng tuần sau ký hợp đồng nhé.',
      listenFirst: true,
      question: 'Bên bán sẽ làm gì vào ngày mai để đối tác kiểm tra trước khi ký hợp đồng?',
      choices: ['Gửi hàng mẫu (寄样品).', 'Thanh toán toàn bộ tiền.', 'Hủy đơn hàng.'],
      correctChoice: 'Gửi hàng mẫu (寄样品).',
      explanation: 'Nhân viên kinh doanh nói «明天寄样品给您».',
      responseTask: 'Viết hoặc nói 1 câu trao đổi về báo giá, hợp đồng hoặc thanh toán.',
      checklist: 'Có thuật ngữ XNK (报价, 样品, 合同 hoặc 付款).',
      sampleHanzi: '请给我们最新报价，双方确认后明天签合同并付款。',
      sampleVi: 'Xin gửi báo giá mới nhất, sau khi hai bên xác nhận ngày mai sẽ ký hợp đồng và thanh toán.',
    },
  },
  {
    id: 'spec_accounting',
    emoji: '🧾',
    shortLabel: 'Đối chiếu kế toán',
    title: 'Kiểm tra hóa đơn, chứng từ & thanh toán công nợ',
    courseOrLevel: 103,
    page: 3,
    stageTag: '🧾 Vận dụng Chuyên ngành · Kế toán',
    aiRole: 'Kế toán trưởng (林会计 — Chị Lâm)',
    learnerGoal: 'Đối chiếu hóa đơn thuế, kiểm tra số tiền chi phí và xác nhận chuyển khoản',
    openingHanzi: '小陈，这个月的采购发票和报销单据都对好账了吗？',
    openingPinyin: 'Xiǎo Chén, zhège yuè de cǎigòu fāpiào hé bàoxiāo dānjù dōu duì hǎo zhàng le ma?',
    openingVi: 'Tiểu Trần ơi, hóa đơn mua hàng và chứng từ thanh toán tháng này đã đối chiếu sổ sách xong hết chưa?',
    quickReplies: [
      { hanzi: '林姐，发票金额已经核对清楚，一共五万元，可以入账了。', pinyin: 'Lín jiě, fāpiào jīn\'é yǐjīng héduì qīngchu, yígòng wǔ wàn yuán, kěyǐ rùzhàng le.', vi: 'Chị Lâm ơi, số tiền hóa đơn đã đối chiếu rõ, tổng 5 vạn tệ, hạch toán được rồi ạ.' },
      { hanzi: '供应商的银行账号我再确认一次，周五前安排转账。', pinyin: 'Gōngyìngshāng de yínháng zhànghào wǒ zài quèrèn yí cì, zhōuwǔ qián ānpái zhuǎnzhàng.', vi: 'Số tài khoản ngân hàng nhà cung cấp em kiểm tra lại lần nữa rồi trước thứ Sáu chuyển khoản ạ.' },
      { hanzi: '税务报表我已经做好了，请您审核签字。', pinyin: 'Shuìwù bàobiǎo wǒ yǐjīng zuò hǎo le, qǐng nín shěnhé qiānzì.', vi: 'Báo cáo thuế em đã làm xong rồi, mời chị duyệt và ký ạ.' },
    ],
    offlineFollowUps: [
      { hanzi: '好，记住每笔费用都要有合法发票和审批签字才能转账。', pinyin: 'Hǎo, jìzhù měi bǐ fèiyòng dōu yào yǒu héfǎ fāpiào hé shěnpī qiānzì cái néng zhuǎnzhàng.', vi: 'Tốt, nhớ mọi khoản chi phí đều phải có hóa đơn hợp lệ và chữ ký duyệt mới được chuyển khoản nhé.' },
      { hanzi: '应收账款也要提醒业务员跟进回款，月末我们要按时结账。', pinyin: 'Yīngshōu zhàngkuǎn yě yào tíxǐng yèwùyuán gēnjìn huíkuǎn, yuèmò wǒmen yào ànshí jiézhàng.', vi: 'Công nợ phải thu cũng nhắc kinh doanh bám tiến độ thu tiền, cuối tháng phải khóa sổ đúng hạn.' },
      { hanzi: '没问题，辛苦你把凭证整理归档！', pinyin: 'Méi wèntí, xīnkǔ nǐ bǎ píngzhèng zhěnglǐ guīdàng!', vi: 'Ổn rồi, vất vả cho bạn sắp xếp lưu trữ chứng từ nhé!' },
    ],
    systemRoleInstruction: 'Bạn đóng vai Kế toán trưởng (林会计), nói ngắn gọn rõ ràng về nghiệp vụ kế toán (发票, 对账, 报销, 转账, 税收, 报表).',
    applicationTask: {
      title: 'Đối chiếu hóa đơn & xác nhận chuyển khoản cuối tháng',
      objective: 'Xử lý đối chiếu chứng từ hợp lệ trước khi chuyển khoản thanh toán.',
      stageTag: '🧾 Vận dụng thực chiến Kế toán',
      roleplayScenarioId: 'spec_accounting',
      contextHanzi: '会计：这笔采购的发票到了吗？\n出纳：到了，金额和合同完全一致，今天下午可以安排转账。',
      contextVi: 'Kế toán: Hóa đơn mua hàng khoản này tới chưa?\nThủ quỹ: Tới rồi ạ, số tiền khớp hoàn toàn với hợp đồng, chiều nay có thể sắp xếp chuyển khoản.',
      listenFirst: true,
      question: 'Vì sao thủ quỹ có thể sắp xếp chuyển khoản vào chiều nay?',
      choices: ['Vì đã có hóa đơn và số tiền khớp hợp đồng.', 'Vì chưa cần kiểm tra hóa đơn.', 'Vì đã hủy hợp đồng.'],
      correctChoice: 'Vì đã có hóa đơn và số tiền khớp hợp đồng.',
      explanation: '«发票到了» và «金额和合同完全一致» nên đủ điều kiện chuyển khoản.',
      responseTask: 'Viết hoặc nói 1 câu trao đổi về hóa đơn, chuyển khoản hoặc đối chiếu sổ sách.',
      checklist: 'Có từ chuyên ngành kế toán (发票, 转账, 对账 hoặc 报表).',
      sampleHanzi: '发票金额核对无误后，我马上安排银行转账。',
      sampleVi: 'Sau khi đối chiếu số tiền hóa đơn không sai sót, tôi sẽ sắp xếp chuyển khoản ngân hàng ngay.',
    },
  },
];

export function getRoleplayScenarioById(id: string): RoleplayScenario | undefined {
  return ROLEPLAY_SCENARIOS.find((s) => s.id === id);
}

export function getStageApplicationScenario(
  levelOrCourseId: number,
  page: number
): RoleplayScenario | null {
  return (
    ROLEPLAY_SCENARIOS.find(
      (s) => s.courseOrLevel === levelOrCourseId && s.page === page
    ) || null
  );
}

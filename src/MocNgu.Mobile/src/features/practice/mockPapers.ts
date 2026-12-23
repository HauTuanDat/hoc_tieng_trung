import type { Question } from './examEngine';
import { scenes, type Scene } from './examScenes';

// Original questions for the two-section HSK 2.0 format. The prompts, answer
// key and explanations travel with the draft so future edits do not change a grade.
const listen = 'Nghe';
const read = 'Đọc';
type Skill = typeof listen | typeof read;
type PictureCheck = [text: string, picture: Scene, matches: boolean, note: string, pinyin?: string];
type PictureMatch = [text: string, answer: Scene, note: string, pinyin?: string];
type Choice = [text: string, pinyin: string, answer: number, note: string];

function checks(skill: Skill, items: PictureCheck[]): Question[] {
  return items.map(([text, picture, matches, note, pinyin]) => ({
    skill, part: 1, text, picture, pinyin, note, choices: ['Đúng', 'Sai'], correct: matches ? 0 : 1,
    prompt: skill === listen ? 'Nội dung bạn nghe có khớp với ảnh?' : 'Từ này có khớp với ảnh?',
  }));
}

function pictures(skill: Skill, part: number, options: Scene[], items: PictureMatch[]): Question[] {
  return items.map(([text, answer, note, pinyin]) => ({
    skill, part, text, pinyin, note, correct: options.indexOf(answer),
    prompt: skill === listen ? 'Nghe và chọn ảnh phù hợp.' : 'Chọn ảnh phù hợp với câu.',
    pictures: options, choices: options.map(id => scenes[id].label),
  }));
}

function reading(part: number, prompt: string, choices: string[], items: Choice[]): Question[] {
  return items.map(([text, pinyin, correct, note]) => ({
    skill: read, part, prompt, text, pinyin, choices, correct, note,
  }));
}

type ListeningChoice = [lines: string, options: string[], correct: number, explanation: string];
function listening(part: number, items: ListeningChoice[]): Question[] {
  return items.map(([text, choices, correct, note]) => ({
    skill: listen, part, prompt: 'Nghe câu hỏi và chọn đáp án.', text, choices, correct, note,
  }));
}

const match = 'Chọn lời đáp phù hợp.';
const fill = 'Chọn từ điền vào chỗ trống.';
const hsk1: Question[] = [
  ...checks(listen, [
    ['一只小猫。', 'cat', true, '小猫 là mèo con. Ảnh là một con mèo.'],
    ['两本书。', 'fruit', false, '两本书 là hai quyển sách. Ảnh lại là 水果, một giỏ trái cây.'],
    ['一把椅子。', 'chair', true, '椅子 là ghế. 把 là lượng từ thường dùng cho ghế.'],
    ['我的电脑。', 'mobile-phone', false, '电脑 là máy tính, còn vật trong ảnh là 手机, điện thoại di động.'],
    ['一个苹果。', 'one-apple', true, '一个 chỉ một vật. Trong ảnh có đúng một quả táo.'],
  ]),
  ...pictures(listen, 2, ['snow', 'raining', 'school'], [
    ['今天下雨了。', 'raining', '下雨 là mưa, hãy tìm chiếc ô dưới trời mưa.'],
  ]),
  ...pictures(listen, 2, ['write', 'in-progress-reading', 'sleep'], [
    ['她在写字。', 'write', '写字 nghĩa là viết chữ. 在 cho biết hành động đang diễn ra.'],
  ]),
  ...pictures(listen, 2, ['train', 'car', 'airplane'], [
    ['我们坐飞机去北京。', 'airplane', '坐飞机 là đi máy bay. 北京 là nơi đến.'],
  ]),
  ...pictures(listen, 2, ['dog', 'cat', 'doctor'], [
    ['我家有一只小狗。', 'dog', '狗 là chó, khác với 猫 là mèo.'],
  ]),
  ...pictures(listen, 2, ['school', 'hospital', 'movie'], [
    ['妈妈在医院工作。', 'hospital', '医院 là bệnh viện. Câu nói về nơi mẹ làm việc.'],
  ]),
  ...pictures(listen, 3, ['movie', 'doctor', 'sleep', 'in-progress-reading', 'buy'], [
    ['她在做什么？\n她在看书。', 'in-progress-reading', '看书 là đọc sách. Người trả lời mô tả điều cô ấy đang làm.'],
    ['你妈妈是老师吗？\n不是，她是医生。', 'doctor', '不是 phủ định nghề giáo viên. Nghề đúng là 医生, bác sĩ.'],
    ['你去哪儿？\n我去商店买东西。', 'buy', '买东西 là mua đồ, phù hợp với cảnh mua hàng.'],
    ['我们去看电影，好吗？\n好，下午去吧。', 'movie', '看电影 là xem phim. Hai người hẹn đi vào buổi chiều.'],
    ['他怎么不说话？\n他在睡觉呢。', 'sleep', '睡觉 nghĩa là ngủ. Đây là lý do người đó không nói chuyện.'],
  ]),
  ...listening(4, [
    ['我有三个中国朋友。\n她有几个中国朋友？', ['两个\nliǎng ge', '三个\nsān ge', '四个\nsì ge'], 1, '三个中国朋友 nghĩa là ba người bạn Trung Quốc.'],
    ['现在八点，我九点去学校。\n他几点去学校？', ['九点\njiǔ diǎn', '八点\nbā diǎn', '十点\nshí diǎn'], 0, '八点 là giờ hiện tại. 九点 mới là giờ đến trường.'],
    ['我不喝茶，我想喝水。\n她想喝什么？', ['茶\nchá', '咖啡\nkāfēi', '水\nshuǐ'], 2, '不喝茶 nghĩa là không uống trà. 想喝水 cho biết cô ấy muốn uống nước.'],
    ['今天是星期二。\n明天是星期几？', ['星期一\nxīngqīyī', '星期三\nxīngqīsān', '星期二\nxīngqīèr'], 1, 'Hôm nay là thứ Ba (星期二). Ngày mai là thứ Tư (星期三).'],
    ['这本书是我妈妈的。\n这是谁的书？', ['老师的\nlǎoshī de', '爸爸的\nbàba de', '妈妈的\nmāma de'], 2, '妈妈的 có nghĩa là của mẹ. 的 chỉ người sở hữu quyển sách.'],
  ]),
  ...checks(read, [
    ['书', 'book', true, '书 là sách. Ảnh có một quyển sách đang mở.', 'shū'],
    ['桌子', 'chair', false, '桌子 là bàn. Vật trong ảnh là 椅子, ghế.', 'zhuōzi'],
    ['电脑', 'computer', true, '电脑 là máy tính. Bàn phím và màn hình là hai chi tiết giúp nhận ra nó.', 'diànnǎo'],
    ['猫', 'dog', false, '猫 là mèo. Ảnh là 狗, con chó.', 'māo'],
    ['衣服', 'clothes', true, '衣服 là quần áo. Bạn có thể thấy quần áo trên giá.', 'yīfu'],
  ]),
  ...pictures(read, 2, ['cook', 'fruit', 'car', 'raining', 'work'], [
    ['外面下雨了。', 'raining', '外面 là bên ngoài, 下雨 là trời mưa.', 'Wàimiàn xià yǔ le.'],
    ['我买了很多水果。', 'fruit', '很多水果 là nhiều trái cây. Chọn giỏ có nhiều loại quả.', 'Wǒ mǎi le hěn duō shuǐguǒ.'],
    ['妈妈在做饭。', 'cook', '做饭 là nấu ăn, trong ảnh có người đang nấu ăn.', 'Māma zài zuò fàn.'],
    ['她在用电脑工作。', 'work', '工作 là làm việc. Trong ảnh có người đang làm việc bằng máy tính.', 'Tā zài yòng diànnǎo gōngzuò.'],
    ['这辆车是我的。', 'car', '辆 là lượng từ cho xe. 车 là xe.', 'Zhè liàng chē shì wǒ de.'],
  ]),
  ...reading(3, match, ['在桌子上。\nZài zhuōzi shang.', '我姓王。\nWǒ xìng Wáng.', '五块钱。\nWǔ kuài qián.', '没关系。\nMéi guānxi.', '她六岁。\nTā liù suì.'], [
    ['这个杯子多少钱？', 'Zhège bēizi duōshao qián?', 2, '多少钱 hỏi giá tiền. 五块钱 là năm tệ.'],
    ['你女儿几岁了？', 'Nǐ nǚ’ér jǐ suì le?', 4, '几岁 hỏi tuổi. 她六岁 nghĩa là bé sáu tuổi.'],
    ['请问，您贵姓？', 'Qǐngwèn, nín guìxìng?', 1, '贵姓 là cách hỏi họ lịch sự. 我姓王 nghĩa là tôi họ Vương.'],
    ['对不起，我来晚了。', 'Duìbuqǐ, wǒ lái wǎn le.', 3, 'Đáp lại lời xin lỗi bằng 没关系, không sao.'],
    ['我的书在哪儿？', 'Wǒ de shū zài nǎr?', 0, '在哪儿 hỏi vị trí. 在桌子上 nghĩa là ở trên bàn.'],
  ]),
  ...reading(4, fill, ['谁\nshéi', '吃\nchī', '本\nběn', '很\nhěn', '去\nqù'], [
    ['我想（　）北京。', 'Wǒ xiǎng (　) Běijīng.', 4, '去 đứng trước địa điểm. 我想去北京 là tôi muốn đi Bắc Kinh.'],
    ['这（　）书是老师的。', 'Zhè (　) shū shì lǎoshī de.', 2, '本 là lượng từ của sách. 这本书 là quyển sách này.'],
    ['今天（　）热。', 'Jīntiān (　) rè.', 3, '很 bổ nghĩa cho 热. Hôm nay rất nóng.'],
    ['他是（　）？', 'Tā shì (　)?', 0, '谁 dùng để hỏi người. 他是谁 nghĩa là anh ấy là ai?'],
    ['你想（　）什么菜？', 'Nǐ xiǎng (　) shénme cài?', 1, '吃菜 là ăn món ăn. Câu hỏi có nghĩa là bạn muốn ăn món gì?'],
  ]),
];

const hsk2: Question[] = [
  ...checks(listen, [
    ['这儿没有水果。', 'fruit', false, '没有水果 nghĩa là không có trái cây. Trong ảnh có cả một giỏ quả.'],
    ['她正在唱歌。', 'sing', true, '唱歌 nghĩa là hát. Cô ấy đang cầm micro hát.'],
    ['今天下大雪了。', 'snow', true, '下雪 là tuyết rơi. 大雪 là tuyết lớn.'],
    ['她在房间里睡觉。', 'in-progress-reading', false, 'Cô ấy đang đọc sách trên ghế, trái với 睡觉, ngủ.'],
    ['他正在喝水。', 'drink', true, '喝水 là uống nước. 正在 nhấn mạnh hành động đang diễn ra.'],
    ['这是一件新衣服。', 'book', false, '新衣服 là quần áo mới. Trong ảnh là một quyển sách.'],
    ['我们坐飞机来这儿的。', 'car', false, '飞机 là máy bay. Ảnh lại cho thấy một chiếc ô tô.'],
    ['这儿有一台电脑。', 'computer', true, '一台电脑 nghĩa là một chiếc máy tính.'],
    ['她在听音乐。', 'listen', true, '听音乐 là nghe nhạc. Cô ấy đang đeo tai nghe.'],
    ['这是我的小狗。', 'cat', false, '小狗 là chó con. Vật nuôi trong ảnh là một con mèo.'],
  ]),
  ...pictures(listen, 2, ['see-doctor', 'go-to-school', 'write', 'movie', 'buy'], [
    ['你要买什么？\n我想买点儿菜。', 'buy', '买点儿菜 là mua ít rau. Hãy chọn cảnh mua hàng.'],
    ['你们晚上去哪儿？\n去看新电影。', 'movie', '看新电影 là đi xem phim mới.'],
    ['你怎么了？\n我不舒服，来看看医生。', 'see-doctor', '不舒服 là không khỏe. Người nói đang đi khám bệnh.'],
    ['你在做什么？\n我在写今天的作业。', 'write', '写作业 là viết bài tập. Chọn hình bàn tay đang viết.'],
    ['她去哪儿？\n她背着书包去上学。', 'go-to-school', '背着书包 là đeo cặp, 上学 là đi học.'],
  ]),
  ...pictures(listen, 2, ['railway-station', 'dog', 'airplane', 'mobile-phone', 'raining'], [
    ['外面天气怎么样？\n还在下雨呢。', 'raining', '还在下雨 nghĩa là ngoài trời vẫn đang mưa.'],
    ['你家有什么小动物？\n一只小狗。', 'dog', '一只小狗 là một con chó nhỏ.'],
    ['去上海坐火车吗？\n不，我们坐飞机。', 'airplane', 'Người trả lời phủ định đi tàu và chọn máy bay.'],
    ['我们在哪儿见面？\n在火车站吧。', 'railway-station', '火车站 là ga tàu. Hai người hẹn gặp nhau ở đó.'],
    ['你昨天买了什么？\n一部手机。', 'mobile-phone', '手机 là điện thoại di động. 部 là lượng từ thường dùng cho điện thoại.'],
  ]),
  ...listening(3, [
    ['你每天几点起床？\n平时六点，星期天七点。\n星期天他几点起床？', ['六点\nliù diǎn', '七点\nqī diǎn', '八点\nbā diǎn'], 1, '平时 là ngày thường. Chủ nhật (星期天) người nói dậy lúc bảy giờ.'],
    ['这两个杯子多少钱？\n一个十块，两个十八块。\n买两个杯子要多少钱？', ['十八块\nshíbā kuài', '十块\nshí kuài', '二十块\nèrshí kuài'], 0, 'Giá mua cả hai đã được nêu rõ là 两个十八块, tức 18 tệ.'],
    ['你是坐公共汽车来的吗？\n不是，我走路来的。\n他怎么来的？', ['坐车\nzuò chē', '跑步\npǎobù', '走路\nzǒulù'], 2, '走路 là đi bộ. Không chọn phương tiện chỉ được nhắc ở câu hỏi.'],
    ['你的手机在哪儿？\n在我的书包里。\n手机在哪儿？', ['桌子上\nzhuōzi shang', '书包里\nshūbāo lǐ', '床下\nchuáng xià'], 1, '书包里 là bên trong cặp sách. 里 chỉ vị trí bên trong.'],
    ['你想喝牛奶还是茶？\n我想喝茶。\n他想喝什么？', ['茶\nchá', '水\nshuǐ', '牛奶\nniúnǎi'], 0, '还是 nêu hai lựa chọn. Người trả lời chọn 茶.'],
    ['你姐姐比你大几岁？\n我二十，她二十三。\n姐姐大几岁？', ['一岁\nyí suì', '两岁\nliǎng suì', '三岁\nsān suì'], 2, 'Chị 23 tuổi còn người nói 20 tuổi. Chênh lệch là 3 tuổi.'],
    ['你什么时候去北京？\n下个月，九月。\n他几月去北京？', ['八月\nbā yuè', '九月\njiǔ yuè', '十月\nshí yuè'], 1, '九月 là tháng Chín. 下个月 là tháng sau.'],
    ['今天谁做饭？\n爸爸在家，他做。\n今天谁做饭？', ['爸爸\nbàba', '妈妈\nmāma', '哥哥\ngēge'], 0, '他 trong câu trả lời chỉ 爸爸, người bố sẽ nấu cơm.'],
    ['昨天的考试怎么样？\n题不多，但是很难。\n她觉得考试怎么样？', ['很容易\nhěn róngyì', '题很多\ntí hěn duō', '很难\nhěn nán'], 2, '题不多 là ít câu. Sau 但是, người nói đánh giá đề rất khó.'],
    ['还要多长时间到学校？\n再走五分钟就到了。\n还要走几分钟？', ['十五分钟\nshíwǔ fēnzhōng', '五分钟\nwǔ fēnzhōng', '十分钟\nshí fēnzhōng'], 1, '再走五分钟 nghĩa là đi thêm năm phút. Phân biệt 五 và 十五.'],
  ]),
  ...listening(4, [
    ['今天去游泳吗？\n现在不行，我要上课。\n那明天呢？\n好，明天下午见。\n他们什么时候去游泳？', ['今天下午\njīntiān xiàwǔ', '明天上午\nmíngtiān shàngwǔ', '明天下午\nmíngtiān xiàwǔ'], 2, 'Lịch ban đầu bị từ chối vì phải đi học. Lời hẹn cuối là chiều mai.'],
    ['这是你的书吗？\n不是，是我妹妹的。\n她在哪儿？\n她去学校了。\n这本书是谁的？', ['妹妹的\nmèimei de', '姐姐的\njiějie de', '老师的\nlǎoshī de'], 0, '是我妹妹的 cho biết sách của em gái. 学校 chỉ nơi em ấy đến.'],
    ['你怎么不吃了？\n我吃了两碗饭了。\n再吃点儿鱼吧。\n好，谢谢。\n他还想吃什么？', ['米饭\nmǐfàn', '鱼\nyú', '鸡蛋\njīdàn'], 1, 'Người nói đã ăn hai bát cơm và đồng ý ăn thêm cá.'],
    ['你买到票了吗？\n买到了，星期五的。\n上午还是下午？\n上午十点的火车。\n火车什么时候开？', ['星期四上午\nxīngqīsì shàngwǔ', '星期五下午\nxīngqīwǔ xiàwǔ', '星期五上午\nxīngqīwǔ shàngwǔ'], 2, 'Ghép 星期五, thứ Sáu, với 上午十点, 10 giờ sáng.'],
    ['红的和白的，你喜欢哪件？\n我喜欢红的。\n可是红的太小了。\n那我买白的吧。\n她最后买哪件？', ['白的\nbái de', '红的\nhóng de', '黑的\nhēi de'], 0, 'Dù thích màu đỏ, cô ấy chọn mua chiếc màu trắng vì chiếc đỏ quá nhỏ.'],
  ]),
  ...pictures(read, 1, ['lunch', 'sing', 'work', 'sleep', 'cook'], [
    ['她唱歌唱得很好。', 'sing', '唱歌 là hát. 得很好 miêu tả việc hát rất hay.', 'Tā chànggē chàng de hěn hǎo.'],
    ['她正在吃午饭。', 'lunch', '吃午饭 là ăn trưa. Người trong hình đang dùng cơm.', 'Tā zhèngzài chī wǔfàn.'],
    ['姐姐在厨房里做饭。', 'cook', '厨房 là nhà bếp. 做饭 nghĩa là nấu ăn.', 'Jiějie zài chúfáng li zuò fàn.'],
    ['他太累了，已经睡着了。', 'sleep', '睡着了 nghĩa là đã ngủ thiếp đi. 太累了 diễn tả nguyên nhân.', 'Tā tài lèi le, yǐjīng shuìzháo le.'],
    ['下班时间到了，她还在办公室忙。', 'work', 'Đã đến giờ tan làm nhưng cô ấy vẫn bận ở văn phòng.', 'Xiàbān shíjiān dào le, tā hái zài bàngōngshì máng.'],
  ]),
  ...reading(2, fill, ['因为\nyīnwèi', '比\nbǐ', '次\ncì', '离\nlí', '正在\nzhèngzài'], [
    ['我家（　）学校很近。', 'Wǒ jiā (　) xuéxiào hěn jìn.', 3, '离 đi với hai địa điểm để nói về khoảng cách giữa chúng.'],
    ['哥哥（　）我高。', 'Gēge (　) wǒ gāo.', 1, 'Dùng 比 để so sánh chiều cao. Anh trai cao hơn tôi.'],
    ['这是我第一（　）来中国。', 'Zhè shì wǒ dì yī (　) lái Zhōngguó.', 2, '第一次 nghĩa là lần đầu tiên. 次 đếm số lần thực hiện hành động.'],
    ['爸爸（　）看报纸呢。', 'Bàba (　) kàn bàozhǐ ne.', 4, '正在 kết hợp với 呢 để chỉ bố đang đọc báo.'],
    ['（　）下雨了，所以我没出去。', '(　) xià yǔ le, suǒyǐ wǒ méi chūqù.', 0, '因为 nêu nguyên nhân trời mưa, 所以 nêu kết quả tôi không ra ngoài.'],
  ]),
  ...reading(3, 'Nhận định ở dòng thứ hai có đúng với dòng đầu?', ['Đúng', 'Sai'], [
    ['小王比小李大两岁。\n小李比小王小两岁。', 'Xiǎo Wáng bǐ Xiǎo Lǐ dà liǎng suì.\nXiǎo Lǐ bǐ Xiǎo Wáng xiǎo liǎng suì.', 0, 'Vương lớn hơn Lý hai tuổi, cũng có nghĩa là Lý nhỏ hơn Vương hai tuổi.'],
    ['现在八点半，九点上课。\n已经上课了。', 'Xiànzài bā diǎn bàn, jiǔ diǎn shàngkè.\nYǐjīng shàngkè le.', 1, 'Giờ học là 9 giờ. Lúc 8 giờ 30 lớp chưa bắt đầu.'],
    ['他每天都走路去学校。\n他每天坐车去学校。', 'Tā měitiān dōu zǒulù qù xuéxiào.\nTā měitiān zuò chē qù xuéxiào.', 1, '走路 là đi bộ, khác với 坐车 là đi xe.'],
    ['今天是星期五，明天我休息。\n我星期六不上班。', 'Jīntiān shì xīngqīwǔ, míngtiān wǒ xiūxi.\nWǒ xīngqīliù bú shàngbān.', 0, 'Ngày sau thứ Sáu là thứ Bảy. 休息 cho biết hôm đó được nghỉ.'],
    ['这件衣服一百块，那件八十块。\n这件衣服更便宜。', 'Zhè jiàn yīfu yìbǎi kuài, nà jiàn bāshí kuài.\nZhè jiàn yīfu gèng piányi.', 1, 'Chiếc này giá 100 tệ, đắt hơn chiếc kia 20 tệ. 便宜 nghĩa là rẻ.'],
  ]),
  ...reading(4, match, ['可以，请坐。\nKěyǐ, qǐng zuò.', '我坐地铁。\nWǒ zuò dìtiě.', '已经吃了。\nYǐjīng chī le.', '明天上午。\nMíngtiān shàngwǔ.', '在桌子下面。\nZài zhuōzi xiàmiàn.'], [
    ['小猫在哪儿？', 'Xiǎomāo zài nǎr?', 4, '在哪儿 hỏi vị trí. 猫 ở dưới bàn.'],
    ['您吃早饭了吗？', 'Nín chī zǎofàn le ma?', 2, '已经吃了 nghĩa là đã ăn sáng rồi.'],
    ['我可以坐这儿吗？', 'Wǒ kěyǐ zuò zhèr ma?', 0, '可以，请坐 đồng ý cho người hỏi ngồi xuống.'],
    ['你怎么去上班？', 'Nǐ zěnme qù shàngbān?', 1, '怎么 hỏi phương tiện đi làm. 坐地铁 nghĩa là đi tàu điện ngầm.'],
    ['你什么时候回来？', 'Nǐ shénme shíhou huílái?', 3, '什么时候 hỏi thời gian. 明天上午 là sáng mai.'],
  ]),
  ...reading(4, match, ['不客气。\nBú kèqi.', '我也很高兴。\nWǒ yě hěn gāoxìng.', '没关系。\nMéi guānxi.', '有点儿冷。\nYǒudiǎnr lěng.', '一杯茶。\nYì bēi chá.'], [
    ['今天天气怎么样？', 'Jīntiān tiānqì zěnmeyàng?', 3, '有点儿冷 nghĩa là hơi lạnh, trả lời câu hỏi về thời tiết.'],
    ['您要喝点儿什么？', 'Nín yào hē diǎnr shénme?', 4, '喝 hỏi đồ uống. 一杯茶 là một tách trà.'],
    ['谢谢你的帮助！', 'Xièxie nǐ de bāngzhù!', 0, '不客气 là lời đáp khi được cảm ơn.'],
    ['认识你很高兴。', 'Rènshi nǐ hěn gāoxìng.', 1, '也 cho biết người đáp cũng rất vui được làm quen.'],
    ['真不好意思，把你的杯子打破了。', 'Zhēn bù hǎoyìsi, bǎ nǐ de bēizi dǎpò le.', 2, 'Người nói xin lỗi vì làm vỡ cốc. 没关系 nghĩa là không sao.'],
  ]),
];

export const fullPapers: Readonly<Record<number, Question[] | undefined>> = { 1: hsk1, 2: hsk2 };

// Original 3.0 items. See docs/HSK30-SOURCES.md for the reference material.
function passage(items: [string, string, string[], number, string][]): Question[] {
  return items.map(([text, pinyin, choices, correct, note]) => ({
    skill: read, part: 4, text, pinyin, choices, correct, note, prompt: 'Đọc đoạn văn và trả lời câu hỏi.',
  }));
}

const new1: Question[] = [
  ...pictures(listen, 1, ['one-apple', 'cat', 'fruit'], [
    ['很多水果。', 'fruit', '很多 là nhiều. Ảnh đúng có nhiều loại trái cây.'],
  ]),
  ...pictures(listen, 1, ['dog', 'chair', 'cat'], [
    ['一只狗。', 'dog', '狗 là chó, 只 dùng để đếm con vật.'],
  ]),
  ...pictures(listen, 1, ['mobile-phone', 'computer', 'book'], [
    ['一部手机。', 'mobile-phone', '手机 là điện thoại di động.'],
  ]),
  ...pictures(listen, 1, ['airplane', 'car', 'railway-station'], [
    ['坐飞机。', 'airplane', '飞机 là máy bay. 坐飞机 nghĩa là đi máy bay.'],
  ]),
  ...pictures(listen, 1, ['school', 'hospital', 'doctor'], [
    ['一个医生。', 'doctor', '医生 chỉ người làm nghề bác sĩ, 医院 là nơi làm việc.'],
  ]),
  ...listening(2, [
    ['你叫什么名字？', ['我很好。\nWǒ hěn hǎo.', '我叫李月。\nWǒ jiào Lǐ Yuè.', '我在家。\nWǒ zài jiā.'], 1, '名字 là tên. 我叫李月 giới thiệu tên là Lý Nguyệt.'],
    ['今天星期几？', ['星期一。\nXīngqīyī.', '八点。\nBā diǎn.', '五月。\nWǔ yuè.'], 0, '星期几 hỏi thứ trong tuần. 星期一 là thứ Hai.'],
    ['你会说汉语吗？', ['他在学校。\nTā zài xuéxiào.', '我有三本书。\nWǒ yǒu sān běn shū.', '会一点儿。\nHuì yìdiǎnr.'], 2, '会 nói về khả năng. 会一点儿 nghĩa là biết một chút.'],
    ['你在哪儿工作？', ['在医院。\nZài yīyuàn.', '是我的。\nShì wǒ de.', '他很好。\nTā hěn hǎo.'], 0, '在哪儿 hỏi địa điểm. 在医院 là ở bệnh viện.'],
    ['这是谁的手机？', ['三个人。\nSān ge rén.', '是我爸爸的。\nShì wǒ bàba de.', '今天很热。\nJīntiān hěn rè.'], 1, '谁的 hỏi của ai. 我爸爸的 là của bố tôi.'],
  ]).map(q => ({ ...q, prompt: 'Nghe và chọn lời đáp phù hợp.' })),
  ...pictures(listen, 3, ['tea', 'chair', '笔', 'train', 'book'], [
    ['你看什么呢？\n我看这本书。', 'book', '看这本书 là đọc quyển sách này.'],
    ['你想坐哪儿？\n那把椅子上。', 'chair', '把 là lượng từ đi với 椅子, ghế tựa.'],
    ['你用什么写字？\n我用这支笔。', '笔', '笔 là bút dùng để viết chữ.'],
    ['茶和水，你喝什么？\n请给我茶。', 'tea', 'Người trả lời chọn trà, 茶.'],
    ['你们怎么去上海？\n坐火车去。', 'train', '坐火车 là đi tàu hỏa.'],
  ]),
  ...listening(4, [
    ['爸爸不在家，他在学校。\n爸爸在哪儿？', ['家里\njiā li', '学校\nxuéxiào', '医院\nyīyuàn'], 1, '不在 phủ định ở nhà. Địa điểm được nói sau đó là 学校.'],
    ['桌子上有两个杯子和一本书。\n桌子上有几个杯子？', ['两个\nliǎng ge', '三个\nsān ge', '四个\nsì ge'], 0, '两个 là hai cái.'],
    ['小月跟哥哥一起去中国。\n谁和小月一起去中国？', ['爸爸\nbàba', '朋友\npéngyou', '哥哥\ngēge'], 2, '跟哥哥 nghĩa là cùng anh trai.'],
    ['小王每天晚上学汉语。\n小王什么时候学汉语？', ['早上\nzǎoshang', '晚上\nwǎnshang', '下午\nxiàwǔ'], 1, '每天晚上 là mỗi tối.'],
    ['弟弟不喜欢吃鸡蛋，他喜欢吃苹果。\n弟弟喜欢吃什么？', ['苹果\npíngguǒ', '米饭\nmǐfàn', '鸡蛋\njīdàn'], 0, '弟弟 không thích trứng, em ấy thích táo.'],
  ]),
  ...pictures(read, 1, ['hospital', 'cat', 'clothes', 'movie', 'school'], [
    ['这是学生上课的地方。', 'school', '学生上课 là học sinh học trên lớp.', 'Zhè shì xuésheng shàngkè de dìfang.'],
    ['我喜欢看电影。', 'movie', '看电影 là xem phim.', 'Wǒ xǐhuan kàn diànyǐng.'],
    ['这件衣服很好看。', 'clothes', '件 là lượng từ dùng cho quần áo.', 'Zhè jiàn yīfu hěn hǎokàn.'],
    ['小猫很可爱。', 'cat', '小猫 là mèo con.', 'Xiǎomāo hěn kě’ài.'],
    ['医生在医院上班。', 'hospital', '医院 là nơi bác sĩ làm việc.', 'Yīshēng zài yīyuàn shàngbān.'],
  ]),
  ...reading(2, match, ['北京。\nBěijīng.', '三本。\nSān běn.', '八点。\nBā diǎn.', '是我妹妹。\nShì wǒ mèimei.', '两块。\nLiǎng kuài.'], [
    ['那个女孩儿是谁？', 'Nàge nǚháir shì shéi?', 3, '谁 hỏi người. 妹妹 là em gái.'],
    ['现在几点了？', 'Xiànzài jǐ diǎn le?', 2, '几点 hỏi giờ. 八点 là tám giờ.'],
    ['你家在哪个城市？', 'Nǐ jiā zài nǎge chéngshì?', 0, '哪个城市 hỏi thành phố nào.'],
    ['这个苹果多少钱？', 'Zhège píngguǒ duōshao qián?', 4, '两块 là hai tệ.'],
    ['你买了几本书？', 'Nǐ mǎi le jǐ běn shū?', 1, '几本 hỏi số lượng sách. 三本 là ba quyển.'],
  ]),
  ...reading(3, fill, ['喝\nhē', '岁\nsuì', '在\nzài', '吗\nma', '只\nzhī'], [
    ['你是中国人（　）？', 'Nǐ shì Zhōngguórén (　)?', 3, '吗 đứng cuối câu hỏi có hoặc không.'],
    ['弟弟今年五（　）。', 'Dìdi jīnnián wǔ (　).', 1, '岁 đứng sau số tuổi.'],
    ['我想（　）一杯牛奶。', 'Wǒ xiǎng (　) yì bēi niúnǎi.', 0, '喝牛奶 là uống sữa.'],
    ['桌子下有一（　）猫。', 'Zhuōzi xià yǒu yì (　) māo.', 4, '只 là lượng từ cho mèo.'],
    ['妈妈（　）家吗？', 'Māma (　) jiā ma?', 2, '在家 nghĩa là ở nhà.'],
  ]),
  ...passage([
    ['我家有三个人，爸爸、妈妈和我。\n我家有几个人？', 'Wǒ jiā yǒu sān ge rén, bàba, māma hé wǒ.\nWǒ jiā yǒu jǐ ge rén?', ['两个\nliǎng ge', '三个\nsān ge', '四个\nsì ge'], 1, '三个人 là ba người gồm bố, mẹ và tôi.'],
    ['今天很冷，我不去学校，在家看书。\n我在哪儿看书？', 'Jīntiān hěn lěng, wǒ bú qù xuéxiào, zài jiā kàn shū.\nWǒ zài nǎr kàn shū?', ['家里\njiā li', '学校\nxuéxiào', '医院\nyīyuàn'], 0, '不去学校 là không đến trường. 在家 là ở nhà.'],
    ['上午我喝水，下午喝茶。\n我下午喝什么？', 'Shàngwǔ wǒ hē shuǐ, xiàwǔ hē chá.\nWǒ xiàwǔ hē shénme?', ['水\nshuǐ', '牛奶\nniúnǎi', '茶\nchá'], 2, 'Câu hỏi có 下午, buổi chiều. Người nói uống trà vào buổi chiều.'],
    ['小王是学生，他妈妈是老师。\n谁是老师？', 'Xiǎo Wáng shì xuésheng, tā māma shì lǎoshī.\nShéi shì lǎoshī?', ['小王\nXiǎo Wáng', '小王的妈妈\nXiǎo Wáng de māma', '小王的爸爸\nXiǎo Wáng de bàba'], 1, '他妈妈 nói đến mẹ của Tiểu Vương. Bà là giáo viên.'],
    ['昨天我买了书，今天我想买衣服。\n我今天想买什么？', 'Zuótiān wǒ mǎi le shū, jīntiān wǒ xiǎng mǎi yīfu.\nWǒ jīntiān xiǎng mǎi shénme?', ['衣服\nyīfu', '书\nshū', '水果\nshuǐguǒ'], 0, 'Sách đã mua hôm qua. Hôm nay người nói muốn mua quần áo.'],
  ]),
];

const components = ['口', '女', '氵', '亻', '讠', '日'];
const missing: Choice[] = [
  ['□ + 子  →  很＿', 'hěn hǎo', 1, '女 ở bên trái 子 tạo thành 好 trong 很好, nghĩa là rất tốt.'],
  ['□ + 青  →  ＿水', 'qīngshuǐ', 2, '氵 ghép với 青 thành 清. 清水 nghĩa là nước trong.'],
  ['□ + 寸  →  ＿间', 'shíjiān', 5, '日 ở bên trái 寸 tạo thành 时. 时间 là thời gian.'],
  ['□ + 尔  →  ＿好', 'nǐ hǎo', 3, '亻 đứng bên trái 尔 tạo thành 你 trong lời chào 你好.'],
  ['□ + 青  →  ＿坐', 'qǐng zuò', 4, '讠 ghép với 青 tạo thành 请, dùng trong lời mời 请坐.'],
];
const typing: [string, string, string, string][] = [
  ['我们班有（　）十个学生。', 'sān', '三', '三十 là ba mươi, 三 đứng trước 十.'],
  ['我想喝一杯（　）。', 'shuǐ', '水', '一杯水 nghĩa là một cốc nước. Chữ 水 đọc là shuǐ.'],
  ['我有一（　）好朋友。', 'gè', '个', '一个好朋友 là một người bạn tốt. 个 là lượng từ.'],
  ['他每天七点起（　）。', 'chuáng', '床', '起床 là thức dậy, ra khỏi giường. 床 nghĩa là giường.'],
  ['这道题我不会（　）。', 'zuò', '做', '做题 là làm bài. Cần dùng 做, khác với 坐 cũng đọc là zuò.'],
];

const new2: Question[] = [
  ...pictures(listen, 1, ['listen', 'sing', 'write'], [
    ['请把你的名字写在这儿。', 'write', '写名字 là viết tên.'],
  ]),
  ...pictures(listen, 1, ['snow', 'raining', 'go-to-school'], [
    ['孩子背上书包去学校了。', 'go-to-school', '背上书包去学校 là đeo cặp đến trường.'],
  ]),
  ...pictures(listen, 1, ['movie', 'in-progress-reading', 'drink'], [
    ['我们买了两张电影票。', 'movie', '电影票 là vé xem phim.'],
  ]),
  ...pictures(listen, 1, ['fruit', 'one-apple', 'tea'], [
    ['我只买了一个苹果。', 'one-apple', '只买了一个 nghĩa là chỉ mua một quả.'],
  ]),
  ...pictures(listen, 1, ['sleep', 'sing', 'listen'], [
    ['戴上耳机听一听这首歌。', 'listen', '听一听 là nghe thử, 耳机 là tai nghe.'],
  ]),
  ...pictures(listen, 2, ['cook', 'raining', 'work', 'dog', 'railway-station'], [
    ['你带伞了吗？\n带了，外面雨很大。', 'raining', '雨很大 là mưa to, cần mang ô.'],
    ['你在哪儿等火车？\n我已经到车站了。', 'railway-station', '等火车 và 车站 cho biết đây là ga tàu.'],
    ['厨房里是谁？\n爸爸，他在做晚饭。', 'cook', '做晚饭 là nấu bữa tối.'],
    ['周末你也要上班吗？\n对，公司还有很多事。', 'work', '上班 và 公司 đều liên quan đến công việc.'],
    ['门口是什么声音？\n是我们家的狗在叫。', 'dog', '狗在叫 nghĩa là chó đang sủa.'],
  ]),
  ...pictures(listen, 2, ['灯', 'buy', 'airplane', 'sleep', 'see-doctor'], [
    ['你去商店做什么？\n我想给姐姐买件衣服。', 'buy', '买件衣服 là mua quần áo.'],
    ['孩子怎么这么安静？\n他刚睡着，别说话。', 'sleep', '刚睡着 là vừa ngủ thiếp đi.'],
    ['从这儿到北京要多久？\n坐飞机两个小时就到了。', 'airplane', '两个小时 là thời lượng chuyến bay.'],
    ['房间里怎么这么黑？\n让我把桌上的灯打开。', '灯', '桌上的灯 là đèn đặt trên bàn.'],
    ['你的病好了吗？\n还没有，下午得去看医生。', 'see-doctor', '看医生 là đi khám bệnh.'],
  ]),
  ...listening(3, [
    ['你今天打算买几张票？\n我们四个人，孩子不用买票，买三张吧。\n他们要买几张票？', ['两张\nliǎng zhāng', '三张\nsān zhāng', '四张\nsì zhāng'], 1, 'Bốn người nhưng trẻ em được miễn vé, chỉ mua ba vé.'],
    ['你找谁？\n我找教我们汉语的王老师。\n王老师教什么？', ['英语\nYīngyǔ', '数学\nshùxué', '汉语\nHànyǔ'], 2, '教我们汉语 là dạy chúng tôi tiếng Trung.'],
    ['可以开窗吗？\n当然，房间里太热了。\n为什么要开窗？', ['太热\ntài rè', '太冷\ntài lěng', '下雨了\nxià yǔ le'], 0, '太热了 nêu lý do mở cửa sổ.'],
    ['今天是你的生日吗？\n不是，明天才是。\n生日是哪一天？', ['昨天\nzuótiān', '今天\njīntiān', '明天\nmíngtiān'], 2, '明天才是 nhấn mạnh mai mới là sinh nhật.'],
    ['这些药每天吃几次？\n早上一次，晚上一次。\n每天要吃几次药？', ['一次\nyí cì', '两次\nliǎng cì', '三次\nsān cì'], 1, 'Một lần buổi sáng và một lần buổi tối là hai lần.'],
    ['这条鱼是谁做的？\n我爸爸做的，妈妈做了那个菜。\n谁做了鱼？', ['爸爸\nbàba', '妈妈\nmāma', '姐姐\njiějie'], 0, 'Bố làm món cá, mẹ làm món khác.'],
    ['你的新家离公司远吗？\n不远，走路只要五分钟。\n从家走到公司要多长时间？', ['半个小时\nbàn ge xiǎoshí', '十五分钟\nshíwǔ fēnzhōng', '五分钟\nwǔ fēnzhōng'], 2, '只要五分钟 nghĩa là chỉ mất năm phút.'],
    ['小林还在游泳吗？\n没有，他现在在打篮球。\n小林现在在做什么？', ['游泳\nyóuyǒng', '打篮球\ndǎ lánqiú', '跑步\npǎobù'], 1, '没有 phủ định hoạt động trước, hiện tại là 打篮球.'],
    ['你买的东西放哪儿了？\n水果在桌上，牛奶在冰箱里。\n桌上有什么？', ['水果\nshuǐguǒ', '牛奶\nniúnǎi', '面包\nmiànbāo'], 0, 'Trái cây trên bàn, sữa trong tủ lạnh.'],
    ['谁给你打电话了？\n不是同学，是我弟弟。\n电话是谁打来的？', ['同学\ntóngxué', '哥哥\ngēge', '弟弟\ndìdi'], 2, '不是…是… bác bỏ 同学 và xác nhận 弟弟.'],
  ]),
  ...pictures(read, 1, ['train', 'computer', 'lunch', 'car', 'in-progress-reading'], [
    ['中午十二点，我们一起吃饭。', 'lunch', '中午十二点 cho biết đây là bữa trưa.', 'Zhōngwǔ shí’èr diǎn, wǒmen yìqǐ chīfàn.'],
    ['火车快要进站了。', 'train', '火车 là tàu hỏa, 进站 là vào ga.', 'Huǒchē kuàiyào jìn zhàn le.'],
    ['姐姐每天睡觉前都要看一会儿书。', 'in-progress-reading', '看一会儿书 là đọc sách một lúc.', 'Jiějie měitiān shuìjiào qián dōu yào kàn yíhuìr shū.'],
    ['爸爸开汽车送我去学校。', 'car', '开汽车 là lái ô tô.', 'Bàba kāi qìchē sòng wǒ qù xuéxiào.'],
    ['这台电脑是我去年买的。', 'computer', '台 là lượng từ dùng với máy tính.', 'Zhè tái diànnǎo shì wǒ qùnián mǎi de.'],
  ]),
  ...reading(2, fill, ['从\ncóng', '快\nkuài', '但是\ndànshì', '张\nzhāng', '知道\nzhīdào'], [
    ['这（　）照片是我照的。', 'Zhè (　) zhàopiàn shì wǒ zhào de.', 3, 'Ảnh dùng lượng từ 张.'],
    ['我（　）早上八点工作到下午五点。', 'Wǒ (　) zǎoshang bā diǎn gōngzuò dào xiàwǔ wǔ diǎn.', 0, '从…到… diễn tả khoảng thời gian.'],
    ['虽然今天很忙，（　）我很高兴。', 'Suīrán jīntiān hěn máng, (　) wǒ hěn gāoxìng.', 2, '虽然…但是… diễn tả sự tương phản.'],
    ['你（　）他的名字吗？', 'Nǐ (　) tā de míngzi ma?', 4, '知道 là biết thông tin.'],
    ['弟弟跑得真（　）！', 'Dìdi pǎo de zhēn (　)!', 1, '快 bổ nghĩa cho tốc độ chạy sau 得.'],
  ]),
  ...reading(3, match, ['可以，用吧。\nKěyǐ, yòng ba.', '在左边。\nZài zuǒbian.', '我也去！\nWǒ yě qù!', '很好吃。\nHěn hǎochī.', '两年了。\nLiǎng nián le.'], [
    ['这道菜怎么样？', 'Zhè dào cài zěnmeyàng?', 3, '好吃 dùng để khen món ăn.'],
    ['你学汉语多长时间了？', 'Nǐ xué Hànyǔ duō cháng shíjiān le?', 4, '多长时间 hỏi khoảng thời gian.'],
    ['我可以用一下你的手机吗？', 'Wǒ kěyǐ yòng yíxià nǐ de shǒujī ma?', 0, '用吧 là lời đồng ý cho dùng.'],
    ['我想去游泳，你呢？', 'Wǒ xiǎng qù yóuyǒng, nǐ ne?', 2, '也去 thể hiện muốn đi cùng.'],
    ['洗手间在左边还是右边？', 'Xǐshǒujiān zài zuǒbian háishi yòubian?', 1, '左边 là bên trái.'],
  ]),
  ...reading(3, match, ['没问题。\nMéi wèntí.', '红色的。\nHóngsè de.', '是我写的。\nShì wǒ xiě de.', '正在洗澡。\nZhèngzài xǐzǎo.', '坐船去。\nZuò chuán qù.'], [
    ['小王怎么不接电话？', 'Xiǎo Wáng zěnme bù jiē diànhuà?', 3, 'Đang tắm là lý do chưa nghe máy.'],
    ['这封信是谁写的？', 'Zhè fēng xìn shì shéi xiě de?', 2, '我写的 xác định người viết.'],
    ['你想要什么颜色的包？', 'Nǐ xiǎng yào shénme yánsè de bāo?', 1, '红色 là màu đỏ.'],
    ['明天能帮我搬家吗？', 'Míngtiān néng bāng wǒ bānjiā ma?', 0, '没问题 là đồng ý giúp.'],
    ['你们怎么去那个小岛？', 'Nǐmen zěnme qù nàge xiǎodǎo?', 4, '坐船 là đi bằng thuyền.'],
  ]),
  ...passage([
    ['本来想坐车，可是车上人太多，我就走路去了。\n他最后是怎么去的？', 'Běnlái xiǎng zuò chē, kěshì chē shang rén tài duō, wǒ jiù zǒulù qù le.\nTā zuìhòu shì zěnme qù de?', ['坐车\nzuò chē', '走路\nzǒulù', '坐飞机\nzuò fēijī'], 1, '坐车 là dự định ban đầu. Sau 可是, người nói quyết định đi bộ vì xe quá đông.'],
    ['小张买了两本书，一本十五块，另一本十块。\n他一共花了多少钱？', 'Xiǎo Zhāng mǎi le liǎng běn shū, yì běn shíwǔ kuài, lìng yì běn shí kuài.\nTā yígòng huā le duōshao qián?', ['十五块\nshíwǔ kuài', '二十块\nèrshí kuài', '二十五块\nèrshíwǔ kuài'], 2, '一共 hỏi tổng cộng. Hai cuốn giá 15 và 10 tệ nên tổng là 25 tệ.'],
    ['现在是下午三点，电影还有半个小时开始。\n电影几点开始？', 'Xiànzài shì xiàwǔ sān diǎn, diànyǐng hái yǒu bàn ge xiǎoshí kāishǐ.\nDiànyǐng jǐ diǎn kāishǐ?', ['三点半\nsān diǎn bàn', '两点半\nliǎng diǎn bàn', '四点\nsì diǎn'], 0, '半个小时 là nửa giờ. Ba giờ cộng 30 phút là ba giờ rưỡi.'],
    ['姐姐喜欢白色，妹妹喜欢红色。我给妹妹买了一件她喜欢的衣服。\n这件衣服是什么颜色的？', 'Jiějie xǐhuan báisè, mèimei xǐhuan hóngsè. Wǒ gěi mèimei mǎi le yí jiàn tā xǐhuan de yīfu.\nZhè jiàn yīfu shì shénme yánsè de?', ['白色\nbáisè', '红色\nhóngsè', '黑色\nhēisè'], 1, 'Áo được mua cho em gái. 妹妹喜欢红色 cho biết cô ấy thích màu đỏ.'],
    ['我昨天生病了，没去上班。今天好多了，已经到公司了。\n他今天在哪儿？', 'Wǒ zuótiān shēngbìng le, méi qù shàngbān. Jīntiān hǎo duō le, yǐjīng dào gōngsī le.\nTā jīntiān zài nǎr?', ['医院\nyīyuàn', '家里\njiā li', '公司\ngōngsī'], 2, '昨天 là hôm qua. 今天 và 已经到公司了 xác định hôm nay người nói đã tới công ty.'],
  ]),
  ...missing.map(([text, pinyin, correct, note]): Question => ({
    skill: 'Viết', part: 1, text, pinyin, correct, note, choices: components,
    prompt: 'Chọn thành phần bên trái để tạo chữ còn thiếu.',
  })),
  ...typing.map(([text, pinyin, character, note]): Question => ({
    skill: 'Viết', part: 2, text, pinyin, correct: 0, note, choices: [character], character: true,
    prompt: 'Nhập một chữ Hán giản thể theo pinyin để điền vào chỗ trống.',
  })),
];

export const currentPapers: Readonly<Record<number, Question[] | undefined>> = { 1: new1, 2: new2 };

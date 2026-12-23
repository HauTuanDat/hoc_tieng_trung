// Run after build_exam_bank.py. Only listening picture choices and duplicate
// prompts change. Use the app's own scene registry and assignment logic.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ts = require('typescript');
const assert = require('node:assert/strict');
const dir = path.join(__dirname, '../src/features/practice');
require.extensions['.ts'] = (mod, name) => {
  const output = ts.transpileModule(fs.readFileSync(name, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  mod._compile(output.outputText, name);
};
require.extensions['.jpg'] = require.extensions['.png'] = (mod, file) => { mod.exports = file; };
const { scenes } = require(path.join(dir, 'examScenes.ts'));
const { listeningPictures } = require(path.join(dir, 'listeningPictures.ts'));
const filename = path.join(dir, 'examBank.json');
const bank = JSON.parse(fs.readFileSync(filename, 'utf8'));

const replacementLines = {
  1: [
    ['米饭', '你想吃什么？\n我想吃一碗米饭。', '一碗米饭 là một bát cơm trắng.'],
    ['牛奶', '早上你喝什么？\n我喝一杯牛奶。', '牛奶 là sữa bò.'],
    ['老师', '她做什么工作？\n她是我们的老师。', '老师 là giáo viên, hãy tìm người đang giảng bài.'],
    ['鸟', '树上有什么？\n树上有一只小鸟。', '小鸟 là chú chim nhỏ.'],
    ['鸡蛋', '你早饭吃什么？\n我吃鸡蛋。', '鸡蛋 là trứng gà.'],
    ['花朵', '你喜欢什么花？\n我喜欢红色的花。', '红色的花 là những bông hoa màu đỏ.'],
    ['手表', '你在看什么？\n我在看手表。', '手表 là đồng hồ đeo tay.'],
    ['香蕉', '你想买什么水果？\n我想买香蕉。', '香蕉 là chuối.'],
    ['鱼', '今天我们吃什么？\n我们吃鱼吧。', '鱼 là cá.'],
    ['爷爷', '戴眼镜的人是谁？\n他是我爷爷。', '爷爷 là ông nội. Ông đang đeo kính.'],
  ],
  2: [
    ['跑', '他每天早上做什么？\n他每天都出去跑步。', '跑步 là chạy bộ.'],
    ['咖啡', '你要喝点儿什么？\n麻烦给我一杯咖啡。', '一杯咖啡 là một tách cà phê.'],
    ['船', '怎么去湖的那边？\n我们可以坐船过去。', '坐船 là đi thuyền.'],
    ['生日', '今天是谁的生日？\n是妹妹的，我给她买了蛋糕。', '生日蛋糕 là bánh sinh nhật.'],
    ['包子', '早饭准备好了吗？\n好了，快来吃热包子吧。', '热包子 là bánh bao nóng.'],
    ['游', '你弟弟在做什么？\n他正在游泳呢。', '游泳 là bơi lội.'],
    ['报纸', '爸爸早上喜欢看什么？\n他喜欢看报纸。', '报纸 là tờ báo.'],
    ['背包', '你的书包是什么颜色的？\n蓝色的，就在桌子上。', '蓝色的书包 là ba lô màu xanh.'],
    ['笑', '她今天怎么这么高兴？\n因为考试考得好，她一直在笑。', '一直在笑 nghĩa là cứ cười mãi.'],
    ['面条儿', '你想吃点儿什么？\n来一碗面条吧。', '一碗面条 là một bát mì.'],
    ['踢', '男孩子们在外面做什么？\n他们在踢足球。', '踢足球 là đá bóng.'],
    ['出租车', '快迟到了，怎么办？\n我们坐出租车吧。', '出租车 là xe taxi.'],
    ['大熊猫', '你最喜欢哪种动物？\n我最喜欢吃竹子的大熊猫。', '大熊猫 là gấu trúc, loài thích ăn tre.'],
    ['公交车', '你怎么去上班？\n我每天坐公共汽车去。', '公共汽车 là xe buýt.'],
    ['火锅', '晚上想吃什么？\n天气这么冷，我们吃火锅吧。', '火锅 là lẩu.'],
    ['海', '你们想去哪儿玩？\n我们想去海边看看。', '海边 là bờ biển.'],
    ['篮球', '小张为什么没回家？\n他还在学校打篮球。', '打篮球 là chơi bóng rổ.'],
    ['面包', '您还要点儿什么？\n请再给我两片面包。', '面包 là bánh mì.'],
    ['山', '周末打算去哪儿？\n我们去爬山吧。', '爬山 là leo núi.'],
    ['皮鞋', '这双鞋是谁的？\n是爸爸新买的皮鞋。', '皮鞋 là giày da.'],
    ['冰箱', '牛奶放在哪儿了？\n我把它放在冰箱里了。', '冰箱 là tủ lạnh, nơi cất sữa.'],
    ['床', '房间里有什么？\n有一张很大的床。', '一张床 là một chiếc giường.'],
    ['大象', '那是什么动物？\n鼻子很长的那只是大象。', '大象 là voi, con vật có vòi dài.'],
    ['包', '你在找什么？\n我在找我的手提包。', '手提包 là túi xách.'],
  ],
  3: [
    ['打扫', '客人就要到了，你在忙什么呢？\n我正在打扫房间，地上有点儿脏。', '打扫房间 là quét dọn phòng.'],
    ['钢琴', '隔壁传来的是什么声音？\n妹妹正在练习弹钢琴。', '弹钢琴 là chơi đàn piano.'],
    ['搬', '你们怎么有这么多箱子？\n今天搬家，朋友们都来帮忙了。', '搬家 là chuyển nhà, 箱子 là thùng đồ.'],
    ['彩虹', '雨停了，快往天上看！\n哇，那道彩虹真漂亮！', '彩虹 là cầu vồng sau cơn mưa.'],
    ['旅游', '她在山上做什么？\n她正在用相机拍远处的风景。', '用相机拍风景 là dùng máy ảnh chụp phong cảnh.'],
    ['种植', '你手上怎么都是土？\n刚才我在花园里种了一棵小树。', '种树 là trồng cây, 土 là đất.'],
    ['打印', '这份材料我要带去开会。\n好的，我现在就把它打印出来。', '打印 là in tài liệu bằng máy in.'],
    ['滑雪', '你为什么那么喜欢冬天？\n因为下雪以后我就可以去滑雪了。', '滑雪 là trượt tuyết.'],
    ['饺子', '过年的时候你们家吃什么？\n全家人一起包饺子，热热闹闹的。', '饺子 là sủi cảo, món ăn cả nhà cùng làm.'],
    ['地铁', '路上这么堵，怎么去市中心？\n我们改坐地铁吧，又快又方便。', '地铁 là tàu điện ngầm.'],
    ['灯', '晚上看书的时候光线不够怎么办？\n把桌上的台灯打开就好了。', '台灯 là đèn bàn.'],
    ['爱好', '他带着这么多颜色的笔去哪儿？\n他准备去外面画一张风景画。', '画风景画 là vẽ tranh phong cảnh.'],
    ['认识', '他们俩以前见过面吗？\n没有，你看，他们正握手认识呢。', '握手 là bắt tay làm quen.'],
    ['博物馆', '儿子今天去哪儿参观了？\n他去博物馆看了恐龙的骨架。', '博物馆 là bảo tàng, nơi trưng bày bộ xương khủng long.'],
    ['洗衣机', '衣服还没洗完吗？\n洗衣机还在转，再等五分钟吧。', '洗衣机 là máy giặt.'],
    ['排球', '操场上的两支队伍在比赛什么？\n她们正在打排球。', '排球 là bóng chuyền.'],
    ['发烧', '你怎么知道自己发烧了？\n刚才量了一下体温，已经三十八度了。', '量体温 là đo nhiệt độ cơ thể.'],
    ['秋天', '你怎么知道秋天到了？\n你看，路边的树叶都变黄了。', '树叶变黄 là lá cây ngả vàng vào mùa thu.'],
    ['安检', '上飞机以前还要做什么？\n先把行李放在这里，过一下安检。', '安检 là kiểm tra an ninh, 行李 là hành lý.'],
    ['过年', '小朋友为什么这么开心？\n今天是新年，他们收到了红包。', '红包 là bao lì xì mà các em nhận vào năm mới.'],
  ],
};

for (const level of [1, 2, 3]) {
  const replacements = replacementLines[level].slice();
  const alreadyUpdated = bank[level].every(paper => paper.every(q =>
    q.skill !== 'Nghe' || !q.pictures || q.pictures.length === 3));
  for (const [form, paper] of bank[level].entries()) {
    const seen = new Set();
    const matches = paper.filter(q => q.skill === 'Nghe' && q.pictures);
    const replace = [];
    if (!alreadyUpdated) {
      for (const q of matches) {
        const id = q.pictures[q.correct];
        if (seen.has(id)) replace.push(q);
        seen.add(id);
      }
      // Two contextual dialogues in each HSK 3 paper, including any duplicate targets.
      if (level === 3) {
        for (const q of matches) {
          if (replace.length >= 2) break;
          if (!replace.includes(q)) replace.push(q);
        }
      }
      for (const q of replace) {
        const [id, text, note] = replacements.shift();
        assert.ok(scenes[id] && !seen.has(id), id);
        seen.add(id);
        Object.assign(q, { text, note, pictures: [id], correct: 0 });
      }
    }
    const updated = listeningPictures(paper, level * 100 + form);
    const ids = updated.filter(q => q.skill === 'Nghe' && q.pictures).flatMap(q => q.pictures);
    assert.equal(new Set(ids).size, matches.length * 3);
    bank[level][form] = updated;
  }
  if (!alreadyUpdated) assert.equal(replacements.length, 0);
}
const output = JSON.stringify(bank).replaceAll('},{', '},\n{') + '\n';
const version = crypto.createHash('sha256').update(output).digest('hex').slice(0, 16);
fs.writeFileSync(filename, output);
fs.writeFileSync(path.join(dir, 'examVersion.ts'), "export const examVersion = '" + version + "';\n");
console.log('Listening pictures ready, exam version', version);

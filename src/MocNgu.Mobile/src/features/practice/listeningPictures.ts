import type { Question } from './examEngine';
import { scenes, type Scene } from './examScenes';

// Avoid a second plausible illustration for the same audio cue.
const related = [
  'one-apple fruit 香蕉', 'doctor hospital see-doctor 发烧 药', 'school go-to-school 老师 背包 毕业 考',
  'train railway-station 地铁', 'drink tea 杯子 咖啡 牛奶', 'listen sing 钢琴',
  'write work computer mobile-phone 考 笔 打印', 'book in-progress-reading 词典 报纸 考',
  'buy clothes 超市 包 皮鞋 裤子 钱', 'cook lunch 早饭 火锅 米饭 饺子 面条儿',
  'car 出租车 货车 公交车', 'airplane 机票 安检', 'sleep 床', 'raining 打雷 彩虹',
  'snow 滑雪', 'work 报告 采访 厂', '爱 爸爸 家庭', 'fruit buy 超市', '房子 村',
  '篮球 排球', '书包 背包 包', 'cat dog', 'movie listen', '大熊猫 鸟 大象 马 牛 羊 鸭子 乌龟',
].map(row => new Set(row.split(' ')));

const pool = Object.keys(scenes) as Scene[];
function compatible(id: Scene, others: Scene[]) {
  return !related.some(group => group.has(id) && others.some(other => group.has(other)));
}

// Allocate once per attempt, before question shuffling. The timestamp is also
// present in synced results, so another device can recover the exact choices.
export function listeningPictures(questions: Question[], seed: number): Question[] {
  const matches = questions.filter(q => q.skill === 'Nghe' && q.pictures);
  if (!matches.length) return questions;
  const reserved = new Set<Scene>();
  for (const q of questions) {
    if (q.picture) reserved.add(q.picture);
    if (q.skill !== 'Nghe') {
      q.pictures?.forEach(id => reserved.add(id));
      q.story?.forEach(id => reserved.add(id));
    }
  }
  // Reserve every correct answer before selecting any distractors.
  for (const q of matches) reserved.add(q.pictures![q.correct]);
  let state = seed >>> 0;
  function shuffle<T>(items: T[]) {
    for (let i = items.length - 1; i > 0; i--) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const j = Math.floor((state / 4294967296) * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }
  const available = shuffle(pool.filter(id => !reserved.has(id)));
  const slots = shuffle(matches.map((_, i) => (i + seed) % 3));
  let index = 0;
  return questions.map(q => {
    if (q.skill !== 'Nghe' || !q.pictures) return q;
    const answer = q.pictures[q.correct];
    const picked: Scene[] = [];
    for (let n = 0; n < 2; n++) {
      const next = available.findIndex(id => compatible(id, [answer, ...picked]));
      if (next < 0) throw new Error('Không đủ tranh khác nhau cho bài nghe.');
      picked.push(available.splice(next, 1)[0]);
    }
    const correct = slots[index++];
    picked.splice(correct, 0, answer);
    const item = { ...q, correct, pictures: picked, choices: picked.map(id => scenes[id].label) };
    if (q.pictures.length === 6) {
      item.prompt = 'Chọn tranh phù hợp.';
      delete item.group;
    }
    return item;
  });
}

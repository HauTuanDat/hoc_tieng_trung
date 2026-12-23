// Runs without a simulator. Transpile project TS and stub only native dependencies.
const ts = require('typescript');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
require.extensions['.ts'] = (mod, filename) => {
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  mod._compile(output.outputText, filename);
};
require.extensions['.jpg'] = (mod, filename) => { mod.exports = filename; };
require.extensions['.png'] = (mod, filename) => { mod.exports = filename; };
const { hskVisual } = require('../src/data/hskPhotos.ts');
const { OFFLINE_VOCAB_BY_LEVEL: data } = require('../src/data/offlineVocab.ts');
const { buildOptimizedHsk1Lesson } = require('../src/data/hsk1OptimizedRoadmap.ts');
const { createAttempt, mistakes, scoreBySkill } = require('../src/features/practice/examEngine.ts');
const { getListeningDialoguesForLevel } = require('../src/features/practice/listeningDialoguesData.ts');
const {
  buildArenaQuestions, retryArenaQuestions, BATTLE_MODES,
  COMPANIONS, getCompanionCombatStats, getCounterDamage,
} = require('../src/features/arena/arenaData.ts');
const arenaSentences = require('../src/data/arenaSentences.json');
const { buildTopicSentences, matchesSentence, sentenceTopics } = require('../src/features/practice/sentenceBank.ts');
const { buildScrambledTiles } = require('../src/features/practice/practiceHelpers.ts');
const { BASIC_LESSONS } = require('../src/data/basicCourse.ts');
const { buildBook, readBookmark, isHorizontalDrag, shouldTurnPage } = require('../src/features/courses/basicCourseBook.ts');
const {
  startTraining, questionFor, answerTraining, advanceTraining, isQuiz, memoryStatus,
  exposeWord, recordRecall, reviewIntervals, wordKey,
} = require('../src/features/courses/basicTraining.ts');
const { emptyTraining, parseTraining } = require('../src/features/courses/basicTrainingProgress.ts');

test('guided sessions expose every real word and produce distinct, answerable prompts with safe audio', () => {
  for (const lesson of BASIC_LESSONS) {
    const run = startTraining(lesson, 123456, {});
    const exposed = run.steps.filter(step => step.kind === 'learn').map(step => step.word);
    assert.deepEqual(exposed, lesson.vocabulary.map((_, index) => index));
    for (const word of exposed) assert.equal(run.steps.filter(step => isQuiz(step) && step.word === word).length, 2);
    for (const step of run.steps.filter(isQuiz)) {
      const question = questionFor(lesson, step, run.seed);
      if (step.kind === 'order') {
        assert.equal(question.audio, undefined);
        assert.notEqual(question.order.tiles.join(''), question.order.target.join(''));
        assert.ok(matchesSentence(question.order.target, question.order.target, question.order.alternatives));
        assert.ok(!matchesSentence(question.order.target, question.order.tiles, question.order.alternatives));
        continue;
      }
      assert.ok(question.choices.length >= 2 && question.choices.length <= 4, step.id);
      assert.equal(new Set(question.choices).size, question.choices.length);
      assert.ok(question.choices[question.answer]);
      if (step.kind === 'hanzi') {
        assert.equal(question.audio, undefined);
        assert.equal(question.display, lesson.vocabulary[step.word][2]);
      }
      if (step.kind === 'listen') {
        assert.equal(question.display, undefined);
        assert.equal(question.audio, lesson.vocabulary[step.word][0]);
      }
      if (step.kind === 'sentence-listen') {
        assert.equal(question.display, undefined);
        assert.equal(question.audio, lesson.dialogue.lines[step.item][0]);
      }
    }
  }
});

test('a wrong answer schedules one distinct retry and a duplicate tap never scores twice', () => {
  const run = startTraining(BASIC_LESSONS[0], 10_000, {});
  run.index = run.steps.findIndex(isQuiz);
  const step = run.steps[run.index];
  const wrong = answerTraining(run, step, 0, false, 450, 11_000);
  assert.equal(wrong.feedback.remaining, 3000);
  assert.equal(wrong.wrong, 1);
  assert.equal(wrong.right, 0);
  assert.equal(answerTraining(wrong, step, 1, true, 5, 11_005), wrong);
  const next = advanceTraining(wrong, 3000, 14_000);
  assert.equal(next.timeMs, 3450);
  const retry = next.steps.findIndex(item => item.id === 'retry-' + step.word);
  assert.ok(retry >= next.index + 4);
  assert.notEqual(next.steps[retry].kind, step.kind);
  const correct = answerTraining({ ...next, index: retry }, next.steps[retry], 0, true, 400, 18_000);
  assert.equal(correct.feedback.remaining, 2000);
  assert.equal(correct.retried.length, 1);
});

test('spaced recall needs both elapsed intervals and diverse successes to master a word', () => {
  const line = BASIC_LESSONS[0].vocabulary[0];
  const key = wordKey(line);
  let memory = exposeWord({}, line);
  assert.equal(memoryStatus(memory[key], 1000), 'Đã tiếp xúc');
  memory = recordRecall(memory, line, 'meaning', true, 900, 1000);
  assert.equal(memory[key].due, 1000 + reviewIntervals[0]);
  memory = recordRecall(memory, line, 'pinyin', true, 800, 2000);
  assert.equal(memory[key].level, 0);
  assert.equal(memoryStatus(memory[key], 2000), 'Đang ghi nhớ');
  for (const kind of ['listen', 'pinyin', 'meaning']) {
    memory = recordRecall(memory, line, kind, true, 500, memory[key].due);
  }
  assert.equal(memory[key].level, 3);
  assert.equal(memoryStatus(memory[key], memory[key].last), 'Đã thành thạo');
  memory = recordRecall(memory, line, 'hanzi', false, 1000, memory[key].last + 5);
  assert.equal(memory[key].streak, 0);
  assert.equal(memory[key].missed.hanzi, 1);
  assert.equal(memory[key].responseMs, 4200);
  assert.equal(memoryStatus(memory[key], memory[key].last), 'Cần ôn tập');
});

test('training storage restores a partly elapsed answer and preserves account settings', () => {
  const lesson = BASIC_LESSONS[0];
  const run = startTraining(lesson, 100, {});
  const index = run.steps.findIndex(isQuiz);
  const progress = emptyTraining();
  progress.settings = { auto: false, voice: 'male', rate: 1.2, cycle: 5 };
  progress.lessons[lesson.id] = { ...run, index, feedback: { correct: false, remaining: 1100, choice: 1 }, stepMs: 125 };
  assert.deepEqual(parseTraining(JSON.stringify(progress)), progress);
  const lessonWithOrder = BASIC_LESSONS[1];
  const orderRun = startTraining(lessonWithOrder, 100, {});
  orderRun.index = orderRun.steps.findIndex(step => step.kind === 'order');
  orderRun.picked = [2, 0];
  progress.lessons[lessonWithOrder.id] = orderRun;
  assert.deepEqual(parseTraining(JSON.stringify(progress)).lessons[lessonWithOrder.id].picked, [2, 0]);
  const corrupt = { ...progress, lessons: { [lesson.id]: { ...run, steps: [{ kind: 'intro', id: 'intro' }, { kind: 'learn', id: 'broken', word: 9999 }, { kind: 'summary', id: 'end' }] } } };
  assert.deepEqual(parseTraining(JSON.stringify(corrupt)).lessons, {});
  assert.deepEqual(parseTraining('{broken'), emptyTraining());
});

test('the basic course book covers the full curriculum with unique, stable page IDs', () => {
  for (const lesson of BASIC_LESSONS) {
    const pages = buildBook(lesson);
    assert.equal(pages[0].kind, 'intro');
    assert.equal(pages.at(-1).kind, 'summary');
    assert.equal(new Set(pages.map(page => page.id)).size, pages.length);
    assert.equal(pages.filter(page => page.kind === 'knowledge').length, lesson.pronunciation.length + (lesson.grammar?.length ?? 0));
    const wordIndexes = pages.filter(page => page.kind === 'words')
      .flatMap(page => Array.from({ length: page.end - page.start }, (_, i) => page.start + i));
    assert.deepEqual(wordIndexes, lesson.vocabulary.map((_, i) => i));
    assert.deepEqual(pages.filter(page => page.kind === 'question').map(page => page.index), lesson.questions.map((_, i) => i));
  }
});

test('bookmarks restore page and choices without skipping incomplete questions or marking a lesson complete', () => {
  const lesson = BASIC_LESSONS[0];
  const saved = (pageId, answers = {}) => JSON.stringify({ pageId, answers, touched: 314 });
  assert.equal(readBookmark(null, lesson), null);
  assert.equal(readBookmark('{invalid', lesson), null);
  assert.equal(readBookmark(saved('retired-page'), lesson), null);
  assert.equal(readBookmark(saved('summary'), lesson), null);
  assert.deepEqual(readBookmark(saved('words-4'), lesson), { pageId: 'words-4', answers: {}, touched: 314 });
  assert.deepEqual(readBookmark(saved('question-2', { 0: lesson.questions[0].answer, 1: 99 }), lesson), {
    pageId: 'question-1', answers: { 0: lesson.questions[0].answer }, touched: 314,
  });
});

test('book gestures leave vertical scrolling and short pulls alone and accept decisive swipes', () => {
  assert.equal(isHorizontalDrag(9, 0), false);
  assert.equal(isHorizontalDrag(40, 52), false);
  assert.equal(isHorizontalDrag(-40, 12), true);
  assert.equal(shouldTurnPage(25, 1, 360), false);
  assert.equal(shouldTurnPage(50, 0.1, 360), false);
  assert.equal(shouldTurnPage(50, 0.7, 360), true);
  assert.equal(shouldTurnPage(91, 0.1, 360), true);
});

function loadAuthClient(fetch) {
  const filename = require.resolve('../src/services/storageAndClient.ts');
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const exports = {};
  require('node:vm').runInNewContext(outputText, {
    exports, fetch, AbortController, setTimeout, clearTimeout, __DEV__: false,
    process: { env: {} },
    window: { location: { origin: 'https://mocngu.example' } },
    require(name) {
      switch (name) {
        case './sessionStorage': return { readSessionToken: async () => null };
        case 'react-native': return { Platform: { OS: 'web' } };
        case '@react-native-async-storage/async-storage': return { getItem: async () => null };
      }
      throw new Error('Unexpected dependency: ' + name);
    },
  }, { filename });
  return exports;
}

test('auth reports an unavailable gateway without replaying registration', async () => {
  const requests = [];
  const client = loadAuthClient(async (url, options) => {
    requests.push({ url, method: options.method });
    return new Response('<html>Bad Gateway</html>', { status: 502 });
  });
  await assert.rejects(
    client.fetchJson('/api/mobile/auth/register', { method: 'POST', body: '{}' }),
    /Cổng đồng bộ chưa kết nối được máy chủ Mộc Ngữ/
  );
  assert.deepEqual(requests, [{ url: 'https://mocngu.example/api/mobile/auth/register', method: 'POST' }]);
});

test('checking account readiness reports database downtime without sending a session token', async () => {
  const requests = [];
  const client = loadAuthClient(async (url, options) => {
    requests.push({ url, auth: options.headers.Authorization });
    return Response.json({ message: 'Chưa kết nối được kho tài khoản.' }, { status: 503 });
  });
  await client.ensureAuthHydrated();
  client.setCachedToken('session-for-test', 1);
  const health = await client.checkServerHealth();
  assert.equal(health.ok, false);
  assert.match(health.message, /kho tài khoản/);
  assert.deepEqual(requests, [{ url: 'https://mocngu.example/api/mobile/health/ready', auth: undefined }]);
});

test('sentence practice spans HSK 1–6 with aligned readings, solvable tiles and explicit alternatives', () => {
  const sentences = new Set();
  const identifiers = new Set();
  let variants = 0;
  function splitAnswer(answer, tiles) {
    if (tiles.length === 0) return answer ? null : [];
    for (const [i, tile] of tiles.entries()) {
      if (!answer.startsWith(tile)) continue;
      const rest = splitAnswer(answer.slice(tile.length), tiles.filter((_, j) => j !== i));
      if (rest) return [tile, ...rest];
    }
    return null;
  }
  for (let level = 1; level <= 6; level++) {
    const groups = sentenceTopics(level);
    assert.equal(groups.length, 4);
    for (const [index, topic] of groups.entries()) {
      assert.ok(topic.hint && topic.title);
      const words = buildTopicSentences(level, index);
      assert.equal(words.length, 5);
      for (const [number, {item, id}] of words.entries()) {
        assert.ok(item.vi && item.zh && item.readings.every(Boolean));
        assert.equal(item.tiles.length, item.readings.length, item.zh);
        assert.equal(item.tiles.join(''), item.zh.replace(/[，。！？]/g, ''), item.zh);
        assert.ok(item.tiles.every(tile => /^[\u4e00-\u9fff]+$/.test(tile)));
        const pool = buildScrambledTiles(item.tiles, number, item.alternatives);
        assert.ok(!matchesSentence(item.tiles, pool.map(t => t.ch), item.alternatives), item.zh);
        assert.ok(!matchesSentence(item.tiles, [...item.tiles].reverse(), item.alternatives), item.zh);
        const sorted = pool.sort((a, b) => a.origIdx - b.origIdx).map(t => t.ch);
        assert.ok(matchesSentence(item.tiles, sorted, item.alternatives));
        assert.ok(!matchesSentence(item.tiles, sorted.slice(1), item.alternatives));
        for (const alt of item.alternatives) {
          const parts = splitAnswer(alt, item.tiles);
          assert.ok(parts && matchesSentence(item.tiles, parts, item.alternatives), alt);
          assert.ok(!matchesSentence(item.tiles, [...parts].reverse(), item.alternatives), alt);
          variants++;
        }
        sentences.add(item.zh);
        identifiers.add(id);
      }
    }
  }
  assert.equal(identifiers.size, 120);
  assert.equal(sentences.size, 120);
  assert.equal(variants, 25);
});

test('60 shared arena examples span six levels and each has one gap', () => {
  const entries = Object.entries(arenaSentences);
  assert.equal(entries.length, 60);
  for (let level = 1; level <= 6; level++) {
    for (const [hanzi, sentence] of entries.slice((level - 1) * 10, level * 10)) {
      const word = data[level].find(w => w.hanzi === hanzi);
      assert.ok(word, hanzi);
      const [q] = buildArenaQuestions([{ ...word, example: null }], 'Cloze', 1, [], data[level].slice(0, 16));
      assert.equal(q.prompt.replace('___', q.options[q.correctIndex]), sentence);
      assert.ok(!q.prompt.includes(hanzi));
    }
  }
});

test('arena rounds have four distinct options and one correct key across HSK 1–6', () => {
  for (const [level, words] of Object.entries(data)) {
    for (let i = 0; i < words.length; i += 15) {
      const pool = words.slice(i, i + 15);
      for (const { mode } of BATTLE_MODES) {
        const questions = buildArenaQuestions(pool, mode);
        if (mode === 'Mixed' && pool.length >= 10) assert.ok(questions.length >= 5, level);
        assert.equal(new Set(questions.map(q => q.word.hanzi)).size, questions.length);
        for (const q of questions) {
          assert.equal(q.options.length, 4);
          assert.equal(new Set(q.options.map(o => o.trim().toLowerCase())).size, 4);
          assert.ok(q.options.every(Boolean) && q.prompt && q.instruction);
          if (q.isAudioMode) assert.ok(q.options.every(o => pool.some(w => w.hanzi === o)));
          const expected = ['Cloze', 'MeaningToHanzi', 'ListeningToMeaning'].includes(q.kind) ? q.word.hanzi
            : q.kind === 'HanziToPinyin' ? q.word.pinyin : q.word.meaning;
          assert.equal(q.options[q.correctIndex], expected);
          if (q.kind === 'Cloze') {
            assert.equal(q.prompt.split('___').length, 2);
            assert.ok(!q.prompt.includes(q.word.hanzi));
          }
          if (q.kind === 'HanziToPinyin') assert.equal(q.subHint, '');
        }
      }
    }
  }
});

test('mixed rounds rotate five skills and retry only missed questions even with one mistake', () => {
  const pool = Array.from({ length: 22 }, (_, i) => ({
    hanzi: '词' + i, pinyin: 'cí' + i, meaning: 'từ ' + i, example: '第' + i + '课学过词' + i + '。',
  }));
  const first = buildArenaQuestions(pool, 'Mixed');
  assert.equal(first.length, 10);
  assert.equal(new Set(first.slice(0, 5).map(q => q.kind)).size, 5);
  const next = buildArenaQuestions(pool, 'Mixed', 10, first);
  assert.ok(next.every(q => first.every(prev => prev.word.hanzi !== q.word.hanzi)));
  const [again] = retryArenaQuestions(first, [first[3].word]);
  assert.equal(again.prompt, first[3].prompt);
  assert.equal(again.options[again.correctIndex], first[3].options[first[3].correctIndex]);
  assert.deepEqual(retryArenaQuestions(first, []), []);
  assert.equal(retryArenaQuestions(first, [first[0].word, first[3].word]).length, 2);
  assert.deepEqual(buildArenaQuestions(pool.slice(0, 2), 'Mixed'), []);
  const small = buildArenaQuestions(pool.slice(0, 2), 'Mixed', 10, [], pool.slice(2));
  assert.deepEqual(small.map(q => q.word.hanzi).sort(), ['词0', '词1']);
});

test('arena excludes missing content, duplicate meanings and homophones', () => {
  const words = [
    ['他', 'tā', 'anh ấy'], ['她', 'tā', 'cô ấy'], ['饭', 'fàn', 'cơm'],
    ['米饭', 'mǐfàn', ' CƠM '], ['水', 'shuǐ', 'nước'], ['茶', 'chá', 'trà'],
    ['门', '', 'cửa'], ['坏', 'huài', '[EN] bad'],
  ].map(([hanzi, pinyin, meaning]) => ({ hanzi, pinyin, meaning, example: hanzi + hanzi }));
  const bySound = buildArenaQuestions(words, 'PinyinToMeaning');
  assert.equal(bySound.filter(q => q.prompt === 'tā').length, 1);
  assert.ok(bySound.every(q => q.prompt && q.word.hanzi !== '坏'));
  assert.ok(!bySound.find(q => q.prompt === 'tā').options.includes(
    bySound.find(q => q.prompt === 'tā').word.hanzi === '他' ? 'cô ấy' : 'anh ấy'));
  const rice = buildArenaQuestions(words, 'MeaningToHanzi').filter(q => q.prompt.toLowerCase() === 'cơm');
  assert.equal(rice.length, 1);
  assert.equal(rice[0].options.filter(o => ['饭', '米饭'].includes(o)).length, 1);
  assert.deepEqual(buildArenaQuestions(words, 'Cloze'), []);
});

test('HSK visual cues reference real bundled assets and preserve the target in context', () => {
  const sheets = new Set();
  for (const [level, words] of Object.entries(data)) {
    for (const word of words) {
      const { photo, usage, cue } = hskVisual(word, Number(level));
      assert.ok(photo.source);
      assert.ok(photo.index >= 0 && photo.index < photo.columns ** 2, word.hanzi);
      if (usage === 'example') assert.ok(cue.includes(word.hanzi), word.hanzi);
      if (usage === 'board') assert.ok(cue.trim().length > 0, word.hanzi);
      if (photo.columns > 1 && !sheets.has(photo.source)) {
        const file = fs.readFileSync(photo.source);
        assert.equal(file.readUInt32BE(16), file.readUInt32BE(20), photo.source);
        assert.ok(file.readUInt32BE(16) / photo.columns >= 240);
        sheets.add(photo.source);
      }
    }
  }
  assert.equal(hskVisual(data[1][0], 101), undefined);
});

test('photo selection respects homonyms and different senses across levels', () => {
  const picture = (level, hanzi) => hskVisual(data[level].find(w => w.hanzi === hanzi), level).photo;
  const flowers = data[2].filter(w => w.hanzi === '花').map(w => hskVisual(w, 2).photo);
  assert.match(flowers[0].caption, /hoa hồng/);
  assert.match(flowers[1].caption, /thanh toán/);
  assert.match(picture(2, '站').caption, /đứng thẳng/);
  assert.match(picture(3, '站').caption, /trạm/);
  assert.match(picture(1, '你好').caption, /chào/);
  assert.match(picture(3, '矮').caption, /thấp hơn/);
  assert.match(picture(4, '安检').caption, /kiểm tra hành lý/);
  assert.match(picture(5, '安全带').caption, /dây an toàn/);
  assert.match(picture(6, '岸').caption, /mép sông/);
  assert.match(picture(6, '按摩').caption, /Xoa bóp/);
  assert.doesNotMatch(picture(5, '喂').caption, /điện thoại/);
});

test('HSK 1–6 offline bank, meanings and unique progress IDs', () => {
  assert.deepEqual(Object.values(data).map(words => words.length), [308, 200, 500, 1000, 1600, 1800]);
  const words = Object.values(data).flat();
  assert.equal(new Set(words.map(w => w.id)).size, words.length);
  for (const w of words) {
    assert.ok(w.hanzi && w.meaning && w.pinyin && !/Chưa có nghĩa|\[EN\]/.test(w.meaning), w.hanzi);
  }
});
test('21 lesson roadmap covers each HSK 1 entry exactly once with a bilingual example', () => {
  const words = Array.from({ length: 21 }, (_, i) => buildOptimizedHsk1Lesson(i + 1, new Set()).words).flat();
  assert.equal(words.length, 308);
  assert.equal(new Set(words.map(w => w.id)).size, 308);
  for (const w of words) {
    assert.ok(w.example && w.translation && w.examplePinyin, w.hanzi);
    assert.ok(w.example.includes(w.hanzi.split(' ')[0]), w.hanzi);
  }
});
test('HSK 2 has examples for all readings and distinct senses of 花 and 过', () => {
  for (const word of data[2]) {
    assert.ok(word.example.includes(word.hanzi) && word.examplePinyin && word.translation, word.hanzi);
  }
  for (const hanzi of ['花', '过']) {
    const words = data[2].filter(word => word.hanzi === hanzi);
    assert.equal(new Set(words.map(word => word.example)).size, 2);
  }
  for (const [hanzi, pinyin] of [['长', 'cháng'], ['教', 'jiāo'], ['得', ' de '], ['万', 'cānjiā']]) {
    assert.ok(data[2].find(word => word.hanzi === hanzi).examplePinyin.includes(pinyin));
  }
});
test('60 bilingual dialogues with ten topics per HSK level and stable question IDs', () => {
  const texts = new Set();
  const ids = new Set();
  const titles = new Set();
  for (let level = 1; level <= 6; level++) {
    const lessons = getListeningDialoguesForLevel(level);
    assert.equal(lessons.length, 10);
    for (const [index, unit] of lessons.entries()) {
      assert.equal(unit.id, 'hsk' + level + '-d' + (index + 1));
      assert.equal(unit.lessonBadge, 'Bài ' + (index + 1));
      assert.ok(unit.cover && unit.turns.length >= 2 && unit.vocab.length);
      titles.add(unit.topicTitle);
      for (const word of unit.vocab) {
        assert.ok(word.pinyin && word.meaning && unit.turns.some(turn => turn.hanzi.includes(word.hanzi)), word.hanzi);
      }
      assert.equal(unit.level, level);
      texts.add(unit.turns.map(turn => turn.hanzi).join(''));
      assert.ok(unit.turns.every(t => t.pinyin && t.vi));
      assert.ok(unit.questions.length >= 2, unit.id);
      for (const q of unit.questions) {
        ids.add(q.id);
        assert.equal(new Set(q.options).size, 4);
        assert.equal(q.optionsZh.length, q.options.length);
        assert.equal(new Set(q.optionsZh).size, 4);
        assert.ok(q.optionsZh.every(option => /\p{Script=Han}/u.test(option)), q.id);
        assert.ok(q.options[q.correctIndex] && q.explanation);
      }
    }
  }
  assert.equal(texts.size, 60);
  assert.equal(titles.size, 60);
  assert.equal(ids.size, 120);
});
test('18 mixed papers support resuming, per-skill scoring and missed questions', () => {
  for (let level = 1; level <= 6; level++) {
    for (let i = 0; i < 3; i++) {
      const a = JSON.parse(JSON.stringify(createAttempt(level, i)));
      assert.equal(a.questions.length, 12);
      for (const q of a.questions) {
        assert.equal(new Set(q.choices).size, 4);
        assert.ok(q.choices[q.correct]);
        if (q.word) assert.equal(q.choices[q.correct], q.word.meaning);
      }
      a.answers = a.questions.map(q => q.correct);
      assert.equal(mistakes(a).length, 0);
      assert.deepEqual(scoreBySkill(a).map(row => [row.right, row.total]), [[8, 8], [2, 2], [2, 2]]);
      a.answers[4] = (a.answers[4] + 1) % 4;
      assert.deepEqual(mistakes(a), [a.questions[4]]);
    }
  }
});


// In-memory native storage and HTTP boundary. All read/modify/write and queue
// logic, including the per-account keys, runs in the application modules.
const storage = new Map();
const pause = () => new Promise(resolve => setImmediate(resolve));
const localStore = {
  async getItem(key) { const before = storage.get(key); await pause(); return before ?? null; },
  async setItem(key, value) { await pause(); storage.set(key, value); },
  async removeItem(key) { storage.delete(key); },
};
const stub = (id, exports) => { require.cache[require.resolve(id)] = { loaded: true, exports }; };
stub('@react-native-async-storage/async-storage', localStore);
let account = 0;
let post;
const localKey = (id, key) => id + ':' + key;
const loadList = async key => JSON.parse(await localStore.getItem(key) || '[]');
stub('../src/services/storageAndClient.ts', {
  STORAGE_KEYS: { PENDING_PROGRESS_SYNC: 'progress', PENDING_ACTIVITY_SYNC: 'skills',
    PENDING_ARENA_SYNC: 'arena', OFFLINE_PROGRESS: 'words', OFFLINE_DAYS: 'days' },
  currentAccountId: () => account,
  ensureAuthHydrated: async () => {},
  getCachedToken: () => account ? String(account) : null,
  localKey, getLocalTodayString: () => '2026-06-01',
  getOfflineLearnedSet: async id => new Set(await loadList(localKey(id, 'words'))),
  getOfflineStudiedDays: id => loadList(localKey(id, 'days')),
  readQueue: loadList,
  writeQueue: (key, items) => localStore.setItem(key, JSON.stringify(items)),
  fetchJson: (route, options) => post(account, route, JSON.parse(options.body)),
});
const sync = require('../src/services/offlineSync.ts');
const study = require('../src/services/studyApi.ts');
const review = require('../src/features/vocab/mobileGuidedSession.ts');
const pets = require('../src/features/pet/bongProgressStore.ts');
const { COMPANION_PRICES, getNextArenaStage } = require('../src/features/arena/arenaProgression.ts');

test('legacy players start with Bông and a purchase spends stars and streak credits once', async () => {
  const user = { id: 71 };
  const price = COMPANION_PRICES.FireFox;
  const key = '@mocngu/bongProgress_v1:71';
  storage.set(key, JSON.stringify({ stars: price.stars + 3, petUpgrades: { FireFox: 3 } }));
  const before = await pets.hydrateBongProgress(user);
  assert.deepEqual(before.ownedCompanions, ['Bong']);
  assert.equal(before.selectedCompanion, 'Bong');
  await pets.creditArenaStreak(user, ['2026-05-29', '2026-06-01'], 1);
  assert.equal((await pets.chooseArenaCompanion(user, 'FireFox')).ok, false);
  assert.equal((await pets.upgradeArenaCompanion(user, 'FireFox')).ok, false);
  await Promise.all([
    pets.creditArenaStreak(user, ['2026-05-29', '2026-06-01', '2026-06-02'], 2),
    pets.creditArenaStreak(user, ['2026-06-01', '2026-06-02'], 2),
  ]);
  assert.equal(pets.peekBongProgress(user.id).streakCredits, price.streak);
  await Promise.all([
    pets.chooseArenaCompanion(user, 'FireFox'),
    pets.chooseArenaCompanion(user, 'FireFox'),
    pets.awardLearningStars(user, 7, 'Học từ'),
  ]);
  await pets.creditArenaStreak(user, ['2026-06-01', '2026-06-02'], 2);
  const saved = JSON.parse(storage.get(key));
  assert.equal(saved.stars, 10);
  assert.equal(saved.streakCredits, 0);
  assert.deepEqual(saved.creditedStreakDays, ['2026-06-01', '2026-06-02']);
  assert.deepEqual(saved.ownedCompanions, ['Bong', 'FireFox']);
  assert.equal(saved.selectedCompanion, 'FireFox');
  assert.equal(saved.petUpgrades.FireFox, 3);
  assert.equal((await pets.chooseArenaCompanion(user, 'ShadowCat')).ok, false);
});

test('arena advances one stage at a time per HSK and keeps the best rating', async () => {
  const user = { id: 72 };
  assert.equal(await pets.recordArenaStageWin(user, 1, 2, 3, 7), false);
  assert.equal(await pets.recordArenaStageWin(user, 1, 1, 3, 7), true);
  assert.equal(await pets.recordArenaStageWin(user, 1, 1, 1, 7), true);
  assert.equal(await pets.recordArenaStageWin(user, 1, 2, 2, 7), true);
  const saved = JSON.parse(storage.get('@mocngu/bongProgress_v1:72'));
  assert.deepEqual(saved.arenaStages, { 1: [3, 2] });
  assert.equal(getNextArenaStage(saved.arenaStages, 1), 3);
  assert.equal(getNextArenaStage(saved.arenaStages, 2), 1);
  assert.equal(saved.stars, 21);
});

test('companion attributes affect damage and health in battle', () => {
  const [bong, fox, dragon, , , stag] = COMPANIONS;
  assert.equal(new Set(COMPANIONS.map(pet => JSON.stringify(getCompanionCombatStats(pet)))).size, 7);
  assert.ok(getCompanionCombatStats(fox).attack > getCompanionCombatStats(bong).attack);
  assert.ok(getCounterDamage(fox, dragon) < getCounterDamage(fox, bong));
  assert.ok(getCompanionCombatStats(stag).hp > getCompanionCombatStats(bong).hp);
});

test('simultaneous chapter completion stores five words and a single study day for the guest', async () => {
  const user = { id: 0, isOffline: true };
  await Promise.all([1, 2, 3, 4, 5].map(n => study.toggleWordLearned(user, n, 1, true)));
  assert.deepEqual(await loadList('0:words'), [1, 2, 3, 4, 5]);
  assert.deepEqual(await loadList('0:days'), ['2026-06-01']);
  assert.equal(storage.has('0:progress'), false);
});

test('sync retains failed writes, coalesces changes, and stops sending when the account changes', async () => {
  account = 1;
  const seen = [];
  const push = (wordId, learned) => sync.enqueuePendingProgress(1, {wordId, learned, level: 2});
  await Promise.all([push(1, true), push(1, false), push(2, true)]);
  await sync.enqueuePendingActivity(1, {skill: 'Reading'});
  post = async () => { throw Error('offline'); };
  await sync.flushPendingOfflineSync();
  assert.equal((await loadList('1:progress')).length, 2);
  post = async (id, route, item) => { seen.push([id, item]); account = 2; };
  await sync.flushPendingOfflineSync();
  await sync.flushPendingOfflineSync();
  assert.deepEqual(seen, [[1, { wordId: 1, learned: false, level: 2 }]]);
  assert.equal((await loadList('1:progress')).length, 1);
  account = 1;
  post = async (id, route, item) => { seen.push([id, item]); };
  await sync.flushPendingOfflineSync();
  assert.equal(seen.length, 3);
  assert.equal(seen[2][1].skill, 'Reading');
  assert.deepEqual(await loadList('1:progress'), []);
  assert.deepEqual(await loadList('1:skills'), []);
});

test('an updated answer recorded during upload is sent after the first sync', async () => {
  account = 3;
  const seen = [];
  const save = learned => study.toggleWordLearned({id: 3}, 41, 3, learned);
  post = async (id, route, item) => {
    seen.push(item.learned);
    if (seen.length === 1) await save(false);
  };
  await save(true);
  await sync.flushPendingOfflineSync();
  assert.deepEqual(seen, [true, false]);
  assert.deepEqual(await loadList('3:words'), []);
  assert.deepEqual(await loadList('3:progress'), []);
});

test('review saves concurrent mistakes, then schedules 1, 3 and 7 days before graduation', async () => {
  const user = {id: 11};
  const record = (index, passed) => review.scheduleSrsReview({
    user, level: 1, page: 1, kind: 'word', word: data[1][index], passed, isReviewAttempt: passed,
  });
  await Promise.all([record(0, false), record(1, false)]);
  assert.equal(review.peekScheduledSrsItems(11).length, 2);
  assert.equal(review.peekScheduledSrsItems(12).length, 0);
  for (const days of [1, 3, 7]) {
    assert.equal(review.peekScheduledSrsItems(11)[0].dueDate, review.formatLocalDateOffset(days));
    await record(0, true);
  }
  assert.equal(review.peekScheduledSrsItems(11).length, 1);
  assert.equal(review.peekScheduledSrsItems(11)[0].wordId, data[1][1].id);
});

const engine = require('../src/features/practice/examEngine.ts');
const { currentExamLog, emptyLog, parseExamLog, withAttempt, readExamLog, saveExamLog, settleExpired, slot } =
  require('../src/features/practice/examLog.ts');
const { scenes } = require('../src/features/practice/examScenes.ts');
const minute = 60000;

test('HSK 2.0 mocks cover all eight parts, with pictures, pinyin and explanations', () => {
  for (const [level, counts] of [[1, [5,5,5,5,5,5,5,5]], [2, [10,10,10,5,5,5,5,10]]]) {
    const a = engine.createMock(level, false, 0);
    const parts = ['Nghe', 'Đọc'].flatMap(skill => [1,2,3,4].flatMap(part =>
      Array(counts[(skill === 'Nghe' ? 0 : 4) + part - 1]).fill([skill, part])));
    assert.deepEqual(a.questions.map(q => [q.skill, q.part]), parts);
    assert.equal(new Set(a.questions.map(q => q.text)).size, a.questions.length);
    for (const q of a.questions) {
      assert.ok(q.text && q.prompt && q.note && q.choices[q.correct], q.text);
      assert.equal(new Set(q.choices).size, q.choices.length, q.text);
      if (q.skill === 'Đọc') assert.equal(q.text.split('\n').length, q.pinyin.split('\n').length);
      if (q.picture) assert.ok(scenes[q.picture].source);
      if (q.pictures) assert.deepEqual(q.choices, q.pictures.map(id => scenes[id].label));
    }
    assert.equal(a.deadlines, undefined);
    assert.equal(engine.phaseAt(a, 100 * minute).to, a.questions.length - 1);
    assert.equal(engine.listenOnce(a, 0, 0), a);
  }
  assert.throws(() => engine.createMock(3, true));
});

test('countdown uses the current section and paper deadlines across pauses and early transitions', () => {
  const start = 123456;
  const a = engine.createMock(1, true, start, 2);
  function clocks(attempt, now) {
    return [attempt.deadlines.final, engine.phaseAt(attempt, now).until]
      .map(end => engine.durationText(engine.remainingSeconds(end, now)));
  }
  assert.deepEqual(clocks(a, start), ['35:00', '12:00']);
  assert.deepEqual(clocks(a, start + 999), ['35:00', '12:00']);
  assert.deepEqual(clocks(a, start + 1000), ['34:59', '11:59']);
  assert.deepEqual(clocks(a, start + 12 * minute), ['23:00', '03:00']);
  assert.deepEqual(clocks(a, start + 15 * minute), ['20:00', '20:00']);
  assert.deepEqual(clocks(a, a.deadlines.final - 1), ['00:01', '00:01']);
  assert.deepEqual(clocks(a, a.deadlines.final + 5000), ['00:00', '00:00']);
  const early = engine.advanceSection(a, start + minute);
  assert.deepEqual(clocks(early, start + minute), ['20:00', '20:00']);
  const simulation = { ...engine.createMock(6, true, start, 11), simulation: true };
  assert.deepEqual(clocks(simulation, start + 1000), ['119:59', '29:59']);
  assert.equal(engine.createMock(1, false, start, 2).deadlines, undefined);
});

test('timed exams lock each phase, preserve the review window and stop at the exact deadline', () => {
  for (const [level, listen, readStart, end, firstRead] of [[1,15,18,35,20], [2,25,28,50,35]]) {
    const start = 25000;
    const a = engine.createMock(level, true, start);
    const review = start + minute * listen;
    const read = start + minute * readStart;
    const final = start + minute * end;
    assert.deepEqual(a.deadlines, { audio: review, check: read, final });
    assert.equal(engine.answerAt(a, firstRead, 0, read - 1), a);
    const heard = engine.listenOnce(engine.listenOnce(a, 0, start), 0, review - 1);
    assert.equal(heard.plays[0], 2);
    assert.equal(engine.listenOnce(heard, 0, start + 1), heard);
    assert.equal(engine.listenOnce(a, 1, review), a);
    assert.equal(engine.phaseAt(a, review).name, 'Soát bài nghe');
    assert.equal(engine.answerAt(a, 0, 1, read - 1).answers[0], 1);
    assert.equal(engine.answerAt(a, 0, 1, read), a);
    assert.equal(engine.currentIndex(a, read), firstRead);
    assert.equal(engine.answerAt(a, firstRead, 1, final - 1).answers[firstRead], 1);
    assert.equal(engine.answerAt(a, firstRead, 1, final), a);
    const done = engine.complete(a, final + 80 * minute);
    assert.equal(done.elapsed, end * 60);
    assert.ok(done.expired);
    assert.equal(engine.complete(done, final + 100), done);
    assert.equal(engine.answerAt(done, 0, 1, start + 1), done);
  }
});

test('leaving listening early grants only the reading duration, quick paper has one timer', () => {
  const a = engine.createMock(1, true, 500);
  const moved = engine.moveToReading(a, 5000);
  assert.equal(moved.index, 20);
  assert.equal(moved.deadlines.final, 5000 + minute * 17);
  assert.equal(engine.moveToReading(moved, 6000), moved);
  assert.equal(engine.answerAt(moved, 0, 1, 5000), moved);
  const quick = createAttempt(6, 0, true, 0);
  assert.equal(engine.phaseAt(quick, 0).to, 11);
  assert.equal(engine.isExpired(quick, minute * 10), true);
  assert.equal(engine.summaryOf(quick).estimate, undefined);
});

test('the two HSK 2 skills have equal weight and retries contain only errors and blanks', () => {
  const a = engine.createMock(2, true, 10);
  a.answers = a.questions.map(q => q.skill === 'Nghe' ? q.correct : -1);
  assert.equal(engine.summaryOf(a).estimate, 100);
  a.answers = a.questions.map(q => q.correct);
  assert.equal(engine.summaryOf(a).estimate, 200);
  a.answers[7] = 1 - a.questions[7].correct;
  a.answers[39] = -1;
  const done = engine.complete(engine.toggleMark(a, 7), 2000000);
  const result = engine.summaryOf(done);
  assert.deepEqual([result.right, result.wrong, result.skipped, result.estimate], [58, 1, 1, 193]);
  const retry = engine.retryAttempt(done, 3000000);
  assert.deepEqual(retry.questions, [a.questions[7], a.questions[39]]);
  assert.deepEqual(retry.answers, [-1, -1]);
  assert.equal(retry.retryOf, done.started);
  assert.ok(!retry.deadlines && !retry.marked && !retry.plays && !retry.elapsed);
  assert.equal(engine.summaryOf(retry).estimate, undefined);
  assert.deepEqual(engine.toggleMark(done, 7).marked, []);
});

test('v1 migration, independent drafts, account storage and queued saves survive reopening', async () => {
  const draft = createAttempt(1, 0, false, 1);
  const old = parseExamLog(JSON.stringify({ draft, history: ['HSK 2 · 6/12'] }));
  const a = engine.toggleMark(engine.listenOnce(engine.createMock(1, true, 20), 0, 21), 5);
  const next = withAttempt(old, a);
  assert.equal(next.drafts.length, 2);
  assert.notEqual(slot(a), slot(draft));
  const key = localKey(104, 'exam.v1');
  const firstSave = saveExamLog(key, next);
  const lastSave = saveExamLog(key, withAttempt(next, engine.complete(draft, 15)));
  const reopened = await readExamLog(key);
  await Promise.all([firstSave, lastSave]);
  assert.equal(reopened.history[1], 'HSK 2 · 6/12');
  assert.equal(reopened.drafts.length, 1);
  assert.equal(reopened.drafts[0].plays[0], 1);
  assert.deepEqual(reopened.drafts[0].marked, [5]);
  assert.deepEqual(await readExamLog(localKey(105, 'exam.v1')), emptyLog);
});

test('waking after multiple deadlines submits each expired paper once without removing free practice', () => {
  let log = withAttempt(emptyLog, engine.createMock(1, true, 5000, 2));
  log = withAttempt(log, engine.createMock(2, true, 6000, 2));
  log = withAttempt(log, engine.createMock(3, false, 500, 2));
  const after = settleExpired(log, 60 * minute);
  assert.deepEqual(after.completed.map(a => a.level), [1, 2]);
  assert.deepEqual(after.log.history.map(a => a.level), [2, 1]);
  assert.deepEqual(after.log.drafts.map(a => a.level), [3]);
  assert.equal(settleExpired(after.log, 70 * minute).completed.length, 0);
  assert.equal(after.log.history[1].submitted, 5000 + 35 * minute);
});

test('retired HSK 2.0 and quick attempts stay stored and are excluded from active exams', async () => {
  const retired = engine.createMock(1, true, 1_000, 0);
  const oldResult = engine.complete(engine.createMock(2, false, 500, 0), 1_000);
  const oldRetry = engine.retryAttempt(oldResult, 2_000);
  const sample = engine.createMock(2, false, 3_000, 1);
  const quick = engine.complete(createAttempt(1, 0, false, 4_000), 5_000);
  const quickDraft = createAttempt(2, 1, true, 4_000);
  const drill = engine.drill(2, sample.questions.slice(0, 5), 'Luyện nghe', 5_000);
  const log = parseExamLog(JSON.stringify({
    drafts: [retired, oldRetry, sample, quickDraft, drill, engine.retryAttempt(quick, 6_000)],
    history: [oldResult, quick],
  }));
  const key = localKey(106, 'exam.v1');
  await saveExamLog(key, log);
  const reopened = await readExamLog(key);

  assert.deepEqual(currentExamLog(reopened), { drafts: [log.drafts[2], log.drafts[4]], history: [] });
  const drillRetry = engine.retryAttempt(engine.complete(drill, 7_000), 8_000);
  assert.equal(currentExamLog(withAttempt(reopened, drillRetry)).drafts[0], drillRetry);
  const afterDeadline = settleExpired(reopened, retired.deadlines.final);
  assert.deepEqual(afterDeadline.completed, []);
  assert.deepEqual(afterDeadline.log, log);
});

test('full papers have unique content across levels and editions, independent of choices', () => {
  const { fullPapers, currentPapers } = require('../src/features/practice/mockPapers.ts');
  const seen = new Map();
  for (const bank of [fullPapers, currentPapers]) {
    for (const questions of Object.values(bank)) {
      for (const q of questions) {
        const key = engine.questionKey(q.text);
        assert.ok(key && !seen.has(key), q.text + ' / ' + seen.get(key));
        // Flag small rewrites for editorial review, even across editions.
        const pairs = new Set(Array.from(key.slice(1), (_, i) => key.slice(i, i + 2)));
        for (const [other, text] of seen) {
          if (Math.min(key.length, other.length) < 5) continue;
          const previous = new Set(Array.from(other.slice(1), (_, i) => other.slice(i, i + 2)));
          const common = [...pairs].filter(pair => previous.has(pair)).length;
          assert.ok(2 * common / (pairs.size + previous.size) < 0.8, q.text + ' / ' + text);
        }
        seen.set(key, q.text);
      }
    }
  }
  const q = currentPapers[1][0];
  assert.throws(() => engine.shuffleMock([q, { ...q, text: ' ' + q.text + '？！', choices: ['x'] }]), /trùng/);
});

test('permutations keep matching blocks intact, preserve originals and survive resume', () => {
  for (const level of [1, 2]) for (const edition of [0, 1]) {
    const a = engine.createMock(level, true, 10, edition);
    const original = a.questions.slice();
    const shuffled = engine.shuffleMock(a.questions, () => 0);
    assert.deepEqual(a.questions, original);
    for (let i = 0; i < original.length; i += 5) {
      const block = original.slice(i, i + 5);
      assert.deepEqual(shuffled.slice(i, i + 5), [...block.slice(1), block[0]]);
    }
    const answered = engine.answerAt({ ...a, questions: shuffled }, 0, shuffled[0].correct, 11);
    const saved = parseExamLog(JSON.stringify(withAttempt(emptyLog, answered))).drafts[0];
    assert.deepEqual(saved.questions.map(q => q.text), shuffled.map(q => q.text));
    assert.equal(engine.summaryOf(saved).right, 1);
  }
});

test('60 new HSK 3.0 papers cover the official section counts and have distinct normalized stems', () => {
  const specs = [
    [[[5,5,5,5],[5,5,5,5]],12,3,20,0,0],
    [[[5,10,10],[5,5,10,5],[5,5]],17,3,25,10,0],
    [[[10,10,10],[10,10,10],[5,5]],23,5,30,20,5],
    [[[14,18],[10,15,7],[5,1]],20,5,30,25,6],
    [[[19,16],[10,10,15],[1,1]],25,5,35,40,2],
    [[[8,20,12],[10,10,20],[1,1]],30,5,40,45,2],
  ];
  const seen = new Set();
  const slots = new Set();
  for (const l of [1,2]) for (const p of [0,1]) {
    for (const q of engine.createMock(l, false, 0, p).questions) seen.add(engine.questionKey(q.text));
  }
  for (const [id, [parts,listen,check,read,write,manual]] of specs.entries()) {
    for (let paper = 2; paper <= 11; paper++) {
      const a = engine.createMock(id+1, true, 0, paper);
      slots.add(slot(a));
      const expected = parts.flatMap((ns,j) => ns.flatMap((n,k) => Array(n).fill([['Nghe','Đọc','Viết'][j],k+1])));
      assert.deepEqual(a.questions.map(q => [q.skill,q.part]), expected);
      assert.equal(a.deadlines.audio, listen * minute);
      assert.equal(a.deadlines.check, (listen+check) * minute);
      assert.equal(a.deadlines.final, (listen+check+read+write) * minute);
      assert.equal(a.deadlines.write, write ? (listen+check+read)*minute : undefined);
      const groups = new Map();
      for (const [i,q] of a.questions.entries()) {
        const k = engine.questionKey(q.text.replace(/小[林王李张陈杨马田周白黄孙刘吴何方江胡郑朱]/g, ''));
        assert.ok(k && !seen.has(k), [id+1,paper,q.text].join(' '));
        seen.add(k);
        assert.ok(q.prompt && q.note && q.choices[q.correct]);
        assert.equal(new Set(q.choices).size,q.choices.length);
        if (q.pictures) assert.deepEqual(q.choices,q.pictures.map(key => scenes[key].label));
        if (q.story) assert.ok(q.story.length===4 && q.story.every(key=>scenes[key]));
        if (q.group) {
          if (groups.has(q.group)) assert.equal(groups.get(q.group),i-1);
          groups.set(q.group,i);
        }
      }
      const saved = parseExamLog(JSON.stringify(withAttempt(emptyLog,a))).drafts[0];
      assert.deepEqual(saved.questions,a.questions);
      const correct = {...a, answers:a.questions.map(q=>q.correct)};
      const result = engine.summaryOf(correct);
      assert.equal(result.manual, manual);
      assert.equal(result.right,a.questions.length-manual);
      assert.equal(result.wrong,0);
      assert.equal(engine.mistakes(correct).length,0);
      if (manual) {
        assert.equal(result.estimate,undefined);
        const i = a.questions.length-1;
        const typed = engine.writeAt(a,i,'汉'.repeat(320),a.deadlines.write);
        assert.equal(typed.written[i].length,320);
        assert.equal(engine.summaryOf(typed).wrong,0);
      }
    }
  }
  assert.equal(seen.size,4140);
  assert.equal(slots.size,60);
});

function checkListeningImages(questions) {
  const ids = [];
  for (const q of questions.filter(q => q.skill === 'Nghe')) {
    if (q.picture) ids.push(q.picture);
    if (!q.pictures) continue;
    assert.equal(q.pictures.length, 3);
    assert.equal(new Set(q.choices).size, 3);
    assert.deepEqual(q.choices, q.pictures.map(id => scenes[id].label));
    assert.ok(q.correct >= 0 && q.correct < 3);
    ids.push(...q.pictures);
  }
  const photos = ids.map(id => scenes[id].source + '#' + (scenes[id].photo?.index ?? 0));
  assert.equal(new Set(photos).size, photos.length, ids.join(','));
  return ids;
}

test('listening A/B/C never repeats an image within a paper and new attempts rotate distractors', () => {
  const bank = require('../src/features/practice/examBank.json');
  const all = new Set();
  const files = new Set();
  for (const scene of Object.values(scenes)) {
    assert.ok(fs.existsSync(scene.source));
    files.add(scene.source + '#' + (scene.photo?.index ?? 0));
  }
  assert.equal(files.size, Object.keys(scenes).length);
  for (const level of [1,2,3]) {
    const randomized = engine.formNumbers.filter(p => p !== engine.fixedFormNumber);
    for (const paper of level === 3 ? randomized : [0,1,...randomized]) {
      const a = engine.createMock(level,true,1700000000001,paper);
      checkListeningImages(a.questions);
      const b = engine.createMock(level,false,1700000000123,paper);
      checkListeningImages(b.questions);
      const correctByText = new Map(a.questions.filter(q => q.pictures).map(q => [q.text,q.pictures[q.correct]]));
      for (const q of b.questions.filter(q => q.pictures)) {
        assert.equal(q.pictures[q.correct], correctByText.get(q.text));
      }
      if (paper < 2) continue;
      const images = checkListeningImages(bank[level][paper - 2]);
      assert.equal(images.length, level === 2 ? 45 : 30);
      images.forEach(id => all.add(id));
      const first = a.questions[0];
      const again = b.questions.find(q => q.text === first.text);
      assert.notDeepEqual(first.pictures, again.pictures);
      const counts = [0,1,2].map(i => a.questions.filter(q => q.skill === 'Nghe' && q.pictures && q.correct === i).length);
      assert.ok(Math.max(...counts)-Math.min(...counts) <= 1);
    }
  }
  assert.ok(all.size >= 140);
});

test('picture selection, replay, grading and cross-device ordering agree after resume', () => {
  const {packResults, unpackResults} = require('../src/features/practice/examExchange.ts');
  for (const level of [1,2,3]) for (const paper of engine.formNumbers) {
    const started = 1700000000123;
    const a = engine.createMock(level,true,started,paper);
    const marked = engine.answerAt(a,0,a.questions[0].correct,started+1);
    const replay = engine.listenOnce(marked,0,started+2);
    const resumed = parseExamLog(JSON.stringify(withAttempt(emptyLog,replay))).drafts[0];
    assert.deepEqual(resumed.questions,a.questions);
    assert.equal(resumed.plays[0],1);
    assert.equal(engine.summaryOf(resumed).right,1);
    const done = engine.complete(resumed,started+5000);
    const rows = packResults(withAttempt(emptyLog,done));
    assert.equal(rows.length,1);
    const [synced] = unpackResults(JSON.parse(JSON.stringify(rows)));
    assert.deepEqual(synced.questions,done.questions);
    assert.deepEqual(synced.answers,done.answers);
    assert.equal(engine.summaryOf(synced).right,1);
    if (paper !== engine.fixedFormNumber) checkListeningImages(engine.retryAttempt(done).questions);
  }
});

test('fixed HSK forms retain the same questions, shared picture keys and writing tasks after resume and exchange', () => {
  const content = fs.readFileSync(require.resolve('../src/features/practice/fixedExamForms.json'), 'utf8').replaceAll('\r\n','\n');
  assert.equal(engine.fixedExamVersion, require('node:crypto').createHash('sha256').update(content).digest('hex').slice(0,16));
  const counts = [
    [[5,5,5,5],[5,5,5,5],[]], [[5,10,10],[5,5,10,5],[5,5]],
    [[10,10,10],[10,10,10],[5,5]], [[14,18],[10,15,7],[5,1]],
    [[19,16],[10,10,15],[1,1]], [[8,20,12],[10,10,20],[1,1]],
  ];
  const {packResults, unpackResults} = require('../src/features/practice/examExchange.ts');
  for (const [index, parts] of counts.entries()) {
    const level = index + 1;
    const a = engine.createMock(level,true,1000,engine.fixedFormNumber);
    const b = engine.createMock(level,false,2000,engine.fixedFormNumber);
    assert.equal((a.deadlines.final - a.started)/60000, [35,55,78,80,105,120][index]);
    const audioGroups = new Map();
    for (const [i,q] of a.questions.entries()) {
      if (q.skill !== 'Nghe' || q.pictures) continue;
      q.choices.forEach(choice => assert.match(choice,/\p{Script=Han}/u));
      if (!q.group) continue;
      const split = q.text.lastIndexOf('\n');
      assert.ok(split > 0);
      if (audioGroups.has(q.group)) {
        const first = audioGroups.get(q.group);
        assert.equal(q.text.slice(0,split), first.passage);
        assert.equal(engine.listeningText({...a, plays:{[first.i]:1}},i),q.text.slice(split+1));
      } else audioGroups.set(q.group,{i,passage:q.text.slice(0,split)});
    }
    for (const start of [[21,26,31],[26,31,36,41,51],[31,36,41,46],[33,38],[46,51],[51,56]][index]) {
      const group = a.questions.slice(start-1,start+4);
      assert.equal(group[0].choices.length,level === 5 ? 5 : 6);
      group.forEach(q => assert.deepEqual(q.choices,group[0].choices));
      assert.equal(new Set(group.map(q => q.correct)).size,5);
    }
    assert.deepEqual(a.questions,b.questions);
    assert.equal(new Set(a.questions.map(q => engine.questionKey(q.text))).size,a.questions.length);
    assert.deepEqual(a.questions.map(q => [q.skill,q.part]),parts.flatMap((ns,i) =>
      ns.flatMap((n,p) => Array(n).fill([['Nghe','Đọc','Viết'][i],p+1]))));
    for (const q of a.questions) {
      assert.ok(q.text && q.prompt && q.note && q.choices[q.correct]);
      assert.equal(new Set(q.choices).size,q.choices.length);
      if (q.pictures) assert.deepEqual(q.choices,q.pictures.map(k => scenes[k].label));
    }
    const matching = a.questions.filter(q => q.skill === 'Nghe' && q.pictures?.length === 6);
    assert.equal(matching.length,[5,10,10,0,0,0][index]);
    for (let i=0;i<matching.length;i+=5) {
      const block=matching.slice(i,i+5);
      assert.equal(new Set(block.map(q => q.correct)).size,5);
      block.forEach(q => assert.deepEqual(q.pictures,block[0].pictures));
      const first = a.questions.indexOf(block[0]);
      assert.ok(block.every(q => q.group && q.group === block[0].group));
      assert.equal(engine.listeningText({...a, plays:{[first]:1}},first+1),block[1].text);
    }
    assert.equal(engine.paperLabel(level,a.paper),'MN'+level+'-11');
    const draft=parseExamLog(JSON.stringify(withAttempt(emptyLog,a))).drafts[0];
    const written=Object.fromEntries(draft.questions.flatMap((q,i) =>
      q.character ? [[i, q.manual ? '这是我写的答案。' : q.choices[0]]] : []));
    const done=engine.complete({...draft,written,answers:draft.questions.map(q => q.correct)},3000);
    const [restored]=unpackResults(packResults(withAttempt(emptyLog,done)));
    assert.deepEqual(restored.questions,a.questions);
    assert.deepEqual(restored.answers,done.answers);
  }
});

test('mixed mistakes from different listening papers reserve unique targets and distractors', () => {
  const items = engine.formNumbers.flatMap(p => engine.createMock(3,false,120,p).questions.slice(0,10));
  const practice = engine.drill(3,[items[0],...items],'Sổ câu sai',400);
  assert.equal(practice.questions.length,12);
  assert.equal(checkListeningImages(practice.questions).length,36);
});

test('a saved answer E keeps its old key when a new three-picture paper is started', async () => {
  const original = engine.createMock(3, false, 101, 2);
  const first = original.questions[0];
  const pictures = ['cat','dog','train','tea','book'];
  original.questions[0] = {...first, pictures, choices: pictures.map(id => scenes[id].label), correct:4};
  original.answers[0] = 4;
  const fresh = engine.createMock(3, false, 102, 2);
  const log = withAttempt(withAttempt(emptyLog,original),fresh);
  const key = localKey(91,'exam.v1');
  await saveExamLog(key,log);
  const saved = await readExamLog(key);
  assert.equal(saved.drafts.length,2);
  assert.equal(saved.drafts[0].questions[0].pictures.length,3);
  assert.equal(saved.drafts[1].answers[0],4);
  assert.equal(engine.summaryOf(saved.drafts[1]).right,1);
});

test('advanced listening prompts vary within every paper', () => {
  for(const level of [4,5,6]) for(const form of engine.formNumbers) {
    const counts=new Map();
    for(const q of engine.createMock(level,false,10,form).questions.filter(q=>q.skill==='Nghe')) {
      const prompt=q.text.split('\n').at(-1);
      counts.set(prompt,1+(counts.get(prompt)??0));
      assert.ok(counts.get(prompt)<=2,prompt);
    }
  }
});

test('result exchange preserves shuffled order, typed responses and drafts and ignores duplicate imports', async () => {
  const {packResults,unpackResults,mergeResults}=require('../src/features/practice/examExchange.ts');
  const draft=engine.createMock(4,false,103,4);
  const a=engine.createMock(6,true,100,2);
  const essay=engine.writeAt(a,81,'我的观点。'.repeat(70),a.deadlines.write);
  const done=engine.complete(essay,a.deadlines.write+5000);
  const local=withAttempt(emptyLog,draft);
  const rows=packResults(withAttempt(emptyLog,done));
  assert.equal(rows.length,1);
  const restored=unpackResults(JSON.parse(JSON.stringify(rows)));
  assert.deepEqual(restored[0].questions,done.questions);
  assert.deepEqual(restored[0].written,done.written);
  const combined=mergeResults(mergeResults(local,restored),restored);
  assert.equal(combined.history.length,1);
  assert.equal(combined.drafts[0],draft);
  const key=localKey(88,'exam.v1');
  combined.goal={level:4,percent:80,date:'2027-06-20'};
  await saveExamLog(key,combined);
  const reopened=await readExamLog(key);
  assert.deepEqual(reopened.goal,combined.goal);
  assert.deepEqual(reopened.history[0].written,done.written);
  assert.ok(storage.get(key).length<1000);
  assert.equal(packResults(reopened)[0].mode,'timed');
  rows[0].order[0]=rows[0].order[1];
  assert.throws(()=>unpackResults(rows));
});

test('mistake book drops a corrected question and never includes essays',()=>{
  const a=engine.createMock(4,false,200,2);
  const missed=engine.mistakeBook([a],4);
  assert.equal(missed.length,64);
  const retry=engine.drill(4,[missed[0]],'Review',300);
  retry.answers[0]=missed[0].correct;
  assert.equal(engine.mistakeBook([retry,a],4).length,63);
  assert.equal(engine.mistakeBook([a],3).length,0);
});

test('a timed listening group shares its passage and free practice replays it', () => {
  const a = engine.createMock(6,true,0,11);
  const i = a.questions.findIndex(q => q.group);
  assert.ok(i > 0);
  assert.equal(a.questions[i].group,a.questions[i+1].group);
  const b = engine.listenOnce(a,i,500);
  assert.equal(engine.listenOnce(b,i,1000),b);
  assert.equal(engine.listeningText(b,i),a.questions[i].text);
  assert.equal(engine.listeningText(b,i+1),a.questions[i+1].text.split('\n').at(-1));
  assert.equal(engine.listeningText({...b,deadlines:undefined},i+1),a.questions[i+1].text);
});

test('HSK 3.0 mock questions have the required sections, response types and timing', () => {
  for (const [level, parts, audio, read, end] of [
    [1, [[5,5,5,5], [5,5,5,5]], 12, 20, 35],
    [2, [[5,10,10], [5,5,10,5], [5,5]], 17, 25, 55],
  ]) {
    const a = engine.createMock(level, true, 0, 1);
    const order = parts.flatMap((counts, i) => counts.flatMap((n, j) =>
      Array(n).fill([['Nghe', 'Đọc', 'Viết'][i], j + 1])));
    assert.deepEqual(a.questions.map(q => [q.skill, q.part]), order);
    assert.equal(new Set(a.questions.map(q => q.text)).size, a.questions.length);
    assert.equal(a.deadlines.audio, audio * minute);
    assert.equal(a.deadlines.check, (audio + 3) * minute);
    assert.equal(a.deadlines.final, end * minute);
    assert.equal(engine.phaseAt(a, a.deadlines.check).until, (audio + 3 + read) * minute);
    assert.notEqual(slot(a), slot(engine.createMock(level, true, 0, 0)));
    for (const q of a.questions) {
      assert.ok(q.text && q.prompt && q.choices[q.correct] && q.note);
      assert.equal(new Set(q.choices).size, q.choices.length, q.text);
      if (q.skill === 'Đọc') assert.equal(q.text.split('\n').length, q.pinyin.split('\n').length);
    }
    a.answers = a.questions.map(q => q.correct);
    assert.equal(engine.summaryOf(a).estimate, parts.length * 100);
  }
});

test('HSK 3.0 locks reading and preserves typed Hanzi, blanks and failed responses for review', () => {
  const a = engine.createMock(2, true, 0, 1);
  const write = 45 * minute;
  assert.equal(engine.writeAt(a, 55, '三', write - 1), a);
  assert.equal(engine.answerAt(a, 49, 1, write), a);
  assert.equal(engine.answerAt(a, 55, 0, write), a);
  assert.equal(engine.phaseAt(a, write).from, 50);
  assert.equal(engine.currentIndex(a, write), 50);
  assert.equal(engine.writeAt(a, 55, '三', 55 * minute), a);
  const correct = engine.writeAt(a, 55, ' ' + a.questions[55].choices[0] + ' ', write);
  const miss = engine.writeAt(correct, 56, '是', write);
  assert.deepEqual(miss.answers.slice(55, 58), [0, 1, -1]);
  assert.equal(engine.writeAt(miss, 56, '', write).answers[56], -1);
  assert.equal(engine.summaryOf(miss).estimate, 10);
  const log = withAttempt(emptyLog, miss);
  const saved = parseExamLog(JSON.stringify(log)).drafts[0];
  assert.equal(saved.written[56], '是');
  assert.deepEqual(saved.answers, miss.answers);
  const done = engine.advanceSection(saved, write + 1);
  const retry = engine.retryAttempt(done);
  assert.equal(retry.written, undefined);
  assert.equal(retry.questions.length, 59);
  assert.equal(engine.summaryOf(done).wrong, 1);
  const readEarly = engine.advanceSection(a, minute);
  assert.equal(readEarly.index, 25);
  assert.equal(readEarly.deadlines.write, 26 * minute);
  const writeEarly = engine.advanceSection(readEarly, 2 * minute);
  assert.equal(writeEarly.deadlines.final, 12 * minute);
  assert.equal(writeEarly.index, 50);
  assert.equal(engine.phaseAt(writeEarly, 2 * minute).name, 'Viết');
  assert.equal(engine.advanceSection(writeEarly, 3 * minute).elapsed, 180);
});

const networkCalls = [];
stub('../src/services/api.ts', {
  async searchVocabulary(_, query) {
    networkCalls.push('dictionary');
    return query === '星际探测器'
      ? [{ id: 9999, levelNum: 6, hanzi: query, pinyin: 'xīngjì tàncèqì', meaning: 'tàu thăm dò liên sao' }]
      : [];
  },
  async sendAiChatMessage(prompt) {
    networkCalls.push('ai');
    if (prompt.includes('无网络')) throw Error('offline');
    if (prompt.includes('暂不可用')) return { status: 'unavailable', message: 'Dịch vụ đang bảo trì' };
    return { status: 'ok', reply: 'BẢN_DỊCH: Chưa hạ cánh.\nPINYIN: Hái méi jiàngluò.' };
  },
});
const translator = require('../src/features/practice/translationEngine.ts');
const translate = translator.translateTextBilingual;
const onlineUser = { id: 44, isOffline: false };
const guest = { id: 0, isOffline: true };

const { writingCharacters, writingStrokes } = require('../src/features/practice/translationWriting.ts');
const { matchesGuidedStroke, measurePathLength, pointsToSvgPolyline } = require('../src/utils/handwritingEval.ts');

test('writing uses the Chinese side of the detected translation and preserves repeated characters', async () => {
  for (const [input, direction] of [['Xin chào', 'zh-vi'], ['你 好！', 'vi-zh']]) {
    const result = await translate(guest, input, direction);
    assert.deepEqual(writingCharacters(result.effectiveDirection, input, result.translatedText), ['你', '好']);
  }
  assert.deepEqual(writingCharacters('zh-vi', '谢谢！HSK 3', ''), ['谢', '谢']);
  assert.deepEqual(writingCharacters('vi-zh', 'Từ mới', ''), []);
  assert.deepEqual(writingCharacters('zh-vi', '𠀀', ''), ['𠀀']);
  assert.deepEqual(writingStrokes('𠀀'), []);
});

test('offline stroke guides cover every HSK vocabulary character and fit the writing pad', () => {
  for (const word of Object.values(data).flat()) {
    for (const char of writingCharacters('zh-vi', word.hanzi, '')) {
      assert.ok(writingStrokes(char).length, char);
    }
  }
  const traces = require('../src/data/writingTraces.json');
  for (const char of Object.keys(traces)) {
    if (char === '_notice') continue;
    for (const stroke of writingStrokes(char)) {
      assert.ok(stroke.every(({ x, y }) => x >= 0 && x <= 240 && y >= 0 && y <= 240), char);
      assert.ok(measurePathLength(stroke) > 0, char);
      assert.ok(matchesGuidedStroke(stroke, stroke).ok, char);
    }
  }
});

test('handwritten candidates and practice agree on common characters and stroke direction', () => {
  const { recognizeHandwrittenCandidates } = require('../src/features/dictionary/dictionaryEngine.ts');
  for (const [char, count] of Object.entries({ 中: 4, 你: 7, 好: 6, 学: 8, 习: 3 })) {
    const strokes = writingStrokes(char);
    assert.equal(strokes.length, count);
    const candidates = recognizeHandwrittenCandidates(strokes.map(pointsToSvgPolyline), 240);
    assert.ok(candidates.some(item => item.char === char), char);
    for (const stroke of strokes) {
      assert.equal(matchesGuidedStroke([...stroke].reverse(), stroke).ok, false, char);
    }
  }
});

test('all 60 listening lessons translate in both directions locally with matching pinyin', async () => {
  const lessons = require('../src/data/listeningDialogues.json');
  networkCalls.length = 0;
  for (const {id, turns} of lessons) {
    for (const [source, target, direction] of [['hanzi', 'vi', 'zh-vi'], ['vi', 'hanzi', 'vi-zh']]) {
      const result = await translate(onlineUser, turns.map(t => t[source]).join('\r\n'), 'zh-vi');
      assert.equal(result.effectiveDirection, direction, id);
      assert.equal(result.sourceKind, 'exact', id);
      assert.equal(result.translatedText, turns.map(t => t[target]).join('\n'), id);
      assert.equal(result.pinyin, turns.map(t => t.pinyin).join('\n'), id);
    }
  }
  assert.deepEqual(networkCalls, []);
});

test('translation handles decomposed accents, spacing, unaccented phrases and empty results', async () => {
  for (const input of ['Xin chào'.normalize('NFD'), '  XIN   CHAO! ']) {
    assert.equal((await translate(guest, input, 'zh-vi')).translatedText, '你好');
  }
  assert.equal((await translate(guest, '你 好！', 'vi-zh')).translatedText, 'Xin chào');
  assert.equal(translator.detectInputDirection('ở', 'zh-vi'), 'vi-zh');
  const missing = await translate(guest, 'zzzzzz', 'vi-zh');
  assert.ok(missing.message);
  assert.equal(missing.translatedText, '');
  assert.equal((await translate(guest, '你好', 'vi-zh', { autoDetect: false })).effectiveDirection, 'vi-zh');
});

test('offline translation distinguishes possession, yes/no questions and negation', async () => {
  for (const [input, expected] of [
    ['Bạn có uống cà phê không?', '你喝咖啡吗？'],
    ['Sách', '书'],
    ['Bạn có sách không?', '你有书吗？'],
    ['Bạn có thể giúp tôi không?', '你可以帮我吗？'],
    ['Tôi không biết', '我不知道'],
    ['Bạn có khỏe không?', '你好吗？'],
    ['Bạn đã ăn cơm chưa?', '你已经吃饭了吗？'],
  ]) {
    assert.equal((await translate(guest, input, 'vi-zh')).translatedText, expected, input);
  }
  assert.equal((await translate(guest, '你喜欢喝咖啡吗？', 'zh-vi')).translatedText, 'Bạn thích uống cà phê không?');
});

test('translation uses one dictionary call per online hit, AI for misses and segmentation on failure', async () => {
  networkCalls.length = 0;
  const sql = await translate(onlineUser, '星际探测器', 'zh-vi');
  assert.equal(sql.sourceKind, 'sql_vocab');
  assert.equal(sql.breakdown[0].id, 9999);
  assert.deepEqual(networkCalls, ['dictionary']);
  const ai = await translate(onlineUser, '还没降落。', 'zh-vi');
  assert.equal(ai.sourceKind, 'ai');
  assert.equal(ai.translatedText, 'Chưa hạ cánh.');
  const fallback = await translate(onlineUser, '你好，无网络！', 'zh-vi');
  assert.equal(fallback.sourceKind, 'segmented');
  assert.match(fallback.translatedText, /chào/i);
  assert.deepEqual(networkCalls, ['dictionary', 'ai', 'ai']);
});

test('translation never treats server errors as answers or dispatches stale inputs to AI', async () => {
  networkCalls.length = 0;
  const pending = translate(onlineUser, '未知新词', 'zh-vi', { isCurrent: () => false });
  assert.equal((await pending).translatedText, '');
  assert.deepEqual(networkCalls, ['dictionary']);
  const unavailable = await translate(onlineUser, '你好，暂不可用。', 'zh-vi');
  assert.equal(unavailable.sourceKind, 'segmented');
  assert.doesNotMatch(unavailable.translatedText, /bảo trì/);
});

test('translation history keeps starred entries beyond 30 recent translations, per account', async () => {
  const items = Array.from({length: 40}, (_, i) => ({id: 'tr-' + i, saved: i >= 38}));
  await translator.saveTranslationHistory(44, items);
  assert.deepEqual(await translator.loadTranslationHistory(44), [...items.slice(0, 30), ...items.slice(38)]);
  assert.deepEqual(await translator.loadTranslationHistory(45), []);
});

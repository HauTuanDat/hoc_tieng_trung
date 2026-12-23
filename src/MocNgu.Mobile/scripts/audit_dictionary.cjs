// Run from MocNgu.Mobile with node scripts/audit_dictionary.cjs.
// No network, account credentials, persistent storage or device required.
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = require.extensions['.tsx'] = (mod, file) => {
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    },
  });
  mod._compile(compiled.outputText, file);
};
function stub(name, exports) {
  require.cache[require.resolve(name)] = { loaded: true, exports };
}
const storage = new Map();
const local = {
  getItem: async key => storage.get(key) ?? null,
  setItem: async (key, value) => { storage.set(key, value); },
  removeItem: async key => { storage.delete(key); },
};
stub('@react-native-async-storage/async-storage', local);
let remote = async () => { throw Error('Offline'); };
let ai = async () => ({ status: 'unavailable', message: 'Dịch vụ đang bảo trì' });
stub('../src/services/storageAndClient.ts', {
  localKey: (id, key) => id + ':' + key,
  ensureAuthHydrated: async () => {}, currentAccountId: () => 44,
  getCachedToken: () => 'test-only', getOfflineLearnedSet: async () => new Set(),
  fetchJson: (...args) => remote(...args),
});
stub('../src/services/offlineSync.ts', {});
const study = require('../src/services/studyApi.ts');
stub('../src/services/api.ts', {
  searchVocabulary: study.searchVocabulary,
  sendAiChatMessage: (...args) => ai(...args),
});
const dict = require('../src/features/dictionary/dictionaryEngine.ts');
const { OFFLINE_VOCAB_BY_LEVEL: levels } = require('../src/data/offlineVocab.ts');
const { HANZI_DECOMP: decomp } = require('../src/data/hanziDecomposition.ts');
const { buildOptimizedHsk1Lesson } = require('../src/data/hsk1OptimizedRoadmap.ts');
const { getSpecialtyCatalog, buildSpecialtyLesson } = require('../src/features/courses/courseCatalog.ts');
const { writingStrokes } = require('../src/features/practice/translationWriting.ts');
const { getExpectedStrokeCount, pointsToSvgPolyline } = require('../src/utils/handwritingEval.ts');
const guest = { id: 0, isOffline: true };
const online = { id: 44, isOffline: false };
const search = (q, scope = 'all', user = guest) =>
  dict.searchUnifiedDictionary(user, q, { scope, limit: 42 });
const fresh = new Set();
const specialty = [101,102,103].flatMap(lv =>
  getSpecialtyCatalog(lv, fresh).flatMap(({ page }) =>
    buildSpecialtyLesson(lv, page, fresh).words.map(w => ({ ...w, levelNum: lv, page }))));
const hsk = Object.entries(levels).flatMap(([lv, list]) =>
  list.map(w => ({ ...w, levelNum: Number(lv) })));
function pageContains(item) {
  const { levelNum: lv, lessonPage: page, hanzi } = item;
  if (!page) return false;
  const rows = lv === 1 ? buildOptimizedHsk1Lesson(page, fresh).words :
    lv > 100 ? buildSpecialtyLesson(lv, page, fresh)?.words :
    levels[lv]?.slice((page - 1) * 15, page * 15);
  return rows?.some(w => w.hanzi === hanzi);
}

async function sweep() {
  const rows = [...hsk, ...specialty];
  const words = [...new Set(rows.map(w => dict.cleanHanziWord(w.hanzi)))];
  const chars = [...new Set(words.join('').match(/[\u4e00-\u9fff]/g))];
  const issues = {};
  const flag = (issue, value) => {
    const group = issues[issue] ??= { count: 0, examples: [] };
    group.count++;
    if (group.examples.length < 6) group.examples.push(value);
  };
  const featured = dict.getFeaturedDictionaryItems();
  for (const hit of featured) if (!pageContains(hit)) flag('badFeaturedPage', [hit.hanzi, hit.lessonPage]);
  for (const spec of dict.COMMON_RADICALS) {
    for (const bucket of ['all', '1-5', '6-8', '9+']) {
      const list = dict.searchByRadical(spec, bucket);
      if (!list.length) flag('emptyRadicalBucket', [spec.radical, bucket]);
      if (list.length === 40) flag('radicalAtCap', [spec.radical, bucket]);
      if (new Set(list.map(w => w.key)).size !== list.length) flag('duplicateRadicalKey', spec.radical);
      for (const item of list) {
        if (item.lessonPage && !pageContains(item)) flag('badRadicalPage', [spec.radical, bucket, item.hanzi, item.lessonPage]);
      }
    }
  }
  for (const ch of chars) {
    if (!decomp[ch]) flag('missingDecomposition', ch);
    const strokes = writingStrokes(ch);
    if (strokes.length !== getExpectedStrokeCount(ch)) flag('strokeCountDiff', ch);
    const candidates = dict.recognizeHandwrittenCandidates(strokes.map(pointsToSvgPolyline), 240);
    if (!candidates.some(c => c.char === ch)) flag('notIn14', ch);
    if (candidates[0]?.char !== ch) flag('notFirst', ch);
  }
  for (const word of words) {
    const hits = await search(word);
    const exact = hits.find(item => item.hanzi === word && item.sourceType !== 'hanzi_char');
    if (!exact) flag('missingFullEntry', [word, hits[0]?.hanzi, hits[0]?.sourceType]);
    if (hits[0]?.hanzi !== word) flag('notTopHanzi', word);
    if (new Set(hits.map(w => w.key)).size !== hits.length) flag('duplicateSearchKey', word);
    if (!exact) continue;
    if (!pageContains(exact)) flag('badSearchPage', [word, exact.levelNum, exact.lessonPage]);
    const detail = dict.buildDictionaryEntryDetail(exact);
    if (!exact.pinyin || !exact.meaning) flag('missingReadingOrMeaning', word);
    if (!detail.examples.length) flag('noExamples', word);
    if (!detail.compounds.length) flag('noRelated', word);
    if (detail.examples[0] && !detail.examples[0].zh.includes(word)) flag('firstExampleNoLiteralMatch', [word, detail.examples[0].zh]);
    if (detail.examples.some(ex => !ex.pinyin)) flag('exampleMissingPinyin', word);
  }
  for (const w of rows) {
    const hz = dict.cleanHanziWord(w.hanzi);
    const hits = await search(hz, w.levelNum >= 100 ? 'specialty' : w.levelNum);
    if (!hits.some(item => item.hanzi === hz)) flag('missingScoped', [w.levelNum, hz]);
    if (!hits.some(item => item.id === w.id)) flag('missingScopedId', [w.id, hz]);
    if (hits.some(item => w.levelNum >= 100 ? item.levelNum < 100 : item.levelNum !== w.levelNum)) flag('wrongScope', hz);
    if (!w.pinyin) continue;
    const py = await search(w.pinyin);
    if (!py.some(item => item.id === w.id)) flag('missingPinyinId', [w.id, hz, w.pinyin]);
    if (!py.some(item => item.hanzi === hz)) flag('missingPinyin', [hz, w.pinyin]);
  }
  return { hsk: hsk.length, specialty: specialty.length, unique: words.length,
    uniqueChars: chars.length, radicals: dict.COMMON_RADICALS.length, featured: featured.length, issues };
}
async function probes() {
  const { extractChineseWordBreakdown } = require('../src/features/practice/translationEngine.ts');
  const featured = dict.getFeaturedDictionaryItems();
  const featuredPages = [];
  for (const w of featured) {
    const hit = (await search(w.hanzi))[0];
    featuredPages.push([w.hanzi, w.lessonPage, hit?.lessonPage, pageContains(w)]);
  }
  const groups = new Map();
  for (const w of [...hsk, ...specialty]) {
    const hz = dict.cleanHanziWord(w.hanzi);
    if (!groups.has(hz)) groups.set(hz, []);
    groups.get(hz).push(w);
  }
  const multi = [...groups.values()].filter(g => g.length > 1);
  const wrongTotals = [];
  for (const [hanzi] of groups) {
    const chars = hanzi.match(/[\u4e00-\u9fff]/g) || [];
    if (chars.length === new Set(chars).size) continue;
    const item = (await search(hanzi))[0];
    const sum = dict.buildDictionaryEntryDetail(item).totalStrokes;
    const expected = chars.reduce((n, c) => n + writingStrokes(c).length, 0);
    if (sum !== expected) wrongTotals.push([hanzi, sum, expected]);
  }
  const linked = [];
  for (const radical of dict.COMMON_RADICALS) {
    for (const bucket of ['all', '1-5', '6-8', '9+']) {
      linked.push(...dict.searchByRadical(radical, bucket).filter(w => w.lessonPage));
    }
  }
  const badLinks = linked.filter(w => !pageContains(w));
  const uniqueHeads = list => new Set(list.map(w => w.hanzi)).size;
  const queries = {};
  for (const query of ['学习', '学习。', '你好', '你好！', '你 好', 'nǐ hǎo', 'ni hao', 'ni3 hao3',
    'xue xi', 'cam on', 'máy tính', 'shì', 'nv', '还', '重', '得', '早上好', '氵']) {
    queries[query] = (await search(query)).slice(0, 3).map(w => [w.hanzi, w.pinyin, w.levelNum]);
  }
  const [a, b] = featured;
  await Promise.all([a,b].map(w => dict.pushRecentDictionarySearch(44, w)));
  const parallelHistory = (await dict.loadRecentDictionarySearches(44)).map(w => w.hanzi);
  await dict.clearRecentDictionarySearches(44);
  for (const w of hsk.slice(0, 15)) await dict.pushRecentDictionarySearch(44, w);
  const historySize = (await dict.loadRecentDictionarySearches(44)).length;
  const otherHistory = (await dict.loadRecentDictionarySearches(43)).length;
  remote = async () => ({ items: [] });
  const emptyServer = (await search('你好', 'all', online)).map(w => w.hanzi);
  remote = async () => { throw Error('Offline'); };
  const failedServer = (await search('你好', 'all', online)).map(w => w.hanzi);
  const badAi = await dict.lookupOutOfVocabularyWithAi(online, '星际探测器');
  let calls = 0;
  ai = async () => {
    calls++;
    return { status: 'ok', reply: 'CHỮ_HÁN: 星际探测器\nPINYIN: xīngjì tàncèqì\nNGHĨA: tàu thăm dò liên sao' };
  };
  const retry = await dict.lookupOutOfVocabularyWithAi(online, '星际探测器');
  const otherAccount = await dict.lookupOutOfVocabularyWithAi({ ...online, id: 45 }, '星际探测器');
  const valid = await dict.lookupOutOfVocabularyWithAi(online, 'tàu thăm dò liên sao');
  const saved = ['早上好', '学习'].map(q => {
    const chip = extractChineseWordBreakdown(q).chips[0];
    const item = dict.vocabWordToDictionaryItem(chip, chip.levelNum);
    return [item.hanzi, item.id, item.lessonPage ?? null];
  });
  return {
    wrongTotals: { count: wrongTotals.length, examples: wrongTotals.slice(0, 8) },
    radicalLinks: { count: linked.length, incorrect: badLinks.length,
      distinct: uniqueHeads(linked), incorrectDistinct: uniqueHeads(badLinks) },
    featuredPages, queries, duplicateHeads: multi.length,
    differentMeanings: multi.filter(g => new Set(g.map(w => w.meaning)).size > 1).length,
    differentPinyin: multi.filter(g => new Set(g.map(w => w.pinyin.toLowerCase())).size > 1).length,
    missingOwnExamples: [...hsk,...specialty].filter(w => !w.example).length,
    saved, parallelHistory, historySize, otherHistory, emptyServer, failedServer,
    ai: { unavailable: badAi?.meaning, retry: retry?.meaning, otherAccount: otherAccount?.meaning,
      valid: valid?.meaning, successfulServiceCalls: calls },
  };
}

if (require.main === module) {
  // Run the modes in separate processes so the initial dictionary cache is cold.
  const task = process.argv.includes('--full') ? sweep : probes;
  task().then(report => console.log(JSON.stringify(report, null, 2))).catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
}

module.exports = {
  stub, dict, guest, online, pageContains, storage, search,
  setAi: fn => { ai = fn; }, setRemote: fn => { remote = fn; },
};

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { dict, search, online, pageContains, storage, setAi, setRemote } =
  require('../scripts/audit_dictionary.cjs');

test('dictionary ranks exact Pinyin before truncation and normalizes numbered tones, punctuation and spaces', async () => {
  for (const [q, hz] of [['xǐ', '洗'], ['ǎi','矮'], ['bǎ','把'], ['nv','女'], ['ni3hao3','你好'],
    ['你 好！','你好'], ['xue xi','学习'], ['cam on','谢谢'], ['máy tính','电脑']]) {
    const hits = await search(q);
    assert.ok(hits.some(w => w.hanzi === hz), q);
  }
  assert.equal((await search('shì'))[0].pinyin, 'shì');
  assert.equal((await search('xǐ'))[0].hanzi, '洗');
});

test('distinct readings retain independent keys, meanings and links within one level', async () => {
  for (const [q, level, readings] of [['还', 'all', ['hái','huán']], ['得', 3, ['dé','děi']], ['重',4,['chóng','zhòng']]]) {
    const hits = (await search(q, level)).filter(w => w.hanzi === q);
    assert.deepEqual(hits.map(w => w.pinyin).sort(), readings.sort());
    assert.equal(new Set(hits.map(w => w.key)).size, hits.length);
    for (const hit of hits) assert.ok(pageContains(hit));
  }
  assert.match((await search('还', 3))[0].examplePinyin, /huán/);
  assert.match((await search('好', 5))[0].examplePinyin, /hào/);
});

test('all featured words and radical results open a lesson containing the selected word', () => {
  const selections = dict.getFeaturedDictionaryItems();
  for (const hit of selections) assert.ok(pageContains(hit), hit.hanzi);
  for (const scope of [1, 2, 3, 4, 5, 6, 'specialty']) {
    const items = dict.getFeaturedDictionaryItems(new Set(), scope);
    assert.ok(items.length && items.every(w => scope === 'specialty' ? w.levelNum >= 100 : w.levelNum === scope));
  }
  for (const spec of dict.COMMON_RADICALS) {
    const hits = dict.searchByRadical(spec, 'all', true);
    assert.equal(new Set(hits.map(w => w.key)).size, hits.length);
    for (const hit of hits) if (hit.lessonPage) assert.ok(pageContains(hit), hit.hanzi);
  }
});

test('repeated characters count strokes per position and show one explanation per character', async () => {
  for (const [word, n] of [['谢谢',24],['爸爸',16],['妈妈',12]]) {
    const detail = dict.buildDictionaryEntryDetail((await search(word))[0]);
    assert.equal(detail.totalStrokes, n);
    assert.equal(detail.characters.length, 1);
  }
});

test('AI rejects service errors, malformed replies and cancelled requests and caches by account', async () => {
  storage.clear();
  const lookup = dict.lookupOutOfVocabularyWithAi;
  const query = '星际探测器';
  const valid = { status: 'ok', reply: 'CHỮ_HÁN: 星际探测器\nPINYIN: xīngjì tàncèqì\nNGHĨA: tàu thăm dò liên sao' };
  for (const result of [{ ...valid, status: 'unavailable' }, { status: 'ok', message: 'Bảo trì' },
    { status: 'ok', reply: 'CHỮ_HÁN: 星际探测器\nPINYIN: xīngjì tàncèqì' }]) {
    setAi(async () => result);
    assert.equal(await lookup(online, query), null);
  }
  let current = true;
  setAi(async () => { current = false; return valid; });
  assert.equal(await lookup(online, query, () => current), null);
  assert.equal(storage.size, 0);
  setAi(async () => valid);
  assert.equal((await lookup(online, query)).meaning, 'tàu thăm dò liên sao');
  setAi(async () => { throw Error('offline'); });
  assert.equal((await lookup(online, query)).meaning, 'tàu thăm dò liên sao');
  assert.equal(await lookup({ ...online, id: 45 }, query), null);
});

test('notebook normalizes Pinyin and restores missing or obsolete lesson metadata', async () => {
  const item = (await search('学习'))[0];
  for (const query of ['xuexi','xue xi','xué xí','xue2 xi2']) {
    assert.equal(dict.filterNotebook([item], query, 1).length, 1);
    assert.equal(dict.filterNotebook([item], query, 5).length, 0);
  }
  for (const lessonPage of [undefined,17]) {
    const repaired = dict.resolveDictionaryItem({...item,lessonPage});
    assert.equal(repaired.lessonPage,14);
    assert.ok(pageContains(repaired));
  }
});

test('concurrent history updates and clear operations follow user order across accounts', async () => {
  const [first, second] = dict.getFeaturedDictionaryItems();
  const add = item => dict.pushRecentDictionarySearch(1,item);
  const history = () => dict.loadRecentDictionarySearches(1);
  await Promise.all([add(first),add(second),add(first)]);
  assert.deepEqual((await history()).map(w => w.id), [first.id,second.id]);
  assert.deepEqual(await dict.loadRecentDictionarySearches(2), []);
  await Promise.all([add(first),dict.clearRecentDictionarySearches(1),add(second)]);
  assert.deepEqual((await history()).map(w => w.id), [second.id]);
});

test('empty, partial and failed server lookups still return the exact offline hit', async () => {
  for (const remote of [async () => ({items:[]}), async () => ({items:[(await search('你'))[0]]}),
    async () => { throw Error('network'); }]) {
    setRemote(remote);
    const hits = await search('你好','all',online);
    assert.equal(hits[0].hanzi,'你好');
    assert.equal(new Set(hits.map(w => w.key)).size, hits.length);
  }
});

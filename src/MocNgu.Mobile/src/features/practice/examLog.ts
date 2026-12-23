import AsyncStorage from '@react-native-async-storage/async-storage';
import { complete, fixedFormNumber, isExpired, isRetiredMock, type Attempt, type Question } from './examEngine';
import { scenes } from './examScenes';

export interface ExamLog {
  goal?: { level: number; percent: number; date: string };
  drafts: Attempt[];
  history: (Attempt | string)[];
}
export const emptyLog: ExamLog = { drafts: [], history: [] };

// Quick papers and their retries share paper IDs with independent skill drills.
function isArchived(a: Attempt) {
  if (a.mock) return isRetiredMock(a);
  return !a.practiceLabel;
}

export function currentExamLog(log: ExamLog): ExamLog {
  return {
    ...log,
    drafts: log.drafts.filter(a => !isArchived(a)),
    history: log.history.filter(a => typeof a === 'string' || !isArchived(a)),
  };
}

function validQuestion(q: Question) {
  return q && ['Từ vựng', 'Nghe', 'Đọc', 'Viết'].includes(q.skill) &&
    typeof q.text === 'string' && typeof q.prompt === 'string' && typeof q.note === 'string' &&
    Array.isArray(q.choices) && (q.character ? q.choices.length === 1 && q.correct === 0 : q.choices.length >= 2) && q.choices.every(c => typeof c === 'string') &&
    Number.isInteger(q.correct) && !!q.choices[q.correct] &&
    (!q.story || (Array.isArray(q.story) && q.story.every(id => Object.prototype.hasOwnProperty.call(scenes, id)))) &&
    (!q.picture || Object.prototype.hasOwnProperty.call(scenes, q.picture)) &&
    (!q.pictures || (Array.isArray(q.pictures) && q.pictures.length === q.choices.length &&
      q.pictures.every(id => Object.prototype.hasOwnProperty.call(scenes, id))));
}

function valid(a: Attempt) {
  return a && Number.isInteger(a.level) && a.level >= 1 && a.level <= 6 &&
    Number.isInteger(a.paper) && a.paper >= 0 && a.paper <= (a.mock ? fixedFormNumber : 2) &&
    Number.isFinite(a.started) && Number.isInteger(a.index) &&
    Array.isArray(a.questions) && a.index >= 0 && a.index < a.questions.length &&
    a.questions.every(validQuestion) && Array.isArray(a.answers) &&
    a.answers.length === a.questions.length &&
    a.answers.every((v, i) => Number.isInteger(v) && v >= -1 && (a.questions[i].character ? v < 2 && (v < 0 || typeof a.written?.[i] === 'string') : v < a.questions[i].choices.length)) &&
    (!a.marked || Array.isArray(a.marked)) && (!a.plays || Array.isArray(a.plays)) &&
    (!a.deadlines || Number.isFinite(a.deadlines.final));
}

// Keep the original v1 key. Legacy history contains text only, and the old
// single draft did not have flags, playback counts or a time limit.
export function parseExamLog(raw: string | null): ExamLog {
  if (!raw) return emptyLog;
  const saved = JSON.parse(raw);
  const drafts: Attempt[] = saved.drafts ?? (saved.draft ? [saved.draft] : []);
  if (!Array.isArray(saved.history) || !Array.isArray(drafts)) throw new Error('Dữ liệu đề không hợp lệ.');
  return {
    ...(saved.goal && Number.isInteger(saved.goal.level) && saved.goal.level >= 1 && saved.goal.level <= 6 &&
      Number.isInteger(saved.goal.percent) && saved.goal.percent >= 1 && saved.goal.percent <= 100 &&
      typeof saved.goal.date === 'string' ? { goal: saved.goal } : {}),
    drafts: drafts.filter(a => valid(a) && a.elapsed === undefined),
    history: saved.history.filter((item: Attempt | string) =>
      typeof item === 'string' || (valid(item) && Number.isFinite(item.elapsed))),
  };
}

export function hasLegacyPictures(a: Pick<Attempt, 'questions'> & Partial<Pick<Attempt, 'paper'>>) {
  return a.paper !== fixedFormNumber && a.questions.some(q => q.skill === 'Nghe' && q.pictures && q.pictures.length > 3);
}

export function slot(a: Pick<Attempt, 'mock' | 'level' | 'paper' | 'retry' | 'retryOf'> & Partial<Pick<Attempt,'questions'>>) {
  const id = [a.level, a.mock ? 'mock' + a.paper : a.paper, a.retry ? 'retry-' + (a.retryOf ?? 0) : 'main'].join('/');
  // A saved D/E answer cannot be graded against the new A/B/C choices.
  return a.questions && hasLegacyPictures({questions: a.questions, paper: a.paper}) ? id + '/legacy-pictures' : id;
}

export function withAttempt(log: ExamLog, a: Attempt): ExamLog {
  const others = log.drafts.filter(draft => slot(draft) !== slot(a));
  if (a.elapsed === undefined) return { ...log, drafts: [a, ...others] };
  const history = log.history.filter(h => typeof h === 'string' || slot(h) !== slot(a) || h.started !== a.started);
  return { ...log, drafts: others, history: [a, ...history].slice(0, 100) };
}

// Persist in action order. A late write from the previous question must never
// resurrect an already submitted draft, including after unmount and remount.
let writes = Promise.resolve();
type IndexEntry = { ref: string } | string;
type Index = { version: 2; drafts: IndexEntry[]; history: IndexEntry[]; goal?: ExamLog['goal'] };
const indices = new Map<string, string>();
const stored = new WeakMap<Attempt, string>();
function references(index: Index) {
  return [...index.drafts, ...index.history].flatMap(x => typeof x === 'string' ? [] : [x.ref]);
}

// A small index points to independent snapshots. Publish it only after all
// referenced rows exist, so a failed write leaves the last saved attempt readable.
async function commit(key: string, log: ExamLog) {
  const prior = indices.get(key);
  const previous: Index | undefined = prior ? JSON.parse(prior) : undefined;
  const live = new Set(previous ? references(previous) : []);
  const entry = async (a: Attempt | string): Promise<IndexEntry> => {
    if (typeof a === 'string') return a;
    const existing = stored.get(a);
    if (existing && live.has(existing)) return { ref: existing };
    const ref = key + '/' + slot(a) + '/' + a.started + '/' + (a.elapsed === undefined ? 'draft' : 'done');
    if (!live.has(ref) || a.elapsed === undefined) await AsyncStorage.setItem(ref, JSON.stringify(a));
    stored.set(a, ref);
    return { ref };
  };
  const index: Index = { version: 2, goal: log.goal, drafts: await Promise.all(log.drafts.map(entry)),
    history: await Promise.all(log.history.map(entry)) };
  const raw = JSON.stringify(index);
  if (prior !== raw) {
    await AsyncStorage.setItem(key, raw);
    indices.set(key, raw);
    const keep = new Set(references(index));
    for (const ref of live) if (!keep.has(ref)) await AsyncStorage.removeItem(ref).catch(() => {});
  }
}
export function saveExamLog(key: string, log: ExamLog) {
  const next = writes.then(() => commit(key, log));
  writes = next.catch(() => {});
  return next;
}
export async function readExamLog(key: string) {
  await writes;
  const raw = await AsyncStorage.getItem(key);
  const index = raw ? JSON.parse(raw) : null;
  if (index?.version !== 2) return parseExamLog(raw);
  async function read(entry: IndexEntry) {
    if (typeof entry === 'string') return entry;
    if (!entry.ref.startsWith(key + '/')) throw new Error('Sai tài khoản.');
    const value = await AsyncStorage.getItem(entry.ref);
    const item = value && JSON.parse(value);
    if (!valid(item)) throw new Error('Bản lưu chưa đầy đủ.');
    stored.set(item, entry.ref);
    return item as Attempt;
  }
  const drafts = await Promise.all(index.drafts.map(read)) as Attempt[];
  const history = await Promise.all(index.history.map(read));
  indices.set(key, raw!);
  return { drafts, history, ...(index.goal ? { goal: index.goal } : {}) } as ExamLog;
}

// A device may sleep through several deadlines. Finalize each paper using its
// own cutoff and keep the most recent submission at the front of the log.
export function settleExpired(log: ExamLog, now: number) {
  const completed = log.drafts.filter(a => !isArchived(a) && isExpired(a, now)).map(a => complete(a, now))
    .sort((a, b) => a.submitted! - b.submitted!);
  return { log: completed.reduce(withAttempt, log), completed };
}

import { OFFLINE_VOCAB_BY_LEVEL } from '../../data/offlineVocab';
import { fullPapers, currentPapers } from './mockPapers';
import type { Scene } from './examScenes';
import type { VocabWord } from '../../types';
import { getListeningDialoguesForLevel } from './listeningDialoguesData';
import examBank from './examBank.json';
import fixedExamForms from './fixedExamForms.json';
import { listeningPictures } from './listeningPictures';

export const fixedFormNumber = 12;
export const fixedExamVersion = 'e15a8e9896ab268b';
export const formNumbers = [...examBank[1].map((_, i) => i + 2), fixedFormNumber];
export function paperLabel(level: number, paper: number) {
  return paper === fixedFormNumber ? `MN${level}-11` : 'Đề ' + String(paper - 1).padStart(2, '0');
}
export function formName(paper: number, level?: number) {
  if (paper === fixedFormNumber && !level) return '3.0 · Đề 11';
  return paper >= 2 ? '3.0 · ' + paperLabel(level ?? 0, paper) : paper === 1 ? '3.0 · Mẫu bổ sung' : '2.0';
}
export function isRetiredMock({ mock, paper }: Pick<Attempt, 'mock' | 'paper'>) {
  return !!mock && paper === 0;
}
export const reviewMinutes = (level: number) => level >= 3 ? 5 : 3;
export const playLimit = (level: number) => level >= 4 ? 1 : 2;
export interface Question {
  skill: 'Từ vựng' | 'Nghe' | 'Đọc' | 'Viết';
  character?: boolean;
  manual?: boolean;
  minimum?: number;
  group?: string;
  story?: Scene[];
  prompt: string;
  text: string;
  choices: string[];
  correct: number;
  note: string;
  word?: VocabWord;
  part?: number;
  picture?: Scene;
  pictures?: Scene[];
  pinyin?: string;
}

export interface Attempt {
  level: number;
  paper: number;
  questions: Question[];
  answers: number[];
  index: number;
  started: number;
  elapsed?: number;
  retry?: boolean;
  retryOf?: number;
  mock?: boolean;
  simulation?: boolean;
  syncedTimed?: boolean;
  interruptions?: number;
  changes?: number;
  spent?: Record<number, number>;
  practiceLabel?: string;
  marked?: number[];
  plays?: number[];
  written?: Record<number, string>;
  deadlines?: { audio?: number; check?: number; write?: number; final: number };
  submitted?: number;
  expired?: boolean;
}

// A gloss can contain several senses separated by commas or semicolons.
// Do not offer the same sense under two different letters.
function senses(text: string) {
  return text.toLowerCase().replace(/\([^)]*\)/g, '').split(/[,;\/]/)
    .map(part => part.trim()).filter(Boolean);
}

export function createAttempt(level: number, paper: number, timed = false, now = Date.now()): Attempt {
  const pool = OFFLINE_VOCAB_BY_LEVEL[level];
  const passages = getListeningDialoguesForLevel(level);
  const questions: Question[] = [];
  const used = new Set<string>();
  const positions = [2, 0, 3, 1, 0, 2, 1, 3, 2, 1, 0, 3];
  for (let i = 0; i < pool.length && questions.length < 8; i++) {
    const index = ((paper * 8 + i) * 37) % pool.length;
    const w = pool[index];
    if (used.has(w.hanzi)) continue;
    used.add(w.hanzi);
    const choices: string[] = [];
    const seen = new Set(senses(w.meaning));
    for (let j = 1; choices.length < 3 && j < pool.length; j++) {
      const alt = pool[(index + 53 * j) % pool.length];
      const parts = senses(alt.meaning);
      if (alt.hanzi !== w.hanzi && parts.length && !parts.some(sense => seen.has(sense))) {
        for (const sense of parts) seen.add(sense);
        choices.push(alt.meaning);
      }
    }
    if (choices.length !== 3) continue;
    const correct = positions[(level + paper * 4 + i) % positions.length];
    choices.splice(correct, 0, w.meaning);
    questions.push({
      skill: 'Từ vựng', prompt: 'Từ này có nghĩa là gì?', text: w.hanzi,
      choices, correct, word: { ...w, learned: false },
      note: [w.pinyin, w.example, w.translation].filter(Boolean).join(' · '),
    });
  }

  for (const skill of ['Nghe', 'Đọc'] as const) {
    const passage = passages[(paper + (skill === 'Nghe' ? 0 : 1)) % passages.length];
    const text = passage.turns.map(turn => turn.hanzi).join('\n');
    for (const q of passage.questions.slice(0, 2)) {
      questions.push({ skill, prompt: q.prompt, text, choices: q.options,
        correct: q.correctIndex, note: q.explanation });
    }
  }
  return { level, paper, questions, answers: questions.map(() => -1), index: 0, started: now,
    deadlines: timed ? { final: now + 10 * 60_000 } : undefined };
}

export function mistakes(attempt: Attempt) {
  return attempt.questions.filter((q, i) => !q.manual && attempt.answers[i] !== q.correct);
}

export function scoreBySkill(attempt: Attempt) {
  return (['Từ vựng', 'Nghe', 'Đọc', 'Viết'] as const).map(skill => {
    const total = attempt.questions.filter(q => !q.manual && q.skill === skill).length;
    const right = attempt.questions.filter((q, i) => !q.manual && q.skill === skill && q.correct === attempt.answers[i]).length;
    return { skill, total, right };
  }).filter(row => row.total > 0);
}

export function retryAttempt(saved: Attempt, now = Date.now()): Attempt {
  const missed = mistakes(saved);
  return { level: saved.level, paper: saved.paper, mock: saved.mock, practiceLabel: saved.practiceLabel,
    retry: true, retryOf: saved.started, questions: missed,
    answers: missed.map(() => -1), started: now, index: 0 };
}

// Time for filling in personal information is excluded. The three minute
// interval is for checking listening answers, with playback locked.
type Schedule = { listen: number; read: number; write?: number };
export const timing: Record<number, Schedule | undefined> = {
  1: { listen: 15, read: 17 },
  2: { listen: 25, read: 22 },
};

export const currentTiming: Record<number, Schedule | undefined> = {
  1: { listen: 12, read: 20 },
  2: { listen: 17, read: 25, write: 10 },
  3: { listen: 23, read: 30, write: 20 },
  4: { listen: 20, read: 30, write: 25 },
  5: { listen: 25, read: 35, write: 40 },
  6: { listen: 30, read: 40, write: 45 },
};

export function scheduleFor(level: number, paper: number) {
  return paper > 0 ? currentTiming[level] : timing[level];
}

// Compare the stimulus, independent of the answers, layout, and punctuation.
export function questionKey(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
}

// Both bundled formats group matching exercises into sets of five.
// Keep picture banks, answer keys and written prompts attached to their items.
export function shuffleMock(bank: readonly Question[], random = Math.random) {
  const seen = new Set<string>();
  for (const q of bank) {
    const key = questionKey(q.text);
    if (!key || seen.has(key)) throw new Error('Câu hỏi trống hoặc trùng nội dung: ' + q.text);
    seen.add(key);
  }
  const result = bank.slice();
  for (let start = 0; start < result.length;) {
    if (result[start].group) { start++; continue; }
    let end = start + 1;
    while (end < result.length && end - start < 5 && !result[end].group && result[end].skill === result[start].skill &&
      result[end].part === result[start].part) end++;
    for (let i = end - 1; i > start; i--) {
      const j = start + Math.floor(random() * (i - start + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    start = end;
  }
  return result;
}

// Slots 0/1 are legacy papers. The fixed form also keeps the published option order.
const forms = examBank as unknown as Record<number, Question[][]>;
const fixedForms = fixedExamForms as unknown as Record<number, Question[]>;
export function mockQuestions(level: number, paper: number, started: number) {
  if (paper === fixedFormNumber) return fixedForms[level];
  const bank = paper >= 2 ? forms[level]?.[paper - 2] :
    (paper === 1 ? currentPapers : paper === 0 ? fullPapers : {})[level];
  return bank && listeningPictures(bank, started + level * 100 + paper);
}

export function createMock(level: number, timed: boolean, now = Date.now(), paper = 0): Attempt {
  const bank = mockQuestions(level, paper, now);
  const minutes = scheduleFor(level, paper);
  if (!bank || !minutes) throw new Error('Cấp này chưa có đề mô phỏng.');
  const questions = paper === fixedFormNumber ? bank.slice() : shuffleMock(bank);
  const audio = now + minutes.listen * 60_000;
  const check = audio + reviewMinutes(level) * 60_000;
  const readEnd = check + minutes.read * 60_000;
  return {
    level, mock: true, paper, questions, index: 0, started: now,
    answers: questions.map(() => -1),
    deadlines: timed ? { audio, check, ...(minutes.write ? { write: readEnd } : {}),
      final: readEnd + (minutes.write ?? 0) * 60_000 } : undefined,
  };
}

export function phaseAt(a: Attempt, now: number) {
  const d = a.deadlines;
  const end = a.questions.length - 1;
  const split = a.questions.findIndex(q => q.skill === 'Đọc');
  if (d?.audio !== undefined && d.check !== undefined && a.mock && split > 0) {
    if (now < d.audio) return { name: 'Nghe', until: d.audio, from: 0, to: split - 1 };
    if (now < d.check) return { name: 'Soát bài nghe', until: d.check, from: 0, to: split - 1 };
    if (d.write !== undefined) {
      const firstWrite = a.questions.findIndex(q => q.skill === 'Viết');
      if (now >= d.write) return { name: 'Viết', until: d.final, from: firstWrite, to: end };
      return { name: 'Đọc', until: d.write, from: split, to: firstWrite - 1 };
    }
    return { name: 'Đọc', until: d.final, from: split, to: end };
  }
  return { name: a.retry ? 'Ôn lại' : 'Làm bài', until: d?.final, from: 0, to: end };
}

export function isExpired(a: Attempt, now: number) {
  return !!a.deadlines && now >= a.deadlines.final;
}

export function currentIndex(a: Attempt, now: number) {
  const range = phaseAt(a, now);
  return Math.min(range.to, Math.max(range.from, a.index));
}

export function moveToReading(a: Attempt, now: number): Attempt {
  const minutes = scheduleFor(a.level, a.paper);
  if (!minutes || !a.mock || !a.deadlines?.check || now >= a.deadlines.check) return a;
  const readEnd = now + minutes.read * 60_000;
  return { ...a, index: a.questions.findIndex(q => q.skill === 'Đọc'),
    deadlines: { audio: Math.min(a.deadlines.audio ?? now, now), check: now,
      write: minutes.write ? readEnd : undefined, final: readEnd + (minutes.write ?? 0) * 60_000 } };
}

export function advanceSection(a: Attempt, now: number): Attempt {
  if (a.elapsed !== undefined || isExpired(a, now)) return a;
  const phase = phaseAt(a, now);
  if (phase.to === a.questions.length - 1) return complete(a, now);
  if (phase.name !== 'Đọc') return moveToReading(a, now);
  const minutes = scheduleFor(a.level, a.paper)?.write;
  if (!minutes || !a.deadlines) return a;
  return { ...a, index: phase.to + 1, deadlines: { ...a.deadlines, write: now, final: now + minutes * 60_000 } };
}

// Preserve the user's actual input for review. A typed response is encoded
// as blank (-1), exact match (0), or other (1) for the common scoring path.
export function writeAt(a: Attempt, index: number, text: string, now: number): Attempt {
  const range = phaseAt(a, now);
  const q = a.questions[index];
  if (!q?.character || a.elapsed !== undefined || isExpired(a, now) || index < range.from || index > range.to) return a;
  const value = text.slice(0, q.manual ? 3000 : 24);
  const answer = !value.trim() ? -1 : q.manual || value.trim() === q.choices[0] ? 0 : 1;
  return { ...a, index, written: { ...a.written, [index]: value },
    answers: a.answers.map((v, i) => i === index ? answer : v) };
}

export function answerAt(a: Attempt, index: number, answer: number, now: number): Attempt {
  const range = phaseAt(a, now);
  if (a.elapsed !== undefined || isExpired(a, now) || !Number.isInteger(index) || index < range.from || index > range.to ||
      a.questions[index].character || !Number.isInteger(answer) || answer < -1 || answer >= a.questions[index].choices.length) return a;
  const changed = a.answers[index] >= 0 && answer >= 0 && answer !== a.answers[index];
  return { ...a, index, changes: (a.changes ?? 0) + Number(changed), answers: a.answers.map((v, i) => i === index ? answer : v) };
}

export function toggleMark(a: Attempt, index: number): Attempt {
  const marked = a.marked ?? [];
  return { ...a, marked: marked.includes(index) ? marked.filter(i => i !== index) : [...marked, index] };
}

// Count shared audio only in timed mode. Do not change the active clip
// when its onStart handler records a play for the current question.
export function listeningText(a: Attempt, index: number) {
  const q = a.questions[index];
  // Picture matching shares the choices, but each dialogue is independent.
  if (!q.group || q.pictures || !a.deadlines || !a.plays) return q.text;
  const heard = a.questions.some((other, i) => i !== index && other.group === q.group && a.plays![i] > 0);
  return heard ? q.text.slice(q.text.lastIndexOf('\n') + 1) : q.text;
}

export function listenOnce(a: Attempt, index: number, now: number): Attempt {
  if (!a.mock || !a.deadlines || a.elapsed !== undefined) return a;
  if (phaseAt(a, now).name !== 'Nghe' || a.questions[index]?.skill !== 'Nghe') return a;
  const plays = a.plays?.slice() ?? a.questions.map(() => 0);
  if (plays[index] >= playLimit(a.level)) return a;
  plays[index]++;
  return { ...a, plays };
}

export function complete(a: Attempt, now: number): Attempt {
  if (a.elapsed !== undefined) return a;
  const expired = isExpired(a, now);
  const submitted = expired ? a.deadlines!.final : now;
  return { ...a, submitted, expired, elapsed: Math.max(0, Math.floor((submitted - a.started) / 1000)) };
}

export function summaryOf(a: Attempt) {
  const bySkill = scoreBySkill(a);
  const right = bySkill.reduce((sum, row) => sum + row.right, 0);
  const manual = a.questions.filter(q => q.manual).length;
  const skipped = a.answers.filter((x, i) => x === -1 && !a.questions[i].manual).length;
  const estimate = a.mock && !a.retry && !manual
    ? Math.round(bySkill.reduce((sum, row) => sum + 100 * row.right / row.total, 0))
    : undefined;
  return { bySkill, right, skipped, manual, wrong: a.answers.length - manual - skipped - right, estimate };
}

export function accuracy(a: Attempt) {
  const { right, manual } = summaryOf(a);
  return Math.round(right * 100 / Math.max(1, a.questions.length - manual));
}

export function mistakeBook(history: (Attempt | string)[], level: number) {
  const seen = new Set<string>();
  const missed: Question[] = [];
  for (const h of history) {
    if (typeof h === 'string' || h.level !== level) continue;
    h.questions.forEach((q, i) => {
      const key = questionKey(q.text + q.prompt);
      if (q.manual || seen.has(key)) return;
      seen.add(key);
      if (h.answers[i] !== q.correct) missed.push(q);
    });
  }
  return missed;
}

export function drill(level: number, questions: Question[], label: string, now: number): Attempt {
  // The mistake book can contain different prompts for one photo across papers.
  // Keep the other prompts in the book for a later practice session.
  const used = new Set<Scene>();
  const round = questions.filter(q => {
    if (q.skill !== 'Nghe') return true;
    const target = q.pictures?.[q.correct] ?? q.picture;
    if (!target) return true;
    if (used.has(target)) return false;
    used.add(target);
    return true;
  }).slice(0, 12);
  return { level, paper: 0, index: 0, questions: listeningPictures(round, now), started: now, retry: true, retryOf: now,
    practiceLabel: label, answers: round.map(() => -1) };
}

export function remainingSeconds(deadline: number, now: number) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function durationText(secs: number) {
  const n = Math.max(0, Math.floor(secs));
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
}

export function paperTitle(a: Attempt) {
  if (a.practiceLabel) return 'HSK ' + a.level + ' · ' + a.practiceLabel;
  const title = a.mock ? 'HSK ' + formName(a.paper, a.level) : 'Đề nhanh ' + (a.paper + 1);
  return 'HSK ' + a.level + ' · ' + (a.retry ? 'Ôn lại · ' : '') + title;
}

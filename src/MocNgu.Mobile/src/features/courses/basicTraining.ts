import { BASIC_LESSONS, type BasicChineseLine, type BasicLesson } from '../../data/basicCourse';
import sentenceTopics from '../../data/sentencePractice.json';
import { buildScrambledTiles } from '../practice/practiceHelpers';

export const recallKinds = ['meaning', 'hanzi', 'listen', 'pinyin'] as const;
export type RecallKind = typeof recallKinds[number];
export type QuizKind = RecallKind | 'sentence' | 'sentence-listen' | 'order' | 'check';
export type StudyStep =
  | { kind: 'intro' | 'summary'; id: string }
  | { kind: 'learn'; id: string; word: number; group: number }
  | { kind: RecallKind; id: string; word: number; retry?: boolean }
  | { kind: 'sentence' | 'sentence-listen' | 'order' | 'check'; id: string; item: number };
export type QuizStep = Extract<StudyStep, { kind: QuizKind }>;
export const feedbackMs = { correct: 2000, wrong: 3000 };
export const reviewIntervals = [10 * 60_000, 86_400_000, 3 * 86_400_000, 7 * 86_400_000, 14 * 86_400_000, 30 * 86_400_000];

export type MemoryEntry = {
  seen: number; right: number; wrong: number; streak: number; responseMs: number;
  last: number; due: number; level: number; recall: Partial<Record<RecallKind, number>>;
  missed: Partial<Record<RecallKind, number>>;
};
export type CourseMemory = Record<string, MemoryEntry>;
export type TrainingRun = {
  seed: number; index: number; touched: number; steps: StudyStep[]; seen: number[];
  right: number; wrong: number; timeMs: number; stepMs: number; missed: number[]; retried: number[]; picked: number[];
  feedback?: { choice: number; correct: boolean; remaining: number };
};
export type ChoiceQuestion = {
  kind: QuizKind; prompt: string; display?: string; audio?: string; hint?: BasicChineseLine;
  choices: string[]; answer: number; explanation?: string; choiceHanzi?: boolean;
  listenOnly?: boolean;
  order?: { tiles: string[]; target: string[]; alternatives: string[] };
};
export const orderingSentences = sentenceTopics.filter(topic => topic.level === 1).flatMap(topic => topic.items);

export function wordKey(line: BasicChineseLine) {
  return line[0].normalize('NFC') + '|' + line[1].normalize('NFC').toLowerCase().replace(/\s+/g, '');
}

export function memoryStatus(entry?: MemoryEntry, now = Date.now()) {
  if (!entry) return 'Chưa học';
  if (entry.due > 0 && (entry.due <= now || entry.wrong > 0 && entry.streak === 0)) return 'Cần ôn tập';
  if (entry.level >= 3 && entry.streak >= 3 && Object.keys(entry.recall).length >= 2) return 'Đã thành thạo';
  if (entry.right || entry.wrong) return 'Đang ghi nhớ';
  return 'Đã tiếp xúc';
}

function emptyMemory(): MemoryEntry {
  return { seen: 0, right: 0, wrong: 0, streak: 0, responseMs: 0, last: 0, due: 0, level: 0, recall: {}, missed: {} };
}

export function exposeWord(memory: CourseMemory, line: BasicChineseLine) {
  const key = wordKey(line);
  const old = memory[key] ?? emptyMemory();
  return { ...memory, [key]: { ...old, seen: old.seen + 1 } };
}

export function recordRecall(memory: CourseMemory, line: BasicChineseLine, kind: RecallKind, correct: boolean, elapsed: number, now: number) {
  const key = wordKey(line);
  const old = memory[key] ?? emptyMemory();
  const next = { ...old, seen: old.seen + 1, responseMs: old.responseMs + elapsed, last: now };
  if (correct) {
    next.right++;
    next.streak++;
    next.recall = { ...old.recall, [kind]: (old.recall[kind] ?? 0) + 1 };
    if (old.due && now >= old.due) next.level = Math.min(old.level + 1, reviewIntervals.length - 1);
    if (!old.due || now >= old.due) next.due = now + reviewIntervals[next.level];
  } else {
    next.wrong++;
    next.streak = 0;
    next.missed = { ...old.missed, [kind]: (old.missed[kind] ?? 0) + 1 };
    next.level = 0;
    next.due = now + reviewIntervals[0];
  }
  return { ...memory, [key]: next };
}

function randomize<T>(items: readonly T[], seed: number): T[] {
  const result = [...items];
  let state = seed | 0;
  for (let i = result.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    const j = (state >>> 0) % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function groupsOfWords(length: number) {
  const groups = Math.max(1, Math.ceil(length / 8));
  return Array.from({ length: groups }, (_, group) => {
    const start = Math.floor(group * length / groups);
    const end = Math.floor((group + 1) * length / groups);
    return Array.from({ length: end - start }, (_, offset) => start + offset);
  });
}

export function startTraining(lesson: BasicLesson, now: number, memory: CourseMemory, only?: number[]): TrainingRun {
  const seed = now % 2147483647;
  const steps: StudyStep[] = [{ kind: 'intro', id: 'intro' }];
  if (only) {
    for (const [index, word] of randomize(only.slice(0, 8), seed).entries()) {
      const entry = memory[wordKey(lesson.vocabulary[word])];
      const priority = [...recallKinds].sort((a, b) => (entry?.missed[b] ?? 0) - (entry?.missed[a] ?? 0));
      const kind = entry?.missed[priority[0]] ? priority[0] : recallKinds[(index + (entry?.right ?? 0)) % recallKinds.length];
      steps.push({ kind, id: 'review-' + word, word, retry: true });
    }
  } else {
    groupsOfWords(lesson.vocabulary.length).forEach((words, group) => {
      words.forEach(word => steps.push({ kind: 'learn', id: 'learn-' + word, word, group }));
      for (let pass = 0; pass < 2; pass++) {
        const order = randomize(words, seed + group * 17 + pass);
        const last = steps.at(-1);
        if (last && 'word' in last && order.length > 1 && last.word === order[0]) order.push(order.shift()!);
        for (const word of order) {
          const kind = pass === 0 ? (word % 2 ? 'hanzi' : 'meaning') : (word % 2 ? 'pinyin' : 'listen');
          steps.push({ kind, id: kind + '-' + word, word });
        }
      }
      if (lesson.dialogue.lines[group]) steps.push({ kind: 'sentence', id: 'sentence-' + group, item: group });
    });
    const listenItem = lesson.dialogue.lines.findIndex((line, index) => index > 0 && line[2] !== lesson.dialogue.lines[0]?.[2]);
    if (listenItem >= 0) steps.push({ kind: 'sentence-listen', id: 'sentence-listen', item: listenItem });
    const words = new Set(lesson.vocabulary.map(line => line[0]));
    const order = orderingSentences.map((sentence, item) => ({
      item, score: [...new Set(sentence.tiles.filter(tile => words.has(tile)))].reduce((sum, tile) => sum + Math.min(2, tile.length), 0),
    })).sort((a, b) => b.score - a.score)[0];
    if (order?.score >= 2) steps.push({ kind: 'order', id: 'order', item: order.item });
    lesson.questions.forEach((_, item) => steps.push({ kind: 'check', id: 'check-' + item, item }));
  }
  steps.push({ kind: 'summary', id: 'summary' });
  return { seed, steps, index: 0, touched: now, seen: [], right: 0, wrong: 0, timeMs: 0, stepMs: 0, missed: [], retried: [], picked: [] };
}

function labelKey(label: string) {
  return label.normalize('NFC').toLowerCase().trim();
}

function optionsFor(correct: string, others: readonly string[], seed: number) {
  const distinct = new Map([[labelKey(correct), correct]]);
  for (const option of others) if (option) {
    const key = labelKey(option);
    if (!distinct.has(key)) distinct.set(key, option);
  }
  const choices = randomize([correct, ...randomize([...distinct.values()].slice(1), seed + 7).slice(0, 3)], seed + 19);
  return { choices, answer: choices.indexOf(correct) };
}

function toneAlternatives(pinyin: string) {
  const marks = ['\u0304', '\u0301', '\u030C', '\u0300'];
  const decomposed = pinyin.normalize('NFD');
  const existing = decomposed.search(/[\u0304\u0301\u030C\u0300]/);
  if (existing !== -1) return marks
    .filter(mark => mark !== decomposed[existing])
    .map(mark => (decomposed.slice(0, existing) + mark + decomposed.slice(existing + 1)).normalize('NFC'));
  return [];
}

export function questionFor(lesson: BasicLesson, step: QuizStep, seed: number): ChoiceQuestion {
  const salt = seed + Array.from(step.id).reduce((acc, char) => (acc * 31 + char.charCodeAt(0)) | 0, 0);
  if (step.kind === 'check' && 'item' in step) {
    const question = lesson.questions[step.item];
    return { kind: step.kind, prompt: question.prompt, ...optionsFor(question.choices[question.answer], question.choices, salt),
      explanation: question.explanation };
  }
  if (step.kind === 'order' && 'item' in step) {
    const item = orderingSentences[step.item];
    const alternatives = item.alternatives ?? [];
    return {
      kind: step.kind, prompt: 'Xếp từ thành câu', display: item.vi, hint: [item.zh, item.readings.join(' '), item.vi],
      choices: [item.zh], answer: 0, order: {
        tiles: buildScrambledTiles(item.tiles, salt >>> 0, alternatives).map(tile => tile.ch),
        target: item.tiles, alternatives,
      },
    };
  }
  if ((step.kind === 'sentence' || step.kind === 'sentence-listen') && 'item' in step) {
    const line = lesson.dialogue.lines[step.item];
    const context = lesson.dialogue.lines.map(item => item[2]);
    const otherMeanings = BASIC_LESSONS.flatMap(item => item.dialogue.lines.map(other => other[2]));
    const meanings = optionsFor(line[2], new Set(context).size >= 4 ? context : [...context, ...otherMeanings], salt);
    if (step.kind === 'sentence-listen') return { kind: step.kind, prompt: 'Nghe và chọn nghĩa của câu', audio: line[0],
      hint: line, listenOnly: true, ...meanings };
    const target = lesson.vocabulary.find(word => word[0].length > 1 &&
      line[0].includes(word[0]) && /[\u3400-\u9FFF]/.test(line[0].replace(word[0], '')));
    if (target) {
      const alternatives = lesson.vocabulary.filter(word => word[0].length === target[0].length).map(word => word[0]);
      if (new Set(alternatives).size >= 3) return {
        kind: step.kind, prompt: 'Điền từ còn thiếu', display: line[0].replace(target[0], '＿＿'),
        hint: line, choiceHanzi: true, ...optionsFor(target[0], alternatives, salt),
      };
    }
    return { kind: step.kind, prompt: 'Câu này có nghĩa gì?', display: line[0], audio: line[0], hint: line, ...meanings };
  }
  if (!('word' in step)) throw new Error('Expected a vocabulary question');
  const line = lesson.vocabulary[step.word];
  const [hanzi, pinyin, meaning] = line;
  if (step.kind === 'pinyin') {
    const tonal = toneAlternatives(pinyin);
    const alternatives = tonal.length === 3 ? tonal : lesson.vocabulary.map(word => word[1]);
    return { kind: step.kind, prompt: 'Chọn Pinyin chính xác', display: hanzi, audio: hanzi, hint: line,
      ...optionsFor(pinyin, alternatives, salt) };
  }
  if (step.kind === 'hanzi') return {
    kind: step.kind, prompt: 'Chọn chữ Hán phù hợp', display: meaning, hint: line, choiceHanzi: true,
    ...optionsFor(hanzi, lesson.vocabulary.filter(word => word[2] !== meaning).map(word => word[0]), salt),
  };
  const sameHanzi = lesson.vocabulary.filter(word => word[0] === hanzi).map(word => labelKey(word[2]));
  const alternatives = lesson.vocabulary.filter(word => !sameHanzi.includes(labelKey(word[2]))).map(word => word[2]);
  return { kind: step.kind, prompt: step.kind === 'listen' ? 'Nghe và chọn nghĩa' : 'Chữ này có nghĩa gì?',
    display: step.kind === 'listen' ? undefined : hanzi, audio: hanzi, hint: line, listenOnly: step.kind === 'listen',
    ...optionsFor(meaning, alternatives, salt) };
}

export function isQuiz(step: StudyStep): step is QuizStep {
  return step.kind !== 'intro' && step.kind !== 'summary' && step.kind !== 'learn';
}

export function answerTraining(run: TrainingRun, step: QuizStep, choice: number, correct: boolean, elapsed: number, now: number): TrainingRun {
  if (run.feedback || run.steps[run.index].id !== step.id) return run;
  const word = 'word' in step ? step.word : undefined;
  const miss = !correct && word !== undefined;
  const next: TrainingRun = {
    ...run, touched: now, stepMs: 0, timeMs: run.timeMs + elapsed, right: run.right + Number(correct), wrong: run.wrong + Number(!correct),
    feedback: { choice, correct, remaining: correct ? feedbackMs.correct : feedbackMs.wrong },
  };
  if (miss && !run.missed.includes(word)) next.missed = [...run.missed, word];
  if (!miss || !('word' in step) || step.retry || run.retried.includes(word) || run.retried.length >= 8) return next;

  const alternate = recallKinds[(recallKinds.indexOf(step.kind) + 1 + (run.seed & 1)) % recallKinds.length];
  let target = run.index + 1;
  let intervening = 0;
  // Put one retry after four different questions when space remains, otherwise at the end.
  while (target < run.steps.length - 1 && intervening < 4) {
    const candidate = run.steps[target++];
    if (isQuiz(candidate) && (!('word' in candidate) || candidate.word !== word)) intervening++;
  }
  while (target < run.steps.length - 1) {
    const candidate = run.steps[target];
    if (!('word' in candidate) || candidate.word !== word) break;
    target++;
  }
  next.steps = [...run.steps.slice(0, target), { kind: alternate, word, id: 'retry-' + word, retry: true }, ...run.steps.slice(target)];
  next.retried = [...run.retried, word];
  return next;
}

export function advanceTraining(run: TrainingRun, elapsed: number, now: number): TrainingRun {
  if (run.index >= run.steps.length - 1) return run;
  return { ...run, index: run.index + 1, feedback: undefined, picked: [], stepMs: 0, timeMs: run.timeMs + elapsed, touched: now };
}

import { BASIC_LESSONS } from '../../data/basicCourse';
import { isQuiz, orderingSentences, recallKinds, wordKey, type CourseMemory, type StudyStep, type TrainingRun } from './basicTraining';

export const trainingRates = [0.75, 0.9, 1, 1.2] as const;
export const trainingCycles = [2, 3, 5] as const;
export type VoiceSettings = {
  auto: boolean; voice: 'alternate' | 'female' | 'male'; rate: typeof trainingRates[number]; cycle: typeof trainingCycles[number];
};
export const vocabularyRepeatSeconds = 2;
export const defaultVoiceSettings: VoiceSettings = { auto: true, voice: 'alternate', rate: 0.9, cycle: vocabularyRepeatSeconds };

export type TrainingProgress = {
  version: 1;
  settings: VoiceSettings;
  memory: CourseMemory;
  lessons: Record<number, TrainingRun>;
  reviews: Record<number, TrainingRun>;
};

export function emptyTraining(): TrainingProgress {
  return { version: 1, settings: defaultVoiceSettings, memory: {}, lessons: {}, reviews: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function numberValue(value: unknown, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function indexes(value: unknown, limit: number) {
  return Array.isArray(value) ? [...new Set(value.filter(item => Number.isInteger(item) && item >= 0 && item < limit))] : [];
}

function validSteps(value: unknown, lesson: typeof BASIC_LESSONS[number]): value is StudyStep[] {
  if (!Array.isArray(value) || value.length < 2 || value.length > 100 || value[0]?.kind !== 'intro' || value.at(-1)?.kind !== 'summary') return false;
  return new Set(value.map(item => item?.id)).size === value.length && value.every((step, index) => {
    if (!step || typeof step.id !== 'string') return false;
    switch (step.kind) {
      case 'intro': return index === 0;
      case 'summary': return index === value.length - 1;
      case 'sentence':
      case 'sentence-listen': return Number.isInteger(step.item) && step.item >= 0 && step.item < lesson.dialogue.lines.length;
      case 'order': return Number.isInteger(step.item) && step.item >= 0 && step.item < orderingSentences.length;
      case 'check': return Number.isInteger(step.item) && step.item >= 0 && step.item < lesson.questions.length;
      case 'learn': return Number.isInteger(step.group) && step.group >= 0 && Number.isInteger(step.word) && step.word >= 0 && step.word < lesson.vocabulary.length;
      default: return recallKinds.includes(step.kind) && Number.isInteger(step.word) && step.word >= 0 && step.word < lesson.vocabulary.length;
    }
  });
}

function readRuns(value: unknown): TrainingProgress['lessons'] {
  if (!isRecord(value)) return {};
  const runs: TrainingProgress['lessons'] = {};
  for (const lesson of BASIC_LESSONS) {
    const run = value[lesson.id];
    if (!isRecord(run) || !validSteps(run.steps, lesson)) continue;
    const index = Math.min(run.steps.length - 1, Math.floor(numberValue(run.index)));
    const step = run.steps[index];
    const feedback = isRecord(run.feedback) && isQuiz(run.steps[index]) && typeof run.feedback.correct === 'boolean'
      && Number.isInteger(run.feedback.choice) && Number(run.feedback.choice) >= 0 && Number(run.feedback.choice) <= 3
      ? { correct: run.feedback.correct, choice: Number(run.feedback.choice), remaining: Math.min(3000, numberValue(run.feedback.remaining, 2000)) }
      : undefined;
    runs[lesson.id] = {
      seed: numberValue(run.seed), index, steps: run.steps, touched: numberValue(run.touched),
      seen: indexes(run.seen, lesson.vocabulary.length), missed: indexes(run.missed, lesson.vocabulary.length),
      retried: indexes(run.retried, lesson.vocabulary.length),
      right: numberValue(run.right), wrong: numberValue(run.wrong), timeMs: numberValue(run.timeMs), stepMs: numberValue(run.stepMs), feedback,
      picked: step.kind === 'order' && 'item' in step ? indexes(run.picked, orderingSentences[step.item].tiles.length) : [],
    };
  }
  return runs;
}

function readCounters(value: unknown) {
  if (!isRecord(value)) return {};
  return Object.fromEntries(recallKinds.filter(kind => numberValue(value[kind]) > 0).map(kind => [kind, numberValue(value[kind])]));
}

export function parseTraining(raw: string | null): TrainingProgress {
  const initial = emptyTraining();
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!isRecord(parsed) || parsed.version !== 1) return initial;
    const stored = isRecord(parsed.settings) ? parsed.settings : {};
    const memory: CourseMemory = {};
    if (isRecord(parsed.memory)) {
      const savedMemory = parsed.memory;
      for (const key of new Set(BASIC_LESSONS.flatMap(lesson => lesson.vocabulary.map(wordKey)))) {
        const value = savedMemory[key];
        if (!isRecord(value)) continue;
        memory[key] = {
          seen: numberValue(value.seen), right: numberValue(value.right), wrong: numberValue(value.wrong),
          streak: numberValue(value.streak), responseMs: numberValue(value.responseMs), last: numberValue(value.last),
          due: numberValue(value.due), level: Math.min(5, Math.floor(numberValue(value.level))),
          recall: readCounters(value.recall), missed: readCounters(value.missed),
        };
      }
    }
    return {
      ...initial, memory, lessons: readRuns(parsed.lessons), reviews: readRuns(parsed.reviews),
      settings: {
        auto: typeof stored.auto === 'boolean' ? stored.auto : true,
        voice: stored.voice === 'female' || stored.voice === 'male' ? stored.voice : 'alternate',
        rate: trainingRates.find(rate => rate === stored.rate) ?? defaultVoiceSettings.rate,
        cycle: trainingCycles.find(cycle => cycle === stored.cycle) ?? defaultVoiceSettings.cycle,
      },
    };
  } catch {
    return initial;
  }
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProfile, VocabWord } from '../../types';
import { getStageApplicationScenario } from './roleplayScenarios';

export const WORDS_PER_CHAPTER = 5;

export type GuidedMechanism = 'chapters' | 'adaptive';

export function getMechanismForCourse(levelOrCourseId: number): GuidedMechanism {
  // Exact Desktop rule: HSK 1–4 use 5-word Chapters + Speech + 1-3-7d SRS;
  // HSK 5–6 and Specialty courses (101–103) use the 5-phase Adaptive Mastery Loop.
  return levelOrCourseId >= 1 && levelOrCourseId <= 4 ? 'chapters' : 'adaptive';
}

// ============================================================================
// 1. Situational LessonApplication (1:1 port of Desktop LessonApplication.cs + HSK 1)
// ============================================================================
export interface LessonApplicationTask {
  title: string;
  objective: string;
  contextHanzi: string;
  contextVi: string;
  listenFirst: boolean;
  question: string;
  choices: string[];
  correctChoice: string;
  explanation: string;
  responseTask: string;
  checklist: string;
  sampleHanzi: string;
  sampleVi: string;
  roleplayScenarioId?: string;
  stageTag?: string;
}

export function getLessonApplication(
  levelOrCourseId: number,
  page: number
): LessonApplicationTask | null {
  const stageScenario = getStageApplicationScenario(levelOrCourseId, page);
  if (stageScenario) {
    return stageScenario.applicationTask;
  }
  if (page !== 1) return null;
  switch (levelOrCourseId) {
    case 1:
      return {
        title: 'Chào hỏi lịch sự khi mới gặp',
        stageTag: '💬 Làm quen giao tiếp · Bài 1',
        roleplayScenarioId: 'hsk1_stage1',
        objective: 'Nghe đoạn chào hỏi ngắn và phản hồi lịch sự bằng từ vừa học.',
        contextHanzi: 'A：您好！请问，您早！\nB：你好！谢谢，不客气！',
        contextVi: 'A: Xin chào ngài! Chào buổi sáng ngài!\nB: Chào bạn! Cảm ơn, đừng khách sáo!',
        listenFirst: true,
        question: 'Khi người khác nói «谢谢» (Cảm ơn), ta đáp lại lịch sự bằng câu nào?',
        choices: ['不客气！', '对不起！', '请问！'],
        correctChoice: '不客气！',
        explanation: '«不客气» dùng để đáp lại lời cảm ơn («Không có gì / Đừng khách sáo»).',
        responseTask: 'Bạn gặp thầy cô hoặc đối tác buổi sáng. Hãy tự nói hoặc gõ một câu chào hỏi lịch sự.',
        checklist: 'Dùng 您好 hoặc 早 kèm lời cảm ơn / mời lịch sự (请 / 谢谢).',
        sampleHanzi: '您好！早，请！',
        sampleVi: 'Xin chào ngài! Chào buổi sáng, xin mời!',
      };
    case 2:
      return {
        title: 'Hẹn lại giờ gặp ở cổng trường',
        objective: 'Nghe hai người đổi giờ hẹn và nói câu xác nhận.',
        contextHanzi:
          '小李：我们今天下午三点见，好吗？\n小王：三点我在上课。四点可以吗？\n小李：可以，那我们四点在学校门口见。',
        contextVi:
          'Tiểu Lý: Chiều nay mình gặp nhau lúc ba giờ nhé?\nTiểu Vương: Ba giờ mình đang học. Bốn giờ được không?\nTiểu Lý: Được, vậy bốn giờ mình gặp nhau ở cổng trường nhé.',
        listenFirst: true,
        question: 'Cuối cùng họ hẹn gặp lúc mấy giờ, ở đâu?',
        choices: ['三点，在学校门口。', '四点，在学校门口。', '四点，在车站。'],
        correctChoice: '四点，在学校门口。',
        explanation: '小李 đồng ý lúc 4 giờ và nhắc lại địa điểm là cổng trường.',
        responseTask: 'Bạn là 小王. Hãy nói hoặc gõ lại câu xác nhận giờ và địa điểm gặp.',
        checklist: 'Câu trả lời có đủ giờ (四点) và địa điểm gặp (学校门口).',
        sampleHanzi: '好，我们下午四点在学校门口见。',
        sampleVi: 'Được, chiều nay mình gặp nhau lúc bốn giờ ở cổng trường nhé.',
      };
    case 3:
      return {
        title: 'Kể lại một lần lỡ xe buýt',
        objective: 'Sắp xếp sự việc và kể lại một lần đi muộn.',
        contextHanzi:
          '昨天早上，我出门太晚，没赶上公共汽车。后来，我给同学打了电话，告诉他我会晚到。最后，我坐地铁到了学校。',
        contextVi:
          'Sáng hôm qua, tôi ra khỏi nhà quá muộn nên lỡ xe buýt. Sau đó tôi gọi cho bạn cùng lớp để báo mình sẽ đến muộn. Cuối cùng, tôi đi tàu điện ngầm đến trường.',
        listenFirst: false,
        question: 'Người kể làm gì ngay sau khi lỡ xe buýt?',
        choices: ['先给同学打电话。', '先坐地铁去学校。', '先回家休息。'],
        correctChoice: '先给同学打电话。',
        explanation: '«后来» dẫn vào hành động gọi cho bạn học; «最后» mới đi tàu điện.',
        responseTask: 'Hãy viết hoặc nói 2–3 câu ngắn kể lại một lần bạn đi muộn hoặc đổi phương tiện.',
        checklist: 'Nêu lý do, cách xử lý và kết quả (dùng 后来 / 最后).',
        sampleHanzi: '昨天我出门太晚。后来我给朋友打了电话，最后坐地铁到了学校。',
        sampleVi: 'Hôm qua tôi ra cửa quá muộn. Sau đó tôi gọi cho bạn, cuối cùng đi tàu điện tới trường.',
      };
    case 4:
      return {
        title: 'Có nên dùng điện thoại trong lớp?',
        objective: 'Chọn một quan điểm, giải thích lý do và đưa ví dụ.',
        contextHanzi:
          '甲：我认为学校应该让学生用手机查资料，因为这样更方便。\n乙：手机也容易让人分心。我建议只在老师安排的活动中使用手机。',
        contextVi:
          'A: Theo mình, nhà trường nên cho học sinh dùng điện thoại tra tài liệu vì tiện hơn.\nB: Điện thoại cũng dễ gây mất tập trung. Mình đề nghị chỉ dùng trong hoạt động giáo viên sắp xếp.',
        listenFirst: false,
        question: 'Ý kiến của 乙 về việc dùng điện thoại trong lớp là gì?',
        choices: ['上课时可以随时用手机。', '学校应该禁止带手机。', '只在老师安排的活动中使用手机。'],
        correctChoice: '只在老师安排的活动中使用手机。',
        explanation: '乙 đề nghị giới hạn thời điểm dùng điện thoại trong hoạt động do giáo viên sắp xếp.',
        responseTask: 'Viết hoặc nói 2–3 câu nêu quan điểm của bạn về việc dùng điện thoại học trên lớp.',
        checklist: 'Nêu lập trường + 1 ví dụ cụ thể (như tra từ điển 查词典).',
        sampleHanzi: '我赞成在老师安排的活动中使用手机，比如学新词时可以查词典。',
        sampleVi: 'Mình đồng ý dùng điện thoại trong hoạt động giáo viên sắp xếp, ví dụ khi học từ mới có thể tra từ điển.',
      };
    default:
      return null;
  }
}

// ============================================================================
// 2. Spaced Repetition 1 → 3 → 7 Days Scheduler (SRS Store)
// ============================================================================
export interface SrsEntry {
  key: string; // `${level}:${page}:${hanzi}`
  level: number;
  page: number;
  wordId: number;
  hanzi: string;
  pinyin: string;
  meaning: string;
  kind: 'word' | 'speech';
  stage: number; // 0 -> +1d, 1 -> +3d, 2 -> +7d, >=3 -> graduated
  dueDate: string; // YYYY-MM-DD
  issueNote?: string;
}

const srsMemoryByUser = new Map<number, Record<string, SrsEntry>>();
const srsListeners = new Set<() => void>();

export function subscribeSrsUpdates(cb: () => void): () => void {
  srsListeners.add(cb);
  return () => {
    srsListeners.delete(cb);
  };
}

function notifySrs(): void {
  srsListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore
    }
  });
}

export function formatLocalDateOffset(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function srsStorageKey(userId: number): string {
  return `@mocngu/guidedSrs_v1:${userId}`;
}

export async function hydrateUserSrs(user: UserProfile): Promise<Record<string, SrsEntry>> {
  const uid = user?.id || 0;
  const cached = srsMemoryByUser.get(uid);
  if (cached) return cached;
  try {
    const raw = await AsyncStorage.getItem(srsStorageKey(uid));
    const parsed = raw ? (JSON.parse(raw) as Record<string, SrsEntry>) : {};
    srsMemoryByUser.set(uid, parsed);
    notifySrs();
    return parsed;
  } catch {
    const empty: Record<string, SrsEntry> = {};
    srsMemoryByUser.set(uid, empty);
    return empty;
  }
}

let srsWrites = Promise.resolve();
export function scheduleSrsReview(params: Parameters<typeof applyReview>[0]): Promise<void> {
  srsWrites = srsWrites.then(() => applyReview(params)).catch(() => {});
  return srsWrites;
}

async function applyReview(params: {
  user: UserProfile;
  level: number;
  page: number;
  word: VocabWord;
  kind: 'word' | 'speech';
  passed: boolean;
  isReviewAttempt: boolean;
  issueNote?: string;
}): Promise<void> {
  const { user, level, page, word, kind, passed, isReviewAttempt, issueNote } = params;
  const uid = user?.id || 0;
  const map = { ...(await hydrateUserSrs(user)) };
  const key = `${level}:${page}:${kind}:${word.hanzi}`;
  const existing = map[key];

  if (passed && !isReviewAttempt && !existing) {
    // Passed cleanly on first encounter -> no remedial 1-day review needed unless previously flagged
    return;
  }

  const nextStage = isReviewAttempt && passed ? (existing?.stage ?? 0) + 1 : 0;
  if (nextStage >= 3) {
    delete map[key];
  } else {
    const addDays = nextStage === 0 ? 1 : nextStage === 1 ? 3 : 7;
    map[key] = {
      key,
      level,
      page,
      wordId: word.id,
      hanzi: word.hanzi,
      pinyin: word.pinyin,
      meaning: word.meaning,
      kind,
      stage: nextStage,
      dueDate: formatLocalDateOffset(addDays),
      issueNote: issueNote || existing?.issueNote,
    };
  }

  srsMemoryByUser.set(uid, map);
  notifySrs();
  await AsyncStorage.setItem(srsStorageKey(uid), JSON.stringify(map)).catch(() => {});
}

export function peekDueSrsItems(
  userId: number,
  levelFilter?: number,
  pageFilter?: number
): SrsEntry[] {
  const map = srsMemoryByUser.get(userId || 0);
  if (!map) return [];
  const today = formatLocalDateOffset(0);
  return Object.values(map).filter((e) => {
    if (e.dueDate > today) return false;
    if (levelFilter !== undefined && e.level !== levelFilter) return false;
    if (pageFilter !== undefined && e.page !== pageFilter) return false;
    return true;
  });
}

export function peekScheduledSrsItems(
  userId: number,
  levelFilter?: number,
  pageFilter?: number
): SrsEntry[] {
  const map = srsMemoryByUser.get(userId || 0);
  if (!map) return [];
  return Object.values(map).filter((e) => {
    if (levelFilter !== undefined && e.level !== levelFilter) return false;
    if (pageFilter !== undefined && e.page !== pageFilter) return false;
    return true;
  });
}

// ============================================================================
// 3. Mechanism A State Machine (HSK 1–4: 5-Word Chapters + Sentence + Speech)
// ============================================================================
export interface ChapterWordProgress {
  seen: boolean;
  remembered: boolean;
  attempts: number;
  retryAt: number;
}

export interface ChapterSpeechTarget {
  chapterIdx: number;
  wordIdx: number;
  isSentence: boolean;
  handled: boolean;
  deferred: boolean;
  passed: boolean;
  issueSummary?: string;
}

export interface ChaptersSessionState {
  kind: 'chapters';
  chapterIdx: number;
  turn: number;
  words: ChapterWordProgress[];
  chapterSentenceDone: boolean[];
  speechTargets: ChapterSpeechTarget[];
  applicationDone: boolean;
}

export function createChaptersSession(words: VocabWord[]): ChaptersSessionState {
  const chapterCount = Math.max(1, Math.ceil(words.length / WORDS_PER_CHAPTER));
  const speechTargets: ChapterSpeechTarget[] = [];

  for (let c = 0; c < chapterCount; c++) {
    const start = c * WORDS_PER_CHAPTER;
    const count = Math.min(WORDS_PER_CHAPTER, words.length - start);
    if (count >= 1) {
      speechTargets.push({
        chapterIdx: c,
        wordIdx: start,
        isSentence: false,
        handled: false,
        deferred: false,
        passed: false,
      });
    }
    if (count >= 2) {
      speechTargets.push({
        chapterIdx: c,
        wordIdx: start + 1,
        isSentence: false,
        handled: false,
        deferred: false,
        passed: false,
      });
    }
    if (count >= 3) {
      let exIdx = -1;
      for (let k = start; k < start + count; k++) {
        if (words[k]?.example && words[k].example!.trim().length >= 3) {
          exIdx = k;
          break;
        }
      }
      speechTargets.push({
        chapterIdx: c,
        wordIdx: exIdx >= 0 ? exIdx : start + 2,
        isSentence: exIdx >= 0,
        handled: false,
        deferred: false,
        passed: false,
      });
    }
  }

  return {
    kind: 'chapters',
    chapterIdx: 0,
    turn: 0,
    words: words.map(() => ({
      seen: false,
      remembered: false,
      attempts: 0,
      retryAt: 0,
    })),
    chapterSentenceDone: Array.from({ length: chapterCount }, () => false),
    speechTargets,
    applicationDone: false,
  };
}

export type ActiveGuidedStep =
  | { type: 'learn'; wordIdx: number; chapterIdx: number; chapterCount: number }
  | {
      type: 'quiz';
      quizMode: 'meaning' | 'listen' | 'recall_hanzi' | 'final';
      wordIdx: number;
      chapterIdx: number;
      chapterCount: number;
      allowConfident: boolean;
    }
  | {
      type: 'sentence';
      chapterIdx: number;
      chapterCount: number;
      chapterWordIndices: number[];
    }
  | {
      type: 'speak';
      speechIdx: number;
      wordIdx: number;
      isSentence: boolean;
      chapterIdx: number;
      chapterCount: number;
      isDeferredReplay: boolean;
    }
  | { type: 'chapterSummary'; chapterIdx: number; chapterCount: number }
  | { type: 'application'; task: LessonApplicationTask }
  | {
      type: 'lessonSummary';
      deferredSpeechCount: number;
      weakWordIndices: number[];
    };

export function resolveNextChapterStep(
  state: ChaptersSessionState,
  words: VocabWord[],
  appTask: LessonApplicationTask | null,
  replayingDeferred = false
): ActiveGuidedStep {
  const chapterCount = Math.max(1, Math.ceil(words.length / WORDS_PER_CHAPTER));

  if (replayingDeferred) {
    const defIdx = state.speechTargets.findIndex((s) => s.deferred);
    if (defIdx >= 0) {
      const st = state.speechTargets[defIdx];
      return {
        type: 'speak',
        speechIdx: defIdx,
        wordIdx: st.wordIdx,
        isSentence: st.isSentence,
        chapterIdx: st.chapterIdx,
        chapterCount,
        isDeferredReplay: true,
      };
    }
  }

  if (state.chapterIdx >= chapterCount) {
    if (appTask && !state.applicationDone) {
      return { type: 'application', task: appTask };
    }
    const deferredSpeechCount = state.speechTargets.filter((s) => s.deferred).length;
    const weakWordIndices = state.words
      .map((w, idx) => (!w.remembered || w.attempts > 1 ? idx : -1))
      .filter((idx) => idx >= 0);
    return {
      type: 'lessonSummary',
      deferredSpeechCount,
      weakWordIndices,
    };
  }

  const c = state.chapterIdx;
  const start = c * WORDS_PER_CHAPTER;
  const end = Math.min(words.length, start + WORDS_PER_CHAPTER);
  const indices: number[] = [];
  for (let i = start; i < end; i++) indices.push(i);

  // Step 1: Learn unseen words in this 5-word chapter
  const unseen = indices.find((i) => !state.words[i]?.seen);
  if (unseen !== undefined) {
    return { type: 'learn', wordIdx: unseen, chapterIdx: c, chapterCount };
  }

  // Step 2: Interleaved Recall (Reading + Listening with 2-turn retry spacing)
  const remaining = indices.filter(
    (i) => !state.words[i].remembered && state.words[i].attempts < 2
  );
  if (remaining.length > 0) {
    let pick = remaining.find(
      (i) => state.words[i].attempts > 0 && state.words[i].retryAt <= state.turn
    );
    if (pick === undefined) {
      pick = remaining.find((i) => state.words[i].attempts === 0);
    }
    if (pick === undefined) {
      pick = [...remaining].sort(
        (a, b) => state.words[a].retryAt - state.words[b].retryAt
      )[0];
    }
    const isListen = (pick + state.words[pick].attempts) % 2 === 1;
    return {
      type: 'quiz',
      quizMode: isListen ? 'listen' : 'meaning',
      wordIdx: pick,
      chapterIdx: c,
      chapterCount,
      allowConfident: false,
    };
  }

  // Step 3: Ghép & Gặp từ bằng Câu đơn với những từ vừa học!
  if (!state.chapterSentenceDone[c]) {
    return {
      type: 'sentence',
      chapterIdx: c,
      chapterCount,
      chapterWordIndices: indices,
    };
  }

  // Step 4: Speaking assessment (2 single words + 1 example sentence)
  const spIdx = state.speechTargets.findIndex(
    (s) => s.chapterIdx === c && !s.handled
  );
  if (spIdx >= 0) {
    const st = state.speechTargets[spIdx];
    return {
      type: 'speak',
      speechIdx: spIdx,
      wordIdx: st.wordIdx,
      isSentence: st.isSentence,
      chapterIdx: c,
      chapterCount,
      isDeferredReplay: false,
    };
  }

  // Step 5: Chapter summary checkpoint
  return { type: 'chapterSummary', chapterIdx: c, chapterCount };
}

// ============================================================================
// 4. Mechanism B State Machine (HSK 5–6 & Specialty: 5-Phase Adaptive Loop)
// ============================================================================
export interface AdaptiveWordProgress {
  seen: boolean;
  attempts: number;
  correct: number;
  due: number;
  needsReview: boolean;
  finalPassed: boolean;
}

export interface AdaptiveSessionState {
  kind: 'adaptive';
  turn: number;
  words: AdaptiveWordProgress[];
  completedSentenceBatches: number[];
  applicationDone: boolean;
}

export function createAdaptiveSession(words: VocabWord[]): AdaptiveSessionState {
  return {
    kind: 'adaptive',
    turn: 0,
    words: words.map(() => ({
      seen: false,
      attempts: 0,
      correct: 0,
      due: 0,
      needsReview: false,
      finalPassed: false,
    })),
    completedSentenceBatches: [],
    applicationDone: false,
  };
}

function adaptiveNeedsPractice(w: AdaptiveWordProgress): boolean {
  return w.correct < 2 || w.attempts < 3;
}

export function resolveNextAdaptiveStep(
  state: AdaptiveSessionState,
  words: VocabWord[],
  appTask: LessonApplicationTask | null
): ActiveGuidedStep {
  const totalBatches = Math.max(1, Math.ceil(words.length / 4));
  const seenCount = state.words.filter((w) => w.seen).length;

  // Trigger Simple Sentence assembly right as each 4-word group has been seen!
  for (let b = 0; b < totalBatches; b++) {
    const bStart = b * 4;
    const bEnd = Math.min(words.length, bStart + 4);
    const allBatchSeen = state.words
      .slice(bStart, bEnd)
      .every((w) => w.seen && w.attempts >= 1);
    if (allBatchSeen && !state.completedSentenceBatches.includes(b)) {
      const idxs: number[] = [];
      for (let k = bStart; k < bEnd; k++) idxs.push(k);
      return {
        type: 'sentence',
        chapterIdx: b,
        chapterCount: totalBatches,
        chapterWordIndices: idxs,
      };
    }
  }

  let current = state.words.findIndex(
    (w) => w.seen && adaptiveNeedsPractice(w) && w.due <= state.turn
  );
  if (current < 0) {
    current = state.words.findIndex((w) => !w.seen);
  }
  if (current < 0) {
    let bestIdx = -1;
    let bestDue = Number.MAX_SAFE_INTEGER;
    state.words.forEach((w, idx) => {
      if (adaptiveNeedsPractice(w) && w.due < bestDue) {
        bestDue = w.due;
        bestIdx = idx;
      }
    });
    current = bestIdx;
  }

  const approxBatch = Math.min(
    totalBatches - 1,
    Math.floor(Math.max(0, seenCount - 1) / 4)
  );

  if (current >= 0) {
    const w = state.words[current];
    if (!w.seen) {
      return {
        type: 'learn',
        wordIdx: current,
        chapterIdx: Math.floor(current / 4),
        chapterCount: totalBatches,
      };
    }
    const mod = w.attempts % 3;
    const quizMode =
      mod === 0 ? 'meaning' : mod === 1 ? 'recall_hanzi' : 'listen';
    return {
      type: 'quiz',
      quizMode,
      wordIdx: current,
      chapterIdx: approxBatch,
      chapterCount: totalBatches,
      allowConfident: true,
    };
  }

  // Final mastery verification round (100% of words must pass)
  const finalIdx = state.words.findIndex((w) => !w.finalPassed);
  if (finalIdx >= 0) {
    return {
      type: 'quiz',
      quizMode: 'final',
      wordIdx: finalIdx,
      chapterIdx: totalBatches - 1,
      chapterCount: totalBatches,
      allowConfident: false,
    };
  }

  if (appTask && !state.applicationDone) {
    return { type: 'application', task: appTask };
  }

  const weakWordIndices = state.words
    .map((w, idx) => (w.needsReview ? idx : -1))
    .filter((idx) => idx >= 0);

  return {
    type: 'lessonSummary',
    deferredSpeechCount: 0,
    weakWordIndices,
  };
}

// ============================================================================
// 5. Persistence Helpers (AsyncStorage per user + course + lesson signature)
// ============================================================================
export type GuidedSessionState = ChaptersSessionState | AdaptiveSessionState;

function buildSessionKey(
  userId: number,
  levelOrCourseId: number,
  page: number,
  words: VocabWord[]
): string {
  const sig = words.map((w) => w.hanzi).join('|');
  let hash = 0;
  for (let i = 0; i < sig.length; i++) {
    hash = (hash * 31 + sig.charCodeAt(i)) | 0;
  }
  return `@mocngu/guidedLesson_v1:${userId}:${levelOrCourseId}:${page}:${Math.abs(hash)}`;
}

export async function loadGuidedSession(
  user: UserProfile,
  levelOrCourseId: number,
  page: number,
  words: VocabWord[]
): Promise<GuidedSessionState> {
  const mech = getMechanismForCourse(levelOrCourseId);
  const key = buildSessionKey(user?.id || 0, levelOrCourseId, page, words);
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as GuidedSessionState;
      if (
        parsed &&
        parsed.kind === mech &&
        Array.isArray(parsed.words) &&
        parsed.words.length === words.length
      ) {
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh session
  }
  return mech === 'chapters'
    ? createChaptersSession(words)
    : createAdaptiveSession(words);
}

export async function saveGuidedSession(
  user: UserProfile,
  levelOrCourseId: number,
  page: number,
  words: VocabWord[],
  state: GuidedSessionState
): Promise<void> {
  const key = buildSessionKey(user?.id || 0, levelOrCourseId, page, words);
  try {
    await AsyncStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export async function resetGuidedSession(
  user: UserProfile,
  levelOrCourseId: number,
  page: number,
  words: VocabWord[]
): Promise<GuidedSessionState> {
  const fresh =
    getMechanismForCourse(levelOrCourseId) === 'chapters'
      ? createChaptersSession(words)
      : createAdaptiveSession(words);
  await saveGuidedSession(user, levelOrCourseId, page, words, fresh);
  return fresh;
}

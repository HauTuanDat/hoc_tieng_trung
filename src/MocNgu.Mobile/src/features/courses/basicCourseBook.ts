import type { BasicLesson } from '../../data/basicCourse';

type Block = BasicLesson['pronunciation'][number];
export type CourseAnswers = Record<number, number>;
export type BookPage =
  | { id: string; kind: 'intro' | 'dialogue' | 'practice' | 'summary'; title: string }
  | { id: string; kind: 'knowledge'; title: string; section: 'pronunciation' | 'writing' | 'grammar'; block: Block }
  | { id: string; kind: 'words'; title: string; start: number; end: number }
  | { id: string; kind: 'question'; title: string; index: number };

export function buildBook(lesson: BasicLesson): BookPage[] {
  const pages: BookPage[] = [{ id: 'intro', kind: 'intro', title: lesson.title }];
  lesson.pronunciation.forEach((block, index) => pages.push({
    id: 'pronunciation-' + index,
    kind: 'knowledge',
    section: /nét (chữ|$)/i.test(block.title) ? 'writing' : 'pronunciation',
    title: block.title,
    block,
  }));
  lesson.grammar?.forEach((block, index) => pages.push({
    id: 'grammar-' + index, kind: 'knowledge', section: 'grammar', title: block.title, block,
  }));
  const wordsPerPage = 4;
  for (let start = 0; start < lesson.vocabulary.length; start += wordsPerPage) {
    const end = Math.min(start + wordsPerPage, lesson.vocabulary.length);
    pages.push({ id: 'words-' + start, kind: 'words', title: 'Từ và cụm từ', start, end });
  }
  if (lesson.dialogue.lines.length) pages.push({ id: 'dialogue', kind: 'dialogue', title: lesson.dialogue.setting });
  if (lesson.practice.length) pages.push({ id: 'practice', kind: 'practice', title: 'Đọc và nói thành tiếng' });
  lesson.questions.forEach((question, index) => pages.push({
    id: 'question-' + index, kind: 'question', title: question.prompt, index,
  }));
  pages.push({ id: 'summary', kind: 'summary', title: 'Hoàn thành bài học' });
  return pages;
}

export const bookSections = {
  intro: 'Mục tiêu',
  pronunciation: 'Phát âm',
  writing: 'Chữ Hán',
  grammar: 'Ngữ pháp',
  words: 'Từ vựng',
  dialogue: 'Hội thoại',
  practice: 'Tự luyện',
  question: 'Kiểm tra',
  summary: 'Tổng kết',
} as const;

export function pageSection(page: BookPage): keyof typeof bookSections {
  return page.kind === 'knowledge' ? page.section : page.kind;
}

export type BookBookmark = { pageId: string; answers: CourseAnswers; touched: number };

export function readBookmark(raw: string | null, lesson: BasicLesson): BookBookmark | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    if (!saved || typeof saved.pageId !== 'string' || !Number.isFinite(saved.touched)) return null;
    const pages = buildBook(lesson);
    const index = pages.findIndex(page => page.id === saved.pageId && page.kind !== 'summary');
    if (index < 0) return null;
    const answers: CourseAnswers = {};
    lesson.questions.forEach((question, questionIndex) => {
      const answer = saved.answers?.[questionIndex];
      if (Number.isInteger(answer) && answer >= 0 && answer < question.choices.length) answers[questionIndex] = answer;
    });
    const firstUnanswered = pages.findIndex(page =>
      page.kind === 'question' && answers[page.index] !== lesson.questions[page.index].answer,
    );
    const reachable = firstUnanswered < 0 ? index : Math.min(index, firstUnanswered);
    return { pageId: pages[reachable].id, answers, touched: saved.touched };
  } catch {
    return null;
  }
}

export function isHorizontalDrag(dx: number, dy: number) {
  return Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.4;
}

export function shouldTurnPage(distance: number, velocity: number, width: number) {
  return distance >= Math.min(112, width * 0.25) || (distance >= 32 && velocity > 0.55);
}

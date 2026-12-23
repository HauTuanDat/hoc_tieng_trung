import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASIC_LESSONS } from '../../data/basicCourse';
import { localKey } from '../../services/storageAndClient';
import { readBookmark, type BookBookmark } from './basicCourseBook';
import { parseTraining, type TrainingProgress } from './basicTrainingProgress';

export type CourseProgress = {
  completed: number[];
  bookmarks: Record<number, BookBookmark>;
  training: TrainingProgress;
};

const writes = new Map<number, Promise<void>>();
const key = (userId: number, lessonId: number, kind: 'completed' | 'bookmark') =>
  localKey(userId, 'basic-course/' + kind + '/' + lessonId);
const trainingKey = (userId: number) => localKey(userId, 'basic-course/training/v1');

function writeProgress(userId: number, storageKey: string, value: string) {
  // Serialize writes across fast navigation and screen remounts for this account.
  const previous = writes.get(userId) ?? Promise.resolve();
  const pending = previous.catch(() => {}).then(() => AsyncStorage.setItem(storageKey, value));
  writes.set(userId, pending);
  const clear = () => { if (writes.get(userId) === pending) writes.delete(userId); };
  void pending.then(clear, clear);
  return pending;
}

export async function loadCourseProgress(userId: number): Promise<CourseProgress> {
  await writes.get(userId)?.catch(() => {});
  const saved = new Map(await AsyncStorage.multiGet([trainingKey(userId), ...BASIC_LESSONS.flatMap(lesson => [
    key(userId, lesson.id, 'completed'), key(userId, lesson.id, 'bookmark'),
  ])]));
  const completed: number[] = [];
  const bookmarks: Record<number, BookBookmark> = {};
  for (const lesson of BASIC_LESSONS) {
    if (saved.get(key(userId, lesson.id, 'completed')) === '1') completed.push(lesson.id);
    else {
      const bookmark = readBookmark(saved.get(key(userId, lesson.id, 'bookmark')) ?? null, lesson);
      if (bookmark) bookmarks[lesson.id] = bookmark;
    }
  }
  return { completed, bookmarks, training: parseTraining(saved.get(trainingKey(userId)) ?? null) };
}

export function saveTrainingProgress(userId: number, training: TrainingProgress) {
  return writeProgress(userId, trainingKey(userId), JSON.stringify(training));
}

export function saveBookBookmark(userId: number, lessonId: number, bookmark: BookBookmark) {
  return writeProgress(userId, key(userId, lessonId, 'bookmark'), JSON.stringify(bookmark));
}

export function markBasicLessonComplete(userId: number, lessonId: number) {
  return writeProgress(userId, key(userId, lessonId, 'completed'), '1');
}

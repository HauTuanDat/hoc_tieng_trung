import type { TranslateDirection } from './translationEngine';
import { getGuidedTemplate, measurePathLength, type Point2D } from '../../utils/handwritingEval';

export type WritingMode = 'demo' | 'practice';

export function writingCharacters(direction: TranslateDirection, source: string, result: string) {
  const chinese = direction === 'zh-vi' ? source : result;
  // Keep repeated characters in their original positions, e.g. 谢谢.
  return chinese.match(/[\u3400-\u4dbf\u4e00-\u9fff\u{20000}-\u{2fa1f}]/gu) ?? [];
}

export function writingStrokes(char: string): Point2D[][] {
  // Load the offline table only when opening the pad. Decode one glyph at a time.
  const data: Record<string, string> = require('../../data/writingTraces.json');
  const encoded = data[char];
  if (!encoded || Array.from(char).length !== 1) return getGuidedTemplate(char)?.strokes ?? [];
  return encoded.split('.').map(stroke => {
    const points: Point2D[] = [];
    for (let i = 0; i < stroke.length; i += 4) {
      points.push({ x: parseInt(stroke.slice(i, i+2), 16), y: parseInt(stroke.slice(i+2, i+4), 16) });
    }
    return points;
  });
}

// Vary playback time by stroke length, leaving a pause for lifting the brush.
export function strokeDuration(stroke: Point2D[]) {
  return Math.min(1250, 350 + measurePathLength(stroke) * 3);
}

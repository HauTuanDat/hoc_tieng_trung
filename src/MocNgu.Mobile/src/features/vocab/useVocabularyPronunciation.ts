import { useCallback, useLayoutEffect } from 'react';
import { useAppForeground } from '../../utils/useAppForeground';
import { defaultVoiceSettings } from '../courses/basicTrainingProgress';
import { useTrainingAudio } from '../courses/useTrainingAudio';

export function useVocabularyPronunciation({ active, id, text, tracks, bundled = false }: {
  active: boolean; id: string; text?: string; tracks?: readonly string[]; bundled?: boolean;
}) {
  const foreground = useAppForeground();
  const available = active && foreground;
  const { apply, stop, playing, track, error } = useTrainingAudio();

  const repeat = useCallback((force = false, startTrack = 0, slowFirst = false) => {
    if (!available || !text) return;
    apply({ id, text, tracks, startTrack, slowFirst, settings: defaultVoiceSettings, sharedSample: !bundled }, force);
  }, [apply, available, bundled, id, text, tracks]);

  useLayoutEffect(() => {
    if (available && text) repeat();
    else stop();
  }, [available, repeat, stop, text]);

  const playOnce = useCallback((word: string, slowFirst = false) => {
    if (available) apply({ id, text: word, once: true, slowFirst, sharedSample: !bundled, settings: defaultVoiceSettings }, true);
  }, [apply, available, bundled, id]);

  return { available, repeat, playOnce, stop, playing, track, error };
}

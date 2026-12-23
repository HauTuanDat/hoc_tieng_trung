import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Asset } from 'expo-asset';
import { createAudioPlayer, preload, clearPreloadedSource, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';
import { BASIC_AUDIO } from '../../data/basicCourseAudio';
import { speakChinese, stopSpeech } from '../../utils/speech';
import type { VoiceSettings } from './basicTrainingProgress';

type VoicePlan = {
  id: string; text: string; once?: boolean; settings: VoiceSettings;
  sharedSample?: boolean; slowFirst?: boolean; tracks?: readonly string[]; startTrack?: number;
};
type State = { playing: boolean; voice: 'female' | 'male'; error: boolean; track: number };
const idle: State = { playing: false, voice: 'female', error: false, track: 0 };

function voiceIndex(settings: VoiceSettings, take: number) {
  return settings.voice === 'male' || (settings.voice === 'alternate' && take % 2 === 1) ? 1 : 0;
}

function playAsset(source: number | undefined, text: string, rate: number | undefined, slow: boolean, started: () => void, ended: () => void, failed: () => void) {
  if (source === undefined) {
    let began = false;
    return speakChinese(text, slow, rate, undefined, playing => {
      if (playing && !began) {
        began = true;
        started();
      } else if (!playing) {
        if (began) ended();
        else failed();
      }
    });
  }
  stopSpeech();
  if (Platform.OS === 'web' && typeof Audio !== 'undefined') {
    const media = new Audio(Asset.fromModule(source).uri);
    media.playbackRate = rate ?? 1;
    media.preservesPitch = true;
    media.onplaying = started;
    media.onended = ended;
    media.onerror = failed;
    void media.play().catch(failed);
    return () => {
      media.onplaying = media.onended = media.onerror = null;
      media.pause();
      media.removeAttribute('src');
      media.load();
    };
  }
  let player: AudioPlayer | undefined;
  let subscription: { remove(): void } | undefined;
  try {
    player = createAudioPlayer(source, { updateInterval: 100 });
    player.shouldCorrectPitch = true;
    player.setPlaybackRate(rate ?? 1);
    subscription = player.addListener('playbackStatusUpdate', status => {
      if (status.didJustFinish) ended();
      else if (status.playing) started();
    });
    player.play();
  } catch {
    subscription?.remove();
    subscription = undefined;
    player?.remove();
    player = undefined;
    failed();
  }
  return () => {
    subscription?.remove();
    player?.remove();
  };
}

export function useTrainingAudio() {
  const [state, setState] = useState<State>(idle);
  const controller = useRef<{ key: string; cancel: () => void } | null>(null);
  const release = useCallback(() => {
    const current = controller.current;
    controller.current = null;
    current?.cancel();
  }, []);
  const stop = useCallback(() => {
    release();
    setState(idle);
  }, [release]);
  useLayoutEffect(() => release, [release]);

  const apply = useCallback((plan?: VoicePlan, force = false) => {
    if (!plan) {
      stop();
      return;
    }
    const key = JSON.stringify([plan.id, plan.text, plan.tracks, plan.startTrack, plan.once, plan.slowFirst,
      plan.sharedSample, plan.settings.voice, plan.settings.rate, plan.settings.cycle]);
    if (!force && controller.current?.key === key) return;
    release();
    let alive = true;
    let take = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let dispose: (() => void) | undefined;
    const clear = () => {
      clearTimeout(timer);
      const cleanup = dispose;
      dispose = undefined;
      cleanup?.();
    };
    controller.current = { key, cancel: () => { alive = false; clear(); } };

    const play = () => {
      if (!alive) return;
      const selection = voiceIndex(plan.settings, take);
      const slow = !!plan.slowFirst && take === 0;
      const track = plan.tracks?.length ? ((plan.startTrack ?? 0) + take) % plan.tracks.length : 0;
      const text = plan.tracks?.[track] ?? plan.text;
      take++;
      const voice = selection === 0 ? 'female' : 'male';
      const source = plan.sharedSample && slow ? undefined : BASIC_AUDIO[text]?.[selection];
      let startTime: number | undefined;
      let ended = false;
      setState({ voice, track, playing: false, error: false });

      const failed = () => {
        if (!alive || ended) return;
        ended = true;
        clear();
        setState({ voice, track, playing: false, error: true });
      };
      const finished = () => {
        if (!alive || ended) return;
        ended = true;
        clear();
        setState({ voice, track, playing: false, error: false });
        if (!plan.once) {
          const elapsed = Date.now() - (startTime ?? Date.now());
          timer = setTimeout(play, Math.max(0, plan.settings.cycle * 1000 - elapsed));
        }
      };
      const started = () => {
        if (!alive || ended || startTime !== undefined) return;
        startTime = Date.now();
        clearTimeout(timer);
        timer = setTimeout(failed, 14_000);
        setState({ voice, track, playing: true, error: false });
      };

      timer = setTimeout(failed, 2400);
      try {
        const rate = plan.sharedSample ? (source === undefined ? undefined : 1) : plan.settings.rate;
        const cleanup = playAsset(source, text, rate, slow, started, finished, failed);
        if (alive && !ended) dispose = cleanup;
        else cleanup();
      } catch {
        failed();
      }
    };
    play();
  }, [release, stop]);

  return { ...state, apply, stop };
}

export function useUpcomingAudio(text: string | undefined, settings: VoiceSettings, enabled: boolean) {
  const source = text && enabled ? BASIC_AUDIO[text]?.[voiceIndex(settings, 0)] : undefined;
  useEffect(() => {
    if (source === undefined) return;
    let expired = false;
    const clear = () => { void Promise.resolve(clearPreloadedSource(source)).catch(() => {}); };
    void Promise.resolve(preload(source, { preferredForwardBufferDuration: 3 })).then(() => {
      if (expired) clear();
    }).catch(() => {});
    return () => {
      expired = true;
      clear();
    };
  }, [source]);
}

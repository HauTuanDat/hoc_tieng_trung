import { useCallback, useEffect, useRef, useState } from 'react';
import { Asset } from 'expo-asset';
import { createAudioPlayer, preload, clearPreloadedSource, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';
import { BASIC_AUDIO } from '../../data/basicCourseAudio';
import { speakChinese, stopSpeech } from '../../utils/speech';
import type { VoiceSettings } from './basicTrainingProgress';

type VoicePlan = { id: string; text: string; once?: boolean; settings: VoiceSettings };
type State = { playing: boolean; voice: 'female' | 'male'; error: boolean };
const idle: State = { playing: false, voice: 'female', error: false };

function voiceIndex(settings: VoiceSettings, take: number) {
  return settings.voice === 'male' || (settings.voice === 'alternate' && take % 2 === 1) ? 1 : 0;
}

function playAsset(source: number | undefined, text: string, rate: number, started: () => void, ended: () => void, failed: () => void) {
  if (source === undefined) {
    let began = false;
    speakChinese(text, false, rate, undefined, playing => {
      if (playing && !began) {
        began = true;
        started();
      } else if (!playing) {
        if (began) ended();
        else failed();
      }
    });
    return stopSpeech;
  }
  if (Platform.OS === 'web' && typeof Audio !== 'undefined') {
    const media = new Audio(Asset.fromModule(source).uri);
    media.playbackRate = rate;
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
    player.setPlaybackRate(rate);
    subscription = player.addListener('playbackStatusUpdate', status => {
      if (status.didJustFinish) ended();
      else if (status.playing) started();
    });
    player.play();
  } catch {
    player?.remove();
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
  useEffect(() => release, [release]);

  const apply = useCallback((plan?: VoicePlan, force = false) => {
    if (!plan) {
      stop();
      return;
    }
    const key = JSON.stringify([plan.id, plan.text, plan.once, plan.settings.voice, plan.settings.rate, plan.settings.cycle]);
    if (!force && controller.current?.key === key) return;
    release();
    stopSpeech();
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
      const selection = voiceIndex(plan.settings, take++);
      const voice = selection === 0 ? 'female' : 'male';
      const source = BASIC_AUDIO[plan.text]?.[selection];
      let startTime: number | undefined;
      let ended = false;
      setState({ voice, playing: false, error: false });

      const failed = () => {
        if (!alive || ended) return;
        ended = true;
        clear();
        setState({ voice, playing: false, error: true });
      };
      const finished = () => {
        if (!alive || ended) return;
        ended = true;
        clear();
        setState({ voice, playing: false, error: false });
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
        setState({ voice, playing: true, error: false });
      };

      timer = setTimeout(failed, 2400);
      const cleanup = playAsset(source, plan.text, plan.settings.rate, started, finished, failed);
      if (alive && !ended) dispose = cleanup;
      else cleanup();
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

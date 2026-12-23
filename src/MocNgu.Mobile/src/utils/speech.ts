import { Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { createAudioPlayer, AudioPlayer } from 'expo-audio';
import {
  HSK1_AUDIO_HEX_SET,
  HSK1_SENTENCE_AUDIO_MAP,
} from '../data/hsk1AudioManifest';
import { getMediaBaseUrls } from '../services/storageAndClient';

let speakingActive = false;
let sharedNativePlayer: AudioPlayer | null = null;
let sharedWebAudio: HTMLAudioElement | null = null;
let playbackId = 0;
let nativePlaybackListener: { remove(): void } | undefined;
let onPlaybackChange: ((playing: boolean) => void) | undefined;

function utf8ToHex(input: string): string {
  const clean = input.trim().normalize('NFC');
  if (typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(clean);
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
  }
  return encodeURIComponent(clean)
    .replace(/%/g, '')
    .toLowerCase();
}

export const SENTENCE_SPEECH_RATE = 0.7;
export const LISTENING_SPEECH_RATE = 0.9;

let listeningVoice: string | undefined;
let loadingVoice = false;

// Discover voices in the background so playback also works while the
// browser or device is still populating its voice list.
export function prepareListeningVoice() {
  if (listeningVoice || loadingVoice) return;
  loadingVoice = true;
  void Speech.getAvailableVoicesAsync().then(voices => {
    const mandarin = voices.filter(v => /^(?:zh|cmn)(?:[-_]Hans)?(?:[-_]CN)?$/i.test(v.language));
    const preferred = mandarin.find(v => v.quality === Speech.VoiceQuality.Enhanced)
      ?? mandarin.find(v => /natural|neural|自然/i.test(v.name))
      ?? mandarin[0];
    listeningVoice = preferred?.identifier;
  }).catch(() => {}).finally(() => { loadingVoice = false; });
}

export function listeningSpeechOptions(rate = LISTENING_SPEECH_RATE): Speech.SpeechOptions {
  return { language: 'zh-CN', rate, pitch: 1, voice: listeningVoice };
}

export interface ResolvedSampleAudio {
  primaryUrl: string;
  fallbackUrl: string | null;
  adjustRate: number;
}

export function resolveSampleAudioUrl(
  rawText: string,
  slow = false,
  rateOverride?: number
): ResolvedSampleAudio | null {
  const trimmed = (rawText || '').replace(/[0-9]+$/, '').trim().normalize('NFC');
  if (!trimmed) return null;

  // Strip parenthetical secondary form e.g. "哪里 (哪儿)" -> "哪里"
  const head = trimmed.includes('(')
    ? trimmed.split('(')[0].trim()
    : trimmed.includes('（')
    ? trimmed.split('（')[0].trim()
    : trimmed;

  const hex = utf8ToHex(head);
  const { primary, fallback } = getMediaBaseUrls();
  const hasOverride = typeof rateOverride === 'number';

  if (HSK1_AUDIO_HEX_SET.has(hex)) {
    const file = !hasOverride && slow ? `${hex}_slow.wav` : `${hex}.wav`;
    return {
      primaryUrl: `${primary}/vocab-media/audio/hsk1/${file}`,
      fallbackUrl: fallback
        ? `${fallback}/vocab-media/audio/hsk1/${file}`
        : null,
      adjustRate: hasOverride ? rateOverride : 1.0,
    };
  }

  const sentKey = HSK1_SENTENCE_AUDIO_MAP.get(trimmed);
  if (sentKey) {
    return {
      primaryUrl: `${primary}/vocab-media/audio/hsk1/${sentKey}.wav`,
      fallbackUrl: fallback
        ? `${fallback}/vocab-media/audio/hsk1/${sentKey}.wav`
        : null,
      adjustRate: hasOverride ? rateOverride : slow ? 0.72 : 1.0,
    };
  }

  return null;
}

export function hasRealSampleAudio(rawText: string): boolean {
  return resolveSampleAudioUrl(rawText, false) !== null;
}

function speakFallbackTts(
  clean: string,
  slow: boolean,
  rateOverride?: number,
  voice?: string,
  request = playbackId,
): void {
  if (request !== playbackId) return;
  speakingActive = true;
  const ended = () => {
    if (request !== playbackId) return;
    speakingActive = false;
    finishPlayback();
  };
  try {
    Speech.speak(clean, {
      language: 'zh-CN',
      voice,
      rate: typeof rateOverride === 'number' ? rateOverride : slow ? 0.62 : 0.92,
      pitch: 1.0,
      onStart: () => { if (request === playbackId) onPlaybackChange?.(true); },
      onDone: ended,
      onStopped: ended,
      onError: ended,
    });
  } catch {
    ended();
  }
}

function finishPlayback() {
  nativePlaybackListener?.remove();
  nativePlaybackListener = undefined;
  const notify = onPlaybackChange;
  onPlaybackChange = undefined;
  notify?.(false);
}

function releaseWebAudio() {
  if (!sharedWebAudio) return;
  const audio = sharedWebAudio;
  sharedWebAudio = null;
  audio.onerror = audio.onplaying = audio.onended = null;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
}

export function stopSpeech(): void {
  playbackId++;
  finishPlayback();
  if (speakingActive) {
    speakingActive = false;
    void Speech.stop().catch(() => {});
  }
  releaseWebAudio();
  if (sharedNativePlayer) {
    try {
      sharedNativePlayer.pause();
    } catch {
      // Ignore
    }
  }
}

export function speakChinese(
  text: string,
  slow = false,
  rateOverride?: number,
  voice?: string,
  onPlayingChange?: (playing: boolean) => void,
): () => void {
  const clean = (text || '').replace(/[0-9]+$/, '').trim();
  if (!clean) return () => {};

  stopSpeech();
  const request = playbackId;
  const cancel = () => {
    if (request === playbackId) stopSpeech();
  };
  onPlaybackChange = onPlayingChange;

  const sample = resolveSampleAudioUrl(clean, slow, rateOverride);
  const playTts = () => speakFallbackTts(clean, slow, rateOverride, voice, request);
  if (!sample) {
    playTts();
    return cancel;
  }

  // Web HTML5 Audio playback with instant fallback
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const AudioCtor = window.Audio;
    if (AudioCtor) {
      const tryPlayUrl = (url: string, nextUrl: string | null) => {
        if (request !== playbackId) return;
        try {
          const audio = new AudioCtor(url);
          sharedWebAudio = audio;
          audio.playbackRate = sample.adjustRate;
          audio.preservesPitch = true;
          const fallback = () => {
            if (request !== playbackId || sharedWebAudio !== audio) return;
            releaseWebAudio();
            if (nextUrl) tryPlayUrl(nextUrl, null);
            else playTts();
          };
          audio.onplaying = () => {
            if (request === playbackId) onPlaybackChange?.(true);
          };
          audio.onended = () => {
            if (request !== playbackId) return;
            releaseWebAudio();
            finishPlayback();
          };
          audio.onerror = fallback;
          void audio.play().catch(fallback);
        } catch {
          releaseWebAudio();
          playTts();
        }
      };
      tryPlayUrl(sample.primaryUrl, sample.fallbackUrl);
      return cancel;
    }
  }

  // Native iOS / Android playback via expo-audio (audible even on iOS Silent Mode & Android without zh-CN TTS)
  try {
    if (!sharedNativePlayer) {
      sharedNativePlayer = createAudioPlayer({ uri: sample.primaryUrl });
    } else {
      sharedNativePlayer.replace({ uri: sample.primaryUrl });
    }
    try {
      (sharedNativePlayer as any).shouldCorrectPitch = true;
    } catch {
      // Ignore if unsupported by platform build
    }
    if (sample.adjustRate !== 1.0) {
      sharedNativePlayer.setPlaybackRate(sample.adjustRate);
    } else {
      sharedNativePlayer.setPlaybackRate(1.0);
    }
    if (onPlayingChange) {
      nativePlaybackListener = sharedNativePlayer.addListener('playbackStatusUpdate', status => {
        if (request !== playbackId) return;
        if (status.didJustFinish) finishPlayback();
        else if (status.playing) onPlaybackChange?.(true);
      });
    }
    sharedNativePlayer.play();
  } catch {
    nativePlaybackListener?.remove();
    nativePlaybackListener = undefined;
    playTts();
  }
  return cancel;
}

export function speakChineseAtRate(text: string, rate: number): void {
  speakChinese(text, rate < 0.9, rate);
}

export function speakListeningChinese(text: string, rate = LISTENING_SPEECH_RATE): void {
  speakChinese(text, false, rate, listeningVoice);
}

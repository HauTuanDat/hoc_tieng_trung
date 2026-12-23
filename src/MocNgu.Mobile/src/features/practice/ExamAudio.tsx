import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import * as Speech from 'expo-speech';
import { SpeakerIcon } from '../../components/Icons';
import { listeningSpeechOptions, prepareListeningVoice, stopSpeech } from '../../utils/speech';
import { green, s } from './examStyles';

// Only one clip is allowed to own the synthesizer, including in the review list.
let activeStop: (() => void) | undefined;
export function stopExamAudio() {
  activeStop?.();
}

export function ExamAudio({ text, label = 'Nghe câu hỏi', remaining, onListen, auto, onFinish, preview }: {
  text: string; label?: string; remaining?: number; onListen?: () => void; auto?: boolean; preview?: boolean; onFinish?: () => void;
}) {
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => {
    prepareListeningVoice();
    const sub = AppState.addEventListener('change', state => {
      setForeground(state === 'active');
      if (state !== 'active') cancel.current?.();
    });
    return () => { sub.remove(); cancel.current?.(); };
  }, [text]);

  async function play() {
    if (cancel.current) { cancel.current(); return; }
    if (remaining === 0) return;
    stopExamAudio();
    stopSpeech();
    let alive = true;
    let charged = false;
    let timer: ReturnType<typeof setTimeout>;
    const end = (error = false) => {
      if (!alive) return;
      alive = false;
      clearTimeout(timer);
      cancel.current = null;
      activeStop = undefined;
      setPlaying(false);
      setFailed(error);
    };
    const abort = () => {
      end();
      void Speech.stop().catch(() => {});
    };
    activeStop = cancel.current = abort;
    setFailed(false);
    setPlaying(true);
    const charge = () => {
      if (alive && !charged) {
        charged = true;
        onListen?.();
      }
    };
    const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
    const speak = (i: number) => {
      if (!alive) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        end(true);
        void Speech.stop().catch(() => {});
      }, 10000 + lines[i].length * 900);
      try {
        Speech.speak(lines[i], {
          ...listeningSpeechOptions(),
          onError: () => end(true),
          onStopped: () => end(),
          onDone: () => {
            if (!alive) return;
            if (i + 1 === lines.length) {
              charge();
              end();
              onFinish?.();
            }
            else speak(i + 1);
          },
        });
      } catch { end(true); }
    };
    try {
      await Speech.stop();
      if (lines.length) speak(0);
      else end(true);
    } catch { end(true); }
  }
  const startAuto = useEffectEvent(() => { if (!cancel.current) void play(); });
  useEffect(() => {
    if (!auto || !foreground || remaining === 0 || failed) return;
    const timer = setTimeout(() => startAuto(), 950);
    return () => clearTimeout(timer);
  }, [auto, remaining, foreground, failed, text]);
  const locked = (!playing && remaining === 0) || (auto && !failed);
  const title = auto && !failed ? (playing ? 'Đang phát…' : remaining === 0 ? 'Đã phát xong' : 'Sắp phát…') : playing ? 'Dừng phát' : failed ? 'Thử phát lại' : locked ? 'Đã hết lượt nghe'
    : label + (remaining === undefined ? '' : ' · Còn ' + remaining + ' lượt');
  const color = preview ? green : '#1E5499';
  return <View style={{ gap: 7 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={locked}
      onPress={() => void play()} style={({ pressed }) => [s.sound, preview && s.preview, locked && s.disabled, pressed && s.pressed]}>
      <SpeakerIcon size={22} color={color} />
      <Text style={[s.accent, { color, flexShrink: 1 }]}>{title}</Text>
    </Pressable>
    {failed && <Text accessibilityRole="alert" style={s.bad}>Không phát được tiếng Trung. Kiểm tra âm lượng và giọng đọc Quan thoại của thiết bị rồi thử lại.</Text>}
  </View>;
}

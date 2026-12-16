import * as Speech from 'expo-speech';

let speakingActive = false;

export function speakChinese(text: string, slow = false): void {
  const clean = text.trim();
  if (!clean) return;
  if (speakingActive) {
    Speech.stop();
  }
  speakingActive = true;
  Speech.speak(clean, {
    language: 'zh-CN',
    rate: slow ? 0.62 : 0.92,
    pitch: 1.0,
    onStart: () => {
      speakingActive = true;
    },
    onDone: () => {
      speakingActive = false;
    },
    onStopped: () => {
      speakingActive = false;
    },
    onError: () => {
      speakingActive = false;
    },
  });
}

export function stopSpeech(): void {
  if (!speakingActive) return;
  speakingActive = false;
  Speech.stop();
}

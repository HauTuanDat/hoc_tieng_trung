import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { CloseIcon, SpeakerIcon } from '../../components/Icons';
import { recordSkillActivity } from '../../services/api';
import type { UserProfile } from '../../types';
import { matchesGuidedStroke, measurePathLength, parseSvgPathPoints, pointsToSvgPolyline, type Point2D } from '../../utils/handwritingEval';
import { speakChinese, stopSpeech } from '../../utils/speech';
import { HandwritingPracticeView, type GuidedStrokeHint } from './HandwritingPracticeView';
import { getResponsiveCanvasSize, practiceStyles } from './practiceStyles';
import { strokeDuration, writingStrokes, type WritingMode } from './translationWriting';
import license from '../../data/writingLicense.json';

const violet = '#6236C9';

function Button({ label, press, primary, disabled }: {
  label: string; press: () => void; primary?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }}
    disabled={disabled} onPress={press}
    style={({ pressed }) => [s.button, primary && s.active, (pressed || disabled) && { opacity: 0.5 }]}>
    <Text style={[s.buttonText, primary && s.white]}>{label}</Text>
  </Pressable>;
}

function StrokeDemo({ strokes }: { strokes: Point2D[][] }) {
  const size = getResponsiveCanvasSize(useWindowDimensions().width);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const startFraction = useRef(0);
  const paths = useMemo(() => strokes.map(pointsToSvgPolyline), [strokes]);
  const current = strokes[index];
  const length = measurePathLength(current);
  const finished = index === strokes.length - 1 && progress === 1;

  useEffect(() => {
    if (!playing) return;
    const duration = strokeDuration(current);
    const start = Date.now() - startFraction.current * duration;
    const timer = setInterval(() => {
      const elapsed = Date.now() - start;
      const fraction = Math.min(1, elapsed / duration);
      startFraction.current = fraction;
      setProgress(fraction);
      if (elapsed < duration + 220) return;
      clearInterval(timer);
      if (index === strokes.length - 1) {
        setPlaying(false);
      } else {
        startFraction.current = 0;
        setProgress(0);
        setIndex(index + 1);
      }
    }, 32);
    return () => clearInterval(timer);
  }, [current, index, playing, strokes.length]);

  function seek(next: number, play = false) {
    setPlaying(play);
    setIndex(next);
    startFraction.current = play ? 0 : 1;
    setProgress(startFraction.current);
  }
  return <View style={s.center}>
    <Text style={s.sub}>Nét {index + 1}/{strokes.length} · Bắt đầu từ chấm cam</Text>
    <View style={[practiceStyles.mizigeOuter, { width: size, height: size }]}>
      <Svg width="100%" height="100%" viewBox="0 0 240 240">
        <Path d="M0 120H240 M120 0V240 M0 0L240 240 M240 0L0 240"
          stroke="#D5DDD9" strokeDasharray="5,5" strokeWidth={1} />
        {paths.map((d, i) => <Path key={i} d={d} fill="none" stroke={i < index ? '#192D2A' : '#DAE1DE'}
          strokeLinecap="round" strokeLinejoin="round" strokeWidth={8} />)}
        <Path d={paths[index]} fill="none" stroke={violet} strokeWidth={8}
          strokeLinecap="round" strokeLinejoin="round"
          strokeDasharray={[length, length]} strokeDashoffset={length * (1 - progress)} />
        <Circle cx={current[0].x} cy={current[0].y} r={5} fill="#EA622C" stroke="#FFF" strokeWidth={1.5} />
      </Svg>
    </View>
    <View style={s.row}>
      <Button label="Nét trước" disabled={index === 0} press={() => seek(index - 1)} />
      <Button label={playing ? 'Tạm dừng' : finished ? 'Xem lại' : 'Phát tiếp'}
        primary press={() => !playing && finished ? seek(0, true) : setPlaying(!playing)} />
      <Button label="Nét sau" disabled={index === strokes.length - 1} press={() => seek(index + 1)} />
    </View>
  </View>;
}

export interface WritingTarget {
  chars: string[];
  mode: WritingMode;
}

export function TranslationWritingModal({ target, user, onClose }: {
  target: WritingTarget; user: UserProfile; onClose: () => void;
}) {
  const { chars } = target;
  const [mode, setMode] = useState(target.mode);
  const [index, setIndex] = useState(0);
  const [ink, setInk] = useState<Record<number, string[]>>({});
  const [feedback, setFeedback] = useState<GuidedStrokeHint | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [guide, setGuide] = useState(true);
  const [showLicense, setShowLicense] = useState(false);
  const recorded = useRef(new Set<number>());
  const char = chars[index];
  const strokes = useMemo(() => writingStrokes(char), [char]);
  const paths = ink[index] ?? [];
  const guided = strokes.length > 0;
  const done = guided && paths.length === strokes.length;
  const page = Math.floor(index / 6) * 6;
  const last = index === chars.length - 1;
  const word = { hanzi: char, meaning: '', pinyin: '' };
  useEffect(() => () => { stopSpeech(); }, []);

  function select(i: number) {
    stopSpeech();
    setFeedback(null);
    setDrawing(false);
    setIndex(i);
  }

  function changePaths(next: string[]) {
    setInk(prev => ({ ...prev, [index]: next }));
    setFeedback(null);
  }

  function finishStroke(path: string) {
    if (done) return;
    if (guided) {
      const check = matchesGuidedStroke(parseSvgPathPoints(path), strokes[paths.length]);
      if (!check.ok) {
        setFeedback({ ok: false, text: guide ? check.hint : 'Nét chưa đúng. Bạn có thể bật “Hiện mẫu” để xem gợi ý.' });
        return;
      }
    }
    changePaths([...paths, path]);
    if (guided && paths.length + 1 === strokes.length) {
      speakChinese(char, false);
      if (!recorded.current.has(index)) {
        recorded.current.add(index);
        void recordSkillActivity(user, 'Handwriting', 1, 1, 'guided:' + char + ':100');
      }
    }
  }

  return <Modal visible animationType="slide" onRequestClose={onClose}>
    <SafeAreaView style={s.root}>
      <View style={s.top}>
        <Text style={s.title}>Viết chữ Hán</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng và trở lại bản dịch"
          onPress={onClose} style={s.icon}><CloseIcon size={20} color="#17253A" /></Pressable>
      </View>
      <ScrollView scrollEnabled={!drawing} keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
        <View style={s.row}>
          <Button label="Xem cách viết" primary={mode === 'demo'} press={() => setMode('demo')} />
          <Button label="Luyện viết" primary={mode === 'practice'} press={() => setMode('practice')} />
        </View>
        <View style={s.center}>
          <Pressable accessibilityRole="button" accessibilityLabel={'Nghe chữ ' + char}
            style={s.listen} onPress={() => speakChinese(char, false)}>
            <Text style={s.glyph}>{char}</Text>
            <SpeakerIcon size={18} color={violet} />
            <Text style={s.sub}>Chữ {index + 1}/{chars.length}</Text>
          </Pressable>
          {chars.length > 1 && <View style={s.picker}>
            {chars.slice(page, page + 6).map((c, i) => {
              const position = page + i;
              const active = index === position;
              return <Pressable key={position} accessibilityRole="button" accessibilityState={{ selected: active }}
                accessibilityLabel={`Chữ ${position + 1}, ${c}`} onPress={() => select(position)}
                style={[s.tile, active && s.active]}>
                <Text style={[s.tileText, active && s.white]}>{c}</Text>
              </Pressable>;
            })}
          </View>}
        </View>

        {!guided && <Text style={s.sub}>Chưa có mẫu từng nét cho chữ {char}. Bạn có thể viết tự do theo chữ mờ.</Text>}
        {mode === 'demo' && guided ? (
          <StrokeDemo key={index} strokes={strokes} />
        ) : mode === 'demo' ? (
          <Text style={s.largeGlyph}>{char}</Text>
        ) : <>
          <HandwritingPracticeView key={index} embedded writeSubMode={guided ? 'guided' : 'lesson'}
            currentWriteWord={{ ...word, id: 0, learned: false }} currentGuidedSpec={{ ...word, strokes }}
            writeChars={[char]} charIdx={0} activeWriteChar={char}
            strokes={paths} guidedStrokeIdx={paths.length} showGuide={guide}
            expectedStrokeCount={guided ? strokes.length : null} writeEval={null}
            guidedHint={done ? { ok: true, text: 'Bạn đã viết đúng chữ ' + char + '!' } : feedback}
            onSelectLessonChar={() => {}} onClearStrokes={() => changePaths([])}
            onUndoStroke={() => changePaths(paths.slice(0, -1))}
            onTouchStart={() => setDrawing(true)} onTouchEnd={() => setDrawing(false)}
            onStrokeFinished={finishStroke} />
          <View style={s.row}>
            <Button label="Hoàn tác" disabled={!paths.length} press={() => changePaths(paths.slice(0,-1))} />
            <Button label="Viết lại" press={() => changePaths([])} />
            <Button label={guide ? 'Ẩn mẫu' : 'Hiện mẫu'} press={() => { setFeedback(null); setGuide(!guide); }} />
          </View>
        </>}
        {mode === 'demo' && <Button label={'Luyện viết chữ ' + char} primary press={() => setMode('practice')} />}
        <View style={s.row}>
          {chars.length > 1 && <Button label="Chữ trước" disabled={!index} press={() => select(index - 1)} />}
          <Button label={last ? 'Về bản dịch' : 'Chữ tiếp theo'} primary={mode === 'practice'}
            press={last ? onClose : () => select(index + 1)} />
        </View>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showLicense }}
          onPress={() => setShowLicense(!showLicense)}>
          <Text style={s.credit}>Dữ liệu nét chữ · Hanzi Writer / Arphic · Giấy phép</Text>
        </Pressable>
        {showLicense && <Text selectable style={s.sub}>{license.notice + '\n\n' + license.license}</Text>}
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FAFAFE' },
  top: { paddingHorizontal: 18, paddingVertical: 8, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#E6E4F2' },
  title: { fontSize: 19, fontWeight: '800', color: '#182137' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 16, gap: 14 },
  center: { alignItems: 'center', gap: 10 },
  row: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
  button: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 46, paddingHorizontal: 5, paddingVertical: 9,
    borderRadius: 14, backgroundColor: '#EEE9FE', alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 14, fontWeight: '700', textAlign: 'center', color: '#5125B3' },
  active: { backgroundColor: violet },
  white: { color: 'white' },
  listen: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  glyph: { fontSize: 33, fontWeight: '600', color: '#132C2A' },
  largeGlyph: { fontSize: 138, textAlign: 'center', color: '#132C2A' },
  sub: { fontSize: 14, lineHeight: 21, color: '#4B566E', textAlign: 'center' },
  picker: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 6 },
  tile: { width: 42, minHeight: 44, borderRadius: 12, backgroundColor: '#EDEBF6', alignItems: 'center', justifyContent: 'center' },
  tileText: { fontSize: 22, fontWeight: '600', color: '#243644' },
  credit: { paddingVertical: 10, fontSize: 12, color: '#626981', textAlign: 'center' },
});

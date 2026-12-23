import React, { useEffect, useState } from 'react';
import {
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { HitSlop, Zen } from '../../theme';
import { VocabWord } from '../../types';
import { speakChinese } from '../../utils/speech';
import {
  GuidedCharacterSpec,
  HandwritingEvaluation,
  pointsToSvgPolyline,
} from '../../utils/handwritingEval';
import { ResetIcon, SpeakerIcon } from '../../components/Icons';
import {
  CANVAS_SIZE,
  getResponsiveCanvasSize,
  practiceStyles as styles,
} from './practiceStyles';

export interface GuidedStrokeHint {
  ok: boolean;
  text: string;
}

export interface HandwritingPracticeViewProps {
  embedded?: boolean;
  writeSubMode: 'lesson' | 'guided';
  currentWriteWord: VocabWord;
  writeChars: string[];
  charIdx: number;
  guidedStrokeIdx: number;
  currentGuidedSpec: GuidedCharacterSpec;
  activeWriteChar: string;
  expectedStrokeCount: number | null;
  strokes: string[];
  showGuide: boolean;
  writeEval: HandwritingEvaluation | null;
  guidedHint: GuidedStrokeHint | null;
  onSelectLessonChar: (idx: number) => void;
  onUndoStroke: () => void;
  onClearStrokes: () => void;
  onTouchStart: () => void;
  onTouchEnd: () => void;
  onStrokeFinished: (finishedPath: string) => void;
}

type PadHandlers = Pick<HandwritingPracticeViewProps, 'onTouchStart' | 'onTouchEnd' | 'onStrokeFinished'> & { canvasSize: number };

// One responder per pad. Gesture state stays local to that responder for the
// full stroke even when the parent updates feedback or changes orientation.
function createPad(initial: PadHandlers, setCurrentStroke: (path: string) => void) {
  let handlers = initial;
  let activePath = '';
  let lastRawPt: { x: number; y: number } | null = null;
  let rafId: number | null = null;
  const toLogicalCoord = (rawX: number, rawY: number) => {
    const scale = CANVAS_SIZE / Math.max(1, handlers.canvasSize);
    const nx = Math.max(0, Math.min(CANVAS_SIZE, rawX * scale));
    const ny = Math.max(0, Math.min(CANVAS_SIZE, rawY * scale));
    return { nx, ny };
  };

  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (evt) => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      handlers.onTouchStart();
      const { locationX, locationY } = evt.nativeEvent;
      lastRawPt = { x: locationX, y: locationY };
      const { nx, ny } = toLogicalCoord(locationX, locationY);
      const startCmd = `M ${nx.toFixed(1)} ${ny.toFixed(1)}`;
      activePath = startCmd;
      setCurrentStroke(startCmd);
    },
    onPanResponderMove: (evt) => {
      const { locationX, locationY } = evt.nativeEvent;
      const prev = lastRawPt;
      // 60fps low-RAM filter: ignore micro-jitter < 2px
      if (
        prev &&
        Math.hypot(locationX - prev.x, locationY - prev.y) < 2
      ) {
        return;
      }
      lastRawPt = { x: locationX, y: locationY };
      const { nx, ny } = toLogicalCoord(locationX, locationY);
      activePath = `${activePath} L ${nx.toFixed(
        1
      )} ${ny.toFixed(1)}`;

      // Coalesce React re-renders to animation frame rate (<= 60fps)
      if (rafId === null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          setCurrentStroke(activePath);
        });
      }
    },
    onPanResponderRelease: (evt) => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      const { locationX, locationY } = evt.nativeEvent;
      const prev = lastRawPt;
      if (
        activePath &&
        prev &&
        Math.hypot(locationX - prev.x, locationY - prev.y) >= 0.5
      ) {
        const { nx, ny } = toLogicalCoord(locationX, locationY);
        activePath = `${activePath} L ${nx.toFixed(
          1
        )} ${ny.toFixed(1)}`;
      }
      if (activePath) {
        handlers.onStrokeFinished(activePath);
      }
      activePath = '';
      lastRawPt = null;
      setCurrentStroke('');
      handlers.onTouchEnd();
    },
    onPanResponderTerminate: () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (activePath) {
        handlers.onStrokeFinished(activePath);
      }
      activePath = '';
      lastRawPt = null;
      setCurrentStroke('');
      handlers.onTouchEnd();
    },
  });
  return {
    panHandlers: responder.panHandlers,
    configure(next: PadHandlers) { handlers = next; },
    dispose() {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
    },
  };
}

export function HandwritingPracticeView({
  embedded = false,
  writeSubMode,
  currentWriteWord,
  writeChars,
  charIdx,
  guidedStrokeIdx,
  currentGuidedSpec,
  activeWriteChar,
  expectedStrokeCount,
  strokes,
  showGuide,
  writeEval,
  guidedHint,
  onSelectLessonChar,
  onUndoStroke,
  onClearStrokes,
  onTouchStart,
  onTouchEnd,
  onStrokeFinished,
}: HandwritingPracticeViewProps) {
  const { width: screenWidth } = useWindowDimensions();
  const canvasSize = getResponsiveCanvasSize(screenWidth);

  const [currentStroke, setCurrentStroke] = useState<string>('');
  const [panResponder] = useState(() => createPad(
    { canvasSize, onTouchStart, onTouchEnd, onStrokeFinished }, setCurrentStroke
  ));
  React.useLayoutEffect(() => {
    panResponder.configure({ canvasSize, onTouchStart, onTouchEnd, onStrokeFinished });
  }, [panResponder, canvasSize, onTouchStart, onTouchEnd, onStrokeFinished]);
  useEffect(() => () => panResponder.dispose(), [panResponder]);

  const displayPinyin =
    writeSubMode === 'guided'
      ? currentGuidedSpec.pinyin
      : currentWriteWord.pinyin;
  const displayMeaning =
    writeSubMode === 'guided'
      ? currentGuidedSpec.meaning
      : currentWriteWord.meaning;
  const audioText =
    writeSubMode === 'guided'
      ? currentGuidedSpec.hanzi
      : currentWriteWord.hanzi;

  const nextGuidedStroke =
    writeSubMode === 'guided'
      ? currentGuidedSpec.strokes[guidedStrokeIdx]
      : undefined;

  const canReset =
    strokes.length > 0 || writeEval !== null || guidedHint !== null;

  const subInstruction =
    writeSubMode === 'guided'
      ? guidedStrokeIdx >= currentGuidedSpec.strokes.length
        ? `Đã hoàn thành đủ ${currentGuidedSpec.strokes.length} nét chuẩn`
        : !showGuide
        ? `Viết nét ${guidedStrokeIdx + 1}/${currentGuidedSpec.strokes.length} theo trí nhớ`
        : `Kéo nét ${guidedStrokeIdx + 1}/${
            currentGuidedSpec.strokes.length
          } từ chấm cam theo đường đứt nét`
      : expectedStrokeCount
      ? `Viết chữ vào tâm ô Điền Tự Cách (${expectedStrokeCount} nét chuẩn)`
      : 'Viết từng nét cân đối vào tâm ô Điền Tự Cách';

  const renderFeedback = () => {
    if (writeSubMode === 'guided' && guidedHint) {
      return (
        <Text
          style={
            guidedHint.ok
              ? styles.writingFeedbackPass
              : styles.writingFeedbackWarn
          }
        >
          {guidedHint.ok ? `✓ ${guidedHint.text}` : guidedHint.text}
        </Text>
      );
    }

    if (writeSubMode === 'lesson' && writeEval) {
      if (writeEval.passed) {
        const strokeSummary = writeEval.expectedStrokes
          ? `Nét ${writeEval.drawnStrokes}/${writeEval.expectedStrokes} chuẩn đẹp`
          : `Đã viết ${writeEval.drawnStrokes} nét cân đối`;
        return (
          <Text style={styles.writingFeedbackPass}>
            ✓ {strokeSummary} · Điểm nét {writeEval.score}/100
          </Text>
        );
      }
      return (
        <Text style={styles.writingFeedbackWarn}>{writeEval.feedback}</Text>
      );
    }

    return (
      <Text style={styles.writingFeedbackNeutral}>
        {strokes.length > 0
          ? expectedStrokeCount
            ? `Đã viết ${strokes.length}/${expectedStrokeCount} nét`
            : `Đã viết ${strokes.length} nét`
          : 'Chạm và kéo ngón tay trong ô để viết'}
      </Text>
    );
  };

  return (
    <View style={[styles.writingContainer, embedded && { flex: 0 }]}>
      {/* Target Word Line + Optional Multi-Char Chips */}
      <View style={styles.writingPromptWrap}>
        {!embedded && <TouchableOpacity
          activeOpacity={0.76}
          style={styles.writingTargetTouch}
          hitSlop={HitSlop.sm}
          onPress={() => speakChinese(audioText, false)}
          accessibilityRole="button"
          accessibilityLabel={`Nghe phát âm ${audioText}, ${displayPinyin}, nghĩa là ${displayMeaning}`}
        >
          <Text style={styles.writingTargetHanzi}>{activeWriteChar}</Text>
          <Text style={styles.writingTargetMeta}>
            · {displayPinyin} ({displayMeaning})
          </Text>
          <SpeakerIcon size={17} color={Zen.primary} />
        </TouchableOpacity>}

        {!embedded && writeSubMode === 'lesson' && writeChars.length > 1 ? (
          <View style={styles.charChipStrip}>
            {writeChars.map((ch, idx) => {
              const active = idx === charIdx;
              return (
                <TouchableOpacity
                  key={`${ch}-${idx}`}
                  activeOpacity={0.78}
                  hitSlop={HitSlop.sm}
                  style={[
                    styles.charIndexChip,
                    active && styles.charIndexChipActive,
                  ]}
                  onPress={() => onSelectLessonChar(idx)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Chữ ${idx + 1} trên ${
                    writeChars.length
                  }: ${ch}`}
                >
                  <Text
                    style={[
                      styles.charIndexChipText,
                      active && styles.charIndexChipTextActive,
                    ]}
                  >
                    {idx + 1}/{writeChars.length} · {ch}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        <Text style={styles.writingSubHint} numberOfLines={2}>
          {subInstruction}
        </Text>
      </View>

      {/* Responsive Warm-Paper Điền Tự Cách Canvas + Top-Right [↺] Button */}
      <View
        style={[
          styles.mizigeOuter,
          { width: canvasSize, height: canvasSize },
        ]}
      >
        <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg
              width={canvasSize}
              height={canvasSize}
              viewBox={`0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}`}
            >
              {/* Điền Tự Cách / Mi-Zi-Ge Guide Grid */}
              <Line
                x1={0}
                y1={CANVAS_SIZE / 2}
                x2={CANVAS_SIZE}
                y2={CANVAS_SIZE / 2}
                stroke="#D1DDD4"
                strokeWidth={1.2}
                strokeDasharray="5,5"
              />
              <Line
                x1={CANVAS_SIZE / 2}
                y1={0}
                x2={CANVAS_SIZE / 2}
                y2={CANVAS_SIZE}
                stroke="#D1DDD4"
                strokeWidth={1.2}
                strokeDasharray="5,5"
              />
              <Line
                x1={0}
                y1={0}
                x2={CANVAS_SIZE}
                y2={CANVAS_SIZE}
                stroke="#E1E8DF"
                strokeWidth={1}
                strokeDasharray="4,6"
              />
              <Line
                x1={CANVAS_SIZE}
                y1={0}
                x2={0}
                y2={CANVAS_SIZE}
                stroke="#E1E8DF"
                strokeWidth={1}
                strokeDasharray="4,6"
              />

              {embedded && writeSubMode === 'guided' && showGuide &&
                currentGuidedSpec.strokes.map((points, i) => (
                  <Path key={i} d={pointsToSvgPolyline(points)} stroke="#DBE2DF" strokeWidth={8}
                    strokeLinecap="round" strokeLinejoin="round" fill="none" />
                ))}
              {/* Guided Stroke Mode: Expected path + Coral Start Dot (Mockup 03B) */}
              {writeSubMode === 'guided' && showGuide && nextGuidedStroke ? (
                <>
                  <Path
                    d={pointsToSvgPolyline(nextGuidedStroke)}
                    stroke={Zen.primary}
                    strokeWidth={4.2}
                    strokeDasharray="7,5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                    opacity={0.75}
                  />
                  <Circle
                    cx={nextGuidedStroke[0].x}
                    cy={nextGuidedStroke[0].y}
                    r={7.5}
                    fill={Zen.coral}
                    stroke={Zen.surface}
                    strokeWidth={2}
                  />
                </>
              ) : null}

              {/* Completed Strokes */}
              {strokes.map((d, idx) => (
                <Path
                  key={idx}
                  d={d}
                  stroke={Zen.ink}
                  strokeWidth={10}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ))}

              {/* Active Stroke */}
              {currentStroke ? (
                <Path
                  d={currentStroke}
                  stroke={Zen.primary}
                  strokeWidth={10}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ) : null}
            </Svg>
          </View>

          {showGuide && !(embedded && writeSubMode === 'guided') ? (
            <View pointerEvents="none" style={styles.watermarkCenter}>
              <Text
                style={[
                  styles.watermarkChar,
                  { fontSize: Math.round(canvasSize * 0.67) },
                ]}
              >
                {activeWriteChar}
              </Text>
            </View>
          ) : null}
        </View>

        {!embedded && strokes.length > 0 && writeSubMode !== 'guided' && (
          <TouchableOpacity
            style={[styles.canvasResetBtn, { right: 56, width: 82 }]}
            onPress={onUndoStroke}
            accessibilityRole="button"
            accessibilityLabel="Hoàn tác nét cuối"
            hitSlop={HitSlop.md}
          >
            <Text style={{ color: Zen.ink, fontWeight: '700', fontSize: 13 }}>Hoàn tác</Text>
          </TouchableOpacity>
        )}
        {!embedded && <TouchableOpacity
          activeOpacity={0.75}
          disabled={!canReset}
          hitSlop={HitSlop.md}
          style={[
            styles.canvasResetBtn,
            !canReset && styles.canvasResetBtnIdle,
          ]}
          onPress={onClearStrokes}
          accessibilityRole="button"
          accessibilityLabel="Xóa tất cả nét"
        >
          <ResetIcon size={17} color={Zen.ink} />
        </TouchableOpacity>}
      </View>

      {/* Clean 1-Line Feedback below Canvas */}
      <View style={styles.writingFeedbackArea}>{renderFeedback()}</View>
    </View>
  );
}

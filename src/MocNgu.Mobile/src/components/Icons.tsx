import React from 'react';
import Svg, {
  Circle,
  G,
  Line,
  Path,
  Polyline,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import { Colors } from '../theme';

interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export function BrandLeafIcon({ size = 24, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function HomeIcon({ size = 22, color = Colors.textPrimary, strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function BookOpenIcon({ size = 22, color = Colors.textPrimary, strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M2 4h6.5a4 4 0 0 1 3.5 2.1A4 4 0 0 1 15.5 4H22v15h-6.5a3.5 3.5 0 0 0-3.5 2 3.5 3.5 0 0 0-3.5-2H2V4Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line x1="12" y1="6" x2="12" y2="21" stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

export function PracticeIcon({ size = 22, color = Colors.textPrimary, strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3L3 8l9 5 9-5-9-5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M3 13l9 5 9-5M3 17.5l9 4.5 9-4.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function MicIcon({ size = 22, color = Colors.textPrimary, strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="9"
        y="2"
        width="6"
        height="11"
        rx="3"
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Path
        d="M5 10a7 7 0 0 0 14 0M12 17v4M8.5 21h7"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function UserIcon({ size = 22, color = Colors.textPrimary, strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth={strokeWidth} />
      <Path
        d="M4.5 20a7.5 7.5 0 0 1 15 0"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function SpeakerIcon({ size = 18, color = Colors.primary, strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M11 5L6 9H2v6h4l5 4V5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M15.5 8.5a5 5 0 0 1 0 7M18.8 6a9 9 0 0 1 0 12"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PlayIcon({ size = 18, color = Colors.primary }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 4.5l13 7.5-13 7.5V4.5Z"
        fill={color}
        stroke={color}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function StopIcon({ size = 18, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="6" y="6" width="12" height="12" rx="2.5" fill={color} />
    </Svg>
  );
}

export function RetryIcon({ size = 18, color = '#FFFFFF', strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 12a9 9 0 1 0 3-6.7L3 8"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Polyline
        points="3 3 3 8 8 8"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CheckCircleIcon({ size = 18, color = Colors.primary }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="10" fill={color} />
      <Path
        d="M8 12.3l2.6 2.7L16.2 9.5"
        stroke="#FFFFFF"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function WarningIcon({ size = 18, color = Colors.amber }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Line x1="12" y1="9" x2="12" y2="13.5" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Circle cx="12" cy="17" r="1" fill={color} />
    </Svg>
  );
}

export function FlameIcon({ size = 20, color = Colors.terracotta }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2c0 0-6.5 6-6.5 11.8A6.5 6.5 0 0 0 12 20.5a6.5 6.5 0 0 0 6.5-6.7C18.5 8 12 2 12 2Z"
        fill={color}
        opacity={0.18}
      />
      <Path
        d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2.5-1-4 2.2 1 4 3 4 5.5a4 4 0 0 1-8 0c0-1.7.8-3.3 2-4.5 0 1.5.5 3.5.5 5.5ZM12 2s-7 6.5-7 12a7 7 0 0 0 14 0c0-5.5-7-12-7-12Z"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PenBrushIcon({ size = 18, color = Colors.primary }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3Z"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ArrowRightIcon({ size = 18, color = Colors.primary }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="5" y1="12" x2="19" y2="12" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Polyline
        points="12 5 19 12 12 19"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function HeadphonesIcon({ size = 20, color = Colors.primary, strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 18v-6a9 9 0 0 1 18 0v6"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3v5ZM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3v5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function GrammarListIcon({ size = 20, color = Colors.primary, strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="3" y1="6" x2="21" y2="6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="3" y1="12" x2="15" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="3" y1="18" x2="19" y2="18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function TargetIcon({ size = 20, color = Colors.primary, strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={strokeWidth} />
      <Circle cx="12" cy="12" r="5" stroke={color} strokeWidth={strokeWidth} />
      <Circle cx="12" cy="12" r="1.6" fill={color} />
    </Svg>
  );
}

/**
 * Mộc Ngữ Open-Book + Young Leaf Sprout Brand Mark (matches top-left logo in mockup)
 */
export function MocNguBookSproutIcon({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {/* Open Book Pages */}
      <Path
        d="M4 14.5C7.5 14.5 11.8 15.8 16 18.8V28.2C12 25.4 7.6 24.1 4 24.1V14.5Z"
        fill="#157A50"
      />
      <Path
        d="M28 14.5C24.5 14.5 20.2 15.8 16 18.8V28.2C20 25.4 24.4 24.1 28 24.1V14.5Z"
        fill="#1F9A65"
      />
      {/* Sprout Stem & Two Leaves */}
      <Path
        d="M16 18.5V9.5"
        stroke="#136F48"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <Path
        d="M16 12.5C16 8.2 11.6 5.2 7.8 6.2C7.8 10.4 11.6 13.1 16 12.5Z"
        fill="#2EB872"
      />
      <Path
        d="M16 11.2C16 6.8 20.5 3.8 24.4 4.8C24.4 9.2 20.4 11.8 16 11.2Z"
        fill="#49CC84"
      />
    </Svg>
  );
}

export function StarFilledIcon({
  size = 19,
  active = true,
}: {
  size?: number;
  active?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2.6l2.85 5.78 6.38.93-4.61 4.5 1.09 6.35L12 17.16l-5.71 3 1.09-6.35-4.61-4.5 6.38-.93L12 2.6Z"
        fill={active ? '#FBBF24' : 'none'}
        stroke={active ? '#D97706' : '#94A3B8'}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CalligraphyBrushIcon({
  size = 24,
  color = '#157A50',
  strokeWidth = 2,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M18.4 3.6a2.1 2.1 0 0 1 3 3L13.5 14.5l-3-3 7.9-7.9Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M10.5 11.5C8.5 12.2 7.2 13.8 7 15.8c-.2 1.7-1.5 2.7-3.2 3 1.6 1.2 4 1.5 5.8.5 1.8-.9 2.9-2.5 3.9-4.8l-3-3Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PuzzleIcon({
  size = 24,
  color = '#157A50',
  strokeWidth = 2,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M19.4 13a1.8 1.8 0 0 0 0-3.2V6.5A1.5 1.5 0 0 0 17.9 5h-3.3a1.8 1.8 0 0 0-3.2 0H8.1A1.5 1.5 0 0 0 6.6 6.5v3.1a1.8 1.8 0 0 1 0 3.4v3.5A1.5 1.5 0 0 0 8.1 18h3.3a1.8 1.8 0 0 1 3.2 0h3.3a1.5 1.5 0 0 0 1.5-1.5V13Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function TrophyIcon({
  size = 22,
  color = Colors.textPrimary,
  strokeWidth = 2,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 21h16M10 14.7V17c0 .6-.5 1-1 1.2C7.8 18.8 7 20 7 21M14 14.7V17c0 .6.5 1 1 1.2 1.2.6 2 1.8 2 2.8M18 3H6v6a6 6 0 0 0 12 0V3Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ChevronDownIcon({
  size = 15,
  color = '#144935',
  strokeWidth = 2.3,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="6 9 12 15 18 9"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function AiChatIcon({
  size = 22,
  color = '#157A50',
  strokeWidth = 2,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H8l-4.5 2.5 1.1-4.2A7.5 7.5 0 1 1 20 11.5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M12.5 7.8l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"
        fill={color}
      />
    </Svg>
  );
}

export function SendPlaneIcon({
  size = 18,
  color = '#FFFFFF',
  strokeWidth = 2.1,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M21 3L10 14M21 3l-6.5 18-4.5-7-7-4.5L21 3Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function SwordsIcon({
  size = 20,
  color = '#0E5C3E',
  strokeWidth = 2,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M14.5 6.5L18 3h3v3l-3.5 3.5M5 14l4 4M7 17l-3 3M3 19l2 2"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CrownGoldIcon({ size = 22 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3.5l3.3 5.8 6.2-3-1.8 10.5a2 2 0 0 1-2 1.7H6.3a2 2 0 0 1-2-1.7L2.5 6.3l6.2 3L12 3.5ZM5 21h14"
        fill="#FACC15"
        stroke="#B45309"
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ShieldRankIcon({
  size = 20,
  color = '#D97706',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.6 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1v7Z"
        fill="#FDE68A"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function SearchIcon({
  size = 18,
  color = '#157A50',
  strokeWidth = 2.1,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle
        cx="11"
        cy="11"
        r="7"
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Line
        x1="16.2"
        y1="16.2"
        x2="21"
        y2="21"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * Delicate Bamboo Leaf Watermark inside the left/right edges of the Home Flashcard
 */
export function BambooCardWatermark({ side }: { side: 'left' | 'right' }) {
  if (side === 'left') {
    return (
      <Svg width={76} height={116} viewBox="0 0 76 116" fill="none">
        <Path
          d="M-4 92C14 70 30 52 54 34"
          stroke="#CBE2D1"
          strokeWidth={1.6}
          strokeLinecap="round"
        />
        <Path
          d="M18 65C26 45 40 31 58 24C48 42 35 56 18 65Z"
          fill="#D7EADBC8"
        />
        <Path
          d="M22 68C42 63 58 65 72 74C54 78 38 75 22 68Z"
          fill="#DFEFE3"
        />
        <Path
          d="M6 82C22 85 37 93 46 105C29 102 16 94 6 82Z"
          fill="#E3F1E6"
        />
      </Svg>
    );
  }
  return (
    <Svg width={86} height={130} viewBox="0 0 86 130" fill="none">
      <Path
        d="M90 105C68 78 48 52 24 26"
        stroke="#CBE2D1"
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <Path
        d="M52 56C44 35 30 20 12 14C22 33 35 48 52 56Z"
        fill="#D7EADBC8"
      />
      <Path
        d="M58 64C36 62 19 67 6 78C25 80 42 75 58 64Z"
        fill="#DFEFE3"
      />
      <Path
        d="M68 80C48 84 32 94 22 109C40 105 55 95 68 80Z"
        fill="#E3F1E6"
      />
    </Svg>
  );
}

/**
 * Audio Waveform Bar Strip inspired by Design 01 ("Ngọc tinh gọn") & Design 07
 */
export function WaveformStrip({
  active = false,
  color = Colors.primary,
  width = 168,
  height = 28,
}: {
  active?: boolean;
  color?: string;
  width?: number;
  height?: number;
}) {
  const heights = [0.25, 0.45, 0.35, 0.7, 0.95, 0.55, 0.85, 0.4, 0.65, 1.0, 0.6, 0.8, 0.5, 0.72, 0.38, 0.55, 0.28, 0.2];
  const gap = width / heights.length;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {heights.map((ratio, idx) => {
        const h = Math.max(4, ratio * (height - 4));
        const x = idx * gap + 2;
        const y = (height - h) / 2;
        return (
          <Rect
            key={idx}
            x={x}
            y={y}
            width={2.6}
            height={h}
            rx={1.3}
            fill={color}
            opacity={active ? 0.95 : 0.72}
          />
        );
      })}
    </Svg>
  );
}

/**
 * Tone Pitch Contour Chart directly from Design 03 ("03 · Phân tích thanh điệu")
 * Renders Reference Contour (Teal solid) vs Learner Contour (Amber dashed)
 */
export function ToneContourChart({
  pinyin,
  toneNumber,
  toneMatch = true,
}: {
  pinyin: string;
  toneNumber: number;
  toneMatch?: boolean;
}) {
  // Reference curves inside 240x95 plot box (x: 34..234, y: 12..82)
  const samplePaths: Record<number, string> = {
    1: 'M 42 24 C 95 24, 165 24, 226 24', // Tone 1: High flat (55)
    2: 'M 42 66 C 100 58, 165 38, 226 18', // Tone 2: Rising (35)
    3: 'M 42 36 C 88 76, 142 82, 226 26', // Tone 3: Falling-rising (214)
    4: 'M 42 18 C 105 32, 168 60, 226 78', // Tone 4: High-falling (51)
    5: 'M 42 50 C 100 52, 165 53, 226 54', // Neutral tone
  };

  const closeLearnerPaths: Record<number, string> = {
    1: 'M 42 27 C 98 26, 165 28, 226 26',
    2: 'M 42 63 C 102 55, 165 40, 226 22',
    3: 'M 42 39 C 90 73, 145 78, 226 30',
    4: 'M 42 22 C 106 36, 168 58, 226 75',
    5: 'M 42 48 C 100 50, 165 52, 226 52',
  };

  const flatMismatchPath = 'M 42 48 C 98 52, 162 53, 226 43';
  const t = toneNumber >= 1 && toneNumber <= 5 ? toneNumber : 3;
  const sampleD = samplePaths[t];
  const learnerD = toneMatch ? closeLearnerPaths[t] : flatMismatchPath;

  return (
    <Svg width="100%" height={122} viewBox="0 0 256 122">
      <G>
        {/* Y-Axis & X-Axis */}
        <Line x1="34" y1="12" x2="34" y2="88" stroke="#8C9B92" strokeWidth="1.3" />
        <Polyline points="31,16 34,10 37,16" fill="none" stroke="#8C9B92" strokeWidth="1.3" />
        <Line x1="34" y1="88" x2="238" y2="88" stroke="#8C9B92" strokeWidth="1.3" />
        <Polyline points="233,85 239,88 233,91" fill="none" stroke="#8C9B92" strokeWidth="1.3" />

        {/* Labels Cao / Thấp */}
        <SvgText x="6" y="20" fontSize="10" fill={Colors.textSecondary} fontWeight="600">
          Cao
        </SvgText>
        <SvgText x="4" y="86" fontSize="10" fill={Colors.textSecondary} fontWeight="600">
          Thấp
        </SvgText>

        {/* Reference Curve (Teal Solid) */}
        <Path
          d={sampleD}
          stroke={Colors.pitchSampleTeal}
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />

        {/* Learner Curve (Amber Dashed) */}
        <Path
          d={learnerD}
          stroke={Colors.pitchLearnerAmber}
          strokeWidth="2.6"
          strokeDasharray="6,5"
          strokeLinecap="round"
          fill="none"
        />

        {/* Target Syllable Label under X-Axis */}
        <SvgText
          x="136"
          y="105"
          fontSize="12"
          fontWeight="700"
          fill={Colors.textPrimary}
          textAnchor="middle"
        >
          {pinyin || 'âm tiết'}
        </SvgText>

        {/* Legend */}
        <Line x1="48" y1="117" x2="68" y2="117" stroke={Colors.pitchSampleTeal} strokeWidth="2.8" strokeLinecap="round" />
        <SvgText x="73" y="120" fontSize="10" fill={Colors.textSecondary}>
          Giọng mẫu
        </SvgText>

        <Line
          x1="142"
          y1="117"
          x2="162"
          y2="117"
          stroke={Colors.pitchLearnerAmber}
          strokeWidth="2.5"
          strokeDasharray="4,3"
          strokeLinecap="round"
        />
        <SvgText x="167" y="120" fontSize="10" fill={Colors.textSecondary}>
          Bản thu
        </SvgText>
      </G>
    </Svg>
  );
}

// ─────────────────────────────────────────────────────────────
// v3.0 Zen Jade compact action icons (pair with HitSlop.md from theme)
// ─────────────────────────────────────────────────────────────

/** ✕ close (session header) */
export function CloseIcon({ size = 20, color = '#112E22', strokeWidth = 2.2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 6l12 12M18 6L6 18"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** ← back arrow */
export function BackArrowIcon({ size = 20, color = '#112E22', strokeWidth = 2.2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="19" y1="12" x2="5" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Polyline
        points="12 19 5 12 12 5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** ••• more actions (horizontal) */
export function MoreDotsIcon({ size = 20, color = '#112E22' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="5" cy="12" r="2" fill={color} />
      <Circle cx="12" cy="12" r="2" fill={color} />
      <Circle cx="19" cy="12" r="2" fill={color} />
    </Svg>
  );
}

/** ⚙️ settings gear */
export function GearIcon({ size = 20, color = '#112E22', strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={strokeWidth} />
      <Path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** 🐢 slow playback (0.7×) */
export function TurtleIcon({ size = 20, color = '#0A694D', strokeWidth = 1.9 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* shell */}
      <Path
        d="M4 15.5C4 11 7.3 7.5 11.5 7.5S19 11 19 15.5H4Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <Path
        d="M8 15.5l1.5-4h4l1.5 4M9.5 11.5l2-4"
        stroke={color}
        strokeWidth={strokeWidth * 0.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* head */}
      <Path
        d="M19 14h1.2a1.8 1.8 0 0 0 0-3.6c-.9 0-1.6.6-1.8 1.4"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      {/* legs */}
      <Path
        d="M6.5 15.5v2.2M16.5 15.5v2.2"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** ↺ reset / clear strokes */
export function ResetIcon({ size = 20, color = '#112E22', strokeWidth = 2.1 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 12a8 8 0 1 0 2.4-5.7"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Polyline
        points="4 4 4 8.5 8.5 8.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** 👁 eye (show/hide guide or password) */
export function EyeIcon({
  size = 20,
  color = '#112E22',
  strokeWidth = 2,
  off = false,
}: IconProps & { off?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={strokeWidth} />
      {off ? (
        <Line x1="4" y1="20" x2="20" y2="4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      ) : null}
    </Svg>
  );
}

/** › chevron right */
export function ChevronRightIcon({ size = 16, color = '#426052', strokeWidth = 2.2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="9 6 15 12 9 18"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Extract tone number (1-5) from accented Pinyin syllable (e.g. "jiā" -> 1, "tíng" -> 2, "běn" -> 3)
 */
export function detectPinyinTone(pinyin: string): number {
  const firstSyllable = (pinyin || '').trim().split(/\s+/)[0] || '';
  if (/[āēīōūǖ]/.test(firstSyllable)) return 1;
  if (/[áéíóúǘ]/.test(firstSyllable)) return 2;
  if (/[ǎěǐǒǔǚ]/.test(firstSyllable)) return 3;
  if (/[àèìòùǜ]/.test(firstSyllable)) return 4;
  const numMatch = firstSyllable.match(/([1-5])$/);
  if (numMatch) return Number(numMatch[1]);
  return 5;
}

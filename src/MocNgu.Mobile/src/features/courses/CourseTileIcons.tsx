import React from 'react';
import Svg, {
  Circle,
  Ellipse,
  Line,
  Path,
  Polygon,
  Rect,
} from 'react-native-svg';
import { CourseIconKey } from './courseCatalog';

export function TileChevronSvg({
  color,
  size = 11,
}: {
  color: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Path
        d="M5.75 3.5L10.5 8L5.75 12.5"
        stroke={color}
        strokeWidth={2.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CourseTileIcon({
  iconKey,
  size = 24,
}: {
  iconKey: CourseIconKey;
  size?: number;
}) {
  switch (iconKey) {
    case 'sprout':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Ellipse cx={16} cy={25} rx={5.2} ry={3.3} fill="#F97316" />
          <Path
            d="M16 24V12.5"
            stroke="#65A30D"
            strokeWidth={2.4}
            strokeLinecap="round"
          />
          <Path
            d="M16 14.5C15.5 10.5 11.5 7 6.5 8C6.8 12.8 11 16 16 14.5Z"
            fill="#A3E635"
            stroke="#4D7C0F"
            strokeWidth={1.1}
            strokeLinejoin="round"
          />
          <Path
            d="M16 12.5C16.5 8.5 20.5 5 25.5 6C25.2 10.8 21 14 16 12.5Z"
            fill="#BEF264"
            stroke="#4D7C0F"
            strokeWidth={1.1}
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'sun':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Circle cx={16} cy={16} r={6.8} fill="#FDE047" stroke="#F59E0B" strokeWidth={1.3} />
          <Circle cx={14.5} cy={14} r={2} fill="#FEF9C3" opacity={0.7} />
          <Line x1={16} y1={3.5} x2={16} y2={6.8} stroke="#FDE047" strokeWidth={2.3} strokeLinecap="round" />
          <Line x1={16} y1={25.2} x2={16} y2={28.5} stroke="#FDE047" strokeWidth={2.3} strokeLinecap="round" />
          <Line x1={3.5} y1={16} x2={6.8} y2={16} stroke="#FDE047" strokeWidth={2.3} strokeLinecap="round" />
          <Line x1={25.2} y1={16} x2={28.5} y2={16} stroke="#FDE047" strokeWidth={2.3} strokeLinecap="round" />
          <Line x1={7.2} y1={7.2} x2={9.6} y2={9.6} stroke="#FDE047" strokeWidth={2.3} strokeLinecap="round" />
          <Line x1={22.4} y1={22.4} x2={24.8} y2={24.8} stroke="#FDE047" strokeWidth={2.3} strokeLinecap="round" />
          <Line x1={24.8} y1={7.2} x2={22.4} y2={9.6} stroke="#FDE047" strokeWidth={2.3} strokeLinecap="round" />
          <Line x1={9.6} y1={22.4} x2={7.2} y2={24.8} stroke="#FDE047" strokeWidth={2.3} strokeLinecap="round" />
        </Svg>
      );

    case 'rocket':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Path
            d="M8 24C7 26.5 5 27.5 4.5 27.5C4.5 27 5.5 25 8 24Z"
            fill="#FACC15"
          />
          <Path
            d="M7.2 21.8L10.2 24.8L6.2 26.8L7.2 21.8Z"
            fill="#FB7185"
          />
          <Path
            d="M11.5 14.5L7.5 17.8L11.2 19.6L11.5 14.5Z"
            fill="#E11D48"
          />
          <Path
            d="M17.5 20.5L14.2 24.5L12.4 20.8L17.5 20.5Z"
            fill="#E11D48"
          />
          <Path
            d="M25.5 6.5C20.5 6.5 15.2 9.2 11.4 13.5L9.8 18.8L13.2 22.2L18.5 20.6C22.8 16.8 25.5 11.5 25.5 6.5Z"
            fill="#38BDF8"
            stroke="#0369A1"
            strokeWidth={1.1}
            strokeLinejoin="round"
          />
          <Path
            d="M25.5 6.5C23 6.5 20.7 7.1 18.7 8.2L23.8 13.3C24.9 11.3 25.5 9 25.5 6.5Z"
            fill="#F43F5E"
          />
          <Circle cx={17.5} cy={14.5} r={2.8} fill="#E0F2FE" stroke="#0284C7" strokeWidth={1.2} />
        </Svg>
      );

    case 'lantern':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Line x1={16} y1={3} x2={16} y2={6.5} stroke="#FDE047" strokeWidth={2} strokeLinecap="round" />
          <Line x1={16} y1={23.5} x2={16} y2={28.5} stroke="#FACC15" strokeWidth={2.2} strokeLinecap="round" />
          <Path d="M14.2 25.5L13.6 28.5M17.8 25.5L18.4 28.5" stroke="#FDE047" strokeWidth={1.4} strokeLinecap="round" />
          <Rect x={12} y={6} width={8} height={2.4} rx={1} fill="#FACC15" />
          <Rect x={12} y={22.2} width={8} height={2.4} rx={1} fill="#FACC15" />
          <Ellipse cx={16} cy={15.2} rx={8.2} ry={7.6} fill="#EF4444" stroke="#B91C1C" strokeWidth={1.1} />
          <Ellipse cx={16} cy={15.2} rx={4.5} ry={7.4} stroke="#FCA5A5" strokeWidth={1} opacity={0.7} />
          <Line x1={16} y1={7.8} x2={16} y2={22.5} stroke="#FDE047" strokeWidth={1.1} opacity={0.75} />
        </Svg>
      );

    case 'mountain':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Circle cx={22.5} cy={9} r={3.2} fill="#FDE047" />
          <Polygon
            points="12,24 21,10.5 29,24"
            fill="#14B8A6"
            stroke="#0F766E"
            strokeWidth={1}
            strokeLinejoin="round"
          />
          <Polygon
            points="3.5,24 13,8.5 22.5,24"
            fill="#0D9488"
            stroke="#0F766E"
            strokeWidth={1}
            strokeLinejoin="round"
          />
          <Polygon
            points="9.8,13.7 13,8.5 16.2,13.7 14.3,12.7 13,14 11.7,12.7"
            fill="#F0FDFA"
          />
        </Svg>
      );

    case 'trophy':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Path
            d="M9 9.5H6C5.5 9.5 5 10 5 10.7C5 13.7 7 15.8 9.6 16"
            stroke="#FDE047"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <Path
            d="M23 9.5H26C26.5 9.5 27 10 27 10.7C27 13.7 25 15.8 22.4 16"
            stroke="#FDE047"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <Path
            d="M9.5 6.5H22.5V13.2C22.5 17 19.6 19.8 16 19.8C12.4 19.8 9.5 17 9.5 13.2V6.5Z"
            fill="#FACC15"
            stroke="#CA8A04"
            strokeWidth={1.1}
          />
          <Path d="M12 8.5V13.5" stroke="#FEF9C3" strokeWidth={1.6} strokeLinecap="round" />
          <Rect x={14.3} y={19.6} width={3.4} height={4.2} fill="#EAB308" />
          <Rect x={10.5} y={23.5} width={11} height={3} rx={1.2} fill="#991B1B" />
        </Svg>
      );

    case 'briefcase':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Path
            d="M12 9V7.5C12 6.7 12.7 6 13.5 6H18.5C19.3 6 20 6.7 20 7.5V9"
            stroke="#CBD5E1"
            strokeWidth={2.2}
            strokeLinecap="round"
          />
          <Rect
            x={5}
            y={9}
            width={22}
            height={16.5}
            rx={3.2}
            fill="#334155"
            stroke="#1E293B"
            strokeWidth={1.2}
          />
          <Path
            d="M5 13.5C5 15.5 10.5 16.5 16 16.5C21.5 16.5 27 15.5 27 13.5V11.8C27 10.2 25.8 9 24.2 9H7.8C6.2 9 5 10.2 5 11.8V13.5Z"
            fill="#475569"
          />
          <Rect x={14.2} y={14.8} width={3.6} height={3.2} rx={0.9} fill="#FBBF24" />
        </Svg>
      );

    case 'ship':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Rect x={13.5} y={5.5} width={5} height={5} rx={0.8} fill="#F8FAFC" />
          <Rect x={14.8} y={6.5} width={2.4} height={2} fill="#EF4444" />
          <Rect x={8.5} y={10.2} width={15} height={5.2} rx={1.2} fill="#F8FAFC" />
          <Rect x={10.8} y={11.8} width={3} height={1.8} rx={0.5} fill="#38BDF8" />
          <Rect x={15} y={11.8} width={3} height={1.8} rx={0.5} fill="#38BDF8" />
          <Rect x={19.2} y={11.8} width={2.2} height={1.8} rx={0.5} fill="#38BDF8" />
          <Path
            d="M5 15.5H27L24.2 22.8H7.8L5 15.5Z"
            fill="#2563EB"
            stroke="#1E3A8A"
            strokeWidth={1.1}
            strokeLinejoin="round"
          />
          <Path
            d="M6.4 19.8H25.6L24.2 22.8H7.8L6.4 19.8Z"
            fill="#DC2626"
          />
          <Path
            d="M4.5 25C7 24 9.5 26 12 25C14.5 24 17 26 19.5 25C22 24 24.5 26 27.5 25"
            stroke="#93C5FD"
            strokeWidth={2}
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'chart':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Rect x={6} y={18} width={4.2} height={7.5} rx={1} fill="#38BDF8" />
          <Rect x={11.8} y={14.5} width={4.2} height={11} rx={1} fill="#FBBF24" />
          <Rect x={17.6} y={11.5} width={4.2} height={14} rx={1} fill="#4ADE80" />
          <Rect x={23.4} y={8} width={3.6} height={17.5} rx={1} fill="#FB7185" />
          <Path
            d="M6 15.5L13.5 11L18.5 12.2L25.5 6"
            stroke="#FB923C"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Polygon points="26.5,5.2 22.2,5.6 25.6,9.4" fill="#FB923C" />
        </Svg>
      );

    case 'factory':
      return (
        <Svg width={size} height={size} viewBox="0 0 28 28" fill="none">
          <Path
            d="M4 23V13.5L10.2 17V13.5L16.5 17V9.5H22.5V23H4Z"
            stroke="#3B5BDB"
            strokeWidth={1.9}
            strokeLinejoin="round"
          />
          <Path
            d="M18.2 9.5L19 5H21.6L22.3 9.5"
            stroke="#3B5BDB"
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
          <Path
            d="M20.5 2.8C21.6 2.2 22.6 2.8 23.6 2.2"
            stroke="#3B5BDB"
            strokeWidth={1.6}
            strokeLinecap="round"
          />
          <Rect x={7.2} y={19} width={2.4} height={4} fill="#3B5BDB" rx={0.5} />
          <Rect x={12} y={19} width={2.4} height={4} fill="#3B5BDB" rx={0.5} />
          <Rect x={17.6} y={13.5} width={2.4} height={2.4} fill="#3B5BDB" rx={0.4} />
        </Svg>
      );

    case 'calculator':
      return (
        <Svg width={size} height={size} viewBox="0 0 28 28" fill="none">
          <Rect
            x={6}
            y={4}
            width={16}
            height={20}
            rx={3}
            stroke="#16A34A"
            strokeWidth={1.9}
          />
          <Rect
            x={9}
            y={7.2}
            width={10}
            height={4}
            rx={1}
            stroke="#16A34A"
            strokeWidth={1.6}
          />
          <Circle cx={10.2} cy={15} r={1.2} fill="#16A34A" />
          <Circle cx={14} cy={15} r={1.2} fill="#16A34A" />
          <Circle cx={17.8} cy={15} r={1.2} fill="#16A34A" />
          <Circle cx={10.2} cy={19.2} r={1.2} fill="#16A34A" />
          <Circle cx={14} cy={19.2} r={1.2} fill="#16A34A" />
          <Circle cx={17.8} cy={19.2} r={1.2} fill="#16A34A" />
        </Svg>
      );

    case 'cargoship':
      return (
        <Svg width={size} height={size} viewBox="0 0 28 28" fill="none">
          <Rect
            x={7.5}
            y={9.5}
            width={5.5}
            height={5}
            rx={0.8}
            stroke="#B45309"
            strokeWidth={1.7}
          />
          <Rect
            x={13}
            y={7.5}
            width={6.5}
            height={7}
            rx={0.8}
            stroke="#B45309"
            strokeWidth={1.7}
          />
          <Path
            d="M4 15H24L21.5 21H6.5L4 15Z"
            stroke="#B45309"
            strokeWidth={1.9}
            strokeLinejoin="round"
          />
          <Path
            d="M4.5 23.5C7 22.6 9 24.4 11.5 23.5C14 22.6 16 24.4 18.5 23.5C21 22.6 22.5 24.2 24 23.5"
            stroke="#B45309"
            strokeWidth={1.7}
            strokeLinecap="round"
          />
        </Svg>
      );
  }
}

export function GraduationCapSvg({ size = 21 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polygon
        points="12,3 2,8.2 12,13.4 22,8.2"
        fill="#2A3B6E"
        stroke="#1E293B"
        strokeWidth={1}
        strokeLinejoin="round"
      />
      <Path
        d="M6 10.6V15.6C6 17.6 8.7 19.2 12 19.2C15.3 19.2 18 17.6 18 15.6V10.6"
        fill="#475993"
      />
      <Line
        x1={20.5}
        y1={9}
        x2={20.5}
        y2={15.8}
        stroke="#2A3B6E"
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function CrownSvg({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 18L4.8 7.5L9.5 12L12 5.5L14.5 12L19.2 7.5L21 18H3Z"
        fill="#FACC15"
        stroke="#EAB308"
        strokeWidth={1.3}
        strokeLinejoin="round"
      />
      <Rect x={3.5} y={18.5} width={17} height={2.4} rx={1.1} fill="#F59E0B" />
    </Svg>
  );
}

export function MiniBookMetaSvg({ size = 14 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <Path
        d="M2.5 4.2H7.6C9 4.2 10 5 10 6.3V16.2C10 15.2 9 14.5 7.6 14.5H2.5V4.2Z"
        stroke="#64748B"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Path
        d="M17.5 4.2H12.4C11 4.2 10 5 10 6.3V16.2C10 15.2 11 14.5 12.4 14.5H17.5V4.2Z"
        stroke="#64748B"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

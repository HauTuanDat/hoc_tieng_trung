import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

const blossoms = [
  [301, 23, 0.65], [314, 28, 1], [324, 17, 0.75], [337, 14, 1.05],
  [346, 23, 0.9], [357, 29, 0.68], [364, 33, 0.88], [382, 20, 0.76],
  [326, 33, 0.65], [319, 42, 0.72], [292, 18, 0.48], [370, 13, 0.54],
];

// Keep the pavilion beside the title, with mist fading into the page.
export const DictionaryLandscape = memo(function DictionaryLandscape({ short }: { short: boolean }) {
  return (
    <View pointerEvents="none" aria-hidden style={[styles.sky, short && styles.shortSky]}>
      <Svg width="100%" height="100%" viewBox="0 0 394 140" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="dictSky" x2="0%" y2="100%">
            <Stop stopColor="#e7f4ee" />
            <Stop offset=".55" stopColor="#f2f8f5" />
            <Stop offset="1" stopColor="#f6faf9" />
          </LinearGradient>
          <LinearGradient id="dictHills" x2="0%" y2="100%">
            <Stop stopColor="#73b19f" stopOpacity=".55" />
            <Stop offset="1" stopColor="#cee6dc" stopOpacity="0" />
          </LinearGradient>
          <LinearGradient id="dictMist" x2="0%" y2="100%">
            <Stop stopColor="#edf7f2" stopOpacity="0" />
            <Stop offset=".73" stopColor="#f1f8f4" />
            <Stop offset="1" stopColor="#f2f8f5" />
          </LinearGradient>
        </Defs>
        <Rect width="394" height="140" fill="url(#dictSky)" />
        <Path fill="url(#dictHills)" opacity=".32" d="M0 18Q26 27 41 23T77 34Q112 12 119 21L144 35Q170 24 178 28L203 16L217 12L230 0L237 4L243 3L254 10L266 8L283 20L297 21L332 43V65H0Z" />
        <Path fill="url(#dictHills)" opacity=".56" d="M0 2L8 5L15 12L25 14L36 21L50 25L78 36L84 35L109 51L142 58V73H0Z" />
        <Path fill="url(#dictHills)" d="M0 1Q12 6 16 13Q21 12 37 24Q64 33 75 45L103 55H0Z" />
        <Path fill="url(#dictHills)" opacity=".56" d="M135 72L165 57L181 51L190 46L200 45L227 25L235 29L248 26L271 40L280 35L301 45L337 60L374 62V85H135Z" />
        <G fill="#579886" opacity=".77">
          <Path d="M264 22L266 26Q271 33 280 32L284 29Q282 35 278 36Q265 39 251 36L246 30Q253 35 262 26Z" />
          <Path d="M263 26L264 19L265 26ZM250 37H279V39H250ZM252 38H254V51H252ZM259 38H261V51H259ZM268 38H270V51H268ZM275 38H277V51H275ZM249 49H280V51H249ZM247 52H282L287 56H241Z" />
          <Path d="M189 73Q225 58 234 58L239 53L242 54L247 48L252 52L273 53L281 50L283 46L287 51L290 50L297 55L300 54Q311 62 340 73Z" />
        </G>
        <Path fill="url(#dictMist)" d="M0 36H394V77H0Z" />
        <G transform="translate(0 -7)">
          <Path d="M394 17Q372 28 345 23Q328 28 315 28L300 23" stroke="#83594b" strokeWidth="2.2" fill="none" />
          <Path d="M393 15L375 23L367 14M379 22L366 32L355 29M356 24L337 14L326 17L316 12M341 24L326 32L319 42M335 23L326 15M314 28L304 17M308 25L290 18" stroke="#946b5c" strokeWidth="1.05" fill="none" />
          {blossoms.map(([x, y, k]) => (
            <G key={x} transform={`translate(${x} ${y}) scale(${k}) rotate(${x})`}>
              <Path d="M0 0C-7 -3 -3 -8 0 -4C3 -8 6 -3 0 0C7 -6 9 2 4 2C5 7 0 7 0 0C-1 8 -8 5 -5 1C-9 -1 -5 -5 0 0Z" fill={x % 2 ? '#f4acb4' : '#f6c4c6'} />
              <Circle r="1.5" fill="#da727e" />
            </G>
          ))}
        </G>
      </Svg>
    </View>
  );
});

export const Bamboo = memo(function Bamboo({ warm }: { warm: boolean }) {
  const color = warm ? '#95713a' : '#477e58';
  return (
    <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 180 74" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={warm ? 'dictSand' : 'dictJade'} x2="25%" y2="100%">
            <Stop stopColor={warm ? '#fbf6e9' : '#edf7ed'} />
            <Stop offset="1" stopColor={warm ? '#f2eada' : '#deefe2'} />
          </LinearGradient>
        </Defs>
        <Rect width="180" height="74" fill={warm ? 'url(#dictSand)' : 'url(#dictJade)'} />
        {warm ? (
          <G fill={color} opacity=".24">
            <Path d="M186 11Q165 16 143 32M179 8L160 34M182 42Q166 47 155 60" stroke={color} strokeWidth="1" fill="none" />
            <Path d="M171 16Q161 3 151 4Q157 11 171 16M164 19Q153 12 140 17Q152 20 164 19M159 21Q144 21 137 35Q150 30 159 21M163 20Q154 25 155 39Q161 32 163 20M168 19Q163 30 170 38Q171 26 168 19M173 17Q176 28 183 31L181 21ZM172 46Q157 40 150 46Q156 48 172 46M166 50Q153 52 149 66Q160 61 166 50M171 48Q161 57 163 68Q170 60 171 48M175 45Q170 53 175 61L176 46Z" />
          </G>
        ) : (
          <G fill={color} opacity=".14">
            <Path d="M187 0Q158 0 139 22L161 16Q148 22 146 37Q162 15 184 12ZM185 42Q157 45 142 70Q158 54 176 52L182 63ZM180 2L169 0L153 8Z" />
          </G>
        )}
      </Svg>
    </View>
  );
});

export function RecentIcon() {
  return (
    <Svg width={15} height={15} viewBox="0 0 20 20" fill="none" stroke="#37584d" strokeWidth={1.65}>
      <Circle cx={10} cy={10} r={8} />
      <Path d="M10 5.5V10L13 12" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  sky: { position: 'absolute', top: 0, left: 0, right: 0, height: 140 },
  shortSky: { height: 104 },
});

import React, { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/** Draw inside a rounded, clipped container without intercepting presses. */
export function Gloss({ colors }: { colors: readonly string[] }) {
  const id = 'fill' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            {colors.map((color, i) => (
              <Stop
                key={i}
                offset={i / (colors.length - 1)}
                stopColor={color}
              />
            ))}
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

export const gold = ['#FFF9AE', '#FFDB20', '#FFAD00', '#FF8700'];

export function Meter({
  percent,
  colors = ['#8CEF86', '#34D75A', '#11AA46'],
}: {
  percent: number;
  colors?: string[];
}) {
  return (
    <View style={styles.track}>
      {percent > 0 && (
        <View style={[styles.fill, { width: `${Math.min(percent, 100)}%` }]}>
          <Gloss colors={colors} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flex: 1, height: 8, borderRadius: 8, backgroundColor: '#D7DBED' },
  fill: { height: '100%', borderRadius: 8, overflow: 'hidden' },
});

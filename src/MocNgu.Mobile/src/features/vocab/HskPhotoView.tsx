import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { HskVisual } from '../../data/hskPhotos';
import { Zen } from '../../theme';

type Props = {
  visual: HskVisual;
  hanzi: string;
  thumbnail?: boolean;
  onLoad?: () => void;
  onError?: () => void;
};

export function HskPhotoView({ visual, hanzi, thumbnail, onLoad, onError }: Props) {
  const { photo, usage, cue } = visual;
  const { columns, index, source } = photo;
  // Clip the original sheet in the view. A small inset hides fractional
  // pixels at tile boundaries without trimming a standalone photograph.
  const scale = columns === 1 ? 100 : 103;
  const inset = (scale - 100) / 2;
  const [width, setWidth] = useState(0);
  const board = usage === 'board';
  const text = thumbnail ? hanzi : cue;
  const textSize = !text ? 0 : text.length;
  const ratio = thumbnail ? 0.29 : textSize <= 5 ? 0.13 : textSize <= 14 ? 0.091 : textSize <= 22 ? 0.078 : 0.062;
  const size = Math.max(10, Math.min(40, Math.round(width * ratio)));
  const pos = text?.indexOf(hanzi) ?? -1;
  return (
    <View style={styles.frame} onLayout={board ? event => setWidth(event.nativeEvent.layout.width) : undefined}>
      <Image
        source={source}
        accessible={false}
        fadeDuration={0}
        resizeMode="stretch"
        onLoad={onLoad}
        onError={onError}
        style={{
          position: 'absolute',
          width: `${columns * scale}%`,
          height: `${columns * scale}%`,
          left: `${-(index % columns) * scale - inset}%`,
          top: `${-Math.floor(index / columns) * scale - inset}%`,
        }}
      />
      {board && text && width > 0 && (
        <View style={[styles.board, (index === 7 || index === 10) && styles.lower]}>
          <Text adjustsFontSizeToFit numberOfLines={thumbnail ? 2 : 6}
            style={[styles.note, { fontSize: size, lineHeight: Math.ceil(size * 1.32) }]}>
            {pos < 0 ? text : <>
              {text.slice(0, pos)}<Text style={styles.keyword}>{hanzi}</Text>{text.slice(pos + hanzi.length)}
            </>}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', height: '100%', overflow: 'hidden', backgroundColor: Zen.paper },
  board: { position: 'absolute', left: '19%', top: '22%', width: '60%', height: '56%', justifyContent: 'center' },
  lower: { top: '28%' },
  note: { color: '#18362F', fontWeight: '600', textAlign: 'center' },
  keyword: { color: '#AC3F12', fontWeight: '800' },
});

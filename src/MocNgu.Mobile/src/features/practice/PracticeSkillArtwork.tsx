import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CheckCircleIcon, MicIcon, PlayIcon } from '../../components/Icons';
import type { PracticeSkill } from './PracticeHubView';

const wave = [4, 10, 17, 8, 21, 13, 6, 15, 9];

export function PracticeSkillArtwork({ kind }: { kind: PracticeSkill }) {
  return (
    <View
      style={styles.scene}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {kind === 'writing' && (
        <View style={styles.writing}>
          <View style={styles.gridHorizontal} />
          <View style={styles.gridVertical} />
          <Text style={styles.hanzi} allowFontScaling={false}>
            汉
          </Text>
        </View>
      )}
      {(kind === 'quiz' || kind === 'reading') && (
        <>
          <View style={[styles.quiz, styles.quizBack]} />
          <View style={styles.quiz}>
            {[0, 1].map((index) => (
              <View key={index} style={styles.quizRow}>
                <CheckCircleIcon size={12} color="#2F9958" />
                <View style={styles.quizLines}>
                  <View style={styles.rule} />
                  <View style={[styles.rule, { width: '67%' }]} />
                </View>
              </View>
            ))}
          </View>
        </>
      )}
      {kind === 'listening' && (
        <View style={styles.player}>
          <View style={styles.playCircle}>
            <PlayIcon size={13} color="#FFFFFF" />
          </View>
          {wave.map((height, index) => (
            <View key={index} style={[styles.waveBar, { height }]} />
          ))}
        </View>
      )}
      {kind === 'sentence' && (
        <View style={styles.sentence}>
          <View style={styles.sentenceSlot} />
          {['我', '喜欢', '学习'].map((word) => (
            <View key={word} style={styles.wordTile}>
              <Text style={styles.word} allowFontScaling={false}>
                {word}
              </Text>
            </View>
          ))}
        </View>
      )}
      {kind === 'speaking' && (
        <View style={styles.voice}>
          {wave.slice(0, 4).map((height, index) => (
            <View
              key={index}
              style={[styles.waveBar, styles.blueWave, { height }]}
            />
          ))}
          <MicIcon size={32} color="#2762B7" strokeWidth={2.5} />
          {wave.slice(4).map((height, index) => (
            <View
              key={index}
              style={[styles.waveBar, styles.blueWave, { height }]}
            />
          ))}
        </View>
      )}
      {kind === 'exam' && (
        <>
          <View style={styles.exam}>
            <Text style={styles.hsk} allowFontScaling={false}>
              HSK
            </Text>
            {[0, 1].map((index) => (
              <View key={index} style={styles.quizRow}>
                <View style={styles.checkBox} />
                <View style={[styles.rule, styles.orangeRule]} />
              </View>
            ))}
          </View>
          <View style={styles.pencil}>
            <View style={styles.eraser} />
            <View style={styles.pencilTip} />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scene: {
    position: 'absolute',
    right: 8,
    bottom: 4,
    width: 96,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  writing: {
    width: 56,
    height: 42,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#F3BFBF',
    backgroundColor: '#FFFCFB',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ skewX: '-13deg' }, { rotate: '4deg' }],
    marginLeft: 27,
    boxShadow: '0 3px 5px #C76D6D25',
  },
  gridHorizontal: {
    position: 'absolute',
    width: '100%',
    height: 1,
    backgroundColor: '#F3DADB',
  },
  gridVertical: {
    position: 'absolute',
    height: '100%',
    width: 1,
    backgroundColor: '#F3DADB',
  },
  hanzi: { color: '#AD9292', fontSize: 28, lineHeight: 34, fontWeight: '600' },
  quiz: {
    position: 'absolute',
    right: 7,
    top: 1,
    width: 61,
    height: 43,
    padding: 6,
    gap: 5,
    backgroundColor: '#F5FFF5',
    borderColor: '#B3E6BD',
    borderWidth: 1.5,
    borderRadius: 7,
    transform: [{ skewX: '-8deg' }, { rotate: '-5deg' }],
    boxShadow: '0 3px 5px #4F9C561F',
  },
  quizBack: {
    top: 6,
    right: 1,
    backgroundColor: '#D3F4D8',
    transform: [{ rotate: '6deg' }],
  },
  quizRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  quizLines: { flex: 1, gap: 2 },
  rule: {
    height: 2.5,
    width: '100%',
    borderRadius: 4,
    backgroundColor: '#B7DFC1',
  },
  player: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
    height: 34,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1C0F6',
    backgroundColor: '#EAE1FF',
    transform: [{ rotate: '-5deg' }],
    boxShadow: '0 3px 4px #6745AE22',
  },
  playCircle: {
    backgroundColor: '#876BD9',
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  waveBar: { width: 2.5, borderRadius: 3, backgroundColor: '#AF98EA' },
  blueWave: { backgroundColor: '#75A5F3' },
  sentence: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    transform: [{ rotate: '-10deg' }],
    marginTop: -8,
    marginRight: 4,
  },
  sentenceSlot: {
    position: 'absolute',
    top: 16,
    left: 27,
    width: 30,
    height: 22,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#EFCB74',
    borderStyle: 'dashed',
  },
  wordTile: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#F2DB9D',
    backgroundColor: '#FFFDF2',
  },
  word: { color: '#75471C', fontSize: 12, fontWeight: '800' },
  voice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: 10,
    paddingHorizontal: 5,
    paddingVertical: 3,
    backgroundColor: '#E1EEFF',
  },
  exam: {
    width: 52,
    height: 45,
    borderWidth: 1,
    borderColor: '#F3C99F',
    paddingHorizontal: 5,
    paddingVertical: 3,
    gap: 3,
    borderRadius: 6,
    backgroundColor: '#FFFBF1',
    transform: [{ skewX: '-12deg' }],
    marginLeft: 4,
    boxShadow: '0 3px 5px #D69A451F',
  },
  hsk: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '900',
    color: '#864B2C',
    textAlign: 'center',
  },
  checkBox: {
    height: 6,
    width: 6,
    borderWidth: 1,
    borderColor: '#D5A582',
    borderRadius: 1,
  },
  orangeRule: { flex: 1, backgroundColor: '#F2C69F' },
  pencil: {
    position: 'absolute',
    right: 11,
    top: 11,
    width: 7,
    height: 33,
    backgroundColor: '#FFC05D',
    borderRadius: 3,
    transform: [{ rotate: '34deg' }],
  },
  eraser: {
    height: 5,
    backgroundColor: '#E99373',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  pencilTip: {
    position: 'absolute',
    bottom: 0,
    width: 0,
    height: 0,
    borderTopWidth: 6,
    borderTopColor: '#865744',
    borderLeftWidth: 3.5,
    borderRightWidth: 3.5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
});

import React, { useState } from 'react';
import { accuracy, fixedFormNumber, formNumbers, paperLabel, type Attempt } from './examEngine';
import { hasLegacyPictures, type ExamLog } from './examLog';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { ArrowRightIcon, CheckCircleIcon, ChevronRightIcon, PlayIcon } from '../../components/Icons';

export const EXAM_LEVELS = [
  { level: 1, listening: 20, reading: 20, writing: 0, minutes: 35, cover: require('../../../assets/exam-covers/hsk-1.jpg') },
  { level: 2, listening: 25, reading: 25, writing: 10, minutes: 55, cover: require('../../../assets/exam-covers/hsk-2.jpg') },
  { level: 3, listening: 30, reading: 30, writing: 10, minutes: 78, cover: require('../../../assets/exam-covers/hsk-3.jpg') },
  { level: 4, listening: 32, reading: 32, writing: 6, minutes: 80, cover: require('../../../assets/exam-covers/hsk-4.jpg') },
  { level: 5, listening: 35, reading: 35, writing: 2, minutes: 105, cover: require('../../../assets/exam-covers/hsk-5.jpg') },
  { level: 6, listening: 40, reading: 40, writing: 2, minutes: 120, cover: require('../../../assets/exam-covers/hsk-6.jpg') },
];

export type ExamLevel = (typeof EXAM_LEVELS)[number];

type ExamIconName = 'infinity' | 'back' | 'paper' | 'clock';

const ink = '#103D2A';
const green = '#187033';

const iconPaths: Record<ExamIconName, string> = {
  infinity: 'M12 12C9 8 8 7 5.6 7a5 5 0 0 0 0 10C10 17 14 7 18.4 7a5 5 0 0 1 0 10C16 17 15 16 12 12',
  back: 'm15 3-9 9 9 9',
  paper: 'M13.5 2.5H6a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM13.5 2.5V9H20M8 12h8m-8 4h5',
  clock: 'M12 7v5l3 2',
};

export function ExamIcon({ name, size = 20, color = green }: {
  name: ExamIconName;
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {name === 'clock' && <Circle cx={12} cy={12} r={9.5} />}
      <Path d={iconPaths[name]} />
    </Svg>
  );
}

export function questionCount({ listening, reading, writing }: ExamLevel) {
  return listening + reading + writing;
}

export function ExamHeader({ title, backLabel, onBack }: {
  title: string;
  backLabel: string;
  onBack: () => void;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerInner}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          onPress={onBack}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <ExamIcon name="back" color={ink} size={23} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
        <View style={styles.headerBalance} />
      </View>
    </View>
  );
}

export function ExamLevelPicker({ onSelect }: { onSelect: (level: ExamLevel) => void }) {
  const { width, fontScale } = useWindowDimensions();
  const singleColumn = Math.min(width, 700) / fontScale < 300;

  return (
    <>
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={styles.introTitle}>Chọn cấp độ HSK</Text>
        <Text style={styles.subtitle}>Mỗi cấp có {formNumbers.length} đề thi thử HSK 3.0</Text>
      </View>
      <View style={styles.grid}>
        {EXAM_LEVELS.map((exam) => (
          <Pressable
            key={exam.level}
            accessibilityRole="button"
            accessibilityLabel={`HSK ${exam.level}, ${formNumbers.length} đề HSK 3.0`}
            onPress={() => onSelect(exam)}
            style={({ pressed }) => [styles.card, singleColumn && styles.fullWidth, pressed && styles.pressed]}
          >
            <View style={styles.cover}>
              <Image source={exam.cover} resizeMode="cover" style={styles.coverImage} accessible={false} />
              <View style={styles.badge}>
                <Text style={styles.badgeText}>HSK {exam.level}</Text>
              </View>
            </View>
            <View style={styles.cardDetails}>
              <View style={styles.cardMetrics}>
                <View style={styles.metric}>
                  <ExamIcon name="paper" size={17} />
                  <Text style={styles.metricText}>{questionCount(exam)} câu</Text>
                </View>
                <View style={styles.metric}>
                  <ExamIcon name="clock" size={17} />
                  <Text style={styles.metricText}>{exam.minutes} phút</Text>
                </View>
              </View>
              <View style={styles.cardArrow}>
                <ChevronRightIcon size={15} color={ink} />
              </View>
            </View>
          </Pressable>
        ))}
      </View>
    </>
  );
}

export function ExamBanner({ exam, wide, children }: {
  exam: ExamLevel;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.hero}>
      <View style={styles.heroArt} pointerEvents="none">
        <Image source={exam.cover} style={styles.coverImage} resizeMode="cover" accessible={false} />
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="coverShade" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#083D33" />
              <Stop offset={wide ? '5%' : '40%'} stopColor="#083D33" stopOpacity={0.98} />
              <Stop offset="100%" stopColor="#083D33" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#coverShade)" />
        </Svg>
      </View>
      {children}
    </View>
  );
}

const filters = ['Tất cả', 'Chưa làm', 'Đang làm', 'Đã nộp'] as const;
const catalogOrder = [fixedFormNumber, ...formNumbers.filter(id => id !== fixedFormNumber)];
const tileGap = 12;

export function ExamPracticeList({ exam, log, onStart }: {
  exam: ExamLevel;
  log: ExamLog;
  onStart: (paper: number) => void;
}) {
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [filter, setFilter] = useState<typeof filters[number]>('Tất cả');
  const available = width / Math.max(1, fontScale);
  const columns = available >= 800 ? 5 : available >= 490 ? 3 : available >= 270 ? 2 : 1;
  const size = Math.floor((width - tileGap * (columns - 1)) / columns);
  const compact = size / fontScale < 160;
  const count = questionCount(exam);
  const papers = catalogOrder.map(id => {
    const isPaper = (a: Attempt | string): a is Attempt =>
      typeof a !== 'string' && !!a.mock && !a.retry && a.level === exam.level && a.paper === id;
    const draft = log.drafts.find(a => isPaper(a) && !hasLegacyPictures(a));
    const result = log.history.find(isPaper);
    const status = draft ? 'Đang làm' : result ? 'Đã nộp' : 'Chưa làm';
    return { id, draft, result, status };
  });
  const completed = papers.filter(paper => paper.result).length;
  const visible = papers.filter(paper => filter === 'Tất cả' || paper.status === filter);

  return (
    <View style={styles.catalog} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <ExamBanner exam={exam} wide={width > 620}>
        <Text style={styles.kicker}>TIẾN ĐỘ HSK 3.0</Text>
        <Text style={styles.progressTitle}>{completed}/{papers.length} đề đã nộp</Text>
        <View style={styles.progressTrack}>
          {papers.map(({ id }, index) => (
            <View key={id} style={[styles.segment, index < completed && styles.complete]} />
          ))}
        </View>
      </ExamBanner>
      <View style={styles.filters}>
        {filters.map(name => (
          <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: filter === name }}
            onPress={() => setFilter(name)}
            style={({ pressed }) => [styles.filter, available < 306 && styles.wideFilter,
              name === filter && styles.selected, pressed && styles.pressed]}>
            <Text style={[styles.filterText, name === filter && styles.selectedText]}>{name}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.papers}>
        {size > 0 && visible.map(({ id, draft, result, status }) => {
          const title = paperLabel(exam.level, id);
          const detail = draft ? draft.answers.filter(answer => answer >= 0).length + '/' + count + ' câu'
            : result ? accuracy(result) + '% đúng' : id === fixedFormNumber ? 'Đề cố định' : 'Chưa làm';
          const color = draft ? '#97500B' : green;
          const label = [title, count + ' câu', exam.minutes + ' phút', draft || result ? status : '', detail]
            .filter(Boolean).join(', ');
          return (
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={label}
              accessibilityHint={draft ? 'Tiếp tục bài đang làm' : 'Chọn chế độ làm bài'}
              onPress={() => onStart(id)}
              style={({ pressed }) => [styles.tile, { width: size }, compact && styles.compactTile,
                result && styles.submittedTile, draft && styles.draftTile, pressed && styles.tilePressed]}>
              <View style={styles.tileTop}>
                <View style={[styles.iconBox, compact && styles.compactIcon, draft && styles.draftIcon]}>
                  {draft ? <PlayIcon size={17} color={color} /> : result
                    ? <CheckCircleIcon size={21} color={color} />
                    : <ExamIcon name="paper" size={19} color={color} />}
                </View>
                <ArrowRightIcon size={18} color={color} />
              </View>
              <View style={styles.tileInfo}>
                <Text style={[styles.tileTitle, compact && styles.compactTitle]}>{title}</Text>
                <Text style={[styles.meta, compact && styles.compactMeta]}>{count} câu · {exam.minutes} phút</Text>
              </View>
              <View style={styles.statusRow}>
                <View style={[styles.dot, draft && styles.draftDot, !draft && result && styles.doneDot]} />
                <Text style={[styles.status, (draft || result) && { color }]}>{detail}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {!visible.length && (
        <View style={styles.empty}>
          <ExamIcon name="paper" size={28} />
          <Text style={styles.emptyText}>Chưa có đề trong nhóm “{filter}”.</Text>
          <Pressable accessibilityRole="button" onPress={() => setFilter('Tất cả')} style={styles.reset}>
            <Text style={styles.selectedText}>Xem tất cả đề</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderColor: '#E7EDE8' },
  headerInner: {
    width: '100%', maxWidth: 700, minHeight: 57, alignSelf: 'center',
    paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center',
  },
  heading: { flex: 1, color: ink, fontSize: 21, fontWeight: '800', textAlign: 'center', paddingVertical: 9 },
  headerBalance: { width: 44 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.72 },
  catalog: { gap: 16 },
  hero: { backgroundColor: '#083D33', borderRadius: 20, overflow: 'hidden', padding: 21, gap: 6 },
  heroArt: { position: 'absolute', right: 0, top: 0, height: '100%', width: '85%', maxWidth: 560 },
  kicker: { color: '#B6EAD6', fontSize: 12, lineHeight: 17, fontWeight: '800', letterSpacing: 1.1 },
  progressTitle: { fontSize: 24, lineHeight: 31, fontWeight: '800', color: '#FFFFFF' },
  progressTrack: { width: '63%', maxWidth: 310, flexDirection: 'row', gap: 4, marginTop: 7 },
  segment: { height: 6, borderRadius: 3, flex: 1, backgroundColor: '#FFFFFF50' },
  complete: { backgroundColor: '#BAF6AB' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', padding: 4, gap: 3, borderRadius: 16, backgroundColor: '#E5EEE9' },
  filter: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingVertical: 5 },
  wideFilter: { flexBasis: '47%' },
  filterText: { fontSize: 13, lineHeight: 19, color: '#455F55', fontWeight: '600', textAlign: 'center' },
  selected: { backgroundColor: '#10634C' },
  selectedText: { color: '#FFFFFF', fontWeight: '700' },
  papers: { flexDirection: 'row', flexWrap: 'wrap', gap: tileGap },
  tile: {
    aspectRatio: 1, justifyContent: 'space-between', padding: 15, borderRadius: 19,
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D4E4DA',
    boxShadow: '0 2px 4px rgba(16, 61, 42, 0.045)',
  },
  compactTile: { padding: 10, borderRadius: 16 },
  submittedTile: { backgroundColor: '#EBF8EF', borderColor: '#ADD8BD' },
  draftTile: { backgroundColor: '#FFF8EB', borderColor: '#EAC48B' },
  tilePressed: { opacity: 0.8, transform: [{ scale: 0.98 }], borderColor: green },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconBox: { width: 36, height: 36, borderRadius: 11, backgroundColor: '#DEEFE5', alignItems: 'center', justifyContent: 'center' },
  compactIcon: { height: 30, width: 30, borderRadius: 9 },
  draftIcon: { backgroundColor: '#FCE7BF' },
  tileInfo: { gap: 3 },
  tileTitle: { color: ink, fontSize: 23, lineHeight: 29, fontWeight: '800', letterSpacing: -0.5 },
  compactTitle: { fontSize: 20, lineHeight: 24 },
  meta: { color: '#49645B', fontWeight: '500', fontSize: 13, lineHeight: 18 },
  compactMeta: { fontSize: 11.5, lineHeight: 16 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#98ABA3' },
  draftDot: { backgroundColor: '#D58522' },
  doneDot: { backgroundColor: '#208754' },
  status: { fontSize: 13, lineHeight: 18, color: '#546B62', fontWeight: '600' },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 30 },
  emptyText: { fontSize: 15, lineHeight: 22, color: '#435F54', textAlign: 'center' },
  reset: { minHeight: 44, borderRadius: 12, backgroundColor: '#10634C', justifyContent: 'center', paddingHorizontal: 18 },
  intro: { gap: 2, marginBottom: 5 },
  introTitle: { color: ink, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: '#4F5D55', fontSize: 14, lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  card: {
    width: '48.6%', borderRadius: 17, overflow: 'hidden',
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#9FCBAD',
  },
  fullWidth: { width: '100%' },
  cover: { aspectRatio: 2.7, backgroundColor: '#D7EEDF', justifyContent: 'center', paddingLeft: 10, alignItems: 'flex-start' },
  coverImage: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  badge: { backgroundColor: '#17633B', borderColor: '#0F5933', borderWidth: 1, borderRadius: 24, paddingHorizontal: 11, paddingVertical: 4 },
  badgeText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  cardDetails: {
    marginTop: -5, paddingHorizontal: 9, paddingVertical: 9, gap: 3,
    flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 9, borderTopRightRadius: 9,
  },
  cardMetrics: { flex: 1, gap: 4 },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metricText: { color: '#16251D', flexShrink: 1, fontSize: 13, fontWeight: '600' },
  cardArrow: { width: 25, height: 25, borderRadius: 13, backgroundColor: '#DDF1E0', alignItems: 'center', justifyContent: 'center' },
});

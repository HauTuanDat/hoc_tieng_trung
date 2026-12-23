import React, { useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { HitSlop, Zen } from '../../theme';
import { CloseIcon } from '../../components/Icons';
import {
  COMMON_RADICALS,
  DictionaryItem,
  RadicalSpec,
  recognizeHandwrittenCandidates,
  searchByRadical,
} from './dictionaryEngine';

const PAD_SIZE = 224;

export interface DictionaryHandwritingModalProps {
  visible: boolean;
  headerTitle?: string;
  headerAction?: React.ReactNode;
  initialTab?: 'draw' | 'radical';
  initialRadical?: RadicalSpec | null;
  onClose: () => void;
  onPickCharacter: (char: string) => void;
  onPickDictionaryItem: (item: DictionaryItem) => void;
}

export function DictionaryHandwritingModal(props: DictionaryHandwritingModalProps) {
  return props.visible ? <DictionaryHandwritingModalContent key={props.initialRadical?.radical ?? props.initialTab} {...props} /> : null;
}

function DictionaryHandwritingModalContent({
  visible,
  headerTitle = 'Tra chữ lạ (Vẽ tay & Bộ thủ)',
  headerAction,
  initialTab = 'draw',
  initialRadical = null,
  onClose,
  onPickCharacter,
  onPickDictionaryItem,
}: DictionaryHandwritingModalProps) {
  const [tab, setTab] = useState<'draw' | 'radical'>(initialRadical ? 'radical' : initialTab);
  const [strokes, setStrokes] = useState<string[]>([]);
  const [limit, setLimit] = useState(40);
  const [activePath, setActivePath] = useState<string>('');
  const [selectedRadical, setSelectedRadical] = useState<RadicalSpec>(
    () => initialRadical || COMMON_RADICALS[0]
  );
  const [strokeBucket, setStrokeBucket] = useState<
    'all' | '1-5' | '6-8' | '9+'
  >('all');

  const drawingRef = useRef(false);
  const currentPtsRef = useRef<string>('');

  const candidates = useMemo(
    () => recognizeHandwrittenCandidates(strokes, PAD_SIZE),
    [strokes]
  );

  const radicalMatches = useMemo(
    () => tab === 'radical' ? searchByRadical(selectedRadical, strokeBucket, true) : [],
    [tab, selectedRadical, strokeBucket]
  );

  const extractTouchXY = (evt: GestureResponderEvent) => {
    const ne: any = evt.nativeEvent;
    const x =
      typeof ne.locationX === 'number'
        ? ne.locationX
        : typeof ne.offsetX === 'number'
          ? ne.offsetX
          : 0;
    const y =
      typeof ne.locationY === 'number'
        ? ne.locationY
        : typeof ne.offsetY === 'number'
          ? ne.offsetY
          : 0;
    return {
      x: Math.max(2, Math.min(PAD_SIZE - 2, x)),
      y: Math.max(2, Math.min(PAD_SIZE - 2, y)),
    };
  };

  const handleResponderGrant = (evt: GestureResponderEvent) => {
    drawingRef.current = true;
    const { x, y } = extractTouchXY(evt);
    const startCmd = `M ${x.toFixed(1)} ${y.toFixed(1)}`;
    currentPtsRef.current = startCmd;
    setActivePath(startCmd);
  };

  const handleResponderMove = (evt: GestureResponderEvent) => {
    if (!drawingRef.current) return;
    const { x, y } = extractTouchXY(evt);
    const nextCmd = `${currentPtsRef.current} L ${x.toFixed(1)} ${y.toFixed(1)}`;
    currentPtsRef.current = nextCmd;
    setActivePath(nextCmd);
  };

  const handleResponderRelease = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const finished = currentPtsRef.current;
    currentPtsRef.current = '';
    setActivePath('');
    if (finished && finished.includes('L')) {
      setStrokes((prev) => [...prev, finished]);
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={{ flex: 1 }}
          activeOpacity={1}
          onPress={onClose}
        />

        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="middle">
              {headerTitle}
            </Text>
            {headerAction}
            <TouchableOpacity
              hitSlop={HitSlop.sm}
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Đóng bảng vẽ tay và bộ thủ"
            >
              <CloseIcon size={17} color="#0F172A" />
            </TouchableOpacity>
          </View>

          {/* Top Mode Switch: Vẽ tay nhận chữ | Chọn 28 Bộ thủ */}
          <View style={styles.modeSwitchRow} accessibilityRole="tablist">
            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.modePill,
                tab === 'draw' && styles.modePillActive,
              ]}
              onPress={() => setTab('draw')}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === 'draw' }}
            >
              <Text
                style={[
                  styles.modePillText,
                  tab === 'draw' && styles.modePillTextActive,
                ]}
              >
                ✍️ Vẽ tay chữ Hán
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.modePill,
                tab === 'radical' && styles.modePillActive,
              ]}
              onPress={() => setTab('radical')}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === 'radical' }}
            >
              <Text
                style={[
                  styles.modePillText,
                  tab === 'radical' && styles.modePillTextActive,
                ]}
              >
                🧩 Tra theo Bộ thủ
              </Text>
            </TouchableOpacity>
          </View>

          {tab === 'draw' ? (
            <View style={styles.drawContainer}>
              <Text style={styles.helperCaption}>
                Viết từng nét chữ Hán lên ô vuông bên dưới ({strokes.length}{' '}
                nét)
              </Text>

              <View
                style={styles.canvasFrame}
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                onResponderGrant={handleResponderGrant}
                onResponderMove={handleResponderMove}
                onResponderRelease={handleResponderRelease}
                onResponderTerminate={handleResponderRelease}
              >
                <Svg width={PAD_SIZE} height={PAD_SIZE}>
                  <Line
                    x1={0}
                    y1={PAD_SIZE / 2}
                    x2={PAD_SIZE}
                    y2={PAD_SIZE / 2}
                    stroke="#E2E8F0"
                    strokeWidth={1.2}
                    strokeDasharray="5,5"
                  />
                  <Line
                    x1={PAD_SIZE / 2}
                    y1={0}
                    x2={PAD_SIZE / 2}
                    y2={PAD_SIZE}
                    stroke="#E2E8F0"
                    strokeWidth={1.2}
                    strokeDasharray="5,5"
                  />
                  <Line
                    x1={0}
                    y1={0}
                    x2={PAD_SIZE}
                    y2={PAD_SIZE}
                    stroke="#F1F5F9"
                    strokeWidth={1}
                  />
                  <Line
                    x1={PAD_SIZE}
                    y1={0}
                    x2={0}
                    y2={PAD_SIZE}
                    stroke="#F1F5F9"
                    strokeWidth={1}
                  />

                  {strokes.map((d, i) => (
                    <Path
                      key={i}
                      d={d}
                      fill="none"
                      stroke="#0F172A"
                      strokeWidth={6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                  {activePath ? (
                    <Path
                      d={activePath}
                      fill="none"
                      stroke={Zen.primary}
                      strokeWidth={6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : null}
                </Svg>
              </View>

              <View style={styles.drawToolsRow}>
                <TouchableOpacity
                  activeOpacity={0.82}
                  disabled={strokes.length === 0}
                  style={[
                    styles.drawToolBtn,
                    strokes.length === 0 && { opacity: 0.45 },
                  ]}
                  onPress={() => setStrokes((prev) => prev.slice(0, -1))}
                  accessibilityRole="button"
                >
                  <Text style={styles.drawToolText}>↶ Xóa 1 nét</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.82}
                  disabled={strokes.length === 0}
                  style={[
                    styles.drawToolBtn,
                    strokes.length === 0 && { opacity: 0.45 },
                  ]}
                  onPress={() => setStrokes([])}
                  accessibilityRole="button"
                >
                  <Text style={styles.drawToolText}>🗑️ Viết lại</Text>
                </TouchableOpacity>
              </View>

              {/* Candidate Characters Bar */}
              <View style={styles.candidateBox}>
                <Text style={styles.candidateLabel}>
                  {strokes.length === 0
                    ? 'Gợi ý chữ thông dụng (hoặc bắt đầu vẽ để nhận diện):'
                    : 'Chạm vào chữ khớp để tra ngay:'}
                </Text>
                <View style={styles.candidateChipsWrap}>
                  {(strokes.length === 0
                    ? [
                        { char: '学', meaning: 'học' },
                        { char: '人', meaning: 'người' },
                        { char: '大', meaning: 'lớn' },
                        { char: '口', meaning: 'miệng' },
                        { char: '木', meaning: 'cây' },
                        { char: '水', meaning: 'nước' },
                        { char: '好', meaning: 'tốt' },
                        { char: '中', meaning: 'giữa' },
                      ]
                    : candidates
                  ).map((cand) => (
                    <TouchableOpacity
                      key={cand.char}
                      activeOpacity={0.82}
                      style={styles.candidateCharChip}
                      onPress={() => {
                        setStrokes([]);
                        onClose();
                        onPickCharacter(cand.char);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Chọn chữ ${cand.char} nghĩa là ${cand.meaning}`}
                    >
                      <Text style={styles.candidateCharGlyph}>{cand.char}</Text>
                      <Text style={styles.candidateCharSub} numberOfLines={1}>
                        {cand.meaning}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.radicalContainer}>
              {/* 28 Common Kangxi Radicals Horizontal/Grid Picker */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.radicalsStrip}
              >
                {COMMON_RADICALS.map((rad) => {
                  const active = selectedRadical.radical === rad.radical;
                  return (
                    <TouchableOpacity
                      key={rad.radical}
                      activeOpacity={0.84}
                      style={[
                        styles.radicalTileBtn,
                        active && styles.radicalTileBtnActive,
                      ]}
                      onPress={() => { setSelectedRadical(rad); setLimit(40); }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`Bộ ${rad.nameVi} ${rad.radical} nghĩa là ${rad.meaningVi}`}
                    >
                      <Text
                        style={[
                          styles.radicalGlyph,
                          active && styles.radicalGlyphActive,
                        ]}
                      >
                        {rad.radical}
                      </Text>
                      <Text
                        style={[
                          styles.radicalNameText,
                          active && styles.radicalNameTextActive,
                        ]}
                      >
                        {rad.nameVi}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Stroke count sub-filter */}
              <View style={styles.strokeFilterRow}>
                <Text style={styles.selectedRadicalMeta}>
                  Bộ {selectedRadical.radical} ({selectedRadical.nameVi} ·{' '}
                  {selectedRadical.meaningVi}):
                </Text>
                {(
                  [
                    { key: 'all', label: 'Tất cả' },
                    { key: '1-5', label: '≤5 nét' },
                    { key: '6-8', label: '6–8 nét' },
                    { key: '9+', label: '9+ nét' },
                  ] as const
                ).map((b) => {
                  const on = strokeBucket === b.key;
                  return (
                    <TouchableOpacity
                      key={b.key}
                      activeOpacity={0.82}
                      style={[
                        styles.strokeBucketChip,
                        on && styles.strokeBucketChipActive,
                      ]}
                      onPress={() => { setStrokeBucket(b.key); setLimit(40); }}
                    >
                      <Text
                        style={[
                          styles.strokeBucketText,
                          on && styles.strokeBucketTextActive,
                        ]}
                      >
                        {b.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <ScrollView
                key={selectedRadical.radical + strokeBucket}
                style={{ maxHeight: 280 }}
                showsVerticalScrollIndicator={false}
              >
                {!radicalMatches.length && (
                  <Text style={styles.helperCaption}>Chưa có chữ trong nhóm này. Hãy chọn nhóm số nét khác.</Text>
                )}
                <View style={styles.radicalResultsGrid}>
                  {radicalMatches.slice(0, limit).map((item) => (
                    <TouchableOpacity
                      key={item.key}
                      activeOpacity={0.84}
                      style={styles.radicalHitCard}
                      onPress={() => {
                        onClose();
                        onPickDictionaryItem(item);
                      }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.radicalHitHanzi}>{item.hanzi}</Text>
                      {item.pinyin ? (
                        <Text style={styles.radicalHitPinyin}>
                          {item.pinyin}
                        </Text>
                      ) : null}
                      <Text style={styles.radicalHitMeaning} numberOfLines={1}>
                        {item.meaning}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {radicalMatches.length > limit && (
                  <TouchableOpacity accessibilityRole="button" style={styles.drawToolBtn}
                    onPress={() => setLimit(n => n + 40)}>
                    <Text style={styles.drawToolText}>Xem thêm ({limit}/{radicalMatches.length})</Text>
                  </TouchableOpacity>
                )}
              </ScrollView>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: Platform.OS === 'ios' ? 28 : 20,
    gap: 11,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitle: {
    flex: 1,
    fontSize: 16.5,
    lineHeight: 22,
    fontWeight: '900',
    color: '#0F172A',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeSwitchRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 13,
    padding: 3,
    gap: 4,
  },
  modePill: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modePillActive: {
    backgroundColor: Zen.primary,
  },
  modePillText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
    color: '#334155',
  },
  modePillTextActive: {
    color: '#FFFFFF',
  },

  // Draw Tab
  drawContainer: {
    alignItems: 'center',
    gap: 10,
  },
  helperCaption: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  canvasFrame: {
    width: PAD_SIZE,
    height: PAD_SIZE,
    borderRadius: 18,
    backgroundColor: '#FFFDF9',
    borderWidth: 2,
    borderColor: '#CBD5E1',
    overflow: 'hidden',
  },
  drawToolsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  drawToolBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawToolText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
    color: '#334155',
  },
  candidateBox: {
    width: '100%',
    gap: 7,
  },
  candidateLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#64748B',
  },
  candidateChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  candidateCharChip: {
    minWidth: 64,
    maxWidth: 96,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  candidateCharGlyph: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '900',
    color: '#0F172A',
  },
  candidateCharSub: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '600',
    color: '#475569',
  },

  // Radical Tab
  radicalContainer: {
    gap: 10,
  },
  radicalsStrip: {
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 2,
  },
  radicalTileBtn: {
    minWidth: 54,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 13,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 2,
  },
  radicalTileBtnActive: {
    backgroundColor: '#E7F7EE',
    borderColor: Zen.primary,
  },
  radicalGlyph: {
    fontSize: 21,
    lineHeight: 25,
    fontWeight: '900',
    color: '#0F172A',
  },
  radicalGlyphActive: {
    color: '#0F6E40',
  },
  radicalNameText: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '700',
    color: '#475569',
  },
  radicalNameTextActive: {
    color: '#0F6E40',
  },
  strokeFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  selectedRadicalMeta: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginRight: 2,
  },
  strokeBucketChip: {
    minHeight: 30,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  strokeBucketChipActive: {
    backgroundColor: Zen.primary,
  },
  strokeBucketText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#334155',
  },
  strokeBucketTextActive: {
    color: '#FFFFFF',
  },
  radicalResultsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  radicalHitCard: {
    width: '31%',
    minWidth: 94,
    flexGrow: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 9,
    gap: 2,
  },
  radicalHitHanzi: {
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '900',
    color: '#0F172A',
  },
  radicalHitPinyin: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#148450',
  },
  radicalHitMeaning: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: '#475569',
  },
});

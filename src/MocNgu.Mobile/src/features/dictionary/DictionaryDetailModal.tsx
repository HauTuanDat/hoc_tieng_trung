import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Svg, { Line, Path, Polygon, Rect } from 'react-native-svg';
import { HitSlop, Zen } from '../../theme';
import { VocabWord } from '../../types';
import {
  SENTENCE_SPEECH_RATE,
  speakChinese,
  speakChineseAtRate,
  stopSpeech,
} from '../../utils/speech';
import {
  CloseIcon,
  MicIcon,
  PenBrushIcon,
  SpeakerIcon,
} from '../../components/Icons';
import { WordThumbAvatar } from '../vocab/VocabVisualCard';
import {
  buildDictionaryEntryDetail,
  otherReadings,
  DictionaryItem,
} from './dictionaryEngine';

const ACCENT = '#148450';
const ACCENT_SOFT = '#E7F7EE';
const PURPLE_ACCENT = '#6D3FE8';

type DetailTab = 'meaning' | 'radicals' | 'compounds';

function StarBadgeSvg({ filled }: { filled: boolean }) {
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
      <Polygon
        points="12,3.2 14.8,8.8 21,9.7 16.5,14.1 17.6,20.2 12,17.3 6.4,20.2 7.5,14.1 3,9.7 9.2,8.8"
        fill={filled ? '#F59E0B' : 'none'}
        stroke={filled ? '#D97706' : '#334155'}
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function CopyGlyphSvg() {
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
      <Rect
        x={8.5}
        y={8.5}
        width={11}
        height={11}
        rx={2.3}
        stroke="#334155"
        strokeWidth={1.9}
      />
      <Path
        d="M15.5 8.5V6.5C15.5 5.4 14.6 4.5 13.5 4.5H6.5C5.4 4.5 4.5 5.4 4.5 6.5V13.5C4.5 14.6 5.4 15.5 6.5 15.5H8.5"
        stroke="#334155"
        strokeWidth={1.9}
      />
    </Svg>
  );
}

function MiZiGeCharTile({ char }: { char: string }) {
  return (
    <View style={styles.miZiBox}>
      <Svg
        width={58}
        height={58}
        viewBox="0 0 58 58"
        style={StyleSheet.absoluteFill}
      >
        <Line
          x1={0}
          y1={29}
          x2={58}
          y2={29}
          stroke="#E2E8F0"
          strokeWidth={1}
          strokeDasharray="3,3"
        />
        <Line
          x1={29}
          y1={0}
          x2={29}
          y2={58}
          stroke="#E2E8F0"
          strokeWidth={1}
          strokeDasharray="3,3"
        />
        <Line
          x1={0}
          y1={0}
          x2={58}
          y2={58}
          stroke="#F1F5F9"
          strokeWidth={1}
        />
        <Line
          x1={58}
          y1={0}
          x2={0}
          y2={58}
          stroke="#F1F5F9"
          strokeWidth={1}
        />
      </Svg>
      <Text style={styles.miZiCharText}>{char}</Text>
    </View>
  );
}

export interface DictionaryDetailModalProps {
  visible: boolean;
  entry: DictionaryItem | null;
  onClose: () => void;
  onSelectEntry?: (next: DictionaryItem) => void;
  onToggleSaveNotebook?: (item: DictionaryItem) => void;
  onOpenLessonCard?: (item: DictionaryItem) => void;
  onPracticeSpeaking?: (word: VocabWord) => void;
  onPracticeWriting?: (word: VocabWord) => void;
}

export function DictionaryDetailModal(props: DictionaryDetailModalProps) {
  return props.visible && props.entry ? <DictionaryDetailModalContent key={props.entry.key} {...props} /> : null;
}

function DictionaryDetailModalContent({
  visible,
  entry,
  onClose,
  onSelectEntry,
  onToggleSaveNotebook,
  onOpenLessonCard,
  onPracticeSpeaking,
  onPracticeWriting,
}: DictionaryDetailModalProps) {
  const [tab, setTab] = useState<DetailTab>('meaning');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'success' | 'failure'>('idle');
  React.useEffect(() => {
    if (copyStatus === 'idle') return;
    const timer = setTimeout(() => setCopyStatus('idle'), 2200);
    return () => clearTimeout(timer);
  }, [copyStatus]);

  const detail = useMemo(
    () => (entry ? buildDictionaryEntryDetail(entry) : null),
    [entry]
  );

  if (!visible || !entry || !detail) return null;

  const asVocabWord: VocabWord = {
    id: entry.id || 1,
    hanzi: entry.hanzi,
    pinyin: entry.pinyin || '',
    meaning: entry.meaning,
    example: entry.example,
    examplePinyin: entry.examplePinyin,
    translation: entry.translation,
    learned: entry.learned,
  };

  const variants = otherReadings(entry);
  const canOpenLesson =
    ((entry.sourceType === 'hsk' &&
      entry.levelNum >= 1 &&
      entry.levelNum <= 6) ||
      (entry.sourceType === 'specialty' && entry.levelNum >= 100)) &&
    Boolean(entry.lessonPage) &&
    Boolean(onOpenLessonCard);

  const handleCopyWord = async () => {
    const text = `${entry.hanzi}${entry.pinyin ? ` (${entry.pinyin})` : ''} — ${entry.meaning}`;
    try {
      if (await Clipboard.setStringAsync(text)) {
        setCopyStatus('success');
        return;
      }
    } catch {
      // Browser clipboard API may still be available.
    }
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
        setCopyStatus('success');
        return;
      } catch {
        // Allow manual selection below.
      }
    }
    setCopyStatus('failure');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        stopSpeech();
        onClose();
      }}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={styles.backdropDismiss}
          activeOpacity={1}
          onPress={() => {
            stopSpeech();
            onClose();
          }}
        />

        <View style={styles.sheet}>
          {/* 1. Top Bar */}
          <View style={styles.topHeaderRow}>
            <TouchableOpacity
              activeOpacity={0.8}
              hitSlop={HitSlop.sm}
              style={styles.closeRoundBtn}
              onPress={() => {
                stopSpeech();
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel="Đóng chi tiết từ điển"
            >
              <CloseIcon size={17} color="#0F172A" />
            </TouchableOpacity>

            <Text style={styles.topHeaderTitle}>Chi tiết từ điển</Text>

            {onToggleSaveNotebook ? (
              <TouchableOpacity
                activeOpacity={0.84}
                hitSlop={HitSlop.sm}
                style={[
                  styles.savePillBtn,
                  entry.learned && styles.savePillBtnSaved,
                ]}
                onPress={() => onToggleSaveNotebook(entry)}
                accessibilityRole="button"
                accessibilityState={{ selected: entry.learned }}
                accessibilityLabel={
                  entry.learned ? 'Đã lưu trong Sổ tay' : 'Lưu vào Sổ tay'
                }
              >
                <StarBadgeSvg filled={entry.learned} />
                <Text
                  style={[
                    styles.savePillText,
                    entry.learned && styles.savePillTextSaved,
                  ]}
                >
                  {entry.learned ? 'Đã lưu' : 'Sổ tay'}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 72 }} />
            )}
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* 2. Hero Entry Card */}
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroMainInfo}>
                  <View style={styles.badgesRow}>
                    <View
                      style={[
                        styles.levelBadge,
                        entry.sourceType === 'specialty' &&
                          styles.levelBadgeSpecialty,
                        entry.sourceType === 'ai' && styles.levelBadgeAi,
                      ]}
                    >
                      <Text
                        style={[
                          styles.levelBadgeText,
                          entry.sourceType === 'specialty' &&
                            styles.levelBadgeTextSpecialty,
                          entry.sourceType === 'ai' && styles.levelBadgeTextAi,
                        ]}
                      >
                        {entry.badgeLabel}
                        {entry.lessonPage && entry.sourceType === 'hsk'
                          ? ` · Bài ${entry.lessonPage}`
                          : ''}
                      </Text>
                    </View>

                    {entry.partOfSpeech ? (
                      <View style={styles.posBadge}>
                        <Text style={styles.posBadgeText}>
                          {entry.partOfSpeech}
                        </Text>
                      </View>
                    ) : null}

                    <View style={styles.strokeCountBadge}>
                      <Text style={styles.strokeCountText}>
                        {detail.totalStrokes ? detail.totalStrokes + ' nét' : 'Chưa rõ số nét'}
                      </Text>
                    </View>
                  </View>

                  <Text selectable style={styles.heroHanziText}>{entry.hanzi}</Text>
                  {entry.pinyin ? (
                    <Text style={styles.heroPinyinText}>{entry.pinyin}</Text>
                  ) : null}
                </View>

                {entry.sourceType === 'hsk' ||
                entry.sourceType === 'specialty' ? (
                  <WordThumbAvatar
                    word={asVocabWord}
                    level={
                      entry.levelNum >= 1 && entry.levelNum <= 6
                        ? entry.levelNum
                        : 1
                    }
                    size={72}
                  />
                ) : (
                  <MiZiGeCharTile char={entry.hanzi.charAt(0)} />
                )}
              </View>

              {/* Audio & Copy Strip */}
              <View style={styles.audioStripRow}>
                <TouchableOpacity
                  activeOpacity={0.82}
                  style={styles.audioActionChipPrimary}
                  onPress={() => speakChinese(entry.hanzi, false)}
                  accessibilityRole="button"
                  accessibilityLabel={`Nghe chuẩn từ ${entry.hanzi}`}
                >
                  <SpeakerIcon size={16} color={ACCENT} />
                  <Text style={styles.audioActionPrimaryText}>Nghe chuẩn</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.82}
                  style={styles.audioActionChip}
                  onPress={() => speakChineseAtRate(entry.hanzi, 0.68)}
                  accessibilityRole="button"
                  accessibilityLabel={`Nghe chậm từ ${entry.hanzi}`}
                >
                  <Text style={styles.audioActionText}>🐢 Chậm 0.7x</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.82}
                  style={styles.audioActionChip}
                  onPress={() => void handleCopyWord()}
                  accessibilityRole="button"
                  accessibilityLabel="Sao chép mục từ này"
                >
                  <CopyGlyphSvg />
                  <Text style={styles.audioActionText}>
                    {copyStatus === 'success' ? 'Đã chép ✓' : 'Chép'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {copyStatus === 'failure' && (
              <View style={styles.sectionCard}>
                <Text accessibilityRole="alert" style={styles.emptyHintText}>Chưa sao chép được. Nhấn giữ dòng dưới để chép thủ công.</Text>
                <Text selectable>{[entry.hanzi, entry.pinyin, entry.meaning].filter(Boolean).join(' · ')}</Text>
              </View>
            )}

            {/* 3. Segmented Detail Tabs: Nghĩa & Ví dụ | Chiết tự (N) | Từ ghép (M) */}
            <View style={styles.tabsSegmentBar} accessibilityRole="tablist">
              {(
                [
                  { key: 'meaning', label: 'Nghĩa & Ví dụ' },
                  {
                    key: 'radicals',
                    label: `Chiết tự (${detail.characters.length})`,
                  },
                  {
                    key: 'compounds',
                    label: `Từ ghép (${detail.compounds.length})`,
                  },
                ] as const
              ).map((t) => {
                const active = tab === t.key;
                return (
                  <TouchableOpacity
                    key={t.key}
                    activeOpacity={0.84}
                    style={[
                      styles.segmentTabBtn,
                      active && styles.segmentTabBtnActive,
                    ]}
                    onPress={() => setTab(t.key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                  >
                    <Text
                      style={[
                        styles.segmentTabText,
                        active && styles.segmentTabTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* TAB 1: Nghĩa tiếng Việt & Câu ví dụ song ngữ */}
            {tab === 'meaning' ? (
              <View style={styles.tabPanelStack}>
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionCardTitle}>Nghĩa tiếng Việt</Text>
                  <View style={{ gap: 6 }}>
                    {detail.senses.map((sense, idx) => (
                      <View key={idx} style={styles.senseBulletRow}>
                        <View style={styles.senseDot} />
                        <Text style={styles.senseMainText}>{sense}</Text>
                      </View>
                    ))}
                  </View>

                  {onSelectEntry && variants.length > 0 && (
                    <View style={{ gap: 6 }}>
                      <Text style={styles.sectionCardTitle}>Cách đọc và nghĩa khác</Text>
                      {variants.map(word => (
                        <TouchableOpacity key={word.key} accessibilityRole="button"
                          style={styles.jumpLessonLinkBtn} onPress={() => onSelectEntry(word)}>
                          <Text style={styles.jumpLessonLinkText}>{word.pinyin} · {word.badgeLabel} · {word.meaning}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  {canOpenLesson ? (
                    <TouchableOpacity
                      activeOpacity={0.84}
                      style={styles.jumpLessonLinkBtn}
                      onPress={() => {
                        onClose();
                        onOpenLessonCard?.(entry);
                      }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.jumpLessonLinkText}>
                        📖 Xem từ này trong {entry.badgeLabel} · Bài{' '}
                        {entry.lessonPage} →
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                <View style={styles.sectionCard}>
                  <Text style={styles.sectionCardTitle}>
                    Câu ví dụ ngữ cảnh
                  </Text>
                  {detail.examples.length === 0 ? (
                    <Text style={styles.emptyHintText}>
                      Bấm sang tab «Chiết tự» để xem cấu tạo bộ thủ & mẹo nhớ chữ
                      «{entry.hanzi}», hoặc xem «Từ ghép» liên quan.
                    </Text>
                  ) : (
                    <View style={{ gap: 10 }}>
                      {detail.examples.map((ex, i) => (
                        <View key={i} style={styles.exampleBox}>
                          <View style={styles.exampleTopRow}>
                            <Text style={styles.exampleZhText}>{ex.zh}</Text>
                            <TouchableOpacity
                              activeOpacity={0.8}
                              hitSlop={HitSlop.sm}
                              style={styles.exampleSpeakerBtn}
                              onPress={() =>
                                speakChineseAtRate(
                                  ex.zh,
                                  SENTENCE_SPEECH_RATE
                                )
                              }
                              accessibilityRole="button"
                              accessibilityLabel={`Nghe câu ví dụ ${ex.zh}`}
                            >
                              <SpeakerIcon size={16} color={ACCENT} />
                            </TouchableOpacity>
                          </View>
                          {ex.pinyin ? (
                            <Text style={styles.examplePinyinText}>
                              {ex.pinyin}
                            </Text>
                          ) : null}
                          <Text style={styles.exampleViText}>{ex.vi}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            ) : null}

            {/* TAB 2: Chiết tự Bộ thủ & Câu chuyện Mẹo nhớ */}
            {tab === 'radicals' ? (
              <View style={styles.tabPanelStack}>
                {detail.characters.map((chInfo) => (
                  <View key={chInfo.char} style={styles.sectionCard}>
                    <View style={styles.radicalCardHeader}>
                      <MiZiGeCharTile char={chInfo.char} />
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={styles.radicalTitleRow}>
                          <Text style={styles.radicalCharHeading}>
                            Chữ «{chInfo.char}»
                          </Text>
                          <View style={styles.strokeCountBadge}>
                            <Text style={styles.strokeCountText}>
                              {chInfo.strokeCount ? chInfo.strokeCount + ' nét' : 'Chưa rõ số nét'}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.radicalDecompLine}>
                          🧩 {chInfo.decomposition}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.mnemonicStoryBox}>
                      <Text style={styles.mnemonicStoryLabel}>
                        💡 Mẹo nhớ hình tượng
                      </Text>
                      <Text style={styles.mnemonicStoryBody}>
                        {chInfo.mnemonicTip}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {/* TAB 3: Từ ghép & Từ cùng gốc chữ Hán */}
            {tab === 'compounds' ? (
              <View style={styles.tabPanelStack}>
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionCardTitle}>
                    Từ ghép chứa chữ trong «{entry.hanzi}»
                  </Text>
                  {detail.compounds.length === 0 ? (
                    <Text style={styles.emptyHintText}>
                      Chưa có từ ghép mở rộng khác cho mục từ này trong kho cục
                      bộ.
                    </Text>
                  ) : (
                    <View style={{ gap: 8 }}>
                      {detail.compounds.map((comp) => (
                        <View key={comp.key} style={styles.compoundRow}>
                          <TouchableOpacity
                            activeOpacity={0.82}
                            style={styles.compoundMainTap}
                            onPress={() => onSelectEntry?.(comp)}
                            accessibilityRole="button"
                            accessibilityLabel={`Tra từ ghép ${comp.hanzi} ${comp.pinyin}: ${comp.meaning}`}
                          >
                            <View style={styles.compoundHeaderLine}>
                              <Text style={styles.compoundHanzi}>
                                {comp.hanzi}
                              </Text>
                              {comp.pinyin ? (
                                <Text style={styles.compoundPinyin}>
                                  {comp.pinyin}
                                </Text>
                              ) : null}
                              <View style={styles.compoundMiniTag}>
                                <Text style={styles.compoundMiniTagText}>
                                  {comp.badgeLabel}
                                </Text>
                              </View>
                            </View>
                            <Text
                              style={styles.compoundMeaning}
                              numberOfLines={2}
                            >
                              {comp.meaning}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            activeOpacity={0.8}
                            hitSlop={HitSlop.sm}
                            style={styles.exampleSpeakerBtn}
                            onPress={() => speakChinese(comp.hanzi, false)}
                            accessibilityRole="button"
                            accessibilityLabel={`Nghe ${comp.hanzi}`}
                          >
                            <SpeakerIcon size={16} color="#1E293B" />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            ) : null}
          </ScrollView>

          {/* 4. Sticky Practice Action Dock */}
          {onPracticeSpeaking || onPracticeWriting ? (
            <View style={styles.bottomPracticeDock}>
              {onPracticeSpeaking ? (
                <TouchableOpacity
                  activeOpacity={0.86}
                  style={styles.practiceDockBtnSecondary}
                  onPress={() => {
                    stopSpeech();
                    onClose();
                    onPracticeSpeaking(asVocabWord);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Luyện phát âm từ ${entry.hanzi}`}
                >
                  <MicIcon size={17} color="#1D4ED8" />
                  <Text style={styles.practiceDockSecondaryText}>
                    Luyện phát âm
                  </Text>
                </TouchableOpacity>
              ) : null}

              {onPracticeWriting ? (
                <TouchableOpacity
                  activeOpacity={0.86}
                  style={styles.practiceDockBtnPrimary}
                  onPress={() => {
                    stopSpeech();
                    onClose();
                    onPracticeWriting(asVocabWord);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Tập viết nét chữ ${entry.hanzi}`}
                >
                  <PenBrushIcon size={17} color="#FFFFFF" />
                  <Text style={styles.practiceDockPrimaryText}>
                    Tập viết chữ
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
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
  backdropDismiss: {
    height: 54,
  },
  sheet: {
    flex: 1,
    backgroundColor: '#F6F7FB',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: 'hidden',
  },
  topHeaderRow: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  closeRoundBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topHeaderTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '900',
    color: '#0F172A',
  },
  savePillBtn: {
    minHeight: 36,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  savePillBtnSaved: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  savePillText: {
    fontSize: 12.5,
    lineHeight: 16,
    fontWeight: '800',
    color: '#334155',
  },
  savePillTextSaved: {
    color: '#B45309',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 24,
    gap: 12,
  },

  // Hero Card
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroMainInfo: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  levelBadge: {
    backgroundColor: ACCENT_SOFT,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  levelBadgeSpecialty: {
    backgroundColor: '#FEF3C7',
  },
  levelBadgeAi: {
    backgroundColor: '#EDE8FD',
  },
  levelBadgeText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
    color: ACCENT,
  },
  levelBadgeTextSpecialty: {
    color: '#B45309',
  },
  levelBadgeTextAi: {
    color: PURPLE_ACCENT,
  },
  posBadge: {
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  posBadgeText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  strokeCountBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  strokeCountText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#475569',
  },
  heroHanziText: {
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  heroPinyinText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: ACCENT,
  },
  audioStripRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  audioActionChipPrimary: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: ACCENT_SOFT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  audioActionPrimaryText: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '800',
    color: ACCENT,
  },
  audioActionChip: {
    minHeight: 36,
    paddingHorizontal: 11,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  audioActionText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
    color: '#334155',
  },

  // Segmented Tabs
  tabsSegmentBar: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 14,
    padding: 3,
    gap: 3,
  },
  segmentTabBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  segmentTabBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  segmentTabText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
    color: '#475569',
  },
  segmentTabTextActive: {
    fontWeight: '800',
    color: '#0F172A',
  },

  // Detail Cards
  tabPanelStack: {
    gap: 11,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 10,
  },
  sectionCardTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '900',
    color: '#0F172A',
  },
  senseBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  senseDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: ACCENT,
    marginTop: 7,
  },
  senseMainText: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: '#0F172A',
  },
  jumpLessonLinkBtn: {
    marginTop: 4,
    alignSelf: 'flex-start',
    backgroundColor: '#F0FDF4',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  jumpLessonLinkText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: ACCENT,
  },
  emptyHintText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    color: '#64748B',
  },
  exampleBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 3,
  },
  exampleTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  exampleZhText: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  exampleSpeakerBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  examplePinyinText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: ACCENT,
  },
  exampleViText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    color: '#334155',
  },

  // Radicals & Mi-Zi-Ge Tile
  miZiBox: {
    width: 58,
    height: 58,
    borderRadius: 13,
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  miZiCharText: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '900',
    color: '#0F172A',
  },
  radicalCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  radicalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  radicalCharHeading: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '900',
    color: '#0F172A',
  },
  radicalDecompLine: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '700',
    color: ACCENT,
  },
  mnemonicStoryBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 11,
    gap: 4,
  },
  mnemonicStoryLabel: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: '#B45309',
  },
  mnemonicStoryBody: {
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '500',
    color: '#334155',
  },

  // Compounds
  compoundRow: {
    backgroundColor: '#F8FAFC',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  compoundMainTap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  compoundHeaderLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
  },
  compoundHanzi: {
    fontSize: 16.5,
    lineHeight: 22,
    fontWeight: '900',
    color: '#0F172A',
  },
  compoundPinyin: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: ACCENT,
  },
  compoundMiniTag: {
    backgroundColor: '#E2E8F0',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  compoundMiniTagText: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '700',
    color: '#334155',
  },
  compoundMeaning: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '500',
    color: '#475569',
  },

  // Bottom Practice Dock
  bottomPracticeDock: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  practiceDockBtnSecondary: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  practiceDockSecondaryText: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  practiceDockBtnPrimary: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: Zen.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  practiceDockPrimaryText: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});

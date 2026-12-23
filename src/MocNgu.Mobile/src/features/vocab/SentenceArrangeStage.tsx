import React from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Polygon,
  Rect,
  Stop,
} from 'react-native-svg';
import { Zen } from '../../theme';
import { SENTENCE_SPEECH_RATE, speakChineseAtRate } from '../../utils/speech';

const PET_BONG_BOARD = require('../../../assets/pets/pet-bong-board.png');
const PET_BONG_CHEER = require('../../../assets/pets/pet-bong-cheer.png');

export interface ArrangeTileItem {
  id: string;
  text: string;
}

export interface ArrangeFeaturedWord {
  hanzi: string;
  pinyin: string;
  meaning: string;
}

export interface SentenceArrangeStageProps {
  vietnamesePrompt: string;
  hanziSentence: string;
  pinyin?: string;
  status: 'assembling' | 'wrong' | 'correct';
  pickedTiles: ArrangeTileItem[];
  bankTiles: ArrangeTileItem[];
  pickedIds: ReadonlySet<string> | readonly string[];
  featuredWords?: ArrangeFeaturedWord[];
  onTapBankTile: (tile: ArrangeTileItem, idx: number) => void;
  onRemovePickedTile: (tile: ArrangeTileItem, pos: number) => void;
  onCheck: () => void;
  onContinue: () => void;
  onRevealModel?: () => void;
  revealedAnswer?: string;
}

function SproutPairSvg() {
  return (
    <Svg width={34} height={24} viewBox="0 0 34 24" fill="none">
      <Path
        d="M17 22C17 15 13 9 5 8C6 15 10 20 17 22Z"
        fill="#6BD425"
        stroke="#2E7D14"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Path
        d="M17 22C18 13 22 5 31 4C30 12 25 19 17 22Z"
        fill="#8CF03A"
        stroke="#2E7D14"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function MegaphoneSvg() {
  return (
    <Svg width={26} height={24} viewBox="0 0 26 24" fill="none">
      <Path
        d="M4 9.5H8.5L17 4.5V19.5L8.5 14.5H4C3 14.5 2.5 13.8 2.5 12.8V11.2C2.5 10.2 3 9.5 4 9.5Z"
        fill="#FF9F1C"
        stroke="#B44D00"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      <Path
        d="M8.5 9.5H4C3 9.5 2.5 10.2 2.5 11.2V12.8C2.5 13.8 3 14.5 4 14.5H8.5V9.5Z"
        fill="#E63946"
        stroke="#9B1C24"
        strokeWidth={1.3}
      />
      <Path
        d="M6 14.5L7.5 19.2H5L3.8 14.5"
        fill="#FFB703"
        stroke="#B44D00"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <Path
        d="M19.5 8.5C21 9.8 21.8 11 21.8 12C21.8 13 21 14.2 19.5 15.5"
        stroke="#FF9F1C"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Path
        d="M21.8 6.2C23.7 8 24.7 10 24.7 12C24.7 14 23.7 16 21.8 17.8"
        stroke="#FFBD3D"
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function PawWatermarkSvg() {
  return (
    <Svg width={22} height={20} viewBox="0 0 24 22" fill="none">
      <Ellipse cx={12} cy={15} rx={5.2} ry={4.2} fill="#F29E38" opacity={0.48} />
      <Circle cx={5.5} cy={10} r={2.2} fill="#F29E38" opacity={0.48} />
      <Circle cx={9.4} cy={6.2} r={2.2} fill="#F29E38" opacity={0.48} />
      <Circle cx={14.6} cy={6.2} r={2.2} fill="#F29E38" opacity={0.48} />
      <Circle cx={18.5} cy={10} r={2.2} fill="#F29E38" opacity={0.48} />
    </Svg>
  );
}

function PlayTriangleSvg({ size = 16 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <Polygon
        points="4,2.5 17.5,10 4,17.5"
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function PraiseUnderlineSvg() {
  return (
    <Svg width={118} height={10} viewBox="0 0 118 10" fill="none">
      <Path
        d="M4 6.5C38 2 80 2 114 6.5"
        stroke="#7AE563"
        strokeWidth={3.2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function GlossyActionButton({
  label,
  variant,
  disabled = false,
  onPress,
}: {
  label: string;
  variant: 'orange' | 'green';
  disabled?: boolean;
  onPress: () => void;
}) {
  const isOrange = variant === 'orange';
  const bottomBorder = isOrange ? '#D95500' : '#1D8709';
  const topHighlight = isOrange ? '#FFE07D' : '#BEFC8E';

  return (
    <TouchableOpacity
      activeOpacity={0.86}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.glossyBtnOuter,
        {
          backgroundColor: bottomBorder,
          borderColor: bottomBorder,
        },
        disabled && styles.glossyBtnDisabled,
      ]}
    >
      <View style={styles.glossyBtnInner}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 260 56"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <LinearGradient id={`grad-${variant}`} x1="0" y1="0" x2="0" y2="1">
              <Stop
                offset="0%"
                stopColor={isOrange ? '#FFC83B' : '#8CF449'}
              />
              <Stop
                offset="52%"
                stopColor={isOrange ? '#FF9811' : '#4FD822'}
              />
              <Stop
                offset="100%"
                stopColor={isOrange ? '#FF7700' : '#2DB813'}
              />
            </LinearGradient>
          </Defs>
          <Rect
            x={0}
            y={0}
            width={260}
            height={56}
            rx={28}
            fill={`url(#grad-${variant})`}
          />
          <Rect
            x={14}
            y={4}
            width={232}
            height={14}
            rx={7}
            fill={topHighlight}
            opacity={0.42}
          />
        </Svg>

        <View style={styles.glossyBtnContent}>
          <PlayTriangleSvg size={15} />
          <Text style={styles.glossyBtnText}>{label}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

/**
 * Shared mobile-first Sentence Arrangement stage used in both Guided Mastery and Practice Mode.
 * Always plays audio at SENTENCE_SPEECH_RATE (0.7) for maximum clarity.
 */
export function SentenceArrangeStage({
  vietnamesePrompt,
  hanziSentence,
  pinyin,
  status,
  pickedTiles,
  bankTiles,
  pickedIds,
  featuredWords,
  onTapBankTile,
  onRemovePickedTile,
  onCheck,
  onContinue,
  onRevealModel,
  revealedAnswer,
}: SentenceArrangeStageProps) {
  const { width } = useWindowDimensions();
  const isNarrow = width < 380;
  const isCorrect = status === 'correct';
  const isWrong = status === 'wrong';

  const isTilePicked = (id: string): boolean => {
    if (pickedIds instanceof Set) return pickedIds.has(id);
    return (pickedIds as readonly string[]).includes(id);
  };

  const replaySentenceSlow = () => {
    if (hanziSentence) {
      speakChineseAtRate(hanziSentence, SENTENCE_SPEECH_RATE);
    }
  };

  const renderTileButton = (
    tile: ArrangeTileItem,
    key: string,
    onPress: () => void,
    disabled = false
  ) => (
    <TouchableOpacity
      key={key}
      activeOpacity={0.82}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Từ ${tile.text}`}
      style={[
        styles.wordTile3D,
        isNarrow && styles.wordTile3DNarrow,
      ]}
    >
      <Text
        style={[
          styles.wordTile3DText,
          isNarrow && styles.wordTile3DTextNarrow,
        ]}
      >
        {tile.text}
      </Text>
    </TouchableOpacity>
  );

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[
        styles.scrollContent,
        isNarrow && styles.scrollContentNarrow,
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Mascot Bông + Wooden Signboard */}
      <View
        style={[
          styles.heroRow,
          !isCorrect && styles.heroRowWithLegs,
        ]}
      >
        <Image
          source={PET_BONG_BOARD}
          resizeMode="contain"
          style={[
            styles.bongBoardImg,
            isNarrow && styles.bongBoardImgNarrow,
          ]}
          accessibilityLabel="Linh thú Bông cầm bảng gợi ý câu"
        />

        <View style={styles.boardColumn}>
          <View style={styles.sproutBadgeWrap} pointerEvents="none">
            <SproutPairSvg />
          </View>

          <TouchableOpacity
            activeOpacity={0.88}
            onPress={replaySentenceSlow}
            accessibilityRole="button"
            accessibilityLabel={`Nghe lại câu ở tốc độ 0.7: ${vietnamesePrompt}`}
            style={styles.woodFrameOuter}
          >
            <View style={styles.woodPlankInner}>
              {/* Four brass corner rivets */}
              <View style={[styles.rivet, styles.rivetTL]} />
              <View style={[styles.rivet, styles.rivetTR]} />
              <View style={[styles.rivet, styles.rivetBL]} />
              <View style={[styles.rivet, styles.rivetBR]} />

              <View style={styles.boardBodyRow}>
                <View style={styles.megaphoneWrap}>
                  <MegaphoneSvg />
                </View>
                <Text
                  style={[
                    styles.boardPromptText,
                    isNarrow && styles.boardPromptTextNarrow,
                  ]}
                >
                  {vietnamesePrompt}
                </Text>
              </View>

              <View style={styles.boardFooterRow}>
                <Text style={styles.boardRateHint}>
                  0,7× · Chạm bảng để nghe
                </Text>
                <PawWatermarkSvg />
              </View>
            </View>
          </TouchableOpacity>

          {!isCorrect ? (
            <View style={styles.woodLegsRow} pointerEvents="none">
              <View style={styles.woodLeg} />
              <View style={styles.woodLeg} />
            </View>
          ) : null}
        </View>
      </View>

      {/* Center Sky-Blue Card: Unarranged/Assembling vs Correct Unified Frame */}
      {isCorrect ? (
        <View style={styles.correctCardOuter}>
          <View style={styles.correctCardDashedInner}>
            <View style={styles.tilesWrapRow}>
              {pickedTiles.map((tile) =>
                renderTileButton(tile, `ok-${tile.id}`, () => {
                  speakChineseAtRate(tile.text, SENTENCE_SPEECH_RATE);
                })
              )}
            </View>

            {pinyin ? (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={replaySentenceSlow}
                style={styles.correctPinyinBtn}
                accessibilityRole="button"
                accessibilityLabel="Nghe cả câu tốc độ 0.7"
              >
                <Text style={styles.correctPinyinText}>
                  🔊 0,7× · {pinyin}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : (
        <View style={styles.assemblingCardOuter}>
          {/* Answer Drop Tray */}
          <View
            style={[
              styles.answerDashedTray,
              isWrong && styles.answerDashedTrayWrong,
            ]}
          >
            {pickedTiles.length === 0 ? (
              <Text style={styles.answerPlaceholderText}>
                Chọn các từ bên dưới để ghép thành câu đơn...
              </Text>
            ) : (
              <View style={styles.tilesWrapRow}>
                {pickedTiles.map((tile, pos) =>
                  renderTileButton(tile, `pick-${tile.id}-${pos}`, () =>
                    onRemovePickedTile(tile, pos)
                  )
                )}
              </View>
            )}
          </View>

          {/* Word Bank */}
          <View style={styles.tilesWrapRow}>
            {bankTiles.map((tile, idx) => {
              const used = isTilePicked(tile.id);
              if (used) {
                return (
                  <View
                    key={`ghost-${tile.id}`}
                    style={[
                      styles.wordTileGhost,
                      isNarrow && styles.wordTile3DNarrow,
                    ]}
                  >
                    <Text style={styles.wordTileGhostText}>{tile.text}</Text>
                  </View>
                );
              }
              return renderTileButton(tile, `bank-${tile.id}`, () =>
                onTapBankTile(tile, idx)
              );
            })}
          </View>

          {isWrong ? (
            <View style={styles.wrongHintBox}>
              <Text style={styles.wrongHintText}>
                Chưa khớp thứ tự câu — chạm từ trên khay để xếp lại nhé!
              </Text>
              {revealedAnswer ? (
                <Text style={styles.wrongHintText}>{revealedAnswer}</Text>
              ) : onRevealModel ? (
                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={onRevealModel}
                  style={styles.revealModelBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.revealModelText}>Xem đáp án mẫu</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </View>
      )}

      {/* Bottom Action Area */}
      {isCorrect ? (
        <View style={styles.celebrateSection}>
          <View style={styles.celebrateRow}>
            <Image
              source={PET_BONG_CHEER}
              resizeMode="contain"
              style={[
                styles.bongCheerImg,
                isNarrow && styles.bongCheerImgNarrow,
              ]}
              accessibilityLabel="Linh thú Bông chúc mừng chính xác"
            />

            <View style={styles.celebrateRightCol}>
              <View style={styles.praiseBubble}>
                <Text
                  style={[
                    styles.praiseTitle,
                    isNarrow && styles.praiseTitleNarrow,
                  ]}
                >
                  Chính xác!
                </Text>
                <PraiseUnderlineSvg />
              </View>

              <GlossyActionButton
                label="Tiếp tục"
                variant="green"
                onPress={onContinue}
              />
            </View>
          </View>

          {featuredWords && featuredWords.length > 0 ? (
            <View style={styles.featuredCard}>
              <Text style={styles.featuredCardHeader}>
                Từ đã học gặp trong câu đơn này (chạm nghe 0,7×):
              </Text>
              <View style={styles.featuredChipsWrap}>
                {featuredWords.map((fw) => (
                  <TouchableOpacity
                    key={fw.hanzi}
                    activeOpacity={0.8}
                    style={styles.featuredChip}
                    onPress={() =>
                      speakChineseAtRate(fw.hanzi, SENTENCE_SPEECH_RATE)
                    }
                    accessibilityRole="button"
                  >
                    <Text style={styles.featuredChipHz}>{fw.hanzi}</Text>
                    <Text style={styles.featuredChipVi}>
                      {fw.pinyin} · {fw.meaning}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.checkBtnWrap}>
          <GlossyActionButton
            label="Kiểm tra câu"
            variant="orange"
            disabled={pickedTiles.length === 0}
            onPress={onCheck}
          />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 24,
    gap: 14,
  },
  scrollContentNarrow: {
    paddingHorizontal: 10,
    gap: 11,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 4,
    marginBottom: -4,
  },
  heroRowWithLegs: {
    marginBottom: -6,
  },
  bongBoardImg: {
    width: 122,
    height: 128,
    marginRight: -16,
    marginBottom: 4,
    zIndex: 2,
  },
  bongBoardImgNarrow: {
    width: 104,
    height: 110,
    marginRight: -14,
  },
  boardColumn: {
    flex: 1,
    zIndex: 1,
    position: 'relative',
  },
  sproutBadgeWrap: {
    position: 'absolute',
    top: -15,
    right: 14,
    zIndex: 3,
  },
  woodFrameOuter: {
    borderRadius: 20,
    backgroundColor: '#ED8C2D',
    borderWidth: 2,
    borderColor: '#C56410',
    borderBottomWidth: 5,
    borderBottomColor: '#B4560A',
    padding: 5,
  },
  woodPlankInner: {
    borderRadius: 15,
    backgroundColor: '#FDF0D5',
    borderWidth: 1.5,
    borderColor: '#DFB67A',
    paddingHorizontal: 13,
    paddingTop: 12,
    paddingBottom: 7,
    minHeight: 92,
    justifyContent: 'space-between',
    position: 'relative',
  },
  rivet: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E19E36',
  },
  rivetTL: { top: 6, left: 6 },
  rivetTR: { top: 6, right: 6 },
  rivetBL: { bottom: 6, left: 6 },
  rivetBR: { bottom: 6, right: 6 },
  boardBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 4,
    paddingRight: 2,
  },
  megaphoneWrap: {
    flexShrink: 0,
  },
  boardPromptText: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '800',
    color: '#5A2C0B',
  },
  boardPromptTextNarrow: {
    fontSize: 14.5,
    lineHeight: 20,
  },
  boardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingLeft: 6,
  },
  boardRateHint: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#A65B1E',
  },
  woodLegsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 28,
  },
  woodLeg: {
    width: 16,
    height: 12,
    backgroundColor: '#D97719',
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: '#A84E06',
  },
  assemblingCardOuter: {
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#9AC8F7',
    borderBottomWidth: 5,
    borderBottomColor: '#7CB6F2',
    padding: 13,
    gap: 13,
  },
  answerDashedTray: {
    minHeight: 74,
    borderRadius: 18,
    backgroundColor: '#EAF4FF',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#93C0EE',
    paddingHorizontal: 12,
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  answerDashedTrayWrong: {
    backgroundColor: '#FFF3EC',
    borderColor: '#EA580C',
  },
  answerPlaceholderText: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '700',
    color: '#143E7D',
    textAlign: 'center',
  },
  correctCardOuter: {
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#A4D1FA',
    borderBottomWidth: 5,
    borderBottomColor: '#86BDF2',
    padding: 8,
  },
  correctCardDashedInner: {
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#98C4F2',
    paddingVertical: 15,
    paddingHorizontal: 10,
    gap: 10,
    alignItems: 'center',
  },
  correctPinyinBtn: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#EFFCE8',
    borderWidth: 1,
    borderColor: '#B8E4AC',
  },
  correctPinyinText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '700',
    color: '#1B5E20',
  },
  tilesWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
  },
  wordTile3D: {
    minHeight: 48,
    minWidth: 56,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 15,
    backgroundColor: '#FFF5D6',
    borderWidth: 1.8,
    borderColor: '#F3BA59',
    borderBottomWidth: 4.5,
    borderBottomColor: '#E19E36',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordTile3DNarrow: {
    minHeight: 48,
    minWidth: 50,
    paddingHorizontal: 11,
  },
  wordTile3DText: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '800',
    color: '#103A78',
  },
  wordTile3DTextNarrow: {
    fontSize: 19,
    lineHeight: 25,
  },
  wordTileGhost: {
    minHeight: 48,
    minWidth: 56,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 15,
    backgroundColor: '#F1F6FC',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#C4DCF6',
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.55,
  },
  wordTileGhostText: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '800',
    color: 'transparent',
  },
  wrongHintBox: {
    borderRadius: 14,
    backgroundColor: '#FFF4ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 5,
    alignItems: 'center',
  },
  wrongHintText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '700',
    color: '#C2410C',
    textAlign: 'center',
  },
  revealModelBtn: {
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  revealModelText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '800',
    color: Zen.primary,
    textDecorationLine: 'underline',
  },
  checkBtnWrap: {
    alignItems: 'center',
    paddingTop: 2,
    paddingBottom: 6,
  },
  glossyBtnOuter: {
    minHeight: 56,
    minWidth: 224,
    width: '100%',
    maxWidth: 270,
    borderRadius: 999,
    paddingBottom: 4,
    borderWidth: 1.5,
    alignSelf: 'center',
  },
  glossyBtnDisabled: {
    opacity: 0.48,
  },
  glossyBtnInner: {
    height: 52,
    borderRadius: 999,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glossyBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  glossyBtnText: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '900',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  celebrateSection: {
    gap: 12,
    paddingTop: 2,
  },
  celebrateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bongCheerImg: {
    width: 134,
    height: 156,
  },
  bongCheerImgNarrow: {
    width: 112,
    height: 130,
  },
  celebrateRightCol: {
    flex: 1,
    gap: 11,
    justifyContent: 'center',
  },
  praiseBubble: {
    borderRadius: 26,
    backgroundColor: '#EFFCE8',
    borderWidth: 1.8,
    borderStyle: 'dashed',
    borderColor: '#8AD979',
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  praiseTitle: {
    fontSize: 25,
    lineHeight: 30,
    fontWeight: '900',
    color: '#139E1A',
    textAlign: 'center',
  },
  praiseTitleNarrow: {
    fontSize: 22,
    lineHeight: 27,
  },
  featuredCard: {
    borderRadius: 16,
    backgroundColor: '#F6FBF8',
    borderWidth: 1,
    borderColor: '#CBE7D6',
    padding: 12,
    gap: 8,
  },
  featuredCardHeader: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
    color: Zen.inkMuted,
  },
  featuredChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  featuredChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#B8E0C8',
  },
  featuredChipHz: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  featuredChipVi: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
    color: Zen.inkMuted,
  },
});

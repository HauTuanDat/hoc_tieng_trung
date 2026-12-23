import React, { useId, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { HitSlop, Zen } from '../../theme';
import { VocabWord } from '../../types';
import { speakChinese, speakListeningChinese } from '../../utils/speech';
import {
  BookOpenIcon,
  ChevronRightIcon,
  CloseIcon,
  GearIcon,
  RetryIcon,
  SpeakerIcon,
  SwordsIcon,
  TrophyIcon,
} from '../../components/Icons';
import {
  ARENA_BATTLE_PORTRAIT_BG,
  ArenaDamagePopup,
  ArenaQuestion,
  CompanionMeta,
  hasBattleModel,
  MAX_HP,
  ULTIMATE_MAX_CHARGE,
} from './arenaData';
import { ArenaTurnPhase } from './arenaBattleMotion';
import { ArenaElementalVfx, ArenaImpactBloom } from './ArenaElementalVfx';
import { ArenaCombatModels } from './ArenaCombatModels';
import { styles } from './arenaStyles';

function WhiteGamepadMiniIcon({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6.5 7h11a4.5 4.5 0 0 1 4.4 5.4l-.8 3.9a2.7 2.7 0 0 1-4.7 1.2L14.6 15H9.4l-1.8 2.5a2.7 2.7 0 0 1-4.7-1.2l-.8-3.9A4.5 4.5 0 0 1 6.5 7Z"
        fill="#FFFFFF"
      />
      <Path
        d="M7.8 10v3.2M6.2 11.6h3.2"
        stroke="#24467B"
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      <Circle cx={15.2} cy={10.8} r={1} fill="#24467B" />
      <Circle cx={17.3} cy={12.3} r={1} fill="#24467B" />
    </Svg>
  );
}

export interface ArenaBattleCourtViewProps {
  level?: number;
  userName?: string;
  currentQ: ArenaQuestion;
  qIdx: number;
  totalQuestions: number;
  missedIndices: number[];
  onContinue: () => void;
  playerPet: CompanionMeta;
  botPet: CompanionMeta;
  playerHp: number;
  playerMaxHp?: number;
  botHp: number;
  botMaxHp: number;
  combo: number;
  rage: number;
  isUltimateFx: boolean;
  usedFiftyFifty: boolean;
  eliminatedOptions: number[];
  shadowDodgeReady: boolean;
  isPractice: boolean;
  isRetryRound: boolean;
  turnPhase: ArenaTurnPhase;
  questionProgress: Animated.Value;
  reducedMotion: boolean;
  secondsLeft: number;
  pickedOption: number | null;
  timedOutTurn: boolean;
  combatLog: string;
  damagePopup: ArenaDamagePopup | null;
  idleBob: Animated.Value;
  playerMotion: Animated.Value;
  botMotion: Animated.Value;
  impactProgress: Animated.Value;
  onQuitBattle: () => void;
  onResolveTurn: (optionIdx: number) => void;
  onCastUltimate: () => void;
  onUseFiftyFifty: () => void;
}

type Point = { x: number; y: number };

const strikeMotifs: Record<string, string> = {
  Bong: 'M78 19L123 14L136 3L138 15L150 19L138 24L134 36L123 25Z',
  FireFox: 'M58 32L102 12L112 3L109 14L147 6L116 26L90 33Z M77 27L125 17L146 15L105 35Z',
  WaterDragon: 'M52 29Q90 2 126 9Q144 12 148 18Q121 14 96 24Q73 33 52 29Z M65 36Q108 15 142 26Q119 25 95 32Z',
  IceWolf: 'M55 19L118 9L128 0L133 12L150 19L135 24L122 37L119 28Z M84 8L115 2L108 9Z',
  GoldPhoenix: 'M52 19Q112 20 139 3L136 14L150 19L136 24L139 35Q112 18 52 19Z',
  ForestStag: 'M57 19Q100 3 148 17Q114 32 57 19Z M91 11Q108 1 120 2Q113 12 91 11Z M94 26Q118 27 130 34Q105 35 94 26Z',
  ShadowCat: 'M55 32Q103 26 149 3Q142 26 113 36Q132 23 122 20Z M59 23Q101 8 132 9Q95 13 59 23Z',
};

function ArenaStrike({
  origin,
  target,
  motion,
  companion,
  ultimate,
}: {
  origin: Point;
  target: Point;
  motion: Animated.Value;
  companion: CompanionMeta;
  ultimate: boolean;
}) {
  const gradient = 'strike' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const angle = Math.atan2(dy, dx);
  const trailLength = Math.min(150, Math.max(68, Math.hypot(dx, dy) * 0.5));
  const flight = (distance: number) =>
    motion.interpolate({ inputRange: [0, 1], outputRange: [0, distance], extrapolate: 'clamp' });

  return (
    <Animated.View
      style={[
        styles.battleStrike,
        {
          left: origin.x - trailLength / 2,
          top: origin.y - (ultimate ? 25 : 19),
          opacity: motion.interpolate({
            inputRange: [0, 0.16, 0.84, 1],
            outputRange: [0, 1, 1, 0],
            extrapolate: 'clamp',
          }),
          transform: [{ translateX: flight(dx) }, { translateY: flight(dy) }],
        },
      ]}
    >
      <View style={{ transform: [{ rotate: `${angle}rad` }] }}>
        <Svg width={trailLength} height={ultimate ? 50 : 38} viewBox="0 0 150 38" fill="none">
          <Defs>
            <LinearGradient id={gradient} x1="0%" y1="50%" x2="100%" y2="50%">
              <Stop offset="0%" stopColor={companion.ultimateColor} stopOpacity={0} />
              <Stop offset="65%" stopColor={companion.ultimateColor} stopOpacity={0.76} />
              <Stop offset="100%" stopColor={companion.ultimateColor} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Path
            d="M0 19L117 2Q147 0 149 19Q147 38 117 36Z"
            fill={`url(#${gradient})`}
          />
          <Path d={strikeMotifs[companion.id]} fill="#FFFFFF" opacity={0.93} />
          <Path d="M25 5L92 2L66 6Z M12 32L88 33L65 29Z" fill="#FFFFFF" opacity={0.75} />
          <Circle cx={144} cy={19} r={ultimate ? 5 : 3} fill="#FFFADF" />
        </Svg>
      </View>
    </Animated.View>
  );
}

function ArenaStrikeTrail({
  origin,
  target,
  impact,
  color,
}: {
  origin: Point;
  target: Point;
  impact: Animated.Value;
  color: string;
}) {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  return (
    <Animated.View
      style={[
        styles.battleStrike,
        {
          left: (origin.x + target.x - length) / 2,
          top: (origin.y + target.y) / 2 - 16,
          opacity: impact,
          transform: [{ rotate: `${angle}rad` }],
        },
      ]}
    >
      <Svg width={length} height={32} viewBox="0 0 200 32" preserveAspectRatio="none">
        <Path d="M0 16L200 3V29Z" fill={color} opacity={0.55} />
        <Path d="M20 16L200 12V20Z" fill="#FFF6CF" opacity={0.9} />
        <Path d="M48 4L177 0L130 4Z M28 28L188 30L92 31Z" fill={color} opacity={0.85} />
      </Svg>
    </Animated.View>
  );
}

export function ArenaBattleCourtView({
  level = 1,
  userName = 'Học viên',
  currentQ,
  qIdx,
  totalQuestions,
  missedIndices,
  onContinue,
  playerPet,
  botPet,
  playerHp,
  playerMaxHp = MAX_HP,
  botHp,
  botMaxHp,
  combo,
  rage,
  isUltimateFx,
  usedFiftyFifty,
  eliminatedOptions,
  shadowDodgeReady,
  isPractice,
  isRetryRound,
  turnPhase,
  questionProgress,
  reducedMotion,
  secondsLeft,
  pickedOption,
  timedOutTurn,
  combatLog,
  damagePopup,
  idleBob,
  playerMotion,
  botMotion,
  impactProgress,
  onQuitBattle,
  onResolveTurn,
  onCastUltimate,
  onUseFiftyFifty,
}: ArenaBattleCourtViewProps) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isCompact = screenWidth < 370;
  const short = screenHeight < 700;
  const answering = turnPhase === 'answering';
  const attacking = turnPhase === 'attacking';
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [modelsReady, setModelsReady] = useState(false);
  const [fieldSize, setFieldSize] = useState({ width: 0, height: 0 });
  const revealed = pickedOption !== null || timedOutTurn;
  const correctAnswer = pickedOption === currentQ.correctIndex;
  const acceptingAnswer = answering && !revealed;
  const speakQuestionWord = currentQ.isAudioMode ? speakListeningChinese : speakChinese;
  const outcomeLabel = timedOutTurn
    ? 'Hết giờ!'
    : correctAnswer
      ? 'Trả lời đúng!'
      : 'Trả lời sai!';

  const safeMaxPlayerHp = Math.max(1, playerMaxHp);
  const playerHpPct = Math.max(
    0,
    Math.min(100, Math.round((playerHp / safeMaxPlayerHp) * 100))
  );
  const botHpPct = Math.max(
    0,
    Math.min(100, Math.round((botHp / botMaxHp) * 100))
  );

  const activeMode = currentQ.kind;
  const reviewing = turnPhase === 'reviewing';
  const canListen = revealed || (activeMode !== 'HanziToPinyin' && activeMode !== 'Cloze');
  const isHanziPrompt = activeMode === 'HanziToMeaning' || activeMode === 'HanziToPinyin';
  const answerFontSize =
    activeMode === 'MeaningToHanzi' || activeMode === 'Cloze' ? 21 : isCompact ? 13 : 15;
  const petSize = Math.min(
    fieldSize.width * (attacking ? 0.56 : 0.49),
    fieldSize.height * 0.79,
    300
  );
  const botSize = petSize * 0.77;
  const playerFeet = {
    x: fieldSize.width * 0.245,
    y: fieldSize.height * (attacking ? 0.94 : 0.97),
  };
  const botFeet = {
    x: fieldSize.width * 0.765,
    y: fieldSize.height * (attacking ? 0.51 : 0.65),
  };
  const playerCenter = { x: playerFeet.x, y: playerFeet.y - petSize * 0.5 };
  const botCenter = { x: botFeet.x, y: botFeet.y - botSize * 0.5 };
  const playerAttacks = !revealed || correctAnswer;
  const attacker = playerAttacks ? playerPet : botPet;
  const target = playerAttacks ? botCenter : playerCenter;
  const origin = playerAttacks ? playerCenter : botCenter;
  const attackerFeet = playerAttacks ? playerFeet : botFeet;
  const attackerSize = playerAttacks ? petSize : botSize;
  const cast = attacking && hasBattleModel(attacker.id) ? {
    id: attacker.id,
    feet: attackerFeet,
    origin: {
      x: origin.x + (playerAttacks ? 1 : -1) * attackerSize
        * (attacker.id === 'Bong' ? 0.41 : 0.29),
      y: attackerFeet.y - attackerSize * (attacker.id === 'Bong' ? 0.685 : 0.49),
    },
    target: playerAttacks && botPet.id === 'ForestStag'
      ? { x: botFeet.x - botSize * 0.13, y: botFeet.y - botSize * 0.44 }
      : !playerAttacks && playerPet.id === 'Bong'
        ? { x: playerFeet.x + petSize * 0.30, y: playerFeet.y - petSize * 0.66 }
        : target,
    motion: playerAttacks ? playerMotion : botMotion,
    impact: impactProgress,
    hit: damagePopup !== null,
    reducedMotion,
  } : undefined;
  const fighters = [
    { pet: botPet, player: false, motion: botMotion, size: botSize, feet: botFeet },
    { pet: playerPet, player: true, motion: playerMotion, size: petSize, feet: playerFeet },
  ].map((fighter) => ({
    ...fighter,
    id: fighter.pet.id,
    lungeDistance: hasBattleModel(fighter.pet.id)
      ? Math.min(fieldSize.width * 0.055, 33)
      : Math.min(fieldSize.width * 0.17, 110),
    lungeRise: fieldSize.height * (hasBattleModel(fighter.pet.id) ? 0.023 : 0.075),
  }));
  const modelFighters = fighters.flatMap((fighter) =>
    hasBattleModel(fighter.id) ? [{ ...fighter, id: fighter.id }] : []
  );
  const answerText = currentQ.isAudioMode ? currentQ.word.hanzi
    : revealed && activeMode === 'Cloze'
      ? currentQ.prompt.replace('___', currentQ.word.hanzi)
      : currentQ.prompt;
  const subHint = revealed
    ? [currentQ.word.hanzi, currentQ.word.pinyin, currentQ.word.meaning]
        .filter((part) => part && part !== answerText).join(' · ')
    : currentQ.subHint;
  const promptFontSize =
    isHanziPrompt || currentQ.isAudioMode
      ? Math.min(
          short ? 38 : 49,
          Math.max(30, 210 / Math.max(1, answerText.length))
        )
      : 22;

  const avatarInitial = (userName.trim()[0] || 'M').toUpperCase();
  const hpSep = isCompact ? '/' : ' / ';

  const modeTitleLabel = {
    ListeningToMeaning: 'Nghe hiểu',
    Cloze: 'Điền từ',
    PinyinToMeaning: 'Đọc Pinyin',
    HanziToPinyin: 'Chọn Pinyin',
    MeaningToHanzi: 'Tìm chữ Hán',
    HanziToMeaning: 'Chọn nghĩa',
  }[activeMode];

  return (
    <View style={styles.celestialBattleBg}>
      <Image
        source={ARENA_BATTLE_PORTRAIT_BG}
        resizeMode="cover"
        style={styles.battleBackdrop}
      />
      <View style={styles.battleLayout}>
        <View style={[styles.battleHud, short && styles.battleHudShort]}>
          <View style={styles.cbTopBar}>
            <TouchableOpacity
              activeOpacity={0.82}
              hitSlop={HitSlop.md}
              style={styles.cbCircleNavBtn}
              onPress={onQuitBattle}
              accessibilityRole="button"
              accessibilityLabel="Rời trận đấu"
            >
              <View style={styles.cbBackGlyph}>
                <ChevronRightIcon size={24} strokeWidth={3} color="#FFFFFF" />
              </View>
            </TouchableOpacity>

            <View style={styles.cbTitlePill}>
              <WhiteGamepadMiniIcon size={18} />
              <Text style={styles.cbTitlePillText}>{modeTitleLabel}</Text>
              {combo > 0 ? (
                <View style={styles.cbComboMiniTag}>
                  <Text style={styles.cbComboMiniText}>🔥{combo}</Text>
                </View>
              ) : null}
            </View>

            <TouchableOpacity
              activeOpacity={0.82}
              hitSlop={HitSlop.md}
              style={styles.cbCircleNavBtn}
              onPress={() => setSettingsOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Tùy chọn trận đấu"
            >
              <GearIcon size={19} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.cbVsHudRow}>
            <View style={styles.cbFighterCapsule}>
              <View style={styles.cbAvatarCircle}>
                <Text style={styles.cbAvatarText}>{avatarInitial}</Text>
              </View>

              <View style={styles.cbFighterInfoCol}>
                <Text style={styles.cbFighterName} numberOfLines={1}>
                  {userName}
                </Text>
                <View style={styles.cbHpCapsuleTrack}>
                  <View
                    style={[
                      styles.cbHpCapsuleFill,
                      {
                        width: `${playerHpPct}%`,
                        backgroundColor: playerHp <= 25 ? '#EF4444' : '#22C55E',
                      },
                    ]}
                  />
                  <View style={styles.cbHpTextOverlay}>
                    <Text style={styles.cbHpHeartText}>♥</Text>
                    <Text style={styles.cbHpValueText} numberOfLines={1}>
                      {playerHp}
                      {hpSep}
                      {safeMaxPlayerHp}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            <View style={styles.cbVsEmblem}>
              <Text style={styles.cbVsEmblemText}>VS</Text>
            </View>

            <View style={styles.cbFighterCapsule}>
              <View style={styles.cbFighterInfoCol}>
                <Text
                  style={[styles.cbFighterName, { textAlign: 'right' }]}
                  numberOfLines={1}
                >
                  Bot - {botPet.name}
                </Text>
                <View style={styles.cbHpCapsuleTrack}>
                  <View
                    style={[
                      styles.cbHpCapsuleFill,
                      {
                        width: `${botHpPct}%`,
                        backgroundColor: '#F43F5E',
                      },
                    ]}
                  />
                  <View style={styles.cbHpTextOverlay}>
                    <Text style={styles.cbHpHeartText}>♥</Text>
                    <Text style={styles.cbHpValueText} numberOfLines={1}>
                      {botHp}
                      {hpSep}
                      {botMaxHp}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.cbAvatarBotCircle}>
                <Text style={styles.cbAvatarText}>🤖</Text>
              </View>
            </View>
          </View>

          <View style={styles.cbSkillBarRow}>
            {rage >= ULTIMATE_MAX_CHARGE ? (
              <TouchableOpacity
                activeOpacity={0.86}
                disabled={!answering}
                onPress={onCastUltimate}
                accessibilityRole="button"
                accessibilityLabel={`Tung tuyệt kỹ ${playerPet.skillName}`}
                style={[
                  styles.cbUltReadyBtn,
                  { backgroundColor: playerPet.ultimateColor },
                ]}
              >
                <Text style={styles.cbUltReadyText} numberOfLines={1}>
                  ⚡ {playerPet.skillName} ({playerPet.ultimateBurstDmg}+ DMG)
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.cbRagePill}>
                <Text style={styles.cbRageLabel}>
                  ⚡ Nộ {rage}/{ULTIMATE_MAX_CHARGE}
                </Text>
                <View style={{ flexDirection: 'row', gap: 5, flex: 1 }}>
                  {Array.from({ length: ULTIMATE_MAX_CHARGE }, (_, idx) => (
                    <View
                      key={idx}
                      style={{
                        flex: 1,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor:
                          idx < rage
                            ? playerPet.ultimateColor
                            : 'rgba(255,255,255,0.28)',
                      }}
                    />
                  ))}
                </View>
              </View>
            )}

            {playerPet.id === 'GoldPhoenix' ? (
              <TouchableOpacity
                activeOpacity={0.84}
                disabled={usedFiftyFifty || !answering}
                onPress={onUseFiftyFifty}
                accessibilityRole="button"
                accessibilityLabel="Dùng trợ giúp 50 50 loại 2 đáp án sai"
                style={[
                  styles.cbPassiveBadge,
                  {
                    backgroundColor: usedFiftyFifty
                      ? 'rgba(255,255,255,0.72)'
                      : '#FEF3C7',
                    borderColor: usedFiftyFifty ? '#CBD5E1' : '#F59E0B',
                    opacity: usedFiftyFifty ? 0.65 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.cbPassiveBadgeText,
                    { color: usedFiftyFifty ? '#64748B' : '#92400E' },
                  ]}
                >
                  {usedFiftyFifty ? 'Đã dùng 50/50' : '✨ 50/50'}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.cbPassiveBadge}>
                <Text
                  style={[
                    styles.cbPassiveBadgeText,
                    { color: playerPet.accent },
                  ]}
                  numberOfLines={1}
                >
                  {playerPet.id === 'ShadowCat'
                    ? shadowDodgeReady
                      ? '🌙 Né đòn ✓'
                      : '🌙 Đã né'
                    : playerPet.id === 'Bong'
                      ? isRetryRound ? 'Ôn câu sai' : '⭐ Thắng +7 sao'
                      : playerPet.id === 'FireFox'
                        ? '🔥 +6 Crit'
                        : playerPet.id === 'WaterDragon'
                          ? '💧 Khiên nước'
                          : playerPet.id === 'IceWolf'
                            ? '❄️ +3s'
                            : '🌿 Hồi +10HP'}
                </Text>
              </View>
            )}
          </View>
        </View>

        <View
          style={[styles.battleField, short && styles.battleFieldShort]}
          onLayout={({ nativeEvent: { layout: { width, height } } }) => {
            setFieldSize((previous) =>
              previous.width === width && previous.height === height
                ? previous
                : { width, height }
            );
          }}
        >
          <View
            style={styles.battlePets}
            pointerEvents="none"
            testID="arena-pets"
          >
            {petSize > 0 && fighters.map(({ player, size, feet }) => (
              <View
                key={player ? 'player-platform' : 'bot-platform'}
                style={[
                  styles.battlePlatform,
                  player && styles.battlePlatformNear,
                  {
                    left: feet.x - size * 0.54,
                    top: feet.y - size * 0.10,
                    width: size * 1.08,
                    height: size * 0.2,
                  },
                ]}
              />
            ))}
            {petSize > 0 && modelFighters.length > 0 && (
              <ArenaCombatModels
                viewportHeight={screenHeight}
                fighters={modelFighters}
                idleBob={idleBob}
                cast={cast}
                onAvailability={setModelsReady}
              />
            )}
            {petSize > 0 && fighters.map(({ player, pet, motion, size, feet, lungeDistance, lungeRise }) => {
              const side = player ? 'player' : 'bot';
              const hit = damagePopup?.side === side;
              const opponent = player ? botPet : playerPet;
              const facing = pet.facesRight === player ? 1 : -1;
              const direction = player ? 1 : -1;
              const x = motion.interpolate({
                inputRange: [-0.24, 0, 1],
                outputRange: [-direction * size * 0.13, 0, direction * lungeDistance],
              });
              const y = motion.interpolate({
                inputRange: [-0.24, 0, 0.5, 1],
                outputRange: [-size * 0.045, 0, -lungeRise, -lungeRise * 0.4],
              });
              const lean = motion.interpolate({
                inputRange: [-0.24, 0, 0.62, 1],
                outputRange: [`${-direction * 12}deg`, '0deg', `${direction * 10}deg`, `${direction * 5}deg`],
              });
              const squash = motion.interpolate({
                inputRange: [-0.24, 0, 0.7, 1],
                outputRange: [0.92, 1, 1.08, 0.98],
              });
              return (
                <View
                  key={side}
                  style={[
                    styles.battlePetSlot,
                    { left: feet.x - size / 2, top: feet.y - size },
                  ]}
                >
                  <Animated.View
                    style={{
                      transform: [{ translateX: x }, { translateY: y }, { rotate: lean }, { scaleY: squash }],
                    }}
                  >
                    <Animated.View
                      style={{
                        transform: [
                          { translateY: idleBob },
                          { scaleX: facing },
                        ],
                      }}
                    >
                      {modelsReady && hasBattleModel(pet.id) ? (
                        <View style={{ width: size, height: size }} />
                      ) : (
                        <Image
                          source={pet.sprite}
                          resizeMode="contain"
                          resizeMethod="scale"
                          style={{ width: size, height: size }}
                        />
                      )}
                    </Animated.View>
                  </Animated.View>
                  {hit && (
                    <>
                      {(!(modelsReady && cast) || isUltimateFx) && <Animated.View
                        style={[
                          styles.battleImpact,
                          {
                            opacity: reducedMotion ? 1 : impactProgress,
                            transform: [
                              {
                                scale: reducedMotion ? 1 : impactProgress.interpolate({
                                  inputRange: [0, 0.6, 1],
                                  outputRange: [1.56, 1.15, 0.68],
                                }),
                              },
                            ],
                          },
                        ]}
                      >
                        <ArenaImpactBloom color={opponent.ultimateColor} isUltimate={isUltimateFx} />
                        <View style={styles.impactCenter}>
                          <ArenaElementalVfx
                            petId={opponent.id}
                            isUltimate={isUltimateFx}
                            color={opponent.ultimateColor}
                          />
                        </View>
                      </Animated.View>}
                      <Animated.View
                        style={[
                          styles.battleDamage,
                          damagePopup.crit && styles.battleCritical,
                          !reducedMotion && {
                            transform: [{ translateY: impactProgress.interpolate({
                              inputRange: [0, 1],
                              outputRange: [-25, 0],
                            }) }],
                          },
                        ]}
                      >
                        <Text style={styles.battleDamageText}>
                          {damagePopup.text}
                        </Text>
                      </Animated.View>
                    </>
                  )}
                </View>
              );
            })}
            {attacking && !reducedMotion && petSize > 0 && !(modelsReady && cast) && (
              damagePopup ? (
                <ArenaStrikeTrail
                  origin={origin}
                  target={target}
                  impact={impactProgress}
                  color={attacker.ultimateColor}
                />
              ) : (
                <ArenaStrike
                  origin={origin}
                  target={target}
                  motion={playerAttacks ? playerMotion : botMotion}
                  companion={attacker}
                  ultimate={isUltimateFx}
                />
              )
            )}
          </View>

          {attacking && (revealed || combatLog !== '') && (
            <View
              style={styles.battleFeedback}
              pointerEvents="none"
              testID="arena-impact"
            >
              <View
                style={[
                  styles.battleFeedbackBadge,
                  revealed && (correctAnswer
                    ? styles.battleFeedbackCorrect
                    : styles.battleFeedbackWrong),
                ]}
              >
                <Text style={styles.battleFeedbackMark}>
                  {revealed ? (correctAnswer ? '✓' : '×') : '⚡'}
                </Text>
                <Text style={styles.battleFeedbackTitle} accessibilityLiveRegion="polite">
                  {revealed ? outcomeLabel : 'Tuyệt kỹ'}
                </Text>
              </View>
              <Text
                style={styles.battleFeedbackText}
                accessibilityLiveRegion="polite"
              >
                {combatLog || (correctAnswer
                  ? currentQ.options[currentQ.correctIndex]
                  : `Đáp án đúng: ${currentQ.options[currentQ.correctIndex]}`)}
              </Text>
            </View>
          )}
        </View>

        {!attacking && (
          <View
            style={styles.battleQuestionLayer}
            pointerEvents={acceptingAnswer || reviewing ? 'box-none' : 'none'}
            accessibilityElementsHidden={!answering && !revealed}
            importantForAccessibility={
              answering || revealed ? 'auto' : 'no-hide-descendants'
            }
          >
            <Animated.View
              testID="arena-question"
              style={[
                styles.cbQuizCard,
                {
                  opacity: questionProgress,
                  transform: reducedMotion
                    ? []
                    : [
                        {
                          translateY: questionProgress.interpolate({
                            inputRange: [0, 1],
                            outputRange: [26, 0],
                          }),
                        },
                        {
                          scale: questionProgress.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.95, 1],
                          }),
                        },
                      ],
                },
              ]}
            >
              <View style={styles.cbQuizHeaderBar}>
                <View style={styles.cbQuizHeaderLeft}>
                  <BookOpenIcon size={17} color="#FFFFFF" />
                  <Text style={styles.cbQuizHeaderTitle}>
                    HSK {level} • Câu {qIdx + 1}/{totalQuestions}
                  </Text>
                </View>
                {reviewing ? (
                  <TouchableOpacity
                    style={styles.practiceNext}
                    onPress={onContinue}
                    accessibilityRole="button"
                    hitSlop={6}
                  >
                    <Text style={styles.practiceNextText}>
                      {qIdx + 1 === totalQuestions ? 'Xem kết quả' : 'Câu tiếp theo'} →
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <View
                    style={[
                      styles.cbQuizTimerPill,
                      !isPractice && !revealed &&
                        secondsLeft <= 5 &&
                        styles.cbQuizTimerUrgent,
                    ]}
                  >
                    <Text
                      style={[
                        styles.cbQuizTimerText,
                        !isPractice && !revealed &&
                          secondsLeft <= 5 &&
                          styles.cbOptionTextLight,
                      ]}
                    >
                      {isPractice ? 'Tự luyện' : `⏱ 00:${String(secondsLeft).padStart(2, '0')}`}
                    </Text>
                  </View>
                )}
              </View>

              <ScrollView
                key={qIdx}
                style={styles.battleQuestionScroll}
                contentContainerStyle={[
                  styles.cbQuizBody,
                  short && styles.cbQuizBodyShort,
                ]}
                keyboardShouldPersistTaps="handled"
              >
                <View style={styles.cbQuestionProgressTrack} aria-hidden>
                  {Array.from({ length: totalQuestions }, (_, index) => (
                    <View
                      key={index}
                      style={[
                        styles.cbQuestionProgressSegment,
                        index < qIdx && (missedIndices.includes(index)
                          ? styles.cbQuestionProgressMissed
                          : styles.cbQuestionProgressDone),
                        index === qIdx && styles.cbQuestionProgressCurrent,
                        revealed && index === qIdx && (correctAnswer
                          ? styles.cbQuestionProgressDone
                          : styles.cbQuestionProgressMissed),
                      ]}
                    />
                  ))}
                </View>
                <Text
                  style={styles.cbQuestionHeading}
                  accessibilityRole="header"
                >
                  {reviewing ? (correctAnswer ? 'Chính xác!' : 'Đáp án đúng được đánh dấu ✓') : currentQ.instruction}
                </Text>
                <View style={styles.cbPromptRow}>
                  {(!currentQ.isAudioMode || revealed) && (
                    <View
                      style={[
                        styles.cbPromptStoneBox,
                        short && styles.cbPromptStoneShort,
                      ]}
                    >
                      <Text
                        style={[
                          styles.cbPromptHanziText,
                          {
                            fontSize: promptFontSize,
                            lineHeight: Math.ceil(promptFontSize * 1.18),
                          },
                        ]}
                      >
                        {answerText}
                      </Text>
                      {!!subHint && (
                        <Text style={styles.cbPromptSubHint}>
                          {subHint}
                        </Text>
                      )}
                    </View>
                  )}
                  {canListen && (
                    <TouchableOpacity
                      activeOpacity={0.82}
                      style={
                        currentQ.isAudioMode && !revealed
                          ? styles.battleListenButton
                          : styles.cbSpeakerCircleBtn
                      }
                      disabled={!acceptingAnswer && !reviewing}
                      onPress={() => speakQuestionWord(currentQ.word.hanzi)}
                      accessibilityRole="button"
                      accessibilityLabel="Phát âm từ vựng câu hỏi"
                    >
                      <SpeakerIcon size={22} color="#10633F" />
                      {currentQ.isAudioMode && !revealed && (
                        <Text style={styles.battleListenText}>
                          Nghe phát âm
                        </Text>
                      )}
                    </TouchableOpacity>
                  )}
                </View>

                {answering && combatLog !== '' && (
                  <Text
                    style={styles.battleAssistText}
                    accessibilityLiveRegion="polite"
                  >
                    {combatLog}
                  </Text>
                )}
                <View style={styles.cbOptionsGrid}>
                  {currentQ.options.map((option, index) => {
                    const eliminated = eliminatedOptions.includes(index);
                    const correct =
                      revealed && index === currentQ.correctIndex;
                    const wrong =
                      revealed && pickedOption === index && !correct;
                    const letter = String.fromCharCode(65 + index);
                    return (
                      <TouchableOpacity
                        key={index}
                        testID={`arena-answer-${index}`}
                        activeOpacity={0.82}
                        disabled={!acceptingAnswer || eliminated}
                        style={[
                          styles.cbOptionPill,
                          short && styles.cbOptionPillShort,
                          correct && styles.cbOptionPillCorrect,
                          wrong && styles.cbOptionPillWrong,
                          eliminated && !revealed && styles.battleEliminated,
                        ]}
                        onPress={() => onResolveTurn(index)}
                        accessibilityRole="button"
                        accessibilityLabel={
                          `${letter}. ${option}${correct ? ', đáp án đúng' : wrong ? ', đáp án đã chọn, sai' : ''}`
                        }
                        accessibilityState={{
                          disabled: !acceptingAnswer || eliminated,
                          selected: index === pickedOption,
                        }}
                      >
                        <View style={styles.battleOptionNumber}>
                          <Text style={styles.battleOptionNumberText}>
                            {letter}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.cbOptionText,
                            {
                              fontSize: answerFontSize,
                              lineHeight: Math.ceil(answerFontSize * 1.32),
                            },
                            correct && styles.cbOptionTextCorrect,
                            wrong && styles.cbOptionTextWrong,
                          ]}
                        >
                          {option}
                        </Text>
                        {(correct || wrong) && (
                          <View style={[styles.cbOptionMark, wrong && styles.cbOptionMarkWrong]}>
                            <Text style={styles.cbOptionMarkText}>{correct ? '✓' : '×'}</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            </Animated.View>
          </View>
        )}
      </View>

      {/* In-Battle Gear Settings / Companion Skill Modal */}
      <Modal
        visible={settingsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setSettingsOpen(false)}
          />
          <View style={styles.hubInfoModalCard}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle}>⚙️ Tùy chọn trận đấu</Text>
              <TouchableOpacity
                hitSlop={HitSlop.md}
                style={styles.sheetCloseIconBtn}
                onPress={() => setSettingsOpen(false)}
                accessibilityLabel="Đóng tùy chọn trận đấu"
              >
                <CloseIcon size={18} color={Zen.ink} />
              </TouchableOpacity>
            </View>

            <View style={styles.hubInfoRowBox}>
              <Text style={styles.hubInfoRowLabel}>
                {playerPet.elementEmoji} {playerPet.name} đang xuất chiến
              </Text>
              <Text style={styles.hubInfoRowVal}>
                Nội tại: {playerPet.passiveShort}
              </Text>
              <Text style={styles.hubInfoRowVal}>
                Chiêu cuối ({playerPet.skillName}): {playerPet.ultimateDesc}
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.86}
              style={styles.hubSwitchPetBtn}
              disabled={!canListen || (!answering && !reviewing)}
              onPress={() => {
                speakQuestionWord(currentQ.word.hanzi);
                setSettingsOpen(false);
              }}
            >
              <Text style={styles.hubSwitchPetBtnText}>
                {!canListen ? 'Có thể nghe sau khi trả lời'
                  : answering || reviewing ? '🔊 Nghe lại phát âm từ câu này' : 'Đang chuyển lượt'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.84}
              style={styles.backLobbyBtn}
              onPress={() => {
                setSettingsOpen(false);
                onQuitBattle();
              }}
            >
              <Text style={styles.backLobbyText}>
                ← Rời trận về sảnh Đấu trường
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export interface ArenaSummaryViewProps {
  level: number;
  playerPet: CompanionMeta;
  playerWon: boolean;
  isPractice: boolean;
  isRetryRound: boolean;
  earnedStars: number;
  stageNotice: string;
  correctCount: number;
  answeredCount: number;
  maxCombo: number;
  matchDurationSec: number;
  missedWords: VocabWord[];
  onRetryMissed: () => void;
  onRematch: () => void;
  onBackToLobby: () => void;
  onBackToTrail: () => void;
}

export function ArenaSummaryView({
  level,
  playerPet,
  playerWon,
  isPractice,
  isRetryRound,
  earnedStars,
  stageNotice,
  correctCount,
  answeredCount,
  maxCombo,
  matchDurationSec,
  missedWords,
  onRetryMissed,
  onRematch,
  onBackToLobby,
  onBackToTrail,
}: ArenaSummaryViewProps) {
  const accPct =
    answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

  return (
    <View style={styles.celestialBattleBg}>
      <Image
        source={ARENA_BATTLE_PORTRAIT_BG}
        resizeMode="cover"
        style={styles.courtBgImage}
      />
      <ScrollView
        style={{ flex: 1, backgroundColor: 'rgba(15, 29, 58, 0.32)' }}
        contentContainerStyle={styles.summaryScroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.summaryCard}>
          <View
            style={[
              styles.outcomeBannerPill,
              !playerWon && styles.outcomeBannerDefeat,
            ]}
          >
            <TrophyIcon size={17} color={playerWon ? Zen.primary : '#92400E'} />
            <Text
              style={[
                styles.outcomeBannerText,
                !playerWon && { color: '#92400E' },
              ]}
            >
              {isRetryRound ? 'ĐÃ ÔN LẠI CÂU SAI' : isPractice
                ? 'HOÀN THÀNH LƯỢT LUYỆN'
                : playerWon
                  ? 'CHIẾN THẮNG ĐẤU TRƯỜNG!'
                  : 'TRẬN ĐẤU KẾT THÚC'}
            </Text>
          </View>

          <Image
            source={playerPet.sprite}
            style={styles.summaryPetImage}
            resizeMode="contain"
          />

          <Text style={styles.summaryHeadline}>
            {correctCount}/{answeredCount} câu chính xác
          </Text>
          <Text style={styles.summarySubline}>
            {isRetryRound ? 'Lượt ôn giữ nguyên điểm và số sao của trận đầu.'
              : isPractice ? 'Tự luyện không ảnh hưởng điểm xếp hạng.'
              : `Đã cộng +${correctCount} điểm vào Bảng xếp hạng HSK ${level}`}
          </Text>
          {!!stageNotice && (
            <Text accessibilityLiveRegion="polite" style={styles.summarySubline}>{stageNotice}</Text>
          )}

          {playerWon && earnedStars > 0 ? (
            <View
              style={{
                marginTop: 10,
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 999,
                backgroundColor: '#FEF3C7',
                borderWidth: 1,
                borderColor: '#F59E0B',
              }}
            >
              <Text
                style={{
                  fontSize: 13,
                  lineHeight: 18,
                  fontWeight: '800',
                  color: '#92400E',
                  textAlign: 'center',
                }}
              >
                ⭐ Đã thưởng +{earnedStars} sao cho Bông
                {playerPet.id === 'Bong' ? ' (gồm +2 ⭐ Bông Hộ Vệ)' : ''}!
              </Text>
            </View>
          ) : null}

          <View style={styles.summaryStatsRow}>
            <View style={styles.summaryStatBox}>
              <Text style={styles.summaryStatVal}>{accPct}%</Text>
              <Text style={styles.summaryStatLab}>Chính xác</Text>
            </View>
            <View style={styles.summaryStatBox}>
              <Text style={styles.summaryStatVal}>×{maxCombo}</Text>
              <Text style={styles.summaryStatLab}>Chuỗi Combo</Text>
            </View>
            <View style={styles.summaryStatBox}>
              <Text style={styles.summaryStatVal}>{matchDurationSec}s</Text>
              <Text style={styles.summaryStatLab}>Thời gian</Text>
            </View>
          </View>

          {missedWords.length > 0 ? (
            <View style={styles.missedSection}>
              <Text style={styles.missedTitle}>
                Từ cần ôn lại ({missedWords.length}) · Chạm để nghe
              </Text>
              {missedWords.map((w) => (
                <TouchableOpacity
                  key={w.hanzi}
                  activeOpacity={0.8}
                  style={styles.missedWordRow}
                  onPress={() => speakChinese(w.hanzi, false)}
                >
                  <SpeakerIcon size={15} color={Zen.primary} />
                  <Text style={styles.missedHanzi}>{w.hanzi}</Text>
                  <Text style={styles.missedPinyin}>{w.pinyin}</Text>
                  <Text style={styles.missedMeaning} numberOfLines={1}>
                    {w.meaning}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          <View style={styles.summaryActionsCol}>
            <TouchableOpacity
              activeOpacity={0.86}
              accessibilityRole="button"
              style={styles.rematchPrimaryBtn}
              onPress={onBackToTrail}
            >
              <Text style={styles.rematchPrimaryText}>Về lộ trình vượt màn</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.88}
              accessibilityRole="button"
              style={styles.backLobbyBtn}
              onPress={onRematch}
            >
              <SwordsIcon size={18} color={Zen.primary} />
              <Text style={styles.backLobbyText}>Đấu lại màn này</Text>
            </TouchableOpacity>

            {missedWords.length > 0 ? (
              <TouchableOpacity
                activeOpacity={0.86}
                style={styles.retryMissedBtn}
                onPress={onRetryMissed}
              >
                <RetryIcon size={16} color={Zen.goldInk} />
                <Text style={styles.retryMissedText}>
                  Ôn lại {missedWords.length} từ vừa sai
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              activeOpacity={0.82}
              style={styles.backLobbyBtn}
              onPress={onBackToLobby}
            >
              <Text style={styles.backLobbyText}>Về sảnh Đấu trường</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

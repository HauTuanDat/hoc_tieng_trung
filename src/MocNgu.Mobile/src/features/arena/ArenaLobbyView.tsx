import React, { useState } from 'react';
import {
  Image,
  ImageBackground,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { HitSlop, HskColors, Zen } from '../../theme';
import { Gloss, gold, Meter } from '../../components/Gloss';
import { LearnerBar } from '../../components/LearnerBar';
import { ArenaStandingsResponse, UserProfile } from '../../types';
import {
  CheckCircleIcon,
  ChevronDownIcon,
  CloseIcon,
  HeadphonesIcon,
  PlayIcon,
  TargetIcon,
  SwordsIcon,
  TrophyIcon,
} from '../../components/Icons';
import {
  AppEmptyState,
  AppErrorState,
  AppSkeletonLoader,
} from '../../components/feedback/AppStateViews';
import {
  ARENA_GATE_BANNER_BG,
  ArenaPeriod,
  BATTLE_MODES,
  ROUND_LIMIT,
  RANKED_QUESTION_SECONDS,
  COMPANIONS,
  CompanionMeta,
  getCompanionCombatStats,
  QuizBattleMode,
} from './arenaData';
import { COMPANION_PRICES } from './arenaProgression';
import { styles } from './arenaStyles';

export interface ArenaLobbyViewProps {
  level: number;
  user: UserProfile;
  onOpenProfile: () => void;
  playerPet: CompanionMeta;
  ownedCompanions: readonly string[];
  streak: number;
  streakCredits: number;
  petModalOpen: boolean;
  isPractice: boolean;
  activeMode: QuizBattleMode;
  onSelectMode: (mode: QuizBattleMode) => void;
  period: ArenaPeriod;
  standings: ArenaStandingsResponse | null;
  loadingStandings: boolean;
  standingsError: string | null;
  startingMatch: boolean;
  petLevel?: number;
  petBonusHp?: number;
  petBonusDamage?: number;
  stars?: number;
  onOpenUpgrade?: () => void;
  onChangeLevel: (lv: number) => void;
  onSetPetModalOpen: (open: boolean) => void;
  onSelectPet: (petId: string) => Promise<{ ok: boolean; message: string }>;
  onSetIsPractice: (practice: boolean) => void;
  onSetPeriod: (period: ArenaPeriod) => void;
  onRetryStandings: () => void;
  onPrepareBattle: (mode: QuizBattleMode) => void;
}

export function ArenaLobbyView({
  level,
  user,
  onOpenProfile,
  playerPet,
  ownedCompanions,
  streak,
  streakCredits,
  petModalOpen,
  isPractice,
  activeMode,
  onSelectMode,
  period,
  standings,
  loadingStandings,
  standingsError,
  startingMatch,
  petLevel = 1,
  petBonusHp = 0,
  petBonusDamage = 0,
  stars = 0,
  onOpenUpgrade,
  onChangeLevel,
  onSetPetModalOpen,
  onSelectPet,
  onSetIsPractice,
  onSetPeriod,
  onRetryStandings,
  onPrepareBattle,
}: ArenaLobbyViewProps) {
  const { height } = useWindowDimensions();
  const short = height < 700;

  const [modeModalOpen, setModeModalOpen] = useState(false);
  const mode =
    BATTLE_MODES.find((item) => item.mode === activeMode) ?? BATTLE_MODES[0];
  const [levelModalOpen, setLevelModalOpen] = useState(false);
  const [petInfoOpen, setPetInfoOpen] = useState(false);
  const [previewPet, setPreviewPet] = useState<CompanionMeta | null>(null);
  const [petSaving, setPetSaving] = useState(false);
  const [petError, setPetError] = useState('');
  const selectedPetId = playerPet.id;
  const previewOwned = !!previewPet && ownedCompanions.includes(previewPet.id);
  const price = previewPet && COMPANION_PRICES[previewPet.id];
  const canBuy = !!price && stars >= price.stars && streakCredits >= price.streak;
  const previewStats = previewPet && getCompanionCombatStats(
    previewPet,
    previewPet.id === selectedPetId ? petBonusHp : 0,
    previewPet.id === selectedPetId ? petBonusDamage : 0
  );
  const purchaseBlocked = petSaving || (!previewOwned && !canBuy);

  const meStats = standings?.me || {
    rankText: '—',
    points: 0,
    matchesPlayed: 0,
    accuracyText: '—',
  };

  const stats = getCompanionCombatStats(playerPet, petBonusHp, petBonusDamage);
  const closeCollection = () => {
    if (petSaving) return;
    setPreviewPet(null);
    setPetError('');
    onSetPetModalOpen(false);
  };
  const activatePreview = async () => {
    if (!previewPet || petSaving || (!previewOwned && !canBuy)) return;
    setPetSaving(true);
    setPetError('');
    const result = await onSelectPet(previewPet.id);
    setPetSaving(false);
    if (!result.ok) {
      setPetError(result.message);
      return;
    }
    setPreviewPet(null);
    onSetPetModalOpen(false);
  };
  const starDisplayCount = Math.min(5, Math.max(1, petLevel));

  const personalStats = [
    { label: 'Hạng', value: meStats.rankText },
    { label: 'Điểm', value: meStats.points },
    { label: 'Trận', value: meStats.matchesPlayed },
    { label: 'Chính xác', value: meStats.accuracyText },
  ];

  return (
    <View style={styles.hubScreenRoot}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.hubScrollContent,
          short && { paddingTop: 3, gap: 5 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.hubHeroScrim, short && { gap: 2 }]}>
          <LearnerBar
            user={user}
            onProfile={onOpenProfile}
            onUpgrade={onOpenUpgrade}
          />
          {/* Row 2: 2-Column Showcase — Pet Pedestal Carousel + Royal-Blue Glass Card */}
          <View
            style={[
              styles.hubShowcaseRow,
              { minHeight: Math.max(160, Math.min(325, height * 0.3)) },
            ]}
          >
            <View style={styles.hubStageCol}>
              <View style={styles.hubCarouselRow}>
                <Image
                  source={playerPet.thumbnail}
                  style={[
                    styles.hubPetSprite,
                    { height: Math.max(110, Math.min(230, height * 0.211)) },
                  ]}
                  resizeMode="contain"
                />
              </View>

              <View style={styles.hubPedestalOuter}>
                <Gloss colors={['#FFF7CF', '#EFC9AC', '#987468']} />
              </View>

              <View style={styles.hubNameplateBadge}>
                <Text style={styles.hubNameplateTitle} numberOfLines={1}>
                  {playerPet.name}
                </Text>
                <Text style={styles.hubNameplateStars}>
                  {'★'.repeat(starDisplayCount)}
                </Text>
              </View>
            </View>

            {/* Right Column: Royal-Blue Glass Card "Linh thú của bạn" */}
            <View style={styles.hubStatsGlassCard}>
              <View style={styles.hubStatsHeaderRow}>
                <Text style={styles.hubStatsHeaderTitle} numberOfLines={2}>
                  Linh thú của bạn
                </Text>
                <TouchableOpacity
                  activeOpacity={0.82}
                  hitSlop={HitSlop.sm}
                  style={styles.hubInfoCircleBtn}
                  onPress={() => setPetInfoOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Xem chi tiết kỹ năng linh thú"
                >
                  <Text style={styles.hubInfoCircleText}>i</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.hubStatsInnerWhite}>
                {[
                  { label: `Công ${stats.attack}`, percent: 100 * stats.attack / 26 },
                  {
                    label: `Thủ ${stats.defense}`,
                    percent: stats.defense,
                    colors: ['#86EDFF', '#13ACFF', '#097AF3'],
                  },
                  {
                    label: `HP ${stats.hp}`,
                    percent: 100 * stats.hp / 145,
                    colors: ['#FFBADD', '#FC58AE', '#DD1482'],
                  },
                ].map((stat) => (
                  <View key={stat.label} style={styles.hubStatRow}>
                    <Text style={styles.hubStatLabel}>{stat.label}</Text>
                    <Meter percent={stat.percent} colors={stat.colors} />
                  </View>
                ))}
              </View>

              <TouchableOpacity
                activeOpacity={0.86}
                style={styles.hubSwitchPetBtn}
                onPress={() => onSetPetModalOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Mở bộ sưu tập linh thú"
              >
                <Gloss colors={gold} />
                <Text style={styles.hubSwitchPetBtnText} numberOfLines={1}>
                  Bộ sưu tập
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.hubBodyCol}>
          <View style={styles.hubRankedPanel}>
            <ImageBackground
              source={ARENA_GATE_BANNER_BG}
              resizeMode="cover"
              imageStyle={{ width: '100%', height: '100%' }}
              style={styles.hubArenaBanner}
            >
              <View style={styles.hubArenaBannerScrim}>
                <View style={styles.hubArenaLeftRow}>
                  <View style={styles.hubArenaSwordBadge}>
                    <SwordsIcon size={22} color="#1E3A8A" />
                  </View>
                  <Text
                    style={styles.hubArenaBannerTitle}
                    accessibilityRole="header"
                  >
                    Đấu trường Hán ngữ
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.hubHskPill}
                  onPress={() => setLevelModalOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`Chọn cấp độ HSK, hiện tại HSK ${level}`}
                >
                  <Text style={styles.hubHskText}>HSK {level}</Text>
                  <ChevronDownIcon size={14} color="#194288" />
                </TouchableOpacity>
              </View>
            </ImageBackground>

            <View style={styles.hubRankedControls}>
              <Text style={{ textAlign: 'center', fontSize: 14, lineHeight: 20, color: '#244574' }}>
                {isPractice
                          ? 'Không bấm giờ · Đúng từ 60% để vượt màn'
                  : `Tối đa ${ROUND_LIMIT} câu · ${RANKED_QUESTION_SECONDS + (playerPet.id === 'IceWolf' ? 3 : 0)} giây mỗi câu`}
              </Text>
              <View style={styles.rankedSwitchCard} accessibilityRole="tablist">
                {[
                  { practice: false, label: 'Đấu hạng' },
                  { practice: true, label: 'Tự luyện' },
                ].map((tab) => {
                  const active = isPractice === tab.practice;
                  return (
                    <TouchableOpacity
                      key={tab.label}
                      style={[
                        styles.rankedSwitchBtn,
                        active && styles.rankedSwitchBtnActive,
                      ]}
                      onPress={() => onSetIsPractice(tab.practice)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      aria-selected={active}
                    >
                      {tab.practice ? (
                        <TargetIcon
                          size={16}
                          color={active ? '#FFFFFF' : '#234878'}
                        />
                      ) : (
                        <TrophyIcon
                          size={16}
                          color={active ? '#FFEAA2' : '#234878'}
                        />
                      )}
                      <Text
                        style={[
                          styles.rankedSwitchText,
                          active && styles.rankedSwitchTextActive,
                        ]}
                      >
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TouchableOpacity
                style={styles.hubModePicker}
                onPress={() => setModeModalOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`Dạng câu hỏi, ${mode.title}`}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.hubModeLabel}>Dạng câu hỏi</Text>
                  <Text style={styles.hubHskText}>{mode.title}</Text>
                </View>
                <ChevronDownIcon size={16} color="#194288" />
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.hubPlayGameBtn,
                  startingMatch && { opacity: 0.6 },
                ]}
                onPress={() => onPrepareBattle(mode.mode)}
                disabled={startingMatch}
                accessibilityRole="button"
              >
                <Gloss colors={gold} />
                <View>
                  <PlayIcon size={20} color="#612C04" />
                </View>
                <Text style={styles.hubPlayGameBtnText}>
                  {isPractice ? 'Chọn bài tự luyện' : 'Chọn bài đấu hạng'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {!isPractice && (
            <View style={styles.leaderboardCard}>
              <View style={styles.lbHeaderRow}>
                <View style={styles.lbTitleCluster}>
                  <TrophyIcon size={18} color="#B45309" />
                  <Text style={styles.lbTitle} accessibilityRole="header">
                    Bảng xếp hạng
                  </Text>
                </View>

                <View style={styles.lbPeriodTabs}>
                  {(
                    [
                      { key: 'week', label: 'Tuần' },
                      { key: 'month', label: 'Tháng' },
                      { key: 'all', label: 'Tất cả' },
                    ] as const
                  ).map((t) => {
                    const active = period === t.key;
                    return (
                      <TouchableOpacity
                        key={t.key}
                        hitSlop={HitSlop.sm}
                        style={[
                          styles.lbPeriodBtn,
                          active && styles.lbPeriodBtnActive,
                        ]}
                        onPress={() => onSetPeriod(t.key)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                      aria-selected={active}
                      >
                        <Text
                          style={[
                            styles.lbPeriodText,
                            active && styles.lbPeriodTextActive,
                          ]}
                        >
                          {t.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {user.isOffline && (
                <Text style={styles.lbLocalHint}>
                  Điểm đấu hạng trên thiết bị này
                </Text>
              )}

              <View style={styles.playerMiniStatsRow}>
                {personalStats.map(({ label, value }) => (
                  <View style={styles.miniStatItem} key={label}>
                    <Text style={styles.miniStatValue}>{value}</Text>
                    <Text style={styles.miniStatLabel}>{label}</Text>
                  </View>
                ))}
              </View>

              {loadingStandings ? (
                <AppSkeletonLoader
                  rows={3}
                  showHero={false}
                  label="Đang tải bảng xếp hạng…"
                  style={styles.stateCompact}
                />
              ) : standingsError ? (
                <AppErrorState
                  message={standingsError}
                  onRetry={onRetryStandings}
                  style={styles.stateCompact}
                />
              ) : !standings || standings.entries.length === 0 ? (
                <AppEmptyState
                  icon="🏆"
                  title="Chưa có trận xếp hạng"
                  message="Hoàn thành trận đấu hạng để ghi điểm."
                  style={styles.stateCompact}
                />
              ) : (
                <View style={styles.lbRowsWrap}>
                  {standings.entries.map((row, idx) => (
                    <View
                      key={`${row.rank}-${idx}`}
                      style={[styles.lbRow, row.isMe && styles.lbRowMe]}
                    >
                      <View
                        style={[
                          styles.lbRankBadge,
                          row.rank === 1 && { backgroundColor: '#FEF08A' },
                          row.rank === 2 && { backgroundColor: '#E2E8F0' },
                          row.rank === 3 && { backgroundColor: '#FED7AA' },
                        ]}
                      >
                        <Text style={styles.lbRankText}>#{row.rank}</Text>
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.lbPlayerName,
                            row.isMe && {
                              color: Zen.primary,
                              fontWeight: '800',
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {row.name}
                        </Text>
                        <Text style={styles.lbPlayerMeta}>
                          {row.attempts} trận · Chính xác {row.accuracy}
                        </Text>
                      </View>

                      <Text style={styles.lbPointsText}>{row.points} đ</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={modeModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setModeModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setModeModalOpen(false)}
          />
          <View style={styles.petSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle}>Dạng câu hỏi</Text>
              <TouchableOpacity
                hitSlop={HitSlop.md}
                style={styles.sheetCloseIconBtn}
                onPress={() => setModeModalOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Đóng chọn dạng câu hỏi"
              >
                <CloseIcon size={18} color={Zen.ink} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {BATTLE_MODES.map((item) => (
                <TouchableOpacity
                  key={item.mode}
                  style={[
                    styles.hubModeChoice,
                    {
                      backgroundColor: item.bg,
                      borderColor:
                        mode.mode === item.mode ? item.accent : item.border,
                    },
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: mode.mode === item.mode }}
                  aria-checked={mode.mode === item.mode}
                  onPress={() => {
                    onSelectMode(item.mode);
                    setModeModalOpen(false);
                  }}
                >
                  {item.mode === 'ListeningToMeaning' ? (
                    <HeadphonesIcon size={19} color={item.accent} />
                  ) : (
                    <SwordsIcon size={19} color={item.accent} />
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modeTitle}>{item.title}</Text>
                    <Text style={styles.modeDesc}>{item.desc}</Text>
                  </View>
                  {mode.mode === item.mode && (
                    <CheckCircleIcon size={18} color={item.accent} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Companion Selection Bottom Sheet Modal */}
      <Modal
        visible={petModalOpen}
        transparent
        animationType="slide"
        onRequestClose={closeCollection}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={closeCollection}
          />
          <View style={styles.petSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle}>
                {previewPet ? previewPet.name : 'Bộ sưu tập linh thú'}
              </Text>
              <TouchableOpacity
                hitSlop={HitSlop.md}
                style={styles.sheetCloseIconBtn}
                onPress={closeCollection}
                accessibilityRole="button"
                accessibilityLabel="Đóng chọn linh thú"
              >
                <CloseIcon size={18} color={Zen.ink} />
              </TouchableOpacity>
            </View>

            <Text style={styles.collectionBalance}>
              {stars} ⭐ · {streakCredits} điểm chuỗi · {ownedCompanions.length}/{COMPANIONS.length} linh thú
            </Text>
            <ScrollView
              key={previewPet?.id ?? 'collection'}
              style={{ maxHeight: Math.min(440, height * (previewPet ? 0.48 : 0.57)) }}
              showsVerticalScrollIndicator={false}
            >
              {previewPet && previewStats ? (
                <View style={styles.companionDetail}>
                  <View style={[styles.companionDetailArt, { backgroundColor: previewPet.softBg }]}>
                    <Image source={previewPet.sprite} resizeMode="contain" style={styles.companionDetailImage} />
                  </View>
                  <Text style={styles.companionStatsText}>{previewPet.role}</Text>
                  <Text style={styles.companionStatsText}>
                    Công {previewStats.attack} · Thủ {previewStats.defense} · {previewStats.hp} HP
                  </Text>
                  <View style={styles.hubInfoRowBox}>
                    <Text style={styles.hubInfoRowLabel}>Lợi thế</Text>
                    <Text style={styles.hubInfoRowVal}>{previewPet.passiveShort}</Text>
                  </View>
                  <View style={styles.hubInfoRowBox}>
                    <Text style={styles.hubInfoRowLabel}>{previewPet.skillName}</Text>
                    <Text style={styles.hubInfoRowVal}>{previewPet.ultimateDesc}</Text>
                  </View>
                  {!previewOwned && price && (
                    <Text style={styles.collectionBalance}>
                      {canBuy
                        ? `Giá mở khóa: ${price.stars} sao và ${price.streak} điểm chuỗi.`
                        : `Cần ${price.stars} sao và ${price.streak} điểm chuỗi để mở khóa.`}
                    </Text>
                  )}
                </View>
              ) : (
              <View style={styles.petGrid}>
                {COMPANIONS.map((pet) => {
                  const selected = pet.id === selectedPetId;
                  const owned = ownedCompanions.includes(pet.id);
                  const cost = COMPANION_PRICES[pet.id];
                  return (
                    <TouchableOpacity
                      key={pet.id}
                      activeOpacity={0.85}
                      style={[
                        styles.petChoiceCard,
                        selected && styles.petChoiceCardSelected,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${pet.name}, ${owned ? selected ? 'đang đồng hành' : 'đã sở hữu' : 'đã khóa'}`}
                      onPress={() => { setPetError(''); setPreviewPet(pet); }}
                    >
                      <View
                        style={[
                          styles.petChoiceArtBox,
                          { backgroundColor: pet.softBg },
                        ]}
                      >
                        <Image
                          source={pet.thumbnail}
                          style={[styles.petChoiceImg, !owned && styles.lockedPetImage]}
                          resizeMode="contain"
                        />
                      </View>
                      <Text style={styles.petChoiceName} numberOfLines={1}>
                        {pet.elementEmoji} {pet.name}
                      </Text>
                      <Text style={styles.petChoiceRole} numberOfLines={2}>
                        {owned ? pet.passiveShort : cost ? `🔒 ${cost.stars} ⭐ · ${cost.streak} điểm chuỗi` : '🔒 Đã khóa'}
                      </Text>
                      {selected ? (
                        <View style={styles.petActiveCheck}>
                          <CheckCircleIcon size={16} color={Zen.primary} />
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
              )}
            </ScrollView>
            {!previewPet && (
              <Text style={styles.collectionBalance}>
                Chuỗi học {streak} ngày. Mỗi ngày trong chuỗi nhận 1 điểm, dùng cùng sao để mở linh thú.
              </Text>
            )}
            {previewPet && (
              <View style={styles.companionDetailActions}>
                {!!petError && <Text accessibilityLiveRegion="polite" style={styles.collectionError}>{petError}</Text>}
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={purchaseBlocked}
                  onPress={() => void activatePreview()}
                  style={[styles.hubSwitchPetBtn, purchaseBlocked && styles.lockedAction]}
                >
                  <Text style={styles.hubSwitchPetBtnText}>
                    {petSaving ? 'Đang lưu…' : previewOwned
                      ? previewPet.id === selectedPetId ? 'Đang đồng hành' : 'Chọn đồng hành'
                      : canBuy ? `Mua · ${price?.stars} sao + ${price?.streak} điểm chuỗi` : 'Chưa đủ tài nguyên'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={petSaving}
                  onPress={() => { setPreviewPet(null); setPetError(''); }}
                  style={styles.collectionBack}
                >
                  <Text style={styles.companionStatsText}>Về bộ sưu tập</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Companion Info Detail Modal */}
      <Modal
        visible={petInfoOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPetInfoOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setPetInfoOpen(false)}
          />
          <View style={styles.hubInfoModalCard}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle}>
                {playerPet.elementEmoji} {playerPet.name} · LV.{petLevel}
              </Text>
              <TouchableOpacity
                hitSlop={HitSlop.md}
                style={styles.sheetCloseIconBtn}
                onPress={() => setPetInfoOpen(false)}
                accessibilityLabel="Đóng thông tin linh thú"
              >
                <CloseIcon size={18} color={Zen.ink} />
              </TouchableOpacity>
            </View>

            <View style={styles.hubInfoRowBox}>
              <Text style={styles.hubInfoRowLabel}>Vai trò & Chỉ số</Text>
              <Text style={styles.hubInfoRowVal}>
                {playerPet.role} (+{petBonusHp} HP · +{petBonusDamage} Sát
                thương)
              </Text>
            </View>

            <View style={styles.hubInfoRowBox}>
              <Text style={styles.hubInfoRowLabel}>✨ Nội tại đặc trưng</Text>
              <Text style={styles.hubInfoRowVal}>{playerPet.passiveShort}</Text>
            </View>

            <View style={styles.hubInfoRowBox}>
              <Text style={styles.hubInfoRowLabel}>
                ⚡ Chiêu cuối: {playerPet.skillName}
              </Text>
              <Text style={styles.hubInfoRowVal}>{playerPet.ultimateDesc}</Text>
            </View>

            {onOpenUpgrade ? (
              <TouchableOpacity
                activeOpacity={0.86}
                style={styles.hubSwitchPetBtn}
                onPress={() => {
                  setPetInfoOpen(false);
                  onOpenUpgrade();
                }}
              >
                <Text style={styles.hubSwitchPetBtnText}>
                  ⭐ Nâng cấp bằng sao ({stars} sao)
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* HSK Level Picker Bottom Sheet Modal */}
      <Modal
        visible={levelModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLevelModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setLevelModalOpen(false)}
          />
          <View style={styles.petSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle}>Chọn cấp độ HSK xuất chiến</Text>
              <TouchableOpacity
                hitSlop={HitSlop.md}
                style={styles.sheetCloseIconBtn}
                onPress={() => setLevelModalOpen(false)}
                accessibilityLabel="Đóng chọn cấp độ"
              >
                <CloseIcon size={18} color={Zen.ink} />
              </TouchableOpacity>
            </View>

            <View style={styles.hskModalGrid}>
              {[1, 2, 3, 4, 5, 6].map((lv) => {
                const active = lv === level;
                const info = HskColors[lv] || HskColors[1];
                return (
                  <TouchableOpacity
                    key={lv}
                    activeOpacity={0.85}
                    style={[
                      styles.hskModalCard,
                      active && styles.hskModalCardActive,
                    ]}
                    onPress={() => {
                      onChangeLevel(lv);
                      setLevelModalOpen(false);
                    }}
                  >
                    <View
                      style={[styles.levelDot, { backgroundColor: info.main }]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.hskModalTitle,
                          active && { color: Zen.primary },
                        ]}
                      >
                        HSK {lv}
                      </Text>
                      <Text style={styles.hskModalSub}>{info.label}</Text>
                    </View>
                    {active ? (
                      <CheckCircleIcon size={17} color={Zen.primary} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { HitSlop, Zen, ZenRadius } from '../../theme';
import { UserProfile } from '../../types';
import { speakChinese } from '../../utils/speech';
import { CloseIcon } from '../../components/Icons';
import { COMPANIONS } from '../arena/arenaData';
import {
  BONG_ACCESSORIES,
  BongProgressState,
  buyOrEquipAccessory,
  FEED_STAR_COST,
  feedBongWithStars,
  getBongLevelMeta,
  getCompanionBonus,
  getEquippedAccessoryMeta,
  hydrateBongProgress,
  peekBongProgress,
  subscribeBongProgress,
  upgradeArenaCompanion,
} from './bongProgressStore';

const PET_BONG_CHEER = require('../../../assets/pets/pet-bong-cheer.png');

export interface BongHouseModalProps {
  visible: boolean;
  user: UserProfile;
  initialTab?: 'bong' | 'arena';
  onClose: () => void;
}

export function BongHouseModal(props: BongHouseModalProps) {
  return props.visible ? <BongHouseModalContent key={props.initialTab} {...props} /> : null;
}

function BongHouseModalContent({
  visible,
  user,
  initialTab = 'bong',
  onClose,
}: BongHouseModalProps) {
  const [tab, setTab] = useState<'bong' | 'arena'>(initialTab);
  const [bong, setBong] = useState<BongProgressState>(() =>
    peekBongProgress(user?.id || 0)
  );
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  useEffect(() => {
    void hydrateBongProgress(user).then(setBong);
    return subscribeBongProgress(() =>
      setBong(peekBongProgress(user?.id || 0))
    );
  }, [user]);

  const lvMeta = getBongLevelMeta(bong.bongXp);
  const equippedAcc = getEquippedAccessoryMeta(bong);
  const xpPct = Math.round((lvMeta.xpInLevel / lvMeta.xpToNext) * 100);

  const handleFeed = async () => {
    const res = await feedBongWithStars(user);
    setBong(res.state);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      speakChinese('谢谢', false);
    }
  };

  const handleAccessory = async (id: string) => {
    const res = await buyOrEquipAccessory(user, id);
    setBong(res.state);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleUpgradePet = async (petId: string) => {
    const res = await upgradeArenaCompanion(user, petId);
    setBong(res.state);
    setFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          {/* Header: Bông avatar + level + star wallet */}
          <View style={styles.topBar}>
            <Text style={styles.sheetTitle}>Nhà của Bông & Đấu trường</Text>
            <View style={styles.topRightRow}>
              <View style={styles.starWalletPill}>
                <Text style={styles.starWalletText}>⭐ {bong.stars}</Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.8}
                hitSlop={HitSlop.md}
                style={styles.closeBtn}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Đóng Nhà của Bông"
              >
                <CloseIcon size={17} color={Zen.ink} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.heroCard}>
            <View style={styles.heroAvatarBox}>
              <Image
                source={PET_BONG_CHEER}
                style={styles.heroAvatarImg}
                resizeMode="contain"
              />
              <View style={styles.accBadgeFloat}>
                <Text style={styles.accBadgeEmoji}>{equippedAcc.emoji}</Text>
              </View>
            </View>

            <View style={styles.heroInfoCol}>
              <View style={styles.heroTitleRow}>
                <Text style={styles.heroName}>Bông · Lv.{lvMeta.level}</Text>
                <Text style={styles.happinessText}>❤️ {bong.happiness}%</Text>
              </View>
              <Text style={styles.heroSubTitle}>{lvMeta.title}</Text>
              <View style={styles.xpTrack}>
                <View
                  style={[
                    styles.xpFill,
                    { width: `${Math.max(8, xpPct)}%` },
                  ]}
                />
              </View>
              <Text style={styles.xpCaption}>
                {lvMeta.xpInLevel}/{lvMeta.xpToNext} XP · Tổng kiếm {bong.totalEarnedStars} ⭐
              </Text>
            </View>
          </View>

          {/* 2-Tab Switcher */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              activeOpacity={0.84}
              style={[styles.tabBtn, tab === 'bong' && styles.tabBtnActive]}
              onPress={() => {
                setTab('bong');
                setFeedback(null);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === 'bong' }}
            >
              <Text
                style={[
                  styles.tabText,
                  tab === 'bong' && styles.tabTextActive,
                ]}
                numberOfLines={1}
              >
                🎁 Chăm Bông
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.84}
              style={[styles.tabBtn, tab === 'arena' && styles.tabBtnActive]}
              onPress={() => {
                setTab('arena');
                setFeedback(null);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === 'arena' }}
            >
              <Text
                style={[
                  styles.tabText,
                  tab === 'arena' && styles.tabTextActive,
                ]}
                numberOfLines={1}
              >
                ⚔️ Đấu trường
              </Text>
            </TouchableOpacity>
          </View>

          {feedback ? (
            <View
              style={[
                styles.feedbackBanner,
                feedback.ok ? styles.feedbackOk : styles.feedbackWarn,
              ]}
            >
              <Text
                style={[
                  styles.feedbackText,
                  { color: feedback.ok ? Zen.primaryPressed : '#B45309' },
                ]}
              >
                {feedback.text}
              </Text>
            </View>
          ) : null}

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {tab === 'bong' ? (
              <>
                <TouchableOpacity
                  activeOpacity={0.86}
                  style={styles.feedBtn}
                  onPress={() => void handleFeed()}
                  accessibilityRole="button"
                  accessibilityLabel={`Cho Bông ăn thưởng tốn ${FEED_STAR_COST} sao`}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.feedTitle}>
                      🍖 Cho Bông ăn thưởng ({FEED_STAR_COST} ⭐)
                    </Text>
                    <Text style={styles.feedSub}>
                      Tăng +20 XP lên cấp Bông và +25% độ vui vẻ
                    </Text>
                  </View>
                  <View style={styles.feedActionPill}>
                    <Text style={styles.feedActionText}>Thưởng ngay</Text>
                  </View>
                </TouchableOpacity>

                <Text style={styles.sectionHeading}>
                  Phụ kiện của Bông ({bong.unlockedAccessories.length}/{BONG_ACCESSORIES.length})
                </Text>

                <View style={styles.accList}>
                  {BONG_ACCESSORIES.map((acc) => {
                    const unlocked = bong.unlockedAccessories.includes(acc.id);
                    const equipped = bong.equippedAccessory === acc.id;
                    return (
                      <TouchableOpacity
                        key={acc.id}
                        activeOpacity={0.84}
                        style={[
                          styles.accCard,
                          equipped && styles.accCardEquipped,
                        ]}
                        onPress={() => void handleAccessory(acc.id)}
                        accessibilityRole="button"
                      >
                        <Text style={styles.accEmoji}>{acc.emoji}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.accName}>{acc.name}</Text>
                          <Text style={styles.accDesc}>{acc.desc}</Text>
                        </View>
                        <View
                          style={[
                            styles.accBtnPill,
                            equipped && styles.accBtnPillActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.accBtnText,
                              equipped && styles.accBtnTextActive,
                            ]}
                          >
                            {equipped
                              ? 'Đang đeo ✓'
                              : unlocked
                                ? 'Đeo ngay'
                                : `Mở ${acc.cost} ⭐`}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.earnGuideBox}>
                  <Text style={styles.earnGuideTitle}>
                    💡 Cách kiếm sao ⭐ từ việc học
                  </Text>
                  <Text style={styles.earnGuideLine}>
                    • Ghép câu đơn đúng: +3 ⭐ (Luyện xếp câu: +2 ⭐)
                  </Text>
                  <Text style={styles.earnGuideLine}>
                    • Luyện nói AI đạt chuẩn: +4 ⭐ · Xong chặng 5 từ: +5 ⭐
                  </Text>
                  <Text style={styles.earnGuideLine}>
                    • Vận dụng hội thoại / Nhập vai AI / Thắng Đấu trường: +5–6 ⭐
                  </Text>
                </View>
              </>
            ) : (
              <View style={styles.accList}>
                {COMPANIONS.map((pet) => {
                  const bonus = getCompanionBonus(bong, pet.id);
                  const owned = bong.ownedCompanions.includes(pet.id);
                  return (
                    <View key={pet.id} style={styles.petUpgradeCard}>
                      <View
                        style={[
                          styles.petThumbBox,
                          { backgroundColor: pet.softBg },
                        ]}
                      >
                        <Image
                          source={pet.thumbnail}
                          style={styles.petThumbImg}
                          resizeMode="contain"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.accName}>
                          {pet.name}{owned ? ` · Lv.${bonus.level}/5` : ''}
                        </Text>
                        <Text style={styles.accDesc}>
                          {owned ? `+${bonus.bonusHp} HP · +${bonus.bonusDamage} sát thương/đòn` : 'Mở khóa trong Bộ sưu tập Đấu trường'}
                        </Text>
                      </View>
                      {!owned ? (
                        <View style={styles.maxLvPill}>
                          <Text style={styles.maxLvText}>🔒 Đã khóa</Text>
                        </View>
                      ) : bonus.nextCost !== null ? (
                        <TouchableOpacity
                          activeOpacity={0.84}
                          style={styles.upgradeBtn}
                          onPress={() => void handleUpgradePet(pet.id)}
                          accessibilityRole="button"
                          accessibilityLabel={`Nâng cấp ${pet.name} tốn ${bonus.nextCost} sao`}
                        >
                          <Text style={styles.upgradeBtnText}>
                            Nâng {bonus.nextCost} ⭐
                          </Text>
                        </TouchableOpacity>
                      ) : (
                        <View style={styles.maxLvPill}>
                          <Text style={styles.maxLvText}>Tối đa ★</Text>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(13, 31, 24, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    maxHeight: '86%',
    backgroundColor: Zen.canvas,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 20,
    gap: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sheetTitle: {
    flex: 1,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    color: Zen.ink,
  },
  topRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  starWalletPill: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  starWalletText: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '800',
    color: '#92400E',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFBEB',
    borderRadius: ZenRadius.lg,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 12,
  },
  heroAvatarBox: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  heroAvatarImg: {
    width: 60,
    height: 60,
  },
  accBadgeFloat: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  accBadgeEmoji: {
    fontSize: 14,
    lineHeight: 17,
  },
  heroInfoCol: {
    flex: 1,
    gap: 3,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  heroName: {
    fontSize: 16.5,
    lineHeight: 22,
    fontWeight: '800',
    color: Zen.ink,
  },
  happinessText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
    color: '#B42318',
  },
  heroSubTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: '#92400E',
  },
  xpTrack: {
    marginTop: 2,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FDE68A',
    overflow: 'hidden',
  },
  xpFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#F59E0B',
  },
  xpCaption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: Zen.inkMuted,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: Zen.paper,
    borderRadius: ZenRadius.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: Zen.border,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: ZenRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  tabBtnActive: {
    backgroundColor: Zen.primary,
  },
  tabText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
    color: Zen.inkMuted,
    textAlign: 'center',
  },
  tabTextActive: {
    color: Zen.onPrimary,
  },
  feedbackBanner: {
    borderRadius: ZenRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
  },
  feedbackOk: {
    backgroundColor: '#EAF6EF',
    borderColor: '#B8E0C8',
  },
  feedbackWarn: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
  },
  feedbackText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    gap: 10,
    paddingBottom: 8,
  },
  feedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: ZenRadius.lg,
    backgroundColor: Zen.primarySoft,
    borderWidth: 1,
    borderColor: '#B8E0C8',
  },
  feedTitle: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  feedSub: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
    color: Zen.inkMuted,
  },
  feedActionPill: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedActionText: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '800',
    color: Zen.onPrimary,
  },
  sectionHeading: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
    color: Zen.ink,
    marginTop: 2,
  },
  accList: {
    gap: 8,
  },
  accCard: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: ZenRadius.lg,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
  },
  accCardEquipped: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  accEmoji: {
    fontSize: 24,
    lineHeight: 28,
  },
  accName: {
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '800',
    color: Zen.ink,
  },
  accDesc: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
    color: Zen.inkMuted,
  },
  accBtnPill: {
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.paper,
    borderWidth: 1,
    borderColor: Zen.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accBtnPillActive: {
    backgroundColor: '#F59E0B',
    borderColor: '#D97706',
  },
  accBtnText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: Zen.ink,
  },
  accBtnTextActive: {
    color: '#FFFFFF',
  },
  earnGuideBox: {
    padding: 12,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.paper,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
    gap: 3,
  },
  earnGuideTitle: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
    color: Zen.ink,
  },
  earnGuideLine: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
    color: Zen.inkMuted,
  },
  petUpgradeCard: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: ZenRadius.lg,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
  },
  petThumbBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  petThumbImg: {
    width: 38,
    height: 38,
  },
  upgradeBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upgradeBtnText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: Zen.onPrimary,
  },
  maxLvPill: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  maxLvText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: '#92400E',
  },
});

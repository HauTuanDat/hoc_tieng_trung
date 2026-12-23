import React, { useState } from 'react';
import {
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { HitSlop, Zen, ZenRadius } from '../../theme';
import { VocabWord } from '../../types';
import { ChevronRightIcon } from '../../components/Icons';
import {
  ROLEPLAY_SCENARIOS,
  RoleplayScenario,
} from '../vocab/roleplayScenarios';

const BONG_AVATAR = require('../../../assets/pets/pet-bong-wave.jpg');

function getShortLearnerName(fullName?: string, username?: string): string {
  const source = (fullName || username || 'bạn').trim();
  if (!source) return 'bạn';
  const parts = source.split(/\s+/);
  return parts[parts.length - 1] || 'bạn';
}

export interface ChatWelcomeHeroProps {
  userName?: string;
  username?: string;
  level: number;
  isOffline?: boolean;
  contextWord?: VocabWord | null;
  onSelectPrompt: (prompt: string) => void;
  onOpenRoleplayTab: () => void;
}

export function ChatWelcomeHero({
  userName,
  username,
  level,
  isOffline = false,
  contextWord,
  onSelectPrompt,
  onOpenRoleplayTab,
}: ChatWelcomeHeroProps) {
  const shortName = getShortLearnerName(userName, username);

  const cards = [
    contextWord?.hanzi
      ? {
          key: 'context',
          emoji: '✨',
          title: `Giải thích «${contextWord.hanzi}»`,
          subtitle: 'Cách dùng & 2 câu ví dụ',
          bg: '#ECFDF5',
          border: '#BCE8CE',
          accent: '#15803D',
          onPress: () =>
            onSelectPrompt(
              `Giải thích ngắn gọn cách dùng từ ${contextWord.hanzi} (${contextWord.pinyin} - ${contextWord.meaning}) và cho 2 câu ví dụ HSK ${level}.`
            ),
        }
      : {
          key: 'translate',
          emoji: '💡',
          title: 'Dịch & giải thích',
          subtitle: 'Dịch câu kèm Pinyin chuẩn',
          bg: '#ECFDF5',
          border: '#BCE8CE',
          accent: '#15803D',
          onPress: () =>
            onSelectPrompt(
              'Dịch sang tiếng Trung kèm Pinyin và giải thích từng từ: Hôm nay bạn khỏe không?'
            ),
        },
    {
      key: 'grammar',
      emoji: '📖',
      title: 'Ngữ pháp dễ nhầm',
      subtitle: 'Phân biệt 不 và 没 rõ ràng',
      bg: '#FFFBEB',
      border: '#FDE68A',
      accent: '#B45309',
      onPress: () =>
        onSelectPrompt(
          'Giải thích ngắn gọn cách phân biệt 不 (bù) và 没 (méi) kèm 2 câu ví dụ chữ Hán, Pinyin và nghĩa tiếng Việt.'
        ),
    },
    {
      key: 'workplace',
      emoji: '🏭',
      title: 'Tiếng Trung công việc',
      subtitle: 'Công xưởng, XNK, Kế toán',
      bg: '#EFF6FF',
      border: '#BFDBFE',
      accent: '#1D4ED8',
      onPress: () =>
        onSelectPrompt(
          'Cho mình 3 mẫu câu giao tiếp thực chiến trong Công xưởng, Xuất nhập khẩu hoặc Kế toán kèm chữ Hán, Pinyin và nghĩa tiếng Việt.'
        ),
    },
    {
      key: 'roleplay',
      emoji: '🎭',
      title: 'Luyện nói nhập vai',
      subtitle: 'Nhận +5 ⭐ mỗi kịch bản',
      bg: '#F5F3FF',
      border: '#DDD6FE',
      accent: '#6D28D9',
      onPress: onOpenRoleplayTab,
    },
  ];

  return (
    <View style={styles.welcomeWrap}>
      <View style={styles.heroCard}>
        <View style={styles.heroAvatarRing}>
          <Image
            source={BONG_AVATAR}
            style={styles.heroAvatarImg}
            accessibilityLabel="Linh thú Bông"
          />
        </View>
        <Text style={styles.heroTitle}>Chào {shortName}! Mình là Bông</Text>
        <Text style={styles.heroSub}>
          Gia sư Tiếng Trung AI · Sẵn sàng giải đáp 24/7
        </Text>
        <View
          style={[
            styles.statusBadge,
            isOffline ? styles.statusBadgeOffline : styles.statusBadgeOnline,
          ]}
        >
          <Text
            style={[
              styles.statusBadgeText,
              { color: isOffline ? '#B45309' : '#15803D' },
            ]}
          >
            {isOffline
              ? 'Ngoại tuyến · Vẫn nhập vai được'
              : `HSK ${level} · Từ vựng · Dịch · Ngữ pháp`}
          </Text>
        </View>
      </View>

      <Text style={styles.sectionCaption}>Gợi ý bắt đầu nhanh</Text>

      <View style={styles.quickGrid}>
        {cards.map((card) => (
          <TouchableOpacity
            key={card.key}
            activeOpacity={0.84}
            style={[
              styles.quickTile,
              { backgroundColor: card.bg, borderColor: card.border },
            ]}
            onPress={card.onPress}
            accessibilityRole="button"
            accessibilityLabel={`${card.title}. ${card.subtitle}`}
          >
            <Text style={styles.quickTileEmoji}>{card.emoji}</Text>
            <Text
              style={[styles.quickTileTitle, { color: card.accent }]}
              numberOfLines={1}
            >
              {card.title}
            </Text>
            <Text style={styles.quickTileSub} numberOfLines={1}>
              {card.subtitle}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

type RoleplayFilter = 'all' | 'hsk' | 'specialty';

export interface RoleplayScenarioPickerProps {
  onSelectScenario: (scenario: RoleplayScenario) => void;
}

export function RoleplayScenarioPicker({
  onSelectScenario,
}: RoleplayScenarioPickerProps) {
  const [filter, setFilter] = useState<RoleplayFilter>('all');

  const filtered = ROLEPLAY_SCENARIOS.filter((sc) => {
    if (filter === 'hsk') return sc.courseOrLevel <= 6;
    if (filter === 'specialty') return sc.courseOrLevel >= 100;
    return true;
  });

  const filters: Array<{ key: RoleplayFilter; label: string }> = [
    { key: 'all', label: `Tất cả (${ROLEPLAY_SCENARIOS.length})` },
    {
      key: 'hsk',
      label: `HSK Giao tiếp (${ROLEPLAY_SCENARIOS.filter((s) => s.courseOrLevel <= 6).length})`,
    },
    {
      key: 'specialty',
      label: `Chuyên ngành (${ROLEPLAY_SCENARIOS.filter((s) => s.courseOrLevel >= 100).length})`,
    },
  ];

  return (
    <View style={styles.pickerWrap}>
      <View style={styles.filterRow}>
        {filters.map((f) => {
          const active = filter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              activeOpacity={0.82}
              style={[styles.filterPill, active && styles.filterPillActive]}
              onPress={() => setFilter(f.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Text
                style={[
                  styles.filterPillText,
                  active && styles.filterPillTextActive,
                ]}
              >
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.scenarioList}>
        {filtered.map((sc) => {
          const isSpec = sc.courseOrLevel >= 100;
          return (
            <TouchableOpacity
              key={sc.id}
              activeOpacity={0.84}
              style={styles.scenarioCard}
              onPress={() => onSelectScenario(sc)}
              accessibilityRole="button"
              accessibilityLabel={`Bắt đầu nhập vai ${sc.shortLabel}. ${sc.learnerGoal}`}
            >
              <View
                style={[
                  styles.scenarioEmojiBox,
                  isSpec
                    ? styles.scenarioEmojiBoxSpec
                    : styles.scenarioEmojiBoxHsk,
                ]}
              >
                <Text style={styles.scenarioEmoji}>{sc.emoji}</Text>
              </View>

              <View style={styles.scenarioTextCol}>
                <View style={styles.scenarioTopLine}>
                  <Text style={styles.scenarioTitle} numberOfLines={1}>
                    {sc.shortLabel}
                  </Text>
                  <View style={styles.rewardTag}>
                    <Text style={styles.rewardTagText}>+5 ⭐</Text>
                  </View>
                </View>
                <Text style={styles.scenarioRoleText} numberOfLines={1}>
                  Vai AI: {sc.aiRole}
                </Text>
                <Text style={styles.scenarioGoalText} numberOfLines={1}>
                  {sc.learnerGoal}
                </Text>
              </View>

              <ChevronRightIcon size={17} color="#6B8277" />
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export interface ActiveRoleplayCompactBarProps {
  scenario: RoleplayScenario;
  turns: number;
  rewarded: boolean;
  onChangeScenario: () => void;
  onExit: () => void;
}

export function ActiveRoleplayCompactBar({
  scenario,
  turns,
  rewarded,
  onChangeScenario,
  onExit,
}: ActiveRoleplayCompactBarProps) {
  const [expanded, setExpanded] = useState(false);
  const doneCount = Math.min(3, turns);

  return (
    <View style={styles.activeBarCard}>
      <TouchableOpacity
        activeOpacity={0.82}
        style={styles.activeBarMainRow}
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${scenario.shortLabel}. Chạm để xem mục tiêu kịch bản`}
      >
        <Text style={styles.activeBarEmoji}>{scenario.emoji}</Text>
        <View style={styles.activeBarTitleCol}>
          <Text style={styles.activeBarTitle} numberOfLines={1}>
            {scenario.shortLabel}
          </Text>
          <View style={styles.dotsRow}>
            {[0, 1, 2].map((i) => (
              <View
                key={i}
                style={[
                  styles.turnDot,
                  i < doneCount && styles.turnDotDone,
                ]}
              />
            ))}
            <Text style={styles.turnProgressText}>
              {rewarded ? 'Đã nhận +5 ⭐' : `${doneCount}/3 lượt · +5 ⭐`}
            </Text>
          </View>
        </View>

        <View style={styles.activeBarActions}>
          <TouchableOpacity
            activeOpacity={0.8}
            hitSlop={HitSlop.sm}
            style={styles.compactChangeBtn}
            onPress={onChangeScenario}
            accessibilityRole="button"
            accessibilityLabel="Đổi kịch bản nhập vai"
          >
            <Text style={styles.compactChangeText}>Đổi</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            hitSlop={HitSlop.sm}
            style={styles.compactExitBtn}
            onPress={onExit}
            accessibilityRole="button"
            accessibilityLabel="Thoát nhập vai"
          >
            <Text style={styles.compactExitText}>Thoát</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>

      {expanded ? (
        <View style={styles.activeBarDetail}>
          <Text style={styles.activeBarDetailText}>
            <Text style={{ fontWeight: '800' }}>Vai AI: </Text>
            {scenario.aiRole}
          </Text>
          <Text style={styles.activeBarDetailText}>
            <Text style={{ fontWeight: '800' }}>Mục tiêu: </Text>
            {scenario.learnerGoal}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#0E3F2B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  android: { elevation: 1 },
  default: {},
});

const styles = StyleSheet.create({
  welcomeWrap: {
    gap: 14,
    paddingTop: 6,
    paddingBottom: 6,
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E1EDE6',
    paddingHorizontal: 18,
    paddingVertical: 18,
    alignItems: 'center',
    gap: 6,
    ...cardShadow,
  },
  heroAvatarRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    padding: 3,
    backgroundColor: '#DCFCE7',
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    marginBottom: 2,
  },
  heroAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 31,
  },
  heroTitle: {
    fontSize: 18.5,
    lineHeight: 24,
    fontWeight: '900',
    color: Zen.ink,
    textAlign: 'center',
  },
  heroSub: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    color: Zen.inkMuted,
    textAlign: 'center',
  },
  statusBadge: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: ZenRadius.pill,
  },
  statusBadgeOnline: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  statusBadgeOffline: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusBadgeText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '800',
  },
  sectionCaption: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: '#52655C',
    paddingHorizontal: 4,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickTile: {
    width: '48.2%',
    flexGrow: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 3,
  },
  quickTileEmoji: {
    fontSize: 20,
    marginBottom: 2,
  },
  quickTileTitle: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
  },
  quickTileSub: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '600',
    color: '#52655C',
  },

  pickerWrap: {
    gap: 12,
    paddingTop: 2,
    paddingBottom: 12,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E3DC',
  },
  filterPillActive: {
    backgroundColor: Zen.primary,
    borderColor: Zen.primary,
  },
  filterPillText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
    color: Zen.inkMuted,
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  scenarioList: {
    gap: 9,
  },
  scenarioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E1EDE6',
    paddingHorizontal: 12,
    paddingVertical: 11,
    ...cardShadow,
  },
  scenarioEmojiBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scenarioEmojiBoxHsk: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#C6E7D3',
  },
  scenarioEmojiBoxSpec: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  scenarioEmoji: {
    fontSize: 22,
  },
  scenarioTextCol: {
    flex: 1,
    gap: 2,
  },
  scenarioTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scenarioTitle: {
    flex: 1,
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '800',
    color: Zen.ink,
  },
  rewardTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  rewardTagText: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: '800',
    color: '#92400E',
  },
  scenarioRoleText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#15803D',
  },
  scenarioGoalText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: '#52655C',
  },

  activeBarCard: {
    marginHorizontal: 14,
    marginBottom: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#B8E0C8',
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 7,
  },
  activeBarMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  activeBarEmoji: {
    fontSize: 19,
  },
  activeBarTitleCol: {
    flex: 1,
    gap: 2,
  },
  activeBarTitle: {
    fontSize: 13.5,
    lineHeight: 17,
    fontWeight: '800',
    color: Zen.primaryPressed,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  turnDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#CBE3D5',
  },
  turnDotDone: {
    backgroundColor: '#16A34A',
  },
  turnProgressText: {
    marginLeft: 4,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: '#15803D',
  },
  activeBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  compactChangeBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#B8E0C8',
  },
  compactChangeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: Zen.primary,
  },
  compactExitBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: ZenRadius.pill,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  compactExitText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#B91C1C',
  },
  activeBarDetail: {
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#CBEAD5',
    gap: 3,
  },
  activeBarDetailText: {
    fontSize: 12,
    lineHeight: 17,
    color: '#1E293B',
  },
});

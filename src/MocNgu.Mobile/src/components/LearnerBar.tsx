import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { peekCachedDashboard } from '../services/api';
import { UserProfile } from '../types';
import {
  getBongLevelMeta,
  hydrateBongProgress,
  peekBongProgress,
  subscribeBongProgress,
} from '../features/pet/bongProgressStore';
import { BongHouseModal } from '../features/pet/BongHouseModal';
import { Meter } from './Gloss';

export function LearnerBar({
  user,
  onProfile,
  onUpgrade,
  map = false,
}: {
  user: UserProfile;
  onProfile?: () => void;
  onUpgrade?: () => void;
  map?: boolean;
}) {
  const [bong, setBong] = useState(() => peekBongProgress(user.id));
  const [panel, setPanel] = useState<'house' | 'rewards' | null>(null);
  const { width } = useWindowDimensions();
  const small = width < 365;
  useEffect(() => {
    void hydrateBongProgress(user);
    return subscribeBongProgress(() => setBong(peekBongProgress(user.id)));
  }, [user]);
  const { level, xpInLevel, xpToNext } = getBongLevelMeta(bong.bongXp);
  const streak = peekCachedDashboard()?.streakDays ?? user.streakDays ?? 0;
  const name = user.fullName || user.username;
  const stars = String(bong.stars).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (
    <View style={[s.row, small && { gap: 4 }]}>
      <Pressable
        style={[s.pill, s.profile]}
        accessibilityRole="button"
        accessibilityLabel={`${name}, Bông cấp ${level}, ${xpInLevel} trên ${xpToNext} XP`}
        onPress={onProfile ?? (() => setPanel('house'))}
      >
        <Image
          style={s.avatar}
          source={
            user.avatarUrl
              ? { uri: user.avatarUrl }
              : require('../../assets/pets/pet-bong-cheer.png')
          }
        />
        <View style={s.info}>
          {!map && (
            <Text numberOfLines={1} style={s.name}>
              {name}
            </Text>
          )}
          <View style={s.level}>
            <Text style={s.lv}>Lv. {level}</Text>
            <Meter percent={(100 * xpInLevel) / xpToNext} />
          </View>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${stars} sao, mở nâng cấp`}
        style={[s.pill, small && s.tight]}
        onPress={onUpgrade ?? (() => setPanel('house'))}
      >
        <Text style={s.symbol}>⭐</Text>
        <Text style={s.name}>{stars}</Text>
        {onUpgrade && !small && <Text style={s.plus}>+</Text>}
      </Pressable>
      <View style={[s.pill, small && s.tight]}>
        <Text style={s.symbol}>🔥</Text>
        <Text style={s.name}>
          {small || map ? '' : 'Chuỗi '}
          {streak} ngày
        </Text>
      </View>
      <Pressable
        style={[s.pill, s.bell]}
        hitSlop={3}
        accessibilityRole="button"
        accessibilityLabel="Thông báo thưởng sao"
        onPress={() => setPanel('rewards')}
      >
        <Svg width={21} height={21} viewBox="0 0 24 24">
          <Path
            d="M10 4V3Q12 1 14 3V4Q19 5 19 12V14L21 18H3L5 14V12Q5 5 10 4M10 21Q12 23 14 21"
            stroke="#143465"
            strokeWidth={2}
            fill="none"
            strokeLinejoin="round"
          />
        </Svg>
        {!!bong.recentRewards.length && <View style={s.dot} />}
      </Pressable>
      {panel === 'house' && (
        <BongHouseModal visible user={user} onClose={() => setPanel(null)} />
      )}
      <Modal
        transparent
        visible={panel === 'rewards'}
        animationType="fade"
        onRequestClose={() => setPanel(null)}
      >
        <View style={s.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setPanel(null)}
            accessibilityLabel="Đóng"
          />
          <View style={s.sheet}>
            <Text style={s.title}>Phần thưởng gần đây</Text>
            <ScrollView>
              {bong.recentRewards.length === 0 && (
                <Text>Chưa có phần thưởng nào.</Text>
              )}
              {bong.recentRewards.map((entry) => (
                <Text key={entry.id} style={s.reward}>
                  ⭐ +{entry.stars} {entry.reason}
                </Text>
              ))}
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              onPress={() => setPanel(null)}
              style={s.close}
            >
              <Text style={s.name}>Đóng</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 48 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 34,
    paddingHorizontal: 7,
    borderRadius: 24,
    borderWidth: 1.2,
    borderColor: '#FFFFFF',
    backgroundColor: '#F5FAFFED',
    boxShadow: '0 3px 6px #28469930',
  },
  profile: { flex: 1, paddingLeft: 2, paddingRight: 9, minHeight: 42, gap: 5 },
  avatar: {
    width: 35,
    height: 35,
    borderRadius: 18,
    backgroundColor: '#D5E7FF',
  },
  info: { flex: 1, gap: 3 },
  name: { fontSize: 11.5, fontWeight: '800', color: '#101F4B' },
  level: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  lv: { fontWeight: '700', fontSize: 10, color: '#152553' },
  symbol: { fontSize: 16 },
  plus: {
    width: 17,
    height: 17,
    lineHeight: 16,
    fontSize: 16,
    fontWeight: '900',
    textAlign: 'center',
    color: '#002864',
    backgroundColor: '#38C0FF',
    borderRadius: 9,
  },
  tight: { paddingHorizontal: 4, gap: 1 },
  bell: { width: 35, height: 35, paddingHorizontal: 0 },
  dot: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#FC3530',
  },
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0E225866',
  },
  sheet: {
    backgroundColor: 'white',
    width: '88%',
    maxWidth: 400,
    maxHeight: '65%',
    padding: 20,
    borderRadius: 22,
    gap: 14,
  },
  title: { fontSize: 18, fontWeight: '800', color: '#142759' },
  reward: { paddingVertical: 8, color: '#152553', fontWeight: '600' },
  close: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E1EDFF',
    height: 42,
    borderRadius: 22,
  },
});

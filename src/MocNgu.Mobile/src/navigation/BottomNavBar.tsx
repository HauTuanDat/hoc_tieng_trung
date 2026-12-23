import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Cap, Gamepad } from '../components/StudyIcons';
import Svg, { Path, Rect } from 'react-native-svg';
import { TabKey } from '../types';
import { Gloss } from '../components/Gloss';

const tabs = [
  { tab: 'dashboard', label: 'Trang chủ', mode: undefined },
  { tab: 'vocab', label: 'Học tập', mode: 'roadmap' },
  { tab: 'arena', label: 'Game', mode: undefined },
  { tab: 'practice', label: 'Luyện tập', mode: 'hub' },
  { tab: 'practice', label: 'Dịch thuật', mode: 'translate' },
] as const;

type Destination = (typeof tabs)[number];

export interface BottomNavBarProps {
  activeTab: TabKey;
  onNavigateTab: (nextTab: TabKey, subMode?: string) => void;
  hidden?: boolean;
  translating: boolean;
}

function TabIcon({ item, color }: { item: Destination; color: string }) {
  if (item.tab === 'vocab') return <Cap color={color} />;
  if (item.tab === 'arena') return <Gamepad />;
  return (
    <Svg
      width={30}
      height={28}
      viewBox="0 0 32 30"
      fill="none"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {item.tab === 'dashboard' ? (
        <>
          <Path d="M2 14L16 2L30 14" />
          <Path
            d="M5 14L16 5L27 14V26Q27 28 25 28H20V19H12V28H7Q5 28 5 26Z"
            strokeWidth={1}
            fill={color}
          />
        </>
      ) : item.mode === 'hub' ? (
        <>
          <Rect x={5} y={5} width={22} height={23} rx={3} strokeWidth={3.5} />
          <Rect x={12} y={2} width={8} height={5} rx={2} fill="white" />
          <Path d="M11 14H11.5M16 14H22M11 21H11.5M16 21H22" />
        </>
      ) : (
        <Path
          d="M13 17H4Q2 17 2 15V4Q2 2 4 2H15Q17 2 17 4V10M6 7H13M9 5V7M7 9L12 14M12 7Q11 11 6 14M18 13H28Q30 13 30 15V26Q30 28 28 28H18Q16 28 16 26V15Q16 13 18 13ZM20 24L23 17L26 24M21 22H25M5 21Q6 25 12 25L10 22M27 9Q26 5 21 5L23 8"
          strokeWidth={1.9}
        />
      )}
    </Svg>
  );
}

export function BottomNavBar({
  activeTab,
  onNavigateTab,
  hidden,
  translating,
}: BottomNavBarProps) {
  const { width } = useWindowDimensions();
  const current = activeTab === 'profile' ? 'dashboard' : activeTab;
  if (hidden) return null;
  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.safe, current === 'arena' && styles.floating]}
    >
      <View style={styles.bar} accessibilityRole="tablist">
        {tabs.map((item) => {
          const game = item.tab === 'arena';
          const active =
            current === item.tab &&
            (current !== 'practice' ||
              translating === (item.mode === 'translate'));
          return (
            <TouchableOpacity
              key={item.label}
              style={styles.item}
              activeOpacity={0.75}
              onPress={() => onNavigateTab(item.tab, item.mode)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.label}
            >
              <View
                style={[
                  styles.pill,
                  active && styles.active,
                  game && active && styles.game,
                  game && active && styles.gameActive,
                ]}
              >
                {active && (
                  <Gloss
                    colors={
                      game
                        ? ['#FFE861', '#FF9A00', '#FF5800', '#E52F00']
                        : ['#DAFFDA', '#99F0A8', '#96F7AC']
                    }
                  />
                )}
                <View>
                  <TabIcon item={item} color={active ? '#04631C' : '#36487B'} />
                </View>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={[
                    styles.label,
                    { fontSize: width < 365 ? 10.5 : width < 410 ? 12 : 13.5 },
                    active && styles.selected,
                    game && active && styles.gameLabel,
                  ]}
                >
                  {item.label}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { paddingTop: 6, backgroundColor: '#F3F4FF' },
  floating: {
    backgroundColor: 'transparent',
    paddingHorizontal: 5,
    paddingBottom: 12,
  },
  bar: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 640,
    height: 70,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 36,
    backgroundColor: '#FAFBFF',
    borderColor: '#FFF',
    borderWidth: 1.5,
    boxShadow: '0 3px 12px #26396C50',
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
  pill: {
    width: '100%',
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 32,
    gap: 3,
    overflow: 'hidden',
  },
  active: {
    borderBottomWidth: 2,
    borderColor: '#4AD77C',
    boxShadow: '0 2px 5px #236A4333',
  },
  game: {
    height: 68,
    width: '96%',
    maxWidth: 82,
    marginTop: -14,
    borderWidth: 2,
    borderColor: '#FFE05B',
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    gap: 0,
    boxShadow: '0 3px 6px #CD42007A',
  },
  gameActive: {
    marginTop: -20,
    height: 74,
    boxShadow: '0 1px 11px 4px #FFC237A8',
  },
  label: {
    color: '#1C2F65',
    fontWeight: '800',
    textAlign: 'center',
    maxWidth: '100%',
  },
  selected: { color: '#083D1A' },
  gameLabel: {
    fontSize: 14,
    color: 'white',
    textShadowColor: '#A32700',
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
});

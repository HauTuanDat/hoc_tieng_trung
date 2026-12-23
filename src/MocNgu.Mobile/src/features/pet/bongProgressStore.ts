import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProfile } from '../../types';
import {
  ArenaStageResults,
  COMPANION_PRICES,
  getNextArenaStage,
  STARTER_COMPANION,
} from '../arena/arenaProgression';

export interface BongAccessory {
  id: string;
  emoji: string;
  name: string;
  cost: number;
  desc: string;
}

export const BONG_ACCESSORIES: BongAccessory[] = [
  {
    id: 'scarf_red',
    emoji: '🧣',
    name: 'Khăn đỏ may mắn',
    cost: 0,
    desc: 'Phụ kiện mặc định của linh thú Bông.',
  },
  {
    id: 'sprout_hat',
    emoji: '🌱',
    name: 'Mũ mầm xanh',
    cost: 15,
    desc: 'Biểu tượng người học chăm chỉ mỗi ngày.',
  },
  {
    id: 'jade_glasses',
    emoji: '🕶️',
    name: 'Kính học giả',
    cost: 25,
    desc: 'Tăng phong thái tự tin khi xếp câu & giao tiếp.',
  },
  {
    id: 'scholar_cap',
    emoji: '🎓',
    name: 'Mũ trạng nguyên',
    cost: 40,
    desc: 'Dành cho bạn đọc thạo hội thoại HSK.',
  },
  {
    id: 'golden_crown',
    emoji: '👑',
    name: 'Vương miện HSK',
    cost: 60,
    desc: 'Danh hiệu linh thú tinh anh Mộc Ngữ.',
  },
];

// Upgrade costs from Lv.1->2 (index 1), Lv.2->3 (index 2), Lv.3->4 (index 3), Lv.4->5 (index 4)
export const PET_UPGRADE_COSTS = [0, 15, 25, 40, 60] as const;
export const BONG_XP_PER_LEVEL = 40;
export const FEED_STAR_COST = 5;

export interface BongRewardEntry {
  id: string;
  stars: number;
  reason: string;
  at: number;
}

export interface BongProgressState {
  stars: number;
  totalEarnedStars: number;
  bongXp: number;
  happiness: number;
  unlockedAccessories: string[];
  equippedAccessory: string;
  petUpgrades: Record<string, number>;
  ownedCompanions: string[];
  selectedCompanion: string;
  arenaStages: ArenaStageResults;
  streakCredits: number;
  creditedStreakDays: string[];
  recentRewards: BongRewardEntry[];
}

export function createDefaultBongProgress(): BongProgressState {
  return {
    stars: 0,
    totalEarnedStars: 0,
    bongXp: 0,
    happiness: 75,
    unlockedAccessories: ['scarf_red'],
    equippedAccessory: 'scarf_red',
    petUpgrades: {},
    ownedCompanions: [STARTER_COMPANION],
    selectedCompanion: STARTER_COMPANION,
    arenaStages: {},
    streakCredits: 0,
    creditedStreakDays: [],
    recentRewards: [],
  };
}

const memoryByUser = new Map<number, BongProgressState>();
const listeners = new Set<() => void>();
const writesByUser = new Map<number, Promise<unknown>>();

function storageKey(userId: number): string {
  return `@mocngu/bongProgress_v1:${userId}`;
}

export function subscribeBongProgress(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function notifyAll(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore subscriber errors
    }
  });
}

function normalizeState(raw?: Partial<BongProgressState> | null): BongProgressState {
  const def = createDefaultBongProgress();
  if (!raw) return def;
  const unlocked = Array.isArray(raw.unlockedAccessories)
    ? Array.from(new Set(['scarf_red', ...raw.unlockedAccessories]))
    : def.unlockedAccessories;
  const equipped =
    raw.equippedAccessory && unlocked.includes(raw.equippedAccessory)
      ? raw.equippedAccessory
      : 'scarf_red';
  const ownedCompanions = Array.from(new Set([
    STARTER_COMPANION,
    ...(Array.isArray(raw.ownedCompanions) ? raw.ownedCompanions.filter(id => Object.hasOwn(COMPANION_PRICES, id)) : []),
  ]));
  const arenaStages: ArenaStageResults = {};
  for (let level = 1; level <= 6; level++) {
    const ratings = raw.arenaStages?.[level];
    if (!Array.isArray(ratings)) continue;
    const firstInvalid = ratings.findIndex(value => value !== 1 && value !== 2 && value !== 3);
    arenaStages[level] = firstInvalid < 0 ? [...ratings] : ratings.slice(0, firstInvalid);
  }
  return {
    stars: Math.max(0, Number(raw.stars) || 0),
    totalEarnedStars: Math.max(0, Number(raw.totalEarnedStars) || 0),
    bongXp: Math.max(0, Number(raw.bongXp) || 0),
    happiness: Math.max(0, Math.min(100, Number(raw.happiness) || def.happiness)),
    unlockedAccessories: unlocked,
    equippedAccessory: equipped,
    petUpgrades: raw.petUpgrades && typeof raw.petUpgrades === 'object' ? { ...raw.petUpgrades } : {},
    ownedCompanions,
    selectedCompanion: raw.selectedCompanion && ownedCompanions.includes(raw.selectedCompanion)
      ? raw.selectedCompanion
      : STARTER_COMPANION,
    arenaStages,
    streakCredits: Math.max(0, Math.floor(Number(raw.streakCredits) || 0)),
    creditedStreakDays: Array.isArray(raw.creditedStreakDays)
      ? [...new Set(raw.creditedStreakDays.filter(day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)))]
      : [],
    recentRewards: Array.isArray(raw.recentRewards) ? raw.recentRewards.slice(0, 6) : [],
  };
}

export function peekBongProgress(userId: number): BongProgressState {
  return memoryByUser.get(userId || 0) || createDefaultBongProgress();
}

export async function hydrateBongProgress(user?: UserProfile | null): Promise<BongProgressState> {
  const uid = user?.id || 0;
  const existing = memoryByUser.get(uid);
  if (existing) return existing;
  try {
    const raw = await AsyncStorage.getItem(storageKey(uid));
    const alreadyHydrated = memoryByUser.get(uid);
    if (alreadyHydrated) return alreadyHydrated;
    const parsed = raw ? normalizeState(JSON.parse(raw)) : createDefaultBongProgress();
    memoryByUser.set(uid, parsed);
    notifyAll();
    return parsed;
  } catch {
    const alreadyHydrated = memoryByUser.get(uid);
    if (alreadyHydrated) return alreadyHydrated;
    const fallback = createDefaultBongProgress();
    memoryByUser.set(uid, fallback);
    return fallback;
  }
}

async function commitBongProgress(uid: number, next: BongProgressState, requireStorage = false): Promise<BongProgressState> {
  if (requireStorage) {
    await AsyncStorage.setItem(storageKey(uid), JSON.stringify(next));
    memoryByUser.set(uid, next);
    notifyAll();
    return next;
  }
  memoryByUser.set(uid, next);
  notifyAll();
  try {
    await AsyncStorage.setItem(storageKey(uid), JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

function updateBong<T>(user: UserProfile | null | undefined, update: (prev: BongProgressState, uid: number) => Promise<T>): Promise<T> {
  const uid = user?.id || 0;
  const previous = writesByUser.get(uid) ?? Promise.resolve();
  const operation = previous.catch(() => {}).then(async () => update(await hydrateBongProgress(user), uid));
  writesByUser.set(uid, operation);
  const cleanup = () => {
    if (writesByUser.get(uid) === operation) writesByUser.delete(uid);
  };
  void operation.then(cleanup, cleanup);
  return operation;
}

export function getBongLevelMeta(bongXp: number): {
  level: number;
  xpInLevel: number;
  xpToNext: number;
  title: string;
} {
  const safeXp = Math.max(0, bongXp);
  const level = Math.floor(safeXp / BONG_XP_PER_LEVEL) + 1;
  const xpInLevel = safeXp % BONG_XP_PER_LEVEL;
  const titles = [
    'Cún Con Chập Chững',
    'Học Trò Chăm Chỉ',
    'Bông Hán Ngữ',
    'Cao Thủ Giao Tiếp',
    'Linh Thú Tinh Anh',
  ];
  return {
    level,
    xpInLevel,
    xpToNext: BONG_XP_PER_LEVEL,
    title: titles[Math.min(titles.length - 1, level - 1)],
  };
}

export function getEquippedAccessoryMeta(state: BongProgressState): BongAccessory {
  return (
    BONG_ACCESSORIES.find((a) => a.id === state.equippedAccessory) ||
    BONG_ACCESSORIES[0]
  );
}

export function getCompanionBonus(
  state: BongProgressState,
  petId: string
): {
  level: number;
  bonusHp: number;
  bonusDamage: number;
  nextCost: number | null;
} {
  const rawLv = Number(state.petUpgrades[petId] || 1);
  const level = Math.min(5, Math.max(1, rawLv));
  return {
    level,
    bonusHp: (level - 1) * 8,
    bonusDamage: (level - 1) * 3,
    nextCost: level < 5 ? PET_UPGRADE_COSTS[level] : null,
  };
}

function addLearningStars(
  prev: BongProgressState,
  amount: number,
  reason: string
): BongProgressState {
  const safeAmt = Math.max(1, Math.round(amount));
  const reward: BongRewardEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    stars: safeAmt,
    reason,
    at: Date.now(),
  };
  return {
    ...prev,
    stars: prev.stars + safeAmt,
    totalEarnedStars: prev.totalEarnedStars + safeAmt,
    bongXp: prev.bongXp + safeAmt,
    happiness: Math.min(100, prev.happiness + 4),
    recentRewards: [reward, ...prev.recentRewards].slice(0, 6),
  };
}

export function awardLearningStars(user: UserProfile | null | undefined, amount: number, reason: string) {
  return updateBong(user, async (prev, uid) => commitBongProgress(uid, addLearningStars(prev, amount, reason)));
}

export function creditArenaStreak(user: UserProfile, studiedDates: readonly string[], streakDays: number) {
  const length = Math.max(0, Math.floor(streakDays));
  if (!length) return Promise.resolve();
  const activeDays = [...new Set(studiedDates.filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day)))]
    .sort()
    .slice(-length);
  return updateBong(user, async (prev, uid) => {
    const credited = new Set(prev.creditedStreakDays);
    const fresh = activeDays.filter(day => !credited.has(day));
    if (!fresh.length) return;
    await commitBongProgress(uid, {
      ...prev,
      streakCredits: prev.streakCredits + fresh.length,
      creditedStreakDays: [...prev.creditedStreakDays, ...fresh],
    }, true);
  });
}

export function chooseArenaCompanion(user: UserProfile, petId: string) {
  return updateBong(user, async (prev, uid) => {
    if (prev.selectedCompanion === petId) return { ok: true, message: '' };
    const owned = prev.ownedCompanions.includes(petId);
    const price = Object.hasOwn(COMPANION_PRICES, petId) ? COMPANION_PRICES[petId] : undefined;
    if (!owned && !price) return { ok: false, message: 'Không tìm thấy linh thú.' };
    if (!owned && price && (prev.stars < price.stars || prev.streakCredits < price.streak)) {
      return { ok: false, message: `Cần ${price.stars} sao và ${price.streak} điểm chuỗi để mở khóa.` };
    }
    const next = owned || !price
      ? { ...prev, selectedCompanion: petId }
      : {
          ...prev,
          selectedCompanion: petId,
          stars: prev.stars - price.stars,
          streakCredits: prev.streakCredits - price.streak,
          ownedCompanions: [...prev.ownedCompanions, petId],
        };
    await commitBongProgress(uid, next, true);
    return { ok: true, message: '' };
  });
}

export function recordArenaStageWin(user: UserProfile, level: number, stage: number, rating: number, stars: number) {
  return updateBong(user, async (prev, uid) => {
    if (!Number.isInteger(level) || level < 1 || level > 6 || !Number.isInteger(stage)
      || stage < 1 || stage > getNextArenaStage(prev.arenaStages, level)) return false;
    const levelResults = [...(prev.arenaStages[level] ?? [])];
    levelResults[stage - 1] = Math.max(levelResults[stage - 1] ?? 0, rating);
    const next = addLearningStars(prev, stars, 'Vượt màn Đấu trường');
    await commitBongProgress(uid, { ...next, arenaStages: { ...prev.arenaStages, [level]: levelResults } }, true);
    return true;
  });
}

export async function feedBongWithStars(
  user?: UserProfile | null
): Promise<{ ok: boolean; state: BongProgressState; message: string }> {
  return updateBong(user, async (prev, uid) => {
    if (prev.stars < FEED_STAR_COST) {
      return {
        ok: false,
        state: prev,
        message: `Cần ${FEED_STAR_COST} ⭐ để cho Bông ăn thưởng.`,
      };
    }
    const next: BongProgressState = {
      ...prev,
      stars: prev.stars - FEED_STAR_COST,
      bongXp: prev.bongXp + 20,
      happiness: Math.min(100, prev.happiness + 25),
    };
    await commitBongProgress(uid, next);
    const lv = getBongLevelMeta(next.bongXp).level;
    return {
      ok: true,
      state: next,
      message: `Gâu gâu! Bông rất thích (+20 XP · Cấp ${lv})!`,
    };
  });
}

export async function buyOrEquipAccessory(
  user: UserProfile | null | undefined,
  accessoryId: string
): Promise<{ ok: boolean; state: BongProgressState; message: string }> {
  return updateBong(user, async (prev, uid) => {
    const item = BONG_ACCESSORIES.find((a) => a.id === accessoryId);
    if (!item) {
      return { ok: false, state: prev, message: 'Không tìm thấy phụ kiện.' };
    }

    if (prev.unlockedAccessories.includes(accessoryId)) {
      const next: BongProgressState = {
        ...prev,
        equippedAccessory: accessoryId,
      };
      await commitBongProgress(uid, next);
      return {
        ok: true,
        state: next,
        message: `Đã đeo ${item.emoji} ${item.name} cho Bông!`,
      };
    }

    if (prev.stars < item.cost) {
      return {
        ok: false,
        state: prev,
        message: `Cần thêm ${item.cost - prev.stars} ⭐ để mở khóa ${item.name}.`,
      };
    }

    const next: BongProgressState = {
      ...prev,
      stars: prev.stars - item.cost,
      unlockedAccessories: [...prev.unlockedAccessories, accessoryId],
      equippedAccessory: accessoryId,
      happiness: Math.min(100, prev.happiness + 10),
    };
    await commitBongProgress(uid, next);
    return {
      ok: true,
      state: next,
      message: `Đã mở khóa & đeo ${item.emoji} ${item.name} cho Bông!`,
    };
  });
}

export async function upgradeArenaCompanion(
  user: UserProfile | null | undefined,
  petId: string
): Promise<{ ok: boolean; state: BongProgressState; message: string }> {
  return updateBong(user, async (prev, uid) => {
    if (!prev.ownedCompanions.includes(petId)) {
      return { ok: false, state: prev, message: 'Mở khóa linh thú trong Bộ sưu tập trước khi nâng cấp.' };
    }
    const info = getCompanionBonus(prev, petId);
    if (info.nextCost === null) {
      return {
        ok: false,
        state: prev,
        message: 'Linh thú này đã đạt cấp tối đa (Lv.5)!',
      };
    }
    if (prev.stars < info.nextCost) {
      return {
        ok: false,
        state: prev,
        message: `Cần thêm ${info.nextCost - prev.stars} ⭐ để nâng lên Lv.${info.level + 1}.`,
      };
    }
    const nextLv = info.level + 1;
    const next: BongProgressState = {
      ...prev,
      stars: prev.stars - info.nextCost,
      petUpgrades: {
        ...prev.petUpgrades,
        [petId]: nextLv,
      },
    };
    await commitBongProgress(uid, next);
    return {
      ok: true,
      state: next,
      message: `Nâng cấp thành công lên Lv.${nextLv}! (+${(nextLv - 1) * 8} HP · +${(nextLv - 1) * 3} ATK)`,
    };
  });
}

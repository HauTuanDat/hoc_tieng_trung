export const STARTER_COMPANION = 'Bong';

// Each purchase uses stars and credit earned from study days in a streak.
export const COMPANION_PRICES: Readonly<Record<string, { stars: number; streak: number }>> = {
  FireFox: { stars: 25, streak: 2 },
  WaterDragon: { stars: 35, streak: 3 },
  IceWolf: { stars: 45, streak: 4 },
  GoldPhoenix: { stars: 60, streak: 5 },
  ForestStag: { stars: 75, streak: 6 },
  ShadowCat: { stars: 90, streak: 7 },
};

export type ArenaStageResults = Record<number, number[]>;

export function getNextArenaStage(results: ArenaStageResults, level: number): number {
  return (results[level]?.length ?? 0) + 1;
}

export function arenaStageRating(correct: number, asked: number): number {
  if (asked <= 0) return 1;
  const accuracy = correct / asked;
  return accuracy === 1 ? 3 : accuracy >= 0.8 ? 2 : 1;
}

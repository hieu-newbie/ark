import {
  BiomeId,
  CreatureCategory,
  CreatureConfig,
  CreatureDiet,
  CreatureRarity,
  DinoHabitat,
  DinoSpecies,
} from '../../types/game';
import { FLYERS_DRAGONS_CREATURES } from './flyersDragons';
import { LAND_COMBAT_CREATURES } from './landCombat';
import { OCEAN_AMPHIBIAN_CREATURES } from './oceanAmphibian';
import { UTILITY_SUPPORT_CREATURES } from './utilitySupport';

export const ALL_CREATURES: CreatureConfig[] = [
  ...LAND_COMBAT_CREATURES,
  ...UTILITY_SUPPORT_CREATURES,
  ...OCEAN_AMPHIBIAN_CREATURES,
  ...FLYERS_DRAGONS_CREATURES,
];

export const CREATURES_BY_ID: Record<DinoSpecies, CreatureConfig> = ALL_CREATURES.reduce(
  (acc, creature) => {
    acc[creature.id] = creature;
    return acc;
  },
  {} as Record<DinoSpecies, CreatureConfig>
);

export const HABITAT_LABELS: Record<DinoHabitat, string> = {
  land: 'Tầng Cạn',
  semi_aquatic: 'Lưỡng cư',
  aquatic: 'Đại dương',
  air: 'Không trung',
};

export const CATEGORY_LABELS: Record<CreatureCategory, string> = {
  land_combat: 'Chiến đấu Cạn',
  utility_support: 'Khai thác & Hỗ trợ',
  ocean_amphibian: 'Biển & Lưỡng cư',
  flyer: 'Thú bay',
  dragontopia: 'Rồng Dragontopia',
  shoulder_pet: 'Thú vai',
};

export const RARITY_LABELS: Record<CreatureRarity, string> = {
  common: 'Phổ biến',
  uncommon: 'Ít gặp',
  rare: 'Hiếm',
  mythic: 'Thần thoại',
  super_rare: 'Siêu Hiếm',
};

export const DIET_LABELS: Record<CreatureDiet, string> = {
  herbivore: 'Ăn cỏ',
  carnivore: 'Ăn thịt',
  piscivore: 'Ăn cá',
  omnivore: 'Ăn tạp',
};

export const RARITY_SPAWN_WEIGHT: Record<CreatureRarity, number> = {
  common: 36,
  uncommon: 20,
  rare: 9,
  mythic: 3.2,
  super_rare: 0,
};

/**
 * Chọn ngẫu nhiên 1 loài sinh vật phù hợp với quần xã `biome` có cân bằng theo độ hiếm (rarity).
 */
export function pickCreatureForBiome(biome: BiomeId): CreatureConfig {
  const candidates = ALL_CREATURES.filter(
    (c) => c.biomes.includes(biome) && RARITY_SPAWN_WEIGHT[c.rarity] > 0
  );
  if (candidates.length === 0) {
    return CREATURES_BY_ID.dodo;
  }

  let totalWeight = 0;
  for (let i = 0; i < candidates.length; i++) {
    totalWeight += RARITY_SPAWN_WEIGHT[candidates[i].rarity];
  }

  let roll = Math.random() * totalWeight;
  for (let i = 0; i < candidates.length; i++) {
    roll -= RARITY_SPAWN_WEIGHT[candidates[i].rarity];
    if (roll <= 0) return candidates[i];
  }

  return candidates[0];
}

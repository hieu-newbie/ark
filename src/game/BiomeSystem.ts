import { pickCreatureForBiome } from '../data/creatures';
import { BiomeId, DinoSpecies } from '../types/game';
import {
  BiomeWeights,
  getStarterCoastRadius,
  getWorldBiomeAt,
  getWorldBiomeWeights,
  getWorldTerrainColorRGB,
  getWorldTerrainHeight,
  WATER_LEVEL as GEN_WATER_LEVEL,
} from './WorldGenerator';

export type { BiomeWeights };

export const STARTER_ISLAND_SIZE = 800;
export const WORLD_SIZE = STARTER_ISLAND_SIZE;
export const WORLD_HALF = STARTER_ISLAND_SIZE / 2; // 400 (Đảo Khởi Đầu)
export const OCEAN_SIZE = 1280; // Kích thước lưới đại dương động bám quanh người chơi (vô hạn)
export const WATER_LEVEL = GEN_WATER_LEVEL;

export interface BiomeConfig {
  id: BiomeId;
  name: string;
  shortName: string;
  baseTempC: number;
  fogTintHex: number;
  fogBlend: number;
  mapColor: string;
  summary: string;
  labelCoord: { x: number; z: number };
}

export const BIOME_CONFIGS: Record<BiomeId, BiomeConfig> = {
  beach: {
    id: 'beach',
    name: 'Bãi biển',
    shortName: 'Bãi biển',
    baseTempC: 26,
    fogTintHex: 0x8cd3f8,
    fogBlend: 0.14,
    mapColor: '#e5bc78',
    summary: 'An toàn, ấm áp • Dodo, Parasaur, Trike, Pteranodon, Mèo, Vẹt, Qilin, Lumina',
    labelCoord: { x: 0, z: 255 },
  },
  jungle: {
    id: 'jungle',
    name: 'Rừng rậm',
    shortName: 'Rừng rậm',
    baseTempC: 24,
    fogTintHex: 0x6ab39a,
    fogBlend: 0.18,
    mapColor: '#2f8249',
    summary: 'Rừng cổ thụ đa dạng • Raptor, Theri, Rex, Bronto, Titanosaur, Thylacoleo, Deinotherium, Silvanor',
    labelCoord: { x: 45, z: -5 },
  },
  snow: {
    id: 'snow',
    name: 'Vùng Tuyết',
    shortName: 'Vùng Tuyết',
    baseTempC: -6,
    fogTintHex: 0xdbeeff,
    fogBlend: 0.56,
    mapColor: '#e6f0f8',
    summary: 'Núi tuyết giá lạnh (<5°C) • Mammoth, Yutyrannus, Snow Owl, Managarmr, Giga, Nanuqo, Ice Wyvern',
    labelCoord: { x: 15, z: -210 },
  },
  desert: {
    id: 'desert',
    name: 'Sa mạc & Núi lửa',
    shortName: 'Sa mạc',
    baseTempC: 42,
    fogTintHex: 0xebb56e,
    fogBlend: 0.44,
    mapColor: '#d98f3f',
    summary: 'Nắng nóng (>38°C), giàu Kim loại • Giga (3x Rex), Titanosaur, Carcha, Cerberax, Wyvern, Pyraxus, Drathorak',
    labelCoord: { x: -205, z: 15 },
  },
  swamp: {
    id: 'swamp',
    name: 'Đầm lầy',
    shortName: 'Đầm lầy',
    baseTempC: 29,
    fogTintHex: 0x628766,
    fogBlend: 0.5,
    mapColor: '#4c6d44',
    summary: 'Đất thấp sương mù • Spino, Deinosuchus, Shadowmane, Rhyniognatha, Karkinos, Umbra, Vitryon',
    labelCoord: { x: 195, z: 125 },
  },
  ocean: {
    id: 'ocean',
    name: 'Đại dương',
    shortName: 'Đại dương',
    baseTempC: 19,
    fogTintHex: 0x3b86b8,
    fogBlend: 0.25,
    mapColor: '#125c8a',
    summary: 'Biển sâu nối liền vô hạn quần đảo • Megalodon, Mosasaurus, Tusoteuthis, Shastasaurus, Dunkleosteus',
    labelCoord: { x: -325, z: -310 },
  },
};

export function pickSpeciesForBiome(biome: BiomeId): DinoSpecies {
  return pickCreatureForBiome(biome).id;
}

export function getCoastRadius(x: number, z: number): number {
  return getStarterCoastRadius(x, z);
}

export function getBiomeWeights(x: number, z: number): BiomeWeights {
  return getWorldBiomeWeights(x, z);
}

/**
 * Độ cao địa hình vô hạn (quanh 0,0 giữ Đảo Khởi Đầu; từ r >= 420 mở rộng vô hạn các quần đảo mới).
 */
export function getTerrainHeight(x: number, z: number): number {
  return getWorldTerrainHeight(x, z);
}

export function getBiomeAt(x: number, z: number): BiomeId {
  return getWorldBiomeAt(x, z);
}

export function getTerrainColorRGB(
  x: number,
  z: number,
  y: number,
  slope = 0
): [number, number, number] {
  return getWorldTerrainColorRGB(x, z, y, slope);
}

/** Tính vector pháp tuyến địa hình tại (x, z) để căn đĩa Contact Shadow bám sát độ dốc mặt đất */
export function getTerrainSlopeAngles(
  x: number,
  z: number
): { pitchX: number; rollZ: number; slope: number } {
  const step = 0.75;
  const hC = getWorldTerrainHeight(x, z);
  const hX = getWorldTerrainHeight(x + step, z);
  const hZ = getWorldTerrainHeight(x, z + step);
  const dX = (hX - hC) / step;
  const dZ = (hZ - hC) / step;
  const slope = Math.hypot(dX, dZ);
  return {
    pitchX: Math.atan(dZ),
    rollZ: -Math.atan(dX),
    slope,
  };
}

/**
 * Tính nhiệt độ môi trường (°C) theo quần xã, thời gian trong ngày, độ cao và Ngọn đuốc đang cầm.
 */
export function getEnvironmentTemperature(
  x: number,
  z: number,
  timeOfDay: number,
  holdingTorch: boolean
): { biome: BiomeId; temperatureC: number } {
  const biome = getBiomeAt(x, z);
  const cfg = BIOME_CONFIGS[biome];
  const y = getTerrainHeight(x, z);

  // Ban trưa ấm hơn (+3°C), nửa đêm lạnh hơn (-4°C)
  const sunWave = Math.sin(((timeOfDay - 6) / 24) * Math.PI * 2);
  const dayOffset = sunWave > 0 ? sunWave * 3 : sunWave * 4;

  // Càng lên núi cao càng mát/lạnh hơn
  const altOffset = y > 16 ? -(y - 16) * 0.22 : 0;

  // Cầm Ngọn đuốc sưởi ấm +12°C (đủ xua tan giá lạnh Vùng Tuyết)
  const torchOffset = holdingTorch ? 12 : 0;

  const temp = Math.round(cfg.baseTempC + dayOffset + altOffset + torchOffset);
  return { biome, temperatureC: temp };
}

export function getSafeSpawnCoords(): { x: number; y: number; z: number } {
  const x = 0;
  const z = 250;
  const y = Math.max(1.2, getTerrainHeight(x, z));
  return { x, y, z };
}

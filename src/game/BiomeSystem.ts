import { pickCreatureForBiome } from '../data/creatures';
import { BiomeId, DinoSpecies } from '../types/game';

export const WORLD_SIZE = 800;
export const WORLD_HALF = WORLD_SIZE / 2; // 400
export const OCEAN_SIZE = 1200;
export const WATER_LEVEL = 0;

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
    name: 'Bãi biển Nam',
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
    summary: 'Biển sâu kỳ bí • Megalodon, Mosasaurus, Tusoteuthis, Shastasaurus, Dunkleosteus, Grand Tortugar',
    labelCoord: { x: -325, z: -310 },
  },
};

export function pickSpeciesForBiome(biome: BiomeId): DinoSpecies {
  return pickCreatureForBiome(biome).id;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Bán kính đường bờ đảo tự nhiên uốn lượn trong khoảng ~315–355 (đường kính ~670 trong map 800x800).
 */
export function getCoastRadius(x: number, z: number): number {
  const angle = Math.atan2(z, x);
  return (
    330 +
    Math.sin(angle * 2 + 0.5) * 18 +
    Math.cos(angle * 3 - 0.7) * 15 +
    Math.sin(angle * 5 + 1.1) * 9 +
    Math.cos(angle * 7 - 0.3) * 5
  );
}

export interface BiomeWeights {
  snow: number;
  desert: number;
  swamp: number;
  beach: number;
  jungle: number;
  volcano: number;
  islandMask: number;
  coastDist: number; // >0 bên trong đảo, <0 ngoài đại dương
}

export function getBiomeWeights(x: number, z: number): BiomeWeights {
  const dist = Math.hypot(x, z);
  const coastR = getCoastRadius(x, z);
  const coastDist = coastR - dist;
  const normDist = dist / coastR;
  const islandMask = Math.max(0, 1 - Math.pow(Math.max(0, normDist), 2.7));

  // Nhiễu lượng giác làm ranh giới quần xã cong tự nhiên, không cắt vuông cứng
  const wx = x + Math.sin(z * 0.016) * 34 + Math.cos((x + z) * 0.011) * 18;
  const wz = z + Math.cos(x * 0.015) * 34 + Math.sin((x - z) * 0.012) * 18;

  // Vùng Tuyết ở phía Bắc (z < -70)
  const snowRaw = smoothstep(-55, -135, wz) * (1 - smoothstep(-165, -265, wx) * 0.45);

  // Sa mạc & Núi lửa ở phía Tây (x < -75)
  const desertRaw =
    smoothstep(-65, -140, wx) *
    (1 - smoothstep(-115, -205, wz)) *
    (1 - smoothstep(185, 270, wz) * 0.5);

  // Đỉnh Núi lửa đá đen nằm trong lòng Sa mạc phía Tây
  const volDist = Math.hypot(wx + 210, wz + 20);
  const volcano = Math.exp(-(volDist * volDist) / 4800) * desertRaw;

  // Đầm lầy ở Đông Nam (x > 65, z > 15)
  const swampRaw =
    smoothstep(55, 130, wx) *
    smoothstep(5, 80, wz) *
    (1 - smoothstep(215, 285, wz));

  // Bãi biển Nam rộng (khu vực xuất phát an toàn) + dải cát ven biển quanh đảo
  const southBeach =
    smoothstep(155, 215, wz) *
    (1 - smoothstep(110, 195, Math.abs(wx + 10)));
  const rimBeach = smoothstep(32, 6, coastDist) * (1 - snowRaw * 0.75) * (1 - swampRaw * 0.7);
  const beachRaw = Math.min(1, Math.max(southBeach, rimBeach));

  // Chuẩn hóa tỷ trọng 5 vùng đất liền (phần còn lại thuộc Rừng rậm trung tâm)
  const snow = snowRaw * (1 - beachRaw * 0.35);
  const desert = desertRaw * (1 - snow * 0.85) * (1 - beachRaw * 0.45);
  const swamp = swampRaw * (1 - snow) * (1 - desert);
  const beach = beachRaw * (1 - swamp * 0.45);

  const used = snow + desert + swamp + beach;
  const jungle = Math.max(0, 1 - used);

  const sum = snow + desert + swamp + beach + jungle;
  if (sum > 0.0001) {
    return {
      snow: snow / sum,
      desert: desert / sum,
      swamp: swamp / sum,
      beach: beach / sum,
      jungle: jungle / sum,
      volcano,
      islandMask,
      coastDist,
    };
  }

  return {
    snow: 0,
    desert: 0,
    swamp: 0,
    beach: 0,
    jungle: 1,
    volcano: 0,
    islandMask,
    coastDist,
  };
}

/**
 * Hàm tính độ cao địa hình mượt 800x800 phản ánh đặc trưng từng quần xã:
 * - Bãi biển & Đầm lầy: thấp, bằng phẳng gần mực nước biển.
 * - Rừng rậm: đồi lượn vừa (5–15).
 * - Vùng Tuyết & Núi lửa Sa mạc: đỉnh núi cao 25–38 đơn vị.
 */
export function getTerrainHeight(x: number, z: number): number {
  const w = getBiomeWeights(x, z);

  // Ngoài khơi hạ dần xuống đáy đại dương sâu -13
  if (w.coastDist <= -42) {
    return -13 + Math.sin(x * 0.03) * Math.cos(z * 0.03) * 1.4;
  }

  const shoreBlend = smoothstep(-32, 26, w.coastDist);

  // Nhiễu địa hình đa tầng (tần số thấp -> trung -> chi tiết)
  const nLow =
    Math.sin(x * 0.021) * Math.cos(z * 0.023) +
    Math.sin((x + z) * 0.015) * 0.7;
  const nMid =
    Math.sin(x * 0.052 + 0.6) * Math.cos(z * 0.048 - 0.4) * 0.8 +
    Math.cos((x - z) * 0.038) * 0.6;
  const nFine = Math.sin(x * 0.12) * Math.cos(z * 0.11) * 0.45;

  // Độ cao đặc trưng từng quần xã
  const beachH = 1.65 + (nMid * 0.45 + 0.5) * 1.6 + nFine * 0.35;
  const swampH = 0.65 + nMid * 0.85 + nFine * 0.4;
  const jungleH = 6.2 + (nLow + 1.2) * 3.1 + nMid * 2.2 + nFine * 0.7;

  // Vùng Tuyết phía Bắc: dãy núi cao 25–38 đơn vị
  const snowPeak1 = Math.exp(-((x + 35) * (x + 35) + (z + 215) * (z + 215)) / 5200);
  const snowPeak2 = Math.exp(-((x - 95) * (x - 95) + (z + 185) * (z + 185)) / 4600);
  const snowRidge = Math.abs(Math.sin(x * 0.026 + z * 0.018));
  const snowH =
    11.0 +
    snowRidge * 11.5 +
    (snowPeak1 * 23 + snowPeak2 * 21) +
    nMid * 2.6 +
    nFine * 0.9;

  // Sa mạc có cồn cát vàng uốn lượn + Núi lửa cao 32+ đơn vị ở Tây
  const duneWave = Math.sin(x * 0.042 + Math.sin(z * 0.025) * 1.4) * 2.8;
  const desertH = 6.0 + duneWave + nLow * 2.0 + w.volcano * 27.5 + nFine * 0.6;

  const landH =
    beachH * w.beach +
    swampH * w.swamp +
    jungleH * w.jungle +
    snowH * w.snow +
    desertH * w.desert;

  // Làm phẳng nhẹ bãi biển Nam quanh điểm xuất phát an toàn (0, 250)
  const spawnDistSq = x * x + (z - 250) * (z - 250);
  const spawnFlat = Math.exp(-spawnDistSq / 420);
  const shapedLandH = landH * (1 - spawnFlat * 0.45) + 2.1 * spawnFlat * 0.45;

  const oceanFloor = -11.5 + nLow * 1.5;
  return oceanFloor * (1 - shoreBlend) + shapedLandH * shoreBlend;
}

export function getBiomeAt(x: number, z: number): BiomeId {
  const h = getTerrainHeight(x, z);
  const w = getBiomeWeights(x, z);

  if (h < -0.35 && w.swamp < 0.45) {
    return 'ocean';
  }
  if (w.coastDist < -4) {
    return 'ocean';
  }

  let best: BiomeId = 'jungle';
  let bestWeight = w.jungle;

  if (w.snow > bestWeight) {
    best = 'snow';
    bestWeight = w.snow;
  }
  if (w.desert > bestWeight) {
    best = 'desert';
    bestWeight = w.desert;
  }
  if (w.swamp > bestWeight) {
    best = 'swamp';
    bestWeight = w.swamp;
  }
  if (w.beach > bestWeight) {
    best = 'beach';
  }

  return best;
}

/**
 * Pha trộn màu RGB (0..1) cho Vertex Colors của địa hình & bản đồ 2D.
 */
export function getTerrainColorRGB(
  x: number,
  z: number,
  y: number
): [number, number, number] {
  const w = getBiomeWeights(x, z);

  // Đáy biển sâu -> bờ cát ướt
  if (y < -0.35 && w.swamp < 0.45) {
    const t = smoothstep(-9, -0.35, y);
    return [0.16 + t * 0.44, 0.28 + t * 0.3, 0.36 + t * 0.14];
  }

  const micro = Math.sin(x * 0.14) * Math.cos(z * 0.14) * 0.03;

  // Màu đại diện từng quần xã (pha mượt từ cát vàng ấm -> đồng cỏ ven biển -> rừng xanh)
  const beachGrass = smoothstep(2.2, 4.4, y);
  const beachR = (0.9 * (1 - beachGrass) + 0.42 * beachGrass) + micro;
  const beachG = (0.78 * (1 - beachGrass) + 0.68 * beachGrass) + micro;
  const beachB = 0.49 * (1 - beachGrass) + 0.28 * beachGrass;

  const jungleHigh = smoothstep(8, 19, y);
  const jungleR = 0.2 + jungleHigh * 0.12 + micro;
  const jungleG = 0.54 - jungleHigh * 0.07 + micro;
  const jungleB = 0.22 + jungleHigh * 0.05;

  // Tuyết: mặt đất trắng lạnh + sườn đá xám lạnh ở vách cao
  const snowRock = smoothstep(26, 36, y) * 0.25;
  const snowR = 0.91 - snowRock * 0.38 + micro * 0.4;
  const snowG = 0.95 - snowRock * 0.34 + micro * 0.4;
  const snowB = 0.99 - snowRock * 0.26;

  // Sa mạc vàng cam pha đá đen núi lửa
  const volBlend = smoothstep(0.18, 0.75, w.volcano);
  const desertR = (0.86 - volBlend * 0.62) + micro;
  const desertG = (0.62 - volBlend * 0.44) + micro;
  const desertB = 0.3 - volBlend * 0.12;

  // Đầm lầy xanh rêu/bùn ẩm
  const mud = smoothstep(1.2, -0.1, y);
  const swampR = 0.28 + mud * 0.05 + micro;
  const swampG = 0.42 - mud * 0.09 + micro;
  const swampB = 0.22 - mud * 0.04;

  let r =
    beachR * w.beach +
    jungleR * w.jungle +
    snowR * w.snow +
    desertR * w.desert +
    swampR * w.swamp;
  let g =
    beachG * w.beach +
    jungleG * w.jungle +
    snowG * w.snow +
    desertG * w.desert +
    swampG * w.swamp;
  let b =
    beachB * w.beach +
    jungleB * w.jungle +
    snowB * w.snow +
    desertB * w.desert +
    swampB * w.swamp;

  // Viền cát ướt ngay sát mép nước (trừ đầm lầy và vách tuyết)
  if (y < 1.15 && w.swamp < 0.45 && w.snow < 0.5) {
    const wet = smoothstep(1.15, -0.1, y) * 0.55;
    r = r * (1 - wet) + 0.78 * wet;
    g = g * (1 - wet) + 0.69 * wet;
    b = b * (1 - wet) + 0.46 * wet;
  }

  return [
    Math.max(0, Math.min(1, r)),
    Math.max(0, Math.min(1, g)),
    Math.max(0, Math.min(1, b)),
  ];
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

import { BiomeId } from '../types/game';
export { MaterialCache, TextureCache } from './TextureGenerator';

export const DEFAULT_WORLD_SEED = 20260418;
export const WATER_LEVEL = 0;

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

let activeWorldSeed = DEFAULT_WORLD_SEED;
let seedWarpX = 113;
let seedWarpZ = 271;
let seedMacro = 419;
let seedIsland = 613;
let seedCove = 827;
let seedTemp = 1031;
let seedMoist = 1297;
let seedRidge = 1543;
let seedDetail = 1877;

function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) return DEFAULT_WORLD_SEED;
  const n = Math.abs(Math.floor(seed)) % 99999999;
  return n === 0 ? DEFAULT_WORLD_SEED : n;
}

function recomputeSeedChannels(seed: number): void {
  const s = seed | 0;
  seedWarpX = (Math.imul(s ^ 0x9e3779b9, 2654435761) >>> 0) & 0x7fffffff;
  seedWarpZ = (Math.imul(s ^ 0x85ebca6b, 2246822519) >>> 0) & 0x7fffffff;
  seedMacro = (Math.imul(s ^ 0xc2b2ae35, 3266489917) >>> 0) & 0x7fffffff;
  seedIsland = (Math.imul(s ^ 0x27d4eb2f, 668265263) >>> 0) & 0x7fffffff;
  seedCove = (Math.imul(s ^ 0x165667b1, 374761393) >>> 0) & 0x7fffffff;
  seedTemp = (Math.imul(s ^ 0x7f4a7c15, 1597334677) >>> 0) & 0x7fffffff;
  seedMoist = (Math.imul(s ^ 0x517cc1b7, 3812015801) >>> 0) & 0x7fffffff;
  seedRidge = (Math.imul(s ^ 0x4cf5ad43, 1274126177) >>> 0) & 0x7fffffff;
  seedDetail = (Math.imul(s ^ 0x6c8e9cf5, 2869860233) >>> 0) & 0x7fffffff;
}

recomputeSeedChannels(activeWorldSeed);

export function getWorldSeed(): number {
  return activeWorldSeed;
}

export function setWorldSeed(seed: number): number {
  activeWorldSeed = normalizeSeed(seed);
  recomputeSeedChannels(activeWorldSeed);
  return activeWorldSeed;
}

export function generateRandomWorldSeed(): number {
  const raw = 100000 + Math.floor(Math.random() * 89999999);
  return normalizeSeed(raw);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Băm tọa độ nguyên 2D siêu nhanh trả về [0, 1) — xác định 100% theo (ix, iz, seed).
 */
export function hash2DInt(ix: number, iz: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Nhiễu 2D mượt (Quintic Value Noise) trả về [-1, 1], xác định theo seed.
 */
export function noise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  // Quintic Hermite fade: đạo hàm bậc 1 & 2 liên tục, không tạo góc vuông trên bản đồ
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);

  const n00 = hash2DInt(ix, iz, seed) * 2 - 1;
  const n10 = hash2DInt(ix + 1, iz, seed) * 2 - 1;
  const n01 = hash2DInt(ix, iz + 1, seed) * 2 - 1;
  const n11 = hash2DInt(ix + 1, iz + 1, seed) * 2 - 1;

  const nx0 = n00 + (n10 - n00) * ux;
  const nx1 = n01 + (n11 - n01) * ux;
  return nx0 + (nx1 - nx0) * uz;
}

/**
 * Fractal Brownian Motion (fBm) 2D đa tầng trả về xấp xỉ [-1, 1].
 */
export function fbm2D(
  x: number,
  z: number,
  seed: number,
  octaves = 3,
  lacunarity = 2.04,
  gain = 0.5
): number {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2D(x * freq, z * freq, (seed + i * 97) | 0) * amp;
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return norm > 0 ? sum / norm : 0;
}

/**
 * Bản đồ Nhiệt độ vô hạn [0..1] (0 = Băng giá Tuyết, 0.5 = Ôn đới/Nhiệt đới, 1 = Nóng Sa mạc/Núi lửa).
 */
export function temperatureNoise(x: number, z: number): number {
  const n =
    noise2D(x / 1050, z / 1050, seedTemp) * 0.72 +
    noise2D(x / 460 + 13.4, z / 460 - 7.1, seedTemp + 31) * 0.28;
  // Khuếch đại biên độ chuẩn hóa để có rõ các đảo Tuyết cực lạnh và đảo Núi Lửa cực nóng
  return Math.max(0, Math.min(1, 0.5 + n * 1.48));
}

/**
 * Bản đồ Độ ẩm vô hạn [0..1] (0 = Khô hạn Sa mạc, 0.5 = Rừng rậm, 1 = Ẩm ướt Đầm lầy).
 */
export function moistureNoise(x: number, z: number): number {
  const n =
    noise2D(x / 980, z / 980, seedMoist) * 0.7 +
    noise2D(x / 420 - 11.2, z / 420 + 19.6, seedMoist + 53) * 0.3;
  return Math.max(0, Math.min(1, 0.5 + n * 1.48));
}

/**
 * Bán kính đường bờ Đảo Khởi Đầu (quanh tọa độ gốc 0, 0) — giữ nguyên 100% tương thích Save cũ.
 */
export function getStarterCoastRadius(x: number, z: number): number {
  const angle = Math.atan2(z, x);
  return (
    330 +
    Math.sin(angle * 2 + 0.5) * 18 +
    Math.cos(angle * 3 - 0.7) * 15 +
    Math.sin(angle * 5 + 1.1) * 9 +
    Math.cos(angle * 7 - 0.3) * 5
  );
}

function getStarterBiomeWeights(x: number, z: number, dist: number): BiomeWeights {
  const coastR = getStarterCoastRadius(x, z);
  const coastDist = coastR - dist;
  const normDist = dist / coastR;
  const islandMask = Math.max(0, 1 - Math.pow(Math.max(0, normDist), 2.7));

  const wx = x + Math.sin(z * 0.016) * 34 + Math.cos((x + z) * 0.011) * 18;
  const wz = z + Math.cos(x * 0.015) * 34 + Math.sin((x - z) * 0.012) * 18;

  const snowRaw = smoothstep(-55, -135, wz) * (1 - smoothstep(-165, -265, wx) * 0.45);
  const desertRaw =
    smoothstep(-65, -140, wx) *
    (1 - smoothstep(-115, -205, wz)) *
    (1 - smoothstep(185, 270, wz) * 0.5);

  const volDist = Math.hypot(wx + 210, wz + 20);
  const volcano = Math.exp(-(volDist * volDist) / 4800) * desertRaw;

  const swampRaw =
    smoothstep(55, 130, wx) *
    smoothstep(5, 80, wz) *
    (1 - smoothstep(215, 285, wz));

  const southBeach =
    smoothstep(155, 215, wz) *
    (1 - smoothstep(110, 195, Math.abs(wx + 10)));
  const rimBeach = smoothstep(32, 6, coastDist) * (1 - snowRaw * 0.75) * (1 - swampRaw * 0.7);
  const beachRaw = Math.min(1, Math.max(southBeach, rimBeach));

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

function getStarterTerrainHeight(x: number, z: number, w: BiomeWeights): number {
  if (w.coastDist <= -42) {
    return -13 + Math.sin(x * 0.03) * Math.cos(z * 0.03) * 1.4;
  }

  const shoreBlend = smoothstep(-32, 26, w.coastDist);

  const nLow =
    Math.sin(x * 0.021) * Math.cos(z * 0.023) +
    Math.sin((x + z) * 0.015) * 0.7;
  const nMid =
    Math.sin(x * 0.052 + 0.6) * Math.cos(z * 0.048 - 0.4) * 0.8 +
    Math.cos((x - z) * 0.038) * 0.6;
  const nFine = Math.sin(x * 0.12) * Math.cos(z * 0.11) * 0.45;

  const beachH = 1.65 + (nMid * 0.45 + 0.5) * 1.6 + nFine * 0.35;
  const swampH = 0.65 + nMid * 0.85 + nFine * 0.4;
  const jungleH = 6.2 + (nLow + 1.2) * 3.1 + nMid * 2.2 + nFine * 0.7;

  const snowPeak1 = Math.exp(-((x + 35) * (x + 35) + (z + 215) * (z + 215)) / 5200);
  const snowPeak2 = Math.exp(-((x - 95) * (x - 95) + (z + 185) * (z + 185)) / 4600);
  const snowRidge = Math.abs(Math.sin(x * 0.026 + z * 0.018));
  const snowH =
    11.0 +
    snowRidge * 11.5 +
    (snowPeak1 * 23 + snowPeak2 * 21) +
    nMid * 2.6 +
    nFine * 0.9;

  const duneWave = Math.sin(x * 0.042 + Math.sin(z * 0.025) * 1.4) * 2.8;
  const desertH = 6.0 + duneWave + nLow * 2.0 + w.volcano * 27.5 + nFine * 0.6;

  const landH =
    beachH * w.beach +
    swampH * w.swamp +
    jungleH * w.jungle +
    snowH * w.snow +
    desertH * w.desert;

  const spawnDistSq = x * x + (z - 250) * (z - 250);
  const spawnFlat = Math.exp(-spawnDistSq / 420);
  const shapedLandH = landH * (1 - spawnFlat * 0.45) + 2.1 * spawnFlat * 0.45;

  const oceanFloor = -11.5 + nLow * 1.5;
  return oceanFloor * (1 - shoreBlend) + shapedLandH * shoreBlend;
}

interface OuterSample {
  weights: BiomeWeights;
  ridge: number;
  continent: number;
}

/**
 * Sinh Quần đảo Vô hạn cho vùng r >= 420:
 * - Quy mô mỗi cụm quần đảo ~900–1400 đơn vị ngăn cách bởi biển sâu.
 * - Mỗi cụm đảo tự phân bổ Quần xã (Núi lửa giàu Kim loại, Tuyết, Rừng rậm, Đầm lầy, Bãi biển)
 *   theo bản đồ nhiệt độ + độ ẩm vô hạn.
 */
function sampleOuterArchipelago(x: number, z: number, dist: number): OuterSample {
  // Kênh biển tự nhiên ngăn cách Đảo Khởi Đầu (r < 420) với quần đảo vòng ngoài (r >= 440)
  const outerPresence = smoothstep(420, 560, dist);

  // Domain warp làm đường bờ quần đảo cong uốn lượn tự nhiên
  const warpX = x + noise2D(x / 460, z / 460, seedWarpX) * 105;
  const warpZ = z + noise2D(x / 460 + 23.7, z / 460 - 17.3, seedWarpZ) * 105;

  // Tầng quần đảo lớn (~1100 đơn vị mỗi cụm) + tầng đảo vừa (~420) + vịnh/eo biển nhỏ (~140)
  const macro = noise2D(warpX / 560, warpZ / 560, seedMacro);
  const medium = noise2D(warpX / 240, warpZ / 240, seedIsland);
  const cove = noise2D(warpX / 96, warpZ / 96, seedCove);

  // Tiềm năng nổi lên khỏi mặt biển: ~38–40% đất liền quần đảo đa kích cỡ, ~60% đại dương sâu ngăn cách rõ ràng
  const continent = macro * 0.6 + medium * 0.36 + cove * 0.14;
  const rawCoastDist = (continent - 0.115) * 400;
  const coastDist = rawCoastDist * outerPresence - 48 * (1 - outerPresence);
  const islandMask = Math.max(0, Math.min(1, coastDist / 95));

  // Bản đồ nhiệt độ & độ ẩm vô hạn quyết định tính chất từng cụm đảo
  const temp = temperatureNoise(warpX, warpZ);
  const moist = moistureNoise(warpX, warpZ);

  // Sống núi gồ ghề dùng cho đỉnh Núi lửa & đỉnh Núi Tuyết
  const ridgeRaw = 1 - Math.abs(noise2D(x / 175, z / 175, seedRidge));
  const ridge = ridgeRaw * ridgeRaw;

  const snowRaw = smoothstep(0.36, 0.2, temp);
  const desertRaw = smoothstep(0.6, 0.76, temp) * smoothstep(0.68, 0.36, moist);
  const swampRaw = smoothstep(0.58, 0.76, moist) * smoothstep(0.28, 0.44, temp) * (1 - desertRaw * 0.85);

  // Đảo Núi lửa: lõi núi đá đen cao giàu Kim loại nằm trong đảo Sa mạc/Nóng
  const volcano =
    desertRaw *
    smoothstep(0.26, 0.82, ridge) *
    smoothstep(10, 58, coastDist);

  // Vành đai bãi biển cát vàng ôm quanh các đảo nhiệt đới & ôn đới (đủ rộng để đổ bộ an toàn)
  const rimBeach = smoothstep(54, 8, coastDist) * (1 - snowRaw * 0.78) * (1 - swampRaw * 0.7);
  const smallAtollBeach =
    smoothstep(38, 10, Math.max(0, coastDist)) *
    (1 - snowRaw * 0.78) *
    (1 - swampRaw * 0.72) *
    0.85;
  const beachRaw = Math.min(1, Math.max(rimBeach, smallAtollBeach));

  const snow = snowRaw * (1 - beachRaw * 0.25);
  const desert = desertRaw * (1 - snow * 0.85) * (1 - beachRaw * 0.38);
  const swamp = swampRaw * (1 - snow) * (1 - desert);
  const beach = beachRaw * (1 - swamp * 0.45);
  const jungle = Math.max(0, 1 - (snow + desert + swamp + beach));

  const sum = snow + desert + swamp + beach + jungle;
  const weights: BiomeWeights =
    sum > 0.0001
      ? {
          snow: snow / sum,
          desert: desert / sum,
          swamp: swamp / sum,
          beach: beach / sum,
          jungle: jungle / sum,
          volcano,
          islandMask,
          coastDist,
        }
      : {
          snow: 0,
          desert: 0,
          swamp: 0,
          beach: 0,
          jungle: 1,
          volcano: 0,
          islandMask,
          coastDist,
        };

  return { weights, ridge, continent };
}

function getOuterTerrainHeight(x: number, z: number, sample: OuterSample): number {
  const w = sample.weights;
  if (w.coastDist <= -42) {
    const trench = noise2D(x / 120, z / 120, seedDetail) * 4.5;
    return -14.5 + trench + Math.sin(x * 0.03) * Math.cos(z * 0.03) * 1.1;
  }

  const shoreBlend = smoothstep(-32, 28, w.coastDist);
  const inlandBoost = smoothstep(8, 88, w.coastDist);

  const nLow = noise2D(x / 68, z / 68, seedDetail);
  const nMid = noise2D(x / 28, z / 28, seedDetail + 19);
  const nFine = Math.sin(x * 0.11 + seedDetail * 0.001) * Math.cos(z * 0.11) * 0.45;

  const beachH = 1.55 + (nMid * 0.5 + 0.5) * 1.65 + nFine * 0.35;
  const swampH = 0.55 + nMid * 0.9 + nFine * 0.35;
  const jungleH = 5.5 + inlandBoost * 9.5 + (nLow + 0.6) * 4.2 + nMid * 2.3 + nFine * 0.65;

  // Đảo Tuyết: sườn núi băng & đỉnh cao 28–42 đơn vị
  const snowH =
    10.5 +
    inlandBoost * 15.0 +
    sample.ridge * 20.5 +
    nMid * 2.8 +
    nFine * 0.85;

  // Đảo Sa mạc & Núi lửa: cồn cát uốn lượn + đỉnh núi lửa cao 34–44 đơn vị
  const duneWave = Math.sin(x * 0.038 + Math.sin(z * 0.024) * 1.5) * 2.6;
  const desertH =
    5.8 +
    duneWave +
    nLow * 2.4 +
    inlandBoost * 5.2 +
    w.volcano * 31.0 +
    nFine * 0.6;

  const landH =
    beachH * w.beach +
    swampH * w.swamp +
    jungleH * w.jungle +
    snowH * w.snow +
    desertH * w.desert;

  const oceanFloor = -13.0 + nLow * 2.4;
  return oceanFloor * (1 - shoreBlend) + landH * shoreBlend;
}

export function getWorldBiomeWeights(x: number, z: number): BiomeWeights {
  const dist = Math.hypot(x, z);
  if (dist < 420) {
    return getStarterBiomeWeights(x, z, dist);
  }
  return sampleOuterArchipelago(x, z, dist).weights;
}

/**
 * Độ cao địa hình vô hạn (0, 0 giữ nguyên Đảo Khởi Đầu trong r < 420; r >= 420 mở rộng vô hạn nhiều quần đảo).
 */
export function getWorldTerrainHeight(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  if (dist < 420) {
    const w = getStarterBiomeWeights(x, z, dist);
    return getStarterTerrainHeight(x, z, w);
  }
  const outer = sampleOuterArchipelago(x, z, dist);
  const outerH = getOuterTerrainHeight(x, z, outer);

  // Chuyển mượt phần đáy đại dương giữa vùng 420..445 để tuyệt đối không có gờ bậc dưới đáy biển
  if (dist < 445) {
    const blend = smoothstep(420, 445, dist);
    const starterFloor = -13 + Math.sin(x * 0.03) * Math.cos(z * 0.03) * 1.4;
    return starterFloor * (1 - blend) + outerH * blend;
  }
  return outerH;
}

export function getWorldBiomeAt(x: number, z: number): BiomeId {
  const dist = Math.hypot(x, z);
  let h: number;
  let w: BiomeWeights;

  if (dist < 420) {
    w = getStarterBiomeWeights(x, z, dist);
    h = getStarterTerrainHeight(x, z, w);
  } else {
    const outer = sampleOuterArchipelago(x, z, dist);
    w = outer.weights;
    h = getOuterTerrainHeight(x, z, outer);
  }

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
 * Pha trộn màu RGB [0..1] đa tầng cho Vertex Colors của từng chunk địa hình & Bản đồ Thế giới Vô hạn:
 * - Cát ướt sẫm sát mép nước -> Cát vàng sáng -> Cỏ xanh rậm -> Đất nâu & Đá xám lộ thiên ở sườn dốc (slope > 0.45).
 */
export function getWorldTerrainColorRGB(
  x: number,
  z: number,
  y: number,
  slope = 0
): [number, number, number] {
  const w = getWorldBiomeWeights(x, z);

  // Đáy biển sâu -> cát ngầm sáng dần gần mặt nước (nhìn xuyên qua nước ngọc bích ven bờ!)
  if (y < -0.35 && w.swamp < 0.45) {
    const t = smoothstep(-10.5, -0.35, y);
    const shallowSand = smoothstep(-3.2, -0.35, y);
    const r0 = 0.14 + t * 0.34 + shallowSand * 0.24;
    const g0 = 0.24 + t * 0.3 + shallowSand * 0.18;
    const b0 = 0.32 + t * 0.14 + shallowSand * 0.04;
    return [Math.min(1, r0), Math.min(1, g0), Math.min(1, b0)];
  }

  // Biến thiên hữu cơ 2 tần số tạo đốm cỏ/đất tự nhiên trên sườn đồi
  const micro =
    Math.sin(x * 0.14) * Math.cos(z * 0.14) * 0.028 +
    Math.sin((x + z) * 0.045) * Math.cos((x - z) * 0.052) * 0.024;

  const beachGrass = smoothstep(2.15, 4.35, y);
  const beachR = 0.92 * (1 - beachGrass) + 0.38 * beachGrass + micro;
  const beachG = 0.8 * (1 - beachGrass) + 0.66 * beachGrass + micro;
  const beachB = 0.51 * (1 - beachGrass) + 0.25 * beachGrass;

  const jungleHigh = smoothstep(8, 20, y);
  const jungleR = 0.2 + jungleHigh * 0.14 + micro;
  const jungleG = 0.53 - jungleHigh * 0.08 + micro;
  const jungleB = 0.21 + jungleHigh * 0.06;

  const snowRock = smoothstep(26, 36, y) * 0.25;
  const snowR = 0.91 - snowRock * 0.38 + micro * 0.4;
  const snowG = 0.95 - snowRock * 0.34 + micro * 0.4;
  const snowB = 0.99 - snowRock * 0.26;

  const volBlend = smoothstep(0.18, 0.72, w.volcano);
  const desertR = 0.87 - volBlend * 0.62 + micro;
  const desertG = 0.63 - volBlend * 0.44 + micro;
  const desertB = 0.31 - volBlend * 0.12;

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

  // Sườn dốc trung bình (0.28..0.52): lộ lớp đất nâu tự nhiên -> dốc cao (slope > 0.45): lộ đá vách núi sắc nét!
  if (slope > 0.26 && y > 0.85) {
    const dirtFactor = smoothstep(0.26, 0.52, slope) * (1 - smoothstep(0.5, 0.72, slope)) * 0.52;
    const dirtR = 0.44 + micro * 0.5;
    const dirtG = 0.34 + micro * 0.4;
    const dirtB = 0.23;
    r = r * (1 - dirtFactor) + dirtR * dirtFactor;
    g = g * (1 - dirtFactor) + dirtG * dirtFactor;
    b = b * (1 - dirtFactor) + dirtB * dirtFactor;

    const cliffFactor = smoothstep(0.45, 0.78, slope) * 0.86;
    if (cliffFactor > 0.001) {
      const cliffR =
        w.volcano > 0.35 ? 0.24 : w.snow > 0.45 ? 0.56 : w.desert > 0.45 ? 0.54 : 0.45;
      const cliffG =
        w.volcano > 0.35 ? 0.25 : w.snow > 0.45 ? 0.62 : w.desert > 0.45 ? 0.45 : 0.48;
      const cliffB =
        w.volcano > 0.35 ? 0.28 : w.snow > 0.45 ? 0.68 : w.desert > 0.45 ? 0.36 : 0.51;
      r = r * (1 - cliffFactor) + (cliffR + micro * 0.5) * cliffFactor;
      g = g * (1 - cliffFactor) + (cliffG + micro * 0.5) * cliffFactor;
      b = b * (1 - cliffFactor) + cliffB * cliffFactor;
    }
  }

  // Dải cát ướt sẫm màu ngay sát mép nước (-0.25..0.95) tạo chuyển tiếp tự nhiên với bọt sóng
  if (y < 1.05 && w.swamp < 0.45 && w.snow < 0.5) {
    const wetBand = smoothstep(1.05, 0.05, y) * 0.68;
    const dampSandR = 0.64;
    const dampSandG = 0.54;
    const dampSandB = 0.36;
    r = r * (1 - wetBand) + dampSandR * wetBand;
    g = g * (1 - wetBand) + dampSandG * wetBand;
    b = b * (1 - wetBand) + dampSandB * wetBand;
  }

  return [
    Math.max(0, Math.min(1, r)),
    Math.max(0, Math.min(1, g)),
    Math.max(0, Math.min(1, b)),
  ];
}

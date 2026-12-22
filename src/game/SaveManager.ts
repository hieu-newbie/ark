import { ITEMS } from '../data/items';
import {
  BowAmmoKey,
  CameraMode,
  DinoSpecies,
  DinoVariant,
  EquippedArmorState,
  FollowDistanceMode,
  FpsLimitOption,
  GameMultipliers,
  GameSettings,
  InventoryItem,
  PlayerStats,
  RespawnPoint,
  RifleAmmoKey,
  SaddleItemKey,
  TamedBehavior,
  TrapItemKey,
} from '../types/game';
import { SerializedBoat } from './BoatManager';
import { SerializedBuilding } from './BuildingManager';
import {
  clampSoundVolume,
  loadSoundMuted,
  loadSoundVolume,
} from './SoundManager';
import { DEFAULT_WORLD_SEED } from './WorldGenerator';

export const SAVE_STORAGE_KEY = 'ark_pocket_3d_save_v1';
export const CAMERA_SENSITIVITY_STORAGE_KEY = 'ark_pocket_3d_camera_sensitivity';
export const FPS_LIMIT_STORAGE_KEY = 'ark_pocket_3d_fps_limit';
export const SHOW_FPS_STORAGE_KEY = 'ark_pocket_3d_show_fps';
export const CURRENT_SAVE_VERSION = 1;
export const DEFAULT_CAMERA_SENSITIVITY = 1.0;
export const DEFAULT_FPS_LIMIT: FpsLimitOption = 60;

export function sanitizeFpsLimit(raw: unknown): FpsLimitOption {
  return raw === 30 ? 30 : 60;
}

export function loadFpsLimit(): FpsLimitOption {
  if (typeof window === 'undefined') return DEFAULT_FPS_LIMIT;
  try {
    const raw = window.localStorage.getItem(FPS_LIMIT_STORAGE_KEY);
    if (raw === '30') return 30;
    return DEFAULT_FPS_LIMIT;
  } catch {
    return DEFAULT_FPS_LIMIT;
  }
}

export function saveFpsLimit(value: FpsLimitOption): FpsLimitOption {
  const safe = sanitizeFpsLimit(value);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(FPS_LIMIT_STORAGE_KEY, String(safe));
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }
  return safe;
}

export function loadShowFps(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SHOW_FPS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveShowFps(value: boolean): boolean {
  const safe = Boolean(value);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SHOW_FPS_STORAGE_KEY, safe ? '1' : '0');
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }
  return safe;
}

export function clampCameraSensitivity(raw: unknown): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : DEFAULT_CAMERA_SENSITIVITY;
  return Math.max(0.3, Math.min(2.0, Number(n.toFixed(2))));
}

export function loadCameraSensitivity(): number {
  if (typeof window === 'undefined') return DEFAULT_CAMERA_SENSITIVITY;
  try {
    const raw = window.localStorage.getItem(CAMERA_SENSITIVITY_STORAGE_KEY);
    if (raw === null) return DEFAULT_CAMERA_SENSITIVITY;
    return clampCameraSensitivity(Number(raw));
  } catch {
    return DEFAULT_CAMERA_SENSITIVITY;
  }
}

export function saveCameraSensitivity(value: number): number {
  const clamped = clampCameraSensitivity(value);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CAMERA_SENSITIVITY_STORAGE_KEY, String(clamped));
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }
  return clamped;
}

export const DEFAULT_MULTIPLIERS: GameMultipliers = {
  harvestRate: 1,
  tamingSpeed: 1,
  xpMultiplier: 1,
  foodWaterDrain: 1,
};

export interface SerializedTamedDino {
  id: string;
  species: DinoSpecies;
  variant: DinoVariant;
  isAlpha?: boolean;
  tamingMultiplier?: number;
  name: string;
  displayName: string;
  level: number;
  baseTamedLevel?: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  maxWeight: number;
  hasSaddle: boolean;
  equippedSaddle?: SaddleItemKey | null;
  isUnclaimed?: boolean;
  ownerId?: string | null;
  ownerName?: string | null;
  tamedPreference: TamedBehavior;
  behavior?: TamedBehavior;
  followDistance?: FollowDistanceMode;
  isAutoForaging?: boolean;
  forageAnchor?: { x: number; z: number } | null;
  isShoulder: boolean;
  position: { x: number; y: number; z: number };
  yaw: number;
  inventory: InventoryItem[];
}

export interface SerializedWildTamingDino {
  id: string;
  species: DinoSpecies;
  variant: DinoVariant;
  isAlpha?: boolean;
  name: string;
  displayName: string;
  level: number;
  baseTamedLevel?: number;
  hp: number;
  maxHp: number;
  torpor: number;
  maxTorpor: number;
  tamingProgress: number;
  tamingMultiplier: number;
  passiveFeedCooldown: number;
  isUnconscious: boolean;
  position: { x: number; y: number; z: number };
  yaw: number;
}

export interface SerializedTrap {
  id: string;
  kind: TrapItemKey;
  position: { x: number; y: number; z: number };
  rotationY: number;
}

export interface ArkSaveData {
  version: 1;
  savedAt: number;
  worldSeed?: number;
  dayCount: number;
  timeOfDay: number;
  settings: GameSettings;
  player: {
    position: { x: number; y: number; z: number };
    yaw: number;
    pitch: number;
    cameraMode: CameraMode;
    stats: PlayerStats;
    level: number;
    xp: number;
    statPoints: number;
    engramPoints: number;
    unlockedEngrams: string[];
    items: InventoryItem[];
    equippedArmor: EquippedArmorState;
    hotbar: (string | null)[];
    activeHotbarIndex: number | null;
    preferredArrow: BowAmmoKey;
    preferredRifleAmmo: RifleAmmoKey;
    respawnPoint: RespawnPoint | null;
    discoveredSpecies: DinoSpecies[];
    tamedSpecies: DinoSpecies[];
    shoulderPetId: string | null;
    shoulderPetName: string | null;
    shoulderPetSpecies: DinoSpecies | null;
  };
  tamedDinos: SerializedTamedDino[];
  wildTamingDinos?: SerializedWildTamingDino[];
  buildings: SerializedBuilding[];
  traps: SerializedTrap[];
  boats?: SerializedBoat[];
}

export interface SaveSummary {
  dayCount: number;
  level: number;
  savedAt: number;
  tamedCount: number;
  buildingCount: number;
}

export function clampMultipliers(raw?: Partial<GameMultipliers>): GameMultipliers {
  const clamp = (v: unknown, min: number, max: number, fallback: number) => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
    return Math.max(min, Math.min(max, Number(n.toFixed(1))));
  };
  return {
    harvestRate: clamp(raw?.harvestRate, 1, 10, DEFAULT_MULTIPLIERS.harvestRate),
    tamingSpeed: clamp(raw?.tamingSpeed, 1, 10, DEFAULT_MULTIPLIERS.tamingSpeed),
    xpMultiplier: clamp(raw?.xpMultiplier, 1, 10, DEFAULT_MULTIPLIERS.xpMultiplier),
    foodWaterDrain: clamp(raw?.foodWaterDrain, 0.2, 2.0, DEFAULT_MULTIPLIERS.foodWaterDrain),
  };
}

function sanitizeItems(raw: unknown): InventoryItem[] {
  if (!Array.isArray(raw)) return [];
  const valid: InventoryItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<InventoryItem>;
    if (typeof item.uid !== 'string' || typeof item.itemId !== 'string') continue;
    // Quy đổi an toàn bản lưu cũ: metal_ingot -> metal x2, loại bỏ black_pearl không còn tồn tại
    let resolvedItemId = item.itemId as string;
    let qty = typeof item.quantity === 'number' && item.quantity > 0 ? Math.floor(item.quantity) : 1;
    if (resolvedItemId === 'metal_ingot') {
      resolvedItemId = 'metal';
      qty *= 2;
    }
    if (!ITEMS[resolvedItemId as keyof typeof ITEMS]) continue;
    const def = ITEMS[resolvedItemId as keyof typeof ITEMS];
    const spoilMax = def.spoilTime ?? def.spoilSeconds;
    const spoilRemaining =
      spoilMax !== undefined
        ? typeof item.spoilRemaining === 'number' && Number.isFinite(item.spoilRemaining)
          ? Math.max(0.1, Math.min(spoilMax, item.spoilRemaining))
          : spoilMax
        : undefined;
    valid.push({
      uid: item.uid,
      itemId: resolvedItemId as keyof typeof ITEMS,
      quantity: qty,
      ...(typeof item.durability === 'number' ? { durability: item.durability } : {}),
      ...(typeof item.maxDurability === 'number' ? { maxDurability: item.maxDurability } : {}),
      ...(spoilRemaining !== undefined ? { spoilRemaining } : {}),
      ...(item.cryoData ? { cryoData: item.cryoData } : {}),
    });
  }
  return valid;
}

function sanitizeBoats(raw: unknown): SerializedBoat[] {
  if (!Array.isArray(raw)) return [];
  const valid: SerializedBoat[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const b = entry as Partial<SerializedBoat>;
    if (typeof b.id !== 'string' || !b.id) continue;
    if (b.kind !== 'wooden_raft' && b.kind !== 'motorboat') continue;
    const pos = b.position as { x?: unknown; y?: unknown; z?: unknown } | undefined;
    if (
      !pos ||
      typeof pos.x !== 'number' ||
      !Number.isFinite(pos.x) ||
      typeof pos.z !== 'number' ||
      !Number.isFinite(pos.z)
    ) {
      continue;
    }
    const defaultHp = b.kind === 'motorboat' ? 4000 : 1500;
    const maxHp =
      typeof b.maxHp === 'number' && Number.isFinite(b.maxHp) && b.maxHp > 0
        ? b.maxHp
        : defaultHp;
    const hp =
      typeof b.hp === 'number' && Number.isFinite(b.hp)
        ? Math.max(1, Math.min(maxHp, b.hp))
        : maxHp;
    valid.push({
      id: b.id,
      kind: b.kind,
      hp,
      maxHp,
      position: {
        x: pos.x,
        y: typeof pos.y === 'number' && Number.isFinite(pos.y) ? pos.y : 0,
        z: pos.z,
      },
      yaw: typeof b.yaw === 'number' && Number.isFinite(b.yaw) ? b.yaw : 0,
      headlightOn: Boolean(b.headlightOn),
      inventory: sanitizeItems(b.inventory),
      ownerId: typeof b.ownerId === 'string' ? b.ownerId : null,
    });
  }
  return valid;
}

export function validateSaveData(
  raw: unknown
): { ok: true; data: ArkSaveData } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Tệp không phải đối tượng JSON lưu game hợp lệ.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.version !== CURRENT_SAVE_VERSION) {
    return {
      ok: false,
      error: `Phiên bản tệp lưu không tương thích (yêu cầu version ${CURRENT_SAVE_VERSION}).`,
    };
  }
  if (!obj.player || typeof obj.player !== 'object') {
    return { ok: false, error: 'Thiếu dữ liệu nhân vật (`player`) trong tệp lưu.' };
  }

  const p = obj.player as Record<string, unknown>;
  const pos = p.position as { x?: unknown; y?: unknown; z?: unknown } | undefined;
  const stats = p.stats as Partial<PlayerStats> | undefined;
  if (
    !pos ||
    typeof pos.x !== 'number' ||
    typeof pos.y !== 'number' ||
    typeof pos.z !== 'number' ||
    !stats ||
    typeof stats.hp !== 'number' ||
    typeof stats.maxHp !== 'number'
  ) {
    return { ok: false, error: 'Dữ liệu tọa độ hoặc chỉ số sinh tồn của nhân vật bị hỏng.' };
  }

  const rawSettings = (obj.settings ?? {}) as Partial<GameSettings>;
  const quality =
    rawSettings.quality === 'low' || rawSettings.quality === 'medium' || rawSettings.quality === 'high'
      ? rawSettings.quality
      : 'medium';
  const controlMode =
    rawSettings.controlMode === 'pc' || rawSettings.controlMode === 'mobile'
      ? rawSettings.controlMode
      : 'auto';
  const fpsLimit: FpsLimitOption =
    rawSettings.fpsLimit === 30 || rawSettings.fpsLimit === 60
      ? rawSettings.fpsLimit
      : loadFpsLimit();
  const showFps =
    typeof rawSettings.showFps === 'boolean' ? rawSettings.showFps : loadShowFps();
  const soundVolume =
    typeof rawSettings.soundVolume === 'number'
      ? clampSoundVolume(rawSettings.soundVolume)
      : loadSoundVolume();
  const soundMuted =
    typeof rawSettings.soundMuted === 'boolean' ? rawSettings.soundMuted : loadSoundMuted();

  const items = sanitizeItems(p.items);
  const rawHotbar = Array.isArray(p.hotbar) ? p.hotbar : [];
  const hotbar: (string | null)[] = Array.from({ length: 6 }, (_, i) => {
    const uid = rawHotbar[i];
    return typeof uid === 'string' && items.some((it) => it.uid === uid) ? uid : null;
  });

  const rawArmor = (p.equippedArmor ?? {}) as Partial<EquippedArmorState>;
  const equippedArmor: EquippedArmorState = {
    chest: rawArmor.chest && ITEMS[rawArmor.chest.itemId] ? rawArmor.chest : null,
    legs: rawArmor.legs && ITEMS[rawArmor.legs.itemId] ? rawArmor.legs : null,
  };

  const data: ArkSaveData = {
    version: 1,
    savedAt: typeof obj.savedAt === 'number' ? obj.savedAt : Date.now(),
    worldSeed:
      typeof obj.worldSeed === 'number' && Number.isFinite(obj.worldSeed) && obj.worldSeed > 0
        ? Math.floor(obj.worldSeed)
        : DEFAULT_WORLD_SEED,
    dayCount: typeof obj.dayCount === 'number' && obj.dayCount >= 1 ? Math.floor(obj.dayCount) : 1,
    timeOfDay:
      typeof obj.timeOfDay === 'number' && Number.isFinite(obj.timeOfDay)
        ? ((obj.timeOfDay % 24) + 24) % 24
        : 8.5,
    settings: {
      quality,
      controlMode,
      cameraSensitivity:
        typeof rawSettings.cameraSensitivity === 'number'
          ? clampCameraSensitivity(rawSettings.cameraSensitivity)
          : loadCameraSensitivity(),
      fpsLimit,
      showFps,
      soundVolume,
      soundMuted,
      multipliers: clampMultipliers(rawSettings.multipliers),
    },
    player: {
      position: { x: pos.x, y: pos.y, z: pos.z },
      yaw: typeof p.yaw === 'number' && Number.isFinite(p.yaw) ? p.yaw : 0,
      pitch: typeof p.pitch === 'number' && Number.isFinite(p.pitch) ? p.pitch : -0.08,
      cameraMode: p.cameraMode === 'first' ? 'first' : 'third',
      stats: {
        hp: Math.max(1, stats.hp),
        maxHp: Math.max(100, stats.maxHp),
        stamina: typeof stats.stamina === 'number' ? stats.stamina : 100,
        maxStamina: typeof stats.maxStamina === 'number' ? stats.maxStamina : 100,
        food: typeof stats.food === 'number' ? stats.food : 100,
        maxFood: typeof stats.maxFood === 'number' ? stats.maxFood : 100,
        water: typeof stats.water === 'number' ? stats.water : 100,
        maxWater: typeof stats.maxWater === 'number' ? stats.maxWater : 100,
        maxWeight: typeof stats.maxWeight === 'number' ? stats.maxWeight : 200,
        meleeMultiplier:
          typeof stats.meleeMultiplier === 'number' && stats.meleeMultiplier > 0
            ? stats.meleeMultiplier
            : 1,
        speedMultiplier:
          typeof stats.speedMultiplier === 'number' && stats.speedMultiplier > 0
            ? Math.min(1.8, stats.speedMultiplier)
            : 1,
      },
      level: typeof p.level === 'number' ? Math.max(1, Math.min(100, Math.floor(p.level))) : 1,
      xp: typeof p.xp === 'number' && p.xp >= 0 ? Math.floor(p.xp) : 0,
      statPoints: typeof p.statPoints === 'number' && p.statPoints >= 0 ? Math.floor(p.statPoints) : 0,
      engramPoints:
        typeof p.engramPoints === 'number' && p.engramPoints >= 0 ? Math.floor(p.engramPoints) : 0,
      unlockedEngrams: Array.isArray(p.unlockedEngrams)
        ? p.unlockedEngrams.filter((e): e is string => typeof e === 'string')
        : [],
      items,
      equippedArmor,
      hotbar,
      activeHotbarIndex:
        p.activeHotbarIndex === null
          ? null
          : typeof p.activeHotbarIndex === 'number'
          ? Math.max(0, Math.min(5, Math.floor(p.activeHotbarIndex)))
          : 0,
      preferredArrow: p.preferredArrow === 'stone_arrow' ? 'stone_arrow' : 'tranq_arrow',
      preferredRifleAmmo:
        p.preferredRifleAmmo === 'rifle_ammo' || p.preferredRifleAmmo === 'shocking_tranq_dart'
          ? p.preferredRifleAmmo
          : 'tranq_dart',
      respawnPoint:
        p.respawnPoint && typeof p.respawnPoint === 'object'
          ? (p.respawnPoint as RespawnPoint)
          : null,
      discoveredSpecies: Array.isArray(p.discoveredSpecies)
        ? (p.discoveredSpecies as DinoSpecies[])
        : [],
      tamedSpecies: Array.isArray(p.tamedSpecies) ? (p.tamedSpecies as DinoSpecies[]) : [],
      shoulderPetId: typeof p.shoulderPetId === 'string' ? p.shoulderPetId : null,
      shoulderPetName: typeof p.shoulderPetName === 'string' ? p.shoulderPetName : null,
      shoulderPetSpecies:
        typeof p.shoulderPetSpecies === 'string' ? (p.shoulderPetSpecies as DinoSpecies) : null,
    },
    tamedDinos: Array.isArray(obj.tamedDinos) ? (obj.tamedDinos as SerializedTamedDino[]) : [],
    wildTamingDinos: Array.isArray(obj.wildTamingDinos)
      ? (obj.wildTamingDinos as SerializedWildTamingDino[])
      : [],
    buildings: Array.isArray(obj.buildings) ? (obj.buildings as SerializedBuilding[]) : [],
    traps: Array.isArray(obj.traps) ? (obj.traps as SerializedTrap[]) : [],
    boats: sanitizeBoats(obj.boats),
  };

  return { ok: true, data };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * Thu gọn dữ liệu lưu: chỉ giữ các thực thể động (player, túi đồ, worldSeed, thú đã thuần,
 * công trình/hòm đồ, bẫy, thuyền) — TUYỆT ĐỐI không lưu lưới địa hình hay cỏ/đá mặc định.
 * Làm tròn tọa độ 2 chữ số thập phân để giảm kích thước chuỗi JSON và tốc độ ghi localStorage.
 */
export function compactSaveData(data: ArkSaveData): ArkSaveData {
  return {
    version: 1,
    savedAt: data.savedAt,
    worldSeed: data.worldSeed ?? DEFAULT_WORLD_SEED,
    dayCount: data.dayCount,
    timeOfDay: round2(data.timeOfDay),
    settings: data.settings,
    player: {
      ...data.player,
      position: {
        x: round2(data.player.position.x),
        y: round2(data.player.position.y),
        z: round2(data.player.position.z),
      },
      yaw: round2(data.player.yaw),
      pitch: round2(data.player.pitch),
    },
    tamedDinos: data.tamedDinos.map((d) => ({
      ...d,
      hp: Math.round(d.hp),
      stamina: Math.round(d.stamina),
      position: {
        x: round2(d.position.x),
        y: round2(d.position.y),
        z: round2(d.position.z),
      },
      yaw: round2(d.yaw),
    })),
    wildTamingDinos: (data.wildTamingDinos ?? []).map((w) => ({
      ...w,
      hp: Math.round(w.hp),
      torpor: Math.round(w.torpor),
      position: {
        x: round2(w.position.x),
        y: round2(w.position.y),
        z: round2(w.position.z),
      },
      yaw: round2(w.yaw),
    })),
    buildings: data.buildings.map((b) => ({
      ...b,
      position: {
        x: round2(b.position.x),
        y: round2(b.position.y),
        z: round2(b.position.z),
      },
      rotationY: round2(b.rotationY),
    })),
    traps: data.traps.map((t) => ({
      ...t,
      position: {
        x: round2(t.position.x),
        y: round2(t.position.y),
        z: round2(t.position.z),
      },
      rotationY: round2(t.rotationY),
    })),
    boats: (data.boats ?? []).map((bt) => ({
      ...bt,
      hp: Math.round(bt.hp),
      position: {
        x: round2(bt.position.x),
        y: round2(bt.position.y),
        z: round2(bt.position.z),
      },
      yaw: round2(bt.yaw),
    })),
  };
}

export function saveToLocalStorage(data: ArkSaveData): boolean {
  try {
    const compact = compactSaveData(data);
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(compact));
    return true;
  } catch {
    return false;
  }
}

type IdleCallbackWindow = Window & {
  requestIdleCallback?: (
    cb: (deadline: { didTimeout: boolean; timeRemaining: () => number }) => void,
    options?: { timeout?: number }
  ) => number;
  cancelIdleCallback?: (id: number) => void;
};

/**
 * Lưu tự động thông minh vào lúc rảnh (Idle Auto-Save):
 * - Dùng `requestIdleCallback` (có fallback `setTimeout`) để không bao giờ chặn luồng dựng hình 3D.
 * - Trả về hàm hủy nếu người chơi thoát game hoặc reset trước khi kịp chạy.
 */
export function scheduleIdleSave(
  buildData: () => ArkSaveData,
  onComplete?: (ok: boolean, savedAt: number) => void,
  timeoutMs = 2500
): () => void {
  let cancelled = false;
  const run = () => {
    if (cancelled) return;
    const data = buildData();
    const ok = saveToLocalStorage(data);
    if (!cancelled && onComplete) {
      onComplete(ok, data.savedAt);
    }
  };

  if (typeof window === 'undefined') {
    run();
    return () => {
      cancelled = true;
    };
  }

  const idleWin = window as IdleCallbackWindow;
  if (typeof idleWin.requestIdleCallback === 'function') {
    const idleId = idleWin.requestIdleCallback(() => run(), { timeout: timeoutMs });
    return () => {
      cancelled = true;
      idleWin.cancelIdleCallback?.(idleId);
    };
  }

  const timerId = window.setTimeout(run, 60);
  return () => {
    cancelled = true;
    window.clearTimeout(timerId);
  };
}

export function loadFromLocalStorage(): ArkSaveData | null {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    const checked = validateSaveData(parsed);
    return checked.ok ? checked.data : null;
  } catch {
    return null;
  }
}

export function clearLocalStorageSave(): void {
  try {
    window.localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Bỏ qua khi trình duyệt chặn bộ nhớ cục bộ
  }
}

export function getSaveSummary(): SaveSummary | null {
  const data = loadFromLocalStorage();
  if (!data) return null;
  return {
    dayCount: data.dayCount,
    level: data.player.level,
    savedAt: data.savedAt,
    tamedCount: data.tamedDinos.length,
    buildingCount: data.buildings.length,
  };
}

export function exportSaveToJsonFile(data: ArkSaveData): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `ark-pocket-save-ngay-${data.dayCount}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseSaveJsonString(
  text: string
): { ok: true; data: ArkSaveData } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(text) as unknown;
    return validateSaveData(parsed);
  } catch {
    return {
      ok: false,
      error: 'Không thể đọc tệp JSON (định dạng cú pháp bị lỗi hoặc không phải tệp Save).',
    };
  }
}

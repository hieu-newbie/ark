import { create } from 'zustand';
import { DINO_SPECIES } from '../data/dinos';
import {
  computeItemsWeight,
  isArmorItem,
  isEquippableOnHotbar,
  ITEMS,
} from '../data/items';
import {
  DEFAULT_UNLOCKED_ENGRAMS,
  getEngramById,
  getEngramNamesAtLevel,
  getRecipeById,
} from '../data/recipes';
import {
  ActiveBossHudState,
  ActiveDungeonHudState,
  ArmorSlot,
  BedMarker,
  BiomeId,
  BoatHint,
  BoatMarker,
  BoatSnapshot,
  BowAmmoKey,
  BuildingHint,
  CameraMode,
  ChatMessage,
  CryopodDinoData,
  DinoSnapshot,
  DinoSpecies,
  DungeonHint,
  DungeonModalSnapshot,
  DungeonPortalMarker,
  EquippedArmorState,
  GameMultipliers,
  GameScreen,
  GameSettings,
  InventoryItem,
  ItemId,
  LobbyMember,
  MultiplayerRole,
  MultiplayerStatus,
  ObeliskHint,
  ObeliskMarker,
  ObeliskModalSnapshot,
  PickupToast,
  PlayerStats,
  PoopHint,
  RecipeDefinition,
  RemotePlayerMarker,
  RespawnMode,
  RespawnPoint,
  RifleAmmoKey,
  StatUpgradeKey,
  StationSnapshot,
  SupplyDropHint,
  SupplyDropMarker,
  SupplyDropSnapshot,
  TamedDinoMarker,
  TamedDinoSummary,
  TargetHint,
  TekRifleMode,
  TemperatureStatus,
  TrapHint,
  WildSovereignMarker,
} from '../types/game';
import {
  clampSoundVolume,
  loadSoundMuted,
  loadSoundVolume,
  saveSoundMuted,
  saveSoundVolume,
  soundManager,
} from '../game/SoundManager';
import {
  ArkSaveData,
  clampCameraSensitivity,
  clampMultipliers,
  DEFAULT_MULTIPLIERS,
  loadCameraSensitivity,
  loadFpsLimit,
  loadShowFps,
  sanitizeFpsLimit,
  saveCameraSensitivity,
  saveFpsLimit,
  saveShowFps,
} from '../game/SaveManager';
import { getSavedPlayerName } from '../network/MultiplayerManager';
import { DEFAULT_WORLD_SEED } from '../game/WorldGenerator';

const INITIAL_STATS: PlayerStats = {
  hp: 100,
  maxHp: 100,
  stamina: 100,
  maxStamina: 100,
  food: 100,
  maxFood: 100,
  water: 100,
  maxWater: 100,
  maxWeight: 200,
  meleeMultiplier: 1.0,
  speedMultiplier: 1.0,
};

export const MAX_PLAYER_LEVEL = 100;
export const MAX_LEVEL = MAX_PLAYER_LEVEL;
export const MAX_TAMED_DINOS = 50;
export const MAX_INVENTORY_SLOTS = 80;
export const HOTBAR_SIZE = 6;

export function getItemSpoilTime(itemId: ItemId): number | undefined {
  const def = ITEMS[itemId];
  return def.spoilTime ?? def.spoilSeconds;
}

export interface SpoilTickResult {
  items: InventoryItem[];
  changed: boolean;
  spoiledCount: number;
  firstSpoiledName: string;
  removedUids: Set<string>;
}

/**
 * Đếm ngược phân hủy từng miếng một (per-item stack decay) cho mọi túi đồ / kho chứa / thú.
 * - `spoilMultiplier = 1.0`: Túi đồ người chơi, Lửa trại, Cối giã (35s thịt sống, 70s thịt chín).
 * - `spoilMultiplier = 2.0`: Túi đồ khủng long, Rương chứa đồ, Khoang thuyền (70s thịt sống, 140s thịt chín).
 */
export function tickInventoryListSpoil(
  items: InventoryItem[],
  dtSeconds: number,
  spoilMultiplier = 1.0
): SpoilTickResult {
  let hasPerishable = false;
  for (let i = 0; i < items.length; i++) {
    if (getItemSpoilTime(items[i].itemId) !== undefined) {
      hasPerishable = true;
      break;
    }
  }
  if (!hasPerishable || dtSeconds <= 0) {
    return {
      items,
      changed: false,
      spoiledCount: 0,
      firstSpoiledName: '',
      removedUids: new Set(),
    };
  }

  const effectiveDt = dtSeconds / Math.max(0.1, spoilMultiplier);
  const nextItems: InventoryItem[] = [];
  const spoiledByTarget = new Map<ItemId, number>();
  let totalSpoiled = 0;
  let firstSpoiledName = '';
  const removedUids = new Set<string>();

  for (const it of items) {
    const spoilMax = getItemSpoilTime(it.itemId);
    if (spoilMax === undefined) {
      nextItems.push(it);
      continue;
    }

    const def = ITEMS[it.itemId];
    const targetItemId: ItemId = def.spoilsInto ?? 'spoiled_meat';
    let rem = Math.min(spoilMax, it.spoilRemaining ?? spoilMax) - effectiveDt;
    let qty = it.quantity;

    while (rem <= 0 && qty > 0) {
      qty -= 1;
      totalSpoiled += 1;
      if (!firstSpoiledName) firstSpoiledName = def.name;
      spoiledByTarget.set(targetItemId, (spoiledByTarget.get(targetItemId) ?? 0) + 1);
      rem += spoilMax;
    }

    if (qty > 0) {
      nextItems.push({
        ...it,
        quantity: qty,
        spoilRemaining: Number(Math.max(0.05, Math.min(spoilMax, rem)).toFixed(2)),
      });
    } else {
      removedUids.add(it.uid);
    }
  }

  for (const [targetId, gain] of spoiledByTarget.entries()) {
    if (gain <= 0) continue;
    const existing = nextItems.find((it) => it.itemId === targetId);
    if (existing) {
      const idx = nextItems.indexOf(existing);
      nextItems[idx] = {
        ...existing,
        quantity: existing.quantity + gain,
      };
    } else {
      nextItems.push({
        uid: nextItemUid(targetId),
        itemId: targetId,
        quantity: gain,
      });
    }
  }

  return {
    items: nextItems,
    changed: true,
    spoiledCount: totalSpoiled,
    firstSpoiledName,
    removedUids,
  };
}

export function getMaxCraftableCount(
  recipe: RecipeDefinition,
  inventoryList: InventoryItem[],
  playerWater?: number
): number {
  let maxBatches = Infinity;
  for (const ing of recipe.ingredients) {
    const mainOwned = countItemInList(inventoryList, ing.itemId);
    const mainCap = Math.floor(mainOwned / Math.max(1, ing.amount));
    const altCap =
      ing.altItemId && ing.altAmount && ing.altItemId !== ing.itemId
        ? Math.floor(countItemInList(inventoryList, ing.altItemId) / Math.max(1, ing.altAmount))
        : 0;
    maxBatches = Math.min(maxBatches, mainCap + altCap);
  }
  if (recipe.waterCost && recipe.waterCost > 0 && playerWater !== undefined) {
    maxBatches = Math.min(maxBatches, Math.floor(Math.max(0, playerWater) / recipe.waterCost));
  }
  return Number.isFinite(maxBatches) ? Math.max(0, maxBatches) : 0;
}

type DinoBatchUseHandler = (
  itemId: ItemId,
  requestedCount: number,
  targetDinoId: string
) => number;

type StationCraftBatchHandler = (
  recipeId: string,
  requestedCount: number,
  stationId: string
) => number;

let dinoBatchUseHandler: DinoBatchUseHandler | null = null;
let stationCraftBatchHandler: StationCraftBatchHandler | null = null;

export function registerDinoBatchUseHandler(handler: DinoBatchUseHandler | null): void {
  dinoBatchUseHandler = handler;
}

export function registerStationCraftBatchHandler(
  handler: StationCraftBatchHandler | null
): void {
  stationCraftBatchHandler = handler;
}

export function getXpForLevel(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  if (lv <= 50) {
    return Math.floor(40 * Math.pow(lv, 1.35));
  }
  return Math.floor(40 * Math.pow(lv, 1.85));
}

export function getNextLevelXp(level: number): number {
  return getXpForLevel(level);
}

export function getEngramPointsForLevel(level: number): number {
  if (level >= 50) return 8;
  if (level >= 25) return 7;
  return 6;
}

export function countItemInList(items: InventoryItem[], itemId: ItemId): number {
  let total = 0;
  for (const item of items) {
    if (item.itemId === itemId) total += item.quantity;
  }
  return total;
}

let toastSeq = 0;
let itemUidSeq = 0;

export function nextItemUid(itemId: ItemId): string {
  itemUidSeq += 1;
  return `${itemId}-${itemUidSeq}`;
}

function makeToast(
  text: string,
  variant: PickupToast['variant'] = 'default'
): PickupToast {
  toastSeq += 1;
  return {
    id: `toast-${toastSeq}`,
    text,
    variant,
    createdAt: performance.now(),
  };
}

function detectInitialQuality(): 'low' | 'medium' | 'high' {
  // Mặc định chế độ Cân bằng (Mát máy & Mượt 60 FPS) cho cả Laptop lẫn Điện thoại
  return 'medium';
}

function applyXpGain(
  level: number,
  xp: number,
  statPoints: number,
  engramPoints: number,
  amount: number
): {
  level: number;
  xp: number;
  nextLevelXp: number;
  statPoints: number;
  engramPoints: number;
  levelUpToasts: PickupToast[];
} {
  let curLevel = Math.min(MAX_PLAYER_LEVEL, level);
  let curXp = curLevel >= MAX_PLAYER_LEVEL ? 0 : xp + amount;
  let curStatPoints = statPoints;
  let curEngramPoints = engramPoints;
  let needed = getNextLevelXp(curLevel);
  const levelUpToasts: PickupToast[] = [];

  while (curLevel < MAX_PLAYER_LEVEL && curXp >= needed) {
    curXp -= needed;
    curLevel += 1;
    const epGain = getEngramPointsForLevel(curLevel);
    curStatPoints += 1;
    curEngramPoints += epGain;
    needed = getNextLevelXp(curLevel);

    const unlockedNames = getEngramNamesAtLevel(curLevel);
    const unlockSuffix =
      unlockedNames.length > 0 ? ` Mở khóa mới: ${unlockedNames.join(', ')}` : '';
    levelUpToasts.push(
      makeToast(
        `LÊN CẤP ${curLevel}!${unlockSuffix} (+1 Chỉ số & +${epGain} Engram)`,
        'levelup'
      )
    );
  }

  if (curLevel >= MAX_PLAYER_LEVEL) {
    curXp = needed;
  }

  if (levelUpToasts.length > 0) {
    soundManager.playLevelUp();
  }

  return {
    level: curLevel,
    xp: curXp,
    nextLevelXp: needed,
    statPoints: curStatPoints,
    engramPoints: curEngramPoints,
    levelUpToasts,
  };
}

export interface ArmorSummary {
  totalArmor: number;
  coldImmune: boolean;
  heatImmune: boolean;
  coldResist: number;
  heatResist: number;
  speedBonus: number;
  jumpBonus: number;
}

function computeArmorSummary(equipped: EquippedArmorState): ArmorSummary {
  const pieces = [equipped.chest, equipped.legs].filter(Boolean) as InventoryItem[];
  let totalArmor = 0;
  let coldImmune = false;
  let heatImmune = false;
  let coldResist = 0;
  let heatResist = 0;
  let speedBonus = 0;
  let jumpBonus = 0;

  for (const piece of pieces) {
    const def = ITEMS[piece.itemId];
    totalArmor += def.armor ?? 0;
    if (def.coldImmune) coldImmune = true;
    if (def.heatImmune) heatImmune = true;
    coldResist += def.coldResist ?? 0;
    heatResist += def.heatResist ?? 0;
    speedBonus += def.speedBonus ?? 0;
    jumpBonus += def.jumpBonus ?? 0;
  }

  return { totalArmor, coldImmune, heatImmune, coldResist, heatResist, speedBonus, jumpBonus };
}

interface GameStoreState {
  screen: GameScreen;
  settings: GameSettings;
  stats: PlayerStats;

  // Hệ thống Túi đồ, Trang bị Giáp & Hotbar 6 ô
  items: InventoryItem[];
  equippedArmor: EquippedArmorState;
  hotbar: (string | null)[];
  activeHotbarIndex: number | null;
  preferredArrow: BowAmmoKey;
  preferredRifleAmmo: RifleAmmoKey;
  tekRifleMode: TekRifleMode;
  isInventoryOpen: boolean;
  isSettingsOpen: boolean;
  isSpyglassZoomed: boolean;
  bowDrawProgress: number;
  respawnPoint: RespawnPoint | null;
  respawnMode: RespawnMode;

  // Hệ thống Khủng long, Thuần hóa, Thú vai, Bẫy, Công trình, Phân thú & Cưỡi
  targetDino: DinoSnapshot | null;
  interactableDino: DinoSnapshot | null;
  interactableTrap: TrapHint | null;
  interactableBuilding: BuildingHint | null;
  interactablePoop: PoopHint | null;
  interactableBoat: BoatHint | null;
  interactableSupplyDrop: SupplyDropHint | null;
  interactableObelisk: ObeliskHint | null;
  interactableDungeon: DungeonHint | null;
  dismantleProgress: number; // 0..1 khi nhấn giữ E thu hồi bẫy / công trình
  activeDinoModalId: string | null;
  activeDinoSnapshot: DinoSnapshot | null;
  activeStationId: string | null;
  activeStationSnapshot: StationSnapshot | null;
  activeBoatModalId: string | null;
  activeBoatSnapshot: BoatSnapshot | null;
  activeSupplyDropId: string | null;
  activeSupplyDropSnapshot: SupplyDropSnapshot | null;
  activeObeliskId: string | null;
  activeObeliskSnapshot: ObeliskModalSnapshot | null;
  activeDungeonModalId: string | null;
  activeDungeonSnapshot: DungeonModalSnapshot | null;
  activeBossHud: ActiveBossHudState | null;
  activeDungeonHud: ActiveDungeonHudState | null;
  sovereignAlertText: string | null;
  sovereignAlertExpiresAt: number;
  ridingDinoId: string | null;
  riddenDino: DinoSnapshot | null;
  mountedBoatId: string | null;
  mountedBoatSnapshot: BoatSnapshot | null;
  shoulderPetId: string | null;
  shoulderPetName: string | null;
  shoulderPetSpecies: DinoSpecies | null;

  // Bách khoa sinh vật (DinoDex)
  discoveredSpecies: DinoSpecies[];
  tamedSpecies: DinoSpecies[];

  // Hệ thống XP, Level (1..50) & Engram
  level: number;
  xp: number;
  nextLevelXp: number;
  statPoints: number;
  engramPoints: number;
  unlockedEngrams: string[];

  // Môi trường, Quần xã, Nhiệt độ & Bản đồ
  currentBiome: BiomeId;
  temperatureC: number;
  tempStatus: TemperatureStatus;
  isWarmByTorch: boolean;
  playerPos: { x: number; z: number; yaw: number };
  tamedDinoMarkers: TamedDinoMarker[];
  tamedDinoSummaries: TamedDinoSummary[];
  bedMarkers: BedMarker[];
  boatMarkers: BoatMarker[];
  supplyDropMarkers: SupplyDropMarker[];
  obeliskMarkers: ObeliskMarker[];
  dungeonPortalMarkers: DungeonPortalMarker[];
  wildSovereignMarkers: WildSovereignMarker[];
  isWorldMapOpen: boolean;
  isTamedDinosOpen: boolean;
  lastSavedAt: number | null;
  autoSaveRequestNonce: number;

  // Multiplayer Co-op (PeerJS P2P) & Chat
  mpRole: MultiplayerRole;
  mpStatus: MultiplayerStatus;
  mpRoomCode: string | null;
  mpError: string | null;
  mpHostDisconnected: boolean;
  mpMembers: LobbyMember[];
  mpPlayerName: string;
  isFreshCoopSession: boolean;
  remotePlayerMarkers: RemotePlayerMarker[];
  isLobbyOpen: boolean;
  isChatOpen: boolean;
  chatMessages: ChatMessage[];

  // Trạng thái thế giới & điều khiển
  worldSeed: number;
  cameraMode: CameraMode;
  timeOfDay: number;
  dayCount: number;
  isNearWater: boolean;
  isPointerLocked: boolean;
  isSprinting: boolean;
  isDead: boolean;
  respawnNonce: number;
  currentFps: number;
  currentFrameMs: number;
  targetHint: TargetHint | null;
  toolWarnShakeNonce: number;
  toasts: PickupToast[];

  // Điều hướng, cài đặt & Multiplier
  startGame: () => void;
  returnToMenu: () => void;
  setCurrentFps: (fps: number, frameMs?: number) => void;
  updateSettings: (partial: Partial<GameSettings>) => void;
  updateMultipliers: (partial: Partial<GameMultipliers>) => void;
  resetMultipliers: () => void;
  setInventoryOpen: (open: boolean) => void;
  toggleInventory: () => void;
  setSettingsOpen: (open: boolean) => void;
  toggleSettings: () => void;
  setWorldMapOpen: (open: boolean) => void;
  toggleWorldMap: () => void;
  setTamedDinosOpen: (open: boolean) => void;
  toggleTamedDinos: () => void;
  setLobbyOpen: (open: boolean) => void;
  setChatOpen: (open: boolean) => void;
  setMultiplayerState: (
    partial: Partial<{
      mpRole: MultiplayerRole;
      mpStatus: MultiplayerStatus;
      mpRoomCode: string | null;
      mpError: string | null;
      mpHostDisconnected: boolean;
      mpMembers: LobbyMember[];
      mpPlayerName: string;
      remotePlayerMarkers: RemotePlayerMarker[];
    }>
  ) => void;
  setWorldSeed: (seed: number) => void;
  setFreshCoopSession: (fresh: boolean) => void;
  resetPlayerForFreshCoop: () => void;
  setRemotePlayerMarkers: (markers: RemotePlayerMarker[]) => void;
  pushChatMessage: (msg: ChatMessage) => void;
  clearChatMessages: () => void;
  setSpyglassZoomed: (zoomed: boolean) => void;
  toggleSpyglassZoom: () => void;
  setRespawnPoint: (point: RespawnPoint | null) => void;
  setBedMarkers: (markers: BedMarker[]) => void;
  setBoatMarkers: (markers: BoatMarker[]) => void;
  setSupplyDropMarkers: (markers: SupplyDropMarker[]) => void;
  setObeliskMarkers: (markers: ObeliskMarker[]) => void;
  setDungeonPortalMarkers: (markers: DungeonPortalMarker[]) => void;
  setWildSovereignMarkers: (markers: WildSovereignMarker[]) => void;
  setLastSavedAt: (ts: number | null) => void;
  requestAutoSave: () => void;
  hydrateFromSave: (save: ArkSaveData) => void;
  resetForNewGame: () => void;
  setEnvironment: (
    biome: BiomeId,
    temperatureC: number,
    tempStatus: TemperatureStatus,
    isWarmByTorch: boolean
  ) => void;
  setPlayerPos: (x: number, z: number, yaw: number) => void;
  setTamedDinoMarkers: (markers: TamedDinoMarker[]) => void;
  setTamedDinoSummaries: (summaries: TamedDinoSummary[]) => void;
  toggleCameraMode: () => void;
  setCameraMode: (mode: CameraMode) => void;
  setPointerLocked: (locked: boolean) => void;
  setSprinting: (sprinting: boolean) => void;
  setNearWater: (near: boolean) => void;
  setTargetHint: (hint: TargetHint | null) => void;
  triggerToolWarnShake: () => void;
  setTargetDino: (dino: DinoSnapshot | null) => void;
  setInteractableDino: (dino: DinoSnapshot | null) => void;
  setInteractableTrap: (trap: TrapHint | null) => void;
  setInteractableBuilding: (building: BuildingHint | null) => void;
  setInteractablePoop: (poop: PoopHint | null) => void;
  setInteractableBoat: (boat: BoatHint | null) => void;
  setInteractableSupplyDrop: (drop: SupplyDropHint | null) => void;
  setInteractableObelisk: (obelisk: ObeliskHint | null) => void;
  setInteractableDungeon: (dungeon: DungeonHint | null) => void;
  setDismantleProgress: (progress: number) => void;
  openDinoModal: (dinoId: string, snapshot?: DinoSnapshot | null) => void;
  closeDinoModal: () => void;
  setActiveDinoSnapshot: (snapshot: DinoSnapshot | null) => void;
  openStationModal: (stationId: string, snapshot?: StationSnapshot | null) => void;
  closeStationModal: () => void;
  setActiveStationSnapshot: (snapshot: StationSnapshot | null) => void;
  openBoatModal: (boatId: string, snapshot?: BoatSnapshot | null) => void;
  closeBoatModal: () => void;
  setActiveBoatSnapshot: (snapshot: BoatSnapshot | null) => void;
  openSupplyDropModal: (dropId: string, snapshot?: SupplyDropSnapshot | null) => void;
  closeSupplyDropModal: () => void;
  setActiveSupplyDropSnapshot: (snapshot: SupplyDropSnapshot | null) => void;
  openObeliskModal: (obeliskId: string, snapshot?: ObeliskModalSnapshot | null) => void;
  closeObeliskModal: () => void;
  setActiveObeliskSnapshot: (snapshot: ObeliskModalSnapshot | null) => void;
  openDungeonModal: (dungeonId: string, snapshot?: DungeonModalSnapshot | null) => void;
  closeDungeonModal: () => void;
  setActiveDungeonSnapshot: (snapshot: DungeonModalSnapshot | null) => void;
  setActiveBossHud: (hud: ActiveBossHudState | null) => void;
  setActiveDungeonHud: (hud: ActiveDungeonHudState | null) => void;
  triggerSovereignAlert: (text: string, durationMs?: number) => void;
  clearSovereignAlert: () => void;
  grantSovereignVictoryRewards: (sourceLabel?: string) => void;
  setRidingDino: (dinoId: string | null, snapshot?: DinoSnapshot | null) => void;
  setRiddenDinoSnapshot: (snapshot: DinoSnapshot | null) => void;
  setMountedBoat: (boatId: string | null, snapshot?: BoatSnapshot | null) => void;
  setMountedBoatSnapshot: (snapshot: BoatSnapshot | null) => void;
  setShoulderPet: (
    dinoId: string | null,
    name?: string | null,
    species?: DinoSpecies | null
  ) => void;
  markSpeciesDiscovered: (species: DinoSpecies) => void;
  markSpeciesTamed: (species: DinoSpecies) => void;
  togglePreferredArrow: () => void;
  setPreferredArrow: (ammo: BowAmmoKey) => void;
  togglePreferredRifleAmmo: () => void;
  setPreferredRifleAmmo: (ammo: RifleAmmoKey) => void;
  toggleTekRifleMode: () => void;
  setTekRifleMode: (mode: TekRifleMode) => void;
  toggleActiveWeaponAmmo: () => void;
  setBowDrawProgress: (progress: number) => void;
  tickSpoilTimers: (dt: number) => void;
  setTime: (timeOfDay: number, dayCount: number) => void;
  updateStats: (updater: (prev: PlayerStats) => PlayerStats) => void;

  // Trọng lượng & Giáp
  getPlayerWeight: () => number;
  getArmorSummary: () => ArmorSummary;
  equipArmorByUid: (uid: string) => boolean;
  unequipArmorSlot: (slot: ArmorSlot) => void;

  // Tài nguyên, túi đồ, Cryopod & Hotbar
  addResources: (gains: Partial<Record<ItemId, number>>, xpGain?: number) => void;
  addInventoryItemSilent: (item: InventoryItem) => void;
  addCryopodFilledItem: (cryoData: CryopodDinoData) => void;
  removeItemByUid: (uid: string) => void;
  extractItemFromPlayer: (uid: string, amount?: number) => InventoryItem | null;
  selectHotbarSlot: (index: number | null) => void;
  assignToHotbar: (uid: string, slotIndex: number) => void;
  clearHotbarSlot: (slotIndex: number) => void;
  useItemByUid: (uid: string) => boolean;
  useItemBatchByUid: (uid: string, requestedCount: number) => number;
  useItemBatch: (itemId: ItemId, requestedCount: number, targetDinoId?: string) => number;
  dropItemByUid: (uid: string, amount?: number) => void;
  consumeItemById: (itemId: ItemId, amount: number) => boolean;
  damageEquippedTool: (amount: number) => void;
  getEquippedItem: () => InventoryItem | null;

  // XP, Chỉ số, Engram & Chế tạo
  gainXp: (amount: number) => void;
  spendStatPoint: (stat: StatUpgradeKey) => boolean;
  unlockEngram: (engramId: string) => boolean;
  craftRecipe: (recipeId: string) => boolean;
  craftItemBatch: (recipeId: string, requestedCount: number, stationId?: string) => number;
  completeStationCraftBatch: (
    recipe: RecipeDefinition,
    craftCount: number,
    playerConsumptions: Array<{ itemId: ItemId; amount: number }>,
    stationName?: string
  ) => boolean;

  // Sinh tồn cơ bản
  pushNotice: (text: string, variant?: PickupToast['variant']) => void;
  eatBerry: () => boolean;
  drinkWater: () => boolean;
  pruneToasts: (now: number) => void;
  respawn: (mode?: RespawnMode) => void;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  screen: 'menu',
  settings: {
    quality: detectInitialQuality(),
    controlMode: 'auto',
    cameraSensitivity: loadCameraSensitivity(),
    fpsLimit: loadFpsLimit(),
    showFps: loadShowFps(),
    soundVolume: loadSoundVolume(),
    soundMuted: loadSoundMuted(),
    multipliers: { ...DEFAULT_MULTIPLIERS },
  },
  stats: { ...INITIAL_STATS },

  items: [],
  equippedArmor: { chest: null, legs: null },
  hotbar: Array(HOTBAR_SIZE).fill(null),
  activeHotbarIndex: 0,
  preferredArrow: 'tranq_arrow',
  preferredRifleAmmo: 'tranq_dart',
  tekRifleMode: 'plasma',
  isInventoryOpen: false,
  isSettingsOpen: false,
  isSpyglassZoomed: false,
  bowDrawProgress: 0,
  respawnPoint: null,
  respawnMode: 'bed',

  targetDino: null,
  interactableDino: null,
  interactableTrap: null,
  interactableBuilding: null,
  interactablePoop: null,
  interactableBoat: null,
  interactableSupplyDrop: null,
  interactableObelisk: null,
  interactableDungeon: null,
  dismantleProgress: 0,
  activeDinoModalId: null,
  activeDinoSnapshot: null,
  activeStationId: null,
  activeStationSnapshot: null,
  activeBoatModalId: null,
  activeBoatSnapshot: null,
  activeSupplyDropId: null,
  activeSupplyDropSnapshot: null,
  activeObeliskId: null,
  activeObeliskSnapshot: null,
  activeDungeonModalId: null,
  activeDungeonSnapshot: null,
  activeBossHud: null,
  activeDungeonHud: null,
  sovereignAlertText: null,
  sovereignAlertExpiresAt: 0,
  ridingDinoId: null,
  riddenDino: null,
  mountedBoatId: null,
  mountedBoatSnapshot: null,
  shoulderPetId: null,
  shoulderPetName: null,
  shoulderPetSpecies: null,

  discoveredSpecies: [],
  tamedSpecies: [],

  level: 1,
  xp: 0,
  nextLevelXp: getNextLevelXp(1),
  statPoints: 0,
  engramPoints: 0,
  unlockedEngrams: [...DEFAULT_UNLOCKED_ENGRAMS],

  currentBiome: 'beach',
  temperatureC: 26,
  tempStatus: 'normal',
  isWarmByTorch: false,
  playerPos: { x: 0, z: 250, yaw: 0 },
  tamedDinoMarkers: [],
  tamedDinoSummaries: [],
  bedMarkers: [],
  boatMarkers: [],
  supplyDropMarkers: [],
  obeliskMarkers: [],
  dungeonPortalMarkers: [],
  wildSovereignMarkers: [],
  isWorldMapOpen: false,
  isTamedDinosOpen: false,
  lastSavedAt: null,
  autoSaveRequestNonce: 0,

  mpRole: 'solo',
  mpStatus: 'idle',
  mpRoomCode: null,
  mpError: null,
  mpHostDisconnected: false,
  mpMembers: [],
  mpPlayerName: getSavedPlayerName(),
  isFreshCoopSession: false,
  remotePlayerMarkers: [],
  isLobbyOpen: false,
  isChatOpen: false,
  chatMessages: [],

  worldSeed: DEFAULT_WORLD_SEED,
  cameraMode: 'third',
  timeOfDay: 8.5,
  dayCount: 1,
  isNearWater: false,
  isPointerLocked: false,
  isSprinting: false,
  isDead: false,
  respawnNonce: 0,
  currentFps: 60,
  currentFrameMs: 16,
  targetHint: null,
  toolWarnShakeNonce: 0,
  toasts: [],

  startGame: () =>
    set({
      screen: 'playing',
      isDead: false,
      isInventoryOpen: false,
      isSettingsOpen: false,
      isWorldMapOpen: false,
      isLobbyOpen: false,
      isChatOpen: false,
      isSpyglassZoomed: false,
      activeDinoModalId: null,
      activeDinoSnapshot: null,
      activeStationId: null,
      activeStationSnapshot: null,
      activeBoatModalId: null,
      activeBoatSnapshot: null,
      activeSupplyDropId: null,
      activeSupplyDropSnapshot: null,
      activeObeliskId: null,
      activeObeliskSnapshot: null,
      activeDungeonModalId: null,
      activeDungeonSnapshot: null,
    }),

  returnToMenu: () =>
    set({
      screen: 'menu',
      isPointerLocked: false,
      isInventoryOpen: false,
      isSettingsOpen: false,
      isWorldMapOpen: false,
      isLobbyOpen: false,
      isChatOpen: false,
      isSpyglassZoomed: false,
      activeDinoModalId: null,
      activeDinoSnapshot: null,
      activeStationId: null,
      activeStationSnapshot: null,
      activeBoatModalId: null,
      activeBoatSnapshot: null,
      activeSupplyDropId: null,
      activeSupplyDropSnapshot: null,
      activeObeliskId: null,
      activeObeliskSnapshot: null,
      activeDungeonModalId: null,
      activeDungeonSnapshot: null,
      activeBossHud: null,
      activeDungeonHud: null,
      sovereignAlertText: null,
      sovereignAlertExpiresAt: 0,
      mountedBoatId: null,
      mountedBoatSnapshot: null,
      targetHint: null,
      targetDino: null,
      interactableDino: null,
      interactableBuilding: null,
      interactableBoat: null,
      interactableSupplyDrop: null,
      interactableObelisk: null,
      interactableDungeon: null,
    }),

  setLobbyOpen: (open) =>
    set({
      isLobbyOpen: open,
      ...(open
        ? {
            isSettingsOpen: false,
            isInventoryOpen: false,
            isWorldMapOpen: false,
            isChatOpen: false,
            activeDinoModalId: null,
            activeDinoSnapshot: null,
            activeStationId: null,
            activeStationSnapshot: null,
            activeBoatModalId: null,
            activeBoatSnapshot: null,
            activeSupplyDropId: null,
            activeSupplyDropSnapshot: null,
            activeObeliskId: null,
            activeObeliskSnapshot: null,
          }
        : {}),
    }),

  setChatOpen: (open) => set({ isChatOpen: open }),

  setMultiplayerState: (partial) => set(partial),

  setWorldSeed: (seed) => set({ worldSeed: seed }),

  setFreshCoopSession: (fresh) => set({ isFreshCoopSession: Boolean(fresh) }),

  /** Đặt nhân vật về cấp 1 + hành trang khởi đầu cho phiên Co-op Chơi lại từ đầu (KHÔNG xóa file lưu Solo!) */
  resetPlayerForFreshCoop: () =>
    set((state) => ({
      stats: { ...INITIAL_STATS },
      items: [],
      equippedArmor: { chest: null, legs: null },
      hotbar: [null, null, null, null, null, null],
      activeHotbarIndex: null,
      preferredArrow: 'tranq_arrow',
      preferredRifleAmmo: 'tranq_dart',
      respawnPoint: null,
      respawnMode: 'beach',
      targetDino: null,
      interactableDino: null,
      interactableTrap: null,
      interactableBuilding: null,
      interactablePoop: null,
      interactableBoat: null,
      interactableSupplyDrop: null,
      interactableObelisk: null,
      dismantleProgress: 0,
      activeDinoModalId: null,
      activeDinoSnapshot: null,
      activeStationId: null,
      activeStationSnapshot: null,
      activeBoatModalId: null,
      activeBoatSnapshot: null,
      activeSupplyDropId: null,
      activeSupplyDropSnapshot: null,
      activeObeliskId: null,
      activeObeliskSnapshot: null,
      activeBossHud: null,
      ridingDinoId: null,
      riddenDino: null,
      mountedBoatId: null,
      mountedBoatSnapshot: null,
      shoulderPetId: null,
      shoulderPetName: null,
      shoulderPetSpecies: null,
      discoveredSpecies: [],
      tamedSpecies: [],
      level: 1,
      xp: 0,
      nextLevelXp: getNextLevelXp(1),
      statPoints: 0,
      engramPoints: 0,
      unlockedEngrams: [...DEFAULT_UNLOCKED_ENGRAMS],
      tamedDinoMarkers: [],
      tamedDinoSummaries: [],
      isDead: false,
      isFreshCoopSession: true,
      settings: state.settings,
    })),

  setRemotePlayerMarkers: (markers) => {
    const prev = get().remotePlayerMarkers;
    if (prev.length === 0 && markers.length === 0) return;
    set({ remotePlayerMarkers: markers });
  },

  pushChatMessage: (msg) =>
    set((state) => ({
      chatMessages: [...state.chatMessages, msg].slice(-40),
    })),

  clearChatMessages: () => set({ chatMessages: [] }),

  setCurrentFps: (fps, frameMs) => {
    const cur = get();
    const nextMs = frameMs !== undefined ? frameMs : cur.currentFrameMs;
    if (cur.currentFps !== fps || cur.currentFrameMs !== nextMs) {
      set({ currentFps: fps, currentFrameMs: nextMs });
    }
  },

  updateSettings: (partial) =>
    set((state) => {
      const nextSensitivity =
        typeof partial.cameraSensitivity === 'number'
          ? saveCameraSensitivity(partial.cameraSensitivity)
          : state.settings.cameraSensitivity;
      const nextFpsLimit =
        partial.fpsLimit !== undefined
          ? saveFpsLimit(partial.fpsLimit)
          : state.settings.fpsLimit;
      const nextShowFps =
        typeof partial.showFps === 'boolean'
          ? saveShowFps(partial.showFps)
          : state.settings.showFps;
      const nextSoundVolume =
        typeof partial.soundVolume === 'number'
          ? saveSoundVolume(partial.soundVolume)
          : state.settings.soundVolume;
      const nextSoundMuted =
        typeof partial.soundMuted === 'boolean'
          ? saveSoundMuted(partial.soundMuted)
          : state.settings.soundMuted;
      soundManager.syncSettings(nextSoundVolume, nextSoundMuted);
      return {
        settings: {
          ...state.settings,
          ...partial,
          cameraSensitivity: clampCameraSensitivity(nextSensitivity),
          fpsLimit: sanitizeFpsLimit(nextFpsLimit),
          showFps: nextShowFps,
          soundVolume: clampSoundVolume(nextSoundVolume),
          soundMuted: nextSoundMuted,
          multipliers: partial.multipliers
            ? clampMultipliers(partial.multipliers)
            : state.settings.multipliers,
        },
      };
    }),

  updateMultipliers: (partial) =>
    set((state) => ({
      settings: {
        ...state.settings,
        multipliers: clampMultipliers({
          ...state.settings.multipliers,
          ...partial,
        }),
      },
    })),

  resetMultipliers: () =>
    set((state) => ({
      settings: {
        ...state.settings,
        multipliers: { ...DEFAULT_MULTIPLIERS },
      },
    })),

  setInventoryOpen: (open) =>
    set((state) => {
      if (state.isDead && open) return state;
      if (open && !state.isInventoryOpen) {
        soundManager.playUiOpen();
      }
      return {
        isInventoryOpen: open,
        isSettingsOpen: open ? false : state.isSettingsOpen,
        isWorldMapOpen: open ? false : state.isWorldMapOpen,
        isTamedDinosOpen: open ? false : state.isTamedDinosOpen,
        isSpyglassZoomed: open ? false : state.isSpyglassZoomed,
        activeDinoModalId: open ? null : state.activeDinoModalId,
        activeDinoSnapshot: open ? null : state.activeDinoSnapshot,
        activeStationId: open ? null : state.activeStationId,
        activeStationSnapshot: open ? null : state.activeStationSnapshot,
        activeBoatModalId: open ? null : state.activeBoatModalId,
        activeBoatSnapshot: open ? null : state.activeBoatSnapshot,
        activeSupplyDropId: open ? null : state.activeSupplyDropId,
        activeSupplyDropSnapshot: open ? null : state.activeSupplyDropSnapshot,
        activeObeliskId: open ? null : state.activeObeliskId,
        activeObeliskSnapshot: open ? null : state.activeObeliskSnapshot,
      };
    }),

  toggleInventory: () =>
    set((state) => {
      if (state.screen !== 'playing' || state.isDead) return state;
      const next = !state.isInventoryOpen;
      if (next) {
        soundManager.playUiOpen();
      }
      return {
        isInventoryOpen: next,
        isSettingsOpen: next ? false : state.isSettingsOpen,
        isWorldMapOpen: next ? false : state.isWorldMapOpen,
        isTamedDinosOpen: next ? false : state.isTamedDinosOpen,
        isSpyglassZoomed: next ? false : state.isSpyglassZoomed,
        activeDinoModalId: next ? null : state.activeDinoModalId,
        activeDinoSnapshot: next ? null : state.activeDinoSnapshot,
        activeStationId: next ? null : state.activeStationId,
        activeStationSnapshot: next ? null : state.activeStationSnapshot,
        activeBoatModalId: next ? null : state.activeBoatModalId,
        activeBoatSnapshot: next ? null : state.activeBoatSnapshot,
        activeSupplyDropId: next ? null : state.activeSupplyDropId,
        activeSupplyDropSnapshot: next ? null : state.activeSupplyDropSnapshot,
        activeObeliskId: next ? null : state.activeObeliskId,
        activeObeliskSnapshot: next ? null : state.activeObeliskSnapshot,
      };
    }),

  setSettingsOpen: (open) =>
    set((state) => {
      if (state.isDead && open) return state;
      return {
        isSettingsOpen: open,
        isInventoryOpen: open ? false : state.isInventoryOpen,
        isWorldMapOpen: open ? false : state.isWorldMapOpen,
        isTamedDinosOpen: open ? false : state.isTamedDinosOpen,
        isSpyglassZoomed: open ? false : state.isSpyglassZoomed,
        activeDinoModalId: open ? null : state.activeDinoModalId,
        activeDinoSnapshot: open ? null : state.activeDinoSnapshot,
        activeStationId: open ? null : state.activeStationId,
        activeStationSnapshot: open ? null : state.activeStationSnapshot,
        activeBoatModalId: open ? null : state.activeBoatModalId,
        activeBoatSnapshot: open ? null : state.activeBoatSnapshot,
        activeSupplyDropId: open ? null : state.activeSupplyDropId,
        activeSupplyDropSnapshot: open ? null : state.activeSupplyDropSnapshot,
        activeObeliskId: open ? null : state.activeObeliskId,
        activeObeliskSnapshot: open ? null : state.activeObeliskSnapshot,
      };
    }),

  toggleSettings: () =>
    set((state) => {
      if (state.screen !== 'playing' || state.isDead) return state;
      const next = !state.isSettingsOpen;
      return {
        isSettingsOpen: next,
        isInventoryOpen: next ? false : state.isInventoryOpen,
        isWorldMapOpen: next ? false : state.isWorldMapOpen,
        isTamedDinosOpen: next ? false : state.isTamedDinosOpen,
        isSpyglassZoomed: next ? false : state.isSpyglassZoomed,
        activeDinoModalId: next ? null : state.activeDinoModalId,
        activeDinoSnapshot: next ? null : state.activeDinoSnapshot,
        activeStationId: next ? null : state.activeStationId,
        activeStationSnapshot: next ? null : state.activeStationSnapshot,
        activeBoatModalId: next ? null : state.activeBoatModalId,
        activeBoatSnapshot: next ? null : state.activeBoatSnapshot,
        activeSupplyDropId: next ? null : state.activeSupplyDropId,
        activeSupplyDropSnapshot: next ? null : state.activeSupplyDropSnapshot,
        activeObeliskId: next ? null : state.activeObeliskId,
        activeObeliskSnapshot: next ? null : state.activeObeliskSnapshot,
      };
    }),

  setWorldMapOpen: (open) =>
    set((state) => {
      if (state.isDead && open) return state;
      return {
        isWorldMapOpen: open,
        isInventoryOpen: open ? false : state.isInventoryOpen,
        isSettingsOpen: open ? false : state.isSettingsOpen,
        isTamedDinosOpen: open ? false : state.isTamedDinosOpen,
        isSpyglassZoomed: open ? false : state.isSpyglassZoomed,
        activeDinoModalId: open ? null : state.activeDinoModalId,
        activeDinoSnapshot: open ? null : state.activeDinoSnapshot,
        activeStationId: open ? null : state.activeStationId,
        activeStationSnapshot: open ? null : state.activeStationSnapshot,
        activeBoatModalId: open ? null : state.activeBoatModalId,
        activeBoatSnapshot: open ? null : state.activeBoatSnapshot,
        activeSupplyDropId: open ? null : state.activeSupplyDropId,
        activeSupplyDropSnapshot: open ? null : state.activeSupplyDropSnapshot,
        activeObeliskId: open ? null : state.activeObeliskId,
        activeObeliskSnapshot: open ? null : state.activeObeliskSnapshot,
      };
    }),

  toggleWorldMap: () =>
    set((state) => {
      if (state.screen !== 'playing' || state.isDead) return state;
      const next = !state.isWorldMapOpen;
      return {
        isWorldMapOpen: next,
        isInventoryOpen: next ? false : state.isInventoryOpen,
        isSettingsOpen: next ? false : state.isSettingsOpen,
        isTamedDinosOpen: next ? false : state.isTamedDinosOpen,
        isSpyglassZoomed: next ? false : state.isSpyglassZoomed,
        activeDinoModalId: next ? null : state.activeDinoModalId,
        activeDinoSnapshot: next ? null : state.activeDinoSnapshot,
        activeStationId: next ? null : state.activeStationId,
        activeStationSnapshot: next ? null : state.activeStationSnapshot,
        activeBoatModalId: next ? null : state.activeBoatModalId,
        activeBoatSnapshot: next ? null : state.activeBoatSnapshot,
        activeSupplyDropId: next ? null : state.activeSupplyDropId,
        activeSupplyDropSnapshot: next ? null : state.activeSupplyDropSnapshot,
        activeObeliskId: next ? null : state.activeObeliskId,
        activeObeliskSnapshot: next ? null : state.activeObeliskSnapshot,
      };
    }),

  setTamedDinosOpen: (open) =>
    set((state) => {
      if (state.isDead && open) return state;
      return {
        isTamedDinosOpen: open,
        isInventoryOpen: open ? false : state.isInventoryOpen,
        isSettingsOpen: open ? false : state.isSettingsOpen,
        isWorldMapOpen: open ? false : state.isWorldMapOpen,
        isSpyglassZoomed: open ? false : state.isSpyglassZoomed,
        activeDinoModalId: open ? null : state.activeDinoModalId,
        activeDinoSnapshot: open ? null : state.activeDinoSnapshot,
        activeStationId: open ? null : state.activeStationId,
        activeStationSnapshot: open ? null : state.activeStationSnapshot,
        activeBoatModalId: open ? null : state.activeBoatModalId,
        activeBoatSnapshot: open ? null : state.activeBoatSnapshot,
        activeSupplyDropId: open ? null : state.activeSupplyDropId,
        activeSupplyDropSnapshot: open ? null : state.activeSupplyDropSnapshot,
        activeObeliskId: open ? null : state.activeObeliskId,
        activeObeliskSnapshot: open ? null : state.activeObeliskSnapshot,
      };
    }),

  toggleTamedDinos: () =>
    set((state) => {
      if (state.screen !== 'playing' || state.isDead) return state;
      const next = !state.isTamedDinosOpen;
      return {
        isTamedDinosOpen: next,
        isInventoryOpen: next ? false : state.isInventoryOpen,
        isSettingsOpen: next ? false : state.isSettingsOpen,
        isWorldMapOpen: next ? false : state.isWorldMapOpen,
        isSpyglassZoomed: next ? false : state.isSpyglassZoomed,
        activeDinoModalId: next ? null : state.activeDinoModalId,
        activeDinoSnapshot: next ? null : state.activeDinoSnapshot,
        activeStationId: next ? null : state.activeStationId,
        activeStationSnapshot: next ? null : state.activeStationSnapshot,
        activeBoatModalId: next ? null : state.activeBoatModalId,
        activeBoatSnapshot: next ? null : state.activeBoatSnapshot,
        activeSupplyDropId: next ? null : state.activeSupplyDropId,
        activeSupplyDropSnapshot: next ? null : state.activeSupplyDropSnapshot,
        activeObeliskId: next ? null : state.activeObeliskId,
        activeObeliskSnapshot: next ? null : state.activeObeliskSnapshot,
      };
    }),

  setSpyglassZoomed: (zoomed) => {
    if (get().isSpyglassZoomed !== zoomed) {
      set({ isSpyglassZoomed: zoomed });
    }
  },

  toggleSpyglassZoom: () =>
    set((state) => {
      const equipped = state.getEquippedItem();
      if (!equipped || equipped.itemId !== 'spyglass') {
        return { isSpyglassZoomed: false };
      }
      return { isSpyglassZoomed: !state.isSpyglassZoomed };
    }),

  setRespawnPoint: (point) => set({ respawnPoint: point }),

  setBedMarkers: (markers) => set({ bedMarkers: markers }),

  setBoatMarkers: (markers) => {
    const prev = get().boatMarkers;
    if (
      prev.length === markers.length &&
      prev.every(
        (p, i) =>
          p.id === markers[i].id &&
          Math.abs(p.x - markers[i].x) < 0.2 &&
          Math.abs(p.z - markers[i].z) < 0.2 &&
          p.isMounted === markers[i].isMounted
      )
    ) {
      return;
    }
    set({ boatMarkers: markers });
  },

  setSupplyDropMarkers: (markers) => {
    const prev = get().supplyDropMarkers;
    if (
      prev.length === markers.length &&
      prev.every(
        (p, i) =>
          p.id === markers[i].id &&
          p.tier === markers[i].tier &&
          Math.abs(p.x - markers[i].x) < 0.2 &&
          Math.abs(p.z - markers[i].z) < 0.2
      )
    ) {
      return;
    }
    set({ supplyDropMarkers: markers });
  },

  setObeliskMarkers: (markers) => {
    const prev = get().obeliskMarkers;
    if (
      prev.length === markers.length &&
      prev.every(
        (p, i) =>
          p.id === markers[i].id &&
          Math.abs(p.x - markers[i].x) < 0.2 &&
          Math.abs(p.z - markers[i].z) < 0.2
      )
    ) {
      return;
    }
    set({ obeliskMarkers: markers });
  },

  setDungeonPortalMarkers: (markers) => {
    const prev = get().dungeonPortalMarkers;
    if (
      prev.length === markers.length &&
      prev.every(
        (p, i) =>
          p.id === markers[i].id &&
          Math.abs(p.x - markers[i].x) < 0.2 &&
          Math.abs(p.z - markers[i].z) < 0.2
      )
    ) {
      return;
    }
    set({ dungeonPortalMarkers: markers });
  },

  setWildSovereignMarkers: (markers) => {
    const prev = get().wildSovereignMarkers;
    if (
      prev.length === markers.length &&
      prev.every(
        (p, i) =>
          p.id === markers[i].id &&
          p.species === markers[i].species &&
          Math.abs(p.x - markers[i].x) < 1.5 &&
          Math.abs(p.z - markers[i].z) < 1.5 &&
          Math.abs(p.hp - markers[i].hp) < 10
      )
    ) {
      return;
    }
    set({ wildSovereignMarkers: markers });
  },

  setLastSavedAt: (ts) => set({ lastSavedAt: ts }),
  requestAutoSave: () =>
    set((state) => ({ autoSaveRequestNonce: state.autoSaveRequestNonce + 1 })),

  hydrateFromSave: (save) => {
    // Đẩy itemUidSeq vượt qua mọi UID cũ để vật phẩm mới sinh ra không bao giờ bị trùng khóa
    let maxNumeric = itemUidSeq;
    const scanItems = (list: InventoryItem[]) => {
      for (const it of list) {
        const tail = Number(it.uid.split('-').pop());
        if (Number.isFinite(tail) && tail > maxNumeric) maxNumeric = tail;
      }
    };
    scanItems(save.player.items);
    if (save.player.equippedArmor.chest) scanItems([save.player.equippedArmor.chest]);
    if (save.player.equippedArmor.legs) scanItems([save.player.equippedArmor.legs]);
    for (const b of save.buildings) scanItems(b.inventory);
    for (const d of save.tamedDinos) scanItems(d.inventory);
    for (const boat of save.boats ?? []) scanItems(boat.inventory);
    itemUidSeq = maxNumeric + 10;

    const mergedEngrams = Array.from(
      new Set([...DEFAULT_UNLOCKED_ENGRAMS, ...save.player.unlockedEngrams])
    );

    const restoredSens =
      typeof save.settings.cameraSensitivity === 'number'
        ? saveCameraSensitivity(save.settings.cameraSensitivity)
        : loadCameraSensitivity();
    const restoredFpsLimit =
      save.settings.fpsLimit === 30 || save.settings.fpsLimit === 60
        ? saveFpsLimit(save.settings.fpsLimit)
        : loadFpsLimit();
    const restoredShowFps =
      typeof save.settings.showFps === 'boolean'
        ? saveShowFps(save.settings.showFps)
        : loadShowFps();
    const restoredSoundVolume =
      typeof save.settings.soundVolume === 'number'
        ? saveSoundVolume(save.settings.soundVolume)
        : loadSoundVolume();
    const restoredSoundMuted =
      typeof save.settings.soundMuted === 'boolean'
        ? saveSoundMuted(save.settings.soundMuted)
        : loadSoundMuted();
    soundManager.syncSettings(restoredSoundVolume, restoredSoundMuted);

    set({
      settings: {
        quality: save.settings.quality,
        controlMode: save.settings.controlMode,
        cameraSensitivity: clampCameraSensitivity(restoredSens),
        fpsLimit: restoredFpsLimit,
        showFps: restoredShowFps,
        soundVolume: clampSoundVolume(restoredSoundVolume),
        soundMuted: restoredSoundMuted,
        multipliers: clampMultipliers(save.settings.multipliers),
      },
      stats: {
        ...save.player.stats,
        speedMultiplier:
          typeof save.player.stats.speedMultiplier === 'number' &&
          save.player.stats.speedMultiplier > 0
            ? save.player.stats.speedMultiplier
            : 1.0,
      },
      items: save.player.items.map((it) => ({ ...it })),
      equippedArmor: {
        chest: save.player.equippedArmor.chest ? { ...save.player.equippedArmor.chest } : null,
        legs: save.player.equippedArmor.legs ? { ...save.player.equippedArmor.legs } : null,
      },
      hotbar: [...save.player.hotbar],
      activeHotbarIndex: save.player.activeHotbarIndex,
      preferredArrow: save.player.preferredArrow,
      preferredRifleAmmo: save.player.preferredRifleAmmo,
      respawnPoint: save.player.respawnPoint ? { ...save.player.respawnPoint } : null,
      discoveredSpecies: [...save.player.discoveredSpecies],
      tamedSpecies: [...save.player.tamedSpecies],
      level: Math.min(MAX_PLAYER_LEVEL, Math.max(1, save.player.level)),
      xp:
        save.player.level >= MAX_PLAYER_LEVEL
          ? getNextLevelXp(MAX_PLAYER_LEVEL)
          : save.player.xp,
      nextLevelXp: getNextLevelXp(Math.min(MAX_PLAYER_LEVEL, Math.max(1, save.player.level))),
      statPoints: save.player.statPoints,
      engramPoints: save.player.engramPoints,
      unlockedEngrams: mergedEngrams,
      worldSeed: save.worldSeed ?? DEFAULT_WORLD_SEED,
      cameraMode: save.player.cameraMode,
      timeOfDay: save.timeOfDay,
      dayCount: save.dayCount,
      playerPos: {
        x: save.player.position.x,
        z: save.player.position.z,
        yaw: save.player.yaw,
      },
      shoulderPetId: save.player.shoulderPetId,
      shoulderPetName: save.player.shoulderPetName,
      shoulderPetSpecies: save.player.shoulderPetSpecies,
      ridingDinoId: null,
      riddenDino: null,
      mountedBoatId: null,
      mountedBoatSnapshot: null,
      interactableBoat: null,
      isDead: false,
      isInventoryOpen: false,
      isSettingsOpen: false,
      isWorldMapOpen: false,
      activeDinoModalId: null,
      activeDinoSnapshot: null,
      activeStationId: null,
      activeStationSnapshot: null,
      activeBoatModalId: null,
      activeBoatSnapshot: null,
      activeSupplyDropId: null,
      activeSupplyDropSnapshot: null,
      activeObeliskId: null,
      activeObeliskSnapshot: null,
      activeBossHud: null,
      interactableSupplyDrop: null,
      interactableObelisk: null,
      lastSavedAt: save.savedAt,
    });
  },

  resetForNewGame: () =>
    set((state) => ({
      stats: { ...INITIAL_STATS },
      items: [],
      equippedArmor: { chest: null, legs: null },
      hotbar: Array(HOTBAR_SIZE).fill(null),
      activeHotbarIndex: 0,
      preferredArrow: 'tranq_arrow',
      preferredRifleAmmo: 'tranq_dart',
      isInventoryOpen: false,
      isSettingsOpen: false,
      isWorldMapOpen: false,
      isSpyglassZoomed: false,
      respawnPoint: null,
      respawnMode: 'bed',
      targetDino: null,
      interactableDino: null,
      interactableTrap: null,
      interactableBuilding: null,
      interactablePoop: null,
      interactableBoat: null,
      interactableSupplyDrop: null,
      interactableObelisk: null,
      dismantleProgress: 0,
      activeDinoModalId: null,
      activeDinoSnapshot: null,
      activeStationId: null,
      activeStationSnapshot: null,
      activeBoatModalId: null,
      activeBoatSnapshot: null,
      activeSupplyDropId: null,
      activeSupplyDropSnapshot: null,
      activeObeliskId: null,
      activeObeliskSnapshot: null,
      activeBossHud: null,
      ridingDinoId: null,
      riddenDino: null,
      mountedBoatId: null,
      mountedBoatSnapshot: null,
      shoulderPetId: null,
      shoulderPetName: null,
      shoulderPetSpecies: null,
      discoveredSpecies: [],
      tamedSpecies: [],
      level: 1,
      xp: 0,
      nextLevelXp: getNextLevelXp(1),
      statPoints: 0,
      engramPoints: 0,
      unlockedEngrams: [...DEFAULT_UNLOCKED_ENGRAMS],
      tamedDinoMarkers: [],
      bedMarkers: [],
      boatMarkers: [],
      supplyDropMarkers: [],
      worldSeed: DEFAULT_WORLD_SEED,
      cameraMode: 'third',
      timeOfDay: 8.5,
      dayCount: 1,
      isDead: false,
      lastSavedAt: null,
      settings: {
        ...state.settings,
        multipliers: { ...DEFAULT_MULTIPLIERS },
      },
    })),

  setEnvironment: (biome, temperatureC, tempStatus, isWarmByTorch) => {
    const cur = get();
    if (
      cur.currentBiome === biome &&
      cur.temperatureC === temperatureC &&
      cur.tempStatus === tempStatus &&
      cur.isWarmByTorch === isWarmByTorch
    ) {
      return;
    }
    set({ currentBiome: biome, temperatureC, tempStatus, isWarmByTorch });
  },

  setPlayerPos: (x, z, yaw) => {
    const prev = get().playerPos;
    if (
      Math.abs(prev.x - x) < 0.05 &&
      Math.abs(prev.z - z) < 0.05 &&
      Math.abs(prev.yaw - yaw) < 0.02
    ) {
      return;
    }
    set({ playerPos: { x, z, yaw } });
  },

  setTamedDinoMarkers: (markers) => {
    const prev = get().tamedDinoMarkers;
    if (prev.length === 0 && markers.length === 0) return;
    set({ tamedDinoMarkers: markers });
  },
  setTamedDinoSummaries: (summaries) => {
    const prev = get().tamedDinoSummaries;
    if (prev.length === 0 && summaries.length === 0) return;
    set({ tamedDinoSummaries: summaries });
  },

  toggleCameraMode: () =>
    set((state) => ({
      cameraMode: state.cameraMode === 'first' ? 'third' : 'first',
    })),

  setCameraMode: (mode) => set({ cameraMode: mode }),

  setPointerLocked: (locked) => {
    if (get().isPointerLocked !== locked) {
      set({ isPointerLocked: locked });
    }
  },

  setSprinting: (sprinting) => {
    if (get().isSprinting !== sprinting) {
      set({ isSprinting: sprinting });
    }
  },

  setNearWater: (near) => {
    if (get().isNearWater !== near) {
      set({ isNearWater: near });
    }
  },

  setTargetHint: (hint) => {
    const prev = get().targetHint;
    if (
      prev === hint ||
      (prev &&
        hint &&
        prev.id === hint.id &&
        prev.hp === hint.hp &&
        prev.maxHp === hint.maxHp &&
        prev.treeTier === hint.treeTier &&
        prev.requiresAxe === hint.requiresAxe &&
        prev.distance === hint.distance)
    ) {
      return;
    }
    set({ targetHint: hint });
  },

  triggerToolWarnShake: () =>
    set((state) => ({ toolWarnShakeNonce: state.toolWarnShakeNonce + 1 })),

  setTargetDino: (dino) => {
    const prev = get().targetDino;
    if (
      prev === dino ||
      (prev &&
        dino &&
        prev.id === dino.id &&
        prev.hp === dino.hp &&
        prev.torpor === dino.torpor &&
        prev.aiState === dino.aiState &&
        prev.tamingProgress === dino.tamingProgress &&
        prev.distance === dino.distance &&
        prev.isBolaTrapped === dino.isBolaTrapped &&
        prev.bolaRemaining === dino.bolaRemaining &&
        prev.isRegeneratingHp === dino.isRegeneratingHp &&
        prev.regenBoosted === dino.regenBoosted)
    ) {
      return;
    }
    set({ targetDino: dino });
    if (dino) {
      get().markSpeciesDiscovered(dino.species);
    }
  },

  setInteractableDino: (dino) => {
    const prev = get().interactableDino;
    if (
      prev === dino ||
      (prev &&
        dino &&
        prev.id === dino.id &&
        prev.hp === dino.hp &&
        prev.torpor === dino.torpor &&
        prev.aiState === dino.aiState &&
        prev.tamingProgress === dino.tamingProgress &&
        prev.tamingMultiplier === dino.tamingMultiplier &&
        prev.passiveFeedCooldown === dino.passiveFeedCooldown &&
        prev.hasSaddle === dino.hasSaddle &&
        prev.isUnclaimed === dino.isUnclaimed)
    ) {
      return;
    }
    set({ interactableDino: dino });
  },

  setInteractableTrap: (trap) => {
    const prev = get().interactableTrap;
    if (
      prev === trap ||
      (prev &&
        trap &&
        prev.id === trap.id &&
        prev.triggered === trap.triggered &&
        prev.canCook === trap.canCook)
    ) {
      return;
    }
    set({ interactableTrap: trap });
  },

  setInteractableBuilding: (building) => {
    const prev = get().interactableBuilding;
    if (
      prev === building ||
      (prev &&
        building &&
        prev.id === building.id &&
        prev.isOpen === building.isOpen &&
        prev.isLit === building.isLit)
    ) {
      return;
    }
    set({ interactableBuilding: building });
  },

  setInteractablePoop: (poop) => {
    const prev = get().interactablePoop;
    if (prev === poop || (prev && poop && prev.id === poop.id)) return;
    set({ interactablePoop: poop });
  },

  setInteractableBoat: (boat) => {
    const prev = get().interactableBoat;
    if (
      prev === boat ||
      (prev &&
        boat &&
        prev.id === boat.id &&
        prev.cargoUsed === boat.cargoUsed &&
        prev.passengerCount === boat.passengerCount &&
        prev.hp === boat.hp)
    ) {
      return;
    }
    set({ interactableBoat: boat });
  },

  setInteractableSupplyDrop: (drop) => {
    const prev = get().interactableSupplyDrop;
    if (
      prev === drop ||
      (prev &&
        drop &&
        prev.id === drop.id &&
        prev.itemCount === drop.itemCount &&
        prev.landed === drop.landed)
    ) {
      return;
    }
    set({ interactableSupplyDrop: drop });
  },

  setInteractableObelisk: (obelisk) => {
    const prev = get().interactableObelisk;
    if (
      prev === obelisk ||
      (prev &&
        obelisk &&
        prev.id === obelisk.id &&
        prev.nearbyTamedCount === obelisk.nearbyTamedCount)
    ) {
      return;
    }
    set({ interactableObelisk: obelisk });
  },

  setDismantleProgress: (progress) => {
    const clamped = Math.max(0, Math.min(1, progress));
    if (Math.abs(get().dismantleProgress - clamped) > 0.015 || clamped === 0 || clamped === 1) {
      set({ dismantleProgress: clamped });
    }
  },

  openDinoModal: (dinoId, snapshot = null) =>
    set((state) => {
      if (state.isDead) return state;
      return {
        isInventoryOpen: false,
        isSettingsOpen: false,
        isWorldMapOpen: false,
        isTamedDinosOpen: false,
        isSpyglassZoomed: false,
        activeStationId: null,
        activeStationSnapshot: null,
        activeBoatModalId: null,
        activeBoatSnapshot: null,
        activeSupplyDropId: null,
        activeSupplyDropSnapshot: null,
        activeObeliskId: null,
        activeObeliskSnapshot: null,
        activeDinoModalId: dinoId,
        activeDinoSnapshot: snapshot ?? state.activeDinoSnapshot,
      };
    }),

  closeDinoModal: () =>
    set({
      activeDinoModalId: null,
      activeDinoSnapshot: null,
    }),

  setActiveDinoSnapshot: (snapshot) =>
    set((state) => {
      if (!snapshot && state.activeDinoModalId) {
        return { activeDinoModalId: null, activeDinoSnapshot: null };
      }
      return { activeDinoSnapshot: snapshot };
    }),

  openStationModal: (stationId, snapshot = null) =>
    set((state) => {
      if (state.isDead) return state;
      return {
        isInventoryOpen: false,
        isSettingsOpen: false,
        isWorldMapOpen: false,
        isTamedDinosOpen: false,
        isSpyglassZoomed: false,
        activeDinoModalId: null,
        activeDinoSnapshot: null,
        activeBoatModalId: null,
        activeBoatSnapshot: null,
        activeSupplyDropId: null,
        activeSupplyDropSnapshot: null,
        activeObeliskId: null,
        activeObeliskSnapshot: null,
        activeStationId: stationId,
        activeStationSnapshot: snapshot ?? state.activeStationSnapshot,
      };
    }),

  closeStationModal: () =>
    set({
      activeStationId: null,
      activeStationSnapshot: null,
    }),

  setActiveStationSnapshot: (snapshot) =>
    set((state) => {
      if (!snapshot && state.activeStationId) {
        return { activeStationId: null, activeStationSnapshot: null };
      }
      return { activeStationSnapshot: snapshot };
    }),

  openBoatModal: (boatId, snapshot = null) =>
    set((state) => {
      if (state.isDead) return state;
      return {
        isInventoryOpen: false,
        isSettingsOpen: false,
        isWorldMapOpen: false,
        isTamedDinosOpen: false,
        isSpyglassZoomed: false,
        activeDinoModalId: null,
        activeDinoSnapshot: null,
        activeStationId: null,
        activeStationSnapshot: null,
        activeSupplyDropId: null,
        activeSupplyDropSnapshot: null,
        activeObeliskId: null,
        activeObeliskSnapshot: null,
        activeBoatModalId: boatId,
        activeBoatSnapshot: snapshot ?? state.activeBoatSnapshot,
      };
    }),

  closeBoatModal: () =>
    set({
      activeBoatModalId: null,
      activeBoatSnapshot: null,
    }),

  setActiveBoatSnapshot: (snapshot) =>
    set((state) => {
      if (!snapshot && state.activeBoatModalId) {
        return { activeBoatModalId: null, activeBoatSnapshot: null };
      }
      return { activeBoatSnapshot: snapshot };
    }),

  openSupplyDropModal: (dropId, snapshot = null) =>
    set((state) => {
      if (state.isDead) return state;
      return {
        isInventoryOpen: false,
        isSettingsOpen: false,
        isWorldMapOpen: false,
        isTamedDinosOpen: false,
        isSpyglassZoomed: false,
        activeDinoModalId: null,
        activeDinoSnapshot: null,
        activeStationId: null,
        activeStationSnapshot: null,
        activeBoatModalId: null,
        activeBoatSnapshot: null,
        activeObeliskId: null,
        activeObeliskSnapshot: null,
        activeSupplyDropId: dropId,
        activeSupplyDropSnapshot: snapshot ?? state.activeSupplyDropSnapshot,
      };
    }),

  closeSupplyDropModal: () =>
    set({
      activeSupplyDropId: null,
      activeSupplyDropSnapshot: null,
    }),

  setActiveSupplyDropSnapshot: (snapshot) =>
    set((state) => {
      if (!snapshot && state.activeSupplyDropId) {
        return { activeSupplyDropId: null, activeSupplyDropSnapshot: null };
      }
      return { activeSupplyDropSnapshot: snapshot };
    }),

  openObeliskModal: (obeliskId, snapshot = null) =>
    set((state) => {
      if (state.isDead) return state;
      return {
        isInventoryOpen: false,
        isSettingsOpen: false,
        isWorldMapOpen: false,
        isTamedDinosOpen: false,
        isSpyglassZoomed: false,
        activeDinoModalId: null,
        activeDinoSnapshot: null,
        activeStationId: null,
        activeStationSnapshot: null,
        activeBoatModalId: null,
        activeBoatSnapshot: null,
        activeSupplyDropId: null,
        activeSupplyDropSnapshot: null,
        activeDungeonModalId: null,
        activeDungeonSnapshot: null,
        activeObeliskId: obeliskId,
        activeObeliskSnapshot: snapshot ?? state.activeObeliskSnapshot,
      };
    }),

  closeObeliskModal: () =>
    set({
      activeObeliskId: null,
      activeObeliskSnapshot: null,
    }),

  setActiveObeliskSnapshot: (snapshot) =>
    set((state) => {
      if (!snapshot && state.activeObeliskId) {
        return { activeObeliskId: null, activeObeliskSnapshot: null };
      }
      return { activeObeliskSnapshot: snapshot };
    }),

  setInteractableDungeon: (dungeon) => {
    const prev = get().interactableDungeon;
    if (!prev && !dungeon) return;
    if (
      prev &&
      dungeon &&
      prev.id === dungeon.id &&
      Math.abs(prev.distance - dungeon.distance) < 0.2
    ) {
      return;
    }
    set({ interactableDungeon: dungeon });
  },

  openDungeonModal: (dungeonId, snapshot = null) =>
    set((state) => {
      if (state.isDead) return state;
      return {
        isInventoryOpen: false,
        isSettingsOpen: false,
        isWorldMapOpen: false,
        isTamedDinosOpen: false,
        isSpyglassZoomed: false,
        activeDinoModalId: null,
        activeDinoSnapshot: null,
        activeStationId: null,
        activeStationSnapshot: null,
        activeBoatModalId: null,
        activeBoatSnapshot: null,
        activeSupplyDropId: null,
        activeSupplyDropSnapshot: null,
        activeObeliskId: null,
        activeObeliskSnapshot: null,
        activeDungeonModalId: dungeonId,
        activeDungeonSnapshot: snapshot ?? state.activeDungeonSnapshot,
      };
    }),

  closeDungeonModal: () =>
    set({
      activeDungeonModalId: null,
      activeDungeonSnapshot: null,
    }),

  setActiveDungeonSnapshot: (snapshot) =>
    set((state) => {
      if (!snapshot && state.activeDungeonModalId) {
        return { activeDungeonModalId: null, activeDungeonSnapshot: null };
      }
      return { activeDungeonSnapshot: snapshot };
    }),

  setActiveBossHud: (hud) => set({ activeBossHud: hud }),

  setActiveDungeonHud: (hud) => set({ activeDungeonHud: hud }),

  triggerSovereignAlert: (text, durationMs = 7500) =>
    set({
      sovereignAlertText: text,
      sovereignAlertExpiresAt: performance.now() + durationMs,
    }),

  clearSovereignAlert: () =>
    set({
      sovereignAlertText: null,
      sovereignAlertExpiresAt: 0,
    }),

  grantSovereignVictoryRewards: (sourceLabel = 'Titan Chúa Tể') => {
    const st = get();
    st.addResources(
      {
        sovereign_tek_rifle: 1,
        sovereign_tek_blade: 1,
        sovereign_tek_armor: 1,
        mythic_apex_saddle: 1,
        soothing_balm_x10: 5,
        sovereign_trophy: 1,
      },
      50000
    );
    st.pushNotice(
      `👑 HẠ GỤC ${sourceLabel.toUpperCase()}! +50.000 XP & trọn bộ Thần Thoại Chúa Tể!`,
      'levelup'
    );
    st.requestAutoSave();
  },

  setRidingDino: (dinoId, snapshot = null) =>
    set({
      ridingDinoId: dinoId,
      riddenDino: dinoId ? snapshot : null,
      mountedBoatId: dinoId ? null : get().mountedBoatId,
      mountedBoatSnapshot: dinoId ? null : get().mountedBoatSnapshot,
      isSpyglassZoomed: false,
      activeDinoModalId: dinoId ? null : get().activeDinoModalId,
      activeDinoSnapshot: dinoId ? null : get().activeDinoSnapshot,
      activeBoatModalId: dinoId ? null : get().activeBoatModalId,
      activeBoatSnapshot: dinoId ? null : get().activeBoatSnapshot,
      activeSupplyDropId: dinoId ? null : get().activeSupplyDropId,
      activeSupplyDropSnapshot: dinoId ? null : get().activeSupplyDropSnapshot,
      activeObeliskId: dinoId ? null : get().activeObeliskId,
      activeObeliskSnapshot: dinoId ? null : get().activeObeliskSnapshot,
      cameraMode: dinoId ? 'third' : get().cameraMode,
    }),

  setRiddenDinoSnapshot: (snapshot) => set({ riddenDino: snapshot }),

  setMountedBoat: (boatId, snapshot = null) =>
    set({
      mountedBoatId: boatId,
      mountedBoatSnapshot: boatId ? snapshot : null,
      ridingDinoId: boatId ? null : get().ridingDinoId,
      riddenDino: boatId ? null : get().riddenDino,
      isSpyglassZoomed: false,
      activeBoatModalId: boatId ? null : get().activeBoatModalId,
      activeBoatSnapshot: boatId ? null : get().activeBoatSnapshot,
      activeDinoModalId: boatId ? null : get().activeDinoModalId,
      activeDinoSnapshot: boatId ? null : get().activeDinoSnapshot,
      activeSupplyDropId: boatId ? null : get().activeSupplyDropId,
      activeSupplyDropSnapshot: boatId ? null : get().activeSupplyDropSnapshot,
      activeObeliskId: boatId ? null : get().activeObeliskId,
      activeObeliskSnapshot: boatId ? null : get().activeObeliskSnapshot,
      cameraMode: boatId ? 'third' : get().cameraMode,
    }),

  setMountedBoatSnapshot: (snapshot) => set({ mountedBoatSnapshot: snapshot }),

  setShoulderPet: (dinoId, name = null, species = null) =>
    set({
      shoulderPetId: dinoId,
      shoulderPetName: dinoId ? name : null,
      shoulderPetSpecies: dinoId ? species : null,
    }),

  markSpeciesDiscovered: (species) => {
    const state = get();
    if (state.discoveredSpecies.includes(species)) return;
    set({ discoveredSpecies: [...state.discoveredSpecies, species] });
  },

  markSpeciesTamed: (species) => {
    const state = get();
    const nextDiscovered = state.discoveredSpecies.includes(species)
      ? state.discoveredSpecies
      : [...state.discoveredSpecies, species];
    const nextTamed = state.tamedSpecies.includes(species)
      ? state.tamedSpecies
      : [...state.tamedSpecies, species];
    set({ discoveredSpecies: nextDiscovered, tamedSpecies: nextTamed });
  },

  togglePreferredArrow: () =>
    set((state) => ({
      preferredArrow:
        state.preferredArrow === 'tranq_arrow' ? 'stone_arrow' : 'tranq_arrow',
    })),

  setPreferredArrow: (ammo) => set({ preferredArrow: ammo }),

  togglePreferredRifleAmmo: () =>
    set((state) => {
      const order: RifleAmmoKey[] = ['tranq_dart', 'shocking_tranq_dart', 'rifle_ammo'];
      const curIdx = order.indexOf(state.preferredRifleAmmo);
      const next = order[(curIdx + 1) % order.length];
      return { preferredRifleAmmo: next };
    }),

  setPreferredRifleAmmo: (ammo) => set({ preferredRifleAmmo: ammo }),

  setBowDrawProgress: (progress) =>
    set((state) => {
      const clamped = Math.max(0, Math.min(1, progress));
      if (Math.abs(state.bowDrawProgress - clamped) < 0.025 && clamped !== 0 && clamped !== 1) {
        return state;
      }
      if (state.bowDrawProgress === clamped) return state;
      return { bowDrawProgress: clamped };
    }),

  toggleTekRifleMode: () =>
    set((state) => {
      const next: TekRifleMode = state.tekRifleMode === 'plasma' ? 'tranq' : 'plasma';
      return {
        tekRifleMode: next,
        toasts: [
          ...state.toasts,
          makeToast(
            next === 'tranq'
              ? '💤 Súng Tek Thần Thoại: Chế độ Xung Gây Mê (400 Torpor/viên)'
              : '⚡ Súng Tek Thần Thoại: Chế độ Plasma (450 DMG)',
            next === 'tranq' ? 'levelup' : 'default'
          ),
        ].slice(-6),
      };
    }),

  setTekRifleMode: (mode) => set({ tekRifleMode: mode }),

  toggleActiveWeaponAmmo: () => {
    const state = get();
    const equipped = state.getEquippedItem();
    if (!equipped) return;
    if (equipped.itemId === 'sovereign_tek_rifle') {
      state.toggleTekRifleMode();
      return;
    }
    if (equipped.itemId === 'bow' || equipped.itemId === 'crossbow') {
      const next: BowAmmoKey =
        state.preferredArrow === 'tranq_arrow' ? 'stone_arrow' : 'tranq_arrow';
      const isCrossbow = equipped.itemId === 'crossbow';
      set({
        preferredArrow: next,
        toasts: [
          ...state.toasts,
          makeToast(
            next === 'tranq_arrow'
              ? `Đã nạp: Mũi tên tẩm độc (Gây mê +${isCrossbow ? 136 : 85} Torpor)`
              : `Đã nạp: Mũi tên đá (Sát thương ${isCrossbow ? 72 : 45} HP, 0 Torpor)`
          ),
        ].slice(-6),
      });
    } else if (equipped.itemId === 'longneck_rifle') {
      const order: RifleAmmoKey[] = ['tranq_dart', 'shocking_tranq_dart', 'rifle_ammo'];
      const next = order[(order.indexOf(state.preferredRifleAmmo) + 1) % order.length];
      const msg =
        next === 'shocking_tranq_dart'
          ? 'Đã nạp: Đạn gây mê siêu cấp (+450 Torpor)'
          : next === 'tranq_dart'
          ? 'Đã nạp: Đạn tẩm độc (+220 Torpor)'
          : 'Đã nạp: Đạn súng trường (45 HP, 0 Torpor)';
      set({
        preferredRifleAmmo: next,
        toasts: [...state.toasts, makeToast(msg)].slice(-6),
      });
    }
  },

  tickSpoilTimers: (dt) =>
    set((state) => {
      if (state.screen !== 'playing' || state.isDead) return state;
      const res = tickInventoryListSpoil(state.items, dt, 1.0);
      if (!res.changed) return state;

      const nextHotbar =
        res.removedUids.size > 0
          ? state.hotbar.map((u) => (u && res.removedUids.has(u) ? null : u))
          : state.hotbar;

      const nextToasts =
        res.spoiledCount > 0
          ? [
              ...state.toasts,
              makeToast(
                `${res.spoiledCount} ${res.firstSpoiledName || 'Thịt'} bị thối → +${res.spoiledCount} Thịt thối`,
                'default'
              ),
            ].slice(-6)
          : state.toasts;

      return { items: res.items, hotbar: nextHotbar, toasts: nextToasts };
    }),

  setTime: (timeOfDay, dayCount) => set({ timeOfDay, dayCount }),

  getPlayerWeight: () => {
    const state = get();
    const globalMult =
      state.shoulderPetId && state.shoulderPetSpecies
        ? DINO_SPECIES[state.shoulderPetSpecies]?.shoulderWeightMult ?? 0.5
        : state.shoulderPetId
        ? 0.5
        : 1.0;
    const mountReductions = state.riddenDino
      ? DINO_SPECIES[state.riddenDino.species].weightReductions
      : undefined;
    return computeItemsWeight(state.items, mountReductions, globalMult);
  },

  getArmorSummary: () => computeArmorSummary(get().equippedArmor),

  equipArmorByUid: (uid) => {
    const state = get();
    const target = state.items.find((it) => it.uid === uid);
    if (!target) return false;
    const def = ITEMS[target.itemId];
    if (def.category !== 'armor' || !def.armorSlot) return false;

    const slot = def.armorSlot;
    const prevEquipped = state.equippedArmor[slot];

    const nextItems = state.items.filter((it) => it.uid !== uid);
    if (prevEquipped) {
      nextItems.push(prevEquipped);
    }

    const nextHotbar = state.hotbar.map((entry) => (entry === uid ? null : entry));
    const nextEquipped: EquippedArmorState = {
      ...state.equippedArmor,
      [slot]: target,
    };
    const summary = computeArmorSummary(nextEquipped);

    set({
      items: nextItems,
      hotbar: nextHotbar,
      equippedArmor: nextEquipped,
      toasts: [
        ...state.toasts,
        makeToast(`Đã mặc ${def.name} (Tổng Giáp: ${summary.totalArmor})`),
      ].slice(-6),
    });
    return true;
  },

  unequipArmorSlot: (slot) =>
    set((state) => {
      const piece = state.equippedArmor[slot];
      if (!piece) return state;
      const def = ITEMS[piece.itemId];
      return {
        items: [...state.items, piece],
        equippedArmor: { ...state.equippedArmor, [slot]: null },
        toasts: [...state.toasts, makeToast(`Đã tháo ${def.name}`)].slice(-6),
      };
    }),

  updateStats: (updater) =>
    set((state) => {
      if (state.isDead) return state;
      const next = updater(state.stats);
      const clamped: PlayerStats = {
        hp: Math.max(0, Math.min(next.maxHp, next.hp)),
        maxHp: next.maxHp,
        stamina: Math.max(0, Math.min(next.maxStamina, next.stamina)),
        maxStamina: next.maxStamina,
        food: Math.max(0, Math.min(next.maxFood, next.food)),
        maxFood: next.maxFood,
        water: Math.max(0, Math.min(next.maxWater, next.water)),
        maxWater: next.maxWater,
        maxWeight: next.maxWeight,
        meleeMultiplier: next.meleeMultiplier,
      };
      const died = clamped.hp <= 0;
      return {
        stats: clamped,
        isDead: died,
        isSpyglassZoomed: died ? false : state.isSpyglassZoomed,
        isInventoryOpen: died ? false : state.isInventoryOpen,
        isSettingsOpen: died ? false : state.isSettingsOpen,
        isWorldMapOpen: died ? false : state.isWorldMapOpen,
        activeDinoModalId: died ? null : state.activeDinoModalId,
        activeDinoSnapshot: died ? null : state.activeDinoSnapshot,
        activeStationId: died ? null : state.activeStationId,
        activeStationSnapshot: died ? null : state.activeStationSnapshot,
        activeBoatModalId: died ? null : state.activeBoatModalId,
        activeBoatSnapshot: died ? null : state.activeBoatSnapshot,
        activeSupplyDropId: died ? null : state.activeSupplyDropId,
        activeSupplyDropSnapshot: died ? null : state.activeSupplyDropSnapshot,
        activeObeliskId: died ? null : state.activeObeliskId,
        activeObeliskSnapshot: died ? null : state.activeObeliskSnapshot,
        ridingDinoId: died ? null : state.ridingDinoId,
        riddenDino: died ? null : state.riddenDino,
        mountedBoatId: died ? null : state.mountedBoatId,
        mountedBoatSnapshot: died ? null : state.mountedBoatSnapshot,
      };
    }),

  addResources: (gains, xpGain = 0) =>
    set((state) => {
      const nextItems = state.items.map((it) => ({ ...it }));
      const nextHotbar = [...state.hotbar];
      const parts: string[] = [];

      (Object.keys(gains) as ItemId[]).forEach((itemId) => {
        const amount = gains[itemId] ?? 0;
        if (amount <= 0) return;
        const def = ITEMS[itemId];
        parts.push(`+${amount} ${def.name}`);

        if (def.stackable) {
          const spoilMax = getItemSpoilTime(itemId);
          const existing = nextItems.find((it) => it.itemId === itemId);
          if (existing) {
            existing.quantity += amount;
            // Gộp chồng thông minh: giữ nguyên spoilRemaining hiện tại để không vô tình reset đồng hồ thối
            if (spoilMax !== undefined && existing.spoilRemaining === undefined) {
              existing.spoilRemaining = spoilMax;
            }
          } else {
            const uid = nextItemUid(itemId);
            nextItems.push({
              uid,
              itemId,
              quantity: amount,
              ...(spoilMax !== undefined ? { spoilRemaining: spoilMax } : {}),
            });
          }
        } else {
          for (let i = 0; i < amount; i++) {
            const uid = nextItemUid(itemId);
            nextItems.push({
              uid,
              itemId,
              quantity: 1,
              durability: def.maxDurability,
              maxDurability: def.maxDurability,
            });
            if (isEquippableOnHotbar(itemId)) {
              const freeSlot = nextHotbar.findIndex((s) => s === null);
              if (freeSlot !== -1) {
                nextHotbar[freeSlot] = uid;
              }
            }
          }
        }
      });

      const scaledXp =
        xpGain > 0
          ? Math.max(1, Math.round(xpGain * state.settings.multipliers.xpMultiplier))
          : 0;

      const addedToasts: PickupToast[] = [];
      if (parts.length > 0) {
        const xpSuffix = scaledXp > 0 ? ` (+${scaledXp} XP)` : '';
        addedToasts.push(makeToast(`${parts.join(', ')}${xpSuffix}`));
      }

      if (scaledXp > 0) {
        const prog = applyXpGain(
          state.level,
          state.xp,
          state.statPoints,
          state.engramPoints,
          scaledXp
        );
        addedToasts.push(...prog.levelUpToasts);
        return {
          items: nextItems,
          hotbar: nextHotbar,
          level: prog.level,
          xp: prog.xp,
          nextLevelXp: prog.nextLevelXp,
          statPoints: prog.statPoints,
          engramPoints: prog.engramPoints,
          toasts: [...state.toasts, ...addedToasts].slice(-6),
        };
      }

      return {
        items: nextItems,
        hotbar: nextHotbar,
        toasts: [...state.toasts, ...addedToasts].slice(-6),
      };
    }),

  addInventoryItemSilent: (incoming) =>
    set((state) => {
      const def = ITEMS[incoming.itemId];
      const nextItems = state.items.map((it) => ({ ...it }));
      if (def.stackable) {
        const spoilMax = getItemSpoilTime(incoming.itemId);
        const existing = nextItems.find((it) => it.itemId === incoming.itemId);
        if (existing) {
          existing.quantity += incoming.quantity;
          // Gộp chồng thông minh: giữ nguyên spoilRemaining hiện có (nếu chưa có thì lấy từ incoming / spoilMax)
          if (spoilMax !== undefined && existing.spoilRemaining === undefined) {
            existing.spoilRemaining = Math.min(spoilMax, incoming.spoilRemaining ?? spoilMax);
          }
        } else {
          nextItems.push({
            uid: nextItemUid(incoming.itemId),
            itemId: incoming.itemId,
            quantity: incoming.quantity,
            ...(spoilMax !== undefined
              ? { spoilRemaining: Math.min(spoilMax, incoming.spoilRemaining ?? spoilMax) }
              : {}),
          });
        }
      } else {
        nextItems.push({ ...incoming, uid: nextItemUid(incoming.itemId) });
      }
      return { items: nextItems };
    }),

  addCryopodFilledItem: (cryoData) =>
    set((state) => {
      const uid = nextItemUid('cryopod_filled');
      const newItem: InventoryItem = {
        uid,
        itemId: 'cryopod_filled',
        quantity: 1,
        cryoData,
      };
      const nextHotbar = [...state.hotbar];
      const freeSlot = nextHotbar.findIndex((s) => s === null);
      if (freeSlot !== -1) {
        nextHotbar[freeSlot] = uid;
      }
      return {
        items: [...state.items, newItem],
        hotbar: nextHotbar,
      };
    }),

  removeItemByUid: (uid) =>
    set((state) => ({
      items: state.items.filter((it) => it.uid !== uid),
      hotbar: state.hotbar.map((entry) => (entry === uid ? null : entry)),
    })),

  extractItemFromPlayer: (uid, amount) => {
    const state = get();
    const target = state.items.find((it) => it.uid === uid);
    if (!target) return null;

    const takeQty = amount ? Math.min(amount, target.quantity) : target.quantity;
    const remaining = target.quantity - takeQty;

    const nextItems =
      remaining > 0
        ? state.items.map((it) =>
            it.uid === uid ? { ...it, quantity: remaining } : it
          )
        : state.items.filter((it) => it.uid !== uid);

    const nextHotbar =
      remaining > 0
        ? state.hotbar
        : state.hotbar.map((entry) => (entry === uid ? null : entry));

    set({ items: nextItems, hotbar: nextHotbar });
    return {
      ...target,
      uid: nextItemUid(target.itemId),
      quantity: takeQty,
    };
  },

  selectHotbarSlot: (index) => {
    const state = get();
    if (index === null) {
      set({
        activeHotbarIndex: null,
        isSpyglassZoomed: false,
      });
      return;
    }
    if (index < 0 || index >= HOTBAR_SIZE) return;

    const uid = state.hotbar[index];
    const item = uid ? state.items.find((it) => it.uid === uid) : null;

    // Vật phẩm tiêu hao (Quả, Thịt, Thuốc hồi máu, Bình nước) -> sử dụng ngay khi bấm
    if (uid && item && ITEMS[item.itemId].category === 'consumable') {
      const wasSelected = state.activeHotbarIndex === index;
      get().useItemByUid(uid);
      if (wasSelected) {
        set({ activeHotbarIndex: null, isSpyglassZoomed: false });
      }
      return;
    }

    // Bấm lại đúng ô Hotbar đang chọn -> Bỏ chọn để chuyển về Tay không (Fist)
    if (state.activeHotbarIndex === index) {
      set({
        activeHotbarIndex: null,
        isSpyglassZoomed: false,
      });
      return;
    }

    set({
      activeHotbarIndex: index,
      isSpyglassZoomed: item?.itemId === 'spyglass' ? state.isSpyglassZoomed : false,
    });
  },

  assignToHotbar: (uid, slotIndex) =>
    set((state) => {
      if (slotIndex < 0 || slotIndex >= HOTBAR_SIZE) return state;
      const exists = state.items.some((it) => it.uid === uid);
      if (!exists) return state;

      const nextHotbar = state.hotbar.map((entry) =>
        entry === uid ? null : entry
      );
      nextHotbar[slotIndex] = uid;
      return { hotbar: nextHotbar };
    }),

  clearHotbarSlot: (slotIndex) =>
    set((state) => {
      if (slotIndex < 0 || slotIndex >= HOTBAR_SIZE) return state;
      const nextHotbar = [...state.hotbar];
      nextHotbar[slotIndex] = null;
      return { hotbar: nextHotbar };
    }),

  useItemByUid: (uid) => {
    return get().useItemBatchByUid(uid, 1) > 0;
  },

  useItemBatchByUid: (uid, requestedCount) => {
    const state = get();
    if (state.isDead) return 0;
    const req = Math.floor(requestedCount);
    if (req <= 0) return 0;
    const target = state.items.find((it) => it.uid === uid);
    if (!target || target.quantity <= 0) return 0;

    const def = ITEMS[target.itemId];

    // Mặc Giáp hoặc trang bị Hotbar chỉ chạy cho thao tác đơn (1 lần)
    if (isArmorItem(target.itemId)) {
      return req === 1 && get().equipArmorByUid(uid) ? 1 : 0;
    }

    if (isEquippableOnHotbar(target.itemId)) {
      if (req !== 1) return 0;
      const existingSlot = state.hotbar.indexOf(uid);
      if (existingSlot !== -1) {
        set({ activeHotbarIndex: existingSlot });
        return 1;
      }
      const freeSlot = state.hotbar.findIndex((s) => s === null);
      const targetSlot = freeSlot !== -1 ? freeSlot : (state.activeHotbarIndex ?? 0);
      const nextHotbar = [...state.hotbar];
      nextHotbar[targetSlot] = uid;
      set({ hotbar: nextHotbar, activeHotbarIndex: targetSlot });
      return 1;
    }

    if (target.itemId === 'soothing_balm_x10') {
      set({
        toasts: [
          ...state.toasts,
          makeToast(
            'Thuốc Thuần Hóa x10 dùng cho khủng long! Cầm trên Hotbar rồi bấm [E] vào thú, hoặc bấm ✨ Dùng Thuốc x10 trong bảng thú.',
            'warning'
          ),
        ].slice(-6),
      });
      return 0;
    }

    if (def.category !== 'consumable') return 0;

    // Bình nước da (waterskin) & Bình nước kim loại (canteen) có số lượt uống tái nạp được!
    if (def.isWaterContainer) {
      const curCharges = target.durability ?? 0;
      const maxCharges = target.maxDurability ?? 1;
      const actualCount = Math.min(req, curCharges);
      if (actualCount <= 0) {
        set({
          toasts: [
            ...state.toasts,
            makeToast(
              `${def.name} đã cạn nước (0/${maxCharges})! Hãy lại gần mép nước bấm [E] để nạp đầy.`,
              'warning'
            ),
          ].slice(-6),
        });
        return 0;
      }

      const nextCharges = curCharges - actualCount;
      const waterAdd = (def.waterRestore ?? 60) * actualCount;
      soundManager.playDrink();
      const countPrefix = actualCount > 1 ? `${actualCount}x ` : '';
      set({
        items: state.items.map((it) =>
          it.uid === uid ? { ...it, durability: nextCharges } : it
        ),
        stats: {
          ...state.stats,
          water: Math.min(state.stats.maxWater, state.stats.water + waterAdd),
        },
        autoSaveRequestNonce: state.autoSaveRequestNonce + 1,
        toasts: [
          ...state.toasts,
          makeToast(
            `Đã uống ${countPrefix}từ ${def.name} (+${waterAdd} Nước • còn ${nextCharges}/${maxCharges} lần)`
          ),
        ].slice(-6),
      });
      return actualCount;
    }

    const actualCount = Math.min(req, target.quantity);
    if (actualCount <= 0) return 0;

    const nextItems: InventoryItem[] = [];
    let removedUid: string | null = null;
    for (const it of state.items) {
      if (it.uid === uid) {
        if (it.quantity > actualCount) {
          nextItems.push({ ...it, quantity: it.quantity - actualCount });
        } else {
          removedUid = uid;
        }
      } else {
        nextItems.push(it);
      }
    }

    const nextHotbar = removedUid
      ? state.hotbar.map((entry) => (entry === removedUid ? null : entry))
      : state.hotbar;

    const foodAdd = (def.foodRestore ?? 0) * actualCount;
    const waterAdd = (def.waterRestore ?? 0) * actualCount;
    const hpAdd = (def.hpRestore ?? 0) * actualCount;
    const staminaAdd =
      target.itemId === 'narcoberry'
        ? -15 * actualCount
        : (def.staminaRestore ?? 0) * actualCount;

    let toastMsg: string;
    if (actualCount > 1) {
      const effects: string[] = [];
      if (foodAdd > 0) effects.push(`+${foodAdd} Thức ăn`);
      else if (foodAdd < 0) effects.push(`${foodAdd} Thức ăn`);
      if (waterAdd > 0) effects.push(`+${waterAdd} Nước`);
      else if (waterAdd < 0) effects.push(`${waterAdd} Nước`);
      if (hpAdd > 0) effects.push(`+${hpAdd} Máu`);
      else if (hpAdd < 0) effects.push(`${hpAdd} Máu`);
      if (staminaAdd > 0) effects.push(`+${staminaAdd} Thể lực`);
      else if (target.itemId === 'narcoberry') effects.push('buồn ngủ');
      toastMsg = `Đã dùng ${actualCount}x ${def.name}${
        effects.length > 0 ? ` (${effects.join(', ')})` : ''
      }`;
    } else {
      toastMsg =
        target.itemId === 'spoiled_meat'
          ? `Đã ăn ${def.name} (${hpAdd} Máu, ${foodAdd} Thức ăn • đau bụng!)`
          : target.itemId === 'medical_brew'
          ? `Đã uống ${def.name} (+${hpAdd} Máu, +${waterAdd} Nước)`
          : target.itemId === 'stimulant'
          ? `Đã uống ${def.name} (+${staminaAdd} Thể lực, tỉnh táo hoàn toàn, ${waterAdd} Nước)`
          : target.itemId === 'stimberry'
          ? `Đã ăn ${def.name} (+${staminaAdd} Thể lực, giảm buồn ngủ, ${waterAdd} Nước)`
          : target.itemId === 'tropical_fruit'
          ? `Đã ăn ${def.name} (+${foodAdd} Thức ăn, +${waterAdd} Nước, +${hpAdd} Máu)`
          : target.itemId === 'bison_milk'
          ? `Đã uống ${def.name} (+${foodAdd} Thức ăn, +${waterAdd} Nước, +${hpAdd} Máu)`
          : target.itemId === 'egg'
          ? `Đã ăn ${def.name} (+${foodAdd} Thức ăn, +${hpAdd} Máu)`
          : target.itemId === 'cooked_meat'
          ? `Đã ăn ${def.name} (+${foodAdd} Thức ăn, +${hpAdd} Máu)`
          : target.itemId === 'narcoberry'
          ? `Đã ăn ${def.name} (+${foodAdd} Thức ăn • hơi buồn ngủ!)`
          : target.itemId === 'raw_meat' || target.itemId === 'raw_fish'
          ? `Đã ăn ${def.name} (+${foodAdd} Thức ăn, +${hpAdd} Máu)`
          : `Đã ăn ${def.name} (+${foodAdd} Thức ăn, +${waterAdd} Nước)`;
    }

    if (
      target.itemId === 'medical_brew' ||
      target.itemId === 'bison_milk' ||
      target.itemId === 'stimulant'
    ) {
      soundManager.playDrink();
    } else {
      soundManager.playEat();
    }

    const nextHpVal =
      hpAdd < 0
        ? Math.max(1, state.stats.hp + hpAdd)
        : Math.max(0, Math.min(state.stats.maxHp, state.stats.hp + hpAdd));

    set({
      items: nextItems,
      hotbar: nextHotbar,
      stats: {
        ...state.stats,
        food: Math.max(0, Math.min(state.stats.maxFood, state.stats.food + foodAdd)),
        water: Math.max(0, Math.min(state.stats.maxWater, state.stats.water + waterAdd)),
        hp: nextHpVal,
        stamina: Math.max(
          0,
          Math.min(state.stats.maxStamina, state.stats.stamina + staminaAdd)
        ),
      },
      autoSaveRequestNonce: state.autoSaveRequestNonce + 1,
      toasts: [
        ...state.toasts,
        makeToast(toastMsg, target.itemId === 'spoiled_meat' ? 'warning' : 'default'),
      ].slice(-6),
    });

    return actualCount;
  },

  useItemBatch: (itemId, requestedCount, targetDinoId) => {
    const req = Math.floor(requestedCount);
    if (req <= 0) return 0;
    if (targetDinoId) {
      return dinoBatchUseHandler ? dinoBatchUseHandler(itemId, req, targetDinoId) : 0;
    }

    const state = get();
    if (state.isDead) return 0;
    const def = ITEMS[itemId];
    if (!def || def.category !== 'consumable' || itemId === 'soothing_balm_x10') return 0;

    if (def.isWaterContainer) {
      const container = state.items.find(
        (it) => it.itemId === itemId && (it.durability ?? 0) > 0
      );
      if (!container) {
        const emptyContainer = state.items.find((it) => it.itemId === itemId);
        return emptyContainer ? get().useItemBatchByUid(emptyContainer.uid, req) : 0;
      }
      return get().useItemBatchByUid(container.uid, req);
    }

    const available = countItemInList(state.items, itemId);
    const actualCount = Math.min(req, available);
    if (actualCount <= 0) return 0;

    // Nếu 1 stack đủ thì ủy quyền trực tiếp cho useItemBatchByUid
    const singleStack = state.items.find(
      (it) => it.itemId === itemId && it.quantity >= actualCount
    );
    if (singleStack) {
      return get().useItemBatchByUid(singleStack.uid, actualCount);
    }

    // Trường hợp tách nhiều stack cùng itemId: trừ dồn 1 lần và cộng dồn chỉ số
    let left = actualCount;
    const removedUids = new Set<string>();
    const nextItems: InventoryItem[] = [];
    for (const it of state.items) {
      if (it.itemId === itemId && left > 0) {
        if (it.quantity > left) {
          nextItems.push({ ...it, quantity: it.quantity - left });
          left = 0;
        } else {
          left -= it.quantity;
          removedUids.add(it.uid);
        }
      } else {
        nextItems.push(it);
      }
    }
    const nextHotbar = state.hotbar.map((entry) =>
      entry && removedUids.has(entry) ? null : entry
    );

    const foodAdd = (def.foodRestore ?? 0) * actualCount;
    const waterAdd = (def.waterRestore ?? 0) * actualCount;
    const hpAdd = (def.hpRestore ?? 0) * actualCount;
    const staminaAdd =
      itemId === 'narcoberry'
        ? -15 * actualCount
        : (def.staminaRestore ?? 0) * actualCount;

    const effects: string[] = [];
    if (foodAdd > 0) effects.push(`+${foodAdd} Thức ăn`);
    else if (foodAdd < 0) effects.push(`${foodAdd} Thức ăn`);
    if (waterAdd > 0) effects.push(`+${waterAdd} Nước`);
    else if (waterAdd < 0) effects.push(`${waterAdd} Nước`);
    if (hpAdd > 0) effects.push(`+${hpAdd} Máu`);
    else if (hpAdd < 0) effects.push(`${hpAdd} Máu`);
    if (staminaAdd > 0) effects.push(`+${staminaAdd} Thể lực`);
    else if (itemId === 'narcoberry') effects.push('buồn ngủ');

    if (itemId === 'medical_brew' || itemId === 'bison_milk' || itemId === 'stimulant') {
      soundManager.playDrink();
    } else {
      soundManager.playEat();
    }

    const nextHpVal =
      hpAdd < 0
        ? Math.max(1, state.stats.hp + hpAdd)
        : Math.max(0, Math.min(state.stats.maxHp, state.stats.hp + hpAdd));

    set({
      items: nextItems,
      hotbar: nextHotbar,
      stats: {
        ...state.stats,
        food: Math.max(0, Math.min(state.stats.maxFood, state.stats.food + foodAdd)),
        water: Math.max(0, Math.min(state.stats.maxWater, state.stats.water + waterAdd)),
        hp: nextHpVal,
        stamina: Math.max(
          0,
          Math.min(state.stats.maxStamina, state.stats.stamina + staminaAdd)
        ),
      },
      autoSaveRequestNonce: state.autoSaveRequestNonce + 1,
      toasts: [
        ...state.toasts,
        makeToast(
          `Đã dùng ${actualCount}x ${def.name}${
            effects.length > 0 ? ` (${effects.join(', ')})` : ''
          }`,
          itemId === 'spoiled_meat' ? 'warning' : 'default'
        ),
      ].slice(-6),
    });
    return actualCount;
  },

  dropItemByUid: (uid, amount) =>
    set((state) => {
      const target = state.items.find((it) => it.uid === uid);
      if (!target) return state;

      const dropCount = amount ? Math.min(amount, target.quantity) : target.quantity;
      const remaining = target.quantity - dropCount;
      const nextItems =
        remaining > 0
          ? state.items.map((it) =>
              it.uid === uid ? { ...it, quantity: remaining } : it
            )
          : state.items.filter((it) => it.uid !== uid);

      const nextHotbar =
        remaining > 0
          ? state.hotbar
          : state.hotbar.map((entry) => (entry === uid ? null : entry));

      return {
        items: nextItems,
        hotbar: nextHotbar,
        toasts: [
          ...state.toasts,
          makeToast(`Đã vứt bỏ ${dropCount} ${ITEMS[target.itemId].name}`),
        ].slice(-6),
      };
    }),

  consumeItemById: (itemId, amount) => {
    const state = get();
    if (countItemInList(state.items, itemId) < amount) return false;

    let left = amount;
    const removedUids = new Set<string>();
    const nextItems: InventoryItem[] = [];

    for (const it of state.items) {
      if (it.itemId === itemId && left > 0) {
        if (it.quantity > left) {
          nextItems.push({ ...it, quantity: it.quantity - left });
          left = 0;
        } else {
          left -= it.quantity;
          removedUids.add(it.uid);
        }
      } else {
        nextItems.push(it);
      }
    }

    const nextHotbar = state.hotbar.map((entry) =>
      entry && removedUids.has(entry) ? null : entry
    );

    set({ items: nextItems, hotbar: nextHotbar });
    return true;
  },

  damageEquippedTool: (amount) =>
    set((state) => {
      if (state.activeHotbarIndex === null) return state;
      const uid = state.hotbar[state.activeHotbarIndex];
      if (!uid) return state;
      const target = state.items.find((it) => it.uid === uid);
      if (!target || target.durability === undefined) return state;
      if (ITEMS[target.itemId].isWaterContainer) return state;

      const nextDurability = target.durability - amount;
      if (nextDurability > 0) {
        return {
          items: state.items.map((it) =>
            it.uid === uid ? { ...it, durability: nextDurability } : it
          ),
        };
      }

      const brokenName = ITEMS[target.itemId].name;
      return {
        items: state.items.filter((it) => it.uid !== uid),
        hotbar: state.hotbar.map((entry) => (entry === uid ? null : entry)),
        isSpyglassZoomed: target.itemId === 'spyglass' ? false : state.isSpyglassZoomed,
        toasts: [
          ...state.toasts,
          makeToast(`${brokenName} đã bị hỏng!`, 'warning'),
        ].slice(-6),
      };
    }),

  getEquippedItem: () => {
    const state = get();
    if (state.activeHotbarIndex === null) return null;
    const uid = state.hotbar[state.activeHotbarIndex];
    if (!uid) return null;
    return state.items.find((it) => it.uid === uid) ?? null;
  },

  gainXp: (amount) =>
    set((state) => {
      if (amount <= 0) return state;
      const scaledAmount = Math.max(
        1,
        Math.round(amount * state.settings.multipliers.xpMultiplier)
      );
      const prog = applyXpGain(
        state.level,
        state.xp,
        state.statPoints,
        state.engramPoints,
        scaledAmount
      );
      return {
        level: prog.level,
        xp: prog.xp,
        nextLevelXp: prog.nextLevelXp,
        statPoints: prog.statPoints,
        engramPoints: prog.engramPoints,
        toasts: [...state.toasts, ...prog.levelUpToasts].slice(-6),
      };
    }),

  spendStatPoint: (stat) => {
    const state = get();
    if (state.statPoints <= 0) return false;

    const nextStats = { ...state.stats };
    let msg = '';
    if (stat === 'hp') {
      nextStats.maxHp += 10;
      nextStats.hp = Math.min(nextStats.maxHp, nextStats.hp + 10);
      msg = 'Đã cộng +10 Máu tối đa';
    } else if (stat === 'stamina') {
      nextStats.maxStamina += 10;
      nextStats.stamina = Math.min(nextStats.maxStamina, nextStats.stamina + 10);
      msg = 'Đã cộng +10 Thể lực tối đa';
    } else if (stat === 'food') {
      nextStats.maxFood += 15;
      nextStats.food = Math.min(nextStats.maxFood, nextStats.food + 15);
      msg = 'Đã cộng +15 Thức ăn tối đa';
    } else if (stat === 'water') {
      nextStats.maxWater += 15;
      nextStats.water = Math.min(nextStats.maxWater, nextStats.water + 15);
      msg = 'Đã cộng +15 Nước uống tối đa';
    } else if (stat === 'weight') {
      nextStats.maxWeight += 30;
      msg = 'Đã cộng +30 Trọng lượng tối đa';
    } else if (stat === 'speed') {
      const curSpd = nextStats.speedMultiplier ?? 1.0;
      if (curSpd >= 1.8) {
        set({
          toasts: [...state.toasts, makeToast('Tốc độ chạy đã đạt giới hạn tối đa (180%)!', 'warning')].slice(-6),
        });
        return false;
      }
      nextStats.speedMultiplier = Number(Math.min(1.8, curSpd + 0.03).toFixed(2));
      msg = `Đã cộng +3% Tốc độ chạy (${Math.round(nextStats.speedMultiplier * 100)}%)`;
    } else {
      nextStats.meleeMultiplier = Number((nextStats.meleeMultiplier + 0.1).toFixed(2));
      msg = 'Đã cộng +10% Sát thương cận chiến';
    }

    set({
      stats: nextStats,
      statPoints: state.statPoints - 1,
      toasts: [...state.toasts, makeToast(msg)].slice(-6),
    });
    return true;
  },

  unlockEngram: (engramId) => {
    const state = get();
    const engram = getEngramById(engramId);
    if (!engram) return false;
    if (state.unlockedEngrams.includes(engramId)) return false;
    if (state.level < engram.requiredLevel) return false;
    if (state.engramPoints < engram.cost) return false;

    set({
      engramPoints: state.engramPoints - engram.cost,
      unlockedEngrams: [...state.unlockedEngrams, engramId],
      toasts: [
        ...state.toasts,
        makeToast(`Đã mở khóa Engram: ${engram.name}`),
      ].slice(-6),
    });
    return true;
  },

  craftRecipe: (recipeId) => {
    return get().craftItemBatch(recipeId, 1) > 0;
  },

  craftItemBatch: (recipeId, requestedCount, stationId) => {
    const req = Math.floor(requestedCount);
    if (req <= 0) return 0;

    if (stationId) {
      return stationCraftBatchHandler
        ? stationCraftBatchHandler(recipeId, req, stationId)
        : 0;
    }

    const state = get();
    const recipe = getRecipeById(recipeId);
    if (!recipe) return 0;
    if (!state.unlockedEngrams.includes(recipe.engramId)) return 0;

    const maxCraftable = getMaxCraftableCount(recipe, state.items, state.stats.water);
    const craftCount = Math.min(req, maxCraftable);
    if (craftCount <= 0) return 0;

    const outDef = ITEMS[recipe.outputItemId];
    const totalOutput = recipe.outputQuantity * craftCount;

    // Kiểm tra sức chứa túi đồ trước khi trừ nguyên liệu đối với vật phẩm không xếp chồng (maxStack === 1)
    if (!outDef.stackable) {
      const freeSlots = Math.max(0, MAX_INVENTORY_SLOTS - state.items.length);
      if (freeSlots < totalOutput) {
        set({
          toasts: [
            ...state.toasts,
            makeToast('Túi đồ không đủ ô trống để chế tạo!', 'warning'),
          ].slice(-6),
        });
        return 0;
      }
    }

    // Tính danh sách nguyên liệu cần trừ cho toàn bộ craftCount trong 1 lượt
    const resolvedConsumption: Array<{ itemId: ItemId; amount: number }> = [];
    for (const ing of recipe.ingredients) {
      const mainOwned = countItemInList(state.items, ing.itemId);
      const mainBatches = Math.min(craftCount, Math.floor(mainOwned / Math.max(1, ing.amount)));
      const remainBatches = craftCount - mainBatches;
      if (mainBatches > 0) {
        resolvedConsumption.push({ itemId: ing.itemId, amount: mainBatches * ing.amount });
      }
      if (remainBatches > 0) {
        if (
          ing.altItemId &&
          ing.altAmount &&
          countItemInList(state.items, ing.altItemId) >= remainBatches * ing.altAmount
        ) {
          resolvedConsumption.push({
            itemId: ing.altItemId,
            amount: remainBatches * ing.altAmount,
          });
        } else {
          return 0;
        }
      }
    }

    const ok = get().completeStationCraftBatch(recipe, craftCount, resolvedConsumption);
    return ok ? craftCount : 0;
  },

  completeStationCraftBatch: (recipe, craftCount, playerConsumptions, stationName) => {
    const state = get();
    if (craftCount <= 0) return false;
    const outDef = ITEMS[recipe.outputItemId];
    const totalOutput = recipe.outputQuantity * craftCount;

    if (!outDef.stackable) {
      const freeSlots = Math.max(0, MAX_INVENTORY_SLOTS - state.items.length);
      if (freeSlots < totalOutput) {
        set({
          toasts: [
            ...state.toasts,
            makeToast('Túi đồ không đủ ô trống để chế tạo!', 'warning'),
          ].slice(-6),
        });
        return false;
      }
    }

    let nextItems = state.items.map((it) => ({ ...it }));
    const removedUids = new Set<string>();

    for (const ing of playerConsumptions) {
      if (ing.amount <= 0) continue;
      let left = ing.amount;
      const updated: InventoryItem[] = [];
      for (const it of nextItems) {
        if (it.itemId === ing.itemId && left > 0) {
          if (it.quantity > left) {
            updated.push({ ...it, quantity: it.quantity - left });
            left = 0;
          } else {
            left -= it.quantity;
            removedUids.add(it.uid);
          }
        } else {
          updated.push(it);
        }
      }
      if (left > 0) return false;
      nextItems = updated;
    }

    const nextHotbar = state.hotbar.map((entry) =>
      entry && removedUids.has(entry) ? null : entry
    );

    soundManager.playCraft();
    if (outDef.stackable) {
      const spoilMax = getItemSpoilTime(recipe.outputItemId);
      const existing = nextItems.find((it) => it.itemId === recipe.outputItemId);
      let itemUid: string;
      if (existing) {
        existing.quantity += totalOutput;
        if (spoilMax !== undefined && existing.spoilRemaining === undefined) {
          existing.spoilRemaining = spoilMax;
        }
        itemUid = existing.uid;
      } else {
        itemUid = nextItemUid(recipe.outputItemId);
        nextItems.push({
          uid: itemUid,
          itemId: recipe.outputItemId,
          quantity: totalOutput,
          ...(spoilMax !== undefined ? { spoilRemaining: spoilMax } : {}),
        });
      }
      if (isEquippableOnHotbar(recipe.outputItemId) && !nextHotbar.includes(itemUid)) {
        const freeSlot = nextHotbar.findIndex((s) => s === null);
        if (freeSlot !== -1) {
          nextHotbar[freeSlot] = itemUid;
        }
      }
    } else {
      for (let i = 0; i < totalOutput; i++) {
        const uid = nextItemUid(recipe.outputItemId);
        nextItems.push({
          uid,
          itemId: recipe.outputItemId,
          quantity: 1,
          durability: outDef.maxDurability,
          maxDurability: outDef.maxDurability,
        });
        if (isEquippableOnHotbar(recipe.outputItemId) || outDef.isWaterContainer) {
          const freeSlot = nextHotbar.findIndex((s) => s === null);
          if (freeSlot !== -1) {
            nextHotbar[freeSlot] = uid;
          }
        }
      }
    }

    const craftXp = Math.max(
      1,
      Math.round(recipe.xpReward * craftCount * state.settings.multipliers.xpMultiplier)
    );
    const prog = applyXpGain(
      state.level,
      state.xp,
      state.statPoints,
      state.engramPoints,
      craftXp
    );

    const qtyText = totalOutput > 1 ? ` x${totalOutput}` : '';
    const stationPrefix = stationName ? `[${stationName}] ` : '';
    const craftToast = makeToast(
      `${stationPrefix}Chế tạo thành công: ${outDef.name}${qtyText} (+${craftXp} XP)`
    );

    set({
      items: nextItems,
      hotbar: nextHotbar,
      ...(recipe.waterCost
        ? {
            stats: {
              ...state.stats,
              water: Math.max(0, state.stats.water - recipe.waterCost * craftCount),
            },
          }
        : {}),
      level: prog.level,
      xp: prog.xp,
      nextLevelXp: prog.nextLevelXp,
      statPoints: prog.statPoints,
      engramPoints: prog.engramPoints,
      autoSaveRequestNonce: state.autoSaveRequestNonce + 1,
      toasts: [...state.toasts, craftToast, ...prog.levelUpToasts].slice(-6),
    });

    return true;
  },

  pushNotice: (text, variant = 'default') =>
    set((state) => ({
      toasts: [...state.toasts, makeToast(text, variant)].slice(-6),
    })),

  eatBerry: () => {
    const state = get();
    const berryItem =
      state.items.find((it) => it.itemId === 'berry') ??
      state.items.find((it) => it.itemId === 'tropical_fruit') ??
      state.items.find((it) => it.itemId === 'stimberry');
    if (!berryItem) return false;
    return get().useItemByUid(berryItem.uid);
  },

  drinkWater: () => {
    const state = get();
    if (state.isDead || !state.isNearWater) return false;

    let refilledCount = 0;
    const nextItems = state.items.map((it) => {
      const def = ITEMS[it.itemId];
      if (def.isWaterContainer && def.maxDurability && (it.durability ?? 0) < def.maxDurability) {
        refilledCount += 1;
        return { ...it, durability: def.maxDurability };
      }
      return it;
    });

    const msg =
      refilledCount > 0
        ? 'Đã uống nước (+35 Nước) & nạp đầy bình nước!'
        : 'Đã uống nước (+35 Nước uống)';

    soundManager.playDrink();
    set({
      items: nextItems,
      stats: {
        ...state.stats,
        water: Math.min(state.stats.maxWater, state.stats.water + 35),
      },
      toasts: [...state.toasts, makeToast(msg)].slice(-6),
    });
    return true;
  },

  pruneToasts: (now) =>
    set((state) => {
      if (state.toasts.length === 0) return state;
      const filtered = state.toasts.filter((t) => now - t.createdAt < 3400);
      if (filtered.length === state.toasts.length) return state;
      return { toasts: filtered };
    }),

  respawn: (mode = 'bed') =>
    set((state) => ({
      stats: {
        ...state.stats,
        hp: state.stats.maxHp,
        stamina: state.stats.maxStamina,
        food: state.stats.maxFood,
        water: state.stats.maxWater,
      },
      isDead: false,
      isSprinting: false,
      isSpyglassZoomed: false,
      isInventoryOpen: false,
      isSettingsOpen: false,
      isWorldMapOpen: false,
      activeDinoModalId: null,
      activeDinoSnapshot: null,
      activeStationId: null,
      activeStationSnapshot: null,
      activeBoatModalId: null,
      activeBoatSnapshot: null,
      activeSupplyDropId: null,
      activeSupplyDropSnapshot: null,
      activeObeliskId: null,
      activeObeliskSnapshot: null,
      activeDungeonModalId: null,
      activeDungeonSnapshot: null,
      ridingDinoId: null,
      riddenDino: null,
      mountedBoatId: null,
      mountedBoatSnapshot: null,
      targetHint: null,
      targetDino: null,
      interactableDino: null,
      interactableBuilding: null,
      interactableBoat: null,
      interactableSupplyDrop: null,
      interactableObelisk: null,
      interactableDungeon: null,
      respawnMode: mode,
      respawnNonce: state.respawnNonce + 1,
    })),
}));

const isDevMode = Boolean(
  (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV
);
if (isDevMode && typeof window !== 'undefined') {
  (window as unknown as { __arkStore?: typeof useGameStore }).__arkStore = useGameStore;
  const params = new URLSearchParams(window.location.search);
  if (params.get('qa') === 'phase39') {
    const st = useGameStore.getState();
    st.gainXp(120);
    st.addResources({ flak_chest: 1, flak_legs: 1, spyglass: 1, cryopod: 1 }, 0);
  }
}

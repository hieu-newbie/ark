import React, { useEffect, useState } from 'react';
import {
  Apple,
  Award,
  Backpack,
  BedDouble,
  Beef,
  Binoculars,
  Biohazard,
  Box,
  Cat,
  Cherry,
  CircleDot,
  DoorOpen,
  Droplets,
  Eye,
  Fish,
  Flame,
  FlaskConical,
  Gem,
  Heart,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  Mountain,
  Package,
  RotateCcw,
  Sailboat,
  Scale,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Ship,
  Skull,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  Sunrise,
  Sunset,
  Swords,
  Thermometer,
  Trees,
  Triangle,
  Trophy,
  Users,
  Wheat,
  WifiOff,
  Wrench,
  Zap,
} from 'lucide-react';
import { DINO_SPECIES } from '../data/dinos';
import { isRangedWeaponItem, ITEMS } from '../data/items';
import { BIOME_CONFIGS } from '../game/BiomeSystem';
import { countItemInList, MAX_LEVEL, MAX_TAMED_DINOS, useGameStore } from '../store/gameStore';
import { ResourceItemKey } from '../types/game';
import { TargetHUD } from './TargetHUD';
import { Minimap } from './WorldMapModal';

interface HUDProps {
  isMobileMode: boolean;
  isCompactMobile?: boolean;
  onOpenMenu: () => void;
  onOpenLobby: () => void;
  onSavePersonalAndReturn: () => void;
  onDismissHostDisconnect: () => void;
  onToggleInventory: () => void;
  onToggleTamedDinos: () => void;
  onToggleWorldMap: () => void;
  onOpenDinoModal: () => void;
  onUseSoothingBalm: () => void;
  onFeedPassiveInteractable: () => void;
  onCaptureCryopod: () => void;
  onInteractBuilding: () => void;
  onDismantleBuilding: () => void;
  onDriveBoat: (boatId: string) => void;
  onOpenBoatModal: () => void;
  onRecoverBoat: (boatId: string) => void;
  onOpenSupplyDrop: () => void;
  onOpenObelisk: () => void;
  onRetreatBoss: () => void;
  onOpenDungeon: () => void;
  onRetreatDungeon: () => void;
  onCookCampfire: () => void;
  onCollectPoop: () => void;
  onDismantleTrap: () => void;
  onReleaseShoulderPet: () => void;
  onRequestLock: () => void;
}

function formatGameClock(hoursFloat: number): string {
  const totalMinutes = Math.floor(hoursFloat * 60) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function getPhaseInfo(hours: number): { label: string; icon: 'sun' | 'sunrise' | 'sunset' | 'moon' } {
  if (hours >= 5.5 && hours < 8) return { label: 'Bình minh', icon: 'sunrise' };
  if (hours >= 8 && hours < 16.5) return { label: 'Ban ngày', icon: 'sun' };
  if (hours >= 16.5 && hours < 19) return { label: 'Hoàng hôn', icon: 'sunset' };
  return { label: 'Ban đêm', icon: 'moon' };
}

export const HUD: React.FC<HUDProps> = ({
  isMobileMode,
  isCompactMobile,
  onOpenMenu,
  onOpenLobby,
  onSavePersonalAndReturn,
  onDismissHostDisconnect,
  onToggleInventory,
  onToggleTamedDinos,
  onToggleWorldMap,
  onOpenDinoModal,
  onUseSoothingBalm,
  onFeedPassiveInteractable,
  onCaptureCryopod,
  onInteractBuilding,
  onDismantleBuilding,
  onDriveBoat,
  onOpenBoatModal,
  onRecoverBoat,
  onOpenSupplyDrop,
  onOpenObelisk,
  onRetreatBoss,
  onOpenDungeon,
  onRetreatDungeon,
  onCookCampfire,
  onCollectPoop,
  onDismantleTrap,
  onReleaseShoulderPet,
  onRequestLock,
}) => {
  const stats = useGameStore((s) => s.stats);
  const items = useGameStore((s) => s.items);
  const hotbar = useGameStore((s) => s.hotbar);
  const activeHotbarIndex = useGameStore((s) => s.activeHotbarIndex);
  const equippedArmor = useGameStore((s) => s.equippedArmor);
  const isSpyglassZoomed = useGameStore((s) => s.isSpyglassZoomed);
  const bowDrawProgress = useGameStore((s) => s.bowDrawProgress);
  const level = useGameStore((s) => s.level);
  const xp = useGameStore((s) => s.xp);
  const nextLevelXp = useGameStore((s) => s.nextLevelXp);
  const statPoints = useGameStore((s) => s.statPoints);
  const engramPoints = useGameStore((s) => s.engramPoints);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const timeOfDay = useGameStore((s) => s.timeOfDay);
  const dayCount = useGameStore((s) => s.dayCount);
  const currentBiome = useGameStore((s) => s.currentBiome);
  const temperatureC = useGameStore((s) => s.temperatureC);
  const tempStatus = useGameStore((s) => s.tempStatus);
  const isWarmByTorch = useGameStore((s) => s.isWarmByTorch);
  const isNearWater = useGameStore((s) => s.isNearWater);
  const isPointerLocked = useGameStore((s) => s.isPointerLocked);
  const isInventoryOpen = useGameStore((s) => s.isInventoryOpen);
  const isWorldMapOpen = useGameStore((s) => s.isWorldMapOpen);
  const isTamedDinosOpen = useGameStore((s) => s.isTamedDinosOpen);
  const tamedDinoCount = useGameStore((s) => s.tamedDinoSummaries.length);
  const isSettingsOpen = useGameStore((s) => s.isSettingsOpen);
  const isLobbyOpen = useGameStore((s) => s.isLobbyOpen);
  const activeDinoModalId = useGameStore((s) => s.activeDinoModalId);
  const activeStationId = useGameStore((s) => s.activeStationId);
  const activeBoatModalId = useGameStore((s) => s.activeBoatModalId);
  const activeSupplyDropId = useGameStore((s) => s.activeSupplyDropId);
  const activeObeliskId = useGameStore((s) => s.activeObeliskId);
  const activeDungeonModalId = useGameStore((s) => s.activeDungeonModalId);
  const activeBossHud = useGameStore((s) => s.activeBossHud);
  const activeDungeonHud = useGameStore((s) => s.activeDungeonHud);
  const sovereignAlertText = useGameStore((s) => s.sovereignAlertText);
  const mpRole = useGameStore((s) => s.mpRole);
  const mpRoomCode = useGameStore((s) => s.mpRoomCode);
  const mpMembers = useGameStore((s) => s.mpMembers);
  const mpHostDisconnected = useGameStore((s) => s.mpHostDisconnected);
  const interactableDino = useGameStore((s) => s.interactableDino);
  const interactablePoop = useGameStore((s) => s.interactablePoop);
  const interactableSupplyDrop = useGameStore((s) => s.interactableSupplyDrop);
  const interactableObelisk = useGameStore((s) => s.interactableObelisk);
  const interactableDungeon = useGameStore((s) => s.interactableDungeon);
  const interactableBoat = useGameStore((s) => s.interactableBoat);
  const interactableBuilding = useGameStore((s) => s.interactableBuilding);
  const interactableTrap = useGameStore((s) => s.interactableTrap);
  const dismantleProgress = useGameStore((s) => s.dismantleProgress);
  const respawnPoint = useGameStore((s) => s.respawnPoint);
  const multipliers = useGameStore((s) => s.settings.multipliers);
  const showFps = useGameStore((s) => s.settings.showFps);
  const fpsLimit = useGameStore((s) => s.settings.fpsLimit);
  const currentFps = useGameStore((s) => s.currentFps);
  const currentFrameMs = useGameStore((s) => s.currentFrameMs);
  const riddenDino = useGameStore((s) => s.riddenDino);
  const mountedBoatSnapshot = useGameStore((s) => s.mountedBoatSnapshot);
  const shoulderPetId = useGameStore((s) => s.shoulderPetId);
  const shoulderPetName = useGameStore((s) => s.shoulderPetName);
  const shoulderPetSpecies = useGameStore((s) => s.shoulderPetSpecies);
  const targetDino = useGameStore((s) => s.targetDino);
  const isDead = useGameStore((s) => s.isDead);
  const targetHint = useGameStore((s) => s.targetHint);
  const toasts = useGameStore((s) => s.toasts);
  const getPlayerWeight = useGameStore((s) => s.getPlayerWeight);
  const getArmorSummary = useGameStore((s) => s.getArmorSummary);

  const toggleCameraMode = useGameStore((s) => s.toggleCameraMode);
  const eatBerry = useGameStore((s) => s.eatBerry);
  const drinkWater = useGameStore((s) => s.drinkWater);
  const respawn = useGameStore((s) => s.respawn);

  const compact = isCompactMobile ?? isMobileMode;

  // Trạng thái Toàn màn hình (Fullscreen) kèm fallback WebKit cho trình duyệt di động
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
  });

  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  const handleToggleFullscreen = () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) {
          void doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          void doc.webkitExitFullscreen();
        }
      } else if (root.requestFullscreen) {
        void root.requestFullscreen();
      } else if (root.webkitRequestFullscreen) {
        void root.webkitRequestFullscreen();
      }
    } catch {
      // Một số trình duyệt iOS Safari hạn chế Fullscreen API ngoài chế độ PWA
    }
  };

  // Tự động ẩn dòng gợi ý khóa chuột sau 10 giây hoặc ngay khi đã khóa chuột
  const [lockHintVisible, setLockHintVisible] = useState(true);
  useEffect(() => {
    if (isPointerLocked) {
      setLockHintVisible(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setLockHintVisible(false);
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [isPointerLocked]);

  const anyModalOpen =
    isInventoryOpen ||
    isWorldMapOpen ||
    isTamedDinosOpen ||
    isSettingsOpen ||
    isLobbyOpen ||
    Boolean(activeDinoModalId) ||
    Boolean(activeStationId) ||
    Boolean(activeBoatModalId) ||
    Boolean(activeSupplyDropId) ||
    Boolean(activeObeliskId) ||
    Boolean(activeDungeonModalId);
  const hasCustomMult =
    multipliers.harvestRate !== 1 ||
    multipliers.tamingSpeed !== 1 ||
    multipliers.xpMultiplier !== 1 ||
    multipliers.foodWaterDrain !== 1;
  const phase = getPhaseInfo(timeOfDay);
  const biomeName = BIOME_CONFIGS[currentBiome].shortName;
  const unspentPoints = statPoints + engramPoints;
  const xpPct = level >= MAX_LEVEL ? 100 : Math.min(100, Math.round((xp / nextLevelXp) * 100));

  const currentWeight = getPlayerWeight();
  const armorSummary = getArmorSummary();
  const hasArmorEquipped = Boolean(equippedArmor.chest || equippedArmor.legs);
  const activeUid = activeHotbarIndex !== null ? hotbar[activeHotbarIndex] : null;
  const equippedItem = activeUid ? items.find((it) => it.uid === activeUid) ?? null : null;
  const isHoldingRanged = Boolean(equippedItem && isRangedWeaponItem(equippedItem.itemId));
  const isMountedAiming = Boolean(riddenDino && isHoldingRanged);
  const holdingEmptyCryopod = equippedItem?.itemId === 'cryopod';
  const holdingSoothingBalm = equippedItem?.itemId === 'soothing_balm_x10';
  const balmOwnedCount = countItemInList(items, 'soothing_balm_x10');
  const interactableIsWildTameable = Boolean(
    interactableDino &&
      !interactableDino.tamed &&
      !interactableDino.isUnclaimed &&
      !interactableDino.isAlpha &&
      (interactableDino.aiState === 'unconscious' || interactableDino.tameType === 'passive')
  );
  const interactableIsWildPassive = Boolean(
    interactableDino &&
      !interactableDino.tamed &&
      !interactableDino.isUnclaimed &&
      !interactableDino.isAlpha &&
      interactableDino.aiState !== 'unconscious' &&
      interactableDino.tameType === 'passive'
  );
  const holdingPassiveFood = Boolean(
    interactableIsWildPassive &&
      interactableDino &&
      equippedItem &&
      interactableDino.acceptedFoods.includes(equippedItem.itemId)
  );
  const isEncumbered = currentWeight > stats.maxWeight;
  const weightPct = Math.min(100, (currentWeight / stats.maxWeight) * 100);

  const displayedStamina = riddenDino ? riddenDino.stamina : stats.stamina;
  const displayedMaxStamina = riddenDino ? riddenDino.maxStamina : stats.maxStamina;

  const statItems = [
    {
      key: 'hp',
      label: 'Máu',
      value: stats.hp,
      max: stats.maxHp,
      barClass: 'bg-rose-500',
      iconClass: 'text-rose-400',
      icon: Heart,
      warn: stats.hp < 30,
    },
    {
      key: 'stamina',
      label: riddenDino ? 'Thể lực thú' : 'Thể lực',
      value: displayedStamina,
      max: displayedMaxStamina,
      barClass: riddenDino ? 'bg-emerald-400' : 'bg-amber-400',
      iconClass: riddenDino ? 'text-emerald-300' : 'text-amber-300',
      icon: Zap,
      warn: displayedStamina < 20,
    },
    {
      key: 'food',
      label: 'Thức ăn',
      value: stats.food,
      max: stats.maxFood,
      barClass: 'bg-orange-400',
      iconClass: 'text-orange-300',
      icon: Apple,
      warn: stats.food < 25,
    },
    {
      key: 'water',
      label: 'Nước',
      value: stats.water,
      max: stats.maxWater,
      barClass: 'bg-sky-400',
      iconClass: 'text-sky-300',
      icon: Droplets,
      warn: stats.water < 25,
    },
  ];

  const resourceItems: Array<{
    key: ResourceItemKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    color: string;
  }> = [
    { key: 'wood', label: 'Gỗ', icon: Trees, color: 'text-amber-400' },
    { key: 'thatch', label: 'Rơm', icon: Wheat, color: 'text-yellow-300' },
    { key: 'stone', label: 'Đá', icon: Mountain, color: 'text-slate-300' },
    { key: 'flint', label: 'Đá lửa', icon: Sparkles, color: 'text-orange-300' },
    { key: 'fiber', label: 'Sợi', icon: Sprout, color: 'text-emerald-400' },
    { key: 'berry', label: 'Quả', icon: Cherry, color: 'text-rose-400' },
  ];

  const metalCount = countItemInList(items, 'metal');
  const charcoalCount = countItemInList(items, 'charcoal');
  const fishCount = countItemInList(items, 'raw_fish');
  const berryCount = countItemInList(items, 'berry');
  const stimberryCount = countItemInList(items, 'stimberry');
  const tropicalFruitCount = countItemInList(items, 'tropical_fruit');
  const totalEdibleFruitCount = berryCount + stimberryCount + tropicalFruitCount;
  const narcoCount = countItemInList(items, 'narcoberry');
  const meatCount = countItemInList(items, 'raw_meat');
  const cookedMeatCount = countItemInList(items, 'cooked_meat');
  const spoiledCount = countItemInList(items, 'spoiled_meat');
  const poopCount = countItemInList(items, 'dino_poop');
  const narcoticCount = countItemInList(items, 'poison_narcotic');
  const hideCount = countItemInList(items, 'hide');
  const trophyCount = countItemInList(items, 'alpha_trophy');
  const hasTarget = Boolean(targetHint || targetDino);

  return (
    <div
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
      className="pointer-events-none fixed inset-0 z-20 select-none"
    >
      {/* Khung kính Ống nhòm phóng đại 3x (tầm soi 80m) */}
      {isSpyglassZoomed && !isDead && !anyModalOpen && (
        <div
          className="pointer-events-none fixed inset-0 -z-10 flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at center, transparent 28%, rgba(2,6,23,0.45) 48%, rgba(2,6,23,0.92) 68%)',
          }}
        >
          <div className="relative h-[64vmin] w-[64vmin] rounded-full border-2 border-amber-300/60 shadow-[0_0_40px_rgba(251,191,36,0.2)]">
            <div className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-amber-300/30" />
            <div className="absolute top-1/2 left-0 right-0 h-px -translate-y-1/2 bg-amber-300/30" />
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full border border-amber-300/50 bg-slate-950/80 px-3 py-1 text-[11px] font-bold text-amber-200 whitespace-nowrap">
              <Binoculars className="w-3.5 h-3.5 text-amber-300" />
              <span>
                Ống nhòm 3x • Tầm soi 80m
                {targetDino ? ` • ${targetDino.distance}m` : ''}
              </span>
            </div>
          </div>
        </div>
      )}
      {/* Thanh trên cùng: trên Mobile gom thành 1 hàng gọn duy nhất (cao <= 32px), ẩn thanh tài nguyên hàng 2 */}
      {compact ? (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="pointer-events-auto flex items-center gap-1 flex-nowrap overflow-x-auto px-2 py-1"
        >
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Mở Cài đặt"
            title="Cài đặt, Lưu game & Multiplier"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-slate-950/78 text-slate-100 backdrop-blur-md active:scale-95 transition cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>

          {mpRole !== 'solo' && mpRoomCode && (
            <button
              type="button"
              onClick={onOpenLobby}
              title="Mở sảnh Co-op"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-sky-400/60 bg-sky-500/25 px-2 py-1 text-[11px] font-extrabold text-sky-100 backdrop-blur-md active:scale-95 transition cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-sky-300" />
              <span className="font-mono">{mpRoomCode}</span>
              <span className="text-[10px] text-emerald-300 tabular-nums">{mpMembers.length}/4</span>
            </button>
          )}

          {showFps && (
            <div
              title={`Tốc độ khung hình thực tế & thời gian xử lý mỗi khung hình (Giới hạn ${fpsLimit} FPS)`}
              className={`inline-flex h-8 shrink-0 items-center rounded-lg border px-2 py-1 text-[10px] font-black font-mono tabular-nums whitespace-nowrap backdrop-blur-md ${
                currentFps >= fpsLimit - 6
                  ? 'border-emerald-400/55 bg-slate-950/80 text-emerald-300'
                  : currentFps >= 26
                  ? 'border-amber-400/55 bg-slate-950/80 text-amber-300'
                  : 'border-rose-400/60 bg-slate-950/80 text-rose-300'
              }`}
            >
              {currentFps} FPS • {currentFrameMs}ms
            </div>
          )}

          <div className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-slate-950/75 px-2 py-1 text-[11px] font-bold text-white backdrop-blur-md whitespace-nowrap tabular-nums">
            {phase.icon === 'sun' && <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
            {phase.icon === 'sunrise' && <Sunrise className="w-3.5 h-3.5 text-orange-300 shrink-0" />}
            {phase.icon === 'sunset' && <Sunset className="w-3.5 h-3.5 text-rose-300 shrink-0" />}
            {phase.icon === 'moon' && <Moon className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
            <span>
              N{dayCount} • {formatGameClock(timeOfDay)}
            </span>
          </div>

          <div
            className={`flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold backdrop-blur-md whitespace-nowrap tabular-nums ${
              tempStatus === 'cold'
                ? 'border-sky-400/70 bg-sky-950/85 text-sky-100'
                : tempStatus === 'hot'
                ? 'border-orange-400/70 bg-orange-950/85 text-orange-100'
                : isWarmByTorch
                ? 'border-amber-400/65 bg-amber-950/80 text-amber-100'
                : 'border-white/15 bg-slate-950/75 text-slate-100'
            }`}
          >
            {tempStatus === 'cold' ? (
              <Snowflake className="w-3.5 h-3.5 text-sky-300 animate-pulse shrink-0" />
            ) : tempStatus === 'hot' ? (
              <Flame className="w-3.5 h-3.5 text-orange-400 animate-pulse shrink-0" />
            ) : isWarmByTorch ? (
              <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : (
              <Thermometer className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            )}
            <span>
              {biomeName} {temperatureC}°C
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleInventory}
            title="Mở Túi đồ / Chế tạo / Engram"
            className={`relative flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold backdrop-blur-md active:scale-95 transition cursor-pointer whitespace-nowrap ${
              unspentPoints > 0
                ? 'border-amber-400/75 bg-amber-500/25 text-amber-100'
                : 'border-white/15 bg-slate-950/75 text-slate-100'
            }`}
          >
            <Backpack className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span>Túi đồ</span>
            {unspentPoints > 0 && (
              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-black text-slate-950 animate-pulse">
                {unspentPoints}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTamedDinos}
            title={`Quản lý đàn thú (${tamedDinoCount}/${MAX_TAMED_DINOS})`}
            className={`flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold backdrop-blur-md active:scale-95 transition cursor-pointer whitespace-nowrap tabular-nums ${
              tamedDinoCount >= MAX_TAMED_DINOS
                ? 'border-rose-400/80 bg-rose-500/25 text-rose-100'
                : tamedDinoCount > 0
                ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100'
                : 'border-white/15 bg-slate-950/75 text-slate-100'
            }`}
          >
            <span className="text-xs leading-none" aria-hidden="true">
              🦖
            </span>
            <span>
              {tamedDinoCount}/{MAX_TAMED_DINOS}
            </span>
          </button>

          {!riddenDino && !mountedBoatSnapshot && (
            <button
              type="button"
              onClick={toggleCameraMode}
              title="Đổi góc nhìn 1P/3P"
              className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-slate-950/75 px-2 py-1 text-[11px] font-bold text-slate-100 backdrop-blur-md active:scale-95 transition cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>{cameraMode === 'first' ? '1P' : '3P'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Bật toàn màn hình'}
            title={isFullscreen ? 'Thoát toàn màn hình' : 'Bật toàn màn hình (ẩn thanh địa chỉ)'}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border backdrop-blur-md active:scale-95 transition cursor-pointer ${
              isFullscreen
                ? 'border-emerald-400/75 bg-emerald-500/25 text-emerald-200'
                : 'border-white/20 bg-slate-950/78 text-slate-100 hover:bg-slate-900'
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      ) : (
      <div className="flex flex-wrap items-start justify-between gap-1.5 sm:gap-2 p-2 sm:p-3.5">
        {/* Góc trên trái */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="pointer-events-auto flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            onClick={onOpenMenu}
            title="Mở Cài đặt, Lưu game & Multiplier (ESC)"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/65 text-slate-200 backdrop-blur-md hover:bg-slate-900/85 active:scale-95 transition cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>

          {mpRole !== 'solo' && mpRoomCode && (
            <button
              type="button"
              onClick={onOpenLobby}
              title="Mở sảnh Chơi chung Co-op"
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-xl border border-sky-400/60 bg-sky-500/20 hover:bg-sky-500/35 px-2.5 py-1 text-xs font-extrabold text-sky-100 backdrop-blur-md active:scale-95 transition cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-sky-300" />
              <span className="font-mono tracking-wider">{mpRoomCode}</span>
              <span className="rounded bg-slate-950/60 px-1.5 py-0.5 text-[10px] text-emerald-300 tabular-nums">
                {mpMembers.length}/4
              </span>
            </button>
          )}

          {showFps && (
            <div
              title={`Tốc độ khung hình thực tế & thời gian xử lý mỗi khung hình (Giới hạn ${fpsLimit} FPS)`}
              className={`inline-flex items-center gap-1 rounded-xl border px-2 py-1 text-[11px] font-black font-mono tabular-nums whitespace-nowrap backdrop-blur-md ${
                currentFps >= fpsLimit - 6
                  ? 'border-emerald-400/55 bg-slate-950/75 text-emerald-300'
                  : currentFps >= 26
                  ? 'border-amber-400/55 bg-slate-950/75 text-amber-300'
                  : 'border-rose-400/60 bg-slate-950/75 text-rose-300'
              }`}
            >
              <span>
                {currentFps} FPS • {currentFrameMs}ms
              </span>
              <span className="text-[9px] font-bold text-slate-400">/{fpsLimit}</span>
            </div>
          )}

          {hasCustomMult && (
            <button
              type="button"
              onClick={onOpenMenu}
              title="Hệ số Multiplier đang bật — Bấm để điều chỉnh"
              className="hidden sm:inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-[11px] font-extrabold text-amber-200 backdrop-blur-md hover:bg-amber-500/25 transition cursor-pointer tabular-nums"
            >
              <span>
                H{multipliers.harvestRate}x • T{multipliers.tamingSpeed}x • XP{multipliers.xpMultiplier}x
              </span>
            </button>
          )}

          <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/65 px-2.5 py-1.5 text-xs backdrop-blur-md">
            {phase.icon === 'sun' && <Sun className="w-4 h-4 text-amber-300" />}
            {phase.icon === 'sunrise' && <Sunrise className="w-4 h-4 text-orange-300" />}
            {phase.icon === 'sunset' && <Sunset className="w-4 h-4 text-rose-300" />}
            {phase.icon === 'moon' && <Moon className="w-4 h-4 text-sky-300" />}
            <div className="leading-tight">
              <div className="font-bold text-white tabular-nums">
                Ngày {dayCount} • {formatGameClock(timeOfDay)}
              </div>
              <div className="text-[10px] text-slate-300">{phase.label}</div>
            </div>
          </div>

          {/* Tên vùng Quần xã + Nhiệt độ (°C) */}
          <div
            title={
              tempStatus === 'cold'
                ? 'Trời giá lạnh (<5°C): Đói nhanh x1.5 — Cầm Ngọn đuốc để sưởi ấm!'
                : tempStatus === 'hot'
                ? 'Trời nắng nóng (>38°C): Khát nhanh x1.5!'
                : isWarmByTorch
                ? 'Ngọn đuốc đang sưởi ấm cho bạn!'
                : `Quần xã hiện tại: ${BIOME_CONFIGS[currentBiome].name}`
            }
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs backdrop-blur-md ${
              tempStatus === 'cold'
                ? 'border-sky-400/70 bg-sky-950/80 text-sky-100'
                : tempStatus === 'hot'
                ? 'border-orange-400/70 bg-orange-950/80 text-orange-100'
                : isWarmByTorch
                ? 'border-amber-400/65 bg-amber-950/75 text-amber-100'
                : 'border-white/15 bg-slate-950/65 text-slate-100'
            }`}
          >
            {tempStatus === 'cold' ? (
              <Snowflake className="w-4 h-4 text-sky-300 animate-pulse shrink-0" />
            ) : tempStatus === 'hot' ? (
              <Flame className="w-4 h-4 text-orange-400 animate-pulse shrink-0" />
            ) : isWarmByTorch ? (
              <Flame className="w-4 h-4 text-amber-300 shrink-0" />
            ) : (
              <Thermometer className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            )}
            <div className="leading-tight">
              <div className="font-bold tabular-nums whitespace-nowrap">
                {biomeName} • {temperatureC}°C
              </div>
              <div className="text-[10px] opacity-85 whitespace-nowrap">
                {tempStatus === 'cold'
                  ? 'Lạnh • Đói x1.5 (Cầm Đuốc)'
                  : tempStatus === 'hot'
                  ? 'Nóng • Khát x1.5'
                  : isWarmByTorch
                  ? 'Đuốc sưởi ấm'
                  : 'Nhiệt độ ổn định'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleInventory}
            title="Mở Túi đồ / Chế tạo / Engram / Bách khoa (Phím I hoặc Tab)"
            className={`relative flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold backdrop-blur-md active:scale-95 transition cursor-pointer ${
              unspentPoints > 0
                ? 'border-amber-400/70 bg-amber-500/25 text-amber-100 hover:bg-amber-500/35'
                : 'border-white/15 bg-slate-950/65 text-slate-100 hover:bg-slate-900/85'
            }`}
          >
            <Backpack className="w-4 h-4 text-emerald-300" />
            <span>{isMobileMode ? 'Túi đồ' : 'Túi đồ (I)'}</span>
            {unspentPoints > 0 && (
              <span className="ml-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-black text-slate-950 animate-pulse">
                {unspentPoints}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTamedDinos}
            title={`Quản lý đàn thú đã thuần hóa (${tamedDinoCount}/${MAX_TAMED_DINOS}), định vị & gọi về (Phím P)`}
            className={`relative flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold backdrop-blur-md active:scale-95 transition cursor-pointer ${
              tamedDinoCount >= MAX_TAMED_DINOS
                ? 'border-rose-400/80 bg-rose-500/25 text-rose-100 hover:bg-rose-500/35'
                : tamedDinoCount >= MAX_TAMED_DINOS - 5
                ? 'border-orange-400/75 bg-orange-500/25 text-orange-100 hover:bg-orange-500/35'
                : tamedDinoCount > 0
                ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                : 'border-white/15 bg-slate-950/65 text-slate-100 hover:bg-slate-900/85'
            }`}
          >
            <span className="text-sm leading-none" aria-hidden="true">
              🦖
            </span>
            <span>{isMobileMode ? 'Thú' : 'Thú (P)'}</span>
            <span
              className={`ml-0.5 flex h-4 min-w-[26px] items-center justify-center rounded-full px-1.5 text-[10px] font-black tabular-nums ${
                tamedDinoCount >= MAX_TAMED_DINOS
                  ? 'bg-rose-500 text-white'
                  : tamedDinoCount >= MAX_TAMED_DINOS - 5
                  ? 'bg-orange-400 text-slate-950'
                  : tamedDinoCount > 0
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-white/15 text-slate-300'
              }`}
            >
              {tamedDinoCount}/{MAX_TAMED_DINOS}
            </span>
          </button>

          {!isMobileMode && !riddenDino && !mountedBoatSnapshot && (
            <button
              type="button"
              onClick={toggleCameraMode}
              title="Đổi góc nhìn (Phím V)"
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/65 px-2.5 py-1.5 text-xs font-semibold text-slate-200 backdrop-blur-md hover:bg-slate-900/85 active:scale-95 transition cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-emerald-300" />
              <span>{cameraMode === 'first' ? 'Góc nhìn 1 (V)' : 'Góc nhìn 3 (V)'}</span>
            </button>
          )}
        </div>

        {/* Góc trên phải: Tài nguyên nhanh */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="pointer-events-auto flex flex-wrap items-center justify-end gap-1 rounded-2xl border border-white/15 bg-slate-950/65 px-2 py-1.5 backdrop-blur-md"
        >
          {resourceItems.map((res) => {
            const Icon = res.icon;
            const isBerry = res.key === 'berry';
            const qty = isBerry ? totalEdibleFruitCount : countItemInList(items, res.key);
            const canEat = isBerry && qty > 0;

            if (isBerry) {
              return (
                <button
                  key={res.key}
                  type="button"
                  onClick={() => eatBerry()}
                  disabled={!canEat}
                  title={`Tổng hoa quả ăn được: ${totalEdibleFruitCount} (Quả mọng: ${berryCount} • Quả kích thích: ${stimberryCount} • Trái cây nhiệt đới: ${tropicalFruitCount}) • Bấm ăn nhanh hoặc phím [F]`}
                  className={`flex items-center gap-1 rounded-xl border px-2 py-1 text-xs transition ${
                    canEat
                      ? 'border-rose-400/50 bg-rose-500/20 text-white hover:bg-rose-500/35 active:scale-95 cursor-pointer'
                      : 'border-white/5 bg-white/5 text-slate-400 cursor-default'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${res.color}`} />
                  <span className="hidden md:inline text-[11px] text-slate-200">{res.label}</span>
                  <span className="font-bold tabular-nums">{qty}</span>
                </button>
              );
            }

            return (
              <div
                key={res.key}
                title={res.label}
                className="flex items-center gap-1 rounded-xl border border-white/5 bg-white/5 px-2 py-1 text-xs text-slate-100"
              >
                <Icon className={`w-3.5 h-3.5 ${res.color}`} />
                <span className="hidden xl:inline text-[11px] text-slate-300">{res.label}</span>
                <span className="font-bold tabular-nums">{qty}</span>
              </div>
            );
          })}

          {metalCount > 0 && (
            <div
              title="Kim loại"
              className="flex items-center gap-1 rounded-xl border border-yellow-400/40 bg-yellow-500/15 px-2 py-1 text-xs text-yellow-200"
            >
              <Gem className="w-3.5 h-3.5 text-yellow-300" />
              <span className="font-bold tabular-nums">{metalCount}</span>
            </div>
          )}

          {charcoalCount > 0 && (
            <div
              title="Than củi"
              className="flex items-center gap-1 rounded-xl border border-orange-500/40 bg-orange-950/40 px-2 py-1 text-xs text-orange-200"
            >
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              <span className="font-bold tabular-nums">{charcoalCount}</span>
            </div>
          )}

          {cookedMeatCount > 0 && (
            <div
              title="Thịt chín"
              className="flex items-center gap-1 rounded-xl border border-orange-400/40 bg-orange-500/20 px-2 py-1 text-xs text-orange-200"
            >
              <Beef className="w-3.5 h-3.5 text-orange-300" />
              <span className="font-bold tabular-nums">{cookedMeatCount}</span>
            </div>
          )}

          {fishCount > 0 && (
            <div
              title="Thịt cá"
              className="flex items-center gap-1 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-2 py-1 text-xs text-cyan-200"
            >
              <Fish className="w-3.5 h-3.5 text-cyan-300" />
              <span className="font-bold tabular-nums">{fishCount}</span>
            </div>
          )}

          {narcoCount > 0 && (
            <div
              title="Quả gây mê"
              className="flex items-center gap-1 rounded-xl border border-purple-400/30 bg-purple-500/15 px-2 py-1 text-xs text-purple-200"
            >
              <Cherry className="w-3.5 h-3.5 text-purple-400" />
              <span className="font-bold tabular-nums">{narcoCount}</span>
            </div>
          )}

          {stimberryCount > 0 && (
            <div
              title="Quả kích thích (+25 Thể lực, -5 Nước)"
              className="flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-xs text-amber-200"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span className="font-bold tabular-nums">{stimberryCount}</span>
            </div>
          )}

          {tropicalFruitCount > 0 && (
            <div
              title="Dừa & Trái cây nhiệt đới (+20 Thức ăn, +20 Nước)"
              className="flex items-center gap-1 rounded-xl border border-lime-400/35 bg-lime-500/15 px-2 py-1 text-xs text-lime-200"
            >
              <Apple className="w-3.5 h-3.5 text-lime-300" />
              <span className="font-bold tabular-nums">{tropicalFruitCount}</span>
            </div>
          )}

          {meatCount > 0 && (
            <div
              title="Thịt sống"
              className="flex items-center gap-1 rounded-xl border border-red-400/30 bg-red-500/15 px-2 py-1 text-xs text-red-200"
            >
              <Beef className="w-3.5 h-3.5 text-red-400" />
              <span className="font-bold tabular-nums">{meatCount}</span>
            </div>
          )}

          {spoiledCount > 0 && (
            <div
              title="Thịt thối"
              className="flex items-center gap-1 rounded-xl border border-lime-400/35 bg-lime-500/15 px-2 py-1 text-xs text-lime-200"
            >
              <Biohazard className="w-3.5 h-3.5 text-lime-400" />
              <span className="font-bold tabular-nums">{spoiledCount}</span>
            </div>
          )}

          {poopCount > 0 && (
            <div
              title="Phân khủng long"
              className="flex items-center gap-1 rounded-xl border border-amber-600/45 bg-amber-900/35 px-2 py-1 text-xs text-amber-200"
            >
              <CircleDot className="w-3.5 h-3.5 text-amber-500" />
              <span className="font-bold tabular-nums">{poopCount}</span>
            </div>
          )}

          {narcoticCount > 0 && (
            <div
              title="Thuốc độc gây mê"
              className="flex items-center gap-1 rounded-xl border border-fuchsia-400/40 bg-fuchsia-500/20 px-2 py-1 text-xs text-fuchsia-200"
            >
              <FlaskConical className="w-3.5 h-3.5 text-fuchsia-300" />
              <span className="font-bold tabular-nums">{narcoticCount}</span>
            </div>
          )}

          {hideCount > 0 && (
            <div
              title="Da thú"
              className="flex items-center gap-1 rounded-xl border border-amber-400/30 bg-amber-500/15 px-2 py-1 text-xs text-amber-200"
            >
              <Shield className="w-3.5 h-3.5 text-amber-300" />
              <span className="font-bold tabular-nums">{hideCount}</span>
            </div>
          )}

          {trophyCount > 0 && (
            <div
              title="Huy hiệu Alpha"
              className="flex items-center gap-1 rounded-xl border border-rose-400/50 bg-rose-500/20 px-2 py-1 text-xs text-rose-200"
            >
              <Trophy className="w-3.5 h-3.5 text-rose-400" />
              <span className="font-bold tabular-nums">{trophyCount}</span>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Bố cục Mobile tách biệt hoàn toàn: Bảng chỉ số góc trên trái (165px, top-11 left-2) & Minimap 80x80px góc trên phải (top-11 right-2) */}
      {compact && !anyModalOpen && !isDead && (
        <>
          <div
            style={{
              top: 'calc(44px + env(safe-area-inset-top, 0px))',
              left: 'calc(8px + env(safe-area-inset-left, 0px))',
            }}
            className="pointer-events-none fixed z-20 w-[165px] rounded-xl border border-white/15 bg-slate-950/82 p-1.5 backdrop-blur-md shadow-xl grid grid-cols-2 gap-x-2 gap-y-1"
          >
            {riddenDino && (
              <div className="col-span-2 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-[10px] leading-none mb-0.5">
                    <span className="font-bold text-emerald-300 truncate">{riddenDino.displayName}</span>
                    <span className="font-bold text-emerald-200 tabular-nums">
                      {riddenDino.hp}/{riddenDino.maxHp}
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-150"
                      style={{
                        width: `${Math.max(0, Math.min(100, (riddenDino.hp / riddenDino.maxHp) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="col-span-2 flex items-center gap-1">
              <Award className="w-3 h-3 text-emerald-400 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-[10px] leading-none mb-0.5">
                  <span className="font-bold text-emerald-300 flex items-center gap-1">
                    <span>Lv.{level}/{MAX_LEVEL}</span>
                    {hasArmorEquipped && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/25 px-1 text-[9px] font-extrabold text-sky-200">
                        <Shield className="w-2.5 h-2.5" />
                        {armorSummary.totalArmor}
                      </span>
                    )}
                  </span>
                  <span className="text-slate-300 tabular-nums text-[9px]">
                    {level >= MAX_LEVEL
                      ? 'MAX LEVEL'
                      : `${xp.toLocaleString('vi-VN')}/${nextLevelXp.toLocaleString('vi-VN')}`}
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-300 transition-all duration-200"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
              </div>
            </div>

            {statItems.map((item) => {
              const Icon = item.icon;
              const pct = Math.max(0, Math.min(100, (item.value / item.max) * 100));
              return (
                <div key={item.key} className="flex items-center gap-1">
                  <Icon
                    className={`w-3 h-3 shrink-0 ${item.iconClass} ${
                      item.warn ? 'animate-pulse' : ''
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-[10px] leading-none mb-0.5">
                      <span className="font-medium text-slate-200 truncate">{item.label}</span>
                      <span
                        className={`font-bold tabular-nums ${
                          item.warn ? 'text-rose-300' : 'text-slate-200'
                        }`}
                      >
                        {Math.ceil(item.value)}
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                      <div
                        className={`h-full rounded-full transition-all duration-150 ${item.barClass}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="col-span-2 flex items-center gap-1">
              <Scale
                className={`w-3 h-3 shrink-0 ${
                  isEncumbered ? 'text-rose-400 animate-pulse' : 'text-indigo-300'
                }`}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-[10px] leading-none mb-0.5">
                  <span className="font-medium text-slate-200 truncate">
                    Nặng{shoulderPetId ? ' (-50%)' : ''}
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      isEncumbered ? 'text-rose-400' : 'text-slate-200'
                    }`}
                  >
                    {currentWeight}/{stats.maxWeight}
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${
                      isEncumbered ? 'bg-rose-500' : 'bg-indigo-400'
                    }`}
                    style={{ width: `${weightPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Minimap 80x80px cố định góc trên phải (top-11 right-2), tách hoàn toàn cụm nút cảm ứng nửa dưới */}
          <div
            style={{
              top: 'calc(44px + env(safe-area-inset-top, 0px))',
              right: 'calc(8px + env(safe-area-inset-right, 0px))',
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="pointer-events-auto fixed z-20 flex flex-col items-end gap-1"
          >
            <Minimap onOpenMap={onToggleWorldMap} compact />

            {shoulderPetId && (
              <button
                type="button"
                onClick={onReleaseShoulderPet}
                title="Thả thú vai"
                className="flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-950/85 px-2 py-0.5 text-[9px] font-bold text-amber-200 shadow backdrop-blur-md cursor-pointer"
              >
                <Cat className="w-3 h-3 text-amber-300" />
                <span>Thả vai</span>
              </button>
            )}

            {isEncumbered && (
              <div className="flex items-center gap-1 rounded-full border border-rose-500/70 bg-rose-950/90 px-2 py-0.5 text-[9px] font-bold text-rose-200 shadow animate-pulse">
                <Scale className="w-3 h-3 text-rose-400" />
                <span>Quá tải!</span>
              </div>
            )}
          </div>

          {/* Thanh Máu Hầm Ngục Cổ Đại trên Mobile */}
          {activeDungeonHud && !activeBossHud && (
            <div
              style={{ top: 'calc(44px + env(safe-area-inset-top, 0px))' }}
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-20 w-[262px] rounded-2xl border-2 border-amber-400/85 bg-slate-950/92 px-2.5 py-1.5 shadow-2xl backdrop-blur-md space-y-1"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="min-w-0">
                  <div className="text-[11px] font-black text-amber-300 truncate">
                    {activeDungeonHud.stageTitle}
                  </div>
                  <div className="text-[9px] text-slate-200 font-semibold truncate">
                    Còn {activeDungeonHud.enemiesRemaining} kẻ địch • {activeDungeonHud.alliedDinoCount} thú đồng minh
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="rounded bg-amber-500/20 border border-amber-400/50 px-1.5 py-0.5 text-[10px] font-mono font-extrabold text-amber-200 tabular-nums">
                    {Math.floor(activeDungeonHud.timeRemainingSec / 60)}:
                    {String(activeDungeonHud.timeRemainingSec % 60).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={onRetreatDungeon}
                    className="rounded bg-white/10 border border-white/20 px-1.5 py-0.5 text-[9px] font-bold text-slate-200 cursor-pointer"
                  >
                    Rút
                  </button>
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800 border border-amber-400/50">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-red-600 via-orange-500 to-amber-300 transition-all duration-150"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, (activeDungeonHud.bossHp / Math.max(1, activeDungeonHud.bossMaxHp)) * 100)
                    )}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[9px] font-bold tabular-nums text-amber-200">
                <span>
                  {activeDungeonHud.bossHp.toLocaleString('vi-VN')}/{activeDungeonHud.bossMaxHp.toLocaleString('vi-VN')} HP
                </span>
                <span>{Math.ceil((activeDungeonHud.bossHp / Math.max(1, activeDungeonHud.bossMaxHp)) * 100)}%</span>
              </div>
              {activeDungeonHud.seismicWarning && (
                <div className="rounded-lg bg-orange-600/45 border border-amber-300 px-1.5 py-0.5 text-[9px] font-black text-white text-center animate-pulse">
                  {activeDungeonHud.seismicWarning}
                </div>
              )}
            </div>
          )}

          {/* Thanh Máu Boss trên Mobile (đặt gọn top-11 giữa màn hình) */}
          {activeBossHud && (
            <div
              style={{ top: 'calc(44px + env(safe-area-inset-top, 0px))' }}
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-20 w-[250px] rounded-2xl border-2 border-rose-400/80 bg-slate-950/90 px-2.5 py-1.5 shadow-2xl backdrop-blur-md space-y-1"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="min-w-0">
                  <div className="text-[11px] font-black text-white truncate">
                    {activeBossHud.name}
                  </div>
                  <div className="text-[9px] text-amber-200 font-semibold truncate">
                    {activeBossHud.phaseLabel} • {activeBossHud.alliedDinosAlive}/
                    {activeBossHud.alliedDinosTotal} thú
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="rounded bg-amber-500/20 border border-amber-400/50 px-1.5 py-0.5 text-[10px] font-mono font-extrabold text-amber-200 tabular-nums">
                    {Math.floor(activeBossHud.timeRemainingSec / 60)}:
                    {String(activeBossHud.timeRemainingSec % 60).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={onRetreatBoss}
                    className="rounded bg-white/10 border border-white/20 px-1.5 py-0.5 text-[9px] font-bold text-slate-200 cursor-pointer"
                  >
                    Rút
                  </button>
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800 border border-rose-400/40">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-600 via-orange-500 to-amber-400 transition-all duration-150"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, (activeBossHud.hp / Math.max(1, activeBossHud.maxHp)) * 100)
                    )}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[9px] font-bold tabular-nums text-rose-200">
                <span>
                  {activeBossHud.hp.toLocaleString('vi-VN')}/{activeBossHud.maxHp.toLocaleString('vi-VN')}
                </span>
                <span>{Math.ceil((activeBossHud.hp / Math.max(1, activeBossHud.maxHp)) * 100)}%</span>
              </div>
            </div>
          )}
        </>
      )}

      {/* Hàng 2 dành riêng cho PC (giữ nguyên 100% giao diện PC) */}
      {!compact && !anyModalOpen && !isDead && (
        <div className="flex items-start justify-between gap-2 px-2 sm:px-3.5">
          {/* Gợi ý khóa chuột PC hoặc Thanh Máu Boss Cuối Game (Obelisk Boss Arena) */}
          <div className="flex-1 flex flex-col items-center gap-1.5 pt-0.5 min-w-0">
            {activeBossHud && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="pointer-events-auto w-full max-w-md rounded-2xl border-2 border-rose-400/75 bg-slate-950/88 px-3.5 py-2 shadow-2xl shadow-rose-950/70 backdrop-blur-md space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Swords className="w-4 h-4 text-rose-400 shrink-0 animate-pulse" />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-white truncate">
                        {activeBossHud.name}{' '}
                        <span className="text-[11px] font-bold text-rose-300">
                          • {activeBossHud.title}
                        </span>
                      </div>
                      <div className="text-[10px] text-amber-200 font-semibold truncate">
                        {activeBossHud.phaseLabel} • Đồng minh: {activeBossHud.alliedDinosAlive}/
                        {activeBossHud.alliedDinosTotal} thú
                        {activeBossHud.minionCount > 0
                          ? ` • Nhện con: ${activeBossHud.minionCount}`
                          : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded-lg border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11px] font-mono font-extrabold text-amber-200 tabular-nums">
                      {Math.floor(activeBossHud.timeRemainingSec / 60)}:
                      {String(activeBossHud.timeRemainingSec % 60).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={onRetreatBoss}
                      title="Rút lui khỏi trận Boss"
                      className="min-h-[30px] rounded-lg border border-white/20 bg-white/10 hover:bg-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-slate-200 active:scale-95 transition cursor-pointer"
                    >
                      Rút lui
                    </button>
                  </div>
                </div>

                {/* Thanh máu Boss */}
                <div className="space-y-0.5">
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800/90 border border-rose-400/40">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-rose-600 via-orange-500 to-amber-400 transition-all duration-150"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(100, (activeBossHud.hp / Math.max(1, activeBossHud.maxHp)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-bold tabular-nums">
                    <span className="text-rose-200">
                      HP: {activeBossHud.hp.toLocaleString('vi-VN')} /{' '}
                      {activeBossHud.maxHp.toLocaleString('vi-VN')}
                    </span>
                    <span className="text-amber-300">
                      {Math.ceil((activeBossHud.hp / Math.max(1, activeBossHud.maxHp)) * 100)}%
                    </span>
                  </div>
                </div>

                {(activeBossHud.abilityWarning || activeBossHud.playerWebSlowSec > 0) && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
                    {activeBossHud.abilityWarning && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200 animate-pulse">
                        <ShieldAlert className="w-3 h-3 text-amber-300 shrink-0" />
                        {activeBossHud.abilityWarning}
                      </span>
                    )}
                    {activeBossHud.playerWebSlowSec > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/70 bg-fuchsia-600/30 px-2.5 py-0.5 text-[10px] font-extrabold text-fuchsia-100">
                        🕸️ Dính tơ nhện (-50% tốc độ • {Math.ceil(activeBossHud.playerWebSlowSec)}s)
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeDungeonHud && !activeBossHud && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="pointer-events-auto w-full max-w-lg rounded-2xl border-2 border-amber-400/85 bg-slate-950/90 px-3.5 py-2 shadow-2xl shadow-orange-950/75 backdrop-blur-md space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Flame className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-amber-200 truncate">
                        {activeDungeonHud.stageTitle}
                      </div>
                      <div className="text-[10px] text-slate-200 font-semibold truncate">
                        {activeDungeonHud.dungeonName} • Kẻ địch còn: {activeDungeonHud.enemiesRemaining} • Đồng minh: {activeDungeonHud.alliedDinoCount} thú
                        {activeDungeonHud.isBossEnraged ? ' • 🔥 CUỒNG NỘ!' : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded-lg border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11px] font-mono font-extrabold text-amber-200 tabular-nums">
                      {Math.floor(activeDungeonHud.timeRemainingSec / 60)}:
                      {String(activeDungeonHud.timeRemainingSec % 60).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={onRetreatDungeon}
                      title="Rút lui khỏi Hầm Ngục"
                      className="min-h-[30px] rounded-lg border border-white/20 bg-white/10 hover:bg-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-slate-200 active:scale-95 transition cursor-pointer"
                    >
                      Rút lui
                    </button>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800/90 border border-amber-400/50">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-red-600 via-orange-500 to-amber-300 transition-all duration-150"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(100, (activeDungeonHud.bossHp / Math.max(1, activeDungeonHud.bossMaxHp)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-bold tabular-nums">
                    <span className="text-amber-200">
                      {activeDungeonHud.stage === 3 ? '👑 TITAN CHÚA TỂ (KHÔNG THỂ THU PHỤC)' : 'HP Tầng Hầm Ngục'}:{' '}
                      {activeDungeonHud.bossHp.toLocaleString('vi-VN')} /{' '}
                      {activeDungeonHud.bossMaxHp.toLocaleString('vi-VN')}
                    </span>
                    <span className="text-amber-300">
                      {Math.ceil((activeDungeonHud.bossHp / Math.max(1, activeDungeonHud.bossMaxHp)) * 100)}%
                    </span>
                  </div>
                </div>

                {activeDungeonHud.seismicWarning && (
                  <div className="rounded-xl border border-amber-300 bg-orange-600/40 px-2.5 py-1 text-[11px] font-black text-white text-center animate-pulse">
                    {activeDungeonHud.seismicWarning}
                  </div>
                )}
              </div>
            )}

            {!activeBossHud && !activeDungeonHud && !isMobileMode && !isPointerLocked && lockHintVisible && !targetDino && (
              <button
                type="button"
                onClick={onRequestLock}
                className="pointer-events-auto rounded-full border border-emerald-400/35 bg-slate-950/75 px-3.5 py-1.5 text-[11px] sm:text-xs font-medium text-emerald-200 shadow-lg backdrop-blur-md hover:bg-slate-900/90 transition cursor-pointer text-center"
              >
                Nhấn chuột xoay góc nhìn • <span className="text-white font-semibold">I/Tab</span>: Túi đồ &amp; Bách khoa • <span className="text-white font-semibold">E</span>: Tương tác • <span className="text-white font-semibold">T</span>: Huýt sáo thú
              </button>
            )}
          </div>

          {/* Góc trên phải: Minimap tròn + Huy hiệu trạng thái */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="pointer-events-auto flex flex-col items-end gap-1.5 shrink-0"
          >
            <Minimap onOpenMap={onToggleWorldMap} />

            {riddenDino && riddenDino.waterBuffTimer > 0 && (
              <div className="flex items-center gap-1.5 rounded-full border border-cyan-400/70 bg-cyan-950/85 px-3 py-1 text-xs font-bold text-cyan-200 shadow-lg backdrop-blur-md">
                <Droplets className="w-4 h-4 text-cyan-300 animate-bounce" />
                <span>
                  Buff Nước +25% Tốc độ &amp; ST ({Math.ceil(riddenDino.waterBuffTimer)}s)
                </span>
              </div>
            )}

            {riddenDino && riddenDino.rallyBuffTimer > 0 && (
              <div className="flex items-center gap-1.5 rounded-full border border-amber-400/75 bg-amber-950/85 px-3 py-1 text-xs font-bold text-amber-200 shadow-lg backdrop-blur-md">
                <Flame className="w-4 h-4 text-amber-300 animate-pulse" />
                <span>
                  Buff Chiến trường +25% ({Math.ceil(riddenDino.rallyBuffTimer)}s)
                </span>
              </div>
            )}

            {riddenDino && riddenDino.hasRage && (
              <div className="flex items-center gap-2 rounded-full border border-rose-500/75 bg-rose-950/85 px-3 py-1 text-xs font-bold text-rose-200 shadow-lg backdrop-blur-md">
                <Flame className="w-4 h-4 text-rose-400 animate-pulse" />
                <span>Cuồng nộ: {riddenDino.rage}%</span>
              </div>
            )}

            {shoulderPetId && (
              <button
                type="button"
                onClick={onReleaseShoulderPet}
                title="Bấm để thả thú cưng từ vai xuống đất"
                className="flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-amber-950/80 hover:bg-amber-900/90 px-3 py-1 text-xs font-bold text-amber-200 shadow-lg backdrop-blur-md transition cursor-pointer"
              >
                <Cat className="w-4 h-4 text-amber-300" />
                <span>
                  {shoulderPetName ?? 'Thú vai'} (
                  {shoulderPetSpecies && DINO_SPECIES[shoulderPetSpecies]?.shoulderInsulates
                    ? 'Chống Lạnh/Nóng'
                    : shoulderPetSpecies === 'sinomacrops'
                    ? 'Cánh lượn & -35% cân'
                    : shoulderPetSpecies && DINO_SPECIES[shoulderPetSpecies]?.shoulderLightColor
                    ? 'Phát sáng đêm'
                    : `-${Math.round(
                        (1 -
                          ((shoulderPetSpecies &&
                            DINO_SPECIES[shoulderPetSpecies]?.shoulderWeightMult) ||
                            0.5)) *
                          100
                      )}% cân nặng`}
                  ) • Thả
                </span>
              </button>
            )}

            {isEncumbered && (
              <div className="flex items-center gap-1.5 rounded-full border border-rose-500/70 bg-rose-950/85 px-3 py-1 text-xs font-bold text-rose-200 shadow-lg animate-pulse">
                <Scale className="w-4 h-4 text-rose-400" />
                <span>Quá tải trọng lượng! Di chuyển rất chậm</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TargetHUD */}
      <TargetHUD isCompactMobile={compact} />

      {/* Tâm ngắm (có tâm chữ thập sắc nét khi cầm Cung/Súng trên yên & vòng tròn độ căng dây cung) */}
      {!isDead && !anyModalOpen && !mountedBoatSnapshot && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
          <div
            className={`relative flex items-center justify-center transition-all duration-150 ${
              hasTarget ? 'scale-125' : 'scale-100'
            }`}
          >
            {/* Vòng tròn hiển thị độ căng dây cung khi kéo cung */}
            {bowDrawProgress > 0.02 && (
              <svg
                className="absolute -inset-2.5 h-9 w-9 -rotate-90 pointer-events-none"
                viewBox="0 0 36 36"
              >
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="2.5"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke={bowDrawProgress >= 0.95 ? '#fbbf24' : '#34d399'}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeDasharray={87.96}
                  strokeDashoffset={87.96 * (1 - bowDrawProgress)}
                />
              </svg>
            )}

            {/* 4 vạch tâm ngắm ngắm bắn khi cầm Cung / Súng */}
            {(isMountedAiming || isHoldingRanged) && (
              <>
                <span className="absolute -top-2.5 h-1.5 w-0.5 rounded-full bg-white/90 shadow" />
                <span className="absolute -bottom-2.5 h-1.5 w-0.5 rounded-full bg-white/90 shadow" />
                <span className="absolute -left-2.5 w-1.5 h-0.5 rounded-full bg-white/90 shadow" />
                <span className="absolute -right-2.5 w-1.5 h-0.5 rounded-full bg-white/90 shadow" />
              </>
            )}

            <div
              className={`h-4 w-4 rounded-full border-2 transition-colors duration-150 ${
                targetDino
                  ? targetDino.tamed
                    ? 'border-emerald-400 bg-emerald-400/20'
                    : 'border-rose-400 bg-rose-400/20 shadow-[0_0_12px_rgba(244,63,94,0.8)]'
                  : targetHint
                  ? targetHint.requiresAxe
                    ? 'border-amber-400 bg-amber-400/20 shadow-[0_0_12px_rgba(245,158,11,0.85)]'
                    : 'border-emerald-400 bg-emerald-400/20 shadow-[0_0_12px_rgba(52,211,153,0.85)]'
                  : isMountedAiming
                  ? 'border-amber-300/90 bg-amber-300/10 shadow-[0_0_8px_rgba(251,191,36,0.5)]'
                  : 'border-white/75 bg-transparent'
              }`}
            />
            <div
              className={`absolute h-1 w-1 rounded-full ${
                hasTarget ? 'bg-amber-300' : isMountedAiming ? 'bg-amber-200' : 'bg-white'
              }`}
            />
          </div>
        </div>
      )}

      {/* Thông báo nổi */}
      <div className="fixed left-1/2 top-[30%] -translate-x-1/2 flex flex-col items-center gap-1.5 z-40 max-w-[92vw]">
        {toasts.map((toast) => {
          const styleClass =
            toast.variant === 'levelup'
              ? 'border-amber-300/80 bg-gradient-to-r from-amber-600/90 to-emerald-600/90 text-white font-extrabold shadow-amber-950/60'
              : toast.variant === 'warning'
              ? 'border-rose-400/60 bg-rose-950/85 text-rose-100 font-semibold'
              : 'border-emerald-400/35 bg-slate-950/80 text-emerald-200 font-semibold';

          return (
            <div
              key={toast.id}
              className={`toast-float rounded-full border px-4 py-1.5 text-xs sm:text-sm shadow-lg backdrop-blur-md text-center ${styleClass}`}
            >
              {toast.text}
            </div>
          );
        })}
      </div>

      {/* Gợi ý tương tác Khủng long (Thuốc x10 / Cho ăn thụ động / Thu Cryopod / Thuần bất tỉnh / Quản lý thú) */}
      {!isDead && !anyModalOpen && !riddenDino && !mountedBoatSnapshot && interactableDino && (
        <div
          style={{
            bottom: compact
              ? 'calc(84px + env(safe-area-inset-bottom, 0px))'
              : 'calc(112px + env(safe-area-inset-bottom, 0px))',
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-2 max-w-[90vw]"
        >
          <button
            type="button"
            onClick={
              holdingSoothingBalm && interactableIsWildTameable
                ? onUseSoothingBalm
                : holdingPassiveFood
                ? onFeedPassiveInteractable
                : holdingEmptyCryopod && interactableDino.tamed
                ? onCaptureCryopod
                : onOpenDinoModal
            }
            className={`flex min-h-[46px] items-center gap-2 rounded-full border-2 px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-extrabold shadow-xl backdrop-blur-md active:scale-95 transition cursor-pointer whitespace-nowrap ${
              holdingSoothingBalm && interactableIsWildTameable
                ? 'border-amber-300 bg-gradient-to-r from-amber-600/90 to-yellow-500/85 text-slate-950 shadow-amber-900/60'
                : holdingPassiveFood
                ? 'border-emerald-300 bg-emerald-900/90 text-emerald-50 hover:bg-emerald-800/90'
                : holdingEmptyCryopod && interactableDino.tamed
                ? 'border-cyan-400/90 bg-cyan-950/90 text-cyan-100 hover:bg-cyan-900/90'
                : interactableDino.tamed
                ? 'border-emerald-400/90 bg-emerald-950/90 text-emerald-100 hover:bg-emerald-900/90'
                : interactableDino.isUnclaimed || interactableDino.tameType === 'passive'
                ? 'border-amber-400/90 bg-amber-950/90 text-amber-100 hover:bg-amber-900/90'
                : 'border-fuchsia-400/90 bg-fuchsia-950/90 text-fuchsia-100 hover:bg-fuchsia-900/90'
            }`}
          >
            {holdingSoothingBalm && interactableIsWildTameable ? (
              <FlaskConical className="w-4 h-4 text-slate-950 shrink-0" />
            ) : holdingPassiveFood ? (
              <Cherry className="w-4 h-4 text-emerald-300 shrink-0" />
            ) : holdingEmptyCryopod && interactableDino.tamed ? (
              <Snowflake className="w-4 h-4 text-cyan-300 shrink-0" />
            ) : interactableDino.tamed ? (
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
            ) : interactableDino.isUnclaimed ? (
              <Shield className="w-4 h-4 text-amber-300 shrink-0" />
            ) : interactableDino.tameType === 'passive' ? (
              <Cat className="w-4 h-4 text-amber-300 shrink-0" />
            ) : (
              <Moon className="w-4 h-4 text-fuchsia-300 shrink-0" />
            )}
            <span className="truncate">
              {holdingSoothingBalm && interactableIsWildTameable
                ? interactableDino.tamingMultiplier >= 10
                  ? `${interactableDino.displayName} đã bật ⚡ Thuần hóa x10`
                  : `${isMobileMode ? 'Chạm' : '[E]'} ✨ Dùng Thuốc x10 lên ${interactableDino.displayName}`
                : holdingPassiveFood && equippedItem
                ? interactableDino.passiveFeedCooldown > 0
                  ? `⏳ Đang tiêu hóa... chờ ${interactableDino.passiveFeedCooldown}s`
                  : `${isMobileMode ? 'Chạm' : '[E]'} Cho ${interactableDino.displayName} ăn ${
                      ITEMS[equippedItem.itemId].shortName
                    } (${interactableDino.tamingProgress}%${
                      interactableDino.tamingMultiplier >= 10 ? ' ⚡x10' : ''
                    })`
                : holdingEmptyCryopod && interactableDino.tamed
                ? `${isMobileMode ? 'Chạm' : '[E]'} Thu ${interactableDino.displayName} (Cryopod)`
                : interactableDino.tamed
                ? isMobileMode
                  ? `Tương tác: ${interactableDino.displayName}`
                  : `[E] Tương tác với ${interactableDino.displayName} (Quản lý / Cưỡi)`
                : interactableDino.isUnclaimed
                ? isMobileMode
                  ? `Nhận nuôi / Thả: ${interactableDino.displayName}`
                  : `[E] Tương tác với ${interactableDino.displayName} (Nhận nuôi / Thả)`
                : interactableDino.tameType === 'passive'
                ? interactableDino.passiveFeedCooldown > 0
                  ? `⏳ ${interactableDino.displayName} đang tiêu hóa (${interactableDino.passiveFeedCooldown}s)`
                  : isMobileMode
                  ? `Cho ăn: ${interactableDino.displayName} (${interactableDino.tamingProgress}%)`
                  : `[E] Cho ăn / Tương tác ${interactableDino.displayName} (${interactableDino.tamingProgress}%)`
                : isMobileMode
                ? `Thuần hóa: ${interactableDino.displayName}`
                : `[E] Tương tác với ${interactableDino.displayName} (Thuần hóa)`}
            </span>
          </button>

          {interactableIsWildTameable &&
            !holdingSoothingBalm &&
            balmOwnedCount > 0 &&
            interactableDino.tamingMultiplier < 10 && (
              <button
                type="button"
                onClick={onUseSoothingBalm}
                className="flex min-h-[46px] items-center gap-1.5 rounded-full border-2 border-amber-300 bg-gradient-to-r from-amber-500/95 to-yellow-400/95 hover:from-amber-400 hover:to-yellow-300 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold text-slate-950 shadow-xl shadow-amber-950/60 active:scale-95 transition cursor-pointer whitespace-nowrap"
              >
                <FlaskConical className="w-4 h-4 shrink-0" />
                <span>✨ Dùng Thuốc x10 ({balmOwnedCount})</span>
              </button>
            )}
        </div>
      )}

      {/* Gợi ý Nhặt Phân khủng long trên đất */}
      {!isDead &&
        !anyModalOpen &&
        !riddenDino &&
        !mountedBoatSnapshot &&
        !interactableDino &&
        interactablePoop && (
        <div
          style={{
            bottom: compact
              ? 'calc(84px + env(safe-area-inset-bottom, 0px))'
              : 'calc(112px + env(safe-area-inset-bottom, 0px))',
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-30"
        >
          <button
            type="button"
            onClick={onCollectPoop}
            className="flex min-h-[44px] items-center gap-2 rounded-full border border-amber-500/70 bg-amber-950/85 hover:bg-amber-900/90 px-4 py-2 text-xs sm:text-sm font-bold text-amber-100 shadow-lg backdrop-blur-md active:scale-95 transition cursor-pointer"
          >
            <CircleDot className="w-4 h-4 text-amber-400" />
            <span>
              {isMobileMode
                ? 'Chạm để Nhặt Phân khủng long'
                : 'Nhấn [E] để Nhặt Phân khủng long'}
            </span>
          </button>
        </div>
      )}

      {/* Gợi ý Mở Hòm Tiếp Tế (Supply Drop Beacon) */}
      {!isDead &&
        !anyModalOpen &&
        !riddenDino &&
        !mountedBoatSnapshot &&
        !interactableDino &&
        !interactablePoop &&
        interactableSupplyDrop && (
          <div
            style={{
              bottom: isMobileMode
                ? 'calc(146px + env(safe-area-inset-bottom, 0px))'
                : 'calc(112px + env(safe-area-inset-bottom, 0px))',
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-30"
          >
            <button
              type="button"
              onClick={onOpenSupplyDrop}
              className="flex min-h-[46px] items-center gap-2 rounded-2xl border-2 px-4 py-2 text-xs sm:text-sm font-extrabold shadow-xl backdrop-blur-md active:scale-95 transition cursor-pointer whitespace-nowrap bg-slate-950/88 text-white hover:bg-slate-900/95"
              style={{ borderColor: interactableSupplyDrop.colorHex }}
            >
              <Package
                className="w-4 h-4 shrink-0"
                style={{ color: interactableSupplyDrop.colorHex }}
              />
              <span>
                {!interactableSupplyDrop.landed
                  ? `⏳ ${interactableSupplyDrop.tierName} đang hạ cánh...`
                  : level < interactableSupplyDrop.requiredLevel
                  ? `🔒 ${interactableSupplyDrop.tierName} (Yêu cầu Cấp ${interactableSupplyDrop.requiredLevel})`
                  : isMobileMode
                  ? `Mở ${interactableSupplyDrop.tierName} (${interactableSupplyDrop.itemCount} món)`
                  : `[E] Mở ${interactableSupplyDrop.tierName} (${interactableSupplyDrop.itemCount} món • Lv ${interactableSupplyDrop.requiredLevel}+)`}
              </span>
            </button>
          </div>
        )}

      {/* Gợi ý Tương tác Tháp Obelisk (Triệu hồi Boss cuối game) */}
      {!isDead &&
        !anyModalOpen &&
        !riddenDino &&
        !mountedBoatSnapshot &&
        !interactableDino &&
        !interactablePoop &&
        !interactableSupplyDrop &&
        interactableObelisk && (
          <div
            style={{
              bottom: isMobileMode
                ? 'calc(146px + env(safe-area-inset-bottom, 0px))'
                : 'calc(112px + env(safe-area-inset-bottom, 0px))',
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-30"
          >
            <button
              type="button"
              onClick={onOpenObelisk}
              className="flex min-h-[46px] items-center gap-2 rounded-2xl border-2 px-4 py-2 text-xs sm:text-sm font-extrabold shadow-xl backdrop-blur-md active:scale-95 transition cursor-pointer whitespace-nowrap bg-slate-950/90 text-white hover:bg-slate-900/95"
              style={{ borderColor: interactableObelisk.colorHex }}
            >
              <Triangle
                className="w-4 h-4 shrink-0"
                style={{ color: interactableObelisk.colorHex }}
              />
              <span>
                {isMobileMode
                  ? `Mở ${interactableObelisk.name} • ${interactableObelisk.nearbyTamedCount} thú sẵn sàng`
                  : `[E] Mở Bệ ${interactableObelisk.name} • Triệu hồi Boss (${interactableObelisk.nearbyTamedCount}/10 thú sẵn sàng)`}
              </span>
            </button>
          </div>
        )}

      {/* Banner cảnh báo toàn màn hình khi Sinh Vật Tối Thượng xuất hiện / Cuồng Nộ / Vào Hầm Ngục */}
      {sovereignAlertText && !isDead && (
        <div
          style={{
            top: compact
              ? 'calc(96px + env(safe-area-inset-top, 0px))'
              : 'calc(118px + env(safe-area-inset-top, 0px))',
          }}
          className="pointer-events-none fixed left-1/2 -translate-x-1/2 z-40 w-[92vw] max-w-xl"
        >
          <div className="rounded-2xl border-2 border-amber-300/90 bg-gradient-to-r from-red-950/92 via-orange-950/92 to-amber-950/92 px-4 py-2.5 text-center text-xs sm:text-sm font-black text-amber-100 shadow-[0_0_32px_rgba(249,115,22,0.75)] backdrop-blur-md animate-pulse">
            {sovereignAlertText}
          </div>
        </div>
      )}

      {/* Nút tương tác Cổng Hầm Ngục Cổ Đại (Ancient Dungeon) */}
      {!isDead &&
        !anyModalOpen &&
        !riddenDino &&
        !mountedBoatSnapshot &&
        !interactableDino &&
        !interactablePoop &&
        !interactableSupplyDrop &&
        !interactableObelisk &&
        interactableDungeon && (
          <div
            style={{
              bottom: isMobileMode
                ? 'calc(146px + env(safe-area-inset-bottom, 0px))'
                : 'calc(112px + env(safe-area-inset-bottom, 0px))',
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-30"
          >
            <button
              type="button"
              onClick={onOpenDungeon}
              className="flex min-h-[46px] items-center gap-2 rounded-2xl border-2 border-amber-400 bg-gradient-to-r from-purple-950/95 via-slate-950/95 to-amber-950/95 px-4 py-2 text-xs sm:text-sm font-extrabold text-amber-100 shadow-xl shadow-purple-950/70 backdrop-blur-md active:scale-95 transition cursor-pointer whitespace-nowrap"
            >
              <Flame className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {isMobileMode
                  ? `Vào ${interactableDungeon.name}`
                  : `[E] Mở ${interactableDungeon.name} • Khiêu chiến Titan Chúa Tể (150.000 HP)`}
              </span>
            </button>
          </div>
        )}

      {/* Menu tương tác nhanh 3 nút cho Thuyền (Bè Gỗ / Thuyền Máy) trong tầm 5.5m */}
      {!isDead &&
        !anyModalOpen &&
        !riddenDino &&
        !mountedBoatSnapshot &&
        !interactableDino &&
        !interactablePoop &&
        !interactableSupplyDrop &&
        !interactableObelisk &&
        interactableBoat && (
          <div
            style={{
              bottom: isMobileMode
                ? 'calc(146px + env(safe-area-inset-bottom, 0px))'
                : 'calc(112px + env(safe-area-inset-bottom, 0px))',
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-2 max-w-[94vw]"
          >
            <button
              type="button"
              onClick={() => onDriveBoat(interactableBoat.id)}
              className="flex min-h-[46px] items-center gap-2 rounded-2xl border-2 border-cyan-300 bg-gradient-to-r from-cyan-500/90 to-emerald-500/90 hover:from-cyan-400 hover:to-emerald-400 px-4 py-2 text-xs sm:text-sm font-extrabold text-slate-950 shadow-xl shadow-cyan-950/60 active:scale-95 transition cursor-pointer whitespace-nowrap"
            >
              {interactableBoat.kind === 'motorboat' ? (
                <Ship className="w-4 h-4 shrink-0" />
              ) : (
                <Sailboat className="w-4 h-4 shrink-0" />
              )}
              <span>⛵ Lái {interactableBoat.name}</span>
            </button>

            <button
              type="button"
              onClick={onOpenBoatModal}
              className="flex min-h-[46px] items-center gap-2 rounded-2xl border border-cyan-400/70 bg-slate-950/88 hover:bg-slate-900/95 px-3.5 py-2 text-xs sm:text-sm font-bold text-cyan-100 shadow-lg backdrop-blur-md active:scale-95 transition cursor-pointer whitespace-nowrap"
            >
              <Box className="w-4 h-4 text-cyan-300 shrink-0" />
              <span>
                {isMobileMode
                  ? `📦 Khoang đồ (${interactableBoat.cargoUsed}/${interactableBoat.maxSlots})`
                  : `[E] 📦 Khoang chứa (${interactableBoat.cargoUsed}/${interactableBoat.maxSlots})`}
              </span>
            </button>

            <button
              type="button"
              disabled={interactableBoat.cargoUsed > 0}
              onClick={() => onRecoverBoat(interactableBoat.id)}
              title={
                interactableBoat.cargoUsed === 0
                  ? 'Thu hồi thuyền về lại túi đồ'
                  : 'Cần lấy hết vật phẩm trong khoang trước khi thu hồi'
              }
              className={`flex min-h-[46px] items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs sm:text-sm font-bold shadow-lg backdrop-blur-md transition whitespace-nowrap ${
                interactableBoat.cargoUsed === 0
                  ? 'border-amber-400/75 bg-amber-950/85 hover:bg-amber-900/90 text-amber-100 cursor-pointer active:scale-95'
                  : 'border-white/15 bg-slate-950/75 text-slate-500 cursor-not-allowed'
              }`}
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>🔄 Thu hồi</span>
            </button>
          </div>
        )}

      {/* Gợi ý tương tác Công trình Snap-Grid (Cửa, Cổng đá, Lửa trại, Lò nung, Rương, Giường, Tường/Nền) */}
      {!isDead &&
        !anyModalOpen &&
        !riddenDino &&
        !mountedBoatSnapshot &&
        !interactableDino &&
        !interactablePoop &&
        !interactableSupplyDrop &&
        !interactableObelisk &&
        !interactableBoat &&
        interactableBuilding && (
          <div
            style={{
              bottom: isMobileMode
                ? 'calc(96px + env(safe-area-inset-bottom, 0px))'
                : 'calc(112px + env(safe-area-inset-bottom, 0px))',
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-2"
          >
            {interactableBuilding.isDoor && (
              <button
                type="button"
                onClick={onInteractBuilding}
                className="flex min-h-[44px] items-center gap-2 rounded-2xl border border-emerald-400/75 bg-emerald-950/85 hover:bg-emerald-900/90 px-4 py-2 text-xs sm:text-sm font-bold text-emerald-100 shadow-lg backdrop-blur-md active:scale-95 transition cursor-pointer"
              >
                <DoorOpen className="w-4 h-4 text-emerald-300" />
                <span>
                  {isMobileMode
                    ? `${interactableBuilding.isOpen ? 'Đóng' : 'Mở'} ${interactableBuilding.name}`
                    : `Nhấn [E] ${interactableBuilding.isOpen ? 'Đóng' : 'Mở'} ${interactableBuilding.name}`}
                </span>
              </button>
            )}

            {interactableBuilding.hasStationUI && (
              <button
                type="button"
                onClick={onInteractBuilding}
                className={`flex min-h-[44px] items-center gap-2 rounded-2xl border px-4 py-2 text-xs sm:text-sm font-bold shadow-lg backdrop-blur-md active:scale-95 transition cursor-pointer ${
                  interactableBuilding.kind === 'campfire' ||
                  interactableBuilding.kind === 'refining_forge'
                    ? 'border-orange-400/75 bg-orange-950/85 hover:bg-orange-900/90 text-orange-100'
                    : interactableBuilding.kind === 'simple_bed' ||
                      interactableBuilding.kind === 'sleeping_bag'
                    ? 'border-sky-400/75 bg-sky-950/85 hover:bg-sky-900/90 text-sky-100'
                    : 'border-amber-400/75 bg-amber-950/85 hover:bg-amber-900/90 text-amber-100'
                }`}
              >
                {interactableBuilding.kind === 'campfire' ||
                interactableBuilding.kind === 'refining_forge' ? (
                  <Flame
                    className={`w-4 h-4 text-orange-300 ${
                      interactableBuilding.isLit ? 'animate-pulse' : ''
                    }`}
                  />
                ) : interactableBuilding.kind === 'simple_bed' ||
                  interactableBuilding.kind === 'sleeping_bag' ? (
                  <BedDouble className="w-4 h-4 text-sky-300" />
                ) : (
                  <Box className="w-4 h-4 text-amber-300" />
                )}
                <span>
                  {isMobileMode
                    ? `Mở ${interactableBuilding.name}`
                    : `Nhấn [E] Mở ${interactableBuilding.name}`}
                  {interactableBuilding.isLit ? ' (Đang cháy)' : ''}
                </span>
              </button>
            )}

            {!interactableBuilding.hasStationUI && (
              <button
                type="button"
                onClick={onDismantleBuilding}
                className="flex flex-col items-center gap-1 rounded-2xl border border-amber-400/60 bg-slate-950/85 px-4 py-2 text-xs sm:text-sm font-bold text-amber-100 shadow-lg backdrop-blur-md hover:bg-slate-900/95 active:scale-95 transition cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-300" />
                  <span>
                    {isMobileMode
                      ? `Phá dỡ ${interactableBuilding.name} (+50%)`
                      : `Giữ [E] Phá dỡ ${interactableBuilding.name} (+50%)`}
                  </span>
                </span>
                {dismantleProgress > 0 && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-75"
                      style={{ width: `${Math.round(dismantleProgress * 100)}%` }}
                    />
                  </div>
                )}
              </button>
            )}
          </div>
        )}

      {/* Gợi ý Nướng thịt trên Lửa trại hoặc Thu hồi Bẫy (+50% nguyên liệu) */}
      {!isDead &&
        !anyModalOpen &&
        !riddenDino &&
        !mountedBoatSnapshot &&
        !interactableDino &&
        !interactablePoop &&
        !interactableSupplyDrop &&
        !interactableObelisk &&
        !interactableBoat &&
        !interactableBuilding &&
        interactableTrap && (
        <div
          style={{
            bottom: compact
              ? 'calc(84px + env(safe-area-inset-bottom, 0px))'
              : 'calc(112px + env(safe-area-inset-bottom, 0px))',
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-2"
        >
          {interactableTrap.canCook && (
            <button
              type="button"
              onClick={onCookCampfire}
              className="flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-orange-400/70 bg-orange-950/85 px-4 py-2 text-xs sm:text-sm font-bold text-orange-100 shadow-lg backdrop-blur-md hover:bg-orange-900/90 active:scale-95 transition cursor-pointer"
            >
              <Flame className="w-4 h-4 text-orange-300" />
              <span>
                {isMobileMode ? 'Nướng Thịt chín' : 'Nhấn [E] Nướng Thịt chín (+Than củi)'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onDismantleTrap}
            className="flex flex-col items-center gap-1 rounded-2xl border border-amber-400/60 bg-slate-950/85 px-4 py-2 text-xs sm:text-sm font-bold text-amber-100 shadow-lg backdrop-blur-md hover:bg-slate-900/95 active:scale-95 transition cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-amber-300" />
              <span>
                {isMobileMode
                  ? `Thu hồi ${interactableTrap.name} (+50%)`
                  : `Giữ [E] Thu hồi ${interactableTrap.name} (+50%)`}
              </span>
            </span>
            {dismantleProgress > 0 && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all duration-75"
                  style={{ width: `${Math.round(dismantleProgress * 100)}%` }}
                />
              </div>
            )}
          </button>
        </div>
      )}

      {!isDead &&
        !anyModalOpen &&
        !riddenDino &&
        !mountedBoatSnapshot &&
        !interactableDino &&
        !interactablePoop &&
        !interactableSupplyDrop &&
        !interactableObelisk &&
        !interactableBoat &&
        !interactableBuilding &&
        !interactableTrap &&
        isNearWater && (
        <div
          style={{
            bottom: compact
              ? 'calc(84px + env(safe-area-inset-bottom, 0px))'
              : 'calc(112px + env(safe-area-inset-bottom, 0px))',
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-30"
        >
          <button
            type="button"
            onClick={() => drinkWater()}
            className="flex min-h-[44px] items-center gap-2 rounded-full border border-sky-400/60 bg-sky-950/80 px-4 py-2 text-xs sm:text-sm font-semibold text-sky-100 shadow-lg shadow-sky-950/60 backdrop-blur-md hover:bg-sky-900/90 active:scale-95 transition cursor-pointer"
          >
            <Droplets className="w-4 h-4 text-sky-300 animate-bounce" />
            <span>{isMobileMode ? 'Chạm để Uống nước' : 'Nhấn [E] để Uống nước'}</span>
          </button>
        </div>
      )}

      {/* Bảng chỉ số sinh tồn + Cấp độ + Trọng lượng cho PC (Mobile đã đặt cố định ở top-11 left-2) */}
      {!anyModalOpen && !compact && (
        <div className="fixed z-20 bottom-[96px] xl:bottom-3.5 left-3 flex flex-col gap-1 w-[198px] xl:w-[216px] rounded-2xl border border-white/15 bg-slate-950/70 p-2 backdrop-blur-md shadow-xl">
          {riddenDino && (
            <div className={`${isMobileMode ? 'col-span-2' : ''} flex items-center gap-1.5 mb-0.5`}>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-[10px] leading-none mb-0.5">
                  <span className="font-bold text-emerald-300 truncate">
                    Máu {riddenDino.displayName}
                  </span>
                  <span className="font-bold text-emerald-200 tabular-nums">
                    {riddenDino.hp}/{riddenDino.maxHp}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all duration-150"
                    style={{
                      width: `${Math.max(0, Math.min(100, (riddenDino.hp / riddenDino.maxHp) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Cấp độ & XP + Chỉ số Giáp */}
          <div className={`${isMobileMode ? 'col-span-2' : ''} flex items-center gap-1.5`}>
            <Award className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-[10px] leading-none mb-1">
                <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <span>
                    Cấp {level}/{MAX_LEVEL}
                  </span>
                  {hasArmorEquipped && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/25 px-1 text-[9px] font-extrabold text-sky-200">
                      <Shield className="w-2.5 h-2.5" />
                      {armorSummary.totalArmor}
                    </span>
                  )}
                </span>
                <span className="text-slate-300 tabular-nums">
                  {level >= MAX_LEVEL
                    ? 'MAX LEVEL'
                    : `${xp.toLocaleString('vi-VN')}/${nextLevelXp.toLocaleString('vi-VN')} XP`}
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-300 transition-all duration-200"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* 4 chỉ số */}
          {statItems.map((item) => {
            const Icon = item.icon;
            const pct = Math.max(0, Math.min(100, (item.value / item.max) * 100));
            return (
              <div key={item.key} className="flex items-center gap-1.5">
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${item.iconClass} ${
                    item.warn ? 'animate-pulse' : ''
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-[10px] leading-none mb-0.5">
                    <span className="font-medium text-slate-200 truncate">{item.label}</span>
                    <span
                      className={`font-bold tabular-nums ${
                        item.warn ? 'text-rose-300' : 'text-slate-300'
                      }`}
                    >
                      {Math.ceil(item.value)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${item.barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}

          {/* Thanh Trọng lượng */}
          <div className={`${isMobileMode ? 'col-span-2' : ''} flex items-center gap-1.5 pt-0.5`}>
            <Scale
              className={`w-3.5 h-3.5 shrink-0 ${
                isEncumbered ? 'text-rose-400 animate-pulse' : 'text-indigo-300'
              }`}
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-[10px] leading-none mb-0.5">
                <span className="font-medium text-slate-200 truncate">
                  Trọng lượng{shoulderPetId ? ' (-50%)' : ''}
                </span>
                <span
                  className={`font-bold tabular-nums ${
                    isEncumbered ? 'text-rose-400' : 'text-slate-300'
                  }`}
                >
                  {currentWeight}/{stats.maxWeight}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    isEncumbered ? 'bg-rose-500' : 'bg-indigo-400'
                  }`}
                  style={{ width: `${weightPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Thông báo Chủ phòng ngắt kết nối (cho phép Client lưu túi đồ cá nhân rồi quay về Menu) */}
      {mpHostDisconnected && !isDead && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4">
          <div className="w-full max-w-sm rounded-3xl border border-amber-400/45 bg-slate-900/95 p-6 text-center shadow-2xl space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300">
              <WifiOff className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-black text-amber-200">
                Chủ phòng đã thoát
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Kết nối Co-op với Chủ phòng đã ngắt. Bạn có thể lưu lại túi đồ cá nhân của mình trước khi quay về Màn hình chính.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onSavePersonalAndReturn}
                className="min-h-[46px] w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 active:scale-95 transition cursor-pointer"
              >
                Lưu túi đồ cá nhân &amp; Về Menu
              </button>
              <button
                type="button"
                onClick={onDismissHostDisconnect}
                className="min-h-[44px] w-full rounded-2xl border border-white/20 bg-white/10 hover:bg-white/20 px-4 py-2 text-xs sm:text-sm font-bold text-slate-100 active:scale-95 transition cursor-pointer"
              >
                Tiếp tục chơi đơn tại đây
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Màn hình gục ngã */}
      {isDead && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-rose-950/70 backdrop-blur-md p-4">
          <div className="w-full max-w-sm rounded-3xl border border-rose-400/35 bg-slate-950/90 p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
              <Skull className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-black text-rose-200">Bạn đã gục ngã</h2>
            <p className="mt-2 text-sm text-slate-300">
              {respawnPoint
                ? 'Chọn hồi sinh tại Giường / Túi ngủ của căn cứ hoặc quay lại Bãi biển Nam an toàn.'
                : 'Sức sống của bạn đã cạn kiệt trên hòn đảo hoang. Hãy hồi sinh tại bãi biển an toàn và tiếp tục sinh tồn!'}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              {respawnPoint && (
                <button
                  type="button"
                  onClick={() => respawn('bed')}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-emerald-500 hover:from-sky-400 hover:to-emerald-400 active:scale-95 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition cursor-pointer"
                >
                  <BedDouble className="w-4 h-4" />
                  <span>
                    Hồi sinh tại {respawnPoint.kind === 'sleeping_bag' ? 'Túi ngủ (1 lần)' : 'Giường gỗ'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => respawn('beach')}
                className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl active:scale-95 px-5 py-3 text-sm font-bold shadow-lg transition cursor-pointer ${
                  respawnPoint
                    ? 'border border-white/20 bg-white/10 hover:bg-white/20 text-slate-100'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Hồi sinh tại Bãi biển</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

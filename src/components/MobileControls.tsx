import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Binoculars,
  Bird,
  Box,
  Columns3,
  DoorOpen,
  Droplets,
  Flame,
  FlaskConical,
  Footprints,
  Hammer,
  Hand,
  Lightbulb,
  LogOut,
  Megaphone,
  Orbit,
  Package,
  Pickaxe,
  RotateCw,
  Sailboat,
  Snowflake,
  Swords,
  Triangle,
  Wrench,
} from 'lucide-react';
import {
  isBoatItem,
  isBuildingItem,
  isPureTrapItem,
  isRangedWeaponItem,
} from '../data/items';
import { InputManager } from '../game/InputManager';
import { useGameStore } from '../store/gameStore';

interface MobileControlsProps {
  input: InputManager | null;
  onOpenDinoModal: () => void;
  onUseSoothingBalm: () => void;
  onFeedPassiveInteractable: () => void;
  onCaptureCryopod: () => void;
  onInteractBuilding: () => void;
  onDismantleBuilding: () => void;
  onRotateBuilding: () => void;
  onOpenBoatModal: () => void;
  onExitBoat: () => void;
  onToggleBoatHeadlight: (boatId: string) => void;
  onOpenSupplyDrop: () => void;
  onOpenObelisk: () => void;
  onOpenDungeon: () => void;
  onCookCampfire: () => void;
  onCollectPoop: () => void;
  onDismantleTrap: () => void;
  onDismount: () => void;
  onToggleCarry: () => void;
  onUseSkill: () => void;
}

const JOYSTICK_MAX_RADIUS = 32;

const stopTouchPropagation = (e: React.SyntheticEvent) => {
  e.stopPropagation();
};

export const MobileControls: React.FC<MobileControlsProps> = ({
  input,
  onOpenDinoModal,
  onUseSoothingBalm,
  onFeedPassiveInteractable,
  onCaptureCryopod,
  onInteractBuilding,
  onDismantleBuilding,
  onRotateBuilding,
  onOpenBoatModal,
  onExitBoat,
  onToggleBoatHeadlight,
  onOpenSupplyDrop,
  onOpenObelisk,
  onOpenDungeon,
  onCookCampfire,
  onCollectPoop,
  onDismantleTrap,
  onDismount,
  onToggleCarry,
  onUseSkill,
}) => {
  const isSprinting = useGameStore((s) => s.isSprinting);
  const isNearWater = useGameStore((s) => s.isNearWater);
  const isSpyglassZoomed = useGameStore((s) => s.isSpyglassZoomed);
  const hasTarget = useGameStore((s) => Boolean(s.targetHint || s.targetDino));
  const interactableDino = useGameStore((s) => s.interactableDino);
  const interactablePoop = useGameStore((s) => s.interactablePoop);
  const interactableSupplyDrop = useGameStore((s) => s.interactableSupplyDrop);
  const interactableObelisk = useGameStore((s) => s.interactableObelisk);
  const interactableDungeon = useGameStore((s) => s.interactableDungeon);
  const interactableBoat = useGameStore((s) => s.interactableBoat);
  const interactableBuilding = useGameStore((s) => s.interactableBuilding);
  const interactableTrap = useGameStore((s) => s.interactableTrap);
  const items = useGameStore((s) => s.items);
  const hotbar = useGameStore((s) => s.hotbar);
  const activeHotbarIndex = useGameStore((s) => s.activeHotbarIndex);
  const riddenDino = useGameStore((s) => s.riddenDino);
  const mountedBoatSnapshot = useGameStore((s) => s.mountedBoatSnapshot);
  const isDead = useGameStore((s) => s.isDead);
  const isInventoryOpen = useGameStore((s) => s.isInventoryOpen);
  const isWorldMapOpen = useGameStore((s) => s.isWorldMapOpen);
  const isTamedDinosOpen = useGameStore((s) => s.isTamedDinosOpen);
  const isSettingsOpen = useGameStore((s) => s.isSettingsOpen);
  const isLobbyOpen = useGameStore((s) => s.isLobbyOpen);
  const isChatOpen = useGameStore((s) => s.isChatOpen);
  const activeDinoModalId = useGameStore((s) => s.activeDinoModalId);
  const activeStationId = useGameStore((s) => s.activeStationId);
  const activeBoatModalId = useGameStore((s) => s.activeBoatModalId);
  const activeSupplyDropId = useGameStore((s) => s.activeSupplyDropId);
  const activeObeliskId = useGameStore((s) => s.activeObeliskId);
  const tekRifleMode = useGameStore((s) => s.tekRifleMode);
  const toggleTekRifleMode = useGameStore((s) => s.toggleTekRifleMode);
  const toggleSpyglassZoom = useGameStore((s) => s.toggleSpyglassZoom);

  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);
  const [harvestHeld, setHarvestHeld] = useState(false);

  const joyPointerIdRef = useRef<number | null>(null);
  const joyOriginRef = useRef({ x: 0, y: 0 });

  const lookPointerIdRef = useRef<number | null>(null);
  const lookLastRef = useRef({ x: 0, y: 0 });

  const harvestPointerIdRef = useRef<number | null>(null);

  const stopHarvestHold = useCallback(() => {
    harvestPointerIdRef.current = null;
    setHarvestHeld(false);
    input?.setMobileHarvestHeld(false);
  }, [input]);

  const releaseAllPointers = useCallback(() => {
    if (joyPointerIdRef.current !== null) {
      input?.releaseJoystickPointer(joyPointerIdRef.current);
      joyPointerIdRef.current = null;
    }
    if (lookPointerIdRef.current !== null) {
      input?.releaseLookPointer(lookPointerIdRef.current);
      lookPointerIdRef.current = null;
    }
    setJoyActive(false);
    setKnobOffset({ x: 0, y: 0 });
    input?.setJoystick(0, 0);
    input?.setMobileAscend(false);
    input?.setMobileDescend(false);
    stopHarvestHold();
  }, [input, stopHarvestHold]);

  const isOverlayBlocked =
    isDead ||
    isInventoryOpen ||
    isWorldMapOpen ||
    isTamedDinosOpen ||
    isSettingsOpen ||
    isLobbyOpen ||
    isChatOpen ||
    Boolean(activeDinoModalId) ||
    Boolean(activeStationId) ||
    Boolean(activeBoatModalId) ||
    Boolean(activeSupplyDropId) ||
    Boolean(activeObeliskId);

  useEffect(() => {
    if (isOverlayBlocked) {
      releaseAllPointers();
    }
  }, [isOverlayBlocked, releaseAllPointers]);

  useEffect(() => {
    return () => {
      releaseAllPointers();
    };
  }, [releaseAllPointers]);

  if (isOverlayBlocked) return null;

  const isFlyer = Boolean(riddenDino?.canFly);
  const isAquatic = riddenDino?.habitat === 'aquatic';
  const showVerticalControls = isFlyer || isAquatic;

  const activeUid = activeHotbarIndex !== null ? hotbar[activeHotbarIndex] : null;
  const activeItem = activeUid ? items.find((it) => it.uid === activeUid) ?? null : null;
  const holdingBuilding = Boolean(activeItem && isBuildingItem(activeItem.itemId));
  const holdingTrap = Boolean(activeItem && isPureTrapItem(activeItem.itemId));
  const holdingBoat = Boolean(activeItem && isBoatItem(activeItem.itemId));
  const holdingPlaceable = holdingBuilding || holdingTrap || holdingBoat;
  const holdingBola = activeItem?.itemId === 'bola';
  const holdingSpyglass = activeItem?.itemId === 'spyglass';
  const holdingCryopod = activeItem?.itemId === 'cryopod';
  const holdingCryopodFilled = activeItem?.itemId === 'cryopod_filled';
  const holdingSoothingBalm = activeItem?.itemId === 'soothing_balm_x10';
  const holdingRanged = Boolean(activeItem && isRangedWeaponItem(activeItem.itemId));
  const holdingSovereignTek = activeItem?.itemId === 'sovereign_tek_rifle';
  const holdingBowOrCrossbow =
    activeItem?.itemId === 'bow' || activeItem?.itemId === 'crossbow';
  const mountedRangedMode = Boolean(riddenDino && holdingRanged);
  const isWildTameable = Boolean(
    interactableDino &&
      !interactableDino.tamed &&
      !interactableDino.isUnclaimed &&
      !interactableDino.isAlpha &&
      (interactableDino.aiState === 'unconscious' || interactableDino.tameType === 'passive')
  );
  const holdingPassiveFood = Boolean(
    interactableDino &&
      !interactableDino.tamed &&
      !interactableDino.isUnclaimed &&
      !interactableDino.isAlpha &&
      interactableDino.aiState !== 'unconscious' &&
      interactableDino.tameType === 'passive' &&
      activeItem &&
      interactableDino.acceptedFoods.includes(activeItem.itemId)
  );

  // === JOYSTICK CẢM ỨNG ĐỘC LẬP THEO pointerId (NỬA TRÁI) ===
  const updateJoystickFromPoint = (clientX: number, clientY: number) => {
    const rawDx = clientX - joyOriginRef.current.x;
    const rawDy = clientY - joyOriginRef.current.y;
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(dist, JOYSTICK_MAX_RADIUS);
    const angle = Math.atan2(rawDy, rawDx);

    const dx = Math.cos(angle) * clampedDist;
    const dy = Math.sin(angle) * clampedDist;
    setKnobOffset({ x: dx, y: dy });

    const normX = dx / JOYSTICK_MAX_RADIUS;
    const normY = -dy / JOYSTICK_MAX_RADIUS;
    input?.setJoystick(normX, normY);
  };

  const handleJoystickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerIdRef.current !== null) return;
    if (input && !input.claimJoystickPointer(e.pointerId)) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Một số trình duyệt cũ không hỗ trợ capture cho synthetic event
    }
    joyPointerIdRef.current = e.pointerId;

    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    setJoyActive(true);
    updateJoystickFromPoint(e.clientX, e.clientY);
  };

  const handleJoystickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerIdRef.current !== e.pointerId) return;
    updateJoystickFromPoint(e.clientX, e.clientY);
  };

  const handleJoystickEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerIdRef.current !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Bỏ qua nếu đã tự nhả capture
    }
    joyPointerIdRef.current = null;
    input?.releaseJoystickPointer(e.pointerId);
    setJoyActive(false);
    setKnobOffset({ x: 0, y: 0 });
    input?.setJoystick(0, 0);
  };

  // === VÙNG VUỐT XOAY CAMERA ĐỘC LẬP THEO pointerId (NỬA PHẢI) ===
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== null) return;
    if (joyPointerIdRef.current === e.pointerId || harvestPointerIdRef.current === e.pointerId) {
      return;
    }
    if (input && !input.claimLookPointer(e.pointerId)) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Bỏ qua nếu capture không khả dụng
    }
    lookPointerIdRef.current = e.pointerId;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - lookLastRef.current.x;
    const dy = e.clientY - lookLastRef.current.y;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
    input?.addTouchLook(dx * 1.65, dy * 1.45, e.pointerId);
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Bỏ qua nếu capture đã được nhả
    }
    lookPointerIdRef.current = null;
    input?.releaseLookPointer(e.pointerId);
  };

  // === XÁC ĐỊNH TRẠNG THÁI NÚT TƯƠNG TÁC [E] THÔNG MINH (CHỈ SÁNG NỔI BẬT KHI GẦN MỤC TIÊU HỢP LỆ) ===
  let interactActive = false;
  let interactLabel = 'Tương tác';
  let interactClass =
    'border-white/15 bg-slate-950/45 text-slate-400 opacity-45';
  let interactIcon: React.ReactNode = <Hand className="w-4 h-4" />;
  let interactAction: (() => void) | null = null;

  if (mountedBoatSnapshot) {
    interactActive = true;
    interactLabel = 'Rời lái';
    interactClass =
      'border-amber-300 bg-amber-500/65 text-white shadow-amber-900/60 ring-2 ring-amber-300/60';
    interactIcon = <LogOut className="w-4 h-4" />;
    interactAction = onExitBoat;
  } else if (riddenDino) {
    interactActive = true;
    interactLabel = 'Xuống thú';
    interactClass =
      'border-amber-300 bg-amber-500/55 text-white shadow-amber-900/60';
    interactIcon = <LogOut className="w-4 h-4" />;
    interactAction = onDismount;
  } else if (interactableDino) {
    interactActive = true;
    if (holdingSoothingBalm && isWildTameable) {
      interactLabel = 'Thuốc x10';
      interactClass =
        'border-amber-200 bg-gradient-to-br from-amber-500 to-yellow-400 text-slate-950 shadow-amber-900/70 ring-2 ring-amber-200/75';
      interactIcon = <FlaskConical className="w-4 h-4" />;
      interactAction = onUseSoothingBalm;
    } else if (holdingPassiveFood) {
      interactLabel = 'Cho ăn';
      interactClass =
        'border-emerald-300 bg-emerald-500/70 text-white shadow-emerald-900/70 ring-2 ring-emerald-300/65';
      interactIcon = <Hand className="w-4 h-4" />;
      interactAction = onFeedPassiveInteractable;
    } else if (holdingCryopod && interactableDino.tamed) {
      interactLabel = 'Thu Cryo';
      interactClass =
        'border-cyan-300 bg-cyan-500/65 text-white shadow-cyan-900/70 ring-2 ring-cyan-300/65';
      interactIcon = <Snowflake className="w-4 h-4" />;
      interactAction = onCaptureCryopod;
    } else if (interactableDino.tamed) {
      interactLabel = 'Thú [E]';
      interactClass =
        'border-emerald-300 bg-emerald-500/65 text-white shadow-emerald-900/70 ring-2 ring-emerald-300/60';
      interactIcon = <Hand className="w-4 h-4" />;
      interactAction = onOpenDinoModal;
    } else if (interactableDino.isUnclaimed) {
      interactLabel = 'Nhận nuôi';
      interactClass =
        'border-amber-300 bg-amber-500/70 text-slate-950 shadow-amber-900/70 ring-2 ring-amber-300/65';
      interactIcon = <Hand className="w-4 h-4" />;
      interactAction = onOpenDinoModal;
    } else if (interactableDino.tameType === 'passive') {
      interactLabel = 'Cho ăn';
      interactClass =
        'border-amber-300 bg-amber-500/70 text-slate-950 shadow-amber-900/70 ring-2 ring-amber-300/65';
      interactIcon = <Hand className="w-4 h-4" />;
      interactAction = onOpenDinoModal;
    } else {
      interactLabel = 'Thuần hóa';
      interactClass =
        'border-fuchsia-300 bg-fuchsia-500/65 text-white shadow-fuchsia-900/70 ring-2 ring-fuchsia-300/65';
      interactIcon = <Hand className="w-4 h-4" />;
      interactAction = onOpenDinoModal;
    }
  } else if (interactablePoop) {
    interactActive = true;
    interactLabel = 'Nhặt';
    interactClass =
      'border-amber-400 bg-amber-600/65 text-white shadow-amber-950/70 ring-2 ring-amber-300/60';
    interactIcon = <Hand className="w-4 h-4" />;
    interactAction = onCollectPoop;
  } else if (interactableSupplyDrop) {
    interactActive = true;
    interactLabel = 'Tiếp tế';
    interactClass =
      'border-amber-300 bg-amber-500/75 text-slate-950 shadow-amber-900/70 ring-2 ring-amber-200/70';
    interactIcon = <Package className="w-4 h-4" />;
    interactAction = onOpenSupplyDrop;
  } else if (interactableObelisk) {
    interactActive = true;
    interactLabel = 'Obelisk';
    interactClass =
      'border-rose-300 bg-rose-500/75 text-white shadow-rose-900/70 ring-2 ring-rose-300/70';
    interactIcon = <Triangle className="w-4 h-4" />;
    interactAction = onOpenObelisk;
  } else if (interactableDungeon) {
    interactActive = true;
    interactLabel = 'Hầm Ngục';
    interactClass =
      'border-amber-300 bg-purple-600/80 text-amber-100 shadow-purple-950/75 ring-2 ring-amber-300/70';
    interactIcon = <Flame className="w-4 h-4" />;
    interactAction = onOpenDungeon;
  } else if (interactableBoat) {
    interactActive = true;
    interactLabel = 'Thuyền';
    interactClass =
      'border-cyan-300 bg-cyan-500/70 text-slate-950 shadow-cyan-900/70 ring-2 ring-cyan-300/65';
    interactIcon = <Sailboat className="w-4 h-4" />;
    interactAction = onOpenBoatModal;
  } else if (interactableBuilding?.isDoor) {
    interactActive = true;
    interactLabel = interactableBuilding.isOpen ? 'Đóng cửa' : 'Mở cửa';
    interactClass =
      'border-emerald-300 bg-emerald-500/60 text-white shadow-emerald-900/70 ring-2 ring-emerald-300/60';
    interactIcon = <DoorOpen className="w-4 h-4" />;
    interactAction = onInteractBuilding;
  } else if (interactableBuilding?.hasStationUI) {
    interactActive = true;
    interactLabel = 'Mở trạm';
    interactClass =
      'border-orange-300 bg-orange-500/65 text-white shadow-orange-900/70 ring-2 ring-orange-300/60';
    interactIcon = <Box className="w-4 h-4" />;
    interactAction = onInteractBuilding;
  } else if (interactableBuilding && !interactableBuilding.hasStationUI) {
    interactActive = true;
    interactLabel = 'Phá dỡ';
    interactClass =
      'border-amber-300 bg-amber-500/55 text-amber-50 shadow-amber-900/60';
    interactIcon = <Wrench className="w-4 h-4" />;
    interactAction = onDismantleBuilding;
  } else if (interactableTrap?.canCook) {
    interactActive = true;
    interactLabel = 'Nướng';
    interactClass =
      'border-orange-300 bg-orange-500/65 text-white shadow-orange-900/70 ring-2 ring-orange-300/60';
    interactIcon = <Flame className="w-4 h-4" />;
    interactAction = onCookCampfire;
  } else if (interactableTrap) {
    interactActive = true;
    interactLabel = 'Thu hồi';
    interactClass =
      'border-amber-300 bg-amber-500/55 text-amber-50 shadow-amber-900/60';
    interactIcon = <Wrench className="w-4 h-4" />;
    interactAction = onDismantleTrap;
  } else if (isNearWater) {
    interactActive = true;
    interactLabel = 'Uống';
    interactClass =
      'border-sky-300 bg-sky-500/60 text-white shadow-sky-900/70 ring-2 ring-sky-300/60';
    interactIcon = <Droplets className="w-4 h-4" />;
    interactAction = () => input?.triggerDrink();
  }

  return (
    <>
      {/* Vùng vuốt xoay camera cảm ứng nửa phải (z-10, tách hoàn toàn pointerId với Joystick & các nút z-30) */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookEnd}
        onPointerCancel={handleLookEnd}
        onContextMenu={(e) => e.preventDefault()}
        className="pointer-events-auto fixed top-0 right-0 bottom-0 left-1/2 z-10 select-none touch-none"
        aria-label="Vùng xoay camera cảm ứng"
      />

      <div className="pointer-events-none fixed inset-0 z-30 select-none touch-none">
        {/* === JOYSTICK DI CHUYỂN GÓC DƯỚI TRÁI (104px, bottom-3 left-3, TÁCH RỜI BẢNG CHỈ SỐ & CHAT) === */}
        <div
          style={{
            left: 'calc(12px + env(safe-area-inset-left, 0px))',
            bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
          }}
          onTouchStart={stopTouchPropagation}
          onTouchMove={stopTouchPropagation}
          onContextMenu={(e) => e.preventDefault()}
          className="pointer-events-auto fixed z-30 touch-none"
        >
          <div
            onPointerDown={handleJoystickDown}
            onPointerMove={handleJoystickMove}
            onPointerUp={handleJoystickEnd}
            onPointerCancel={handleJoystickEnd}
            className={`relative flex h-[104px] w-[104px] items-center justify-center rounded-full border-2 backdrop-blur-md transition-colors touch-none ${
              joyActive
                ? 'border-emerald-400/80 bg-slate-900/55 shadow-[0_0_20px_rgba(52,211,153,0.28)]'
                : 'border-white/25 bg-slate-950/42'
            }`}
          >
            <div className="h-[48px] w-[48px] rounded-full border border-white/10" />
            <div
              style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
              className={`absolute h-[42px] w-[42px] rounded-full border-2 shadow-lg transition-colors ${
                joyActive
                  ? 'border-emerald-300 bg-emerald-400/85'
                  : 'border-white/40 bg-white/30'
              }`}
            />
          </div>
        </div>

        {/* === CỤM NÚT VÒNG CUNG NGÓN CÁI BÊN PHẢI (NỬA DƯỚI MÀN HÌNH, CÁCH MINIMAP >= 36px, KHOẢNG CÁCH NÚT >= 10px) === */}
        <div
          style={{
            right: 'calc(12px + env(safe-area-inset-right, 0px))',
            bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
          }}
          onPointerDown={stopTouchPropagation}
          onTouchStart={stopTouchPropagation}
          onTouchMove={stopTouchPropagation}
          onContextMenu={(e) => e.preventDefault()}
          className="pointer-events-none fixed z-30 h-[164px] w-[224px] touch-none"
        >
          {/* 1. NÚT CHÍNH (56x56px) — Góc dưới cùng phải (bottom-3 right-3): Thu thập / ⚔️ Tấn công / Hạ thủy thuyền */}
          {!mountedBoatSnapshot && (
          <button
            type="button"
            style={{ right: 0, bottom: 0 }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onTouchStart={stopTouchPropagation}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              harvestPointerIdRef.current = e.pointerId;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Bỏ qua nếu không hỗ trợ capture
              }
              input?.triggerAttack();
              if (!holdingPlaceable && !holdingSpyglass && !holdingCryopodFilled && !holdingBola) {
                setHarvestHeld(true);
                input?.setMobileHarvestHeld(true);
              }
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              if (harvestPointerIdRef.current === e.pointerId) {
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // Bỏ qua
                }
                stopHarvestHold();
              }
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              if (harvestPointerIdRef.current === e.pointerId) {
                stopHarvestHold();
              }
            }}
            aria-label={
              mountedRangedMode
                ? holdingBowOrCrossbow
                  ? 'Kéo cung bắn'
                  : 'Bắn súng'
                : riddenDino
                ? 'Tấn công thú cưỡi'
                : holdingBoat
                ? 'Hạ thủy thuyền'
                : holdingCryopodFilled
                ? 'Thả thú từ Cryopod'
                : holdingSpyglass
                ? 'Phóng đại Ống nhòm'
                : holdingPlaceable
                ? 'Đặt công trình hoặc bẫy'
                : holdingBola
                ? 'Ném Bola'
                : 'Thu thập hoặc Đánh'
            }
            className={`pointer-events-auto absolute flex h-[56px] w-[56px] flex-col items-center justify-center rounded-full border-2 shadow-xl backdrop-blur-md select-none touch-none transition ${
              harvestHeld
                ? mountedRangedMode
                  ? 'scale-95 ring-4 ring-amber-300/90 brightness-115'
                  : riddenDino
                  ? 'scale-95 ring-4 ring-rose-300/85 brightness-110'
                  : 'scale-95 ring-4 ring-emerald-300/80 brightness-110'
                : 'active:scale-90'
            } ${
              mountedRangedMode
                ? 'border-amber-300 bg-gradient-to-br from-amber-500/90 to-orange-600/85 text-slate-950 shadow-amber-950/70'
                : riddenDino
                ? 'border-rose-300 bg-gradient-to-br from-rose-500/85 to-orange-500/85 text-white shadow-rose-950/70'
                : holdingBoat || holdingCryopodFilled
                ? 'border-cyan-300 bg-cyan-500/75 text-slate-950 shadow-cyan-900/60'
                : hasTarget || holdingPlaceable
                ? 'border-emerald-300 bg-emerald-500/75 text-slate-950 shadow-emerald-900/60'
                : holdingBola || holdingSpyglass
                ? 'border-yellow-300 bg-yellow-500/65 text-slate-950'
                : 'border-amber-300/75 bg-amber-500/45 text-amber-100'
            }`}
          >
            {mountedRangedMode ? (
              <span className="text-[20px] leading-none">
                {holdingBowOrCrossbow ? '🏹' : '🔫'}
              </span>
            ) : riddenDino ? (
              <Swords className="w-5 h-5" />
            ) : holdingBoat ? (
              <Sailboat className="w-5 h-5" />
            ) : holdingCryopodFilled ? (
              <Snowflake className="w-5 h-5" />
            ) : holdingSpyglass ? (
              <Binoculars className="w-5 h-5" />
            ) : holdingBuilding ? (
              <Hammer className="w-5 h-5" />
            ) : holdingTrap ? (
              <Columns3 className="w-5 h-5" />
            ) : holdingBola ? (
              <Orbit className="w-5 h-5" />
            ) : (
              <Pickaxe className="w-5 h-5" />
            )}
            <span className="text-[8.5px] font-extrabold leading-none mt-0.5">
              {mountedRangedMode
                ? 'Bắn'
                : riddenDino
                ? 'Tấn công'
                : holdingBoat
                ? 'Hạ thủy'
                : holdingCryopodFilled
                ? 'Thả thú'
                : holdingSpyglass
                ? 'Nhắm 3x'
                : holdingBuilding
                ? 'Xây'
                : holdingTrap
                ? 'Đặt'
                : holdingBola
                ? 'Ném'
                : 'Thu thập'}
            </span>
          </button>
          )}

          {/* 1b. NÚT PHỤ 🦖 CẮN (44x44px) — Chỉ hiện khi đang cưỡi thú & cầm Cung/Súng để tách riêng bắn vũ khí và thú cắn cận chiến */}
          {mountedRangedMode && (
            <button
              type="button"
              style={{
                right: 110,
                bottom: riddenDino?.canCarry ? 108 : 56,
              }}
              onTouchStart={stopTouchPropagation}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                input?.triggerMountBite();
              }}
              aria-label="Thú cưỡi cắn cận chiến"
              className="pointer-events-auto absolute flex h-[44px] w-[44px] flex-col items-center justify-center rounded-full border-2 border-rose-300 bg-gradient-to-br from-rose-600/85 to-red-600/80 text-white shadow-lg shadow-rose-950/65 backdrop-blur-md active:scale-90 transition"
            >
              <span className="text-[14px] leading-none">🦖</span>
              <span className="text-[8px] font-extrabold leading-none mt-0.5">Cắn</span>
            </button>
          )}

          {/* 1c. NÚT CHUYỂN CHẾ ĐỘ SÚNG TEK THẦN THOẠI (44x44px) — Cạnh cụm nút bắn phía dưới, tự dịch lên trên nếu đang hiện nút Bay xuống */}
          {holdingSovereignTek && !mountedBoatSnapshot && (
            <button
              type="button"
              style={{
                right: showVerticalControls ? 164 : 114,
                bottom: showVerticalControls ? 56 : 4,
              }}
              onTouchStart={stopTouchPropagation}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                toggleTekRifleMode();
              }}
              aria-label="Chuyển chế độ Súng Tek Thần Thoại"
              className={`pointer-events-auto absolute flex h-[44px] min-w-[54px] flex-col items-center justify-center rounded-2xl border-2 px-1.5 shadow-lg backdrop-blur-md active:scale-90 transition ${
                tekRifleMode === 'tranq'
                  ? 'border-purple-300 bg-purple-600/80 text-purple-50 shadow-purple-950/70 ring-2 ring-purple-300/60'
                  : 'border-cyan-300 bg-cyan-600/75 text-cyan-50 shadow-cyan-950/70'
              }`}
            >
              <span className="text-[12px] leading-none">
                {tekRifleMode === 'tranq' ? '💤' : '⚡'}
              </span>
              <span className="text-[7.5px] font-black leading-none mt-0.5 whitespace-nowrap">
                {tekRifleMode === 'tranq' ? '🔄 Gây mê' : '🔄 Plasma'}
              </span>
            </button>
          )}

          {/* 2. NÚT PHỤ 1 (44x44px) — Bên trái nút Thu thập (cách 10px): Nhảy / ⬆️ Bay lên / Nổi lên */}
          {!mountedBoatSnapshot && (
          <button
            type="button"
            style={{ right: 66, bottom: 4 }}
            onTouchStart={stopTouchPropagation}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (showVerticalControls) {
                input?.setMobileAscend(true);
              } else {
                input?.triggerJump();
              }
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              if (showVerticalControls) input?.setMobileAscend(false);
            }}
            onPointerLeave={() => {
              if (showVerticalControls) input?.setMobileAscend(false);
            }}
            onPointerCancel={() => {
              if (showVerticalControls) input?.setMobileAscend(false);
            }}
            aria-label={isFlyer ? 'Bay lên' : isAquatic ? 'Nổi lên' : 'Nhảy'}
            className="pointer-events-auto absolute flex h-[44px] w-[44px] flex-col items-center justify-center rounded-full border-2 border-sky-300/80 bg-slate-950/80 text-white shadow-xl backdrop-blur-md active:scale-90 transition"
          >
            <ArrowUp className="w-4 h-4 text-sky-200" />
            <span className="text-[7.5px] font-bold leading-none">
              {isFlyer ? 'Bay lên' : isAquatic ? 'Nổi lên' : 'Nhảy'}
            </span>
          </button>
          )}

          {/* 2b. NÚT ⬇️ BAY XUỐNG / LẶN XUỐNG (44x44px) — Tách rời hoàn toàn khỏi Minimap ở nửa dưới bên phải */}
          {!mountedBoatSnapshot && showVerticalControls && (
            <button
              type="button"
              style={{ right: 118, bottom: 4 }}
              onTouchStart={stopTouchPropagation}
              onPointerDown={(e) => {
                e.stopPropagation();
                input?.setMobileDescend(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                input?.setMobileDescend(false);
              }}
              onPointerLeave={() => {
                input?.setMobileDescend(false);
              }}
              onPointerCancel={() => {
                input?.setMobileDescend(false);
              }}
              aria-label={isFlyer ? 'Bay xuống' : 'Lặn xuống'}
              className="pointer-events-auto absolute flex h-[44px] w-[44px] flex-col items-center justify-center rounded-full border-2 border-indigo-300/85 bg-slate-950/82 text-indigo-100 shadow-xl backdrop-blur-md active:scale-90 transition"
            >
              <ArrowDown className="w-4 h-4 text-indigo-200" />
              <span className="text-[7px] font-bold leading-none whitespace-nowrap">
                {isFlyer ? 'Bay xuống' : 'Lặn'}
              </span>
            </button>
          )}

          {/* 2c. NÚT 🛬 HẠ CÁNH TỰ ĐỘNG (44x44px) — Bấm 1 lần để tự động hạ dần xuống mặt đất an toàn */}
          {!mountedBoatSnapshot && isFlyer && riddenDino?.isFlying && (
            <button
              type="button"
              style={{ right: 170, bottom: 4 }}
              onTouchStart={stopTouchPropagation}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                input?.triggerAutoLand();
              }}
              aria-label="Hạ cánh an toàn"
              className="pointer-events-auto absolute flex h-[44px] w-[44px] flex-col items-center justify-center rounded-full border-2 border-emerald-300/85 bg-emerald-600/70 text-emerald-50 shadow-xl backdrop-blur-md active:scale-90 transition"
            >
              <span className="text-[13px] leading-none">🛬</span>
              <span className="text-[7px] font-extrabold leading-none mt-0.5 whitespace-nowrap">
                Hạ cánh
              </span>
            </button>
          )}

          {/* 3. NÚT PHỤ 2 (42x42px) — Phía trên-trái nút Thu thập: Tương tác [E] (CHỈ HIỆN KHI ĐỨNG GẦN MỤC TIÊU HỢP LỆ) */}
          {interactActive && (
            <button
              type="button"
              style={{ right: 56, bottom: 56 }}
              onTouchStart={stopTouchPropagation}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                if (interactAction) {
                  interactAction();
                }
              }}
              aria-label={interactLabel}
              className={`pointer-events-auto absolute flex h-[42px] w-[42px] flex-col items-center justify-center rounded-full border-2 shadow-lg backdrop-blur-md active:scale-90 transition ${interactClass}`}
            >
              {interactIcon}
              <span className="text-[7.5px] font-extrabold leading-none mt-0.5 max-w-[38px] truncate">
                {interactLabel}
              </span>
            </button>
          )}

          {/* 4. NÚT PHỤ 3 (42x42px) — Phía trên nút Thu thập (cách 10px): Chạy nhanh */}
          <button
            type="button"
            style={{ right: 4, bottom: 66 }}
            onTouchStart={stopTouchPropagation}
            onPointerDown={(e) => {
              e.stopPropagation();
              input?.toggleMobileSprint();
            }}
            aria-label="Chạy nhanh"
            className={`pointer-events-auto absolute flex h-[42px] w-[42px] flex-col items-center justify-center rounded-full border-2 shadow-lg backdrop-blur-md active:scale-90 transition ${
              isSprinting
                ? 'border-amber-300 bg-amber-500/50 text-amber-100 ring-2 ring-amber-300/50'
                : 'border-white/25 bg-slate-950/72 text-slate-200'
            }`}
          >
            <Footprints className="w-4 h-4" />
            <span className="text-[8px] font-bold leading-none mt-0.5">Chạy</span>
          </button>

          {/* 5. NÚT PHỤ 4 (42x42px) — Mép phải phía trên nút Chạy (cách Chạy 10px, cách đáy Minimap >= 40px): Huýt sáo */}
          <button
            type="button"
            style={{ right: 4, bottom: 118 }}
            onTouchStart={stopTouchPropagation}
            onPointerDown={(e) => {
              e.stopPropagation();
              input?.triggerWhistle();
            }}
            aria-label="Huýt sáo ra lệnh thú"
            className="pointer-events-auto absolute flex h-[42px] w-[42px] flex-col items-center justify-center rounded-full border-2 border-cyan-400/70 bg-cyan-500/35 text-cyan-100 shadow-lg backdrop-blur-md active:scale-90 transition"
          >
            <Megaphone className="w-4 h-4 text-cyan-200" />
            <span className="text-[7.5px] font-bold leading-none mt-0.5">Huýt</span>
          </button>

          {/* 6. NÚT NGỮ CẢNH (42x42px) — Đèn pha Thuyền Máy / Kỹ năng thú cưỡi [F] (nằm thấp bên trái Huýt sáo, không chạm Minimap) */}
          {mountedBoatSnapshot?.hasHeadlight ? (
            <button
              type="button"
              style={{ right: 56, bottom: 108 }}
              onTouchStart={stopTouchPropagation}
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleBoatHeadlight(mountedBoatSnapshot.id);
              }}
              aria-label="Bật tắt đèn pha thuyền"
              className={`pointer-events-auto absolute flex h-[42px] w-[42px] flex-col items-center justify-center rounded-full border-2 shadow-lg backdrop-blur-md active:scale-90 transition ${
                mountedBoatSnapshot.headlightOn
                  ? 'border-amber-300 bg-amber-500/60 text-amber-50 ring-2 ring-amber-300/60'
                  : 'border-white/25 bg-slate-950/75 text-slate-200'
              }`}
            >
              <Lightbulb className="w-4 h-4 text-amber-200" />
              <span className="text-[7.5px] font-extrabold leading-none mt-0.5">Đèn pha</span>
            </button>
          ) : riddenDino?.skillName ? (
            <button
              type="button"
              style={{ right: 56, bottom: 108 }}
              disabled={riddenDino.skillCooldown > 0}
              onTouchStart={stopTouchPropagation}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (riddenDino.skillCooldown <= 0) onUseSkill();
              }}
              aria-label="Kỹ năng đặc biệt"
              className={`pointer-events-auto absolute flex h-[42px] w-[42px] flex-col items-center justify-center rounded-full border-2 shadow-lg backdrop-blur-md active:scale-90 transition ${
                riddenDino.skillCooldown > 0
                  ? 'border-white/20 bg-slate-900/75 text-slate-400'
                  : 'border-fuchsia-300 bg-gradient-to-br from-fuchsia-600/75 to-amber-500/65 text-white shadow-fuchsia-950/60'
              }`}
            >
              <Flame className="w-4 h-4 text-amber-200" />
              <span className="text-[7.5px] font-extrabold leading-none mt-0.5">
                {riddenDino.skillCooldown > 0
                  ? `${Math.ceil(riddenDino.skillCooldown)}s`
                  : 'Kỹ năng'}
              </span>
            </button>
          ) : null}

          {/* 7. NÚT NGỮ CẢNH PHỤ (42x42px) — Cắp thú / Xoay 90° / Nhắm 3x */}
          {riddenDino?.canCarry ? (
            <button
              type="button"
              style={{ right: 108, bottom: 56 }}
              onTouchStart={stopTouchPropagation}
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleCarry();
              }}
              aria-label="Cắp thú"
              className={`pointer-events-auto absolute flex h-[42px] w-[42px] flex-col items-center justify-center rounded-full border-2 shadow-lg backdrop-blur-md active:scale-90 transition ${
                riddenDino.carriedDinoName
                  ? 'border-fuchsia-300 bg-fuchsia-500/50 text-fuchsia-100'
                  : 'border-sky-300/80 bg-sky-500/40 text-sky-100'
              }`}
            >
              <Bird className="w-4 h-4" />
              <span className="text-[7.5px] font-bold leading-none mt-0.5">
                {riddenDino.carriedDinoName ? 'Thả thú' : 'Cắp thú'}
              </span>
            </button>
          ) : !riddenDino && !mountedBoatSnapshot && (holdingBuilding || holdingBoat) ? (
            <button
              type="button"
              style={{ right: 108, bottom: 56 }}
              onTouchStart={stopTouchPropagation}
              onPointerDown={(e) => {
                e.stopPropagation();
                onRotateBuilding();
              }}
              aria-label={holdingBoat ? 'Xoay hướng thuyền' : 'Xoay công trình 90 độ'}
              className="pointer-events-auto absolute flex h-[42px] w-[42px] flex-col items-center justify-center rounded-full border-2 border-emerald-400/80 bg-emerald-500/40 text-emerald-100 shadow-lg backdrop-blur-md active:scale-90 transition"
            >
              <RotateCw className="w-4 h-4" />
              <span className="text-[7.5px] font-bold leading-none mt-0.5">
                {holdingBoat ? 'Xoay' : 'Xoay 90°'}
              </span>
            </button>
          ) : !riddenDino && !mountedBoatSnapshot && holdingSpyglass ? (
            <button
              type="button"
              style={{ right: 108, bottom: 56 }}
              onTouchStart={stopTouchPropagation}
              onPointerDown={(e) => {
                e.stopPropagation();
                toggleSpyglassZoom();
              }}
              aria-label="Nhắm Ống nhòm"
              className={`pointer-events-auto absolute flex h-[42px] w-[42px] flex-col items-center justify-center rounded-full border-2 shadow-lg backdrop-blur-md active:scale-90 transition ${
                isSpyglassZoomed
                  ? 'border-amber-300 bg-amber-500/50 text-amber-100'
                  : 'border-amber-400/75 bg-slate-950/75 text-amber-200'
              }`}
            >
              <Binoculars className="w-4 h-4" />
              <span className="text-[7.5px] font-bold leading-none mt-0.5">Nhắm</span>
            </button>
          ) : null}

          {/* 8. Hạ cánh / Lặn xuống (42x42px, bên trái nút Nhảy, chỉ hiện khi cưỡi thú bay/bơi) */}
          {showVerticalControls && (
            <button
              type="button"
              style={{ right: 116, bottom: 4 }}
              onTouchStart={stopTouchPropagation}
              onPointerDown={(e) => {
                e.stopPropagation();
                input?.setMobileDescend(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                input?.setMobileDescend(false);
              }}
              onPointerLeave={() => input?.setMobileDescend(false)}
              onPointerCancel={() => input?.setMobileDescend(false)}
              aria-label={isFlyer ? 'Hạ cánh' : 'Lặn xuống'}
              className="pointer-events-auto absolute flex h-[42px] w-[42px] flex-col items-center justify-center rounded-full border-2 border-amber-300/70 bg-slate-950/78 text-amber-200 shadow-xl backdrop-blur-md active:scale-90 transition"
            >
              <ArrowDown className="w-4 h-4" />
              <span className="text-[8px] font-bold leading-none">
                {isFlyer ? 'Hạ cánh' : 'Lặn'}
              </span>
            </button>
          )}
        </div>
      </div>
    </>
  );
};

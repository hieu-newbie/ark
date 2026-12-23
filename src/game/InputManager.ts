import { isBoatItem, isBuildingItem } from '../data/items';
import { useGameStore } from '../store/gameStore';

export interface MoveVector {
  x: number; // -1 trái, +1 phải
  y: number; // -1 lùi, +1 tiến
}

export interface LookDelta {
  dx: number;
  dy: number;
}

export class InputManager {
  private canvas: HTMLCanvasElement;
  private keys = new Set<string>();

  private joystick: MoveVector = { x: 0, y: 0 };
  private lookDelta: LookDelta = { dx: 0, dy: 0 };
  private readonly moveOut: MoveVector = { x: 0, y: 0 };
  private readonly lookOut: LookDelta = { dx: 0, dy: 0 };

  // Tách biệt hoàn toàn pointerId giữa Joystick nửa trái và Vùng xoay Camera nửa phải
  private joystickPointerId: number | null = null;
  private lookPointerId: number | null = null;

  private jumpQueued = false;
  private attackQueued = false;
  private secondaryAttackQueued = false;
  private drinkQueued = false;
  private carryQueued = false;
  private skillQueued = false;
  private rotateBuildQueued = false;
  private whistleQueued = false;
  private autoLandQueued = false;
  private mobileSprintActive = false;
  private mobileAscendHeld = false;
  private mobileDescendHeld = false;
  private mobileHarvestHeld = false;

  private isMouseDraggingFallback = false;
  private isPrimaryMouseHeld = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onPointerLockChangeBound: () => void;
  private onWindowBlurBound: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onMouseUpBound = this.handleMouseUp.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.onPointerLockChangeBound = this.handlePointerLockChange.bind(this);
    this.onWindowBlurBound = this.handleWindowBlur.bind(this);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('blur', this.onWindowBlurBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.canvas.addEventListener('mousedown', this.onMouseDownBound);
    this.canvas.addEventListener('contextmenu', this.onContextMenuBound);
  }

  private isActivelyPlaying(): boolean {
    const state = useGameStore.getState();
    return (
      state.screen === 'playing' &&
      !state.isDead &&
      !state.isInventoryOpen &&
      !state.isSettingsOpen &&
      !state.isWorldMapOpen &&
      !state.isTamedDinosOpen &&
      !state.isLobbyOpen &&
      !state.isChatOpen &&
      !state.activeDinoModalId &&
      !state.activeStationId &&
      !state.activeBoatModalId &&
      !state.activeSupplyDropId &&
      !state.activeObeliskId
    );
  }

  private isTouchControlsActive(): boolean {
    const mode = useGameStore.getState().settings.controlMode;
    if (mode === 'mobile') return true;
    if (mode === 'pc') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const activeEl = document.activeElement;
    if (
      activeEl &&
      (activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        (activeEl as HTMLElement).isContentEditable)
    ) {
      if (e.code === 'Escape') {
        const state = useGameStore.getState();
        if (state.isChatOpen) {
          state.setChatOpen(false);
          (activeEl as HTMLElement).blur();
        }
      }
      return;
    }

    const state = useGameStore.getState();
    if (state.screen !== 'playing' || state.isDead) return;

    // Nhấn Enter trên PC để mở khung Chat nhanh
    if (
      !e.repeat &&
      e.code === 'Enter' &&
      !state.isInventoryOpen &&
      !state.isSettingsOpen &&
      !state.isWorldMapOpen &&
      !state.isTamedDinosOpen &&
      !state.isLobbyOpen &&
      !state.activeDinoModalId &&
      !state.activeStationId &&
      !state.activeBoatModalId &&
      !state.activeSupplyDropId &&
      !state.activeObeliskId &&
      !state.isChatOpen
    ) {
      e.preventDefault();
      this.exitPointerLock();
      this.keys.clear();
      this.joystick = { x: 0, y: 0 };
      this.isPrimaryMouseHeld = false;
      this.mobileHarvestHeld = false;
      state.setChatOpen(true);
      return;
    }

    // Mở/đóng Túi đồ bằng phím I hoặc Tab (tự động thoát Pointer Lock)
    if (!e.repeat && (e.code === 'KeyI' || e.code === 'Tab')) {
      e.preventDefault();
      if (state.isLobbyOpen || state.isChatOpen) return;
      if (state.activeDinoModalId) {
        state.closeDinoModal();
        return;
      }
      if (state.activeBoatModalId) {
        state.closeBoatModal();
        return;
      }
      if (state.activeSupplyDropId) {
        state.closeSupplyDropModal();
        return;
      }
      if (state.activeObeliskId) {
        state.closeObeliskModal();
        return;
      }
      const willOpen = !state.isInventoryOpen;
      if (willOpen) {
        this.exitPointerLock();
        this.keys.clear();
        this.joystick = { x: 0, y: 0 };
        this.isPrimaryMouseHeld = false;
        this.mobileHarvestHeld = false;
      }
      state.setInventoryOpen(willOpen);
      return;
    }

    // Mở/đóng Bản đồ Toàn đảo bằng phím M (tự động thoát Pointer Lock)
    if (!e.repeat && e.code === 'KeyM') {
      e.preventDefault();
      if (state.isLobbyOpen || state.isChatOpen) return;
      const willOpen = !state.isWorldMapOpen;
      if (willOpen) {
        this.exitPointerLock();
        this.keys.clear();
        this.joystick = { x: 0, y: 0 };
        this.isPrimaryMouseHeld = false;
        this.mobileHarvestHeld = false;
      }
      state.setWorldMapOpen(willOpen);
      return;
    }

    // Mở/đóng Bảng Quản Lý Đàn Thú bằng phím P (tự động nhả Pointer Lock)
    if (!e.repeat && e.code === 'KeyP') {
      e.preventDefault();
      if (state.isLobbyOpen || state.isChatOpen) return;
      const willOpen = !state.isTamedDinosOpen;
      if (willOpen) {
        this.exitPointerLock();
        this.keys.clear();
        this.joystick = { x: 0, y: 0 };
        this.isPrimaryMouseHeld = false;
        this.mobileHarvestHeld = false;
      }
      state.setTamedDinosOpen(willOpen);
      return;
    }

    if (!e.repeat && e.code === 'Escape') {
      if (state.isChatOpen) {
        e.preventDefault();
        state.setChatOpen(false);
        return;
      }
      if (state.isLobbyOpen) {
        e.preventDefault();
        state.setLobbyOpen(false);
        return;
      }
      if (state.activeStationId) {
        e.preventDefault();
        state.closeStationModal();
        return;
      }
      if (state.activeBoatModalId) {
        e.preventDefault();
        state.closeBoatModal();
        return;
      }
      if (state.activeSupplyDropId) {
        e.preventDefault();
        state.closeSupplyDropModal();
        return;
      }
      if (state.activeObeliskId) {
        e.preventDefault();
        state.closeObeliskModal();
        return;
      }
      if (state.isSettingsOpen) {
        e.preventDefault();
        state.setSettingsOpen(false);
        return;
      }
      if (state.isWorldMapOpen) {
        e.preventDefault();
        state.setWorldMapOpen(false);
        return;
      }
      if (state.isTamedDinosOpen) {
        e.preventDefault();
        state.setTamedDinosOpen(false);
        return;
      }
      if (state.activeDinoModalId) {
        e.preventDefault();
        state.closeDinoModal();
        return;
      }
      if (state.isInventoryOpen) {
        e.preventDefault();
        state.setInventoryOpen(false);
        return;
      }
      // Khi không mở modal nào và chuột không khóa -> ESC mở Bảng Cài đặt & Multiplier
      if (!document.pointerLockElement) {
        e.preventDefault();
        this.keys.clear();
        this.joystick = { x: 0, y: 0 };
        this.isPrimaryMouseHeld = false;
        this.mobileHarvestHeld = false;
        state.setSettingsOpen(true);
        return;
      }
    }

    if (
      state.isInventoryOpen ||
      state.isSettingsOpen ||
      state.isWorldMapOpen ||
      state.isTamedDinosOpen ||
      state.isLobbyOpen ||
      state.isChatOpen ||
      state.activeDinoModalId ||
      state.activeStationId ||
      state.activeBoatModalId ||
      state.activeSupplyDropId ||
      state.activeObeliskId
    ) {
      return;
    }

    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      if (e.code === 'Space') {
        this.jumpQueued = true;
      } else if (e.code === 'KeyV') {
        state.toggleCameraMode();
      } else if (e.code === 'KeyE') {
        this.drinkQueued = true;
      } else if (e.code === 'KeyR') {
        const equipped = state.getEquippedItem();
        if (
          equipped &&
          (isBuildingItem(equipped.itemId) || isBoatItem(equipped.itemId)) &&
          !state.ridingDinoId &&
          !state.mountedBoatId
        ) {
          this.rotateBuildQueued = true;
        } else {
          state.toggleActiveWeaponAmmo();
        }
      } else if (e.code === 'KeyB') {
        const equipped = state.getEquippedItem();
        if (equipped?.itemId === 'sovereign_tek_rifle') {
          state.toggleTekRifleMode();
        }
      } else if (e.code === 'KeyG') {
        this.carryQueued = true;
      } else if (e.code === 'KeyC') {
        // Phím C ưu tiên dùng để Bay xuống khi đang cưỡi thú bay; khi cưỡi thú cạn/bơi mới kích hoạt cắp thú
        if (!state.riddenDino?.canFly) {
          this.carryQueued = true;
        }
      } else if (e.code === 'KeyT') {
        this.whistleQueued = true;
      } else if (e.code === 'KeyF') {
        // Khi đang cưỡi thú -> Phím F thi triển Kỹ năng; đang lái thuyền -> bật/tắt đèn pha; đi bộ -> ăn Quả mọng
        if (state.ridingDinoId || state.mountedBoatId) {
          this.skillQueued = true;
        } else {
          state.eatBerry();
        }
      } else if (e.code.startsWith('Digit')) {
        const num = Number(e.code.replace('Digit', ''));
        if (num >= 1 && num <= 6) {
          state.selectHotbarSlot(num - 1);
        }
      }
    }

    this.keys.add(e.code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    if (!this.isActivelyPlaying()) return;
    if (this.isTouchControlsActive()) return;

    if (e.button === 0) {
      if (document.pointerLockElement === this.canvas) {
        this.isPrimaryMouseHeld = true;
        this.attackQueued = true;
      } else {
        try {
          const maybePromise = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {
              this.isPrimaryMouseHeld = true;
              this.attackQueued = true;
            });
          }
        } catch {
          this.isPrimaryMouseHeld = true;
          this.attackQueued = true;
        }
      }
    } else if (e.button === 2) {
      const store = useGameStore.getState();
      const equipped = store.getEquippedItem();
      if (store.ridingDinoId) {
        // Khi đang cưỡi thú: Chuột phải luôn cho phép thú tung đòn cắn cận chiến (ngay cả khi đang cầm Cung/Súng!)
        this.secondaryAttackQueued = true;
      } else if (equipped?.itemId === 'spyglass' && !store.mountedBoatId) {
        store.toggleSpyglassZoom();
      }
      this.isMouseDraggingFallback = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) {
      this.isPrimaryMouseHeld = false;
    } else if (e.button === 2) {
      this.isMouseDraggingFallback = false;
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.isActivelyPlaying()) return;

    if (document.pointerLockElement === this.canvas) {
      this.lookDelta.dx += e.movementX;
      this.lookDelta.dy += e.movementY;
    } else if (this.isMouseDraggingFallback) {
      this.lookDelta.dx += e.clientX - this.lastMouseX;
      this.lookDelta.dy += e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  }

  private handlePointerLockChange(): void {
    const locked = document.pointerLockElement === this.canvas;
    if (!locked) {
      this.isPrimaryMouseHeld = false;
    }
    useGameStore.getState().setPointerLocked(locked);
  }

  private handleWindowBlur(): void {
    this.keys.clear();
    this.joystick = { x: 0, y: 0 };
    this.joystickPointerId = null;
    this.lookPointerId = null;
    this.isMouseDraggingFallback = false;
    this.isPrimaryMouseHeld = false;
    this.mobileHarvestHeld = false;
  }

  public isPrimaryHeld(): boolean {
    if (!this.isActivelyPlaying()) return false;
    return this.isPrimaryMouseHeld;
  }

  public setMobileHarvestHeld(held: boolean): void {
    this.mobileHarvestHeld = held;
  }

  public isHarvestHeld(): boolean {
    if (!this.isActivelyPlaying()) return false;
    return (
      this.mobileHarvestHeld ||
      (this.isPrimaryMouseHeld && document.pointerLockElement === this.canvas)
    );
  }

  public requestPointerLock(): void {
    if (!this.isActivelyPlaying()) return;
    try {
      const maybePromise = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => undefined);
      }
    } catch {
      // Trình duyệt không hỗ trợ hoặc từ chối Pointer Lock
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  public claimJoystickPointer(pointerId: number): boolean {
    if (this.joystickPointerId !== null && this.joystickPointerId !== pointerId) return false;
    if (this.lookPointerId === pointerId) return false;
    this.joystickPointerId = pointerId;
    return true;
  }

  public releaseJoystickPointer(pointerId: number): void {
    if (this.joystickPointerId === pointerId) {
      this.joystickPointerId = null;
      this.joystick.x = 0;
      this.joystick.y = 0;
    }
  }

  public isJoystickPointer(pointerId: number): boolean {
    return this.joystickPointerId === pointerId;
  }

  public claimLookPointer(pointerId: number): boolean {
    if (this.lookPointerId !== null && this.lookPointerId !== pointerId) return false;
    if (this.joystickPointerId === pointerId) return false;
    this.lookPointerId = pointerId;
    return true;
  }

  public releaseLookPointer(pointerId: number): void {
    if (this.lookPointerId === pointerId) {
      this.lookPointerId = null;
    }
  }

  public isLookPointer(pointerId: number): boolean {
    return this.lookPointerId === pointerId;
  }

  public setJoystick(x: number, y: number): void {
    this.joystick.x = Math.max(-1, Math.min(1, x));
    this.joystick.y = Math.max(-1, Math.min(1, y));
  }

  public addTouchLook(dx: number, dy: number, pointerId?: number): void {
    if (!this.isActivelyPlaying()) return;
    if (pointerId !== undefined && this.lookPointerId !== pointerId) return;
    // Chặn bước nhảy đột ngột khi ngón tay rời/chạm lại hoặc đổi điểm cảm ứng
    const clampedDx = Math.max(-85, Math.min(85, dx));
    const clampedDy = Math.max(-85, Math.min(85, dy));
    this.lookDelta.dx += clampedDx;
    this.lookDelta.dy += clampedDy;
  }

  public triggerJump(): void {
    if (!this.isActivelyPlaying()) return;
    this.jumpQueued = true;
  }

  public triggerAttack(): void {
    if (!this.isActivelyPlaying()) return;
    this.attackQueued = true;
  }

  public triggerMountBite(): void {
    if (!this.isActivelyPlaying()) return;
    this.secondaryAttackQueued = true;
  }

  public triggerDrink(): void {
    if (!this.isActivelyPlaying()) return;
    this.drinkQueued = true;
  }

  public triggerInteract(): void {
    if (!this.isActivelyPlaying()) return;
    this.drinkQueued = true;
  }

  public triggerCarry(): void {
    if (!this.isActivelyPlaying()) return;
    this.carryQueued = true;
  }

  public triggerSkill(): void {
    if (!this.isActivelyPlaying()) return;
    this.skillQueued = true;
  }

  public triggerRotateBuild(): void {
    if (!this.isActivelyPlaying()) return;
    this.rotateBuildQueued = true;
  }

  public triggerWhistle(): void {
    if (!this.isActivelyPlaying()) return;
    this.whistleQueued = true;
  }

  public setMobileAscend(held: boolean): void {
    this.mobileAscendHeld = held;
    if (held) {
      this.mobileDescendHeld = false;
      this.jumpQueued = true;
    }
  }

  public setMobileDescend(held: boolean): void {
    this.mobileDescendHeld = held;
    if (held) {
      this.mobileAscendHeld = false;
    }
  }

  public triggerAutoLand(): void {
    if (!this.isActivelyPlaying()) return;
    this.autoLandQueued = true;
  }

  public consumeAutoLand(): boolean {
    const val = this.autoLandQueued;
    this.autoLandQueued = false;
    return val;
  }

  public isInteractHeld(): boolean {
    if (!this.isActivelyPlaying()) return false;
    return this.keys.has('KeyE');
  }

  public isAscending(): boolean {
    if (!this.isActivelyPlaying()) return false;
    return this.keys.has('Space') || this.mobileAscendHeld;
  }

  public isDescending(): boolean {
    if (!this.isActivelyPlaying()) return false;
    return (
      this.keys.has('KeyC') ||
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.keys.has('KeyQ') ||
      this.mobileDescendHeld
    );
  }

  public consumeCarry(): boolean {
    const val = this.carryQueued;
    this.carryQueued = false;
    return val;
  }

  public consumeSkill(): boolean {
    const val = this.skillQueued;
    this.skillQueued = false;
    return val;
  }

  public consumeRotateBuild(): boolean {
    const val = this.rotateBuildQueued;
    this.rotateBuildQueued = false;
    return val;
  }

  public consumeWhistle(): boolean {
    const val = this.whistleQueued;
    this.whistleQueued = false;
    return val;
  }

  public toggleMobileSprint(): boolean {
    this.mobileSprintActive = !this.mobileSprintActive;
    useGameStore.getState().setSprinting(this.mobileSprintActive);
    return this.mobileSprintActive;
  }

  public setMobileSprint(active: boolean): void {
    this.mobileSprintActive = active;
    useGameStore.getState().setSprinting(active);
  }

  public getMoveVector(): MoveVector {
    if (!this.isActivelyPlaying()) {
      this.moveOut.x = 0;
      this.moveOut.y = 0;
      return this.moveOut;
    }

    let kbX = 0;
    let kbY = 0;

    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbX -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kbY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kbY -= 1;

    let x = kbX + this.joystick.x;
    let y = kbY + this.joystick.y;

    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }

    this.moveOut.x = x;
    this.moveOut.y = y;
    return this.moveOut;
  }

  public isSprinting(): boolean {
    if (!this.isActivelyPlaying()) return false;
    return (
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.mobileSprintActive
    );
  }

  public consumeLookDelta(): LookDelta {
    this.lookOut.dx = this.lookDelta.dx;
    this.lookOut.dy = this.lookDelta.dy;
    this.lookDelta.dx = 0;
    this.lookDelta.dy = 0;
    return this.lookOut;
  }

  public consumeJump(): boolean {
    const val = this.jumpQueued;
    this.jumpQueued = false;
    return val;
  }

  public consumeAttack(): boolean {
    const val = this.attackQueued;
    this.attackQueued = false;
    return val;
  }

  public consumeSecondaryAttack(): boolean {
    const val = this.secondaryAttackQueued;
    this.secondaryAttackQueued = false;
    return val;
  }

  public consumeDrink(): boolean {
    const val = this.drinkQueued;
    this.drinkQueued = false;
    return val;
  }

  public reset(): void {
    this.keys.clear();
    this.joystick.x = 0;
    this.joystick.y = 0;
    this.lookDelta.dx = 0;
    this.lookDelta.dy = 0;
    this.joystickPointerId = null;
    this.lookPointerId = null;
    this.jumpQueued = false;
    this.attackQueued = false;
    this.secondaryAttackQueued = false;
    this.drinkQueued = false;
    this.carryQueued = false;
    this.skillQueued = false;
    this.rotateBuildQueued = false;
    this.whistleQueued = false;
    this.mobileSprintActive = false;
    this.mobileAscendHeld = false;
    this.mobileDescendHeld = false;
    this.mobileHarvestHeld = false;
    this.isPrimaryMouseHeld = false;
    useGameStore.getState().setSprinting(false);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('blur', this.onWindowBlurBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.canvas.removeEventListener('mousedown', this.onMouseDownBound);
    this.canvas.removeEventListener('contextmenu', this.onContextMenuBound);
  }
}

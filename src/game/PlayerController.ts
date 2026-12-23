import * as THREE from 'three';
import { DINO_SPECIES } from '../data/dinos';
import {
  isBoatItem,
  isBuildingItem,
  isPureTrapItem,
  isRangedWeaponItem,
  ITEMS,
  isToolOrWeapon,
} from '../data/items';
import { countItemInList, MAX_INVENTORY_SLOTS, useGameStore } from '../store/gameStore';
import {
  BoatItemKey,
  BowAmmoKey,
  BuildingItemKey,
  RifleAmmoKey,
  ToolItemKey,
  TrapItemKey,
} from '../types/game';
import { getTerrainSlopeAngles } from './BiomeSystem';
import { BOAT_SPECS, BoatManager, PlacedBoat } from './BoatManager';
import { BuildingManager } from './BuildingManager';
import { DinoEntity, DinoManager } from './DinoManager';
import { buildDinoMesh, buildGlbDinoModel } from './DinoMeshFactory';
import { DungeonManager } from './DungeonManager';
import { glbModelCache } from './GLBModelCache';
import { InputManager } from './InputManager';
import { ObeliskBossManager } from './ObeliskBossManager';
import {
  buildFirstPersonArms,
  buildPlayerAvatar,
  FirstPersonArmsRig,
  PlayerAvatarRig,
} from './PlayerModelBuilder';
import { ProjectileManager } from './ProjectileManager';
import { soundManager } from './SoundManager';
import { SupplyDropManager } from './SupplyDropManager';
import { MaterialCache } from './TextureGenerator';
import { createToolMesh, disposeObjectGroup, ToolMeshRig } from './ToolMeshFactory';
import { TrapManager } from './TrapManager';
import { World } from './World';

const PLAYER_RADIUS = 0.45;
const EYE_HEIGHT = 1.68;
const WALK_SPEED = 6.4;
const SPRINT_SPEED = 10.6;
const GRAVITY = 24;
const JUMP_SPEED = 8.9;
const ATTACK_COOLDOWN = 0.48;
const SWING_DURATION = 0.3;
const CAMERA_PITCH_MIN = -1.15;
const CAMERA_PITCH_MAX = 1.15;
const CAMERA_DAMP_SPEED = 22;

interface SprintDustPuff {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface NetPlayerShotPayload {
  kind: 'arrow' | 'rifle' | 'plasma';
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  speed: number;
  variant?: 'bullet' | 'dart' | 'shocking_dart' | 'plasma' | 'plasma_tranq';
  fireMode?: 'plasma' | 'tranq';
  isTranq?: boolean;
  ignoreDinoId?: string | null;
}

export class PlayerController {
  public readonly avatar: THREE.Group;
  public readonly fpsRig = new THREE.Group();
  public readonly dustGroup = new THREE.Group();
  public readonly torchLight = new THREE.PointLight(0xffa040, 0, 26, 1.35);
  public readonly position = new THREE.Vector3();
  public onWaterSplash?: (x: number, z: number, count: number, scale?: number) => void;
  public onLocalShotFired?: (shot: NetPlayerShotPayload) => void;

  private sprintDusts: SprintDustPuff[] = [];
  private dustGeom = new THREE.IcosahedronGeometry(0.16, 1);
  private dustSpawnAcc = 0;
  private splashSpawnAcc = 0;
  private footstepAcc = 0;
  private dustFootSide = 1;

  private velocity = new THREE.Vector3();
  private yaw = 0; // Hướng nhìn vào trung tâm hòn đảo (-Z) từ bãi cát phía Nam
  private pitch = -0.08;
  private targetYaw = 0;
  private targetPitch = -0.08;
  private isGrounded = true;

  private playerRig: PlayerAvatarRig;
  private fpsArmsRig: FirstPersonArmsRig;
  private lastArmorVisualKey = '';
  private bareHandPunchSide: 1 | -1 = 1;

  private upperBodyPivot: THREE.Group;
  private headGroup: THREE.Group;
  private leftLegPivot: THREE.Group;
  private rightLegPivot: THREE.Group;
  private leftKneePivot: THREE.Group;
  private rightKneePivot: THREE.Group;
  private leftArmPivot: THREE.Group;
  private leftForearmPivot: THREE.Group;
  private rightArmPivot: THREE.Group;
  private rightForearmPivot: THREE.Group;
  private headbandTailL: THREE.Group;
  private headbandTailR: THREE.Group;
  private blobShadow: THREE.Mesh;
  private shoulderPetMount: THREE.Group;
  private shoulderPetMesh: THREE.Group | null = null;
  private mountedShoulderPetId: string | null = null;

  private tpsToolMount: THREE.Group;
  private fpsToolMount: THREE.Group;
  private tpsToolRig: ToolMeshRig | null = null;
  private fpsToolRig: ToolMeshRig | null = null;
  private equippedToolId: ToolItemKey | null = null;

  private walkPhase = 0;
  private elapsed = 0;
  private attackCooldown = 0;
  private swingTimer = 0;
  // Trạng thái kéo cung, tia lửa đầu nòng, độ giật súng & lệch vai camera khi ngắm bắn trên yên thú
  private isDrawingBow = false;
  private bowDrawProgress = 0;
  private muzzleFlashTimer = 0;
  private gunRecoilTimer = 0;
  private mountedAimBlend = 0;
  // Đồng bộ thời điểm va chạm thật (Hit-Sync) ở đỉnh cú vung (~170ms sau khi bắt đầu vung tay)
  private pendingMeleeHit: {
    timer: number;
    toolId: ToolItemKey | null;
    reach: number;
  } | null = null;
  private mountFootstepAcc = 0;
  private mountAutoLanding = false;
  private isCurrentlyRunning = false;
  private torchBurnAccumulator = 0;
  private holdDismantleTimer = 0;
  private lastRespawnNonce = 0;
  private lastDinoHudSync = 0;
  private lastTreeAxeWarnAt = 0;
  // Tích lũy biến thiên chỉ số sinh tồn để chỉ đẩy sang React HUD tối đa 10 lần/giây (100ms), KHÔNG gọi setState 60Hz!
  private survivalSyncAcc = 0;
  private pendingStaminaDelta = 0;
  private pendingFoodDelta = 0;
  private pendingWaterDelta = 0;
  private pendingHpDelta = 0;

  private readonly world: World;
  private readonly dinos: DinoManager;
  private readonly traps: TrapManager;
  private readonly buildings: BuildingManager;
  private readonly boats: BoatManager;
  private readonly input: InputManager;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly projectiles: ProjectileManager;
  private readonly supplyDrops: SupplyDropManager;
  private readonly bosses: ObeliskBossManager;
  private readonly dungeons: DungeonManager;

  // Rung lắc camera, làm chậm & đẩy lùi khi trúng Gầm Địa Chấn (Seismic Roar) & Rung chấn bước chân Giga/Titanosaur
  private cameraShakeTimer = 0;
  private cameraShakeDuration = 0.25;
  private cameraShakeIntensity = 0;
  private seismicSlowTimer = 0;
  private seismicKnockX = 0;
  private seismicKnockZ = 0;

  private readonly forwardVec = new THREE.Vector3();
  private readonly rightVec = new THREE.Vector3();
  private readonly moveVec = new THREE.Vector3();
  private readonly camLookDir = new THREE.Vector3();
  private readonly arrowOrigin = new THREE.Vector3();
  private readonly torchWorldPos = new THREE.Vector3();
  private readonly seatPos = new THREE.Vector3();
  private readonly aimTargetPos = new THREE.Vector3();
  private readonly aimFireDir = new THREE.Vector3();
  private readonly _tempVec1 = new THREE.Vector3();
  private readonly _tempVec2 = new THREE.Vector3();

  constructor(
    world: World,
    dinos: DinoManager,
    traps: TrapManager,
    buildings: BuildingManager,
    boats: BoatManager,
    input: InputManager,
    camera: THREE.PerspectiveCamera,
    projectiles: ProjectileManager,
    supplyDrops: SupplyDropManager,
    bosses: ObeliskBossManager,
    dungeons: DungeonManager
  ) {
    this.world = world;
    this.dinos = dinos;
    this.traps = traps;
    this.buildings = buildings;
    this.boats = boats;
    this.input = input;
    this.camera = camera;
    this.projectiles = projectiles;
    this.supplyDrops = supplyDrops;
    this.bosses = bosses;
    this.dungeons = dungeons;

    const rig = buildPlayerAvatar();
    this.playerRig = rig;
    this.avatar = rig.avatar;
    this.upperBodyPivot = rig.upperBodyPivot;
    this.headGroup = rig.headGroup;
    this.leftLegPivot = rig.leftLegPivot;
    this.rightLegPivot = rig.rightLegPivot;
    this.leftKneePivot = rig.leftKneePivot;
    this.rightKneePivot = rig.rightKneePivot;
    this.leftArmPivot = rig.leftArmPivot;
    this.leftForearmPivot = rig.leftForearmPivot;
    this.rightArmPivot = rig.rightArmPivot;
    this.rightForearmPivot = rig.rightForearmPivot;
    this.headbandTailL = rig.headbandTailL;
    this.headbandTailR = rig.headbandTailR;
    this.tpsToolMount = rig.tpsToolMount;
    this.shoulderPetMount = rig.shoulderPetMount;
    this.blobShadow = rig.blobShadow;

    this.fpsArmsRig = buildFirstPersonArms();
    this.fpsToolMount = this.fpsArmsRig.fpsToolMount;
    this.fpsRig.add(this.fpsArmsRig.root);
    this.camera.add(this.fpsRig);

    this.syncArmorVisuals();
    this.resetToSpawn();
    this.lastRespawnNonce = useGameStore.getState().respawnNonce;
  }

  private syncArmorVisuals(): void {
    const equippedArmor = useGameStore.getState().equippedArmor;
    const key = `${equippedArmor.chest?.itemId ?? ''}|${equippedArmor.legs?.itemId ?? ''}`;
    if (key === this.lastArmorVisualKey) return;
    this.lastArmorVisualKey = key;
    this.playerRig.updateArmorVisuals(equippedArmor);
    this.fpsArmsRig.updateArmorVisuals(equippedArmor);
  }

  private syncShoulderPetMesh(): void {
    const store = useGameStore.getState();
    const petId = store.shoulderPetId;
    if (petId === this.mountedShoulderPetId) return;

    if (this.shoulderPetMesh) {
      this.shoulderPetMount.remove(this.shoulderPetMesh);
      disposeObjectGroup(this.shoulderPetMesh);
      this.shoulderPetMesh = null;
    }
    this.mountedShoulderPetId = petId;

    if (petId) {
      const petSpecies = store.shoulderPetSpecies ?? 'cat';
      const cachedGlb = glbModelCache.cloneModel(petSpecies);
      const rig = cachedGlb
        ? buildGlbDinoModel(petSpecies, 'normal', cachedGlb.scene, cachedGlb.animations)
        : buildDinoMesh(petSpecies, 'normal');
      rig.blobShadow.visible = false;
      const petScale = THREE.MathUtils.clamp(0.38 / Math.max(0.35, rig.actualHeight), 0.24, 0.82);
      rig.group.scale.setScalar(petScale);
      this.shoulderPetMesh = rig.group;
      this.shoulderPetMount.add(this.shoulderPetMesh);
    }
  }

  private syncEquippedToolMesh(): void {
    const store = useGameStore.getState();
    const rawEquipped = store.getEquippedItem();
    // Mở khóa cầm vũ khí tầm xa (Cung, Nỏ, Súng, Súng Tek Thần Thoại) trên yên cưỡi khủng long!
    const equipped = store.mountedBoatId
      ? null
      : store.ridingDinoId
      ? rawEquipped && isRangedWeaponItem(rawEquipped.itemId)
        ? rawEquipped
        : null
      : rawEquipped;
    const nextToolId: ToolItemKey | null =
      equipped && isToolOrWeapon(equipped.itemId)
        ? (equipped.itemId as ToolItemKey)
        : null;

    if (nextToolId !== this.equippedToolId) {
      this.clearMountedTools();
      this.equippedToolId = nextToolId;

      if (nextToolId) {
        this.tpsToolRig = createToolMesh(nextToolId);
        this.fpsToolRig = createToolMesh(nextToolId);

        if (nextToolId === 'bow') {
          this.tpsToolMount.rotation.set(0, 0, 0);
          this.tpsToolMount.position.set(-0.02, -0.25, 0.14);
          this.fpsToolMount.rotation.set(0, Math.PI, 0);
          this.fpsToolMount.position.set(-0.08, 0.12, -0.26);
        } else if (
          nextToolId === 'crossbow' ||
          nextToolId === 'longneck_rifle' ||
          nextToolId === 'shotgun' ||
          nextToolId === 'assault_rifle' ||
          nextToolId === 'tek_rifle' ||
          nextToolId === 'sovereign_tek_rifle'
        ) {
          this.tpsToolMount.rotation.set(0, 0, 0);
          this.tpsToolMount.position.set(-0.02, -0.24, 0.16);
          this.fpsToolMount.rotation.set(0, Math.PI, 0);
          this.fpsToolMount.position.set(-0.06, 0.1, -0.24);
        } else if (nextToolId === 'spyglass') {
          this.tpsToolMount.rotation.set(0, 0, 0);
          this.tpsToolMount.position.set(-0.02, -0.22, 0.16);
          this.fpsToolMount.rotation.set(0, Math.PI, 0);
          this.fpsToolMount.position.set(-0.06, 0.12, -0.24);
        } else if (nextToolId === 'cryopod' || nextToolId === 'cryopod_filled') {
          this.tpsToolMount.rotation.set(0.15, 0, 0);
          this.tpsToolMount.position.set(-0.02, -0.24, 0.12);
          this.fpsToolMount.rotation.set(0, Math.PI, 0);
          this.fpsToolMount.position.set(-0.04, 0.04, -0.24);
        } else if (nextToolId === 'torch') {
          this.tpsToolMount.rotation.set(0.28, 0, 0);
          this.tpsToolMount.position.set(-0.02, -0.27, 0.1);
          this.fpsToolMount.rotation.set(-0.18, Math.PI, 0);
          this.fpsToolMount.position.set(-0.02, 0.04, -0.22);
        } else if (nextToolId === 'spear' || nextToolId === 'pike') {
          this.tpsToolMount.rotation.set(Math.PI * 0.46, 0, 0);
          this.tpsToolMount.position.set(-0.02, -0.26, 0.08);
          this.fpsToolMount.rotation.set(-1.12, Math.PI, 0);
          this.fpsToolMount.position.set(-0.02, 0.02, -0.22);
        } else {
          this.tpsToolMount.rotation.set(Math.PI * 0.42, 0, -0.1);
          this.tpsToolMount.position.set(-0.02, -0.27, 0.08);
          this.fpsToolMount.rotation.set(0.18, Math.PI + 0.12, 0);
          this.fpsToolMount.position.set(-0.02, 0.02, -0.24);
        }

        const enableShadows = store.settings.quality !== 'low';
        this.tpsToolRig.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = enableShadows;
          }
        });

        this.tpsToolMount.add(this.tpsToolRig.group);
        this.fpsToolMount.add(this.fpsToolRig.group);
      }
    }

    if (this.equippedToolId === 'bow' || this.equippedToolId === 'crossbow') {
      const hasArrows =
        countItemInList(store.items, 'tranq_arrow') > 0 ||
        countItemInList(store.items, 'stone_arrow') > 0;
      if (this.tpsToolRig?.nockedArrow) this.tpsToolRig.nockedArrow.visible = hasArrows;
      if (this.fpsToolRig?.nockedArrow) this.fpsToolRig.nockedArrow.visible = hasArrows;
    }
  }

  private clearMountedTools(): void {
    if (this.tpsToolRig) {
      this.tpsToolMount.remove(this.tpsToolRig.group);
      disposeObjectGroup(this.tpsToolRig.group);
      this.tpsToolRig = null;
    }
    if (this.fpsToolRig) {
      this.fpsToolMount.remove(this.fpsToolRig.group);
      disposeObjectGroup(this.fpsToolRig.group);
      this.fpsToolRig = null;
    }
  }

  private updateTorchLight(dt: number): void {
    const store = useGameStore.getState();
    const isHoldingTorch = this.equippedToolId === 'torch';
    if (!isHoldingTorch) {
      this.torchBurnAccumulator = 0;
      const shoulderLightColor = store.shoulderPetSpecies
        ? DINO_SPECIES[store.shoulderPetSpecies]?.shoulderLightColor
        : undefined;
      if (shoulderLightColor && !store.ridingDinoId) {
        this.torchLight.color.setHex(shoulderLightColor);
        this.torchLight.intensity = 2.1 + Math.sin(this.elapsed * 4.2) * 0.2;
        this.torchLight.position.set(this.position.x, this.position.y + 1.65, this.position.z);
      } else {
        this.torchLight.intensity = 0;
      }
      return;
    }

    this.torchLight.color.setHex(0xffa040);
    const flicker =
      Math.sin(this.elapsed * 18) * 0.25 +
      Math.cos(this.elapsed * 29) * 0.18 +
      Math.sin(this.elapsed * 7) * 0.15;

    this.torchLight.intensity = 3.2 + flicker;

    const scalePulse = 1 + flicker * 0.16;
    if (this.tpsToolRig?.flameGroup) {
      this.tpsToolRig.flameGroup.scale.set(scalePulse, 1 + flicker * 0.25, scalePulse);
    }
    if (this.fpsToolRig?.flameGroup) {
      this.fpsToolRig.flameGroup.scale.set(scalePulse, 1 + flicker * 0.25, scalePulse);
    }

    const cameraMode = useGameStore.getState().cameraMode;
    const activeFlame =
      cameraMode === 'first' ? this.fpsToolRig?.flameGroup : this.tpsToolRig?.flameGroup;
    if (activeFlame) {
      activeFlame.getWorldPosition(this.torchWorldPos);
      this.torchLight.position.copy(this.torchWorldPos);
    } else {
      this.torchLight.position.set(this.position.x, this.position.y + 1.6, this.position.z);
    }

    if (
      !store.isInventoryOpen &&
      !store.isSettingsOpen &&
      !store.activeDinoModalId &&
      !store.activeStationId &&
      !store.activeBoatModalId &&
      !store.activeSupplyDropId &&
      !store.activeObeliskId &&
      !store.isDead
    ) {
      this.torchBurnAccumulator += dt;
      if (this.torchBurnAccumulator >= 5) {
        this.torchBurnAccumulator -= 5;
        store.damageEquippedTool(1);
      }
    }
  }

  public dismountCurrentDino(): void {
    const store = useGameStore.getState();
    if (!store.ridingDinoId) return;

    const dino = this.dinos.getDinoById(store.ridingDinoId);
    if (dino) {
      this.dinos.stopRiding(dino.id);

      const dropDist = dino.colliderRadius * (dino.variant === 'alpha' ? 1.15 : 1) + 1.65;
      const sideX = Math.cos(dino.yaw) * dropDist;
      const sideZ = -Math.sin(dino.yaw) * dropDist;
      const dropX = dino.position.x + sideX;
      const dropZ = dino.position.z + sideZ;
      const groundY = this.world.getTerrainHeight(dropX, dropZ);
      this.position.set(dropX, Math.max(groundY, this.world.waterLevel - 0.5), dropZ);
      this.velocity.set(0, 0, 0);
      this.isGrounded = true;
    }

    store.setRidingDino(null, null);
    store.pushNotice('Đã xuống thú cưỡi an toàn');
  }

  public exitCurrentBoat(): void {
    const store = useGameStore.getState();
    if (!store.mountedBoatId) return;

    const boat = this.boats.getBoatById(store.mountedBoatId);
    if (boat) {
      this.boats.getSafeDismountPosition(boat, this.position);
      this.velocity.set(0, 0, 0);
      this.isGrounded = true;
    }

    store.setMountedBoat(null, null);
    store.pushNotice('Đã rời khỏi bánh lái thuyền an toàn');
  }

  public getYaw(): number {
    return this.yaw;
  }

  public getIsDrawingBow(): boolean {
    return this.isDrawingBow;
  }

  public getPitch(): number {
    return this.pitch;
  }

  public setTransform(
    pos: { x: number; y: number; z: number },
    yaw: number,
    pitch: number
  ): void {
    const terrainY = this.world.getTerrainHeight(pos.x, pos.z);
    const supportY = this.buildings.getSupportFloorY(pos.x, pos.z, pos.y + 0.5);
    const boatDeckY = this.boats.getSupportDeckY(pos.x, pos.z);
    const minY = Math.max(
      terrainY,
      supportY ?? -999,
      boatDeckY ?? -999,
      this.world.waterLevel - 0.65
    );
    this.position.set(pos.x, Math.max(pos.y, minY), pos.z);
    this.yaw = Number.isFinite(yaw) ? yaw : 0;
    this.pitch = THREE.MathUtils.clamp(
      Number.isFinite(pitch) ? pitch : -0.08,
      CAMERA_PITCH_MIN,
      CAMERA_PITCH_MAX
    );
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.velocity.set(0, 0, 0);
    this.isGrounded = true;
    this.lastRespawnNonce = useGameStore.getState().respawnNonce;
    this.world.ensureChunksAround(this.position.x, this.position.z);
    this.syncAvatarAndCamera();
  }

  public isHoldingTorch(): boolean {
    return this.equippedToolId === 'torch';
  }

  public getIsRunning(): boolean {
    return this.isCurrentlyRunning;
  }

  public getIsAttacking(): boolean {
    return this.swingTimer > 0;
  }

  public getHeldToolId(): ToolItemKey | null {
    return this.equippedToolId;
  }

  public resetToSpawn(forceBeach = false): void {
    const store = useGameStore.getState();
    const useBed = !forceBeach && store.respawnMode === 'bed' && Boolean(store.respawnPoint);
    if (useBed && store.respawnPoint) {
      const rp = store.respawnPoint;
      const supportY = this.buildings.getSupportFloorY(rp.x, rp.z, rp.y + 0.6);
      const baseFloor = Math.max(
        rp.y,
        supportY ?? -999,
        this.world.getTerrainHeight(rp.x, rp.z)
      );
      this.position.set(rp.x, baseFloor, rp.z);
      if (rp.kind === 'sleeping_bag') {
        this.buildings.removeBuildingById(rp.trapId);
        this.traps.removeTrapById(rp.trapId);
        store.pushNotice('Đã hồi sinh tại Túi ngủ (Túi ngủ đã được sử dụng hết)!', 'levelup');
      } else {
        store.pushNotice('Đã hồi sinh tại Giường gỗ cố định!', 'levelup');
      }
    } else {
      const safe = this.world.getSafeSpawnPoint();
      this.position.copy(safe);
    }
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = -0.08;
    this.targetYaw = 0;
    this.targetPitch = -0.08;
    this.isGrounded = true;
    this.attackCooldown = 0;
    this.swingTimer = 0;
    this.pendingMeleeHit = null;
    this.mountFootstepAcc = 0;
    this.survivalSyncAcc = 0;
    this.pendingStaminaDelta = 0;
    this.pendingFoodDelta = 0;
    this.pendingWaterDelta = 0;
    this.pendingHpDelta = 0;
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();
    this.world.ensureChunksAround(this.position.x, this.position.z);
    this.syncAvatarAndCamera();
  }

  public update(dt: number): void {
    this.elapsed += dt;
    const store = useGameStore.getState();

    if (store.respawnNonce !== this.lastRespawnNonce) {
      this.lastRespawnNonce = store.respawnNonce;
      this.resetToSpawn();
      this.input.reset();
    }

    this.syncEquippedToolMesh();
    this.syncShoulderPetMesh();
    this.syncArmorVisuals();

    if (store.isDead) {
      this.pendingMeleeHit = null;
      this.traps.clearGhost();
      this.buildings.clearGhost();
      this.boats.clearGhost();
      this.updateSprintDust(dt, false);
      this.syncAvatarAndCamera();
      this.updateTorchLight(dt);
      return;
    }

    if (
      store.isInventoryOpen ||
      store.isWorldMapOpen ||
      store.isTamedDinosOpen ||
      store.isSettingsOpen ||
      store.isLobbyOpen ||
      store.isChatOpen ||
      store.activeDinoModalId ||
      store.activeStationId ||
      store.activeBoatModalId ||
      store.activeSupplyDropId ||
      store.activeObeliskId
    ) {
      this.isCurrentlyRunning = false;
      this.traps.clearGhost();
      this.buildings.clearGhost();
      this.boats.clearGhost();
      this.input.consumeLookDelta();
      this.input.consumeAttack();
      this.input.consumeJump();
      this.input.consumeDrink();
      this.input.consumeCarry();
      this.input.consumeSkill();
      this.input.consumeRotateBuild();
      this.input.consumeWhistle();
      this.syncAvatarAndCamera();
      this.updateTorchLight(dt);
      return;
    }

    // Luồng điều khiển khi đang cưỡi (Cạn / Bơi / Bay 3D)
    if (store.ridingDinoId) {
      this.pendingMeleeHit = null;
      this.traps.clearGhost();
      this.buildings.clearGhost();
      this.boats.clearGhost();
      this.updateSprintDust(dt, false);
      const mount = this.dinos.getDinoById(store.ridingDinoId);
      if (mount && mount.aiState === 'ridden' && mount.hp > 0) {
        this.updateRiding(dt, mount);
        return;
      } else {
        this.dismountCurrentDino();
      }
    }

    // Luồng điều khiển khi đang lái Thuyền (Bè Gỗ / Thuyền Máy vượt đại dương)
    if (store.mountedBoatId) {
      this.traps.clearGhost();
      this.buildings.clearGhost();
      this.boats.clearGhost();
      this.updateSprintDust(dt, false);
      const boat = this.boats.getBoatById(store.mountedBoatId);
      if (boat && boat.hp > 0) {
        this.updateDrivingBoat(dt, boat);
        return;
      } else {
        this.exitCurrentBoat();
      }
    }

    // Ống nhòm: tự tắt zoom nếu đổi sang vật phẩm khác; mượt mà phóng to FOV 68 -> 22
    if (this.equippedToolId !== 'spyglass' && store.isSpyglassZoomed) {
      store.setSpyglassZoomed(false);
    }
    const isZoomed = this.equippedToolId === 'spyglass' && store.isSpyglassZoomed;
    const targetFov = isZoomed ? 22 : 68;
    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 12);
      this.camera.updateProjectionMatrix();
    }

    // 1. Xoay camera mượt có damping + áp dụng Độ nhạy Camera (0.3x..2.0x) & kẹp pitch [-1.15, 1.15]
    const look = this.input.consumeLookDelta();
    const sensScale = store.settings.cameraSensitivity || 1.0;
    const lookSensitivity = (isZoomed ? 0.00095 : 0.0026) * sensScale;
    this.targetYaw -= look.dx * lookSensitivity;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch - look.dy * lookSensitivity,
      CAMERA_PITCH_MIN,
      CAMERA_PITCH_MAX
    );
    const camDamp = 1 - Math.exp(-CAMERA_DAMP_SPEED * dt);
    this.yaw += (this.targetYaw - this.yaw) * camDamp;
    this.pitch += (this.targetPitch - this.pitch) * camDamp;

    // 2. Di chuyển đi bộ (áp dụng tốc độ Giáp Tek +30% / Giáp Chúa Tể +25%, làm chậm Địa Chấn & quá tải!)
    if (this.cameraShakeTimer > 0) {
      this.cameraShakeTimer = Math.max(0, this.cameraShakeTimer - dt);
    }
    if (this.seismicSlowTimer > 0) {
      this.seismicSlowTimer = Math.max(0, this.seismicSlowTimer - dt);
    }

    const currentWeight = store.getPlayerWeight();
    const isEncumbered = currentWeight > store.stats.maxWeight;
    const armorSummary = store.getArmorSummary();
    const armorSpeedMult = 1 + armorSummary.speedBonus;

    const moveInput = this.input.getMoveVector();
    const isMoving = Math.hypot(moveInput.x, moveInput.y) > 0.06;

    const wantsSprint =
      !isEncumbered && this.input.isSprinting() && isMoving && store.stats.stamina > 1.5;
    this.isCurrentlyRunning = wantsSprint;
    if (!wantsSprint && store.isSprinting && (store.stats.stamina <= 1.5 || isEncumbered)) {
      this.input.setMobileSprint(false);
    }

    const inShallowWater = !this.dungeons.isInDungeon() && this.position.y < this.world.waterLevel - 0.15;
    const statSpeedMult = store.stats.speedMultiplier ?? 1.0;
    let speed =
      (wantsSprint ? SPRINT_SPEED : WALK_SPEED) *
      armorSpeedMult *
      statSpeedMult *
      this.bosses.getPlayerSpeedMultiplier() *
      (this.seismicSlowTimer > 0 ? 0.45 : 1.0);
    if (inShallowWater) speed *= 0.72;
    if (isEncumbered) speed *= 0.28;

    this.forwardVec.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    this.rightVec.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

    this.moveVec
      .set(0, 0, 0)
      .addScaledVector(this.forwardVec, moveInput.y)
      .addScaledVector(this.rightVec, moveInput.x);

    if (this.moveVec.lengthSq() > 1) {
      this.moveVec.normalize();
    }

    this.position.x += (this.moveVec.x * speed + this.seismicKnockX) * dt;
    this.position.z += (this.moveVec.z * speed + this.seismicKnockZ) * dt;
    if (Math.hypot(this.seismicKnockX, this.seismicKnockZ) > 0.1) {
      const kDamp = Math.exp(-7.5 * dt);
      this.seismicKnockX *= kDamp;
      this.seismicKnockZ *= kDamp;
    } else {
      this.seismicKnockX = 0;
      this.seismicKnockZ = 0;
    }

    // 3. Nhảy & trọng lực (Bộ Giáp Tek Chúa Tể tăng +35% lực nhảy giúp nhảy né Gầm Địa Chấn dễ dàng!)
    let jumpStaminaCost = 0;
    if (
      !isEncumbered &&
      this.input.consumeJump() &&
      this.isGrounded &&
      store.stats.stamina >= 12
    ) {
      this.velocity.y = JUMP_SPEED * (1 + armorSummary.jumpBonus);
      this.isGrounded = false;
      jumpStaminaCost = 14;
    } else {
      this.input.consumeJump();
    }

    this.velocity.y -= GRAVITY * dt;
    // Sinomacrops trên vai đóng vai trò cánh lượn mini khi giữ Space trên không
    if (
      store.shoulderPetSpecies === 'sinomacrops' &&
      !this.isGrounded &&
      this.input.isAscending() &&
      this.velocity.y < -2.2
    ) {
      this.velocity.y = -2.2;
    }
    this.position.y += this.velocity.y * dt;

    let terrainY = this.world.getTerrainHeight(this.position.x, this.position.z);
    let supportY: number | null = null;
    let boatDeckY: number | null = null;
    let floorY: number;
    if (this.dungeons.isInDungeon()) {
      this.dungeons.clampToArena(this.position, 2.0);
      terrainY = this.dungeons.getArenaFloorY();
      floorY = terrainY;
    } else {
      this.world.resolveCollisions(this.position, PLAYER_RADIUS);
      this.traps.resolvePlayerCollisions(this.position, 0.42);
      this.buildings.resolveEntityCollisions(this.position, PLAYER_RADIUS, 'small');
      supportY = this.buildings.getSupportFloorY(
        this.position.x,
        this.position.z,
        this.position.y
      );
      boatDeckY = this.boats.getSupportDeckY(this.position.x, this.position.z);
      floorY = Math.max(
        terrainY,
        supportY ?? -999,
        boatDeckY ?? -999,
        this.world.waterLevel - 0.65
      );
    }

    if (this.position.y <= floorY) {
      this.position.y = floorY;
      this.velocity.y = 0;
      this.isGrounded = true;
    } else {
      this.isGrounded = false;
    }

    const nearWater = terrainY <= this.world.waterLevel + 1.25;
    store.setNearWater(nearWater);

    // 4. Hoạt ảnh, bóng xem trước Thuyền / Công trình (Snap-Grid) / Bẫy & đồng bộ camera
    const equippedHotbarItem = store.getEquippedItem();
    const activeBoatKind: BoatItemKey | null =
      equippedHotbarItem && isBoatItem(equippedHotbarItem.itemId)
        ? (equippedHotbarItem.itemId as BoatItemKey)
        : null;
    const activeBuildingKind: BuildingItemKey | null =
      equippedHotbarItem && isBuildingItem(equippedHotbarItem.itemId)
        ? (equippedHotbarItem.itemId as BuildingItemKey)
        : null;
    const activeTrapKind: TrapItemKey | null =
      equippedHotbarItem && isPureTrapItem(equippedHotbarItem.itemId)
        ? (equippedHotbarItem.itemId as TrapItemKey)
        : null;

    if (this.input.consumeRotateBuild()) {
      if (activeBoatKind) {
        this.boats.rotateGhost();
      } else if (activeBuildingKind) {
        this.buildings.rotateGhost90();
      }
    }
    this.buildings.updateGhostPreview(activeBuildingKind, this.position, this.yaw);
    this.traps.updateGhostPreview(activeTrapKind, this.position, this.yaw);
    this.boats.updateGhostPreview(activeBoatKind, this.position, this.yaw);

    this.animateLimbs(dt, isMoving, wantsSprint);
    this.updateSprintDust(dt, wantsSprint && isMoving && this.isGrounded && !inShallowWater);
    if (isMoving && this.isGrounded) {
      this.footstepAcc += dt;
      const stepInterval = wantsSprint ? 0.29 : 0.44;
      if (this.footstepAcc >= stepInterval) {
        this.footstepAcc = 0;
        const biome = this.world.getBiomeAt(this.position.x, this.position.z);
        const surface = inShallowWater
          ? 'water'
          : supportY !== null || boatDeckY !== null
          ? 'stone'
          : biome === 'snow'
          ? 'snow'
          : biome === 'beach' || biome === 'desert'
          ? 'sand'
          : 'grass';
        soundManager.playFootstep(surface, wantsSprint ? 'human_sprint' : 'human');
      }
    } else {
      this.footstepAcc = 0.22;
    }
    if (inShallowWater && isMoving) {
      this.splashSpawnAcc += dt;
      if (this.splashSpawnAcc >= 0.14) {
        this.splashSpawnAcc = 0;
        this.onWaterSplash?.(this.position.x, this.position.z, 5, wantsSprint ? 1.15 : 0.85);
      }
    } else {
      this.splashSpawnAcc = 0;
    }
    this.syncAvatarAndCamera();
    this.updateTorchLight(dt);

    // 5. Dò mục tiêu khủng long, công trình, bẫy gần nhất & tài nguyên
    const toolDef = this.equippedToolId ? ITEMS[this.equippedToolId] : null;
    const reach = toolDef?.reach ?? 4.6;

    this.camera.getWorldDirection(this.camLookDir);

    const dinoScanRange = isZoomed ? 95 : 24;
    const aimedDino = this.dinos.findTargetDino(
      this.camera.position,
      this.camLookDir,
      dinoScanRange
    );
    this.dinos.setPlayerAimTarget(aimedDino ? aimedDino.id : null, this.position);
    if (this.input.consumeWhistle()) {
      this.dinos.whistleCycleBehavior(this.position, aimedDino ? aimedDino.id : null);
    }
    const interactDino = this.dinos.findInteractableDino(
      this.position,
      this.camera.position,
      this.camLookDir
    );
    // Tự động nhặt bãi phân (tự nhiên hoặc khủng long thải) khi lướt qua trong 1.8m và túi còn chỗ
    this.tryAutoPickupNearbyFeces(this.position);
    const nearestPoop = this.findNearestAnyFeces(this.position, 3.5);
    const nearestSupplyDrop = this.supplyDrops.findNearestDrop(this.position, 5.8);
    const nearestObelisk = this.bosses.findNearestObelisk(this.position, this.dinos);
    const nearestDungeon = this.dungeons.findInteractableDungeon(this.position);
    const nearestBoat = this.boats.findNearestBoat(this.position, 5.5);
    const nearestBuilding = this.buildings.findNearestBuilding(this.position, 4.8);
    const nearestTrap = this.traps.findNearestTrap(this.position, 4.6);

    const prevInteractId = store.interactableDino?.id ?? null;
    const nextInteractId = interactDino?.id ?? null;
    const prevBoatId = store.interactableBoat?.id ?? null;
    const nextBoatId = nearestBoat?.id ?? null;
    const prevDropId = store.interactableSupplyDrop?.id ?? null;
    const nextDropId = nearestSupplyDrop?.id ?? null;
    const prevObeliskId = store.interactableObelisk?.id ?? null;
    const nextObeliskId = nearestObelisk?.id ?? null;
    const prevDungeonId = store.interactableDungeon?.id ?? null;
    const nextDungeonId = nearestDungeon?.id ?? null;
    if (
      prevInteractId !== nextInteractId ||
      prevBoatId !== nextBoatId ||
      prevDropId !== nextDropId ||
      prevObeliskId !== nextObeliskId ||
      prevDungeonId !== nextDungeonId ||
      this.elapsed - this.lastDinoHudSync >= 0.1
    ) {
      this.lastDinoHudSync = this.elapsed;
      store.setTargetDino(
        aimedDino ? this.dinos.toSnapshot(aimedDino, this.position) : null
      );
      store.setInteractableDino(
        interactDino ? this.dinos.toSnapshot(interactDino, this.position) : null
      );
      store.setInteractablePoop(nearestPoop);
      store.setInteractableSupplyDrop(nearestSupplyDrop);
      store.setInteractableObelisk(nearestObelisk);
      store.setInteractableDungeon(nearestDungeon);
      store.setInteractableBoat(nearestBoat);
      store.setInteractableBuilding(nearestBuilding);
      store.setInteractableTrap(nearestTrap);
    }

    // Nhấn giữ phím E gần Công trình (Nền/Tường/Cửa) hoặc Bẫy để phá dỡ hoàn 50% nguyên liệu
    const canHoldDismantleBuilding = Boolean(
      nearestBuilding &&
        !nearestBuilding.hasStationUI &&
        !interactDino &&
        !nearestPoop &&
        !nearestSupplyDrop &&
        !nearestObelisk &&
        !nearestBoat
    );
    const canHoldDismantleTrap = Boolean(
      !nearestBuilding &&
        nearestTrap &&
        !interactDino &&
        !nearestPoop &&
        !nearestSupplyDrop &&
        !nearestObelisk &&
        !nearestBoat
    );
    if ((canHoldDismantleBuilding || canHoldDismantleTrap) && this.input.isInteractHeld()) {
      const deadzone = nearestBuilding?.isDoor ? 0.22 : 0;
      const requiredHold = 0.7;
      this.holdDismantleTimer += dt;
      if (this.holdDismantleTimer > deadzone) {
        const effective = this.holdDismantleTimer - deadzone;
        store.setDismantleProgress(Math.min(1, effective / requiredHold));
        if (effective >= requiredHold) {
          if (canHoldDismantleBuilding && nearestBuilding) {
            this.buildings.dismantleBuilding(nearestBuilding.id);
            store.setInteractableBuilding(null);
          } else if (nearestTrap) {
            this.traps.dismantleTrap(nearestTrap.id);
            store.setInteractableTrap(null);
          }
          this.holdDismantleTimer = 0;
          store.setDismantleProgress(0);
        }
      }
    } else if (this.holdDismantleTimer > 0) {
      this.holdDismantleTimer = 0;
      store.setDismantleProgress(0);
    }

    // Phím E / nút Tương tác: Thuốc x10 -> Cho ăn thụ động (cầm Quả mọng) -> Cryopod -> DinoModal -> Phân -> Công trình -> Bẫy -> Uống nước
    if (this.input.consumeDrink()) {
      const equippedHotbarItem = store.getEquippedItem();
      const interactCfg = interactDino ? DINO_SPECIES[interactDino.species] : null;
      const isWildTameableTarget = Boolean(
        interactDino &&
          interactCfg &&
          !interactDino.tamed &&
          !interactDino.isUnclaimed &&
          interactDino.variant !== 'alpha' &&
          (interactDino.aiState === 'unconscious' || interactCfg.tameType === 'passive')
      );
      const isWildPassiveTarget = Boolean(
        interactDino &&
          interactCfg &&
          !interactDino.tamed &&
          !interactDino.isUnclaimed &&
          interactDino.variant !== 'alpha' &&
          interactDino.aiState !== 'unconscious' &&
          interactCfg.tameType === 'passive'
      );

      if (equippedHotbarItem?.itemId === 'soothing_balm_x10' && isWildTameableTarget && interactDino) {
        this.dinos.applySoothingBalm(interactDino.id);
      } else if (
        isWildPassiveTarget &&
        interactDino &&
        interactCfg &&
        equippedHotbarItem &&
        interactCfg.acceptedFoods.includes(equippedHotbarItem.itemId)
      ) {
        this.dinos.feedPassiveDino(interactDino.id);
      } else if (this.equippedToolId === 'cryopod' && interactDino && interactDino.tamed) {
        this.dinos.captureDinoInCryopod(interactDino.id);
      } else if (interactDino) {
        this.input.exitPointerLock();
        this.input.reset();
        store.openDinoModal(
          interactDino.id,
          this.dinos.toSnapshot(interactDino, this.position)
        );
        return;
      } else if (nearestPoop) {
        this.collectFecesById(nearestPoop.id);
        store.setInteractablePoop(null);
      } else if (nearestSupplyDrop) {
        const check = this.supplyDrops.canOpenDrop(nearestSupplyDrop.id);
        if (!check.ok) {
          store.pushNotice(check.reason ?? 'Chưa thể mở Hòm tiếp tế!', 'warning');
        } else {
          const snap = this.supplyDrops.getDropSnapshot(nearestSupplyDrop.id);
          if (snap) {
            soundManager.playSupplyDropOpen();
            this.input.exitPointerLock();
            this.input.reset();
            store.openSupplyDropModal(snap.id, snap);
            return;
          }
        }
      } else if (nearestObelisk) {
        const snap = this.bosses.getObeliskModalSnapshot(nearestObelisk.id, this.dinos);
        if (snap) {
          this.input.exitPointerLock();
          this.input.reset();
          store.openObeliskModal(snap.obeliskId, snap);
          return;
        }
      } else if (nearestDungeon) {
        const snap = this.dungeons.getDungeonModalSnapshot(
          nearestDungeon.id,
          this.dinos,
          this.position
        );
        if (snap) {
          this.input.exitPointerLock();
          this.input.reset();
          store.openDungeonModal(snap.dungeonId, snap);
          return;
        }
      } else if (nearestBoat) {
        const boatEntity = this.boats.getBoatById(nearestBoat.id);
        if (boatEntity) {
          this.input.exitPointerLock();
          this.input.reset();
          store.openBoatModal(boatEntity.id, this.boats.toBoatSnapshot(boatEntity, this.dinos));
          return;
        }
      } else if (nearestBuilding?.isDoor) {
        this.buildings.toggleDoor(nearestBuilding.id);
      } else if (nearestBuilding?.hasStationUI) {
        const entity = this.buildings.getBuildingById(nearestBuilding.id);
        if (entity) {
          this.input.exitPointerLock();
          this.input.reset();
          store.openStationModal(entity.id, this.buildings.toStationSnapshot(entity));
          return;
        }
      } else if (nearestTrap?.canCook) {
        this.traps.cookAtCampfire(nearestTrap.id);
      } else if (nearWater) {
        store.drinkWater();
      }
    }

    this.input.consumeCarry();
    this.input.consumeSkill();

    const targetResource = this.world.findTargetResource(
      this.camera.position,
      this.camLookDir,
      this.position,
      reach
    );

    const buildResourceTargetHint = (res: typeof targetResource) => {
      if (!res) return null;
      const edgeDist = Math.max(
        0.1,
        Math.hypot(this.position.x - res.x, this.position.z - res.z) -
          (res.trunkRadius ?? res.radius)
      );
      const isTree = res.kind === 'tree';
      const tier = res.treeTier;
      return {
        id: res.id,
        name: res.name,
        kind: res.kind,
        hp: res.hp,
        maxHp: res.maxHp,
        ...(tier ? { treeTier: tier } : {}),
        ...(isTree ? { requiresAxe: tier === 'medium' || tier === 'large' } : {}),
        distance: Number(edgeDist.toFixed(1)),
      };
    };

    if (targetResource && !aimedDino) {
      store.setTargetHint(buildResourceTargetHint(targetResource));
    } else if (
      targetResource &&
      aimedDino &&
      aimedDino.position.distanceTo(this.position) > reach + 1.5
    ) {
      store.setTargetHint(buildResourceTargetHint(targetResource));
    } else {
      store.setTargetHint(null);
    }

    // 6. Đặt Bẫy/Công trình / Cryopod / Ống nhòm / Ném Bola / Bắn súng / Tấn công / Thu thập
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    let attackStaminaCost = 0;

    // Nếu người chơi rời thú cưỡi -> đặt lại xoay thân trên & thanh căng dây cung
    this.upperBodyPivot.rotation.y = 0;
    this.headGroup.rotation.set(0, 0, 0);
    if (this.isDrawingBow || this.bowDrawProgress > 0) {
      this.isDrawingBow = false;
      this.bowDrawProgress = 0;
      store.setBowDrawProgress(0);
    }
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      if (this.tpsToolRig?.muzzleFlash) this.tpsToolRig.muzzleFlash.visible = this.muzzleFlashTimer > 0;
      if (this.fpsToolRig?.muzzleFlash) this.fpsToolRig.muzzleFlash.visible = this.muzzleFlashTimer > 0;
    }

    const canContinuousHarvest =
      !activeBoatKind &&
      !activeBuildingKind &&
      !activeTrapKind &&
      this.equippedToolId !== 'spyglass' &&
      this.equippedToolId !== 'cryopod' &&
      this.equippedToolId !== 'cryopod_filled' &&
      this.equippedToolId !== 'bola' &&
      this.equippedToolId !== 'bow' &&
      this.equippedToolId !== 'crossbow' &&
      this.equippedToolId !== 'longneck_rifle' &&
      this.equippedToolId !== 'shotgun';
    const holdTriggered =
      this.input.isHarvestHeld() &&
      (canContinuousHarvest || this.equippedToolId === 'assault_rifle');
    const attackTriggered = this.input.consumeAttack() || holdTriggered;

    if (attackTriggered && this.attackCooldown <= 0) {
      if (activeBoatKind) {
        this.attackCooldown = 0.4;
        this.boats.placeActiveBoat(activeBoatKind, this.dinos.getLocalOwnerId());
      } else if (activeBuildingKind) {
        this.attackCooldown = 0.28;
        this.buildings.placeActiveBuilding(activeBuildingKind);
      } else if (activeTrapKind) {
        this.attackCooldown = 0.35;
        this.traps.placeActiveTrap(activeTrapKind);
      } else if (this.equippedToolId === 'spyglass') {
        this.attackCooldown = 0.25;
        store.toggleSpyglassZoom();
      } else if (this.equippedToolId === 'cryopod') {
        this.attackCooldown = 0.4;
        if (interactDino && interactDino.tamed) {
          this.dinos.captureDinoInCryopod(interactDino.id);
        } else {
          store.pushNotice('Lại gần sinh vật ĐÃ THUẦN HÓA và bấm [E] để thu vào Cầu Cryopod!', 'default');
        }
      } else if (this.equippedToolId === 'cryopod_filled' && equippedHotbarItem?.cryoData) {
        this.attackCooldown = 0.55;
        const relX = this.position.x - Math.sin(this.yaw) * 4.6;
        const relZ = this.position.z - Math.cos(this.yaw) * 4.6;
        const relGround = this.world.getTerrainHeight(relX, relZ);
        const relCfg = DINO_SPECIES[equippedHotbarItem.cryoData.species];
        const relY =
          relCfg.habitat === 'aquatic'
            ? Math.min(this.world.waterLevel - 0.8, Math.max(relGround + 0.8, -2.0))
            : Math.max(relGround, this.world.waterLevel + 0.15);
        const released = this.dinos.releaseDinoFromCryopod(
          equippedHotbarItem.cryoData,
          this._tempVec1.set(relX, relY, relZ),
          this.yaw + Math.PI
        );
        if (released) {
          store.removeItemByUid(equippedHotbarItem.uid);
        }
      } else if (this.equippedToolId === 'bola') {
        this.attackCooldown = 0.55;
        this.swingTimer = SWING_DURATION;
        if (store.consumeItemById('bola', 1)) {
          attackStaminaCost = 8;
          this.arrowOrigin
            .copy(this.camera.position)
            .addScaledVector(this.camLookDir, 1.15);
          if (store.cameraMode === 'third') {
            this.arrowOrigin.set(
              this.position.x,
              this.position.y + 1.5,
              this.position.z
            );
            this.arrowOrigin.addScaledVector(this.camLookDir, 0.85);
          }
          this.projectiles.fireBola(this.arrowOrigin, this.camLookDir, 27);
          soundManager.playSwing(false);
        }
      } else {
        this.attackCooldown =
          this.equippedToolId === 'assault_rifle'
            ? 0.17
            : this.equippedToolId === 'sovereign_tek_rifle'
            ? 0.25
            : this.equippedToolId === 'sovereign_tek_blade'
            ? 0.28
            : this.equippedToolId === 'tek_rifle'
            ? 0.28
            : this.equippedToolId === 'shotgun'
            ? 0.95
            : this.equippedToolId === 'longneck_rifle'
            ? 0.85
            : this.equippedToolId === 'crossbow'
            ? 0.7
            : this.equippedToolId === 'bow'
            ? 0.55
            : ATTACK_COOLDOWN;
        this.swingTimer = this.equippedToolId === 'assault_rifle' ? 0.14 : SWING_DURATION;
        if (!this.equippedToolId) {
          this.bareHandPunchSide = this.bareHandPunchSide === 1 ? -1 : 1;
        }

        const computeMuzzleOrigin = (offsetForward: number) => {
          this.arrowOrigin
            .copy(this.camera.position)
            .addScaledVector(this.camLookDir, offsetForward);
          if (store.cameraMode === 'third') {
            this.arrowOrigin.set(
              this.position.x,
              this.position.y + 1.5,
              this.position.z
            );
            this.arrowOrigin.addScaledVector(this.camLookDir, offsetForward * 0.8);
          }
        };

        if (this.equippedToolId === 'bow' || this.equippedToolId === 'crossbow') {
          const isCrossbow = this.equippedToolId === 'crossbow';
          const ammoToUse = this.resolveArrowToFire();
          if (ammoToUse && store.consumeItemById(ammoToUse, 1)) {
            attackStaminaCost = 6;
            computeMuzzleOrigin(1.15);

            // Cung: Tên độc = 10 HP + 85 Torpor; Nỏ mạnh 1.6x = 16 HP + 136 Torpor & bắn được dưới nước!
            const isTranq = ammoToUse === 'tranq_arrow';
            const mult = isCrossbow ? 1.6 : 1.0;
            const dmg = isTranq
              ? Math.round((ITEMS.tranq_arrow.damage ?? 10) * mult)
              : Math.round((ITEMS.stone_arrow.damage ?? 45) * mult * store.stats.meleeMultiplier);
            const instantTorpor = isTranq ? Math.round((ITEMS.tranq_arrow.torpor ?? 45) * mult) : 0;
            const dotTorpor = isTranq ? Math.round((ITEMS.tranq_arrow.torporDot ?? 40) * mult) : 0;
            const dotDur = isTranq ? ITEMS.tranq_arrow.torporDotDuration ?? 4 : 0;

            this.projectiles.fireArrow(
              this.arrowOrigin,
              this.camLookDir,
              isCrossbow ? 52 : 38,
              dmg,
              instantTorpor,
              isTranq,
              dotTorpor,
              dotDur,
              isCrossbow,
              this.equippedToolId
            );
            this.onLocalShotFired?.({
              kind: 'arrow',
              ox: this.arrowOrigin.x,
              oy: this.arrowOrigin.y,
              oz: this.arrowOrigin.z,
              dx: this.camLookDir.x,
              dy: this.camLookDir.y,
              dz: this.camLookDir.z,
              speed: isCrossbow ? 52 : 38,
              isTranq,
              ignoreDinoId: null,
            });
            soundManager.playBowShoot();
            store.damageEquippedTool(1);
          } else {
            store.pushNotice('Hết Mũi tên! Mở Túi đồ để chế Mũi tên đá hoặc Mũi tên tẩm độc.', 'warning');
          }
        } else if (this.equippedToolId === 'longneck_rifle') {
          const rifleAmmo = this.resolveRifleAmmoToFire();
          if (rifleAmmo && store.consumeItemById(rifleAmmo, 1)) {
            attackStaminaCost = 5;
            computeMuzzleOrigin(1.25);

            const ammoDef = ITEMS[rifleAmmo];
            const isShocking = rifleAmmo === 'shocking_tranq_dart';
            const isDart = rifleAmmo === 'tranq_dart';
            const dmg =
              isShocking || isDart
                ? ammoDef.damage ?? 8
                : Math.round((ammoDef.damage ?? 45) * store.stats.meleeMultiplier);
            const instantTorpor = isShocking || isDart ? ammoDef.torpor ?? 120 : 0;
            const dotTorpor = isShocking || isDart ? ammoDef.torporDot ?? 100 : 0;
            const dotDur = isShocking || isDart ? ammoDef.torporDotDuration ?? 5 : 0;

            this.projectiles.fireRifleShot(
              this.arrowOrigin,
              this.camLookDir,
              96,
              dmg,
              instantTorpor,
              dotTorpor,
              dotDur,
              isShocking ? 'shocking_dart' : isDart ? 'dart' : 'bullet',
              'longneck_rifle'
            );
            this.muzzleFlashTimer = 0.065;
            this.onLocalShotFired?.({
              kind: 'rifle',
              ox: this.arrowOrigin.x,
              oy: this.arrowOrigin.y,
              oz: this.arrowOrigin.z,
              dx: this.camLookDir.x,
              dy: this.camLookDir.y,
              dz: this.camLookDir.z,
              speed: 96,
              variant: isShocking ? 'shocking_dart' : isDart ? 'dart' : 'bullet',
              ignoreDinoId: null,
            });
            soundManager.playGunShoot('rifle');
            store.damageEquippedTool(1);
          } else {
            store.pushNotice('Hết Đạn súng trường! Mở Túi đồ chế Đạn súng / Đạn độc / Đạn siêu mê.', 'warning');
          }
        } else if (this.equippedToolId === 'shotgun') {
          if (store.consumeItemById('shotgun_ammo', 1)) {
            attackStaminaCost = 7;
            computeMuzzleOrigin(1.15);
            const pelletDmg = Math.round((ITEMS.shotgun_ammo.damage ?? 28) * store.stats.meleeMultiplier);
            for (let p = 0; p < 5; p++) {
              const spreadDir = this.camLookDir.clone();
              spreadDir.x += (Math.random() - 0.5) * 0.12;
              spreadDir.y += (Math.random() - 0.5) * 0.1;
              spreadDir.z += (Math.random() - 0.5) * 0.12;
              spreadDir.normalize();
              this.projectiles.fireRifleShot(
                this.arrowOrigin,
                spreadDir,
                74,
                pelletDmg,
                0,
                0,
                0,
                'bullet',
                'shotgun'
              );
            }
            this.muzzleFlashTimer = 0.075;
            this.onLocalShotFired?.({
              kind: 'rifle',
              ox: this.arrowOrigin.x,
              oy: this.arrowOrigin.y,
              oz: this.arrowOrigin.z,
              dx: this.camLookDir.x,
              dy: this.camLookDir.y,
              dz: this.camLookDir.z,
              speed: 74,
              variant: 'bullet',
              ignoreDinoId: null,
            });
            soundManager.playGunShoot('shotgun');
            store.damageEquippedTool(1);
          } else {
            store.pushNotice('Hết Đạn ghém Shotgun! Mở Túi đồ để chế tạo thêm.', 'warning');
          }
        } else if (this.equippedToolId === 'assault_rifle') {
          if (store.consumeItemById('rifle_ammo', 1)) {
            attackStaminaCost = 2;
            computeMuzzleOrigin(1.2);
            const bulletDmg = Math.round((ITEMS.assault_rifle.damage ?? 34) * store.stats.meleeMultiplier);
            this.projectiles.fireRifleShot(
              this.arrowOrigin,
              this.camLookDir,
              96,
              bulletDmg,
              0,
              0,
              0,
              'bullet',
              'assault_rifle'
            );
            this.muzzleFlashTimer = 0.055;
            this.onLocalShotFired?.({
              kind: 'rifle',
              ox: this.arrowOrigin.x,
              oy: this.arrowOrigin.y,
              oz: this.arrowOrigin.z,
              dx: this.camLookDir.x,
              dy: this.camLookDir.y,
              dz: this.camLookDir.z,
              speed: 96,
              variant: 'bullet',
              ignoreDinoId: null,
            });
            soundManager.playGunShoot('assault');
            store.damageEquippedTool(1);
          } else {
            store.pushNotice('Hết Đạn súng trường cho Súng trường tấn công!', 'warning');
          }
        } else if (this.equippedToolId === 'tek_rifle' || this.equippedToolId === 'sovereign_tek_rifle') {
          const isSovereign = this.equippedToolId === 'sovereign_tek_rifle';
          const isTranqPulse = isSovereign && store.tekRifleMode === 'tranq';
          const fireModes = ITEMS.sovereign_tek_rifle.fireModes;
          attackStaminaCost = isSovereign ? 2 : 3;
          computeMuzzleOrigin(1.25);
          const shotDmg = isTranqPulse
            ? fireModes?.tranqMode.damage ?? 15
            : Math.round(
                (isSovereign
                  ? fireModes?.plasmaMode.damage ?? ITEMS.sovereign_tek_rifle.damage ?? 450
                  : ITEMS.tek_rifle.damage ?? 140) * store.stats.meleeMultiplier
              );
          const shotTorpor = isTranqPulse ? fireModes?.tranqMode.torpor ?? 400 : 0;
          const shotVariant = isTranqPulse ? 'plasma_tranq' : 'plasma';
          this.projectiles.fireRifleShot(
            this.arrowOrigin,
            this.camLookDir,
            isSovereign ? 128 : 108,
            shotDmg,
            shotTorpor,
            0,
            0,
            shotVariant,
            this.equippedToolId,
            isTranqPulse ? 0 : isSovereign ? 4.2 : 2.8
          );
          this.muzzleFlashTimer = 0.07;
          this.onLocalShotFired?.({
            kind: 'plasma',
            ox: this.arrowOrigin.x,
            oy: this.arrowOrigin.y,
            oz: this.arrowOrigin.z,
            dx: this.camLookDir.x,
            dy: this.camLookDir.y,
            dz: this.camLookDir.z,
            speed: isSovereign ? 128 : 108,
            variant: shotVariant,
            fireMode: isTranqPulse ? 'tranq' : 'plasma',
            isTranq: isTranqPulse,
            ignoreDinoId: null,
          });
          soundManager.playGunShoot(isTranqPulse ? 'tek_tranq' : 'tek');
          if (!isSovereign) {
            store.damageEquippedTool(1);
          }
        } else {
          attackStaminaCost = 4;
          // Kiếm Năng Lượng Tối Thượng tự lao lướt áp sát (Dash-Slash) về hướng tâm ngắm!
          if (this.equippedToolId === 'sovereign_tek_blade' && !isEncumbered) {
            this.position.x -= Math.sin(this.yaw) * 2.6;
            this.position.z -= Math.cos(this.yaw) * 2.6;
            if (this.dungeons.isInDungeon()) {
              this.dungeons.clampToArena(this.position, 2.0);
            }
          }
          // Phát tiếng gió vung tay/vũ khí ngay lúc bắt đầu vung, còn tiếng va chạm thật sẽ kích hoạt đúng đỉnh cú vung (~170ms)
          soundManager.playSwing(Boolean(this.equippedToolId && (toolDef?.damage ?? 0) >= 35));
          this.pendingMeleeHit = {
            timer: this.equippedToolId === 'sovereign_tek_blade' ? 0.11 : 0.165,
            toolId: this.equippedToolId,
            reach,
          };
        }
      }
    }

    // Xử lý Hit-Sync cận chiến ở đúng đỉnh cú vung (~170ms): chỉ phát tiếng chặt/đập/trúng khi raycast xác nhận trúng thật!
    if (this.pendingMeleeHit) {
      this.pendingMeleeHit.timer -= dt;
      if (this.pendingMeleeHit.timer <= 0) {
        const pending = this.pendingMeleeHit;
        this.pendingMeleeHit = null;
        this.executeSyncedMeleeImpact(pending.toolId, pending.reach);
      }
    }

    this.tickPlayerSurvival(dt, wantsSprint, isMoving, jumpStaminaCost, attackStaminaCost);
  }

  private updateRiding(dt: number, mount: DinoEntity): void {
    const store = useGameStore.getState();
    const cfg = DINO_SPECIES[mount.species];

    // Bấm E / Xuống thú để xuống an toàn (nếu đang bay thấp/đất hoặc đang bơi)
    if (this.input.consumeDrink()) {
      this.dismountCurrentDino();
      return;
    }

    // Phím C / nút Cắp thú cho Argentavis, Quetzal, Rhyniognatha
    if (this.input.consumeCarry() && cfg.canCarry) {
      this.dinos.toggleCarryDino(mount.id);
    }

    // Phím F / nút Kỹ năng đặc biệt cho Rồng Dragontopia, Wyvern, Thú bay & Thú chiến đấu
    if (this.input.consumeSkill()) {
      this.camera.getWorldDirection(this.camLookDir);
      this.dinos.performMountSkill(mount.id, this.camLookDir, this.projectiles);
    }

    // Kiểm tra quá tải của thú cưỡi (tính cả túi thú + đồ người chơi với giảm trọng lượng chuyên dụng!)
    const dinoOwnWeight = this.dinos.getDinoWeight(mount);
    const playerEffectiveWeight = store.getPlayerWeight();
    const mountEncumbered = dinoOwnWeight + playerEffectiveWeight > mount.maxWeight;

    // Xoay camera mượt có damping + áp dụng Độ nhạy Camera & kẹp pitch [-1.15, 1.15]
    const look = this.input.consumeLookDelta();
    const sensScale = store.settings.cameraSensitivity || 1.0;
    const lookSensitivity = 0.0026 * sensScale;
    this.targetYaw -= look.dx * lookSensitivity;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch - look.dy * lookSensitivity,
      CAMERA_PITCH_MIN,
      CAMERA_PITCH_MAX
    );
    const camDamp = 1 - Math.exp(-CAMERA_DAMP_SPEED * dt);
    this.yaw += (this.targetYaw - this.yaw) * camDamp;
    this.pitch += (this.targetPitch - this.pitch) * camDamp;

    const moveInput = this.input.getMoveVector();
    const isMoving = Math.hypot(moveInput.x, moveInput.y) > 0.06;
    const wantsSprint =
      !mountEncumbered && this.input.isSprinting() && isMoving && mount.stamina > 2;
    if (!wantsSprint && store.isSprinting && (mount.stamina <= 2 || mountEncumbered)) {
      this.input.setMobileSprint(false);
    }

    // Cập nhật Buff Nước cho Spinosaurus khi đang cưỡi
    if (mount.species === 'spinosaurus') {
      if (mount.waterBuffTimer > 0) {
        mount.waterBuffTimer = Math.max(0, mount.waterBuffTimer - dt);
      }
      if (mount.position.y <= this.world.waterLevel + 0.55) {
        mount.waterBuffTimer = 15;
      }
    }

    const spinoSpeedMult =
      mount.species === 'spinosaurus' && mount.waterBuffTimer > 0 ? 1.25 : 1.0;
    const rallySpeedMult = mount.rallyBuffTimer > 0 ? 1.25 : 1.0;
    const totalSpeedMult =
      spinoSpeedMult * rallySpeedMult * this.bosses.getPlayerSpeedMultiplier();

    this.forwardVec.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    this.rightVec.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

    this.moveVec
      .set(0, 0, 0)
      .addScaledVector(this.forwardVec, moveInput.y)
      .addScaledVector(this.rightVec, moveInput.x);
    if (this.moveVec.lengthSq() > 1) this.moveVec.normalize();

    const ascending = this.input.isAscending();
    const descending = this.input.isDescending();
    const jumpPressed = this.input.consumeJump();

    let actualMoveSpeed = 0;

    if (cfg.canFly) {
      // === CƠ CHẾ BAY 3D (Space: Bay lên, C/Ctrl: Bay xuống, thả phím: lơ lửng, Mobile: Hạ cánh tự động) ===
      const autoLandPressed = this.input.consumeAutoLand();
      if ((ascending || jumpPressed) && !mountEncumbered && mount.stamina > 4) {
        mount.isFlying = true;
        this.mountAutoLanding = false;
      } else if (descending) {
        this.mountAutoLanding = false;
      } else if (autoLandPressed && mount.isFlying) {
        this.mountAutoLanding = true;
      }

      if (mount.isFlying) {
        const flyBase = cfg.flySpeed ?? 16;
        const flySprint = cfg.sprintFlySpeed ?? flyBase * 1.45;
        let speed =
          (wantsSprint ? flySprint : flyBase) *
          rallySpeedMult *
          (mountEncumbered ? 0.35 : 1);

        if (isMoving) {
          mount.position.x += this.moveVec.x * speed * dt;
          mount.position.z += this.moveVec.z * speed * dt;
          actualMoveSpeed = speed;

          const targetYaw = Math.atan2(this.moveVec.x, this.moveVec.z);
          let diff = ((targetYaw - mount.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          mount.yaw += diff * Math.min(1, dt * 7.5);
        }

        const vertSpeed = mount.species === 'storm_wyvern' ? 15.5 : 12.5;
        const maxFlightY = mount.species === 'storm_wyvern' ? 110 : 82;
        const verticalInput =
          ascending && mount.stamina > 2 && !mountEncumbered
            ? 1
            : descending || this.mountAutoLanding
            ? -1
            : 0;

        // Tính vận tốc trục Y: giữ độ cao ổn định (verticalVelocity = 0) khi thả phím;
        // hỗ trợ lướt chúi xuống nhẹ khi giữ W tiến tới và nhìn góc camera chúi sâu < -30°!
        let verticalVelocity = 0;
        if (verticalInput > 0) {
          verticalVelocity = vertSpeed;
        } else if (verticalInput < 0) {
          verticalVelocity = -vertSpeed * 1.15;
        } else if (mount.stamina <= 1) {
          verticalVelocity = -5.5;
        } else if (isMoving && this.pitch < -Math.PI / 6) {
          const diveFactor = Math.min(1, (-this.pitch - Math.PI / 6) / 0.65);
          verticalVelocity = -vertSpeed * 0.55 * diveFactor;
        }

        mount.position.y = Math.min(maxFlightY, mount.position.y + verticalVelocity * dt);

        const groundY = this.world.getTerrainHeight(mount.position.x, mount.position.z);
        const isOverWater = groundY < this.world.waterLevel - 0.1;
        if (isOverWater) {
          // Trên mặt sông / đại dương: giới hạn độ cao tối thiểu ở SEA_LEVEL + 0.6 để thú bay không bị chìm!
          const minWaterHoverY = this.world.waterLevel + 0.6;
          if (mount.position.y <= minWaterHoverY) {
            mount.position.y = minWaterHoverY;
            this.mountAutoLanding = false;
          }
          mount.isGrounded = false;
        } else if (mount.position.y <= groundY + 0.25 && verticalVelocity <= 0) {
          // Chạm mặt đất an toàn: tự động hạ cánh, xếp cánh gọn & chuyển sang đi bộ
          mount.position.y = groundY;
          mount.isFlying = false;
          mount.isGrounded = true;
          this.mountAutoLanding = false;
        } else {
          mount.isGrounded = false;
        }

        // Tiêu hao Stamina khi bay (Wyvern Bão Táp giảm 60% hao Stamina `flyStaminaDrainMult = 0.4` để bay xuyên nhiều quần đảo!)
        const baseDrain = wantsSprint ? 15 : ascending ? 9 : 4.2;
        const drain = baseDrain * (cfg.flyStaminaDrainMult ?? 1.0);
        mount.stamina = Math.max(0, mount.stamina - drain * dt);
      } else {
        this.mountAutoLanding = false;
        // Đi bộ trên mặt đất khi đã hạ cánh (lội sông nông theo chiều cao thực tế `maxSafeWadeDepth` & trượt quanh vật cản)
        const curGround = this.world.getTerrainHeight(mount.position.x, mount.position.z);
        const curWaterDepth = Math.max(0, this.world.waterLevel - curGround);
        const maxSafeWadeDepth =
          mount.maxSafeWadeDepth || Math.max(1.2, (mount.dinoHeight || mount.actualHeight) * 0.85);
        const wadeDrag = curWaterDepth > 0.25 ? 0.85 : 1.0;
        const speed =
          (wantsSprint ? cfg.runSpeed : cfg.walkSpeed * 1.25) *
          wadeDrag *
          (mountEncumbered ? 0.3 : 1);
        if (isMoving) {
          const stepX = this.moveVec.x * speed * dt;
          const stepZ = this.moveVec.z * speed * dt;
          const nextX = mount.position.x + stepX;
          const nextZ = mount.position.z + stepZ;
          const nextGround = this.world.getTerrainHeight(nextX, nextZ);
          const nextWaterDepth = Math.max(0, this.world.waterLevel - nextGround);
          if (nextWaterDepth <= maxSafeWadeDepth || nextGround >= curGround) {
            this.world.resolveDinoSlidingStep(mount.position, stepX, stepZ, mount.colliderRadius);
            this.buildings.resolveEntityCollisions(mount.position, mount.colliderRadius, cfg.sizeClass);
            actualMoveSpeed = speed;
          }
          const targetYaw = Math.atan2(this.moveVec.x, this.moveVec.z);
          let diff = ((targetYaw - mount.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          mount.yaw += diff * Math.min(1, dt * 8);
        }
        const groundY = this.world.getTerrainHeight(mount.position.x, mount.position.z);
        const groundWaterDepth = Math.max(0, this.world.waterLevel - groundY);
        const mountHeight = mount.dinoHeight || mount.actualHeight;
        mount.position.y =
          groundWaterDepth <= maxSafeWadeDepth
            ? groundY
            : Math.max(groundY, this.world.waterLevel - mountHeight * 0.35);
        mount.stamina = Math.min(mount.maxStamina, mount.stamina + 22 * dt);
      }
    } else if (cfg.habitat === 'aquatic') {
      // === CƠ CHẾ BƠI / LẶN ĐẠI DƯƠNG (Megalodon) ===
      const swimBase = cfg.swimSpeed ?? 15;
      const speed = (wantsSprint ? swimBase * 1.35 : swimBase * 0.85) * (mountEncumbered ? 0.3 : 1);

      if (isMoving) {
        const nextX = mount.position.x + this.moveVec.x * speed * dt;
        const nextZ = mount.position.z + this.moveVec.z * speed * dt;
        const nextTerrain = this.world.getTerrainHeight(nextX, nextZ);

        // Giữ thú biển bơi tự do trong đại dương vô hạn (không lao lên cạn)
        if (nextTerrain < -0.45) {
          mount.position.x = nextX;
          mount.position.z = nextZ;
          actualMoveSpeed = speed;
        }

        const targetYaw = Math.atan2(this.moveVec.x, this.moveVec.z);
        let diff = ((targetYaw - mount.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        mount.yaw += diff * Math.min(1, dt * 7);
      }

      if (ascending) mount.position.y += 6.5 * dt;
      else if (descending) mount.position.y -= 6.5 * dt;

      const seaFloor = this.world.getTerrainHeight(mount.position.x, mount.position.z);
      const maxWaterY = this.world.waterLevel - 0.6;
      const minWaterY = Math.min(maxWaterY, seaFloor + 0.85);
      mount.position.y = Math.max(minWaterY, Math.min(maxWaterY, mount.position.y));

      if (wantsSprint) mount.stamina = Math.max(0, mount.stamina - 14 * dt);
      else mount.stamina = Math.min(mount.maxStamina, mount.stamina + 16 * dt);
    } else {
      // === CƠ CHẾ CƯỠI CẠN & LƯỠNG CƯ (lội sông nông theo chiều cao thực tế `maxSafeWadeDepth`) ===
      const inDungeon = this.dungeons.isInDungeon();
      const curGround = inDungeon
        ? this.dungeons.getArenaFloorY()
        : this.world.getTerrainHeight(mount.position.x, mount.position.z);
      const curWaterDepth = inDungeon ? 0 : Math.max(0, this.world.waterLevel - curGround);
      const maxSafeWadeDepth =
        mount.maxSafeWadeDepth || Math.max(1.2, (mount.dinoHeight || mount.actualHeight) * 0.85);
      const inWater = !inDungeon && curWaterDepth > 0.25;
      const isDeepWater = !inDungeon && curWaterDepth > maxSafeWadeDepth;

      const baseSpd =
        inWater && cfg.canSwim && cfg.swimSpeed && isDeepWater
          ? wantsSprint
            ? cfg.swimSpeed * 1.2
            : cfg.swimSpeed * 0.8
          : wantsSprint
          ? cfg.runSpeed
          : cfg.walkSpeed * 1.45;
      // Lực cản nước -15% khi thú cạn lội sông nông, hoặc bơi chậm 0.55x nếu lỡ rơi vào nước sâu hơn đầu
      const waterDragMult = !inWater || cfg.canSwim ? 1.0 : isDeepWater ? 0.55 : 0.85;
      const speed = baseSpd * totalSpeedMult * waterDragMult * (mountEncumbered ? 0.28 : 1);

      if (isMoving) {
        const stepX = this.moveVec.x * speed * dt;
        const stepZ = this.moveVec.z * speed * dt;
        const nextX = mount.position.x + stepX;
        const nextZ = mount.position.z + stepZ;
        const nextGround = inDungeon
          ? this.dungeons.getArenaFloorY()
          : this.world.getTerrainHeight(nextX, nextZ);
        const nextWaterDepth = inDungeon ? 0 : Math.max(0, this.world.waterLevel - nextGround);

        // Cho phép lội thẳng qua sông nông / eo biển khi mực nước <= maxSafeWadeDepth, hoặc bơi (lưỡng cư), hoặc quay về đất cao hơn!
        if (nextWaterDepth <= maxSafeWadeDepth || cfg.canSwim || nextGround >= curGround) {
          // Ưu tiên húc đổ cây & tảng đá TRƯỚC bước va chạm đối với Giganotosaurus, Evolution Giga và Titanosaur
          if (
            mount.species === 'giganotosaurus' ||
            mount.species === 'evolution_giga' ||
            mount.species === 'titanosaur'
          ) {
            this.dinos.trampleForMountedColossus(mount, dt, speed);
            mount.position.x += stepX;
            mount.position.z += stepZ;
          } else if (inDungeon) {
            mount.position.x += stepX;
            mount.position.z += stepZ;
          } else {
            this.world.resolveDinoSlidingStep(mount.position, stepX, stepZ, mount.colliderRadius);
          }
          this.traps.resolveDinoCollisions(mount.position, mount.colliderRadius, cfg.sizeClass);
          this.buildings.resolveEntityCollisions(mount.position, mount.colliderRadius, cfg.sizeClass);
          actualMoveSpeed = speed;
        }

        const targetYaw = Math.atan2(this.moveVec.x, this.moveVec.z);
        let diff = ((targetYaw - mount.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        mount.yaw += diff * Math.min(1, dt * 8.5);
      }

      // Nhảy (hỗ trợ Therizinosaurus, Raptor, Parasaur và các thú cưỡi có thể nhảy)
      const allowJump = cfg.canJump || mount.species === 'trike' || mount.species === 'spinosaurus';
      if (allowJump && jumpPressed && !mountEncumbered && mount.isGrounded && mount.stamina >= 14) {
        mount.velocityY = mount.species === 'therizinosaurus' || mount.species === 'raptor' ? 10.6 : 9.2;
        mount.isGrounded = false;
        mount.stamina = Math.max(0, mount.stamina - 14);
      }

      mount.velocityY -= GRAVITY * dt;
      mount.position.y += mount.velocityY * dt;

      const groundY = inDungeon
        ? this.dungeons.getArenaFloorY()
        : this.world.getTerrainHeight(mount.position.x, mount.position.z);
      if (inDungeon) {
        this.dungeons.clampToArena(mount.position, Math.max(2.5, mount.colliderRadius));
      }
      const groundWaterDepth = inDungeon ? 0 : Math.max(0, this.world.waterLevel - groundY);
      const mountHeight = mount.dinoHeight || mount.actualHeight;
      const floatFloor =
        inDungeon || groundWaterDepth <= maxSafeWadeDepth
          ? groundY
          : Math.max(groundY, this.world.waterLevel - mountHeight * 0.35);

      if (mount.position.y <= floatFloor) {
        mount.position.y = floatFloor;
        mount.velocityY = 0;
        mount.isGrounded = true;
      }

      if (wantsSprint) mount.stamina = Math.max(0, mount.stamina - 18 * dt);
      else mount.stamina = Math.min(mount.maxStamina, mount.stamina + (isMoving ? 8 : 18) * dt);

      // Tiếng bước chân bề mặt theo cân nặng cho thú cưỡi trên cạn (tránh trùng với các loài khổng lồ đã phát ở DinoManager)
      const isGiantHandledByDinoMgr =
        mount.species === 'rex' ||
        mount.species === 'spinosaurus' ||
        mount.species === 'giganotosaurus' ||
        mount.species === 'evolution_giga' ||
        mount.species === 'titanosaur' ||
        mount.species === 'brontosaurus' ||
        mount.species === 'dreadnoughtus' ||
        mount.species === 'carcharodontosaurus' ||
        mount.species === 'mammoth' ||
        mount.species === 'deinotherium' ||
        mount.species === 'acrocanthosaurus' ||
        mount.species === 'therizinosaurus' ||
        mount.species === 'cerberax' ||
        mount.species === 'trike' ||
        mount.species === 'stegosaurus';
      if (isMoving && mount.isGrounded && !mount.isFlying && !isGiantHandledByDinoMgr) {
        this.mountFootstepAcc += dt;
        const stepGap = wantsSprint ? 0.28 : 0.42;
        if (this.mountFootstepAcc >= stepGap) {
          this.mountFootstepAcc = 0;
          const mBiome = this.world.getBiomeAt(mount.position.x, mount.position.z);
          const mSurface =
            groundY <= this.world.waterLevel + 0.16
              ? 'water'
              : mBiome === 'snow'
              ? 'snow'
              : mBiome === 'beach' || mBiome === 'desert'
              ? 'sand'
              : 'grass';
          const mWeight =
            cfg.sizeClass === 'large'
              ? 'giant_dino'
              : cfg.sizeClass === 'medium'
              ? 'medium_dino'
              : 'human_sprint';
          soundManager.playFootstep(mSurface, mWeight, mount.position);
        }
      } else if (!isMoving) {
        this.mountFootstepAcc = 0.2;
      }
    }

    // 1. Cập nhật đồng bộ vũ khí tầm xa trên yên cưỡi & bộ đếm bắn/giật/tia lửa
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
    this.gunRecoilTimer = Math.max(0, this.gunRecoilTimer - dt);
    this.syncEquippedToolMesh();
    const isMountedRanged = isRangedWeaponItem(this.equippedToolId);
    const isHoldingBow = this.equippedToolId === 'bow';

    // Hoạt ảnh thú cưỡi & đặt người chơi trên yên TRƯỚC để lấy tọa độ vũ khí 3D chính xác khi bắn
    this.dinos.animateRiddenDino(mount, dt, this.elapsed, actualMoveSpeed);
    this.dinos.getRiderSeatWorldPosition(mount, this.seatPos);

    this.position.copy(mount.position);
    // Tự động nhặt phân khi thú cưỡi đi lướt qua trong bán kính 1.8m và túi người chơi còn chỗ
    this.tryAutoPickupNearbyFeces(mount.position);
    this.avatar.visible = true;
    this.fpsRig.visible = false;
    this.blobShadow.visible = false;
    this.avatar.position.set(this.seatPos.x, this.seatPos.y - 0.65, this.seatPos.z);
    this.avatar.rotation.y = mount.yaw;

    // Tư thế ngồi trên yên: giữ dây cương khi tay không/vũ khí cận chiến, hoặc xoay thân ngắm bắn chuẩn khi cầm Cung/Súng!
    const riderBreath = Math.sin(this.elapsed * 2.5);
    this.upperBodyPivot.position.y = 0.9 + riderBreath * 0.012;
    this.upperBodyPivot.scale.set(1, 1 + riderBreath * 0.016, 1);
    this.leftLegPivot.rotation.set(-0.92, 0, 0.26);
    this.rightLegPivot.rotation.set(-0.92, 0, -0.26);
    this.leftKneePivot.rotation.x = 1.05;
    this.rightKneePivot.rotation.x = 1.05;

    if (isMountedRanged) {
      // Xoay thân trên & đầu nhân vật mượt theo hướng nhìn camera (yaw/pitch) trên yên cưỡi
      const camForwardYaw = this.yaw + Math.PI;
      let relYaw = ((camForwardYaw - mount.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (relYaw < -Math.PI) relYaw += Math.PI * 2;
      const clampedTorsoYaw = THREE.MathUtils.clamp(relYaw, -1.35, 1.35);
      this.upperBodyPivot.rotation.y = clampedTorsoYaw;
      this.upperBodyPivot.rotation.x = -this.pitch * 0.34;
      this.headGroup.rotation.y = THREE.MathUtils.clamp(relYaw - clampedTorsoYaw, -0.5, 0.5);
      this.headGroup.rotation.x = -this.pitch * 0.48;

      const recoilKick =
        this.gunRecoilTimer > 0
          ? Math.sin((this.gunRecoilTimer / 0.14) * Math.PI) * 0.24
          : 0;

      if (isHoldingBow) {
        // Kéo cung: tay trái giơ thẳng nhắm mục tiêu, tay phải kéo dây cung & mũi tên theo bowDrawProgress
        const draw = this.bowDrawProgress;
        this.leftArmPivot.rotation.set(-1.38 - this.pitch * 0.68, 0.24, -0.14);
        this.leftForearmPivot.rotation.x = -0.25 - draw * 0.22;
        this.rightArmPivot.rotation.set(
          -1.48 - this.pitch * 0.68 - recoilKick + draw * 0.18,
          -0.2,
          0.16 + draw * 0.18
        );
        this.rightForearmPivot.rotation.x = -0.22 - draw * 0.92;
        if (this.tpsToolRig?.nockedArrow) {
          this.tpsToolRig.nockedArrow.position.z = 0.18 - draw * 0.26;
        }
        if (this.tpsToolRig?.bowString) {
          this.tpsToolRig.bowString.position.z = -0.08 - draw * 0.16;
          this.tpsToolRig.bowString.scale.set(1, 1 + draw * 0.14, 1);
        }
      } else {
        // Nỏ / Súng trường / Shotgun / Súng liên thanh / Súng Tek: tư thế ngắm 2 tay + giật nòng + tia lửa
        this.leftArmPivot.rotation.set(-1.26 - this.pitch * 0.66 - recoilKick * 0.7, 0.32, -0.16);
        this.leftForearmPivot.rotation.x = -0.58;
        this.rightArmPivot.rotation.set(-1.42 - this.pitch * 0.68 - recoilKick, -0.08, 0.12);
        this.rightForearmPivot.rotation.x = -0.32 - recoilKick * 0.85;
      }

      if (this.tpsToolRig?.muzzleFlash) {
        this.tpsToolRig.muzzleFlash.visible = this.muzzleFlashTimer > 0;
        if (this.muzzleFlashTimer > 0) {
          this.tpsToolRig.muzzleFlash.rotation.z = this.elapsed * 45;
        }
      }
    } else {
      this.upperBodyPivot.rotation.y = 0;
      this.upperBodyPivot.rotation.x = 0.1 + Math.min(0.14, actualMoveSpeed * 0.008);
      this.headGroup.rotation.set(0, 0, 0);
      this.leftArmPivot.rotation.set(-0.68, 0, -0.14);
      this.leftForearmPivot.rotation.x = -0.45;
      this.rightArmPivot.rotation.set(-0.68, 0, 0.14);
      this.rightForearmPivot.rotation.x = -0.45;
      if (this.isDrawingBow || this.bowDrawProgress > 0) {
        this.isDrawingBow = false;
        this.bowDrawProgress = 0;
        store.setBowDrawProgress(0);
      }
    }

    const windBoost = 1 + Math.min(2.2, actualMoveSpeed * 0.16);
    this.headbandTailL.rotation.x = 0.25 + Math.sin(this.elapsed * 4.5 * windBoost) * 0.18;
    this.headbandTailL.rotation.y = Math.cos(this.elapsed * 3.2 * windBoost) * 0.16;
    this.headbandTailR.rotation.x = 0.22 + Math.cos(this.elapsed * 4.9 * windBoost + 0.7) * 0.16;
    this.headbandTailR.rotation.y = Math.sin(this.elapsed * 3.5 * windBoost + 0.5) * 0.15;

    // Góc nhìn thứ 3 tự lùi xa theo chiều cao thú + dịch nhẹ lệch vai phải (Over-The-Shoulder Mounted Aim Offset) khi cầm Cung/Súng!
    this.mountedAimBlend += ((isMountedRanged ? 1 : 0) - this.mountedAimBlend) * Math.min(1, dt * 9);
    const alphaScale = mount.variant === 'alpha' ? 1.15 : 1;
    const dinoHeight = mount.dinoHeight || mount.actualHeight * alphaScale;
    const baseDistance = 5.4;
    const dist = THREE.MathUtils.clamp(
      baseDistance + dinoHeight * 1.4 + mount.colliderRadius * alphaScale * 0.55,
      6.8,
      96.0
    );
    const aimDistScale = 1 - this.mountedAimBlend * 0.12;
    const effectiveDist = dist * aimDistScale;
    const horiz = Math.cos(this.pitch) * effectiveDist;
    const vert = Math.sin(-this.pitch) * effectiveDist;

    // Vector phải của camera để dịch lệch vai phải giúp đầu Rex/Spino/Giga không che tâm ngắm
    const camRightX = Math.cos(this.yaw);
    const camRightZ = -Math.sin(this.yaw);
    const shoulderOffset =
      Math.max(1.25, mount.colliderRadius * alphaScale * 0.42 + 0.85) * this.mountedAimBlend;

    const anchorY =
      mount.position.y +
      Math.max(mount.riderSeatLocal.y * alphaScale + 1.05, dinoHeight * 0.72) +
      (0.42 + dinoHeight * 0.08) * this.mountedAimBlend;
    const camX = mount.position.x + Math.sin(this.yaw) * horiz + camRightX * shoulderOffset;
    const camZ = mount.position.z + Math.cos(this.yaw) * horiz + camRightZ * shoulderOffset;
    const groundAtCam = this.dungeons.isInDungeon()
      ? this.dungeons.getArenaFloorY()
      : this.world.getTerrainHeight(camX, camZ);
    const midCamX = (mount.position.x + camX) * 0.5;
    const midCamZ = (mount.position.z + camZ) * 0.5;
    const groundAtMid = this.dungeons.isInDungeon()
      ? this.dungeons.getArenaFloorY()
      : this.world.getTerrainHeight(midCamX, midCamZ);
    // Giữ camera góc nhìn 3 luôn ở trên mặt nước (+0.8m) khi cưỡi thú cạn/lưỡng cư/bay lội qua sông
    const minWaterCamY =
      !this.dungeons.isInDungeon() && cfg.habitat !== 'aquatic'
        ? this.world.waterLevel + 0.8
        : -Infinity;
    const minSafeCamY = Math.max(groundAtCam + 0.65, groundAtMid + 0.45, minWaterCamY);
    const camY = Math.max(
      minSafeCamY,
      anchorY + (cfg.habitat === 'aquatic' ? 0.9 : 1.1) + vert
    );

    if (this.cameraShakeTimer > 0) {
      this.cameraShakeTimer = Math.max(0, this.cameraShakeTimer - dt);
    }
    const shakeRatioRide =
      this.cameraShakeTimer > 0
        ? Math.min(1, this.cameraShakeTimer / Math.max(0.05, this.cameraShakeDuration))
        : 0;
    const shakeMagRide = this.cameraShakeIntensity * shakeRatioRide * shakeRatioRide;
    this.camera.position.set(
      camX + (shakeMagRide > 0 ? (Math.random() - 0.5) * shakeMagRide : 0),
      Math.max(
        minSafeCamY,
        camY + (shakeMagRide > 0 ? (Math.random() - 0.5) * shakeMagRide * 0.7 : 0)
      ),
      camZ + (shakeMagRide > 0 ? (Math.random() - 0.5) * shakeMagRide : 0)
    );
    const lookAhead = 22 + dinoHeight * 1.4;
    const lookX =
      mount.position.x +
      camRightX * shoulderOffset * 0.72 -
      Math.sin(this.yaw) * lookAhead * Math.cos(this.pitch);
    const lookY = anchorY + Math.sin(this.pitch) * (16 + dinoHeight * 0.8);
    const lookZ =
      mount.position.z +
      camRightZ * shoulderOffset * 0.72 -
      Math.cos(this.yaw) * lookAhead * Math.cos(this.pitch);
    this.camera.lookAt(lookX, lookY, lookZ);
    this.camera.updateMatrixWorld();

    this.torchLight.intensity = 0;

    // 2. Điều khiển tách biệt giữa Bắn vũ khí trên yên & Đòn cắn cận chiến của thú cưỡi!
    const manualPrimary = this.input.consumeAttack();
    const primaryHeld = this.input.isHarvestHeld();
    const secondaryMountBite = this.input.consumeSecondaryAttack();

    this.camera.getWorldDirection(this.camLookDir);

    // 2a. Bắn Cung / Súng khi đang cầm vũ khí tầm xa trên yên cưỡi (Chuột trái / Nút Bắn Mobile)
    if (isMountedRanged && this.equippedToolId) {
      if (isHoldingBow) {
        const hasArrows = Boolean(this.resolveArrowToFire());
        if (primaryHeld && this.attackCooldown <= 0) {
          if (hasArrows) {
            this.isDrawingBow = true;
            this.bowDrawProgress = Math.min(1, this.bowDrawProgress + dt / 0.52);
            store.setBowDrawProgress(this.bowDrawProgress);
          } else if (manualPrimary) {
            store.pushNotice('Hết Mũi tên! Mở Túi đồ chế Mũi tên đá hoặc Mũi tên tẩm độc.', 'warning');
          }
        } else if (this.isDrawingBow && !primaryHeld) {
          const charge = Math.max(0.35, this.bowDrawProgress);
          this.isDrawingBow = false;
          this.bowDrawProgress = 0;
          store.setBowDrawProgress(0);
          this.fireMountedRangedWeapon(mount, 'bow', charge);
        } else if (manualPrimary && !primaryHeld && this.attackCooldown <= 0) {
          this.fireMountedRangedWeapon(mount, 'bow', 0.65);
        }
      } else {
        if (this.isDrawingBow || this.bowDrawProgress > 0) {
          this.isDrawingBow = false;
          this.bowDrawProgress = 0;
          store.setBowDrawProgress(0);
        }
        const isAutoGun =
          this.equippedToolId === 'assault_rifle' ||
          this.equippedToolId === 'tek_rifle' ||
          this.equippedToolId === 'sovereign_tek_rifle';
        const wantsShoot = isAutoGun ? manualPrimary || primaryHeld : manualPrimary;
        if (wantsShoot && this.attackCooldown <= 0) {
          this.fireMountedRangedWeapon(mount, this.equippedToolId, 1.0);
        }
      }
    }

    // 2b. Đòn cắn cận chiến của thú cưỡi: Chuột phải (PC) / Nút 🦖 Cắn (Mobile) HOẶC Chuột trái khi không cầm Cung/Súng
    const wantMountAttack =
      secondaryMountBite || (!isMountedRanged && (manualPrimary || primaryHeld));
    if (wantMountAttack && mount.attackCooldown <= 0) {
      const stamCost = this.dinos.getMountAttackStaminaCost(mount.species);
      if (mount.stamina >= stamCost) {
        mount.stamina = Math.max(0, mount.stamina - stamCost);
        mount.attackCooldown = this.dinos.getMountAttackCooldown(mount.species);
        this.dinos.performRiddenAttack(mount.id);
      } else if (secondaryMountBite || (!isMountedRanged && manualPrimary)) {
        store.pushNotice(`${mount.displayName} không đủ Thể lực để tấn công!`, 'warning');
      }
    }

    // Đồng bộ TargetHUD, mục tiêu ngắm cho thú 'tamed_attack' & lệnh Huýt sáo [T] khi đang cưỡi
    const aimedWhileRiding = this.dinos.findTargetDino(
      this.camera.position,
      this.camLookDir,
      (isMountedRanged ? 68 : 24) + dist
    );
    const validAimedWhileRiding =
      aimedWhileRiding && aimedWhileRiding.id !== mount.id ? aimedWhileRiding : null;
    this.dinos.setPlayerAimTarget(
      validAimedWhileRiding ? validAimedWhileRiding.id : null,
      this.position
    );
    if (this.input.consumeWhistle()) {
      this.dinos.whistleCycleBehavior(
        this.position,
        validAimedWhileRiding ? validAimedWhileRiding.id : null
      );
    }
    if (this.elapsed - this.lastDinoHudSync >= 0.1) {
      this.lastDinoHudSync = this.elapsed;
      store.setTargetDino(
        validAimedWhileRiding
          ? this.dinos.toSnapshot(validAimedWhileRiding, this.position)
          : null
      );
      if (store.interactableDino) store.setInteractableDino(null);
      if (store.interactablePoop) store.setInteractablePoop(null);
      if (store.interactableSupplyDrop) store.setInteractableSupplyDrop(null);
      if (store.interactableObelisk) store.setInteractableObelisk(null);
      if (store.interactableDungeon) store.setInteractableDungeon(null);
      if (store.interactableBoat) store.setInteractableBoat(null);
      if (store.interactableBuilding) store.setInteractableBuilding(null);
      if (store.interactableTrap) store.setInteractableTrap(null);
      if (store.targetHint) store.setTargetHint(null);
      if (store.isNearWater) store.setNearWater(false);
      store.setRiddenDinoSnapshot(this.dinos.toSnapshot(mount, this.position));
    }

    this.tickPlayerSurvival(dt, false, false, 0, 0);
  }

  /**
   * Tính điểm xuất phát thực tế tại vũ khí trên tay người cưỡi và vector hướng thẳng tới điểm đích của tia raycast tâm ngắm
   * (bỏ qua chính con thú đang cưỡi `mount.id` để đạn không bị che hay bắn nhầm vào thú của mình).
   */
  private computeMountedAimOriginAndDir(
    mount: DinoEntity,
    outOrigin: THREE.Vector3,
    outDir: THREE.Vector3
  ): void {
    this.avatar.updateMatrixWorld(true);
    if (this.tpsToolRig) {
      this.tpsToolMount.getWorldPosition(outOrigin);
    } else {
      outOrigin.set(this.seatPos.x, this.seatPos.y + 0.72, this.seatPos.z);
    }

    // 1. Ưu tiên điểm chạm raycast trực tiếp lên khủng long dưới tâm ngắm (bỏ qua thú đang cưỡi!)
    const dinoHitPoint = this.dinos.raycastAimPoint(
      this.camera.position,
      this.camLookDir,
      130,
      mount.id
    );
    if (dinoHitPoint) {
      this.aimTargetPos.copy(dinoHitPoint);
    } else {
      // 2. Hội tụ tại điểm chạm địa hình hoặc 95m dọc tia tâm ngắm camera
      this.aimTargetPos.copy(this.camera.position).addScaledVector(this.camLookDir, 95);
      if (!this.dungeons.isInDungeon()) {
        for (let d = 8; d <= 92; d += 4) {
          const sx = this.camera.position.x + this.camLookDir.x * d;
          const sy = this.camera.position.y + this.camLookDir.y * d;
          const sz = this.camera.position.z + this.camLookDir.z * d;
          const h = this.world.getTerrainHeight(sx, sz);
          if (sy <= h) {
            this.aimTargetPos.set(sx, h + 0.25, sz);
            break;
          }
        }
      }
    }

    outDir.subVectors(this.aimTargetPos, outOrigin);
    if (outDir.lengthSq() < 0.04) {
      outDir.copy(this.camLookDir);
    } else {
      outDir.normalize();
    }
    // Dịch nhẹ ra đầu cung / đầu nòng súng để tia đạn xuất phát mượt mà
    outOrigin.addScaledVector(outDir, 0.55);
  }

  /** Bắn Cung / Nỏ / Súng trường / Shotgun / Súng liên thanh / Súng Tek khi đang ngồi trên yên khủng long */
  private fireMountedRangedWeapon(
    mount: DinoEntity,
    weaponId: ToolItemKey,
    bowCharge = 1.0
  ): boolean {
    const store = useGameStore.getState();
    this.computeMountedAimOriginAndDir(mount, this.arrowOrigin, this.aimFireDir);
    const ignoreId = mount.id;

    if (weaponId === 'bow' || weaponId === 'crossbow') {
      const isCrossbow = weaponId === 'crossbow';
      const ammoToUse = this.resolveArrowToFire();
      if (!ammoToUse || !store.consumeItemById(ammoToUse, 1)) {
        store.pushNotice('Hết Mũi tên! Mở Túi đồ để chế Mũi tên đá hoặc Mũi tên tẩm độc.', 'warning');
        return false;
      }

      this.attackCooldown = isCrossbow ? 0.68 : 0.48;
      this.gunRecoilTimer = 0.14;
      const chargeScale = isCrossbow ? 1.0 : 0.65 + 0.35 * THREE.MathUtils.clamp(bowCharge, 0, 1);
      const isTranq = ammoToUse === 'tranq_arrow';
      const mult = (isCrossbow ? 1.6 : 1.0) * chargeScale;
      const dmg = isTranq
        ? Math.round((ITEMS.tranq_arrow.damage ?? 10) * mult)
        : Math.round((ITEMS.stone_arrow.damage ?? 45) * mult * store.stats.meleeMultiplier);
      const instantTorpor = isTranq ? Math.round((ITEMS.tranq_arrow.torpor ?? 45) * mult) : 0;
      const dotTorpor = isTranq ? Math.round((ITEMS.tranq_arrow.torporDot ?? 40) * mult) : 0;
      const dotDur = isTranq ? ITEMS.tranq_arrow.torporDotDuration ?? 4 : 0;
      const speed = isCrossbow ? 54 : Math.round(28 + 16 * THREE.MathUtils.clamp(bowCharge, 0.3, 1));

      this.projectiles.fireArrow(
        this.arrowOrigin,
        this.aimFireDir,
        speed,
        dmg,
        instantTorpor,
        isTranq,
        dotTorpor,
        dotDur,
        isCrossbow,
        weaponId,
        ignoreId
      );
      this.onLocalShotFired?.({
        kind: 'arrow',
        ox: this.arrowOrigin.x,
        oy: this.arrowOrigin.y,
        oz: this.arrowOrigin.z,
        dx: this.aimFireDir.x,
        dy: this.aimFireDir.y,
        dz: this.aimFireDir.z,
        speed,
        isTranq,
        ignoreDinoId: ignoreId,
      });
      soundManager.playBowShoot();
      store.damageEquippedTool(1);
      return true;
    }

    if (weaponId === 'longneck_rifle') {
      const rifleAmmo = this.resolveRifleAmmoToFire();
      if (!rifleAmmo || !store.consumeItemById(rifleAmmo, 1)) {
        store.pushNotice('Hết Đạn súng trường! Mở Túi đồ chế Đạn súng / Đạn độc / Đạn siêu mê.', 'warning');
        return false;
      }

      this.attackCooldown = 0.85;
      this.muzzleFlashTimer = 0.065;
      this.gunRecoilTimer = 0.14;
      const ammoDef = ITEMS[rifleAmmo];
      const isShocking = rifleAmmo === 'shocking_tranq_dart';
      const isDart = rifleAmmo === 'tranq_dart';
      const dmg =
        isShocking || isDart
          ? ammoDef.damage ?? 8
          : Math.round((ammoDef.damage ?? 45) * store.stats.meleeMultiplier);
      const instantTorpor = isShocking || isDart ? ammoDef.torpor ?? 120 : 0;
      const dotTorpor = isShocking || isDart ? ammoDef.torporDot ?? 100 : 0;
      const dotDur = isShocking || isDart ? ammoDef.torporDotDuration ?? 5 : 0;
      const variant = isShocking ? 'shocking_dart' : isDart ? 'dart' : 'bullet';

      this.projectiles.fireRifleShot(
        this.arrowOrigin,
        this.aimFireDir,
        98,
        dmg,
        instantTorpor,
        dotTorpor,
        dotDur,
        variant,
        'longneck_rifle',
        0,
        ignoreId
      );
      this.onLocalShotFired?.({
        kind: 'rifle',
        ox: this.arrowOrigin.x,
        oy: this.arrowOrigin.y,
        oz: this.arrowOrigin.z,
        dx: this.aimFireDir.x,
        dy: this.aimFireDir.y,
        dz: this.aimFireDir.z,
        speed: 98,
        variant,
        ignoreDinoId: ignoreId,
      });
      soundManager.playGunShoot('rifle');
      store.damageEquippedTool(1);
      return true;
    }

    if (weaponId === 'shotgun') {
      if (!store.consumeItemById('shotgun_ammo', 1)) {
        store.pushNotice('Hết Đạn ghém Shotgun! Mở Túi đồ để chế tạo thêm.', 'warning');
        return false;
      }
      this.attackCooldown = 0.95;
      this.muzzleFlashTimer = 0.075;
      this.gunRecoilTimer = 0.16;
      const pelletDmg = Math.round((ITEMS.shotgun_ammo.damage ?? 28) * store.stats.meleeMultiplier);
      for (let p = 0; p < 5; p++) {
        const spreadDir = this.aimFireDir.clone();
        spreadDir.x += (Math.random() - 0.5) * 0.11;
        spreadDir.y += (Math.random() - 0.5) * 0.09;
        spreadDir.z += (Math.random() - 0.5) * 0.11;
        spreadDir.normalize();
        this.projectiles.fireRifleShot(
          this.arrowOrigin,
          spreadDir,
          76,
          pelletDmg,
          0,
          0,
          0,
          'bullet',
          'shotgun',
          0,
          ignoreId
        );
      }
      this.onLocalShotFired?.({
        kind: 'rifle',
        ox: this.arrowOrigin.x,
        oy: this.arrowOrigin.y,
        oz: this.arrowOrigin.z,
        dx: this.aimFireDir.x,
        dy: this.aimFireDir.y,
        dz: this.aimFireDir.z,
        speed: 76,
        variant: 'bullet',
        ignoreDinoId: ignoreId,
      });
      soundManager.playGunShoot('shotgun');
      store.damageEquippedTool(1);
      return true;
    }

    if (weaponId === 'assault_rifle') {
      if (!store.consumeItemById('rifle_ammo', 1)) {
        store.pushNotice('Hết Đạn súng trường cho Súng trường tấn công!', 'warning');
        return false;
      }
      this.attackCooldown = 0.17;
      this.muzzleFlashTimer = 0.055;
      this.gunRecoilTimer = 0.1;
      const bulletDmg = Math.round((ITEMS.assault_rifle.damage ?? 34) * store.stats.meleeMultiplier);
      this.projectiles.fireRifleShot(
        this.arrowOrigin,
        this.aimFireDir,
        98,
        bulletDmg,
        0,
        0,
        0,
        'bullet',
        'assault_rifle',
        0,
        ignoreId
      );
      this.onLocalShotFired?.({
        kind: 'rifle',
        ox: this.arrowOrigin.x,
        oy: this.arrowOrigin.y,
        oz: this.arrowOrigin.z,
        dx: this.aimFireDir.x,
        dy: this.aimFireDir.y,
        dz: this.aimFireDir.z,
        speed: 98,
        variant: 'bullet',
        ignoreDinoId: ignoreId,
      });
      soundManager.playGunShoot('assault');
      store.damageEquippedTool(1);
      return true;
    }

    if (weaponId === 'tek_rifle' || weaponId === 'sovereign_tek_rifle') {
      const isSovereign = weaponId === 'sovereign_tek_rifle';
      const isTranqPulse = isSovereign && store.tekRifleMode === 'tranq';
      const fireModes = ITEMS.sovereign_tek_rifle.fireModes;
      this.attackCooldown = isSovereign ? 0.24 : 0.28;
      this.muzzleFlashTimer = 0.07;
      this.gunRecoilTimer = 0.12;
      const shotDmg = isTranqPulse
        ? fireModes?.tranqMode.damage ?? 15
        : Math.round(
            (isSovereign
              ? fireModes?.plasmaMode.damage ?? ITEMS.sovereign_tek_rifle.damage ?? 450
              : ITEMS.tek_rifle.damage ?? 140) * store.stats.meleeMultiplier
          );
      const shotTorpor = isTranqPulse ? fireModes?.tranqMode.torpor ?? 400 : 0;
      const shotVariant = isTranqPulse ? 'plasma_tranq' : 'plasma';
      this.projectiles.fireRifleShot(
        this.arrowOrigin,
        this.aimFireDir,
        isSovereign ? 130 : 110,
        shotDmg,
        shotTorpor,
        0,
        0,
        shotVariant,
        weaponId,
        isTranqPulse ? 0 : isSovereign ? 4.2 : 2.8,
        ignoreId
      );
      this.onLocalShotFired?.({
        kind: 'plasma',
        ox: this.arrowOrigin.x,
        oy: this.arrowOrigin.y,
        oz: this.arrowOrigin.z,
        dx: this.aimFireDir.x,
        dy: this.aimFireDir.y,
        dz: this.aimFireDir.z,
        speed: isSovereign ? 130 : 110,
        variant: shotVariant,
        fireMode: isTranqPulse ? 'tranq' : 'plasma',
        isTranq: isTranqPulse,
        ignoreDinoId: ignoreId,
      });
      soundManager.playGunShoot(isTranqPulse ? 'tek_tranq' : 'tek');
      if (!isSovereign) {
        store.damageEquippedTool(1);
      }
      return true;
    }

    return false;
  }

  private updateDrivingBoat(dt: number, boat: PlacedBoat): void {
    const store = useGameStore.getState();
    const spec = BOAT_SPECS[boat.kind];

    // Bấm [E] để rời khỏi bánh lái an toàn (lên bờ nếu sát bờ, hoặc đứng trên boong)
    if (this.input.consumeDrink()) {
      this.exitCurrentBoat();
      return;
    }

    // Phím [F] bật/tắt Đèn pha cho Thuyền Máy
    if (this.input.consumeSkill() && spec.hasHeadlight) {
      this.boats.toggleHeadlight(boat.id);
    }

    // Huýt sáo [T] vẫn hoạt động khi lái thuyền (ra lệnh đàn thú đứng trên boong hoặc ven bờ)
    if (this.input.consumeWhistle()) {
      this.dinos.whistleCycleBehavior(this.position, null);
    }
    this.input.consumeJump();
    this.input.consumeAttack();
    this.input.consumeCarry();
    this.input.consumeRotateBuild();

    // Đảm bảo FOV luôn chuẩn khi đang lái thuyền
    if (Math.abs(this.camera.fov - 68) > 0.08) {
      this.camera.fov += (68 - this.camera.fov) * Math.min(1, dt * 12);
      this.camera.updateProjectionMatrix();
    }

    // Xoay camera mượt có damping
    const look = this.input.consumeLookDelta();
    const sensScale = store.settings.cameraSensitivity || 1.0;
    const lookSensitivity = 0.0026 * sensScale;
    this.targetYaw -= look.dx * lookSensitivity;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch - look.dy * lookSensitivity,
      CAMERA_PITCH_MIN,
      CAMERA_PITCH_MAX
    );
    const camDamp = 1 - Math.exp(-CAMERA_DAMP_SPEED * dt);
    this.yaw += (this.targetYaw - this.yaw) * camDamp;
    this.pitch += (this.targetPitch - this.pitch) * camDamp;

    // Điều khiển thuyền theo hướng camera bằng WASD / Joystick
    const moveInput = this.input.getMoveVector();
    const isMoving = Math.hypot(moveInput.x, moveInput.y) > 0.06;
    const wantsSprint = this.input.isSprinting() && isMoving;
    this.isCurrentlyRunning = wantsSprint;

    this.forwardVec.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    this.rightVec.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

    this.moveVec
      .set(0, 0, 0)
      .addScaledVector(this.forwardVec, moveInput.y)
      .addScaledVector(this.rightVec, moveInput.x);
    if (this.moveVec.lengthSq() > 1) this.moveVec.normalize();

    this.boats.driveBoat(boat, this.moveVec, isMoving, wantsSprint, dt, this.dinos);

    // Đặt người chơi đứng tại bánh lái trên boong thuyền
    this.boats.getHelmWorldPosition(boat, this.seatPos);
    this.position.copy(this.seatPos);
    this.avatar.visible = true;
    this.fpsRig.visible = false;
    this.blobShadow.visible = false;
    this.avatar.position.copy(this.seatPos);
    this.avatar.rotation.y = boat.yaw;

    // Tư thế lái thuyền đứng vững chãi, 2 tay đặt lên bánh lái & dải băng đô bay theo gió biển
    const breath = Math.sin(this.elapsed * 2.4);
    this.upperBodyPivot.position.y = 0.9 + breath * 0.012;
    this.upperBodyPivot.rotation.x = 0.05 + Math.min(0.08, boat.currentSpeed * 0.003);
    this.upperBodyPivot.scale.set(1, 1 + breath * 0.015, 1);
    this.leftLegPivot.rotation.set(0, 0, 0.09);
    this.rightLegPivot.rotation.set(0, 0, -0.09);
    this.leftKneePivot.rotation.x = 0.06;
    this.rightKneePivot.rotation.x = 0.06;
    this.leftArmPivot.rotation.set(-0.75, 0, -0.14);
    this.leftForearmPivot.rotation.x = -0.38;
    this.rightArmPivot.rotation.set(-0.75, 0, 0.14);
    this.rightForearmPivot.rotation.x = -0.38;

    const windBoost = 1 + Math.min(2.6, boat.currentSpeed * 0.12);
    this.headbandTailL.rotation.x = 0.22 + Math.sin(this.elapsed * 4.8 * windBoost) * 0.2;
    this.headbandTailL.rotation.y = Math.cos(this.elapsed * 3.5 * windBoost) * 0.16;
    this.headbandTailR.rotation.x = 0.2 + Math.cos(this.elapsed * 5.2 * windBoost + 0.6) * 0.18;
    this.headbandTailR.rotation.y = Math.sin(this.elapsed * 3.8 * windBoost + 0.4) * 0.15;

    // Lùi camera góc nhìn 3 ra xa bao quát toàn bộ con thuyền & đại dương phía trước
    const dist = spec.cameraDist;
    const horiz = Math.cos(this.pitch) * dist;
    const vert = Math.sin(-this.pitch) * dist;
    const anchorY = this.world.waterLevel + spec.cameraHeight;
    const camX = boat.position.x + Math.sin(this.yaw) * horiz;
    const camZ = boat.position.z + Math.cos(this.yaw) * horiz;
    const groundAtCam = this.world.getTerrainHeight(camX, camZ);
    const minSafeCamY = Math.max(groundAtCam + 1.0, this.world.waterLevel + 1.45);
    const camY = Math.max(minSafeCamY, anchorY + vert);

    this.camera.position.set(camX, camY, camZ);
    const lookAhead = 28;
    const lookX = boat.position.x - Math.sin(this.yaw) * lookAhead * Math.cos(this.pitch);
    const lookY = this.world.waterLevel + 1.6 + Math.sin(this.pitch) * 16;
    const lookZ = boat.position.z - Math.cos(this.yaw) * lookAhead * Math.cos(this.pitch);
    this.camera.lookAt(lookX, lookY, lookZ);

    this.torchLight.intensity = 0;

    if (this.elapsed - this.lastDinoHudSync >= 0.1) {
      this.lastDinoHudSync = this.elapsed;
      if (store.targetDino) store.setTargetDino(null);
      if (store.interactableDino) store.setInteractableDino(null);
      if (store.interactablePoop) store.setInteractablePoop(null);
      if (store.interactableSupplyDrop) store.setInteractableSupplyDrop(null);
      if (store.interactableObelisk) store.setInteractableObelisk(null);
      if (store.interactableDungeon) store.setInteractableDungeon(null);
      if (store.interactableBoat) store.setInteractableBoat(null);
      if (store.interactableBuilding) store.setInteractableBuilding(null);
      if (store.interactableTrap) store.setInteractableTrap(null);
      if (store.targetHint) store.setTargetHint(null);
      if (store.isNearWater) store.setNearWater(false);
      store.setMountedBoatSnapshot(this.boats.toBoatSnapshot(boat, this.dinos));
    }

    this.tickPlayerSurvival(dt, false, false, 0, 0);
  }

  private resolveArrowToFire(): BowAmmoKey | null {
    const store = useGameStore.getState();
    const pref = store.preferredArrow;
    const fallback: BowAmmoKey = pref === 'tranq_arrow' ? 'stone_arrow' : 'tranq_arrow';
    if (countItemInList(store.items, pref) > 0) return pref;
    if (countItemInList(store.items, fallback) > 0) return fallback;
    return null;
  }

  private resolveRifleAmmoToFire(): RifleAmmoKey | null {
    const store = useGameStore.getState();
    const order: RifleAmmoKey[] = [
      store.preferredRifleAmmo,
      'shocking_tranq_dart',
      'tranq_dart',
      'rifle_ammo',
    ];
    for (const ammo of order) {
      if (countItemInList(store.items, ammo) > 0) return ammo;
    }
    return null;
  }

  private tickPlayerSurvival(
    dt: number,
    wantsSprint: boolean,
    isMoving: boolean,
    jumpStaminaCost: number,
    attackStaminaCost: number
  ): void {
    const state = useGameStore.getState();
    const coldMult = state.tempStatus === 'cold' ? 1.5 : 1.0;
    const hotMult = state.tempStatus === 'hot' ? 1.5 : 1.0;
    const drainMult = state.settings.multipliers.foodWaterDrain;

    const staminaDelta = (wantsSprint ? -20 : isMoving ? 10 : 17) * dt;
    const foodDrain = (wantsSprint ? 0.58 : 0.3) * coldMult * drainMult * dt;
    const waterDrain = (wantsSprint ? 0.72 : 0.4) * hotMult * drainMult * dt;

    this.pendingStaminaDelta += staminaDelta - jumpStaminaCost - attackStaminaCost;
    this.pendingFoodDelta -= foodDrain;
    this.pendingWaterDelta -= waterDrain;

    const estFood = state.stats.food + this.pendingFoodDelta;
    const estWater = state.stats.water + this.pendingWaterDelta;
    let hpDelta = 0;
    if (estFood <= 0) hpDelta -= 3.2 * dt;
    if (estWater <= 0) hpDelta -= 3.8 * dt;
    if (estFood > 55 && estWater > 55 && state.stats.hp < state.stats.maxHp) {
      hpDelta += 1.2 * dt;
    }
    this.pendingHpDelta += hpDelta;
    this.survivalSyncAcc += dt;

    // Chỉ đẩy chỉ số sinh tồn sang React HUD tối đa 10 lần/giây (100ms) hoặc khi có tiêu hao tức thời (nhảy/đánh)
    const hasInstantAction = jumpStaminaCost > 0 || attackStaminaCost > 0;
    if (!hasInstantAction && this.survivalSyncAcc < 0.1) return;

    const dHp = this.pendingHpDelta;
    const dStam = this.pendingStaminaDelta;
    const dFood = this.pendingFoodDelta;
    const dWater = this.pendingWaterDelta;
    this.survivalSyncAcc = 0;
    this.pendingHpDelta = 0;
    this.pendingStaminaDelta = 0;
    this.pendingFoodDelta = 0;
    this.pendingWaterDelta = 0;

    // Bỏ qua setState nếu mọi chỉ số đã ở trần/đáy và không đổi thực sự
    const cur = state.stats;
    const nextHp = Math.max(0, Math.min(cur.maxHp, cur.hp + dHp));
    const nextStam = Math.max(0, Math.min(cur.maxStamina, cur.stamina + dStam));
    const nextFood = Math.max(0, Math.min(cur.maxFood, cur.food + dFood));
    const nextWater = Math.max(0, Math.min(cur.maxWater, cur.water + dWater));
    if (
      Math.abs(nextHp - cur.hp) < 0.001 &&
      Math.abs(nextStam - cur.stamina) < 0.001 &&
      Math.abs(nextFood - cur.food) < 0.001 &&
      Math.abs(nextWater - cur.water) < 0.001
    ) {
      return;
    }

    state.updateStats((prev) => ({
      ...prev,
      hp: prev.hp + dHp,
      stamina: prev.stamina + dStam,
      food: prev.food + dFood,
      water: prev.water + dWater,
    }));
  }

  private animateLimbs(dt: number, isMoving: boolean, isSprinting: boolean): void {
    // Hoạt ảnh thở nâng hạ ngực, nghiêng người về trước khi chạy nhanh & 2 dải băng đô bay nhẹ theo gió
    const breath = Math.sin(this.elapsed * 2.6);
    this.upperBodyPivot.position.y = 0.9 + breath * 0.014;
    this.upperBodyPivot.scale.set(
      1 + breath * 0.014,
      1 + breath * 0.022,
      1 + breath * 0.014
    );
    const targetTorsoLean = isMoving ? (isSprinting ? 0.17 : 0.06) : 0;
    this.upperBodyPivot.rotation.x +=
      (targetTorsoLean - this.upperBodyPivot.rotation.x) * Math.min(1, dt * 8);

    const targetHeadYaw = isMoving ? 0 : Math.sin(this.elapsed * 0.85) * 0.14;
    this.headGroup.rotation.y += (targetHeadYaw - this.headGroup.rotation.y) * Math.min(1, dt * 4);

    // 2 dải băng đô phía sau đầu bay nhẹ theo gió & bay mạnh hơn khi chạy nhanh
    const windFreq = isSprinting ? 9.5 : isMoving ? 5.8 : 2.8;
    const windAmp = isSprinting ? 0.24 : isMoving ? 0.15 : 0.08;
    const windLift = isSprinting ? 0.36 : isMoving ? 0.14 : 0.02;
    this.headbandTailL.rotation.x = windLift + Math.sin(this.elapsed * windFreq) * windAmp;
    this.headbandTailL.rotation.y = Math.cos(this.elapsed * windFreq * 0.72) * windAmp;
    this.headbandTailR.rotation.x =
      windLift * 0.9 + Math.cos(this.elapsed * windFreq * 1.08 + 0.8) * windAmp;
    this.headbandTailR.rotation.y =
      Math.sin(this.elapsed * windFreq * 0.78 + 0.4) * windAmp;

    // Bóng tròn mềm (Blob Shadow) bám sát mặt đất hoặc mặt Nền nhà kể cả khi nhảy hoặc đồ họa Thấp
    const supportY = this.buildings.getSupportFloorY(
      this.position.x,
      this.position.z,
      this.position.y
    );
    const boatDeckY = this.boats.getSupportDeckY(this.position.x, this.position.z);
    const groundY = Math.max(
      this.world.getTerrainHeight(this.position.x, this.position.z),
      supportY ?? -999,
      boatDeckY ?? -999,
      this.world.waterLevel - 0.55
    );
    const jumpAlt = Math.max(0, this.position.y - groundY);
    this.blobShadow.visible = true;
    this.blobShadow.position.y = -jumpAlt + 0.06;
    // Bám sát độ dốc mặt đất tự nhiên (đồi cát, sườn núi) khi đứng trên địa hình
    if (supportY === null && boatDeckY === null && this.position.y >= this.world.waterLevel - 0.1) {
      const { pitchX, rollZ } = getTerrainSlopeAngles(this.position.x, this.position.z);
      const avatarYaw = this.avatar.rotation.y;
      const cosY = Math.cos(avatarYaw);
      const sinY = Math.sin(avatarYaw);
      const localTiltX = rollZ * sinY - pitchX * cosY;
      const localTiltY = rollZ * cosY + pitchX * sinY;
      this.blobShadow.rotation.set(-Math.PI / 2 + localTiltX, localTiltY, 0);
    } else {
      this.blobShadow.rotation.set(-Math.PI / 2, 0, 0);
    }
    const shadowScale = Math.max(0.45, 1 - jumpAlt * 0.12);
    const pBaseRx = (this.blobShadow.userData?.baseRadiusX as number) || 0.45;
    const pBaseRz = (this.blobShadow.userData?.baseRadiusZ as number) || 0.42;
    this.blobShadow.scale.set(pBaseRx * shadowScale, 1, pBaseRz * shadowScale);
    (this.blobShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
      0.18,
      0.72 - jumpAlt * 0.14
    );

    // Sải chân 2 đốt (hông + gập đầu gối tự nhiên) & đánh tay trái
    this.leftLegPivot.rotation.z *= 0.8;
    this.rightLegPivot.rotation.z *= 0.8;
    if (isMoving && this.isGrounded) {
      this.walkPhase += dt * (isSprinting ? 13 : 8.5);
      const legSwing = Math.sin(this.walkPhase) * (isSprinting ? 0.8 : 0.54);
      this.leftLegPivot.rotation.x = legSwing;
      this.rightLegPivot.rotation.x = -legSwing;
      // Đầu gối gập ra sau tự nhiên khi chân đang đưa về trước / co lên
      this.leftKneePivot.rotation.x = Math.max(0.06, -Math.cos(this.walkPhase) * (isSprinting ? 0.85 : 0.48));
      this.rightKneePivot.rotation.x = Math.max(0.06, Math.cos(this.walkPhase) * (isSprinting ? 0.85 : 0.48));
      this.leftArmPivot.rotation.set(-legSwing * 0.68, 0, 0.04);
      this.leftForearmPivot.rotation.x = -0.22 - Math.max(0, -legSwing) * 0.42;
    } else if (!this.isGrounded) {
      this.leftLegPivot.rotation.x += (-0.36 - this.leftLegPivot.rotation.x) * Math.min(1, dt * 8);
      this.rightLegPivot.rotation.x += (-0.2 - this.rightLegPivot.rotation.x) * Math.min(1, dt * 8);
      this.leftKneePivot.rotation.x += (0.62 - this.leftKneePivot.rotation.x) * Math.min(1, dt * 8);
      this.rightKneePivot.rotation.x += (0.45 - this.rightKneePivot.rotation.x) * Math.min(1, dt * 8);
      this.leftArmPivot.rotation.set(-0.45, 0, 0.16);
      this.leftForearmPivot.rotation.x = -0.35;
    } else {
      this.leftLegPivot.rotation.x *= 0.82;
      this.rightLegPivot.rotation.x *= 0.82;
      this.leftKneePivot.rotation.x *= 0.82;
      this.rightKneePivot.rotation.x *= 0.82;
      this.leftArmPivot.rotation.x *= 0.82;
      this.leftArmPivot.rotation.z *= 0.82;
      this.leftForearmPivot.rotation.x += (-0.14 - this.leftForearmPivot.rotation.x) * Math.min(1, dt * 8);
    }

    const isTwoHandFirearm =
      this.equippedToolId === 'crossbow' ||
      this.equippedToolId === 'longneck_rifle' ||
      this.equippedToolId === 'shotgun' ||
      this.equippedToolId === 'assault_rifle' ||
      this.equippedToolId === 'tek_rifle' ||
      this.equippedToolId === 'sovereign_tek_rifle';
    const isBow = this.equippedToolId === 'bow';
    const isSpear = this.equippedToolId === 'spear' || this.equippedToolId === 'pike';
    const isRangedHold =
      this.equippedToolId === 'torch' ||
      isBow ||
      isTwoHandFirearm ||
      this.equippedToolId === 'spyglass';
    const holdRaise = isRangedHold ? -0.68 : -0.18;

    const fpR = this.fpsArmsRig.rightArmPivot;
    const fpL = this.fpsArmsRig.leftArmPivot;
    const idleSwayX = Math.sin(this.elapsed * 1.8) * 0.006;
    const idleSwayY = breath * 0.008;
    const walkBobX = isMoving ? Math.cos(this.walkPhase) * (isSprinting ? 0.022 : 0.012) : 0;
    const walkBobY = isMoving ? Math.abs(Math.sin(this.walkPhase)) * (isSprinting ? 0.026 : 0.014) : 0;

    // Vị trí nghỉ chuẩn của đôi tay 1P tùy theo loại vũ khí/công cụ đang cầm
    const baseRX = isTwoHandFirearm ? 0.28 : isBow ? 0.34 : 0.36;
    const baseRY = isTwoHandFirearm ? -0.31 : isBow ? -0.32 : -0.34;
    const baseRZ = isTwoHandFirearm ? -0.44 : -0.46;

    const baseLX = isTwoHandFirearm
      ? -0.13
      : isBow
      ? -0.2
      : isSpear
      ? -0.22
      : -0.36;
    const baseLY = isTwoHandFirearm
      ? -0.34
      : isBow
      ? -0.31
      : isSpear
      ? -0.34
      : this.equippedToolId
      ? -0.42
      : -0.35;
    const baseLZ = isTwoHandFirearm
      ? -0.56
      : isBow
      ? -0.54
      : isSpear
      ? -0.52
      : -0.44;

    if (this.swingTimer > 0) {
      this.swingTimer = Math.max(0, this.swingTimer - dt);
      const progress = 1 - this.swingTimer / SWING_DURATION;
      const swingCurve = Math.sin(progress * Math.PI);

      if (isBow) {
        // Hoạt ảnh giương cung & thả dây: tay trái giữ thân cung chắc, tay phải kéo lùi về sau
        this.leftArmPivot.rotation.set(-0.92, -0.25, 0);
        this.leftForearmPivot.rotation.x = -0.25;
        this.rightArmPivot.rotation.set(-0.88 - swingCurve * 0.22, 0.15, 0);
        this.rightForearmPivot.rotation.x = -0.55 - swingCurve * 0.45;
        fpL.position.set(baseLX, baseLY + swingCurve * 0.02, baseLZ - 0.04);
        fpL.rotation.set(0.05, 0.32, -0.08);
        fpR.position.set(baseRX - swingCurve * 0.08, baseRY + swingCurve * 0.03, baseRZ + swingCurve * 0.18);
        fpR.rotation.set(swingCurve * 0.12, -swingCurve * 0.14, 0);
      } else if (isTwoHandFirearm) {
        // Hoạt ảnh giật nòng súng trường / shotgun / Tek rifle bằng cả 2 tay!
        this.leftArmPivot.rotation.set(-0.78 - swingCurve * 0.16, -0.32, 0);
        this.leftForearmPivot.rotation.x = -0.52;
        this.rightArmPivot.rotation.set(holdRaise - swingCurve * 0.24, 0, 0);
        this.rightForearmPivot.rotation.x = -0.38 - swingCurve * 0.18;
        fpR.position.set(baseRX, baseRY + swingCurve * 0.045, baseRZ + swingCurve * 0.14);
        fpR.rotation.set(swingCurve * 0.26, 0, 0);
        fpL.position.set(baseLX, baseLY + swingCurve * 0.04, baseLZ + swingCurve * 0.12);
        fpL.rotation.set(swingCurve * 0.24, 0.42, -0.18);
      } else if (isSpear) {
        // Hoạt ảnh đâm giáo tới trước
        this.rightArmPivot.rotation.set(-0.45 - swingCurve * 0.72, 0, 0);
        this.rightForearmPivot.rotation.x = -0.22 - swingCurve * 0.22;
        fpR.position.set(baseRX - swingCurve * 0.06, baseRY + swingCurve * 0.05, baseRZ - swingCurve * 0.28);
        fpR.rotation.set(-swingCurve * 0.18, swingCurve * 0.12, 0);
        fpL.position.set(baseLX + swingCurve * 0.05, baseLY + swingCurve * 0.03, baseLZ - swingCurve * 0.16);
        fpL.rotation.set(0.04, 0.36, -0.12);
      } else if (!this.equippedToolId) {
        // Tay không: đấm luân phiên tay trái / tay phải sinh động!
        const useRight = this.bareHandPunchSide === 1;
        if (useRight) {
          this.rightArmPivot.rotation.set(-0.35 - swingCurve * 1.15, 0, -swingCurve * 0.18);
          this.rightForearmPivot.rotation.x = -0.25 - swingCurve * 0.45;
          fpR.position.set(baseRX - swingCurve * 0.16, baseRY + swingCurve * 0.1, baseRZ - swingCurve * 0.26);
          fpR.rotation.set(-swingCurve * 0.35, swingCurve * 0.35, swingCurve * 0.25);
          fpL.position.set(baseLX, baseLY - swingCurve * 0.03, baseLZ + swingCurve * 0.04);
          fpL.rotation.set(0.06, -0.1, 0);
        } else {
          this.leftArmPivot.rotation.set(-0.35 - swingCurve * 1.15, 0, swingCurve * 0.18);
          this.leftForearmPivot.rotation.x = -0.25 - swingCurve * 0.45;
          fpL.position.set(baseLX + swingCurve * 0.16, baseLY + swingCurve * 0.1, baseLZ - swingCurve * 0.26);
          fpL.rotation.set(-swingCurve * 0.35, -swingCurve * 0.35, -swingCurve * 0.25);
          fpR.position.set(baseRX, baseRY - swingCurve * 0.03, baseRZ + swingCurve * 0.04);
          fpR.rotation.set(0.06, 0.1, 0);
        }
      } else {
        // Rìu, Cuốc, Chùy, Liềm, Đuốc: vung chém vòng cung mạnh mẽ
        this.rightArmPivot.rotation.set(-0.3 - swingCurve * 1.32, 0, -swingCurve * 0.25);
        this.rightForearmPivot.rotation.x = -0.28 - swingCurve * 0.55;
        fpR.position.set(
          baseRX - swingCurve * 0.16,
          baseRY + swingCurve * 0.1,
          baseRZ - swingCurve * 0.22
        );
        fpR.rotation.set(-swingCurve * 0.92, swingCurve * 0.38, swingCurve * 0.18);
        fpL.position.set(baseLX - swingCurve * 0.03, baseLY - swingCurve * 0.02, baseLZ + swingCurve * 0.04);
        fpL.rotation.set(0.08, -0.1, 0);
      }
    } else {
      const idleWalkArm = isMoving ? Math.sin(this.walkPhase) * 0.38 : 0;
      if (isTwoHandFirearm) {
        this.leftArmPivot.rotation.set(-0.74, -0.32, 0);
        this.leftForearmPivot.rotation.x = -0.52;
      } else if (isBow) {
        this.leftArmPivot.rotation.set(-0.84, -0.22, 0);
        this.leftForearmPivot.rotation.x = -0.24;
      }
      this.rightArmPivot.rotation.x = this.equippedToolId
        ? holdRaise + idleWalkArm * 0.32
        : idleWalkArm;
      this.rightArmPivot.rotation.y = 0;
      this.rightArmPivot.rotation.z = 0;
      this.rightForearmPivot.rotation.x = this.equippedToolId
        ? -0.38
        : -0.16 - (isMoving ? Math.max(0, Math.sin(this.walkPhase)) * 0.28 : 0);

      fpR.position.set(
        baseRX + walkBobX + idleSwayX,
        baseRY - walkBobY + idleSwayY,
        baseRZ
      );
      fpR.rotation.set(isSprinting ? -0.14 : 0, isTwoHandFirearm ? -0.06 : 0, 0);

      fpL.position.set(
        baseLX - walkBobX * 0.7 - idleSwayX,
        baseLY - walkBobY * 0.8 + idleSwayY,
        baseLZ
      );
      fpL.rotation.set(
        isSprinting && !isTwoHandFirearm ? -0.12 : 0.04,
        isTwoHandFirearm ? 0.42 : isBow ? 0.32 : isSpear ? 0.35 : -0.06,
        isTwoHandFirearm ? -0.18 : 0
      );
    }
  }

  private syncAvatarAndCamera(): void {
    const store = useGameStore.getState();
    const cameraMode = store.cameraMode;
    const isSpyglassZoom = store.isSpyglassZoomed && this.equippedToolId === 'spyglass';

    this.avatar.position.copy(this.position);
    this.avatar.rotation.y = this.yaw + Math.PI;

    const headX = this.position.x;
    const headY = this.position.y + EYE_HEIGHT;
    const headZ = this.position.z;

    if (cameraMode === 'first' || isSpyglassZoom) {
      this.avatar.visible = false;
      this.fpsRig.visible = !isSpyglassZoom;

      const shakeRatioFp =
        this.cameraShakeTimer > 0
          ? Math.min(1, this.cameraShakeTimer / Math.max(0.05, this.cameraShakeDuration))
          : 0;
      const shakeMagFp = this.cameraShakeIntensity * shakeRatioFp * shakeRatioFp;
      this.camera.position.set(
        headX + (shakeMagFp > 0 ? (Math.random() - 0.5) * shakeMagFp * 0.6 : 0),
        headY + (shakeMagFp > 0 ? (Math.random() - 0.5) * shakeMagFp * 0.6 : 0),
        headZ + (shakeMagFp > 0 ? (Math.random() - 0.5) * shakeMagFp * 0.6 : 0)
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.camera.rotation.z = 0;
    } else {
      this.avatar.visible = true;
      this.fpsRig.visible = false;

      const dist = 5.0;
      const horiz = Math.cos(this.pitch) * dist;
      const vert = Math.sin(-this.pitch) * dist;

      const camX = headX + Math.sin(this.yaw) * horiz + Math.cos(this.yaw) * 0.55;
      const camZ = headZ + Math.cos(this.yaw) * horiz - Math.sin(this.yaw) * 0.55;
      const groundAtCam = this.dungeons.isInDungeon()
        ? this.dungeons.getArenaFloorY()
        : this.world.getTerrainHeight(camX, camZ);
      const groundAtMid = this.dungeons.isInDungeon()
        ? this.dungeons.getArenaFloorY()
        : this.world.getTerrainHeight((headX + camX) * 0.5, (headZ + camZ) * 0.5);
      const minSafeY = Math.max(groundAtCam + 0.65, groundAtMid + 0.45);
      const camY = Math.max(minSafeY, headY + 0.45 + vert);

      const shakeRatio =
        this.cameraShakeTimer > 0
          ? Math.min(1, this.cameraShakeTimer / Math.max(0.05, this.cameraShakeDuration))
          : 0;
      const shakeMag = this.cameraShakeIntensity * shakeRatio * shakeRatio;
      this.camera.position.set(
        camX + (shakeMag > 0 ? (Math.random() - 0.5) * shakeMag : 0),
        Math.max(camY, groundAtCam + 0.65) + (shakeMag > 0 ? (Math.random() - 0.5) * shakeMag * 0.7 : 0),
        camZ + (shakeMag > 0 ? (Math.random() - 0.5) * shakeMag : 0)
      );

      this._tempVec2.set(
        headX - Math.sin(this.yaw) * 14 * Math.cos(this.pitch),
        headY + Math.sin(this.pitch) * 14,
        headZ - Math.cos(this.yaw) * 14 * Math.cos(this.pitch)
      );
      this.camera.lookAt(this._tempVec2);
    }
  }

  public triggerCameraShake(intensity: number, duration = 0.75): void {
    const curRatio =
      this.cameraShakeTimer > 0
        ? Math.min(1, this.cameraShakeTimer / Math.max(0.05, this.cameraShakeDuration))
        : 0;
    const currentEffective = this.cameraShakeIntensity * curRatio * curRatio;
    if (intensity >= currentEffective || this.cameraShakeTimer <= 0) {
      this.cameraShakeIntensity = intensity;
      this.cameraShakeDuration = Math.max(0.08, duration);
      this.cameraShakeTimer = this.cameraShakeDuration;
    }
  }

  public teleportTo(pos: THREE.Vector3, yaw?: number): void {
    const store = useGameStore.getState();
    this.position.copy(pos);
    this.velocity.set(0, 0, 0);
    if (typeof yaw === 'number') {
      this.yaw = yaw;
      this.targetYaw = yaw;
    }
    if (store.ridingDinoId) {
      const mount = this.dinos.getDinoById(store.ridingDinoId);
      if (mount) {
        mount.position.copy(pos);
        mount.group.position.copy(pos);
        if (typeof yaw === 'number') {
          mount.yaw = yaw;
          mount.group.rotation.y = yaw;
        }
      }
    }
  }

  /**
   * Xử lý sóng địa chấn từ Gầm Địa Chấn (Titan Chúa Tể hoang dã & Hầm Ngục):
   * - Luôn rung camera trong bán kính rộng để tăng cảm giác uy lực.
   * - Nếu người chơi đang NHẢY trên không hoặc CƯỠI THÚ ĐANG BAY -> né hoàn toàn sát thương & làm chậm!
   */
  public applySeismicShockwave(
    origin: THREE.Vector3,
    radius: number,
    damage: number,
    stunSec: number,
    shakeIntensity: number,
    sourceName: string,
    onDamagePlayer: (amount: number, attackerName: string) => void
  ): void {
    const store = useGameStore.getState();
    const dist = Math.hypot(this.position.x - origin.x, this.position.z - origin.z);
    if (dist <= radius + 30) {
      const falloff = Math.max(0.25, 1 - dist / (radius + 35));
      this.triggerCameraShake(shakeIntensity * falloff, 0.85);
    }
    if (dist > radius) return;

    // Kiểm tra né đòn trên không: đang nhảy trên không hoặc đang cưỡi thú bay!
    const riddenMount = store.ridingDinoId ? this.dinos.getDinoById(store.ridingDinoId) : null;
    const isDodgingAirborne = riddenMount
      ? Boolean(riddenMount.isFlying) || !riddenMount.isGrounded
      : !this.isGrounded;

    if (isDodgingAirborne) {
      store.pushNotice('💨 Bạn đã NHẢY / BAY né hoàn toàn Sóng Gầm Địa Chấn!', 'levelup');
      return;
    }

    const dx = this.position.x - origin.x;
    const dz = this.position.z - origin.z;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    this.seismicKnockX = (dx / len) * 24;
    this.seismicKnockZ = (dz / len) * 24;
    this.seismicSlowTimer = Math.max(this.seismicSlowTimer, stunSec);
    onDamagePlayer(damage, sourceName);
  }

  private updateSprintDust(dt: number, isSprintingOnGround: boolean): void {
    if (isSprintingOnGround) {
      this.dustSpawnAcc += dt;
      if (this.dustSpawnAcc >= 0.085 && this.sprintDusts.length < 24) {
        this.dustSpawnAcc = 0;
        this.dustFootSide *= -1;
        const biome = this.world.getBiomeAt(this.position.x, this.position.z);
        const dustHex =
          biome === 'snow'
            ? 0xeef6ff
            : biome === 'desert'
            ? 0xdfb174
            : biome === 'beach'
            ? 0xe8d2a6
            : biome === 'swamp'
            ? 0x6f7556
            : 0x9c8262;
        const mat = MaterialCache.getOrCreate(
          `player-sprint-dust-${dustHex}`,
          () =>
            new THREE.MeshStandardMaterial({
              color: dustHex,
              roughness: 0.96,
              metalness: 0.0,
              transparent: true,
              opacity: 0.44,
              depthWrite: false,
            })
        );
        const puff = new THREE.Mesh(this.dustGeom, mat);
        puff.castShadow = false;
        puff.receiveShadow = false;
        const sideOff = this.dustFootSide * 0.22;
        puff.position.set(
          this.position.x + Math.cos(this.yaw) * sideOff + Math.sin(this.yaw) * 0.25,
          this.position.y + 0.12,
          this.position.z - Math.sin(this.yaw) * sideOff + Math.cos(this.yaw) * 0.25
        );
        puff.scale.setScalar(0.55 + Math.random() * 0.35);
        this.dustGroup.add(puff);
        this.sprintDusts.push({
          mesh: puff,
          velocity: new THREE.Vector3(
            (Math.random() - 0.5) * 0.9,
            0.75 + Math.random() * 0.55,
            (Math.random() - 0.5) * 0.9
          ),
          life: 0,
          maxLife: 0.48 + Math.random() * 0.16,
        });
      }
    } else {
      this.dustSpawnAcc = 0;
    }

    for (let i = this.sprintDusts.length - 1; i >= 0; i--) {
      const p = this.sprintDusts[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.dustGroup.remove(p.mesh);
        this.sprintDusts.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.velocity.multiplyScalar(0.95);
      // Phồng lên nhanh rồi thu nhỏ biến mất mượt mà (không cần sửa opacity hay tạo Material mới)
      const scaleCurve = Math.sin(t * Math.PI);
      p.mesh.scale.setScalar(Math.max(0.02, 0.45 + scaleCurve * 1.15));
    }
  }

  /**
   * Thực thi va chạm cận chiến đúng thời điểm đỉnh cú vung (~170ms) -> âm thanh chặt gỗ / đập đá /
   * hái bụi quả / trúng thịt khớp tuyệt đối với hoạt ảnh, và im lặng hoàn toàn khi vung trúng không khí.
   */
  private executeSyncedMeleeImpact(toolId: ToolItemKey | null, reach: number): void {
    const store = useGameStore.getState();
    if (store.isDead || store.ridingDinoId || store.mountedBoatId) return;

    const toolDef = toolId ? ITEMS[toolId] : null;
    this.camera.getWorldDirection(this.camLookDir);

    const aimedDino = this.dinos.findTargetDino(
      this.camera.position,
      this.camLookDir,
      Math.max(12, reach + 6)
    );
    const aimedEffRadius = aimedDino
      ? Math.max(aimedDino.colliderRadius, DINO_SPECIES[aimedDino.species].radius) *
        (aimedDino.variant === 'alpha' ? 1.25 : 1)
      : 0;
    const meleeDino =
      aimedDino && aimedDino.position.distanceTo(this.position) <= reach + aimedEffRadius + 1.2
        ? aimedDino
        : null;

    if (meleeDino) {
      const isBareFist = !toolId;
      const totalDamage = isBareFist
        ? 3
        : Math.round((toolDef?.damage ?? 20) * store.stats.meleeMultiplier);
      const baseTorpor = isBareFist ? 15 : 0;

      const didHit = this.dinos.damageDino(
        meleeDino.id,
        totalDamage,
        baseTorpor,
        toolId,
        store.stats.meleeMultiplier
      );
      if (didHit && toolId) {
        store.damageEquippedTool(1);
      }
      const refreshed = this.dinos.getDinoById(meleeDino.id);
      store.setTargetDino(refreshed ? this.dinos.toSnapshot(refreshed, this.position) : null);
      return;
    }

    const bossMeleeDmg = !toolId
      ? Math.round(8 * store.stats.meleeMultiplier)
      : Math.round((toolDef?.damage ?? 22) * store.stats.meleeMultiplier);
    const hitBoss = this.bosses.tryMeleeHit(
      this.position,
      this.camLookDir,
      reach + 2.4,
      bossMeleeDmg
    );
    if (hitBoss) {
      if (toolId) {
        store.damageEquippedTool(1);
      }
      return;
    }

    const hitDungeon = this.dungeons.tryMeleeHit(
      this.position,
      this.camLookDir,
      reach + 2.8,
      bossMeleeDmg,
      this.dinos
    );
    if (hitDungeon) {
      if (toolId && toolId !== 'sovereign_tek_blade') {
        store.damageEquippedTool(1);
      }
      return;
    }

    const targetResource = this.world.findTargetResource(
      this.camera.position,
      this.camLookDir,
      this.position,
      reach
    );
    if (!targetResource) return;

    // Quy tắc chặt cây theo kích cỡ: Cây vừa & Cây lớn BẮT BUỘC cần Rìu Đá hoặc Rìu Kim Loại!
    if (targetResource.kind === 'tree') {
      const tier = targetResource.treeTier ?? 'small';
      const isAxeEquipped = Boolean(toolDef && toolDef.toolType === 'axe');
      if (tier !== 'small' && !isAxeEquipped) {
        soundManager.playWoodKnock({
          x: targetResource.x,
          y: targetResource.y + 1.5,
          z: targetResource.z,
        });
        this.world.nudgeResourceKnock(targetResource);
        store.triggerToolWarnShake();
        const nowMs = performance.now();
        if (nowMs - this.lastTreeAxeWarnAt >= 1350) {
          this.lastTreeAxeWarnAt = nowMs;
          store.pushNotice(
            '🪓 Cây vừa/lớn cần Rìu Đá hoặc Rìu Kim Loại để chặt!',
            'warning'
          );
        }
        return;
      }
    }

    // Tay không đánh Cây nhỏ gây 12 sát thương/nhát; Rìu Đá 28 ST; Rìu Kim Loại 55 ST
    const baseDmg =
      targetResource.kind === 'tree' && !toolId ? 12 : toolDef?.damage ?? 22;
    const totalDamage = Math.round(baseDmg * store.stats.meleeMultiplier);
    const gains = this.world.hitResource(
      targetResource,
      totalDamage,
      toolId,
      store.stats.meleeMultiplier
    );
    if (targetResource.kind === 'tree') {
      soundManager.playChopWood({
        x: targetResource.x,
        y: targetResource.y + 1.5,
        z: targetResource.z,
      });
    } else if (targetResource.kind === 'rock') {
      soundManager.playMineStone({
        x: targetResource.x,
        y: targetResource.y + 0.8,
        z: targetResource.z,
      });
    } else if (targetResource.kind === 'metal_rock') {
      soundManager.playMineMetal({
        x: targetResource.x,
        y: targetResource.y + 0.8,
        z: targetResource.z,
      });
    } else if (targetResource.kind === 'bush') {
      soundManager.playHarvestBush({
        x: targetResource.x,
        y: targetResource.y + 0.6,
        z: targetResource.z,
      });
    } else {
      soundManager.playHitFlesh(false);
    }
    store.addResources(gains, 5);

    if (toolId) {
      store.damageEquippedTool(1);
    }

    if (targetResource.depleted) {
      store.setTargetHint(null);
    } else {
      const edgeDist = Math.max(
        0.1,
        Math.hypot(this.position.x - targetResource.x, this.position.z - targetResource.z) -
          (targetResource.trunkRadius ?? targetResource.radius)
      );
      store.setTargetHint({
        id: targetResource.id,
        name: targetResource.name,
        kind: targetResource.kind,
        hp: targetResource.hp,
        maxHp: targetResource.maxHp,
        ...(targetResource.treeTier ? { treeTier: targetResource.treeTier } : {}),
        ...(targetResource.kind === 'tree'
          ? {
              requiresAxe:
                targetResource.treeTier === 'medium' || targetResource.treeTier === 'large',
            }
          : {}),
        distance: Number(edgeDist.toFixed(1)),
      });
    }
  }

  /** Kiểm tra túi đồ người chơi còn chỗ (slot & trọng lượng) để tự nhặt Phân */
  private canAutoPickupFeces(): boolean {
    const store = useGameStore.getState();
    if (store.isDead) return false;
    const poopWeight = ITEMS.dino_poop.weight;
    if (store.getPlayerWeight() + poopWeight > store.stats.maxWeight) {
      return false;
    }
    const hasPoopStack = store.items.some((it) => it.itemId === 'dino_poop');
    return hasPoopStack || store.items.length < MAX_INVENTORY_SLOTS;
  }

  /** Tìm bãi phân gần nhất (gộp cả phân tự nhiên theo chunk & phân khủng long thải ra) */
  private findNearestAnyFeces(pos: THREE.Vector3, maxDist: number) {
    const nat = this.world.findNearestNaturalFeces(pos, maxDist, this.camera.position, this.camLookDir);
    const dyn = this.dinos.findNearestPoop(pos, maxDist, this.camera.position, this.camLookDir);
    if (!nat) return dyn;
    if (!dyn) return nat;
    return nat.distance <= dyn.distance ? nat : dyn;
  }

  /** Tự động nhặt +1 Phân khi người chơi hoặc thú cưỡi đi qua trong bán kính 1.8 đơn vị */
  private tryAutoPickupNearbyFeces(pos: THREE.Vector3): boolean {
    if (!this.canAutoPickupFeces()) return false;
    const nat = this.world.findNearestNaturalFeces(pos, 1.8);
    const dyn = this.dinos.findNearestPoop(pos, 1.8);
    const target =
      nat && dyn ? (nat.distance <= dyn.distance ? nat : dyn) : nat ?? dyn;
    if (!target) return false;
    return this.collectFecesById(target.id);
  }

  /** Nhặt phân theo ID (hỗ trợ cả bãi phân tự nhiên `feces_*` lẫn phân khủng long `poop-*`) */
  public collectFecesById(fecesId: string): boolean {
    if (fecesId.startsWith('feces_')) {
      const res = this.world.collectNaturalFeces(fecesId, true);
      if (!res.ok) return false;
      soundManager.playPickBush({ x: res.x, y: res.y, z: res.z });
      useGameStore.getState().addResources({ dino_poop: 1 }, 4);
      return true;
    }
    return this.dinos.collectPoop(fecesId);
  }

  public dispose(): void {
    this.clearMountedTools();
    this.dustGeom.dispose();
    for (const p of this.sprintDusts) {
      this.dustGroup.remove(p.mesh);
    }
    this.sprintDusts = [];
    if (this.shoulderPetMesh) {
      this.shoulderPetMount.remove(this.shoulderPetMesh);
      disposeObjectGroup(this.shoulderPetMesh);
      this.shoulderPetMesh = null;
    }
    this.camera.remove(this.fpsRig);
    disposeObjectGroup(this.avatar);
    disposeObjectGroup(this.fpsRig);
  }
}

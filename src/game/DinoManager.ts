import * as THREE from 'three';
import { DINO_SPECIES } from '../data/dinos';
import { computeItemsWeight, getAcceptedSaddleIds, ITEMS } from '../data/items';
import {
  getItemSpoilTime,
  MAX_TAMED_DINOS,
  nextItemUid,
  tickInventoryListSpoil,
  useGameStore,
} from '../store/gameStore';

export { MAX_TAMED_DINOS };
import {
  BiomeId,
  CryopodDinoData,
  DinoAIState,
  DinoSnapshot,
  DinoSpecies,
  DinoVariant,
  FollowDistanceMode,
  GraphicsQuality,
  InventoryItem,
  ItemId,
  PoopHint,
  ResourceItemKey,
  SaddleItemKey,
  TamedBehavior,
  TamedDinoMarker,
  TamedDinoSummary,
  ToolItemKey,
  WildSovereignMarker,
} from '../types/game';
import { getBiomeAt, getTerrainSlopeAngles, pickSpeciesForBiome } from './BiomeSystem';
import { BuildingManager } from './BuildingManager';
import { buildDinoMesh, buildGlbDinoModel, computeSafeWadeDepth, DinoMeshRig } from './DinoMeshFactory';
import { FoliageInteractor } from './FoliageSystem';
import { ClonedGLBModel, glbModelCache } from './GLBModelCache';
import { NetDinoHitPayload, NetDinoState } from '../network/MultiplayerManager';
import { FecesFlyAnchor } from './ParticleSystem';
import { ProjectileManager } from './ProjectileManager';
import { SerializedTamedDino, SerializedWildTamingDino } from './SaveManager';
import { soundManager } from './SoundManager';
import { getZzzSpriteMaterial, MaterialCache } from './MaterialCache';
import {
  createBolaWrapMesh,
  createDinoPoopMesh,
  disposeObjectGroup,
} from './ToolMeshFactory';
import { TrapManager } from './TrapManager';
import { World } from './World';

export interface DinoEntity {
  id: string;
  species: DinoSpecies;
  variant: DinoVariant;
  name: string;
  displayName: string;
  level: number;
  baseTamedLevel: number;
  xp: number;
  hp: number;
  maxHp: number;
  torpor: number;
  maxTorpor: number;
  stamina: number;
  maxStamina: number;
  maxWeight: number;
  tamingProgress: number;
  tamingMultiplier: number; // 1 mặc định, 10 khi đã dùng Thuốc Thuần Hóa x10
  tamed: boolean;
  isUnclaimed: boolean;
  ownerId: string | null;
  ownerName: string | null;
  releasePeaceTimer: number;
  hasSaddle: boolean;
  equippedSaddle: SaddleItemKey | null;
  boardedBoatId: string | null;
  inventory: InventoryItem[];
  aiState: DinoAIState;
  tamedPreference: TamedBehavior;
  followDistance: FollowDistanceMode;
  isFollowingActive: boolean;
  combatTargetId: string | null;
  // Hệ sinh thái hoang dã tự cắn nhau (Wild-vs-Wild) & ăn xác 3 giây
  aggroTargetType: 'none' | 'player' | 'dino' | 'tamed_ally';
  wildTargetId: string | null;
  wildFleeFromId: string | null;
  corpseEatTimer: number;
  wildScanTimer: number;

  // Chế độ Gia súc Tự tìm hoa quả (tách cờ boolean riêng, chỉ bật trên loài canAutoForage)
  isAutoForaging: boolean;
  forageAnchor: { x: number; z: number } | null;
  forageTargetBushId: string | null;
  forageGrazeTimer: number;
  forageSearchCooldown: number;
  forageBagFull: boolean;

  // Quản lý đàn thú: Định vị tia sáng (15s) & Gọi về cạnh mình (cooldown 15s)
  recallCooldown: number;
  pingTimer: number;
  pingBeam?: THREE.Group;

  // Tự phục hồi HP ngoài giao tranh cho thú đã thuần (sau 8s rời giao tranh: 1.5%/s cơ bản, 3%/s khi ăn thức ăn trong túi)
  lastCombatTime: number;
  foodRegenBoostRemaining: number;
  healPopupTimer: number;
  healPopupAccum: number;
  isRegeneratingHp: boolean;
  regenBoosted: boolean;

  // Trạng thái chuyên biệt Phase 3.5, 3.6 & 60+ Loài
  isFlying: boolean;
  isCurled: boolean;
  isBolaTrapped: boolean;
  bolaTimer: number;
  bolaImmuneTimer: number;
  bearTrapTimer: number;
  isTrapped: boolean;
  trapParalyzeTimer: number;
  trapImmuneTimer: number;
  trapLockX: number;
  trapLockY: number;
  trapLockZ: number;
  lastTorporHitTimer: number;
  koShieldUntil: number; // Chặn sát thương dư trong 0.8s ngay sau khi gục ngất để bảo vệ hiệu quả thuần hóa
  unreachableAirTimer: number; // Đếm thời gian mục tiêu bay lên cao ngoài tầm với của quái dưới đất (tối đa 5s -> bỏ đuổi)
  waterBuffTimer: number;
  rallyBuffTimer: number;
  skillCooldown: number;
  rage: number;
  seismicCooldown: number;
  seismicTelegraphTimer: number;
  isEnraged: boolean;
  enrageSummoned: boolean;
  poisonTorporRemaining: number;
  poisonTimer: number;
  poisonRate: number;
  poisonParticleAcc: number;
  alphaAuraAcc: number;
  poopTimer: number;
  regenTimer: number;
  warningTimer: number;
  passiveFeedCooldown: number;
  carriedDinoId: string | null;
  carriedByDinoId: string | null;
  bolaWrapMesh: THREE.Group;

  position: THREE.Vector3;
  velocityY: number;
  knockbackVelX: number;
  knockbackVelZ: number;
  yaw: number;
  isGrounded: boolean;
  redFlashActive: boolean;
  cameraFadeActive: boolean;

  wanderDirX: number;
  wanderDirZ: number;
  wanderTimer: number;
  targetAltitude: number;
  fleeTimer: number;
  attackCooldown: number;
  attackAnimTimer: number;
  roarAnimTimer: number;
  hitTimer: number;
  walkPhase: number;
  wingPhase: number;
  prevYaw: number;
  bankAngle: number;
  zzzAcc: number;
  footstepAcc: number;
  wadeSplashAcc: number;
  trampleCooldown: number;
  stuckTimer: number;
  stuckRefX: number;
  stuckRefZ: number;

  corpseTimer: number;
  corpseHarvestLeft: number;

  group: THREE.Group;
  bodyPivot: THREE.Group;
  legs: THREE.Group[];
  wings?: [THREE.Group, THREE.Group];
  outerWings?: [THREE.Group, THREE.Group];
  tailPivot?: THREE.Group;
  tailSegments?: THREE.Group[];
  headPivot?: THREE.Group;
  neckPivot?: THREE.Group;
  jawPivot?: THREE.Group;
  extraJawPivots?: THREE.Group[];
  foreArms?: [THREE.Group, THREE.Group];
  saddleMesh?: THREE.Group;
  blobShadow: THREE.Mesh;
  animSeed: number;
  riderSeatLocal: THREE.Vector3;
  bodyBaseY: number;
  bodyBaseScale: number;
  scale: number;
  actualHeight: number;
  dinoHeight: number;
  maxSafeWadeDepth: number;
  colliderRadius: number;
  visualRadius: number;

  // Hệ thống Model 3D .glb & hoạt ảnh xương (AnimationMixer)
  isGlb: boolean;
  mixer?: THREE.AnimationMixer;
  glbActions?: DinoGlbActions;
  activeAction?: THREE.AnimationAction;
}

interface DinoGlbActions {
  idle?: THREE.AnimationAction;
  walk?: THREE.AnimationAction;
  run?: THREE.AnimationAction;
  attack?: THREE.AnimationAction;
  death?: THREE.AnimationAction;
}

interface DinoParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity?: number;
}

interface DamagePopup {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ZzzParticle {
  sprite: THREE.Sprite;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface PoopEntity {
  id: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
  life: number; // tự biến mất sau 180 giây (3 phút)
  phase: number;
}

const CORPSE_DURATION = 22;
const POOP_LIFETIME = 180;
const MAX_POOPS = 60;
const TARGET_WILD_MIN = 22;
const TARGET_WILD_MAX = 28;
const ACTIVE_SPAWN_RADIUS = 180;
const DESPAWN_RADIUS = 260;

const GIANT_FOOTSTEP_SPECIES = new Set<DinoSpecies>([
  'apex_sovereign',
  'rex',
  'spinosaurus',
  'giganotosaurus',
  'evolution_giga',
  'titanosaur',
  'brontosaurus',
  'dreadnoughtus',
  'mammoth',
  'carcharodontosaurus',
  'deinotherium',
  'acrocanthosaurus',
  'therizinosaurus',
  'cerberax',
  'trike',
  'stegosaurus',
]);

export class DinoManager {
  public readonly group = new THREE.Group();

  private dinos: DinoEntity[] = [];
  private poops: PoopEntity[] = [];
  public onClientDinoHit?: (hit: NetDinoHitPayload) => void;
  public onClientBolaHit?: (dinoId: string) => void;
  public onDinoBearTrapped?: (
    dinoId: string,
    trapId: string,
    duration: number,
    x: number,
    y: number,
    z: number
  ) => void;
  public onDinoBalmApplied?: (dinoId: string, multiplier: number) => void;
  public onDinoTameProgress?: (
    dinoId: string,
    tamingProgress: number,
    passiveFeedCooldown: number,
    tamingMultiplier: number
  ) => void;
  public onDinoTamed?: (dino: SerializedTamedDino) => void;
  public onDinoStateChanged?: (dino: SerializedTamedDino) => void;
  public onDinoUnclaimed?: (dino: SerializedTamedDino, releaseToWild: boolean) => void;
  public onDinoClaimed?: (
    dino: SerializedTamedDino,
    newOwnerId: string,
    newOwnerName: string
  ) => void;
  public onDinoLeaveBoat?: (dinoId: string) => void;
  public onMountAttack?: (dinoId: string, yaw: number) => void;
  public onMountCleaveAttack?: (
    pos: THREE.Vector3,
    yaw: number,
    radius: number,
    damage: number
  ) => void;
  public onGiantFootstep?: (
    x: number,
    y: number,
    z: number,
    scale: number,
    biome: BiomeId
  ) => void;
  public onDinoWaterWade?: (x: number, z: number, scale: number) => void;
  public onColossusFootstepTremor?: (
    x: number,
    y: number,
    z: number,
    species: 'giganotosaurus' | 'titanosaur' | 'evolution_giga'
  ) => void;
  public onTrampleDebris?: (
    x: number,
    y: number,
    z: number,
    kind: 'tree' | 'rock' | 'metal_rock',
    biome: BiomeId
  ) => void;
  public onSeismicShockwave?: (
    origin: THREE.Vector3,
    radius: number,
    damage: number,
    stunSec: number,
    shakeIntensity: number,
    sourceName: string
  ) => void;
  public onSovereignDefeated?: (sourceLabel: string) => void;

  private dungeonArenaBounds: {
    centerX: number;
    centerZ: number;
    floorY: number;
    radius: number;
    alliedIds: Set<string>;
  } | null = null;

  // Vòng cảnh báo & sóng xung kích dùng chung (Object Pool — 0 cấp phát, 0 PointLight!)
  private seismicWarnRing: THREE.Mesh;
  private seismicWaveRing: THREE.Mesh;
  private seismicWaveAge = 99;
  private seismicWaveMaxRadius = 35;
  private readonly seismicWaveOrigin = new THREE.Vector3();

  private localOwnerId = 'local-player';
  private localOwnerName = 'Người sống sót';

  private networkClientMode = false;
  private remoteTargets = new Map<string, { pos: THREE.Vector3; yaw: number }>();

  private particles: DinoParticle[] = [];
  private zzzParticles: ZzzParticle[] = [];
  private damagePopups: DamagePopup[] = [];
  private particleGeom = new THREE.BoxGeometry(0.15, 0.15, 0.15);
  private world: World;
  private quality: GraphicsQuality;
  private idSeq = 0;
  private poopSeq = 0;
  private spawnerTimer = 0;
  private disposed = false;

  // Mục tiêu hỗ trợ cho thú ở chế độ 'tamed_follow' (đánh phụ khi chủ tấn công hoặc bị đánh) & 'tamed_attack' (chủ động)
  private playerTargetDinoId: string | null = null;
  private lastAttackedDinoId: string | null = null;
  private lastAttackedDinoTimer = 0;
  private lastAttackerDinoId: string | null = null;
  private lastAttackedPlayerTime = -Infinity;
  private static readonly PLAYER_ATTACKER_MEMORY_SEC = 12;
  private currentElapsed = 0;
  private readonly lastPlayerPos = new THREE.Vector3();
  private readonly followSlotMap = new Map<string, number>();

  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpSeat = new THREE.Vector3();
  private readonly _tempVec1 = new THREE.Vector3();
  private readonly _tempVec2 = new THREE.Vector3();
  private readonly _tempVec3 = new THREE.Vector3();
  private readonly _upAxis = new THREE.Vector3(0, 1, 0);
  private readonly raycaster = new THREE.Raycaster();

  private tagDinoMeshes(
    root: THREE.Object3D,
    dinoId: string,
    blobShadow?: THREE.Object3D
  ): void {
    root.userData.dinoId = dinoId;
    root.traverse((obj) => {
      if (blobShadow && obj === blobShadow) {
        obj.userData.ignoreDinoRaycast = true;
        delete obj.userData.dinoId;
        return;
      }
      obj.userData.dinoId = dinoId;
    });
  }

  constructor(world: World, quality: GraphicsQuality) {
    this.world = world;
    this.quality = quality;

    // Khởi tạo sẵn Object Pool cho vòng cảnh báo & sóng xung kích Gầm Địa Chấn (0 PointLight, 0 cấp phát runtime!)
    const warnGeom = new THREE.RingGeometry(33.2, 35.0, 48);
    warnGeom.rotateX(-Math.PI / 2);
    const warnMat = new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.seismicWarnRing = new THREE.Mesh(warnGeom, warnMat);
    this.seismicWarnRing.visible = false;
    this.group.add(this.seismicWarnRing);

    const waveGeom = new THREE.RingGeometry(0.72, 1.0, 48);
    waveGeom.rotateX(-Math.PI / 2);
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0xff8c1a,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.seismicWaveRing = new THREE.Mesh(waveGeom, waveMat);
    this.seismicWaveRing.visible = false;
    this.group.add(this.seismicWaveRing);

    this.spawnInitialBeachPopulation();

    // Tải manifest `/models/manifest.json` 1 lần và tự nâng cấp các sinh vật đã có file `.glb`
    void glbModelCache.ensureManifest().then(() => {
      if (this.disposed) return;
      for (const dino of this.dinos) {
        this.requestGlbUpgradeForDino(dino);
      }
    });
  }

  public setDungeonArenaBounds(
    bounds: {
      centerX: number;
      centerZ: number;
      floorY: number;
      radius: number;
      alliedIds: string[];
    } | null
  ): void {
    this.dungeonArenaBounds = bounds
      ? {
          centerX: bounds.centerX,
          centerZ: bounds.centerZ,
          floorY: bounds.floorY,
          radius: bounds.radius,
          alliedIds: new Set(bounds.alliedIds),
        }
      : null;
  }

  public getAlliedDinosNear(
    pos: THREE.Vector3,
    radius: number,
    maxCount = 10
  ): DinoEntity[] {
    const candidates: Array<{ dino: DinoEntity; dist: number }> = [];
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (
        !d.tamed ||
        d.isUnclaimed ||
        d.aiState === 'dead' ||
        d.aiState === 'shoulder' ||
        d.aiState === 'carried' ||
        d.aiState === 'ridden' ||
        !this.isOwnedByPlayer(d)
      ) {
        continue;
      }
      const cfg = DINO_SPECIES[d.species];
      if (cfg.habitat === 'aquatic') continue;
      const dist = Math.hypot(d.position.x - pos.x, d.position.z - pos.z);
      if (dist <= radius) {
        candidates.push({ dino: d, dist });
      }
    }
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates.slice(0, maxCount).map((c) => c.dino);
  }

  public grantXpToAlliedDinos(dinoIds: string[], amount: number): void {
    if (amount <= 0) return;
    const set = new Set(dinoIds);
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (set.has(d.id) && d.tamed && d.aiState !== 'dead') {
        this.grantDinoXp(d, amount);
      }
    }
  }

  public getWildSovereignMarkers(): WildSovereignMarker[] {
    const out: WildSovereignMarker[] = [];
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (
        (d.species === 'apex_sovereign' || d.species === 'evolution_giga') &&
        !d.tamed &&
        d.aiState !== 'dead' &&
        d.hp > 0
      ) {
        out.push({
          id: d.id,
          species: d.species,
          name: d.displayName,
          x: d.position.x,
          z: d.position.z,
          hp: Math.ceil(d.hp),
          maxHp: d.maxHp,
        });
      }
    }
    return out;
  }

  /** Trần sát thương cận chiến cứng theo cấu hình loài (Evolution Giga tối đa 500 ST mỗi cú cắn ở mọi cấp độ & buff) */
  private applyBiteDamageCap(species: DinoSpecies, rawDmg: number): number {
    const cap = DINO_SPECIES[species]?.maxBiteDamage;
    return cap !== undefined ? Math.min(cap, rawDmg) : rawDmg;
  }

  /** Tầm với chiều cao tối đa của quái dưới đất: attacker.y + Math.max(1.8, dinoHeight * 0.95) */
  private getGroundMeleeMaxReachY(attacker: DinoEntity): number {
    const h = attacker.dinoHeight || attacker.actualHeight;
    return attacker.position.y + Math.max(1.8, h * 0.95);
  }

  /** Kiểm tra tầm đánh cận chiến 3D đầy đủ cả khoảng cách ngang XZ lẫn chiều cao Y */
  private isTargetInMeleeReach(
    attacker: DinoEntity,
    targetPos: THREE.Vector3,
    attackRange: number
  ): boolean {
    const dx = targetPos.x - attacker.position.x;
    const dz = targetPos.z - attacker.position.z;
    const distXZ = Math.hypot(dx, dz);
    if (distXZ > attackRange) return false;
    const aCfg = DINO_SPECIES[attacker.species];
    if (!aCfg.canFly) {
      const maxReachY = this.getGroundMeleeMaxReachY(attacker);
      if (targetPos.y > maxReachY) return false;
    }
    return true;
  }

  /** Đồng bộ vị trí Y & trạng thái bay/hạ cánh của thú đang bị đồng đội Co-op cưỡi trên máy Host */
  public syncRemoteRiddenDinoPose(
    dinoId: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    isFlying?: boolean
  ): void {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.aiState === 'ridden' || dino.aiState === 'dead') return;
    dino.position.set(x, y, z);
    dino.yaw = yaw;
    if (isFlying !== undefined) {
      dino.isFlying = isFlying;
    }
    dino.group.position.copy(dino.position);
    dino.group.rotation.y = dino.yaw;
  }

  private setApexSovereignEnrageVisuals(dino: DinoEntity): void {
    dino.bodyPivot.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.userData?.isMagmaVein) {
        const mat = obj.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.color.setHex(0xff2a1f);
          mat.emissive.setHex(0xff1100);
          mat.emissiveIntensity = 2.05;
        } else if (mat instanceof THREE.MeshBasicMaterial) {
          mat.color.setHex(0xff1a1a);
          mat.opacity = 0.22;
        }
      }
    });
  }

  private triggerSeismicRoarBlast(
    sovereign: DinoEntity,
    playerPos: THREE.Vector3,
    playerDead: boolean,
    elapsed: number
  ): void {
    const radius = 35;
    this.seismicWaveOrigin.copy(sovereign.position);
    this.seismicWaveMaxRadius = radius;
    this.seismicWaveAge = 0;
    this.seismicWaveRing.visible = true;
    this.seismicWaveRing.position.set(
      sovereign.position.x,
      sovereign.position.y + 0.35,
      sovereign.position.z
    );
    this.seismicWaveRing.scale.setScalar(1.2);

    soundManager.playSeismicShockwave(sovereign.position);
    this.spawnHitParticles(sovereign.position, 0xff4500);

    // Gửi sự kiện Sóng Địa Chấn sang PlayerController (rung camera, né được khi đang nhảy / bay!)
    if (!playerDead) {
      this.onSeismicShockwave?.(
        sovereign.position,
        radius,
        420,
        2.0,
        1.15,
        `${sovereign.displayName} (Gầm Địa Chấn)`
      );
      if (sovereign.position.distanceTo(playerPos) <= radius) {
        this.recordPlayerAttacker(sovereign, elapsed);
      }
    }

    // Sát thương diện rộng 420 lên thú thuần đứng dưới đất trong bán kính 35m (thú đang bay né hoàn toàn!)
    for (let i = 0; i < this.dinos.length; i++) {
      const other = this.dinos[i];
      if (
        other.id === sovereign.id ||
        !other.tamed ||
        other.aiState === 'dead' ||
        other.aiState === 'shoulder' ||
        other.isFlying
      ) {
        continue;
      }
      const dist = Math.hypot(
        other.position.x - sovereign.position.x,
        other.position.z - sovereign.position.z
      );
      if (dist > radius) continue;
      const dmg = other.hasSaddle
        ? this.applySaddleArmorMitigation(other, 420).finalDamage
        : 420;
      other.hp = Math.max(0, other.hp - dmg);
      other.hitTimer = 0.35;
      other.lastCombatTime = elapsed;
      other.isRegeneratingHp = false;
      this.applyKnockback(other, sovereign.position, 22);
      this.spawnDamagePopup(other.position, other.actualHeight, dmg, true);
      if (other.hp <= 0) {
        other.aiState = 'dead';
        other.corpseTimer = CORPSE_DURATION;
        useGameStore
          .getState()
          .pushNotice(`${other.displayName} đã gục ngã trước Gầm Địa Chấn!`, 'warning');
      }
    }
  }

  private spawnInitialBeachPopulation(): void {
    const spawn = this.world.getSafeSpawnPoint();

    // Xuất phát an toàn ở Bãi biển Nam (0, 250): chỉ sinh các loài thân thiện của Biome 'beach'
    const starterSpecs: Array<{
      species: DinoSpecies;
      dx: number;
      dz: number;
      level: number;
      altOffset?: number;
    }> = [
      { species: 'dodo', dx: -10, dz: -14, level: 3 },
      { species: 'cat', dx: -6, dz: -8, level: 4 },
      { species: 'moschops', dx: 16, dz: -12, level: 4 },
      { species: 'phiomia', dx: -16, dz: -20, level: 5 },
      { species: 'parasaur', dx: 14, dz: -18, level: 5 },
      { species: 'pteranodon', dx: 10, dz: -28, level: 6, altOffset: 10 },
      { species: 'trike', dx: -22, dz: -32, level: 7 },
      { species: 'parrot', dx: 8, dz: -11, level: 4, altOffset: 5 },
      { species: 'qilin', dx: -32, dz: -52, level: 12, altOffset: 22 },
    ];

    for (const s of starterSpecs) {
      const x = spawn.x + s.dx;
      const z = spawn.z + s.dz;
      const y = this.world.getTerrainHeight(x, z);
      if (y > 0.5) {
        this.spawnDinoAt(s.species, x, y + (s.altOffset ?? 0), z, s.level, 'normal');
      }
    }

    // Bổ sung đủ mật độ ban đầu (22–28 con hoang dã) trong bán kính 40–180 quanh người chơi theo đúng Biome & Rarity
    for (let i = 0; i < 19; i++) {
      this.spawnOneAroundPlayer(spawn, 40, ACTIVE_SPAWN_RADIUS);
    }
  }

  private rollVariant(species: DinoSpecies): DinoVariant {
    const cfg = DINO_SPECIES[species];
    // Tuyệt đối loại trừ Giganotosaurus, Evolution Giga, Titanosaur và mọi loài canBeAlpha === false khỏi đột biến Alpha
    if (
      species === 'giganotosaurus' ||
      species === 'evolution_giga' ||
      species === 'titanosaur' ||
      cfg.canBeAlpha === false
    ) {
      if (cfg.supportsTek && Math.random() < 0.08) return 'tek';
      return 'normal';
    }

    const r = Math.random();
    // 6.5% (trong khoảng 5%–8%) tỉ lệ đột biến Alpha cho quái săn mồi & trung lập hợp lệ
    const alphaEligible =
      !cfg.isShoulderPet &&
      (cfg.canBeAlpha === true ||
        cfg.supportsAlpha === true ||
        cfg.behavior === 'aggressive' ||
        cfg.behavior === 'territorial' ||
        cfg.behavior === 'neutral');
    if (alphaEligible && r < 0.065) return 'alpha';
    if (cfg.supportsTek && r < 0.145) return 'tek';
    return 'normal';
  }

  /**
   * Dynamic Biome Spawner: chọn điểm hợp lệ trong vòng [minDist..maxDist] quanh người chơi,
   * lấy đúng quần xã getBiomeAt(x, z) và sinh đúng loài thuộc quần xã đó.
   */
  private spawnOneAroundPlayer(
    playerPos: THREE.Vector3,
    minDist = 40,
    maxDist = ACTIVE_SPAWN_RADIUS
  ): boolean {
    const safeSpawn = this.world.getSafeSpawnPoint();

    // Cơ hội cực hiếm (~0.8%) sinh Sinh Vật Tối Thượng (Titan Chúa Tể 150.000 HP) ngoài xa > 650m ở Tuyết / Sa mạc-Núi lửa (tối đa 1 con)
    const distOrigin = Math.hypot(playerPos.x, playerPos.z);
    if (distOrigin > 650 && Math.random() < 0.008) {
      const hasSovereign = this.dinos.some(
        (d) => d.species === 'apex_sovereign' && d.aiState !== 'dead'
      );
      if (!hasSovereign) {
        for (let t = 0; t < 8; t++) {
          const ang = Math.random() * Math.PI * 2;
          const dSpawn = 75 + Math.random() * 55;
          const sx = playerPos.x + Math.cos(ang) * dSpawn;
          const sz = playerPos.z + Math.sin(ang) * dSpawn;
          if (Math.hypot(sx, sz) <= 650) continue;
          const sBiome = getBiomeAt(sx, sz);
          if (sBiome !== 'desert' && sBiome !== 'snow') continue;
          const sy = this.world.getTerrainHeight(sx, sz);
          if (sy < 1.8) continue;
          const sov = this.spawnDinoAt('apex_sovereign', sx, sy, sz, 150, 'normal');
          soundManager.playSeismicRoar(sov.position);
          useGameStore
            .getState()
            .triggerSovereignAlert(
              '⚠️ Địa chấn rung chuyển! Sinh Vật Tối Thượng (150.000 HP) đã xuất hiện ở vùng đất này!',
              8500
            );
          return true;
        }
      }
    }

    // Cơ hội SIÊU HIẾM (~0.4%) sinh Evolution Giga (2x Giga, 230.000+ HP, có thể thuần hóa) ngoài xa > 600m (tối đa 1 con hoang dã)
    if (distOrigin > 600 && Math.random() < 0.004) {
      const hasWildEvoGiga = this.dinos.some(
        (d) => d.species === 'evolution_giga' && !d.tamed && d.aiState !== 'dead'
      );
      if (!hasWildEvoGiga) {
        for (let t = 0; t < 8; t++) {
          const ang = Math.random() * Math.PI * 2;
          const dSpawn = 85 + Math.random() * 60;
          const sx = playerPos.x + Math.cos(ang) * dSpawn;
          const sz = playerPos.z + Math.sin(ang) * dSpawn;
          if (Math.hypot(sx, sz) <= 600) continue;
          const sBiome = getBiomeAt(sx, sz);
          if (sBiome !== 'desert' && sBiome !== 'snow' && sBiome !== 'jungle') continue;
          const sy = this.world.getTerrainHeight(sx, sz);
          if (sy < 1.8) continue;
          const evoLv = Math.max(1, Math.min(100, 1 + Math.floor(Math.random() * 100)));
          const evo = this.spawnDinoAt('evolution_giga', sx, sy, sz, evoLv, 'normal');
          soundManager.playSeismicRoar(evo.position);
          useGameStore
            .getState()
            .triggerSovereignAlert(
              `🧬 Cảnh báo Siêu Hiếm! Evolution Giga (Cấp ${evoLv} • ${evo.maxHp.toLocaleString('vi-VN')} HP) đã xuất hiện ở vùng đất này!`,
              9500
            );
          return true;
        }
      }
    }

    // Cơ hội hiếm (~2%) sinh Wyvern Bão Táp (30.000 HP) trên quần đảo Núi lửa / Tuyết / Rừng sâu ngoài xa > 450m!
    if (distOrigin > 450 && Math.random() < 0.02) {
      const stormCount = this.dinos.filter(
        (d) => d.species === 'storm_wyvern' && !d.tamed && d.aiState !== 'dead'
      ).length;
      if (stormCount < 2) {
        for (let t = 0; t < 8; t++) {
          const ang = Math.random() * Math.PI * 2;
          const dSpawn = 70 + Math.random() * 65;
          const sx = playerPos.x + Math.cos(ang) * dSpawn;
          const sz = playerPos.z + Math.sin(ang) * dSpawn;
          if (Math.hypot(sx, sz) <= 450) continue;
          const sBiome = getBiomeAt(sx, sz);
          if (sBiome !== 'desert' && sBiome !== 'snow' && sBiome !== 'jungle') continue;
          const sy = this.world.getTerrainHeight(sx, sz);
          if (sy < 1.2) continue;
          const flyAlt = sy + 12 + Math.random() * 16;
          const lv = Math.max(25, Math.min(100, 35 + Math.floor(Math.random() * 66)));
          const wyv = this.spawnDinoAt('storm_wyvern', sx, flyAlt, sz, lv, 'normal');
          wyv.isFlying = true;
          wyv.targetAltitude = flyAlt;
          return true;
        }
      }
    }

    // Giới hạn nghiêm ngặt tối đa 12 lần thử/khung hình để không bao giờ treo CPU giữa đại dương
    const MAX_ATTEMPTS = 12;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = minDist + Math.random() * (maxDist - minDist);
      const cx = playerPos.x + Math.cos(angle) * dist;
      const cz = playerPos.z + Math.sin(angle) * dist;

      const biome = getBiomeAt(cx, cz);
      const cy = this.world.getTerrainHeight(cx, cz);
      const species = pickSpeciesForBiome(biome);
      const cfg = DINO_SPECIES[species];

      // Không bao giờ sinh quái hung dữ (hoặc Titanosaur 30m) sát điểm hồi sinh ban đầu ở Bãi biển Nam
      const distSafe = Math.hypot(cx - safeSpawn.x, cz - safeSpawn.z);
      if (
        (cfg.behavior === 'aggressive' || cfg.behavior === 'territorial') &&
        distSafe < 42
      ) {
        continue;
      }
      if (species === 'titanosaur' && distSafe < 62) {
        continue;
      }

      if (cfg.habitat === 'aquatic') {
        if (cy > -1.0) continue;
      } else if (cfg.habitat === 'semi_aquatic') {
        if (cy < -0.2 || cy > 5.0) continue;
      } else if (cfg.habitat === 'air') {
        if (biome === 'ocean') continue;
      } else {
        if (cy < 0.7) continue;
      }

      const tooClose = this.dinos.some(
        (d) => Math.hypot(d.position.x - cx, d.position.z - cz) < 9.5
      );
      if (tooClose) continue;

      const y =
        cfg.habitat === 'aquatic'
          ? this.world.waterLevel - 1.2
          : cfg.habitat === 'air'
          ? Math.max(cy + 7 + Math.random() * 10, 10)
          : cy;

      // Phân vùng dải cấp độ sinh vật hoang dã:
      // - Đảo khởi đầu Bãi biển: Lv 1–25 dễ thở cho người mới
      // - Rừng rậm/Đầm lầy đảo khởi đầu: Lv 5–55; Sa mạc/Tuyết đảo khởi đầu: Lv 15–75
      // - Các quần đảo xa / vùng sâu (r >= 430): mở rộng đầy đủ Lv 1–100!
      const distFromOrigin = Math.hypot(cx, cz);
      let minLv = 1;
      let maxLv = 25;
      if (distFromOrigin < 430) {
        if (biome === 'beach') {
          minLv = 1;
          maxLv = 25;
        } else if (biome === 'jungle' || biome === 'swamp') {
          minLv = 5;
          maxLv = 55;
        } else {
          minLv = 15;
          maxLv = 75;
        }
      } else {
        const farFactor = Math.min(1, (distFromOrigin - 430) / 550);
        if (biome === 'desert' || biome === 'snow') {
          minLv = Math.round(25 + farFactor * 25);
          maxLv = 100;
        } else if (biome === 'jungle' || biome === 'swamp' || biome === 'ocean') {
          minLv = Math.round(10 + farFactor * 20);
          maxLv = Math.round(75 + farFactor * 25);
        } else {
          minLv = 1;
          maxLv = Math.round(45 + farFactor * 55);
        }
      }
      const baseLevel = Math.max(
        1,
        Math.min(100, minLv + Math.floor(Math.random() * (maxLv - minLv + 1)))
      );
      const variant = this.rollVariant(species);
      this.spawnDinoAt(species, cx, y, cz, baseLevel, variant);
      return true;
    }

    return false;
  }

  private runDynamicBiomeSpawner(playerPos: THREE.Vector3): void {
    if (this.dungeonArenaBounds) return;
    // 1. Giải phóng (despawn) sinh vật hoang dã ở xa > 260 đơn vị (Titan Chúa Tể giữ tới 460m)
    // KHÔNG BAO GIỜ despawn thú đã thuần, đang bất tỉnh, đang bị trói, đang cắp, hay đang thuần thụ động!
    for (let i = this.dinos.length - 1; i >= 0; i--) {
      const d = this.dinos[i];
      if (
        d.tamed ||
        d.isUnclaimed ||
        d.aiState === 'unconscious' ||
        d.aiState === 'ridden' ||
        d.aiState === 'shoulder' ||
        d.aiState === 'carried' ||
        d.isBolaTrapped ||
        d.isTrapped ||
        d.tamingProgress > 0 ||
        d.tamingMultiplier > 1
      ) {
        continue;
      }

      const dist = Math.hypot(d.position.x - playerPos.x, d.position.z - playerPos.z);
      const despawnLimit =
        d.species === 'apex_sovereign' || d.species === 'evolution_giga' ? 460 : DESPAWN_RADIUS;
      if (dist > despawnLimit) {
        this.removeDinoOnly(d);
      }
    }

    // 2. Đếm số sinh vật hoang dã còn sống trong bán kính 150 đơn vị quanh người chơi
    let wildNear = 0;
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (d.tamed || d.isUnclaimed || d.aiState === 'dead') continue;
      const dist = Math.hypot(d.position.x - playerPos.x, d.position.z - playerPos.z);
      if (dist <= ACTIVE_SPAWN_RADIUS + 18) {
        wildNear += 1;
      }
    }

    // Luôn duy trì 22–28 sinh vật hoang dã quanh người chơi (tối đa 1 con/nhịp để không giật khung hình)
    if (wildNear < TARGET_WILD_MIN || (wildNear < TARGET_WILD_MAX && Math.random() < 0.35)) {
      this.spawnOneAroundPlayer(playerPos, 40, ACTIVE_SPAWN_RADIUS);
    }
  }

  /** Thu thập nguồn sáng của quái Alpha / thú phát sáng gần người chơi để cấp vào Fixed 4-PointLight Pool */
  public collectActiveLightSources(
    playerPos: THREE.Vector3,
    out: Array<{ x: number; y: number; z: number; color: number; intensity: number; distance: number; priority: number }>
  ): void {
    const maxDistSq = 38 * 38;
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (d.hp <= 0 || d.aiState === 'dead' || d.aiState === 'shoulder') continue;
      const isAlpha = d.variant === 'alpha';
      const isLure = !isAlpha && d.species === 'bulbdog';
      if (!isAlpha && !isLure) continue;
      const dx = d.position.x - playerPos.x;
      const dz = d.position.z - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > maxDistSq) continue;
      out.push({
        x: d.position.x,
        y: d.position.y + Math.max(1.2, d.actualHeight * 0.65),
        z: d.position.z,
        color: isAlpha ? 0xff2622 : 0x38bdf8,
        intensity: isAlpha ? 3.0 : 2.1,
        distance: isAlpha ? Math.max(16, Math.min(34, d.actualHeight * 3.4)) : 15,
        priority: (isAlpha ? 150 : 120) - Math.sqrt(dSq),
      });
    }
  }

  public getTamedMarkers(riddenDinoId: string | null): TamedDinoMarker[] {
    const markers: TamedDinoMarker[] = [];
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (!d.tamed || d.aiState === 'dead' || d.aiState === 'shoulder') continue;
      markers.push({
        id: d.id,
        name: d.displayName,
        species: d.species,
        x: d.position.x,
        z: d.position.z,
        isRidden: d.id === riddenDinoId,
        isPinged: d.pingTimer > 0,
      });
    }
    return markers;
  }

  /** Kiểm tra sinh vật có thuộc quyền sở hữu của `ownerId` không (trong Solo luôn tính toàn bộ thú thuần) */
  public isOwnedByPlayer(dino: DinoEntity, ownerId = this.localOwnerId): boolean {
    if (!dino.tamed || dino.isUnclaimed || dino.aiState === 'dead') return false;
    const isSolo = useGameStore.getState().mpRole === 'solo';
    if (isSolo) return true;
    const targetOwner = ownerId || this.localOwnerId;
    if (!dino.ownerId) return targetOwner === this.localOwnerId;
    return dino.ownerId === targetOwner;
  }

  public getLocalOwnerId(): string {
    return this.localOwnerId;
  }

  /** Đếm số khủng long đang thuộc sở hữu của người chơi `ownerId` (giới hạn tối đa MAX_TAMED_DINOS = 50 mỗi người) */
  public getPlayerTamedCount(ownerId = this.localOwnerId): number {
    let count = 0;
    for (let i = 0; i < this.dinos.length; i++) {
      if (this.isOwnedByPlayer(this.dinos[i], ownerId)) {
        count += 1;
      }
    }
    return count;
  }

  /** Lấy tối đa `maxCount` thú chiến đấu đã thuần hóa đang ở quanh `center` (dùng đưa vào Đấu trường Boss Obelisk) */
  public getOwnedCombatDinosNear(
    center: THREE.Vector3,
    maxDist: number,
    maxCount: number
  ): DinoEntity[] {
    const maxSq = maxDist * maxDist;
    const candidates: Array<{ dino: DinoEntity; distSq: number }> = [];
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (!this.isOwnedByPlayer(d)) continue;
      if (d.hp <= 0 || d.aiState === 'dead' || d.aiState === 'shoulder') continue;
      const dx = d.position.x - center.x;
      const dz = d.position.z - center.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= maxSq) {
        candidates.push({ dino: d, distSq: dSq });
      }
    }
    candidates.sort((a, b) => a.distSq - b.distSq);
    return candidates.slice(0, maxCount).map((c) => c.dino);
  }

  private isAtTamedLimit(ownerId = this.localOwnerId, customMsg?: string): boolean {
    if (this.getPlayerTamedCount(ownerId) < MAX_TAMED_DINOS) return false;
    useGameStore
      .getState()
      .pushNotice(
        customMsg ??
          `Đã đạt giới hạn ${MAX_TAMED_DINOS}/${MAX_TAMED_DINOS} khủng long! Hãy Hủy liên kết (Unclaim) 1 con để thu phục tiếp.`,
        'warning'
      );
    return true;
  }

  public getTamedDinoSummaries(
    playerPos: THREE.Vector3,
    riddenDinoId: string | null
  ): TamedDinoSummary[] {
    const list: TamedDinoSummary[] = [];
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (!this.isOwnedByPlayer(d)) continue;
      const cfg = DINO_SPECIES[d.species];
      const isRidden = d.id === riddenDinoId || d.aiState === 'ridden';
      const isShoulder = d.aiState === 'shoulder';
      const dist = isRidden || isShoulder ? 0 : Number(d.position.distanceTo(playerPos).toFixed(1));
      const inInteractRange =
        !isRidden && !isShoulder && dist <= this.getInteractRange(d) + 1.5;
      const invCount = d.inventory.reduce((sum, it) => sum + it.quantity, 0);

      list.push({
        id: d.id,
        species: d.species,
        variant: d.variant,
        name: d.name,
        displayName: d.displayName,
        level: d.level,
        hp: Math.ceil(d.hp),
        maxHp: d.maxHp,
        biome: getBiomeAt(d.position.x, d.position.z),
        distance: dist,
        tamedBehavior: d.tamedPreference,
        canAutoForage: Boolean(cfg.canAutoForage),
        isAutoForaging: Boolean(cfg.canAutoForage) && d.isAutoForaging,
        isForageBagFull: this.isDinoForageBagFull(d),
        isRidden,
        isShoulder,
        hasSaddle: d.hasSaddle,
        equippedSaddle: d.equippedSaddle,
        saddleArmor: this.getDinoSaddleArmor(d),
        canMount: cfg.canMount,
        inInteractRange,
        recallCooldown: Math.ceil(d.recallCooldown),
        pingRemaining: Math.ceil(d.pingTimer),
        inventoryCount: invCount,
        isRegeneratingHp: d.isRegeneratingHp,
        regenBoosted: d.regenBoosted,
      });
    }

    list.sort((a, b) => {
      if (a.isRidden !== b.isRidden) return a.isRidden ? -1 : 1;
      if (a.isShoulder !== b.isShoulder) return a.isShoulder ? -1 : 1;
      return a.distance - b.distance;
    });
    return list;
  }

  private createPingBeamMesh(): THREE.Group {
    const beamGroup = new THREE.Group();
    const beamH = 140;
    const innerGeo = new THREE.CylinderGeometry(0.28, 0.55, beamH, 10, 1, true);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const innerBeam = new THREE.Mesh(innerGeo, innerMat);
    innerBeam.position.y = beamH * 0.5;
    beamGroup.add(innerBeam);

    const outerGeo = new THREE.CylinderGeometry(0.95, 1.4, beamH, 12, 1, true);
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const outerBeam = new THREE.Mesh(outerGeo, outerMat);
    outerBeam.position.y = beamH * 0.5;
    beamGroup.add(outerBeam);

    const ringGeo = new THREE.RingGeometry(1.1, 1.85, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.2;
    ring.name = 'pingRing';
    beamGroup.add(ring);

    beamGroup.traverse((o) => {
      o.userData.ignoreDinoRaycast = true;
    });
    return beamGroup;
  }

  private removePingBeam(dino: DinoEntity): void {
    if (!dino.pingBeam) return;
    this.group.remove(dino.pingBeam);
    disposeObjectGroup(dino.pingBeam);
    dino.pingBeam = undefined;
  }

  private updateDinoPingBeam(dino: DinoEntity, dt: number, elapsed: number): void {
    if (dino.recallCooldown > 0) {
      dino.recallCooldown = Math.max(0, dino.recallCooldown - dt);
    }
    if (dino.pingTimer > 0) {
      dino.pingTimer = Math.max(0, dino.pingTimer - dt);
      if (dino.pingTimer <= 0 || dino.aiState === 'dead') {
        dino.pingTimer = 0;
        this.removePingBeam(dino);
      } else {
        if (!dino.pingBeam) {
          dino.pingBeam = this.createPingBeamMesh();
          this.group.add(dino.pingBeam);
        }
        dino.pingBeam.position.set(dino.position.x, dino.position.y, dino.position.z);
        dino.pingBeam.rotation.y = elapsed * 1.4;
        const pulse = 1 + Math.sin(elapsed * 6.5) * 0.22;
        const ring = dino.pingBeam.getObjectByName('pingRing');
        if (ring) {
          ring.scale.setScalar(pulse);
        }
      }
    } else if (dino.pingBeam) {
      this.removePingBeam(dino);
    }
  }

  /** Ra lệnh toàn bộ thú đã thuần (trừ thú đang cưỡi / đeo vai) chuyển sang 1 chế độ */
  public setAllTamedBehavior(mode: TamedBehavior): number {
    let count = 0;
    for (const d of this.dinos) {
      if (
        !this.isOwnedByPlayer(d) ||
        d.aiState === 'ridden' ||
        d.aiState === 'shoulder'
      ) {
        continue;
      }
      this.setTamedBehavior(d.id, mode, true);
      count += 1;
    }
    const store = useGameStore.getState();
    if (count === 0) {
      store.pushNotice('Chưa có thú đã thuần nào đang đứng ngoài để nhận lệnh!', 'warning');
    } else {
      store.pushNotice(
        `📯 Đã ra lệnh cho toàn đàn (${count} thú) → ${DinoManager.formatBehaviorLabel(mode)}`,
        mode === 'tamed_attack' ? 'levelup' : 'default'
      );
    }
    return count;
  }

  /** Bật cột tia sáng dẫn đường màu xanh lá (15 giây) + nhấp nháy trên Minimap / World Map */
  public pingTamedDino(dinoId: string): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.tamed || dino.aiState === 'dead') return false;
    dino.pingTimer = 15;
    if (!dino.pingBeam) {
      dino.pingBeam = this.createPingBeamMesh();
      this.group.add(dino.pingBeam);
    }
    dino.pingBeam.position.set(dino.position.x, dino.position.y, dino.position.z);
    useGameStore
      .getState()
      .pushNotice(
        `📍 Đã bật cột sáng định vị ${dino.displayName} (15 giây) & nhấp nháy trên bản đồ!`,
        'levelup'
      );
    return true;
  }

  /** Gọi thú bị kẹt/ở xa về cạnh người chơi (cách ~4 đơn vị, cooldown 15 giây mỗi con) */
  public recallTamedDino(
    dinoId: string,
    playerPos: THREE.Vector3,
    playerYaw: number
  ): boolean {
    const dino = this.getDinoById(dinoId);
    const store = useGameStore.getState();
    if (!dino || !dino.tamed || dino.aiState === 'dead') return false;

    if (dino.aiState === 'ridden' || store.ridingDinoId === dino.id) {
      store.pushNotice(`Bạn đang cưỡi ${dino.displayName} rồi!`, 'default');
      return false;
    }
    if (dino.recallCooldown > 0) {
      store.pushNotice(
        `${dino.displayName} đang hồi chiêu gọi về (${Math.ceil(dino.recallCooldown)}s)...`,
        'warning'
      );
      return false;
    }

    // Nếu đang đeo vai -> tháo xuống đất cạnh người chơi
    if (dino.aiState === 'shoulder' || store.shoulderPetId === dino.id) {
      store.setShoulderPet(null, null, null);
      dino.aiState = dino.tamedPreference;
      dino.group.visible = true;
    }

    const cfg = DINO_SPECIES[dino.species];
    const effectiveRadius = this.getEffectiveVisualRadius(dino);
    const desiredDist = Math.max(6.0, effectiveRadius + 4.5);

    // Tìm điểm đặt an toàn ở bên sườn lệch ~60°, đảm bảo mép mõm cách người chơi ~4.5m không che camera
    let bestX = playerPos.x - Math.sin(playerYaw + 1.05) * desiredDist;
    let bestZ = playerPos.z - Math.cos(playerYaw + 1.05) * desiredDist;
    let bestY = this.world.getTerrainHeight(bestX, bestZ);
    const candidateAngles = [1.05, -1.05, 1.45, -1.45, 0.7, -0.7, 2.0, -2.0];

    for (const offset of candidateAngles) {
      const ang = playerYaw + offset;
      const cx = playerPos.x - Math.sin(ang) * desiredDist;
      const cz = playerPos.z - Math.cos(ang) * desiredDist;
      const cy = this.world.getTerrainHeight(cx, cz);
      if (cfg.habitat === 'aquatic') {
        if (cy < this.world.waterLevel - 0.6) {
          bestX = cx;
          bestZ = cz;
          bestY = Math.min(this.world.waterLevel - 0.85, Math.max(cy + 0.9, -2.2));
          break;
        }
      } else if (cy >= this.world.waterLevel + 0.15) {
        bestX = cx;
        bestZ = cz;
        bestY = cy;
        break;
      }
    }

    if (cfg.habitat === 'aquatic') {
      bestY = Math.min(this.world.waterLevel - 0.85, Math.max(bestY + 0.9, -2.2));
    } else if (cfg.habitat === 'air') {
      bestY = Math.max(bestY, this.world.waterLevel + 0.3);
      dino.isFlying = false;
    } else {
      bestY = Math.max(bestY, this.world.waterLevel + 0.05);
    }

    dino.position.set(bestX, bestY, bestZ);
    dino.velocityY = 0;
    dino.knockbackVelX = 0;
    dino.knockbackVelZ = 0;
    dino.yaw = Math.atan2(playerPos.x - bestX, playerPos.z - bestZ);
    dino.group.position.copy(dino.position);
    dino.group.rotation.y = dino.yaw;
    dino.group.visible = true;
    if (dino.boardedBoatId) {
      dino.boardedBoatId = null;
      this.onDinoLeaveBoat?.(dino.id);
    }
    dino.combatTargetId = null;
    dino.forageTargetBushId = null;
    dino.forageGrazeTimer = 0;
    if (dino.isAutoForaging) {
      dino.forageAnchor = { x: bestX, z: bestZ };
    }
    dino.recallCooldown = 15;

    this.spawnHitParticles(dino.position, 0x34d399);
    store.pushNotice(`⚡ Đã gọi ${dino.displayName} về cạnh bạn (cách ~4m)!`, 'levelup');
    this.onDinoStateChanged?.(this.serializeSingleDino(dino));
    return true;
  }

  private spawnDinoAt(
    species: DinoSpecies,
    x: number,
    y: number,
    z: number,
    baseLevel: number,
    variant: DinoVariant
  ): DinoEntity {
    const cfg = DINO_SPECIES[species];
    this.idSeq += 1;
    const id = `${species}-${this.idSeq}`;

    // Tek có cấp độ cao hơn 20%; Alpha giữ đúng cấp để chỉ số HP x2.0 & Damage x2.0 chính xác tuyệt đối
    const level =
      variant === 'tek'
        ? Math.max(baseLevel + 2, Math.round(baseLevel * 1.2))
        : baseLevel;

    const hpMult = variant === 'alpha' ? 2.0 : variant === 'tek' ? 1.18 : 1.0;
    const maxHp = cfg.isUltimateBoss
      ? cfg.baseHp
      : Math.round(cfg.baseHp * (1 + (level - 1) * 0.03) * hpMult);
    const maxTorpor = cfg.torporImmune
      ? 999999
      : Math.round(cfg.baseTorpor * (1 + (level - 1) * 0.02));
    const maxStamina = Math.round(cfg.baseStamina * (1 + (level - 1) * 0.02));
    const maxWeight = Math.round(cfg.baseWeight * (1 + (level - 1) * 0.025));

    const displayName =
      cfg.isUltimateBoss
        ? `👑 ${cfg.name}`
        : variant === 'tek'
        ? `Tek ${cfg.name}`
        : variant === 'alpha'
        ? `[ALPHA] ${cfg.name}`
        : cfg.name;

    const cachedGlb = glbModelCache.cloneModel(species);
    const rig = cachedGlb
      ? buildGlbDinoModel(species, variant, cachedGlb.scene, cachedGlb.animations)
      : buildDinoMesh(species, variant);
    const bolaWrapMesh = createBolaWrapMesh(rig.colliderRadius);
    bolaWrapMesh.visible = false;
    rig.group.add(bolaWrapMesh);

    rig.group.position.set(x, y, z);
    const yaw = Math.random() * Math.PI * 2;
    rig.group.rotation.y = yaw;

    this.applyShadowsToObject(rig.group, this.quality !== 'low', rig.blobShadow);
    this.tagDinoMeshes(rig.group, id, rig.blobShadow);
    this.group.add(rig.group);

    const startsFlying = cfg.habitat === 'air' && y > this.world.getTerrainHeight(x, z) + 1.5;

    const entity: DinoEntity = {
      id,
      species,
      variant,
      name: cfg.name,
      displayName,
      level,
      baseTamedLevel: level,
      xp: 0,
      hp: maxHp,
      maxHp,
      torpor: 0,
      maxTorpor,
      stamina: maxStamina,
      maxStamina,
      maxWeight,
      tamingProgress: 0,
      tamingMultiplier: 1,
      tamed: false,
      isUnclaimed: false,
      ownerId: null,
      ownerName: null,
      releasePeaceTimer: 0,
      hasSaddle: false,
      equippedSaddle: null,
      boardedBoatId: null,
      inventory: [],
      aiState: 'wander',
      tamedPreference: 'tamed_follow',
      followDistance: 'medium',
      isFollowingActive: false,
      combatTargetId: null,
      aggroTargetType: 'none',
      wildTargetId: null,
      wildFleeFromId: null,
      corpseEatTimer: 0,
      wildScanTimer: 0.3 + Math.random() * 0.7,
      isAutoForaging: false,
      forageAnchor: null,
      forageTargetBushId: null,
      forageGrazeTimer: 0,
      forageSearchCooldown: 0,
      forageBagFull: false,
      recallCooldown: 0,
      pingTimer: 0,
      lastCombatTime: -999,
      foodRegenBoostRemaining: 0,
      healPopupTimer: 0,
      healPopupAccum: 0,
      isRegeneratingHp: false,
      regenBoosted: false,

      isFlying: startsFlying,
      isCurled: false,
      isBolaTrapped: false,
      bolaTimer: 0,
      bolaImmuneTimer: 0,
      bearTrapTimer: 0,
      isTrapped: false,
      trapParalyzeTimer: 0,
      trapImmuneTimer: 0,
      trapLockX: x,
      trapLockY: y,
      trapLockZ: z,
      lastTorporHitTimer: 10,
      koShieldUntil: -Infinity,
      unreachableAirTimer: 0,
      waterBuffTimer: 0,
      rallyBuffTimer: 0,
      skillCooldown: 0,
      rage: 0,
      seismicCooldown: cfg.isUltimateBoss ? 6.0 : 0,
      seismicTelegraphTimer: 0,
      isEnraged: false,
      enrageSummoned: false,
      poisonTorporRemaining: 0,
      poisonTimer: 0,
      poisonRate: 0,
      poisonParticleAcc: 0,
      alphaAuraAcc: Math.random() * 0.25,
      poopTimer: (20 + Math.random() * 45) / (cfg.poopRateMultiplier ?? 1.0),
      regenTimer: 0,
      warningTimer: 0,
      passiveFeedCooldown: 0,
      carriedDinoId: null,
      carriedByDinoId: null,
      bolaWrapMesh,

      position: new THREE.Vector3(x, y, z),
      velocityY: 0,
      knockbackVelX: 0,
      knockbackVelZ: 0,
      yaw,
      isGrounded: !startsFlying && cfg.habitat !== 'aquatic',
      redFlashActive: false,
      cameraFadeActive: false,

      wanderDirX: Math.sin(yaw),
      wanderDirZ: Math.cos(yaw),
      wanderTimer: 2 + Math.random() * 4,
      targetAltitude: startsFlying ? y : this.world.getTerrainHeight(x, z) + 9,
      fleeTimer: 0,
      attackCooldown: 0,
      attackAnimTimer: 0,
      roarAnimTimer: 0,
      hitTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      wingPhase: Math.random() * Math.PI * 2,
      prevYaw: yaw,
      bankAngle: 0,
      zzzAcc: Math.random() * 0.6,
      footstepAcc: Math.random() * 0.4,
      wadeSplashAcc: Math.random() * 0.35,
      trampleCooldown: 0,
      stuckTimer: 0,
      stuckRefX: x,
      stuckRefZ: z,

      corpseTimer: 0,
      corpseHarvestLeft: 3,

      group: rig.group,
      bodyPivot: rig.bodyPivot,
      legs: rig.legs,
      wings: rig.wings,
      outerWings: rig.outerWings,
      tailPivot: rig.tailPivot,
      tailSegments: rig.tailSegments,
      headPivot: rig.headPivot,
      neckPivot: rig.neckPivot,
      jawPivot: rig.jawPivot,
      extraJawPivots: rig.extraJawPivots,
      foreArms: rig.foreArms,
      saddleMesh: rig.saddleMesh,
      blobShadow: rig.blobShadow,
      animSeed: Math.random() * Math.PI * 2,
      riderSeatLocal: rig.riderSeatLocal,
      bodyBaseY: rig.bodyBaseY,
      bodyBaseScale: rig.bodyBaseScale,
      scale: rig.scale,
      actualHeight: rig.actualHeight,
      dinoHeight: rig.dinoHeight,
      maxSafeWadeDepth: computeSafeWadeDepth(rig.dinoHeight),
      colliderRadius: rig.colliderRadius,
      visualRadius: rig.visualRadius,
      isGlb: Boolean(rig.isGlb),
    };

    if (rig.isGlb) {
      this.initGlbMixer(entity, rig);
    } else if (glbModelCache.hasAvailableModel(species)) {
      this.requestGlbUpgradeForDino(entity);
    }

    this.dinos.push(entity);
    return entity;
  }

  private findClipByKeywords(
    clips: THREE.AnimationClip[],
    patterns: RegExp[]
  ): THREE.AnimationClip | undefined {
    for (const pattern of patterns) {
      const match = clips.find((clip) => pattern.test(clip.name));
      if (match) return match;
    }
    return undefined;
  }

  private initGlbMixer(dino: DinoEntity, rig: DinoMeshRig): void {
    if (!rig.glbRoot || !rig.glbAnimations || rig.glbAnimations.length === 0) return;

    const clips = rig.glbAnimations;
    const mixer = new THREE.AnimationMixer(rig.glbRoot);

    const idleClip = this.findClipByKeywords(clips, [
      /\bidle\b/i,
      /idle/i,
      /stand/i,
      /breath/i,
      /rest/i,
    ]);
    const walkClip = this.findClipByKeywords(clips, [
      /\bwalk\b/i,
      /walk/i,
      /move/i,
      /swim/i,
      /glide/i,
      /trot/i,
      /fly/i,
    ]);
    const runClip = this.findClipByKeywords(clips, [
      /\brun\b/i,
      /run/i,
      /sprint/i,
      /gallop/i,
      /charge/i,
      /chase/i,
      /fly/i,
      /swim/i,
    ]);
    const attackClip = this.findClipByKeywords(clips, [
      /\battack\b/i,
      /attack/i,
      /bite/i,
      /roar/i,
      /claw/i,
      /chomp/i,
      /strike/i,
      /stomp/i,
    ]);
    const deathClip = this.findClipByKeywords(clips, [
      /\bdie\b/i,
      /death/i,
      /dead/i,
      /sleep/i,
      /knockout/i,
      /\bko\b/i,
      /down/i,
    ]);

    const actions: DinoGlbActions = {};
    const resolvedIdle = idleClip ?? (!walkClip && !runClip ? clips[0] : undefined);
    const resolvedWalk = walkClip ?? runClip ?? (!idleClip ? clips[0] : undefined);
    const resolvedRun = runClip ?? resolvedWalk;

    if (resolvedIdle) {
      const action = mixer.clipAction(resolvedIdle);
      action.setLoop(THREE.LoopRepeat, Infinity);
      actions.idle = action;
    }
    if (resolvedWalk) {
      const action = mixer.clipAction(resolvedWalk);
      action.setLoop(THREE.LoopRepeat, Infinity);
      actions.walk = action;
    }
    if (resolvedRun) {
      const action = mixer.clipAction(resolvedRun);
      action.setLoop(THREE.LoopRepeat, Infinity);
      actions.run = action;
    }
    if (attackClip) {
      const action = mixer.clipAction(attackClip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = false;
      actions.attack = action;
    }
    if (deathClip) {
      const action = mixer.clipAction(deathClip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      actions.death = action;
    }

    dino.mixer = mixer;
    dino.glbActions = actions;

    const starter = actions.idle ?? actions.walk ?? actions.run;
    if (starter) {
      starter.reset().play();
      dino.activeAction = starter;
    }
  }

  private transitionGlbAction(
    dino: DinoEntity,
    nextAction: THREE.AnimationAction | undefined,
    fadeDuration = 0.25
  ): void {
    if (!nextAction) return;
    if (dino.activeAction === nextAction) {
      // Nếu là clip LoopOnce đã chạy xong (ví dụ death bị clamp) thì giữ nguyên, không reset lại
      return;
    }

    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (dino.activeAction && dino.activeAction !== nextAction) {
      dino.activeAction.crossFadeTo(nextAction, fadeDuration, true);
    }
    dino.activeAction = nextAction;
  }

  private requestGlbUpgradeForDino(dino: DinoEntity): void {
    if (this.disposed || dino.isGlb) return;
    if (!glbModelCache.hasAvailableModel(dino.species)) return;

    void glbModelCache.loadModel(dino.species).then((cloned) => {
      if (!cloned) return;
      this.swapDinoToGlb(dino, cloned);
    });
  }

  private swapDinoToGlb(dino: DinoEntity, cloned: ClonedGLBModel): void {
    if (this.disposed || dino.isGlb || !this.dinos.includes(dino)) {
      return;
    }

    const newRig = buildGlbDinoModel(
      dino.species,
      dino.variant,
      cloned.scene,
      cloned.animations
    );

    // Giữ nguyên vòng dây Bola, vị trí, hướng quay & trạng thái hiển thị hiện tại
    newRig.group.add(dino.bolaWrapMesh);
    newRig.group.position.copy(dino.position);
    newRig.group.rotation.y = dino.yaw;
    newRig.group.visible = dino.group.visible;

    this.applyShadowsToObject(
      newRig.group,
      this.quality !== 'low',
      newRig.blobShadow
    );

    const oldGroup = dino.group;
    this.group.remove(oldGroup);
    disposeObjectGroup(oldGroup);
    this.group.add(newRig.group);

    dino.group = newRig.group;
    dino.bodyPivot = newRig.bodyPivot;
    dino.legs = newRig.legs;
    dino.wings = newRig.wings;
    dino.outerWings = newRig.outerWings;
    dino.tailPivot = newRig.tailPivot;
    dino.tailSegments = newRig.tailSegments;
    dino.headPivot = newRig.headPivot;
    dino.neckPivot = newRig.neckPivot;
    dino.jawPivot = newRig.jawPivot;
    dino.extraJawPivots = newRig.extraJawPivots;
    dino.foreArms = newRig.foreArms;
    dino.saddleMesh = newRig.saddleMesh;
    if (dino.saddleMesh) {
      dino.saddleMesh.visible = dino.hasSaddle;
    }
    dino.blobShadow = newRig.blobShadow;
    dino.riderSeatLocal = newRig.riderSeatLocal;
    dino.bodyBaseY = newRig.bodyBaseY;
    dino.bodyBaseScale = newRig.bodyBaseScale;
    dino.scale = newRig.scale;
    dino.actualHeight = newRig.actualHeight;
    dino.dinoHeight = newRig.dinoHeight;
    dino.maxSafeWadeDepth = computeSafeWadeDepth(newRig.dinoHeight);
    dino.colliderRadius = newRig.colliderRadius;
    dino.visualRadius = newRig.visualRadius;
    dino.isGlb = true;
    dino.redFlashActive = false;
    dino.cameraFadeActive = false;

    this.tagDinoMeshes(newRig.group, dino.id, newRig.blobShadow);
    this.initGlbMixer(dino, newRig);
  }

  private stopDinoMixer(dino: DinoEntity): void {
    if (!dino.mixer) return;
    dino.mixer.stopAllAction();
    dino.mixer.uncacheRoot(dino.mixer.getRoot());
    dino.mixer = undefined;
    dino.glbActions = undefined;
    dino.activeAction = undefined;
  }

  private applyShadowsToObject(
    obj: THREE.Object3D,
    enable: boolean,
    blobShadow?: THREE.Mesh
  ): void {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh && child !== blobShadow) {
        const isSecondaryDetail = Boolean(child.userData?.noCastShadow);
        child.castShadow = enable && !isSecondaryDetail;
        child.receiveShadow = enable && !isSecondaryDetail;
      }
    });
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const enable = quality !== 'low';
    for (const dino of this.dinos) {
      this.applyShadowsToObject(dino.group, enable, dino.blobShadow);
    }
    for (const p of this.poops) {
      p.mesh.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = false;
          child.receiveShadow = enable;
        }
      });
    }
  }

  /**
   * Thu thập tối đa 6 vật thể tương tác rẽ cỏ/dương xỉ (slot 0 là người chơi + 5 sinh vật mặt đất gần nhất).
   * Tái sử dụng mảng `out` để tránh cấp phát rác bộ nhớ (0 GC mỗi khung hình).
   */
  public collectFoliageInteractors(
    playerPos: THREE.Vector3,
    out: FoliageInteractor[]
  ): FoliageInteractor[] {
    if (out.length === 0) {
      out.push({ x: playerPos.x, y: playerPos.y, z: playerPos.z, radius: 1.45 });
    } else {
      out[0].x = playerPos.x;
      out[0].y = playerPos.y;
      out[0].z = playerPos.z;
      out[0].radius = 1.45;
    }

    let count = 1;
    const maxDistSq = 42 * 42;
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (!d.group.visible || d.isFlying || d.aiState === 'shoulder' || d.aiState === 'dead') {
        continue;
      }
      const dx = d.position.x - playerPos.x;
      const dz = d.position.z - playerPos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > maxDistSq) continue;

      const rad = Math.max(1.25, Math.min(5.5, d.colliderRadius * 1.15));
      if (count < 6) {
        if (out.length <= count) {
          out.push({ x: d.position.x, y: d.position.y, z: d.position.z, radius: rad });
        } else {
          out[count].x = d.position.x;
          out[count].y = d.position.y;
          out[count].z = d.position.z;
          out[count].radius = rad;
        }
        count += 1;
      } else {
        // Thay thế phần tử xa người chơi nhất trong top 5 nếu con này gần hơn
        let farthestIdx = 1;
        let farthestSq = -1;
        for (let k = 1; k < 6; k++) {
          const ex = out[k].x - playerPos.x;
          const ez = out[k].z - playerPos.z;
          const dsq = ex * ex + ez * ez;
          if (dsq > farthestSq) {
            farthestSq = dsq;
            farthestIdx = k;
          }
        }
        if (distSq < farthestSq) {
          out[farthestIdx].x = d.position.x;
          out[farthestIdx].y = d.position.y;
          out[farthestIdx].z = d.position.z;
          out[farthestIdx].radius = rad;
        }
      }
    }
    out.length = count;
    return out;
  }

  public getDinoById(id: string): DinoEntity | undefined {
    return this.dinos.find((d) => d.id === id);
  }

  public getDinoWeight(dino: DinoEntity): number {
    const cfg = DINO_SPECIES[dino.species];
    return computeItemsWeight(dino.inventory, cfg.weightReductions, 1.0);
  }

  public getEffectiveForageRate(dino: DinoEntity): number {
    const cfg = DINO_SPECIES[dino.species];
    if (dino.species === 'parasaur' && dino.variant === 'tek') {
      return 1.3;
    }
    return cfg.forageRate ?? 1.0;
  }

  public isDinoForageBagFull(dino: DinoEntity): boolean {
    return this.getDinoWeight(dino) >= dino.maxWeight * 0.95;
  }

  public toSnapshot(dino: DinoEntity, playerPos: THREE.Vector3): DinoSnapshot {
    const cfg = DINO_SPECIES[dino.species];
    const carriedDino = dino.carriedDinoId ? this.getDinoById(dino.carriedDinoId) : null;
    const weight = this.getDinoWeight(dino);
    const bagFull = dino.tamed && (dino.forageBagFull || weight >= dino.maxWeight * 0.95);

    return {
      id: dino.id,
      species: dino.species,
      variant: dino.variant,
      isAlpha: dino.variant === 'alpha',
      untameable: Boolean(cfg.untameable),
      torporImmune: Boolean(cfg.torporImmune),
      isUltimateBoss: Boolean(cfg.isUltimateBoss),
      isEnraged: dino.isEnraged,
      seismicWarning: dino.seismicTelegraphTimer > 0,
      sizeClass: cfg.sizeClass,
      name: dino.name,
      displayName: dino.displayName,
      habitat: cfg.habitat,
      category: cfg.category,
      rarity: cfg.rarity,
      tameType: cfg.tameType,
      level: dino.level,
      hp: Math.ceil(dino.hp),
      maxHp: dino.maxHp,
      torpor: Math.round(dino.torpor),
      maxTorpor: dino.maxTorpor,
      stamina: Math.ceil(dino.stamina),
      maxStamina: dino.maxStamina,
      weight,
      maxWeight: dino.maxWeight,
      rage: Math.round(dino.rage),
      hasRage: Boolean(cfg.hasRage),
      tamingProgress: Math.round(dino.tamingProgress),
      tamingMultiplier: dino.tamingMultiplier,
      passiveFeedCooldown: Math.ceil(dino.passiveFeedCooldown),
      tamed: dino.tamed,
      isUnclaimed: dino.isUnclaimed,
      ownerId: dino.ownerId,
      ownerName: dino.ownerName,
      hasSaddle: dino.hasSaddle,
      equippedSaddle: dino.equippedSaddle,
      saddleArmor: this.getDinoSaddleArmor(dino),
      canMount: cfg.canMount,
      isShoulderPet: cfg.isShoulderPet,
      canFly: Boolean(cfg.canFly),
      canSwim: Boolean(cfg.canSwim),
      canCarry: Boolean(cfg.canCarry),
      canAutoForage: Boolean(cfg.canAutoForage),
      forageRate: this.getEffectiveForageRate(dino),
      tamedBehavior: dino.tamedPreference,
      followDistance: dino.followDistance,
      isAutoForaging: dino.tamed && Boolean(cfg.canAutoForage) && dino.isAutoForaging,
      isAttackingTarget:
        dino.tamed &&
        (dino.aiState === 'tamed_attack' || dino.aiState === 'tamed_follow') &&
        Boolean(dino.combatTargetId),
      isForageBagFull: bagFull,
      isGrazing: dino.forageGrazeTimer > 0,
      isFlying: dino.isFlying,
      isCurled: dino.isCurled,
      isBolaTrapped: dino.isBolaTrapped,
      bolaRemaining: Math.ceil(dino.bolaTimer),
      bearTrapRemaining: Math.ceil(dino.bearTrapTimer),
      waterBuffTimer: Number(dino.waterBuffTimer.toFixed(1)),
      rallyBuffTimer: Number(dino.rallyBuffTimer.toFixed(1)),
      poisonRemaining: Math.ceil(dino.poisonTimer),
      skillCooldown: Number(dino.skillCooldown.toFixed(1)),
      skillName: cfg.skill ? cfg.skill.name : null,
      carriedDinoName: carriedDino ? carriedDino.displayName : null,
      inventory: dino.inventory.map((it) => ({ ...it })),
      aiState: dino.aiState,
      behavior: cfg.behavior,
      favoriteFood: cfg.favoriteFood,
      acceptedFoods: cfg.acceptedFoods,
      saddleItemId: cfg.saddleItemId,
      distance: Number(dino.position.distanceTo(playerPos).toFixed(1)),
      corpseRemaining: dino.aiState === 'dead' ? Math.ceil(dino.corpseTimer) : undefined,
      isRegeneratingHp: dino.tamed && dino.isRegeneratingHp,
      regenBoosted: dino.tamed && dino.regenBoosted,
    };
  }

  public getRiderSeatWorldPosition(dino: DinoEntity, out: THREE.Vector3): THREE.Vector3 {
    const scale = dino.variant === 'alpha' ? 1.15 : 1;
    this.tmpSeat.copy(dino.riderSeatLocal).multiplyScalar(scale);
    this.tmpSeat.applyAxisAngle(this._upAxis, dino.yaw);
    return out.copy(dino.position).add(this.tmpSeat);
  }

  /**
   * Raycast chính xác lên toàn bộ mesh con của khủng long (hỗ trợ cả Procedural & .glb),
   * duyệt ngược chuỗi parent `while (obj) { if (obj.userData?.dinoId) break; obj = obj.parent; }`.
   */
  public raycastDino(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDist: number,
    filter?: (d: DinoEntity) => boolean
  ): { dino: DinoEntity; point: THREE.Vector3; distance: number } | null {
    const candidates: THREE.Object3D[] = [];
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (d.aiState === 'shoulder' || !d.group.visible) continue;
      if (filter && !filter(d)) continue;
      const alphaScale = d.variant === 'alpha' ? 1.15 : 1;
      const broadMax = maxDist + d.colliderRadius * alphaScale * 2.5 + 8;
      if (d.position.distanceTo(origin) <= broadMax) {
        candidates.push(d.group);
      }
    }
    if (candidates.length === 0) return null;

    this.raycaster.set(origin, direction);
    this.raycaster.near = 0.05;
    this.raycaster.far = maxDist + 16;

    const hits = this.raycaster.intersectObjects(candidates, true);
    for (let i = 0; i < hits.length; i++) {
      const hit = hits[i];
      if (hit.object.userData?.ignoreDinoRaycast) continue;

      let obj: THREE.Object3D | null = hit.object;
      let hitDinoId: string | undefined;
      while (obj) {
        if (obj.userData?.dinoId) {
          hitDinoId = obj.userData.dinoId as string;
          break;
        }
        obj = obj.parent;
      }
      if (!hitDinoId) continue;

      const dino = this.getDinoById(hitDinoId);
      if (!dino) continue;
      if (filter && !filter(dino)) continue;
      if (hit.distance <= maxDist) {
        return { dino, point: hit.point, distance: hit.distance };
      }
    }

    return null;
  }

  public findTargetDino(
    camPos: THREE.Vector3,
    camDir: THREE.Vector3,
    maxDist = 24
  ): DinoEntity | null {
    // Lớp 1: Raycast trực tiếp trúng bất kỳ mesh con nào của khủng long dưới tâm ngắm
    const rayHit = this.raycastDino(camPos, camDir, maxDist);
    if (rayHit) {
      return rayHit.dino;
    }

    // Lớp 2: Dự phòng theo góc nhìn (hỗ trợ thú nhỏ / bay nhanh khi tâm ngắm lướt sát mép)
    let best: DinoEntity | null = null;
    let bestScore = Infinity;

    for (const dino of this.dinos) {
      if (dino.aiState === 'shoulder') continue;
      const alphaScale = dino.variant === 'alpha' ? 1.15 : 1;
      const effRadius = dino.colliderRadius * alphaScale;
      const effHeight = dino.actualHeight * alphaScale;

      // Tự căn độ cao điểm ngắm trong khoảng tầm mắt -> giữa thân để đứng sát chân Rex/Trike/Giga vẫn ngắm trúng
      const aimY =
        dino.aiState === 'unconscious' || dino.aiState === 'dead'
          ? Math.max(0.45, Math.min(1.6, effRadius * 0.45))
          : THREE.MathUtils.clamp(
              camPos.y - dino.position.y,
              Math.min(1.2, effHeight * 0.45),
              effHeight * 0.72
            );

      this.tmpVec.set(
        dino.position.x - camPos.x,
        dino.position.y + aimY - camPos.y,
        dino.position.z - camPos.z
      );
      const dist = this.tmpVec.length();
      if (dist > maxDist + effRadius || dist < 0.2) continue;

      this.tmpVec.divideScalar(dist);
      const dot = this.tmpVec.dot(camDir);

      // Mở rộng góc nhận diện tỷ lệ với bán kính cơ thể sinh vật (thú lớn dễ chỉ tâm vào thân/chân hơn)
      const angularHalfSize = Math.asin(
        THREE.MathUtils.clamp((effRadius * 1.1 + 0.55) / Math.max(dist, 0.5), 0, 0.92)
      );
      const baseMinDot = dist > 26 ? 0.965 : dist < 5.5 ? 0.76 : 0.9;
      const minDot = Math.min(baseMinDot, Math.cos(Math.min(Math.PI * 0.36, angularHalfSize + 0.14)));
      if (dot < minDot) continue;

      const surfaceDist = Math.max(0.1, dist - effRadius);
      const score = surfaceDist + (1 - dot) * 24;
      if (score < bestScore) {
        bestScore = score;
        best = dino;
      }
    }

    return best;
  }

  public getEffectiveVisualRadius(d: DinoEntity): number {
    const alphaScale = d.variant === 'alpha' ? 1.15 : 1;
    return Math.max(d.colliderRadius * alphaScale, d.visualRadius || d.colliderRadius * alphaScale);
  }

  public getInteractRange(d: DinoEntity): number {
    return Math.max(6.2, this.getEffectiveVisualRadius(d) + 5.5);
  }

  /**
   * Tìm khủng long hợp lệ để tương tác (mở DinoModal / cho ăn / cưỡi / nhận nuôi) với 2 lớp ưu tiên:
   * 1. Raycast tâm ngắm trúng bất kỳ mesh con nào của khủng long trong tầm `interactRange + 2`.
   * 2. Dự phòng: chọn khủng long gần người chơi nhất trong `interactRange`
   *    (ưu tiên thú đã thuần / đang bất tỉnh / vô chủ trước thú hoang thuần thụ động).
   */
  public findInteractableDino(
    playerPos: THREE.Vector3,
    camPos: THREE.Vector3,
    camDir: THREE.Vector3
  ): DinoEntity | null {
    const isInteractable = (d: DinoEntity): boolean => {
      if (
        d.aiState === 'dead' ||
        d.aiState === 'ridden' ||
        d.aiState === 'shoulder' ||
        d.aiState === 'carried'
      ) {
        return false;
      }
      const cfg = DINO_SPECIES[d.species];
      if (cfg.untameable) return false;
      if (d.tamed || d.isUnclaimed) return true;
      if (d.aiState === 'unconscious' && d.variant !== 'alpha') return true;
      if (cfg.tameType === 'passive' && d.variant !== 'alpha') return true;
      return false;
    };

    // Lớp 1: Raycast tâm ngắm trúng trực tiếp mesh của khủng long trong tầm `interactRange + 2`
    const camToPlayer = camPos.distanceTo(playerPos);
    const rayHit = this.raycastDino(camPos, camDir, camToPlayer + 40, isInteractable);
    if (rayHit) {
      const limit = this.getInteractRange(rayHit.dino) + 2;
      const distCenter = rayHit.dino.position.distanceTo(playerPos);
      const distPoint = rayHit.point.distanceTo(playerPos);
      if (Math.min(distCenter, distPoint) <= limit) {
        return rayHit.dino;
      }
    }

    // Lớp 2: Tự động chọn khủng long gần nhất trong `interactRange` (ưu tiên đã thuần / bất tỉnh / vô chủ)
    let best: DinoEntity | null = null;
    let bestTier = Infinity;
    let bestDist = Infinity;

    for (const dino of this.dinos) {
      if (!isInteractable(dino)) continue;
      const allowedDist = this.getInteractRange(dino);
      const dist3D = dino.position.distanceTo(playerPos);
      const distHoriz = Math.hypot(
        dino.position.x - playerPos.x,
        dino.position.z - playerPos.z
      );
      const dy = Math.abs(dino.position.y - playerPos.y);
      const effectiveDist = Math.min(dist3D, distHoriz + Math.max(0, dy - 2.4));
      if (effectiveDist > allowedDist) continue;

      const tier =
        dino.tamed || dino.aiState === 'unconscious' || dino.isUnclaimed ? 0 : 1;
      if (tier < bestTier || (tier === bestTier && effectiveDist < bestDist)) {
        bestTier = tier;
        bestDist = effectiveDist;
        best = dino;
      }
    }

    return best;
  }

  /** Tìm điểm chạm 3D chính xác theo tia raycast tâm ngắm (bỏ qua thú đang cưỡi `ignoreDinoId`) */
  public raycastAimPoint(
    camPos: THREE.Vector3,
    camDir: THREE.Vector3,
    maxDist: number,
    ignoreDinoId?: string | null
  ): THREE.Vector3 | null {
    const hit = this.raycastDino(
      camPos,
      camDir,
      maxDist,
      (d) => d.id !== ignoreDinoId && d.aiState !== 'ridden' && d.aiState !== 'shoulder'
    );
    return hit ? hit.point : null;
  }

  public findProjectileHit(point: THREE.Vector3, ignoreDinoId?: string): DinoEntity | null {
    for (const dino of this.dinos) {
      if (dino.aiState === 'ridden' || dino.aiState === 'shoulder') continue;
      if (ignoreDinoId && dino.id === ignoreDinoId) continue;
      const scale = dino.variant === 'alpha' ? 1.15 : 1;
      const topY =
        dino.aiState === 'unconscious' || dino.aiState === 'dead'
          ? dino.position.y + 1.0
          : dino.position.y + dino.actualHeight * scale + 0.35;
      if (point.y < dino.position.y - 0.35 || point.y > topY) continue;

      const hitR = dino.colliderRadius * scale + 0.58;
      const dx = point.x - dino.position.x;
      const dz = point.z - dino.position.z;
      if (dx * dx + dz * dz <= hitR * hitR) {
        return dino;
      }
    }
    return null;
  }

  /** Kiểm tra phát đạn có trúng vùng đầu khủng long hay không (nhân 1.2x Torpor = 480 cho Xung Gây Mê Tek) */
  public isProjectileHeadshot(dino: DinoEntity, hitPoint: THREE.Vector3): boolean {
    if (dino.aiState === 'dead' || dino.aiState === 'unconscious') return false;
    const scale = dino.variant === 'alpha' ? 1.15 : 1;
    const h = Math.max(0.8, dino.actualHeight * scale);
    const relY = (hitPoint.y - dino.position.y) / h;
    if (relY < 0.62) return false;
    const dx = hitPoint.x - dino.position.x;
    const dz = hitPoint.z - dino.position.z;
    const horizLen = Math.hypot(dx, dz);
    if (horizLen < 0.05) return true;
    const fwdX = Math.sin(dino.yaw);
    const fwdZ = Math.cos(dino.yaw);
    const dot = (dx * fwdX + dz * fwdZ) / horizLen;
    return dot >= 0.05;
  }

  /** Vòng tia va chạm năng lượng Tek (tím điện cho Xung Gây Mê, tái sử dụng MaterialCache & 0 PointLight) */
  public spawnTekImpactBurst(pos: THREE.Vector3, colorHex: number, heavy = false): void {
    this.spawnHitParticles(pos, colorHex);
    if (heavy) {
      this.spawnHitParticles(pos, 0xe879f9);
    }
  }

  public setPlayerAimTarget(dinoId: string | null, playerPos: THREE.Vector3): void {
    if (!dinoId) {
      this.playerTargetDinoId = null;
      return;
    }
    const target = this.getDinoById(dinoId);
    if (
      target &&
      !target.tamed &&
      target.hp > 0 &&
      target.aiState !== 'dead' &&
      target.aiState !== 'unconscious' &&
      target.position.distanceTo(playerPos) <= 25
    ) {
      this.playerTargetDinoId = target.id;
    } else {
      this.playerTargetDinoId = null;
    }
  }

  public damageDino(
    dinoId: string,
    hpDamage: number,
    torporDamage: number,
    toolId: ToolItemKey | null,
    meleeMultiplier = 1,
    attackerMountId?: string,
    torporDot = 0,
    torporDotDuration = 0,
    fromTamedAlly = false
  ): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino) return false;

    const store = useGameStore.getState();
    const cfg = DINO_SPECIES[dino.species];

    // Thu hoạch xác khủng long
    if (dino.aiState === 'dead') {
      const randInt = (min: number, max: number) =>
        Math.floor(Math.random() * (max - min + 1)) + min;
      const sizeScale =
        dino.species === 'rex' || dino.species === 'spinosaurus'
          ? 2.8
          : dino.species === 'trike' || dino.species === 'megalodon' || dino.species === 'therizinosaurus'
          ? 2.2
          : dino.species === 'dodo' || dino.species === 'cat'
          ? 1.0
          : 1.5;

      let meat = Math.max(1, Math.round(randInt(2, 3) * sizeScale));
      let hide = Math.max(1, Math.round(randInt(2, 3) * sizeScale));

      if (toolId === 'metal_pick') meat = Math.round(meat * 2.5);
      else if (toolId === 'metal_hatchet') hide = Math.round(hide * 2.5);
      else if (toolId === 'pike') {
        meat = Math.round(meat * 1.65);
        hide = Math.round(hide * 1.65);
      } else if (toolId === 'stone_pick') meat = Math.round(meat * 1.6);
      else if (toolId === 'stone_hatchet') hide = Math.round(hide * 1.6);
      else if (toolId === 'spear') {
        meat = Math.round(meat * 1.25);
        hide = Math.round(hide * 1.25);
      }

      const harvestMult = store.settings.multipliers.harvestRate;
      meat = Math.max(1, Math.round(meat * (0.85 + 0.15 * meleeMultiplier) * harvestMult));
      hide = Math.max(1, Math.round(hide * (0.85 + 0.15 * meleeMultiplier) * harvestMult));

      this.spawnHitParticles(dino.position, 0xdc2626);
      soundManager.playHitImpact(false);
      dino.hitTimer = 0.22;
      dino.corpseHarvestLeft -= 1;

      // Sinh vật đại dương rơi Thịt cá, sinh vật cạn rơi Thịt sống + Da thú
      const meatKey: ResourceItemKey =
        cfg.habitat === 'aquatic' ? 'raw_fish' : 'raw_meat';
      const gains: Partial<Record<ResourceItemKey, number>> = {
        [meatKey]: meat,
        hide,
      };

      // Nếu đang cưỡi thú ăn thịt (Raptor, Rex, Spino, Argentavis, Megalodon, Rồng...):
      // tự động thu Thịt + Da vào túi thú (tràn sang túi người chơi nếu đầy) và cộng XP cho cả 2!
      const mountAttacker = attackerMountId ? this.getDinoById(attackerMountId) : undefined;
      const mountCfg = mountAttacker ? DINO_SPECIES[mountAttacker.species] : null;
      if (
        mountAttacker &&
        mountCfg &&
        (mountCfg.diet === 'carnivore' || mountCfg.diet === 'piscivore')
      ) {
        const boostedGains: Partial<Record<ResourceItemKey, number>> = {};
        (Object.keys(gains) as ResourceItemKey[]).forEach((k) => {
          const v = gains[k] ?? 0;
          if (v > 0) boostedGains[k] = Math.max(1, Math.round(v * 1.35));
        });
        this.depositHarvestToMountOrPlayer(mountAttacker, boostedGains, 10, 18);
      } else {
        store.addResources(gains, 8);
        if (mountAttacker) {
          this.grantDinoXp(mountAttacker, 10);
        }
      }

      if (dino.corpseHarvestLeft <= 0) {
        this.removeDinoAndQueueRespawn(dino);
      }
      return true;
    }

    if (dino.tamed) {
      store.pushNotice(`${dino.displayName} là thú đã thuần hóa của bạn!`, 'default');
      return false;
    }

    if (dino.isUnclaimed) {
      if (!fromTamedAlly) {
        store.pushNotice(
          `${dino.displayName} đang vô chủ — bấm [E] để Nhận nuôi hoặc Thả về hoang dã!`,
          'default'
        );
      }
      return false;
    }

    // Ở chế độ Co-op Client: gửi yêu cầu gây sát thương/Torpor lên Host (Authoritative) + hạt & số sát thương ngay
    if (this.networkClientMode && this.onClientDinoHit) {
      this.spawnHitParticles(
        dino.position,
        torporDot > 0 ? 0x4ade80 : torporDamage >= 12 ? 0xc026d3 : 0xef4444
      );
      if (hpDamage > 0) {
        this.spawnDamagePopup(
          dino.position,
          dino.actualHeight,
          hpDamage,
          Boolean(attackerMountId) || hpDamage >= 60
        );
      }
      dino.hitTimer = 0.25;
      this.onClientDinoHit({
        dinoId,
        damage: hpDamage,
        torpor: torporDamage,
        torporDot,
        torporDotDuration,
        toolId,
        meleeMultiplier,
        attackerMountId,
      });
      return true;
    }

    // Bảo vệ thú vừa gục ngất: chặn sát thương dư của phát đạn nối tiếp trong 0.8s để không làm giảm hiệu quả thuần hóa!
    let effectiveDamage = hpDamage;
    if (
      !fromTamedAlly &&
      dino.aiState === 'unconscious' &&
      this.currentElapsed < dino.koShieldUntil
    ) {
      effectiveDamage = 0;
    }

    // Doedicurus tự cuộn tròn tăng 70% kháng sát thương khi HP < 35%, và Giáp tự nhiên (Evolution Giga -45% ST)
    if (effectiveDamage > 0 && dino.species === 'doedicurus' && dino.isCurled) {
      effectiveDamage = Math.max(1, Math.round(effectiveDamage * 0.3));
    }
    if (cfg.damageReduction && cfg.damageReduction > 0 && effectiveDamage > 0) {
      effectiveDamage = Math.max(1, Math.round(effectiveDamage * (1 - cfg.damageReduction)));
    }

    dino.hp = Math.max(0, dino.hp - effectiveDamage);
    dino.hitTimer = 0.28;
    if (!fromTamedAlly) {
      soundManager.playHitFlesh(Boolean(attackerMountId) || effectiveDamage >= 55, dino.position);
    } else if (effectiveDamage > 0) {
      soundManager.playHitFlesh(effectiveDamage >= 55, dino.position);
    }
    if (effectiveDamage > 0 && dino.hp > 0 && dino.aiState !== 'unconscious') {
      soundManager.playDinoVocal(dino.species, 'hurt', {
        isAlpha: dino.variant === 'alpha',
        pos: dino.position,
      });
    }
    if (effectiveDamage > 0) {
      this.spawnDamagePopup(
        dino.position,
        dino.actualHeight,
        effectiveDamage,
        Boolean(attackerMountId) || effectiveDamage >= 60
      );
    }

    // Ghi nhận mục tiêu hoang dã người chơi vừa gây sát thương (cận chiến, cung/súng, cưỡi thú cắn) trong 10 giây gần nhất
    if (
      !fromTamedAlly &&
      !dino.tamed &&
      !dino.isUnclaimed &&
      effectiveDamage > 0 &&
      dino.hp > 0 &&
      dino.aiState !== 'unconscious'
    ) {
      this.lastAttackedDinoId = dino.id;
      this.lastAttackedDinoTimer = 10;
    }

    // Tích lũy thanh Cuồng nộ cho Giganotosaurus khi chịu sát thương
    if (cfg.hasRage) {
      dino.rage = Math.min(100, dino.rage + Math.min(25, effectiveDamage * 0.25));
    }

    // Kiểm tra kích hoạt cuộn tròn phòng thủ của Doedicurus
    if (
      dino.species === 'doedicurus' &&
      !dino.isCurled &&
      dino.aiState !== 'unconscious' &&
      dino.hp > 0 &&
      dino.hp / dino.maxHp < 0.35
    ) {
      dino.isCurled = true;
      store.pushNotice('Doedicurus đã cuộn tròn phòng thủ (+70% kháng sát thương)!', 'warning');
    }

    // Alpha & Sinh Vật Tối Thượng (torporImmune / untameable) KHÔNG THỂ bị đánh ngất hoặc thuần hóa
    if (dino.variant === 'alpha' || cfg.torporImmune || cfg.untameable) {
      if (torporDamage > 0 || torporDot > 0) {
        store.pushNotice(
          cfg.isUltimateBoss
            ? `👑 ${dino.displayName}: Miễn nhiễm gây mê!`
            : `${dino.displayName}: Miễn nhiễm gây mê!`,
          'warning'
        );
      }
    } else if ((torporDamage > 0 || torporDot > 0) && cfg.tameType === 'knockout') {
      const effectiveTorpor = dino.isCurled ? Math.round(torporDamage * 0.4) : torporDamage;
      dino.torpor = Math.min(dino.maxTorpor, dino.torpor + effectiveTorpor);
      dino.lastTorporHitTimer = 0;

      // Độc gây mê tăng dần theo thời gian (Tên tẩm độc +40/4s, Đạn tẩm độc +100/5s)
      if (torporDot > 0 && torporDotDuration > 0 && dino.aiState !== 'unconscious') {
        const effectiveDot = dino.isCurled ? Math.round(torporDot * 0.4) : torporDot;
        dino.poisonTorporRemaining += effectiveDot;
        dino.poisonTimer = Math.max(dino.poisonTimer, torporDotDuration);
        dino.poisonRate = dino.poisonTorporRemaining / Math.max(0.1, dino.poisonTimer);
      }
    }

    this.spawnHitParticles(
      dino.position,
      torporDot > 0 ? 0x4ade80 : torporDamage >= 12 ? 0xc026d3 : 0xef4444
    );

    // Kiểm tra hạ gục
    if (dino.hp <= 0) {
      dino.aiState = 'dead';
      dino.isFlying = false;
      dino.isCurled = false;
      dino.isBolaTrapped = false;
      dino.bolaTimer = 0;
      dino.bearTrapTimer = 0;
      dino.poisonTimer = 0;
      dino.poisonTorporRemaining = 0;
      dino.bolaWrapMesh.visible = false;
      dino.corpseTimer = CORPSE_DURATION;
      dino.corpseHarvestLeft = 3;
      this.handleWildDuelEnded(dino);
      if (this.lastAttackedDinoId === dino.id) {
        this.lastAttackedDinoId = null;
        this.lastAttackedDinoTimer = 0;
      }
      if (this.lastAttackerDinoId === dino.id) {
        this.lastAttackerDinoId = null;
        this.lastAttackedPlayerTime = -Infinity;
      }
      if (this.playerTargetDinoId === dino.id) {
        this.playerTargetDinoId = null;
      }

      // Argentavis & Carcharodontosaurus tự hồi máu nhanh, Giga tăng Cuồng nộ, Thú ăn thịt tự thu xác & nhận XP!
      const attacker = attackerMountId ? this.getDinoById(attackerMountId) : undefined;
      if (attacker) {
        if (
          attacker.species === 'argentavis' ||
          attacker.species === 'carcharodontosaurus'
        ) {
          attacker.regenTimer = 6.0;
          store.pushNotice(
            `${attacker.displayName} kích hoạt Hồi máu nhanh sau khi hạ gục mục tiêu!`,
            'levelup'
          );
        }
        if (DINO_SPECIES[attacker.species].hasRage) {
          attacker.rage = Math.min(100, attacker.rage + 28);
        }
      }

      const baseXp =
        dino.species === 'evolution_giga'
          ? 600
          : dino.species === 'giganotosaurus' || dino.species === 'titanosaur'
          ? 120
          : dino.species === 'rex' ||
            dino.species === 'spinosaurus' ||
            dino.species === 'carcharodontosaurus' ||
            cfg.rarity === 'mythic'
          ? 65
          : cfg.sizeClass === 'large'
          ? 38
          : 22;
      const xpVal = dino.variant === 'alpha' ? baseXp * 3 : baseXp;

      if (cfg.isUltimateBoss) {
        store.grantSovereignVictoryRewards('Titan Chúa Tể (Hoang dã)');
        // Thưởng +25.000 XP cho toàn bộ thú thuần đồng hành trong bán kính 120m
        for (const ally of this.dinos) {
          if (
            ally.tamed &&
            ally.aiState !== 'dead' &&
            ally.position.distanceTo(dino.position) <= 120
          ) {
            this.grantDinoXp(ally, 25000);
          }
        }
        this.onSovereignDefeated?.('Titan Chúa Tể (Hoang dã)');
      } else if (dino.variant === 'alpha') {
        const droppedBalm = Math.random() < 0.6;
        const meatKey: ResourceItemKey = cfg.habitat === 'aquatic' ? 'raw_fish' : 'raw_meat';
        const alphaLoot: Partial<Record<ResourceItemKey, number>> = {
          alpha_trophy: 1,
          [meatKey]: 14,
          hide: 16,
          ...(droppedBalm ? { soothing_balm_x10: 1 } : {}),
        };
        store.addResources(alphaLoot, xpVal);
        store.pushNotice(
          droppedBalm
            ? `CHIẾN THẮNG ${dino.displayName}! +${xpVal} XP (x3), +1 Huy hiệu Alpha & ✨ RƠI +1 Thuốc Thuần Hóa x10!`
            : `CHIẾN THẮNG ${dino.displayName}! Nhận +${xpVal} XP (x3), +1 Huy hiệu Alpha & nhiều Thịt/Da!`,
          'levelup'
        );
      } else {
        store.gainXp(xpVal);
        store.pushNotice(
          `Đã hạ gục ${dino.displayName} (Cấp ${dino.level})! (+${xpVal} XP)`
        );
      }

      if (attacker) {
        this.grantDinoXp(attacker, Math.round(xpVal * 1.4));
        const attCfg = DINO_SPECIES[attacker.species];
        // Thú ăn thịt tự động gặm thu hoạch 1 phần Thịt sống & Da ngay khi kết liễu con mồi!
        if (attCfg.diet === 'carnivore' || attCfg.diet === 'piscivore') {
          const harvestMult = store.settings.multipliers.harvestRate;
          const sizeMult =
            cfg.sizeClass === 'large' ? 2.5 : cfg.sizeClass === 'medium' ? 1.6 : 1.0;
          const meatKey: ResourceItemKey =
            cfg.habitat === 'aquatic' ? 'raw_fish' : 'raw_meat';
          const autoGains: Partial<Record<ResourceItemKey, number>> = {
            [meatKey]: Math.max(2, Math.round((3 + Math.random() * 2) * sizeMult * harvestMult)),
            hide: Math.max(2, Math.round((2 + Math.random() * 2) * sizeMult * harvestMult)),
          };
          dino.corpseHarvestLeft = Math.max(1, dino.corpseHarvestLeft - 1);
          this.depositHarvestToMountOrPlayer(attacker, autoGains, 0, 12);
        }
      }
      return true;
    }

    // Kiểm tra bất tỉnh (Torpor đầy)
    if (
      dino.variant !== 'alpha' &&
      !cfg.torporImmune &&
      !cfg.untameable &&
      cfg.tameType === 'knockout' &&
      dino.aiState !== 'unconscious' &&
      dino.torpor >= dino.maxTorpor
    ) {
      dino.aiState = 'unconscious';
      dino.koShieldUntil = this.currentElapsed + 0.8;
      dino.isFlying = false;
      dino.isCurled = false;
      dino.isBolaTrapped = false;
      dino.bolaTimer = 0;
      dino.bearTrapTimer = 0;
      dino.poisonTimer = 0;
      dino.poisonTorporRemaining = 0;
      dino.bolaWrapMesh.visible = false;
      dino.tamingProgress = 0;
      this.handleWildDuelEnded(dino);
      if (this.lastAttackedDinoId === dino.id) {
        this.lastAttackedDinoId = null;
        this.lastAttackedDinoTimer = 0;
      }
      if (this.lastAttackerDinoId === dino.id) {
        this.lastAttackerDinoId = null;
        this.lastAttackedPlayerTime = -Infinity;
      }
      if (this.playerTargetDinoId === dino.id) {
        this.playerTargetDinoId = null;
      }
      store.pushNotice(
        `${dino.displayName} (Cấp ${dino.level}) đã bất tỉnh! Lại gần bấm [E] để thuần hóa.`,
        'levelup'
      );
      return true;
    }

    // Cơ chế Phase 3.6 + Evolution Giga: mặc định >= 75% bỏ chạy, riêng Evolution Giga chỉ bỏ chạy từ >= 97%!
    const fleeThreshold = cfg.torporFleeThreshold ?? 0.75;
    if (
      dino.variant !== 'alpha' &&
      cfg.tameType === 'knockout' &&
      dino.aiState !== 'unconscious' &&
      dino.torpor / dino.maxTorpor >= fleeThreshold
    ) {
      if (dino.aiState !== 'torpor_flee') {
        dino.aiState = 'torpor_flee';
        dino.wildTargetId = null;
        dino.aggroTargetType = 'none';
        store.pushNotice(
          `${dino.displayName} gần ngất và đang hoảng loạn bỏ chạy!`,
          'warning'
        );
      }
      return true;
    }

    // Phản ứng AI khi bị người chơi (hoặc thú thuần của người chơi) tấn công
    if (dino.aiState !== 'unconscious') {
      // Miễn nhiễm thù hận hoàn toàn khi 2 quái hoang đang đánh nhau:
      // Vẫn nhận HP/Torpor bình thường nhưng KHÔNG đổi mục tiêu sang người chơi và KHÔNG lưu thù sau trận!
      if (this.isInWildBrawl(dino)) {
        return true;
      }

      dino.releasePeaceTimer = 0;
      dino.corpseEatTimer = 0;
      if (cfg.behavior === 'passive') {
        dino.aiState = 'flee';
        dino.aggroTargetType = 'none';
        dino.wildTargetId = null;
        dino.wildFleeFromId = null;
        dino.fleeTimer = 8;
        if (cfg.canFly && !dino.isBolaTrapped) {
          dino.isFlying = true;
          dino.targetAltitude = Math.max(dino.position.y + 8, 16);
        }
      } else if (!dino.isCurled) {
        if (fromTamedAlly && attackerMountId) {
          dino.aggroTargetType = 'tamed_ally';
          dino.wildTargetId = attackerMountId;
        } else {
          dino.aggroTargetType = 'player';
          dino.wildTargetId = null;
        }
        dino.aiState = 'chase';
      }
    }

    return true;
  }

  /**
   * Ném Dây trói Bola trúng sinh vật:
   * - small / medium: khóa di chuyển 30s + quấn dây 3D quanh chân (miễn nhiễm lại 10s sau khi thoát).
   * - large: thông báo miễn nhiễm, gợi ý dựng bẫy trụ hoặc Bẫy gấu lớn.
   */
  public applyBolaHit(dinoId: string): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.aiState === 'dead') return false;

    const cfg = DINO_SPECIES[dino.species];
    const store = useGameStore.getState();

    if (dino.aiState === 'unconscious') {
      store.pushNotice(`${dino.displayName} đã bất tỉnh rồi!`);
      return false;
    }

    // Ở chế độ Co-op Client: gửi yêu cầu trói Bola lên Host (Authoritative)
    if (this.networkClientMode && this.onClientBolaHit) {
      if (cfg.sizeClass === 'large' || dino.variant === 'alpha') {
        store.pushNotice(
          'Quái quá lớn! Bola không có tác dụng — Hãy dựng bẫy trụ hoặc Bẫy gấu!',
          'warning'
        );
        return false;
      }
      this.onClientBolaHit(dinoId);
      this.spawnHitParticles(dino.position, 0xeab308);
      return true;
    }

    if (cfg.sizeClass === 'large' || dino.variant === 'alpha') {
      store.pushNotice(
        'Quái quá lớn! Bola không có tác dụng — Hãy dựng bẫy trụ hoặc Bẫy gấu!',
        'warning'
      );
      return false;
    }

    if (dino.isBolaTrapped) {
      store.pushNotice(`${dino.displayName} đang bị trói (${Math.ceil(dino.bolaTimer)}s)!`);
      return false;
    }

    if (dino.bolaImmuneTimer > 0) {
      store.pushNotice(
        `${dino.displayName} vừa thoát trói — chờ ${Math.ceil(dino.bolaImmuneTimer)}s để trói lại!`,
        'warning'
      );
      return false;
    }

    dino.isBolaTrapped = true;
    dino.bolaTimer = 30;
    dino.isFlying = false;
    dino.bolaWrapMesh.visible = true;
    this.spawnHitParticles(dino.position, 0xeab308);
    store.pushNotice(
      `Đã trói chặt ${dino.displayName} bằng Bola trong 30 giây!`,
      'levelup'
    );
    return true;
  }

  /**
   * Sử dụng 1 lọ Thuốc Thuần Hóa x10 (`soothing_balm_x10`) lên thú bất tỉnh hoặc thú thuần thụ động
   * -> gắn buff `tamingMultiplier = 10` giúp mọi lần cho ăn sau tăng tiến độ gấp 10 lần!
   */
  public applySoothingBalm(dinoId: string): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.tamed || dino.isUnclaimed || dino.aiState === 'dead') return false;

    const cfg = DINO_SPECIES[dino.species];
    const store = useGameStore.getState();

    if (dino.variant === 'alpha' || cfg.untameable) {
      store.pushNotice(
        cfg.isUltimateBoss
          ? `👑 ${dino.displayName} là Sinh Vật Tối Thượng — KHÔNG THỂ thuần hóa!`
          : `${dino.displayName} là biến thể Alpha — không thể thuần hóa!`,
        'warning'
      );
      return false;
    }

    const canUseOnDino = dino.aiState === 'unconscious' || cfg.tameType === 'passive';
    if (!canUseOnDino) {
      store.pushNotice(
        `Hãy đánh ngất ${dino.displayName} trước khi dùng Thuốc Thuần Hóa x10!`,
        'warning'
      );
      return false;
    }

    if (dino.tamingMultiplier >= 10) {
      store.pushNotice(
        `${dino.displayName} đã có ⚡ Hiệu ứng Thuần hóa x10 rồi!`,
        'default'
      );
      return false;
    }

    if (!store.consumeItemById('soothing_balm_x10', 1)) {
      store.pushNotice(
        'Bạn cần có Thuốc Thuần Hóa x10 (rơi 60% từ quái Alpha hoặc chế tại Engram Lv 35)!',
        'warning'
      );
      return false;
    }

    dino.tamingMultiplier = 10;
    this.spawnGoldenSparkles(dino.position, dino.actualHeight, dino.colliderRadius);
    store.pushNotice(
      `✨ Đã dùng Thuốc Thuần Hóa x10 lên ${dino.displayName}! Tốc độ thuần hóa tăng gấp 10 lần!`,
      'levelup'
    );
    this.onDinoBalmApplied?.(dino.id, 10);
    return true;
  }

  /**
   * Thuần thụ động (Titanosaur, Cat, Moschops, Phiomia, Ovis...): lại gần bấm E để đút thức ăn yêu thích.
   */
  public feedPassiveDino(dinoId: string): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.tamed || dino.isUnclaimed || dino.aiState === 'dead') return false;
    const cfg = DINO_SPECIES[dino.species];
    if (cfg.tameType !== 'passive' || cfg.untameable) return false;

    const store = useGameStore.getState();
    // Chặn thuần hóa thụ động nếu đã đạt giới hạn 50/50 (không trừ quả/thịt)
    if (this.isAtTamedLimit(this.localOwnerId)) {
      return false;
    }

    if (dino.passiveFeedCooldown > 0) {
      store.pushNotice(
        `${dino.displayName} đang tiêu hóa... chờ ${Math.ceil(dino.passiveFeedCooldown)}s để cho ăn tiếp!`
      );
      return false;
    }

    const foodToUse = cfg.acceptedFoods.find((f) => store.consumeItemById(f, 1));
    if (!foodToUse) {
      const names = cfg.acceptedFoods.map((f) => ITEMS[f].name).join(' hoặc ');
      store.pushNotice(
        `Cần có ${names} trong túi để đút cho ${dino.displayName}!`,
        'warning'
      );
      return false;
    }

    const baseGain = cfg.tamingPerFeedRange
      ? cfg.tamingPerFeedRange[0] +
        Math.random() * (cfg.tamingPerFeedRange[1] - cfg.tamingPerFeedRange[0])
      : cfg.tamingPerFeed;
    const balmMult = Math.max(1, dino.tamingMultiplier);
    const tameGain = baseGain * balmMult * store.settings.multipliers.tamingSpeed;
    dino.tamingProgress = Math.min(100, Number((dino.tamingProgress + tameGain).toFixed(1)));
    dino.passiveFeedCooldown = cfg.passiveFeedInterval ?? 1.6;
    this.spawnHitParticles(dino.position, balmMult >= 10 ? 0xfbbf24 : 0x34d399);

    if (dino.tamingProgress >= 100) {
      this.finalizeTaming(dino);
    } else {
      const cdText =
        dino.passiveFeedCooldown >= 10 ? ` • Nghỉ tiêu hóa ${Math.ceil(dino.passiveFeedCooldown)}s` : '';
      const x10Tag = balmMult >= 10 ? ' ⚡x10' : '';
      store.pushNotice(
        `Đã đút ${ITEMS[foodToUse].name} cho ${dino.displayName} (+${tameGain.toFixed(
          tameGain < 10 ? 1 : 0
        )}%${x10Tag} → ${Math.round(dino.tamingProgress)}%${cdText})`
      );
      this.onDinoTameProgress?.(
        dino.id,
        dino.tamingProgress,
        dino.passiveFeedCooldown,
        dino.tamingMultiplier
      );
    }
    return true;
  }

  public feedUnconsciousDino(
    dinoId: string,
    requestedCount = 1,
    preferredFoodId?: ItemId
  ): number {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.aiState !== 'unconscious' || dino.tamed) return 0;

    const req = Math.max(1, Math.floor(requestedCount));
    const cfg = DINO_SPECIES[dino.species];
    const store = useGameStore.getState();

    // Chặn thuần hóa gây mê nếu đã đạt giới hạn 50/50 (không trừ thức ăn)
    if (this.isAtTamedLimit(this.localOwnerId)) {
      return 0;
    }

    const balmMult = Math.max(1, dino.tamingMultiplier);
    const gainPerUnit = cfg.tamingPerFeed * balmMult * store.settings.multipliers.tamingSpeed;
    const remainingPct = Math.max(0.01, 100 - dino.tamingProgress);
    const maxNeededUnits = Math.max(1, Math.ceil(remainingPct / Math.max(0.01, gainPerUnit)));
    const targetUnits = Math.min(req, maxNeededUnits);

    const foodOrder =
      preferredFoodId && cfg.acceptedFoods.includes(preferredFoodId)
        ? [preferredFoodId, ...cfg.acceptedFoods.filter((f) => f !== preferredFoodId)]
        : cfg.acceptedFoods;

    let actualCount = 0;
    let firstUsedFood: ItemId | null = null;
    for (const foodId of foodOrder) {
      const left = targetUnits - actualCount;
      if (left <= 0) break;
      const owned = store.items
        .filter((it) => it.itemId === foodId)
        .reduce((sum, it) => sum + it.quantity, 0);
      const take = Math.min(left, owned);
      if (take > 0 && store.consumeItemById(foodId, take)) {
        if (!firstUsedFood) firstUsedFood = foodId;
        actualCount += take;
      }
    }

    if (actualCount <= 0 || !firstUsedFood) {
      const names = cfg.acceptedFoods.map((f) => ITEMS[f].name).join(' hoặc ');
      store.pushNotice(`Bạn cần có ${names} trong túi đồ!`, 'warning');
      return 0;
    }

    const totalGain = gainPerUnit * actualCount;
    dino.tamingProgress = Math.min(100, Number((dino.tamingProgress + totalGain).toFixed(1)));
    this.spawnHitParticles(dino.position, balmMult >= 10 ? 0xfbbf24 : 0x34d399);
    soundManager.playEat();
    store.requestAutoSave();

    if (dino.tamingProgress >= 100) {
      this.finalizeTaming(dino);
    } else {
      const x10Tag = balmMult >= 10 ? ' ⚡x10' : '';
      const countPrefix = actualCount > 1 ? `${actualCount}x ` : '';
      store.pushNotice(
        `Cho ${dino.displayName} ăn ${countPrefix}${ITEMS[firstUsedFood].name} (+${Math.round(
          totalGain
        )}%${x10Tag} → ${Math.round(dino.tamingProgress)}%)`
      );
      this.onDinoTameProgress?.(
        dino.id,
        dino.tamingProgress,
        dino.passiveFeedCooldown,
        dino.tamingMultiplier
      );
    }
    return actualCount;
  }

  private finalizeTaming(dino: DinoEntity): boolean {
    if (this.isAtTamedLimit(this.localOwnerId)) {
      dino.tamingProgress = Math.min(dino.tamingProgress, 99);
      return false;
    }
    const store = useGameStore.getState();
    const cfg = DINO_SPECIES[dino.species];
    dino.tamed = true;
    dino.baseTamedLevel = dino.level;
    dino.isUnclaimed = false;
    dino.ownerId = this.localOwnerId;
    dino.ownerName = this.localOwnerName;
    dino.releasePeaceTimer = 0;
    dino.tamingMultiplier = 1;
    dino.passiveFeedCooldown = 0;
    dino.lastCombatTime = -999;
    dino.foodRegenBoostRemaining = 0;
    dino.healPopupTimer = 0;
    dino.healPopupAccum = 0;
    dino.isRegeneratingHp = false;
    dino.regenBoosted = false;
    dino.aggroTargetType = 'none';
    dino.wildTargetId = null;
    dino.wildFleeFromId = null;
    dino.corpseEatTimer = 0;

    // Cân bằng HP sau thuần hóa (Giganotosaurus giảm còn 40%: Lv 1 50.000 -> 20.000 HP, áp dụng mọi cấp!)
    let balanceNote = '';
    if (cfg.tamedHpMultiplier && cfg.tamedHpMultiplier !== 1) {
      const wildMax = dino.maxHp;
      dino.maxHp = Math.max(100, Math.round(dino.maxHp * cfg.tamedHpMultiplier));
      balanceNote = ` • Cân bằng HP sau thuần: ${wildMax.toLocaleString(
        'vi-VN'
      )} → ${dino.maxHp.toLocaleString('vi-VN')} HP`;
    }

    dino.hp = dino.maxHp;
    dino.torpor = 0;
    dino.stamina = dino.maxStamina;
    dino.isCurled = false;
    dino.aiState = 'tamed_follow';
    dino.tamedPreference = 'tamed_follow';
    dino.isAutoForaging = false;
    dino.combatTargetId = null;
    store.markSpeciesTamed(dino.species);
    soundManager.playTameSuccess();
    store.gainXp(50);
    store.pushNotice(
      `THUẦN HÓA THÀNH CÔNG! ${dino.displayName} (Cấp ${dino.level}) đã thuộc về bạn (+50 XP)${balanceNote}`,
      'levelup'
    );
    this.onDinoTamed?.(this.serializeSingleDino(dino));
    return true;
  }

  public setLocalOwnerIdentity(ownerId: string, ownerName: string): void {
    const prevOwner = this.localOwnerId;
    this.localOwnerId = ownerId || 'local-player';
    this.localOwnerName = ownerName || 'Người sống sót';
    // Khi Host mở phòng Co-op (đổi từ 'local-player' sang peerId), đồng bộ quyền sở hữu đàn thú cũ của Host
    if (prevOwner !== this.localOwnerId) {
      for (let i = 0; i < this.dinos.length; i++) {
        const d = this.dinos[i];
        if (
          d.tamed &&
          !d.isUnclaimed &&
          (!d.ownerId || d.ownerId === prevOwner || d.ownerId === 'local-player')
        ) {
          d.ownerId = this.localOwnerId;
          d.ownerName = this.localOwnerName;
        }
      }
    }
  }

  /**
   * Hủy liên kết (Unclaim) thú đã thuần:
   * - Tự động cho xuống thú / tháo khỏi vai nếu đang cưỡi hoặc đeo vai.
   * - Tự động thu hồi Yên cưỡi + toàn bộ vật phẩm trong túi thú về túi người chơi.
   * - Chuyển sang trạng thái Vô chủ (`isUnclaimed = true`), đi lang thang tự do & không tấn công chủ cũ.
   */
  public unclaimDino(
    dinoId: string,
    playerPos: THREE.Vector3,
    onNeedDismount?: () => void
  ): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.tamed || dino.aiState === 'dead') return false;

    const store = useGameStore.getState();
    const cfg = DINO_SPECIES[dino.species];

    // 1. Nếu đang cưỡi con thú này -> tự động xuống thú an toàn trước
    if (dino.aiState === 'ridden' || store.ridingDinoId === dino.id) {
      if (onNeedDismount) {
        onNeedDismount();
      } else {
        this.stopRiding(dino.id);
        store.setRidingDino(null, null);
      }
    }

    // 2. Nếu đang đeo thú vai -> tự động tháo khỏi vai đặt xuống đất trước
    if (dino.aiState === 'shoulder' || store.shoulderPetId === dino.id) {
      const groundY = this.world.getTerrainHeight(playerPos.x + 1.2, playerPos.z + 0.6);
      dino.position.set(playerPos.x + 1.2, Math.max(groundY, 0.2), playerPos.z + 0.6);
      dino.group.position.copy(dino.position);
      dino.group.visible = true;
      store.setShoulderPet(null, null, null);
    }

    // 3. Tự động thu hồi Yên cưỡi & toàn bộ vật phẩm đang có trong túi thú về túi người chơi
    let recoveredSaddleName: string | null = null;
    const saddleToRecover = dino.equippedSaddle ?? cfg.saddleItemId ?? null;
    if (dino.hasSaddle && saddleToRecover && ITEMS[saddleToRecover]) {
      store.addInventoryItemSilent({
        uid: nextItemUid(saddleToRecover),
        itemId: saddleToRecover,
        quantity: 1,
      });
      recoveredSaddleName = ITEMS[saddleToRecover].name;
      dino.hasSaddle = false;
      dino.equippedSaddle = null;
      if (dino.saddleMesh) {
        dino.saddleMesh.visible = false;
      }
    }
    if (dino.boardedBoatId) {
      dino.boardedBoatId = null;
      this.onDinoLeaveBoat?.(dino.id);
    }

    let recoveredItemUnits = 0;
    if (dino.inventory.length > 0) {
      for (const it of dino.inventory) {
        store.addInventoryItemSilent({ ...it });
        recoveredItemUnits += it.quantity;
      }
      dino.inventory = [];
    }

    // 4. Chuyển sang trạng thái Vô chủ (isUnclaimed = true)
    dino.tamed = false;
    dino.isUnclaimed = true;
    dino.ownerId = null;
    dino.ownerName = null;
    dino.isAutoForaging = false;
    dino.forageAnchor = null;
    dino.forageTargetBushId = null;
    dino.forageGrazeTimer = 0;
    dino.forageSearchCooldown = 0;
    dino.forageBagFull = false;
    dino.combatTargetId = null;
    dino.aggroTargetType = 'none';
    dino.wildTargetId = null;
    dino.wildFleeFromId = null;
    dino.corpseEatTimer = 0;
    dino.aiState = 'wander';
    dino.tamedPreference = 'tamed_follow';
    dino.tamingProgress = 100;
    dino.torpor = 0;
    dino.isFlying = false;

    if (store.activeDinoModalId === dino.id) {
      store.closeDinoModal();
    }
    this.spawnHitParticles(dino.position, 0xfbbf24);

    if (recoveredSaddleName && recoveredItemUnits > 0) {
      store.pushNotice(
        `Đã hủy liên kết với ${dino.displayName} và thu hồi ${recoveredSaddleName} cùng ${recoveredItemUnits} vật phẩm!`,
        'warning'
      );
    } else if (recoveredSaddleName) {
      store.pushNotice(
        `Đã hủy liên kết với ${dino.displayName} và thu hồi ${recoveredSaddleName}`,
        'warning'
      );
    } else if (recoveredItemUnits > 0) {
      store.pushNotice(
        `Đã hủy liên kết với ${dino.displayName} và thu hồi ${recoveredItemUnits} vật phẩm từ túi thú`,
        'warning'
      );
    } else {
      store.pushNotice(
        `Đã hủy liên kết với ${dino.displayName} — thú chuyển sang trạng thái Vô chủ`,
        'warning'
      );
    }

    this.onDinoUnclaimed?.(this.serializeSingleDino(dino), false);
    return true;
  }

  /** Nhận nuôi (Claim) thú đang ở trạng thái Vô chủ (hỗ trợ chuyển giao thú trong Co-op) */
  public claimUnclaimedDino(
    dinoId: string,
    ownerId?: string,
    ownerName?: string
  ): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.isUnclaimed || dino.aiState === 'dead') return false;

    const finalOwnerId = ownerId || this.localOwnerId;
    const finalOwnerName = ownerName || this.localOwnerName;

    // Chặn Nhận nuôi (Claim) nếu người chơi đã đủ 50/50 khủng long
    if (
      this.isAtTamedLimit(
        finalOwnerId,
        `Đã đạt giới hạn ${MAX_TAMED_DINOS}/${MAX_TAMED_DINOS} khủng long! Hãy Hủy liên kết (Unclaim) 1 con trước khi nhận nuôi thêm.`
      )
    ) {
      return false;
    }

    dino.tamed = true;
    dino.baseTamedLevel = dino.level;
    dino.isUnclaimed = false;
    dino.ownerId = finalOwnerId;
    dino.ownerName = finalOwnerName;
    dino.releasePeaceTimer = 0;
    dino.tamingProgress = 100;
    dino.torpor = 0;
    dino.isAutoForaging = false;
    dino.combatTargetId = null;
    dino.tamedPreference = 'tamed_follow';
    dino.aiState = 'tamed_follow';

    const store = useGameStore.getState();
    store.markSpeciesTamed(dino.species);
    this.spawnHitParticles(dino.position, 0x34d399);
    store.pushNotice(
      `🤝 Đã nhận nuôi ${dino.displayName} (Cấp ${dino.level}) thành thú của bạn!`,
      'levelup'
    );

    this.onDinoClaimed?.(this.serializeSingleDino(dino), finalOwnerId, finalOwnerName);
    return true;
  }

  /** Thả hẳn thú Vô chủ về tự nhiên (hoang dã hoàn toàn, kèm 15 giây miễn truy đuổi chủ cũ) */
  public releaseUnclaimedToWild(dinoId: string): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.isUnclaimed || dino.aiState === 'dead') return false;

    dino.tamed = false;
    dino.isUnclaimed = false;
    dino.ownerId = null;
    dino.ownerName = null;
    dino.isAutoForaging = false;
    dino.forageAnchor = null;
    dino.forageTargetBushId = null;
    dino.forageGrazeTimer = 0;
    dino.forageBagFull = false;
    dino.combatTargetId = null;
    dino.tamingProgress = 0;
    dino.torpor = 0;
    dino.aiState = 'wander';
    dino.releasePeaceTimer = 15;

    const store = useGameStore.getState();
    store.closeDinoModal();
    this.spawnHitParticles(dino.position, 0x84cc16);
    store.pushNotice(
      `🌿 Đã thả ${dino.displayName} về tự nhiên (15 giây an toàn không tấn công bạn)!`,
      'default'
    );

    this.onDinoUnclaimed?.(this.serializeSingleDino(dino), true);
    return true;
  }

  public forceFeedNarcoberry(dinoId: string, requestedCount = 1): number {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.aiState !== 'unconscious' || dino.tamed) return 0;

    const req = Math.max(1, Math.floor(requestedCount));
    const store = useGameStore.getState();
    const missingTorpor = Math.max(0, dino.maxTorpor - dino.torpor);
    if (missingTorpor <= 0) {
      store.pushNotice(`Độ mê của ${dino.displayName} đã đầy!`);
      return 0;
    }

    const available = store.items
      .filter((it) => it.itemId === 'narcoberry')
      .reduce((sum, it) => sum + it.quantity, 0);
    const neededUnits = Math.max(1, Math.ceil(missingTorpor / 40));
    const actualCount = Math.min(req, available, neededUnits);
    if (actualCount <= 0 || !store.consumeItemById('narcoberry', actualCount)) {
      store.pushNotice('Không có Quả gây mê trong túi đồ!', 'warning');
      return 0;
    }

    const prevTorpor = dino.torpor;
    dino.torpor = Math.min(dino.maxTorpor, dino.torpor + 40 * actualCount);
    const added = Math.max(1, Math.round(dino.torpor - prevTorpor));
    this.spawnHitParticles(dino.position, 0xa855f7);
    soundManager.playEat();
    store.requestAutoSave();
    const countPrefix = actualCount > 1 ? `${actualCount}x ` : '';
    store.pushNotice(
      `Đã ép ăn ${countPrefix}Quả gây mê (+${added} Độ mê cho ${dino.displayName})`
    );
    return actualCount;
  }

  /** Ép thú bất tỉnh uống Thuốc độc gây mê (+80 Torpor mỗi liều) */
  public forceFeedNarcotic(dinoId: string, requestedCount = 1): number {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.aiState !== 'unconscious' || dino.tamed) return 0;

    const req = Math.max(1, Math.floor(requestedCount));
    const store = useGameStore.getState();
    const missingTorpor = Math.max(0, dino.maxTorpor - dino.torpor);
    if (missingTorpor <= 0) {
      store.pushNotice(`Độ mê của ${dino.displayName} đã đầy!`);
      return 0;
    }

    const available = store.items
      .filter((it) => it.itemId === 'poison_narcotic')
      .reduce((sum, it) => sum + it.quantity, 0);
    const neededUnits = Math.max(1, Math.ceil(missingTorpor / 80));
    const actualCount = Math.min(req, available, neededUnits);
    if (actualCount <= 0 || !store.consumeItemById('poison_narcotic', actualCount)) {
      store.pushNotice('Không có Thuốc độc gây mê trong túi đồ!', 'warning');
      return 0;
    }

    const prevTorpor = dino.torpor;
    dino.torpor = Math.min(dino.maxTorpor, dino.torpor + 80 * actualCount);
    const added = Math.max(1, Math.round(dino.torpor - prevTorpor));
    this.spawnHitParticles(dino.position, 0x4ade80);
    soundManager.playDrink();
    store.requestAutoSave();
    const countPrefix = actualCount > 1 ? `${actualCount}x ` : '';
    store.pushNotice(
      `Đã ép uống ${countPrefix}Thuốc độc gây mê (+${added} Độ mê cho ${dino.displayName})`,
      'levelup'
    );
    return actualCount;
  }

  /** Tìm cục Phân khủng long gần người chơi nhất trong bán kính maxDist (ưu tiên cục đang nhìn tới) */
  public findNearestPoop(
    playerPos: THREE.Vector3,
    maxDist = 3.5,
    camPos?: THREE.Vector3,
    lookDir?: THREE.Vector3
  ): PoopHint | null {
    let best: PoopHint | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < this.poops.length; i++) {
      const p = this.poops[i];
      const dx = p.position.x - playerPos.x;
      const dz = p.position.z - playerPos.z;
      const dy = p.position.y - playerPos.y;
      const d = Math.hypot(dx, dz);
      if (d > maxDist || Math.abs(dy) > 2.6) continue;
      let score = d;
      if (camPos && lookDir) {
        const vx = p.position.x - camPos.x;
        const vy = p.position.y + 0.12 - camPos.y;
        const vz = p.position.z - camPos.z;
        const vLen = Math.hypot(vx, vy, vz) || 1;
        const dot = (vx * lookDir.x + vy * lookDir.y + vz * lookDir.z) / vLen;
        if (dot > 0.78) {
          score -= 1.25 * dot;
        }
      }
      if (score < bestScore) {
        bestScore = score;
        best = { id: p.id, distance: Number(d.toFixed(1)) };
      }
    }
    return best;
  }

  /** Nhặt Phân khủng long từ mặt đất vào túi đồ */
  public collectPoop(poopId: string): boolean {
    const idx = this.poops.findIndex((p) => p.id === poopId);
    if (idx === -1) return false;
    const [poop] = this.poops.splice(idx, 1);
    this.spawnHitParticles(poop.position, 0x7c4a21);
    soundManager.playPickBush(poop.position);
    this.group.remove(poop.mesh);
    disposeObjectGroup(poop.mesh);
    useGameStore.getState().addResources({ dino_poop: 1 }, 4);
    return true;
  }

  /** Thu thập tọa độ phân khủng long đang hiển thị trong bán kính 18m để hiển thị 2 đốm hạt bay vòng */
  public collectNearbyPoopPositions(
    focusPos: THREE.Vector3,
    maxRadius: number,
    out: FecesFlyAnchor[]
  ): void {
    const maxSq = maxRadius * maxRadius;
    for (let i = 0; i < this.poops.length; i++) {
      const p = this.poops[i];
      if (!p.mesh.visible) continue;
      const dx = p.position.x - focusPos.x;
      const dz = p.position.z - focusPos.z;
      if (dx * dx + dz * dz <= maxSq) {
        out.push({ x: p.position.x, y: p.position.y - 0.1, z: p.position.z, phase: p.phase });
      }
    }
  }

  private spawnPoopBehind(dino: DinoEntity): void {
    const cfg = DINO_SPECIES[dino.species];
    const px = dino.position.x - Math.sin(dino.yaw) * (dino.colliderRadius + 0.55);
    const pz = dino.position.z - Math.cos(dino.yaw) * (dino.colliderRadius + 0.55);
    const py = this.world.getTerrainHeight(px, pz);
    if (py < this.world.waterLevel - 0.2) return;

    this.poopSeq += 1;
    const mesh = createDinoPoopMesh();
    const scale = cfg.sizeClass === 'large' ? 1.2 : cfg.sizeClass === 'medium' ? 1.0 : 0.85;
    mesh.scale.setScalar(scale);
    mesh.position.set(px, py + 0.01, pz);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = false;
        child.receiveShadow = false;
      }
    });
    this.group.add(mesh);

    this.poops.push({
      id: `poop-${this.poopSeq}`,
      mesh,
      position: new THREE.Vector3(px, py + 0.12, pz),
      life: POOP_LIFETIME,
      phase: Math.random() * Math.PI * 2,
    });
  }

  public feedTamedDino(
    dinoId: string,
    requestedCount = 1,
    preferredFoodId?: ItemId
  ): number {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.tamed || dino.aiState === 'dead') return 0;

    const req = Math.max(1, Math.floor(requestedCount));
    const cfg = DINO_SPECIES[dino.species];
    const store = useGameStore.getState();
    const missingHp = Math.max(0, dino.maxHp - dino.hp);
    if (missingHp <= 0) {
      store.pushNotice(`${dino.displayName} đã đầy máu!`);
      return 0;
    }

    const neededUnits = Math.max(1, Math.ceil(missingHp / 45));
    const targetUnits = Math.min(req, neededUnits);
    const foodOrder =
      preferredFoodId && cfg.acceptedFoods.includes(preferredFoodId)
        ? [preferredFoodId, ...cfg.acceptedFoods.filter((f) => f !== preferredFoodId)]
        : cfg.acceptedFoods;

    let actualCount = 0;
    let firstUsedFood: ItemId | null = null;
    for (const foodId of foodOrder) {
      const left = targetUnits - actualCount;
      if (left <= 0) break;
      const owned = store.items
        .filter((it) => it.itemId === foodId)
        .reduce((sum, it) => sum + it.quantity, 0);
      const take = Math.min(left, owned);
      if (take > 0 && store.consumeItemById(foodId, take)) {
        if (!firstUsedFood) firstUsedFood = foodId;
        actualCount += take;
      }
    }

    if (actualCount <= 0 || !firstUsedFood) {
      store.pushNotice(`Cần ${ITEMS[cfg.favoriteFood].name} để hồi máu!`, 'warning');
      return 0;
    }

    const prevHp = dino.hp;
    dino.hp = Math.min(dino.maxHp, dino.hp + 45 * actualCount);
    const healed = Math.max(1, Math.round(dino.hp - prevHp));
    this.spawnHitParticles(dino.position, 0x34d399);
    this.spawnHealPopup(dino.position, dino.actualHeight, healed, actualCount > 1);
    soundManager.playEat();
    store.requestAutoSave();
    const countPrefix = actualCount > 1 ? `${actualCount}x ` : '';
    store.pushNotice(
      `Đã cho ${dino.displayName} ăn ${countPrefix}${ITEMS[firstUsedFood].name} (hồi +${healed} Máu)`
    );
    this.onDinoStateChanged?.(this.serializeSingleDino(dino));
    return actualCount;
  }

  /** Điểm gọi dùng chung từ useItemBatch(..., targetDinoId) cho mọi thao tác cho thú ăn / gây mê hàng loạt */
  public useItemBatchOnDino(
    itemId: ItemId,
    requestedCount: number,
    dinoId: string
  ): number {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.aiState === 'dead') return 0;
    const cfg = DINO_SPECIES[dino.species];

    if (dino.aiState === 'unconscious' && !dino.tamed) {
      if (itemId === 'narcoberry') {
        return this.forceFeedNarcoberry(dinoId, requestedCount);
      }
      if (itemId === 'poison_narcotic') {
        return this.forceFeedNarcotic(dinoId, requestedCount);
      }
      if (cfg.acceptedFoods.includes(itemId)) {
        return this.feedUnconsciousDino(dinoId, requestedCount, itemId);
      }
      return 0;
    }

    if (dino.tamed && cfg.acceptedFoods.includes(itemId)) {
      return this.feedTamedDino(dinoId, requestedCount, itemId);
    }

    if (!dino.tamed && !dino.isUnclaimed && cfg.tameType === 'passive' && cfg.acceptedFoods.includes(itemId)) {
      return this.feedPassiveDino(dinoId) ? 1 : 0;
    }

    return 0;
  }

  public static formatBehaviorLabel(mode: TamedBehavior): string {
    if (mode === 'tamed_attack') return '⚔️ Tấn công';
    if (mode === 'tamed_stay') return '🛑 Đứng yên';
    return '👣 Đi theo';
  }

  public setTamedBehavior(dinoId: string, mode: TamedBehavior, silent = false): void {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.tamed || dino.aiState === 'ridden' || dino.aiState === 'shoulder') return;

    dino.tamedPreference = mode;
    dino.aiState = mode;
    dino.combatTargetId = null;

    // Tự động tắt Tự tìm hoa quả khi chuyển sang 'tamed_follow' hoặc 'tamed_attack'
    if (mode === 'tamed_follow' || mode === 'tamed_attack') {
      dino.isAutoForaging = false;
      dino.forageTargetBushId = null;
      dino.forageGrazeTimer = 0;
      dino.forageSearchCooldown = 0;
    }

    if (!silent) {
      useGameStore
        .getState()
        .pushNotice(
          mode === 'tamed_attack'
            ? `${dino.displayName}: ⚔️ Tấn công (Hộ vệ & đánh mục tiêu bạn nhắm/đánh)`
            : mode === 'tamed_follow'
            ? `${dino.displayName}: 👣 Đi theo bạn`
            : `${dino.displayName}: 🛑 Đứng yên tại chỗ`,
          mode === 'tamed_attack' ? 'levelup' : 'default'
        );
    }

    this.onDinoStateChanged?.(this.serializeSingleDino(dino));
  }

  public setFollowDistance(dinoId: string, distance: FollowDistanceMode): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.tamed || dino.aiState === 'dead') return false;
    dino.followDistance = distance;
    dino.isFollowingActive = false;

    const label = distance === 'near' ? 'Gần' : distance === 'far' ? 'Xa' : 'Vừa';
    const store = useGameStore.getState();
    store.pushNotice(`📏 Khoảng cách đi theo của ${dino.displayName}: ${label}`);
    if (store.activeDinoModalId === dino.id && store.activeDinoSnapshot?.id === dino.id) {
      store.setActiveDinoSnapshot({ ...store.activeDinoSnapshot, followDistance: distance });
    }
    this.onDinoStateChanged?.(this.serializeSingleDino(dino));
    return true;
  }

  public setAutoForaging(dinoId: string, enabled: boolean): void {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.tamed || dino.aiState === 'ridden' || dino.aiState === 'shoulder') return;
    const cfg = DINO_SPECIES[dino.species];
    if (!cfg.canAutoForage) return;

    dino.isAutoForaging = enabled;
    dino.forageTargetBushId = null;
    dino.forageGrazeTimer = 0;
    dino.forageSearchCooldown = 0;

    if (enabled) {
      // Neo quanh vị trí hiện tại ở chế độ Đứng yên + Tự tìm hoa quả để không chạy đi theo/tấn công
      dino.tamedPreference = 'tamed_stay';
      dino.aiState = 'tamed_stay';
      dino.combatTargetId = null;
      dino.forageAnchor = { x: dino.position.x, z: dino.position.z };
      dino.forageBagFull = this.isDinoForageBagFull(dino);
      useGameStore
        .getState()
        .pushNotice(
          `🌾 ${dino.displayName} đã bật Tự tìm hoa quả quanh đây (bán kính 35m)!`,
          'levelup'
        );
    } else {
      dino.forageBagFull = this.isDinoForageBagFull(dino);
      useGameStore
        .getState()
        .pushNotice(`${dino.displayName} đã tắt Tự tìm hoa quả.`);
    }

    this.onDinoStateChanged?.(this.serializeSingleDino(dino));
  }

  /**
   * Huýt sáo ra lệnh nhanh (Phím T trên PC / Nút Huýt sáo trên Mobile):
   * Xoay vòng 3 chế độ: Đi theo -> Đứng yên -> Tấn công -> Đi theo.
   * Ưu tiên thú đã thuần đang nhìn vào (trong 25m); nếu không có thì ra lệnh cho toàn bộ thú đã thuần trong 20m.
   */
  public whistleCycleBehavior(playerPos: THREE.Vector3, aimedDinoId: string | null): void {
    const nextMap: Record<TamedBehavior, TamedBehavior> = {
      tamed_follow: 'tamed_stay',
      tamed_stay: 'tamed_attack',
      tamed_attack: 'tamed_follow',
    };
    const store = useGameStore.getState();

    // 1. Nếu đang nhìn thẳng vào 1 con thú đã thuần trong 25m -> đổi nhanh riêng con đó
    if (aimedDinoId) {
      const aimed = this.getDinoById(aimedDinoId);
      if (
        aimed &&
        aimed.tamed &&
        aimed.aiState !== 'dead' &&
        aimed.aiState !== 'ridden' &&
        aimed.aiState !== 'shoulder' &&
        aimed.position.distanceTo(playerPos) <= 25
      ) {
        const nextMode = nextMap[aimed.tamedPreference];
        this.setTamedBehavior(aimed.id, nextMode, true);
        store.pushNotice(
          `📯 Huýt sáo [${aimed.displayName}] → ${DinoManager.formatBehaviorLabel(nextMode)}`,
          nextMode === 'tamed_attack' ? 'levelup' : 'default'
        );
        return;
      }
    }

    // 2. Ra lệnh cho toàn bộ thú đã thuần trong bán kính 20 đơn vị
    const nearby: Array<{ dino: DinoEntity; dist: number }> = [];
    for (const d of this.dinos) {
      if (
        !this.isOwnedByPlayer(d) ||
        d.aiState === 'ridden' ||
        d.aiState === 'shoulder'
      ) {
        continue;
      }
      const dist = d.position.distanceTo(playerPos);
      if (dist <= 20) {
        nearby.push({ dino: d, dist });
      }
    }

    if (nearby.length === 0) {
      store.pushNotice('📯 Không có thú đã thuần nào trong bán kính 20m để ra lệnh!', 'warning');
      return;
    }

    nearby.sort((a, b) => a.dist - b.dist);
    const nextMode = nextMap[nearby[0].dino.tamedPreference];
    for (const entry of nearby) {
      this.setTamedBehavior(entry.dino.id, nextMode, true);
    }

    const label = DinoManager.formatBehaviorLabel(nextMode);
    store.pushNotice(
      nearby.length === 1
        ? `📯 Huýt sáo [${nearby[0].dino.displayName}] → ${label}`
        : `📯 Huýt sáo (${nearby.length} thú quanh đây) → ${label}`,
      nextMode === 'tamed_attack' ? 'levelup' : 'default'
    );
  }

  /** Chỉ số Giáp (Armor) từ Yên cưỡi đang lắp trên thú */
  public getDinoSaddleArmor(dino: DinoEntity): number {
    if (!dino.hasSaddle) return 0;
    const saddleId = dino.equippedSaddle ?? DINO_SPECIES[dino.species].saddleItemId ?? null;
    if (!saddleId) return 0;
    return ITEMS[saddleId]?.armor ?? 0;
  }

  /** Tính sát thương thực tế sau khi giảm bởi Giáp yên của thú */
  public applySaddleArmorMitigation(
    dino: DinoEntity,
    rawDamage: number
  ): { finalDamage: number; blocked: number; armor: number } {
    const armor = this.getDinoSaddleArmor(dino);
    if (armor <= 0 || rawDamage <= 0) {
      return { finalDamage: rawDamage, blocked: 0, armor: 0 };
    }
    const finalDamage = Math.max(1, Math.round(rawDamage * (100 / (100 + armor * 1.5))));
    return {
      finalDamage,
      blocked: Math.max(0, rawDamage - finalDamage),
      armor,
    };
  }

  /** Tìm các thú thuần của người chơi đứng quanh thuyền (<= maxDist) sẵn sàng lên boong vượt biển */
  public getTamedBoardingCandidates(boatPos: THREE.Vector3, maxDist: number): DinoEntity[] {
    const out: Array<{ dino: DinoEntity; dist: number }> = [];
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (!this.isOwnedByPlayer(d)) continue;
      if (d.boardedBoatId) continue;
      if (d.aiState !== 'tamed_follow' && d.aiState !== 'tamed_attack') continue;
      const cfg = DINO_SPECIES[d.species];
      if (cfg.habitat === 'aquatic') continue;
      const dist = Math.hypot(d.position.x - boatPos.x, d.position.z - boatPos.z);
      if (dist <= maxDist) {
        out.push({ dino: d, dist });
      }
    }
    out.sort((a, b) => a.dist - b.dist);
    return out.map((entry) => entry.dino);
  }

  public equipSaddle(dinoId: string): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.tamed) return false;
    const cfg = DINO_SPECIES[dino.species];
    if (!cfg.canMount || !cfg.saddleItemId || dino.hasSaddle) return false;

    const store = useGameStore.getState();
    const accepted = getAcceptedSaddleIds(dino.species, cfg.saddleItemId);
    let consumedId: SaddleItemKey | null = null;
    for (const sid of accepted) {
      if (store.consumeItemById(sid, 1)) {
        consumedId = sid;
        break;
      }
    }

    if (!consumedId) {
      store.pushNotice(`Chưa có ${ITEMS[cfg.saddleItemId].name} trong túi đồ!`, 'warning');
      return false;
    }

    dino.hasSaddle = true;
    dino.equippedSaddle = consumedId;
    if (dino.saddleMesh) {
      dino.saddleMesh.visible = true;
    }
    const saddleDef = ITEMS[consumedId];
    const armorText = saddleDef.armor ? ` (+${saddleDef.armor} Giáp)` : '';
    store.pushNotice(
      `🛡️ Đã lắp ${saddleDef.name}${armorText} cho ${dino.displayName}!`,
      'levelup'
    );
    if (store.activeDinoModalId === dino.id && store.activeDinoSnapshot?.id === dino.id) {
      store.setActiveDinoSnapshot({
        ...store.activeDinoSnapshot,
        hasSaddle: true,
        equippedSaddle: consumedId,
        saddleArmor: saddleDef.armor ?? 0,
      });
    }
    this.onDinoStateChanged?.(this.serializeSingleDino(dino));
    return true;
  }

  // Chuyển đồ từ Túi người chơi -> Túi thú (hưởng cơ chế giảm trọng lượng chuẩn ARK)
  public transferToDino(dinoId: string, playerItemUid: string): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.tamed) return false;

    const store = useGameStore.getState();
    const extracted = store.extractItemFromPlayer(playerItemUid);
    if (!extracted) return false;

    const def = ITEMS[extracted.itemId];
    const spoilMax = getItemSpoilTime(extracted.itemId);
    if (def.stackable) {
      const existing = dino.inventory.find((it) => it.itemId === extracted.itemId);
      if (existing) {
        existing.quantity += extracted.quantity;
        // Gộp chồng thông minh: giữ nguyên spoilRemaining hiện tại của chồng thịt trong túi thú
        if (spoilMax !== undefined && existing.spoilRemaining === undefined) {
          existing.spoilRemaining = Math.min(spoilMax, extracted.spoilRemaining ?? spoilMax);
        }
      } else {
        dino.inventory.push({
          ...extracted,
          ...(spoilMax !== undefined
            ? { spoilRemaining: Math.min(spoilMax, extracted.spoilRemaining ?? spoilMax) }
            : {}),
        });
      }
    } else {
      dino.inventory.push(extracted);
    }

    dino.forageBagFull = this.isDinoForageBagFull(dino);
    const reduction = DINO_SPECIES[dino.species].weightReductions[extracted.itemId];
    const note = reduction
      ? ` (giảm ${Math.round(reduction * 100)}% trọng lượng!)`
      : '';
    store.pushNotice(`Đã chuyển ${def.name} x${extracted.quantity} vào ${dino.displayName}${note}`);
    this.onDinoStateChanged?.(this.serializeSingleDino(dino));
    return true;
  }

  // Lấy 1 vật phẩm từ Túi thú -> Túi người chơi
  public transferFromDino(dinoId: string, dinoItemUid: string): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.tamed) return false;

    const idx = dino.inventory.findIndex((it) => it.uid === dinoItemUid);
    if (idx === -1) return false;

    const [taken] = dino.inventory.splice(idx, 1);
    dino.forageBagFull = this.isDinoForageBagFull(dino);
    const store = useGameStore.getState();
    store.addInventoryItemSilent(taken);
    store.pushNotice(`Đã lấy ${ITEMS[taken.itemId].name} x${taken.quantity} về túi đồ`);
    this.onDinoStateChanged?.(this.serializeSingleDino(dino));
    return true;
  }

  /**
   * Lấy toàn bộ vật phẩm từ túi của thú về túi người chơi theo sức chứa trọng lượng cho phép.
   */
  public transferAllFromDino(dinoId: string): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.tamed || dino.inventory.length === 0) return false;

    const store = useGameStore.getState();
    const shoulderMult = store.shoulderPetSpecies
      ? DINO_SPECIES[store.shoulderPetSpecies]?.shoulderWeightMult ?? 1.0
      : 1.0;

    let remainingCap = Math.max(0, store.stats.maxWeight - store.getPlayerWeight());
    if (remainingCap <= 0.01) {
      store.pushNotice(
        'Túi đồ của bạn đã đạt giới hạn trọng lượng! Hãy cất bớt đồ trước khi lấy thêm.',
        'warning'
      );
      return false;
    }

    let movedUnits = 0;
    let partialStop = false;
    const leftover: InventoryItem[] = [];

    for (let i = 0; i < dino.inventory.length; i++) {
      const it = dino.inventory[i];
      const def = ITEMS[it.itemId];
      const unitWeight = Math.max(0.01, def.weight * shoulderMult);
      const totalWeight = unitWeight * it.quantity;

      if (totalWeight <= remainingCap + 0.001) {
        store.addInventoryItemSilent({ ...it });
        remainingCap = Math.max(0, remainingCap - totalWeight);
        movedUnits += it.quantity;
      } else if (def.stackable) {
        const canTake = Math.floor((remainingCap + 0.001) / unitWeight);
        if (canTake > 0) {
          store.addInventoryItemSilent({
            ...it,
            uid: nextItemUid(it.itemId),
            quantity: canTake,
          });
          remainingCap = Math.max(0, remainingCap - canTake * unitWeight);
          movedUnits += canTake;
          leftover.push({ ...it, quantity: it.quantity - canTake });
        } else {
          leftover.push(it);
        }
        partialStop = true;
      } else {
        leftover.push(it);
        partialStop = true;
      }
    }

    dino.inventory = leftover;
    dino.forageBagFull = this.isDinoForageBagFull(dino);

    if (movedUnits <= 0) {
      store.pushNotice(
        'Không đủ sức chứa trọng lượng trong túi để lấy thêm vật phẩm!',
        'warning'
      );
      return false;
    }

    if (partialStop && leftover.length > 0) {
      store.pushNotice(
        `Đã lấy ${movedUnits} vật phẩm từ ${dino.displayName} (túi bạn đã đầy sức chứa).`,
        'warning'
      );
    } else {
      store.pushNotice(
        `Đã lấy toàn bộ ${movedUnits} vật phẩm từ ${dino.displayName} về túi!`,
        'levelup'
      );
    }

    this.onDinoStateChanged?.(this.serializeSingleDino(dino));
    return true;
  }

  // Đeo Mèo (Cat) lên vai người chơi -> giảm 50% trọng lượng đồ mang theo
  public equipShoulderPet(dinoId: string): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || !dino.tamed) return false;
    const cfg = DINO_SPECIES[dino.species];
    if (!cfg.isShoulderPet) return false;

    const store = useGameStore.getState();
    if (store.shoulderPetId && store.shoulderPetId !== dinoId) {
      this.releaseShoulderPet(store.shoulderPetId, dino.position);
    }

    dino.aiState = 'shoulder';
    if (dino.boardedBoatId) {
      dino.boardedBoatId = null;
      this.onDinoLeaveBoat?.(dino.id);
    }
    dino.group.visible = false; // Hiển thị model thú vai trực tiếp trên vai nhân vật
    store.setShoulderPet(dino.id, dino.displayName, dino.species);
    store.closeDinoModal();
    store.pushNotice(
      `Đã đeo ${dino.displayName} lên vai! (${cfg.specialAbility})`,
      'levelup'
    );
    return true;
  }

  public releaseShoulderPet(dinoId: string, dropPos: THREE.Vector3): void {
    const dino = this.getDinoById(dinoId);
    if (dino) {
      const groundY = this.world.getTerrainHeight(dropPos.x + 1.2, dropPos.z + 0.6);
      dino.position.set(dropPos.x + 1.2, Math.max(groundY, 0.2), dropPos.z + 0.6);
      dino.aiState = 'tamed_follow';
      dino.tamedPreference = 'tamed_follow';
      dino.isAutoForaging = false;
      dino.combatTargetId = null;
      dino.group.position.copy(dino.position);
      dino.group.visible = true;
    }
    const store = useGameStore.getState();
    store.setShoulderPet(null, null, null);
    store.pushNotice('Đã thả thú cưng từ vai xuống đất');
  }

  // Argentavis / Quetzal / Rhyniognatha cắp & thả thú nhỏ/vừa hoặc Ankylosaurus/Doedicurus (Phím C)
  public toggleCarryDino(carrierId: string): boolean {
    const carrier = this.getDinoById(carrierId);
    if (!carrier || !DINO_SPECIES[carrier.species].canCarry || carrier.aiState !== 'ridden') {
      return false;
    }

    const store = useGameStore.getState();

    // Nếu đang cắp -> thả xuống an toàn
    if (carrier.carriedDinoId) {
      const passenger = this.getDinoById(carrier.carriedDinoId);
      carrier.carriedDinoId = null;
      if (passenger) {
        passenger.carriedByDinoId = null;
        const groundY = this.world.getTerrainHeight(carrier.position.x, carrier.position.z);
        passenger.position.set(carrier.position.x, Math.max(groundY, 0.2), carrier.position.z);
        passenger.aiState = passenger.tamed ? passenger.tamedPreference : 'wander';
        passenger.group.position.copy(passenger.position);
        store.pushNotice(`${carrier.displayName} đã thả ${passenger.displayName} xuống đất`);
      }
      return true;
    }

    // Tìm thú phù hợp trong bán kính 8.5m để cắp lên
    let best: DinoEntity | null = null;
    let bestDist = 8.5;

    for (const candidate of this.dinos) {
      if (candidate.id === carrier.id) continue;
      const cCfg = DINO_SPECIES[candidate.species];
      const canGrab =
        cCfg.sizeClass === 'small' ||
        cCfg.sizeClass === 'medium' ||
        candidate.species === 'ankylosaurus' ||
        candidate.species === 'doedicurus';
      if (!canGrab) continue;
      if (
        candidate.aiState === 'dead' ||
        candidate.aiState === 'ridden' ||
        candidate.aiState === 'carried' ||
        candidate.aiState === 'shoulder'
      ) {
        continue;
      }

      const dist = candidate.position.distanceTo(carrier.position);
      if (dist <= bestDist) {
        bestDist = dist;
        best = candidate;
      }
    }

    if (!best) {
      store.pushNotice('Bay lại gần thú nhỏ/vừa hoặc Anky/Doed để cắp!', 'warning');
      return false;
    }

    carrier.carriedDinoId = best.id;
    best.carriedByDinoId = carrier.id;
    best.aiState = 'carried';
    store.pushNotice(`${carrier.displayName} đã cắp ${best.displayName}! Bấm [C] để thả.`, 'levelup');
    return true;
  }

  public startRiding(dinoId: string): DinoEntity | null {
    const dino = this.getDinoById(dinoId);
    const store = useGameStore.getState();
    if (!dino || !dino.tamed || dino.aiState === 'dead') return null;
    const cfg = DINO_SPECIES[dino.species];
    if (!cfg.canMount) {
      store.pushNotice(`${dino.displayName} là thú đồng hành — không thể cưỡi được!`, 'warning');
      return null;
    }
    if (cfg.saddleItemId && !dino.hasSaddle) {
      store.pushNotice(
        `Cần lắp ${ITEMS[cfg.saddleItemId].name} trước khi cưỡi ${dino.displayName}!`,
        'warning'
      );
      return null;
    }
    dino.aiState = 'ridden';
    if (dino.boardedBoatId) {
      dino.boardedBoatId = null;
      this.onDinoLeaveBoat?.(dino.id);
    }
    dino.isCurled = false;
    dino.combatTargetId = null;
    dino.forageTargetBushId = null;
    dino.forageGrazeTimer = 0;
    dino.velocityY = 0;
    return dino;
  }

  public stopRiding(dinoId: string): void {
    const dino = this.getDinoById(dinoId);
    if (!dino) return;
    // Nếu Argentavis đang cắp thú thì thả luôn khi xuống
    if (dino.carriedDinoId) {
      this.toggleCarryDino(dino.id);
    }
    dino.isFlying = false;
    dino.aiState = dino.tamedPreference;
  }

  /** Thu thú đã thuần vào Cầu Cryopod (Lv 50) lưu trọn vẹn loài, cấp độ, HP, yên & túi đồ */
  public captureDinoInCryopod(dinoId: string): boolean {
    const idx = this.dinos.findIndex((d) => d.id === dinoId);
    if (idx === -1) return false;
    const dino = this.dinos[idx];
    const store = useGameStore.getState();

    if (!dino.tamed || dino.aiState === 'dead' || dino.aiState === 'ridden' || dino.aiState === 'shoulder') {
      store.pushNotice('Chỉ có thể thu sinh vật đã thuần hóa đang ở gần vào Cầu Cryopod!', 'warning');
      return false;
    }

    if (!store.consumeItemById('cryopod', 1)) {
      store.pushNotice('Bạn cần Cầu Cryopod rỗng để thu thú!', 'warning');
      return false;
    }

    const cryoData: CryopodDinoData = {
      species: dino.species,
      variant: dino.variant,
      name: dino.name,
      displayName: dino.displayName,
      level: dino.level,
      hp: Math.ceil(dino.hp),
      maxHp: dino.maxHp,
      stamina: Math.ceil(dino.stamina),
      maxStamina: dino.maxStamina,
      maxWeight: dino.maxWeight,
      hasSaddle: dino.hasSaddle,
      equippedSaddle: dino.equippedSaddle,
      tamedPreference: dino.tamedPreference,
      followDistance: dino.followDistance,
      isAutoForaging: dino.isAutoForaging,
      forageAnchor: dino.forageAnchor ? { ...dino.forageAnchor } : null,
      inventory: dino.inventory.map((it) => ({ ...it })),
    };

    if (dino.boardedBoatId) {
      dino.boardedBoatId = null;
      this.onDinoLeaveBoat?.(dino.id);
    }
    this.spawnHitParticles(dino.position, 0x38bdf8);
    this.group.remove(dino.group);
    disposeObjectGroup(dino.group);
    this.dinos.splice(idx, 1);

    store.addCryopodFilledItem(cryoData);
    store.setInteractableDino(null);
    store.pushNotice(
      `Đã thu ${cryoData.displayName} (Cấp ${cryoData.level}) vào Cầu Cryopod!`,
      'levelup'
    );
    return true;
  }

  /** Thả sinh vật từ Cầu Cryopod ra ngay trước mặt người chơi */
  public releaseDinoFromCryopod(
    cryoData: CryopodDinoData,
    spawnPos: THREE.Vector3,
    yaw: number
  ): boolean {
    // Chặn thả từ Cầu Cryopod nếu đã đạt giới hạn 50/50 (giữ nguyên Cầu Cryopod không bị mất!)
    if (
      this.isAtTamedLimit(
        this.localOwnerId,
        `Đã đạt giới hạn ${MAX_TAMED_DINOS}/${MAX_TAMED_DINOS} khủng long! Hãy Hủy liên kết (Unclaim) 1 con trước khi thả thú từ Cầu Cryopod.`
      )
    ) {
      return false;
    }

    const spawned = this.spawnDinoAt(
      cryoData.species,
      spawnPos.x,
      spawnPos.y,
      spawnPos.z,
      cryoData.level,
      cryoData.variant
    );
    spawned.level = cryoData.level;
    spawned.name = cryoData.name;
    spawned.displayName = cryoData.displayName;
    spawned.maxHp = cryoData.maxHp;
    spawned.hp = Math.max(1, Math.min(cryoData.maxHp, cryoData.hp));
    spawned.maxStamina = cryoData.maxStamina;
    spawned.stamina = Math.min(cryoData.maxStamina, cryoData.stamina);
    spawned.maxWeight = cryoData.maxWeight;
    spawned.tamed = true;
    spawned.isUnclaimed = false;
    spawned.ownerId = this.localOwnerId;
    spawned.ownerName = this.localOwnerName;
    spawned.tamingProgress = 100;
    spawned.hasSaddle = cryoData.hasSaddle;
    spawned.equippedSaddle = cryoData.hasSaddle
      ? cryoData.equippedSaddle ?? DINO_SPECIES[cryoData.species].saddleItemId ?? null
      : null;
    if (spawned.saddleMesh) {
      spawned.saddleMesh.visible = cryoData.hasSaddle;
    }
    const rawCryoPref = cryoData.tamedPreference as string;
    const cryoPref: TamedBehavior =
      rawCryoPref === 'tamed_attack'
        ? 'tamed_attack'
        : rawCryoPref === 'tamed_stay' || rawCryoPref === 'tamed_forage'
        ? 'tamed_stay'
        : 'tamed_follow';
    const cryoForaging =
      Boolean(DINO_SPECIES[cryoData.species].canAutoForage) &&
      (Boolean(cryoData.isAutoForaging) || rawCryoPref === 'tamed_forage') &&
      cryoPref === 'tamed_stay';
    spawned.tamedPreference = cryoPref;
    spawned.followDistance =
      cryoData.followDistance === 'near' || cryoData.followDistance === 'far'
        ? cryoData.followDistance
        : 'medium';
    spawned.aiState = cryoPref;
    spawned.isAutoForaging = cryoForaging;
    spawned.combatTargetId = null;
    spawned.forageAnchor = cryoForaging
      ? { x: spawnPos.x, z: spawnPos.z }
      : cryoData.forageAnchor
      ? { ...cryoData.forageAnchor }
      : null;
    spawned.inventory = cryoData.inventory.map((it) => ({ ...it }));
    spawned.forageBagFull = this.isDinoForageBagFull(spawned);
    spawned.yaw = yaw;
    spawned.group.rotation.y = yaw;
    spawned.group.position.copy(spawnPos);

    this.spawnHitParticles(spawnPos, 0x34d399);
    const store = useGameStore.getState();
    store.markSpeciesTamed(cryoData.species);
    store.pushNotice(
      `Đã thả ${cryoData.displayName} (Cấp ${cryoData.level}) ra khỏi Cầu Cryopod!`,
      'levelup'
    );
    this.onDinoTamed?.(this.serializeSingleDino(spawned));
    return true;
  }

  /** Hồi chiêu tấn công khi cưỡi theo kích cỡ loài: 0.6s (nhỏ/nhanh), 0.72s (Evolution Giga), 0.9s (Trike/Theri/lớn), 1.1s (Rex/Spino/Giga/Apex) */
  public getMountAttackCooldown(species: DinoSpecies): number {
    if (species === 'evolution_giga') {
      return 0.72;
    }
    const cfg = DINO_SPECIES[species];
    if (
      species === 'rex' ||
      species === 'spinosaurus' ||
      species === 'giganotosaurus' ||
      species === 'carcharodontosaurus' ||
      species === 'brontosaurus' ||
      species === 'dreadnoughtus' ||
      species === 'mosasaurus' ||
      species === 'tusoteuthis' ||
      cfg.category === 'dragontopia' ||
      cfg.archetype === 'dragon' ||
      cfg.archetype === 'sauropod'
    ) {
      return 1.1;
    }
    if (cfg.sizeClass === 'large') {
      return 0.9;
    }
    return 0.6;
  }

  /** Stamina tiêu hao mỗi cú đánh khi cưỡi (5–8 Stamina theo kích cỡ) */
  public getMountAttackStaminaCost(species: DinoSpecies): number {
    const cd = this.getMountAttackCooldown(species);
    if (cd >= 1.1) return 8;
    if (cd >= 0.9) return 6.5;
    return 5;
  }

  private grantDinoXp(dino: DinoEntity, amount: number): void {
    const maxTamedLevel = (dino.baseTamedLevel || dino.level) + 60;
    if (!dino.tamed || amount <= 0 || dino.level >= maxTamedLevel) return;
    const xpMult = useGameStore.getState().settings.multipliers.xpMultiplier;
    dino.xp += Math.round(amount * xpMult);
    let leveledUp = false;
    while (dino.level < maxTamedLevel) {
      const needed = Math.floor(35 * Math.pow(dino.level, 1.25));
      if (dino.xp < needed) break;
      dino.xp -= needed;
      dino.level += 1;
      const cfg = DINO_SPECIES[dino.species];
      const hpGain = Math.max(12, Math.round(cfg.baseHp * 0.04));
      dino.maxHp += hpGain;
      dino.hp = Math.min(dino.maxHp, dino.hp + hpGain);
      dino.maxStamina += 10;
      dino.stamina = Math.min(dino.maxStamina, dino.stamina + 10);
      dino.maxWeight += 15;
      leveledUp = true;
    }
    if (leveledUp) {
      const gainedBonus = Math.max(0, dino.level - (dino.baseTamedLevel || dino.level));
      this.spawnHitParticles(dino.position, 0xfacc15);
      useGameStore
        .getState()
        .pushNotice(
          `🦖 ${dino.displayName} LÊN CẤP ${dino.level} (+${gainedBonus}/60 cấp luyện)! (+Máu, +Thể lực, +Sức mang, +Sát thương)`,
          'levelup'
        );
      this.onDinoStateChanged?.(this.serializeSingleDino(dino));
    }
  }

  private depositHarvestToMountOrPlayer(
    mount: DinoEntity,
    gains: Partial<Record<ResourceItemKey, number>>,
    playerXp: number,
    mountXp: number
  ): void {
    const store = useGameStore.getState();
    const cfg = DINO_SPECIES[mount.species];
    const overflow: Partial<Record<ResourceItemKey, number>> = {};
    const addedToMountSummary: string[] = [];

    let remainingCap = Math.max(0, mount.maxWeight - this.getDinoWeight(mount));

    (Object.keys(gains) as ResourceItemKey[]).forEach((key) => {
      const qty = gains[key] ?? 0;
      if (qty <= 0) return;
      const def = ITEMS[key];
      const reduction = cfg.weightReductions[key] ?? 0;
      const effUnitW = Math.max(0.01, def.weight * (1 - reduction));
      const canFit = Math.min(qty, Math.floor((remainingCap + 0.001) / effUnitW));
      if (canFit > 0) {
        this.addItemToDinoInventory(mount, key, canFit);
        remainingCap = Math.max(0, remainingCap - canFit * effUnitW);
        addedToMountSummary.push(`+${canFit} ${def.shortName}`);
      }
      const rest = qty - canFit;
      if (rest > 0) {
        overflow[key] = rest;
      }
    });

    mount.forageBagFull = this.isDinoForageBagFull(mount);

    if (Object.keys(overflow).length > 0) {
      store.addResources(overflow, playerXp);
    } else if (playerXp > 0) {
      store.gainXp(playerXp);
    }

    if (addedToMountSummary.length > 0) {
      store.pushNotice(`${mount.displayName} thu hoạch: ${addedToMountSummary.join(', ')}`);
      this.onDinoStateChanged?.(this.serializeSingleDino(mount));
    }

    if (mountXp > 0) {
      this.grantDinoXp(mount, mountXp);
    }
  }

  private applyKnockback(
    target: DinoEntity,
    fromPos: THREE.Vector3,
    strength: number
  ): void {
    if (target.aiState === 'dead' || target.isBolaTrapped || target.bearTrapTimer > 0) return;
    const dx = target.position.x - fromPos.x;
    const dz = target.position.z - fromPos.z;
    const len = Math.hypot(dx, dz);
    const nx = len > 0.01 ? dx / len : Math.sin(target.yaw + Math.PI);
    const nz = len > 0.01 ? dz / len : Math.cos(target.yaw + Math.PI);
    const targetCfg = DINO_SPECIES[target.species];
    const massResist =
      targetCfg.sizeClass === 'large' ? 0.52 : targetCfg.sizeClass === 'medium' ? 0.85 : 1.15;
    target.knockbackVelX += nx * strength * massResist;
    target.knockbackVelZ += nz * strength * massResist;
  }

  private spawnDamagePopup(
    worldPos: THREE.Vector3,
    targetHeight: number,
    amount: number,
    isHeavy = false
  ): void {
    const val = Math.max(1, Math.round(amount));
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 72;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = isHeavy ? '900 44px system-ui, sans-serif' : '800 36px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    const text = `-${val}`;
    ctx.strokeText(text, 80, 38);
    ctx.fillStyle = isHeavy ? '#fbbf24' : '#f87171';
    ctx.fillText(text, 80, 38);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    const jitterX = (Math.random() - 0.5) * 0.9;
    const jitterZ = (Math.random() - 0.5) * 0.9;
    sprite.position.set(
      worldPos.x + jitterX,
      worldPos.y + Math.max(1.3, targetHeight * 0.85) + 0.5,
      worldPos.z + jitterZ
    );
    const scale = isHeavy ? 2.4 : 1.85;
    sprite.scale.set(scale, scale * 0.45, 1);
    sprite.renderOrder = 50;
    this.group.add(sprite);

    this.damagePopups.push({
      sprite,
      texture,
      velocity: new THREE.Vector3(jitterX * 0.4, isHeavy ? 2.9 : 2.3, jitterZ * 0.4),
      life: 0,
      maxLife: 0.85,
    });
  }

  /** Số hồi máu nhỏ màu xanh lá (`+HP`) nổi lên mỗi 2 giây khi thú đã thuần tự phục hồi gần người chơi */
  private spawnHealPopup(
    worldPos: THREE.Vector3,
    targetHeight: number,
    amount: number,
    boosted = false
  ): void {
    const val = Math.max(1, Math.round(amount));
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 68;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = boosted ? '900 36px system-ui, sans-serif' : '800 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(6, 78, 59, 0.92)';
    const text = `+${val} HP`;
    ctx.strokeText(text, 80, 34);
    ctx.fillStyle = boosted ? '#4ade80' : '#86efac';
    ctx.fillText(text, 80, 34);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    const jitterX = (Math.random() - 0.5) * 0.65;
    const jitterZ = (Math.random() - 0.5) * 0.65;
    sprite.position.set(
      worldPos.x + jitterX,
      worldPos.y + Math.max(1.2, targetHeight * 0.82) + 0.45,
      worldPos.z + jitterZ
    );
    const scale = boosted ? 1.75 : 1.55;
    sprite.scale.set(scale, scale * 0.42, 1);
    sprite.renderOrder = 48;
    this.group.add(sprite);

    this.damagePopups.push({
      sprite,
      texture,
      velocity: new THREE.Vector3(jitterX * 0.2, 1.5, jitterZ * 0.2),
      life: 0,
      maxLife: 0.95,
    });
  }

  /** Ghi nhận mốc thời gian giao tranh gần nhất của 1 con thú (reset đồng hồ 8s hồi máu ngoài giao tranh) */
  public markDinoCombat(dinoId: string): void {
    const dino = this.getDinoById(dinoId);
    if (!dino) return;
    dino.lastCombatTime = this.currentElapsed;
    dino.isRegeneratingHp = false;
    dino.regenBoosted = false;
    dino.healPopupTimer = 0;
    dino.healPopupAccum = 0;
  }

  /** Tiêu thụ 1 đơn vị thức ăn hợp khẩu vị trong túi thú (Thịt cho thú ăn thịt; Quả/Trái cây cho thú ăn cỏ) */
  private consumeRegenFoodFromDino(dino: DinoEntity): boolean {
    if (dino.inventory.length === 0) return false;
    const diet = DINO_SPECIES[dino.species].diet;
    const preferredFoods: ItemId[] =
      diet === 'carnivore' || diet === 'piscivore'
        ? ['cooked_meat', 'raw_meat', 'raw_fish']
        : diet === 'herbivore'
        ? ['tropical_fruit', 'berry', 'stimberry']
        : ['cooked_meat', 'raw_meat', 'tropical_fruit', 'berry', 'raw_fish'];

    for (const foodId of preferredFoods) {
      const idx = dino.inventory.findIndex((it) => it.itemId === foodId && it.quantity > 0);
      if (idx !== -1) {
        const entry = dino.inventory[idx];
        entry.quantity -= 1;
        if (entry.quantity <= 0) {
          dino.inventory.splice(idx, 1);
        }
        dino.forageBagFull = this.isDinoForageBagFull(dino);
        return true;
      }
    }
    return false;
  }

  /**
   * Tự phục hồi HP ngoài giao tranh cho toàn bộ thú đã thuần (Solo & Host Co-op):
   * - Sau 8 giây kể từ `lastCombatTime`: hồi cơ bản 1.5% maxHp / giây.
   * - Nếu túi thú có thức ăn hợp khẩu vị: mỗi 4 giây tự ăn 1 đơn vị -> nhân đôi tốc độ hồi lên 3% maxHp / giây!
   * - Hiện số `+HP` màu xanh lá mỗi 2 giây khi người chơi đứng gần (< 30 đơn vị).
   */
  private tickTamedHpRegen(
    dino: DinoEntity,
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3
  ): void {
    if (!dino.tamed || dino.aiState === 'dead' || dino.hp <= 0 || dino.hp >= dino.maxHp) {
      if (dino.isRegeneratingHp) {
        dino.isRegeneratingHp = false;
        dino.regenBoosted = false;
        dino.healPopupTimer = 0;
        dino.healPopupAccum = 0;
      }
      return;
    }

    if (elapsed - dino.lastCombatTime < 8.0) {
      dino.isRegeneratingHp = false;
      dino.regenBoosted = false;
      dino.healPopupTimer = 0;
      dino.healPopupAccum = 0;
      return;
    }

    dino.isRegeneratingHp = true;
    if (dino.foodRegenBoostRemaining > 0) {
      dino.foodRegenBoostRemaining = Math.max(0, dino.foodRegenBoostRemaining - dt);
    }
    if (dino.foodRegenBoostRemaining <= 0) {
      if (this.consumeRegenFoodFromDino(dino)) {
        dino.foodRegenBoostRemaining = 4.0;
      }
    }
    dino.regenBoosted = dino.foodRegenBoostRemaining > 0;

    const ratePerSec = dino.regenBoosted ? 0.03 : 0.015;
    const beforeHp = dino.hp;
    dino.hp = Math.min(dino.maxHp, dino.hp + dino.maxHp * ratePerSec * dt);
    const healed = dino.hp - beforeHp;
    dino.healPopupAccum += healed;
    dino.healPopupTimer += dt;

    if (dino.healPopupTimer >= 2.0 || dino.hp >= dino.maxHp) {
      if (dino.healPopupAccum >= 0.5 && dino.aiState !== 'shoulder') {
        const dx = dino.position.x - playerPos.x;
        const dz = dino.position.z - playerPos.z;
        if (dx * dx + dz * dz < 30 * 30) {
          this.spawnHealPopup(
            dino.position,
            dino.actualHeight,
            Math.max(1, Math.round(dino.healPopupAccum)),
            dino.regenBoosted
          );
        }
      }
      dino.healPopupTimer = 0;
      dino.healPopupAccum = 0;
      if (dino.hp >= dino.maxHp) {
        dino.isRegeneratingHp = false;
        dino.regenBoosted = false;
      }
    }
  }

  private updateDamagePopups(dt: number): void {
    for (let i = this.damagePopups.length - 1; i >= 0; i--) {
      const pop = this.damagePopups[i];
      pop.life += dt;
      if (pop.life >= pop.maxLife) {
        this.group.remove(pop.sprite);
        pop.sprite.material.dispose();
        pop.texture.dispose();
        this.damagePopups.splice(i, 1);
        continue;
      }
      pop.sprite.position.addScaledVector(pop.velocity, dt);
      pop.velocity.y *= Math.max(0.7, 1 - dt * 2.2);
      const t = pop.life / pop.maxLife;
      pop.sprite.material.opacity = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4);
    }
  }

  private ensureInstanceOwnedMaterials(dino: DinoEntity, obj: THREE.Mesh): void {
    if (!obj.material) return;
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map((m) => {
        if (!m.userData?.isSharedCachedMat && !dino.isGlb) return m;
        if (m.userData?.isDinoOwnedClone === dino.id) return m;
        const cloned = m.clone();
        cloned.userData = {
          ...cloned.userData,
          isSharedCachedMat: false,
          isGlbClonedMat: true,
          isDinoOwnedClone: dino.id,
        };
        return cloned;
      });
    } else if (
      (obj.material.userData?.isSharedCachedMat || dino.isGlb) &&
      obj.material.userData?.isDinoOwnedClone !== dino.id
    ) {
      const cloned = obj.material.clone();
      cloned.userData = {
        ...cloned.userData,
        isSharedCachedMat: false,
        isGlbClonedMat: true,
        isDinoOwnedClone: dino.id,
      };
      obj.material = cloned;
    }
  }

  private setDinoHitFlash(dino: DinoEntity, active: boolean): void {
    if (dino.redFlashActive === active) return;
    dino.redFlashActive = active;
    dino.bodyPivot.traverse((obj) => {
      if (obj === dino.blobShadow || !(obj instanceof THREE.Mesh)) return;
      if (active) {
        this.ensureInstanceOwnedMaterials(dino, obj);
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial && m.emissive && !m.userData?.isSharedCachedMat) {
          if (active) {
            if (m.userData.origEmissiveHex === undefined) {
              m.userData.origEmissiveHex = m.emissive.getHex();
              m.userData.origEmissiveIntensity = m.emissiveIntensity;
            }
            m.emissive.setHex(0xb91c1c);
            m.emissiveIntensity = 0.65;
          } else if (m.userData.origEmissiveHex !== undefined) {
            m.emissive.setHex(m.userData.origEmissiveHex as number);
            m.emissiveIntensity = (m.userData.origEmissiveIntensity as number) ?? 0;
          }
        }
      }
    });
  }

  public applyRemoteMountAttack(dinoId: string, yaw: number): void {
    const dino = this.getDinoById(dinoId);
    if (!dino) return;
    dino.yaw = yaw;
    dino.attackAnimTimer = 0.42;
    this.spawnHitParticles(
      new THREE.Vector3(
        dino.position.x + Math.sin(yaw) * (dino.colliderRadius + 1.2),
        dino.position.y + dino.actualHeight * 0.55,
        dino.position.z + Math.cos(yaw) * (dino.colliderRadius + 1.2)
      ),
      0xfbbf24
    );
  }

  public performRiddenAttack(dinoId: string): void {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.aiState !== 'ridden') return;

    const cfg = DINO_SPECIES[dino.species];
    dino.attackAnimTimer = 0.42;
    this.onMountAttack?.(dino.id, dino.yaw);
    soundManager.playDinoVocal(dino.species, 'bite', {
      isAlpha: dino.variant === 'alpha',
      pos: dino.position,
    });

    const forwardX = Math.sin(dino.yaw);
    const forwardZ = Math.cos(dino.yaw);

    // Sát thương HP = base riddenDamage * cấp độ * buff nước Spino * buff gầm Yuty * Cuồng nộ Giga (0 Torpor!)
    const levelMult = 1 + (dino.level - 1) * 0.025;
    const waterMult = dino.species === 'spinosaurus' && dino.waterBuffTimer > 0 ? 1.25 : 1.0;
    const rallyMult = dino.rallyBuffTimer > 0 ? 1.25 : 1.0;
    const rageMult = cfg.hasRage ? 1 + (dino.rage / 100) * 0.45 : 1.0;
    const saddleDmgBonus =
      dino.hasSaddle && dino.equippedSaddle ? ITEMS[dino.equippedSaddle]?.mountDamageBonus ?? 0 : 0;
    const rawRiddenDamage = Math.max(
      8,
      Math.round(
        cfg.riddenDamage * levelMult * waterMult * rallyMult * rageMult * (1 + saddleDmgBonus)
      )
    );
    const finalDamage = this.applyBiteDamageCap(dino.species, rawRiddenDamage);

    const mountAlpha = dino.variant === 'alpha' ? 1.15 : 1;
    const mountRadius = dino.colliderRadius * mountAlpha;
    const hasHeavyKnockback =
      cfg.sizeClass === 'large' ||
      dino.species === 'trike' ||
      dino.species === 'rex' ||
      dino.species === 'spinosaurus' ||
      dino.species === 'giganotosaurus' ||
      dino.species === 'evolution_giga' ||
      dino.species === 'titanosaur' ||
      dino.species === 'ankylosaurus' ||
      dino.species === 'stegosaurus';
    const knockbackPower =
      dino.species === 'titanosaur' ||
      dino.species === 'giganotosaurus' ||
      dino.species === 'evolution_giga' ||
      dino.species === 'rex' ||
      dino.species === 'spinosaurus' ||
      dino.species === 'brontosaurus' ||
      dino.species === 'dreadnoughtus'
        ? 15.5
        : hasHeavyKnockback
        ? 10.5
        : 0;

    // Thuật toán Quét trúng mục tiêu phía trước (Frontal Cleave Hitbox ~150°, hỗ trợ đánh lan nhiều mục tiêu!)
    const targetsToHit: DinoEntity[] = [];
    for (const other of this.dinos) {
      if (
        other.id === dino.id ||
        other.tamed ||
        other.isUnclaimed ||
        other.aiState === 'shoulder' ||
        other.aiState === 'carried'
      ) {
        continue;
      }
      const dx = other.position.x - dino.position.x;
      const dz = other.position.z - dino.position.z;
      const dy = Math.abs(other.position.y - dino.position.y);
      const dist = Math.hypot(dx, dz);
      const otherAlpha = other.variant === 'alpha' ? 1.15 : 1;
      const maxHitDist = mountRadius + other.colliderRadius * otherAlpha + 3.2;
      if (dist > maxHitDist) continue;
      if (!cfg.canFly) {
        if (other.position.y > this.getGroundMeleeMaxReachY(dino)) continue;
      } else if (dy > Math.max(4.8, dino.actualHeight + other.actualHeight)) {
        continue;
      }

      const dotProduct = dist > 0.01 ? (dx * forwardX + dz * forwardZ) / dist : 1;
      if (dotProduct >= 0.25) {
        targetsToHit.push(other);
      }
    }

    for (const target of targetsToHit) {
      const wasAlive = target.aiState !== 'dead';
      this.damageDino(target.id, finalDamage, 0, null, 1.2, dino.id);
      if (wasAlive && knockbackPower > 0 && target.hp > 0 && target.aiState !== 'dead') {
        this.applyKnockback(target, dino.position, knockbackPower);
      }
    }
    if (targetsToHit.length > 0) {
      dino.lastCombatTime = this.currentElapsed;
      dino.isRegeneratingHp = false;
      dino.regenBoosted = false;
    }

    // Đòn đánh lan khi cưỡi cũng gây sát thương trực tiếp lên Boss Obelisk & nhện con!
    this.onMountCleaveAttack?.(dino.position, dino.yaw, mountRadius + 3.8, finalDamage);

    // Thu hoạch tài nguyên chuyên biệt cho các loài khai thác
    if (cfg.harvestKinds && cfg.harvestKinds.length > 0) {
      const store = useGameStore.getState();
      const totalGains: Partial<Record<ResourceItemKey, number>> = {};
      const hitNodes = this.world.harvestAreaForMount(
        dino.position,
        Math.max(6.0, dino.colliderRadius * 1.8 + 3.2),
        cfg.harvestKinds,
        cfg.harvestMultiplier ?? 3,
        dino.species
      );

      for (const gains of hitNodes) {
        (Object.keys(gains) as ResourceItemKey[]).forEach((key) => {
          const v = gains[key] ?? 0;
          if (v > 0) totalGains[key] = (totalGains[key] ?? 0) + v;
        });
      }

      if (Object.keys(totalGains).length > 0) {
        store.addResources(totalGains, 8);
        if (targetsToHit.length === 0) {
          if (totalGains.metal) {
            soundManager.playMineMetal(dino.position);
          } else if (totalGains.stone || totalGains.flint) {
            soundManager.playMineStone(dino.position);
          } else if (totalGains.wood || totalGains.thatch) {
            soundManager.playChopWood(dino.position);
          } else if (totalGains.berry || totalGains.fiber) {
            soundManager.playHarvestBush(dino.position);
          }
        }
      }
    }
  }

  /**
   * Kỹ năng đặc biệt [F] / nút Kỹ năng trên Mobile cho Rồng Dragontopia, Wyvern, Thú bay & Thú chiến đấu.
   */
  /** Đồng bộ trạng thái thú bị Bẫy Gấu kéo xuống đất & tê liệt trong phòng Co-op */
  public applyRemoteDinoBearTrapped(
    dinoId: string,
    duration: number,
    x: number,
    y: number,
    z: number
  ): void {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.aiState === 'dead') return;
    dino.isFlying = false;
    dino.isTrapped = true;
    dino.trapParalyzeTimer = duration;
    dino.bearTrapTimer = duration;
    dino.trapLockX = x;
    dino.trapLockY = y;
    dino.trapLockZ = z;
    dino.position.set(x, y, z);
    dino.group.position.copy(dino.position);
  }

  public performMountSkill(
    dinoId: string,
    aimDir: THREE.Vector3,
    projectiles: ProjectileManager
  ): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.aiState !== 'ridden') return false;
    const cfg = DINO_SPECIES[dino.species];
    const skill = cfg.skill;
    const store = useGameStore.getState();

    if (!skill) {
      store.pushNotice(`${dino.displayName} không có kỹ năng kích hoạt [F] — dùng tấn công thường!`);
      return false;
    }

    if (dino.skillCooldown > 0) {
      store.pushNotice(
        `${skill.name} đang hồi (${Math.ceil(dino.skillCooldown)}s)...`,
        'warning'
      );
      return false;
    }

    if (dino.stamina < skill.staminaCost) {
      store.pushNotice(`Không đủ Thể lực thú để dùng ${skill.name}!`, 'warning');
      return false;
    }

    dino.stamina = Math.max(0, dino.stamina - skill.staminaCost);
    dino.skillCooldown = skill.cooldown;
    dino.attackAnimTimer = 0.45;

    const dir = this._tempVec1.copy(aimDir).normalize();
    const spawnOrigin = this._tempVec2.set(
      dino.position.x + dir.x * (dino.colliderRadius + 1.4),
      dino.position.y + dino.actualHeight * 0.72,
      dino.position.z + dir.z * (dino.colliderRadius + 1.4)
    );

    const rallyMult = dino.rallyBuffTimer > 0 ? 1.25 : 1.0;
    const rageMult = cfg.hasRage ? 1 + (dino.rage / 100) * 0.45 : 1.0;
    const skillDamage = Math.round(
      cfg.riddenDamage * (skill.damageMultiplier ?? 1.4) * rallyMult * rageMult
    );

    // 1. Kỹ năng bắn cầu / tia nguyên tố (Rồng Dragontopia, Wyvern, Cerberax, Velonasaur, Managarmr, Magmasaur...)
    if (
      skill.type === 'fire_breath' ||
      skill.type === 'lightning_breath' ||
      skill.type === 'ice_breath' ||
      skill.type === 'poison_spit' ||
      skill.type === 'shadow_orb' ||
      skill.type === 'light_beam' ||
      skill.type === 'sonic_blast' ||
      skill.type === 'ink_cloud' ||
      skill.type === 'web_shot'
    ) {
      const torporVal =
        skill.type === 'poison_spit' || skill.type === 'web_shot' ? 50 : 0;
      const speed =
        skill.type === 'lightning_breath' || skill.type === 'light_beam' ? 56 : 42;
      const count = dino.species === 'xeranox' ? 3 : 1;

      for (let b = 0; b < count; b++) {
        const spread = (b - (count - 1) / 2) * 0.14;
        const shotDir = this._tempVec3.copy(dir).applyAxisAngle(this._upAxis, spread);
        projectiles.fireElementalBolt(
          spawnOrigin,
          shotDir,
          speed,
          count > 1 ? Math.round(skillDamage * 0.65) : skillDamage,
          torporVal,
          skill.colorHex,
          0.46,
          dino.id,
          6.5
        );
      }

      if (skill.type === 'light_beam' || skill.type === 'shadow_orb') {
        const healAmt = skill.type === 'light_beam' ? 65 : 45;
        dino.hp = Math.min(dino.maxHp, dino.hp + healAmt);
        store.updateStats((prev) => ({ ...prev, hp: prev.hp + Math.round(healAmt * 0.5) }));
      }

      this.spawnHitParticles(spawnOrigin, skill.colorHex);
      store.pushNotice(`${dino.displayName} thi triển ${skill.name}!`, 'levelup');
      return true;
    }

    // 2b. Kỹ năng Đập Cánh Lốc Gió (Wyvern Bão Táp): gây sát thương diện rộng + đẩy lùi mạnh kẻ địch xung quanh!
    if (skill.type === 'wing_gust') {
      const gustRadius = 18;
      soundManager.playWingGust(dino.position);
      this.spawnHitParticles(dino.position, skill.colorHex);
      this.spawnHitParticles(spawnOrigin, 0xe0f2fe);
      let hitCount = 0;
      for (const other of this.dinos) {
        if (
          other.id === dino.id ||
          other.tamed ||
          other.aiState === 'dead' ||
          other.aiState === 'shoulder'
        ) {
          continue;
        }
        const dx = other.position.x - dino.position.x;
        const dz = other.position.z - dino.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= gustRadius + other.colliderRadius) {
          this.damageDino(other.id, skillDamage, 0, null, 1);
          const nx = dist > 0.1 ? dx / dist : Math.sin(dino.yaw);
          const nz = dist > 0.1 ? dz / dist : Math.cos(dino.yaw);
          other.knockbackVelX = nx * 19;
          other.knockbackVelZ = nz * 19;
          hitCount += 1;
        }
      }
      this.onMountCleaveAttack?.(dino.position, dino.yaw, gustRadius, skillDamage);
      store.pushNotice(
        hitCount > 0
          ? `🌪️ ${dino.displayName} thi triển ${skill.name} thổi bay ${hitCount} mục tiêu!`
          : `🌪️ ${dino.displayName} thi triển ${skill.name}!`,
        'levelup'
      );
      return true;
    }

    // 2. Bắn đa nguyên tố (Cerberax 3 đầu, Khoron 2 đầu, Drathorak Long Vương)
    if (skill.type === 'tri_breath' || skill.type === 'dragon_nova') {
      const palette =
        skill.type === 'dragon_nova'
          ? [0xff4500, 0xfacc15, 0xef4444, 0x38bdf8, 0xa855f7]
          : [0xff4500, 0x38bdf8, 0x4ade80];
      palette.forEach((col, idx) => {
        const angle = (idx - (palette.length - 1) / 2) * 0.15;
        const shotDir = this._tempVec3.copy(dir).applyAxisAngle(this._upAxis, angle);
        projectiles.fireElementalBolt(
          spawnOrigin,
          shotDir,
          46,
          Math.round(skillDamage * 0.58),
          idx === 2 ? 35 : 0,
          col,
          0.44,
          dino.id,
          6.0
        );
      });
      this.spawnHitParticles(spawnOrigin, skill.colorHex);
      store.pushNotice(`${dino.displayName} giải phóng ${skill.name}!`, 'levelup');
      return true;
    }

    // 3. Loạt gai liên thanh Velonasaur
    if (skill.type === 'spine_barrage') {
      for (let k = -2; k <= 2; k++) {
        const shotDir = this._tempVec3.copy(dir).applyAxisAngle(this._upAxis, k * 0.08);
        projectiles.fireElementalBolt(
          spawnOrigin,
          shotDir,
          54,
          Math.round(skillDamage * 0.42),
          0,
          skill.colorHex,
          0.22,
          dino.id,
          3.2
        );
      }
      this.spawnHitParticles(spawnOrigin, skill.colorHex);
      store.pushNotice(`${dino.displayName} bắn ${skill.name}!`, 'levelup');
      return true;
    }

    // 4. Hồi máu diện rộng (Daeodon, Snow Owl, Basilosaurus, Grand Tortugar)
    if (skill.type === 'heal_pulse' || skill.type === 'shell_fortress') {
      const healAmt = 95;
      dino.hp = Math.min(dino.maxHp, dino.hp + healAmt);
      store.updateStats((prev) => ({ ...prev, hp: prev.hp + 45 }));
      for (const ally of this.dinos) {
        if (ally.tamed && ally.id !== dino.id && ally.position.distanceTo(dino.position) <= 18) {
          ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
        }
      }
      this.spawnHitParticles(dino.position, skill.colorHex);
      store.pushNotice(`${dino.displayName} kích hoạt ${skill.name} (+${healAmt} Máu)!`, 'levelup');
      return true;
    }

    // 5. Gầm Buff & Cuồng Nộ (Yutyrannus, Giga, Deinotherium, Mammoth, Direwolf, Acro)
    if (
      skill.type === 'rally_roar' ||
      skill.type === 'rage_roar' ||
      skill.type === 'pack_howl'
    ) {
      dino.roarAnimTimer = 0.9;
      this.spawnRoarBreathPuff(dino);
      dino.rallyBuffTimer = 18;
      if (cfg.hasRage) dino.rage = 100;
      for (const ally of this.dinos) {
        if (ally.tamed && ally.position.distanceTo(dino.position) <= 22) {
          ally.rallyBuffTimer = 18;
        }
      }
      this.spawnHitParticles(dino.position, skill.colorHex);
      store.pushNotice(
        `${dino.displayName} gầm vang ${skill.name} (+25% Sát thương & Tốc độ trong 18s)!`,
        'levelup'
      );
      return true;
    }

    // 6. Radar quét sinh vật hung dữ (Parasaur)
    if (skill.type === 'radar_pulse') {
      let threatCount = 0;
      let mythicCount = 0;
      for (const other of this.dinos) {
        if (other.tamed || other.aiState === 'dead') continue;
        if (other.position.distanceTo(dino.position) <= 75) {
          const oc = DINO_SPECIES[other.species];
          if (oc.behavior === 'aggressive' || oc.behavior === 'territorial') threatCount += 1;
          if (oc.rarity === 'mythic') mythicCount += 1;
        }
      }
      this.spawnHitParticles(dino.position, skill.colorHex);
      store.pushNotice(
        `Radar Parasaur (75m): phát hiện ${threatCount} thú dữ${mythicCount > 0 ? ` & ${mythicCount} sinh vật Thần thoại!` : '!'}`,
        'levelup'
      );
      return true;
    }

    // 7. Lướt tốc độ / Xung phong / Vồ (Pteranodon, Griffin, Maewing, Pyromane, Shadowmane, Trike, Boaratos, Desmodus...)
    if (
      skill.type === 'glide_boost' ||
      skill.type === 'fire_charge' ||
      skill.type === 'shadow_pounce'
    ) {
      const dashDist = cfg.canFly ? 12 : 8.5;
      const fx = Math.sin(dino.yaw);
      const fz = Math.cos(dino.yaw);
      const startPos = this._tempVec1.copy(dino.position);
      const midPos = this._tempVec2.set(
        startPos.x + fx * (dashDist * 0.45),
        startPos.y,
        startPos.z + fz * (dashDist * 0.45)
      );
      const nx = startPos.x + fx * dashDist;
      const nz = startPos.z + fz * dashDist;
      dino.position.x = nx;
      dino.position.z = nz;
      if (!dino.isFlying && cfg.habitat !== 'aquatic') {
        dino.position.y = Math.max(
          this.world.getTerrainHeight(nx, nz),
          this.world.waterLevel - 0.3
        );
      }
      // Quét trúng mọi thú hoang nằm dọc đường húc (cả điểm giữa & điểm cuối, không bị lướt xuyên qua!)
      const hitIds = new Set<string>();
      const sweepRadius = Math.max(5.5, dino.colliderRadius + 3.5);
      for (const other of this.dinos) {
        if (
          other.id === dino.id ||
          other.tamed ||
          other.isUnclaimed ||
          other.aiState === 'shoulder' ||
          other.aiState === 'dead'
        ) {
          continue;
        }
        const oRad = other.colliderRadius * (other.variant === 'alpha' ? 1.15 : 1);
        if (
          other.position.distanceTo(midPos) <= sweepRadius + oRad ||
          other.position.distanceTo(dino.position) <= sweepRadius + oRad
        ) {
          hitIds.add(other.id);
        }
      }
      this.spawnHitParticles(dino.position, skill.colorHex);
      for (const tid of hitIds) {
        const target = this.getDinoById(tid);
        if (target) {
          this.damageDino(target.id, skillDamage, 0, null, 1.3, dino.id);
          if (target.hp > 0 && target.aiState !== 'dead') {
            this.applyKnockback(target, startPos, 13.5);
          }
        }
      }
      if (dino.species === 'desmodus') {
        dino.hp = Math.min(dino.maxHp, dino.hp + 55);
      }
      if (cfg.harvestKinds && cfg.harvestKinds.length > 0) {
        this.performRiddenAttack(dino.id);
      }
      store.pushNotice(`${dino.displayName} thi triển ${skill.name}!`, 'levelup');
      return true;
    }

    // 8. Đòn diện rộng cận chiến (Địa chấn, Quất đuôi, Gầm chấn động, Loạn vuốt, Cắn chảy máu, Triều cường)
    if (skill.type === 'water_surge') {
      dino.waterBuffTimer = 15;
    }
    this.applyElementalSplash(
      dino.position,
      skill.type === 'quake_stomp' || skill.type === 'tail_sweep'
        ? Math.max(11.5, dino.colliderRadius + 7.5)
        : 7.5,
      skillDamage,
      skill.type === 'tail_sweep' && dino.species === 'baryonyx' ? 40 : 0,
      skill.colorHex,
      dino.id
    );
    if (cfg.harvestKinds && cfg.harvestKinds.length > 0) {
      this.performRiddenAttack(dino.id);
    }
    store.pushNotice(`${dino.displayName} tung đòn ${skill.name}!`, 'levelup');
    return true;
  }

  /** Gây sát thương diện rộng & hạt hiệu ứng khi cầu nguyên tố / kỹ năng [F] chạm mục tiêu */
  public applyElementalSplash(
    center: THREE.Vector3,
    radius: number,
    damage: number,
    torpor: number,
    colorHex: number,
    attackerMountId?: string
  ): void {
    this.spawnHitParticles(center, colorHex);
    for (const other of this.dinos) {
      if (
        other.id === attackerMountId ||
        other.tamed ||
        other.isUnclaimed ||
        other.aiState === 'shoulder' ||
        other.aiState === 'dead'
      ) {
        continue;
      }
      const otherRad = other.colliderRadius * (other.variant === 'alpha' ? 1.15 : 1);
      if (other.position.distanceTo(center) <= radius + otherRad) {
        this.damageDino(other.id, damage, torpor, null, 1.25, attackerMountId);
        if (other.hp > 0) {
          this.applyKnockback(other, center, 9.5);
        }
      }
    }
  }

  /** Cộng vật phẩm gia súc tự thu hoạch vào túi đồ riêng của thú (chặn tại giới hạn maxWeight) */
  private addForagedLootToDino(
    dino: DinoEntity,
    loot: Partial<Record<ItemId, number>>
  ): number {
    const cfg = DINO_SPECIES[dino.species];
    let currentWeight = this.getDinoWeight(dino);
    let addedTotal = 0;

    for (const [rawId, rawQty] of Object.entries(loot)) {
      const itemId = rawId as ItemId;
      const qty = Math.floor(rawQty ?? 0);
      if (qty <= 0) continue;

      const def = ITEMS[itemId];
      const reduction = cfg.weightReductions[itemId] ?? 0;
      const unitW = Math.max(0.01, def.weight * (1 - reduction));
      const room = Math.max(0, dino.maxWeight - currentWeight);
      const fitQty = Math.min(qty, Math.floor((room + 0.001) / unitW));
      if (fitQty <= 0) continue;

      this.addItemToDinoInventory(dino, itemId, fitQty);
      currentWeight += fitQty * unitW;
      addedTotal += fitQty;
    }

    dino.forageBagFull = this.isDinoForageBagFull(dino);
    return addedTotal;
  }

  /** Hoàn tất 1 lượt ăn bụi quả của Gia súc Tự tìm hoa quả (2 giây) */
  private completeLivestockForage(dino: DinoEntity): void {
    const randInt = (min: number, max: number) =>
      Math.floor(Math.random() * (max - min + 1)) + min;

    if (dino.forageTargetBushId) {
      this.world.triggerBushForageShake(dino.forageTargetBushId, 15);
    }

    const rate = this.getEffectiveForageRate(dino);
    const isMoschops = dino.species === 'moschops';
    const isOvis = dino.species === 'ovis';
    const dinoBiome = getBiomeAt(dino.position.x, dino.position.z);

    // Tăng gấp 2x năng suất hoa quả của Gia súc Tự tìm quả (Dodo, Parasaur, Moschops, Trike, Ovis...)
    const berries = Math.max(2, Math.round(randInt(3, 8) * rate * 2));
    const narcos = Math.max(
      2,
      Math.round(randInt(1, 3) * (isMoschops ? rate * 1.4 : rate) * 2)
    );
    const stims = Math.max(1, Math.round(randInt(1, 2) * rate * 2));
    const fibers = Math.max(
      2,
      Math.round(randInt(2, 5) * (isMoschops ? rate * 1.3 : isOvis ? rate * 1.35 : rate) * 1.5)
    );

    const loot: Partial<Record<ItemId, number>> = {
      berry: berries,
      narcoberry: narcos,
      stimberry: stims,
      fiber: fibers,
    };
    if ((dinoBiome === 'beach' || dinoBiome === 'jungle') && Math.random() < 0.35) {
      loot.tropical_fruit = Math.max(1, Math.round(rate * 2));
    }

    // Sản phẩm phụ đặc trưng theo loài gia súc!
    if (dino.species === 'dodo' && Math.random() < 0.25) {
      loot.egg = 1;
    } else if (dino.species === 'giant_bison' && Math.random() < 0.2) {
      loot.bison_milk = 1;
    } else if (dino.species === 'phiomia') {
      // Phiomia ăn bụi quả xong càng nhanh thải Phân khủng long hơn!
      dino.poopTimer = Math.min(dino.poopTimer, 6 + Math.random() * 6);
    }

    this.addForagedLootToDino(dino, loot);
    this.spawnHitParticles(dino.position, 0x4ade80);
    dino.forageTargetBushId = null;
    dino.forageSearchCooldown = 0.6;
  }

  public addItemToDinoInventory(dino: DinoEntity, itemId: ItemId, qty: number): void {
    const def = ITEMS[itemId];
    if (def.stackable) {
      const ex = dino.inventory.find((i) => i.itemId === itemId);
      if (ex) ex.quantity += qty;
      else dino.inventory.push({ uid: nextItemUid(itemId), itemId, quantity: qty });
    } else {
      dino.inventory.push({ uid: nextItemUid(itemId), itemId, quantity: qty });
    }
  }

  /**
   * Tự động làm mờ bán trong suốt (opacity = 0.25) khi thú đã thuần (không phải con đang cưỡi)
   * tiến quá gần ống kính camera (< visualRadius + 1.8m), và khôi phục opacity = 1.0 khi tách ra xa.
   */
  private setDinoCameraFade(dino: DinoEntity, faded: boolean): void {
    if (dino.cameraFadeActive === faded) return;
    dino.cameraFadeActive = faded;

    dino.bodyPivot.traverse((obj) => {
      if (obj === dino.blobShadow || !(obj instanceof THREE.Mesh) || !obj.material) return;

      // Nếu dùng material chia sẻ trong MaterialCache hoặc .glb -> nhân bản 1 lần riêng cho cá thể này trước khi làm mờ
      if (faded) {
        this.ensureInstanceOwnedMaterials(dino, obj);
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m.blending === THREE.AdditiveBlending || m.userData?.isSharedCachedMat) continue;
        if (m.userData.origFadeOpacity === undefined) {
          m.userData.origFadeOpacity = m.opacity;
          m.userData.origFadeTransparent = m.transparent;
          m.userData.origFadeDepthWrite = m.depthWrite;
        }

        if (faded) {
          m.transparent = true;
          m.opacity = 0.25;
          m.depthWrite = false;
          m.needsUpdate = true;
        } else {
          m.opacity = (m.userData.origFadeOpacity as number) ?? 1.0;
          m.transparent = Boolean(m.userData.origFadeTransparent);
          m.depthWrite =
            m.userData.origFadeDepthWrite !== undefined
              ? Boolean(m.userData.origFadeDepthWrite)
              : true;
          m.needsUpdate = true;
        }
      }
    });
  }

  private updateDinoCameraProximityFade(dino: DinoEntity, cameraPos?: THREE.Vector3): void {
    if (
      !cameraPos ||
      !dino.tamed ||
      !dino.group.visible ||
      dino.aiState === 'ridden' ||
      dino.aiState === 'shoulder' ||
      dino.aiState === 'dead'
    ) {
      this.setDinoCameraFade(dino, false);
      return;
    }

    const horizDist = Math.hypot(dino.position.x - cameraPos.x, dino.position.z - cameraPos.z);
    const vertOverlap =
      cameraPos.y >= dino.position.y - 1.8 &&
      cameraPos.y <= dino.position.y + dino.actualHeight + 2.0;
    const vertGap = vertOverlap
      ? 0
      : cameraPos.y < dino.position.y
      ? dino.position.y - cameraPos.y
      : cameraPos.y - (dino.position.y + dino.actualHeight);
    const distToCam = Math.hypot(horizDist, vertGap);

    const enterThreshold = dino.visualRadius + 1.8;
    const exitThreshold = dino.visualRadius + 2.25;
    if (!dino.cameraFadeActive && distToCam < enterThreshold) {
      this.setDinoCameraFade(dino, true);
    } else if (dino.cameraFadeActive && distToCam > exitThreshold) {
      this.setDinoCameraFade(dino, false);
    }
  }

  private getFollowDistanceThresholds(dino: DinoEntity): {
    effectiveRadius: number;
    minSafeDist: number;
    startFollowDist: number;
  } {
    const effectiveRadius = this.getEffectiveVisualRadius(dino);
    let minSafeDist: number;
    if (dino.followDistance === 'near') {
      minSafeDist = Math.max(4.0, effectiveRadius + 3.0);
    } else if (dino.followDistance === 'far') {
      minSafeDist = Math.max(10.0, effectiveRadius + 9.0);
    } else {
      // Mức 'Vừa' (mặc định): tối thiểu 6.0m cho thú nhỏ, Spino/Rex/Giga tự lùi 10–22m để mép mõm cách >= 5m
      minSafeDist = Math.max(6.0, effectiveRadius + 5.0);
    }
    return {
      effectiveRadius,
      minSafeDist,
      startFollowDist: minSafeDist + 3.5,
    };
  }

  /**
   * Tính hướng & tốc độ di chuyển bám theo an toàn dựa trên Box3 `visualRadius`:
   * - Giữ mép mõm/thân cách người chơi theo mức Gần (+3m) / Vừa (+5m, tối thiểu 6m) / Xa (+9m) & hysteresis +3.5m.
   * - Luôn đứng lệch 2 bên sườn sau 55°–75° (không bao giờ đứng thẳng sau lưng vào vùng Camera 3P hay chắn trước mặt).
   * - Phanh cứng khi <= minSafeDist và lùi/né sang ngang nhẹ khi < minSafeDist - 1.2m hoặc áp sát Camera.
   */
  private computeTamedFollowMotion(
    dino: DinoEntity,
    cfg: (typeof DINO_SPECIES)[DinoSpecies],
    playerPos: THREE.Vector3,
    playerYaw: number,
    cameraPos: THREE.Vector3 | undefined,
    playerSprinting: boolean,
    dt: number
  ): { moveX: number; moveZ: number; moveSpeed: number } {
    const { effectiveRadius, minSafeDist, startFollowDist } = this.getFollowDistanceThresholds(dino);
    const maxFollowRange = Math.max(85, minSafeDist + 68);

    const dxToPlayer = playerPos.x - dino.position.x;
    const dzToPlayer = playerPos.z - dino.position.z;
    const distToPlayer = Math.hypot(dxToPlayer, dzToPlayer);

    // Quy ước hướng trong PlayerController: forward = (-sin(yaw), -cos(yaw)), back = (sin(yaw), cos(yaw)), right = (cos(yaw), -sin(yaw))
    const backX = Math.sin(playerYaw);
    const backZ = Math.cos(playerYaw);
    const rightX = Math.cos(playerYaw);
    const rightZ = -Math.sin(playerYaw);

    // Góc quạt lệch trái/phải 55°–75° (0.96–1.31 rad) so với trục phía sau -> né hoàn toàn trục đặt Camera 3P
    const slotIdx = this.followSlotMap.get(dino.id) ?? 0;
    const sideSign = slotIdx % 2 === 0 ? -1 : 1;
    const pairIdx = Math.floor(slotIdx / 2);
    const fanAnglesRad = [1.01, 1.17, 1.31]; // ~58°, ~67°, ~75°
    const angleFromBack = fanAnglesRad[pairIdx % fanAnglesRad.length];
    const ringLayer = Math.floor(pairIdx / fanAnglesRad.length);
    const flankAngle = sideSign * angleFromBack;
    const cosA = Math.cos(flankAngle);
    const sinA = Math.sin(flankAngle);
    const flankDirX = backX * cosA + rightX * sinA;
    const flankDirZ = backZ * cosA + rightZ * sinA;

    const slotDist =
      minSafeDist +
      1.1 +
      (pairIdx % fanAnglesRad.length) * 1.4 +
      ringLayer * (effectiveRadius * 0.65 + 4.0);
    const targetX = playerPos.x + flankDirX * slotDist;
    const targetZ = playerPos.z + flankDirZ * slotDist;

    // 1. Ưu tiên né ống kính Camera 3P nếu tiến quá sát (< visualRadius + 2.4m)
    const camClearRadius = effectiveRadius + 2.4;
    let distToCam = Infinity;
    let dxFromCam = 0;
    let dzFromCam = 0;
    if (cameraPos) {
      dxFromCam = dino.position.x - cameraPos.x;
      dzFromCam = dino.position.z - cameraPos.z;
      distToCam = Math.hypot(dxFromCam, dzFromCam);
    }

    if (cameraPos && distToCam < camClearRadius) {
      dino.isFollowingActive = false;
      const lateralDot = dxFromCam * rightX + dzFromCam * rightZ;
      const pushSide = Math.abs(lateralDot) > 0.15 ? (lateralDot >= 0 ? 1 : -1) : sideSign;
      const awayCamX = distToCam > 0.05 ? dxFromCam / distToCam : pushSide * rightX;
      const awayCamZ = distToCam > 0.05 ? dzFromCam / distToCam : pushSide * rightZ;

      let evadeX = rightX * pushSide * 0.8 + awayCamX * 0.42;
      let evadeZ = rightZ * pushSide * 0.8 + awayCamZ * 0.42;

      // Triệt tiêu hoàn toàn thành phần tiến lại gần người chơi
      if (distToPlayer > 0.05) {
        const toPX = dxToPlayer / distToPlayer;
        const toPZ = dzToPlayer / distToPlayer;
        const inward = evadeX * toPX + evadeZ * toPZ;
        if (inward > 0) {
          evadeX -= toPX * (inward + 0.25);
          evadeZ -= toPZ * (inward + 0.25);
        }
      }

      const len = Math.hypot(evadeX, evadeZ);
      if (len > 0.01) {
        evadeX /= len;
        evadeZ /= len;
      } else {
        evadeX = rightX * pushSide;
        evadeZ = rightZ * pushSide;
      }

      if (cfg.canFly) dino.isFlying = false;
      return {
        moveX: evadeX,
        moveZ: evadeZ,
        moveSpeed: Math.max(cfg.walkSpeed * 1.2, 4.6),
      };
    }

    // 2. Vùng cấm quá sát (< minSafeDist - 1.2m): tự lùi/né sang ngang ra ngoài vòng an toàn (không đẩy người chơi)
    if (distToPlayer < minSafeDist - 1.2) {
      dino.isFollowingActive = false;
      if (cfg.canFly) dino.isFlying = false;

      let retreatX = distToPlayer > 0.05 ? -dxToPlayer / distToPlayer : flankDirX;
      let retreatZ = distToPlayer > 0.05 ? -dzToPlayer / distToPlayer : flankDirZ;
      retreatX = retreatX * 0.72 + rightX * sideSign * 0.42;
      retreatZ = retreatZ * 0.72 + rightZ * sideSign * 0.42;

      if (cameraPos && distToCam < camClearRadius + 2.5 && distToCam > 0.05) {
        retreatX += (dxFromCam / distToCam) * 0.65;
        retreatZ += (dzFromCam / distToCam) * 0.65;
      }

      const len = Math.hypot(retreatX, retreatZ);
      if (len > 0.01) {
        retreatX /= len;
        retreatZ /= len;
      }
      return {
        moveX: retreatX,
        moveZ: retreatZ,
        moveSpeed: Math.max(cfg.walkSpeed * 0.85, 3.2),
      };
    }

    // 3. Phanh cứng ngay lập tức khi khoảng cách <= minSafeDist -> chuyển về đứng yên (idle), tuyệt đối không tiến thêm
    if (distToPlayer <= minSafeDist) {
      dino.isFollowingActive = false;
      if (cfg.canFly) dino.isFlying = false;
      // Xoay đầu nhẹ sang sườn nhìn chủ mà không bước tới
      if (distToPlayer > 0.25 && Math.hypot(dxToPlayer, dzToPlayer) < minSafeDist + 1) {
        dino.yaw = this.lerpAngle(dino.yaw, Math.atan2(dxToPlayer, dzToPlayer), dt * 2.2);
      }
      return { moveX: 0, moveZ: 0, moveSpeed: 0 };
    }

    // 4. Vùng đệm Hysteresis (+3.5m): chỉ bắt đầu chạy theo khi xa > startFollowDist
    if (distToPlayer >= maxFollowRange) {
      dino.isFollowingActive = false;
      if (cfg.canFly) dino.isFlying = false;
      return { moveX: 0, moveZ: 0, moveSpeed: 0 };
    }

    if (!dino.isFollowingActive && distToPlayer > startFollowDist) {
      dino.isFollowingActive = true;
    }

    if (!dino.isFollowingActive) {
      if (cfg.canFly) dino.isFlying = false;
      return { moveX: 0, moveZ: 0, moveSpeed: 0 };
    }

    // 5. Đang chạy về điểm lệch sườn sau (55°–75°), né trục Camera 3P & tách đàn không chồng lên nhau
    const dxTarget = targetX - dino.position.x;
    const dzTarget = targetZ - dino.position.z;
    const distTarget = Math.hypot(dxTarget, dzTarget);

    if (distTarget <= 1.35 && distToPlayer <= startFollowDist) {
      dino.isFollowingActive = false;
      if (cfg.canFly) dino.isFlying = false;
      return { moveX: 0, moveZ: 0, moveSpeed: 0 };
    }

    let moveX = distTarget > 0.05 ? dxTarget / distTarget : dxToPlayer / Math.max(0.01, distToPlayer);
    let moveZ = distTarget > 0.05 ? dzTarget / distTarget : dzToPlayer / Math.max(0.01, distToPlayer);

    const camAvoidSoft = camClearRadius + 2.2;
    if (cameraPos && distToCam < camAvoidSoft && distToCam > 0.05) {
      const weight = ((camAvoidSoft - distToCam) / 2.2) * 1.25;
      const latSign = dxFromCam * rightX + dzFromCam * rightZ >= 0 ? 1 : -1;
      moveX += (dxFromCam / distToCam) * weight * 0.65 + rightX * latSign * weight * 0.8;
      moveZ += (dzFromCam / distToCam) * weight * 0.65 + rightZ * latSign * weight * 0.8;
    }

    // Nếu thú đang nằm ở phía trước mặt người chơi hoặc quá gần vòng cấm -> uốn vòng sang bên sườn thay vì đi cắt ngang trước mắt
    if (distToPlayer < minSafeDist + 4.5 && distToPlayer > 0.05) {
      const toDinoX = -dxToPlayer / distToPlayer;
      const toDinoZ = -dzToPlayer / distToPlayer;
      const inFrontDot = toDinoX * -backX + toDinoZ * -backZ;
      if (inFrontDot > 0.2) {
        moveX += rightX * sideSign * 1.05;
        moveZ += rightZ * sideSign * 1.05;
      }
      // Chặn không cho vector di chuyển đâm sâu vào trong vòng minSafeDist
      if (distToPlayer < minSafeDist + 0.8) {
        const toPX = dxToPlayer / distToPlayer;
        const toPZ = dzToPlayer / distToPlayer;
        const inward = moveX * toPX + moveZ * toPZ;
        if (inward > 0) {
          moveX -= toPX * inward;
          moveZ -= toPZ * inward;
        }
      }
    }

    // Tách nhẹ giữa các thú đã thuần đang cùng đi theo (tính theo visualRadius thực tế)
    for (let j = 0; j < this.dinos.length; j++) {
      const other = this.dinos[j];
      if (
        other.id === dino.id ||
        !other.tamed ||
        other.aiState === 'dead' ||
        other.aiState === 'ridden' ||
        other.aiState === 'shoulder'
      ) {
        continue;
      }
      const sepX = dino.position.x - other.position.x;
      const sepZ = dino.position.z - other.position.z;
      const sepMin = Math.min(effectiveRadius, 6.5) + Math.min(this.getEffectiveVisualRadius(other), 6.5) + 1.8;
      const sepDistSq = sepX * sepX + sepZ * sepZ;
      if (sepDistSq > 0.001 && sepDistSq < sepMin * sepMin) {
        const sepDist = Math.sqrt(sepDistSq);
        const push = ((sepMin - sepDist) / sepMin) * 0.95;
        moveX += (sepX / sepDist) * push;
        moveZ += (sepZ / sepDist) * push;
      }
    }

    const norm = Math.hypot(moveX, moveZ);
    if (norm > 0.01) {
      moveX /= norm;
      moveZ /= norm;
    } else {
      dino.isFollowingActive = false;
      return { moveX: 0, moveZ: 0, moveSpeed: 0 };
    }

    const shouldSprint = playerSprinting || distToPlayer > startFollowDist + 4.5;
    const moveSpeed = shouldSprint
      ? Math.max(cfg.runSpeed * 0.96, 11.8)
      : Math.max(cfg.walkSpeed * 1.45, 7.2);

    if (cfg.canFly) {
      dino.isFlying = distToPlayer > startFollowDist + 5.0;
      dino.targetAltitude = Math.max(playerPos.y + 4.5 + effectiveRadius * 0.35, 6.5);
    }

    return { moveX, moveZ, moveSpeed };
  }

  /**
   * Truy đuổi & tấn công mục tiêu hoang dã dùng chung cho cả chế độ `tamed_attack` (chủ động)
   * và `tamed_follow` (hỗ trợ đánh phụ khi người chơi tấn công).
   */
  private executeTamedCombatStep(
    dino: DinoEntity,
    cfg: (typeof DINO_SPECIES)[DinoSpecies],
    combatTarget: DinoEntity,
    dt: number
  ): { moveX: number; moveZ: number; moveSpeed: number } {
    dino.isFollowingActive = false;
    const tx = combatTarget.position.x - dino.position.x;
    const tz = combatTarget.position.z - dino.position.z;
    const distTarget = Math.hypot(tx, tz);
    const attackReach = Math.max(
      cfg.attackRange,
      dino.colliderRadius + combatTarget.colliderRadius + 1.45
    );

    // Chặn thú thuần dưới đất đánh trúng mục tiêu bay cao quá tầm với Y; sau 5s hoặc bay >15m tự bỏ mục tiêu
    if (!cfg.canFly) {
      const maxReachY = this.getGroundMeleeMaxReachY(dino);
      if (combatTarget.position.y > maxReachY) {
        const targetGroundY = this.world.getTerrainHeight(
          combatTarget.position.x,
          combatTarget.position.z
        );
        const altAboveGround = combatTarget.position.y - targetGroundY;
        dino.unreachableAirTimer += dt;
        if (dino.unreachableAirTimer >= 5.0 || altAboveGround > 15) {
          dino.combatTargetId = null;
          dino.unreachableAirTimer = 0;
          return { moveX: 0, moveZ: 0, moveSpeed: 0 };
        }
        if (distTarget <= 2.2) {
          dino.yaw = this.lerpAngle(dino.yaw, Math.atan2(tx, tz), dt * 6);
          return { moveX: 0, moveZ: 0, moveSpeed: 0 };
        }
        const spinoSpd =
          dino.species === 'spinosaurus' && dino.waterBuffTimer > 0 ? 1.25 : 1.0;
        return {
          moveX: tx / Math.max(0.01, distTarget),
          moveZ: tz / Math.max(0.01, distTarget),
          moveSpeed: cfg.runSpeed * 0.94 * spinoSpd,
        };
      }
      dino.unreachableAirTimer = 0;
    }

    if (this.isTargetInMeleeReach(dino, combatTarget.position, attackReach)) {
      dino.yaw = this.lerpAngle(dino.yaw, Math.atan2(tx, tz), dt * 10);
      if (cfg.canFly) {
        dino.isFlying = combatTarget.isFlying;
        dino.targetAltitude = Math.max(combatTarget.position.y + 1.2, 2.5);
      }
      if (dino.attackCooldown <= 0) {
        dino.attackCooldown = dino.species === 'evolution_giga' ? 0.72 : 1.15;
        dino.attackAnimTimer = 0.36;
        const baseDmg = Math.max(10, cfg.riddenDamage || cfg.wildDamage || 16);
        const rallyBoost = dino.rallyBuffTimer > 0 ? 1.25 : 1.0;
        const spinoBoost =
          dino.species === 'spinosaurus' && dino.waterBuffTimer > 0 ? 1.25 : 1.0;
        const finalDmg = this.applyBiteDamageCap(
          dino.species,
          Math.round(baseDmg * rallyBoost * spinoBoost)
        );
        dino.lastCombatTime = this.currentElapsed;
        dino.isRegeneratingHp = false;
        dino.regenBoosted = false;
        this.damageDino(combatTarget.id, finalDmg, 0, null, 1, dino.id, 0, 0, true);
        if (
          combatTarget.hp <= 0 ||
          combatTarget.aiState === 'dead' ||
          combatTarget.aiState === 'unconscious'
        ) {
          dino.combatTargetId = null;
        }
      }
      return { moveX: 0, moveZ: 0, moveSpeed: 0 };
    }

    const spinoSpd =
      dino.species === 'spinosaurus' && dino.waterBuffTimer > 0 ? 1.25 : 1.0;
    const rallySpd = dino.rallyBuffTimer > 0 ? 1.2 : 1.0;
    const moveSpeed =
      (cfg.canFly ? (cfg.flySpeed ?? cfg.runSpeed) * 0.95 : cfg.runSpeed * 0.94) *
      spinoSpd *
      rallySpd;
    if (cfg.canFly) {
      dino.isFlying = distTarget > 7 || combatTarget.isFlying;
      dino.targetAltitude = Math.max(combatTarget.position.y + 1.8, 3.8);
    }
    return {
      moveX: tx / Math.max(0.01, distTarget),
      moveZ: tz / Math.max(0.01, distTarget),
      moveSpeed,
    };
  }

  /** Kiểm tra người chơi có đang trong giao tranh (bị quái đuổi/cắn hoặc đàn thú đang đánh) để tránh Auto-Save giữa trận */
  public isPlayerInActiveCombat(playerPos: THREE.Vector3): boolean {
    if (this.lastAttackedDinoTimer > 0 && this.lastAttackedDinoId) return true;
    if (
      this.lastAttackerDinoId &&
      this.currentElapsed - this.lastAttackedPlayerTime <= 6
    ) {
      return true;
    }
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (d.hp <= 0 || d.aiState === 'dead' || d.aiState === 'unconscious') continue;
      if (d.tamed && d.combatTargetId) return true;
      if (
        !d.tamed &&
        !d.isUnclaimed &&
        (d.aiState === 'chase' || d.aiState === 'attack') &&
        d.aggroTargetType === 'player'
      ) {
        const dx = d.position.x - playerPos.x;
        const dz = d.position.z - playerPos.z;
        if (dx * dx + dz * dz <= 38 * 38) return true;
      }
    }
    return false;
  }

  /** Ghi nhận khủng long hoang dã vừa gây sát thương lên người chơi hoặc thú người chơi đang cưỡi (duy trì 12 giây) */
  private recordPlayerAttacker(attacker: DinoEntity, nowSec: number): void {
    if (
      attacker.tamed ||
      attacker.isUnclaimed ||
      attacker.hp <= 0 ||
      attacker.aiState === 'dead' ||
      attacker.aiState === 'unconscious'
    ) {
      return;
    }
    this.lastAttackerDinoId = attacker.id;
    this.lastAttackedPlayerTime = nowSec;
  }

  /** Nhận diện 1 con quái hoang có đang đánh nhau với 1 con quái hoang khác còn sống và chưa bất tỉnh hay không */
  private isInWildBrawl(dino: DinoEntity): boolean {
    if (
      dino.tamed ||
      dino.isUnclaimed ||
      dino.hp <= 0 ||
      dino.aiState === 'dead' ||
      dino.aiState === 'unconscious' ||
      dino.aggroTargetType !== 'dino' ||
      !dino.wildTargetId
    ) {
      return false;
    }
    const rival = this.getDinoById(dino.wildTargetId);
    if (
      !rival ||
      rival.id === dino.id ||
      rival.tamed ||
      rival.isUnclaimed ||
      rival.hp <= 0 ||
      rival.aiState === 'dead' ||
      rival.aiState === 'unconscious' ||
      rival.aiState === 'carried' ||
      rival.aiState === 'shoulder'
    ) {
      return false;
    }
    return true;
  }

  /**
   * Kết thúc trận đánh hoang dã khi 1 trong 2 con chết hoặc bất tỉnh:
   * Con sống sót thực hiện hoạt ảnh ăn xác / hồi phục (nếu là thú ăn thịt & đối thủ chết)
   * rồi trở về trạng thái rảnh (wander) — KHÔNG tự động quay sang đuổi đánh người chơi vì đòn đánh ké trước đó.
   */
  private handleWildDuelEnded(defeatedDino: DinoEntity): void {
    const defeatedDied = defeatedDino.hp <= 0 || defeatedDino.aiState === 'dead';
    for (let i = 0; i < this.dinos.length; i++) {
      const survivor = this.dinos[i];
      if (
        survivor.id === defeatedDino.id ||
        survivor.tamed ||
        survivor.isUnclaimed ||
        survivor.hp <= 0 ||
        survivor.aiState === 'dead' ||
        survivor.aiState === 'unconscious'
      ) {
        continue;
      }
      const wasDuelingDefeated =
        survivor.aggroTargetType === 'dino' && survivor.wildTargetId === defeatedDino.id;
      const defeatedTargetedSurvivor =
        defeatedDino.aggroTargetType === 'dino' &&
        defeatedDino.wildTargetId === survivor.id &&
        survivor.aggroTargetType === 'dino';
      if (!wasDuelingDefeated && !defeatedTargetedSurvivor) continue;

      survivor.wildTargetId = null;
      survivor.aggroTargetType = 'none';
      if (survivor.aiState === 'chase' || survivor.aiState === 'attack') {
        survivor.aiState = 'wander';
      }
      // Giữ 1 nhịp bình tĩnh ngắn sau khi kết thúc trận đánh để không tự động nhảy vào người chơi đứng gần xem/đánh ké
      survivor.releasePeaceTimer = Math.max(survivor.releasePeaceTimer, 4.0);
      if (defeatedDied) {
        const sCfg = DINO_SPECIES[survivor.species];
        if (sCfg.diet === 'carnivore' || sCfg.diet === 'piscivore') {
          survivor.corpseEatTimer = Math.max(survivor.corpseEatTimer, 3.0);
        }
      }
    }

    defeatedDino.wildTargetId = null;
    defeatedDino.aggroTargetType = 'none';
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerDead: boolean,
    traps: TrapManager,
    buildings: BuildingManager,
    onDamagePlayer: (amount: number, attackerName: string) => void,
    playerSprinting = false,
    playerYaw = 0,
    cameraPos?: THREE.Vector3
  ): void {
    this.currentElapsed = elapsed;
    this.lastPlayerPos.copy(playerPos);
    const cullRadius = this.world.getCullRadius();
    const cullSq = cullRadius * cullRadius;

    // Đếm ngược 10 giây cho mục tiêu hoang dã người chơi vừa đánh trúng & 12 giây cho kẻ vừa tấn công người chơi/thú cưỡi
    if (this.lastAttackedDinoTimer > 0) {
      this.lastAttackedDinoTimer = Math.max(0, this.lastAttackedDinoTimer - dt);
      if (this.lastAttackedDinoTimer <= 0) {
        this.lastAttackedDinoId = null;
      }
    }
    if (
      this.lastAttackerDinoId &&
      elapsed - this.lastAttackedPlayerTime > DinoManager.PLAYER_ATTACKER_MEMORY_SEC
    ) {
      this.lastAttackerDinoId = null;
      this.lastAttackedPlayerTime = -Infinity;
    }

    // Ở chế độ Co-op Client: không tự chạy AI hoang dã mà nội suy mượt vị trí & hoạt ảnh từ Host!
    if (this.networkClientMode) {
      for (let i = this.dinos.length - 1; i >= 0; i--) {
        const dino = this.dinos[i];
        dino.hitTimer = Math.max(0, dino.hitTimer - dt);
        dino.attackAnimTimer = Math.max(0, dino.attackAnimTimer - dt);
        dino.passiveFeedCooldown = Math.max(0, dino.passiveFeedCooldown - dt);
        this.updateDinoPingBeam(dino, dt, elapsed);
        if (dino.aiState === 'ridden' || dino.aiState === 'shoulder') {
          this.setDinoCameraFade(dino, false);
          continue;
        }

        let moveSpeed = 0;
        const target = this.remoteTargets.get(dino.id);
        if (target) {
          const dist = dino.position.distanceTo(target.pos);
          if (dist > 22) {
            dino.position.copy(target.pos);
          } else {
            dino.position.lerp(target.pos, Math.min(1, dt * 11));
            moveSpeed = dist > 0.05 ? Math.min(14, dist * 5.5) : 0;
          }
          dino.yaw = this.lerpAngle(dino.yaw, target.yaw, dt * 11);
        }

        const dx = dino.position.x - playerPos.x;
        const dz = dino.position.z - playerPos.z;
        const effectiveCullSq =
          dino.actualHeight >= 15 ? (cullRadius + 45) * (cullRadius + 45) : cullSq;
        const inView = dx * dx + dz * dz <= effectiveCullSq;
        if (dino.group.visible !== inView) {
          dino.group.visible = inView;
        }
        dino.group.position.copy(dino.position);
        dino.group.rotation.y = dino.yaw;
        if (inView) {
          if (dino.variant === 'alpha' && dino.aiState !== 'dead') {
            dino.alphaAuraAcc += dt;
            if (dino.alphaAuraAcc >= 0.28) {
              dino.alphaAuraAcc = 0;
              this.spawnAlphaAuraWisp(dino.position, dino.actualHeight, dino.colliderRadius);
            }
          }
          this.updateDinoCameraProximityFade(dino, cameraPos);
          this.animateDinoPose(dino, dt, elapsed, moveSpeed);
        } else {
          this.setDinoCameraFade(dino, false);
        }
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.group.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          this.particles.splice(i, 1);
          continue;
        }
        p.velocity.y -= (p.gravity ?? 14) * dt;
        p.mesh.position.addScaledVector(p.velocity, dt);
        p.mesh.scale.setScalar(Math.max(0.01, 1 - p.life / p.maxLife));
      }
      this.updateDamagePopups(dt);
      return;
    }

    // Cập nhật hoạt ảnh sóng xung kích Gầm Địa Chấn (Object Pool)
    if (this.seismicWaveAge < 0.72) {
      this.seismicWaveAge += dt;
      const t = Math.min(1, this.seismicWaveAge / 0.72);
      const r = 1.5 + t * (this.seismicWaveMaxRadius - 1.5);
      this.seismicWaveRing.visible = true;
      this.seismicWaveRing.position.set(
        this.seismicWaveOrigin.x,
        this.seismicWaveOrigin.y + 0.35,
        this.seismicWaveOrigin.z
      );
      this.seismicWaveRing.scale.setScalar(r);
      (this.seismicWaveRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
      if (t >= 1) {
        this.seismicWaveRing.visible = false;
      }
    }
    this.seismicWarnRing.visible = false;

    // 1. Chạy Dynamic Biome Spawner định kỳ mỗi 1.2 giây để sinh/despawn theo quần xã quanh người chơi
    this.spawnerTimer += dt;
    if (this.spawnerTimer >= 1.2) {
      this.spawnerTimer = 0;
      this.runDynamicBiomeSpawner(playerPos);
    }

    // Xử lý cú cắn trong hệ sinh thái hoang dã (Wild-vs-Wild) mà không làm loãng XP / toast của người chơi
    const applyWildDinoAttack = (attacker: DinoEntity, victim: DinoEntity): void => {
      const aCfg = DINO_SPECIES[attacker.species];
      const vCfg = DINO_SPECIES[victim.species];
      const alphaBoost = attacker.variant === 'alpha' ? 2.0 : 1.0;
      const spinoBoost =
        attacker.species === 'spinosaurus' && attacker.waterBuffTimer > 0 ? 1.25 : 1.0;
      const wildLevelBoost = aCfg.isUltimateBoss ? 1.0 : 1 + (attacker.level - 1) * 0.015;
      let dmg = this.applyBiteDamageCap(
        attacker.species,
        Math.max(6, Math.round(aCfg.wildDamage * wildLevelBoost * alphaBoost * spinoBoost))
      );

      if (victim.species === 'doedicurus' && victim.isCurled) {
        dmg = Math.max(1, Math.round(dmg * 0.3));
      }
      if (vCfg.damageReduction && vCfg.damageReduction > 0 && dmg > 0) {
        dmg = Math.max(1, Math.round(dmg * (1 - vCfg.damageReduction)));
      }

      // Áp dụng Giáp Yên cưỡi giảm sát thương nhận vào cho thú đã thuần hóa
      if (victim.tamed && victim.hasSaddle) {
        dmg = this.applySaddleArmorMitigation(victim, dmg).finalDamage;
      }

      victim.hp = Math.max(0, victim.hp - dmg);
      victim.hitTimer = 0.26;
      if (victim.tamed) {
        victim.lastCombatTime = elapsed;
        victim.isRegeneratingHp = false;
        victim.regenBoosted = false;
      }
      if (attacker.tamed) {
        attacker.lastCombatTime = elapsed;
        attacker.isRegeneratingHp = false;
        attacker.regenBoosted = false;
      }
      this.spawnHitParticles(victim.position, 0xef4444);
      // Âm thanh đớp hàm & trúng đòn giữa quái hoang có giảm âm 3D tự động theo khoảng cách
      soundManager.playDinoVocal(attacker.species, 'bite', {
        isAlpha: attacker.variant === 'alpha',
        pos: attacker.position,
      });
      soundManager.playHitFlesh(dmg >= 55, victim.position);

      // Nếu quái hoang cắn trúng thú người chơi đang cưỡi -> ghi nhận kẻ tấn công chủ (duy trì 12 giây)
      if (victim.aiState === 'ridden') {
        this.recordPlayerAttacker(attacker, elapsed);
      }

      if (victim.position.distanceTo(playerPos) <= 38) {
        this.spawnDamagePopup(victim.position, victim.actualHeight, dmg, dmg >= 55);
      }

      // Knockback khi quái lớn cắn / húc trúng
      if (aCfg.sizeClass === 'large' && victim.hp > 0 && !victim.isBolaTrapped) {
        this.applyKnockback(victim, attacker.position, 9.5);
      }

      // Doedicurus cuộn tròn khi HP < 35%
      if (
        victim.species === 'doedicurus' &&
        !victim.isCurled &&
        victim.hp > 0 &&
        victim.hp / victim.maxHp < 0.35
      ) {
        victim.isCurled = true;
      }

      if (victim.hp <= 0) {
        const wasWildDuel =
          !attacker.tamed && !attacker.isUnclaimed && !victim.tamed && !victim.isUnclaimed;
        victim.aiState = 'dead';
        victim.isFlying = false;
        victim.isCurled = false;
        victim.isBolaTrapped = false;
        victim.bolaTimer = 0;
        victim.bearTrapTimer = 0;
        victim.poisonTimer = 0;
        victim.poisonTorporRemaining = 0;
        victim.bolaWrapMesh.visible = false;
        victim.wildFleeFromId = null;
        victim.corpseTimer = CORPSE_DURATION;
        victim.corpseHarvestLeft = 3;

        if (wasWildDuel) {
          // Kết thúc trận đấu hoang dã: con thắng ăn xác 3 giây (nếu là thú ăn thịt) rồi về trạng thái rảnh (wander), KHÔNG quay sang đánh người chơi!
          this.handleWildDuelEnded(victim);
          attacker.wildTargetId = null;
          attacker.aggroTargetType = 'none';
          attacker.aiState = 'wander';
          attacker.releasePeaceTimer = Math.max(attacker.releasePeaceTimer, 4.0);
          if (aCfg.diet === 'carnivore' || aCfg.diet === 'piscivore') {
            attacker.corpseEatTimer = 3.0;
          }
        } else {
          victim.wildTargetId = null;
          victim.aggroTargetType = 'none';
          attacker.wildTargetId = null;
          attacker.aggroTargetType = 'none';
          attacker.aiState = 'wander';
          if (aCfg.diet === 'carnivore' || aCfg.diet === 'piscivore') {
            attacker.corpseEatTimer = 3.0;
          }
        }
        return;
      }

      // Phản ứng AI của nạn nhân hoang dã
      if (!victim.tamed && !victim.isUnclaimed && victim.aiState !== 'unconscious') {
        if (vCfg.behavior === 'passive') {
          victim.aiState = 'flee';
          victim.aggroTargetType = 'none';
          victim.wildTargetId = null;
          victim.wildFleeFromId = attacker.id;
          victim.fleeTimer = 8;
          if (vCfg.canFly && !victim.isBolaTrapped) {
            victim.isFlying = true;
            victim.targetAltitude = Math.max(victim.position.y + 8, 16);
          }
        } else if (!victim.isCurled) {
          // Nhóm Trung lập (Trike, Stego, Anky, Therizino, Mammoth, Bronto...) & Hung dữ lập tức phản công khóa mục tiêu tay đôi!
          if (!attacker.tamed && !attacker.isUnclaimed) {
            if (!this.isInWildBrawl(victim)) {
              victim.aggroTargetType = 'dino';
              victim.wildTargetId = attacker.id;
              victim.corpseEatTimer = 0;
              victim.aiState = 'chase';
            }
          } else {
            victim.aggroTargetType = 'tamed_ally';
            victim.wildTargetId = attacker.id;
            victim.corpseEatTimer = 0;
            victim.aiState = 'chase';
          }
        }
      }
    };

    // 1.5. Đánh số đội hình ổn định cho các thú đã thuần đang đi theo / hộ vệ để tách góc sườn không chồng lên nhau
    this.followSlotMap.clear();
    let followSlotCounter = 0;
    for (let i = 0; i < this.dinos.length; i++) {
      const d = this.dinos[i];
      if (
        d.tamed &&
        d.aiState !== 'dead' &&
        d.aiState !== 'ridden' &&
        d.aiState !== 'shoulder' &&
        (d.aiState === 'tamed_follow' || d.aiState === 'tamed_attack') &&
        !d.combatTargetId
      ) {
        this.followSlotMap.set(d.id, followSlotCounter++);
      }
    }

    // 2. Cập nhật AI, Distance Culling & hoạt ảnh cho từng sinh vật (bọc try/catch cô lập lỗi từng cá thể)
    for (let i = this.dinos.length - 1; i >= 0; i--) {
      const dino = this.dinos[i];
      try {
      const cfg = DINO_SPECIES[dino.species];

      // Tự động dọn mục tiêu giao tranh / tay đôi đã chết, bất tỉnh hoặc không còn tồn tại để tránh khóa AI tại chỗ
      if (dino.wildTargetId) {
        const wt = this.getDinoById(dino.wildTargetId);
        if (!wt || wt.hp <= 0 || wt.aiState === 'dead' || wt.aiState === 'unconscious') {
          dino.wildTargetId = null;
          if (dino.aggroTargetType === 'dino') {
            dino.aggroTargetType = 'none';
            if (!dino.tamed && (dino.aiState === 'chase' || dino.aiState === 'attack')) {
              dino.aiState = 'wander';
            }
          }
        }
      }
      if (dino.wildFleeFromId) {
        const wf = this.getDinoById(dino.wildFleeFromId);
        if (!wf || wf.hp <= 0 || wf.aiState === 'dead' || wf.aiState === 'unconscious') {
          dino.wildFleeFromId = null;
          if (!dino.tamed && dino.aiState === 'flee') {
            dino.aiState = 'wander';
          }
        }
      }
      if (dino.combatTargetId) {
        const ct = this.getDinoById(dino.combatTargetId);
        if (!ct || ct.hp <= 0 || ct.aiState === 'dead' || ct.aiState === 'unconscious') {
          dino.combatTargetId = null;
          if (dino.tamed && dino.aiState !== 'ridden' && dino.aiState !== 'shoulder') {
            dino.aiState = dino.tamedPreference;
          }
        }
      }

      dino.attackCooldown = Math.max(0, dino.attackCooldown - dt);
      dino.attackAnimTimer = Math.max(0, dino.attackAnimTimer - dt);
      dino.hitTimer = Math.max(0, dino.hitTimer - dt);
      dino.skillCooldown = Math.max(0, dino.skillCooldown - dt);
      dino.rallyBuffTimer = Math.max(0, dino.rallyBuffTimer - dt);
      if (dino.rage > 0) {
        dino.rage = Math.max(0, dino.rage - 5.5 * dt);
      }
      dino.passiveFeedCooldown = Math.max(0, dino.passiveFeedCooldown - dt);
      dino.bolaImmuneTimer = Math.max(0, dino.bolaImmuneTimer - dt);
      dino.releasePeaceTimer = Math.max(0, dino.releasePeaceTimer - dt);
      dino.lastTorporHitTimer += dt;
      this.updateDinoPingBeam(dino, dt, elapsed);

      // Đếm ngược Bola (30s) -> hết giờ bật miễn nhiễm 10s
      if (dino.isBolaTrapped) {
        dino.bolaTimer -= dt;
        if (dino.bolaTimer <= 0) {
          dino.isBolaTrapped = false;
          dino.bolaTimer = 0;
          dino.bolaImmuneTimer = 10;
          dino.bolaWrapMesh.visible = false;
          useGameStore
            .getState()
            .pushNotice(`${dino.displayName} đã thoát khỏi dây trói Bola!`);
        }
      }

      // Đếm ngược Bẫy Gấu (tê liệt hoàn toàn 20s cho Wyvern / thú bay, 10s cho thú cạn) & miễn nhiễm 6s sau khi thoát
      if (dino.trapImmuneTimer > 0) {
        dino.trapImmuneTimer = Math.max(0, dino.trapImmuneTimer - dt);
      }
      if (dino.trapParalyzeTimer > 0) {
        dino.trapParalyzeTimer = Math.max(0, dino.trapParalyzeTimer - dt);
        dino.bearTrapTimer = dino.trapParalyzeTimer;
        dino.isTrapped = dino.trapParalyzeTimer > 0;
        if (dino.trapParalyzeTimer <= 0) {
          dino.isTrapped = false;
          dino.bearTrapTimer = 0;
          dino.trapImmuneTimer = 6;
          useGameStore
            .getState()
            .pushNotice(`${dino.displayName} đã thoát khỏi Bẫy Gấu (miễn nhiễm 6s)!`);
        }
      } else if (dino.bearTrapTimer > 0) {
        dino.bearTrapTimer = Math.max(0, dino.bearTrapTimer - dt);
      }

      // Cập nhật Độc gây mê tăng dần theo thời gian (DoT từ Mũi tên tẩm độc / Đạn tẩm độc) + hạt tím/xanh lá
      if (
        !dino.tamed &&
        dino.variant !== 'alpha' &&
        dino.aiState !== 'dead' &&
        dino.aiState !== 'unconscious' &&
        dino.poisonTimer > 0 &&
        dino.poisonTorporRemaining > 0
      ) {
        const tickTorpor = Math.min(dino.poisonTorporRemaining, dino.poisonRate * dt);
        dino.torpor = Math.min(dino.maxTorpor, dino.torpor + tickTorpor);
        dino.poisonTorporRemaining = Math.max(0, dino.poisonTorporRemaining - tickTorpor);
        dino.poisonTimer = Math.max(0, dino.poisonTimer - dt);
        dino.lastTorporHitTimer = 0;

        dino.poisonParticleAcc += dt;
        if (dino.poisonParticleAcc >= 0.24) {
          dino.poisonParticleAcc = 0;
          this.spawnPoisonWisp(dino.position, dino.actualHeight);
        }

        if (dino.torpor >= dino.maxTorpor) {
          dino.aiState = 'unconscious';
          dino.isFlying = false;
          dino.isCurled = false;
          dino.isBolaTrapped = false;
          dino.bolaTimer = 0;
          dino.bearTrapTimer = 0;
          dino.isTrapped = false;
          dino.trapParalyzeTimer = 0;
          dino.poisonTimer = 0;
          dino.poisonTorporRemaining = 0;
          dino.bolaWrapMesh.visible = false;
          dino.tamingProgress = 0;
          this.handleWildDuelEnded(dino);
          if (this.lastAttackedDinoId === dino.id) {
            this.lastAttackedDinoId = null;
            this.lastAttackedDinoTimer = 0;
          }
          if (this.lastAttackerDinoId === dino.id) {
            this.lastAttackerDinoId = null;
            this.lastAttackedPlayerTime = -Infinity;
          }
          useGameStore
            .getState()
            .pushNotice(
              `${dino.displayName} (Cấp ${dino.level}) đã ngấm độc và bất tỉnh! Lại gần bấm [E] để thuần hóa.`,
              'levelup'
            );
        }
      }

      // Khủng long định kỳ 45–90 giây thải ra 1 cục Phân khủng long (Phiomia nhanh gấp 3 lần!)
      if (
        dino.aiState !== 'dead' &&
        dino.aiState !== 'shoulder' &&
        dino.aiState !== 'carried' &&
        !dino.isFlying &&
        cfg.habitat !== 'aquatic'
      ) {
        dino.poopTimer -= dt;
        if (dino.poopTimer <= 0) {
          const poopMult = cfg.poopRateMultiplier ?? 1.0;
          dino.poopTimer = (45 + Math.random() * 45) / poopMult;
          const distP = Math.hypot(
            dino.position.x - playerPos.x,
            dino.position.z - playerPos.z
          );
          if (distP <= 135 && this.poops.length < MAX_POOPS) {
            this.spawnPoopBehind(dino);
          }
        }
      }

      // Giảm nhẹ Torpor khi sinh vật còn tỉnh và không bị đánh quá 5 giây
      if (
        !dino.tamed &&
        dino.aiState !== 'unconscious' &&
        dino.aiState !== 'dead' &&
        dino.torpor > 0 &&
        dino.lastTorporHitTimer > 5
      ) {
        const awakeDecay = Math.max(1.3, cfg.torporDecayPerSec * 0.45);
        dino.torpor = Math.max(0, dino.torpor - awakeDecay * dt);
      }

      // Kiểm tra chuyển vào/thoát trạng thái hoảng loạn bỏ chạy (Mặc định >=75%/<65%; Evolution Giga >=97%/<90%)
      if (
        !dino.tamed &&
        dino.variant !== 'alpha' &&
        cfg.tameType === 'knockout' &&
        dino.aiState !== 'unconscious' &&
        dino.aiState !== 'dead' &&
        dino.aiState !== 'carried'
      ) {
        const torporRatio = dino.torpor / dino.maxTorpor;
        const fleeThreshold = cfg.torporFleeThreshold ?? 0.75;
        const calmThreshold = cfg.torporFleeThreshold
          ? Math.max(0.65, cfg.torporFleeThreshold - 0.07)
          : 0.65;
        if (torporRatio >= fleeThreshold) {
          dino.aiState = 'torpor_flee';
          dino.wildTargetId = null;
          dino.aggroTargetType = 'none';
        } else if (dino.aiState === 'torpor_flee' && torporRatio < calmThreshold) {
          const resumePlayer = cfg.behavior === 'aggressive' && !playerDead;
          dino.aiState = resumePlayer ? 'chase' : 'wander';
          dino.aggroTargetType = resumePlayer ? 'player' : 'none';
        }
      }

      // Kiểm tra sập Bẫy Gấu (`bear_trap` / `large_bear_trap`, bán kính 3.5m):
      // Bắt được cả Wyvern Bão Táp / thú bay đang sà thấp (độ cao <= 6.5m) lẫn thú săn mồi vừa/lớn trên mặt đất!
      if (
        !dino.tamed &&
        dino.aiState !== 'dead' &&
        dino.aiState !== 'unconscious' &&
        dino.aiState !== 'carried' &&
        !dino.isTrapped &&
        dino.trapParalyzeTimer <= 0 &&
        dino.trapImmuneTimer <= 0
      ) {
        const trapRes = traps.tryTriggerBearTrap(
          dino.id,
          dino.position,
          cfg.sizeClass,
          Boolean(cfg.canFly),
          dino.species === 'storm_wyvern',
          dino.displayName
        );
        if (trapRes) {
          dino.isFlying = false;
          dino.isTrapped = true;
          dino.trapParalyzeTimer = trapRes.duration;
          dino.bearTrapTimer = trapRes.duration;
          dino.trapLockX = trapRes.trapX;
          dino.trapLockY = trapRes.trapY;
          dino.trapLockZ = trapRes.trapZ;
          dino.position.set(trapRes.trapX, trapRes.trapY, trapRes.trapZ);
          dino.velocityY = 0;
          dino.knockbackVelX = 0;
          dino.knockbackVelZ = 0;
          this.onDinoBearTrapped?.(
            dino.id,
            trapRes.trapId,
            trapRes.duration,
            trapRes.trapX,
            trapRes.trapY,
            trapRes.trapZ
          );
        }
      }

      // Spinosaurus water buff countdown
      if (dino.waterBuffTimer > 0) {
        dino.waterBuffTimer = Math.max(0, dino.waterBuffTimer - dt);
      }
      if (dino.species === 'spinosaurus' && dino.position.y <= this.world.waterLevel + 0.55) {
        dino.waterBuffTimer = 15;
      }

      // Argentavis hồi máu nhanh sau khi hạ gục mục tiêu
      if (dino.regenTimer > 0) {
        dino.regenTimer = Math.max(0, dino.regenTimer - dt);
        dino.hp = Math.min(dino.maxHp, dino.hp + 14 * dt);
      }

      // Tự phục hồi HP ngoài giao tranh cho thú đã thuần (sau 8s rời giao tranh: 1.5%/s, hoặc 3%/s khi có thức ăn trong túi)
      if (dino.tamed) {
        this.tickTamedHpRegen(dino, dt, elapsed, playerPos);
      }

      // Đang đeo trên vai người chơi
      if (dino.aiState === 'shoulder') {
        if (dino.cameraFadeActive) this.setDinoCameraFade(dino, false);
        dino.position.copy(playerPos);
        continue;
      }

      // Distance Culling cho sinh vật (ẩn mesh vượt bán kính 140 Cao / 90 Thấp; cự thú >=15m mở rộng thêm +45m)
      if (dino.aiState !== 'ridden') {
        const dxCull = dino.position.x - playerPos.x;
        const dzCull = dino.position.z - playerPos.z;
        const effectiveCullSq =
          dino.actualHeight >= 15 ? (cullRadius + 45) * (cullRadius + 45) : cullSq;
        const inView = dxCull * dxCull + dzCull * dzCull <= effectiveCullSq;
        if (dino.group.visible !== inView) {
          dino.group.visible = inView;
        }
      }

      // Hào quang / khói đỏ rực bay lên quanh biến thể đột biến Alpha
      if (dino.variant === 'alpha' && dino.aiState !== 'dead' && dino.group.visible) {
        dino.alphaAuraAcc += dt;
        if (dino.alphaAuraAcc >= 0.26) {
          dino.alphaAuraAcc = 0;
          this.spawnAlphaAuraWisp(dino.position, dino.actualHeight, dino.colliderRadius);
        }
      }

      // Đang bị Argentavis cắp bay theo
      if (dino.aiState === 'carried' && dino.carriedByDinoId) {
        const carrier = this.getDinoById(dino.carriedByDinoId);
        if (carrier && carrier.aiState === 'ridden') {
          dino.position.set(
            carrier.position.x,
            carrier.position.y - 1.35,
            carrier.position.z
          );
          dino.yaw = carrier.yaw;
          dino.group.position.copy(dino.position);
          dino.group.rotation.y = dino.yaw;
          this.animateDinoPose(dino, dt, elapsed, 0);
          continue;
        } else {
          dino.carriedByDinoId = null;
          dino.aiState = dino.tamed ? dino.tamedPreference : 'wander';
        }
      }

      if (dino.aiState === 'dead') {
        if (dino.cameraFadeActive) this.setDinoCameraFade(dino, false);
        dino.corpseTimer -= dt;
        this.animateDinoPose(dino, dt, elapsed, 0);
        if (dino.corpseTimer <= 0) {
          this.removeDinoAndQueueRespawn(dino);
        }
        continue;
      }

      if (dino.aiState === 'unconscious') {
        dino.torpor = Math.max(0, dino.torpor - cfg.torporDecayPerSec * dt);
        const groundY = this.world.getTerrainHeight(dino.position.x, dino.position.z);
        if (cfg.habitat !== 'aquatic') {
          dino.position.y = Math.max(groundY, this.world.waterLevel - 0.1);
        }
        dino.group.position.copy(dino.position);
        this.animateDinoPose(dino, dt, elapsed, 0);

        if (dino.torpor <= 0) {
          dino.aiState = 'wander';
          dino.tamingProgress = 0;
          dino.tamingMultiplier = 1;
          useGameStore
            .getState()
            .pushNotice(`${dino.displayName} (Cấp ${dino.level}) đã tỉnh dậy!`, 'warning');
        }
        continue;
      }

      // === TÊ LIỆT HOÀN TOÀN KHI DÍNH BẪY GẤU (`isTrapped && trapParalyzeTimer > 0`) ===
      // Khóa chặt tại tọa độ bẫy: KHÔNG thể cất cánh, KHÔNG thể di chuyển, KHÔNG thể xoay hướng hay tấn công!
      if (dino.isTrapped && dino.trapParalyzeTimer > 0) {
        dino.isFlying = false;
        dino.position.set(dino.trapLockX, dino.trapLockY, dino.trapLockZ);
        dino.velocityY = 0;
        dino.knockbackVelX = 0;
        dino.knockbackVelZ = 0;
        dino.group.position.copy(dino.position);
        dino.group.rotation.y = dino.yaw;
        this.updateDinoCameraProximityFade(dino, cameraPos);
        this.animateDinoPose(dino, dt, elapsed, 0);
        continue;
      }

      if (dino.aiState === 'ridden' || dino.id === useGameStore.getState().ridingDinoId) {
        dino.aiState = 'ridden';
        continue;
      }

      // Thú đang đứng gọn trên boong Bè Gỗ / Thuyền Máy vượt biển (vị trí do BoatManager đồng bộ)
      if (dino.boardedBoatId) {
        dino.stamina = Math.min(dino.maxStamina, dino.stamina + 14 * dt);
        this.updateDinoCameraProximityFade(dino, cameraPos);
        this.animateDinoPose(dino, dt, elapsed, 0);
        continue;
      }

      dino.stamina = Math.min(dino.maxStamina, dino.stamina + 14 * dt);

      // Doedicurus tự mở cuộn khi HP hồi trên 50% hoặc không bị đánh sau lúc dài
      if (dino.species === 'doedicurus' && dino.isCurled) {
        dino.hp = Math.min(dino.maxHp, dino.hp + 4 * dt);
        if (dino.hp / dino.maxHp >= 0.5) {
          dino.isCurled = false;
        }
        this.updateDinoCameraProximityFade(dino, cameraPos);
        this.animateDinoPose(dino, dt, elapsed, 0);
        continue;
      }

      const dxPlayer = playerPos.x - dino.position.x;
      const dzPlayer = playerPos.z - dino.position.z;
      const distToPlayer = Math.hypot(dxPlayer, dzPlayer);

      let moveSpeed = 0;
      let moveX = 0;
      let moveZ = 0;

      // Phát hiện mục tiêu (Người chơi & Quái hoang khác loài trong bán kính 100m quanh người chơi)
      // Khi đang đánh nhau với quái hoang khác (isInWildBrawl), bỏ qua hoàn toàn việc quét người chơi!
      if (
        !dino.tamed &&
        !dino.isUnclaimed &&
        !this.isInWildBrawl(dino) &&
        dino.aiState === 'wander' &&
        dino.corpseEatTimer <= 0
      ) {
        const playerEligible =
          !playerDead &&
          dino.releasePeaceTimer <= 0 &&
          distToPlayer <= cfg.detectRange &&
          (cfg.habitat !== 'aquatic' || playerPos.y <= this.world.waterLevel + 0.65);

        if (cfg.behavior === 'territorial' && playerEligible) {
          dino.wildTargetId = null;
          dino.aggroTargetType = 'player';
          dino.aiState = 'warning';
          dino.warningTimer = 2.4;
          dino.roarAnimTimer = 0.9;
          this.spawnRoarBreathPuff(dino);
          soundManager.playDinoVocal(dino.species, 'roar', {
            isAlpha: dino.variant === 'alpha',
            pos: dino.position,
          });
          useGameStore
            .getState()
            .pushNotice(
              `${dino.displayName} đang cảnh báo lãnh thổ! Hãy lùi lại!`,
              'warning'
            );
        } else if (cfg.behavior === 'aggressive') {
          let bestWild: DinoEntity | null = null;
          let bestWildDist = Infinity;

          // Chỉ quét quái hoang đánh nhau trong bán kính 100 đơn vị quanh người chơi & giãn nhịp để tối ưu FPS
          dino.wildScanTimer -= dt;
          if (distToPlayer <= 100 && dino.wildScanTimer <= 0) {
            dino.wildScanTimer = 0.55 + Math.random() * 0.45;
            const scanRange = Math.max(28, Math.min(35, cfg.detectRange + 8));
            for (let j = 0; j < this.dinos.length; j++) {
              const other = this.dinos[j];
              if (
                other.id === dino.id ||
                other.species === dino.species ||
                other.tamed ||
                other.isUnclaimed ||
                other.hp <= 0 ||
                other.aiState === 'dead' ||
                other.aiState === 'unconscious' ||
                other.aiState === 'carried' ||
                other.aiState === 'shoulder'
              ) {
                continue;
              }
              const dOther = dino.position.distanceTo(other.position);
              if (dOther > scanRange || dOther >= bestWildDist) continue;

              // Đảm bảo tương thích môi trường (cá biển không đuổi thú trên đồi, thú cạn không đuổi cá giữa biển)
              const otherTerrain = this.world.getTerrainHeight(other.position.x, other.position.z);
              if (cfg.habitat === 'aquatic' && otherTerrain > -0.45) continue;
              if (cfg.habitat === 'land' && (otherTerrain < 0.25 || other.isFlying)) continue;

              bestWildDist = dOther;
              bestWild = other;
            }
          }

          if (playerEligible && (!bestWild || distToPlayer <= bestWildDist)) {
            dino.wildTargetId = null;
            dino.aggroTargetType = 'player';
            dino.aiState = 'chase';
            dino.roarAnimTimer = 0.9;
            this.spawnRoarBreathPuff(dino);
            soundManager.playDinoVocal(dino.species, 'roar', {
              isAlpha: dino.variant === 'alpha',
              pos: dino.position,
            });
          } else if (bestWild) {
            dino.wildTargetId = bestWild.id;
            dino.aggroTargetType = 'dino';
            dino.aiState = 'chase';
          }
        } else if (cfg.behavior === 'passive' && distToPlayer <= 100) {
          // Nhóm thụ động: bỏ chạy hoảng loạn nếu có quái ăn thịt áp sát trong 11m
          dino.wildScanTimer -= dt;
          if (dino.wildScanTimer <= 0) {
            dino.wildScanTimer = 0.65 + Math.random() * 0.45;
            for (let j = 0; j < this.dinos.length; j++) {
              const other = this.dinos[j];
              if (
                other.id === dino.id ||
                other.species === dino.species ||
                other.tamed ||
                other.hp <= 0 ||
                other.aiState === 'dead' ||
                other.aiState === 'unconscious'
              ) {
                continue;
              }
              if (DINO_SPECIES[other.species].behavior !== 'aggressive') continue;
              if (dino.position.distanceTo(other.position) <= 11.5) {
                dino.aiState = 'flee';
                dino.wildFleeFromId = other.id;
                dino.fleeTimer = 6.5;
                if (cfg.canFly && !dino.isBolaTrapped) {
                  dino.isFlying = true;
                  dino.targetAltitude = Math.max(dino.position.y + 8, 16);
                }
                break;
              }
            }
          }
        }
      }

      // Xử lý Phản kháng cận chiến khi bị trói Bola (khóa tọa độ x/z tại chỗ nhưng vẫn xoay chậm & cắn phía trước!)
      if (dino.isBolaTrapped && !dino.tamed && !dino.isUnclaimed) {
        moveSpeed = 0;
        const alphaScale = dino.variant === 'alpha' ? 1.15 : 1;
        const bolaBiteRange = dino.colliderRadius * alphaScale + 2.2;
        const fwdX = Math.sin(dino.yaw);
        const fwdZ = Math.cos(dino.yaw);

        if (cfg.wildDamage > 0) {
          // Ưu tiên kiểm tra người chơi đứng trong tầm cắn cận chiến trước mặt nó
          // (Ngoại trừ khi quái hoang đang đánh nhau với quái hoang khác: tuyệt đối không cắn người chơi!)
          const inWildBrawl = this.isInWildBrawl(dino);
          let retaliated = false;
          if (
            !inWildBrawl &&
            !playerDead &&
            this.isTargetInMeleeReach(dino, playerPos, bolaBiteRange)
          ) {
            const dotP =
              distToPlayer > 0.01 ? (dxPlayer * fwdX + dzPlayer * fwdZ) / distToPlayer : 1;
            // Nếu người chơi chưa vòng hẳn ra sau đuôi -> xoay thân chậm về phía người chơi
            if (dotP > -0.15) {
              dino.yaw = this.lerpAngle(dino.yaw, Math.atan2(dxPlayer, dzPlayer), dt * 1.45);
            }
            // Chỉ tung đòn cắn khi mục tiêu nằm trong góc phía trước đầu (~140°)
            if (dotP >= 0.35 && dino.attackCooldown <= 0) {
              dino.attackCooldown = dino.species === 'evolution_giga' ? 0.85 : 1.4;
              dino.attackAnimTimer = 0.4;
              const alphaBoost = dino.variant === 'alpha' ? 2.0 : 1.0;
              const spinoBoost =
                dino.species === 'spinosaurus' && dino.waterBuffTimer > 0 ? 1.25 : 1.0;
              const wildLevelBoost = cfg.isUltimateBoss ? 1.0 : 1 + (dino.level - 1) * 0.015;
              onDamagePlayer(
                this.applyBiteDamageCap(
                  dino.species,
                  Math.round(cfg.wildDamage * wildLevelBoost * alphaBoost * spinoBoost)
                ),
                dino.displayName
              );
              soundManager.playDinoVocal(dino.species, 'bite', {
                isAlpha: dino.variant === 'alpha',
                pos: dino.position,
              });
              this.recordPlayerAttacker(dino, elapsed);
            }
            retaliated = true;
          }

          // Nếu có sinh vật khác (hoang dã hoặc thú thuần) đứng sát trước đầu khi đang bị trói -> cũng cắn trả!
          if (!retaliated) {
            let closeOther: DinoEntity | null = null;
            let closeOtherDist = Infinity;
            for (let j = 0; j < this.dinos.length; j++) {
              const other = this.dinos[j];
              if (
                other.id === dino.id ||
                other.hp <= 0 ||
                other.aiState === 'dead' ||
                other.aiState === 'unconscious' ||
                other.aiState === 'shoulder' ||
                other.aiState === 'carried'
              ) {
                continue;
              }
              if (inWildBrawl && (other.tamed || other.isUnclaimed)) continue;
              if (!other.tamed && other.species === dino.species) continue;
              const dO = Math.hypot(
                other.position.x - dino.position.x,
                other.position.z - dino.position.z
              );
              const limitO = bolaBiteRange + other.colliderRadius * 0.45;
              if (
                dO <= limitO &&
                dO < closeOtherDist &&
                this.isTargetInMeleeReach(dino, other.position, limitO)
              ) {
                closeOtherDist = dO;
                closeOther = other;
              }
            }
            if (closeOther) {
              const ox = closeOther.position.x - dino.position.x;
              const oz = closeOther.position.z - dino.position.z;
              const dotO = closeOtherDist > 0.01 ? (ox * fwdX + oz * fwdZ) / closeOtherDist : 1;
              if (dotO > -0.15) {
                dino.yaw = this.lerpAngle(dino.yaw, Math.atan2(ox, oz), dt * 1.45);
              }
              if (dotO >= 0.35 && dino.attackCooldown <= 0) {
                dino.attackCooldown = dino.species === 'evolution_giga' ? 0.85 : 1.4;
                dino.attackAnimTimer = 0.4;
                applyWildDinoAttack(dino, closeOther);
              }
            }
          }
        }
      } else if (!dino.tamed && !dino.isUnclaimed && dino.corpseEatTimer > 0) {
        // Quái ăn thịt dừng cúi đầu ăn xác 3 giây sau khi hạ gục con mồi, hồi tổng cộng +20% HP
        dino.corpseEatTimer = Math.max(0, dino.corpseEatTimer - dt);
        dino.hp = Math.min(dino.maxHp, dino.hp + ((dino.maxHp * 0.2) / 3.0) * dt);
        moveSpeed = 0;
        if (Math.random() < dt * 2.5) {
          this.spawnHitParticles(dino.position, 0xdc2626);
        }
      } else if (dino.aiState === 'torpor_flee') {
        // Hoảng loạn bỏ chạy ngược hướng người chơi ở tốc độ cao (kể cả Rex/Raptor/Spino/Theri!)
        dino.wildTargetId = null;
        dino.aggroTargetType = 'none';
        const awayLen = Math.max(0.01, distToPlayer);
        moveX = -dxPlayer / awayLen;
        moveZ = -dzPlayer / awayLen;
        moveSpeed =
          (cfg.canFly && !dino.isBolaTrapped
            ? cfg.flySpeed ?? cfg.runSpeed
            : cfg.runSpeed) * 0.92;
      } else if (dino.aiState === 'warning') {
        dino.warningTimer -= dt;
        dino.yaw = this.lerpAngle(dino.yaw, Math.atan2(dxPlayer, dzPlayer), dt * 6);
        dino.attackAnimTimer = 0.2;
        if (distToPlayer > cfg.detectRange + 4) {
          dino.aiState = 'wander';
          dino.aggroTargetType = 'none';
        } else if (dino.warningTimer <= 0) {
          dino.aggroTargetType = 'player';
          dino.aiState = 'chase';
        }
      } else if (dino.aiState === 'flee') {
        dino.fleeTimer -= dt;
        if (dino.fleeTimer <= 0) {
          dino.aiState = 'wander';
          dino.wildFleeFromId = null;
        } else {
          // Chạy ngược hướng kẻ thù (quái ăn thịt nếu có, ngược lại chạy khỏi người chơi)
          const threat = dino.wildFleeFromId ? this.getDinoById(dino.wildFleeFromId) : undefined;
          if (threat && threat.hp > 0 && threat.aiState !== 'dead') {
            const dxT = threat.position.x - dino.position.x;
            const dzT = threat.position.z - dino.position.z;
            const lenT = Math.max(0.01, Math.hypot(dxT, dzT));
            moveX = -dxT / lenT;
            moveZ = -dzT / lenT;
          } else {
            const awayLen = Math.max(0.01, distToPlayer);
            moveX = -dxPlayer / awayLen;
            moveZ = -dzPlayer / awayLen;
          }
          moveSpeed = (cfg.canFly ? cfg.flySpeed ?? cfg.runSpeed : cfg.runSpeed) * 0.82;
        }
      } else if (dino.aiState === 'chase' || dino.aiState === 'attack') {
        // Nhánh A: Quái hoang đang tay đôi với 1 con quái hoang khác loài HOẶC phản công thú thuần của người chơi
        if (
          !dino.tamed &&
          !dino.isUnclaimed &&
          dino.wildTargetId &&
          (dino.aggroTargetType === 'dino' || dino.aggroTargetType === 'tamed_ally')
        ) {
          const isWildDuel = dino.aggroTargetType === 'dino';
          const prey = this.getDinoById(dino.wildTargetId);
          const preyDist = prey
            ? Math.hypot(prey.position.x - dino.position.x, prey.position.z - dino.position.z)
            : Infinity;
          const maxPreyDist = Math.max(42, dino.colliderRadius * 2 + 28);
          const invalidPrey =
            !prey ||
            (isWildDuel ? prey.tamed || prey.isUnclaimed : !prey.tamed) ||
            prey.hp <= 0 ||
            prey.aiState === 'dead' ||
            prey.aiState === 'unconscious' ||
            prey.aiState === 'carried' ||
            prey.aiState === 'shoulder' ||
            preyDist > maxPreyDist ||
            distToPlayer > 125;

          if (invalidPrey) {
            dino.wildTargetId = null;
            dino.aggroTargetType = 'none';
            dino.aiState = 'wander';
            if (isWildDuel) {
              dino.releasePeaceTimer = Math.max(dino.releasePeaceTimer, 4.0);
            }
          } else {
            const px = prey.position.x - dino.position.x;
            const pz = prey.position.z - dino.position.z;
            const reach = Math.max(
              cfg.attackRange,
              dino.colliderRadius + prey.colliderRadius + 1.8
            );

            // Quái dưới đất KHÔNG thể đánh trúng mục tiêu bay cao quá maxReachY; chờ bên dưới tối đa 5s (hoặc >15m) rồi bỏ đuổi
            const preyAboveGroundReach =
              !cfg.canFly && prey.position.y > this.getGroundMeleeMaxReachY(dino);
            if (preyAboveGroundReach) {
              const preyGroundY = this.world.getTerrainHeight(prey.position.x, prey.position.z);
              const preyAlt = prey.position.y - preyGroundY;
              dino.unreachableAirTimer += dt;
              if (dino.unreachableAirTimer >= 5.0 || preyAlt > 15) {
                dino.wildTargetId = null;
                dino.aggroTargetType = 'none';
                dino.aiState = 'wander';
                dino.unreachableAirTimer = 0;
              } else if (preyDist > 2.0) {
                dino.aiState = 'chase';
                moveX = px / Math.max(0.01, preyDist);
                moveZ = pz / Math.max(0.01, preyDist);
                const spinoSpd =
                  dino.species === 'spinosaurus' && dino.waterBuffTimer > 0 ? 1.25 : 1.0;
                moveSpeed = cfg.runSpeed * 0.72 * spinoSpd;
              } else {
                dino.aiState = 'chase';
                dino.yaw = this.lerpAngle(dino.yaw, Math.atan2(px, pz), dt * 5);
                moveSpeed = 0;
              }
            } else {
              dino.unreachableAirTimer = 0;
              if (this.isTargetInMeleeReach(dino, prey.position, reach)) {
                dino.aiState = 'attack';
                dino.yaw = this.lerpAngle(dino.yaw, Math.atan2(px, pz), dt * 8);
                if (dino.attackCooldown <= 0 && cfg.wildDamage > 0) {
                  dino.attackCooldown = dino.species === 'evolution_giga' ? 0.85 : 1.35;
                  dino.attackAnimTimer = 0.4;
                  applyWildDinoAttack(dino, prey);
                  // Titanosaur phản công dậm chân địa chấn: khi đang đánh nhau với quái hoang khác -> tuyệt đối KHÔNG gây sát thương lan cho người chơi!
                  if (dino.species === 'titanosaur') {
                    this.triggerWildTitanosaurStomp(
                      dino,
                      prey.id,
                      playerPos,
                      isWildDuel || playerDead,
                      onDamagePlayer,
                      elapsed
                    );
                  }
                }
              } else {
                dino.aiState = 'chase';
                moveX = px / Math.max(0.01, preyDist);
                moveZ = pz / Math.max(0.01, preyDist);
                const spinoSpd =
                  dino.species === 'spinosaurus' && dino.waterBuffTimer > 0 ? 1.25 : 1.0;
                moveSpeed = cfg.runSpeed * 0.72 * spinoSpd;
                if (cfg.canFly) {
                  dino.isFlying = preyDist > 8 || prey.isFlying;
                  dino.targetAltitude = Math.max(prey.position.y + 1.6, 3.2);
                }
              }
            }
          }
        } else {
          // Nhánh B: Quái hoang truy đuổi & tấn công người chơi
          // Nếu là Titan Chúa Tể (150.000 HP): kích hoạt Phase 2 Cuồng Nộ (< 50% HP) & Tuyệt kỹ Gầm Địa Chấn!
          if (cfg.isUltimateBoss && !playerDead) {
            if (!dino.isEnraged && dino.hp < dino.maxHp * 0.5) {
              dino.isEnraged = true;
              this.setApexSovereignEnrageVisuals(dino);
              soundManager.playSeismicRoar(dino.position);
              useGameStore
                .getState()
                .triggerSovereignAlert(
                  '🔥 TITAN CHÚA TỂ CUỒNG NỘ (HP < 50%)! Gầm Địa Chấn hồi chiêu 10s & triệu hồi 2 Quái Alpha!',
                  7000
                );
              if (!dino.enrageSummoned) {
                dino.enrageSummoned = true;
                const summons: DinoSpecies[] = ['rex', 'carnotaurus'];
                for (let s = 0; s < summons.length; s++) {
                  const ang = dino.yaw + (s === 0 ? 1.15 : -1.15);
                  const sx = dino.position.x + Math.sin(ang) * 18;
                  const sz = dino.position.z + Math.cos(ang) * 18;
                  const sy = this.world.getTerrainHeight(sx, sz);
                  const add = this.spawnDinoAt(summons[s], sx, sy, sz, 60, 'alpha');
                  add.aiState = 'chase';
                  add.aggroTargetType = 'player';
                }
              }
            }

            dino.seismicCooldown = Math.max(0, dino.seismicCooldown - dt);
            if (dino.seismicTelegraphTimer > 0) {
              dino.seismicTelegraphTimer -= dt;
              dino.yaw = this.lerpAngle(dino.yaw, Math.atan2(dxPlayer, dzPlayer), dt * 4);
              this.seismicWarnRing.visible = true;
              this.seismicWarnRing.position.set(dino.position.x, dino.position.y + 0.28, dino.position.z);
              const pulse = 0.94 + Math.sin(elapsed * 22) * 0.06;
              this.seismicWarnRing.scale.setScalar(pulse);
              if (dino.headPivot) {
                dino.headPivot.rotation.x = -0.42;
              }
              if (dino.jawPivot) {
                dino.jawPivot.rotation.x = 0.52;
              }
              if (dino.seismicTelegraphTimer <= 0) {
                dino.seismicTelegraphTimer = 0;
                dino.seismicCooldown = dino.isEnraged ? 10.0 : 14.0;
                this.triggerSeismicRoarBlast(dino, playerPos, playerDead, elapsed);
              }
            } else if (dino.seismicCooldown <= 0 && distToPlayer <= 44) {
              dino.seismicTelegraphTimer = 1.5;
              soundManager.playSeismicRoar(dino.position);
              useGameStore
                .getState()
                .pushNotice(
                  '⚠️ TITAN CHÚA TỂ SẮP GẦM ĐỊA CHẤN (1.5s)! Hãy NHẢY LÊN hoặc BAY để né sóng xung kích!',
                  'warning'
                );
            }
          }

          const maxAggroDist = cfg.isUltimateBoss ? 85 : Math.max(30, cfg.attackRange + 16);
          const lostAggro =
            playerDead ||
            distToPlayer > maxAggroDist ||
            (cfg.habitat === 'aquatic' && playerPos.y > this.world.waterLevel + 1.2);

          if (lostAggro) {
            dino.aiState = 'wander';
            dino.aggroTargetType = 'none';
            dino.seismicTelegraphTimer = 0;
            dino.unreachableAirTimer = 0;
          } else if (dino.seismicTelegraphTimer > 0) {
            dino.aiState = 'attack';
            moveSpeed = 0;
          } else if (!cfg.canFly && playerPos.y > this.getGroundMeleeMaxReachY(dino)) {
            // Người chơi (hoặc thú bay đang cưỡi) đã bay vượt tầm với Y của quái dưới đất -> chặn đánh, chờ tối đa 5s (hoặc >15m) rồi bỏ đuổi!
            const pGroundY = this.world.getTerrainHeight(playerPos.x, playerPos.z);
            const pAltAboveGround = playerPos.y - pGroundY;
            dino.unreachableAirTimer += dt;
            if (dino.unreachableAirTimer >= 5.0 || pAltAboveGround > 15) {
              dino.aiState = 'wander';
              dino.aggroTargetType = 'none';
              dino.seismicTelegraphTimer = 0;
              dino.unreachableAirTimer = 0;
            } else if (distToPlayer > 2.2) {
              dino.aiState = 'chase';
              moveX = dxPlayer / Math.max(0.01, distToPlayer);
              moveZ = dzPlayer / Math.max(0.01, distToPlayer);
              const spinoSpd =
                dino.species === 'spinosaurus' && dino.waterBuffTimer > 0 ? 1.25 : 1.0;
              moveSpeed = cfg.runSpeed * 0.68 * spinoSpd;
            } else {
              dino.aiState = 'chase';
              dino.yaw = this.lerpAngle(dino.yaw, Math.atan2(dxPlayer, dzPlayer), dt * 5);
              moveSpeed = 0;
            }
          } else {
            dino.unreachableAirTimer = 0;
            if (this.isTargetInMeleeReach(dino, playerPos, cfg.attackRange)) {
              dino.aiState = 'attack';
              dino.yaw = this.lerpAngle(dino.yaw, Math.atan2(dxPlayer, dzPlayer), dt * 8);
              if (dino.attackCooldown <= 0 && cfg.wildDamage > 0) {
                dino.attackCooldown = dino.species === 'evolution_giga' ? 0.85 : 1.35;
                dino.attackAnimTimer = 0.36;
                const alphaBoost = dino.variant === 'alpha' ? 2.0 : 1.0;
                const spinoBoost =
                  dino.species === 'spinosaurus' && dino.waterBuffTimer > 0 ? 1.25 : 1.0;
                const wildLevelBoost = cfg.isUltimateBoss ? 1.0 : 1 + (dino.level - 1) * 0.015;
                onDamagePlayer(
                  this.applyBiteDamageCap(
                    dino.species,
                    Math.round(cfg.wildDamage * wildLevelBoost * alphaBoost * spinoBoost)
                  ),
                  dino.displayName
                );
                soundManager.playDinoVocal(dino.species, 'bite', {
                  isAlpha: dino.variant === 'alpha',
                  pos: dino.position,
                });
                this.recordPlayerAttacker(dino, elapsed);
                // Titanosaur dậm chân gây sát thương diện rộng chấn động mặt đất
                if (dino.species === 'titanosaur') {
                  this.triggerWildTitanosaurStomp(dino, null, playerPos, true, onDamagePlayer, elapsed);
                }
              }
            } else {
              dino.aiState = 'chase';
              moveX = dxPlayer / Math.max(0.01, distToPlayer);
              moveZ = dzPlayer / Math.max(0.01, distToPlayer);
              const spinoSpd =
                dino.species === 'spinosaurus' && dino.waterBuffTimer > 0 ? 1.25 : 1.0;
              moveSpeed = cfg.runSpeed * 0.68 * spinoSpd;
            }
          }
        }
      } else if (dino.aiState === 'tamed_attack') {
        // === CHẾ ĐỘ ⚔️ TẤN CÔNG (Chủ động): Đánh mục tiêu bạn tấn công, kẻ tấn công bạn, hoặc quái bạn nhắm tâm (<=25m) ===
        const isValidCombatTarget = (cand: DinoEntity | undefined): cand is DinoEntity => {
          if (!cand || cand.id === dino.id) return false;
          if (
            cand.tamed ||
            cand.isUnclaimed ||
            cand.hp <= 0 ||
            cand.aiState === 'dead' ||
            cand.aiState === 'unconscious'
          ) {
            return false;
          }
          if (cand.aiState === 'carried' || cand.aiState === 'shoulder') return false;
          const dPlayer = cand.position.distanceTo(playerPos);
          const dSelf = cand.position.distanceTo(dino.position);
          if (dPlayer > 45 || dSelf > 45) return false;
          // Sinh vật đại dương không lao lên cạn
          if (cfg.habitat === 'aquatic') {
            const targetH = this.world.getTerrainHeight(cand.position.x, cand.position.z);
            if (targetH > -0.6) return false;
          }
          return true;
        };

        let combatTarget: DinoEntity | null = null;
        if (!playerDead) {
          // Ưu tiên 1: mục tiêu hoang dã người chơi vừa đánh trúng
          const attacked = this.lastAttackedDinoId
            ? this.getDinoById(this.lastAttackedDinoId)
            : undefined;
          if (isValidCombatTarget(attacked)) {
            combatTarget = attacked;
          } else {
            // Ưu tiên 2: quái hoang vừa tấn công người chơi hoặc thú đang cưỡi (trong 12 giây)
            const attacker =
              this.lastAttackerDinoId &&
              elapsed - this.lastAttackedPlayerTime <= DinoManager.PLAYER_ATTACKER_MEMORY_SEC
                ? this.getDinoById(this.lastAttackerDinoId)
                : undefined;
            if (isValidCombatTarget(attacker)) {
              combatTarget = attacker;
            } else {
              // Ưu tiên 3: mục tiêu hoang dã người chơi đang chỉ tâm ngắm vào trong tầm 25m
              const aimed = this.playerTargetDinoId
                ? this.getDinoById(this.playerTargetDinoId)
                : undefined;
              if (
                isValidCombatTarget(aimed) &&
                aimed.position.distanceTo(playerPos) <= 25
              ) {
                combatTarget = aimed;
              } else if (dino.combatTargetId) {
                // Tiếp tục xử lý mục tiêu đã khóa trước đó cho đến khi hạ gục / bất tỉnh / chạy quá 45m
                const locked = this.getDinoById(dino.combatTargetId);
                if (isValidCombatTarget(locked)) {
                  combatTarget = locked;
                }
              }
            }
          }
        }

        dino.combatTargetId = combatTarget ? combatTarget.id : null;

        if (combatTarget) {
          const combatStep = this.executeTamedCombatStep(dino, cfg, combatTarget, dt);
          moveX = combatStep.moveX;
          moveZ = combatStep.moveZ;
          moveSpeed = combatStep.moveSpeed;
        } else {
          // Không có mục tiêu chiến đấu -> hộ vệ lệch 2 bên sườn sau người chơi, cách mép thân >= 3.5m và né Camera 3P
          const motion = this.computeTamedFollowMotion(
            dino,
            cfg,
            playerPos,
            playerYaw,
            cameraPos,
            playerSprinting,
            dt
          );
          moveX = motion.moveX;
          moveZ = motion.moveZ;
          moveSpeed = motion.moveSpeed;
        }
      } else if (dino.aiState === 'tamed_follow') {
        // === CHẾ ĐỘ 👣 ĐI THEO: Bám theo ở khoảng cách an toàn (colliderRadius + 3.5m) + hỗ trợ đánh phụ khi chủ tấn công ===
        const isValidFollowAssistTarget = (cand: DinoEntity | undefined): cand is DinoEntity => {
          if (!cand || cand.id === dino.id) return false;
          if (
            cand.tamed ||
            cand.isUnclaimed ||
            cand.hp <= 0 ||
            cand.aiState === 'dead' ||
            cand.aiState === 'unconscious'
          ) {
            return false;
          }
          if (cand.aiState === 'carried' || cand.aiState === 'shoulder') return false;
          const dPlayer = cand.position.distanceTo(playerPos);
          const dSelf = cand.position.distanceTo(dino.position);
          if (dPlayer > 50 || dSelf > 50) return false;
          if (cfg.habitat === 'aquatic') {
            const targetH = this.world.getTerrainHeight(cand.position.x, cand.position.z);
            if (targetH > -0.6) return false;
          }
          return true;
        };

        let assistTarget: DinoEntity | null = null;
        if (!playerDead) {
          // Điều kiện 1: mục tiêu hoang dã người chơi vừa tấn công (lastAttackedDinoId)
          const attacked = this.lastAttackedDinoId
            ? this.getDinoById(this.lastAttackedDinoId)
            : undefined;
          if (
            isValidFollowAssistTarget(attacked) &&
            (distToPlayer <= 45 || dino.combatTargetId === attacked.id)
          ) {
            assistTarget = attacked;
          } else {
            // Điều kiện 2: mục tiêu hoang dã vừa tấn công người chơi / thú người chơi đang cưỡi (lastAttackerDinoId trong 12 giây)
            const attacker =
              this.lastAttackerDinoId &&
              elapsed - this.lastAttackedPlayerTime <= DinoManager.PLAYER_ATTACKER_MEMORY_SEC
                ? this.getDinoById(this.lastAttackerDinoId)
                : undefined;
            if (
              isValidFollowAssistTarget(attacker) &&
              (distToPlayer <= 45 || dino.combatTargetId === attacker.id)
            ) {
              assistTarget = attacker;
            } else if (dino.combatTargetId) {
              // Tiếp tục hỗ trợ đánh mục tiêu đang đánh dở cho tới khi chết / bất tỉnh / chạy quá 50m
              const locked = this.getDinoById(dino.combatTargetId);
              if (isValidFollowAssistTarget(locked)) {
                assistTarget = locked;
              }
            }
          }
        }

        dino.combatTargetId = assistTarget ? assistTarget.id : null;

        if (assistTarget) {
          const combatStep = this.executeTamedCombatStep(dino, cfg, assistTarget, dt);
          moveX = combatStep.moveX;
          moveZ = combatStep.moveZ;
          moveSpeed = combatStep.moveSpeed;
        } else {
          const motion = this.computeTamedFollowMotion(
            dino,
            cfg,
            playerPos,
            playerYaw,
            cameraPos,
            playerSprinting,
            dt
          );
          moveX = motion.moveX;
          moveZ = motion.moveZ;
          moveSpeed = motion.moveSpeed;
        }
      } else if (dino.aiState === 'tamed_stay') {
        // === CHẾ ĐỘ 🛑 ĐỨNG YÊN (hoặc Gia súc tự tìm hoa quả quanh điểm neo nếu bật cờ isAutoForaging) ===
        dino.combatTargetId = null;
        dino.isFollowingActive = false;
        if (cfg.canFly) dino.isFlying = false;

        if (dino.isAutoForaging && cfg.canAutoForage) {
          if (!dino.forageAnchor) {
            dino.forageAnchor = { x: dino.position.x, z: dino.position.z };
          }

          const bagFull = this.isDinoForageBagFull(dino);
          dino.forageBagFull = bagFull;

          if (bagFull) {
            // Đạt >= 95% maxWeight -> tạm ngừng tìm kiếm, đứng nghỉ chờ chủ thu hoạch!
            moveSpeed = 0;
            dino.forageGrazeTimer = 0;
            dino.forageTargetBushId = null;
          } else {
            const anchor = dino.forageAnchor;
            const dxA = anchor.x - dino.position.x;
            const dzA = anchor.z - dino.position.z;
            const distAnchor = Math.hypot(dxA, dzA);

            if (distAnchor > 35) {
              // Quá 35 đơn vị khỏi điểm neo -> tự quay đầu trở về gần căn cứ, không bao giờ đi lạc!
              dino.forageTargetBushId = null;
              dino.forageGrazeTimer = 0;
              moveX = dxA / Math.max(0.01, distAnchor);
              moveZ = dzA / Math.max(0.01, distAnchor);
              moveSpeed = cfg.walkSpeed * 1.4;
            } else if (dino.forageGrazeTimer > 0) {
              // Đang cúi đầu ăn / húc bụi quả trong 2 giây
              moveSpeed = 0;
              const prevTimer = dino.forageGrazeTimer;
              dino.forageGrazeTimer = Math.max(0, dino.forageGrazeTimer - dt);
              if (prevTimer > 1.05 && dino.forageGrazeTimer <= 1.05 && dino.forageTargetBushId) {
                this.world.triggerBushForageShake(dino.forageTargetBushId, 0);
              }
              if (dino.forageGrazeTimer <= 0) {
                this.completeLivestockForage(dino);
              }
            } else {
              // Tìm hoặc di chuyển tới bụi quả gần nhất trong bán kính 35m quanh điểm neo
              let targetBush = dino.forageTargetBushId
                ? this.world.getResourceById(dino.forageTargetBushId) ?? null
                : null;

              if (targetBush && (targetBush.depleted || targetBush.forageCooldown > 0)) {
                targetBush = null;
                dino.forageTargetBushId = null;
              }

              dino.forageSearchCooldown = Math.max(0, dino.forageSearchCooldown - dt);
              if (!targetBush && dino.forageSearchCooldown <= 0) {
                targetBush = this.world.findNearestForageableBush(
                  anchor.x,
                  anchor.z,
                  dino.position.x,
                  dino.position.z,
                  35
                );
                dino.forageTargetBushId = targetBush ? targetBush.id : null;
                dino.forageSearchCooldown = targetBush ? 0.4 : 1.1;
              }

              if (targetBush) {
                const bx = targetBush.x - dino.position.x;
                const bz = targetBush.z - dino.position.z;
                const bDist = Math.hypot(bx, bz);
                const reachDist = Math.max(2.5, dino.colliderRadius * 0.6 + 1.8);

                if (bDist <= reachDist) {
                  dino.yaw = this.lerpAngle(dino.yaw, Math.atan2(bx, bz), dt * 10);
                  dino.forageGrazeTimer = 2.0;
                  this.world.triggerBushForageShake(targetBush.id, 0);
                  moveSpeed = 0;
                } else {
                  moveX = bx / Math.max(0.01, bDist);
                  moveZ = bz / Math.max(0.01, bDist);
                  moveSpeed = cfg.walkSpeed * 1.25;
                }
              } else {
                // Tạm hết bụi quả sẵn sàng -> đi dạo nhẹ quanh điểm neo chờ hồi 15s
                dino.wanderTimer -= dt;
                if (dino.wanderTimer <= 0) {
                  if (Math.random() < 0.45) {
                    dino.wanderDirX = 0;
                    dino.wanderDirZ = 0;
                    dino.wanderTimer = 1.6 + Math.random() * 1.8;
                  } else {
                    const angleToAnchor = Math.atan2(dxA, dzA);
                    const chosen =
                      distAnchor > 18
                        ? angleToAnchor + (Math.random() - 0.5) * 0.9
                        : Math.random() * Math.PI * 2;
                    dino.wanderDirX = Math.sin(chosen);
                    dino.wanderDirZ = Math.cos(chosen);
                    dino.wanderTimer = 2.4 + Math.random() * 2.2;
                  }
                }
                moveX = dino.wanderDirX;
                moveZ = dino.wanderDirZ;
                moveSpeed = Math.hypot(moveX, moveZ) > 0.1 ? cfg.walkSpeed * 0.85 : 0;
              }
            }
          }
        } else {
          // Đứng yên hoàn toàn tại tọa độ hiện tại, chỉ chạy hoạt ảnh idle
          moveSpeed = 0;
        }
      } else {
        // Wander theo tầng sinh thái
        dino.wanderTimer -= dt;
        if (dino.wanderTimer <= 0) {
          if (!cfg.canFly && cfg.habitat !== 'aquatic' && Math.random() < 0.35) {
            dino.wanderDirX = 0;
            dino.wanderDirZ = 0;
            dino.wanderTimer = 1.5 + Math.random() * 2.5;
          } else {
            const randAngle = Math.random() * Math.PI * 2;
            dino.wanderDirX = Math.sin(randAngle);
            dino.wanderDirZ = Math.cos(randAngle);
            dino.wanderTimer = 3.2 + Math.random() * 4.5;
            if (cfg.canFly) {
              dino.isFlying = Math.random() < 0.78;
              dino.targetAltitude = 10 + Math.random() * 14;
            }
          }
        }
        moveX = dino.wanderDirX;
        moveZ = dino.wanderDirZ;
        moveSpeed =
          Math.hypot(moveX, moveZ) > 0.1
            ? dino.isFlying
              ? (cfg.flySpeed ?? 12) * 0.55
              : cfg.walkSpeed
            : 0;
      }

      // Biến thể đột biến Alpha di chuyển nhanh hơn 15% so với bản thường
      if (dino.variant === 'alpha' && moveSpeed > 0) {
        moveSpeed *= 1.15;
      }

      // Khóa chặt di chuyển (x, z) nếu đang bị trói Bola (30s) hoặc dính Bẫy gấu lớn (12s) — vẫn cho phép cắn trả ở trên!
      const isImmobilized = dino.isBolaTrapped || dino.bearTrapTimer > 0;
      if (isImmobilized) {
        moveSpeed = 0;
        dino.knockbackVelX = 0;
        dino.knockbackVelZ = 0;
      }

      if (moveSpeed > 0.05) {
        const prevPosX = dino.position.x;
        const prevPosZ = dino.position.z;
        const seaLevel = this.world.waterLevel;
        const maxSafeWadeDepth = dino.maxSafeWadeDepth;
        const probeDist = Math.max(3.8, Math.min(7.5, dino.colliderRadius + 2.4));
        const probeX = dino.position.x + moveX * probeDist;
        const probeZ = dino.position.z + probeDist * moveZ;
        const probeH = this.world.getTerrainHeight(probeX, probeZ);
        const curH = this.world.getTerrainHeight(dino.position.x, dino.position.z);
        const curWaterDepth = Math.max(0, seaLevel - curH);
        const nextWaterDepth = Math.max(0, seaLevel - probeH);

        if (cfg.habitat === 'aquatic') {
          // Thú biển bơi tự do trong đại dương vô hạn, tự quay đầu tránh lao lên cạn ở mọi quần đảo
          if (probeH > -0.6) {
            const baseAng = Math.atan2(moveZ, moveX);
            let bestAng = baseAng + Math.PI;
            let deepest = Infinity;
            const testOffsets = [Math.PI * 0.65, -Math.PI * 0.65, Math.PI, Math.PI * 0.38, -Math.PI * 0.38];
            for (let k = 0; k < testOffsets.length; k++) {
              const a = baseAng + testOffsets[k];
              const hTest = this.world.getTerrainHeight(
                dino.position.x + Math.cos(a) * 6.5,
                dino.position.z + Math.sin(a) * 6.5
              );
              if (hTest < deepest) {
                deepest = hTest;
                bestAng = a;
              }
            }
            moveX = Math.cos(bestAng);
            moveZ = Math.sin(bestAng);
            dino.wanderDirX = moveX;
            dino.wanderDirZ = moveZ;
          }
        } else if (cfg.habitat === 'air' || cfg.habitat === 'semi_aquatic' || cfg.canSwim) {
          // Thú bay & lưỡng cư (Spino, Sarco, Baryonyx, Kaprosuchus...) lội sông nông & bơi tự do qua biển sâu
        } else {
          // Thú cạn: áp dụng ngưỡng lội nước theo chiều cao thực tế `maxSafeWadeDepth = Math.max(1.2, dinoHeight * 0.85)`
          // (T-Rex, Bronto, Giga, Titanosaur... băng qua sông nông / eo biển nối đảo thoải mái khi đầu vẫn trên mặt nước!)
          if (curWaterDepth > maxSafeWadeDepth) {
            // Lỡ rơi vào vùng nước sâu hơn ngưỡng đầu -> nổi ở mặt nước và bơi chậm (0.55x) về phía bờ gần nhất
            const baseAng = Math.atan2(moveZ, moveX);
            let bestAng = baseAng + Math.PI;
            let highest = -Infinity;
            for (let k = 0; k < 8; k++) {
              const a = baseAng + (k / 8) * Math.PI * 2;
              const hTest = this.world.getTerrainHeight(
                dino.position.x + Math.cos(a) * 12.0,
                dino.position.z + Math.sin(a) * 12.0
              );
              if (hTest > highest) {
                highest = hTest;
                bestAng = a;
              }
            }
            moveX = Math.cos(bestAng);
            moveZ = Math.sin(bestAng);
            dino.wanderDirX = moveX;
            dino.wanderDirZ = moveZ;
            moveSpeed *= 0.55;
          } else if (nextWaterDepth > maxSafeWadeDepth) {
            // Phía trước là biển sâu vượt quá chiều cao đầu -> rẽ dọc bờ hoặc tìm đoạn sông nông hơn để đi qua
            const baseAng = Math.atan2(moveZ, moveX);
            const scanDist = Math.max(6.5, dino.colliderRadius + 3.5);
            let bestAng = baseAng + Math.PI;
            let bestScore = -Infinity;
            for (let k = 0; k < 8; k++) {
              const a = baseAng + (k / 8) * Math.PI * 2;
              const candX = Math.cos(a);
              const candZ = Math.sin(a);
              const hTest = this.world.getTerrainHeight(
                dino.position.x + candX * scanDist,
                dino.position.z + candZ * scanDist
              );
              const candDepth = Math.max(0, seaLevel - hTest);
              const align = candX * moveX + candZ * moveZ;
              // Ưu tiên hướng đi an toàn (depth <= maxSafeWadeDepth) và ít phải quay ngược nhất để men bờ / tìm khúc cạn
              const score =
                (candDepth <= maxSafeWadeDepth ? 20 + align * 4 : -candDepth * 2) + hTest * 0.5;
              if (score > bestScore) {
                bestScore = score;
                bestAng = a;
              }
            }
            moveX = Math.cos(bestAng);
            moveZ = Math.sin(bestAng);
            dino.wanderDirX = moveX;
            dino.wanderDirZ = moveZ;
          } else if (curWaterDepth > 0.25) {
            // Lực cản nhẹ của nước (-15%) khi thú cạn lội qua sông nông / đầm lầy
            moveSpeed *= 0.85;
          }
        }

        // ƯU TIÊN HÚC ĐỔ CÂY/ĐÁ TRƯỚC KHI XÉT VA CHẠM cho Giganotosaurus (4.5m), Titanosaur (7.0m) & Evolution Giga (8.5m)!
        const isColossusWalker =
          dino.species === 'giganotosaurus' ||
          dino.species === 'evolution_giga' ||
          dino.species === 'titanosaur';
        if (isColossusWalker) {
          this.tickColossusTrample(dino, dt, moveSpeed);
        }

        const stepX = moveX * moveSpeed * dt;
        const stepZ = moveZ * moveSpeed * dt;
        if (!dino.isFlying && cfg.habitat !== 'aquatic') {
          if (isColossusWalker) {
            dino.position.x += stepX;
            dino.position.z += stepZ;
          } else {
            // Trượt dọc tiếp tuyến vật cản (chỉ xét cây vừa/lớn & tảng đá, bỏ qua bụi quả/cỏ nhỏ)
            this.world.resolveDinoSlidingStep(dino.position, stepX, stepZ, dino.colliderRadius);
          }
          traps.resolveDinoCollisions(dino.position, dino.colliderRadius, cfg.sizeClass);
          buildings.resolveEntityCollisions(dino.position, dino.colliderRadius, cfg.sizeClass);
        } else {
          dino.position.x += stepX;
          dino.position.z += stepZ;
        }

        const targetYaw = Math.atan2(moveX, moveZ);
        dino.yaw = this.lerpAngle(dino.yaw, targetYaw, dt * 6.5);

        // Bộ Tự Động Thoát Kẹt (Unstuck Watchdog): nếu di chuyển thực tế < 0.2m trong 1.2s -> đổi hướng thoáng hoặc đẩy nhẹ 1.5m
        const isWatchdogState =
          dino.aiState === 'wander' ||
          dino.aiState === 'tamed_follow' ||
          dino.aiState === 'tamed_attack' ||
          dino.aiState === 'chase' ||
          dino.aiState === 'flee' ||
          dino.aiState === 'torpor_flee';
        if (isWatchdogState && moveSpeed > 0.5) {
          dino.stuckTimer += dt;
          if (dino.stuckTimer >= 1.2) {
            const movedDist = Math.hypot(
              dino.position.x - dino.stuckRefX,
              dino.position.z - dino.stuckRefZ
            );
            if (movedDist < 0.2) {
              const turnDelta = (Math.PI * 0.5 + Math.random() * Math.PI * 0.5) * (Math.random() < 0.5 ? 1 : -1);
              let escapeAng = dino.yaw + turnDelta;
              // Chọn hướng thông thoáng phù hợp với ngưỡng độ sâu lội nước của chính loài này
              let bestScore = -Infinity;
              for (let k = 0; k < 6; k++) {
                const cand = escapeAng + (k * Math.PI) / 3;
                const hCand = this.world.getTerrainHeight(
                  dino.position.x + Math.sin(cand) * 5.0,
                  dino.position.z + Math.cos(cand) * 5.0
                );
                const validLand =
                  cfg.habitat === 'aquatic'
                    ? hCand < -0.6
                    : cfg.habitat === 'semi_aquatic' || cfg.canSwim || cfg.habitat === 'air'
                    ? true
                    : seaLevel - hCand <= maxSafeWadeDepth;
                const score = (validLand ? 10 : 0) + (cfg.habitat === 'aquatic' ? -hCand : hCand);
                if (score > bestScore) {
                  bestScore = score;
                  escapeAng = cand;
                }
              }
              dino.wanderDirX = Math.sin(escapeAng);
              dino.wanderDirZ = Math.cos(escapeAng);
              dino.wanderTimer = 2.6 + Math.random() * 2.0;
              dino.yaw = escapeAng;
              if (dino.tamed && dino.aiState === 'tamed_follow') {
                // Thú thuần đang đi theo chủ bị kẹt vật cản -> nhích nhẹ 1.5m về phía khoảng thoáng
                const toOwnerX = playerPos.x - dino.position.x;
                const toOwnerZ = playerPos.z - dino.position.z;
                const toLen = Math.hypot(toOwnerX, toOwnerZ);
                const nx = toLen > 0.1 ? toOwnerX / toLen : Math.sin(escapeAng);
                const nz = toLen > 0.1 ? toOwnerZ / toLen : Math.cos(escapeAng);
                dino.position.x += (nx * 0.65 + Math.sin(escapeAng) * 0.35) * 1.5;
                dino.position.z += (nz * 0.65 + Math.cos(escapeAng) * 0.35) * 1.5;
              } else {
                dino.position.x += Math.sin(escapeAng) * 0.45;
                dino.position.z += Math.cos(escapeAng) * 0.45;
              }
            }
            dino.stuckTimer = 0;
            dino.stuckRefX = dino.position.x;
            dino.stuckRefZ = dino.position.z;
          }
        } else {
          dino.stuckTimer = 0;
          dino.stuckRefX = prevPosX;
          dino.stuckRefZ = prevPosZ;
        }
      } else {
        dino.stuckTimer = 0;
        dino.stuckRefX = dino.position.x;
        dino.stuckRefZ = dino.position.z;
      }

      // Áp dụng lực đẩy lùi (Knockback) mượt khi bị thú lớn húc / cắn trúng
      if (Math.hypot(dino.knockbackVelX, dino.knockbackVelZ) > 0.15) {
        dino.position.x += dino.knockbackVelX * dt;
        dino.position.z += dino.knockbackVelZ * dt;
        if (!dino.isFlying && cfg.habitat !== 'aquatic') {
          this.world.resolveCollisions(dino.position, dino.colliderRadius);
          traps.resolveDinoCollisions(dino.position, dino.colliderRadius, cfg.sizeClass);
          buildings.resolveEntityCollisions(dino.position, dino.colliderRadius, cfg.sizeClass);
        }
        const damp = Math.exp(-7.5 * dt);
        dino.knockbackVelX *= damp;
        dino.knockbackVelZ *= damp;
      } else {
        dino.knockbackVelX = 0;
        dino.knockbackVelZ = 0;
      }

      // Tính độ cao Y theo tầng sinh thái (hoặc mặt sàn Đấu trường Hầm Ngục nếu thú đang tham chiến trong Hầm Ngục!)
      const inDungeonArena =
        this.dungeonArenaBounds !== null &&
        this.dungeonArenaBounds.alliedIds.has(dino.id);
      if (inDungeonArena && this.dungeonArenaBounds) {
        const ab = this.dungeonArenaBounds;
        const adx = dino.position.x - ab.centerX;
        const adz = dino.position.z - ab.centerZ;
        const aDist = Math.hypot(adx, adz);
        const maxR = Math.max(6, ab.radius - Math.min(6, dino.colliderRadius));
        if (aDist > maxR && aDist > 0.001) {
          dino.position.x = ab.centerX + (adx / aDist) * maxR;
          dino.position.z = ab.centerZ + (adz / aDist) * maxR;
        }
        if (cfg.habitat === 'air' && dino.isFlying) {
          dino.position.y = Math.max(ab.floorY + 3.5, dino.position.y);
        } else {
          dino.position.y = ab.floorY;
        }
      } else {
        const groundY = this.world.getTerrainHeight(dino.position.x, dino.position.z);
        const groundWaterDepth = Math.max(0, this.world.waterLevel - groundY);
        if (cfg.habitat === 'aquatic') {
          const targetY = Math.min(this.world.waterLevel - 0.85, Math.max(groundY + 1.0, -2.2));
          dino.position.y += (targetY - dino.position.y) * Math.min(1, dt * 3);
        } else if (cfg.habitat === 'air' && dino.isFlying) {
          // Wyvern Bão Táp hoang dã bay tuần tra cao 12–28m và chủ động sà xuống tấn công mục tiêu mặt đất (<= 6.5m dễ dụ sập Bẫy Gấu!)
          const patrolMin = dino.species === 'storm_wyvern' ? groundY + 12 : groundY + 5.5;
          const desiredY =
            dino.aiState === 'chase' || dino.aiState === 'attack'
              ? dino.species === 'storm_wyvern'
                ? Math.max(groundY + 2.2, playerPos.y + 1.4)
                : Math.max(groundY + 1.6, playerPos.y + 1.2)
              : Math.max(patrolMin, dino.targetAltitude);
          dino.position.y += (desiredY - dino.position.y) * Math.min(1, dt * 2.4);
        } else if (cfg.habitat === 'semi_aquatic' || cfg.canSwim) {
          // Lưỡng cư đi sát đáy khi nước nông (<= maxSafeWadeDepth) và nổi bơi mượt ở mực SEA_LEVEL - dinoHeight * 0.35 khi ra sâu
          if (groundWaterDepth <= dino.maxSafeWadeDepth) {
            dino.position.y = groundY;
          } else {
            const swimY = Math.max(groundY, this.world.waterLevel - dino.dinoHeight * 0.35);
            dino.position.y += (swimY - dino.position.y) * Math.min(1, dt * 6);
          }
        } else {
          // Thú cạn đi bình thường trên đáy sông khi nước chưa ngập quá cổ/vai (waterDepth <= maxSafeWadeDepth)
          if (groundWaterDepth <= dino.maxSafeWadeDepth) {
            dino.position.y = groundY;
          } else {
            // Lỡ rơi xuống vùng sâu hơn ngưỡng đầu -> nổi trên mặt nước (SEA_LEVEL - dinoHeight * 0.35) để bơi chậm về bờ
            const swimY = Math.max(groundY, this.world.waterLevel - dino.dinoHeight * 0.35);
            dino.position.y += (swimY - dino.position.y) * Math.min(1, dt * 5);
          }
        }
      }

      dino.group.position.copy(dino.position);
      dino.group.rotation.y = dino.yaw;
      this.updateDinoCameraProximityFade(dino, cameraPos);
      this.animateDinoPose(dino, dt, elapsed, moveSpeed);
      } catch (err) {
        console.warn('[DinoManager] Lỗi cập nhật sinh vật:', dino.id, err);
      }
    }

    // 3. Cập nhật tuổi thọ (3 phút) & Distance Culling cho Phân khủng long 3D
    for (let i = this.poops.length - 1; i >= 0; i--) {
      const poop = this.poops[i];
      poop.life -= dt;
      if (poop.life <= 0) {
        this.group.remove(poop.mesh);
        disposeObjectGroup(poop.mesh);
        this.poops.splice(i, 1);
        continue;
      }
      const dx = poop.position.x - playerPos.x;
      const dz = poop.position.z - playerPos.z;
      const visible = dx * dx + dz * dz <= cullSq;
      if (poop.mesh.visible !== visible) {
        poop.mesh.visible = visible;
      }
    }

    // 4. Hạt va chạm & hạt độc tím/xanh lá (vật liệu dùng chung MaterialCache -> không dispose theo từng hạt)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.velocity.y -= (p.gravity ?? 14) * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.scale.setScalar(Math.max(0.01, 1 - p.life / p.maxLife));
    }

    // 5. Hạt "Zzz" nhẹ nhàng bay lên từ khủng long đang bất tỉnh
    for (let i = this.zzzParticles.length - 1; i >= 0; i--) {
      const z = this.zzzParticles[i];
      z.life += dt;
      if (z.life >= z.maxLife) {
        this.group.remove(z.sprite);
        z.sprite.material.dispose();
        this.zzzParticles.splice(i, 1);
        continue;
      }
      const prog = z.life / z.maxLife;
      z.sprite.position.addScaledVector(z.velocity, dt);
      z.sprite.position.x += Math.sin(z.life * 4.2) * 0.22 * dt;
      const sc = z.baseScale * (0.75 + prog * 0.55);
      z.sprite.scale.set(sc, sc, 1);
      z.sprite.material.opacity = prog < 0.2 ? prog / 0.2 : Math.max(0, 1 - (prog - 0.2) / 0.8);
    }
    this.updateDamagePopups(dt);
  }

  public animateRiddenDino(dino: DinoEntity, dt: number, elapsed: number, moveSpeed: number): void {
    this.setDinoCameraFade(dino, false);
    dino.attackCooldown = Math.max(0, dino.attackCooldown - dt);
    dino.attackAnimTimer = Math.max(0, dino.attackAnimTimer - dt);
    dino.roarAnimTimer = Math.max(0, dino.roarAnimTimer - dt);
    dino.hitTimer = Math.max(0, dino.hitTimer - dt);
    this.updateDinoPingBeam(dino, dt, elapsed);
    dino.skillCooldown = Math.max(0, dino.skillCooldown - dt);
    dino.rallyBuffTimer = Math.max(0, dino.rallyBuffTimer - dt);
    if (dino.rage > 0) {
      dino.rage = Math.max(0, dino.rage - 4.5 * dt);
    }
    dino.group.position.copy(dino.position);
    dino.group.rotation.y = dino.yaw;
    this.tickColossusTrample(dino, dt, moveSpeed);
    this.animateDinoPose(dino, dt, elapsed, moveSpeed);
  }

  /**
   * Tự động phá hủy cây cối & tảng đá khi Giganotosaurus (bán kính 4.5m) hoặc Titanosaur (bán kính 7.0m)
   * đi ngang qua (cập nhật 0.12s/lần ~8Hz, chỉ quét chunk hiện tại & chunk kề sát):
   * - Nếu đã thuần hóa (`dino.tamed`): tự nạp 1 phần Gỗ/Rơm/Đá/Đá lửa/Kim loại thẳng vào túi thú (dừng khi đầy trọng lượng).
   * - Nếu là thú hoang (`!dino.tamed`): chỉ phá vỡ với hiệu ứng bụi/vụn, KHÔNG sinh vật phẩm rơi rải rác.
   */
  public trampleForMountedColossus(dino: DinoEntity, dt: number, moveSpeed: number): void {
    this.tickColossusTrample(dino, dt, moveSpeed);
  }

  private tickColossusTrample(dino: DinoEntity, dt: number, moveSpeed: number): void {
    if (
      dino.species !== 'giganotosaurus' &&
      dino.species !== 'evolution_giga' &&
      dino.species !== 'titanosaur'
    ) {
      return;
    }
    if (dino.aiState === 'dead' || dino.aiState === 'unconscious' || dino.isFlying) return;
    // Co-op Client chỉ tự càn quét khi đang trực tiếp cưỡi thú đó (còn thú hoang/thú khác do Host đồng bộ)
    const isLocalRidden = dino.aiState === 'ridden';
    if (this.networkClientMode && !isLocalRidden) return;

    dino.trampleCooldown = Math.max(0, dino.trampleCooldown - dt);
    if (moveSpeed <= 0.5 || dino.trampleCooldown > 0) return;
    dino.trampleCooldown = 0.12;

    const trampleRadius =
      dino.species === 'evolution_giga' ? 8.5 : dino.species === 'titanosaur' ? 7.0 : 4.5;
    const res = this.world.trampleResourcesInRadius(
      dino.position,
      trampleRadius,
      dino.tamed,
      this.lastPlayerPos
    );
    if (res.destroyedIds.length === 0) return;

    // Bụi & mảnh vỡ từ Particle Pool dùng chung nếu người chơi ở gần (< 50m)
    if (this.onTrampleDebris) {
      for (let i = 0; i < res.destroyedPoints.length; i++) {
        const pt = res.destroyedPoints[i];
        const dPlayer = Math.hypot(pt.x - this.lastPlayerPos.x, pt.z - this.lastPlayerPos.z);
        if (dPlayer < 50) {
          this.onTrampleDebris(pt.x, pt.y, pt.z, pt.kind, pt.biome);
        }
      }
    }

    // Thu hoạch thông minh vào túi đồ thú đã thuần (dừng cộng thêm khi túi đạt giới hạn trọng lượng)
    if (dino.tamed) {
      const cfg = DINO_SPECIES[dino.species];
      let remainingWeight = Math.max(0, dino.maxWeight - this.getDinoWeight(dino));
      let addedAny = false;
      (Object.keys(res.gains) as ResourceItemKey[]).forEach((key) => {
        const qty = res.gains[key] ?? 0;
        if (qty <= 0 || remainingWeight <= 0) return;
        const def = ITEMS[key];
        const reduction = cfg.weightReductions[key] ?? 0;
        const unitW = Math.max(0.01, def.weight * (1 - reduction));
        const fit = Math.min(qty, Math.floor((remainingWeight + 0.001) / unitW));
        if (fit > 0) {
          this.addItemToDinoInventory(dino, key, fit);
          remainingWeight = Math.max(0, remainingWeight - fit * unitW);
          addedAny = true;
        }
      });
      if (addedAny) {
        this.onDinoStateChanged?.(this.serializeSingleDino(dino));
      }
    }
  }

  private animateDinoPose(
    dino: DinoEntity,
    dt: number,
    elapsed: number,
    moveSpeed: number
  ): void {
    const cfg = DINO_SPECIES[dino.species];
    const isDown = dino.aiState === 'unconscious' || dino.aiState === 'dead';

    // Bóng tiếp xúc (Contact Shadow) bám sát độ dốc mặt đất (kể cả mức đồ họa Thấp), ẩn khi đang lội sâu dưới nước hoặc thú bay
    const terrainYAtDino = this.world.getTerrainHeight(dino.position.x, dino.position.z);
    const wadeDepthAtDino = Math.max(0, this.world.waterLevel - terrainYAtDino);
    let cachedGroundY = dino.position.y;
    if (
      dino.aiState === 'shoulder' ||
      cfg.habitat === 'aquatic' ||
      (!dino.isFlying && wadeDepthAtDino > 0.25)
    ) {
      dino.blobShadow.visible = false;
      cachedGroundY = terrainYAtDino;
    } else {
      dino.blobShadow.visible = true;
      cachedGroundY = Math.max(terrainYAtDino, this.world.waterLevel + 0.04);
      const scale = dino.variant === 'alpha' ? 1.15 : 1;
      const alt = Math.max(0, dino.position.y - cachedGroundY);
      dino.blobShadow.position.y = -alt / scale + 0.06;

      if (terrainYAtDino >= this.world.waterLevel - 0.1 && alt < 1.5) {
        const { pitchX, rollZ } = getTerrainSlopeAngles(dino.position.x, dino.position.z);
        const cosY = Math.cos(dino.yaw);
        const sinY = Math.sin(dino.yaw);
        const localTiltX = rollZ * sinY - pitchX * cosY;
        const localTiltY = rollZ * cosY + pitchX * sinY;
        dino.blobShadow.rotation.set(-Math.PI / 2 + localTiltX, localTiltY, 0);
      } else {
        dino.blobShadow.rotation.set(-Math.PI / 2, 0, 0);
      }

      const shadowScale = THREE.MathUtils.clamp(1 - alt * 0.025, 0.42, 1.0);
      const baseRx = (dino.blobShadow.userData?.baseRadiusX as number) || 1;
      const baseRz = (dino.blobShadow.userData?.baseRadiusZ as number) || 1;
      dino.blobShadow.scale.set(baseRx * shadowScale, 1, baseRz * shadowScale);
      (dino.blobShadow.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp(
        0.74 - alt * 0.028,
        0.14,
        0.74
      );
    }

    // Giảm bộ đếm gầm (roarAnimTimer) & tính khoảng cách camera để tối ưu LOD hoạt ảnh (> 85m giản lược đa khớp)
    if (dino.roarAnimTimer > 0) {
      dino.roarAnimTimer = Math.max(0, dino.roarAnimTimer - dt);
    }
    const camDx = dino.position.x - this.lastPlayerPos.x;
    const camDz = dino.position.z - this.lastPlayerPos.z;
    const camDistSq = camDx * camDx + camDz * camDz;
    const isFarAnimLod = dino.aiState !== 'ridden' && camDistSq > 85 * 85;

    // Tính góc cua (Banking) mượt dựa trên vận tốc xoay hướng (yawRate)
    let yawDiff = dino.yaw - dino.prevYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    dino.prevYaw = dino.yaw;
    const yawRate = dt > 0.001 ? yawDiff / dt : 0;
    const targetBank =
      !isDown && moveSpeed > 0.6 && !isFarAnimLod
        ? THREE.MathUtils.clamp(-yawRate * 0.13, -0.22, 0.22)
        : 0;
    dino.bankAngle += (targetBank - dino.bankAngle) * Math.min(1, dt * 7);

    // Hạt "Zzz" nhỏ bay lên nhẹ nhàng khi thú đang bất tỉnh (chỉ sinh trong tầm 55m để giữ 60 FPS)
    if (dino.aiState === 'unconscious' && dino.group.visible && camDistSq <= 55 * 55) {
      dino.zzzAcc += dt;
      if (dino.zzzAcc >= 1.15) {
        dino.zzzAcc = 0;
        this.spawnUnconsciousZzz(dino);
      }
    }

    // Hạt bọt nước / gợn sóng từ Particle Pool (0 cấp phát mới) & tiếng lội nước trầm có giới hạn tần suất cho mọi loài lội qua nước (waterDepth > 0.25)
    if (
      !isDown &&
      !dino.isFlying &&
      cfg.habitat !== 'aquatic' &&
      dino.group.visible &&
      moveSpeed > 0.4 &&
      wadeDepthAtDino > 0.25
    ) {
      dino.wadeSplashAcc += dt * (0.95 + Math.min(2.2, moveSpeed * 0.2));
      if (dino.wadeSplashAcc >= 1.0) {
        dino.wadeSplashAcc -= 1.0;
        const pDx = dino.position.x - this.lastPlayerPos.x;
        const pDz = dino.position.z - this.lastPlayerPos.z;
        if (pDx * pDx + pDz * pDz <= 55 * 55) {
          const splashScale = THREE.MathUtils.clamp(dino.colliderRadius * 0.52, 0.55, 2.6);
          this.onDinoWaterWade?.(dino.position.x, dino.position.z, splashScale);
          soundManager.playWaterWade(dino.position, cfg.sizeClass === 'large');
        }
      }
    }

    // Bụi đất tung lên (hoặc bọt nước khi lội) + Rung chấn bước chân cho Giganotosaurus (45m) & Titanosaur (65m)
    const isColossus =
      dino.species === 'giganotosaurus' ||
      dino.species === 'evolution_giga' ||
      dino.species === 'titanosaur';
    const minStepSpeed = isColossus ? 0.5 : 1.2;
    if (
      !isDown &&
      !dino.isFlying &&
      cfg.habitat !== 'aquatic' &&
      dino.group.visible &&
      moveSpeed > minStepSpeed &&
      GIANT_FOOTSTEP_SPECIES.has(dino.species)
    ) {
      dino.footstepAcc += dt * (isColossus ? 0.58 + moveSpeed * 0.14 : 0.72 + moveSpeed * 0.16);
      if (dino.footstepAcc >= 1.0) {
        dino.footstepAcc -= 1.0;
        const stepScale = Math.min(2.8, Math.max(0.85, dino.colliderRadius * 0.48));
        const biome = getBiomeAt(dino.position.x, dino.position.z);
        const stepSurface =
          cachedGroundY <= this.world.waterLevel + 0.14
            ? 'water'
            : biome === 'snow'
            ? 'snow'
            : biome === 'beach' || biome === 'desert'
            ? 'sand'
            : 'grass';
        if (isColossus) {
          soundManager.playColossusFootstep(
            dino.position,
            dino.species === 'titanosaur' || dino.species === 'evolution_giga'
          );
          this.onColossusFootstepTremor?.(
            dino.position.x,
            cachedGroundY,
            dino.position.z,
            dino.species as 'giganotosaurus' | 'titanosaur' | 'evolution_giga'
          );
        } else {
          soundManager.playFootstep(stepSurface, 'giant_dino', dino.position);
        }
        this.onGiantFootstep?.(
          dino.position.x,
          cachedGroundY,
          dino.position.z,
          stepScale,
          biome
        );
      }
    }

    // Nháy đỏ nhẹ trên thân khi bị đánh trúng (áp dụng cho cả Procedural & .glb)
    this.setDinoHitFlash(dino, dino.hitTimer > 0 && dino.aiState !== 'dead');

    // Nhánh hoạt ảnh xương (THREE.AnimationMixer) dành cho sinh vật nạp từ file `.glb`
    if (dino.isGlb) {
      if (dino.mixer) {
        dino.mixer.update(dt);
      }

      const hasDeathClip = Boolean(dino.glbActions?.death);
      if (isDown) {
        if (hasDeathClip) {
          this.transitionGlbAction(dino, dino.glbActions!.death, 0.25);
          dino.bodyPivot.rotation.z += (0 - dino.bodyPivot.rotation.z) * Math.min(1, dt * 7);
          dino.bodyPivot.position.y += (0 - dino.bodyPivot.position.y) * Math.min(1, dt * 7);
        } else {
          if (dino.activeAction) {
            dino.activeAction.timeScale = 0.08;
          }
          const fallY = Math.max(0.12, dino.actualHeight * 0.14);
          dino.bodyPivot.rotation.z +=
            (Math.PI * 0.48 - dino.bodyPivot.rotation.z) * Math.min(1, dt * 7);
          dino.bodyPivot.position.y +=
            (fallY - dino.bodyPivot.position.y) * Math.min(1, dt * 7);
        }
      } else {
        dino.bodyPivot.rotation.z += (0 - dino.bodyPivot.rotation.z) * Math.min(1, dt * 7);
        dino.bodyPivot.position.y += (0 - dino.bodyPivot.position.y) * Math.min(1, dt * 7);

        if (dino.attackAnimTimer > 0 && dino.glbActions?.attack) {
          dino.glbActions.attack.timeScale = 1.15;
          this.transitionGlbAction(dino, dino.glbActions.attack, 0.2);
        } else if (moveSpeed > 0.25 || dino.isFlying) {
          const moveAction =
            moveSpeed > cfg.speed * 0.72 && dino.glbActions?.run
              ? dino.glbActions.run
              : dino.glbActions?.walk ?? dino.glbActions?.run;
          if (moveAction) {
            moveAction.timeScale = THREE.MathUtils.clamp(
              moveSpeed / Math.max(2.5, cfg.speed * 0.6),
              0.7,
              1.85
            );
            this.transitionGlbAction(dino, moveAction, 0.25);
          }
        } else if (dino.glbActions?.idle) {
          dino.glbActions.idle.timeScale = 1.0;
          this.transitionGlbAction(dino, dino.glbActions.idle, 0.25);
        } else if (dino.activeAction) {
          dino.activeAction.timeScale = 0.25;
        }
      }

      if (!dino.mixer && dino.aiState !== 'dead') {
        const freq = dino.aiState === 'unconscious' ? 1.5 : 2.4;
        const amp = dino.aiState === 'unconscious' ? 0.022 : 0.014;
        const b = Math.sin(elapsed * freq + dino.animSeed) * amp;
        dino.bodyPivot.scale.set(1 - b * 0.35, 1 + b, 1 + b * 0.25);
      } else {
        dino.bodyPivot.scale.setScalar(1);
      }

      if (dino.hitTimer > 0) {
        dino.bodyPivot.rotation.x = Math.sin(dino.hitTimer * 55) * 0.12;
      } else {
        dino.bodyPivot.rotation.x *= 0.8;
      }
      return;
    }

    const targetRoll = isDown ? Math.PI * 0.48 : dino.bankAngle;
    const targetBodyY = isDown
      ? dino.bodyBaseY * 0.42
      : dino.isCurled
      ? dino.bodyBaseY * 0.72
      : dino.bodyBaseY;

    dino.bodyPivot.rotation.z += (targetRoll - dino.bodyPivot.rotation.z) * Math.min(1, dt * 7);
    dino.bodyPivot.position.y += (targetBodyY - dino.bodyPivot.position.y) * Math.min(1, dt * 7);

    // Hoạt ảnh thở sinh học (chu kỳ chuẩn 2.8 giây khi đứng yên, 4.2 giây chậm rãi khi bất tỉnh)
    const baseS = dino.bodyBaseScale;
    const breathOmega = dino.aiState === 'unconscious' ? (Math.PI * 2) / 4.2 : (Math.PI * 2) / 2.8;
    if (dino.aiState !== 'dead') {
      const amp = dino.aiState === 'unconscious' ? 0.032 : 0.024;
      const b = Math.sin(elapsed * breathOmega + dino.animSeed) * amp;
      dino.bodyPivot.scale.set(
        baseS * (1 - b * 0.45),
        baseS * (1 + b),
        baseS * (1 + b * 0.35)
      );
    } else {
      dino.bodyPivot.scale.setScalar(baseS);
    }

    // Doedicurus cuộn tròn phòng thủ thu gọn chân và đầu vào vỏ
    if (dino.species === 'doedicurus') {
      const curlScale = dino.isCurled ? 0.15 : 1.0;
      for (const leg of dino.legs) {
        leg.scale.y += (curlScale - leg.scale.y) * Math.min(1, dt * 8);
      }
      if (dino.headPivot) {
        dino.headPivot.scale.z += (curlScale - dino.headPivot.scale.z) * Math.min(1, dt * 8);
      }
    }

    const attackPulse =
      dino.attackAnimTimer > 0
        ? Math.sin(Math.min(1, dino.attackAnimTimer / 0.42) * Math.PI)
        : 0;
    const roarPulse =
      dino.roarAnimTimer > 0
        ? Math.sin(Math.min(1, dino.roarAnimTimer / 0.9) * Math.PI)
        : 0;

    if (dino.hitTimer > 0) {
      dino.bodyPivot.rotation.x = Math.sin(dino.hitTimer * 55) * 0.14;
    } else if (attackPulse > 0) {
      // Thân chồm mạnh về trước khi cắn / húc / quất đuôi!
      dino.bodyPivot.rotation.x = attackPulse * 0.16;
    } else if (roarPulse > 0) {
      // Ngửa nhẹ thân lên trời khi gầm
      dino.bodyPivot.rotation.x = -roarPulse * 0.12;
    } else {
      dino.bodyPivot.rotation.x *= 0.8;
    }

    if (isDown) {
      for (const leg of dino.legs) leg.rotation.x *= 0.85;
      if (dino.headPivot) {
        // Gục đầu sát đất khi bất tỉnh / chết
        dino.headPivot.rotation.x += (0.34 - dino.headPivot.rotation.x) * Math.min(1, dt * 4);
        dino.headPivot.rotation.y *= 0.9;
      }
      if (dino.neckPivot) {
        dino.neckPivot.rotation.x += (0.24 - dino.neckPivot.rotation.x) * Math.min(1, dt * 4);
      }
      if (dino.jawPivot) {
        const sleepOpen = dino.aiState === 'unconscious' ? 0.08 + Math.max(0, Math.sin(elapsed * breathOmega + dino.animSeed)) * 0.05 : 0.12;
        dino.jawPivot.rotation.x += (sleepOpen - dino.jawPivot.rotation.x) * Math.min(1, dt * 4);
      }
      if (dino.wings) {
        dino.wings[0].rotation.z = -0.35;
        dino.wings[1].rotation.z = 0.35;
      }
      if (dino.outerWings) {
        dino.outerWings[0].rotation.z = 0.45;
        dino.outerWings[1].rotation.z = -0.45;
      }
      return;
    }

    // Hoạt ảnh cánh linh hoạt (xếp rũ khi dính Bẫy Gấu, xếp gọn dọc thân khi đậu mặt đất, sải rộng đập nhịp nhàng khi bay)
    if (dino.wings) {
      const [wingL, wingR] = dino.wings;
      if (dino.isTrapped && dino.trapParalyzeTimer > 0) {
        // Cánh rũ xuống sát đất & vùng vẫy nhẹ tại chỗ khi bị Bẫy Gấu khống chế!
        const struggle = Math.sin(elapsed * 12 + dino.animSeed) * 0.08;
        wingL.rotation.z += (-0.82 + struggle - wingL.rotation.z) * Math.min(1, dt * 8);
        wingR.rotation.z += (0.82 - struggle - wingR.rotation.z) * Math.min(1, dt * 8);
        wingL.rotation.y += (-0.28 - wingL.rotation.y) * Math.min(1, dt * 7);
        wingR.rotation.y += (0.28 - wingR.rotation.y) * Math.min(1, dt * 7);
        if (dino.outerWings) {
          dino.outerWings[0].rotation.z += (1.05 - dino.outerWings[0].rotation.z) * Math.min(1, dt * 8);
          dino.outerWings[1].rotation.z += (-1.05 - dino.outerWings[1].rotation.z) * Math.min(1, dt * 8);
        }
      } else if (dino.isFlying) {
        dino.wingPhase += dt * (moveSpeed > 10 ? 9.5 : 6.2);
        const flap = Math.sin(dino.wingPhase) * 0.54;
        wingL.rotation.z = flap;
        wingR.rotation.z = -flap;
        wingL.rotation.y += (0 - wingL.rotation.y) * Math.min(1, dt * 7);
        wingR.rotation.y += (0 - wingR.rotation.y) * Math.min(1, dt * 7);
        if (dino.outerWings) {
          const outerFlap = Math.sin(dino.wingPhase - 0.72) * 0.58;
          dino.outerWings[0].rotation.z = outerFlap;
          dino.outerWings[1].rotation.z = -outerFlap;
        }
      } else {
        // Xếp gọn cánh áp sát dọc hai bên thân khi đậu trên mặt đất
        wingL.rotation.z += (-0.68 - wingL.rotation.z) * Math.min(1, dt * 6);
        wingR.rotation.z += (0.68 - wingR.rotation.z) * Math.min(1, dt * 6);
        wingL.rotation.y += (-0.34 - wingL.rotation.y) * Math.min(1, dt * 6);
        wingR.rotation.y += (0.34 - wingR.rotation.y) * Math.min(1, dt * 6);
        if (dino.outerWings) {
          dino.outerWings[0].rotation.z += (0.92 - dino.outerWings[0].rotation.z) * Math.min(1, dt * 6);
          dino.outerWings[1].rotation.z += (-0.92 - dino.outerWings[1].rotation.z) * Math.min(1, dt * 6);
        }
      }
    }

    // Hoạt ảnh bước đi của chân (hoặc giãy giụa tại chỗ khi bị trói dây Bola / dính Bẫy Gấu!)
    if (dino.isBolaTrapped || (dino.isTrapped && dino.trapParalyzeTimer > 0)) {
      dino.bodyPivot.rotation.z += Math.sin(elapsed * 13 + dino.animSeed) * 0.055;
      dino.legs.forEach((leg, idx) => {
        const sign = idx % 2 === 0 ? 1 : -1;
        leg.rotation.x = Math.sin(elapsed * 14 + dino.animSeed + idx * 1.1) * 0.2 * sign;
      });
    } else if (moveSpeed > 0.2 && !dino.isFlying) {
      dino.walkPhase += dt * (4.5 + moveSpeed * 0.85);
      const amp = Math.min(0.72, 0.25 + moveSpeed * 0.04);
      dino.legs.forEach((leg, idx) => {
        const sign = idx % 2 === 0 ? 1 : -1;
        const pairPhase = idx >= 2 ? Math.PI : 0;
        leg.rotation.x = Math.sin(dino.walkPhase + pairPhase) * amp * sign;
      });
    } else {
      for (const leg of dino.legs) {
        leg.rotation.x *= 0.84;
      }
    }

    // Tối ưu LOD > 85m: sinh vật ở xa camera chỉ giữ nhịp thở + bước chân cơ bản, bỏ qua hoạt ảnh đa khớp tinh vi để giữ vững 60 FPS!
    if (isFarAnimLod) {
      return;
    }

    // Đuôi 3 đốt (tail1 -> tail2 -> tail3) uốn lượn theo sóng sin lệch pha, tăng biên độ khi chạy nước rút!
    const isAquaticSwimmer =
      cfg.habitat === 'aquatic' ||
      (cfg.habitat === 'semi_aquatic' && dino.position.y <= this.world.waterLevel + 0.35);
    const isSprinting = moveSpeed > cfg.walkSpeed * 1.35;
    const isTailAttacker =
      dino.species === 'ankylosaurus' ||
      dino.species === 'doedicurus' ||
      dino.species === 'stegosaurus' ||
      dino.species === 'brontosaurus' ||
      dino.species === 'dreadnoughtus' ||
      dino.species === 'baryonyx';
    if (dino.tailSegments && dino.tailSegments.length > 0) {
      const tailFreq = isAquaticSwimmer ? 5.6 : isSprinting ? 4.8 : moveSpeed > 0.2 ? 3.2 : 1.6;
      const tailAmp = isAquaticSwimmer ? 0.34 : isSprinting ? 0.32 : moveSpeed > 0.2 ? 0.21 : 0.11;
      const whipSwing = isTailAttacker && attackPulse > 0 ? Math.sin(attackPulse * Math.PI) * 0.95 : 0;
      const turnTailBend = -dino.bankAngle * 0.85;
      for (let s = 0; s < dino.tailSegments.length; s++) {
        const seg = dino.tailSegments[s];
        const phase = elapsed * tailFreq + dino.animSeed + dino.walkPhase * 0.34 - s * 0.78;
        seg.rotation.y =
          Math.sin(phase) * tailAmp * (1 + s * 0.2) +
          whipSwing * (0.4 + s * 0.25) +
          turnTailBend * (0.5 + s * 0.25);
      }
    } else if (dino.tailPivot) {
      const tailFreq = isAquaticSwimmer ? 5.5 : isSprinting ? 4.6 : moveSpeed > 0.2 ? 3.2 : 1.6;
      const tailAmp = isAquaticSwimmer ? 0.38 : isSprinting ? 0.34 : moveSpeed > 0.2 ? 0.23 : 0.13;
      const whipSwing = isTailAttacker && attackPulse > 0 ? Math.sin(attackPulse * Math.PI) * 1.15 : 0;
      dino.tailPivot.rotation.y =
        Math.sin(elapsed * tailFreq + dino.animSeed + dino.walkPhase * 0.35) * tailAmp + whipSwing;
    }

    // Cổ vươn nhẹ theo nhịp thở 2.8s, cúi xuống khi gặm bụi quả / ăn xác (3s), ngửa lên khi gầm & chồm tới khi cắn
    const isGrazingNow = dino.forageGrazeTimer > 0 || dino.corpseEatTimer > 0;
    if (dino.neckPivot) {
      const neckBreath = Math.sin(elapsed * breathOmega + dino.animSeed) * 0.055;
      const lungePitch =
        dino.attackAnimTimer > 0
          ? Math.sin(Math.min(1, dino.attackAnimTimer / 0.36) * Math.PI) * 0.26
          : roarPulse > 0
          ? -roarPulse * 0.22
          : isGrazingNow
          ? 0.36 + Math.sin(elapsed * 7.5 + dino.animSeed) * 0.1
          : 0;
      dino.neckPivot.rotation.x = neckBreath + lungePitch;
      dino.neckPivot.rotation.y += (-dino.bankAngle * 0.65 - dino.neckPivot.rotation.y) * Math.min(1, dt * 6);
    }

    // Đầu gật gù nhẹ & quay nhìn xung quanh khi đứng yên, nghiêng theo hướng rẽ khi di chuyển, cúi mạnh khi cắn
    if (dino.headPivot) {
      if (dino.attackAnimTimer > 0) {
        const p = Math.sin(Math.min(1, dino.attackAnimTimer / 0.36) * Math.PI);
        dino.headPivot.rotation.x = p * 0.42;
        dino.headPivot.rotation.y *= 0.8;
      } else if (roarPulse > 0) {
        dino.headPivot.rotation.x = -roarPulse * 0.28;
        dino.headPivot.rotation.y = Math.sin(elapsed * 14 + dino.animSeed) * 0.08 * roarPulse;
      } else if (isGrazingNow) {
        dino.headPivot.rotation.x = 0.48 + Math.sin(elapsed * 8.2 + dino.animSeed) * 0.16;
        dino.headPivot.rotation.y = Math.sin(elapsed * 4.5 + dino.animSeed) * 0.16;
      } else {
        dino.headPivot.rotation.x = Math.sin(elapsed * breathOmega + dino.animSeed + 0.4) * 0.075;
        const idleLook =
          moveSpeed < 0.3
            ? Math.sin(elapsed * 0.72 + dino.animSeed) * 0.3 +
              Math.sin(elapsed * 0.31 + dino.animSeed * 2.1) * 0.16
            : -dino.bankAngle * 1.15;
        dino.headPivot.rotation.y += (idleLook - dino.headPivot.rotation.y) * Math.min(1, dt * 3.8);
      }
      dino.headPivot.rotation.z += (dino.bankAngle * 0.55 - dino.headPivot.rotation.z) * Math.min(1, dt * 6);
    }

    // Hàm dưới há rộng 35°–45° (0.62–0.78 rad) khi cắn hoặc gầm, nhai khi ăn bụi quả & hơi hé khi truy đuổi!
    const animateJaw = (jaw: THREE.Group, phaseOffset: number) => {
      let targetOpen = 0.02 + Math.max(0, Math.sin(elapsed * breathOmega + dino.animSeed + phaseOffset)) * 0.04;
      if (dino.attackAnimTimer > 0) {
        const p = Math.sin(Math.min(1, dino.attackAnimTimer / 0.36) * Math.PI);
        targetOpen = 0.08 + p * 0.68; // ~43° khi tung đòn cắn!
      } else if (roarPulse > 0) {
        targetOpen = 0.1 + roarPulse * 0.66; // ~43° khi gầm uy lực!
      } else if (isGrazingNow) {
        targetOpen = 0.06 + Math.abs(Math.sin(elapsed * 8.5 + phaseOffset)) * 0.24;
      } else if (dino.isBolaTrapped) {
        targetOpen = 0.24 + Math.abs(Math.sin(elapsed * 9 + phaseOffset)) * 0.18;
      } else if (dino.aiState === 'chase' || dino.aiState === 'warning') {
        targetOpen = 0.18 + Math.sin(elapsed * 7.5 + phaseOffset) * 0.1;
      }
      jaw.rotation.x += (targetOpen - jaw.rotation.x) * Math.min(1, dt * 16);
    };
    if (dino.jawPivot) {
      animateJaw(dino.jawPivot, 0);
    }
    if (dino.extraJawPivots) {
      dino.extraJawPivots.forEach((j, idx) => animateJaw(j, (idx + 1) * 0.65));
    }

    // Hoạt ảnh cào tay trước (đặc biệt ấn tượng cho Therizinosaurus & thú 2 chân)
    if (dino.foreArms) {
      const [armL, armR] = dino.foreArms;
      if (dino.attackAnimTimer > 0) {
        const slash = Math.sin(Math.min(1, dino.attackAnimTimer / 0.36) * Math.PI);
        armL.rotation.x = -slash * 0.95;
        armR.rotation.x = -slash * 0.85;
      } else {
        const idleSwing = Math.sin(elapsed * 2.4 + dino.animSeed) * 0.08;
        armL.rotation.x += (idleSwing - armL.rotation.x) * Math.min(1, dt * 8);
        armR.rotation.x += (-idleSwing - armR.rotation.x) * Math.min(1, dt * 8);
      }
    }
  }

  private removeDinoOnly(dino: DinoEntity): void {
    const idx = this.dinos.findIndex((d) => d.id === dino.id);
    if (idx !== -1) this.dinos.splice(idx, 1);
    this.removePingBeam(dino);
    this.stopDinoMixer(dino);
    this.group.remove(dino.group);
    disposeObjectGroup(dino.group);
  }

  private removeDinoAndQueueRespawn(dino: DinoEntity): void {
    this.removeDinoOnly(dino);
  }

  /** Dậm chân địa chấn diện rộng khi Titanosaur hoang dã phản công */
  private triggerWildTitanosaurStomp(
    titan: DinoEntity,
    skipDinoId: string | null,
    playerPos: THREE.Vector3,
    skipPlayer: boolean,
    onDamagePlayer: (amount: number, attackerName: string) => void,
    nowSec: number
  ): void {
    const stompRadius = titan.colliderRadius + 8.5;
    const cfg = DINO_SPECIES[titan.species];
    const aoeDmg = Math.round(cfg.wildDamage * 1.15);

    this.spawnHitParticles(titan.position, 0xf59e0b);
    this.spawnHitParticles(titan.position, 0x9ca3af);

    if (!skipPlayer && titan.position.distanceTo(playerPos) <= stompRadius) {
      onDamagePlayer(aoeDmg, `${titan.displayName} (Dậm chân địa chấn)`);
      this.recordPlayerAttacker(titan, nowSec);
    }

    for (const other of this.dinos) {
      if (
        other.id === titan.id ||
        other.id === skipDinoId ||
        (skipPlayer && other.aiState === 'ridden') ||
        other.hp <= 0 ||
        other.aiState === 'dead' ||
        other.aiState === 'shoulder' ||
        other.aiState === 'carried'
      ) {
        continue;
      }
      if (other.position.distanceTo(titan.position) <= stompRadius + other.colliderRadius) {
        other.hp = Math.max(0, other.hp - aoeDmg);
        other.hitTimer = 0.28;
        this.spawnHitParticles(other.position, 0xf59e0b);
        if (other.aiState === 'ridden') {
          this.recordPlayerAttacker(titan, nowSec);
        }
        if (!other.isBolaTrapped && other.hp > 0) {
          this.applyKnockback(other, titan.position, 16);
        }
        if (other.hp <= 0) {
          other.aiState = 'dead';
          other.isFlying = false;
          other.corpseTimer = CORPSE_DURATION;
          other.corpseHarvestLeft = 3;
          this.handleWildDuelEnded(other);
        }
      }
    }
  }

  /** Khói & hào quang đỏ rực bốc lên quanh biến thể đột biến Alpha */
  private spawnAlphaAuraWisp(origin: THREE.Vector3, height: number, radius: number): void {
    const count = this.quality === 'high' ? 2 : 1;
    const spread = Math.max(0.9, radius * 0.95);
    for (let i = 0; i < count; i++) {
      const colorHex = Math.random() > 0.35 ? 0xef4444 : 0xf97316;
      const mat = MaterialCache.getOrCreate(
        `dino-alpha-wisp-${colorHex}`,
        () =>
          new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.85,
          })
      );
      const mesh = new THREE.Mesh(this.particleGeom, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      const pScale = Math.min(2.2, Math.max(0.85, height * 0.22));
      mesh.scale.setScalar(pScale);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * spread * 2,
        origin.y + 0.35 + Math.random() * Math.max(0.9, height * 0.75),
        origin.z + (Math.random() - 0.5) * spread * 2
      );
      this.group.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.7,
          1.35 + Math.random() * 1.15,
          (Math.random() - 0.5) * 0.7
        ),
        life: 0,
        maxLife: 0.9,
        gravity: -0.9,
      });
    }
  }

  /** Tia sáng hoàng kim lấp lánh khi dùng Thuốc Thuần Hóa x10 */
  private spawnGoldenSparkles(origin: THREE.Vector3, height: number, radius: number): void {
    const count = this.quality === 'high' ? 14 : this.quality === 'medium' ? 10 : 6;
    const spread = Math.max(1.2, radius * 1.1);
    for (let i = 0; i < count; i++) {
      const colorHex = i % 2 === 0 ? 0xfbbf24 : 0xfef08a;
      const mat = MaterialCache.getOrCreate(
        `dino-gold-sparkle-${colorHex}`,
        () => new THREE.MeshBasicMaterial({ color: colorHex })
      );
      const mesh = new THREE.Mesh(this.particleGeom, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.scale.setScalar(1.2);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * spread * 2,
        origin.y + 0.5 + Math.random() * Math.max(1.2, height * 0.75),
        origin.z + (Math.random() - 0.5) * spread * 2
      );
      this.group.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          2.0 + Math.random() * 2.4,
          (Math.random() - 0.5) * 2.2
        ),
        life: 0,
        maxLife: 1.05,
        gravity: -0.6,
      });
    }
  }

  /** Hơi thở / bụi nhẹ phụt ra từ miệng khi khủng long cỡ lớn gầm uy lực (chỉ sinh trong tầm 55m, 0 cấp phát material) */
  private spawnRoarBreathPuff(dino: DinoEntity): void {
    const cfg = DINO_SPECIES[dino.species];
    if (cfg.sizeClass !== 'large' || dino.dinoHeight < 4.0) return;
    const dx = dino.position.x - this.lastPlayerPos.x;
    const dz = dino.position.z - this.lastPlayerPos.z;
    if (dx * dx + dz * dz > 55 * 55) return;

    const mat = MaterialCache.getOrCreate(
      'dino-roar-breath-puff',
      () =>
        new THREE.MeshBasicMaterial({
          color: 0xe2e8f0,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        })
    );
    const fwdX = Math.sin(dino.yaw);
    const fwdZ = Math.cos(dino.yaw);
    const mouthDist = Math.min(8.0, Math.max(1.8, dino.colliderRadius * 1.05));
    const mouthY = dino.position.y + Math.min(18, dino.dinoHeight * 0.72);
    const count = this.quality === 'high' ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeom, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.scale.setScalar(1.3 + Math.random() * 0.8);
      mesh.position.set(
        dino.position.x + fwdX * mouthDist + (Math.random() - 0.5) * 0.6,
        mouthY + (Math.random() - 0.5) * 0.4,
        dino.position.z + fwdZ * mouthDist + (Math.random() - 0.5) * 0.6
      );
      this.group.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          fwdX * (3.2 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.1,
          0.6 + Math.random() * 0.8,
          fwdZ * (3.2 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.1
        ),
        life: 0,
        maxLife: 0.65,
        gravity: -0.4,
      });
    }
  }

  /** Hạt "Zzz" nhỏ bay lên nhẹ nhàng từ đầu sinh vật đang bất tỉnh */
  private spawnUnconsciousZzz(dino: DinoEntity): void {
    if (this.zzzParticles.length >= 16) return;
    const baseMat = getZzzSpriteMaterial();
    const sprite = new THREE.Sprite(baseMat.clone());
    const fwdX = Math.sin(dino.yaw) * Math.min(2.6, dino.colliderRadius * 0.72);
    const fwdZ = Math.cos(dino.yaw) * Math.min(2.6, dino.colliderRadius * 0.72);
    sprite.position.set(
      dino.position.x + fwdX + (Math.random() - 0.5) * 0.5,
      dino.position.y + Math.max(0.75, Math.min(2.6, dino.dinoHeight * 0.35)),
      dino.position.z + fwdZ + (Math.random() - 0.5) * 0.5
    );
    const baseScale = THREE.MathUtils.clamp(0.45 + dino.colliderRadius * 0.12, 0.48, 1.35);
    sprite.scale.set(baseScale, baseScale, 1);
    this.group.add(sprite);
    this.zzzParticles.push({
      sprite,
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 0.25,
        0.75 + Math.random() * 0.35,
        (Math.random() - 0.5) * 0.25
      ),
      life: 0,
      maxLife: 1.55,
      baseScale,
    });
  }

  /** Hạt độc tím & xanh lá bay nhẹ quanh sinh vật khi đang ngấm thuốc mê */
  private spawnPoisonWisp(origin: THREE.Vector3, height: number): void {
    const count = this.quality === 'high' ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const colorHex = Math.random() > 0.5 ? 0xa855f7 : 0x4ade80;
      const mat = MaterialCache.getOrCreate(
        `dino-poison-wisp-${colorHex}`,
        () => new THREE.MeshBasicMaterial({ color: colorHex })
      );
      const mesh = new THREE.Mesh(this.particleGeom, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.scale.setScalar(0.75);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 1.4,
        origin.y + 0.4 + Math.random() * Math.max(0.8, height * 0.7),
        origin.z + (Math.random() - 0.5) * 1.4
      );
      this.group.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.8,
          1.2 + Math.random() * 0.9,
          (Math.random() - 0.5) * 0.8
        ),
        life: 0,
        maxLife: 0.75,
      });
    }
  }

  private spawnHitParticles(origin: THREE.Vector3, colorHex: number): void {
    const count = this.quality === 'high' ? 6 : this.quality === 'medium' ? 4 : 3;
    const mat = MaterialCache.getOrCreate(
      `dino-hit-particle-${colorHex}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: colorHex,
          roughness: 0.8,
          flatShading: true,
        })
    );
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeom, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.8,
        origin.y + 0.85 + Math.random() * 0.5,
        origin.z + (Math.random() - 0.5) * 0.8
      );
      this.group.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 4.2,
          2.2 + Math.random() * 2.5,
          (Math.random() - 0.5) * 4.2
        ),
        life: 0,
        maxLife: 0.5,
      });
    }
  }

  private lerpAngle(current: number, target: number, t: number): number {
    let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * Math.min(1, t);
  }

  private serializeSingleDino(d: DinoEntity): SerializedTamedDino {
    return {
      id: d.id,
      species: d.species,
      variant: d.variant,
      isAlpha: d.variant === 'alpha',
      tamingMultiplier: d.tamingMultiplier,
      name: d.name,
      displayName: d.displayName,
      level: d.level,
      baseTamedLevel: d.baseTamedLevel,
      hp: Math.ceil(d.hp),
      maxHp: d.maxHp,
      stamina: Math.ceil(d.stamina),
      maxStamina: d.maxStamina,
      maxWeight: d.maxWeight,
      hasSaddle: d.hasSaddle,
      equippedSaddle: d.equippedSaddle,
      isUnclaimed: d.isUnclaimed,
      ownerId: d.ownerId,
      ownerName: d.ownerName,
      tamedPreference: d.tamedPreference,
      behavior: d.tamedPreference,
      followDistance: d.followDistance,
      isAutoForaging: d.isAutoForaging,
      forageAnchor: d.forageAnchor ? { ...d.forageAnchor } : null,
      isShoulder: d.aiState === 'shoulder',
      position: { x: d.position.x, y: d.position.y, z: d.position.z },
      yaw: d.yaw,
      inventory: d.inventory.map((it) => ({ ...it })),
    };
  }

  public serializeTamedDinos(): SerializedTamedDino[] {
    return this.dinos
      .filter((d) => (d.tamed || d.isUnclaimed) && d.aiState !== 'dead')
      .map((d) => this.serializeSingleDino(d));
  }

  /** Xuất riêng danh sách thú thuộc quyền sở hữu của người chơi hiện tại (tối đa MAX_TAMED_DINOS = 50, chuẩn hóa ID sạch) */
  public serializeOwnedTamedDinos(stripPeerPrefix?: string): SerializedTamedDino[] {
    const prefix = stripPeerPrefix ? `${stripPeerPrefix}_` : null;
    const owned = this.dinos
      .filter((d) => this.isOwnedByPlayer(d) && d.aiState !== 'dead')
      .slice(0, MAX_TAMED_DINOS)
      .map((d) => {
        const serialized = this.serializeSingleDino(d);
        if (prefix && serialized.id.startsWith(prefix)) {
          serialized.id = serialized.id.slice(prefix.length) || serialized.id;
        }
        return serialized;
      });
    return owned;
  }

  /** Xóa toàn bộ thú thuần/vô chủ trong bộ nhớ (dùng cho phiên Co-op Chơi lại từ đầu, KHÔNG xóa file lưu Solo) */
  public clearAllTamedForFreshSession(): void {
    for (let i = this.dinos.length - 1; i >= 0; i--) {
      if (this.dinos[i].tamed || this.dinos[i].isUnclaimed) {
        this.removeDinoOnly(this.dinos[i]);
      }
    }
  }

  /**
   * Máy Host triệu hồi an toàn đàn thú do Client mang theo (`PLAYER_ROSTER_TRANSFER`):
   * - Gắn tiền tố chống trùng ID `${clientPeerId}_${dino.id}`, gán `ownerId = clientPeerId`.
   * - Đặt chế độ mặc định `tamed_stay` (🛑 Đứng yên) tránh chạy loạn khi vừa vào phòng.
   * - Xếp đội hình vòng cung bán kính 6–14 đơn vị quanh điểm xuất hiện (nếu ở vùng nước sâu thì dịch về bãi cạn gần nhất).
   */
  public spawnTransferredClientRoster(
    clientPeerId: string,
    playerName: string,
    spawnPos: { x: number; y: number; z: number },
    rawDinos: SerializedTamedDino[]
  ): SerializedTamedDino[] {
    if (!clientPeerId || !Array.isArray(rawDinos) || rawDinos.length === 0) return [];
    const prefix = `${clientPeerId}_`;

    // Xóa các thú cũ cùng tiền tố (tránh nhân bản nếu Client kết nối lại cùng peerId)
    for (let i = this.dinos.length - 1; i >= 0; i--) {
      if (this.dinos[i].id.startsWith(prefix)) {
        this.removeDinoOnly(this.dinos[i]);
      }
    }

    // Tìm bãi đất cạn an toàn nếu vị trí xuất hiện của Client đang ở vùng nước sâu
    let anchorX = Number.isFinite(spawnPos.x) ? spawnPos.x : 0;
    let anchorZ = Number.isFinite(spawnPos.z) ? spawnPos.z : 250;
    if (this.world.getTerrainHeight(anchorX, anchorZ) < 0.45) {
      let foundLand = false;
      for (let r = 8; r <= 48 && !foundLand; r += 8) {
        for (let step = 0; step < 12; step++) {
          const ang = (step / 12) * Math.PI * 2;
          const tx = anchorX + Math.cos(ang) * r;
          const tz = anchorZ + Math.sin(ang) * r;
          if (this.world.getTerrainHeight(tx, tz) >= 0.55) {
            anchorX = tx;
            anchorZ = tz;
            foundLand = true;
            break;
          }
        }
      }
      if (!foundLand) {
        const safe = this.world.getSafeSpawnPoint();
        anchorX = safe.x;
        anchorZ = safe.z;
      }
    }

    const capped = rawDinos.filter((d) => Boolean(DINO_SPECIES[d.species])).slice(0, MAX_TAMED_DINOS);
    const summoned: SerializedTamedDino[] = [];

    for (let idx = 0; idx < capped.length; idx++) {
      const sd = capped[idx];
      const cfg = DINO_SPECIES[sd.species];
      const prefixedId = sd.id.startsWith(prefix) ? sd.id : `${prefix}${sd.id || `dino-${idx + 1}`}`;

      // Đội hình vòng cung bán kính 6–14 đơn vị quanh vị trí xuất hiện (tách 2–3 vòng cung nếu nhiều thú)
      const ring = Math.floor(idx / 10);
      const slotInRing = idx % 10;
      const slotsThisRing = Math.min(10, capped.length - ring * 10);
      const arcSpan = Math.PI * 1.45;
      const frac = slotsThisRing <= 1 ? 0.5 : slotInRing / (slotsThisRing - 1);
      const angle = -arcSpan * 0.5 + frac * arcSpan + ring * 0.22;
      const radius = Math.min(14, 6.5 + ring * 3.4 + (slotInRing % 2) * 1.1);

      let px = anchorX + Math.cos(angle) * radius;
      let pz = anchorZ + Math.sin(angle) * radius;
      let groundY = this.world.getTerrainHeight(px, pz);

      if (cfg.habitat !== 'aquatic' && groundY < 0.35) {
        // Dịch nhẹ hướng về bờ cạn nếu điểm vòng cung rơi vào mép nước sâu
        for (let tries = 0; tries < 8; tries++) {
          const tryAng = angle + (tries + 1) * 0.45;
          const tx = anchorX + Math.cos(tryAng) * Math.max(6, radius - 1.5);
          const tz = anchorZ + Math.sin(tryAng) * Math.max(6, radius - 1.5);
          const ty = this.world.getTerrainHeight(tx, tz);
          if (ty >= 0.4) {
            px = tx;
            pz = tz;
            groundY = ty;
            break;
          }
        }
      }

      const py =
        cfg.habitat === 'aquatic'
          ? Math.min(this.world.waterLevel - 1.0, Math.max(groundY + 0.8, -2.0))
          : Math.max(groundY, this.world.waterLevel + 0.12);

      const spawned = this.spawnDinoAt(
        sd.species,
        px,
        py,
        pz,
        sd.level,
        sd.variant ?? 'normal'
      );
      spawned.id = prefixedId;
      this.tagDinoMeshes(spawned.group, spawned.id, spawned.blobShadow);
      spawned.name = sd.name;
      spawned.displayName = sd.displayName;
      spawned.level = sd.level;
      spawned.baseTamedLevel = sd.baseTamedLevel ?? sd.level;
      spawned.maxHp = Math.max(1, sd.maxHp);
      spawned.hp = Math.max(1, Math.min(spawned.maxHp, sd.hp));
      spawned.maxStamina = Math.max(10, sd.maxStamina);
      spawned.stamina = Math.max(0, Math.min(spawned.maxStamina, sd.stamina));
      spawned.maxWeight = Math.max(20, sd.maxWeight);
      spawned.tamed = true;
      spawned.isUnclaimed = false;
      spawned.ownerId = clientPeerId;
      spawned.ownerName = playerName;
      spawned.tamingProgress = 100;
      spawned.hasSaddle = Boolean(sd.hasSaddle);
      spawned.equippedSaddle = spawned.hasSaddle
        ? sd.equippedSaddle ?? cfg.saddleItemId ?? null
        : null;
      if (spawned.saddleMesh) spawned.saddleMesh.visible = spawned.hasSaddle;
      // Mặc định Đứng yên để đàn thú không chạy loạn khi vừa vào phòng Co-op
      spawned.tamedPreference = 'tamed_stay';
      spawned.aiState = 'tamed_stay';
      spawned.isAutoForaging = false;
      spawned.forageAnchor = null;
      spawned.followDistance = sd.followDistance ?? 'medium';
      spawned.inventory = Array.isArray(sd.inventory) ? sd.inventory.map((it) => ({ ...it })) : [];
      spawned.forageBagFull = this.isDinoForageBagFull(spawned);
      spawned.yaw = Math.atan2(anchorX - px, anchorZ - pz);
      spawned.group.rotation.y = spawned.yaw;
      spawned.lastCombatTime = -999;

      summoned.push(this.serializeSingleDino(spawned));
    }

    return summoned;
  }

  /** Đồng bộ (thêm mới hoặc cập nhật) đàn thú đã được Host triệu hồi xuống các máy Client */
  public upsertSyncedTamedDinos(list: SerializedTamedDino[]): void {
    if (!Array.isArray(list) || list.length === 0) return;
    for (const sd of list) {
      if (!DINO_SPECIES[sd.species]) continue;
      const existing = this.getDinoById(sd.id);
      if (existing) {
        this.removeDinoOnly(existing);
      }
      const spawned = this.spawnDinoAt(
        sd.species,
        sd.position.x,
        sd.position.y,
        sd.position.z,
        sd.level,
        sd.variant ?? 'normal'
      );
      spawned.id = sd.id || spawned.id;
      this.tagDinoMeshes(spawned.group, spawned.id, spawned.blobShadow);
      spawned.name = sd.name;
      spawned.displayName = sd.displayName;
      spawned.level = sd.level;
      spawned.baseTamedLevel = sd.baseTamedLevel ?? sd.level;
      spawned.maxHp = Math.max(1, sd.maxHp);
      spawned.hp = Math.max(1, Math.min(spawned.maxHp, sd.hp));
      spawned.maxStamina = Math.max(10, sd.maxStamina);
      spawned.stamina = Math.max(0, Math.min(spawned.maxStamina, sd.stamina));
      spawned.maxWeight = Math.max(20, sd.maxWeight);
      spawned.tamed = !sd.isUnclaimed;
      spawned.isUnclaimed = Boolean(sd.isUnclaimed);
      spawned.ownerId = sd.ownerId ?? null;
      spawned.ownerName = sd.ownerName ?? null;
      spawned.tamingProgress = 100;
      spawned.hasSaddle = Boolean(sd.hasSaddle);
      spawned.equippedSaddle = spawned.hasSaddle
        ? sd.equippedSaddle ?? DINO_SPECIES[sd.species].saddleItemId ?? null
        : null;
      if (spawned.saddleMesh) spawned.saddleMesh.visible = spawned.hasSaddle;
      const resolved = this.resolveSerializedBehavior(sd.species, sd);
      spawned.tamedPreference = resolved.behavior;
      spawned.aiState = spawned.isUnclaimed ? 'wander' : resolved.behavior;
      spawned.isAutoForaging = false;
      spawned.followDistance = sd.followDistance ?? 'medium';
      spawned.inventory = Array.isArray(sd.inventory) ? sd.inventory.map((it) => ({ ...it })) : [];
      spawned.forageBagFull = this.isDinoForageBagFull(spawned);
      spawned.yaw = sd.yaw ?? 0;
      spawned.group.rotation.y = spawned.yaw;
    }
  }

  /** Lưu các sinh vật hoang dã đang thuần hóa dở (đặc biệt Titanosaur, Giga bất tỉnh hoặc đang mang buff Thuốc x10) */
  public serializeWildTamingDinos(): SerializedWildTamingDino[] {
    return this.dinos
      .filter(
        (d) =>
          !d.tamed &&
          !d.isUnclaimed &&
          d.aiState !== 'dead' &&
          (d.tamingProgress > 0 ||
            d.tamingMultiplier > 1 ||
            d.passiveFeedCooldown > 1 ||
            d.aiState === 'unconscious')
      )
      .map((d) => ({
        id: d.id,
        species: d.species,
        variant: d.variant,
        isAlpha: d.variant === 'alpha',
        name: d.name,
        displayName: d.displayName,
        level: d.level,
        hp: Math.ceil(d.hp),
        maxHp: d.maxHp,
        torpor: Math.round(d.torpor),
        maxTorpor: d.maxTorpor,
        tamingProgress: Number(d.tamingProgress.toFixed(1)),
        tamingMultiplier: d.tamingMultiplier,
        passiveFeedCooldown: Number(d.passiveFeedCooldown.toFixed(1)),
        isUnconscious: d.aiState === 'unconscious',
        position: { x: d.position.x, y: d.position.y, z: d.position.z },
        yaw: d.yaw,
      }));
  }

  public restoreWildTamingDinos(list?: SerializedWildTamingDino[]): void {
    if (!Array.isArray(list) || list.length === 0) return;
    for (const wd of list) {
      if (!DINO_SPECIES[wd.species]) continue;
      // Tránh tạo trùng nếu cùng ID đã tồn tại
      const existing = this.getDinoById(wd.id);
      if (existing) {
        this.removeDinoOnly(existing);
      }
      const spawned = this.spawnDinoAt(
        wd.species,
        wd.position.x,
        wd.position.y,
        wd.position.z,
        wd.level,
        wd.variant ?? 'normal'
      );
      if (wd.id) {
        spawned.id = wd.id;
        this.tagDinoMeshes(spawned.group, spawned.id, spawned.blobShadow);
      }
      spawned.name = wd.name;
      spawned.displayName = wd.displayName;
      spawned.level = wd.level;
      spawned.maxHp = Math.max(1, wd.maxHp);
      spawned.hp = Math.max(1, Math.min(spawned.maxHp, wd.hp));
      spawned.maxTorpor = Math.max(1, wd.maxTorpor);
      spawned.torpor = Math.max(0, Math.min(spawned.maxTorpor, wd.torpor));
      spawned.tamingProgress = Math.max(0, Math.min(99.9, wd.tamingProgress ?? 0));
      spawned.tamingMultiplier = Math.max(1, wd.tamingMultiplier ?? 1);
      spawned.passiveFeedCooldown = Math.max(0, wd.passiveFeedCooldown ?? 0);
      spawned.aiState = wd.isUnconscious ? 'unconscious' : 'wander';
      spawned.yaw = wd.yaw ?? 0;
      spawned.group.rotation.y = spawned.yaw;
    }
  }

  // === ĐỒNG BỘ KHỦNG LONG CO-OP (HOST AUTHORITATIVE -> CLIENT INTERPOLATION) ===

  public setNetworkClientMode(isClient: boolean): void {
    if (this.networkClientMode === isClient) return;
    this.networkClientMode = isClient;
    this.remoteTargets.clear();

    if (isClient) {
      // Xóa quái hoang dã cục bộ để nhận toàn bộ quái đồng bộ từ Host
      for (let i = this.dinos.length - 1; i >= 0; i--) {
        if (!this.dinos[i].tamed) {
          this.removeDinoOnly(this.dinos[i]);
        }
      }
    } else if (this.dinos.length === 0) {
      this.spawnInitialBeachPopulation();
    }
  }

  /** Đếm ngược phân hủy thực phẩm mỗi 1 giây trong túi đồ của toàn bộ thú đã thuần (hệ số bảo quản 2.0x -> 70s thịt sống) */
  public tickDinoInventorySpoilTimers(dtSeconds: number): void {
    if (this.networkClientMode) return;
    const store = useGameStore.getState();
    const activeModalId = store.activeDinoModalId;
    for (let i = 0; i < this.dinos.length; i++) {
      const dino = this.dinos[i];
      if (!dino.tamed || dino.aiState === 'dead' || dino.inventory.length === 0) continue;
      const res = tickInventoryListSpoil(dino.inventory, dtSeconds, 2.0);
      if (!res.changed) continue;
      dino.inventory = res.items;
      dino.forageBagFull = this.isDinoForageBagFull(dino);
      if (activeModalId === dino.id) {
        store.setActiveDinoSnapshot(this.toSnapshot(dino, this.lastPlayerPos));
      }
      if (res.spoiledCount > 0) {
        this.onDinoStateChanged?.(this.serializeSingleDino(dino));
      }
    }
  }

  public getNetDinoStates(focusPositions: THREE.Vector3[]): NetDinoState[] {
    const out: NetDinoState[] = [];
    const maxRadiusSq = 145 * 145;
    for (const d of this.dinos) {
      if (d.aiState === 'shoulder') continue;
      let nearAny = d.tamed || d.isUnclaimed || d.tamingProgress > 0 || d.tamingMultiplier > 1;
      if (!nearAny) {
        for (const fp of focusPositions) {
          const dx = d.position.x - fp.x;
          const dz = d.position.z - fp.z;
          if (dx * dx + dz * dz <= maxRadiusSq) {
            nearAny = true;
            break;
          }
        }
      }
      if (!nearAny) continue;
      out.push({
        id: d.id,
        species: d.species,
        variant: d.variant,
        isAlpha: d.variant === 'alpha',
        name: d.name,
        displayName: d.displayName,
        level: d.level,
        x: Number(d.position.x.toFixed(2)),
        y: Number(d.position.y.toFixed(2)),
        z: Number(d.position.z.toFixed(2)),
        yaw: Number(d.yaw.toFixed(2)),
        hp: Math.ceil(d.hp),
        maxHp: d.maxHp,
        torpor: Math.round(d.torpor),
        maxTorpor: d.maxTorpor,
        aiState: d.aiState,
        tamed: d.tamed,
        isUnclaimed: d.isUnclaimed,
        ownerId: d.ownerId,
        ownerName: d.ownerName,
        tamingProgress: Math.round(d.tamingProgress),
        tamingMultiplier: d.tamingMultiplier,
        passiveFeedCooldown: Number(d.passiveFeedCooldown.toFixed(1)),
        hasSaddle: d.hasSaddle,
        equippedSaddle: d.equippedSaddle,
        isFlying: d.isFlying,
        isAttacking: d.attackAnimTimer > 0,
        isBolaTrapped: d.isBolaTrapped,
        bolaRemaining: Math.ceil(d.bolaTimer),
        isEatingCorpse: d.corpseEatTimer > 0,
        aggroTargetType: !d.tamed && !d.isUnclaimed ? d.aggroTargetType : undefined,
        isAutoForaging: d.tamed ? d.isAutoForaging : false,
        isAttackingTarget:
          d.tamed &&
          (d.aiState === 'tamed_attack' || d.aiState === 'tamed_follow') &&
          Boolean(d.combatTargetId),
        isForageBagFull: d.tamed ? this.isDinoForageBagFull(d) : false,
        isGrazing: d.forageGrazeTimer > 0,
        isRegeneratingHp: d.tamed ? d.isRegeneratingHp : false,
        regenBoosted: d.tamed ? d.regenBoosted : false,
        forageAnchor: d.tamed && d.forageAnchor ? { ...d.forageAnchor } : null,
        inventory: d.tamed ? d.inventory.map((it) => ({ ...it })) : undefined,
      });
      if (out.length >= 34) break;
    }
    return out;
  }

  public applyHostDinoSync(states: NetDinoState[]): void {
    const seen = new Set<string>();
    for (const st of states) {
      seen.add(st.id);
      let dino = this.getDinoById(st.id);
      if (!dino) {
        if (!DINO_SPECIES[st.species]) continue;
        dino = this.spawnDinoAt(st.species, st.x, st.y, st.z, st.level, st.variant);
        dino.id = st.id;
        this.tagDinoMeshes(dino.group, dino.id, dino.blobShadow);
      }
      dino.name = st.name;
      dino.displayName = st.displayName;
      dino.level = st.level;
      if (st.hp < dino.hp && dino.hp > 0 && st.hp >= 0) {
        dino.hitTimer = 0.24;
      } else if (st.tamed && st.isRegeneratingHp && st.hp > dino.hp && dino.hp > 0) {
        // Trên máy Client: hiển thị số +HP màu xanh lá mỗi 2 giây khi thú đang hồi máu gần người chơi (< 30m)
        dino.healPopupAccum += st.hp - dino.hp;
        dino.healPopupTimer += 0.1;
        if (dino.healPopupTimer >= 2.0 || st.hp >= st.maxHp) {
          if (dino.healPopupAccum >= 0.5 && dino.aiState !== 'shoulder') {
            const dx = dino.position.x - this.lastPlayerPos.x;
            const dz = dino.position.z - this.lastPlayerPos.z;
            if (dx * dx + dz * dz < 30 * 30) {
              this.spawnHealPopup(
                dino.position,
                dino.actualHeight,
                Math.max(1, Math.round(dino.healPopupAccum)),
                Boolean(st.regenBoosted)
              );
            }
          }
          dino.healPopupTimer = 0;
          dino.healPopupAccum = 0;
        }
      }
      dino.hp = st.hp;
      dino.maxHp = st.maxHp;
      dino.isRegeneratingHp = Boolean(st.tamed && st.isRegeneratingHp);
      dino.regenBoosted = Boolean(st.tamed && st.regenBoosted);
      dino.torpor = st.torpor;
      dino.maxTorpor = st.maxTorpor;
      dino.tamed = st.tamed;
      dino.isUnclaimed = Boolean(st.isUnclaimed);
      if (st.ownerId !== undefined) dino.ownerId = st.ownerId;
      if (st.ownerName !== undefined) dino.ownerName = st.ownerName;
      dino.tamingProgress = st.tamingProgress;
      if (typeof st.tamingMultiplier === 'number') {
        dino.tamingMultiplier = Math.max(1, st.tamingMultiplier);
      }
      if (typeof st.passiveFeedCooldown === 'number') {
        dino.passiveFeedCooldown = Math.max(0, st.passiveFeedCooldown);
      }
      dino.hasSaddle = st.hasSaddle;
      dino.equippedSaddle = st.hasSaddle
        ? st.equippedSaddle ?? DINO_SPECIES[dino.species].saddleItemId ?? null
        : null;
      if (dino.saddleMesh) dino.saddleMesh.visible = st.hasSaddle;
      if (st.tamed && Array.isArray(st.inventory)) {
        dino.inventory = st.inventory.map((it) => ({ ...it }));
      }
      if (st.tamed && st.forageAnchor !== undefined) {
        dino.forageAnchor = st.forageAnchor ? { ...st.forageAnchor } : null;
      }
      if (st.tamed && st.isAutoForaging !== undefined) {
        dino.isAutoForaging = Boolean(st.isAutoForaging);
      }
      dino.combatTargetId = st.isAttackingTarget ? 'remote-target' : null;
      dino.forageBagFull = Boolean(st.isForageBagFull);
      dino.forageGrazeTimer = st.isGrazing ? 0.5 : 0;
      dino.corpseEatTimer = st.isEatingCorpse ? 0.5 : 0;
      if (st.aggroTargetType !== undefined) {
        dino.aggroTargetType = st.aggroTargetType;
      }
      dino.isBolaTrapped = Boolean(st.isBolaTrapped);
      dino.bolaTimer = st.bolaRemaining ?? 0;
      dino.bolaWrapMesh.visible = dino.isBolaTrapped;
      if (st.isAttacking && dino.attackAnimTimer <= 0.05) {
        dino.attackAnimTimer = 0.36;
      }
      if (dino.aiState !== 'ridden' && dino.aiState !== 'shoulder') {
        const rawState = st.aiState as string;
        if (rawState === 'tamed_forage') {
          dino.aiState = 'tamed_stay';
          dino.tamedPreference = 'tamed_stay';
          dino.isAutoForaging = true;
        } else {
          dino.aiState = st.aiState;
          if (
            st.aiState === 'tamed_attack' ||
            st.aiState === 'tamed_stay' ||
            st.aiState === 'tamed_follow'
          ) {
            dino.tamedPreference = st.aiState;
          }
        }
        dino.isFlying = st.isFlying;
        const existingTarget = this.remoteTargets.get(st.id);
        if (existingTarget) {
          existingTarget.pos.set(st.x, st.y, st.z);
          existingTarget.yaw = st.yaw;
        } else {
          this.remoteTargets.set(st.id, {
            pos: new THREE.Vector3(st.x, st.y, st.z),
            yaw: st.yaw,
          });
        }
      }
    }

    // Dọn các con hoang dã đã rời khỏi vùng sync của Host
    for (let i = this.dinos.length - 1; i >= 0; i--) {
      const d = this.dinos[i];
      if (!d.tamed && !d.isUnclaimed && !seen.has(d.id)) {
        this.remoteTargets.delete(d.id);
        this.removeDinoOnly(d);
      }
    }
  }

  public applyRemoteDinoHit(hit: NetDinoHitPayload): void {
    this.damageDino(
      hit.dinoId,
      hit.damage,
      hit.torpor,
      hit.toolId,
      hit.meleeMultiplier,
      hit.attackerMountId,
      hit.torporDot ?? 0,
      hit.torporDotDuration ?? 0
    );
  }

  public applyRemoteDinoBalm(dinoId: string, multiplier: number): void {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.tamed || dino.aiState === 'dead') return;
    dino.tamingMultiplier = Math.max(1, multiplier);
    this.spawnGoldenSparkles(dino.position, dino.actualHeight, dino.colliderRadius);
    useGameStore
      .getState()
      .pushNotice(
        `✨ Đồng đội đã dùng Thuốc Thuần Hóa x${dino.tamingMultiplier} lên ${dino.displayName}!`,
        'levelup'
      );
  }

  public applyRemoteDinoTameProgress(
    dinoId: string,
    tamingProgress: number,
    passiveFeedCooldown: number,
    tamingMultiplier: number
  ): void {
    const dino = this.getDinoById(dinoId);
    if (!dino || dino.tamed || dino.aiState === 'dead') return;
    dino.tamingProgress = Math.max(dino.tamingProgress, Math.min(100, tamingProgress));
    dino.passiveFeedCooldown = Math.max(0, passiveFeedCooldown);
    dino.tamingMultiplier = Math.max(1, tamingMultiplier);
  }

  private resolveSerializedBehavior(
    species: DinoSpecies,
    sd: SerializedTamedDino
  ): { behavior: TamedBehavior; isAutoForaging: boolean } {
    const raw = (sd.behavior ?? sd.tamedPreference) as string | undefined;
    const canForage = Boolean(DINO_SPECIES[species]?.canAutoForage);
    if (raw === 'tamed_forage') {
      return { behavior: 'tamed_stay', isAutoForaging: canForage };
    }
    const behavior: TamedBehavior =
      raw === 'tamed_attack'
        ? 'tamed_attack'
        : raw === 'tamed_stay'
        ? 'tamed_stay'
        : 'tamed_follow';
    const isAutoForaging =
      canForage && behavior === 'tamed_stay' && Boolean(sd.isAutoForaging);
    return { behavior, isAutoForaging };
  }

  public applyRemoteDinoState(sd: SerializedTamedDino): void {
    const existing = this.getDinoById(sd.id);
    if (!existing) return;
    const resolved = this.resolveSerializedBehavior(existing.species, sd);
    existing.tamedPreference = resolved.behavior;
    if (
      sd.followDistance === 'near' ||
      sd.followDistance === 'medium' ||
      sd.followDistance === 'far'
    ) {
      existing.followDistance = sd.followDistance;
    }
    existing.isAutoForaging = resolved.isAutoForaging;
    existing.combatTargetId = null;
    if (existing.aiState !== 'ridden' && existing.aiState !== 'shoulder') {
      existing.aiState = resolved.behavior;
    }
    existing.forageAnchor = sd.forageAnchor ? { ...sd.forageAnchor } : existing.forageAnchor;
    if (typeof sd.hasSaddle === 'boolean') {
      existing.hasSaddle = sd.hasSaddle;
      existing.equippedSaddle = sd.hasSaddle
        ? sd.equippedSaddle ?? DINO_SPECIES[existing.species].saddleItemId ?? null
        : null;
      if (existing.saddleMesh) existing.saddleMesh.visible = sd.hasSaddle;
    }
    if (Array.isArray(sd.inventory)) {
      existing.inventory = sd.inventory.map((it) => ({ ...it }));
    }
    existing.forageBagFull = this.isDinoForageBagFull(existing);
  }

  public applyRemoteDinoUnclaim(
    sd: SerializedTamedDino,
    actorName: string,
    releaseToWild = false
  ): void {
    const existing = this.getDinoById(sd.id);
    if (existing) {
      existing.tamed = false;
      existing.isUnclaimed = !releaseToWild;
      existing.ownerId = null;
      existing.ownerName = null;
      existing.hasSaddle = false;
      existing.equippedSaddle = null;
      if (existing.saddleMesh) existing.saddleMesh.visible = false;
      existing.inventory = [];
      existing.isAutoForaging = false;
      existing.forageAnchor = null;
      existing.forageTargetBushId = null;
      existing.forageGrazeTimer = 0;
      existing.forageBagFull = false;
      existing.combatTargetId = null;
      existing.aiState = 'wander';
      existing.torpor = 0;
      existing.tamingProgress = releaseToWild ? 0 : 100;
      existing.releasePeaceTimer = releaseToWild ? 15 : 0;
      this.spawnHitParticles(existing.position, releaseToWild ? 0x84cc16 : 0xfbbf24);
    }
    useGameStore
      .getState()
      .pushNotice(
        releaseToWild
          ? `${actorName} đã thả ${sd.displayName} về tự nhiên.`
          : `${actorName} đã hủy liên kết ${sd.displayName} (Vô chủ — có thể nhận nuôi!)`,
        'default'
      );
  }

  public applyRemoteDinoClaim(
    sd: SerializedTamedDino,
    newOwnerId: string,
    newOwnerName: string
  ): void {
    // Trong Co-op, mỗi người chơi có hạn mức riêng 50 con theo ownerId
    if (newOwnerId && this.getPlayerTamedCount(newOwnerId) >= MAX_TAMED_DINOS) {
      return;
    }
    const existing = this.getDinoById(sd.id);
    if (existing) {
      existing.tamed = true;
      existing.isUnclaimed = false;
      existing.ownerId = newOwnerId;
      existing.ownerName = newOwnerName;
      existing.releasePeaceTimer = 0;
      existing.tamingProgress = 100;
      existing.torpor = 0;
      existing.tamedPreference = 'tamed_follow';
      existing.aiState = 'tamed_follow';
      existing.isAutoForaging = false;
      existing.combatTargetId = null;
      this.spawnHitParticles(existing.position, 0x34d399);
    }
    useGameStore
      .getState()
      .pushNotice(
        `🤝 ${newOwnerName} đã nhận nuôi ${sd.displayName} (Cấp ${sd.level})!`,
        'levelup'
      );
  }

  public applyRemoteDinoTamed(sd: SerializedTamedDino, tamerName: string): void {
    const existing = this.getDinoById(sd.id);
    if (
      sd.ownerId &&
      (!existing || !existing.tamed || existing.ownerId !== sd.ownerId) &&
      this.getPlayerTamedCount(sd.ownerId) >= MAX_TAMED_DINOS
    ) {
      return;
    }
    if (existing) {
      const resolved = this.resolveSerializedBehavior(existing.species, sd);
      existing.tamed = true;
      existing.isUnclaimed = false;
      existing.ownerId = sd.ownerId ?? existing.ownerId;
      existing.ownerName = sd.ownerName ?? tamerName;
      existing.hp = sd.hp;
      existing.maxHp = sd.maxHp;
      existing.tamingProgress = 100;
      existing.hasSaddle = sd.hasSaddle;
      existing.equippedSaddle = sd.hasSaddle
        ? sd.equippedSaddle ?? DINO_SPECIES[existing.species].saddleItemId ?? null
        : null;
      if (existing.saddleMesh) existing.saddleMesh.visible = sd.hasSaddle;
      existing.tamedPreference = resolved.behavior;
      existing.isAutoForaging = resolved.isAutoForaging;
      existing.aiState = resolved.behavior;
    } else if (DINO_SPECIES[sd.species]) {
      const resolved = this.resolveSerializedBehavior(sd.species, sd);
      const spawned = this.spawnDinoAt(
        sd.species,
        sd.position.x,
        sd.position.y,
        sd.position.z,
        sd.level,
        sd.variant ?? 'normal'
      );
      spawned.id = sd.id;
      this.tagDinoMeshes(spawned.group, spawned.id, spawned.blobShadow);
      spawned.name = sd.name;
      spawned.displayName = sd.displayName;
      spawned.tamed = true;
      spawned.isUnclaimed = false;
      spawned.ownerId = sd.ownerId ?? null;
      spawned.ownerName = sd.ownerName ?? tamerName;
      spawned.tamingProgress = 100;
      spawned.hasSaddle = sd.hasSaddle;
      spawned.equippedSaddle = sd.hasSaddle
        ? sd.equippedSaddle ?? DINO_SPECIES[sd.species].saddleItemId ?? null
        : null;
      if (spawned.saddleMesh) spawned.saddleMesh.visible = sd.hasSaddle;
      spawned.tamedPreference = resolved.behavior;
      spawned.isAutoForaging = resolved.isAutoForaging;
      spawned.aiState = resolved.behavior;
    }
    useGameStore
      .getState()
      .pushNotice(`${tamerName} vừa thuần hóa ${sd.displayName} (Cấp ${sd.level})!`, 'levelup');
  }

  public restoreTamedDinos(list: SerializedTamedDino[]): void {
    // Xóa các thú đã thuần hoặc vô chủ hiện có trước khi khôi phục danh sách từ Save
    for (let i = this.dinos.length - 1; i >= 0; i--) {
      if (this.dinos[i].tamed || this.dinos[i].isUnclaimed) {
        this.removeDinoOnly(this.dinos[i]);
      }
    }

    const store = useGameStore.getState();
    for (const sd of list) {
      if (!DINO_SPECIES[sd.species]) continue;
      const spawned = this.spawnDinoAt(
        sd.species,
        sd.position.x,
        sd.position.y,
        sd.position.z,
        sd.level,
        sd.variant ?? 'normal'
      );
      spawned.id = sd.id || spawned.id;
      this.tagDinoMeshes(spawned.group, spawned.id, spawned.blobShadow);
      spawned.name = sd.name;
      spawned.displayName = sd.displayName;
      spawned.level = sd.level;
      spawned.baseTamedLevel = sd.baseTamedLevel ?? sd.level;
      spawned.maxHp = Math.max(1, sd.maxHp);
      spawned.hp = Math.max(1, Math.min(spawned.maxHp, sd.hp));
      spawned.maxStamina = Math.max(10, sd.maxStamina);
      spawned.stamina = Math.max(0, Math.min(spawned.maxStamina, sd.stamina));
      spawned.maxWeight = Math.max(20, sd.maxWeight);
      const isUnclaimed = Boolean(sd.isUnclaimed);
      spawned.tamed = !isUnclaimed;
      spawned.isUnclaimed = isUnclaimed;
      spawned.ownerId = isUnclaimed ? null : (sd.ownerId ?? this.localOwnerId);
      spawned.ownerName = isUnclaimed ? null : (sd.ownerName ?? this.localOwnerName);
      spawned.tamingProgress = 100;
      spawned.hasSaddle = !isUnclaimed && Boolean(sd.hasSaddle);
      spawned.equippedSaddle = spawned.hasSaddle
        ? sd.equippedSaddle ?? DINO_SPECIES[sd.species].saddleItemId ?? null
        : null;
      const resolved = this.resolveSerializedBehavior(sd.species, sd);
      spawned.tamedPreference = isUnclaimed ? 'tamed_follow' : resolved.behavior;
      spawned.followDistance =
        !isUnclaimed &&
        (sd.followDistance === 'near' ||
          sd.followDistance === 'medium' ||
          sd.followDistance === 'far')
          ? sd.followDistance
          : 'medium';
      spawned.isAutoForaging = isUnclaimed ? false : resolved.isAutoForaging;
      spawned.forageAnchor =
        !isUnclaimed &&
        sd.forageAnchor &&
        typeof sd.forageAnchor.x === 'number' &&
        typeof sd.forageAnchor.z === 'number'
          ? { x: sd.forageAnchor.x, z: sd.forageAnchor.z }
          : spawned.isAutoForaging
          ? { x: sd.position.x, z: sd.position.z }
          : null;
      spawned.inventory =
        !isUnclaimed && Array.isArray(sd.inventory)
          ? sd.inventory.map((it) => ({ ...it }))
          : [];
      spawned.forageBagFull = this.isDinoForageBagFull(spawned);
      spawned.yaw = sd.yaw ?? 0;
      spawned.group.rotation.y = spawned.yaw;
      if (spawned.saddleMesh) {
        spawned.saddleMesh.visible = spawned.hasSaddle;
      }
      if (isUnclaimed) {
        spawned.aiState = 'wander';
      } else if (sd.isShoulder) {
        spawned.aiState = 'shoulder';
        spawned.group.visible = false;
        store.setShoulderPet(spawned.id, spawned.displayName, spawned.species);
      } else {
        spawned.aiState = spawned.tamedPreference;
      }
    }
  }

  public resetForNewGame(): void {
    this.playerTargetDinoId = null;
    this.lastAttackedDinoId = null;
    this.lastAttackedDinoTimer = 0;
    this.lastAttackerDinoId = null;
    this.lastAttackedPlayerTime = -Infinity;
    for (let i = this.dinos.length - 1; i >= 0; i--) {
      this.removeDinoOnly(this.dinos[i]);
    }
    for (const p of this.poops) {
      this.group.remove(p.mesh);
      disposeObjectGroup(p.mesh);
    }
    this.poops = [];
    this.spawnInitialBeachPopulation();
  }

  public dispose(): void {
    this.disposed = true;
    this.group.remove(this.seismicWarnRing);
    this.seismicWarnRing.geometry.dispose();
    (this.seismicWarnRing.material as THREE.Material).dispose();
    this.group.remove(this.seismicWaveRing);
    this.seismicWaveRing.geometry.dispose();
    (this.seismicWaveRing.material as THREE.Material).dispose();
    this.particleGeom.dispose();
    for (const dino of this.dinos) {
      this.removePingBeam(dino);
      this.stopDinoMixer(dino);
      this.group.remove(dino.group);
      disposeObjectGroup(dino.group);
    }
    this.dinos = [];
    for (const p of this.poops) {
      this.group.remove(p.mesh);
      disposeObjectGroup(p.mesh);
    }
    this.poops = [];
    for (const z of this.zzzParticles) {
      this.group.remove(z.sprite);
      z.sprite.material.dispose();
    }
    this.zzzParticles = [];
    for (const p of this.particles) {
      this.group.remove(p.mesh);
    }
    this.particles = [];
    for (const pop of this.damagePopups) {
      this.group.remove(pop.sprite);
      pop.sprite.material.dispose();
      pop.texture.dispose();
    }
    this.damagePopups = [];
  }
}

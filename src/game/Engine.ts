import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { getEnvironmentTemperature, WATER_LEVEL } from './BiomeSystem';
import { BoatManager } from './BoatManager';
import { BuildingManager } from './BuildingManager';
import { DinoManager } from './DinoManager';
import { DungeonManager } from './DungeonManager';
import { FoliageInteractor } from './FoliageSystem';
import { InputManager } from './InputManager';
import { prewarmSharedCreatureMaterials } from './ModelBuilder';
import { ObeliskBossManager } from './ObeliskBossManager';
import { FecesFlyAnchor, ParticleSystem } from './ParticleSystem';
import { PlayerController } from './PlayerController';
import { ProjectileManager } from './ProjectileManager';
import {
  ArkSaveData,
  clearLocalStorageSave,
  exportSaveToJsonFile,
  loadFromLocalStorage,
  parseSaveJsonString,
  saveToLocalStorage,
  scheduleIdleSave,
} from './SaveManager';
import { SkySystem } from './SkySystem';
import { soundManager } from './SoundManager';
import { SupplyDropManager } from './SupplyDropManager';
import { getProceduralTextures, MaterialCache } from './TextureGenerator';
import { TrapManager } from './TrapManager';
import { World } from './World';
import {
  DEFAULT_WORLD_SEED,
  generateRandomWorldSeed,
  getWorldSeed,
} from './WorldGenerator';
import { DINO_SPECIES } from '../data/dinos';
import { isBoatItem } from '../data/items';
import {
  MultiplayerManager,
  WorldSnapshotPayload,
} from '../network/MultiplayerManager';
import {
  registerDinoBatchUseHandler,
  registerStationCraftBatchHandler,
  useGameStore,
} from '../store/gameStore';
import {
  BiomeId,
  BossId,
  CoopStartMode,
  FpsLimitOption,
  GraphicsQuality,
} from '../types/game';

const REAL_SECONDS_PER_GAME_DAY = 180; // 1 ngày trong game = 3 phút thực tế
const SHADOW_FRUSTUM_RADIUS = 45; // Bán kính phủ bóng tối ưu quanh người chơi (45m)
const SHADOW_UPDATE_INTERVAL_FRAMES = 4; // Chỉ vẽ lại shadowMap mỗi 4 khung hình hoặc khi di chuyển > 2m
const FIXED_POINT_LIGHT_POOL_SIZE = 4; // Cố định đúng 4 PointLight trong Scene từ đầu -> 0 lần biên dịch lại shader!

interface PooledLightCandidate {
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
  priority: number;
}

function detectTouchPlatform(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

export class Engine {
  public readonly input: InputManager;
  public readonly dinos: DinoManager;
  public readonly traps: TrapManager;
  public readonly buildings: BuildingManager;
  public readonly boats: BoatManager;
  public readonly supplyDrops: SupplyDropManager;
  public readonly bosses: ObeliskBossManager;
  public readonly dungeons: DungeonManager;
  public readonly multiplayer: MultiplayerManager;

  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private usePostProcessing = false;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private sky: SkySystem;
  private particles: ParticleSystem;
  private world: World;
  private projectiles: ProjectileManager;
  private player: PlayerController;

  private sunLight: THREE.DirectionalLight;
  private moonLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimFillLight: THREE.DirectionalLight;
  // Hồ 4 PointLight cố định trong Scene (tắt bằng intensity = 0 khi chưa dùng, TUYỆT ĐỐI không add/remove lúc chơi)
  private readonly lightPool: THREE.PointLight[] = [];
  private readonly lightCandidatesBuf: PooledLightCandidate[] = [];
  private currentNightFactor = 0;
  private currentBiomeId: BiomeId = 'beach';

  private readonly sunDayColor = new THREE.Color(0xfff6dc);
  private readonly sunSunsetColor = new THREE.Color(0xff8e47);
  private readonly hemiSkyDay = new THREE.Color(0x9ad8ff);
  private readonly hemiSkyNight = new THREE.Color(0x618bc4);
  private readonly hemiGroundDay = new THREE.Color(0x8c7a64);
  private readonly hemiGroundNight = new THREE.Color(0x3a4756);
  private readonly rimDayColor = new THREE.Color(0xdbeafe);
  private readonly rimNightColor = new THREE.Color(0x93c5fd);

  private readonly _tempVec1 = new THREE.Vector3();
  private readonly camForward = new THREE.Vector3();
  private readonly camRight = new THREE.Vector3();
  private readonly shadowDir = new THREE.Vector3();
  private readonly shadowRight = new THREE.Vector3();
  private readonly shadowUp = new THREE.Vector3();
  private readonly shadowWorldUp = new THREE.Vector3(0, 1, 0);
  private readonly shadowAnchor = new THREE.Vector3();
  private readonly lastShadowFocusPos = new THREE.Vector3(99999, 0, 99999);
  private readonly foliageInteractorsBuf: FoliageInteractor[] = [];

  private readonly isMobilePlatform: boolean;
  private currentShadowRes = 512;
  private currentShadowRadius = SHADOW_FRUSTUM_RADIUS;
  private shadowFrameCounter = SHADOW_UPDATE_INTERVAL_FRAMES;
  private shadowNeedsForceUpdate = true;
  private rafId = 0;
  private lastRenderTime = 0;
  private fpsSampleStart = 0;
  private fpsFrameCount = 0;
  private frameWorkSumMs = 0;
  private currentFpsLimit: FpsLimitOption = 60;
  private elapsed = 0;
  private gameHours = 8.5;
  private dayCount = 1;
  private lastStoreSync = 0;
  private spoilAcc = 0;
  private autoSaveAcc = 0;
  private autoSavePending = false;
  private lastAutoSaveRequestNonce = 0;
  private playerIdleSec = 0;
  private wasPauseUiOpen = false;
  private lastSavePerfMs = 0;
  private cancelPendingIdleSave: (() => void) | null = null;
  private readonly lastPlayerIdlePos = new THREE.Vector3(99999, 0, 99999);
  private readonly nearbyFecesBuf: FecesFlyAnchor[] = [];
  private currentQuality: GraphicsQuality;
  private disposed = false;

  private onResizeBound: () => void;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement) {
    this.container = container;
    this.isMobilePlatform = detectTouchPlatform();
    const initialSettings = useGameStore.getState().settings;
    this.currentQuality = initialSettings.quality;
    this.currentFpsLimit = initialSettings.fpsLimit;
    soundManager.attachUnlockListeners();
    soundManager.syncSettings(initialSettings.soundVolume, initialSettings.soundMuted);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.currentQuality !== 'low' && !this.isMobilePlatform,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Khóa autoUpdate của shadowMap -> chỉ vẽ lại mỗi 4 khung hình hoặc khi di chuyển > 2m để giảm mạnh nhiệt GPU
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, width / height, 0.1, 780);
    this.scene.add(this.camera);

    // 1. Bầu trời động (Bình minh / Trưa / Hoàng hôn / Đêm sao + Cực quang Vùng Tuyết) & Sương mù chân trời
    this.sky = new SkySystem(this.scene);
    this.scene.add(this.sky.group);

    // 2. Hệ thống Ánh sáng Điện ảnh 3 tầng:
    //    - HemisphereLight (bầu trời xanh #9ad8ff + ánh sáng phản xạ mặt đất #8c7a64) xóa hoàn toàn bóng tối bệt
    //    - DirectionalLight Mặt trời đổ bóng mềm PCFSoftShadowMap bán kính tối ưu 45m, cập nhật giãn nhịp
    //    - Rim/Fill Light dịu bám theo hướng camera giúp loài da tối (Trike, Spino, Rex) luôn nổi rõ mắt, sừng & vân da
    this.hemiLight = new THREE.HemisphereLight(0x9ad8ff, 0x8c7a64, 1.08);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 2.02);
    this.currentShadowRes = this.currentQuality === 'high' ? 1024 : 512;
    this.currentShadowRadius = SHADOW_FRUSTUM_RADIUS;
    this.sunLight.shadow.mapSize.set(this.currentShadowRes, this.currentShadowRes);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 250;
    const d = this.currentShadowRadius;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.045;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.moonLight = new THREE.DirectionalLight(0xaad2ff, 0.9);
    this.scene.add(this.moonLight);

    this.rimFillLight = new THREE.DirectionalLight(0xdbeafe, 0.5);
    this.rimFillLight.castShadow = false;
    this.scene.add(this.rimFillLight);
    this.scene.add(this.rimFillLight.target);

    // Hồ 4 PointLight cố định trong Scene (cho Đuốc, Đèn thuyền, Lửa trại/Lò nung, Quái Alpha gần nhất)
    for (let i = 0; i < FIXED_POINT_LIGHT_POOL_SIZE; i++) {
      const pl = new THREE.PointLight(0xffa040, 0, 22, 1.35);
      pl.castShadow = false;
      pl.position.set(0, -500, 0);
      this.scene.add(pl);
      this.lightPool.push(pl);
    }

    // 3. Hệ thống Hạt Môi Trường (tối đa 150 PC / 70 Mobile) & Bể hạt Tác động (Bụi chân khổng lồ, Bọt nước)
    this.particles = new ParticleSystem(this.currentQuality, this.isMobilePlatform);
    this.scene.add(this.particles.group);

    // Thế giới đảo + Bẫy + Khủng long + Đạn/Bola + Bộ điều khiển + Nhân vật
    this.world = new World(this.currentQuality);
    this.scene.add(this.world.group);

    this.traps = new TrapManager(this.world, this.currentQuality);
    this.scene.add(this.traps.group);

    this.buildings = new BuildingManager(this.world, this.currentQuality);
    this.scene.add(this.buildings.group);

    this.boats = new BoatManager(this.world, this.currentQuality);
    this.scene.add(this.boats.group);

    this.dinos = new DinoManager(this.world, this.currentQuality);
    this.scene.add(this.dinos.group);

    registerDinoBatchUseHandler((itemId, count, dinoId) =>
      this.dinos.useItemBatchOnDino(itemId, count, dinoId)
    );
    registerStationCraftBatchHandler((recipeId, count, stationId) =>
      this.buildings.craftItemBatchAtStation(recipeId, count, stationId)
    );

    this.projectiles = new ProjectileManager();
    this.scene.add(this.projectiles.group);

    this.supplyDrops = new SupplyDropManager();
    this.scene.add(this.supplyDrops.group);

    this.bosses = new ObeliskBossManager();
    this.scene.add(this.bosses.group);

    this.dungeons = new DungeonManager();
    this.scene.add(this.dungeons.group);

    this.input = new InputManager(this.renderer.domElement);
    this.player = new PlayerController(
      this.world,
      this.dinos,
      this.traps,
      this.buildings,
      this.boats,
      this.input,
      this.camera,
      this.projectiles,
      this.supplyDrops,
      this.bosses,
      this.dungeons
    );
    this.scene.add(this.player.avatar);
    this.scene.add(this.player.dustGroup);
    // Đuốc nhân vật & Thú vai phát sáng dùng chung Fixed 4-PointLight Pool (không add PointLight rời!)

    // Kết nối đòn đánh lan khi cưỡi thú sang hệ thống Boss Obelisk & Hầm Ngục Cổ Đại
    this.dinos.onMountCleaveAttack = (pos, yaw, radius, damage) => {
      this.bosses.tryMountCleave(pos, yaw, radius, damage);
      this.dungeons.tryMountCleave(pos, yaw, radius, damage, this.dinos);
    };

    // Kết nối dịch chuyển & Sóng Gầm Địa Chấn (Seismic Roar) từ Titan Chúa Tể (Hoang dã & Hầm Ngục)
    this.dungeons.onTeleportPlayer = (pos, yaw) => {
      this.player.teleportTo(pos, yaw);
    };
    const handleSeismicShockwave = (
      origin: THREE.Vector3,
      radius: number,
      damage: number,
      stunSec: number,
      shakeIntensity: number,
      sourceName: string
    ) => {
      this.player.applySeismicShockwave(
        origin,
        radius,
        damage,
        stunSec,
        shakeIntensity,
        sourceName,
        (dmg, name) => this.applyDamageToLocalPlayer(dmg, name)
      );
    };
    this.dinos.onSeismicShockwave = handleSeismicShockwave;
    this.dungeons.onSeismicShockwave = handleSeismicShockwave;
    this.dinos.onSovereignDefeated = (label) => {
      this.multiplayer.emitSovereignVictory(label);
    };
    this.dungeons.onDungeonStateBroadcast = (hud) => {
      this.multiplayer.emitDungeonSync(hud);
    };
    this.dungeons.onDungeonVictoryBroadcast = (label) => {
      this.multiplayer.emitSovereignVictory(label);
    };

    // Kết nối hạt bọt nước khi nhân vật bơi/lội & bụi đất dưới chân khủng long khổng lồ
    this.player.onWaterSplash = (x, z, count, scale) => {
      this.particles.emitWaterSplash(x, z, count, scale);
    };
    this.dinos.onDinoWaterWade = (x, z, scale) => {
      this.particles.emitWaterSplash(x, z, 4, scale);
    };
    this.dinos.onGiantFootstep = (x, y, z, scale, biome) => {
      if (y <= WATER_LEVEL + 0.08) {
        this.particles.emitWaterSplash(x, z, 6, scale * 0.9);
      } else {
        const dustHex =
          biome === 'snow'
            ? 0xe6f0fa
            : biome === 'desert'
            ? 0xc29362
            : biome === 'swamp'
            ? 0x6b6a52
            : 0xd2bda0;
        this.particles.emitDustBurst(x, y, z, 7, scale, dustHex);
      }
    };
    this.dinos.onColossusFootstepTremor = (x, y, z, species) => {
      const dist = Math.hypot(
        x - this.camera.position.x,
        y - this.camera.position.y,
        z - this.camera.position.z
      );
      const maxTremorRange =
        species === 'evolution_giga' ? 70 : species === 'titanosaur' ? 65 : 45;
      if (dist <= maxTremorRange) {
        const baseIntensity =
          species === 'evolution_giga' ? 0.46 : species === 'titanosaur' ? 0.42 : 0.28;
        const intensity = baseIntensity * (1 - dist / maxTremorRange);
        this.player.triggerCameraShake(intensity, 0.25);
      }
    };
    this.dinos.onTrampleDebris = (x, y, z, kind, biome) => {
      const debrisHex =
        kind === 'metal_rock'
          ? 0xfacc15
          : kind === 'rock'
          ? 0x94a3b8
          : biome === 'snow'
          ? 0xeef6fc
          : 0x8b5a2b;
      this.particles.emitDustBurst(x, y + 0.8, z, 6, 1.35, debrisHex);
    };

    // Hệ thống Multiplayer Co-op P2P (PeerJS Host-Client)
    this.multiplayer = new MultiplayerManager(this.world, {
      buildWorldSnapshot: (roomCode, hostPeerId, members) => {
        const s = useGameStore.getState();
        const focuses = [this.player.position, ...this.multiplayer.getRemotePlayerPositions()];
        return {
          roomCode,
          hostPeerId,
          worldSeed: getWorldSeed(),
          members,
          dayCount: this.dayCount,
          timeOfDay: this.gameHours,
          multipliers: { ...s.settings.multipliers },
          buildings: this.buildings.serializeBuildings(),
          traps: this.traps.serializeTraps(),
          boats: this.boats.serializeBoats(),
          tamedDinos: this.dinos.serializeTamedDinos(),
          wildDinos: this.dinos.getNetDinoStates(focuses),
          depletedResourceIds: this.world.getDepletedResourceIds(),
          collectedFeces: this.world.getCollectedFecesState(),
        };
      },
      applyWorldSnapshot: (snapshot: WorldSnapshotPayload) => {
        if (typeof snapshot.worldSeed === 'number' && Number.isFinite(snapshot.worldSeed)) {
          const appliedSeed = this.world.setWorldSeed(snapshot.worldSeed, this.player.position);
          useGameStore.getState().setWorldSeed(appliedSeed);
          this.bosses.rebuildObelisksForSeed(appliedSeed);
          this.dungeons.rebuildForWorldSeed(appliedSeed);
          this.supplyDrops.reset();
        }
        this.dayCount = snapshot.dayCount;
        this.gameHours = snapshot.timeOfDay;
        useGameStore.getState().updateMultipliers(snapshot.multipliers);
        this.buildings.restoreBuildings(snapshot.buildings);
        this.traps.restoreTraps(snapshot.traps);
        this.boats.restoreBoats(snapshot.boats, this.dinos);
        this.dinos.restoreTamedDinos(snapshot.tamedDinos);
        this.dinos.applyHostDinoSync(snapshot.wildDinos);
        this.world.applyDepletedResourceIds(snapshot.depletedResourceIds);
        if (snapshot.collectedFeces) {
          this.world.applyCollectedFecesState(snapshot.collectedFeces);
        }
        this.updateDayNight(0);
      },
      applyTimeAndMultipliers: (dayCount, timeOfDay, multipliers) => {
        this.dayCount = dayCount;
        this.gameHours = timeOfDay;
        useGameStore.getState().updateMultipliers(multipliers);
      },
      applyDinoSync: (dinos) => {
        this.dinos.applyHostDinoSync(dinos);
      },
      applyRemoteBuildingPlace: (b) => {
        this.buildings.applyRemoteBuildingPlace(b);
      },
      applyRemoteBuildingRemove: (id) => {
        this.buildings.applyRemoteBuildingRemove(id);
      },
      applyRemoteDoorToggle: (id, isOpen) => {
        this.buildings.applyRemoteDoorToggle(id, isOpen);
      },
      applyRemoteBuildingState: (b) => {
        this.buildings.applyRemoteBuildingState(b);
      },
      applyRemoteTrapPlace: (t) => {
        this.traps.applyRemoteTrapPlace(t);
      },
      applyRemoteTrapRemove: (id) => {
        this.traps.applyRemoteTrapRemove(id);
      },
      applyRemoteBoatPlace: (b) => {
        this.boats.applyRemoteBoatPlace(b);
      },
      applyRemoteBoatRemove: (id) => {
        if (useGameStore.getState().mountedBoatId === id) {
          this.player.exitCurrentBoat();
        }
        this.boats.applyRemoteBoatRemove(id, this.dinos);
      },
      applyRemoteBoatState: (b) => {
        this.boats.applyRemoteBoatState(b);
      },
      applyRemoteResourceHit: (resId, dmg, depleted) => {
        this.world.applyRemoteResourceHit(resId, dmg, depleted);
      },
      applyRemoteResourcesTrampled: (resourceIds) => {
        this.world.applyRemoteTrampledResources(resourceIds, this.player.position);
      },
      applyRemoteFecesState: (fecesId, collected, respawnSec) => {
        this.world.applyRemoteFecesChange(fecesId, collected, respawnSec);
      },
      applyRemoteRiddenDinoPose: (dinoId, x, y, z, yaw, isFlying) => {
        this.dinos.syncRemoteRiddenDinoPose(dinoId, x, y, z, yaw, isFlying);
      },
      applyRemoteDinoHit: (hit) => {
        this.dinos.applyRemoteDinoHit(hit);
      },
      applyRemoteDinoBola: (dinoId) => {
        this.dinos.applyBolaHit(dinoId);
      },
      applyRemoteDinoBalm: (dinoId, multiplier) => {
        this.dinos.applyRemoteDinoBalm(dinoId, multiplier);
      },
      applyRemoteDinoTameProgress: (dinoId, tamingProgress, passiveFeedCooldown, tamingMultiplier) => {
        this.dinos.applyRemoteDinoTameProgress(
          dinoId,
          tamingProgress,
          passiveFeedCooldown,
          tamingMultiplier
        );
      },
      applyRemoteMountAttack: (dinoId, yaw) => {
        this.dinos.applyRemoteMountAttack(dinoId, yaw);
      },
      applyRemoteDinoTamed: (dino, tamerName) => {
        this.dinos.applyRemoteDinoTamed(dino, tamerName);
      },
      applyRemoteDinoState: (dino) => {
        this.dinos.applyRemoteDinoState(dino);
      },
      applyRemoteDinoUnclaim: (dino, actorName, releaseToWild) => {
        this.dinos.applyRemoteDinoUnclaim(dino, actorName, releaseToWild);
      },
      applyRemoteDinoClaim: (dino, newOwnerId, newOwnerName) => {
        this.dinos.applyRemoteDinoClaim(dino, newOwnerId, newOwnerName);
      },
      applyRemoteRosterTransfer: (clientPeerId, payload) => {
        const summoned = this.dinos.spawnTransferredClientRoster(
          clientPeerId,
          payload.playerName,
          payload.spawnPos,
          payload.tamedDinos
        );
        const s = useGameStore.getState();
        s.setTamedDinoMarkers(this.dinos.getTamedMarkers(s.ridingDinoId));
        s.setTamedDinoSummaries(
          this.dinos.getTamedDinoSummaries(this.player.position, s.ridingDinoId)
        );
        return summoned;
      },
      applyRemoteRosterSync: (_ownerPeerId, _ownerName, dinos) => {
        this.dinos.upsertSyncedTamedDinos(dinos);
        const s = useGameStore.getState();
        s.setTamedDinoMarkers(this.dinos.getTamedMarkers(s.ridingDinoId));
        s.setTamedDinoSummaries(
          this.dinos.getTamedDinoSummaries(this.player.position, s.ridingDinoId)
        );
      },
      applyRemotePlayerShot: (shot) => {
        const origin = new THREE.Vector3(shot.ox, shot.oy, shot.oz);
        const dir = new THREE.Vector3(shot.dx, shot.dy, shot.dz);
        if (shot.kind === 'arrow') {
          this.projectiles.fireArrow(
            origin,
            dir,
            shot.speed,
            0,
            0,
            Boolean(shot.isTranq),
            0,
            0,
            false,
            'bow',
            shot.ignoreDinoId ?? undefined,
            true
          );
          soundManager.playBowShoot();
        } else {
          const isTranqPulse =
            shot.variant === 'plasma_tranq' ||
            shot.fireMode === 'tranq' ||
            (shot.kind === 'plasma' && Boolean(shot.isTranq));
          const variant = isTranqPulse
            ? 'plasma_tranq'
            : shot.variant ?? (shot.kind === 'plasma' ? 'plasma' : 'bullet');
          this.projectiles.fireRifleShot(
            origin,
            dir,
            shot.speed,
            0,
            0,
            0,
            0,
            variant,
            isTranqPulse
              ? 'sovereign_tek_rifle'
              : shot.kind === 'plasma'
              ? 'tek_rifle'
              : 'longneck_rifle',
            0,
            shot.ignoreDinoId ?? undefined,
            true
          );
          soundManager.playGunShoot(
            isTranqPulse ? 'tek_tranq' : shot.kind === 'plasma' ? 'tek' : 'rifle'
          );
        }
      },
      applyRemoteDinoBearTrapped: (dinoId, trapId, duration, x, y, z) => {
        this.traps.applyRemoteBearTrapTriggered(trapId, duration);
        this.dinos.applyRemoteDinoBearTrapped(dinoId, duration, x, y, z);
      },
      onNetworkRoleChanged: (role) => {
        this.dinos.setNetworkClientMode(role === 'client');
        this.dinos.setLocalOwnerIdentity(
          this.multiplayer.getSelfOwnerId(),
          this.multiplayer.getPlayerName()
        );
      },
    });
    this.scene.add(this.multiplayer.group);

    // Gắn sự kiện đồng bộ từ các Manager sang MultiplayerManager
    this.buildings.onBuildingPlaced = (b) => this.multiplayer.emitBuildingPlace(b);
    this.buildings.onBuildingRemoved = (id) => this.multiplayer.emitBuildingRemove(id);
    this.buildings.onDoorToggled = (id, open) => this.multiplayer.emitBuildingDoor(id, open);
    this.buildings.onBuildingStateChanged = (b) => this.multiplayer.emitBuildingState(b);
    this.traps.onTrapPlaced = (t) => this.multiplayer.emitTrapPlace(t);
    this.traps.onTrapRemoved = (id) => this.multiplayer.emitTrapRemove(id);
    this.boats.onBoatPlaced = (b) => this.multiplayer.emitBoatPlace(b);
    this.boats.onBoatRemoved = (id) => this.multiplayer.emitBoatRemove(id);
    this.boats.onBoatStateChanged = (b) => this.multiplayer.emitBoatState(b);
    this.dinos.onDinoLeaveBoat = (dinoId) => this.boats.removeDinoFromAllBoats(dinoId);
    this.world.onResourceHit = (resId, dmg, depleted) =>
      this.multiplayer.emitResourceHit(resId, dmg, depleted);
    this.world.onResourcesTrampled = (resourceIds) =>
      this.multiplayer.emitResourcesTrampled(resourceIds);
    this.world.onFecesChanged = (fecesId, collected, respawnSec) =>
      this.multiplayer.emitFecesState(fecesId, collected, respawnSec);
    this.dinos.onClientDinoHit = (hit) => this.multiplayer.emitDinoHit(hit);
    this.dinos.onClientBolaHit = (dinoId) => this.multiplayer.emitDinoBola(dinoId);
    this.dinos.onDinoBearTrapped = (dinoId, trapId, duration, x, y, z) =>
      this.multiplayer.emitDinoBearTrapped(dinoId, trapId, duration, x, y, z);
    this.dinos.onDinoBalmApplied = (dinoId, mult) => this.multiplayer.emitDinoBalm(dinoId, mult);
    this.dinos.onDinoTameProgress = (dinoId, prog, cd, mult) =>
      this.multiplayer.emitDinoTameProgress(dinoId, prog, cd, mult);
    this.dinos.onMountAttack = (dinoId, yaw) => this.multiplayer.emitMountAttack(dinoId, yaw);
    this.dinos.onDinoTamed = (dino) => this.multiplayer.emitDinoTamed(dino);
    this.dinos.onDinoStateChanged = (dino) => this.multiplayer.emitDinoState(dino);
    this.dinos.onDinoUnclaimed = (dino, releaseToWild) =>
      this.multiplayer.emitDinoUnclaim(dino, releaseToWild);
    this.dinos.onDinoClaimed = (dino, newOwnerId, newOwnerName) =>
      this.multiplayer.emitDinoClaim(dino, newOwnerId, newOwnerName);
    this.player.onLocalShotFired = (shot) => this.multiplayer.emitPlayerShot(shot);
    this.dinos.setLocalOwnerIdentity(
      this.multiplayer.getSelfOwnerId(),
      this.multiplayer.getPlayerName()
    );

    this.applyQuality(this.currentQuality);
    this.updateDayNight(0);
    // Biên dịch sẵn toàn bộ shader dùng chung (nước biển, lửa trại, hào quang Alpha, hiệu ứng hạt, da khủng long)
    // trước khi bước vào vòng lặp điều khiển -> loại bỏ khựng hình khi xoay camera gặp hiệu ứng mới lần đầu
    this.prewarmShaders();

    this.onResizeBound = this.handleResize.bind(this);
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('orientationchange', this.onResizeBound);
    window.visualViewport?.addEventListener('resize', this.onResizeBound);
    this.resizeObserver = new ResizeObserver(this.onResizeBound);
    this.resizeObserver.observe(this.container);

    const startNow = performance.now();
    this.lastRenderTime = startNow;
    this.fpsSampleStart = startNow;
    this.loop(startNow);
  }

  /**
   * Shader Pre-Warming: Khởi tạo sẵn các vật liệu dùng chung (nước biển, lửa trại, hào quang Alpha,
   * hạt tác động/độc, da sinh vật) rồi gọi `renderer.compile(scene, camera)` 1 lần duy nhất lúc vào game.
   */
  private prewarmShaders(): void {
    const warmupGroup = new THREE.Group();
    const tinyGeom = new THREE.PlaneGeometry(0.01, 0.01);
    const tex = getProceduralTextures();

    const warmupMats: THREE.Material[] = [
      ...this.world.getAllSharedMaterials(),
      ...prewarmSharedCreatureMaterials(),
      MaterialCache.getOrCreate('prewarm-campfire-flame', () =>
        new THREE.MeshBasicMaterial({
          color: 0xff922b,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      ),
      MaterialCache.getOrCreate('prewarm-campfire-glow', () =>
        new THREE.MeshStandardMaterial({
          color: 0xff6b2b,
          emissive: 0xff5a1f,
          emissiveIntensity: 1.4,
          roughness: 0.5,
        })
      ),
      MaterialCache.getOrCreate('prewarm-poison-wisp', () =>
        new THREE.MeshBasicMaterial({
          color: 0x4ade80,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      ),
      MaterialCache.getOrCreate('prewarm-soft-particle', () =>
        new THREE.MeshBasicMaterial({
          map: tex.blobShadow,
          color: 0xffffff,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        })
      ),
    ];

    for (let i = 0; i < warmupMats.length; i++) {
      const m = new THREE.Mesh(tinyGeom, warmupMats[i]);
      m.position.set(0, -500, 0);
      m.frustumCulled = false;
      warmupGroup.add(m);
    }

    this.scene.add(warmupGroup);
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      // Bỏ qua nếu thiết bị WebGL chưa sẵn sàng biên dịch trước
    }
    this.scene.remove(warmupGroup);
    tinyGeom.dispose();
  }

  /** Khởi tạo lười (lazy) EffectComposer + UnrealBloomPass độ phân giải 0.5x — chỉ dùng ở mức Đẹp tối đa */
  private ensureComposerInitialized(width: number, height: number, pixelRatio: number): void {
    if (!this.composer) {
      const composerTarget = new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        samples: this.isMobilePlatform ? 0 : 2,
      });
      this.composer = new EffectComposer(this.renderer, composerTarget);
      const renderPass = new RenderPass(this.scene, this.camera);
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(1, Math.floor(width * pixelRatio * 0.5)),
          Math.max(1, Math.floor(height * pixelRatio * 0.5))
        ),
        0.32,
        0.45,
        0.85
      );
      const outputPass = new OutputPass();
      this.composer.addPass(renderPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(outputPass);
    }
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    // Đặt riêng UnrealBloomPass ở 0.5x độ phân giải màn hình để giảm 75% băng thông GPU hậu kỳ
    this.bloomPass?.setSize(
      Math.max(1, Math.floor(width * pixelRatio * 0.5)),
      Math.max(1, Math.floor(height * pixelRatio * 0.5))
    );
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.currentQuality = quality;
    const isHigh = quality === 'high';
    const isMobile = this.isMobilePlatform;

    // 3 mức tối ưu nhiệt độ & FPS:
    // - Mát máy (low): pixelRatio = 1.0, tắt bóng mềm (giữ Contact Shadow), bỏ qua EffectComposer, cỏ 40%
    // - Cân bằng (medium - mặc định): pixelRatio <= 1.25 (Mobile) / 1.5 (PC), bóng 512x512 bán kính 45m giãn nhịp, bỏ qua EffectComposer, cỏ 60%
    // - Đẹp tối đa (high): pixelRatio <= 1.25 (Mobile) / 1.5 (PC), bóng 1024x1024 bán kính 45m giãn nhịp, Bloom 0.5x, cỏ 100%
    const maxPixelRatio = quality === 'low' ? 1.0 : isMobile ? 1.25 : 1.5;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
    this.renderer.setPixelRatio(pixelRatio);

    const shadowsEnabled = quality !== 'low';
    const desiredShadowRes = isHigh ? 1024 : 512;
    if (this.currentShadowRes !== desiredShadowRes) {
      this.currentShadowRes = desiredShadowRes;
      this.sunLight.shadow.mapSize.set(desiredShadowRes, desiredShadowRes);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    this.currentShadowRadius = SHADOW_FRUSTUM_RADIUS;
    this.sunLight.shadow.camera.left = -SHADOW_FRUSTUM_RADIUS;
    this.sunLight.shadow.camera.right = SHADOW_FRUSTUM_RADIUS;
    this.sunLight.shadow.camera.top = SHADOW_FRUSTUM_RADIUS;
    this.sunLight.shadow.camera.bottom = -SHADOW_FRUSTUM_RADIUS;
    this.sunLight.shadow.camera.updateProjectionMatrix();

    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sunLight.castShadow = shadowsEnabled;
    this.shadowNeedsForceUpdate = shadowsEnabled;
    if (shadowsEnabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    // Bypass EffectComposer ở Mát máy & Cân bằng; chỉ bật Bloom 0.5x ở Đẹp tối đa
    this.usePostProcessing = isHigh;
    if (isHigh) {
      const w = Math.max(this.container.clientWidth, 1);
      const h = Math.max(this.container.clientHeight, 1);
      this.ensureComposerInitialized(w, h, pixelRatio);
    }

    this.world.applyQuality(quality);
    this.traps.applyQuality(quality);
    this.buildings.applyQuality(quality);
    this.boats.applyQuality(quality);
    this.dinos.applyQuality(quality);
    this.particles.applyQuality(quality);
  }

  public interactNearestBuilding(): void {
    const store = useGameStore.getState();
    const target = store.interactableBuilding;
    if (!target) return;
    if (target.isDoor) {
      this.buildings.toggleDoor(target.id);
      return;
    }
    if (target.hasStationUI) {
      const b = this.buildings.getBuildingById(target.id);
      if (!b) return;
      soundManager.playUiOpen();
      this.input.exitPointerLock();
      this.input.reset();
      store.openStationModal(b.id, this.buildings.toStationSnapshot(b));
    }
  }

  public dismantleNearestBuilding(): void {
    const target = useGameStore.getState().interactableBuilding;
    if (!target) return;
    this.buildings.dismantleBuilding(target.id);
    useGameStore.getState().setInteractableBuilding(null);
    useGameStore.getState().setDismantleProgress(0);
  }

  public rotateGhostBuilding(): void {
    const equipped = useGameStore.getState().getEquippedItem();
    if (equipped && isBoatItem(equipped.itemId)) {
      this.boats.rotateGhost();
    } else {
      this.buildings.rotateGhost90();
    }
  }

  // === HỆ THỐNG THUYỀN VƯỢT ĐẠI DƯƠNG ===

  public driveBoat(boatId: string): boolean {
    const store = useGameStore.getState();
    const boat = this.boats.getBoatById(boatId);
    if (!boat || boat.hp <= 0) return false;
    if (store.ridingDinoId) {
      this.player.dismountCurrentDino();
    }
    this.boats.boardNearbyTamedDinos(boat, this.dinos);
    this.input.reset();
    const snap = this.boats.toBoatSnapshot(boat, this.dinos);
    store.closeBoatModal();
    store.setMountedBoat(boat.id, snap);
    store.pushNotice(
      `⛵ Đang lái ${snap.name} (Tốc độ ${snap.maxSpeed}/s • Boong ${snap.passengerCount}/${snap.maxDinos} thú) • Bấm [E] để rời lái`,
      'levelup'
    );
    return true;
  }

  public exitBoat(): void {
    this.player.exitCurrentBoat();
  }

  public openNearestBoatModal(): void {
    const store = useGameStore.getState();
    let boatId = store.interactableBoat?.id ?? null;
    if (!boatId) {
      const found = this.boats.findNearestBoat(this.player.position, 5.5);
      boatId = found?.id ?? null;
    }
    if (!boatId) return;
    const boat = this.boats.getBoatById(boatId);
    if (!boat) return;
    soundManager.playUiOpen();
    this.input.exitPointerLock();
    this.input.reset();
    store.openBoatModal(boat.id, this.boats.toBoatSnapshot(boat, this.dinos));
  }

  public recoverBoat(boatId: string): boolean {
    const ok = this.boats.recoverBoat(boatId, this.dinos);
    if (ok) {
      const store = useGameStore.getState();
      store.setBoatMarkers(this.boats.getBoatMarkers(store.mountedBoatId));
    }
    return ok;
  }

  public toggleBoatHeadlight(boatId: string): boolean {
    return this.boats.toggleHeadlight(boatId);
  }

  // === CỘT SÁNG TIẾP TẾ (SUPPLY DROPS) & THÁP OBELISK / BOSS CUỐI GAME ===

  public openNearestSupplyDropModal(): void {
    const store = useGameStore.getState();
    const target =
      store.interactableSupplyDrop ??
      this.supplyDrops.findNearestDrop(this.player.position, 5.8);
    if (!target) return;
    const check = this.supplyDrops.canOpenDrop(target.id);
    if (!check.ok) {
      store.pushNotice(check.reason ?? 'Chưa đủ cấp độ mở Hòm tiếp tế!', 'warning');
      return;
    }
    const snap = this.supplyDrops.getDropSnapshot(target.id);
    if (!snap) return;
    soundManager.playSupplyDropOpen();
    this.input.exitPointerLock();
    this.input.reset();
    store.openSupplyDropModal(snap.id, snap);
  }

  public takeSupplyDropItem(dropId: string, itemUid: string): boolean {
    const ok = this.supplyDrops.takeItem(dropId, itemUid);
    const snap = this.supplyDrops.getDropSnapshot(dropId);
    useGameStore.getState().setActiveSupplyDropSnapshot(snap);
    return ok;
  }

  public takeAllSupplyDropItems(dropId: string): boolean {
    const ok = this.supplyDrops.takeAll(dropId);
    const snap = this.supplyDrops.getDropSnapshot(dropId);
    useGameStore.getState().setActiveSupplyDropSnapshot(snap);
    return ok;
  }

  public openNearestObeliskModal(): void {
    const store = useGameStore.getState();
    const target =
      store.interactableObelisk ??
      this.bosses.findNearestObelisk(this.player.position, this.dinos);
    if (!target) return;
    const snap = this.bosses.getObeliskModalSnapshot(target.id, this.dinos);
    if (!snap) return;
    this.input.exitPointerLock();
    this.input.reset();
    store.openObeliskModal(snap.obeliskId, snap);
  }

  public summonBossAtObelisk(
    obeliskId: string,
    bossId: BossId
  ): { ok: true } | { ok: false; error: string } {
    const res = this.bosses.summonBoss(obeliskId, bossId, this.dinos, this.player.position);
    if (res.ok) {
      useGameStore.getState().closeObeliskModal();
    }
    return res;
  }

  public retreatBossFight(): void {
    this.bosses.retreatBossFight();
  }

  public openNearestDungeonModal(): void {
    const store = useGameStore.getState();
    const target =
      store.interactableDungeon ??
      this.dungeons.findInteractableDungeon(this.player.position);
    if (!target) return;
    const snap = this.dungeons.getDungeonModalSnapshot(
      target.id,
      this.dinos,
      this.player.position
    );
    if (!snap) return;
    this.input.exitPointerLock();
    this.input.reset();
    store.openDungeonModal(snap.dungeonId, snap);
  }

  public enterDungeon(dungeonId: string): { ok: true } | { ok: false; error: string } {
    return this.dungeons.enterDungeon(
      dungeonId,
      this.dinos,
      this.player.position,
      this.player.getYaw()
    );
  }

  public retreatDungeon(): void {
    this.dungeons.retreatDungeon(
      this.dinos,
      'Đã rút lui khỏi Hầm Ngục Cổ Đại và quay về cổng an toàn!'
    );
  }

  private applyDamageToLocalPlayer(damage: number, attackerName: string): void {
    const cur = useGameStore.getState();
    soundManager.playHitImpact(damage >= 45);
    if (cur.ridingDinoId) {
      const mount = this.dinos.getDinoById(cur.ridingDinoId);
      if (mount && mount.hp > 0) {
        this.dinos.markDinoCombat(mount.id);
        const { finalDamage, blocked } = this.dinos.applySaddleArmorMitigation(mount, damage);
        mount.hp = Math.max(0, mount.hp - finalDamage);
        cur.pushNotice(
          blocked > 0
            ? `${attackerName} tấn công ${mount.displayName} (-${finalDamage} Máu • Yên giáp chặn ${blocked})!`
            : `${attackerName} tấn công ${mount.displayName} (-${finalDamage} Máu)!`,
          'warning'
        );
        if (mount.hp <= 0) {
          this.player.dismountCurrentDino();
          mount.aiState = 'dead';
          mount.corpseTimer = 20;
        }
        return;
      }
    }
    const armorSummary = cur.getArmorSummary();
    const finalDamage =
      armorSummary.totalArmor > 0
        ? Math.max(1, Math.round(damage * (100 / (100 + armorSummary.totalArmor * 1.5))))
        : damage;
    const blocked = Math.max(0, damage - finalDamage);
    cur.updateStats((prev) => ({ ...prev, hp: prev.hp - finalDamage }));
    cur.pushNotice(
      blocked > 0
        ? `${attackerName} tấn công bạn (-${finalDamage} Máu • Giáp chặn ${blocked})!`
        : `${attackerName} tấn công bạn (-${finalDamage} Máu)!`,
      'warning'
    );
  }

  // === HỆ THỐNG MULTIPLAYER CO-OP ===

  /** Khởi tạo thế giới mới trong bộ nhớ cho phiên Co-op Chơi lại từ đầu (KHÔNG xóa file lưu Solo!) */
  private startFreshInMemoryCoopWorld(): void {
    const store = useGameStore.getState();
    if (store.ridingDinoId) this.player.dismountCurrentDino();
    if (store.mountedBoatId) this.player.exitCurrentBoat();
    store.resetPlayerForFreshCoop();
    const freshSeed = generateRandomWorldSeed();
    const spawn = this.world.getSafeSpawnPoint();
    const appliedSeed = this.world.setWorldSeed(freshSeed, spawn);
    store.setWorldSeed(appliedSeed);
    this.bosses.rebuildObelisksForSeed(appliedSeed);
    this.dungeons.rebuildForWorldSeed(appliedSeed);
    this.supplyDrops.reset();
    this.dayCount = 1;
    this.gameHours = 8.5;
    this.buildings.clearAllBuildings();
    this.traps.clearAllTraps();
    this.boats.clearAllBoats(this.dinos);
    this.dinos.resetForNewGame();
    this.player.resetToSpawn(true);
    this.autoSaveAcc = 0;
    this.autoSavePending = false;
    this.updateDayNight(0);
  }

  public async hostCoopRoom(
    playerName: string,
    mode: CoopStartMode = 'bring_roster'
  ): Promise<string> {
    const store = useGameStore.getState();
    if (mode === 'fresh_start') {
      store.setFreshCoopSession(true);
      this.startFreshInMemoryCoopWorld();
    } else {
      store.setFreshCoopSession(false);
      // Nếu đang ở Menu chính và đã có bản lưu Solo -> nạp sẵn để Host mang toàn bộ đàn thú & căn cứ vào phòng
      if (store.screen === 'menu') {
        const saved = loadFromLocalStorage();
        if (saved) {
          this.applySaveData(saved);
        }
      }
    }
    const code = await this.multiplayer.createRoom(playerName);
    if (mode === 'fresh_start') {
      useGameStore
        .getState()
        .pushNotice(
          '🌱 Đã mở phòng Co-op mới từ Lv 1 (File lưu chơi đơn gốc của bạn được bảo vệ)!',
          'levelup'
        );
    }
    return code;
  }

  public async joinCoopRoom(
    roomCode: string,
    playerName: string,
    mode: CoopStartMode = 'bring_roster'
  ): Promise<void> {
    const store = useGameStore.getState();
    let rosterToTransfer: ReturnType<DinoManager['serializeOwnedTamedDinos']> = [];

    if (mode === 'fresh_start') {
      if (store.ridingDinoId) this.player.dismountCurrentDino();
      if (store.mountedBoatId) this.player.exitCurrentBoat();
      store.resetPlayerForFreshCoop();
      this.dinos.clearAllTamedForFreshSession();
    } else {
      store.setFreshCoopSession(false);
      if (store.screen === 'menu') {
        // Nạp nhân vật & đàn thú từ file lưu Solo của Client trước khi vào thế giới Host
        const saved = loadFromLocalStorage();
        if (saved) {
          store.hydrateFromSave(saved);
          rosterToTransfer = saved.tamedDinos
            .filter((d) => !d.isUnclaimed)
            .slice(0, 50);
        }
      } else {
        if (store.ridingDinoId) this.player.dismountCurrentDino();
        if (store.mountedBoatId) this.player.exitCurrentBoat();
        rosterToTransfer = this.dinos.serializeOwnedTamedDinos();
      }
    }

    await this.multiplayer.joinRoom(roomCode, playerName);

    // Đặt Client ở điểm bờ biển an toàn trên bản đồ Host (đảm bảo không rơi xuống biển sâu)
    const safeSpawn = this.world.getSafeSpawnPoint();
    this.player.setTransform(
      { x: safeSpawn.x, y: safeSpawn.y, z: safeSpawn.z },
      0,
      -0.08
    );

    if (mode === 'bring_roster' && rosterToTransfer.length > 0) {
      const updatedStore = useGameStore.getState();
      this.multiplayer.emitPlayerRosterTransfer({
        playerName,
        level: updatedStore.level,
        spawnPos: {
          x: this.player.position.x,
          y: this.player.position.y,
          z: this.player.position.z,
        },
        tamedDinos: rosterToTransfer,
      });
      updatedStore.pushNotice(
        `🦖 Đang triệu hồi ${rosterToTransfer.length} khủng long của bạn quanh vị trí xuất hiện (chế độ Đứng yên)!`,
        'levelup'
      );
    } else if (mode === 'fresh_start') {
      useGameStore
        .getState()
        .pushNotice(
          '🌱 Đã vào phòng Co-op với nhân vật mới Lv 1 (File lưu chơi đơn gốc được bảo vệ)!',
          'levelup'
        );
    }
  }

  /**
   * Lưu tiến trình Co-op (nhân vật + đàn thú thuộc quyền sở hữu của riêng người chơi) về file lưu cục bộ.
   * - Nếu là Client: gộp nhân vật & đàn thú cập nhật vào thế giới chơi đơn gốc (giữ nguyên căn cứ/thuyền Solo nếu có).
   * - Nếu là Host: lưu toàn bộ thế giới hiện tại về máy.
   */
  public saveCoopProgressToLocal(explicitUserClick = true): boolean {
    const store = useGameStore.getState();
    const isClient = this.multiplayer.isClient();
    const selfPeerId = this.multiplayer.getSelfOwnerId();
    const ownedDinos = this.dinos.serializeOwnedTamedDinos(isClient ? selfPeerId : undefined);
    const liveData = this.buildSaveData();

    let toSave: ArkSaveData = liveData;
    if (isClient) {
      const existingSolo = loadFromLocalStorage();
      if (existingSolo) {
        toSave = {
          ...existingSolo,
          savedAt: liveData.savedAt,
          settings: liveData.settings,
          player: {
            ...liveData.player,
            // Giữ lại tọa độ an toàn trên bản đồ Solo của chính người chơi
            position: existingSolo.player.position,
            respawnPoint: existingSolo.player.respawnPoint,
          },
          tamedDinos: ownedDinos,
        };
      } else {
        toSave = {
          ...liveData,
          tamedDinos: ownedDinos,
        };
      }
    } else {
      toSave = {
        ...liveData,
        tamedDinos: this.dinos.serializeTamedDinos(),
      };
    }

    const ok = saveToLocalStorage(toSave);
    if (ok) {
      store.setLastSavedAt(toSave.savedAt);
      if (explicitUserClick) {
        store.setFreshCoopSession(false);
        store.pushNotice(
          `💾 Đã lưu tiến trình Co-op về máy (Cấp ${toSave.player.level} • ${ownedDinos.length} thú thuần)!`,
          'levelup'
        );
      } else {
        store.pushNotice(
          `💾 Đã lưu nhân vật & ${ownedDinos.length} thú thuần cập nhật từ Co-op về máy!`,
          'levelup'
        );
      }
    }
    return ok;
  }

  public leaveCoopRoom(): void {
    const store = useGameStore.getState();
    const wasClient = this.multiplayer.isClient();
    const wasFresh = store.isFreshCoopSession;

    // Người chơi chọn "Mang theo đàn thú" tự động lưu lại nhân vật & đàn thú cập nhật khi rời phòng!
    if (!wasFresh && wasClient) {
      this.saveCoopProgressToLocal(false);
    }

    this.multiplayer.disconnect(false);
    store.setFreshCoopSession(false);

    if (wasFresh) {
      store.pushNotice(
        'Đã rời phòng Co-op (File lưu chơi đơn gốc của bạn được giữ nguyên).',
        'default'
      );
    }
  }

  public sendChatMessage(text: string): void {
    this.multiplayer.sendChat(text);
  }

  public savePersonalInventoryAndReturn(): void {
    const store = useGameStore.getState();
    if (!store.isFreshCoopSession) {
      this.saveCoopProgressToLocal(false);
    }
    store.setMultiplayerState({ mpHostDisconnected: false });
    store.setFreshCoopSession(false);
    this.input.exitPointerLock();
    this.input.reset();
    store.returnToMenu();
  }

  // === HỆ THỐNG LƯU / TẢI GAME (localStorage + JSON) ===

  public buildSaveData(): ArkSaveData {
    const store = useGameStore.getState();
    return {
      version: 1,
      savedAt: Date.now(),
      worldSeed: getWorldSeed(),
      dayCount: this.dayCount,
      timeOfDay: this.gameHours,
      settings: {
        quality: store.settings.quality,
        controlMode: store.settings.controlMode,
        cameraSensitivity: store.settings.cameraSensitivity,
        fpsLimit: store.settings.fpsLimit,
        showFps: store.settings.showFps,
        soundVolume: store.settings.soundVolume,
        soundMuted: store.settings.soundMuted,
        multipliers: { ...store.settings.multipliers },
      },
      player: {
        position: {
          x: this.player.position.x,
          y: this.player.position.y,
          z: this.player.position.z,
        },
        yaw: this.player.getYaw(),
        pitch: this.player.getPitch(),
        cameraMode: store.cameraMode,
        stats: { ...store.stats },
        level: store.level,
        xp: store.xp,
        statPoints: store.statPoints,
        engramPoints: store.engramPoints,
        unlockedEngrams: [...store.unlockedEngrams],
        items: store.items.map((it) => ({ ...it })),
        equippedArmor: {
          chest: store.equippedArmor.chest ? { ...store.equippedArmor.chest } : null,
          legs: store.equippedArmor.legs ? { ...store.equippedArmor.legs } : null,
        },
        hotbar: [...store.hotbar],
        activeHotbarIndex: store.activeHotbarIndex,
        preferredArrow: store.preferredArrow,
        preferredRifleAmmo: store.preferredRifleAmmo,
        respawnPoint: store.respawnPoint ? { ...store.respawnPoint } : null,
        discoveredSpecies: [...store.discoveredSpecies],
        tamedSpecies: [...store.tamedSpecies],
        shoulderPetId: store.shoulderPetId,
        shoulderPetName: store.shoulderPetName,
        shoulderPetSpecies: store.shoulderPetSpecies,
      },
      tamedDinos: this.dinos.serializeTamedDinos(),
      wildTamingDinos: this.dinos.serializeWildTamingDinos(),
      buildings: this.buildings.serializeBuildings(),
      traps: this.traps.serializeTraps(),
      boats: this.boats.serializeBoats(),
    };
  }

  public saveGameNow(isAuto = false): boolean {
    if (this.cancelPendingIdleSave) {
      this.cancelPendingIdleSave();
      this.cancelPendingIdleSave = null;
    }
    this.autoSavePending = false;
    this.autoSaveAcc = 0;
    this.lastSavePerfMs = performance.now();
    const data = this.buildSaveData();
    const ok = saveToLocalStorage(data);
    if (ok) {
      const store = useGameStore.getState();
      store.setLastSavedAt(data.savedAt);
      store.pushNotice(isAuto ? 'Đã lưu tiến trình (Tự động)' : 'Đã lưu tiến trình!');
    }
    return ok;
  }

  /**
   * Trì hoãn lưu tự động sang lúc trình duyệt rảnh (`requestIdleCallback` / `setTimeout`)
   * để tuyệt đối không làm khựng khung hình khi đang chạy, cưỡi thú, lái thuyền hay giao tranh.
   */
  private triggerSmartIdleAutoSave(): void {
    if (this.cancelPendingIdleSave || this.disposed) return;
    this.autoSavePending = false;
    this.autoSaveAcc = 0;
    this.lastSavePerfMs = performance.now();
    this.cancelPendingIdleSave = scheduleIdleSave(
      () => this.buildSaveData(),
      (ok, savedAt) => {
        this.cancelPendingIdleSave = null;
        if (ok && !this.disposed) {
          const store = useGameStore.getState();
          store.setLastSavedAt(savedAt);
          store.pushNotice('Đã lưu tiến trình (Tự động)');
        }
      }
    );
  }

  public applySaveData(data: ArkSaveData): void {
    const store = useGameStore.getState();
    if (store.ridingDinoId) {
      this.player.dismountCurrentDino();
    }
    if (store.mountedBoatId) {
      this.player.exitCurrentBoat();
    }
    store.hydrateFromSave(data);
    const appliedSeed = this.world.setWorldSeed(
      data.worldSeed ?? DEFAULT_WORLD_SEED,
      data.player.position
    );
    store.setWorldSeed(appliedSeed);
    this.bosses.rebuildObelisksForSeed(appliedSeed);
    this.dungeons.rebuildForWorldSeed(appliedSeed);
    this.supplyDrops.reset();
    this.dayCount = data.dayCount;
    this.gameHours = data.timeOfDay;
    this.applyQuality(data.settings.quality);
    this.buildings.restoreBuildings(data.buildings);
    this.traps.restoreTraps(data.traps);
    this.boats.restoreBoats(data.boats, this.dinos);
    this.dinos.restoreTamedDinos(data.tamedDinos);
    this.dinos.restoreWildTamingDinos(data.wildTamingDinos);
    this.player.setTransform(data.player.position, data.player.yaw, data.player.pitch);
    if (this.cancelPendingIdleSave) {
      this.cancelPendingIdleSave();
      this.cancelPendingIdleSave = null;
    }
    this.autoSaveAcc = 0;
    this.autoSavePending = false;
    this.playerIdleSec = 0;
    this.lastSavePerfMs = performance.now();
    this.updateDayNight(0);
  }

  public loadSavedGame(): boolean {
    const saved = loadFromLocalStorage();
    if (!saved) return false;
    this.applySaveData(saved);
    useGameStore
      .getState()
      .pushNotice(`Đã tải tiến trình (Ngày ${saved.dayCount} • Cấp ${saved.player.level})!`, 'levelup');
    return true;
  }

  public startNewGameSession(): void {
    clearLocalStorageSave();
    const store = useGameStore.getState();
    store.resetForNewGame();
    const freshSeed = generateRandomWorldSeed();
    const spawn = this.world.getSafeSpawnPoint();
    const appliedSeed = this.world.setWorldSeed(freshSeed, spawn);
    store.setWorldSeed(appliedSeed);
    this.bosses.rebuildObelisksForSeed(appliedSeed);
    this.dungeons.rebuildForWorldSeed(appliedSeed);
    this.supplyDrops.reset();
    this.dayCount = 1;
    this.gameHours = 8.5;
    this.buildings.clearAllBuildings();
    this.traps.clearAllTraps();
    this.boats.clearAllBoats(this.dinos);
    this.dinos.resetForNewGame();
    this.player.resetToSpawn(true);
    if (this.cancelPendingIdleSave) {
      this.cancelPendingIdleSave();
      this.cancelPendingIdleSave = null;
    }
    this.autoSaveAcc = 0;
    this.autoSavePending = false;
    this.playerIdleSec = 0;
    this.lastSavePerfMs = performance.now();
    this.updateDayNight(0);
  }

  public exportSaveJson(): void {
    const data = this.buildSaveData();
    saveToLocalStorage(data);
    useGameStore.getState().setLastSavedAt(data.savedAt);
    exportSaveToJsonFile(data);
    useGameStore
      .getState()
      .pushNotice(`Đã xuất tệp ark-pocket-save-ngay-${data.dayCount}.json!`);
  }

  public importSaveJson(text: string): { ok: true } | { ok: false; error: string } {
    const parsed = parseSaveJsonString(text);
    if (!parsed.ok) return parsed;
    this.applySaveData(parsed.data);
    saveToLocalStorage(parsed.data);
    useGameStore
      .getState()
      .pushNotice(
        `Khôi phục file Save thành công (Ngày ${parsed.data.dayCount} • Cấp ${parsed.data.player.level})!`,
        'levelup'
      );
    return { ok: true };
  }

  public dismantleNearestTrap(): void {
    const trap = useGameStore.getState().interactableTrap;
    if (!trap) return;
    this.traps.dismantleTrap(trap.id);
    useGameStore.getState().setInteractableTrap(null);
    useGameStore.getState().setDismantleProgress(0);
  }

  public collectNearestPoop(): void {
    const poop = useGameStore.getState().interactablePoop;
    if (!poop) return;
    this.player.collectFecesById(poop.id);
    useGameStore.getState().setInteractablePoop(null);
  }

  public cookAtNearestCampfire(): void {
    const trap = useGameStore.getState().interactableTrap;
    if (!trap || !trap.canCook) return;
    this.traps.cookAtCampfire(trap.id);
  }

  public captureInteractableDinoInCryopod(): void {
    const target = useGameStore.getState().interactableDino;
    if (!target || !target.tamed) return;
    this.dinos.captureDinoInCryopod(target.id);
  }

  public mountDino(dinoId: string): boolean {
    const dino = this.dinos.startRiding(dinoId);
    if (!dino) return false;
    this.input.reset();
    const snap = this.dinos.toSnapshot(dino, this.player.position);
    const store = useGameStore.getState();
    store.closeDinoModal();
    store.setRidingDino(dino.id, snap);
    store.pushNotice(`Đang cưỡi ${dino.displayName} (Cấp ${dino.level}) • Bấm [E] để xuống`);
    return true;
  }

  public dismountDino(): void {
    this.player.dismountCurrentDino();
  }

  public openInteractableDinoModal(): void {
    const store = useGameStore.getState();
    let target = store.interactableDino;
    if (!target) {
      this.camera.getWorldDirection(this._tempVec1);
      const found = this.dinos.findInteractableDino(
        this.player.position,
        this.camera.position,
        this._tempVec1
      );
      if (found) {
        target = this.dinos.toSnapshot(found, this.player.position);
        store.setInteractableDino(target);
      }
    }
    if (!target) return;
    this.input.exitPointerLock();
    this.input.reset();
    store.openDinoModal(target.id, target);
  }

  public applySoothingBalmToInteractable(): boolean {
    const store = useGameStore.getState();
    let targetId = store.interactableDino?.id ?? null;
    if (!targetId) {
      this.camera.getWorldDirection(this._tempVec1);
      const found = this.dinos.findInteractableDino(
        this.player.position,
        this.camera.position,
        this._tempVec1
      );
      targetId = found?.id ?? null;
    }
    if (!targetId) return false;
    const ok = this.dinos.applySoothingBalm(targetId);
    if (ok) {
      const updated = this.dinos.getDinoById(targetId);
      if (updated) {
        const snap = this.dinos.toSnapshot(updated, this.player.position);
        store.setInteractableDino(snap);
        if (store.activeDinoModalId === targetId) {
          store.setActiveDinoSnapshot(snap);
        }
      }
    }
    return ok;
  }

  public feedPassiveInteractable(): boolean {
    const store = useGameStore.getState();
    let targetId = store.interactableDino?.id ?? null;
    if (!targetId) {
      this.camera.getWorldDirection(this._tempVec1);
      const found = this.dinos.findInteractableDino(
        this.player.position,
        this.camera.position,
        this._tempVec1
      );
      targetId = found?.id ?? null;
    }
    if (!targetId) return false;
    const ok = this.dinos.feedPassiveDino(targetId);
    if (ok) {
      const updated = this.dinos.getDinoById(targetId);
      if (updated) {
        const snap = this.dinos.toSnapshot(updated, this.player.position);
        store.setInteractableDino(snap);
      }
    }
    return ok;
  }

  public unclaimDino(dinoId: string): boolean {
    const ok = this.dinos.unclaimDino(dinoId, this.player.position, () => {
      this.player.dismountCurrentDino();
    });
    if (ok) {
      const store = useGameStore.getState();
      store.setTamedDinoMarkers(this.dinos.getTamedMarkers(store.ridingDinoId));
      store.setTamedDinoSummaries(
        this.dinos.getTamedDinoSummaries(this.player.position, store.ridingDinoId)
      );
    }
    return ok;
  }

  public claimUnclaimedDino(dinoId: string): boolean {
    const ownerId = this.multiplayer.getSelfOwnerId();
    const ownerName = this.multiplayer.getPlayerName();
    this.dinos.setLocalOwnerIdentity(ownerId, ownerName);
    const ok = this.dinos.claimUnclaimedDino(dinoId, ownerId, ownerName);
    if (ok) {
      const store = useGameStore.getState();
      const updated = this.dinos.getDinoById(dinoId);
      if (updated) {
        store.setActiveDinoSnapshot(this.dinos.toSnapshot(updated, this.player.position));
      }
      store.setTamedDinoMarkers(this.dinos.getTamedMarkers(store.ridingDinoId));
      store.setTamedDinoSummaries(
        this.dinos.getTamedDinoSummaries(this.player.position, store.ridingDinoId)
      );
    }
    return ok;
  }

  public releaseUnclaimedToWild(dinoId: string): boolean {
    return this.dinos.releaseUnclaimedToWild(dinoId);
  }

  public setAllTamedBehavior(mode: 'tamed_attack' | 'tamed_stay' | 'tamed_follow'): void {
    this.dinos.setAllTamedBehavior(mode);
    const store = useGameStore.getState();
    store.setTamedDinoSummaries(
      this.dinos.getTamedDinoSummaries(this.player.position, store.ridingDinoId)
    );
  }

  public pingTamedDino(dinoId: string): boolean {
    const ok = this.dinos.pingTamedDino(dinoId);
    const store = useGameStore.getState();
    store.setTamedDinoMarkers(this.dinos.getTamedMarkers(store.ridingDinoId));
    store.setTamedDinoSummaries(
      this.dinos.getTamedDinoSummaries(this.player.position, store.ridingDinoId)
    );
    return ok;
  }

  public recallTamedDino(dinoId: string): boolean {
    const ok = this.dinos.recallTamedDino(dinoId, this.player.position, this.player.getYaw());
    const store = useGameStore.getState();
    store.setTamedDinoMarkers(this.dinos.getTamedMarkers(store.ridingDinoId));
    store.setTamedDinoSummaries(
      this.dinos.getTamedDinoSummaries(this.player.position, store.ridingDinoId)
    );
    return ok;
  }

  public openDinoModalById(dinoId: string): boolean {
    const dino = this.dinos.getDinoById(dinoId);
    const store = useGameStore.getState();
    if (!dino || !dino.tamed || dino.aiState === 'dead') return false;
    const dist = dino.position.distanceTo(this.player.position);
    if (dist > this.dinos.getInteractRange(dino) + 1.5) {
      store.pushNotice(
        'Hãy lại gần hoặc bấm ⚡ Gọi về để mở túi đồ / cưỡi thú này!',
        'warning'
      );
      return false;
    }
    this.input.exitPointerLock();
    this.input.reset();
    store.setTamedDinosOpen(false);
    store.openDinoModal(dino.id, this.dinos.toSnapshot(dino, this.player.position));
    return true;
  }

  public releaseShoulderPet(): void {
    const petId = useGameStore.getState().shoulderPetId;
    if (!petId) return;
    this.dinos.releaseShoulderPet(petId, this.player.position);
  }

  public toggleCarry(): void {
    const mountId = useGameStore.getState().ridingDinoId;
    if (!mountId) return;
    this.dinos.toggleCarryDino(mountId);
  }

  public triggerMountSkill(): void {
    this.input.triggerSkill();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      const pr = this.renderer.getPixelRatio();
      this.composer.setPixelRatio(pr);
      this.composer.setSize(width, height);
      this.bloomPass?.setSize(
        Math.max(1, Math.floor(width * pr * 0.5)),
        Math.max(1, Math.floor(height * pr * 0.5))
      );
    }
  }

  private updateDayNight(dt: number): void {
    const hoursPerSecond = 24 / REAL_SECONDS_PER_GAME_DAY;
    this.gameHours += dt * hoursPerSecond;
    if (this.gameHours >= 24) {
      this.gameHours -= 24;
      this.dayCount += 1;
    }

    const focusPos =
      useGameStore.getState().screen === 'playing'
        ? this.player.position
        : this.camera.position;

    const skyRes = this.sky.update(
      dt,
      this.elapsed,
      this.gameHours,
      this.camera.position,
      focusPos,
      this.currentQuality,
      this.isMobilePlatform
    );
    this.currentNightFactor = skyRes.nightFactor;
    this.currentBiomeId = skyRes.biomeId;

    // Đồng bộ bầu khí quyển cho mặt nước đại dương (phản xạ chân trời + lấp lánh mặt trời)
    this.world.syncAtmosphere(
      skyRes.horizonColor,
      skyRes.sunDir,
      skyRes.sunColor,
      skyRes.nightFactor
    );

    // Cập nhật vị trí bóng Mặt trời & kích hoạt vẽ shadowMap giãn nhịp (mỗi 4 khung hình hoặc khi di chuyển > 2m)
    const shadowsEnabled = this.renderer.shadowMap.enabled && this.sunLight.castShadow;
    this.shadowFrameCounter += 1;
    const movedSinceShadowSq = focusPos.distanceToSquared(this.lastShadowFocusPos);
    const shouldRefreshShadow =
      shadowsEnabled &&
      (this.shadowNeedsForceUpdate ||
        this.shadowFrameCounter >= SHADOW_UPDATE_INTERVAL_FRAMES ||
        movedSinceShadowSq > 4.0);

    if (shouldRefreshShadow) {
      this.shadowFrameCounter = 0;
      this.shadowNeedsForceUpdate = false;
      this.lastShadowFocusPos.copy(focusPos);

      this.shadowDir
        .set(skyRes.sunDir.x * 86, Math.max(26, skyRes.sunDir.y * 108), -28)
        .normalize();
      this.shadowRight.crossVectors(this.shadowWorldUp, this.shadowDir).normalize();
      this.shadowUp.crossVectors(this.shadowDir, this.shadowRight).normalize();

      const texelWorldSize = (this.currentShadowRadius * 2) / this.currentShadowRes;
      const snapStep = texelWorldSize * 4;
      const projRight = Math.round(focusPos.dot(this.shadowRight) / snapStep) * snapStep;
      const projUp = Math.round(focusPos.dot(this.shadowUp) / snapStep) * snapStep;
      const projFwd = Math.round(focusPos.dot(this.shadowDir) / snapStep) * snapStep;

      this.shadowAnchor
        .set(0, 0, 0)
        .addScaledVector(this.shadowRight, projRight)
        .addScaledVector(this.shadowUp, projUp)
        .addScaledVector(this.shadowDir, projFwd);

      this.sunLight.target.position.copy(this.shadowAnchor);
      this.sunLight.position
        .copy(this.shadowAnchor)
        .addScaledVector(this.shadowDir, 118);
      this.sunLight.target.updateMatrixWorld();
      this.renderer.shadowMap.needsUpdate = true;
    } else if (!shadowsEnabled) {
      // Vẫn giữ đúng hướng ánh sáng chính (không đổ bóng động) ở mức Mát máy
      this.sunLight.target.position.copy(focusPos);
      this.sunLight.position.set(
        focusPos.x + skyRes.sunDir.x * 95,
        focusPos.y + Math.max(28, skyRes.sunDir.y * 105),
        focusPos.z - 28
      );
      this.sunLight.target.updateMatrixWorld();
    }

    this.moonLight.position.set(
      this.player.position.x - skyRes.sunDir.x * 74,
      Math.max(48, -skyRes.sunDir.y * 88),
      this.player.position.z + 28
    );

    // Rim/Fill Light dịu hướng theo camera -> sinh vật da tối (Trike, Spino, Rex) luôn nổi rõ mắt, sừng & vân da khi ngược sáng
    this.camera.getWorldDirection(this.camForward);
    this.camRight.crossVectors(this.camForward, this.shadowWorldUp).normalize();
    this.rimFillLight.target.position.copy(focusPos);
    this.rimFillLight.position
      .copy(this.camera.position)
      .addScaledVector(this.camRight, 14)
      .addScaledVector(this.shadowWorldUp, 11)
      .addScaledVector(this.camForward, -16);
    this.rimFillLight.target.updateMatrixWorld();

    this.sunLight.color
      .copy(this.sunDayColor)
      .lerp(this.sunSunsetColor, skyRes.twilightFactor);
    this.sunLight.intensity = THREE.MathUtils.lerp(0, 2.02, skyRes.dayFactor);

    this.moonLight.intensity = THREE.MathUtils.lerp(0.08, 1.02, skyRes.nightFactor);

    this.hemiLight.color.copy(this.hemiSkyNight).lerp(this.hemiSkyDay, skyRes.dayFactor);
    this.hemiLight.groundColor
      .copy(this.hemiGroundNight)
      .lerp(this.hemiGroundDay, skyRes.dayFactor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.88, 1.12, skyRes.dayFactor);

    this.rimFillLight.color
      .copy(this.rimNightColor)
      .lerp(this.rimDayColor, skyRes.dayFactor);
    this.rimFillLight.intensity = THREE.MathUtils.lerp(0.32, 0.52, skyRes.dayFactor);
  }

  private updateMenuCamera(): void {
    const angle = this.elapsed * 0.1;
    const radius = 58;
    const focusX = 0;
    const focusZ = 225;
    const x = focusX + Math.cos(angle) * radius;
    const z = focusZ + Math.sin(angle) * radius;
    this.camera.position.set(x, 26, z);
    this.camera.lookAt(focusX, 5, focusZ - 20);
    this.player.avatar.visible = true;
    this.player.fpsRig.visible = false;
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const store = useGameStore.getState();

    // Đồng bộ trần FPS (30 hoặc 60 FPS) để tránh màn hình 120Hz/144Hz/165Hz ép GPU chạy 100% gây nóng máy
    if (store.settings.fpsLimit !== this.currentFpsLimit) {
      this.currentFpsLimit = store.settings.fpsLimit;
    }
    const minFrameMs = 1000 / this.currentFpsLimit;
    if (this.lastRenderTime > 0 && now - this.lastRenderTime < minFrameMs - 0.85) {
      return;
    }

    const rawDt = this.lastRenderTime > 0 ? (now - this.lastRenderTime) / 1000 : 1 / 60;
    this.lastRenderTime = now;
    const frameWorkStart = performance.now();

    // Chống nhảy khung hình sau lag (Delta Clamping): khóa toàn bộ vật lý, AI, thuyền & camera <= 0.05s
    const safeDelta = Math.min(Math.max(rawDt, 0.001), 0.05);
    const dt = safeDelta;
    this.elapsed += safeDelta;

    // Cập nhật mức đồ họa & âm lượng ngay lập tức nếu người dùng thay đổi ở Cài đặt
    if (store.settings.quality !== this.currentQuality) {
      this.applyQuality(store.settings.quality);
    }
    soundManager.syncSettings(store.settings.soundVolume, store.settings.soundMuted);
    soundManager.setListenerPosition(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z
    );

    const focusPos =
      store.screen === 'playing' ? this.player.position : this.camera.position;

    this.world.update(dt, this.elapsed, focusPos, this.camera.position);

    if (store.screen === 'playing') {
      this.player.update(dt);
      const isMpClient = this.multiplayer.isClient();
      // Host & Solo tự chạy đồng hồ Ngày/Đêm; Client nhận đồng bộ từ Host
      this.updateDayNight(isMpClient ? 0 : dt);

      const handleDamageToPlayer = (damage: number, attackerName: string) => {
        this.applyDamageToLocalPlayer(damage, attackerName);
      };

      this.dinos.update(
        dt,
        this.elapsed,
        this.player.position,
        store.isDead,
        this.traps,
        this.buildings,
        handleDamageToPlayer,
        this.player.getIsRunning(),
        this.player.getYaw(),
        this.camera.position
      );
      this.traps.update(dt, this.player.position, this.world.getCullRadius());
      this.buildings.update(dt, this.player.position, this.world.getCullRadius());
      this.boats.update(
        dt,
        this.player.position,
        store.mountedBoatId,
        this.currentNightFactor,
        this.dinos,
        this.world.getCullRadius()
      );
      this.supplyDrops.update(dt, this.elapsed, this.player.position, store.level);
      this.bosses.update(
        dt,
        this.elapsed,
        this.player.position,
        store.isDead,
        this.dinos,
        handleDamageToPlayer
      );
      this.dungeons.update(
        dt,
        this.elapsed,
        this.player.position,
        store.isDead,
        this.dinos,
        handleDamageToPlayer
      );
      this.projectiles.update(dt, this.world, this.dinos, this.bosses, this.dungeons);

      // Tiếng sóng biển rì rào nhẹ khi đứng gần bờ nước hoặc đang lái thuyền trên đại dương
      const playerGroundH = this.world.getTerrainHeight(
        this.player.position.x,
        this.player.position.z
      );
      const shoreProximity = store.mountedBoatId
        ? 0.88
        : playerGroundH <= WATER_LEVEL + 1.2
        ? 0.9
        : playerGroundH <= WATER_LEVEL + 6.5
        ? Math.max(0, 1 - (playerGroundH - (WATER_LEVEL + 1.2)) / 5.3) * 0.72
        : 0;
      soundManager.updateOceanAmbience(shoreProximity, dt);
      this.world.setFoliageInteractors(
        this.dinos.collectFoliageInteractors(this.player.position, this.foliageInteractorsBuf)
      );
      this.particles.update(
        dt,
        this.elapsed,
        this.player.position,
        this.currentBiomeId,
        this.currentNightFactor
      );
      this.nearbyFecesBuf.length = 0;
      this.world.collectNearbyNaturalFecesPositions(
        this.player.position,
        18,
        this.nearbyFecesBuf
      );
      this.dinos.collectNearbyPoopPositions(this.player.position, 18, this.nearbyFecesBuf);
      this.particles.updateFecesFlies(this.elapsed, this.nearbyFecesBuf);
      this.updateFixedLightPool(store.mountedBoatId);

      // Đồng bộ P2P Multiplayer (18Hz người chơi, 10Hz khủng long từ Host, nội suy đồng đội 3D)
      this.multiplayer.update(dt, this.elapsed);
      if (this.multiplayer.isConnected()) {
        this.multiplayer.sendLocalPlayerState(
          {
            x: this.player.position.x,
            y: this.player.position.y,
            z: this.player.position.z,
            yaw: this.player.getYaw(),
            aimPitch: this.player.getPitch(),
            isDrawingBow: this.player.getIsDrawingBow(),
            isRunning: this.player.getIsRunning(),
            isAttacking: this.player.getIsAttacking(),
            heldItemId: this.player.getHeldToolId(),
            mountedDinoId: store.ridingDinoId,
            mountedDinoFlying: Boolean(store.riddenDino?.isFlying),
            mountedBoatId: store.mountedBoatId,
          },
          this.elapsed
        );
        if (this.multiplayer.isHost()) {
          const focuses = [this.player.position, ...this.multiplayer.getRemotePlayerPositions()];
          this.multiplayer.broadcastDinoSync(
            this.dinos.getNetDinoStates(focuses),
            this.elapsed
          );
          this.multiplayer.broadcastTimeAndMultipliers(
            this.dayCount,
            this.gameHours,
            store.settings.multipliers,
            this.elapsed
          );
        }
      }

      // Cập nhật đồng hồ Spoil Timer mỗi 1 giây (Thịt sống 35s / Thịt chín 70s; trong túi thú & rương 2.0x)
      // Chỉ tick mỗi 1.0s để không gây re-render React mỗi frame
      this.spoilAcc += dt;
      if (this.spoilAcc >= 1.0) {
        const spoilStep = this.spoilAcc;
        this.spoilAcc = 0;
        store.tickSpoilTimers(spoilStep);
        if (!isMpClient) {
          this.buildings.tickStationSpoilTimers(spoilStep);
          this.dinos.tickDinoInventorySpoilTimers(spoilStep);
          this.boats.tickBoatInventorySpoilTimers(spoilStep);
        }
      }

      // Lưu tự động thông minh lúc rảnh (Idle / Smart Auto-Save, chỉ chạy ở Solo / Host & KHÔNG ghi đè khi isFreshCoopSession = true!):
      // - KHÔNG ghi localStorage khi đang chạy nước rút, cưỡi thú tốc độ cao, lái thuyền hoặc giao tranh!
      // - Chờ người chơi dừng di chuyển >= 1.5s HOẶC ngay khi mở Túi đồ / Cài đặt rồi dùng requestIdleCallback.
      if (!store.isDead && !isMpClient && !store.isFreshCoopSession) {
        if (store.autoSaveRequestNonce !== this.lastAutoSaveRequestNonce) {
          this.lastAutoSaveRequestNonce = store.autoSaveRequestNonce;
          this.autoSavePending = true;
        }
        this.autoSaveAcc += safeDelta;
        if (this.autoSaveAcc >= 60) {
          this.autoSavePending = true;
        }

        const movedDistSq = this.player.position.distanceToSquared(this.lastPlayerIdlePos);
        this.lastPlayerIdlePos.copy(this.player.position);
        const speedPerSec = Math.sqrt(movedDistSq) / safeDelta;
        const pauseUiOpen = store.isInventoryOpen || store.isSettingsOpen;
        const justOpenedPauseUi = pauseUiOpen && !this.wasPauseUiOpen;
        this.wasPauseUiOpen = pauseUiOpen;

        const isBusyMoving =
          this.player.getIsRunning() ||
          this.player.getIsAttacking() ||
          Boolean(store.mountedBoatId && speedPerSec > 0.6) ||
          Boolean(store.ridingDinoId && speedPerSec > 2.2) ||
          speedPerSec > 0.45;

        if (isBusyMoving) {
          this.playerIdleSec = 0;
        } else {
          this.playerIdleSec += safeDelta;
        }

        if (
          justOpenedPauseUi &&
          (this.autoSavePending || now - this.lastSavePerfMs >= 15000)
        ) {
          this.triggerSmartIdleAutoSave();
        } else if (this.autoSavePending && !this.cancelPendingIdleSave) {
          const inCombat =
            Boolean(store.activeBossHud) ||
            this.dinos.isPlayerInActiveCombat(this.player.position);
          const safeIdleMoment = !isBusyMoving && !inCombat && this.playerIdleSec >= 1.5;
          const forceSafeCap = this.autoSaveAcc >= 180 && !this.player.getIsAttacking() && !inCombat;
          if (safeIdleMoment || forceSafeCap) {
            this.triggerSmartIdleAutoSave();
          }
        }
      }
    } else {
      soundManager.updateOceanAmbience(0, dt);
      soundManager.updateBoatEngine(false, 0, dt);
      this.resetFixedLightPool();
      this.updateMenuCamera();
      this.updateDayNight(dt * 0.25);
      this.particles.update(
        dt,
        this.elapsed,
        this.camera.position,
        this.currentBiomeId,
        this.currentNightFactor
      );
      this.multiplayer.update(dt, this.elapsed);
    }

    // Đồng bộ đồng hồ, nhiệt độ/quần xã, vị trí Minimap & modal tối đa 10 lần/giây (mỗi 100ms)
    if (now - this.lastStoreSync >= 100) {
      this.lastStoreSync = now;
      store.setTime(this.gameHours, this.dayCount);
      store.pruneToasts(now);

      if (store.screen === 'playing') {
        const holdingTorch = this.player.isHoldingTorch();
        const nearCampfire =
          this.buildings.isNearHeatSource(this.player.position, 10.5) ||
          this.traps.isNearHeatSource(this.player.position, 9.5);
        const armorSummary = store.getArmorSummary();
        const hasInsulatingPet = Boolean(
          store.shoulderPetSpecies && DINO_SPECIES[store.shoulderPetSpecies]?.shoulderInsulates
        );
        const env = getEnvironmentTemperature(
          this.player.position.x,
          this.player.position.z,
          this.gameHours,
          holdingTorch || nearCampfire
        );
        const effectiveTemp =
          env.temperatureC < 12
            ? env.temperatureC + armorSummary.coldResist
            : env.temperatureC > 30
            ? env.temperatureC - armorSummary.heatResist
            : env.temperatureC;

        const isColdBlocked = hasInsulatingPet || armorSummary.coldImmune;
        const isHotBlocked = hasInsulatingPet || armorSummary.heatImmune;

        const tempStatus =
          effectiveTemp < 5 && !isColdBlocked
            ? 'cold'
            : effectiveTemp > 38 && !isHotBlocked
            ? 'hot'
            : 'normal';
        const warmByTorch =
          ((holdingTorch || nearCampfire) && env.biome === 'snow' && tempStatus !== 'cold') ||
          hasInsulatingPet ||
          (env.biome === 'snow' && armorSummary.coldImmune) ||
          (env.biome === 'desert' && armorSummary.heatImmune);
        store.setEnvironment(env.biome, Math.round(effectiveTemp), tempStatus, warmByTorch);
        store.setPlayerPos(
          this.player.position.x,
          this.player.position.z,
          this.player.getYaw()
        );
        store.setTamedDinoMarkers(this.dinos.getTamedMarkers(store.ridingDinoId));
        store.setTamedDinoSummaries(
          this.dinos.getTamedDinoSummaries(this.player.position, store.ridingDinoId)
        );
        store.setBoatMarkers(this.boats.getBoatMarkers(store.mountedBoatId));
        store.setSupplyDropMarkers(this.supplyDrops.getMarkers());
        store.setObeliskMarkers(this.bosses.getObeliskMarkers());
        store.setDungeonPortalMarkers(this.dungeons.getDungeonPortalMarkers());
        store.setWildSovereignMarkers(this.dinos.getWildSovereignMarkers());
        store.setRemotePlayerMarkers(this.multiplayer.getRemotePlayerMarkers());
        if (store.sovereignAlertText && now > store.sovereignAlertExpiresAt) {
          store.clearSovereignAlert();
        }
      }

      if (store.activeSupplyDropId) {
        const dropSnap = this.supplyDrops.getDropSnapshot(store.activeSupplyDropId);
        store.setActiveSupplyDropSnapshot(dropSnap);
      }

      if (store.activeObeliskId) {
        const obSnap = this.bosses.getObeliskModalSnapshot(store.activeObeliskId, this.dinos);
        store.setActiveObeliskSnapshot(obSnap);
      }

      if (store.activeDungeonModalId) {
        const dSnap = this.dungeons.getDungeonModalSnapshot(
          store.activeDungeonModalId,
          this.dinos,
          this.player.position
        );
        store.setActiveDungeonSnapshot(dSnap);
      }

      if (store.activeDinoModalId) {
        const activeDino = this.dinos.getDinoById(store.activeDinoModalId);
        if (!activeDino || activeDino.aiState === 'dead') {
          store.setActiveDinoSnapshot(null);
        } else {
          store.setActiveDinoSnapshot(
            this.dinos.toSnapshot(activeDino, this.player.position)
          );
        }
      }

      if (store.activeBoatModalId) {
        const activeBoat = this.boats.getBoatById(store.activeBoatModalId);
        if (!activeBoat || activeBoat.hp <= 0) {
          store.setActiveBoatSnapshot(null);
        } else {
          store.setActiveBoatSnapshot(this.boats.toBoatSnapshot(activeBoat, this.dinos));
        }
      }
    }

    if (this.usePostProcessing && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Đo FPS & thời gian xử lý khung hình (ms) mỗi 500ms (chỉ đẩy vào store khi người chơi bật Hiển thị FPS)
    this.frameWorkSumMs += performance.now() - frameWorkStart;
    this.fpsFrameCount += 1;
    const fpsElapsed = now - this.fpsSampleStart;
    if (fpsElapsed >= 500) {
      const measured = Math.min(
        this.currentFpsLimit,
        Math.round((this.fpsFrameCount * 1000) / fpsElapsed)
      );
      const avgWorkMs = Math.max(
        1,
        Math.round(this.frameWorkSumMs / Math.max(1, this.fpsFrameCount))
      );
      this.fpsFrameCount = 0;
      this.frameWorkSumMs = 0;
      this.fpsSampleStart = now;
      if (store.settings.showFps) {
        store.setCurrentFps(measured, avgWorkMs);
      }
    }
  };

  /**
   * Cập nhật Hồ 4 PointLight cố định theo khoảng cách & độ ưu tiên gần người chơi:
   * - Đuốc / Thú vai phát sáng (Ưu tiên cao nhất)
   * - Đèn pha Thuyền Máy ban đêm
   * - Lửa trại & Lò nung đang cháy gần nhất
   * - Quái Alpha / Bulbdog gần nhất
   * Không bao giờ add/remove PointLight khỏi Scene -> 0 lần biên dịch lại shader WebGL!
   */
  private updateFixedLightPool(mountedBoatId: string | null): void {
    const candidates = this.lightCandidatesBuf;
    candidates.length = 0;

    // 1. Đuốc hoặc thú vai phát sáng trên nhân vật
    const tl = this.player.torchLight;
    if (tl.intensity > 0.01) {
      candidates.push({
        x: tl.position.x,
        y: tl.position.y,
        z: tl.position.z,
        color: tl.color.getHex(),
        intensity: tl.intensity,
        distance: tl.distance || 26,
        priority: 300,
      });
    }

    // 2. Đèn pha Thuyền Máy, Lửa trại/Lò nung & Quái Alpha gần người chơi
    this.boats.collectActiveLightSources(this.player.position, mountedBoatId, candidates);
    this.buildings.collectActiveLightSources(this.player.position, this.elapsed, candidates);
    this.dinos.collectActiveLightSources(this.player.position, candidates);

    if (candidates.length > FIXED_POINT_LIGHT_POOL_SIZE) {
      candidates.sort((a, b) => b.priority - a.priority);
    }

    for (let i = 0; i < this.lightPool.length; i++) {
      const light = this.lightPool[i];
      const src = candidates[i];
      if (src) {
        light.position.set(src.x, src.y, src.z);
        light.color.setHex(src.color);
        light.intensity = src.intensity;
        light.distance = src.distance;
      } else if (light.intensity !== 0) {
        light.intensity = 0;
      }
    }
  }

  private resetFixedLightPool(): void {
    for (let i = 0; i < this.lightPool.length; i++) {
      if (this.lightPool[i].intensity !== 0) {
        this.lightPool[i].intensity = 0;
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    registerDinoBatchUseHandler(null);
    registerStationCraftBatchHandler(null);
    if (this.cancelPendingIdleSave) {
      this.cancelPendingIdleSave();
      this.cancelPendingIdleSave = null;
    }
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('orientationchange', this.onResizeBound);
    window.visualViewport?.removeEventListener('resize', this.onResizeBound);
    this.resizeObserver.disconnect();
    this.input.exitPointerLock();
    this.input.dispose();
    this.multiplayer.dispose();
    this.player.dispose();
    this.dinos.dispose();
    this.traps.dispose();
    this.buildings.dispose();
    this.boats.dispose();
    this.supplyDrops.dispose();
    this.bosses.dispose();
    this.dungeons.dispose();
    this.projectiles.dispose();
    soundManager.dispose();
    this.world.dispose();
    this.sky.dispose();
    this.particles.dispose();
    this.bloomPass?.dispose();
    this.composer?.dispose();
    getProceduralTextures().dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

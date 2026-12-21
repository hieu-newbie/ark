import * as THREE from 'three';
import {
  BIOME_CONFIGS,
  getBiomeAt,
  getEnvironmentTemperature,
} from './BiomeSystem';
import { BoatManager } from './BoatManager';
import { BuildingManager } from './BuildingManager';
import { DinoManager } from './DinoManager';
import { InputManager } from './InputManager';
import { PlayerController } from './PlayerController';
import { ProjectileManager } from './ProjectileManager';
import {
  ArkSaveData,
  clearLocalStorageSave,
  exportSaveToJsonFile,
  loadFromLocalStorage,
  parseSaveJsonString,
  saveToLocalStorage,
} from './SaveManager';
import { getProceduralTextures } from './TextureGenerator';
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
import { useGameStore } from '../store/gameStore';
import { GraphicsQuality } from '../types/game';

const REAL_SECONDS_PER_GAME_DAY = 180; // 1 ngày trong game = 3 phút thực tế

function detectTouchPlatform(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

interface FireflyDatum {
  offsetX: number;
  offsetZ: number;
  baseHeight: number;
  phase: number;
  speed: number;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunGlow;
  varying vec3 vDir;

  void main() {
    vec3 dir = normalize(vDir);
    float h = clamp(dir.y, 0.0, 1.0);
    float midMix = pow(h, 0.42);
    float topMix = smoothstep(0.16, 0.85, h);

    vec3 col = mix(uHorizonColor, uMidColor, midMix);
    col = mix(col, uTopColor, topMix);

    if (dir.y < 0.0) {
      col = mix(uHorizonColor, uHorizonColor * 0.72, clamp(-dir.y * 3.0, 0.0, 1.0));
    }

    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float halo = pow(sunDot, 10.0) * 0.36 * uSunGlow;
    float corona = pow(sunDot, 72.0) * 0.65 * uSunGlow;
    col += uSunColor * (halo + corona);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class Engine {
  public readonly input: InputManager;
  public readonly dinos: DinoManager;
  public readonly traps: TrapManager;
  public readonly buildings: BuildingManager;
  public readonly boats: BoatManager;
  public readonly multiplayer: MultiplayerManager;

  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private world: World;
  private projectiles: ProjectileManager;
  private player: PlayerController;

  private sunLight: THREE.DirectionalLight;
  private moonLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyDome: THREE.Mesh;
  private skyUniforms: {
    uTopColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSunGlow: { value: number };
  };
  private sunMesh: THREE.Mesh;
  private moonMesh: THREE.Mesh;
  private moonHalo: THREE.Mesh;
  private starPoints: THREE.Points;
  private fireflyPoints: THREE.Points;
  private fireflyTex: THREE.CanvasTexture;
  private fireflies: FireflyDatum[] = [];
  private currentNightFactor = 0;

  private fog: THREE.FogExp2;
  private skyColor = new THREE.Color(0x9fd9f6);
  private blendedAtmosphereColor = new THREE.Color(0x9fd9f6);
  private targetAtmosphereColor = new THREE.Color(0x9fd9f6);
  private biomeTintColor = new THREE.Color(0x9ad8f4);
  private readonly tmpTopCol = new THREE.Color();
  private readonly tmpMidCol = new THREE.Color();
  private readonly tmpHorCol = new THREE.Color();
  private readonly tmpSunCol = new THREE.Color();
  private readonly sunDayColor = new THREE.Color(0xfff7e0);
  private readonly sunSunsetColor = new THREE.Color(0xff924c);
  private readonly hemiSkyDay = new THREE.Color(0xc4ebff);
  private readonly hemiSkyNight = new THREE.Color(0x648fc9);
  private readonly hemiGroundDay = new THREE.Color(0x47663a);
  private readonly hemiGroundNight = new THREE.Color(0x2a4056);
  private readonly _tempVec1 = new THREE.Vector3();
  private readonly shadowDir = new THREE.Vector3();
  private readonly shadowRight = new THREE.Vector3();
  private readonly shadowUp = new THREE.Vector3();
  private readonly shadowWorldUp = new THREE.Vector3(0, 1, 0);
  private readonly shadowAnchor = new THREE.Vector3();

  private readonly clock = new THREE.Clock();
  private readonly isMobilePlatform: boolean;
  private currentShadowRes = 2048;
  private rafId = 0;
  private elapsed = 0;
  private gameHours = 8.5;
  private dayCount = 1;
  private lastStoreSync = 0;
  private spoilAcc = 0;
  private autoSaveAcc = 0;
  private currentQuality: GraphicsQuality;
  private disposed = false;

  private onResizeBound: () => void;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement) {
    this.container = container;
    this.isMobilePlatform = detectTouchPlatform();
    this.currentQuality = useGameStore.getState().settings.quality;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.currentQuality === 'high' && !this.isMobilePlatform,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.skyColor;
    this.fog = new THREE.FogExp2(this.skyColor.getHex(), 0.0044);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(68, width / height, 0.1, 760);
    this.scene.add(this.camera);

    // Bầu trời Gradient Sky Dome (bình minh cam hồng -> trưa xanh trong -> hoàng hôn tím cam -> đêm xanh đậm)
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(0x2074c8) },
      uMidColor: { value: new THREE.Color(0x5bb2f2) },
      uHorizonColor: { value: new THREE.Color(0xbce7fc) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.6, -0.3).normalize() },
      uSunColor: { value: new THREE.Color(0xffe6a3) },
      uSunGlow: { value: 0.7 },
    };
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(520, 24, 16),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      })
    );
    this.skyDome.renderOrder = -10;
    this.scene.add(this.skyDome);

    // Ánh sáng bầu trời (HemisphereLight) + Mặt trời & Ánh trăng (DirectionalLight)
    this.hemiLight = new THREE.HemisphereLight(0xc2eaff, 0x45633a, 1.0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.95);
    this.currentShadowRes = this.isMobilePlatform ? 512 : 2048;
    this.sunLight.shadow.mapSize.set(this.currentShadowRes, this.currentShadowRes);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 60;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.moonLight = new THREE.DirectionalLight(0xaad2ff, 0.9);
    this.scene.add(this.moonLight);

    // Thiên thể Mặt trời, Mặt trăng lớn + quầng sáng và các vì sao ban đêm
    this.sunMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(12.5, 1),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false })
    );
    this.scene.add(this.sunMesh);

    this.moonMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(15.5, 2),
      new THREE.MeshBasicMaterial({ color: 0xeaf4ff, fog: false })
    );
    this.scene.add(this.moonMesh);

    this.moonHalo = new THREE.Mesh(
      new THREE.SphereGeometry(23.5, 12, 10),
      new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.scene.add(this.moonHalo);

    this.starPoints = this.createStarField();
    this.scene.add(this.starPoints);

    // Đom đóm phát sáng bay lơ lửng vào ban đêm ở Rừng rậm / Bãi biển / Đầm lầy
    const fireflySetup = this.createFireflies();
    this.fireflyPoints = fireflySetup.points;
    this.fireflyTex = fireflySetup.texture;
    this.scene.add(this.fireflyPoints);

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

    this.projectiles = new ProjectileManager();
    this.scene.add(this.projectiles.group);

    this.input = new InputManager(this.renderer.domElement);
    this.player = new PlayerController(
      this.world,
      this.dinos,
      this.traps,
      this.buildings,
      this.boats,
      this.input,
      this.camera,
      this.projectiles
    );
    this.scene.add(this.player.avatar);
    this.scene.add(this.player.dustGroup);
    this.scene.add(this.player.torchLight);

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
        };
      },
      applyWorldSnapshot: (snapshot: WorldSnapshotPayload) => {
        if (typeof snapshot.worldSeed === 'number' && Number.isFinite(snapshot.worldSeed)) {
          const appliedSeed = this.world.setWorldSeed(snapshot.worldSeed, this.player.position);
          useGameStore.getState().setWorldSeed(appliedSeed);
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
    this.dinos.onClientDinoHit = (hit) => this.multiplayer.emitDinoHit(hit);
    this.dinos.onClientBolaHit = (dinoId) => this.multiplayer.emitDinoBola(dinoId);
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
    this.dinos.setLocalOwnerIdentity(
      this.multiplayer.getSelfOwnerId(),
      this.multiplayer.getPlayerName()
    );

    this.applyQuality(this.currentQuality);
    this.updateDayNight(0);

    this.onResizeBound = this.handleResize.bind(this);
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('orientationchange', this.onResizeBound);
    window.visualViewport?.addEventListener('resize', this.onResizeBound);
    this.resizeObserver = new ResizeObserver(this.onResizeBound);
    this.resizeObserver.observe(this.container);

    this.clock.start();
    this.loop(performance.now());
  }

  private createStarField(): THREE.Points {
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.12 + Math.random() * 0.88);
      const r = 440;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xf1f5f9,
      size: 2.8,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    const points = new THREE.Points(geom, mat);
    points.frustumCulled = false;
    return points;
  }

  private createFireflies(): { points: THREE.Points; texture: THREE.CanvasTexture } {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(254, 255, 210, 1)');
    grad.addColorStop(0.35, 'rgba(190, 242, 100, 0.85)');
    grad.addColorStop(1, 'rgba(132, 204, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;

    const count = 90;
    const positions = new Float32Array(count * 3);
    this.fireflies = [];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 4 + Math.random() * 34;
      this.fireflies.push({
        offsetX: Math.cos(angle) * dist,
        offsetZ: Math.sin(angle) * dist,
        baseHeight: 0.75 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
        speed: 0.7 + Math.random() * 1.1,
      });
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: texture,
      color: 0xd9f99d,
      size: 0.52,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geom, mat);
    points.frustumCulled = false;
    points.visible = false;
    return { points, texture };
  }

  private updateFireflies(focusPos: THREE.Vector3): void {
    const biome = getBiomeAt(focusPos.x, focusPos.z);
    const biomeAllowsFireflies =
      biome === 'beach' || biome === 'jungle' || biome === 'swamp';
    const targetOpacity =
      biomeAllowsFireflies && this.currentNightFactor > 0.25
        ? THREE.MathUtils.clamp((this.currentNightFactor - 0.25) / 0.55, 0, 0.92)
        : 0;

    const mat = this.fireflyPoints.material as THREE.PointsMaterial;
    if (targetOpacity <= 0.01) {
      this.fireflyPoints.visible = false;
      mat.opacity = 0;
      return;
    }

    this.fireflyPoints.visible = true;
    mat.opacity = targetOpacity * (0.78 + Math.sin(this.elapsed * 3.6) * 0.22);

    const posAttr = this.fireflyPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.fireflies.length; i++) {
      const f = this.fireflies[i];
      const wx = focusPos.x + f.offsetX + Math.sin(this.elapsed * f.speed + f.phase) * 2.2;
      const wz = focusPos.z + f.offsetZ + Math.cos(this.elapsed * f.speed * 0.85 + f.phase) * 2.2;
      const groundY = Math.max(this.world.waterLevel + 0.2, this.world.getTerrainHeight(wx, wz));
      const wy = groundY + f.baseHeight + Math.sin(this.elapsed * 2.2 + f.phase * 1.7) * 0.45;
      posAttr.setXYZ(i, wx, wy, wz);
    }
    posAttr.needsUpdate = true;
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.currentQuality = quality;
    const isHigh = quality === 'high';
    const isMobile = this.isMobilePlatform;

    // Trên điện thoại/cảm ứng khóa pixelRatio tối đa 1.5 (mức Thấp 1.15); trên PC tối đa 2.0
    const maxPixelRatio = isMobile ? (isHigh ? 1.5 : 1.15) : isHigh ? 2 : 1.25;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));

    // Trên Mobile: mức Cao dùng shadowMap 512x512 để giữ mượt 60 FPS, mức Thấp tắt bóng động hoàn toàn
    const desiredShadowRes = isMobile ? 512 : 2048;
    if (this.currentShadowRes !== desiredShadowRes) {
      this.currentShadowRes = desiredShadowRes;
      this.sunLight.shadow.mapSize.set(desiredShadowRes, desiredShadowRes);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    this.renderer.shadowMap.enabled = isHigh;
    this.renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.sunLight.castShadow = isHigh;
    this.fog.density = isHigh
      ? isMobile
        ? 0.0052
        : 0.0044
      : isMobile
      ? 0.0082
      : 0.0072;

    this.world.applyQuality(quality);
    this.traps.applyQuality(quality);
    this.buildings.applyQuality(quality);
    this.boats.applyQuality(quality);
    this.dinos.applyQuality(quality);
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

  // === HỆ THỐNG MULTIPLAYER CO-OP ===

  public async hostCoopRoom(playerName: string): Promise<string> {
    return this.multiplayer.createRoom(playerName);
  }

  public async joinCoopRoom(roomCode: string, playerName: string): Promise<void> {
    await this.multiplayer.joinRoom(roomCode, playerName);
  }

  public leaveCoopRoom(): void {
    this.multiplayer.disconnect(false);
  }

  public sendChatMessage(text: string): void {
    this.multiplayer.sendChat(text);
  }

  public savePersonalInventoryAndReturn(): void {
    this.saveGameNow(false);
    useGameStore.getState().setMultiplayerState({ mpHostDisconnected: false });
    this.input.exitPointerLock();
    this.input.reset();
    useGameStore.getState().returnToMenu();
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
    const data = this.buildSaveData();
    const ok = saveToLocalStorage(data);
    if (ok) {
      const store = useGameStore.getState();
      store.setLastSavedAt(data.savedAt);
      store.pushNotice(isAuto ? 'Đã lưu tiến trình (Tự động)' : 'Đã lưu tiến trình!');
    }
    return ok;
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
    this.dayCount = data.dayCount;
    this.gameHours = data.timeOfDay;
    this.applyQuality(data.settings.quality);
    this.buildings.restoreBuildings(data.buildings);
    this.traps.restoreTraps(data.traps);
    this.boats.restoreBoats(data.boats, this.dinos);
    this.dinos.restoreTamedDinos(data.tamedDinos);
    this.dinos.restoreWildTamingDinos(data.wildTamingDinos);
    this.player.setTransform(data.player.position, data.player.yaw, data.player.pitch);
    this.autoSaveAcc = 0;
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
    this.dayCount = 1;
    this.gameHours = 8.5;
    this.buildings.clearAllBuildings();
    this.traps.clearAllTraps();
    this.boats.clearAllBoats(this.dinos);
    this.dinos.resetForNewGame();
    this.player.resetToSpawn(true);
    this.autoSaveAcc = 0;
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
    this.dinos.collectPoop(poop.id);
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
  }

  private updateDayNight(dt: number): void {
    const hoursPerSecond = 24 / REAL_SECONDS_PER_GAME_DAY;
    this.gameHours += dt * hoursPerSecond;
    if (this.gameHours >= 24) {
      this.gameHours -= 24;
      this.dayCount += 1;
    }

    // 6h mọc ở Đông (góc 0), 12h đỉnh trời (PI/2), 18h lặn ở Tây (PI), 0h đáy trời
    const sunAngle = ((this.gameHours - 6) / 24) * Math.PI * 2;
    const orbitRadius = 330;
    const sunDirX = Math.cos(sunAngle);
    const sunDirY = Math.sin(sunAngle);
    const sunDirZ = -0.28;
    this.skyUniforms.uSunDir.value.set(sunDirX, sunDirY, sunDirZ).normalize();

    // Neo Sky Dome, Mặt trời, Mặt trăng và Sao theo vị trí Camera để chân trời luôn vô tận trên bản đồ 800x800
    const camPos = this.camera.position;
    this.skyDome.position.copy(camPos);
    this.starPoints.position.copy(camPos);
    this.sunMesh.position.set(
      camPos.x + sunDirX * orbitRadius,
      camPos.y + sunDirY * orbitRadius,
      camPos.z + sunDirZ * orbitRadius
    );
    this.moonMesh.position.set(
      camPos.x - sunDirX * orbitRadius,
      camPos.y - sunDirY * orbitRadius,
      camPos.z - sunDirZ * orbitRadius
    );
    this.moonHalo.position.copy(this.moonMesh.position);

    // Đổ bóng Mặt trời bám sát người chơi (khung [-60, 60]) có làm tròn theo texel bóng để tuyệt đối không rung/nhấp nháy!
    const shadowFocus =
      useGameStore.getState().screen === 'playing'
        ? this.player.position
        : this.camera.position;
    this.shadowDir.set(sunDirX * 82, Math.max(24, sunDirY * 105), -28).normalize();
    this.shadowRight.crossVectors(this.shadowWorldUp, this.shadowDir).normalize();
    this.shadowUp.crossVectors(this.shadowDir, this.shadowRight).normalize();

    const texelWorldSize = (60 * 2) / this.currentShadowRes;
    const snapStep = texelWorldSize * 4;
    const projRight = Math.round(shadowFocus.dot(this.shadowRight) / snapStep) * snapStep;
    const projUp = Math.round(shadowFocus.dot(this.shadowUp) / snapStep) * snapStep;
    const projFwd = Math.round(shadowFocus.dot(this.shadowDir) / snapStep) * snapStep;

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

    this.moonLight.position.set(
      this.player.position.x - sunDirX * 72,
      Math.max(48, -sunDirY * 85),
      this.player.position.z + 28
    );

    const sunElev = sunDirY; // -1..+1
    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.1) / 0.5, 0, 1);
    const twilightFactor = THREE.MathUtils.clamp(1 - Math.abs(sunElev - 0.04) / 0.28, 0, 1);
    const isDawn = this.gameHours < 12;
    const dawnFactor = isDawn ? twilightFactor : 0;
    const sunsetFactor = isDawn ? 0 : twilightFactor;
    const nightFactor = 1 - dayFactor;
    this.currentNightFactor = nightFactor;

    // Dải chuyển màu bầu trời Sky Dome: Bình minh cam hồng -> Trưa xanh trong -> Hoàng hôn tím cam -> Đêm xanh đậm
    const topNight = 0x081329;
    const topDay = 0x1d70c4;
    const topDawn = 0x3b4d8c;
    const topSunset = 0x2f2563;

    const midNight = 0x13294d;
    const midDay = 0x5cb3f2;
    const midDawn = 0xdf7b8f;
    const midSunset = 0xc95574;

    const horNight = 0x213f6b;
    const horDay = 0xbbe6fc;
    const horDawn = 0xfba874;
    const horSunset = 0xf48248;

    this.tmpTopCol.setHex(topNight).lerp(this.tmpSunCol.setHex(topDay), dayFactor);
    this.tmpTopCol.lerp(this.tmpSunCol.setHex(topDawn), dawnFactor * 0.72);
    this.tmpTopCol.lerp(this.tmpSunCol.setHex(topSunset), sunsetFactor * 0.78);

    this.tmpMidCol.setHex(midNight).lerp(this.tmpSunCol.setHex(midDay), dayFactor);
    this.tmpMidCol.lerp(this.tmpSunCol.setHex(midDawn), dawnFactor * 0.78);
    this.tmpMidCol.lerp(this.tmpSunCol.setHex(midSunset), sunsetFactor * 0.8);

    this.tmpHorCol.setHex(horNight).lerp(this.tmpSunCol.setHex(horDay), dayFactor);
    this.tmpHorCol.lerp(this.tmpSunCol.setHex(horDawn), dawnFactor * 0.82);
    this.tmpHorCol.lerp(this.tmpSunCol.setHex(horSunset), sunsetFactor * 0.86);

    // Pha màu sương mù FogExp2 màu xanh ấm / vàng nắng (ban ngày) & thay đổi tự nhiên theo quần xã
    const samplePos =
      useGameStore.getState().screen === 'playing'
        ? this.player.position
        : this.camera.position;
    const biomeId = getBiomeAt(samplePos.x, samplePos.z);
    const biomeCfg = BIOME_CONFIGS[biomeId];
    this.biomeTintColor.setHex(biomeCfg.fogTintHex);
    const biomeNightScale = THREE.MathUtils.lerp(0.36, 1.0, dayFactor);
    this.biomeTintColor.multiplyScalar(biomeNightScale);

    // Ban ngày thêm chút sắc vàng nắng ấm hòa vào đường chân trời tạo chiều sâu khí quyển 3D
    const warmSunHaze = this.tmpSunCol.setHex(0xdfd8bd);
    this.targetAtmosphereColor
      .copy(this.tmpHorCol)
      .lerp(warmSunHaze, dayFactor * 0.18)
      .lerp(this.biomeTintColor, biomeCfg.fogBlend);
    this.blendedAtmosphereColor.lerp(
      this.targetAtmosphereColor,
      dt > 0 ? Math.min(1, dt * 2.5) : 1
    );

    const baseFogDensity =
      this.currentQuality === 'high'
        ? this.isMobilePlatform
          ? 0.0052
          : 0.0044
        : this.isMobilePlatform
        ? 0.0082
        : 0.0072;
    const biomeDensityMult =
      biomeId === 'swamp'
        ? 1.48
        : biomeId === 'snow'
        ? 1.24
        : biomeId === 'desert'
        ? 1.15
        : 1.0;
    const targetDensity = baseFogDensity * biomeDensityMult * THREE.MathUtils.lerp(1.16, 1.0, dayFactor);
    this.fog.density += (targetDensity - this.fog.density) * (dt > 0 ? Math.min(1, dt * 2.5) : 1);

    this.skyUniforms.uTopColor.value.copy(this.tmpTopCol);
    this.skyUniforms.uMidColor.value
      .copy(this.tmpMidCol)
      .lerp(this.blendedAtmosphereColor, 0.25);
    this.skyUniforms.uHorizonColor.value.copy(this.blendedAtmosphereColor);
    this.skyUniforms.uSunColor.value
      .setHex(0xfff1b8)
      .lerp(this.tmpSunCol.setHex(0xff7e47), twilightFactor);
    this.skyUniforms.uSunGlow.value = THREE.MathUtils.clamp(dayFactor * 0.75 + twilightFactor * 0.85, 0, 1.25);

    this.scene.background = this.blendedAtmosphereColor;
    this.fog.color.copy(this.blendedAtmosphereColor);

    this.sunLight.color.copy(this.sunDayColor).lerp(this.sunSunsetColor, twilightFactor);
    this.sunLight.intensity = THREE.MathUtils.lerp(0, 1.92, dayFactor);

    // Ánh trăng xanh bạc cường độ vừa phải giúp ban đêm có chiều sâu & nhìn rõ địa hình, cây cối, khủng long
    this.moonLight.intensity = THREE.MathUtils.lerp(0.08, 1.05, nightFactor);
    (this.moonHalo.material as THREE.MeshBasicMaterial).opacity =
      THREE.MathUtils.lerp(0.04, 0.24, nightFactor);

    this.hemiLight.color.copy(this.hemiSkyNight).lerp(this.hemiSkyDay, dayFactor);

    this.hemiLight.groundColor.copy(this.hemiGroundNight).lerp(this.hemiGroundDay, dayFactor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.86, 1.05, dayFactor);

    (this.starPoints.material as THREE.PointsMaterial).opacity =
      THREE.MathUtils.clamp((nightFactor - 0.2) / 0.72, 0, 0.95);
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

    // Chống nhảy khung hình (Lag Spike): luôn kẹp delta <= 0.05s để nhân vật & khủng long không xuyên tường/rơi đất
    const dt = Math.min(Math.max(this.clock.getDelta(), 0.001), 0.05);
    this.elapsed += dt;

    const store = useGameStore.getState();

    // Cập nhật mức đồ họa ngay lập tức nếu người dùng thay đổi ở Menu
    if (store.settings.quality !== this.currentQuality) {
      this.applyQuality(store.settings.quality);
    }

    const focusPos =
      store.screen === 'playing' ? this.player.position : this.camera.position;

    this.world.update(dt, this.elapsed, focusPos);

    if (store.screen === 'playing') {
      this.player.update(dt);
      const isMpClient = this.multiplayer.isClient();
      // Host & Solo tự chạy đồng hồ Ngày/Đêm; Client nhận đồng bộ từ Host
      this.updateDayNight(isMpClient ? 0 : dt);
      this.dinos.update(
        dt,
        this.elapsed,
        this.player.position,
        store.isDead,
        this.traps,
        this.buildings,
        (damage, attackerName) => {
          const cur = useGameStore.getState();
          if (cur.ridingDinoId) {
            const mount = this.dinos.getDinoById(cur.ridingDinoId);
            if (mount && mount.hp > 0) {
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
        },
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
      this.projectiles.update(dt, this.world, this.dinos);
      this.updateFireflies(this.player.position);

      // Đồng bộ P2P Multiplayer (18Hz người chơi, 10Hz khủng long từ Host, nội suy đồng đội 3D)
      this.multiplayer.update(dt, this.elapsed);
      if (this.multiplayer.isConnected()) {
        this.multiplayer.sendLocalPlayerState(
          {
            x: this.player.position.x,
            y: this.player.position.y,
            z: this.player.position.z,
            yaw: this.player.getYaw(),
            isRunning: this.player.getIsRunning(),
            isAttacking: this.player.getIsAttacking(),
            heldItemId: this.player.getHeldToolId(),
            mountedDinoId: store.ridingDinoId,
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

      // Cập nhật đồng hồ Spoil Timer (Thịt sống / Thịt cá -> Thịt thối sau 90 giây) mỗi 0.5s
      this.spoilAcc += dt;
      if (this.spoilAcc >= 0.5) {
        store.tickSpoilTimers(this.spoilAcc);
        this.spoilAcc = 0;
      }

      // Lưu tự động mỗi 60 giây vào localStorage (chỉ chạy ở Solo / Host để Client không ghi đè save)
      if (!store.isDead && !isMpClient) {
        this.autoSaveAcc += dt;
        if (this.autoSaveAcc >= 60) {
          this.autoSaveAcc = 0;
          this.saveGameNow(true);
        }
      }
    } else {
      this.updateMenuCamera();
      this.updateDayNight(dt * 0.25);
      this.updateFireflies(this.camera.position);
      this.multiplayer.update(dt, this.elapsed);
    }

    // Đồng bộ đồng hồ, nhiệt độ/quần xã, vị trí bản đồ, dấu thú đã thuần & modal định kỳ
    if (now - this.lastStoreSync > 140) {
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
        store.setRemotePlayerMarkers(this.multiplayer.getRemotePlayerMarkers());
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

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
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
    this.projectiles.dispose();
    this.world.dispose();

    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    this.sunMesh.geometry.dispose();
    (this.sunMesh.material as THREE.Material).dispose();
    this.moonMesh.geometry.dispose();
    (this.moonMesh.material as THREE.Material).dispose();
    this.moonHalo.geometry.dispose();
    (this.moonHalo.material as THREE.Material).dispose();
    this.starPoints.geometry.dispose();
    (this.starPoints.material as THREE.Material).dispose();
    this.fireflyPoints.geometry.dispose();
    (this.fireflyPoints.material as THREE.Material).dispose();
    this.fireflyTex.dispose();
    getProceduralTextures().dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

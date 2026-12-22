import * as THREE from 'three';
import { DINO_SPECIES } from '../data/dinos';
import { ITEMS } from '../data/items';
import { useGameStore } from '../store/gameStore';
import {
  ActiveDungeonHudState,
  DinoSpecies,
  DinoVariant,
  DungeonHint,
  DungeonModalSnapshot,
  DungeonPortalMarker,
} from '../types/game';
import { getTerrainHeight } from './BiomeSystem';
import { buildDinoMesh, DinoMeshRig } from './DinoMeshFactory';
import { DinoEntity, DinoManager } from './DinoManager';
import { soundManager } from './SoundManager';
import { disposeObjectGroup } from './ToolMeshFactory';
import { getWorldSeed } from './WorldGenerator';

export const MAX_DUNGEON_ALLIED_DINOS = 10;
export const DUNGEON_ARENA_CENTER = new THREE.Vector3(0, 320, 0);
export const DUNGEON_ARENA_FLOOR_Y = 320;
export const DUNGEON_ARENA_RADIUS = 56;
const DUNGEON_INTERACT_RADIUS = 10.0;
const DUNGEON_ALLY_GATHER_RADIUS = 65;
const DUNGEON_TIME_LIMIT_SEC = 900; // 15 phút

interface DungeonPortalEntity {
  id: string;
  name: string;
  subtitle: string;
  position: THREE.Vector3;
  group: THREE.Group;
  vortexMesh: THREE.Mesh;
  runeRing: THREE.Mesh;
}

interface DungeonEnemy {
  id: string;
  species: DinoSpecies;
  variant: DinoVariant;
  name: string;
  isBoss: boolean;
  level: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  attackRange: number;
  position: THREE.Vector3;
  yaw: number;
  attackCooldown: number;
  hitTimer: number;
  walkPhase: number;
  seismicCooldown: number;
  seismicTelegraphTimer: number;
  isEnraged: boolean;
  enrageSummoned: boolean;
  rig: DinoMeshRig;
}

interface ActiveDungeonRun {
  dungeonId: string;
  dungeonName: string;
  stage: 1 | 2 | 3;
  stageTitle: string;
  timeRemainingSec: number;
  returnPos: THREE.Vector3;
  returnYaw: number;
  alliedDinoIds: string[];
  alliedReturnPos: Map<string, THREE.Vector3>;
  allyAttackCooldowns: Map<string, number>;
  enemies: DungeonEnemy[];
  stageTransitionTimer: number;
  victoryExitTimer: number;
  completed: boolean;
}

function hashSeed(seed: number, salt: number): number {
  let h = (Math.imul(seed | 0, 1597334677) ^ Math.imul(salt | 0, 374761393)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const PORTAL_DEFS = [
  {
    id: 'dungeon-obsidian-sanctum',
    name: 'Hầm Ngục Hắc Diện Thạch',
    subtitle: 'Lối vào Đền Cổ trên Đảo Khởi Đầu',
    angleBase: -2.28,
    minDist: 175,
    maxDist: 235,
  },
  {
    id: 'dungeon-volcanic-caldera',
    name: 'Hầm Ngục Dung Nham Cổ Đại',
    subtitle: 'Khe Nứt Núi Lửa Quần Đảo Tây',
    angleBase: 2.9,
    minDist: 620,
    maxDist: 860,
  },
  {
    id: 'dungeon-frozen-citadel',
    name: 'Hầm Ngục Thành Trì Băng Giá',
    subtitle: 'Đỉnh Tuyết Vĩnh Cửu Phương Bắc',
    angleBase: -1.45,
    minDist: 680,
    maxDist: 940,
  },
  {
    id: 'dungeon-abyssal-spire',
    name: 'Hầm Ngục Tháp Vực Thẳm',
    subtitle: 'Quần Đảo Cực Đông',
    angleBase: 0.25,
    minDist: 720,
    maxDist: 1020,
  },
  {
    id: 'dungeon-sovereign-vault',
    name: 'Hầm Ngục Lăng Mộ Chúa Tể',
    subtitle: 'Quần Đảo Viễn Nam',
    angleBase: 1.55,
    minDist: 740,
    maxDist: 1080,
  },
];

/**
 * Hệ thống Hầm Ngục Cổ Đại (Ancient Dungeons) với Đấu trường tách biệt trên không `(0, 320, 0)`:
 * - Tầng 1: 4 Quái Tinh Anh (Elite)
 * - Tầng 2: 3 Quái Alpha
 * - Tầng 3: 👑 TITAN CHÚA TỂ (Apex Sovereign - 150.000 HP, Gầm Địa Chấn, Phase 2 Cuồng Nộ, KHÔNG THỂ THU PHỤC)
 * - 0 PointLight động (100% emissive + pooled rings) để giữ nguyên tối ưu FPS & nhiệt độ máy!
 */
export class DungeonManager {
  public readonly group = new THREE.Group();

  public onTeleportPlayer?: (pos: THREE.Vector3, yaw?: number) => void;
  public onSeismicShockwave?: (
    origin: THREE.Vector3,
    radius: number,
    damage: number,
    stunSec: number,
    shakeIntensity: number,
    sourceName: string
  ) => void;
  public onDungeonStateBroadcast?: (hud: ActiveDungeonHudState | null) => void;
  public onDungeonVictoryBroadcast?: (dungeonName: string) => void;
  public onClientDungeonHit?: (damage: number) => void;

  private portals: DungeonPortalEntity[] = [];
  private arenaGroup: THREE.Group;
  private activeRun: ActiveDungeonRun | null = null;
  private currentSeed = -1;
  private enemySeq = 0;
  private hudSyncAcc = 0;

  // Vòng cảnh báo & sóng xung kích dùng chung (Object Pool, 0 PointLight)
  private seismicWarnRing: THREE.Mesh;
  private seismicWaveRing: THREE.Mesh;
  private seismicWaveAge = 99;
  private readonly seismicWaveOrigin = new THREE.Vector3();

  private readonly _tmpVec1 = new THREE.Vector3();

  constructor() {
    this.arenaGroup = this.buildSkyArenaMesh();
    this.arenaGroup.visible = false;
    this.group.add(this.arenaGroup);

    const warnGeom = new THREE.RingGeometry(33.2, 35.0, 48);
    warnGeom.rotateX(-Math.PI / 2);
    const warnMat = new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.seismicWarnRing = new THREE.Mesh(warnGeom, warnMat);
    this.seismicWarnRing.visible = false;
    this.group.add(this.seismicWarnRing);

    const waveGeom = new THREE.RingGeometry(0.74, 1.0, 48);
    waveGeom.rotateX(-Math.PI / 2);
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0xff8c1a,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.seismicWaveRing = new THREE.Mesh(waveGeom, waveMat);
    this.seismicWaveRing.visible = false;
    this.group.add(this.seismicWaveRing);

    this.rebuildForWorldSeed(getWorldSeed());
  }

  public isInDungeon(): boolean {
    return this.activeRun !== null;
  }

  public getArenaFloorY(): number {
    return DUNGEON_ARENA_FLOOR_Y;
  }

  public clampToArena(pos: THREE.Vector3, margin = 2.0): void {
    if (!this.activeRun) return;
    const dx = pos.x - DUNGEON_ARENA_CENTER.x;
    const dz = pos.z - DUNGEON_ARENA_CENTER.z;
    const dist = Math.hypot(dx, dz);
    const limit = Math.max(8, DUNGEON_ARENA_RADIUS - margin);
    if (dist > limit && dist > 0.001) {
      pos.x = DUNGEON_ARENA_CENTER.x + (dx / dist) * limit;
      pos.z = DUNGEON_ARENA_CENTER.z + (dz / dist) * limit;
    }
    if (pos.y < DUNGEON_ARENA_FLOOR_Y) {
      pos.y = DUNGEON_ARENA_FLOOR_Y;
    }
  }

  public rebuildForWorldSeed(seed: number): void {
    if (this.currentSeed === seed && this.portals.length > 0) return;
    this.currentSeed = seed;

    for (const p of this.portals) {
      this.group.remove(p.group);
      disposeObjectGroup(p.group);
    }
    this.portals = [];

    for (let i = 0; i < PORTAL_DEFS.length; i++) {
      const def = PORTAL_DEFS[i];
      const pos = this.findDryLandSite(seed, 410 + i * 37, def.angleBase, def.minDist, def.maxDist);
      const built = this.createPortalMesh();
      built.group.position.copy(pos);
      this.group.add(built.group);
      this.portals.push({
        id: def.id,
        name: def.name,
        subtitle: def.subtitle,
        position: pos,
        group: built.group,
        vortexMesh: built.vortexMesh,
        runeRing: built.runeRing,
      });
    }

    useGameStore.getState().setDungeonPortalMarkers(this.getDungeonPortalMarkers());
  }

  private findDryLandSite(
    seed: number,
    salt: number,
    angleBase: number,
    minDist: number,
    maxDist: number
  ): THREE.Vector3 {
    let bestX = Math.cos(angleBase) * minDist;
    let bestZ = Math.sin(angleBase) * minDist;
    let bestH = -999;

    for (let attempt = 0; attempt < 36; attempt++) {
      const aJitter = (hashSeed(seed, salt + attempt * 3) - 0.5) * 0.9;
      const rFrac = hashSeed(seed, salt + attempt * 3 + 1);
      const ang = angleBase + aJitter;
      const dist = minDist + rFrac * (maxDist - minDist);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      const h = getTerrainHeight(x, z);
      if (h > 2.8 && h < 34) {
        return new THREE.Vector3(x, h, z);
      }
      if (h > bestH) {
        bestH = h;
        bestX = x;
        bestZ = z;
      }
    }

    return new THREE.Vector3(bestX, Math.max(1.5, bestH), bestZ);
  }

  private createPortalMesh(): {
    group: THREE.Group;
    vortexMesh: THREE.Mesh;
    runeRing: THREE.Mesh;
  } {
    const g = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b26,
      roughness: 0.78,
      metalness: 0.2,
      flatShading: true,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.7,
      roughness: 0.3,
      metalness: 0.65,
    });
    const vortexMat = new THREE.MeshBasicMaterial({
      color: 0x9333ea,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Bệ đá bậc thang
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.8, 0.9, 8), stoneMat);
    plinth.position.y = 0.45;
    g.add(plinth);

    // 2 trụ cổng hắc diện thạch cổ đại
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 9.4, 1.8), stoneMat);
      pillar.position.set(side * 3.6, 5.1, 0);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 8.2, 1.92), goldMat);
      trim.position.set(side * 2.95, 5.1, 0);
      g.add(pillar, trim);
    }

    // Xà ngang đỉnh cổng + chóp vương miện
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.8, 2.2), stoneMat);
    archTop.position.set(0, 10.2, 0);
    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), goldMat);
    crown.position.set(0, 12.1, 0);
    g.add(archTop, crown);

    // Vòng xoáy năng lượng tím-vàng ở giữa cổng
    const vortexMesh = new THREE.Mesh(new THREE.CircleGeometry(3.15, 24), vortexMat);
    vortexMesh.position.set(0, 5.2, 0);
    g.add(vortexMesh);

    const runeRing = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.16, 8, 28), goldMat);
    runeRing.position.set(0, 5.2, 0);
    g.add(runeRing);

    // Cột ánh sáng định vị cao vút để nhận diện Cổng Hầm Ngục từ xa (Additive, 0 PointLight)
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.4, 95, 10, 1, true), beaconMat);
    beacon.position.y = 52;
    g.add(beacon);

    return { group: g, vortexMesh, runeRing };
  }

  private buildSkyArenaMesh(): THREE.Group {
    const g = new THREE.Group();
    g.position.copy(DUNGEON_ARENA_CENTER);

    // Mặt sàn đá hắc diện thạch tròn bán kính 56m
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x18141c,
      roughness: 0.86,
      metalness: 0.15,
      flatShading: true,
    });
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(DUNGEON_ARENA_RADIUS, DUNGEON_ARENA_RADIUS + 4, 4.0, 32),
      floorMat
    );
    floor.position.y = -2.0;
    floor.receiveShadow = true;
    g.add(floor);

    // Các vòng cổ ngữ dung nham phát sáng trên mặt sàn (0 PointLight)
    const magmaMat = new THREE.MeshStandardMaterial({
      color: 0xff6b1a,
      emissive: 0xff4500,
      emissiveIntensity: 1.35,
      roughness: 0.3,
      metalness: 0.2,
    });
    for (const r of [14, 34, DUNGEON_ARENA_RADIUS - 1.5]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.55, r + 0.55, 48), magmaMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      g.add(ring);
    }

    // 8 Trụ đá cổ đại viền quanh đấu trường với rãnh dung nham phát sáng
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.84,
      metalness: 0.12,
      flatShading: true,
    });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const px = Math.cos(ang) * (DUNGEON_ARENA_RADIUS - 2.5);
      const pz = Math.sin(ang) * (DUNGEON_ARENA_RADIUS - 2.5);
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.8, 22, 7), pillarMat);
      pil.position.set(px, 11, pz);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), magmaMat);
      core.position.set(px, 23.2, pz);
      g.add(pil, core);
    }

    // Vòm năng lượng ngăn rơi khỏi đấu trường trên không
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0x7e22ce,
      transparent: true,
      opacity: 0.08,
      side: THREE.BackSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(DUNGEON_ARENA_RADIUS + 2, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      domeMat
    );
    g.add(dome);

    return g;
  }

  public getDungeonPortalMarkers(): DungeonPortalMarker[] {
    return this.portals.map((p) => ({
      id: p.id,
      name: p.name,
      x: p.position.x,
      z: p.position.z,
    }));
  }

  public findInteractableDungeon(playerPos: THREE.Vector3): DungeonHint | null {
    if (this.activeRun) return null;
    let best: DungeonPortalEntity | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.portals.length; i++) {
      const p = this.portals[i];
      const d = Math.hypot(p.position.x - playerPos.x, p.position.z - playerPos.z);
      if (d <= DUNGEON_INTERACT_RADIUS && d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (!best) return null;
    return {
      id: best.id,
      name: best.name,
      distance: Number(bestDist.toFixed(1)),
    };
  }

  public getDungeonModalSnapshot(
    dungeonId: string,
    dinos: DinoManager,
    playerPos: THREE.Vector3
  ): DungeonModalSnapshot | null {
    const portal = this.portals.find((p) => p.id === dungeonId);
    if (!portal) return null;

    const allies = dinos.getAlliedDinosNear(portal.position, DUNGEON_ALLY_GATHER_RADIUS, MAX_DUNGEON_ALLIED_DINOS);
    const riddenId = useGameStore.getState().ridingDinoId;
    const ridden = riddenId ? dinos.getDinoById(riddenId) : undefined;
    const names = allies.map((d) => `${d.displayName} (Lv ${d.level})`);
    if (ridden && !allies.some((a) => a.id === ridden.id) && names.length < MAX_DUNGEON_ALLIED_DINOS) {
      names.unshift(`${ridden.displayName} (Đang cưỡi)`);
    }

    const _dist = portal.position.distanceTo(playerPos);
    void _dist;

    return {
      dungeonId: portal.id,
      name: portal.name,
      subtitle: portal.subtitle,
      nearbyTamedCount: names.length,
      nearbyTamedNames: names,
      dungeonActive: this.activeRun !== null,
    };
  }

  public enterDungeon(
    dungeonId: string,
    dinos: DinoManager,
    _playerPos: THREE.Vector3,
    playerYaw: number
  ): { ok: true } | { ok: false; error: string } {
    if (this.activeRun) {
      return { ok: false, error: 'Đang có thử thách Hầm Ngục diễn ra!' };
    }
    const portal = this.portals.find((p) => p.id === dungeonId);
    if (!portal) {
      return { ok: false, error: 'Không tìm thấy Cổng Hầm Ngục này.' };
    }

    const store = useGameStore.getState();
    const nearbyAllies = dinos.getAlliedDinosNear(
      portal.position,
      DUNGEON_ALLY_GATHER_RADIUS,
      MAX_DUNGEON_ALLIED_DINOS
    );
    const alliedIds: string[] = [];
    const alliedReturnPos = new Map<string, THREE.Vector3>();

    const riddenId = store.ridingDinoId;
    if (riddenId) {
      const ridden = dinos.getDinoById(riddenId);
      if (ridden) {
        alliedIds.push(ridden.id);
        alliedReturnPos.set(ridden.id, ridden.position.clone());
      }
    }

    for (const d of nearbyAllies) {
      if (alliedIds.length >= MAX_DUNGEON_ALLIED_DINOS) break;
      if (alliedIds.includes(d.id)) continue;
      alliedIds.push(d.id);
      alliedReturnPos.set(d.id, d.position.clone());
    }

    // Dịch chuyển người chơi & đàn thú đồng minh vào Đấu trường Hầm Ngục (0, 320, 0)
    const entryPlayerPos = new THREE.Vector3(
      DUNGEON_ARENA_CENTER.x,
      DUNGEON_ARENA_FLOOR_Y + 0.1,
      DUNGEON_ARENA_CENTER.z + 32
    );

    const nonRiddenAllies = alliedIds.filter((id) => id !== riddenId);
    nonRiddenAllies.forEach((id, idx) => {
      const d = dinos.getDinoById(id);
      if (!d) return;
      const spreadAngle = ((idx - (nonRiddenAllies.length - 1) * 0.5) / Math.max(1, nonRiddenAllies.length)) * 1.4;
      const ax = DUNGEON_ARENA_CENTER.x + Math.sin(spreadAngle) * 18;
      const az = DUNGEON_ARENA_CENTER.z + 24 + Math.cos(spreadAngle) * 6;
      d.position.set(ax, DUNGEON_ARENA_FLOOR_Y, az);
      d.group.position.copy(d.position);
      d.yaw = Math.PI;
      d.group.rotation.y = Math.PI;
    });

    this.arenaGroup.visible = true;
    dinos.setDungeonArenaBounds({
      centerX: DUNGEON_ARENA_CENTER.x,
      centerZ: DUNGEON_ARENA_CENTER.z,
      floorY: DUNGEON_ARENA_FLOOR_Y,
      radius: DUNGEON_ARENA_RADIUS,
      alliedIds,
    });

    this.activeRun = {
      dungeonId: portal.id,
      dungeonName: portal.name,
      stage: 1,
      stageTitle: 'Tầng 1/3 • Vệ Binh Tinh Anh',
      timeRemainingSec: DUNGEON_TIME_LIMIT_SEC,
      returnPos: new THREE.Vector3(portal.position.x, portal.position.y + 1.0, portal.position.z + 8.5),
      returnYaw: playerYaw,
      alliedDinoIds: alliedIds,
      alliedReturnPos,
      allyAttackCooldowns: new Map(),
      enemies: [],
      stageTransitionTimer: 0,
      victoryExitTimer: 0,
      completed: false,
    };

    this.onTeleportPlayer?.(entryPlayerPos, 0);
    this.spawnStageWave(1);
    store.closeDungeonModal();
    soundManager.playSeismicRoar(DUNGEON_ARENA_CENTER);
    store.triggerSovereignAlert(
      `⚔️ BƯỚC VÀO ${portal.name.toUpperCase()}! Hạ gục 3 Tầng thử thách để đối đầu Titan Chúa Tể (150.000 HP)!`,
      6500
    );
    this.syncHudToStore();
    return { ok: true };
  }

  private spawnStageWave(stage: 1 | 2 | 3): void {
    const run = this.activeRun;
    if (!run) return;
    this.clearCurrentEnemies();
    run.stage = stage;

    if (stage === 1) {
      run.stageTitle = 'Tầng 1/3 • Vệ Binh Tinh Anh';
      const specs: Array<{ species: DinoSpecies; hp: number; dmg: number }> = [
        { species: 'rex', hp: 6500, dmg: 110 },
        { species: 'spinosaurus', hp: 6200, dmg: 105 },
        { species: 'allosaurus', hp: 4800, dmg: 85 },
        { species: 'yutyrannus', hp: 5200, dmg: 90 },
      ];
      specs.forEach((s, idx) => {
        const ang = (idx / specs.length) * Math.PI * 2 - Math.PI * 0.5;
        this.spawnDungeonEnemy(
          s.species,
          'normal',
          `[TINH ANH] ${DINO_SPECIES[s.species].name}`,
          false,
          80,
          s.hp,
          s.dmg,
          12.5,
          DUNGEON_ARENA_CENTER.x + Math.cos(ang) * 24,
          DUNGEON_ARENA_CENTER.z - 12 + Math.sin(ang) * 14
        );
      });
    } else if (stage === 2) {
      run.stageTitle = 'Tầng 2/3 • Quân Đoàn Alpha';
      const specs: Array<{ species: DinoSpecies; hp: number; dmg: number }> = [
        { species: 'rex', hp: 16000, dmg: 210 },
        { species: 'spinosaurus', hp: 15000, dmg: 195 },
        { species: 'carnotaurus', hp: 12000, dmg: 165 },
      ];
      specs.forEach((s, idx) => {
        const ang = (idx / specs.length) * Math.PI * 2;
        this.spawnDungeonEnemy(
          s.species,
          'alpha',
          `[ALPHA] ${DINO_SPECIES[s.species].name}`,
          false,
          110,
          s.hp,
          s.dmg,
          13.5,
          DUNGEON_ARENA_CENTER.x + Math.cos(ang) * 22,
          DUNGEON_ARENA_CENTER.z - 14 + Math.sin(ang) * 12
        );
      });
      useGameStore
        .getState()
        .triggerSovereignAlert(
          '🔥 TẦNG 2/3: QUÂN ĐOÀN ALPHA XUẤT HIỆN! Hạ hết chúng để đánh thức Titan Chúa Tể!',
          5500
        );
    } else {
      run.stageTitle = 'Tầng 3/3 • 👑 TITAN CHÚA TỂ (150.000 HP)';
      this.spawnDungeonEnemy(
        'apex_sovereign',
        'normal',
        '👑 Titan Chúa Tể (Apex Sovereign)',
        true,
        150,
        150000,
        550,
        14.0,
        DUNGEON_ARENA_CENTER.x,
        DUNGEON_ARENA_CENTER.z - 22
      );
      soundManager.playSeismicRoar(DUNGEON_ARENA_CENTER);
      useGameStore
        .getState()
        .triggerSovereignAlert(
          '👑 TRÙM CUỐI TẦNG 3: TITAN CHÚA TỂ (150.000 HP • KHÔNG THỂ THU PHỤC)! Nhảy hoặc Bay khi thấy vòng cam để né Gầm Địa Chấn!',
          8000
        );
    }
  }

  private spawnDungeonEnemy(
    species: DinoSpecies,
    variant: DinoVariant,
    name: string,
    isBoss: boolean,
    level: number,
    maxHp: number,
    damage: number,
    speed: number,
    x: number,
    z: number
  ): DungeonEnemy {
    this.enemySeq += 1;
    const rig = buildDinoMesh(species, variant);
    rig.group.position.set(x, DUNGEON_ARENA_FLOOR_Y, z);
    rig.group.rotation.y = 0;
    this.group.add(rig.group);

    const enemy: DungeonEnemy = {
      id: `dng-enemy-${this.enemySeq}`,
      species,
      variant,
      name,
      isBoss,
      level,
      hp: maxHp,
      maxHp,
      damage,
      speed,
      attackRange: isBoss ? Math.max(15, rig.colliderRadius + 6.5) : Math.max(5.5, rig.colliderRadius + 2.6),
      position: new THREE.Vector3(x, DUNGEON_ARENA_FLOOR_Y, z),
      yaw: 0,
      attackCooldown: 1.0,
      hitTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      seismicCooldown: isBoss ? 6.5 : 999,
      seismicTelegraphTimer: 0,
      isEnraged: false,
      enrageSummoned: false,
      rig,
    };

    this.activeRun?.enemies.push(enemy);
    return enemy;
  }

  private setBossEnrageVisuals(enemy: DungeonEnemy): void {
    enemy.rig.bodyPivot.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.userData?.isMagmaVein) {
        const mat = obj.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.color.setHex(0xff2a1f);
          mat.emissive.setHex(0xff1100);
          mat.emissiveIntensity = 2.1;
        } else if (mat instanceof THREE.MeshBasicMaterial) {
          mat.color.setHex(0xff1a1a);
          mat.opacity = 0.24;
        }
      }
    });
  }

  public retreatDungeon(dinos: DinoManager, reason?: string): void {
    if (!this.activeRun) return;
    const run = this.activeRun;
    const store = useGameStore.getState();

    // Đưa đàn thú đồng minh trở về bên ngoài cổng an toàn
    for (const id of run.alliedDinoIds) {
      const d = dinos.getDinoById(id);
      if (!d || d.aiState === 'dead') continue;
      const orig = run.alliedReturnPos.get(id);
      if (orig) {
        d.position.copy(orig);
        d.group.position.copy(orig);
      } else {
        d.position.copy(run.returnPos);
        d.group.position.copy(run.returnPos);
      }
    }

    const retPos = run.returnPos.clone();
    const retYaw = run.returnYaw;

    this.clearCurrentEnemies();
    this.activeRun = null;
    this.arenaGroup.visible = false;
    this.seismicWarnRing.visible = false;
    this.seismicWaveRing.visible = false;
    dinos.setDungeonArenaBounds(null);
    store.setActiveDungeonHud(null);
    this.onDungeonStateBroadcast?.(null);

    this.onTeleportPlayer?.(retPos, retYaw);
    if (reason) {
      store.pushNotice(reason, 'warning');
    }
  }

  private clearCurrentEnemies(): void {
    if (!this.activeRun) return;
    for (const e of this.activeRun.enemies) {
      this.group.remove(e.rig.group);
      disposeObjectGroup(e.rig.group);
    }
    this.activeRun.enemies = [];
  }

  private damageEnemy(enemy: DungeonEnemy, rawDamage: number, dinos: DinoManager): boolean {
    if (!this.activeRun || enemy.hp <= 0) return false;
    const dmg = Math.max(1, Math.round(rawDamage));
    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.hitTimer = 0.22;
    soundManager.playHitFlesh(dmg >= 120 || enemy.isBoss, enemy.position);

    if (enemy.hp <= 0) {
      this.group.remove(enemy.rig.group);
      disposeObjectGroup(enemy.rig.group);
      const idx = this.activeRun.enemies.indexOf(enemy);
      if (idx !== -1) this.activeRun.enemies.splice(idx, 1);

      if (enemy.isBoss) {
        this.handleDungeonVictory(dinos);
      } else if (this.activeRun.enemies.length === 0 && !this.activeRun.completed) {
        if (this.activeRun.stage < 3) {
          this.activeRun.stageTransitionTimer = 3.0;
          useGameStore
            .getState()
            .pushNotice(
              `✅ Đã quét sạch Tầng ${this.activeRun.stage}/3! Chuẩn bị tiến sang Tầng ${
                this.activeRun.stage + 1
              }/3 trong 3 giây...`,
              'levelup'
            );
        }
      }
    }
    return true;
  }

  private handleDungeonVictory(dinos: DinoManager): void {
    const run = this.activeRun;
    if (!run || run.completed) return;
    run.completed = true;
    run.victoryExitTimer = 4.5;
    this.clearCurrentEnemies();
    this.seismicWarnRing.visible = false;

    const store = useGameStore.getState();
    store.grantSovereignVictoryRewards(run.dungeonName);
    dinos.grantXpToAlliedDinos(run.alliedDinoIds, 25000);
    store.triggerSovereignAlert(
      `🏆 CHINH PHỤC ${run.dungeonName.toUpperCase()}! +50.000 XP, +25.000 XP Đàn Thú & Full Trang Bị Thần Thoại Chúa Tể!`,
      8000
    );
    this.onDungeonVictoryBroadcast?.(run.dungeonName);
  }

  public tryMeleeHit(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    reach: number,
    damage: number,
    dinos: DinoManager
  ): boolean {
    if (!this.activeRun || this.activeRun.enemies.length === 0) return false;
    let best: DungeonEnemy | null = null;
    let bestDist = Infinity;

    for (const e of this.activeRun.enemies) {
      if (e.hp <= 0) continue;
      const toEnemy = this._tmpVec1.set(
        e.position.x - origin.x,
        e.position.y + e.rig.actualHeight * 0.45 - origin.y,
        e.position.z - origin.z
      );
      const dist = toEnemy.length();
      const maxReach = reach + e.rig.colliderRadius + 2.4;
      if (dist > maxReach) continue;
      const dot = dist > 0.01 ? toEnemy.dot(dir) / dist : 1;
      if (dot < 0.35) continue;
      if (dist < bestDist) {
        bestDist = dist;
        best = e;
      }
    }

    if (!best) return false;
    return this.damageEnemy(best, damage, dinos);
  }

  public tryProjectileHit(
    point: THREE.Vector3,
    damage: number,
    hitRadius: number,
    dinos: DinoManager
  ): boolean {
    if (!this.activeRun || this.activeRun.enemies.length === 0) return false;
    for (const e of this.activeRun.enemies) {
      if (e.hp <= 0) continue;
      const dx = point.x - e.position.x;
      const dz = point.z - e.position.z;
      const dyOk = point.y >= e.position.y - 1.0 && point.y <= e.position.y + e.rig.actualHeight + 1.5;
      if (!dyOk) continue;
      const r = e.rig.colliderRadius + hitRadius + 1.0;
      if (dx * dx + dz * dz <= r * r) {
        return this.damageEnemy(e, damage, dinos);
      }
    }
    return false;
  }

  public tryMountCleave(
    pos: THREE.Vector3,
    yaw: number,
    radius: number,
    damage: number,
    dinos: DinoManager
  ): boolean {
    if (!this.activeRun || this.activeRun.enemies.length === 0) return false;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    let hitAny = false;
    const snapshot = [...this.activeRun.enemies];
    for (const e of snapshot) {
      if (e.hp <= 0) continue;
      const dx = e.position.x - pos.x;
      const dz = e.position.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > radius + e.rig.colliderRadius + 3.0) continue;
      const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
      if (dot >= 0.15) {
        this.damageEnemy(e, damage, dinos);
        hitAny = true;
      }
    }
    return hitAny;
  }

  public applyRemoteDungeonHit(damage: number, dinos: DinoManager): void {
    if (!this.activeRun || this.activeRun.enemies.length === 0) return;
    const target = this.activeRun.enemies.find((e) => e.isBoss) ?? this.activeRun.enemies[0];
    if (target) this.damageEnemy(target, damage, dinos);
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerDead: boolean,
    dinos: DinoManager,
    onDamagePlayer: (amount: number, attackerName: string) => void
  ): void {
    // Hoạt ảnh xoay nhẹ vòng xoáy của các Cổng Hầm Ngục trên thế giới
    for (let i = 0; i < this.portals.length; i++) {
      const p = this.portals[i];
      p.vortexMesh.rotation.z = elapsed * 0.85 + i;
      p.runeRing.rotation.z = -elapsed * 0.45 - i;
    }

    // Hoạt ảnh sóng xung kích Gầm Địa Chấn (Object Pool)
    if (this.seismicWaveAge < 0.72) {
      this.seismicWaveAge += dt;
      const t = Math.min(1, this.seismicWaveAge / 0.72);
      const r = 1.5 + t * (35 - 1.5);
      this.seismicWaveRing.visible = true;
      this.seismicWaveRing.position.set(
        this.seismicWaveOrigin.x,
        DUNGEON_ARENA_FLOOR_Y + 0.3,
        this.seismicWaveOrigin.z
      );
      this.seismicWaveRing.scale.setScalar(r);
      (this.seismicWaveRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.88;
      if (t >= 1) this.seismicWaveRing.visible = false;
    }
    this.seismicWarnRing.visible = false;

    const run = this.activeRun;
    if (!run) return;

    if (playerDead) {
      this.retreatDungeon(dinos, 'Bạn đã gục ngã trong Hầm Ngục! Đã đưa bạn và đàn thú trở về cổng an toàn.');
      return;
    }

    if (run.completed) {
      run.victoryExitTimer -= dt;
      if (run.victoryExitTimer <= 0) {
        this.retreatDungeon(dinos, '🏆 Đã hoàn thành Hầm Ngục Cổ Đại và quay về mặt đất!');
      }
      return;
    }

    run.timeRemainingSec -= dt;
    if (run.timeRemainingSec <= 0) {
      this.retreatDungeon(dinos, 'Hết thời gian thử thách Hầm Ngục! Đã đưa bạn trở về cổng.');
      return;
    }

    if (run.stageTransitionTimer > 0) {
      run.stageTransitionTimer -= dt;
      if (run.stageTransitionTimer <= 0 && run.stage < 3) {
        this.spawnStageWave((run.stage + 1) as 2 | 3);
      }
    }

    // 1. Đàn thú đồng minh trong Hầm Ngục tự động lao vào cắn quái / Titan Chúa Tể!
    const activeAllies: DinoEntity[] = [];
    for (const id of run.alliedDinoIds) {
      const d = dinos.getDinoById(id);
      if (d && d.tamed && d.aiState !== 'dead' && d.aiState !== 'ridden' && d.aiState !== 'shoulder') {
        activeAllies.push(d);
      }
    }

    const primaryEnemy = run.enemies.find((e) => e.isBoss) ?? run.enemies[0] ?? null;
    if (primaryEnemy) {
      for (const ally of activeAllies) {
        const cd = Math.max(0, (run.allyAttackCooldowns.get(ally.id) ?? 0) - dt);
        run.allyAttackCooldowns.set(ally.id, cd);
        const dx = primaryEnemy.position.x - ally.position.x;
        const dz = primaryEnemy.position.z - ally.position.z;
        const dist = Math.hypot(dx, dz);
        const reach = ally.colliderRadius + primaryEnemy.rig.colliderRadius + 3.2;
        if (dist > reach) {
          const cfg = DINO_SPECIES[ally.species];
          const spd = Math.max(8, cfg.runSpeed * 0.78);
          ally.position.x += (dx / Math.max(0.01, dist)) * spd * dt;
          ally.position.z += (dz / Math.max(0.01, dist)) * spd * dt;
          ally.position.y = DUNGEON_ARENA_FLOOR_Y;
          ally.yaw = Math.atan2(dx, dz);
          ally.group.position.copy(ally.position);
          ally.group.rotation.y = ally.yaw;
        } else if (cd <= 0) {
          const cfg = DINO_SPECIES[ally.species];
          const saddleBonus =
            ally.hasSaddle && ally.equippedSaddle
              ? ITEMS[ally.equippedSaddle]?.mountDamageBonus ?? 0
              : 0;
          const dmg = Math.round(
            Math.max(18, cfg.riddenDamage) *
              (1 + (ally.level - 1) * 0.025) *
              (1 + saddleBonus)
          );
          ally.attackAnimTimer = 0.35;
          ally.lastCombatTime = elapsed;
          run.allyAttackCooldowns.set(ally.id, 1.05);
          this.damageEnemy(primaryEnemy, dmg, dinos);
        }
      }
    }

    // 2. AI Quái Hầm Ngục & Trùm Cuối Titan Chúa Tể (150.000 HP)
    for (let i = run.enemies.length - 1; i >= 0; i--) {
      const e = run.enemies[i];
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      e.hitTimer = Math.max(0, e.hitTimer - dt);

      // Phase 2 Cuồng Nộ & Gầm Địa Chấn cho Titan Chúa Tể
      if (e.isBoss) {
        if (!e.isEnraged && e.hp < e.maxHp * 0.5) {
          e.isEnraged = true;
          this.setBossEnrageVisuals(e);
          soundManager.playSeismicRoar(e.position);
          useGameStore
            .getState()
            .triggerSovereignAlert(
              '🔥 TITAN CHÚA TỂ CUỒNG NỘ (HP < 50%)! Gầm Địa Chấn rút xuống 10s & triệu hồi 2 Quái Alpha!',
              7000
            );
          if (!e.enrageSummoned) {
            e.enrageSummoned = true;
            this.spawnDungeonEnemy(
              'rex',
              'alpha',
              '[ALPHA] Hộ Vệ Chúa Tể',
              false,
              120,
              14000,
              210,
              13.5,
              DUNGEON_ARENA_CENTER.x - 18,
              DUNGEON_ARENA_CENTER.z - 8
            );
            this.spawnDungeonEnemy(
              'carnotaurus',
              'alpha',
              '[ALPHA] Sát Thủ Dung Nham',
              false,
              120,
              11000,
              175,
              14.5,
              DUNGEON_ARENA_CENTER.x + 18,
              DUNGEON_ARENA_CENTER.z - 8
            );
          }
        }

        e.seismicCooldown = Math.max(0, e.seismicCooldown - dt);
        if (e.seismicTelegraphTimer > 0) {
          e.seismicTelegraphTimer -= dt;
          this.seismicWarnRing.visible = true;
          this.seismicWarnRing.position.set(e.position.x, DUNGEON_ARENA_FLOOR_Y + 0.25, e.position.z);
          this.seismicWarnRing.scale.setScalar(0.94 + Math.sin(elapsed * 22) * 0.06);
          if (e.rig.headPivot) e.rig.headPivot.rotation.x = -0.45;
          if (e.rig.jawPivot) e.rig.jawPivot.rotation.x = 0.55;
          if (e.seismicTelegraphTimer <= 0) {
            e.seismicTelegraphTimer = 0;
            e.seismicCooldown = e.isEnraged ? 10.0 : 14.0;
            this.triggerBossSeismicRoar(e, activeAllies, elapsed);
          }
          continue;
        } else if (e.seismicCooldown <= 0) {
          e.seismicTelegraphTimer = 1.5;
          soundManager.playSeismicRoar(e.position);
          useGameStore
            .getState()
            .pushNotice(
              '⚠️ TITAN CHÚA TỂ SẮP GẦM ĐỊA CHẤN (1.5s)! NHẢY LÊN HOẶC BAY ĐỂ NÉ!',
              'warning'
            );
          continue;
        }
      }

      // Chọn mục tiêu gần nhất giữa người chơi & đàn thú đồng minh
      let targetPos = playerPos;
      let targetAlly: DinoEntity | null = null;
      let bestDist = Math.hypot(playerPos.x - e.position.x, playerPos.z - e.position.z);

      for (const ally of activeAllies) {
        const dAlly = Math.hypot(ally.position.x - e.position.x, ally.position.z - e.position.z);
        if (dAlly < bestDist * 0.85) {
          bestDist = dAlly;
          targetAlly = ally;
          targetPos = ally.position;
        }
      }

      const dx = targetPos.x - e.position.x;
      const dz = targetPos.z - e.position.z;
      const dist = Math.hypot(dx, dz);
      const targetYaw = Math.atan2(dx, dz);
      e.yaw = targetYaw;

      let moved = false;
      if (dist > e.attackRange) {
        e.position.x += (dx / Math.max(0.01, dist)) * e.speed * dt;
        e.position.z += (dz / Math.max(0.01, dist)) * e.speed * dt;
        // Giữ quái trong đấu trường
        const r = Math.hypot(
          e.position.x - DUNGEON_ARENA_CENTER.x,
          e.position.z - DUNGEON_ARENA_CENTER.z
        );
        const lim = DUNGEON_ARENA_RADIUS - 3;
        if (r > lim && r > 0.01) {
          e.position.x = DUNGEON_ARENA_CENTER.x + ((e.position.x - DUNGEON_ARENA_CENTER.x) / r) * lim;
          e.position.z = DUNGEON_ARENA_CENTER.z + ((e.position.z - DUNGEON_ARENA_CENTER.z) / r) * lim;
        }
        moved = true;
      } else if (e.attackCooldown <= 0) {
        e.attackCooldown = e.isBoss ? 1.45 : 1.3;
        soundManager.playDinoVocal(e.species, 'bite', {
          isAlpha: e.variant === 'alpha' || e.isBoss,
          pos: e.position,
        });
        if (targetAlly) {
          const dmg = targetAlly.hasSaddle
            ? dinos.applySaddleArmorMitigation(targetAlly, e.damage).finalDamage
            : e.damage;
          targetAlly.hp = Math.max(0, targetAlly.hp - dmg);
          targetAlly.hitTimer = 0.28;
          targetAlly.lastCombatTime = elapsed;
          if (targetAlly.hp <= 0) {
            targetAlly.aiState = 'dead';
            useGameStore
              .getState()
              .pushNotice(`${targetAlly.displayName} đã gục ngã trong Hầm Ngục!`, 'warning');
          }
        } else {
          onDamagePlayer(e.damage, e.name);
        }
      }

      e.rig.group.position.set(e.position.x, DUNGEON_ARENA_FLOOR_Y, e.position.z);
      e.rig.group.rotation.y = e.yaw;
      if (moved) {
        e.walkPhase += dt * (e.isBoss ? 4.2 : 7.5);
        for (let l = 0; l < e.rig.legs.length; l++) {
          e.rig.legs[l].rotation.x = Math.sin(e.walkPhase + (l % 2 === 0 ? 0 : Math.PI)) * 0.48;
        }
      }
      if (e.rig.headPivot && e.seismicTelegraphTimer <= 0) {
        e.rig.headPivot.rotation.x = Math.sin(elapsed * 2.2) * 0.06;
      }
      if (e.rig.jawPivot && e.seismicTelegraphTimer <= 0) {
        e.rig.jawPivot.rotation.x = e.attackCooldown > 1.0 ? 0.38 : 0.04;
      }
    }

    this.hudSyncAcc += dt;
    if (this.hudSyncAcc >= 0.16) {
      this.hudSyncAcc = 0;
      this.syncHudToStore();
    }
  }

  private triggerBossSeismicRoar(
    boss: DungeonEnemy,
    activeAllies: DinoEntity[],
    elapsed: number
  ): void {
    const radius = 35;
    this.seismicWaveOrigin.copy(boss.position);
    this.seismicWaveAge = 0;
    this.seismicWaveRing.visible = true;
    this.seismicWaveRing.position.set(boss.position.x, DUNGEON_ARENA_FLOOR_Y + 0.3, boss.position.z);
    this.seismicWaveRing.scale.setScalar(1.5);
    soundManager.playSeismicShockwave(boss.position);

    this.onSeismicShockwave?.(
      boss.position,
      radius,
      420,
      2.0,
      1.25,
      `${boss.name} (Gầm Địa Chấn)`
    );

    for (const ally of activeAllies) {
      if (ally.isFlying) continue;
      const d = Math.hypot(ally.position.x - boss.position.x, ally.position.z - boss.position.z);
      if (d > radius) continue;
      const armor = ally.hasSaddle && ally.equippedSaddle ? ITEMS[ally.equippedSaddle]?.armor ?? 0 : 0;
      const dmg = Math.max(25, Math.round(420 * (100 / (100 + armor * 2.2))));
      ally.hp = Math.max(0, ally.hp - dmg);
      ally.hitTimer = 0.35;
      ally.lastCombatTime = elapsed;
      if (ally.hp <= 0) {
        ally.aiState = 'dead';
        useGameStore
          .getState()
          .pushNotice(`${ally.displayName} đã gục ngã trước Gầm Địa Chấn!`, 'warning');
      }
    }
  }

  private syncHudToStore(): void {
    const run = this.activeRun;
    if (!run) {
      useGameStore.getState().setActiveDungeonHud(null);
      return;
    }
    const boss = run.enemies.find((e) => e.isBoss);
    const totalHp = boss
      ? Math.ceil(boss.hp)
      : run.enemies.reduce((sum, e) => sum + Math.ceil(e.hp), 0);
    const totalMaxHp = boss
      ? boss.maxHp
      : Math.max(1, run.enemies.reduce((sum, e) => sum + e.maxHp, 0));

    const hud: ActiveDungeonHudState = {
      dungeonId: run.dungeonId,
      dungeonName: run.dungeonName,
      stage: run.stage,
      stageTitle: run.stageTitle,
      enemiesRemaining: run.enemies.length,
      bossName: boss ? boss.name : null,
      bossHp: totalHp,
      bossMaxHp: totalMaxHp,
      isBossEnraged: Boolean(boss?.isEnraged),
      seismicWarning: boss && boss.seismicTelegraphTimer > 0
        ? '⚠️ SẮP GẦM ĐỊA CHẤN (35m)! NHẢY LÊN HOẶC BAY ĐỂ NÉ!'
        : null,
      timeRemainingSec: Math.max(0, Math.ceil(run.timeRemainingSec)),
      alliedDinoCount: run.alliedDinoIds.length,
    };

    useGameStore.getState().setActiveDungeonHud(hud);
    this.onDungeonStateBroadcast?.(hud);
  }

  public dispose(): void {
    this.clearCurrentEnemies();
    for (const p of this.portals) {
      this.group.remove(p.group);
      disposeObjectGroup(p.group);
    }
    this.portals = [];
    this.group.remove(this.arenaGroup);
    disposeObjectGroup(this.arenaGroup);
    this.group.remove(this.seismicWarnRing);
    this.seismicWarnRing.geometry.dispose();
    (this.seismicWarnRing.material as THREE.Material).dispose();
    this.group.remove(this.seismicWaveRing);
    this.seismicWaveRing.geometry.dispose();
    (this.seismicWaveRing.material as THREE.Material).dispose();
  }
}

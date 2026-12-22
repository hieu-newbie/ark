import * as THREE from 'three';
import { DINO_SPECIES } from '../data/dinos';
import { ITEMS } from '../data/items';
import { countItemInList, nextItemUid, useGameStore } from '../store/gameStore';
import {
  ActiveBossHudState,
  BossConfigSummary,
  BossId,
  ItemId,
  ObeliskColor,
  ObeliskHint,
  ObeliskMarker,
  ObeliskModalSnapshot,
} from '../types/game';
import { getBiomeAt, getTerrainHeight } from './BiomeSystem';
import { DinoEntity, DinoManager } from './DinoManager';
import { soundManager } from './SoundManager';
import { disposeObjectGroup } from './ToolMeshFactory';
import { getWorldSeed } from './WorldGenerator';

export const MAX_BOSS_ALLIED_DINOS = 10;
const OBELISK_INTERACT_RADIUS = 9.5;
const OBELISK_ALLY_GATHER_RADIUS = 60;
const ARENA_RADIUS = 64;
const BOSS_FIGHT_DURATION_SEC = 720; // 12 phút

export const BOSS_CONFIGS: Record<BossId, BossConfigSummary> = {
  broodmother: {
    id: 'broodmother',
    name: 'Broodmother Lysrix',
    title: 'Nhện Chúa Cổ Đại',
    obeliskColor: 'green',
    requiredLevel: 30,
    maxHp: 28000,
    description:
      'Chúa tể hang động khổng lồ với nọc độc cực mạnh, liên tục gọi bầy nhện con tấn công và phun tơ trói làm chậm tốc độ di chuyển.',
    abilitySummary: 'Triệu hồi Nhện Con • Phun Tơ Làm Chậm -50% Tốc độ',
    tributes: [
      { itemId: 'alpha_trophy', amount: 2 },
      { itemId: 'poison_narcotic', amount: 15 },
      { itemId: 'metal_ingot', amount: 25 },
    ],
    rewardSummary: 'Giáp Tek + 15 Ngọc trai đen + 3 Thuốc x10 + Cúp Nhện Chúa',
    xpReward: 4500,
    trophyItemId: 'broodmother_trophy',
  },
  megapithecus: {
    id: 'megapithecus',
    name: 'Megapithecus',
    title: 'Khỉ Đột Khổng Lồ',
    obeliskColor: 'blue',
    requiredLevel: 40,
    maxHp: 42000,
    description:
      'Quái thú linh trưởng vùng băng giá sở hữu sức mạnh kinh hoàng, chuyên ném tảng đá khổng lồ gây sát thương diện rộng và hất văng cả đàn khủng long.',
    abilitySummary: 'Ném Tảng Đá Diện Rộng (10m) • Đập Đất Chấn Động',
    tributes: [
      { itemId: 'alpha_trophy', amount: 3 },
      { itemId: 'black_pearl', amount: 12 },
      { itemId: 'metal_ingot', amount: 35 },
    ],
    rewardSummary: 'Súng Tek Plasma + 25 Ngọc trai đen + 4 Thuốc x10 + Cúp Khỉ Đột',
    xpReward: 7500,
    trophyItemId: 'megapithecus_trophy',
  },
  dragon: {
    id: 'dragon',
    name: 'Dragon',
    title: 'Rồng Lửa Tối Thượng',
    obeliskColor: 'red',
    requiredLevel: 50,
    maxHp: 65000,
    description:
      'Thử thách tối thượng của ARK Pocket 3D. Rồng Lửa khổng lồ luân phiên hạ cánh giao chiến cận chiến và bay lượn trên bầu trời phun cầu lửa thiêu đốt diện rộng.',
    abilitySummary: 'Bay Lượn Không Trung • Phun Lửa Thiêu Đốt Vùng Đất',
    tributes: [
      { itemId: 'alpha_trophy', amount: 5 },
      { itemId: 'black_pearl', amount: 20 },
      { itemId: 'metal_ingot', amount: 50 },
      { itemId: 'gunpowder', amount: 20 },
    ],
    rewardSummary: 'Giáp Tek + Súng Tek + Yên Rồng + 40 Ngọc đen + Cúp Rồng Lửa',
    xpReward: 12000,
    trophyItemId: 'dragon_trophy',
  },
};

export const BOSS_ORDER: BossId[] = ['broodmother', 'megapithecus', 'dragon'];

interface ObeliskEntity {
  id: string;
  color: ObeliskColor;
  name: string;
  colorHex: string;
  colorNum: number;
  nativeBossId: BossId;
  position: THREE.Vector3;
  group: THREE.Group;
  spireGroup: THREE.Group;
  ringOuter: THREE.Mesh;
  ringInner: THREE.Mesh;
}

interface BossMinion {
  id: string;
  position: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  attackCooldown: number;
  hitTimer: number;
  group: THREE.Group;
  legs: THREE.Object3D[];
}

interface BossProjectile {
  kind: 'web' | 'boulder' | 'fireball';
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  splashRadius: number;
  life: number;
  mesh: THREE.Group;
}

interface FireZone {
  position: THREE.Vector3;
  radius: number;
  remaining: number;
  tickAcc: number;
  mesh: THREE.Mesh;
}

interface ShockwaveFx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface ActiveBossState {
  bossId: BossId;
  obeliskId: string;
  arenaCenter: THREE.Vector3;
  position: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  radius: number;
  height: number;
  meleeCooldown: number;
  specialCooldown: number;
  summonCooldown: number;
  phaseTimer: number;
  isFlying: boolean;
  orbitAngle: number;
  hitTimer: number;
  abilityWarning: string | null;
  warningTimer: number;
  timeRemainingSec: number;
  alliedDinoIds: string[];
  allyAttackCooldowns: Map<string, number>;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  limbs: THREE.Object3D[];
  wings?: [THREE.Object3D, THREE.Object3D];
  arenaDome: THREE.Mesh;
}

function hashSeed(seed: number, salt: number): number {
  let h = (Math.imul(seed | 0, 1597334677) ^ Math.imul(salt | 0, 374761393)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Hệ thống 3 Tháp Obelisk Khổng Lồ (Đỏ, Xanh dương, Xanh lá) & Đấu Trường Trùm Cuối (Boss Arenas):
 * - Sinh xác định theo World Seed trên 3 hòn đảo lớn của quần đảo vô hạn.
 * - Cho phép dẫn theo tối đa 10 thú đã thuần hóa chiến đấu cùng người chơi.
 * - Hỗ trợ nhận sát thương từ vũ khí cận chiến, súng/cung/Tek, thú cưỡi và đàn thú AI.
 */
export class ObeliskBossManager {
  public readonly group = new THREE.Group();

  private obelisks: ObeliskEntity[] = [];
  private activeBoss: ActiveBossState | null = null;
  private minions: BossMinion[] = [];
  private projectiles: BossProjectile[] = [];
  private fireZones: FireZone[] = [];
  private shockwaves: ShockwaveFx[] = [];
  private minionSeq = 0;
  private hudSyncAcc = 0;

  // Hiệu ứng làm chậm khi trúng tơ của Broodmother
  private playerWebSlowSec = 0;

  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpVec2 = new THREE.Vector3();

  constructor() {
    this.rebuildObelisksForSeed(getWorldSeed());
  }

  public getPlayerSpeedMultiplier(): number {
    return this.playerWebSlowSec > 0 ? 0.5 : 1.0;
  }

  public isBossFightActive(): boolean {
    return this.activeBoss !== null;
  }

  private findIslandObeliskSpot(
    seed: number,
    salt: number,
    baseAngle: number,
    minRadius: number,
    maxRadius: number,
    preferredBiome?: 'snow' | 'desert' | 'jungle'
  ): { x: number; y: number; z: number } {
    let fallback: { x: number; y: number; z: number } | null = null;
    const jitter = (hashSeed(seed, salt) - 0.5) * 0.7;

    for (let step = 0; step < 90; step++) {
      const t = step / 90;
      const dist = minRadius + (maxRadius - minRadius) * ((t * 1.37) % 1);
      const ang = baseAngle + jitter + ((step % 15) - 7) * 0.14;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      const y = getTerrainHeight(x, z);
      const biome = getBiomeAt(x, z);
      if (biome === 'ocean' || y < 2.2 || y > 30) continue;

      // Đảm bảo vùng phẳng tương đối đủ đặt bệ tháp (kiểm tra 4 điểm xung quanh)
      const h1 = getTerrainHeight(x + 8, z);
      const h2 = getTerrainHeight(x - 8, z);
      const h3 = getTerrainHeight(x, z + 8);
      const h4 = getTerrainHeight(x, z - 8);
      if (Math.min(h1, h2, h3, h4) < 0.8) continue;

      // Tránh đặt đè sát tháp Obelisk khác
      const tooClose = this.obelisks.some(
        (ob) => Math.hypot(ob.position.x - x, ob.position.z - z) < 220
      );
      if (tooClose) continue;

      if (!fallback) fallback = { x, y, z };
      if (!preferredBiome || biome === preferredBiome) {
        return { x, y, z };
      }
    }

    if (fallback) return fallback;
    // Dự phòng chắc chắn trên Đảo Khởi Đầu
    const fx = Math.cos(baseAngle) * 145;
    const fz = Math.sin(baseAngle) * 145;
    return { x: fx, y: Math.max(2.0, getTerrainHeight(fx, fz)), z: fz };
  }

  private buildObeliskMesh(
    colorNum: number
  ): {
    group: THREE.Group;
    spireGroup: THREE.Group;
    ringOuter: THREE.Mesh;
    ringInner: THREE.Mesh;
  } {
    const group = new THREE.Group();

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.86,
      metalness: 0.25,
      flatShading: true,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.65,
      flatShading: true,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: colorNum,
      emissive: colorNum,
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.2,
      flatShading: true,
    });

    // 1. Bệ Đá Bậc Thang & Bàn Triệu Hồi Trung Tâm (bán kính 11.5m)
    const platBase = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 13.4, 2.2, 12), stoneMat);
    platBase.position.y = -0.35;
    const platTop = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 10.6, 0.7, 12), darkMetalMat);
    platTop.position.y = 0.95;

    const terminalPedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.55, 2.2, 8), darkMetalMat);
    terminalPedestal.position.y = 2.15;
    const terminalCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), glowMat);
    terminalCrystal.position.y = 3.85;

    // 3 trụ nghiêng cổ đại bao quanh sân đấu
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 8.5, 1.8), stoneMat);
      pylon.position.set(Math.cos(a) * 9.2, 4.4, Math.sin(a) * 9.2);
      pylon.rotation.y = -a;
      pylon.rotation.z = 0.22;
      group.add(pylon);
    }

    // 2. Vòng Năng Lượng Xoay Tròn trên nền Terminal
    const ringOuter = new THREE.Mesh(
      new THREE.RingGeometry(7.2, 8.2, 28),
      new THREE.MeshBasicMaterial({
        color: colorNum,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    ringOuter.rotation.x = -Math.PI / 2;
    ringOuter.position.y = 1.36;

    const ringInner = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 3.4, 24),
      new THREE.MeshBasicMaterial({
        color: colorNum,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    ringInner.rotation.x = -Math.PI / 2;
    ringInner.position.y = 1.38;

    // 3. Tháp Obelisk Khổng Lồ Bay Lơ Lửng (~92m cao, nhìn thấy từ rất xa trên đại dương!)
    const spireGroup = new THREE.Group();
    spireGroup.position.y = 22;

    const upperSpire = new THREE.Mesh(new THREE.ConeGeometry(4.8, 56, 4), darkMetalMat);
    upperSpire.position.y = 36;
    const lowerSpire = new THREE.Mesh(new THREE.ConeGeometry(4.8, 18, 4), darkMetalMat);
    lowerSpire.rotation.x = Math.PI;
    lowerSpire.position.y = -1;

    // 3 cánh thép vây dọc thân tháp đặc trưng ARK
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 34, 4.2), stoneMat);
      fin.position.set(Math.cos(a) * 4.4, 18, Math.sin(a) * 4.4);
      fin.rotation.y = -a;
      spireGroup.add(fin);
    }

    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(3.5, 0), glowMat);
    coreGem.scale.set(0.9, 2.2, 0.9);
    coreGem.position.y = 10;

    // Tia sáng dọc nối từ Bàn Triệu Hồi lên Tháp & vút lên trời
    const beamGeom = new THREE.CylinderGeometry(1.2, 2.4, 175, 10, 1, true);
    beamGeom.translate(0, 87.5, 0);
    const beamMesh = new THREE.Mesh(
      beamGeom,
      new THREE.MeshBasicMaterial({
        color: colorNum,
        transparent: true,
        opacity: 0.19,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    beamMesh.frustumCulled = false;

    spireGroup.add(upperSpire, lowerSpire, coreGem);
    group.add(platBase, platTop, terminalPedestal, terminalCrystal, ringOuter, ringInner, spireGroup, beamMesh);
    return { group, spireGroup, ringOuter, ringInner };
  }

  public rebuildObelisksForSeed(worldSeed: number): void {
    this.cleanupActiveBoss();
    for (const ob of this.obelisks) {
      this.group.remove(ob.group);
      disposeObjectGroup(ob.group);
    }
    this.obelisks = [];

    const specs: Array<{
      id: string;
      color: ObeliskColor;
      name: string;
      colorHex: string;
      colorNum: number;
      nativeBossId: BossId;
      baseAngle: number;
      minR: number;
      maxR: number;
      preferredBiome: 'jungle' | 'snow' | 'desert';
      salt: number;
    }> = [
      {
        id: 'obelisk-green',
        color: 'green',
        name: 'Tháp Obelisk Xanh Lá',
        colorHex: '#22c55e',
        colorNum: 0x22c55e,
        nativeBossId: 'broodmother',
        baseAngle: 0.62, // Đông Nam - dễ nhìn thấy sớm trên Đảo Khởi Đầu / vùng rừng
        minR: 135,
        maxR: 280,
        preferredBiome: 'jungle',
        salt: 101,
      },
      {
        id: 'obelisk-blue',
        color: 'blue',
        name: 'Tháp Obelisk Xanh Dương',
        colorHex: '#38bdf8',
        colorNum: 0x38bdf8,
        nativeBossId: 'megapithecus',
        baseAngle: -1.55, // Phía Bắc - Vùng Tuyết / Đảo băng phía Bắc
        minR: 210,
        maxR: 620,
        preferredBiome: 'snow',
        salt: 202,
      },
      {
        id: 'obelisk-red',
        color: 'red',
        name: 'Tháp Obelisk Đỏ',
        colorHex: '#ef4444',
        colorNum: 0xef4444,
        nativeBossId: 'dragon',
        baseAngle: 3.05, // Phía Tây - Sa mạc & Núi Lửa / Đảo núi lửa phía Tây
        minR: 220,
        maxR: 660,
        preferredBiome: 'desert',
        salt: 303,
      },
    ];

    for (const s of specs) {
      const spot = this.findIslandObeliskSpot(
        worldSeed,
        s.salt,
        s.baseAngle,
        s.minR,
        s.maxR,
        s.preferredBiome
      );
      const built = this.buildObeliskMesh(s.colorNum);
      built.group.position.set(spot.x, spot.y, spot.z);
      this.group.add(built.group);

      this.obelisks.push({
        id: s.id,
        color: s.color,
        name: s.name,
        colorHex: s.colorHex,
        colorNum: s.colorNum,
        nativeBossId: s.nativeBossId,
        position: new THREE.Vector3(spot.x, spot.y, spot.z),
        group: built.group,
        spireGroup: built.spireGroup,
        ringOuter: built.ringOuter,
        ringInner: built.ringInner,
      });
    }
  }

  public getObeliskMarkers(): ObeliskMarker[] {
    return this.obelisks.map((ob) => ({
      id: ob.id,
      color: ob.color,
      name: ob.name,
      colorHex: ob.colorHex,
      nativeBossId: ob.nativeBossId,
      x: ob.position.x,
      z: ob.position.z,
    }));
  }

  public findNearestObelisk(playerPos: THREE.Vector3, dinos: DinoManager): ObeliskHint | null {
    if (this.activeBoss) return null;
    let best: ObeliskEntity | null = null;
    let bestDist = OBELISK_INTERACT_RADIUS;
    for (const ob of this.obelisks) {
      const d = Math.hypot(ob.position.x - playerPos.x, ob.position.z - playerPos.z);
      if (d <= bestDist) {
        bestDist = d;
        best = ob;
      }
    }
    if (!best) return null;
    const allies = this.getEligibleTamedDinos(best.position, dinos);
    return {
      id: best.id,
      color: best.color,
      name: best.name,
      colorHex: best.colorHex,
      nativeBossId: best.nativeBossId,
      distance: Math.round(bestDist),
      nearbyTamedCount: allies.length,
    };
  }

  public getEligibleTamedDinos(centerPos: THREE.Vector3, dinos: DinoManager): DinoEntity[] {
    return dinos.getOwnedCombatDinosNear(centerPos, OBELISK_ALLY_GATHER_RADIUS, MAX_BOSS_ALLIED_DINOS);
  }

  public getObeliskModalSnapshot(obeliskId: string, dinos: DinoManager): ObeliskModalSnapshot | null {
    const ob = this.obelisks.find((o) => o.id === obeliskId);
    if (!ob) return null;
    const allies = this.getEligibleTamedDinos(ob.position, dinos);
    return {
      obeliskId: ob.id,
      obeliskColor: ob.color,
      obeliskName: ob.name,
      colorHex: ob.colorHex,
      nativeBossId: ob.nativeBossId,
      nearbyTamedCount: allies.length,
      nearbyTamedNames: allies.map((d) => `${d.displayName} (Lv ${d.level})`),
      bossActive: this.activeBoss !== null,
    };
  }

  // === DỰNG MÔ HÌNH 3D CHO 3 BOSS KHỔNG LỒ ===

  private buildBossMesh(bossId: BossId): {
    group: THREE.Group;
    bodyPivot: THREE.Group;
    limbs: THREE.Object3D[];
    wings?: [THREE.Object3D, THREE.Object3D];
    radius: number;
    height: number;
  } {
    const group = new THREE.Group();
    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);
    const limbs: THREE.Object3D[] = [];

    if (bossId === 'broodmother') {
      // Broodmother Lysrix — Nhện Chúa khổng lồ (~10m ngang, bụng ngọc lục bảo phát sáng + 8 chân)
      const carapaceMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.72,
        metalness: 0.25,
      });
      const venomMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x16a34a,
        emissiveIntensity: 0.85,
        roughness: 0.35,
      });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

      const abdomen = new THREE.Mesh(new THREE.SphereGeometry(3.4, 14, 12), carapaceMat);
      abdomen.scale.set(1.05, 0.88, 1.38);
      abdomen.position.set(0, 3.6, -2.9);

      const venomGlow = new THREE.Mesh(new THREE.SphereGeometry(2.55, 12, 10), venomMat);
      venomGlow.scale.set(0.95, 0.72, 1.18);
      venomGlow.position.set(0, 4.15, -3.4);

      const thorax = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 10), carapaceMat);
      thorax.scale.set(1.05, 0.85, 1.12);
      thorax.position.set(0, 3.1, 1.35);

      const head = new THREE.Mesh(new THREE.SphereGeometry(1.45, 10, 8), carapaceMat);
      head.position.set(0, 2.85, 3.35);

      for (const ex of [-0.65, -0.25, 0.25, 0.65]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), eyeMat);
        eye.position.set(ex, 3.25, 4.55);
        bodyPivot.add(eye);
      }
      for (const fx of [-0.65, 0.65]) {
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.5, 6), venomMat);
        fang.position.set(fx, 1.85, 4.35);
        fang.rotation.x = Math.PI + 0.3;
        bodyPivot.add(fang);
      }

      // 8 chân nhện khổng lồ 2 đốt có hoạt ảnh bò
      for (let i = 0; i < 8; i++) {
        const side = i < 4 ? -1 : 1;
        const row = i % 4;
        const zOff = 2.2 - row * 1.45;
        const pivot = new THREE.Group();
        pivot.position.set(side * 1.65, 3.1, zOff);

        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 4.2, 6), carapaceMat);
        upper.position.set(side * 1.75, 0.9, 0);
        upper.rotation.z = -side * 1.1;

        const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 5.2, 6), carapaceMat);
        lower.position.set(side * 3.85, -1.2, 0);
        lower.rotation.z = side * 0.28;

        const kneeGlow = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 6), venomMat);
        kneeGlow.position.set(side * 3.4, 1.65, 0);

        pivot.add(upper, lower, kneeGlow);
        bodyPivot.add(pivot);
        limbs.push(pivot);
      }

      bodyPivot.add(abdomen, venomGlow, thorax, head);
      return { group, bodyPivot, limbs, radius: 5.2, height: 6.2 };
    }

    if (bossId === 'megapithecus') {
      // Megapithecus — Khỉ Đột Khổng Lồ vùng tuyết (~10.5m cao, vai băng giáp)
      const furMat = new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        roughness: 0.88,
        metalness: 0.05,
      });
      const darkFurMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.86,
        metalness: 0.1,
      });
      const iceArmorMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.65,
        roughness: 0.3,
        metalness: 0.4,
      });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });

      const torso = new THREE.Mesh(new THREE.SphereGeometry(3.2, 14, 12), furMat);
      torso.scale.set(1.22, 1.32, 0.95);
      torso.position.set(0, 5.6, 0);

      const chest = new THREE.Mesh(new THREE.SphereGeometry(2.5, 12, 10), darkFurMat);
      chest.scale.set(1.15, 1.0, 0.72);
      chest.position.set(0, 5.5, 1.35);

      const head = new THREE.Mesh(new THREE.SphereGeometry(1.75, 12, 10), darkFurMat);
      head.position.set(0, 9.2, 1.05);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 1.05), iceArmorMat);
      brow.position.set(0, 9.8, 2.25);

      for (const ex of [-0.58, 0.58]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), eyeMat);
        eye.position.set(ex, 9.35, 2.65);
        bodyPivot.add(eye);
      }

      // 2 cánh tay khổng lồ đập đất & ném đá + 2 chân
      for (const side of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(side * 3.85, 7.6, 0.35);
        const shoulderPad = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), iceArmorMat);
        const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 4.2, 8), furMat);
        upperArm.position.set(side * 0.45, -2.0, 0.35);
        const foreArm = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.78, 3.8, 8), darkFurMat);
        foreArm.position.set(side * 0.55, -5.2, 0.95);
        const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), darkFurMat);
        fist.position.set(side * 0.55, -7.0, 1.2);
        armPivot.add(shoulderPad, upperArm, foreArm, fist);
        bodyPivot.add(armPivot);
        limbs.push(armPivot);

        const legPivot = new THREE.Group();
        legPivot.position.set(side * 1.85, 3.2, -0.35);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.82, 3.4, 8), darkFurMat);
        leg.position.y = -1.6;
        legPivot.add(leg);
        bodyPivot.add(legPivot);
        limbs.push(legPivot);
      }

      bodyPivot.add(torso, chest, head, brow);
      return { group, bodyPivot, limbs, radius: 4.8, height: 10.6 };
    }

    // Dragon — Rồng Lửa Tối Thượng (sải cánh 18m, phát sáng dung nham)
    const scaleMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      roughness: 0.62,
      metalness: 0.22,
    });
    const lavaMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.1,
      roughness: 0.3,
    });
    const wingMemMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.5,
      roughness: 0.75,
      side: THREE.DoubleSide,
    });

    const body = new THREE.Mesh(new THREE.SphereGeometry(3.1, 14, 12), scaleMat);
    body.scale.set(0.95, 0.92, 1.85);
    body.position.set(0, 4.8, 0);

    const bellyGlow = new THREE.Mesh(new THREE.SphereGeometry(2.5, 12, 10), lavaMat);
    bellyGlow.scale.set(0.85, 0.75, 1.55);
    bellyGlow.position.set(0, 4.2, 0.35);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.85, 5.2, 8), scaleMat);
    neck.position.set(0, 7.2, 4.9);
    neck.rotation.x = 0.68;

    const head = new THREE.Mesh(new THREE.ConeGeometry(1.65, 4.2, 6), scaleMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 8.9, 7.6);

    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.38, 2.8, 5), lavaMat);
      horn.position.set(side * 1.05, 10.3, 6.4);
      horn.rotation.x = -0.65;
      horn.rotation.z = -side * 0.3;
      bodyPivot.add(horn);

      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      eye.position.set(side * 0.95, 9.25, 7.8);
      bodyPivot.add(eye);
    }

    const tail = new THREE.Mesh(new THREE.ConeGeometry(1.5, 9.5, 7), scaleMat);
    tail.rotation.x = -Math.PI / 2 + 0.14;
    tail.position.set(0, 4.3, -8.5);

    // 2 Cánh Rồng Lửa khổng lồ vỗ mạnh trên không
    const buildWing = (side: -1 | 1): THREE.Group => {
      const wPivot = new THREE.Group();
      wPivot.position.set(side * 2.4, 6.2, 0.8);
      const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 9.8, 6), scaleMat);
      spar.rotation.z = -side * (Math.PI / 2 - 0.15);
      spar.position.set(side * 4.8, 0.6, 0);
      const mem = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 5.4), wingMemMat);
      mem.rotation.x = -Math.PI / 2;
      mem.position.set(side * 5.2, 0.25, -1.6);
      wPivot.add(spar, mem);
      bodyPivot.add(wPivot);
      return wPivot;
    };
    const wingL = buildWing(-1);
    const wingR = buildWing(1);

    for (const side of [-1, 1]) {
      for (const zOff of [-2.4, 2.4]) {
        const legPivot = new THREE.Group();
        legPivot.position.set(side * 2.1, 3.6, zOff);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.55, 3.8, 7), scaleMat);
        leg.position.y = -1.8;
        legPivot.add(leg);
        bodyPivot.add(legPivot);
        limbs.push(legPivot);
      }
    }

    bodyPivot.add(body, bellyGlow, neck, head, tail);
    return {
      group,
      bodyPivot,
      limbs,
      wings: [wingL, wingR],
      radius: 6.0,
      height: 11.2,
    };
  }

  private buildSpiderMinionMesh(): { group: THREE.Group; legs: THREE.Object3D[] } {
    const group = new THREE.Group();
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x16a34a,
      emissiveIntensity: 0.75,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.72, 8, 6), darkMat);
    body.scale.set(1.0, 0.78, 1.35);
    body.position.y = 0.85;
    const mark = new THREE.Mesh(new THREE.SphereGeometry(0.42, 6, 6), glowMat);
    mark.position.set(0, 1.12, -0.35);
    group.add(body, mark);

    const legs: THREE.Object3D[] = [];
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const row = i % 3;
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.52, 0.82, 0.4 - row * 0.42);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.35, 5), darkMat);
      leg.position.set(side * 0.55, -0.32, 0);
      leg.rotation.z = side * 0.82;
      pivot.add(leg);
      group.add(pivot);
      legs.push(pivot);
    }
    return { group, legs };
  }

  // === TRIỆU HỒI BOSS & ĐƯA TỐI ĐA 10 THÚ ĐÃ THUẦN VÀO ĐẤU TRƯỜNG ===

  public summonBoss(
    obeliskId: string,
    bossId: BossId,
    dinos: DinoManager,
    playerPos: THREE.Vector3
  ): { ok: true } | { ok: false; error: string } {
    if (this.activeBoss) {
      return { ok: false, error: 'Đang có Trùm Cuối hoạt động! Hãy hạ gục hoặc rút lui trước.' };
    }
    const ob = this.obelisks.find((o) => o.id === obeliskId);
    if (!ob) {
      return { ok: false, error: 'Không tìm thấy Tháp Obelisk.' };
    }

    const cfg = BOSS_CONFIGS[bossId];
    const store = useGameStore.getState();

    if (store.level < cfg.requiredLevel) {
      return {
        ok: false,
        error: `Cần đạt Cấp ${cfg.requiredLevel} để triệu hồi ${cfg.name} (hiện Cấp ${store.level})!`,
      };
    }

    for (const trib of cfg.tributes) {
      const owned = countItemInList(store.items, trib.itemId);
      if (owned < trib.amount) {
        return {
          ok: false,
          error: `Thiếu cống phẩm: ${ITEMS[trib.itemId].name} (${owned}/${trib.amount})!`,
        };
      }
    }

    // Tiêu hao toàn bộ cống phẩm triệu hồi
    for (const trib of cfg.tributes) {
      store.consumeItemById(trib.itemId, trib.amount);
    }

    // Tập hợp tối đa 10 thú đã thuần quanh Tháp Obelisk vào vòng chiến đấu
    const allies = this.getEligibleTamedDinos(ob.position, dinos);
    const alliedDinoIds: string[] = [];
    for (let i = 0; i < allies.length; i++) {
      const ally = allies[i];
      alliedDinoIds.push(ally.id);
      if (ally.aiState !== 'ridden') {
        const ang = (i / Math.max(1, allies.length)) * Math.PI * 1.4 - Math.PI * 0.7;
        const rx = ob.position.x + Math.cos(ang) * 14;
        const rz = ob.position.z + Math.sin(ang) * 14;
        const ry = Math.max(0.2, getTerrainHeight(rx, rz));
        ally.position.set(rx, ry, rz);
        ally.group.position.copy(ally.position);
        dinos.setTamedBehavior(ally.id, 'tamed_attack', true);
      }
    }

    // Dựng mô hình Boss ở khoảng cách 26m trước mặt người chơi trong Đấu trường
    const toPlayerAng = Math.atan2(playerPos.z - ob.position.z, playerPos.x - ob.position.x);
    const spawnAng = toPlayerAng + Math.PI;
    const bx = ob.position.x + Math.cos(spawnAng) * 26;
    const bz = ob.position.z + Math.sin(spawnAng) * 26;
    const by = Math.max(0.2, getTerrainHeight(bx, bz));

    const built = this.buildBossMesh(bossId);
    built.group.position.set(bx, by, bz);
    this.group.add(built.group);

    // Vòng tường năng lượng Đấu Trường Boss (bán kính 64m, trong suốt nhẹ GPU)
    const arenaColor =
      bossId === 'broodmother' ? 0x22c55e : bossId === 'megapithecus' ? 0x38bdf8 : 0xef4444;
    const arenaDome = new THREE.Mesh(
      new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS, 44, 36, 1, true),
      new THREE.MeshBasicMaterial({
        color: arenaColor,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    arenaDome.position.set(ob.position.x, ob.position.y + 18, ob.position.z);
    this.group.add(arenaDome);

    this.activeBoss = {
      bossId,
      obeliskId: ob.id,
      arenaCenter: ob.position.clone(),
      position: new THREE.Vector3(bx, by, bz),
      yaw: Math.atan2(playerPos.x - bx, playerPos.z - bz),
      hp: cfg.maxHp,
      maxHp: cfg.maxHp,
      radius: built.radius,
      height: built.height,
      meleeCooldown: 1.8,
      specialCooldown: 5.5,
      summonCooldown: 9.0,
      phaseTimer: 16,
      isFlying: false,
      orbitAngle: spawnAng,
      hitTimer: 0,
      abilityWarning: null,
      warningTimer: 0,
      timeRemainingSec: BOSS_FIGHT_DURATION_SEC,
      alliedDinoIds,
      allyAttackCooldowns: new Map(),
      group: built.group,
      bodyPivot: built.bodyPivot,
      limbs: built.limbs,
      wings: built.wings,
      arenaDome,
    };

    soundManager.playBossSummon();
    soundManager.playRoarLarge(bossId === 'dragon' ? 0.78 : bossId === 'megapithecus' ? 0.88 : 1.08);
    store.closeObeliskModal();
    store.pushNotice(
      `🔥 ${cfg.name} (${cfg.title}) đã xuất hiện! ${allies.length} thú đã thuần sát cánh cùng bạn!`,
      'levelup'
    );
    this.syncHudState(dinos);
    return { ok: true };
  }

  public retreatBossFight(): void {
    if (!this.activeBoss) return;
    const cfg = BOSS_CONFIGS[this.activeBoss.bossId];
    this.cleanupActiveBoss();
    useGameStore.getState().setActiveBossHud(null);
    useGameStore.getState().pushNotice(`Đã rút lui khỏi đấu trường ${cfg.name}.`, 'warning');
  }

  // === GÂY SÁT THƯƠNG LÊN BOSS & NHỆN CON (TỪ NGƯỜI CHƠI, ĐẠN, THÚ CƯỠI) ===

  public applyDamageToBoss(damage: number): boolean {
    if (!this.activeBoss || damage <= 0) return false;
    this.activeBoss.hp = Math.max(0, this.activeBoss.hp - Math.round(damage));
    this.activeBoss.hitTimer = 0.2;
    soundManager.playHitImpact(damage >= 80);
    if (this.activeBoss.hp <= 0) {
      this.handleBossVictory();
    }
    return true;
  }

  public tryMeleeHit(origin: THREE.Vector3, lookDir: THREE.Vector3, reach: number, damage: number): boolean {
    if (!this.activeBoss) return false;

    // 1. Ưu tiên kiểm tra đánh trúng Nhện Con gần trước
    for (let i = this.minions.length - 1; i >= 0; i--) {
      const m = this.minions[i];
      const d = m.position.distanceTo(origin);
      if (d <= reach + 1.6) {
        this.tmpVec.subVectors(m.position, origin).normalize();
        if (this.tmpVec.dot(lookDir) > 0.35 || d < 2.8) {
          this.damageMinion(i, damage);
          return true;
        }
      }
    }

    // 2. Kiểm tra đánh trúng Trùm Cuối
    const b = this.activeBoss;
    const dist = Math.hypot(b.position.x - origin.x, b.position.z - origin.z);
    const dy = Math.abs(b.position.y + b.height * 0.4 - origin.y);
    if (dist <= reach + b.radius + 1.8 && dy <= b.height + 2.5) {
      this.tmpVec.set(b.position.x - origin.x, 0, b.position.z - origin.z).normalize();
      this.tmpVec2.set(lookDir.x, 0, lookDir.z).normalize();
      if (this.tmpVec.dot(this.tmpVec2) > 0.25 || dist < b.radius + 2.0) {
        return this.applyDamageToBoss(damage);
      }
    }
    return false;
  }

  public tryProjectileHit(pos: THREE.Vector3, damage: number, splashRadius = 0): boolean {
    if (!this.activeBoss) return false;

    let hitSomething = false;

    // Kiểm tra đạn trúng Nhện Con
    for (let i = this.minions.length - 1; i >= 0; i--) {
      const m = this.minions[i];
      const d = this.tmpVec.set(m.position.x - pos.x, m.position.y + 0.8 - pos.y, m.position.z - pos.z).length();
      if (d <= 1.45 + splashRadius) {
        this.damageMinion(i, damage);
        hitSomething = true;
        if (splashRadius <= 0) return true;
      }
    }

    // Kiểm tra đạn trúng Boss (kể cả khi Dragon đang bay trên trời!)
    const b = this.activeBoss;
    if (b) {
      const centerDist = this.tmpVec
        .set(b.position.x - pos.x, b.position.y + b.height * 0.45 - pos.y, b.position.z - pos.z)
        .length();
      if (centerDist <= b.radius + 1.4 + splashRadius) {
        this.applyDamageToBoss(damage);
        hitSomething = true;
      }
    }
    return hitSomething;
  }

  public tryMountCleave(
    mountPos: THREE.Vector3,
    mountYaw: number,
    cleaveRadius: number,
    damage: number
  ): boolean {
    if (!this.activeBoss) return false;
    const fwdX = Math.sin(mountYaw);
    const fwdZ = Math.cos(mountYaw);
    let hitAny = false;

    for (let i = this.minions.length - 1; i >= 0; i--) {
      const m = this.minions[i];
      const dx = m.position.x - mountPos.x;
      const dz = m.position.z - mountPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= cleaveRadius + 1.8) {
        this.damageMinion(i, damage);
        hitAny = true;
      }
    }

    const b = this.activeBoss;
    if (b) {
      const dx = b.position.x - mountPos.x;
      const dz = b.position.z - mountPos.z;
      const dist = Math.hypot(dx, dz);
      const dy = Math.abs(b.position.y - mountPos.y);
      if (dist <= cleaveRadius + b.radius + 2.5 && dy <= 9.5) {
        const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
        if (dot >= 0.1 || dist <= b.radius + 2.5) {
          this.applyDamageToBoss(damage);
          hitAny = true;
        }
      }
    }

    return hitAny;
  }

  private damageMinion(index: number, damage: number): void {
    const m = this.minions[index];
    if (!m) return;
    m.hp -= Math.round(damage);
    m.hitTimer = 0.2;
    soundManager.playHitImpact(false);
    if (m.hp <= 0) {
      this.group.remove(m.group);
      disposeObjectGroup(m.group);
      this.minions.splice(index, 1);
      useGameStore.getState().gainXp(45);
    }
  }

  private handleBossVictory(): void {
    if (!this.activeBoss) return;
    const cfg = BOSS_CONFIGS[this.activeBoss.bossId];
    const store = useGameStore.getState();

    soundManager.playBossVictory();
    store.gainXp(cfg.xpReward);

    // Trao phần thưởng Trang bị Tek, Ngọc trai đen, Thuốc x10 & Cúp Chiến Thắng trưng bày tại căn cứ!
    const rewardItems: Array<{ itemId: ItemId; qty: number }> = [
      { itemId: cfg.trophyItemId, qty: 1 },
    ];
    if (cfg.id === 'broodmother') {
      rewardItems.push(
        { itemId: 'tek_armor', qty: 1 },
        { itemId: 'black_pearl', qty: 15 },
        { itemId: 'soothing_balm_x10', qty: 3 }
      );
    } else if (cfg.id === 'megapithecus') {
      rewardItems.push(
        { itemId: 'tek_rifle', qty: 1 },
        { itemId: 'black_pearl', qty: 25 },
        { itemId: 'soothing_balm_x10', qty: 4 }
      );
    } else {
      rewardItems.push(
        { itemId: 'tek_armor', qty: 1 },
        { itemId: 'tek_rifle', qty: 1 },
        { itemId: 'saddle_dragon', qty: 1 },
        { itemId: 'black_pearl', qty: 40 }
      );
    }

    for (const r of rewardItems) {
      const def = ITEMS[r.itemId];
      store.addInventoryItemSilent({
        uid: nextItemUid(r.itemId),
        itemId: r.itemId,
        quantity: def.stackable ? r.qty : 1,
        durability: def.maxDurability,
        maxDurability: def.maxDurability,
      });
    }

    store.pushNotice(
      `🏆 CHIẾN THẮNG ${cfg.name.toUpperCase()}! Nhận +${cfg.xpReward.toLocaleString()} XP, ${cfg.rewardSummary}!`,
      'levelup'
    );
    this.cleanupActiveBoss();
    store.setActiveBossHud(null);
  }

  private spawnShockwave(x: number, y: number, z: number, maxRadius: number, colorHex: number): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.35, 24),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.25, z);
    this.group.add(ring);
    this.shockwaves.push({ mesh: ring, life: 0, maxLife: 0.65, maxRadius });
  }

  private spawnBossProjectile(
    kind: 'web' | 'boulder' | 'fireball',
    origin: THREE.Vector3,
    target: THREE.Vector3
  ): void {
    const mesh = new THREE.Group();
    let speed = 24;
    let damage = 35;
    let splashRadius = 4.2;

    if (kind === 'web') {
      speed = 26;
      damage = 28;
      splashRadius = 4.0;
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.68, 0),
        new THREE.MeshBasicMaterial({ color: 0x4ade80 })
      );
      const aura = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.05, 0),
        new THREE.MeshBasicMaterial({
          color: 0x22c55e,
          transparent: true,
          opacity: 0.48,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      mesh.add(core, aura);
    } else if (kind === 'boulder') {
      speed = 28;
      damage = 88;
      splashRadius = 10.0;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.75, 0),
        new THREE.MeshStandardMaterial({
          color: 0x64748b,
          emissive: 0x0284c7,
          emissiveIntensity: 0.35,
          roughness: 0.9,
          flatShading: true,
        })
      );
      mesh.add(rock);
    } else {
      speed = 30;
      damage = 74;
      splashRadius = 7.5;
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.15, 1),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      const flame = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.75, 1),
        new THREE.MeshBasicMaterial({
          color: 0xf97316,
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      mesh.add(core, flame);
    }

    const dir = target.clone().sub(origin);
    const flatDist = Math.hypot(dir.x, dir.z);
    const travelSec = Math.max(0.35, flatDist / speed);
    const grav = kind === 'boulder' ? 14 : kind === 'web' ? 5 : 4;
    const vx = dir.x / travelSec;
    const vz = dir.z / travelSec;
    const vy = dir.y / travelSec + 0.5 * grav * travelSec;

    mesh.position.copy(origin);
    this.group.add(mesh);
    this.projectiles.push({
      kind,
      position: origin.clone(),
      velocity: new THREE.Vector3(vx, vy, vz),
      damage,
      splashRadius,
      life: 0,
      mesh,
    });
  }

  private spawnFireZone(x: number, y: number, z: number): void {
    if (this.fireZones.length >= 6) return;
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(6.8, 20),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, y + 0.16, z);
    this.group.add(disc);
    this.fireZones.push({
      position: new THREE.Vector3(x, y, z),
      radius: 6.8,
      remaining: 6.0,
      tickAcc: 0,
      mesh: disc,
    });
  }

  // === VÒNG LẶP CẬP NHẬT OBELISK & ĐẤU TRƯỜNG BOSS ===

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    isDead: boolean,
    dinos: DinoManager,
    onDamagePlayer: (damage: number, sourceName: string) => void
  ): void {
    // 1. Hoạt ảnh xoay nhẹ của 3 Tháp Obelisk (cực nhẹ CPU)
    for (let i = 0; i < this.obelisks.length; i++) {
      const ob = this.obelisks[i];
      ob.spireGroup.position.y = 22 + Math.sin(elapsed * 0.9 + i * 2) * 1.3;
      ob.spireGroup.rotation.y = elapsed * 0.18 + i;
      ob.ringOuter.rotation.z = elapsed * 0.32;
      ob.ringInner.rotation.z = -elapsed * 0.55;
    }

    if (this.playerWebSlowSec > 0) {
      this.playerWebSlowSec = Math.max(0, this.playerWebSlowSec - dt);
    }

    // 2. Cập nhật sóng chấn động
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const fx = this.shockwaves[i];
      fx.life += dt;
      if (fx.life >= fx.maxLife) {
        this.group.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        (fx.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = fx.life / fx.maxLife;
      const r = 1 + t * fx.maxRadius;
      fx.mesh.scale.setScalar(r);
      (fx.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }

    if (!this.activeBoss) return;
    const boss = this.activeBoss;
    const cfg = BOSS_CONFIGS[boss.bossId];

    // Kiểm tra người chơi gục ngã hoặc hết giờ
    boss.timeRemainingSec -= dt;
    if (isDead || boss.timeRemainingSec <= 0) {
      this.cleanupActiveBoss();
      useGameStore.getState().setActiveBossHud(null);
      useGameStore
        .getState()
        .pushNotice(
          isDead
            ? `Bạn đã gục ngã trước ${cfg.name}. Trùm Cuối đã biến mất về Obelisk.`
            : `Hết thời gian đấu trường! ${cfg.name} đã biến mất.`,
          'warning'
        );
      return;
    }

    // Nếu người chơi chạy rời khỏi Đấu trường quá xa (> 95m) -> tự hủy đấu trường an toàn
    const playerArenaDist = Math.hypot(
      playerPos.x - boss.arenaCenter.x,
      playerPos.z - boss.arenaCenter.z
    );
    if (playerArenaDist > ARENA_RADIUS + 32) {
      this.retreatBossFight();
      return;
    }

    // Cập nhật danh sách thú đồng minh còn sống (tối đa 10 con)
    const aliveAllies: DinoEntity[] = [];
    for (const id of boss.alliedDinoIds) {
      const d = dinos.getDinoById(id);
      if (d && d.tamed && d.hp > 0 && d.aiState !== 'dead') {
        aliveAllies.push(d);
      }
    }

    // 3. Hành vi tấn công Boss của đàn thú đã thuần (tối đa 10 thú sát cánh!)
    for (const ally of aliveAllies) {
      if (ally.aiState === 'ridden' || ally.aiState === 'shoulder') continue;
      if (ally.tamedPreference === 'tamed_stay') continue;

      const prevCd = Math.max(0, (boss.allyAttackCooldowns.get(ally.id) ?? 0) - dt);
      boss.allyAttackCooldowns.set(ally.id, prevCd);

      // Mục tiêu: ưu tiên nhện con rất gần nếu có, còn lại dồn sát thương vào Boss
      let targetPos = boss.position;
      let targetRadius = boss.radius;
      let targetMinionIdx = -1;
      for (let mi = 0; mi < this.minions.length; mi++) {
        const md = this.minions[mi].position.distanceTo(ally.position);
        if (md < 9.5) {
          targetPos = this.minions[mi].position;
          targetRadius = 1.1;
          targetMinionIdx = mi;
          break;
        }
      }

      const dx = targetPos.x - ally.position.x;
      const dz = targetPos.z - ally.position.z;
      const dist = Math.hypot(dx, dz);
      const stopRange = ally.colliderRadius + targetRadius + 1.8;

      if (dist > stopRange) {
        const allyCfg = DINO_SPECIES[ally.species];
        const spd = Math.max(5.5, allyCfg.runSpeed * 0.92);
        ally.position.x += (dx / dist) * spd * dt;
        ally.position.z += (dz / dist) * spd * dt;
        const gy = Math.max(0.15, getTerrainHeight(ally.position.x, ally.position.z));
        ally.position.y = ally.isFlying ? Math.max(gy + 4.5, boss.position.y + 1.5) : gy;
        ally.yaw = Math.atan2(dx, dz);
        ally.group.position.copy(ally.position);
        ally.group.rotation.y = ally.yaw;
      } else if (prevCd <= 0 && (!boss.isFlying || targetMinionIdx !== -1 || ally.isFlying)) {
        const allyCfg = DINO_SPECIES[ally.species];
        const baseAllyDmg = Math.max(12, allyCfg.riddenDamage || allyCfg.wildDamage || 25);
        const dmg = Math.round(baseAllyDmg * (1 + (ally.level - 1) * 0.045));
        ally.attackAnimTimer = 0.35;
        dinos.markDinoCombat(ally.id);
        boss.allyAttackCooldowns.set(ally.id, 1.25);
        if (targetMinionIdx !== -1) {
          this.damageMinion(targetMinionIdx, dmg);
        } else {
          this.applyDamageToBoss(dmg);
          if (!this.activeBoss) return; // Boss vừa bị hạ gục!
        }
      }
    }

    // 4. Chọn mục tiêu cho Boss (người chơi hoặc thú đồng minh gần nhất)
    let targetPos = playerPos;
    let targetAlly: DinoEntity | null = null;
    let bestTargetDist = boss.position.distanceTo(playerPos);
    for (const ally of aliveAllies) {
      if (ally.aiState === 'ridden') continue;
      const d = boss.position.distanceTo(ally.position);
      if (d < bestTargetDist - 2.5) {
        bestTargetDist = d;
        targetPos = ally.position;
        targetAlly = ally;
      }
    }

    // 5. Chuyển đổi pha Bay / Mặt đất cho Dragon
    if (boss.bossId === 'dragon') {
      boss.phaseTimer -= dt;
      if (boss.phaseTimer <= 0) {
        boss.isFlying = !boss.isFlying;
        boss.phaseTimer = boss.isFlying ? 14 : 18;
        boss.abilityWarning = boss.isFlying
          ? '🔥 Dragon cất cánh! Tránh cầu lửa thiêu đốt!'
          : '⚔️ Dragon hạ cánh! Dồn sát thương ngay!';
        boss.warningTimer = 4.0;
        soundManager.playRoarLarge(0.76);
      }
    }

    if (boss.warningTimer > 0) {
      boss.warningTimer -= dt;
      if (boss.warningTimer <= 0) boss.abilityWarning = null;
    }

    // 6. Di chuyển Boss
    const dx = targetPos.x - boss.position.x;
    const dz = targetPos.z - boss.position.z;
    const flatDist = Math.hypot(dx, dz);

    if (boss.isFlying) {
      // Dragon bay lượn vòng tròn trên cao phun lửa thiêu đốt
      boss.orbitAngle += dt * 0.55;
      const orbitR = 26;
      const desiredX = boss.arenaCenter.x + Math.cos(boss.orbitAngle) * orbitR;
      const desiredZ = boss.arenaCenter.z + Math.sin(boss.orbitAngle) * orbitR;
      const groundAt = getTerrainHeight(desiredX, desiredZ);
      const desiredY = Math.max(groundAt + 14.5, boss.arenaCenter.y + 15.5);
      boss.position.x += (desiredX - boss.position.x) * Math.min(1, dt * 2.5);
      boss.position.z += (desiredZ - boss.position.z) * Math.min(1, dt * 2.5);
      boss.position.y += (desiredY - boss.position.y) * Math.min(1, dt * 2.5);
      boss.yaw = Math.atan2(targetPos.x - boss.position.x, targetPos.z - boss.position.z);
    } else {
      const moveSpd = boss.bossId === 'broodmother' ? 6.6 : boss.bossId === 'megapithecus' ? 7.4 : 8.0;
      if (flatDist > boss.radius + 2.2) {
        boss.position.x += (dx / flatDist) * moveSpd * dt;
        boss.position.z += (dz / flatDist) * moveSpd * dt;
      }
      // Giữ Boss trong phạm vi đấu trường
      const fromCenter = Math.hypot(
        boss.position.x - boss.arenaCenter.x,
        boss.position.z - boss.arenaCenter.z
      );
      if (fromCenter > ARENA_RADIUS - boss.radius) {
        const pull = (ARENA_RADIUS - boss.radius) / fromCenter;
        boss.position.x = boss.arenaCenter.x + (boss.position.x - boss.arenaCenter.x) * pull;
        boss.position.z = boss.arenaCenter.z + (boss.position.z - boss.arenaCenter.z) * pull;
      }
      const gy = Math.max(0.2, getTerrainHeight(boss.position.x, boss.position.z));
      boss.position.y += (gy - boss.position.y) * Math.min(1, dt * 8);
      boss.yaw = Math.atan2(dx, dz);
    }

    // 7. Đòn đánh Cận chiến của Boss
    boss.meleeCooldown -= dt;
    if (!boss.isFlying && boss.meleeCooldown <= 0 && flatDist <= boss.radius + 4.4) {
      boss.meleeCooldown = boss.bossId === 'broodmother' ? 2.1 : boss.bossId === 'megapithecus' ? 2.5 : 2.3;
      const meleeDmg = boss.bossId === 'broodmother' ? 42 : boss.bossId === 'megapithecus' ? 75 : 95;
      soundManager.playHitImpact(true);

      if (targetAlly) {
        this.damageAlliedDino(targetAlly, meleeDmg, dinos);
      } else {
        onDamagePlayer(meleeDmg, cfg.name);
      }
      if (boss.bossId === 'megapithecus') {
        this.spawnShockwave(boss.position.x, boss.position.y, boss.position.z, 9, 0x38bdf8);
      }
    }

    // 8. Kỹ năng Đặc biệt của từng Boss
    boss.specialCooldown -= dt;
    if (boss.specialCooldown <= 0) {
      const origin = boss.position.clone().add(new THREE.Vector3(0, boss.height * 0.55, 0));
      if (boss.bossId === 'broodmother') {
        boss.specialCooldown = 6.2;
        boss.abilityWarning = '🕸️ Broodmother phun tơ làm chậm!';
        boss.warningTimer = 2.6;
        soundManager.playBossAttack('web');
        this.spawnBossProjectile('web', origin, playerPos.clone().add(new THREE.Vector3(0, 1.1, 0)));
      } else if (boss.bossId === 'megapithecus') {
        boss.specialCooldown = 7.2;
        boss.abilityWarning = '🪨 Megapithecus ném tảng đá diện rộng!';
        boss.warningTimer = 2.8;
        soundManager.playRoarLarge(0.9);
        soundManager.playBossAttack('boulder');
        this.spawnBossProjectile('boulder', origin, targetPos.clone().add(new THREE.Vector3(0, 1.0, 0)));
      } else {
        boss.specialCooldown = boss.isFlying ? 3.2 : 6.4;
        boss.abilityWarning = '🔥 Dragon phun cầu lửa thiêu đốt!';
        boss.warningTimer = 2.6;
        soundManager.playBossAttack('fire');
        this.spawnBossProjectile('fireball', origin, targetPos.clone().add(new THREE.Vector3(0, 0.8, 0)));
      }
    }

    // Broodmother triệu hồi Nhện Con hỗ trợ (tối đa 6 con để giữ mượt FPS)
    if (boss.bossId === 'broodmother') {
      boss.summonCooldown -= dt;
      if (boss.summonCooldown <= 0 && this.minions.length < 6) {
        boss.summonCooldown = 17;
        boss.abilityWarning = '🕷️ Broodmother triệu hồi bầy Nhện Con!';
        boss.warningTimer = 3.2;
        soundManager.playScreechSmall();
        const toSpawn = Math.min(3, 6 - this.minions.length);
        for (let k = 0; k < toSpawn; k++) {
          const a = Math.random() * Math.PI * 2;
          const mx = boss.position.x + Math.cos(a) * 7.5;
          const mz = boss.position.z + Math.sin(a) * 7.5;
          const my = Math.max(0.2, getTerrainHeight(mx, mz));
          const builtM = this.buildSpiderMinionMesh();
          builtM.group.position.set(mx, my, mz);
          this.group.add(builtM.group);
          this.minionSeq += 1;
          this.minions.push({
            id: `minion-${this.minionSeq}`,
            position: new THREE.Vector3(mx, my, mz),
            yaw: 0,
            hp: 420,
            maxHp: 420,
            attackCooldown: 1.2,
            hitTimer: 0,
            group: builtM.group,
            legs: builtM.legs,
          });
        }
      }
    }

    // 9. Cập nhật Nhện Con
    for (let i = 0; i < this.minions.length; i++) {
      const m = this.minions[i];
      m.attackCooldown = Math.max(0, m.attackCooldown - dt);
      m.hitTimer = Math.max(0, m.hitTimer - dt);

      let mTargetPos = playerPos;
      let mTargetAlly: DinoEntity | null = null;
      let mBestDist = m.position.distanceTo(playerPos);
      for (const ally of aliveAllies) {
        if (ally.aiState === 'ridden') continue;
        const d = m.position.distanceTo(ally.position);
        if (d < mBestDist) {
          mBestDist = d;
          mTargetPos = ally.position;
          mTargetAlly = ally;
        }
      }

      const mdx = mTargetPos.x - m.position.x;
      const mdz = mTargetPos.z - m.position.z;
      const mDist = Math.hypot(mdx, mdz);
      if (mDist > 2.2) {
        m.position.x += (mdx / mDist) * 7.2 * dt;
        m.position.z += (mdz / mDist) * 7.2 * dt;
        m.position.y = Math.max(0.15, getTerrainHeight(m.position.x, m.position.z));
        m.yaw = Math.atan2(mdx, mdz);
      } else if (m.attackCooldown <= 0) {
        m.attackCooldown = 1.65;
        if (mTargetAlly) {
          this.damageAlliedDino(mTargetAlly, 16, dinos);
        } else {
          onDamagePlayer(16, 'Nhện Con Lysrix');
        }
      }

      m.group.position.copy(m.position);
      m.group.rotation.y = m.yaw;
      for (let l = 0; l < m.legs.length; l++) {
        m.legs[l].rotation.x = Math.sin(elapsed * 14 + l * 1.4) * 0.4;
      }
    }

    // 10. Cập nhật Đạn Boss (Tơ, Tảng đá, Cầu lửa)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life += dt;
      const grav = p.kind === 'boulder' ? 14 : p.kind === 'web' ? 5 : 4;
      p.velocity.y -= grav * dt;
      p.position.addScaledVector(p.velocity, dt);
      p.mesh.position.copy(p.position);
      p.mesh.rotation.x += dt * 4.5;
      p.mesh.rotation.y += dt * 3.5;

      const groundY = getTerrainHeight(p.position.x, p.position.z);
      const hitPlayer = p.position.distanceTo(playerPos) <= p.splashRadius * 0.45 + 1.2;
      const hitGround = p.position.y <= groundY + 0.5;

      if (hitPlayer || hitGround || p.life > 5.5) {
        const impactY = Math.max(groundY, p.position.y);
        const fxCol = p.kind === 'web' ? 0x22c55e : p.kind === 'boulder' ? 0x38bdf8 : 0xf97316;
        this.spawnShockwave(p.position.x, impactY, p.position.z, p.splashRadius, fxCol);

        // Sát thương vùng nổ lên người chơi
        if (Math.hypot(playerPos.x - p.position.x, playerPos.z - p.position.z) <= p.splashRadius) {
          onDamagePlayer(p.damage, cfg.name);
          if (p.kind === 'web') {
            this.playerWebSlowSec = 4.2;
            useGameStore.getState().pushNotice('🕸️ Dính tơ Nhện Chúa! Giảm 50% tốc độ trong 4 giây!', 'warning');
          }
        }
        // Sát thương vùng nổ lên thú đồng minh
        for (const ally of aliveAllies) {
          if (ally.aiState === 'ridden') continue;
          if (Math.hypot(ally.position.x - p.position.x, ally.position.z - p.position.z) <= p.splashRadius) {
            this.damageAlliedDino(ally, Math.round(p.damage * 0.8), dinos);
          }
        }
        // Cầu lửa Rồng tạo vùng lửa thiêu đốt mặt đất
        if (p.kind === 'fireball') {
          this.spawnFireZone(p.position.x, groundY, p.position.z);
        }

        this.group.remove(p.mesh);
        disposeObjectGroup(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // 11. Vùng lửa thiêu đốt của Dragon
    for (let i = this.fireZones.length - 1; i >= 0; i--) {
      const fz = this.fireZones[i];
      fz.remaining -= dt;
      fz.tickAcc += dt;
      const pulse = 0.92 + Math.sin(elapsed * 9 + i) * 0.08;
      fz.mesh.scale.setScalar(pulse);
      (fz.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(0.45, fz.remaining * 0.14);

      if (fz.tickAcc >= 0.9) {
        fz.tickAcc = 0;
        if (Math.hypot(playerPos.x - fz.position.x, playerPos.z - fz.position.z) <= fz.radius) {
          onDamagePlayer(18, 'Lửa Thiêu Đốt Dragon');
        }
        for (const ally of aliveAllies) {
          if (ally.aiState === 'ridden') continue;
          if (Math.hypot(ally.position.x - fz.position.x, ally.position.z - fz.position.z) <= fz.radius) {
            this.damageAlliedDino(ally, 16, dinos);
          }
        }
      }

      if (fz.remaining <= 0) {
        this.group.remove(fz.mesh);
        fz.mesh.geometry.dispose();
        (fz.mesh.material as THREE.Material).dispose();
        this.fireZones.splice(i, 1);
      }
    }

    // 12. Hoạt ảnh cơ thể Boss + nháy nhẹ khi trúng đòn
    boss.hitTimer = Math.max(0, boss.hitTimer - dt);
    boss.group.position.copy(boss.position);
    boss.group.rotation.y = boss.yaw;
    boss.bodyPivot.position.y = Math.sin(elapsed * (boss.isFlying ? 5.5 : 3.2)) * 0.35;
    boss.bodyPivot.scale.setScalar(boss.hitTimer > 0 ? 1.04 : 1.0);

    for (let i = 0; i < boss.limbs.length; i++) {
      boss.limbs[i].rotation.x = Math.sin(elapsed * 6.5 + i * 1.1) * 0.38;
    }
    if (boss.wings) {
      const flap = Math.sin(elapsed * (boss.isFlying ? 6.8 : 2.2)) * (boss.isFlying ? 0.65 : 0.18);
      boss.wings[0].rotation.z = flap;
      boss.wings[1].rotation.z = -flap;
    }
    boss.arenaDome.rotation.y = elapsed * 0.08;

    // Chỉ đẩy HUD Boss sang React tối đa 10 lần/giây (100ms) thay vì 60Hz
    this.hudSyncAcc += dt;
    if (this.hudSyncAcc >= 0.1) {
      this.hudSyncAcc = 0;
      this.syncHudState(dinos);
    }
  }

  private damageAlliedDino(ally: DinoEntity, rawDmg: number, dinos: DinoManager): void {
    const { finalDamage } = dinos.applySaddleArmorMitigation(ally, rawDmg);
    dinos.markDinoCombat(ally.id);
    ally.hp = Math.max(0, ally.hp - finalDamage);
    ally.hitTimer = 0.25;
    if (ally.hp <= 0) {
      ally.aiState = 'dead';
      ally.isFlying = false;
      ally.corpseTimer = 20;
      useGameStore
        .getState()
        .pushNotice(`💀 ${ally.displayName} đã anh dũng hy sinh trong Đấu trường Boss!`, 'warning');
    }
  }

  private syncHudState(dinos: DinoManager): void {
    if (!this.activeBoss) {
      useGameStore.getState().setActiveBossHud(null);
      return;
    }
    const b = this.activeBoss;
    const cfg = BOSS_CONFIGS[b.bossId];
    let aliveCount = 0;
    for (const id of b.alliedDinoIds) {
      const d = dinos.getDinoById(id);
      if (d && d.tamed && d.hp > 0 && d.aiState !== 'dead') aliveCount += 1;
    }
    const hud: ActiveBossHudState = {
      bossId: b.bossId,
      name: cfg.name,
      title: cfg.title,
      hp: b.hp,
      maxHp: b.maxHp,
      colorHex:
        b.bossId === 'broodmother' ? '#22c55e' : b.bossId === 'megapithecus' ? '#38bdf8' : '#ef4444',
      phaseLabel:
        b.bossId === 'dragon'
          ? b.isFlying
            ? 'Pha Không Trung • Phun Lửa'
            : 'Pha Mặt Đất • Cận Chiến'
          : b.bossId === 'broodmother'
          ? `Triệu hồi Nhện Con (${this.minions.length}/6)`
          : 'Khỉ Đột Cuồng Nộ • Ném Đá AoE',
      abilityWarning: b.abilityWarning,
      timeRemainingSec: Math.max(0, Math.ceil(b.timeRemainingSec)),
      alliedDinosAlive: aliveCount,
      alliedDinosTotal: b.alliedDinoIds.length,
      minionCount: this.minions.length,
      playerWebSlowSec: Math.ceil(this.playerWebSlowSec),
    };
    useGameStore.getState().setActiveBossHud(hud);
  }

  private cleanupActiveBoss(): void {
    if (this.activeBoss) {
      this.group.remove(this.activeBoss.group);
      disposeObjectGroup(this.activeBoss.group);
      this.group.remove(this.activeBoss.arenaDome);
      this.activeBoss.arenaDome.geometry.dispose();
      (this.activeBoss.arenaDome.material as THREE.Material).dispose();
      this.activeBoss = null;
    }
    for (const m of this.minions) {
      this.group.remove(m.group);
      disposeObjectGroup(m.group);
    }
    this.minions = [];
    for (const p of this.projectiles) {
      this.group.remove(p.mesh);
      disposeObjectGroup(p.mesh);
    }
    this.projectiles = [];
    for (const fz of this.fireZones) {
      this.group.remove(fz.mesh);
      fz.mesh.geometry.dispose();
      (fz.mesh.material as THREE.Material).dispose();
    }
    this.fireZones = [];
    this.playerWebSlowSec = 0;
  }

  public dispose(): void {
    this.cleanupActiveBoss();
    for (const fx of this.shockwaves) {
      this.group.remove(fx.mesh);
      fx.mesh.geometry.dispose();
      (fx.mesh.material as THREE.Material).dispose();
    }
    this.shockwaves = [];
    for (const ob of this.obelisks) {
      this.group.remove(ob.group);
      disposeObjectGroup(ob.group);
    }
    this.obelisks = [];
  }
}

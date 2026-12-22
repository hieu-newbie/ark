import * as THREE from 'three';
import { ITEMS } from '../data/items';
import { nextItemUid, useGameStore } from '../store/gameStore';
import {
  InventoryItem,
  ItemId,
  SupplyDropHint,
  SupplyDropMarker,
  SupplyDropSnapshot,
  SupplyDropTier,
} from '../types/game';
import { getBiomeAt, getTerrainHeight } from './BiomeSystem';
import { soundManager } from './SoundManager';
import { disposeObjectGroup } from './ToolMeshFactory';

interface TierConfig {
  tier: SupplyDropTier;
  tierName: string;
  requiredLevel: number;
  colorHex: string;
  colorNum: number;
  beamRadius: number;
  lootPool: Array<{ itemId: ItemId; minQty: number; maxQty: number; weight: number }>;
  rollCount: [number, number];
}

const TIER_CONFIGS: Record<SupplyDropTier, TierConfig> = {
  white: {
    tier: 'white',
    tierName: 'Trắng',
    requiredLevel: 5,
    colorHex: '#f8fafc',
    colorNum: 0xf8fafc,
    beamRadius: 1.55,
    rollCount: [3, 4],
    lootPool: [
      { itemId: 'cooked_meat', minQty: 6, maxQty: 14, weight: 3 },
      { itemId: 'waterskin', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'stone_arrow', minQty: 12, maxQty: 24, weight: 3 },
      { itemId: 'tranq_arrow', minQty: 6, maxQty: 12, weight: 3 },
      { itemId: 'bola', minQty: 2, maxQty: 4, weight: 2 },
      { itemId: 'hide_chest', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'hide_legs', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'saddle_tier1', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'bow', minQty: 1, maxQty: 1, weight: 2 },
    ],
  },
  green: {
    tier: 'green',
    tierName: 'Xanh lá',
    requiredLevel: 15,
    colorHex: '#22c55e',
    colorNum: 0x22c55e,
    beamRadius: 1.75,
    rollCount: [3, 5],
    lootPool: [
      { itemId: 'metal_ingot', minQty: 12, maxQty: 28, weight: 3 },
      { itemId: 'medical_brew', minQty: 3, maxQty: 6, weight: 3 },
      { itemId: 'tranq_arrow', minQty: 10, maxQty: 20, weight: 3 },
      { itemId: 'metal_pick', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'metal_hatchet', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'pike', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'wooden_raft', minQty: 1, maxQty: 1, weight: 1.5 },
      { itemId: 'saddle_utility', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'poison_narcotic', minQty: 6, maxQty: 14, weight: 3 },
    ],
  },
  blue: {
    tier: 'blue',
    tierName: 'Xanh dương',
    requiredLevel: 25,
    colorHex: '#38bdf8',
    colorNum: 0x38bdf8,
    beamRadius: 1.95,
    rollCount: [4, 5],
    lootPool: [
      { itemId: 'metal_ingot', minQty: 20, maxQty: 42, weight: 3 },
      { itemId: 'gunpowder', minQty: 15, maxQty: 30, weight: 3 },
      { itemId: 'medical_brew', minQty: 4, maxQty: 8, weight: 3 },
      { itemId: 'tranq_dart', minQty: 8, maxQty: 16, weight: 3 },
      { itemId: 'rifle_ammo', minQty: 16, maxQty: 30, weight: 3 },
      { itemId: 'crossbow', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'fur_armor', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'flak_chest', minQty: 1, maxQty: 1, weight: 1.8 },
      { itemId: 'saddle_tier2', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'canteen', minQty: 1, maxQty: 1, weight: 1.6 },
    ],
  },
  purple: {
    tier: 'purple',
    tierName: 'Tím',
    requiredLevel: 35,
    colorHex: '#c084fc',
    colorNum: 0xc084fc,
    beamRadius: 2.15,
    rollCount: [4, 6],
    lootPool: [
      { itemId: 'metal_ingot', minQty: 30, maxQty: 55, weight: 3 },
      { itemId: 'black_pearl', minQty: 4, maxQty: 10, weight: 2.5 },
      { itemId: 'medical_brew', minQty: 6, maxQty: 10, weight: 3 },
      { itemId: 'tranq_dart', minQty: 12, maxQty: 24, weight: 3 },
      { itemId: 'shocking_tranq_dart', minQty: 4, maxQty: 10, weight: 2.2 },
      { itemId: 'soothing_balm_x10', minQty: 1, maxQty: 2, weight: 2 },
      { itemId: 'longneck_rifle', minQty: 1, maxQty: 1, weight: 1.8 },
      { itemId: 'cryopod', minQty: 2, maxQty: 4, weight: 2 },
      { itemId: 'flak_chest', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'flak_legs', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'rex_saddle', minQty: 1, maxQty: 1, weight: 1.8 },
      { itemId: 'spino_saddle', minQty: 1, maxQty: 1, weight: 1.8 },
    ],
  },
  yellow: {
    tier: 'yellow',
    tierName: 'Vàng',
    requiredLevel: 40,
    colorHex: '#facc15',
    colorNum: 0xfacc15,
    beamRadius: 2.35,
    rollCount: [5, 6],
    lootPool: [
      { itemId: 'metal_ingot', minQty: 45, maxQty: 80, weight: 3 },
      { itemId: 'black_pearl', minQty: 8, maxQty: 18, weight: 3 },
      { itemId: 'alpha_trophy', minQty: 1, maxQty: 2, weight: 1.8 },
      { itemId: 'soothing_balm_x10', minQty: 1, maxQty: 3, weight: 2.5 },
      { itemId: 'shocking_tranq_dart', minQty: 8, maxQty: 16, weight: 3 },
      { itemId: 'medical_brew', minQty: 8, maxQty: 14, weight: 2.5 },
      { itemId: 'assault_rifle', minQty: 1, maxQty: 1, weight: 1.6 },
      { itemId: 'shotgun', minQty: 1, maxQty: 1, weight: 1.6 },
      { itemId: 'tek_armor', minQty: 1, maxQty: 1, weight: 1.2 },
      { itemId: 'saddle_apex', minQty: 1, maxQty: 1, weight: 1.8 },
      { itemId: 'giga_saddle', minQty: 1, maxQty: 1, weight: 1.5 },
      { itemId: 'saddle_dragon', minQty: 1, maxQty: 1, weight: 1.5 },
      { itemId: 'motorboat', minQty: 1, maxQty: 1, weight: 1.0 },
    ],
  },
};

const TIER_ORDER: SupplyDropTier[] = ['white', 'green', 'blue', 'purple', 'yellow'];
const MAX_ACTIVE_DROPS = 2;
const DROP_LIFETIME_SEC = 300; // 5 phút tồn tại
const SPAWN_INTERVAL_MIN = 115; // ~2 phút thả tiếp 1 đợt
const SPAWN_INTERVAL_MAX = 165;
const BEAM_HEIGHT = 240;

interface SupplyDropEntity {
  id: string;
  tier: SupplyDropTier;
  position: THREE.Vector3;
  groundY: number;
  crateY: number;
  landed: boolean;
  remainingSec: number;
  items: InventoryItem[];
  group: THREE.Group;
  crateGroup: THREE.Group;
  beamMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
}

/**
 * Hệ thống Cột Sáng Tiếp Tế Ngẫu Nhiên (Supply Drops / Beacons):
 * - Thả rơi định kỳ 1–2 cột sáng màu Trắng (Lv5), Xanh lá (Lv15), Xanh dương (Lv25), Tím (Lv35), Vàng (Lv40)
 *   trong bán kính 120–250 đơn vị quanh người chơi trên đất liền các hòn đảo.
 * - Tối ưu GPU: 0 shadow casting, dùng additive beam siêu nhẹ, tự hủy gọn gàng khi hết giờ hoặc nhận hết đồ.
 */
export class SupplyDropManager {
  public readonly group = new THREE.Group();

  private drops: SupplyDropEntity[] = [];
  private idSeq = 0;
  private nextSpawnTimer = 14; // Cột đầu tiên rơi sau ~14s để người chơi thấy sớm

  private pickTierForPlayerLevel(playerLevel: number): SupplyDropTier {
    // Ưu tiên bậc gần với cấp người chơi nhưng vẫn có cơ hội xuất hiện cột bậc cao hơn để kích thích khám phá
    const weights: Record<SupplyDropTier, number> = {
      white: playerLevel < 15 ? 4.2 : 1.5,
      green: playerLevel >= 10 && playerLevel < 28 ? 4.0 : 2.2,
      blue: playerLevel >= 20 ? 3.4 : 1.4,
      purple: playerLevel >= 30 ? 3.2 : 0.9,
      yellow: playerLevel >= 36 ? 3.0 : 0.6,
    };
    const total = TIER_ORDER.reduce((sum, t) => sum + weights[t], 0);
    let r = Math.random() * total;
    for (const t of TIER_ORDER) {
      r -= weights[t];
      if (r <= 0) return t;
    }
    return 'green';
  }

  private rollLootForTier(tier: SupplyDropTier): InventoryItem[] {
    const cfg = TIER_CONFIGS[tier];
    const [minRolls, maxRolls] = cfg.rollCount;
    const count = minRolls + Math.floor(Math.random() * (maxRolls - minRolls + 1));
    const totalW = cfg.lootPool.reduce((s, e) => s + e.weight, 0);
    const chosen: InventoryItem[] = [];
    const usedIds = new Set<ItemId>();

    for (let i = 0; i < count; i++) {
      let picked = cfg.lootPool[0];
      for (let attempt = 0; attempt < 6; attempt++) {
        let roll = Math.random() * totalW;
        for (const entry of cfg.lootPool) {
          roll -= entry.weight;
          if (roll <= 0) {
            picked = entry;
            break;
          }
        }
        if (!usedIds.has(picked.itemId)) break;
      }
      usedIds.add(picked.itemId);
      const def = ITEMS[picked.itemId];
      const qty =
        picked.minQty + Math.floor(Math.random() * (picked.maxQty - picked.minQty + 1));
      chosen.push({
        uid: nextItemUid(picked.itemId),
        itemId: picked.itemId,
        quantity: def.stackable ? qty : 1,
        durability: def.maxDurability,
        maxDurability: def.maxDurability,
        spoilRemaining: def.spoilSeconds,
      });
    }

    return chosen;
  }

  private buildDropMesh(tier: SupplyDropTier): {
    group: THREE.Group;
    crateGroup: THREE.Group;
    beamMesh: THREE.Mesh;
    ringMesh: THREE.Mesh;
  } {
    const cfg = TIER_CONFIGS[tier];
    const group = new THREE.Group();

    // 1. Cột ánh sáng chiếu thẳng lên bầu trời (dễ nhìn từ xa khi cưỡi thú bay / đi thuyền)
    const beamGeom = new THREE.CylinderGeometry(
      cfg.beamRadius * 0.45,
      cfg.beamRadius,
      BEAM_HEIGHT,
      10,
      1,
      true
    );
    beamGeom.translate(0, BEAM_HEIGHT * 0.5, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: cfg.colorNum,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beamMesh = new THREE.Mesh(beamGeom, beamMat);
    beamMesh.frustumCulled = false;

    const coreBeamGeom = new THREE.CylinderGeometry(
      cfg.beamRadius * 0.14,
      cfg.beamRadius * 0.26,
      BEAM_HEIGHT,
      8,
      1,
      true
    );
    coreBeamGeom.translate(0, BEAM_HEIGHT * 0.5, 0);
    const coreBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    beamMesh.add(new THREE.Mesh(coreBeamGeom, coreBeamMat));

    // 2. Vòng sáng tiếp đất
    const ringGeom = new THREE.RingGeometry(2.0, 2.75, 24);
    ringGeom.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: cfg.colorNum,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ringMesh = new THREE.Mesh(ringGeom, ringMat);
    ringMesh.position.y = 0.14;

    // 3. Rương pha lê tiếp tế lơ lửng hạ dần từ trên trời
    const crateGroup = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.55,
      flatShading: true,
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: cfg.colorNum,
      emissive: cfg.colorNum,
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.2,
      flatShading: true,
    });

    const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.12, 0), crystalMat);
    coreCrystal.scale.set(0.95, 1.45, 0.95);
    const capTop = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.72, 6), metalMat);
    capTop.position.y = 1.48;
    const capBot = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.72, 6), metalMat);
    capBot.rotation.x = Math.PI;
    capBot.position.y = -1.48;
    const midBand = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.1, 6, 12), metalMat);
    midBand.rotation.x = Math.PI / 2;

    crateGroup.add(coreCrystal, capTop, capBot, midBand);
    group.add(beamMesh, ringMesh, crateGroup);

    return { group, crateGroup, beamMesh, ringMesh };
  }

  private findLandingSpotNear(playerPos: THREE.Vector3): { x: number; y: number; z: number } | null {
    // Giới hạn nghiêm ngặt tối đa 12 lần thử/frame để không bao giờ gây treo CPU giữa đại dương
    const MAX_ATTEMPTS = 12;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const dist = 120 + Math.random() * 130; // Bán kính 120–250 đơn vị quanh người chơi
      const ang = Math.random() * Math.PI * 2;
      const x = playerPos.x + Math.cos(ang) * dist;
      const z = playerPos.z + Math.sin(ang) * dist;
      const y = getTerrainHeight(x, z);
      const biome = getBiomeAt(x, z);
      if (biome === 'ocean' || y < 1.2 || y > 34) continue;
      // Tránh rơi đè sát cột khác
      const tooClose = this.drops.some(
        (d) => Math.hypot(d.position.x - x, d.position.z - z) < 55
      );
      if (tooClose) continue;
      return { x, y, z };
    }
    return null;
  }

  public spawnDropNear(playerPos: THREE.Vector3, playerLevel: number): boolean {
    if (this.drops.length >= MAX_ACTIVE_DROPS) return false;
    const spot = this.findLandingSpotNear(playerPos);
    if (!spot) return false;

    const tier = this.pickTierForPlayerLevel(playerLevel);
    const cfg = TIER_CONFIGS[tier];
    const items = this.rollLootForTier(tier);
    const { group, crateGroup, beamMesh, ringMesh } = this.buildDropMesh(tier);

    group.position.set(spot.x, spot.y, spot.z);
    const startCrateY = 72;
    crateGroup.position.y = startCrateY;
    this.group.add(group);

    this.idSeq += 1;
    const entity: SupplyDropEntity = {
      id: `beacon-${this.idSeq}`,
      tier,
      position: new THREE.Vector3(spot.x, spot.y, spot.z),
      groundY: spot.y,
      crateY: startCrateY,
      landed: false,
      remainingSec: DROP_LIFETIME_SEC,
      items,
      group,
      crateGroup,
      beamMesh,
      ringMesh,
    };
    this.drops.push(entity);

    const dist = Math.round(Math.hypot(spot.x - playerPos.x, spot.z - playerPos.z));
    useGameStore
      .getState()
      .pushNotice(
        `✨ Cột Sáng Tiếp Tế ${cfg.tierName} (Lv ${cfg.requiredLevel}+) đang hạ xuống cách bạn ~${dist}m!`,
        'levelup'
      );
    return true;
  }

  public update(dt: number, elapsed: number, playerPos: THREE.Vector3, playerLevel: number): void {
    // 1. Đếm ngược thả Cột Sáng Tiếp Tế định kỳ
    this.nextSpawnTimer -= dt;
    if (this.nextSpawnTimer <= 0) {
      if (this.drops.length < MAX_ACTIVE_DROPS) {
        this.spawnDropNear(playerPos, playerLevel);
        // 35% cơ hội thả thêm cột thứ 2 nếu bản đồ đang trống
        if (this.drops.length < MAX_ACTIVE_DROPS && Math.random() < 0.35) {
          this.spawnDropNear(playerPos, playerLevel);
        }
      }
      this.nextSpawnTimer =
        SPAWN_INTERVAL_MIN + Math.random() * (SPAWN_INTERVAL_MAX - SPAWN_INTERVAL_MIN);
    }

    // 2. Cập nhật hoạt ảnh rơi, xoay pha lê & hết hạn
    const store = useGameStore.getState();
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.remainingSec -= dt;

      if (!d.landed) {
        d.crateY = Math.max(1.85, d.crateY - 6.2 * dt);
        if (d.crateY <= 1.86) {
          d.crateY = 1.85;
          d.landed = true;
        }
      }

      const hover = d.landed ? Math.sin(elapsed * 2.4 + i) * 0.22 : 0;
      d.crateGroup.position.y = d.crateY + hover;
      d.crateGroup.rotation.y = elapsed * 0.9 + i;

      const pulse = 0.85 + Math.sin(elapsed * 3.1 + i) * 0.15;
      d.ringMesh.scale.setScalar(pulse);
      (d.beamMesh.material as THREE.MeshBasicMaterial).opacity =
        d.remainingSec < 12 ? (d.remainingSec / 12) * 0.24 : 0.2 + pulse * 0.06;

      if (d.remainingSec <= 0 || d.items.length === 0) {
        if (store.activeSupplyDropId === d.id) {
          store.closeSupplyDropModal();
        }
        this.removeDropAt(i);
      }
    }
  }

  public findNearestDrop(playerPos: THREE.Vector3, maxDist = 5.8): SupplyDropHint | null {
    let best: SupplyDropEntity | null = null;
    let bestDist = maxDist;
    for (const d of this.drops) {
      const dist = Math.hypot(d.position.x - playerPos.x, d.position.z - playerPos.z);
      if (dist <= bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    if (!best) return null;
    const cfg = TIER_CONFIGS[best.tier];
    return {
      id: best.id,
      tier: best.tier,
      tierName: cfg.tierName,
      requiredLevel: cfg.requiredLevel,
      colorHex: cfg.colorHex,
      distance: Math.round(bestDist),
      itemCount: best.items.length,
      landed: best.landed,
    };
  }

  public getDropSnapshot(dropId: string): SupplyDropSnapshot | null {
    const d = this.drops.find((e) => e.id === dropId);
    if (!d) return null;
    const cfg = TIER_CONFIGS[d.tier];
    return {
      id: d.id,
      tier: d.tier,
      tierName: cfg.tierName,
      requiredLevel: cfg.requiredLevel,
      colorHex: cfg.colorHex,
      remainingSec: Math.max(0, Math.ceil(d.remainingSec)),
      items: d.items.map((it) => ({ ...it })),
    };
  }

  public canOpenDrop(dropId: string): { ok: true; drop: SupplyDropEntity } | { ok: false; reason: string } {
    const d = this.drops.find((e) => e.id === dropId);
    if (!d) return { ok: false, reason: 'Cột sáng tiếp tế đã biến mất!' };
    if (!d.landed) {
      return { ok: false, reason: 'Rương tiếp tế đang hạ xuống, hãy đợi chạm đất!' };
    }
    const cfg = TIER_CONFIGS[d.tier];
    const level = useGameStore.getState().level;
    if (level < cfg.requiredLevel) {
      return {
        ok: false,
        reason: `Cần đạt Cấp ${cfg.requiredLevel} để mở Cột Tiếp Tế ${cfg.tierName} (hiện Cấp ${level})!`,
      };
    }
    return { ok: true, drop: d };
  }

  public takeItem(dropId: string, itemUid: string): boolean {
    const check = this.canOpenDrop(dropId);
    if (!check.ok) {
      useGameStore.getState().pushNotice(check.reason, 'warning');
      return false;
    }
    const d = check.drop;
    const idx = d.items.findIndex((it) => it.uid === itemUid);
    if (idx === -1) return false;
    const [item] = d.items.splice(idx, 1);

    const store = useGameStore.getState();
    store.addInventoryItemSilent(item);
    soundManager.playSupplyDropOpen();
    store.pushNotice(`📦 Nhận ${ITEMS[item.itemId].name} ×${item.quantity} từ Cột Tiếp Tế!`);

    if (d.items.length === 0) {
      store.closeSupplyDropModal();
      const dropIdx = this.drops.indexOf(d);
      if (dropIdx !== -1) this.removeDropAt(dropIdx);
    } else {
      store.setActiveSupplyDropSnapshot(this.getDropSnapshot(dropId));
    }
    return true;
  }

  public takeAll(dropId: string): boolean {
    const check = this.canOpenDrop(dropId);
    if (!check.ok) {
      useGameStore.getState().pushNotice(check.reason, 'warning');
      return false;
    }
    const d = check.drop;
    if (d.items.length === 0) return false;

    const store = useGameStore.getState();
    const count = d.items.length;
    for (const item of d.items) {
      store.addInventoryItemSilent(item);
    }
    d.items = [];
    soundManager.playSupplyDropOpen();
    store.gainXp(60 + TIER_CONFIGS[d.tier].requiredLevel * 6);
    store.pushNotice(
      `✨ Đã thu hoạch toàn bộ ${count} vật phẩm từ Cột Tiếp Tế ${TIER_CONFIGS[d.tier].tierName}!`,
      'levelup'
    );
    store.closeSupplyDropModal();
    const dropIdx = this.drops.indexOf(d);
    if (dropIdx !== -1) this.removeDropAt(dropIdx);
    return true;
  }

  public getMarkers(): SupplyDropMarker[] {
    return this.drops.map((d) => {
      const cfg = TIER_CONFIGS[d.tier];
      return {
        id: d.id,
        tier: d.tier,
        tierName: cfg.tierName,
        requiredLevel: cfg.requiredLevel,
        colorHex: cfg.colorHex,
        x: d.position.x,
        z: d.position.z,
        remainingSec: Math.max(0, Math.ceil(d.remainingSec)),
      };
    });
  }

  public reset(): void {
    while (this.drops.length > 0) {
      this.removeDropAt(this.drops.length - 1);
    }
    this.nextSpawnTimer = 14;
  }

  private removeDropAt(index: number): void {
    const [d] = this.drops.splice(index, 1);
    this.group.remove(d.group);
    disposeObjectGroup(d.group);
  }

  public dispose(): void {
    while (this.drops.length > 0) {
      this.removeDropAt(this.drops.length - 1);
    }
  }
}

import * as THREE from 'three';
import { ITEMS } from '../data/items';
import { getRecipeById, RECIPES } from '../data/recipes';
import {
  countItemInList,
  getItemSpoilTime,
  getMaxCraftableCount,
  MAX_INVENTORY_SLOTS,
  nextItemUid,
  tickInventoryListSpoil,
  useGameStore,
} from '../store/gameStore';
import {
  BedMarker,
  BuildingHint,
  BuildingItemKey,
  DinoSizeClass,
  GraphicsQuality,
  InventoryItem,
  ItemId,
  RecipeDefinition,
  StationSnapshot,
} from '../types/game';
import { getProceduralTextures } from './TextureGenerator';
import { soundManager } from './SoundManager';
import { disposeObjectGroup } from './ToolMeshFactory';
import { World } from './World';

export const GRID_SIZE = 4.0;
const FOUNDATION_TOP_HEIGHT = 0.54;
const CAMPFIRE_COOK_SECONDS = 3.0;
const FORGE_SMELT_SECONDS = 4.0;
const WOOD_FUEL_SECONDS = 16.0;

export interface SerializedBuilding {
  id: string;
  kind: BuildingItemKey;
  position: { x: number; y: number; z: number };
  rotationY: number;
  isOpen: boolean;
  isLit: boolean;
  fuelRemaining: number;
  processProgress: number;
  inventory: InventoryItem[];
}

export interface PlacedBuilding {
  id: string;
  kind: BuildingItemKey;
  position: THREE.Vector3;
  rotationY: number;
  isOpen: boolean;
  doorAngle: number;
  isLit: boolean;
  fuelRemaining: number;
  processTimer: number;
  inventory: InventoryItem[];
  maxSlots: number;
  group: THREE.Group;
  doorPivotL?: THREE.Group;
  doorPivotR?: THREE.Group;
  flameGroup?: THREE.Object3D;
}

interface BuildParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

type BuildPlacementCategory = 'foundation' | 'wall' | 'door' | 'gate' | 'station';

function getBuildingCategory(kind: BuildingItemKey): BuildPlacementCategory {
  if (
    kind === 'thatch_foundation' ||
    kind === 'wood_foundation' ||
    kind === 'stone_foundation' ||
    kind === 'metal_foundation'
  ) {
    return 'foundation';
  }
  if (
    kind === 'thatch_wall' ||
    kind === 'wood_wall' ||
    kind === 'stone_wall' ||
    kind === 'metal_wall'
  ) {
    return 'wall';
  }
  if (kind === 'wood_door') return 'door';
  if (kind === 'dino_gate') return 'gate';
  return 'station';
}

const MORTAR_EXTRA_RECIPE_IDS = new Set([
  'recipe_poison_narcotic',
  'recipe_gunpowder',
  'recipe_gunpowder_bulk',
  'recipe_medical_brew',
  'recipe_soothing_balm_x10',
  'recipe_soothing_balm_x10_bulk',
]);

const FABRICATOR_RECIPE_IDS = new Set([
  'recipe_shotgun',
  'recipe_shotgun_ammo',
  'recipe_canteen',
  'recipe_metal_foundation',
  'recipe_metal_wall',
  'recipe_shocking_tranq_dart',
  'recipe_shocking_tranq_dart_bulk',
  'recipe_assault_rifle',
  'recipe_tek_armor',
  'recipe_saddle_dragon',
  'recipe_tek_rifle',
  'recipe_cryopod',
  'recipe_mythic_apex_saddle',
  'recipe_sovereign_tek_armor',
  'recipe_sovereign_tek_blade',
  'recipe_sovereign_tek_rifle',
]);

/** Lấy danh sách công thức đã mở khóa tương ứng với từng trạm chế tạo */
export function getStationCraftableRecipes(
  kind: BuildingItemKey,
  unlockedEngrams: string[]
): RecipeDefinition[] {
  const unlockedSet = new Set(unlockedEngrams);
  return RECIPES.filter((r) => {
    if (!unlockedSet.has(r.engramId)) return false;
    if (kind === 'mortar_pestle') {
      return r.craftedAt === 'mortar_pestle' || MORTAR_EXTRA_RECIPE_IDS.has(r.id);
    }
    if (kind === 'smithy') {
      return (
        r.craftedAt === 'smithy' ||
        r.ingredients.some((i) => i.itemId === 'metal' || i.altItemId === 'metal')
      );
    }
    if (kind === 'fabricator') {
      return FABRICATOR_RECIPE_IDS.has(r.id);
    }
    if (kind === 'campfire') {
      return r.id === 'recipe_cooked_meat' || r.id === 'recipe_medical_brew';
    }
    if (kind === 'refining_forge') {
      return r.id === 'recipe_charcoal';
    }
    return false;
  });
}

function getStationMaxSlots(kind: BuildingItemKey): number {
  switch (kind) {
    case 'storage_box':
      return 20;
    case 'fabricator':
      return 16;
    case 'smithy':
      return 14;
    case 'refining_forge':
      return 10;
    case 'mortar_pestle':
      return 10;
    case 'campfire':
      return 8;
    default:
      return 0;
  }
}

function hasStationInterface(kind: BuildingItemKey): boolean {
  return (
    kind === 'campfire' ||
    kind === 'refining_forge' ||
    kind === 'storage_box' ||
    kind === 'sleeping_bag' ||
    kind === 'simple_bed' ||
    kind === 'mortar_pestle' ||
    kind === 'smithy' ||
    kind === 'fabricator'
  );
}

function getStationColliderHalfExtents(kind: BuildingItemKey): { hx: number; hz: number } | null {
  switch (kind) {
    case 'storage_box':
      return { hx: 0.72, hz: 0.48 };
    case 'refining_forge':
      return { hx: 1.05, hz: 1.05 };
    case 'smithy':
      return { hx: 1.0, hz: 0.62 };
    case 'fabricator':
      return { hx: 1.12, hz: 0.68 };
    case 'mortar_pestle':
      return { hx: 0.56, hz: 0.56 };
    case 'broodmother_trophy':
    case 'megapithecus_trophy':
    case 'dragon_trophy':
    case 'sovereign_trophy':
      return { hx: 0.58, hz: 0.58 };
    default:
      return null;
  }
}

function resolveObb2D(
  pos: THREE.Vector3,
  radius: number,
  cx: number,
  cz: number,
  rotY: number,
  hx: number,
  hz: number
): void {
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const cos = Math.cos(-rotY);
  const sin = Math.sin(-rotY);
  // Chuyển tâm thực thể vào hệ tọa độ cục bộ của công trình
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  const clampedX = Math.max(-hx, Math.min(hx, lx));
  const clampedZ = Math.max(-hz, Math.min(hz, lz));

  let diffX = lx - clampedX;
  let diffZ = lz - clampedZ;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= radius * radius) return;

  let pushLX = 0;
  let pushLZ = 0;

  if (distSq > 0.00001) {
    const dist = Math.sqrt(distSq);
    const pen = radius - dist;
    pushLX = (diffX / dist) * pen;
    pushLZ = (diffZ / dist) * pen;
  } else {
    // Thực thể ở sâu bên trong OBB -> đẩy ra cạnh gần nhất
    const penX = hx + radius - Math.abs(lx);
    const penZ = hz + radius - Math.abs(lz);
    if (penX < penZ) {
      pushLX = lx >= 0 ? penX : -penX;
    } else {
      pushLZ = lz >= 0 ? penZ : -penZ;
    }
  }

  const invCos = Math.cos(rotY);
  const invSin = Math.sin(rotY);
  pos.x += pushLX * invCos - pushLZ * invSin;
  pos.z += pushLX * invSin + pushLZ * invCos;
}

export class BuildingManager {
  public readonly group = new THREE.Group();
  public onBuildingPlaced?: (building: SerializedBuilding) => void;
  public onBuildingRemoved?: (buildingId: string) => void;
  public onDoorToggled?: (buildingId: string, isOpen: boolean) => void;
  public onBuildingStateChanged?: (building: SerializedBuilding) => void;

  private buildings: PlacedBuilding[] = [];
  private particles: BuildParticle[] = [];
  private particleGeom = new THREE.BoxGeometry(0.15, 0.15, 0.15);

  private ghostGroup: THREE.Group | null = null;
  private ghostKind: BuildingItemKey | null = null;
  private ghostValid = false;
  private ghostSnapped = false;
  private ghostPosition = new THREE.Vector3();
  private ghostRotationY = 0;
  private manualRotationSteps = 0;

  private world: World;
  private quality: GraphicsQuality;
  private idSeq = 0;
  private elapsed = 0;

  constructor(world: World, quality: GraphicsQuality) {
    this.world = world;
    this.quality = quality;
  }

  public rotateGhost90(): void {
    this.manualRotationSteps = (this.manualRotationSteps + 1) % 4;
    const deg = this.manualRotationSteps * 90;
    useGameStore.getState().pushNotice(`Xoay hướng công trình: ${deg}°`);
  }

  public getManualRotationDeg(): number {
    return this.manualRotationSteps * 90;
  }

  private createBuildingMesh(
    kind: BuildingItemKey,
    isGhost = false
  ): {
    group: THREE.Group;
    doorPivotL?: THREE.Group;
    doorPivotR?: THREE.Group;
    flameGroup?: THREE.Object3D;
  } {
    const group = new THREE.Group();
    const tex = getProceduralTextures();

    const makeMat = (
      color: number,
      metalness = 0.0,
      roughness = 0.92,
      map?: THREE.Texture,
      bumpMap?: THREE.Texture,
      emissive = 0x000000,
      emissiveIntensity = 0
    ) =>
      new THREE.MeshStandardMaterial({
        color: isGhost ? 0x22c55e : color,
        map: isGhost ? undefined : map,
        bumpMap: isGhost ? undefined : bumpMap,
        bumpScale: bumpMap ? 0.12 : 0,
        emissive: isGhost ? 0x16a34a : emissive,
        emissiveIntensity: isGhost ? 0.48 : emissiveIntensity,
        metalness: isGhost ? 0 : metalness,
        roughness: isGhost ? 0.5 : roughness,
        transparent: isGhost,
        opacity: isGhost ? 0.56 : 1,
        flatShading: true,
      });

    const thatchMat = makeMat(0xc8a962, 0.0, 0.95, tex.barkDiffuse, tex.barkBump);
    const woodMat = makeMat(0x8c5c34, 0.0, 0.91, tex.barkDiffuse, tex.barkBump);
    const darkWoodMat = makeMat(0x5b3a1e, 0.0, 0.93, tex.barkDiffuse, tex.barkBump);
    const stoneMat = makeMat(0x7c7670, 0.03, 0.93, tex.rockDiffuse, tex.rockBump);
    const trimStoneMat = makeMat(0x57534e, 0.05, 0.94, tex.rockDiffuse, tex.rockBump);
    const metalMat = makeMat(0x94a3b8, 0.58, 0.38);
    const darkMetalMat = makeMat(0x475569, 0.62, 0.42);
    const clothMat = makeMat(0xd6c7a1, 0.0, 0.94, tex.leatherDiffuse);

    // === 1. NỀN (FOUNDATION 4x4 CHUẨN BẮT LƯỚI + CHÂN ĐẾ CHỐNG HỞ ĐỊA HÌNH DỐC) ===
    if (
      kind === 'thatch_foundation' ||
      kind === 'wood_foundation' ||
      kind === 'stone_foundation' ||
      kind === 'metal_foundation'
    ) {
      const topMat =
        kind === 'thatch_foundation'
          ? thatchMat
          : kind === 'wood_foundation'
          ? woodMat
          : kind === 'stone_foundation'
          ? stoneMat
          : metalMat;
      const baseMat =
        kind === 'metal_foundation'
          ? darkMetalMat
          : kind === 'stone_foundation'
          ? trimStoneMat
          : darkWoodMat;

      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(GRID_SIZE, FOUNDATION_TOP_HEIGHT, GRID_SIZE),
        topMat
      );
      slab.position.y = FOUNDATION_TOP_HEIGHT * 0.5;
      group.add(slab);

      // Chân đế ăn sâu xuống dưới để nền trên đồi dốc luôn vững chắc, không lơ lửng
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(GRID_SIZE - 0.14, 1.5, GRID_SIZE - 0.14),
        baseMat
      );
      skirt.position.y = -0.75;
      group.add(skirt);

      for (const sx of [-1.85, 1.85]) {
        for (const sz of [-1.85, 1.85]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.28), baseMat);
          post.position.set(sx, 0.28, sz);
          group.add(post);
        }
      }
      return { group };
    }

    // === 2. TƯỜNG (WALL 4.0 x 3.2) ===
    if (
      kind === 'thatch_wall' ||
      kind === 'wood_wall' ||
      kind === 'stone_wall' ||
      kind === 'metal_wall'
    ) {
      const mat =
        kind === 'thatch_wall'
          ? thatchMat
          : kind === 'wood_wall'
          ? woodMat
          : kind === 'stone_wall'
          ? stoneMat
          : metalMat;
      const trimMat =
        kind === 'metal_wall'
          ? darkMetalMat
          : kind === 'stone_wall'
          ? trimStoneMat
          : darkWoodMat;

      const wall = new THREE.Mesh(new THREE.BoxGeometry(GRID_SIZE, 3.2, 0.34), mat);
      wall.position.y = 1.6;
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(GRID_SIZE + 0.06, 0.2, 0.42), trimMat);
      topBeam.position.y = 3.16;
      const botBeam = new THREE.Mesh(new THREE.BoxGeometry(GRID_SIZE + 0.04, 0.18, 0.4), trimMat);
      botBeam.position.y = 0.09;
      group.add(wall, topBeam, botBeam);

      for (const sx of [-1.9, 0, 1.9]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 0.4), trimMat);
        pillar.position.set(sx, 1.6, 0);
        group.add(pillar);
      }
      return { group };
    }

    // === 3. CỬA GỖ (WOOD DOOR CÓ BẢN LỀ XOAY MỞ / ĐÓNG MƯỢT MÀ) ===
    if (kind === 'wood_door') {
      const leftPost = new THREE.Mesh(new THREE.BoxGeometry(1.06, 3.2, 0.36), woodMat);
      leftPost.position.set(-1.47, 1.6, 0);
      const rightPost = leftPost.clone();
      rightPost.position.x = 1.47;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(GRID_SIZE, 0.72, 0.4), darkWoodMat);
      lintel.position.set(0, 2.84, 0);

      // Bản lề cửa xoay quanh cạnh trái của khung cửa (x = -0.92)
      const doorPivotL = new THREE.Group();
      doorPivotL.position.set(-0.92, 0, 0);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.82, 2.46, 0.16), darkWoodMat);
      leaf.position.set(0.91, 1.24, 0);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.18, 0.22), woodMat);
      brace.position.set(0.91, 1.25, 0);
      const handle = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), darkMetalMat);
      handle.position.set(1.58, 1.18, 0.13);
      const handleBack = handle.clone();
      handleBack.position.z = -0.13;
      doorPivotL.add(leaf, brace, handle, handleBack);

      group.add(leftPost, rightPost, lintel, doorPivotL);
      return { group, doorPivotL };
    }

    // === 4. CỔNG ĐÁ LỚN (DINO GATE 2 CÁNH XOAY MỞ CHO KHỦNG LONG ĐI QUA) ===
    if (kind === 'dino_gate') {
      const postL = new THREE.Mesh(new THREE.BoxGeometry(1.25, 5.6, 1.2), stoneMat);
      postL.position.set(-3.38, 2.8, 0);
      const postR = postL.clone();
      postR.position.x = 3.38;
      const archTop = new THREE.Mesh(new THREE.BoxGeometry(8.0, 1.05, 1.32), trimStoneMat);
      archTop.position.set(0, 5.55, 0);

      const doorPivotL = new THREE.Group();
      doorPivotL.position.set(-2.74, 0, 0);
      const gateLeafL = new THREE.Mesh(new THREE.BoxGeometry(2.72, 4.95, 0.26), darkWoodMat);
      gateLeafL.position.set(1.36, 2.48, 0);
      const ironBandL = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.28, 0.32), darkMetalMat);
      ironBandL.position.set(1.36, 2.4, 0);
      doorPivotL.add(gateLeafL, ironBandL);

      const doorPivotR = new THREE.Group();
      doorPivotR.position.set(2.74, 0, 0);
      const gateLeafR = new THREE.Mesh(new THREE.BoxGeometry(2.72, 4.95, 0.26), darkWoodMat);
      gateLeafR.position.set(-1.36, 2.48, 0);
      const ironBandR = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.28, 0.32), darkMetalMat);
      ironBandR.position.set(-1.36, 2.4, 0);
      doorPivotR.add(gateLeafR, ironBandR);

      group.add(postL, postR, archTop, doorPivotL, doorPivotR);
      return { group, doorPivotL, doorPivotR };
    }

    // === 5. LỬA TRẠI (CAMPFIRE — CÓ NGỌN LỬA + POINTLIGHT BẬT/TẮT THEO TRẠNG THÁI ĐỐT) ===
    if (kind === 'campfire') {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat);
        rock.position.set(Math.cos(a) * 0.72, 0.14, Math.sin(a) * 0.72);
        group.add(rock);
      }
      for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.05, 5), darkWoodMat);
        log.rotation.z = Math.PI / 2 - 0.18;
        log.rotation.y = (i / 3) * Math.PI;
        log.position.y = 0.2;
        group.add(log);
      }
      const flameGroup = new THREE.Group();
      flameGroup.position.y = 0.3;
      const outerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.9, 6),
        isGhost ? makeMat(0x22c55e) : new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      outerFlame.position.y = 0.36;
      const innerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.58, 5),
        isGhost ? makeMat(0x22c55e) : new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      innerFlame.position.y = 0.26;
      flameGroup.add(outerFlame, innerFlame);
      flameGroup.visible = isGhost;
      group.add(flameGroup);
      // Ánh sáng thực thời của Lửa trại được cấp từ Light Pool 4 PointLight cố định trong Engine.ts (0 biên dịch lại shader!)
      return { group, flameGroup };
    }

    // === 6. LÒ NUNG ĐÁ (REFINING FORGE — CÓ ÁNH LỬA + POINTLIGHT KHI ĐANG NUNG) ===
    if (kind === 'refining_forge') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.18, 1.38, 7), stoneMat);
      base.position.y = 0.69;
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.94, 1.52, 7), trimStoneMat);
      chimney.position.y = 2.08;
      const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 0.42), trimStoneMat);
      firebox.position.set(0, 0.52, 0.9);
      const flameGroup = new THREE.Group();
      flameGroup.position.set(0, 0.5, 1.04);
      const ember = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.46, 0.24),
        isGhost ? makeMat(0x22c55e) : new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      const core = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.48, 5),
        isGhost ? makeMat(0x22c55e) : new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      core.position.y = 0.08;
      flameGroup.add(ember, core);
      flameGroup.visible = isGhost;
      group.add(base, chimney, firebox, flameGroup);
      // Ánh sáng thực thời của Lò nung được cấp từ Light Pool 4 PointLight cố định trong Engine.ts
      return { group, flameGroup };
    }

    // === 7. RƯƠNG GỖ (STORAGE BOX 20 Ô) ===
    if (kind === 'storage_box') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.82, 0.86), woodMat);
      body.position.y = 0.41;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.2, 0.92), darkWoodMat);
      lid.position.y = 0.88;
      const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.86, 0.9), darkMetalMat);
      bandL.position.set(-0.46, 0.45, 0);
      const bandR = bandL.clone();
      bandR.position.x = 0.46;
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.1), metalMat);
      clasp.position.set(0, 0.76, 0.45);
      group.add(body, lid, bandL, bandR, clasp);
      return { group };
    }

    // === 8. TÚI NGỦ & GIƯỜNG GỖ ===
    if (kind === 'sleeping_bag') {
      const matMesh = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.14, 2.05), clothMat);
      matMesh.position.y = 0.08;
      const blanket = new THREE.Mesh(
        new THREE.BoxGeometry(0.98, 0.12, 1.38),
        makeMat(0x9a6b42, 0.0, 0.94, tex.leatherDiffuse)
      );
      blanket.position.set(0, 0.15, 0.22);
      const pillow = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.84, 6), clothMat);
      pillow.rotation.z = Math.PI / 2;
      pillow.position.set(0, 0.2, -0.74);
      group.add(matMesh, blanket, pillow);
      return { group };
    }

    if (kind === 'simple_bed') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 2.35), woodMat);
      frame.position.y = 0.44;
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.2, 2.15), clothMat);
      mattress.position.y = 0.62;
      const blanket = new THREE.Mesh(
        new THREE.BoxGeometry(1.28, 0.14, 1.45),
        makeMat(0x2d6a4f, 0.0, 0.94, tex.leatherDiffuse)
      );
      blanket.position.set(0, 0.69, 0.28);
      const headBoard = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.9, 0.14), darkWoodMat);
      headBoard.position.set(0, 0.7, -1.14);
      for (const sx of [-0.6, 0.6]) {
        for (const sz of [-1.04, 1.04]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.14), darkWoodMat);
          leg.position.set(sx, 0.22, sz);
          group.add(leg);
        }
      }
      group.add(frame, mattress, blanket, headBoard);
      return { group };
    }

    // === 9. CỐI GIÃ THUỐC / BÀN RÈN / BÀN CÔNG NGHIỆP ===
    if (kind === 'mortar_pestle') {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.66, 0.48, 7), woodMat);
      stand.position.y = 0.24;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.32, 0.38, 8), stoneMat);
      bowl.position.y = 0.65;
      const pestle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.54, 6), trimStoneMat);
      pestle.position.set(0.12, 0.9, 0);
      pestle.rotation.z = -0.42;
      group.add(stand, bowl, pestle);
      return { group };
    }

    if (kind === 'smithy') {
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.84, 1.08), darkWoodMat);
      table.position.y = 0.42;
      const anvilBase = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.42), darkMetalMat);
      anvilBase.position.set(-0.4, 1.0, 0);
      const anvilTop = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.46), metalMat);
      anvilTop.position.set(-0.35, 1.26, 0);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.52, 0.12), woodMat);
      rack.position.set(0.46, 1.06, -0.35);
      group.add(table, anvilBase, anvilTop, rack);
      return { group };
    }

    // === 10. BỆ CÚP CHIẾN THẮNG TRÙM CUỐI OBELISK & TITAN CHÚA TỂ (TRƯNG BÀY TẠI CĂN CỨ) ===
    if (
      kind === 'broodmother_trophy' ||
      kind === 'megapithecus_trophy' ||
      kind === 'dragon_trophy' ||
      kind === 'sovereign_trophy'
    ) {
      const accentHex =
        kind === 'broodmother_trophy'
          ? 0x22c55e
          : kind === 'megapithecus_trophy'
          ? 0x38bdf8
          : kind === 'sovereign_trophy'
          ? 0xff4500
          : 0xf59e0b;
      const goldMat = isGhost
        ? makeMat(0x22c55e)
        : makeMat(0xeab308, 0.55, 0.32, undefined, undefined, 0xb45309, 0.25);
      const obsidianMat = isGhost
        ? makeMat(0x22c55e)
        : makeMat(0x18181b, 0.35, 0.58, tex.rockDiffuse, tex.rockBump, 0x3b0d0c, 0.22);
      const glowMat = isGhost
        ? makeMat(0x22c55e)
        : new THREE.MeshStandardMaterial({
            color: accentHex,
            emissive: accentHex,
            emissiveIntensity: kind === 'sovereign_trophy' ? 1.4 : 0.85,
            roughness: 0.28,
            metalness: 0.3,
          });

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.78, 0.34, 8),
        kind === 'sovereign_trophy' ? obsidianMat : trimStoneMat
      );
      base.position.y = 0.17;
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.48, 0.92, 8),
        kind === 'sovereign_trophy' ? obsidianMat : darkMetalMat
      );
      pillar.position.y = 0.8;
      const crownRing = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.46, 0.16, 8), goldMat);
      crownRing.position.y = 1.32;
      const coreOrb = new THREE.Mesh(
        new THREE.OctahedronGeometry(kind === 'sovereign_trophy' ? 0.42 : 0.34, 0),
        glowMat
      );
      coreOrb.position.y = 1.86;

      group.add(base, pillar, crownRing, coreOrb);

      if (kind === 'broodmother_trophy') {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const leg = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.52, 4), darkMetalMat);
          leg.position.set(Math.cos(a) * 0.34, 1.72, Math.sin(a) * 0.34);
          leg.rotation.z = Math.cos(a) * 0.85;
          leg.rotation.x = -Math.sin(a) * 0.85;
          group.add(leg);
        }
      } else if (kind === 'megapithecus_trophy') {
        const shL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), glowMat);
        shL.position.set(-0.34, 1.74, 0);
        const shR = shL.clone();
        shR.position.x = 0.34;
        group.add(shL, shR);
      } else if (kind === 'sovereign_trophy') {
        // Vương miện hắc diện thạch + sừng dung nham Titan Chúa Tể (0 PointLight)
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.65, 5), obsidianMat);
          spike.position.set(Math.cos(a) * 0.44, 1.66, Math.sin(a) * 0.44);
          spike.rotation.z = -Math.cos(a) * 0.38;
          spike.rotation.x = Math.sin(a) * 0.38;
          group.add(spike);
        }
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.045, 6, 18), glowMat);
        halo.position.y = 1.88;
        halo.rotation.x = Math.PI * 0.45;
        group.add(halo);
      } else {
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.95, 4), goldMat);
          wing.position.set(side * 0.46, 1.98, -0.05);
          wing.rotation.z = -side * 0.95;
          wing.scale.set(0.9, 1.0, 0.25);
          group.add(wing);
        }
      }
      return { group };
    }

    // fabricator
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.06, 1.22), darkMetalMat);
    chassis.position.y = 0.53;
    const consoleTop = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.32, 1.06), metalMat);
    consoleTop.position.y = 1.2;
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.56, 0.08),
      isGhost ? makeMat(0x22c55e) : makeMat(0x0ea5e9, 0.2, 0.3, undefined, undefined, 0x38bdf8, 0.85)
    );
    screen.position.set(0, 1.64, -0.38);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.18), metalMat);
    arm.position.set(0.76, 1.58, 0.15);
    arm.rotation.z = 0.32;
    group.add(chassis, consoleTop, screen, arm);
    return { group };
  }

  /**
   * Tìm chiều cao mặt sàn Nền nếu thực thể đứng trên 1 Nền đã xây
   */
  public getSupportFloorY(x: number, z: number, currentY: number): number | null {
    let bestTop: number | null = null;
    const half = GRID_SIZE * 0.5 + 0.12;
    for (const b of this.buildings) {
      if (getBuildingCategory(b.kind) !== 'foundation') continue;
      const dx = x - b.position.x;
      const dz = z - b.position.z;
      const cos = Math.cos(-b.rotationY);
      const sin = Math.sin(-b.rotationY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= half && Math.abs(lz) <= half) {
        const topY = b.position.y + FOUNDATION_TOP_HEIGHT;
        if (currentY >= b.position.y - 0.55 && (bestTop === null || topY > bestTop)) {
          bestTop = topY;
        }
      }
    }
    return bestTop;
  }

  private findFoundationSurfaceAt(x: number, z: number): PlacedBuilding | null {
    const half = GRID_SIZE * 0.5;
    for (const b of this.buildings) {
      if (getBuildingCategory(b.kind) !== 'foundation') continue;
      const dx = x - b.position.x;
      const dz = z - b.position.z;
      const cos = Math.cos(-b.rotationY);
      const sin = Math.sin(-b.rotationY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= half && Math.abs(lz) <= half) {
        return b;
      }
    }
    return null;
  }

  /**
   * Cập nhật bóng xem trước (Ghost Preview) có Snap-to-Grid:
   * - Nền (4×4) tự hít khít 4 cạnh của Nền đã đặt.
   * - Tường / Cửa gỗ / Cổng đá tự hít thẳng đứng dọc theo cạnh Nền đã đặt.
   * - Công trình chức năng tự đặt phẳng lên mặt Nền nếu đứng trên nhà.
   */
  public updateGhostPreview(
    kind: BuildingItemKey | null,
    playerPos: THREE.Vector3,
    yaw: number
  ): void {
    if (!kind) {
      this.clearGhost();
      return;
    }

    if (this.ghostKind !== kind) {
      this.clearGhost();
      this.ghostKind = kind;
      const built = this.createBuildingMesh(kind, true);
      this.ghostGroup = built.group;
      this.group.add(this.ghostGroup);
    }
    if (!this.ghostGroup) return;

    const cat = getBuildingCategory(kind);
    const placeDist = cat === 'gate' ? 6.6 : cat === 'foundation' ? 5.2 : cat === 'wall' || cat === 'door' ? 4.8 : 3.8;
    const rawX = playerPos.x - Math.sin(yaw) * placeDist;
    const rawZ = playerPos.z - Math.cos(yaw) * placeDist;
    const rawTerrainY = this.world.getTerrainHeight(rawX, rawZ);

    // Góc xoay chuẩn theo bước 90° từ hướng nhìn + phím [R]
    const baseQuarterRot =
      Math.round(yaw / (Math.PI * 0.5)) * (Math.PI * 0.5) +
      this.manualRotationSteps * (Math.PI * 0.5);

    let finalX = rawX;
    let finalY = rawTerrainY;
    let finalZ = rawZ;
    let finalRot = baseQuarterRot;
    let snapped = false;

    if (cat === 'foundation') {
      // Hít khít vào 4 cạnh của các Nền có sẵn (khoảng cách đúng GRID_SIZE = 4.0)
      let bestDist = 3.2;
      for (const b of this.buildings) {
        if (getBuildingCategory(b.kind) !== 'foundation') continue;
        const cos = Math.cos(b.rotationY);
        const sin = Math.sin(b.rotationY);
        const dirs: Array<[number, number]> = [
          [cos, -sin],
          [-cos, sin],
          [sin, cos],
          [-sin, -cos],
        ];
        for (const [dx, dz] of dirs) {
          const cx = b.position.x + dx * GRID_SIZE;
          const cz = b.position.z + dz * GRID_SIZE;
          const d = Math.hypot(cx - rawX, cz - rawZ);
          if (d < bestDist) {
            const occupied = this.buildings.some(
              (o) =>
                getBuildingCategory(o.kind) === 'foundation' &&
                Math.hypot(o.position.x - cx, o.position.z - cz) < 1.2
            );
            if (!occupied) {
              bestDist = d;
              finalX = cx;
              finalZ = cz;
              // Giữ cùng độ cao sàn để sàn nhà phẳng liền mạch (giới hạn chênh địa hình ±1.4m)
              const localTerr = this.world.getTerrainHeight(cx, cz);
              finalY = THREE.MathUtils.clamp(b.position.y, localTerr - 0.9, localTerr + 1.45);
              finalRot = b.rotationY + this.manualRotationSteps * (Math.PI * 0.5);
              snapped = true;
            }
          }
        }
      }
    } else if (cat === 'wall' || cat === 'door' || cat === 'gate') {
      // Hít thẳng đứng dọc theo 4 cạnh của Nền đã đặt!
      let bestDist = cat === 'gate' ? 3.8 : 2.9;
      const half = GRID_SIZE * 0.5;
      for (const b of this.buildings) {
        if (getBuildingCategory(b.kind) !== 'foundation') continue;
        const cos = Math.cos(b.rotationY);
        const sin = Math.sin(b.rotationY);
        const edges: Array<{ cx: number; cz: number; rot: number }> = [
          { cx: b.position.x + sin * half, cz: b.position.z + cos * half, rot: b.rotationY },
          { cx: b.position.x - sin * half, cz: b.position.z - cos * half, rot: b.rotationY + Math.PI },
          { cx: b.position.x + cos * half, cz: b.position.z - sin * half, rot: b.rotationY + Math.PI * 0.5 },
          { cx: b.position.x - cos * half, cz: b.position.z + sin * half, rot: b.rotationY - Math.PI * 0.5 },
        ];
        for (const e of edges) {
          const d = Math.hypot(e.cx - rawX, e.cz - rawZ);
          if (d < bestDist) {
            bestDist = d;
            finalX = e.cx;
            finalZ = e.cz;
            finalY = b.position.y + FOUNDATION_TOP_HEIGHT - 0.02;
            finalRot = e.rot + (this.manualRotationSteps % 2) * Math.PI;
            snapped = true;
          }
        }
      }
    } else {
      // Công trình chức năng: đặt phẳng trên mặt Nền nếu nằm trong diện tích Nền
      const support = this.findFoundationSurfaceAt(rawX, rawZ);
      if (support) {
        finalY = support.position.y + FOUNDATION_TOP_HEIGHT;
        finalRot = support.rotationY + this.manualRotationSteps * (Math.PI * 0.5);
        snapped = true;
      } else {
        finalRot = yaw + this.manualRotationSteps * (Math.PI * 0.5);
      }
    }

    const groundAtFinal = this.world.getTerrainHeight(finalX, finalZ);
    const distFromPlayer = Math.hypot(finalX - playerPos.x, finalZ - playerPos.z);

    // Kiểm tra chồng lấn hợp lệ theo từng loại công trình
    let overlaps = false;
    for (const o of this.buildings) {
      const oCat = getBuildingCategory(o.kind);
      const dist = Math.hypot(o.position.x - finalX, o.position.z - finalZ);
      if (cat === 'foundation' && oCat === 'foundation' && dist < GRID_SIZE - 0.35) {
        overlaps = true;
        break;
      }
      if (
        (cat === 'wall' || cat === 'door' || cat === 'gate') &&
        (oCat === 'wall' || oCat === 'door' || oCat === 'gate') &&
        dist < 0.75
      ) {
        overlaps = true;
        break;
      }
      if (cat === 'station' && oCat === 'station' && dist < 1.15) {
        overlaps = true;
        break;
      }
    }

    const valid = groundAtFinal > 0.1 && distFromPlayer <= 10.5 && !overlaps;

    this.ghostPosition.set(finalX, finalY, finalZ);
    this.ghostRotationY = finalRot;
    this.ghostValid = valid;
    this.ghostSnapped = snapped;

    this.ghostGroup.position.copy(this.ghostPosition);
    this.ghostGroup.rotation.y = this.ghostRotationY;

    const colorHex = valid ? (snapped ? 0x10b981 : 0x22c55e) : 0xef4444;
    const emissiveHex = valid ? (snapped ? 0x059669 : 0x16a34a) : 0xb91c1c;
    this.ghostGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.color.setHex(colorHex);
        obj.material.emissive.setHex(emissiveHex);
      }
    });
  }

  public isGhostSnapped(): boolean {
    return this.ghostSnapped;
  }

  public clearGhost(): void {
    if (this.ghostGroup) {
      this.group.remove(this.ghostGroup);
      disposeObjectGroup(this.ghostGroup);
      this.ghostGroup = null;
    }
    this.ghostKind = null;
    this.ghostValid = false;
    this.ghostSnapped = false;
  }

  public placeActiveBuilding(kind: BuildingItemKey): boolean {
    const store = useGameStore.getState();
    if (!this.ghostGroup || this.ghostKind !== kind) return false;

    if (!this.ghostValid) {
      store.pushNotice('Vị trí không hợp lệ (bị chồng lấn, quá xa hoặc ngập nước)!', 'warning');
      return false;
    }

    if (!store.consumeItemById(kind, 1)) return false;

    const building = this.spawnBuildingEntity({
      kind,
      position: this.ghostPosition.clone(),
      rotationY: this.ghostRotationY,
      isOpen: false,
      isLit: false,
      fuelRemaining: 0,
      processTimer: 0,
      inventory: [],
    });

    // Tự động đăng ký điểm hồi sinh khi đặt Túi ngủ / Giường gỗ
    if (kind === 'sleeping_bag' || kind === 'simple_bed') {
      store.setRespawnPoint({
        x: building.position.x,
        y: building.position.y + 0.35,
        z: building.position.z,
        kind,
        trapId: building.id,
      });
    }
    this.syncBedMarkersToStore();

    this.spawnParticles(building.position, 0xd4a373, 7);
    const buildMat =
      kind === 'metal_foundation' ||
      kind === 'metal_wall' ||
      kind === 'smithy' ||
      kind === 'fabricator'
        ? 'metal'
        : kind === 'stone_foundation' ||
          kind === 'stone_wall' ||
          kind === 'refining_forge' ||
          kind === 'mortar_pestle'
        ? 'stone'
        : 'wood';
    soundManager.playBuildPlace(buildMat);
    const label = ITEMS[kind].name;
    const snapText = this.ghostSnapped ? ' (Bắt lưới khít!)' : '';
    const extraMsg =
      kind === 'wood_door' || kind === 'dino_gate'
        ? ' Bấm [E] để Mở/Đóng.'
        : kind === 'campfire'
        ? ' Bấm [E] bỏ Gỗ + Thịt sống và Đốt lửa nướng Thịt chín!'
        : kind === 'refining_forge'
        ? ' Bấm [E] bỏ Gỗ và Đốt lửa để sưởi ấm & sản xuất Than củi nhanh!'
        : kind === 'storage_box'
        ? ' Bấm [E] mở 20 ô cất đồ!'
        : kind === 'sleeping_bag' || kind === 'simple_bed'
        ? ' Đã lưu làm Điểm hồi sinh trên bản đồ [M]!'
        : '';
    store.pushNotice(`Đã xây ${label}${snapText}!${extraMsg}`);
    this.onBuildingPlaced?.(this.serializeSingleBuilding(building));
    return true;
  }

  private spawnBuildingEntity(opts: {
    id?: string;
    kind: BuildingItemKey;
    position: THREE.Vector3;
    rotationY: number;
    isOpen: boolean;
    isLit: boolean;
    fuelRemaining: number;
    processTimer: number;
    inventory: InventoryItem[];
  }): PlacedBuilding {
    this.idSeq += 1;
    const id = opts.id ?? `${opts.kind}-${Date.now().toString(36)}-${this.idSeq}`;
    const built = this.createBuildingMesh(opts.kind, false);
    built.group.position.copy(opts.position);
    built.group.rotation.y = opts.rotationY;

    const enableShadow = this.quality !== 'low';
    built.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = enableShadow;
        obj.receiveShadow = enableShadow;
      }
    });

    const initialDoorAngle = opts.isOpen ? Math.PI * 0.52 : 0;
    if (built.doorPivotL) built.doorPivotL.rotation.y = initialDoorAngle;
    if (built.doorPivotR) built.doorPivotR.rotation.y = -initialDoorAngle;
    if (built.flameGroup) built.flameGroup.visible = opts.isLit;

    this.group.add(built.group);

    const entity: PlacedBuilding = {
      id,
      kind: opts.kind,
      position: opts.position.clone(),
      rotationY: opts.rotationY,
      isOpen: opts.isOpen,
      doorAngle: initialDoorAngle,
      isLit: opts.isLit,
      fuelRemaining: opts.fuelRemaining,
      processTimer: opts.processTimer,
      inventory: opts.inventory.map((it) => ({ ...it })),
      maxSlots: getStationMaxSlots(opts.kind),
      group: built.group,
      doorPivotL: built.doorPivotL,
      doorPivotR: built.doorPivotR,
      flameGroup: built.flameGroup,
    };

    this.buildings.push(entity);
    return entity;
  }

  public getBuildingById(id: string): PlacedBuilding | undefined {
    return this.buildings.find((b) => b.id === id);
  }

  public getAllBuildings(): PlacedBuilding[] {
    return this.buildings;
  }

  public getBedMarkers(): BedMarker[] {
    const markers: BedMarker[] = [];
    for (const b of this.buildings) {
      if (b.kind === 'sleeping_bag' || b.kind === 'simple_bed') {
        markers.push({
          id: b.id,
          kind: b.kind,
          name: ITEMS[b.kind].name,
          x: b.position.x,
          z: b.position.z,
        });
      }
    }
    return markers;
  }

  public syncBedMarkersToStore(): void {
    useGameStore.getState().setBedMarkers(this.getBedMarkers());
  }

  public toggleDoor(buildingId: string): boolean {
    const b = this.getBuildingById(buildingId);
    if (!b || (b.kind !== 'wood_door' && b.kind !== 'dino_gate')) return false;
    b.isOpen = !b.isOpen;
    useGameStore
      .getState()
      .pushNotice(`${b.isOpen ? 'Đã mở' : 'Đã đóng'} ${ITEMS[b.kind].name}`);
    this.onDoorToggled?.(b.id, b.isOpen);
    return true;
  }

  public setRespawnBed(buildingId: string): boolean {
    const b = this.getBuildingById(buildingId);
    if (!b || (b.kind !== 'sleeping_bag' && b.kind !== 'simple_bed')) return false;
    useGameStore.getState().setRespawnPoint({
      x: b.position.x,
      y: b.position.y + 0.35,
      z: b.position.z,
      kind: b.kind,
      trapId: b.id,
    });
    useGameStore.getState().pushNotice(`Đã đặt ${ITEMS[b.kind].name} làm điểm hồi sinh!`, 'levelup');
    return true;
  }

  public removeBuildingById(buildingId: string): void {
    const idx = this.buildings.findIndex((b) => b.id === buildingId);
    if (idx === -1) return;
    const [b] = this.buildings.splice(idx, 1);
    this.group.remove(b.group);
    disposeObjectGroup(b.group);
    const store = useGameStore.getState();
    if (store.respawnPoint?.trapId === buildingId) {
      const fallbackBed = this.buildings.find(
        (other) => other.kind === 'simple_bed' || other.kind === 'sleeping_bag'
      );
      store.setRespawnPoint(
        fallbackBed
          ? {
              x: fallbackBed.position.x,
              y: fallbackBed.position.y + 0.35,
              z: fallbackBed.position.z,
              kind: fallbackBed.kind as 'simple_bed' | 'sleeping_bag',
              trapId: fallbackBed.id,
            }
          : null
      );
    }
    this.syncBedMarkersToStore();
  }

  public dismantleBuilding(buildingId: string): boolean {
    const idx = this.buildings.findIndex((b) => b.id === buildingId);
    if (idx === -1) return false;
    const [b] = this.buildings.splice(idx, 1);

    this.spawnParticles(b.position, 0x94a3b8, 8);
    this.group.remove(b.group);
    disposeObjectGroup(b.group);

    const store = useGameStore.getState();

    // Trả lại toàn bộ đồ đang chứa trong Rương / Lửa trại / Lò nung cho người chơi
    for (const storedItem of b.inventory) {
      store.addInventoryItemSilent(storedItem);
    }

    if (store.activeStationId === buildingId) {
      store.closeStationModal();
    }
    if (store.respawnPoint?.trapId === buildingId) {
      const fallbackBed = this.buildings.find(
        (other) => other.kind === 'simple_bed' || other.kind === 'sleeping_bag'
      );
      store.setRespawnPoint(
        fallbackBed
          ? {
              x: fallbackBed.position.x,
              y: fallbackBed.position.y + 0.35,
              z: fallbackBed.position.z,
              kind: fallbackBed.kind as 'simple_bed' | 'sleeping_bag',
              trapId: fallbackBed.id,
            }
          : null
      );
    }
    this.syncBedMarkersToStore();

    const isTrophy =
      b.kind === 'broodmother_trophy' ||
      b.kind === 'megapithecus_trophy' ||
      b.kind === 'dragon_trophy';

    const refund: Partial<Record<ItemId, number>> = {};
    if (isTrophy) {
      refund[b.kind] = 1;
    } else {
      const recipe = RECIPES.find((r) => r.outputItemId === b.kind);
      if (recipe) {
        for (const ing of recipe.ingredients) {
          const half = Math.max(1, Math.floor(ing.amount * 0.5));
          refund[ing.itemId] = (refund[ing.itemId] ?? 0) + half;
        }
      } else {
        refund.wood = 2;
        refund.stone = 2;
      }
    }

    store.addResources(refund, 0);
    store.pushNotice(
      isTrophy
        ? `🏆 Đã thu hồi ${ITEMS[b.kind].name} về túi đồ!`
        : `Đã phá dỡ ${ITEMS[b.kind].name} (hoàn 50% nguyên liệu)`
    );
    this.onBuildingRemoved?.(buildingId);
    return true;
  }

  // === TƯƠNG TÁC TÚI ĐỒ & ĐỐT LỬA CỦA CÔNG TRÌNH CHỨC NĂNG ===

  private addToStationInventory(b: PlacedBuilding, item: InventoryItem): boolean {
    const def = ITEMS[item.itemId];
    const spoilMax = getItemSpoilTime(item.itemId);
    if (def.stackable) {
      const existing = b.inventory.find((it) => it.itemId === item.itemId);
      if (existing) {
        existing.quantity += item.quantity;
        // Gộp chồng thông minh: giữ nguyên spoilRemaining hiện tại để không reset đồng hồ thối
        if (spoilMax !== undefined && existing.spoilRemaining === undefined) {
          existing.spoilRemaining = Math.min(spoilMax, item.spoilRemaining ?? spoilMax);
        }
        return true;
      }
    }
    if (b.inventory.length >= b.maxSlots) return false;
    b.inventory.push({
      ...item,
      uid: nextItemUid(item.itemId),
      ...(spoilMax !== undefined
        ? { spoilRemaining: Math.min(spoilMax, item.spoilRemaining ?? spoilMax) }
        : {}),
    });
    return true;
  }

  private consumeFromStation(b: PlacedBuilding, itemId: ItemId, amount: number): boolean {
    let total = 0;
    for (const it of b.inventory) {
      if (it.itemId === itemId) total += it.quantity;
    }
    if (total < amount) return false;

    let left = amount;
    const next: InventoryItem[] = [];
    for (const it of b.inventory) {
      if (it.itemId === itemId && left > 0) {
        if (it.quantity > left) {
          next.push({ ...it, quantity: it.quantity - left });
          left = 0;
        } else {
          left -= it.quantity;
        }
      } else {
        next.push(it);
      }
    }
    b.inventory = next;
    return true;
  }

  private countInStation(b: PlacedBuilding, itemId: ItemId): number {
    let total = 0;
    for (const it of b.inventory) {
      if (it.itemId === itemId) total += it.quantity;
    }
    return total;
  }

  public transferToStation(buildingId: string, playerItemUid: string, amount?: number): boolean {
    const b = this.getBuildingById(buildingId);
    if (!b || b.maxSlots <= 0) return false;

    const store = useGameStore.getState();
    const playerItem = store.items.find((it) => it.uid === playerItemUid);
    if (!playerItem) return false;

    // Kiểm tra còn chỗ trống trong công trình không trước khi rút từ người chơi
    const def = ITEMS[playerItem.itemId];
    const hasStack = def.stackable && b.inventory.some((it) => it.itemId === playerItem.itemId);
    if (!hasStack && b.inventory.length >= b.maxSlots) {
      store.pushNotice(`${ITEMS[b.kind].name} đã đầy (${b.maxSlots}/${b.maxSlots} ô)!`, 'warning');
      return false;
    }

    const taken = store.extractItemFromPlayer(playerItemUid, amount);
    if (!taken) return false;
    this.addToStationInventory(b, taken);
    this.refreshActiveStationSnapshot(b);
    this.onBuildingStateChanged?.(this.serializeSingleBuilding(b));
    return true;
  }

  public transferFromStation(buildingId: string, stationItemUid: string, amount?: number): boolean {
    const b = this.getBuildingById(buildingId);
    if (!b) return false;

    const idx = b.inventory.findIndex((it) => it.uid === stationItemUid);
    if (idx === -1) return false;

    const target = b.inventory[idx];
    const takeQty = amount ? Math.min(amount, target.quantity) : target.quantity;
    if (target.quantity > takeQty) {
      b.inventory[idx] = { ...target, quantity: target.quantity - takeQty };
    } else {
      b.inventory.splice(idx, 1);
    }

    useGameStore.getState().addInventoryItemSilent({
      ...target,
      quantity: takeQty,
    });
    this.refreshActiveStationSnapshot(b);
    this.onBuildingStateChanged?.(this.serializeSingleBuilding(b));
    return true;
  }

  public takeAllOutputsFromStation(buildingId: string): boolean {
    const b = this.getBuildingById(buildingId);
    if (!b) return false;
    const outputIds: ItemId[] =
      b.kind === 'campfire'
        ? ['cooked_meat', 'charcoal']
        : b.kind === 'refining_forge'
        ? ['charcoal']
        : [];
    if (outputIds.length === 0) return false;

    const store = useGameStore.getState();
    let moved = 0;
    const kept: InventoryItem[] = [];
    for (const it of b.inventory) {
      if (outputIds.includes(it.itemId)) {
        store.addInventoryItemSilent(it);
        moved += it.quantity;
      } else {
        kept.push(it);
      }
    }
    b.inventory = kept;
    if (moved > 0) {
      store.pushNotice(`Đã lấy ${moved} vật phẩm thành phẩm vào túi!`);
      this.refreshActiveStationSnapshot(b);
      this.onBuildingStateChanged?.(this.serializeSingleBuilding(b));
      return true;
    }
    return false;
  }

  /** Chế tạo hàng loạt trực tiếp tại trạm (dùng nguyên liệu ưu tiên trong kho trạm, phần thiếu lấy từ túi đồ) */
  public craftItemBatchAtStation(
    recipeId: string,
    requestedCount: number,
    stationId: string
  ): number {
    const b = this.getBuildingById(stationId);
    if (!b) return 0;

    const req = Math.floor(requestedCount);
    if (req <= 0) return 0;

    const store = useGameStore.getState();
    const recipe = getRecipeById(recipeId);
    if (!recipe || !store.unlockedEngrams.includes(recipe.engramId)) return 0;

    const combinedItems: InventoryItem[] = [...b.inventory, ...store.items];
    const maxCraftable = getMaxCraftableCount(recipe, combinedItems, store.stats.water);
    const craftCount = Math.min(req, maxCraftable);
    if (craftCount <= 0) return 0;

    const outDef = ITEMS[recipe.outputItemId];
    const totalOutput = recipe.outputQuantity * craftCount;
    if (!outDef.stackable) {
      const freeSlots = Math.max(0, MAX_INVENTORY_SLOTS - store.items.length);
      if (freeSlots < totalOutput) {
        store.pushNotice('Túi đồ không đủ ô trống để chế tạo!', 'warning');
        return 0;
      }
    }

    // Lập kế hoạch trừ nguyên liệu: ưu tiên kho trạm trước, phần còn lại trừ từ túi người chơi
    const stationConsumptions: Array<{ itemId: ItemId; amount: number }> = [];
    const playerConsumptions: Array<{ itemId: ItemId; amount: number }> = [];

    for (const ing of recipe.ingredients) {
      const mainStation = this.countInStation(b, ing.itemId);
      const mainPlayer = countItemInList(store.items, ing.itemId);
      const mainTotal = mainStation + mainPlayer;
      const mainBatches = Math.min(craftCount, Math.floor(mainTotal / Math.max(1, ing.amount)));
      const remainBatches = craftCount - mainBatches;

      if (mainBatches > 0) {
        const needMain = mainBatches * ing.amount;
        const fromStation = Math.min(mainStation, needMain);
        const fromPlayer = needMain - fromStation;
        if (fromStation > 0) stationConsumptions.push({ itemId: ing.itemId, amount: fromStation });
        if (fromPlayer > 0) playerConsumptions.push({ itemId: ing.itemId, amount: fromPlayer });
      }

      if (remainBatches > 0) {
        if (!ing.altItemId || !ing.altAmount) return 0;
        const altStation = this.countInStation(b, ing.altItemId);
        const altPlayer = countItemInList(store.items, ing.altItemId);
        const needAlt = remainBatches * ing.altAmount;
        if (altStation + altPlayer < needAlt) return 0;
        const fromStation = Math.min(altStation, needAlt);
        const fromPlayer = needAlt - fromStation;
        if (fromStation > 0) {
          stationConsumptions.push({ itemId: ing.altItemId, amount: fromStation });
        }
        if (fromPlayer > 0) {
          playerConsumptions.push({ itemId: ing.altItemId, amount: fromPlayer });
        }
      }
    }

    // Hoàn tất phần kho người chơi + thành phẩm + XP + âm thanh 1 lần
    const ok = store.completeStationCraftBatch(
      recipe,
      craftCount,
      playerConsumptions,
      ITEMS[b.kind].name
    );
    if (!ok) return 0;

    for (const sc of stationConsumptions) {
      this.consumeFromStation(b, sc.itemId, sc.amount);
    }

    this.refreshActiveStationSnapshot(b);
    this.onBuildingStateChanged?.(this.serializeSingleBuilding(b));
    return craftCount;
  }

  public toggleStationFire(buildingId: string): boolean {
    const b = this.getBuildingById(buildingId);
    if (!b || (b.kind !== 'campfire' && b.kind !== 'refining_forge')) return false;

    const store = useGameStore.getState();
    if (b.isLit) {
      b.isLit = false;
      if (b.flameGroup) b.flameGroup.visible = false;
      store.pushNotice(`Đã tắt lửa ${ITEMS[b.kind].name}`);
      this.refreshActiveStationSnapshot(b);
      this.onBuildingStateChanged?.(this.serializeSingleBuilding(b));
      return true;
    }

    if (b.fuelRemaining <= 0) {
      const hasWood = this.consumeFromStation(b, 'wood', 1);
      if (!hasWood) {
        store.pushNotice('Cần bỏ ít nhất 1 Gỗ vào làm nhiên liệu trước khi Đốt lửa!', 'warning');
        return false;
      }
      b.fuelRemaining = WOOD_FUEL_SECONDS;
    }

    b.isLit = true;
    if (b.flameGroup) b.flameGroup.visible = true;
    this.spawnParticles(b.position, 0xf97316, 6);
    store.pushNotice(`Đã đốt lửa ${ITEMS[b.kind].name}!`);
    this.refreshActiveStationSnapshot(b);
    this.onBuildingStateChanged?.(this.serializeSingleBuilding(b));
    return true;
  }

  public toStationSnapshot(b: PlacedBuilding): StationSnapshot {
    const store = useGameStore.getState();
    const cycle = b.kind === 'refining_forge' ? FORGE_SMELT_SECONDS : CAMPFIRE_COOK_SECONDS;
    return {
      id: b.id,
      kind: b.kind,
      name: ITEMS[b.kind].name,
      isLit: b.isLit,
      fuelRemaining: Number(b.fuelRemaining.toFixed(1)),
      processProgress: b.isLit ? Math.min(1, b.processTimer / cycle) : 0,
      inventory: b.inventory.map((it) => ({ ...it })),
      maxSlots: b.maxSlots,
      position: { x: b.position.x, y: b.position.y, z: b.position.z },
      isRespawnPoint: store.respawnPoint?.trapId === b.id,
    };
  }

  private refreshActiveStationSnapshot(b: PlacedBuilding): void {
    const store = useGameStore.getState();
    if (store.activeStationId === b.id) {
      store.setActiveStationSnapshot(this.toStationSnapshot(b));
    }
  }

  /** Thu thập các Lửa trại & Lò nung đang cháy gần người chơi để cấp vào Fixed PointLight Pool */
  public collectActiveLightSources(
    playerPos: THREE.Vector3,
    elapsed: number,
    out: Array<{ x: number; y: number; z: number; color: number; intensity: number; distance: number; priority: number }>
  ): void {
    const maxDistSq = 44 * 44;
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (!b.isLit || (b.kind !== 'campfire' && b.kind !== 'refining_forge')) continue;
      const dx = b.position.x - playerPos.x;
      const dz = b.position.z - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > maxDistSq) continue;
      const isForge = b.kind === 'refining_forge';
      const flick = Math.sin(elapsed * 14 + i) * 0.45;
      out.push({
        x: b.position.x,
        y: b.position.y + 1.15,
        z: b.position.z,
        color: isForge ? 0xff6b22 : 0xff8433,
        intensity: (isForge ? 3.8 : 3.2) + flick,
        distance: isForge ? 20 : 18,
        priority: 200 - Math.sqrt(dSq),
      });
    }
  }

  /** Đếm ngược thối thịt mỗi 1 giây trong kho công trình (Rương gỗ bảo quản 2.0x; Lửa trại / Cối giã 1.0x) */
  public tickStationSpoilTimers(dtSeconds: number): void {
    const activeStationId = useGameStore.getState().activeStationId;
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (b.inventory.length === 0) continue;
      const spoilMult = b.kind === 'storage_box' ? 2.0 : 1.0;
      const res = tickInventoryListSpoil(b.inventory, dtSeconds, spoilMult);
      if (!res.changed) continue;
      b.inventory = res.items;
      if (activeStationId === b.id) {
        this.refreshActiveStationSnapshot(b);
      }
      if (res.spoiledCount > 0) {
        this.onBuildingStateChanged?.(this.serializeSingleBuilding(b));
      }
    }
  }

  public isNearHeatSource(pos: THREE.Vector3, radius = 10.5): boolean {
    const rSq = radius * radius;
    for (const b of this.buildings) {
      if ((b.kind !== 'campfire' && b.kind !== 'refining_forge') || !b.isLit) continue;
      const dx = b.position.x - pos.x;
      const dz = b.position.z - pos.z;
      if (dx * dx + dz * dz <= rSq) return true;
    }
    return false;
  }

  public findNearestBuilding(playerPos: THREE.Vector3, maxDist = 4.8): BuildingHint | null {
    let best: PlacedBuilding | null = null;
    let bestScore = Infinity;

    for (const b of this.buildings) {
      const dist = Math.hypot(b.position.x - playerPos.x, b.position.z - playerPos.z);
      const limit = b.kind === 'dino_gate' ? maxDist + 1.8 : maxDist;
      if (dist > limit) continue;

      // Ưu tiên công trình chức năng & Cửa hơn Nền/Tường trơn khi đứng trong nhà!
      const isDoor = b.kind === 'wood_door' || b.kind === 'dino_gate';
      const isStation = hasStationInterface(b.kind);
      const priorityBias = isStation || isDoor ? 0 : 2.8;
      const score = dist + priorityBias;
      if (score < bestScore) {
        bestScore = score;
        best = b;
      }
    }

    if (!best) return null;
    const actualDist = Math.hypot(
      best.position.x - playerPos.x,
      best.position.z - playerPos.z
    );
    return {
      id: best.id,
      kind: best.kind,
      name: ITEMS[best.kind].name,
      distance: Number(actualDist.toFixed(1)),
      isDoor: best.kind === 'wood_door' || best.kind === 'dino_gate',
      isOpen: best.isOpen,
      hasStationUI: hasStationInterface(best.kind),
      isLit: best.isLit,
    };
  }

  // === VA CHẠM OBB CHO TƯỜNG, CỬA ĐÓNG, CỔNG ĐÁ & CÔNG TRÌNH CHỨC NĂNG ===

  public resolveEntityCollisions(
    position: THREE.Vector3,
    entityRadius: number,
    sizeClass: DinoSizeClass = 'medium'
  ): void {
    const margin = sizeClass === 'large' ? 0.16 : 0.04;
    const rad = entityRadius + margin;

    for (const b of this.buildings) {
      // Lọc nhanh theo khoảng cách bao lớn nhất
      const maxReach = b.kind === 'dino_gate' ? 5.0 + rad : 2.8 + rad;
      if (
        Math.abs(position.x - b.position.x) > maxReach ||
        Math.abs(position.z - b.position.z) > maxReach
      ) {
        continue;
      }

      const cat = getBuildingCategory(b.kind);
      if (cat === 'wall') {
        resolveObb2D(position, rad, b.position.x, b.position.z, b.rotationY, GRID_SIZE * 0.5, 0.22);
      } else if (cat === 'door') {
        if (!b.isOpen) {
          resolveObb2D(position, rad, b.position.x, b.position.z, b.rotationY, GRID_SIZE * 0.5, 0.22);
        } else {
          // Khi cửa mở: chỉ va chạm 2 cột khung trái/phải, chừa lối đi 1.84m ở giữa!
          const cos = Math.cos(b.rotationY);
          const sin = Math.sin(b.rotationY);
          for (const side of [-1.47, 1.47]) {
            const px = b.position.x + side * cos;
            const pz = b.position.z - side * sin;
            resolveObb2D(position, rad, px, pz, b.rotationY, 0.52, 0.22);
          }
        }
      } else if (cat === 'gate') {
        if (!b.isOpen) {
          resolveObb2D(position, rad, b.position.x, b.position.z, b.rotationY, 4.0, 0.62);
        } else {
          // Khi cổng đá mở: chỉ va chạm 2 trụ đá lớn 2 bên, chừa lối rộng 5.4m cho khủng long!
          const cos = Math.cos(b.rotationY);
          const sin = Math.sin(b.rotationY);
          for (const side of [-3.38, 3.38]) {
            const px = b.position.x + side * cos;
            const pz = b.position.z - side * sin;
            resolveObb2D(position, rad, px, pz, b.rotationY, 0.64, 0.62);
          }
        }
      } else if (cat === 'station') {
        const ext = getStationColliderHalfExtents(b.kind);
        if (ext) {
          resolveObb2D(position, rad, b.position.x, b.position.z, b.rotationY, ext.hx, ext.hz);
        }
      }
    }
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const enable = quality !== 'low';
    for (const b of this.buildings) {
      b.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = enable;
          obj.receiveShadow = enable;
        }
      });
    }
  }

  public update(dt: number, focusPos: THREE.Vector3, cullRadius: number): void {
    this.elapsed += dt;
    const cullSq = cullRadius * cullRadius;
    const activeStationId = useGameStore.getState().activeStationId;

    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      const dx = b.position.x - focusPos.x;
      const dz = b.position.z - focusPos.z;
      const inView = dx * dx + dz * dz <= cullSq;
      if (b.group.visible !== inView) {
        b.group.visible = inView;
      }

      // Hoạt ảnh xoay bản lề Cửa gỗ & Cổng đá mượt mà
      if (b.doorPivotL || b.doorPivotR) {
        const targetAngle = b.isOpen ? Math.PI * 0.54 : 0;
        if (Math.abs(b.doorAngle - targetAngle) > 0.002) {
          b.doorAngle += (targetAngle - b.doorAngle) * Math.min(1, dt * 8);
          if (b.doorPivotL) b.doorPivotL.rotation.y = b.doorAngle;
          if (b.doorPivotR) b.doorPivotR.rotation.y = -b.doorAngle;
        }
      }

      // Logic đốt lửa, nướng Thịt chín (3s) & đốt Gỗ tạo Than củi nhanh ở Lò nung (4s) — chạy liên tục kể cả khi đi xa!
      if ((b.kind === 'campfire' || b.kind === 'refining_forge') && b.isLit) {
        b.fuelRemaining -= dt;
        if (b.fuelRemaining <= 0) {
          // Cháy hết 1 thanh Gỗ -> sinh ra 1 Than củi (charcoal)
          this.addToStationInventory(b, {
            uid: nextItemUid('charcoal'),
            itemId: 'charcoal',
            quantity: 1,
          });
          if (this.consumeFromStation(b, 'wood', 1)) {
            b.fuelRemaining = WOOD_FUEL_SECONDS;
          } else {
            b.fuelRemaining = 0;
            b.isLit = false;
            b.processTimer = 0;
            if (b.flameGroup) b.flameGroup.visible = false;
          }
        }

        if (b.isLit) {
          if (b.kind === 'campfire') {
            const hasRaw =
              this.countInStation(b, 'raw_meat') > 0 || this.countInStation(b, 'raw_fish') > 0;
            if (hasRaw) {
              b.processTimer += dt;
              if (b.processTimer >= CAMPFIRE_COOK_SECONDS) {
                b.processTimer -= CAMPFIRE_COOK_SECONDS;
                const used =
                  this.consumeFromStation(b, 'raw_meat', 1) ||
                  this.consumeFromStation(b, 'raw_fish', 1);
                if (used) {
                  this.addToStationInventory(b, {
                    uid: nextItemUid('cooked_meat'),
                    itemId: 'cooked_meat',
                    quantity: 1,
                    spoilRemaining: ITEMS.cooked_meat.spoilTime ?? 70,
                  });
                  this.addToStationInventory(b, {
                    uid: nextItemUid('charcoal'),
                    itemId: 'charcoal',
                    quantity: 1,
                  });
                }
              }
            } else {
              b.processTimer = 0;
            }
          } else if (b.kind === 'refining_forge') {
            if (this.countInStation(b, 'wood') >= 1) {
              b.processTimer += dt;
              if (b.processTimer >= FORGE_SMELT_SECONDS) {
                b.processTimer -= FORGE_SMELT_SECONDS;
                if (this.consumeFromStation(b, 'wood', 1)) {
                  this.addToStationInventory(b, {
                    uid: nextItemUid('charcoal'),
                    itemId: 'charcoal',
                    quantity: 2,
                  });
                }
              }
            } else {
              b.processTimer = 0;
            }
          }

          // Hiệu ứng lửa cháy ấm áp (PointLight thực thời lấy từ Fixed Light Pool của Engine)
          if (b.flameGroup && inView) {
            b.flameGroup.visible = true;
            const flick = 1 + Math.sin(this.elapsed * 16 + i) * 0.14;
            b.flameGroup.scale.set(flick, 1 + Math.cos(this.elapsed * 21 + i) * 0.2, flick);
          }
        }
      }

      if (activeStationId === b.id) {
        useGameStore.getState().setActiveStationSnapshot(this.toStationSnapshot(b));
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
      p.velocity.y -= 14 * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.scale.setScalar(Math.max(0.01, 1 - p.life / p.maxLife));
    }
  }

  // === LƯU, KHÔI PHỤC & ĐỒNG BỘ MẠNG CÔNG TRÌNH ===

  public serializeSingleBuilding(b: PlacedBuilding): SerializedBuilding {
    return {
      id: b.id,
      kind: b.kind,
      position: { x: b.position.x, y: b.position.y, z: b.position.z },
      rotationY: b.rotationY,
      isOpen: b.isOpen,
      isLit: b.isLit,
      fuelRemaining: b.fuelRemaining,
      processProgress: b.processTimer,
      inventory: b.inventory.map((it) => ({ ...it })),
    };
  }

  public serializeBuildings(): SerializedBuilding[] {
    return this.buildings.map((b) => this.serializeSingleBuilding(b));
  }

  public applyRemoteBuildingPlace(sb: SerializedBuilding): void {
    if (!ITEMS[sb.kind]) return;
    if (this.buildings.some((b) => b.id === sb.id)) return;
    const entity = this.spawnBuildingEntity({
      id: sb.id,
      kind: sb.kind,
      position: new THREE.Vector3(sb.position.x, sb.position.y, sb.position.z),
      rotationY: sb.rotationY,
      isOpen: Boolean(sb.isOpen),
      isLit: Boolean(sb.isLit),
      fuelRemaining: Number(sb.fuelRemaining) || 0,
      processTimer: Number(sb.processProgress) || 0,
      inventory: Array.isArray(sb.inventory) ? sb.inventory : [],
    });
    this.spawnParticles(entity.position, 0xd4a373, 5);
    this.syncBedMarkersToStore();
  }

  public applyRemoteBuildingRemove(buildingId: string): void {
    const idx = this.buildings.findIndex((b) => b.id === buildingId);
    if (idx === -1) return;
    const [b] = this.buildings.splice(idx, 1);
    this.spawnParticles(b.position, 0x94a3b8, 6);
    this.group.remove(b.group);
    disposeObjectGroup(b.group);
    const store = useGameStore.getState();
    if (store.activeStationId === buildingId) {
      store.closeStationModal();
    }
    this.syncBedMarkersToStore();
  }

  public applyRemoteDoorToggle(buildingId: string, isOpen: boolean): void {
    const b = this.getBuildingById(buildingId);
    if (!b || (b.kind !== 'wood_door' && b.kind !== 'dino_gate')) return;
    b.isOpen = isOpen;
  }

  public applyRemoteBuildingState(sb: SerializedBuilding): void {
    const b = this.getBuildingById(sb.id);
    if (!b) {
      this.applyRemoteBuildingPlace(sb);
      return;
    }
    b.isOpen = Boolean(sb.isOpen);
    b.isLit = Boolean(sb.isLit);
    b.fuelRemaining = Number(sb.fuelRemaining) || 0;
    b.processTimer = Number(sb.processProgress) || 0;
    b.inventory = Array.isArray(sb.inventory) ? sb.inventory.map((it) => ({ ...it })) : [];
    if (b.flameGroup) b.flameGroup.visible = b.isLit;
    this.refreshActiveStationSnapshot(b);
  }

  public clearAllBuildings(): void {
    for (const b of this.buildings) {
      this.group.remove(b.group);
      disposeObjectGroup(b.group);
    }
    this.buildings = [];
    this.syncBedMarkersToStore();
  }

  public restoreBuildings(list: SerializedBuilding[]): void {
    this.clearAllBuildings();
    for (const sb of list) {
      if (!ITEMS[sb.kind]) continue;
      this.spawnBuildingEntity({
        id: sb.id,
        kind: sb.kind,
        position: new THREE.Vector3(sb.position.x, sb.position.y, sb.position.z),
        rotationY: sb.rotationY,
        isOpen: Boolean(sb.isOpen),
        isLit: Boolean(sb.isLit),
        fuelRemaining: Number(sb.fuelRemaining) || 0,
        processTimer: Number(sb.processProgress) || 0,
        inventory: Array.isArray(sb.inventory) ? sb.inventory : [],
      });
    }
    this.syncBedMarkersToStore();
  }

  private spawnParticles(origin: THREE.Vector3, colorHex: number, count: number): void {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.85,
      flatShading: true,
    });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeom, mat.clone());
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.9,
        origin.y + 0.5 + Math.random() * 0.4,
        origin.z + (Math.random() - 0.5) * 0.9
      );
      this.group.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 4.0,
          2.2 + Math.random() * 2.4,
          (Math.random() - 0.5) * 4.0
        ),
        life: 0,
        maxLife: 0.45,
      });
    }
    mat.dispose();
  }

  public dispose(): void {
    this.clearGhost();
    this.clearAllBuildings();
    this.particleGeom.dispose();
    for (const p of this.particles) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
  }
}

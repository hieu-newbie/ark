import * as THREE from 'three';
import { useGameStore } from '../store/gameStore';
import {
  BiomeId,
  DinoSpecies,
  GraphicsQuality,
  ResourceItemKey,
  ResourceNodeData,
  ResourceNodeKind,
  ToolItemKey,
} from '../types/game';
import {
  getBiomeAt,
  getCoastRadius,
  getSafeSpawnCoords,
  getTerrainColorRGB,
  getTerrainHeight as sampleTerrainHeight,
  OCEAN_SIZE,
  WATER_LEVEL,
  WORLD_SIZE,
} from './BiomeSystem';
import { FoliageSystem } from './FoliageSystem';
import { getProceduralTextures } from './TextureGenerator';

export interface WorldResourceNode extends ResourceNodeData {
  biome: BiomeId;
  group: THREE.Group;
  baseScale: number;
  shakeTimer: number;
  respawnAnim: number;
  forageCooldown: number;
}

interface HitParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

const RESPAWN_SECONDS = 45;
const GRID_CELL_SIZE = 32;
const WORLD_BOUND_RADIUS = 560; // Bên trong mặt biển 1200x1200

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function cellKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

/** Tạo khối mây mềm mại (đỉnh trắng ấm nắng, đáy xanh xám dịu) bằng Vertex Colors */
function createSoftCloudGeometry(): THREE.BufferGeometry {
  const geom = new THREE.IcosahedronGeometry(1, 2);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const topCol = new THREE.Color(0xffffff);
  const midCol = new THREE.Color(0xf1f7fd);
  const botCol = new THREE.Color(0xcbd8e6);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    // Làm phẳng nhẹ mặt đáy đám mây giống mây tích tự nhiên
    if (y < 0) y *= 0.45;
    pos.setXYZ(i, x, y, z);

    const h = THREE.MathUtils.clamp((y + 0.45) / 1.45, 0, 1);
    tmp.copy(botCol).lerp(midCol, Math.min(1, h * 1.5)).lerp(topCol, Math.max(0, (h - 0.4) * 1.66));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

/** Tạo tán lá rộng dạng vòm cong cho bụi quả mọng (dùng tái sử dụng để dựng 7–8 tán lá xòe tự nhiên) */
function createBroadLeafFrondGeometry(): THREE.BufferGeometry {
  const positions = [
    // Gốc -> giữa trái -> đỉnh giữa
    0, 0, 0,   -0.26, 0.14, 0.34,   0, 0.22, 0.42,
    // Gốc -> đỉnh giữa -> giữa phải
    0, 0, 0,   0, 0.22, 0.42,   0.26, 0.14, 0.34,
    // Giữa trái -> mép ngoài trái -> ngọn cong rủ
    -0.26, 0.14, 0.34,   -0.18, 0.12, 0.68,   0, 0.04, 0.92,
    // Giữa trái -> ngọn -> đỉnh giữa
    -0.26, 0.14, 0.34,   0, 0.04, 0.92,   0, 0.22, 0.42,
    // Đỉnh giữa -> ngọn -> mép ngoài phải
    0, 0.22, 0.42,   0, 0.04, 0.92,   0.18, 0.12, 0.68,
    // Đỉnh giữa -> mép ngoài phải -> giữa phải
    0, 0.22, 0.42,   0.18, 0.12, 0.68,   0.26, 0.14, 0.34,
  ];
  const uvs = [
    0.5, 0, 0, 0.45, 0.5, 0.5,
    0.5, 0, 0.5, 0.5, 1, 0.45,
    0, 0.45, 0.15, 0.8, 0.5, 1,
    0, 0.45, 0.5, 1, 0.5, 0.5,
    0.5, 0.5, 0.5, 1, 0.85, 0.8,
    0.5, 0.5, 0.85, 0.8, 1, 0.45,
  ];
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.computeVertexNormals();
  return geom;
}

export class World {
  public readonly group = new THREE.Group();
  public readonly waterLevel = WATER_LEVEL;
  public onResourceHit?: (resourceId: string, damage: number, depleted: boolean) => void;

  private terrainMesh!: THREE.Mesh;
  private waterMesh!: THREE.Mesh;
  private shoreFoamMesh!: THREE.Mesh;
  private waterBaseY!: Float32Array;
  private cloudLayerLow = new THREE.Group();
  private cloudLayerHigh = new THREE.Group();
  private resources: WorldResourceNode[] = [];
  private spatialGrid = new Map<string, WorldResourceNode[]>();
  private bgTrunkGrid = new Map<string, Array<{ x: number; z: number; radius: number }>>();
  private bgForestMeshes: THREE.InstancedMesh[] = [];
  private particles: HitParticle[] = [];

  private foliage!: FoliageSystem;
  private sharedLeafFrondGeom = createBroadLeafFrondGeometry();
  private sharedBerryGeom = new THREE.IcosahedronGeometry(0.072, 0);

  private particleGeometry = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  private quality: GraphicsQuality;
  private cullRadius = 175;

  // Chia sẻ Material dùng chung theo Biome để giảm số lượng GPU state switches (tối ưu FPS Mobile)
  private sharedMats: Record<string, THREE.MeshStandardMaterial> = {};

  constructor(quality: GraphicsQuality) {
    this.quality = quality;
    this.cullRadius = quality === 'high' ? 175 : 105;
    this.initSharedMaterials();
    this.buildTerrain();
    this.buildWater();
    this.buildShoreFoam();
    this.buildDistantSeaRocks();
    this.buildClouds();

    // Hệ thống thảm thực vật dày (Cỏ rậm, Dương xỉ tiền sử, Hoa dại, Đá cuội, Vỏ sò, Cành khô) có gió thổi
    this.foliage = new FoliageSystem(quality);
    this.group.add(this.foliage.group);

    this.spawnResources();
    this.buildBackgroundForest();
    this.applyQuality(quality);

    const spawn = this.getSafeSpawnPoint();
    this.foliage.rebuildAround(spawn.x, spawn.z);
  }

  private initSharedMaterials(): void {
    const tex = getProceduralTextures();
    // Quy tắc Stylized Matte: roughness 0.85–0.95, metalness 0.0, flatShading: true cho toàn bộ thiên nhiên
    this.sharedMats = {
      palmTrunk: new THREE.MeshStandardMaterial({
        color: 0x9b7049,
        map: tex.barkDiffuse,
        bumpMap: tex.barkBump,
        bumpScale: 0.24,
        roughness: 0.94,
        metalness: 0.0,
        flatShading: true,
      }),
      palmRing: new THREE.MeshStandardMaterial({
        color: 0x765031,
        map: tex.barkDiffuse,
        roughness: 0.95,
        metalness: 0.0,
        flatShading: true,
      }),
      palmLeaf: new THREE.MeshStandardMaterial({
        color: 0x429140,
        map: tex.foliageDiffuse,
        bumpMap: tex.foliageBump,
        bumpScale: 0.16,
        roughness: 0.89,
        metalness: 0.0,
        flatShading: true,
        side: THREE.DoubleSide,
      }),
      palmLeafLight: new THREE.MeshStandardMaterial({
        color: 0x64b046,
        map: tex.foliageDiffuse,
        bumpMap: tex.foliageBump,
        bumpScale: 0.14,
        roughness: 0.88,
        metalness: 0.0,
        flatShading: true,
        side: THREE.DoubleSide,
      }),
      coconut: new THREE.MeshStandardMaterial({
        color: 0x5c3a21,
        map: tex.barkDiffuse,
        roughness: 0.92,
        metalness: 0.0,
        flatShading: true,
      }),
      jungleTrunk: new THREE.MeshStandardMaterial({
        color: 0x664528,
        map: tex.barkDiffuse,
        bumpMap: tex.barkBump,
        bumpScale: 0.26,
        roughness: 0.95,
        metalness: 0.0,
        flatShading: true,
      }),
      jungleLeaf: new THREE.MeshStandardMaterial({
        color: 0x358f44,
        map: tex.foliageDiffuse,
        bumpMap: tex.foliageBump,
        bumpScale: 0.18,
        emissive: 0x102914,
        emissiveIntensity: 0.18,
        roughness: 0.89,
        metalness: 0.0,
        flatShading: true,
      }),
      jungleLeafLight: new THREE.MeshStandardMaterial({
        color: 0x52ad4d,
        map: tex.foliageDiffuse,
        bumpMap: tex.foliageBump,
        bumpScale: 0.16,
        emissive: 0x163314,
        emissiveIntensity: 0.18,
        roughness: 0.87,
        metalness: 0.0,
        flatShading: true,
      }),
      // Material nền trắng (0xffffff) chuyên dùng cho InstancedMesh tán cây có instanceColor (không bị nhân tối màu!)
      jungleLeafInstanced: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex.foliageDiffuse,
        bumpMap: tex.foliageBump,
        bumpScale: 0.16,
        emissive: 0x132e15,
        emissiveIntensity: 0.22,
        roughness: 0.88,
        metalness: 0.0,
        flatShading: true,
      }),
      snowTrunk: new THREE.MeshStandardMaterial({
        color: 0x543c2c,
        map: tex.barkDiffuse,
        bumpMap: tex.barkBump,
        bumpScale: 0.24,
        roughness: 0.95,
        metalness: 0.0,
        flatShading: true,
      }),
      snowPine: new THREE.MeshStandardMaterial({
        color: 0x295948,
        map: tex.foliageDiffuse,
        bumpMap: tex.foliageBump,
        bumpScale: 0.16,
        roughness: 0.91,
        metalness: 0.0,
        flatShading: true,
      }),
      snowCap: new THREE.MeshStandardMaterial({
        color: 0xf1f7fc,
        map: tex.snowDiffuse,
        roughness: 0.9,
        metalness: 0.0,
        flatShading: true,
      }),
      swampTrunk: new THREE.MeshStandardMaterial({
        color: 0x544b38,
        map: tex.barkDiffuse,
        bumpMap: tex.barkBump,
        bumpScale: 0.24,
        roughness: 0.95,
        metalness: 0.0,
        flatShading: true,
      }),
      swampLeaf: new THREE.MeshStandardMaterial({
        color: 0x4f7037,
        map: tex.foliageDiffuse,
        bumpMap: tex.foliageBump,
        bumpScale: 0.16,
        roughness: 0.92,
        metalness: 0.0,
        flatShading: true,
      }),
      mossCap: new THREE.MeshStandardMaterial({
        color: 0x4b7d39,
        map: tex.foliageDiffuse,
        bumpMap: tex.foliageBump,
        bumpScale: 0.14,
        roughness: 0.93,
        metalness: 0.0,
        flatShading: true,
      }),
      cactus: new THREE.MeshStandardMaterial({
        color: 0x428744,
        map: tex.foliageDiffuse,
        bumpMap: tex.barkBump,
        bumpScale: 0.16,
        roughness: 0.89,
        metalness: 0.0,
        flatShading: true,
      }),
      cactusFlower: new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        roughness: 0.86,
        metalness: 0.0,
        flatShading: true,
      }),
      rockNormal: new THREE.MeshStandardMaterial({
        color: 0x868f96,
        map: tex.rockDiffuse,
        bumpMap: tex.rockBump,
        bumpScale: 0.28,
        roughness: 0.94,
        metalness: 0.0,
        flatShading: true,
      }),
      rockSnow: new THREE.MeshStandardMaterial({
        color: 0x9aa9b8,
        map: tex.rockDiffuse,
        bumpMap: tex.rockBump,
        bumpScale: 0.26,
        roughness: 0.92,
        metalness: 0.0,
        flatShading: true,
      }),
      rockVolcanic: new THREE.MeshStandardMaterial({
        color: 0x3b3f47,
        map: tex.rockDiffuse,
        bumpMap: tex.rockBump,
        bumpScale: 0.3,
        roughness: 0.95,
        metalness: 0.0,
        flatShading: true,
      }),
      rockSwamp: new THREE.MeshStandardMaterial({
        color: 0x5c6655,
        map: tex.rockDiffuse,
        bumpMap: tex.rockBump,
        bumpScale: 0.26,
        roughness: 0.95,
        metalness: 0.0,
        flatShading: true,
      }),
      metalBase: new THREE.MeshStandardMaterial({
        color: 0x626b76,
        map: tex.rockDiffuse,
        bumpMap: tex.rockBump,
        bumpScale: 0.24,
        roughness: 0.72,
        metalness: 0.22,
        flatShading: true,
      }),
      metalVein: new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.38,
        roughness: 0.34,
        metalness: 0.74,
        flatShading: true,
      }),
      bushLeaf: new THREE.MeshStandardMaterial({
        color: 0x2e8239,
        map: tex.foliageDiffuse,
        bumpMap: tex.foliageBump,
        bumpScale: 0.16,
        roughness: 0.9,
        metalness: 0.0,
        flatShading: true,
        side: THREE.DoubleSide,
      }),
      bushLeafBright: new THREE.MeshStandardMaterial({
        color: 0x4ea344,
        map: tex.foliageDiffuse,
        bumpMap: tex.foliageBump,
        bumpScale: 0.14,
        roughness: 0.88,
        metalness: 0.0,
        flatShading: true,
        side: THREE.DoubleSide,
      }),
      berryRed: new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        emissive: 0x881337,
        emissiveIntensity: 0.2,
        roughness: 0.82,
        metalness: 0.0,
        flatShading: true,
      }),
      berryPurple: new THREE.MeshStandardMaterial({
        color: 0x9333ea,
        emissive: 0x581c87,
        emissiveIntensity: 0.22,
        roughness: 0.82,
        metalness: 0.0,
        flatShading: true,
      }),
      berryYellow: new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0x854d0e,
        emissiveIntensity: 0.22,
        roughness: 0.82,
        metalness: 0.0,
        flatShading: true,
      }),
      fishBody: new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0369a1,
        emissiveIntensity: 0.22,
        roughness: 0.65,
        metalness: 0.0,
        flatShading: true,
      }),
      fishFin: new THREE.MeshStandardMaterial({
        color: 0xf97316,
        roughness: 0.85,
        metalness: 0.0,
        flatShading: true,
      }),
    };
  }

  public getTerrainHeight(x: number, z: number): number {
    return sampleTerrainHeight(x, z);
  }

  public getBiomeAt(x: number, z: number): BiomeId {
    return getBiomeAt(x, z);
  }

  public getCullRadius(): number {
    return this.cullRadius;
  }

  public getSafeSpawnPoint(): THREE.Vector3 {
    const s = getSafeSpawnCoords();
    return new THREE.Vector3(s.x, s.y, s.z);
  }

  private buildTerrain(): void {
    // Bản đồ 800x800 với 160x160 phân đoạn mượt & nhẹ cho cả Mobile
    const segments = 160;
    const geom = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segments, segments);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = sampleTerrainHeight(x, z);
      pos.setY(i, y);

      const [r, g, b] = getTerrainColorRGB(x, z, y);
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();

    const tex = getProceduralTextures();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: tex.terrainDiffuse,
      bumpMap: tex.terrainBump,
      bumpScale: 0.36,
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    });

    this.terrainMesh = new THREE.Mesh(geom, mat);
    this.terrainMesh.receiveShadow = true;
    this.group.add(this.terrainMesh);
  }

  private buildWater(): void {
    const tex = getProceduralTextures();
    // Mặt biển mở rộng 1200x1200 bao quanh hòn đảo 800x800, có gợn sóng lăn tăn & độ trong nhẹ
    const geom = new THREE.PlaneGeometry(OCEAN_SIZE, OCEAN_SIZE, 64, 64);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position as THREE.BufferAttribute;
    this.waterBaseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this.waterBaseY[i] = pos.getY(i);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: 0x0f88ba,
      emissive: 0x052b40,
      emissiveIntensity: 0.24,
      bumpMap: tex.waterBump,
      bumpScale: 0.44,
      roughness: 0.22,
      metalness: 0.12,
      transparent: true,
      opacity: 0.84,
      flatShading: true,
    });

    this.waterMesh = new THREE.Mesh(geom, mat);
    this.waterMesh.position.y = this.waterLevel;
    this.waterMesh.receiveShadow = true;
    this.group.add(this.waterMesh);
  }

  /** Dải bọt sóng trắng ven bờ cát bám sát đường bờ thực tế của hòn đảo 800x800 */
  private buildShoreFoam(): void {
    const tex = getProceduralTextures();
    const segments = 180;
    const positions = new Float32Array((segments + 1) * 2 * 3);
    const uvs = new Float32Array((segments + 1) * 2 * 2);
    const indices: number[] = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = t * Math.PI * 2;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);

      const estR = getCoastRadius(ca * 300, sa * 300);
      let lo = Math.max(120, estR - 55);
      let hi = estR + 55;
      for (let iter = 0; iter < 10; iter++) {
        const mid = (lo + hi) * 0.5;
        if (sampleTerrainHeight(ca * mid, sa * mid) > WATER_LEVEL) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      const exactR = (lo + hi) * 0.5;
      const innerR = exactR - 2.6;
      const outerR = exactR + 4.4;

      const vIdx = i * 2;
      positions[vIdx * 3] = ca * innerR;
      positions[vIdx * 3 + 1] = this.waterLevel + 0.08;
      positions[vIdx * 3 + 2] = sa * innerR;

      positions[(vIdx + 1) * 3] = ca * outerR;
      positions[(vIdx + 1) * 3 + 1] = this.waterLevel + 0.08;
      positions[(vIdx + 1) * 3 + 2] = sa * outerR;

      uvs[vIdx * 2] = t;
      uvs[vIdx * 2 + 1] = 0;
      uvs[(vIdx + 1) * 2] = t;
      uvs[(vIdx + 1) * 2 + 1] = 1;

      if (i < segments) {
        const a = vIdx;
        const b = vIdx + 1;
        const c = vIdx + 2;
        const d = vIdx + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: 0xf4fcff,
      emissive: 0xcbeeff,
      emissiveIntensity: 0.16,
      map: tex.shoreFoamAlpha,
      transparent: true,
      opacity: 0.78,
      roughness: 0.9,
      metalness: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.shoreFoamMesh = new THREE.Mesh(geom, mat);
    this.shoreFoamMesh.renderOrder = 1;
    this.group.add(this.shoreFoamMesh);
  }

  private buildDistantSeaRocks(): void {
    const rand = createSeededRandom(9001);
    const tex = getProceduralTextures();
    const mat = new THREE.MeshStandardMaterial({
      color: 0x64707d,
      map: tex.rockDiffuse,
      bumpMap: tex.rockBump,
      bumpScale: 0.3,
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    });

    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + rand() * 0.25;
      const dist = 375 + rand() * 95;
      const radius = 6 + rand() * 9;
      const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(radius, 0), mat);
      mesh.position.set(
        Math.cos(angle) * dist,
        radius * 0.3 - 1.5,
        Math.sin(angle) * dist
      );
      mesh.scale.set(1.2, 0.8 + rand() * 1.1, 1.0);
      mesh.rotation.set(rand(), rand() * Math.PI, rand());
      this.group.add(mesh);
    }
  }

  /** Cụm mây mềm 2 tầng bồng bềnh (đỉnh sáng nắng - đáy dịu mắt, không lộ đường viền ghép) trôi chậm */
  private buildClouds(): void {
    const rand = createSeededRandom(4242);
    const puffGeom = createSoftCloudGeometry();
    const lowCloudMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: 0xdbeeff,
      emissiveIntensity: 0.36,
      roughness: 1.0,
      metalness: 0.0,
      flatShading: false,
    });
    const highCloudMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: 0xeaf4ff,
      emissiveIntensity: 0.44,
      roughness: 1.0,
      metalness: 0.0,
      flatShading: false,
    });

    const spawnLayer = (
      targetGroup: THREE.Group,
      count: number,
      minY: number,
      maxY: number,
      scaleMult: number,
      mat: THREE.MeshStandardMaterial
    ) => {
      for (let i = 0; i < count; i++) {
        const bank = new THREE.Group();
        const puffs = 5 + Math.floor(rand() * 4);
        for (let p = 0; p < puffs; p++) {
          const isCore = p < 2;
          const r = (isCore ? 11 + rand() * 7 : 6.5 + rand() * 6.5) * scaleMult;
          const puff = new THREE.Mesh(puffGeom, mat);
          const a = (p / puffs) * Math.PI * 2 + rand() * 0.5;
          const spread = isCore ? rand() * 6 * scaleMult : (8 + rand() * 14) * scaleMult;
          puff.position.set(
            Math.cos(a) * spread * 1.4,
            (isCore ? 2.4 + rand() * 3.0 : (rand() - 0.35) * 2.4) * scaleMult,
            Math.sin(a) * spread * 0.85
          );
          puff.scale.set(r * 1.38, r * 0.56, r * 1.05);
          bank.add(puff);
        }

        const angle = (i / count) * Math.PI * 2 + rand() * 0.4;
        const dist = 50 + rand() * 380;
        bank.position.set(
          Math.cos(angle) * dist,
          minY + rand() * (maxY - minY),
          Math.sin(angle) * dist
        );
        bank.rotation.y = rand() * Math.PI * 2;
        targetGroup.add(bank);
      }
    };

    spawnLayer(this.cloudLayerLow, 22, 68, 86, 1.0, lowCloudMat);
    spawnLayer(this.cloudLayerHigh, 16, 102, 128, 1.35, highCloudMat);
    this.group.add(this.cloudLayerLow, this.cloudLayerHigh);
  }

  /**
   * Phủ rậm rừng rậm, đồi núi phía sau, đầm lầy và rừng thông tuyết gấp 3 lần bằng InstancedMesh
   * (~950 cây lớn + vách đá cảnh quan chỉ tốn vài draw call nên giữ 60 FPS cực mượt!).
   */
  private buildBackgroundForest(): void {
    const rand = createSeededRandom(884422);
    const spawnPoint = this.getSafeSpawnPoint();

    type TreePlacement = { x: number; y: number; z: number; scale: number; yaw: number; tint: number };
    const jungleTrees: TreePlacement[] = [];
    const snowTrees: TreePlacement[] = [];
    const swampTrees: TreePlacement[] = [];

    const registerBgTrunk = (x: number, z: number, radius: number) => {
      const key = cellKey(Math.floor(x / GRID_CELL_SIZE), Math.floor(z / GRID_CELL_SIZE));
      let arr = this.bgTrunkGrid.get(key);
      if (!arr) {
        arr = [];
        this.bgTrunkGrid.set(key, arr);
      }
      arr.push({ x, z, radius });
    };

    const hasNearbyBgTrunk = (x: number, z: number, minGap: number): boolean => {
      const minCx = Math.floor((x - minGap) / GRID_CELL_SIZE);
      const maxCx = Math.floor((x + minGap) / GRID_CELL_SIZE);
      const minCz = Math.floor((z - minGap) / GRID_CELL_SIZE);
      const maxCz = Math.floor((z + minGap) / GRID_CELL_SIZE);
      const gSq = minGap * minGap;
      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const arr = this.bgTrunkGrid.get(cellKey(cx, cz));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const dx = arr[i].x - x;
            const dz = arr[i].z - z;
            if (dx * dx + dz * dz < gSq) return true;
          }
        }
      }
      return false;
    };

    let attempts = 0;
    const targetTotal = 1080;

    while (
      jungleTrees.length + snowTrees.length + swampTrees.length < targetTotal &&
      attempts < 19000
    ) {
      attempts += 1;
      const angle = rand() * Math.PI * 2;
      const dist = 12 + Math.sqrt(rand()) * 326;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      const y = sampleTerrainHeight(x, z);
      if (y < 1.2) continue;
      const biome = getBiomeAt(x, z);
      if (biome === 'ocean' || biome === 'desert') continue;

      // Bãi biển Nam mọc rừng rậm trên sườn đồi xanh ngay phía sau (y >= 2.35) để đồi sau không trống!
      if (biome === 'beach' && y < 2.35) continue;
      if (Math.hypot(x - spawnPoint.x, z - spawnPoint.z) < 16) continue;

      const minGap = biome === 'jungle' ? 5.2 : 6.0;
      const nearRes = this.queryNearbyResources(x, z, minGap);
      if (nearRes.some((r) => Math.hypot(r.x - x, r.z - z) < minGap)) continue;
      if (hasNearbyBgTrunk(x, z, minGap)) continue;

      const scale = 0.88 + rand() * 0.72;
      const placement: TreePlacement = {
        x,
        y: y - 0.18,
        z,
        scale,
        yaw: rand() * Math.PI * 2,
        tint: 0.88 + rand() * 0.24,
      };

      if (biome === 'snow') {
        if (snowTrees.length < 280) {
          snowTrees.push(placement);
          registerBgTrunk(x, z, 0.52 * scale);
        }
      } else if (biome === 'swamp') {
        if (swampTrees.length < 200) {
          swampTrees.push(placement);
          registerBgTrunk(x, z, 0.54 * scale);
        }
      } else {
        if (jungleTrees.length < 620) {
          jungleTrees.push(placement);
          registerBgTrunk(x, z, 0.62 * scale);
        }
      }
    }

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    // 1. Rừng Cổ thụ Instanced (thân + 3 tầng tán lá xanh tươi bắt nắng che phủ toàn bộ đồi rừng)
    if (jungleTrees.length > 0) {
      const trunkGeom = new THREE.CylinderGeometry(0.32, 0.6, 5.8, 7);
      trunkGeom.translate(0, 2.9, 0);
      const jTrunks = new THREE.InstancedMesh(
        trunkGeom,
        this.sharedMats.jungleTrunk,
        jungleTrees.length
      );

      const canopyGeom = new THREE.DodecahedronGeometry(2.6, 0);
      canopyGeom.scale(1.28, 0.72, 1.24);
      const jCanopies = new THREE.InstancedMesh(
        canopyGeom,
        this.sharedMats.jungleLeafInstanced,
        jungleTrees.length * 3
      );

      const canopyTints = [0x3b8f42, 0x4fa84b, 0x6ec255];
      let cIdx = 0;

      for (let i = 0; i < jungleTrees.length; i++) {
        const t = jungleTrees[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.set(t.scale, t.scale * 1.08, t.scale);
        dummy.updateMatrix();
        jTrunks.setMatrixAt(i, dummy.matrix);

        // 3 tầng tán lá phân cấp lệch nhau tạo dáng cổ thụ tự nhiên
        const tiers: Array<[number, number, number, number]> = [
          [0, 5.85, 0, 1.08],
          [0.75 * Math.cos(t.yaw), 7.05, 0.75 * Math.sin(t.yaw), 0.84],
          [-0.55 * Math.sin(t.yaw), 8.05, 0.55 * Math.cos(t.yaw), 0.62],
        ];
        for (let k = 0; k < tiers.length; k++) {
          const [ox, oy, oz, s] = tiers[k];
          dummy.position.set(t.x + ox * t.scale, t.y + oy * t.scale, t.z + oz * t.scale);
          dummy.rotation.set(0, t.yaw + k * 1.1, 0);
          dummy.scale.setScalar(t.scale * s);
          dummy.updateMatrix();
          jCanopies.setMatrixAt(cIdx, dummy.matrix);
          col.setHex(canopyTints[k]).multiplyScalar(t.tint);
          jCanopies.setColorAt(cIdx, col);
          cIdx += 1;
        }
      }

      jTrunks.instanceMatrix.needsUpdate = true;
      jCanopies.instanceMatrix.needsUpdate = true;
      if (jCanopies.instanceColor) jCanopies.instanceColor.needsUpdate = true;
      this.bgForestMeshes.push(jTrunks, jCanopies);
      this.group.add(jTrunks, jCanopies);
    }

    // 2. Rừng Thông Tuyết Instanced (thân + 3 tầng thông + mũ tuyết trắng)
    if (snowTrees.length > 0) {
      const pTrunkGeom = new THREE.CylinderGeometry(0.24, 0.46, 3.2, 6);
      pTrunkGeom.translate(0, 1.6, 0);
      const sTrunks = new THREE.InstancedMesh(
        pTrunkGeom,
        this.sharedMats.snowTrunk,
        snowTrees.length
      );

      const coneGeom = new THREE.ConeGeometry(2.25, 2.5, 7);
      const sCones = new THREE.InstancedMesh(
        coneGeom,
        this.sharedMats.snowPine,
        snowTrees.length * 3
      );

      const capGeom = new THREE.ConeGeometry(1.75, 1.35, 7);
      const sCaps = new THREE.InstancedMesh(
        capGeom,
        this.sharedMats.snowCap,
        snowTrees.length * 2
      );

      let cIdx = 0;
      let capIdx = 0;
      for (let i = 0; i < snowTrees.length; i++) {
        const t = snowTrees[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        sTrunks.setMatrixAt(i, dummy.matrix);

        const layers: Array<[number, number]> = [
          [3.6, 1.02],
          [5.1, 0.78],
          [6.45, 0.52],
        ];
        for (let k = 0; k < layers.length; k++) {
          const [oy, s] = layers[k];
          dummy.position.set(t.x, t.y + oy * t.scale, t.z);
          dummy.rotation.set(0, t.yaw + k * 0.5, 0);
          dummy.scale.setScalar(t.scale * s);
          dummy.updateMatrix();
          sCones.setMatrixAt(cIdx, dummy.matrix);
          cIdx += 1;

          if (k > 0) {
            dummy.position.set(t.x, t.y + (oy + 0.52 * s) * t.scale, t.z);
            dummy.scale.setScalar(t.scale * s * 0.98);
            dummy.updateMatrix();
            sCaps.setMatrixAt(capIdx, dummy.matrix);
            capIdx += 1;
          }
        }
      }

      sTrunks.instanceMatrix.needsUpdate = true;
      sCones.instanceMatrix.needsUpdate = true;
      sCaps.instanceMatrix.needsUpdate = true;
      this.bgForestMeshes.push(sTrunks, sCones, sCaps);
      this.group.add(sTrunks, sCones, sCaps);
    }

    // 3. Rừng Đước Đầm lầy Instanced
    if (swampTrees.length > 0) {
      const swTrunkGeom = new THREE.CylinderGeometry(0.28, 0.52, 4.4, 6);
      swTrunkGeom.translate(0, 2.2, 0);
      const swTrunks = new THREE.InstancedMesh(
        swTrunkGeom,
        this.sharedMats.swampTrunk,
        swampTrees.length
      );

      const swCanopyGeom = new THREE.DodecahedronGeometry(2.3, 0);
      swCanopyGeom.scale(1.42, 0.62, 1.3);
      const swCanopies = new THREE.InstancedMesh(
        swCanopyGeom,
        this.sharedMats.swampLeaf,
        swampTrees.length * 2
      );

      let cIdx = 0;
      for (let i = 0; i < swampTrees.length; i++) {
        const t = swampTrees[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        swTrunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, t.y + 4.45 * t.scale, t.z);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        swCanopies.setMatrixAt(cIdx++, dummy.matrix);

        dummy.position.set(
          t.x - 0.65 * Math.cos(t.yaw) * t.scale,
          t.y + 5.25 * t.scale,
          t.z + 0.65 * Math.sin(t.yaw) * t.scale
        );
        dummy.scale.setScalar(t.scale * 0.72);
        dummy.updateMatrix();
        swCanopies.setMatrixAt(cIdx++, dummy.matrix);
      }

      swTrunks.instanceMatrix.needsUpdate = true;
      swCanopies.instanceMatrix.needsUpdate = true;
      this.bgForestMeshes.push(swTrunks, swCanopies);
      this.group.add(swTrunks, swCanopies);
    }
  }

  private indexResourceInGrid(node: WorldResourceNode): void {
    const cx = Math.floor(node.x / GRID_CELL_SIZE);
    const cz = Math.floor(node.z / GRID_CELL_SIZE);
    const key = cellKey(cx, cz);
    let bucket = this.spatialGrid.get(key);
    if (!bucket) {
      bucket = [];
      this.spatialGrid.set(key, bucket);
    }
    bucket.push(node);
  }

  private queryNearbyResources(x: number, z: number, radius: number): WorldResourceNode[] {
    const minCx = Math.floor((x - radius) / GRID_CELL_SIZE);
    const maxCx = Math.floor((x + radius) / GRID_CELL_SIZE);
    const minCz = Math.floor((z - radius) / GRID_CELL_SIZE);
    const maxCz = Math.floor((z + radius) / GRID_CELL_SIZE);

    const out: WorldResourceNode[] = [];
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.spatialGrid.get(cellKey(cx, cz));
        if (bucket) {
          for (let i = 0; i < bucket.length; i++) {
            out.push(bucket[i]);
          }
        }
      }
    }
    return out;
  }

  private spawnResources(): void {
    const rand = createSeededRandom(202637);
    const spawnPoint = this.getSafeSpawnPoint();

    // Đặt vài tài nguyên khởi đầu ngay gần điểm xuất phát Bãi biển Nam (0, 250)
    const starterPlacements: Array<{ kind: ResourceNodeKind; x: number; z: number }> = [
      { kind: 'tree', x: -7.5, z: 240 },
      { kind: 'tree', x: 8.5, z: 238 },
      { kind: 'rock', x: 5.5, z: 245 },
      { kind: 'bush', x: -4.2, z: 244 },
      { kind: 'bush', x: 2.5, z: 241 },
      { kind: 'metal_rock', x: -13.5, z: 233 },
    ];

    for (const item of starterPlacements) {
      const y = sampleTerrainHeight(item.x, item.z);
      if (y > 0.5) {
        this.createResourceNode(item.kind, item.x, y, item.z, getBiomeAt(item.x, item.z), rand);
      }
    }

    // Tổng ~520 tài nguyên phân bố theo đặc trưng 6 quần xã (Cây cọ, Cổ thụ, Thông tuyết, Xương rồng, Đước, Mỏ kim loại, Đàn cá)
    const targets: Array<{ kind: ResourceNodeKind; count: number }> = [
      { kind: 'tree', count: 230 },
      { kind: 'rock', count: 105 },
      { kind: 'metal_rock', count: 55 },
      { kind: 'bush', count: 105 },
      { kind: 'fish', count: 28 },
    ];

    for (const spec of targets) {
      let placed = this.resources.filter((r) => r.kind === spec.kind).length;
      let attempts = 0;

      while (placed < spec.count && attempts < 7500) {
        attempts += 1;

        let x: number;
        let z: number;

        if (spec.kind === 'fish') {
          const angle = rand() * Math.PI * 2;
          const coastR = getCoastRadius(Math.cos(angle) * 300, Math.sin(angle) * 300);
          const dist = coastR + 10 + rand() * 34;
          x = Math.cos(angle) * dist;
          z = Math.sin(angle) * dist;
        } else {
          const angle = rand() * Math.PI * 2;
          const dist = 10 + Math.sqrt(rand()) * 328;
          x = Math.cos(angle) * dist;
          z = Math.sin(angle) * dist;
        }

        const y = sampleTerrainHeight(x, z);
        const biome = getBiomeAt(x, z);

        if (spec.kind === 'fish') {
          if (y > -0.35 || y < -9.5) continue;
        } else {
          if (biome === 'ocean' || y < 0.35) continue;
          if (spec.kind === 'metal_rock') {
            // Mỏ kim loại tập trung dày ở Sa mạc/Núi lửa và núi cao Vùng Tuyết
            const goodMetalSpot =
              (biome === 'desert' && y > 6.5) ||
              (biome === 'snow' && y > 13.5) ||
              y > 14.0;
            if (!goodMetalSpot) continue;
          } else if (spec.kind === 'bush' && biome === 'snow' && y > 18) {
            continue;
          }
        }

        if (Math.hypot(x - spawnPoint.x, z - spawnPoint.z) < 7.5) continue;

        const minGap =
          spec.kind === 'tree'
            ? 8.5
            : spec.kind === 'metal_rock'
            ? 9.0
            : spec.kind === 'fish'
            ? 18.0
            : 6.5;

        const nearby = this.queryNearbyResources(x, z, minGap + 2);
        const tooClose = nearby.some((r) => Math.hypot(r.x - x, r.z - z) < minGap);
        if (tooClose) continue;

        this.createResourceNode(spec.kind, x, y, z, biome, rand);
        placed += 1;
      }
    }
  }

  private createResourceNode(
    kind: ResourceNodeKind,
    x: number,
    y: number,
    z: number,
    biome: BiomeId,
    rand: () => number
  ): void {
    const id = `${kind}-${this.resources.length + 1}`;
    const group = new THREE.Group();
    const baseScale = 0.9 + rand() * 0.45;

    let name = '';
    let radius = 1;
    let maxHp = 100;

    if (kind === 'tree') {
      radius = 0.85 * baseScale;
      maxHp = 110;
      if (biome === 'beach') {
        name = 'Cây cọ bãi biển';
        this.populatePalmTree(group, rand);
      } else if (biome === 'snow') {
        name = 'Cây thông tuyết';
        this.populateSnowPine(group, rand);
      } else if (biome === 'desert') {
        name = 'Xương rồng sa mạc';
        radius = 0.65 * baseScale;
        maxHp = 75;
        this.populateCactus(group, rand);
      } else if (biome === 'swamp') {
        name = 'Cây đước đầm lầy';
        this.populateMangroveTree(group, rand);
      } else {
        name = 'Cây cổ thụ rừng rậm';
        this.populateJungleTree(group, rand);
      }
    } else if (kind === 'rock') {
      name = biome === 'desert' ? 'Đá núi lửa' : biome === 'snow' ? 'Tảng đá băng' : 'Tảng đá';
      radius = 1.1 * baseScale;
      maxHp = 100;
      this.populateRockMesh(group, biome, rand);
    } else if (kind === 'metal_rock') {
      name = biome === 'desert' ? 'Mỏ Kim loại lớn' : 'Mỏ Quặng kim loại';
      radius = 1.2 * baseScale;
      maxHp = 150;
      this.populateMetalRockMesh(group, rand);
    } else if (kind === 'fish') {
      name = 'Đàn cá ven biển';
      radius = 0.9;
      maxHp = 40;
      this.populateFishShoalMesh(group, rand);
    } else {
      name = biome === 'desert' ? 'Bụi xương rồng quả' : 'Bụi quả mọng';
      radius = 0.8 * baseScale;
      maxHp = 50;
      this.populateBushMesh(group, rand);
    }

    const posY = kind === 'fish' ? this.waterLevel - 0.18 : y - 0.15;
    group.position.set(x, posY, z);
    group.rotation.y = rand() * Math.PI * 2;
    group.scale.setScalar(kind === 'fish' ? 1 : baseScale);

    this.group.add(group);
    const node: WorldResourceNode = {
      id,
      kind,
      biome,
      name,
      x,
      y: posY,
      z,
      radius,
      hp: maxHp,
      maxHp,
      depleted: false,
      respawnTimer: 0,
      group,
      baseScale: kind === 'fish' ? 1 : baseScale,
      shakeTimer: 0,
      respawnAnim: 1,
      forageCooldown: 0,
    };

    this.resources.push(node);
    this.indexResourceInGrid(node);
  }

  private populatePalmTree(group: THREE.Group, rand: () => number): void {
    // Cây cọ bãi biển: thân cong mượt 6 đốt có ngấn rõ + gốc loe + chùm dừa + 9 tàu lá cong rủ mềm mại
    const totalH = 5.0 + rand() * 1.6;
    const segments = 6;
    const segH = totalH / segments;
    let curX = 0;
    let curY = 0;

    // Gốc cọ loe bám cát
    const rootBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.54, 0.58, 8),
      this.sharedMats.palmRing
    );
    rootBase.position.y = 0.25;
    group.add(rootBase);

    for (let s = 0; s < segments; s++) {
      const t0 = s / segments;
      const t1 = (s + 1) / segments;
      const rBot = THREE.MathUtils.lerp(0.36, 0.14, t0);
      const rTop = THREE.MathUtils.lerp(0.36, 0.14, t1);
      const lean = 0.04 + s * 0.055;

      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, segH * 1.1, 8),
        this.sharedMats.palmTrunk
      );
      seg.position.set(curX - Math.sin(lean) * segH * 0.5, curY + Math.cos(lean) * segH * 0.5, 0);
      seg.rotation.z = lean;
      group.add(seg);

      // Ngấn đốt thân cọ rõ ràng tạo cảm giác tự nhiên
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop * 1.12, rTop * 1.02, 0.12, 8),
        this.sharedMats.palmRing
      );
      ring.position.set(curX - Math.sin(lean) * segH * 0.96, curY + Math.cos(lean) * segH * 0.96, 0);
      ring.rotation.z = lean;
      group.add(ring);

      curX -= Math.sin(lean) * segH;
      curY += Math.cos(lean) * segH;
    }

    // Chùm 4 quả dừa dưới ngọn
    for (let c = 0; c < 4; c++) {
      const ca = (c / 4) * Math.PI * 2 + rand();
      const coco = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.16, 1),
        this.sharedMats.coconut
      );
      coco.position.set(curX + Math.cos(ca) * 0.24, curY - 0.18, Math.sin(ca) * 0.24);
      group.add(coco);
    }

    // 9 tàu lá cọ cong rủ 3 đốt (vươn lên -> uốn cong ngang -> rủ mềm xuống)
    const addArchedFrondRing = (
      count: number,
      yOff: number,
      lengthScale: number,
      droopBoost: number,
      mat: THREE.MeshStandardMaterial,
      phase: number
    ) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + phase + (rand() - 0.5) * 0.14;
        const frondGroup = new THREE.Group();
        frondGroup.position.set(curX, curY + yOff, 0);
        frondGroup.rotation.y = a;

        // Đốt 1: Cuống lá vươn lên cong nhẹ
        const seg1 = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32 * lengthScale, 0.12 * lengthScale, 1.15 * lengthScale, 4),
          mat
        );
        seg1.scale.set(1.25, 1.0, 0.15);
        seg1.rotation.x = Math.PI / 2 - 0.34;
        seg1.position.set(0, 0.28 * lengthScale, 0.52 * lengthScale);

        // Đốt 2: Giữa lá xòe rộng bắt đầu uốn rủ
        const seg2 = new THREE.Mesh(
          new THREE.CylinderGeometry(0.36 * lengthScale, 0.34 * lengthScale, 1.2 * lengthScale, 4),
          mat
        );
        seg2.scale.set(1.3, 1.0, 0.14);
        seg2.rotation.x = Math.PI / 2 + 0.22 + droopBoost * 0.2;
        seg2.position.set(0, 0.26 * lengthScale, 1.56 * lengthScale);

        // Đốt 3: Ngọn lá thuôn nhọn rủ cong mềm xuống
        const seg3 = new THREE.Mesh(
          new THREE.ConeGeometry(0.38 * lengthScale, 1.45 * lengthScale, 4),
          mat
        );
        seg3.scale.set(1.25, 1.0, 0.13);
        seg3.rotation.x = Math.PI / 2 + 0.72 + droopBoost * 0.35;
        seg3.position.set(0, -0.34 * lengthScale, 2.55 * lengthScale);

        frondGroup.add(seg1, seg2, seg3);
        group.add(frondGroup);
      }
    };

    addArchedFrondRing(9, 0.0, 1.05, 0.5, this.sharedMats.palmLeaf, 0);
    addArchedFrondRing(5, 0.24, 0.78, -0.15, this.sharedMats.palmLeafLight, 0.35);
  }

  private populateJungleTree(group: THREE.Group, rand: () => number): void {
    // Cây cổ thụ rừng rậm: thân to + 5 rễ bạnh bám đất + cành lớn + tán lá 4 tầng rộng che bóng mát
    const trunkH = 5.4 + rand() * 2.1;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.68, trunkH, 8),
      this.sharedMats.jungleTrunk
    );
    trunk.position.y = trunkH * 0.5;
    group.add(trunk);

    // 5 rễ bạnh bám chặt xuống mặt đất
    for (let r = 0; r < 5; r++) {
      const ra = (r / 5) * Math.PI * 2 + rand() * 0.35;
      const buttress = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 1.65, 5),
        this.sharedMats.jungleTrunk
      );
      buttress.position.set(Math.cos(ra) * 0.52, 0.62, Math.sin(ra) * 0.52);
      buttress.rotation.z = Math.cos(ra) * 0.42;
      buttress.rotation.x = -Math.sin(ra) * 0.42;
      group.add(buttress);
    }

    // 2 cành nhánh vươn rộng đỡ tán
    for (let b = 0; b < 2; b++) {
      const ba = b * Math.PI + rand() * 1.2;
      const branch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.24, 2.2, 6),
        this.sharedMats.jungleTrunk
      );
      branch.position.set(Math.cos(ba) * 0.78, trunkH * 0.76, Math.sin(ba) * 0.78);
      branch.rotation.z = -Math.cos(ba) * 0.68;
      branch.rotation.x = Math.sin(ba) * 0.68;
      group.add(branch);
    }

    // Tán 4 tầng rộng che bóng mát
    const tier1 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(2.85, 0),
      this.sharedMats.jungleLeaf
    );
    tier1.position.set(0, trunkH + 0.15, 0);
    tier1.scale.set(1.36, 0.66, 1.32);
    tier1.rotation.y = rand() * Math.PI;
    group.add(tier1);

    const tier2 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(2.15, 0),
      this.sharedMats.jungleLeafLight
    );
    tier2.position.set(0.95, trunkH + 1.15, 0.55);
    tier2.scale.set(1.25, 0.68, 1.22);
    tier2.rotation.y = rand() * Math.PI;
    group.add(tier2);

    const tier3 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.9, 0),
      this.sharedMats.jungleLeaf
    );
    tier3.position.set(-0.85, trunkH + 1.55, -0.55);
    tier3.scale.set(1.22, 0.66, 1.18);
    tier3.rotation.y = rand() * Math.PI;
    group.add(tier3);

    const tier4 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.42, 0),
      this.sharedMats.jungleLeafLight
    );
    tier4.position.set(0.1, trunkH + 2.55, -0.1);
    tier4.scale.set(1.18, 0.72, 1.14);
    tier4.rotation.y = rand() * Math.PI;
    group.add(tier4);
  }

  private populateSnowPine(group: THREE.Group, rand: () => number): void {
    const trunkH = 2.6 + rand() * 1.1;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.46, trunkH, 7),
      this.sharedMats.snowTrunk
    );
    trunk.position.y = trunkH * 0.5;
    group.add(trunk);

    const layers = [
      { r: 2.25, h: 2.3, y: trunkH + 0.55 },
      { r: 1.8, h: 2.05, y: trunkH + 1.75 },
      { r: 1.35, h: 1.8, y: trunkH + 2.85 },
      { r: 0.85, h: 1.4, y: trunkH + 3.8 },
    ];
    for (let idx = 0; idx < layers.length; idx++) {
      const l = layers[idx];
      const cone = new THREE.Mesh(new THREE.ConeGeometry(l.r, l.h, 7), this.sharedMats.snowPine);
      cone.position.y = l.y;
      cone.rotation.y = idx * 0.45;
      group.add(cone);

      const snowTop = new THREE.Mesh(
        new THREE.ConeGeometry(l.r * 0.78, l.h * 0.52, 7),
        this.sharedMats.snowCap
      );
      snowTop.position.y = l.y + l.h * 0.28;
      snowTop.rotation.y = idx * 0.45;
      group.add(snowTop);
    }
  }

  private populateCactus(group: THREE.Group, rand: () => number): void {
    const h = 2.6 + rand() * 1.3;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.33, h, 7),
      this.sharedMats.cactus
    );
    stem.position.y = h * 0.5;
    const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 0), this.sharedMats.cactus);
    cap.position.y = h;
    group.add(stem, cap);

    if (rand() > 0.4) {
      const flower = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        this.sharedMats.cactusFlower
      );
      flower.position.set(0, h + 0.25, 0);
      group.add(flower);
    }

    const arm1H = h * 0.44;
    const arm1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.2, arm1H, 6),
      this.sharedMats.cactus
    );
    arm1.position.set(0.54, h * 0.56, 0);
    const arm1Cap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), this.sharedMats.cactus);
    arm1Cap.position.set(0.54, h * 0.56 + arm1H * 0.5, 0);
    const arm1Link = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.46, 6),
      this.sharedMats.cactus
    );
    arm1Link.rotation.z = Math.PI / 2;
    arm1Link.position.set(0.3, h * 0.42, 0);
    group.add(arm1, arm1Cap, arm1Link);

    if (rand() > 0.32) {
      const arm2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.18, arm1H * 0.85, 6),
        this.sharedMats.cactus
      );
      arm2.position.set(-0.52, h * 0.67, 0.08);
      const arm2Cap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), this.sharedMats.cactus);
      arm2Cap.position.set(-0.52, h * 0.67 + arm1H * 0.42, 0.08);
      const arm2Link = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.15, 0.44, 6),
        this.sharedMats.cactus
      );
      arm2Link.rotation.z = Math.PI / 2;
      arm2Link.position.set(-0.28, h * 0.54, 0.08);
      group.add(arm2, arm2Cap, arm2Link);
    }
  }

  private populateMangroveTree(group: THREE.Group, rand: () => number): void {
    const h = 3.5 + rand() * 1.2;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.44, h, 7),
      this.sharedMats.swampTrunk
    );
    trunk.position.y = h * 0.5 + 0.45;
    trunk.rotation.z = (rand() - 0.5) * 0.14;
    group.add(trunk);

    // Bộ rễ chống 5 nhánh đặc trưng của cây đước đầm lầy
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rand() * 0.2;
      const root = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.15, 1.85, 5),
        this.sharedMats.swampTrunk
      );
      root.position.set(Math.cos(a) * 0.56, 0.68, Math.sin(a) * 0.56);
      root.rotation.z = Math.cos(a) * 0.46;
      root.rotation.x = -Math.sin(a) * 0.46;
      group.add(root);
    }

    const crown1 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(2.2, 0),
      this.sharedMats.swampLeaf
    );
    crown1.position.y = h + 0.55;
    crown1.scale.set(1.38, 0.64, 1.28);
    group.add(crown1);

    const crown2 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.5, 0),
      this.sharedMats.mossCap
    );
    crown2.position.set(-0.6, h + 1.2, 0.45);
    crown2.scale.set(1.22, 0.6, 1.15);
    group.add(crown2);
  }

  private populateRockMesh(group: THREE.Group, biome: BiomeId, rand: () => number): void {
    const mat =
      biome === 'desert'
        ? this.sharedMats.rockVolcanic
        : biome === 'snow'
        ? this.sharedMats.rockSnow
        : biome === 'swamp'
        ? this.sharedMats.rockSwamp
        : this.sharedMats.rockNormal;

    // Cụm mỏm đá: 1 tảng lớn chính + 3 tảng đá phụ xếp tự nhiên + rêu/tuyết + bụi dương xỉ ở chân đá
    const mainScaleY = 0.85 + rand() * 0.38;
    const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.28, 0), mat);
    mainRock.position.y = 0.68;
    mainRock.scale.set(1.22, mainScaleY, 1.0 + rand() * 0.25);
    mainRock.rotation.set(rand() * 0.5, rand() * Math.PI, rand() * 0.5);
    group.add(mainRock);

    const subSpecs: Array<[number, number, number, number]> = [
      [0.88, 0.38, 0.52, 0.68],
      [-0.78, 0.34, 0.44, 0.56],
      [0.18, 0.28, -0.84, 0.5],
    ];
    for (let i = 0; i < subSpecs.length; i++) {
      if (i === 2 && rand() > 0.72) continue;
      const [sx, sy, sz, sr] = subSpecs[i];
      const sub = new THREE.Mesh(new THREE.DodecahedronGeometry(sr, 0), mat);
      sub.position.set(sx, sy, sz);
      sub.scale.set(1.15, 0.74 + rand() * 0.3, 0.95);
      sub.rotation.set(rand(), rand() * Math.PI, rand());
      group.add(sub);
    }

    // Lớp tuyết phủ (Vùng Tuyết) hoặc rêu xanh (Rừng/Đầm lầy/Bãi biển)
    if (biome === 'snow') {
      const snowCap = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.0, 0),
        this.sharedMats.snowCap
      );
      snowCap.position.set(0, 0.68 + mainScaleY * 0.6, 0);
      snowCap.scale.set(1.14, 0.34, 0.98);
      group.add(snowCap);
    } else if (biome === 'jungle' || biome === 'swamp' || (biome === 'beach' && rand() > 0.3)) {
      const moss = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.92, 0),
        this.sharedMats.mossCap
      );
      moss.position.set(0.05, 0.66 + mainScaleY * 0.58, -0.04);
      moss.scale.set(1.1, 0.3, 0.95);
      group.add(moss);
    }

    // 2–3 bụi dương xỉ mọc sát chân mỏm đá (Rừng, Đầm lầy, Bãi biển)
    if (biome === 'jungle' || biome === 'swamp' || biome === 'beach') {
      const fernSpots = 3;
      for (let f = 0; f < fernSpots; f++) {
        const fa = (f / fernSpots) * Math.PI * 2 + rand() * 0.6;
        const fernGroup = new THREE.Group();
        fernGroup.position.set(Math.cos(fa) * 1.05, 0.08, Math.sin(fa) * 1.05);
        for (let b = 0; b < 4; b++) {
          const frond = new THREE.Mesh(
            this.sharedLeafFrondGeom,
            b % 2 === 0 ? this.sharedMats.bushLeaf : this.sharedMats.bushLeafBright
          );
          frond.rotation.y = (b / 4) * Math.PI * 2 + fa;
          frond.rotation.x = -0.18;
          frond.scale.set(0.7, 0.72, 0.78);
          fernGroup.add(frond);
        }
        group.add(fernGroup);
      }
    }
  }

  private populateMetalRockMesh(group: THREE.Group, rand: () => number): void {
    const core = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.25, 0),
      this.sharedMats.metalBase
    );
    core.position.y = 0.76;
    core.scale.set(1.22, 0.92, 1.08);
    core.rotation.set(rand(), rand() * Math.PI, rand());
    group.add(core);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + rand() * 0.5;
      const vein = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.4, 0),
        this.sharedMats.metalVein
      );
      vein.position.set(Math.cos(a) * 0.76, 0.7 + (i % 2) * 0.4, Math.sin(a) * 0.76);
      vein.rotation.set(rand(), rand(), rand());
      group.add(vein);
    }
  }

  private populateFishShoalMesh(group: THREE.Group, rand: () => number): void {
    for (let i = 0; i < 3; i++) {
      const fish = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        this.sharedMats.fishBody
      );
      body.scale.set(0.65, 0.8, 1.85);
      const tail = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.26, 4),
        this.sharedMats.fishFin
      );
      tail.rotation.x = -Math.PI / 2;
      tail.position.z = -0.34;
      fish.add(body, tail);

      const a = (i / 3) * Math.PI * 2;
      fish.position.set(Math.cos(a) * 0.52, 0.1 + (rand() - 0.5) * 0.08, Math.sin(a) * 0.52);
      fish.rotation.y = a + Math.PI / 2;
      group.add(fish);
    }
  }

  /**
   * Dựng lại Bụi quả mọng hoàn toàn: thay khối cầu cứng bằng 8 tán lá bản rộng xếp chồng xòe tự nhiên
   * + gốc cành gỗ + 11 chùm quả mọng đỏ/tím/vàng nổi bật trên mặt lá.
   */
  private populateBushMesh(group: THREE.Group, rand: () => number): void {
    // Gốc cành nhỏ ở giữa giữ các tán lá
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.14, 0.36, 5),
      this.sharedMats.jungleTrunk
    );
    stem.position.y = 0.18;
    group.add(stem);

    // Tầng dưới: 5 tán lá rộng xòe thấp xung quanh
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const leaf = new THREE.Mesh(
        this.sharedLeafFrondGeom,
        i % 2 === 0 ? this.sharedMats.bushLeaf : this.sharedMats.bushLeafBright
      );
      leaf.position.set(Math.cos(a) * 0.08, 0.22 + rand() * 0.08, Math.sin(a) * 0.08);
      leaf.rotation.set(0.08 + rand() * 0.14, a, (rand() - 0.5) * 0.2);
      const s = 1.05 + rand() * 0.28;
      leaf.scale.set(s * 1.15, s, s * 1.15);
      group.add(leaf);
    }

    // Tầng trên: 3 tán lá vươn cao xếp xen kẽ tạo độ phồng tự nhiên
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.45 + rand() * 0.25;
      const leaf = new THREE.Mesh(
        this.sharedLeafFrondGeom,
        i === 0 ? this.sharedMats.bushLeafBright : this.sharedMats.bushLeaf
      );
      leaf.position.set(0, 0.36 + rand() * 0.08, 0);
      leaf.rotation.set(-0.28 - rand() * 0.16, a, (rand() - 0.5) * 0.18);
      const s = 0.86 + rand() * 0.22;
      leaf.scale.set(s * 1.1, s, s);
      group.add(leaf);
    }

    // 11 quả mọng đỏ / tím / vàng phân bố thành cụm nhỏ nổi trên mặt lá
    const berryMats = [
      this.sharedMats.berryRed,
      this.sharedMats.berryPurple,
      this.sharedMats.berryYellow,
    ];
    const primaryIdx = Math.floor(rand() * 2); // Đỏ hoặc tím chủ đạo + xen vài quả vàng
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + rand() * 0.35;
      const r = 0.28 + rand() * 0.48;
      const mat =
        i % 4 === 0
          ? berryMats[2]
          : i % 3 === 0
          ? berryMats[1 - primaryIdx]
          : berryMats[primaryIdx];
      const berry = new THREE.Mesh(this.sharedBerryGeom, mat);
      berry.position.set(
        Math.cos(a) * r,
        0.38 + (1 - r / 0.85) * 0.24 + (rand() - 0.5) * 0.08,
        Math.sin(a) * r
      );
      berry.scale.setScalar(0.85 + rand() * 0.35);
      group.add(berry);
    }
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const isMobile =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    this.cullRadius = quality === 'high' ? (isMobile ? 135 : 175) : isMobile ? 92 : 105;
    const enableShadows = quality === 'high';

    this.terrainMesh.receiveShadow = enableShadows;
    this.waterMesh.receiveShadow = enableShadows;
    this.foliage.applyQuality(quality);

    for (const bgMesh of this.bgForestMeshes) {
      bgMesh.castShadow = enableShadows;
      bgMesh.receiveShadow = enableShadows;
    }

    for (const node of this.resources) {
      node.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = enableShadows && node.kind !== 'fish';
          obj.receiveShadow = enableShadows;
        }
      });
    }
  }

  public resolveCollisions(position: THREE.Vector3, playerRadius: number): void {
    // Giữ thực thể trong biên đại dương 1200x1200
    const dist = Math.hypot(position.x, position.z);
    if (dist > WORLD_BOUND_RADIUS) {
      const ratio = WORLD_BOUND_RADIUS / dist;
      position.x *= ratio;
      position.z *= ratio;
    }

    // Chỉ kiểm tra va chạm với các tài nguyên ở ô không gian lân cận (O(1))
    const nearby = this.queryNearbyResources(position.x, position.z, 6);
    for (let i = 0; i < nearby.length; i++) {
      const node = nearby[i];
      if (node.depleted || node.kind === 'bush' || node.kind === 'fish') continue;
      const dx = position.x - node.x;
      const dz = position.z - node.z;
      const minDist = node.radius + playerRadius;
      const distSq = dx * dx + dz * dz;

      if (distSq > 0.0001 && distSq < minDist * minDist) {
        const d = Math.sqrt(distSq);
        const push = (minDist - d) / d;
        position.x += dx * push;
        position.z += dz * push;
      }
    }

    // Kiểm tra va chạm với thân cây rừng Instanced gần đó để nhân vật không xuyên qua cây
    const minCx = Math.floor((position.x - 4) / GRID_CELL_SIZE);
    const maxCx = Math.floor((position.x + 4) / GRID_CELL_SIZE);
    const minCz = Math.floor((position.z - 4) / GRID_CELL_SIZE);
    const maxCz = Math.floor((position.z + 4) / GRID_CELL_SIZE);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const trunks = this.bgTrunkGrid.get(cellKey(cx, cz));
        if (!trunks) continue;
        for (let i = 0; i < trunks.length; i++) {
          const t = trunks[i];
          const dx = position.x - t.x;
          const dz = position.z - t.z;
          const minDist = t.radius + playerRadius;
          const distSq = dx * dx + dz * dz;
          if (distSq > 0.0001 && distSq < minDist * minDist) {
            const d = Math.sqrt(distSq);
            const push = (minDist - d) / d;
            position.x += dx * push;
            position.z += dz * push;
          }
        }
      }
    }
  }

  public findTargetResource(
    cameraPos: THREE.Vector3,
    cameraForward: THREE.Vector3,
    playerPos: THREE.Vector3,
    maxReach = 4.6
  ): WorldResourceNode | null {
    let bestNode: WorldResourceNode | null = null;
    let bestScore = Infinity;

    const toCenter = new THREE.Vector3();
    const nearby = this.queryNearbyResources(playerPos.x, playerPos.z, maxReach + 4);

    for (let i = 0; i < nearby.length; i++) {
      const node = nearby[i];
      if (node.depleted) continue;

      const playerDist = Math.hypot(playerPos.x - node.x, playerPos.z - node.z);
      if (playerDist > maxReach + node.radius) continue;

      const targetHeight =
        node.kind === 'tree'
          ? 1.8
          : node.kind === 'rock' || node.kind === 'metal_rock'
          ? 0.85
          : node.kind === 'fish'
          ? 0.25
          : 0.6;
      toCenter.set(
        node.x - cameraPos.x,
        node.y + targetHeight - cameraPos.y,
        node.z - cameraPos.z
      );
      const camDist = toCenter.length();
      if (camDist < 0.01) continue;
      toCenter.divideScalar(camDist);

      const dot = toCenter.dot(cameraForward);
      if (dot < 0.84) continue;

      const anglePenalty = (1 - dot) * 14;
      const score = playerDist + anglePenalty;
      if (score < bestScore) {
        bestScore = score;
        bestNode = node;
      }
    }

    return bestNode;
  }

  public harvestAreaForMount(
    center: THREE.Vector3,
    radius: number,
    allowedKinds: ResourceNodeKind[],
    yieldMultiplier = 3,
    mountSpecies?: DinoSpecies
  ): Array<Partial<Record<ResourceItemKey, number>>> {
    const results: Array<Partial<Record<ResourceItemKey, number>>> = [];
    const nearby = this.queryNearbyResources(center.x, center.z, radius + 4);

    for (let i = 0; i < nearby.length; i++) {
      const node = nearby[i];
      if (node.depleted) continue;
      if (!allowedKinds.includes(node.kind)) continue;
      const dist = Math.hypot(node.x - center.x, node.z - center.z);
      if (dist > radius + node.radius) continue;

      const preferredTool: ToolItemKey =
        mountSpecies === 'ankylosaurus' ||
        mountSpecies === 'magmasaur' ||
        mountSpecies === 'dunkleosteus' ||
        mountSpecies === 'gargantar'
          ? 'stone_pick'
          : 'stone_hatchet';
      const baseGains = this.hitResource(node, 45, preferredTool, 1);
      const boosted: Partial<Record<ResourceItemKey, number>> = {};

      (Object.keys(baseGains) as ResourceItemKey[]).forEach((key) => {
        const v = baseGains[key] ?? 0;
        if (v <= 0) return;

        let mult = yieldMultiplier;
        if (
          (mountSpecies === 'ankylosaurus' || mountSpecies === 'magmasaur' || mountSpecies === 'dunkleosteus') &&
          (key === 'metal' || key === 'flint')
        ) {
          mult = 4;
        } else if ((mountSpecies === 'doedicurus' || mountSpecies === 'gargantar') && key === 'stone') {
          mult = 4;
        } else if (
          (mountSpecies === 'castoroides' || mountSpecies === 'mammoth' || mountSpecies === 'deinotherium') &&
          key === 'wood'
        ) {
          mult = 4;
        } else if (
          (mountSpecies === 'therizinosaurus' || mountSpecies === 'brontosaurus' || mountSpecies === 'stegosaurus') &&
          (key === 'wood' || key === 'fiber' || key === 'berry' || key === 'thatch')
        ) {
          mult = Math.max(4, yieldMultiplier);
        }
        boosted[key] = v * mult;
      });

      // Boaratos & Magmasaur tạo thêm Than củi khi húc phá cây/đá!
      if ((mountSpecies === 'boaratos' || mountSpecies === 'magmasaur') && (node.kind === 'tree' || node.kind === 'rock')) {
        boosted.charcoal = (boosted.charcoal ?? 0) + 4;
      }
      results.push(boosted);
    }
    return results;
  }

  public findProjectileHit(point: THREE.Vector3): WorldResourceNode | null {
    const nearby = this.queryNearbyResources(point.x, point.z, 4);
    for (let i = 0; i < nearby.length; i++) {
      const node = nearby[i];
      if (node.depleted) continue;
      const height = node.kind === 'tree' ? 4.5 : node.kind === 'rock' || node.kind === 'metal_rock' ? 1.8 : 1.25;
      if (point.y < node.y - 0.2 || point.y > node.y + height) continue;

      const hitRadius = node.radius + 0.45;
      const dx = point.x - node.x;
      const dz = point.z - node.z;
      if (dx * dx + dz * dz <= hitRadius * hitRadius) {
        return node;
      }
    }
    return null;
  }

  public hitResource(
    node: WorldResourceNode,
    damage: number,
    toolId: ToolItemKey | null = null,
    meleeMultiplier = 1
  ): Partial<Record<ResourceItemKey, number>> {
    if (node.depleted) return {};

    node.hp = Math.max(0, node.hp - damage);
    node.shakeTimer = 0.28;
    this.spawnHitParticles(node);

    const harvestMult = useGameStore.getState().settings.multipliers.harvestRate;
    const randInt = (min: number, max: number) =>
      Math.floor(Math.random() * (max - min + 1)) + min;
    const scaleYield = (base: number) =>
      Math.max(1, Math.round(base * (0.85 + 0.15 * meleeMultiplier) * harvestMult));

    let gains: Partial<Record<ResourceItemKey, number>>;

    if (node.kind === 'tree') {
      if (node.biome === 'desert') {
        const mult =
          toolId === 'metal_hatchet' || toolId === 'metal_pick' ? 2.2 : 1;
        gains = {
          fiber: scaleYield(Math.round(randInt(3, 5) * mult)),
          thatch: scaleYield(Math.round(randInt(3, 6) * mult)),
          wood: scaleYield(Math.round(randInt(1, 2) * mult)),
        };
      } else if (toolId === 'metal_hatchet') {
        gains = {
          wood: scaleYield(Math.round(randInt(5, 8) * 2.5)),
          thatch: scaleYield(Math.round(randInt(2, 3) * 2)),
        };
      } else if (toolId === 'metal_pick') {
        gains = {
          wood: scaleYield(Math.round(randInt(2, 3) * 2)),
          thatch: scaleYield(Math.round(randInt(5, 8) * 2.5)),
        };
      } else if (toolId === 'stone_hatchet') {
        gains = { wood: scaleYield(randInt(5, 8)), thatch: scaleYield(randInt(1, 2)) };
      } else if (toolId === 'stone_pick') {
        gains = { wood: scaleYield(randInt(1, 2)), thatch: scaleYield(randInt(5, 8)) };
      } else {
        gains = { wood: scaleYield(randInt(1, 2)), thatch: scaleYield(randInt(2, 3)) };
      }
    } else if (node.kind === 'rock') {
      if (toolId === 'metal_pick') {
        gains = {
          flint: scaleYield(Math.round(randInt(4, 7) * 2.5)),
          stone: scaleYield(Math.round(randInt(2, 3) * 2)),
        };
      } else if (toolId === 'metal_hatchet') {
        gains = {
          stone: scaleYield(Math.round(randInt(5, 8) * 2.5)),
          flint: scaleYield(Math.round(randInt(2, 3) * 2)),
        };
      } else if (toolId === 'stone_pick') {
        gains = { flint: scaleYield(randInt(4, 7)), stone: scaleYield(randInt(1, 2)) };
      } else if (toolId === 'stone_hatchet') {
        gains = { stone: scaleYield(randInt(5, 8)), flint: scaleYield(randInt(1, 2)) };
      } else {
        gains = { stone: scaleYield(randInt(1, 2)), flint: scaleYield(randInt(1, 2)) };
      }
    } else if (node.kind === 'metal_rock') {
      if (toolId === 'metal_pick') {
        gains = {
          metal: scaleYield(Math.round(randInt(3, 6) * 2.5)),
          flint: scaleYield(Math.round(randInt(2, 4) * 2.2)),
          stone: scaleYield(randInt(2, 3)),
        };
      } else if (toolId === 'metal_hatchet') {
        gains = {
          metal: scaleYield(Math.round(randInt(2, 4) * 2.2)),
          stone: scaleYield(Math.round(randInt(3, 5) * 2.4)),
        };
      } else if (toolId === 'stone_pick') {
        gains = {
          metal: scaleYield(randInt(3, 6)),
          flint: scaleYield(randInt(2, 4)),
          stone: scaleYield(randInt(1, 2)),
        };
      } else if (toolId === 'stone_hatchet') {
        gains = { metal: scaleYield(randInt(1, 3)), stone: scaleYield(randInt(3, 5)) };
      } else {
        gains = { metal: scaleYield(randInt(1, 2)), stone: scaleYield(randInt(1, 2)) };
      }
    } else if (node.kind === 'fish') {
      const fishMult = toolId === 'metal_pick' || toolId === 'metal_sickle' ? 2 : 1;
      gains = { raw_fish: scaleYield(randInt(2, 4) * fishMult) };
    } else {
      const narcoDrop =
        Math.random() < 0.4 ? Math.max(1, Math.round(randInt(1, 2) * harvestMult)) : 0;
      if (toolId === 'metal_sickle') {
        // Liềm kim loại cắt Sợi thực vật x5!
        gains = {
          fiber: scaleYield(randInt(3, 5) * 5),
          berry: scaleYield(randInt(2, 4)),
          ...(narcoDrop > 0 ? { narcoberry: narcoDrop } : {}),
        };
      } else {
        gains = {
          fiber: scaleYield(randInt(3, 5)),
          berry: scaleYield(randInt(2, 4)),
          ...(narcoDrop > 0 ? { narcoberry: narcoDrop } : {}),
        };
      }
    }

    if (node.hp <= 0) {
      node.depleted = true;
      node.respawnTimer = RESPAWN_SECONDS;
      node.group.visible = false;
    }

    this.onResourceHit?.(node.id, damage, node.depleted);
    return gains;
  }

  public getResourceById(id: string): WorldResourceNode | undefined {
    return this.resources.find((r) => r.id === id);
  }

  /**
   * Tìm bụi quả (`bush`) gần nhất nằm trong bán kính `maxAnchorRadius` (35m) quanh điểm neo `anchor`
   * mà chưa bị phá và đã hết thời gian hồi 15 giây cho chế độ Gia súc Tự tìm hoa quả.
   */
  public findNearestForageableBush(
    anchorX: number,
    anchorZ: number,
    dinoX: number,
    dinoZ: number,
    maxAnchorRadius = 35
  ): WorldResourceNode | null {
    const maxAnchorSq = maxAnchorRadius * maxAnchorRadius;
    const minCx = Math.floor((anchorX - maxAnchorRadius) / GRID_CELL_SIZE);
    const maxCx = Math.floor((anchorX + maxAnchorRadius) / GRID_CELL_SIZE);
    const minCz = Math.floor((anchorZ - maxAnchorRadius) / GRID_CELL_SIZE);
    const maxCz = Math.floor((anchorZ + maxAnchorRadius) / GRID_CELL_SIZE);

    let best: WorldResourceNode | null = null;
    let bestDinoDistSq = Infinity;

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const list = this.spatialGrid.get(cellKey(cx, cz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const node = list[i];
          if (node.kind !== 'bush' || node.depleted || node.forageCooldown > 0) continue;

          const dax = node.x - anchorX;
          const daz = node.z - anchorZ;
          if (dax * dax + daz * daz > maxAnchorSq) continue;

          const ddx = node.x - dinoX;
          const ddz = node.z - dinoZ;
          const dSq = ddx * ddx + ddz * ddz;
          if (dSq < bestDinoDistSq) {
            bestDinoDistSq = dSq;
            best = node;
          }
        }
      }
    }

    return best;
  }

  /** Rung nhẹ bụi quả khi gia súc ăn & đặt cooldown (15s) mà KHÔNG phá hủy bụi quả của người chơi */
  public triggerBushForageShake(bushId: string, cooldownSec = 15): boolean {
    const node = this.resources.find((r) => r.id === bushId);
    if (!node || node.kind !== 'bush' || node.depleted) return false;
    node.shakeTimer = Math.max(node.shakeTimer, 0.36);
    if (cooldownSec > 0) {
      node.forageCooldown = cooldownSec;
    }
    if (node.group.visible) {
      this.spawnHitParticles(node);
    }
    return true;
  }

  public getDepletedResourceIds(): string[] {
    const out: string[] = [];
    for (const node of this.resources) {
      if (node.depleted) out.push(node.id);
    }
    return out;
  }

  public applyDepletedResourceIds(ids: string[]): void {
    const set = new Set(ids);
    for (const node of this.resources) {
      if (set.has(node.id)) {
        node.hp = 0;
        node.depleted = true;
        node.respawnTimer = RESPAWN_SECONDS;
        node.group.visible = false;
      }
    }
  }

  public applyRemoteResourceHit(resourceId: string, damage: number, depleted: boolean): void {
    const node = this.resources.find((r) => r.id === resourceId);
    if (!node) return;
    node.hp = Math.max(0, node.hp - damage);
    node.shakeTimer = 0.25;
    if (node.group.visible) {
      this.spawnHitParticles(node);
    }
    if (depleted || node.hp <= 0) {
      node.hp = 0;
      node.depleted = true;
      node.respawnTimer = RESPAWN_SECONDS;
      node.group.visible = false;
    }
  }

  private spawnHitParticles(node: WorldResourceNode): void {
    const colorMap: Record<ResourceNodeKind, number> = {
      tree: node.biome === 'snow' ? 0xeef6fc : 0x8b5a2b,
      rock: 0x94a3b8,
      metal_rock: 0xfacc15,
      bush: 0x22c55e,
      fish: 0x38bdf8,
    };

    const count = this.quality === 'high' ? 6 : 3;
    const mat = new THREE.MeshStandardMaterial({
      color: colorMap[node.kind],
      roughness: 0.9,
      flatShading: true,
    });

    const baseY = node.y + (node.kind === 'tree' ? 1.6 : 0.7);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeometry, mat);
      mesh.position.set(
        node.x + (Math.random() - 0.5) * 0.7,
        baseY + (Math.random() - 0.5) * 0.5,
        node.z + (Math.random() - 0.5) * 0.7
      );
      this.group.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 4.5,
          2.5 + Math.random() * 2.8,
          (Math.random() - 0.5) * 4.5
        ),
        life: 0,
        maxLife: 0.55 + Math.random() * 0.2,
      });
    }
  }

  public update(dt: number, elapsed: number, focusPos: THREE.Vector3): void {
    const tex = getProceduralTextures();
    // Gợn sóng lăn tăn liên tục trên bề mặt nước biển & dải bọt trắng ven bờ
    tex.waterBump.offset.x = (tex.waterBump.offset.x + dt * 0.042) % 1;
    tex.waterBump.offset.y = (tex.waterBump.offset.y + dt * 0.026) % 1;
    tex.shoreFoamAlpha.offset.x = (tex.shoreFoamAlpha.offset.x + dt * 0.015) % 1;

    const foamMat = this.shoreFoamMesh.material as THREE.MeshStandardMaterial;
    foamMat.opacity = 0.58 + Math.sin(elapsed * 1.8) * 0.2;
    this.shoreFoamMesh.position.y = Math.sin(elapsed * 1.6) * 0.04;

    // Sóng nhẹ trên mặt biển 1200x1200
    const waterPos = this.waterMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < waterPos.count; i++) {
      const vx = waterPos.getX(i);
      const vz = waterPos.getZ(i);
      const wave =
        Math.sin(vx * 0.05 + elapsed * 1.35) * 0.2 +
        Math.cos(vz * 0.045 + elapsed * 1.1) * 0.16;
      waterPos.setY(i, this.waterBaseY[i] + wave);
    }
    waterPos.needsUpdate = true;

    this.cloudLayerLow.rotation.y += dt * 0.0036;
    this.cloudLayerHigh.rotation.y += dt * 0.0021;

    // Cập nhật thảm cỏ, dương xỉ tiền sử & hiệu ứng gió thổi mượt trên GPU
    const fx = focusPos.x;
    const fz = focusPos.z;
    this.foliage.update(elapsed, focusPos);

    // Distance Culling (140 đơn vị Cao / 90 đơn vị Thấp) + hồi sinh & hiệu ứng cho node trong tầm nhìn
    const cullSq = this.cullRadius * this.cullRadius;

    for (let i = 0; i < this.resources.length; i++) {
      const node = this.resources[i];

      if (node.forageCooldown > 0) {
        node.forageCooldown = Math.max(0, node.forageCooldown - dt);
      }

      if (node.depleted) {
        node.respawnTimer -= dt;
        if (node.respawnTimer <= 0) {
          node.depleted = false;
          node.hp = node.maxHp;
          node.respawnAnim = 0.05;
          node.group.scale.setScalar(node.baseScale * 0.05);
        }
        continue;
      }

      const dx = node.x - fx;
      const dz = node.z - fz;
      const inRange = dx * dx + dz * dz <= cullSq;
      if (node.group.visible !== inRange) {
        node.group.visible = inRange;
      }
      if (!inRange) continue;

      if (node.respawnAnim < 1) {
        node.respawnAnim = Math.min(1, node.respawnAnim + dt * 2.2);
        node.group.scale.setScalar(node.baseScale * node.respawnAnim);
      }

      if (node.kind === 'fish') {
        node.group.rotation.y += dt * 1.4;
        node.group.position.y = this.waterLevel - 0.16 + Math.sin(elapsed * 2.5 + node.x) * 0.08;
      }

      if (node.shakeTimer > 0) {
        node.shakeTimer = Math.max(0, node.shakeTimer - dt);
        const amp = (node.shakeTimer / 0.28) * 0.16;
        node.group.rotation.z = Math.sin(node.shakeTimer * 62) * amp;
        node.group.rotation.x = Math.cos(node.shakeTimer * 48) * amp * 0.6;
      } else if (node.group.rotation.z !== 0 || node.group.rotation.x !== 0) {
        node.group.rotation.z = 0;
        node.group.rotation.x = 0;
      }
    }

    // Hạt gỗ / đá / tuyết / kim loại
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }

      p.velocity.y -= 13.5 * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 5;
      p.mesh.scale.setScalar(Math.max(0.01, 1 - p.life / p.maxLife));
    }
  }

  public dispose(): void {
    this.foliage.dispose();
    this.sharedLeafFrondGeom.dispose();
    this.sharedBerryGeom.dispose();
    this.particleGeometry.dispose();
    Object.values(this.sharedMats).forEach((m) => m.dispose());
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (
          obj.geometry !== this.sharedLeafFrondGeom &&
          obj.geometry !== this.sharedBerryGeom &&
          obj.geometry !== this.particleGeometry
        ) {
          obj.geometry.dispose();
        }
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else if (!Object.values(this.sharedMats).includes(obj.material as THREE.MeshStandardMaterial)) {
          obj.material.dispose();
        }
      }
    });
  }
}

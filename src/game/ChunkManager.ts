import * as THREE from 'three';
import { BiomeId, GraphicsQuality, ResourceNodeKind, TreeTier } from '../types/game';
import {
  getBiomeAt,
  getSafeSpawnCoords,
  getTerrainColorRGB,
  getTerrainHeight,
  getTerrainSlopeAngles,
  WATER_LEVEL,
} from './BiomeSystem';
import { createSharedFecesMesh } from './ModelBuilder';
import { getProceduralTextures, MaterialCache } from './TextureGenerator';
import { getWorldSeed } from './WorldGenerator';
import type { WorldResourceNode } from './World';

export const CHUNK_SIZE = 128;

export interface InstancedTreePartRef {
  mesh: THREE.InstancedMesh;
  index: number;
  baseMatrix: THREE.Matrix4;
}

export function classifyTreeTier(scale: number): {
  treeTier: TreeTier;
  trunkRadius: number;
  maxHp: number;
  tierLabel: string;
} {
  if (scale < 1.15) {
    return { treeTier: 'small', trunkRadius: 0.6, maxHp: 40, tierLabel: 'Cây nhỏ' };
  }
  if (scale <= 1.75) {
    return { treeTier: 'medium', trunkRadius: 1.1, maxHp: 90, tierLabel: 'Cây vừa' };
  }
  return { treeTier: 'large', trunkRadius: 1.8, maxHp: 160, tierLabel: 'Cây lớn' };
}

export interface ChunkTrunkCollider {
  x: number;
  z: number;
  radius: number;
}

export interface ChunkFecesPile {
  id: string;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Mesh;
  collected: boolean;
  respawnTimer: number;
  phase: number;
}

export interface WorldChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  resources: WorldResourceNode[];
  fecesPiles: ChunkFecesPile[];
  bgForestMeshes: THREE.InstancedMesh[];
  seaRockMesh: THREE.InstancedMesh | null;
  trunks: ChunkTrunkCollider[];
  populated: boolean;
  maxHeight: number;
  minHeight: number;
}

export interface ChunkBuilderCallbacks {
  terrainMaterial: THREE.MeshStandardMaterial;
  sharedMats: Record<string, THREE.MeshStandardMaterial>;
  sharedGeoms: Set<THREE.BufferGeometry>;
  createResourceNode: (
    id: string,
    kind: ResourceNodeKind,
    x: number,
    y: number,
    z: number,
    biome: BiomeId,
    rand: () => number
  ) => WorldResourceNode;
  onChunkLoaded: (chunk: WorldChunk) => void;
  onChunkUnloaded: (chunk: WorldChunk) => void;
}

const STARTER_PLACEMENTS: Array<{ id: string; kind: ResourceNodeKind; x: number; z: number }> = [
  { id: 'starter-0', kind: 'tree', x: -7.5, z: 240 },
  { id: 'starter-1', kind: 'tree', x: 8.5, z: 238 },
  { id: 'starter-2', kind: 'rock', x: 5.5, z: 245 },
  { id: 'starter-3', kind: 'bush', x: -4.2, z: 244 },
  { id: 'starter-4', kind: 'bush', x: 2.5, z: 241 },
  { id: 'starter-5', kind: 'metal_rock', x: -13.5, z: 233 },
  { id: 'starter-6', kind: 'bush', x: -9.5, z: 247 },
  { id: 'starter-7', kind: 'bush', x: 9.8, z: 244 },
  { id: 'starter-8', kind: 'bush', x: -1.2, z: 236 },
];

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function worldToChunkCoord(v: number): number {
  return Math.floor(v / CHUNK_SIZE);
}

function createChunkPrng(worldSeed: number, cx: number, cz: number, salt = 0): () => number {
  let state =
    (Math.imul(worldSeed | 0, 1597334677) ^
      Math.imul(cx | 0, 374761393) ^
      Math.imul(cz | 0, 668265263) ^
      Math.imul(salt | 0, 1442695041)) >>>
    0;
  if (state === 0) state = 0x9e3779b9;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const CHUNK_FRAME_BUDGET_MS = 4.0;
const MAX_TERRAIN_GEOM_POOL = 18;

/**
 * Hệ thống Tải & Giải phóng Chunk Động theo Ngân sách Thời gian (Time-Sliced Queue 128x128):
 * - PC: tải lưới 7x7 chunk quanh người chơi (radius = 3).
 * - Mobile: tải lưới 5x5 chunk quanh người chơi (radius = 2).
 * - Tách mỗi chunk thành 2 frame độc lập (Frame N: dựng lưới địa hình; Frame N+1: rải tài nguyên & InstancedMesh),
 *   và chỉ giải phóng tối đa 1 chunk cũ mỗi frame -> triệt tiêu hoàn toàn hiện tượng khựng 1–2 giây.
 * - Tái sử dụng bộ đệm đỉnh (Buffer Pooling) với Float32Array dùng chung & hồ BufferGeometry tránh rác GC.
 */
export class ChunkManager {
  public readonly group = new THREE.Group();

  private readonly chunks = new Map<string, WorldChunk>();
  private readonly callbacks: ChunkBuilderCallbacks;
  private readonly isMobile: boolean;
  private readonly loadRadius: number;
  private readonly unloadRadius: number;
  private readonly terrainSegments: number;
  private quality: GraphicsQuality;

  private lastCenterCx = Number.NaN;
  private lastCenterCz = Number.NaN;
  // Hàng đợi 3 pha: Giải phóng (tối đa 1/frame), Rải vật thể bước 2 (tối đa 1/frame), Dựng địa hình bước 1 (tối đa 1/frame)
  private terrainQueue: Array<{ cx: number; cz: number; distSq: number }> = [];
  private populateQueue: string[] = [];
  private readonly populateQueuedSet = new Set<string>();
  private unloadQueue: string[] = [];
  private readonly unloadQueuedSet = new Set<string>();

  // Buffer Pooling dùng chung cho tính toán địa hình + hồ tái sử dụng BufferGeometry
  private readonly terrainVertexCount: number;
  private readonly scratchHeightGrid: Float32Array;
  private readonly scratchPositions: Float32Array;
  private readonly scratchUvs: Float32Array;
  private readonly scratchColors: Float32Array;
  private readonly scratchNormals: Float32Array;
  private readonly sharedTerrainIndex: THREE.BufferAttribute;
  private readonly terrainGeomPool: THREE.BufferGeometry[] = [];

  // Shared prototype geometries cho rừng nền InstancedMesh & đá biển (tạo 1 lần duy nhất, hủy ở dispose())
  private readonly bgJungleTrunkGeom: THREE.CylinderGeometry;
  private readonly bgJungleCanopyGeom: THREE.DodecahedronGeometry;
  private readonly bgSnowTrunkGeom: THREE.CylinderGeometry;
  private readonly bgSnowConeGeom: THREE.ConeGeometry;
  private readonly bgSnowCapGeom: THREE.ConeGeometry;
  private readonly bgSwampTrunkGeom: THREE.CylinderGeometry;
  private readonly bgSwampCanopyGeom: THREE.DodecahedronGeometry;
  private readonly seaRockGeom: THREE.DodecahedronGeometry;
  private readonly contactShadowGeom: THREE.PlaneGeometry;
  private readonly contactShadowMat: THREE.MeshBasicMaterial;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();

  constructor(quality: GraphicsQuality, isMobile: boolean, callbacks: ChunkBuilderCallbacks) {
    this.quality = quality;
    this.isMobile = isMobile;
    this.callbacks = callbacks;

    // PC: 7x7 (radius = 3), Mobile: 5x5 (radius = 2)
    this.loadRadius = isMobile ? 2 : 3;
    this.unloadRadius = this.loadRadius + 1;
    // 16 chia hết 128 (8m/ô trên Mobile), 24 trên PC (~5.33m/ô mượt sắc nét)
    this.terrainSegments = isMobile ? 16 : 24;

    // Cấp phát sẵn bộ đệm dùng chung cho mọi chunk địa hình (tránh cấp phát rác GC liên tục)
    const cols = this.terrainSegments + 1;
    this.terrainVertexCount = cols * cols;
    this.scratchHeightGrid = new Float32Array((cols + 1) * (cols + 1));
    this.scratchPositions = new Float32Array(this.terrainVertexCount * 3);
    this.scratchUvs = new Float32Array(this.terrainVertexCount * 2);
    this.scratchColors = new Float32Array(this.terrainVertexCount * 3);
    this.scratchNormals = new Float32Array(this.terrainVertexCount * 3);

    const indices = new Uint16Array(this.terrainSegments * this.terrainSegments * 6);
    let idxPtr = 0;
    for (let iz = 0; iz < this.terrainSegments; iz++) {
      for (let ix = 0; ix < this.terrainSegments; ix++) {
        const a = iz * cols + ix;
        const b = a + 1;
        const c = (iz + 1) * cols + ix;
        const d = c + 1;
        // Winding hướng lên +Y khớp hoàn toàn với PlaneGeometry sau rotateX(-PI/2)
        indices[idxPtr++] = a;
        indices[idxPtr++] = c;
        indices[idxPtr++] = b;
        indices[idxPtr++] = b;
        indices[idxPtr++] = c;
        indices[idxPtr++] = d;
      }
    }
    this.sharedTerrainIndex = new THREE.BufferAttribute(indices, 1);

    this.bgJungleTrunkGeom = new THREE.CylinderGeometry(0.3, 0.72, 5.8, 7);
    this.bgJungleTrunkGeom.translate(0, 2.9, 0);

    // Tán cây phân tầng sáng ở ngọn -> đậm ở gốc nhờ Vertex Color Gradient
    this.bgJungleCanopyGeom = new THREE.DodecahedronGeometry(2.6, 0);
    this.bgJungleCanopyGeom.scale(1.28, 0.72, 1.24);
    this.applyCanopyVerticalGradient(this.bgJungleCanopyGeom);

    this.bgSnowTrunkGeom = new THREE.CylinderGeometry(0.24, 0.54, 3.2, 6);
    this.bgSnowTrunkGeom.translate(0, 1.6, 0);

    this.bgSnowConeGeom = new THREE.ConeGeometry(2.25, 2.5, 7);
    this.bgSnowCapGeom = new THREE.ConeGeometry(1.75, 1.35, 7);

    this.bgSwampTrunkGeom = new THREE.CylinderGeometry(0.28, 0.62, 4.4, 6);
    this.bgSwampTrunkGeom.translate(0, 2.2, 0);

    this.bgSwampCanopyGeom = new THREE.DodecahedronGeometry(2.3, 0);
    this.bgSwampCanopyGeom.scale(1.42, 0.62, 1.3);
    this.applyCanopyVerticalGradient(this.bgSwampCanopyGeom);

    this.seaRockGeom = new THREE.DodecahedronGeometry(1.0, 0);

    // Đĩa bóng tiếp xúc (Contact Shadow) dùng chung qua MaterialCache cho mọi gốc cây rừng nền
    this.contactShadowGeom = new THREE.PlaneGeometry(1, 1);
    this.contactShadowGeom.rotateX(-Math.PI / 2);
    this.contactShadowMat = MaterialCache.getOrCreate(
      'chunk-contact-shadow',
      () =>
        new THREE.MeshBasicMaterial({
          map: getProceduralTextures().blobShadow,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
    );
  }

  private applyCanopyVerticalGradient(geom: THREE.BufferGeometry): void {
    const pos = geom.attributes.position as THREE.BufferAttribute;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const span = Math.max(0.01, maxY - minY);
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const h = (pos.getY(i) - minY) / span;
      // Gốc tán lá tối 0.62 -> ngọn đón nắng sáng 1.18
      const shade = 0.62 + h * 0.56;
      colors[i * 3] = Math.min(1, shade * 0.96);
      colors[i * 3 + 1] = Math.min(1, shade * 1.03);
      colors[i * 3 + 2] = Math.min(1, shade * 0.92);
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  public getLoadRadius(): number {
    return this.loadRadius;
  }

  public getLoadedChunkCount(): number {
    return this.chunks.size;
  }

  /**
   * Duyệt nhanh các node tài nguyên chỉ trong chunk hiện tại và các chunk kề sát (không quét toàn bản đồ, 0 cấp phát mảng).
   */
  public forEachNearbyChunkResources(
    x: number,
    z: number,
    radius: number,
    visitor: (node: WorldResourceNode) => void
  ): void {
    const minCx = worldToChunkCoord(x - radius);
    const maxCx = worldToChunkCoord(x + radius);
    const minCz = worldToChunkCoord(z - radius);
    const maxCz = worldToChunkCoord(z + radius);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const chunk = this.chunks.get(chunkKey(cx, cz));
        if (!chunk || !chunk.populated) continue;
        const list = chunk.resources;
        for (let i = 0; i < list.length; i++) {
          visitor(list[i]);
        }
      }
    }
  }

  /**
   * Tải ngay lập tức toàn bộ lưới chunk quanh (focusX, focusZ) — dùng khi khởi tạo, tải Save hoặc đổi Seed.
   */
  public forceLoadAround(focusX: number, focusZ: number): void {
    const centerCx = worldToChunkCoord(focusX);
    const centerCz = worldToChunkCoord(focusZ);
    this.lastCenterCx = centerCx;
    this.lastCenterCz = centerCz;
    this.terrainQueue = [];
    this.populateQueue = [];
    this.populateQueuedSet.clear();
    this.unloadQueue = [];
    this.unloadQueuedSet.clear();

    // Giải phóng các chunk nằm ngoài tầm tải
    for (const [key, chunk] of Array.from(this.chunks.entries())) {
      const dx = Math.abs(chunk.cx - centerCx);
      const dz = Math.abs(chunk.cz - centerCz);
      if (dx > this.unloadRadius || dz > this.unloadRadius) {
        this.unloadChunk(key, chunk);
      }
    }

    // Hoàn tất bước 2 cho các chunk đã dựng địa hình nhưng chưa rải vật thể
    for (const chunk of this.chunks.values()) {
      if (!chunk.populated) {
        this.populateChunkStage2(chunk);
      }
    }

    // Tạo toàn bộ chunk cần thiết theo thứ tự gần -> xa
    const toBuild: Array<{ cx: number; cz: number; distSq: number }> = [];
    for (let dx = -this.loadRadius; dx <= this.loadRadius; dx++) {
      for (let dz = -this.loadRadius; dz <= this.loadRadius; dz++) {
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        if (!this.chunks.has(chunkKey(cx, cz))) {
          toBuild.push({ cx, cz, distSq: dx * dx + dz * dz });
        }
      }
    }
    toBuild.sort((a, b) => a.distSq - b.distSq);

    for (const item of toBuild) {
      const chunk = this.buildChunkStage1Terrain(item.cx, item.cz);
      if (chunk) {
        this.populateChunkStage2(chunk);
      }
    }
  }

  /**
   * Cập nhật streaming động theo ngân sách thời gian (Time-Sliced Queue):
   * - Tuyệt đối không tạo hoặc xóa nhiều chunk trong cùng 1 frame (ngân sách <= 4ms, tối đa 1 tác vụ nhỏ/frame):
   *   1) Nếu có chunk cũ quá xa -> chỉ dispose() tối đa 1 chunk/frame.
   *   2) Nếu có chunk đã dựng địa hình (Frame N) -> rải InstancedMesh & tài nguyên ở Frame N+1 (tối đa 1 chunk/frame).
   *   3) Nếu có chunk mới trong hàng đợi -> chỉ dựng lưới địa hình của 1 chunk/frame.
   */
  public update(focusX: number, focusZ: number): void {
    const startMs = performance.now();
    const centerCx = worldToChunkCoord(focusX);
    const centerCz = worldToChunkCoord(focusZ);

    if (centerCx !== this.lastCenterCx || centerCz !== this.lastCenterCz) {
      this.lastCenterCx = centerCx;
      this.lastCenterCz = centerCz;

      // 1. Đưa các chunk vượt quá bán kính unload vào hàng đợi giải phóng từng bước (KHÔNG xóa ồ ạt trong 1 frame!)
      for (const [key, chunk] of this.chunks.entries()) {
        const dx = Math.abs(chunk.cx - centerCx);
        const dz = Math.abs(chunk.cz - centerCz);
        if (dx > this.unloadRadius || dz > this.unloadRadius) {
          if (!this.unloadQueuedSet.has(key)) {
            this.unloadQueuedSet.add(key);
            this.unloadQueue.push(key);
          }
        }
      }

      // 2. Xếp hàng các chunk còn thiếu trong bán kính loadRadius (ưu tiên gần người chơi trước)
      const queue: Array<{ cx: number; cz: number; distSq: number }> = [];
      for (let dx = -this.loadRadius; dx <= this.loadRadius; dx++) {
        for (let dz = -this.loadRadius; dz <= this.loadRadius; dz++) {
          const cx = centerCx + dx;
          const cz = centerCz + dz;
          if (!this.chunks.has(chunkKey(cx, cz))) {
            queue.push({ cx, cz, distSq: dx * dx + dz * dz });
          }
        }
      }
      queue.sort((a, b) => a.distSq - b.distSq);
      this.terrainQueue = queue;
    }

    // Ngân sách thời gian <= 4ms & tối đa 1 tác vụ nhỏ mỗi frame
    if (performance.now() - startMs >= CHUNK_FRAME_BUDGET_MS) return;

    // Pha A: Giải phóng tối đa 1 chunk cũ quá tầm mỗi frame
    while (this.unloadQueue.length > 0) {
      const key = this.unloadQueue.shift()!;
      this.unloadQueuedSet.delete(key);
      const chunk = this.chunks.get(key);
      if (!chunk) continue;
      // Nếu người chơi quay đầu lại trước khi kịp xóa -> giữ nguyên chunk này
      if (
        Math.abs(chunk.cx - centerCx) <= this.unloadRadius &&
        Math.abs(chunk.cz - centerCz) <= this.unloadRadius
      ) {
        continue;
      }
      this.unloadChunk(key, chunk);
      return;
    }

    // Pha B (Frame N+1): Rải tài nguyên, bụi quả & rừng InstancedMesh cho tối đa 1 chunk đã có lưới địa hình
    while (this.populateQueue.length > 0) {
      const key = this.populateQueue.shift()!;
      this.populateQueuedSet.delete(key);
      const chunk = this.chunks.get(key);
      if (!chunk || chunk.populated) continue;
      if (
        Math.abs(chunk.cx - centerCx) > this.unloadRadius ||
        Math.abs(chunk.cz - centerCz) > this.unloadRadius
      ) {
        continue;
      }
      this.populateChunkStage2(chunk);
      return;
    }

    // Pha C (Frame N): Tạo lưới địa hình cho tối đa 1 chunk mới (nhờ Buffer Pooling nên rất nhanh < 2ms)
    while (this.terrainQueue.length > 0) {
      const next = this.terrainQueue.shift()!;
      const key = chunkKey(next.cx, next.cz);
      if (this.chunks.has(key)) continue;
      if (
        Math.abs(next.cx - centerCx) > this.loadRadius ||
        Math.abs(next.cz - centerCz) > this.loadRadius
      ) {
        continue;
      }
      const chunk = this.buildChunkStage1Terrain(next.cx, next.cz);
      if (chunk && !this.populateQueuedSet.has(key)) {
        this.populateQueuedSet.add(key);
        this.populateQueue.push(key);
      }
      return;
    }
  }

  /**
   * Xóa sạch toàn bộ chunk hiện tại (khi đổi World Seed / New Game / Load Save / Join Co-op).
   */
  public clearAllChunks(): void {
    for (const [key, chunk] of Array.from(this.chunks.entries())) {
      this.unloadChunk(key, chunk);
    }
    this.terrainQueue = [];
    this.populateQueue = [];
    this.populateQueuedSet.clear();
    this.unloadQueue = [];
    this.unloadQueuedSet.clear();
    this.lastCenterCx = Number.NaN;
    this.lastCenterCz = Number.NaN;
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const enableShadows = quality !== 'low';

    for (const chunk of this.chunks.values()) {
      chunk.terrainMesh.receiveShadow = enableShadows;
      for (const bg of chunk.bgForestMeshes) {
        if (bg.material === this.contactShadowMat) continue;
        bg.castShadow = enableShadows;
        bg.receiveShadow = enableShadows;
      }
      if (chunk.seaRockMesh) {
        chunk.seaRockMesh.receiveShadow = enableShadows;
      }
      for (const node of chunk.resources) {
        node.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh && !obj.userData.isContactShadow) {
            // Chỉ Cây lớn đổ bóng thực thời — tắt castShadow trên đá nhỏ, bụi quả, đàn cá (giữ Contact Shadow)
            obj.castShadow = enableShadows && node.kind === 'tree';
            obj.receiveShadow = enableShadows;
          }
        });
      }
    }
  }

  /** Bước 1 (Frame N): Chỉ tạo lưới địa hình 128x128 từ Buffer Pool */
  private buildChunkStage1Terrain(cx: number, cz: number): WorldChunk | null {
    const key = chunkKey(cx, cz);
    if (this.chunks.has(key)) return null;

    const group = new THREE.Group();
    const enableShadows = this.quality !== 'low';

    const { mesh: terrainMesh, maxHeight, minHeight } = this.buildChunkTerrain(
      cx,
      cz,
      enableShadows
    );
    group.add(terrainMesh);
    this.group.add(group);

    const chunk: WorldChunk = {
      key,
      cx,
      cz,
      group,
      terrainMesh,
      resources: [],
      fecesPiles: [],
      bgForestMeshes: [],
      seaRockMesh: null,
      trunks: [],
      populated: false,
      maxHeight,
      minHeight,
    };

    this.chunks.set(key, chunk);
    return chunk;
  }

  /** Bước 2 (Frame N+1): Rải tài nguyên (cây, đá, kim loại, bụi quả, cá) & rừng InstancedMesh cho chunk */
  private populateChunkStage2(chunk: WorldChunk): void {
    if (chunk.populated) return;
    chunk.populated = true;

    const worldSeed = getWorldSeed();
    const minX = chunk.cx * CHUNK_SIZE;
    const minZ = chunk.cz * CHUNK_SIZE;
    const maxX = minX + CHUNK_SIZE;
    const maxZ = minZ + CHUNK_SIZE;
    const enableShadows = this.quality !== 'low';

    // 1. Sinh tài nguyên có thể thu thập (cây, đá, kim loại, bụi quả, đàn cá)
    if (chunk.maxHeight > -10.0) {
      this.populateChunkResources(
        chunk.cx,
        chunk.cz,
        minX,
        minZ,
        maxX,
        maxZ,
        worldSeed,
        chunk.resources,
        chunk.group,
        enableShadows
      );
    }

    // 2. Sinh rừng nền InstancedMesh dày đặc (có thể tương tác & chặt bằng Rìu!) nếu chunk có đất liền cao hơn mặt biển
    if (chunk.maxHeight > 1.1) {
      this.populateChunkBackgroundForest(
        chunk.key,
        chunk.cx,
        chunk.cz,
        minX,
        minZ,
        worldSeed,
        chunk.resources,
        chunk.trunks,
        chunk.bgForestMeshes,
        chunk.group,
        enableShadows
      );
    }

    // 3. Sinh các mỏm đá đại dương rải rác ở vùng biển sâu/ven đảo
    if (chunk.minHeight < -4.5) {
      chunk.seaRockMesh = this.populateChunkSeaRocks(
        chunk.cx,
        chunk.cz,
        minX,
        minZ,
        worldSeed,
        chunk.group,
        enableShadows
      );
    }

    // 4. Rải 2–4 bãi phân tự nhiên mật độ vừa phải (cách nhau >= 30m) trên Bãi biển, Rừng rậm & Đầm lầy
    if (chunk.maxHeight >= WATER_LEVEL - 0.2) {
      this.populateChunkNaturalFeces(
        chunk.cx,
        chunk.cz,
        minX,
        minZ,
        worldSeed,
        chunk.fecesPiles,
        chunk.group
      );
    }

    this.callbacks.onChunkLoaded(chunk);
  }

  /** Lấy BufferGeometry tái sử dụng từ Pool (hoặc tạo mới 1 lần với chung IndexBuffer) */
  private acquireTerrainGeometry(): THREE.BufferGeometry {
    const recycled = this.terrainGeomPool.pop();
    if (recycled) return recycled;

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.terrainVertexCount * 3), 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.terrainVertexCount * 2), 2));
    geom.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.terrainVertexCount * 3), 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.terrainVertexCount * 3), 3));
    geom.setIndex(this.sharedTerrainIndex);
    return geom;
  }

  private buildChunkTerrain(
    cx: number,
    cz: number,
    enableShadows: boolean
  ): { mesh: THREE.Mesh; maxHeight: number; minHeight: number } {
    const segs = this.terrainSegments;
    const cols = segs + 1;
    const gridStride = cols + 1;
    const step = CHUNK_SIZE / segs;
    const minX = cx * CHUNK_SIZE;
    const minZ = cz * CHUNK_SIZE;
    const centerX = minX + CHUNK_SIZE * 0.5;
    const centerZ = minZ + CHUNK_SIZE * 0.5;

    const heights = this.scratchHeightGrid;
    const positions = this.scratchPositions;
    const uvs = this.scratchUvs;
    const colors = this.scratchColors;
    const normals = this.scratchNormals;

    let maxHeight = -Infinity;
    let minHeight = Infinity;

    // Bước 1: Tính lưới độ cao 1 lần duy nhất (kèm 1 hàng/cột biên để tính dốc & pháp tuyến mà không gọi lại noise 3x!)
    for (let iz = 0; iz <= cols; iz++) {
      const wz =
        iz === segs
          ? (cz + 1) * CHUNK_SIZE
          : iz === cols
          ? (cz + 1) * CHUNK_SIZE + step
          : minZ + iz * step;
      const rowOffset = iz * gridStride;
      for (let ix = 0; ix <= cols; ix++) {
        const wx =
          ix === segs
            ? (cx + 1) * CHUNK_SIZE
            : ix === cols
            ? (cx + 1) * CHUNK_SIZE + step
            : minX + ix * step;
        const wy = getTerrainHeight(wx, wz);
        heights[rowOffset + ix] = wy;
        if (ix <= segs && iz <= segs) {
          if (wy > maxHeight) maxHeight = wy;
          if (wy < minHeight) minHeight = wy;
        }
      }
    }

    // Bước 2: Điền trực tiếp vào các mảng Float32Array dùng chung (positions, uvs, colors, normals)
    const invStep = 1 / step;
    for (let iz = 0; iz <= segs; iz++) {
      const wz = iz === segs ? (cz + 1) * CHUNK_SIZE : minZ + iz * step;
      const lz = wz - centerZ;
      const hRow = iz * gridStride;
      const hRowNext = (iz + 1) * gridStride;

      for (let ix = 0; ix <= segs; ix++) {
        const wx = ix === segs ? (cx + 1) * CHUNK_SIZE : minX + ix * step;
        const lx = wx - centerX;
        const i = iz * cols + ix;
        const i3 = i * 3;
        const i2 = i * 2;

        const wy = heights[hRow + ix];
        const hx = heights[hRow + ix + 1];
        const hz = heights[hRowNext + ix];

        positions[i3] = lx;
        positions[i3 + 1] = wy;
        positions[i3 + 2] = lz;

        // UV theo tọa độ thế giới (12m/lần lặp) giúp texture đất nối liền mạch 100% qua mọi ranh giới chunk
        uvs[i2] = wx / 12;
        uvs[i2 + 1] = -wz / 12;

        // Tính độ dốc & pháp tuyến trực tiếp từ lưới độ cao đã cache -> giảm 66% chi phí CPU!
        const dxH = (hx - wy) * invStep;
        const dzH = (hz - wy) * invStep;
        const slope = Math.hypot(dxH, dzH);

        const invLen = 1 / Math.hypot(-dxH, 1, -dzH);
        normals[i3] = -dxH * invLen;
        normals[i3 + 1] = invLen;
        normals[i3 + 2] = -dzH * invLen;

        const [r, g, b] = getTerrainColorRGB(wx, wz, wy, slope);
        colors[i3] = r;
        colors[i3 + 1] = g;
        colors[i3 + 2] = b;
      }
    }

    // Bước 3: Nạp dữ liệu từ scratch buffers vào BufferGeometry tái sử dụng từ Pool
    const geom = this.acquireTerrainGeometry();
    const posAttr = geom.attributes.position as THREE.BufferAttribute;
    const uvAttr = geom.attributes.uv as THREE.BufferAttribute;
    const colAttr = geom.attributes.color as THREE.BufferAttribute;
    const normAttr = geom.attributes.normal as THREE.BufferAttribute;

    (posAttr.array as Float32Array).set(positions);
    (uvAttr.array as Float32Array).set(uvs);
    (colAttr.array as Float32Array).set(colors);
    (normAttr.array as Float32Array).set(normals);

    posAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    geom.computeBoundingBox();
    geom.computeBoundingSphere();

    const mesh = new THREE.Mesh(geom, this.callbacks.terrainMaterial);
    mesh.position.set(centerX, 0, centerZ);
    mesh.receiveShadow = enableShadows;
    return { mesh, maxHeight, minHeight };
  }

  private populateChunkResources(
    cx: number,
    cz: number,
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number,
    worldSeed: number,
    outResources: WorldResourceNode[],
    chunkGroup: THREE.Group,
    enableShadows: boolean
  ): void {
    const rand = createChunkPrng(worldSeed, cx, cz, 101);
    const spawnPoint = getSafeSpawnCoords();

    const applyShadow = (node: WorldResourceNode) => {
      node.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !obj.userData.isContactShadow) {
          // Chỉ Cây lớn đổ bóng thực thời — tắt castShadow trên đá, quặng, bụi quả, cá (giữ Contact Shadow)
          obj.castShadow = enableShadows && node.kind === 'tree';
          obj.receiveShadow = enableShadows;
        }
      });
    };

    const isTooCloseLocal = (x: number, z: number, minGap: number): boolean => {
      const gapSq = minGap * minGap;
      for (let i = 0; i < outResources.length; i++) {
        const r = outResources[i];
        const dx = r.x - x;
        const dz = r.z - z;
        if (dx * dx + dz * dz < gapSq) return true;
      }
      return false;
    };

    // Đảm bảo cụm tài nguyên khởi đầu quanh điểm xuất phát Bãi biển Nam (0, 250) luôn có mặt
    for (const st of STARTER_PLACEMENTS) {
      if (st.x >= minX && st.x < maxX && st.z >= minZ && st.z < maxZ) {
        const y = getTerrainHeight(st.x, st.z);
        if (y > 0.45) {
          const node = this.callbacks.createResourceNode(
            st.id,
            st.kind,
            st.x,
            y,
            st.z,
            getBiomeAt(st.x, st.z),
            rand
          );
          applyShadow(node);
          chunkGroup.add(node.group);
          outResources.push(node);
        }
      }
    }

    let localSeq = 0;
    const specs: Array<{ kind: ResourceNodeKind; maxCount: number; attempts: number; minGap: number }> = [
      { kind: 'tree', maxCount: 10, attempts: 24, minGap: 8.5 },
      { kind: 'rock', maxCount: 5, attempts: 14, minGap: 7.0 },
      { kind: 'metal_rock', maxCount: 4, attempts: 18, minGap: 8.8 },
      // Tăng gấp 3.5x mật độ bụi quả (18 bụi/chunk ở Bãi biển, Rừng rậm, Đầm lầy + rải thêm ở Sa mạc & Vùng Tuyết)
      { kind: 'bush', maxCount: 18, attempts: 56, minGap: 4.5 },
      { kind: 'fish', maxCount: 2, attempts: 10, minGap: 18.0 },
    ];

    let harshBiomeBushCount = 0;
    const MAX_CONSECUTIVE_MISSES = 12;
    for (const spec of specs) {
      let placed = 0;
      let misses = 0;
      for (let a = 0; a < spec.attempts && placed < spec.maxCount; a++) {
        const x = minX + 3 + rand() * (CHUNK_SIZE - 6);
        const z = minZ + 3 + rand() * (CHUNK_SIZE - 6);
        const y = getTerrainHeight(x, z);
        const biome = getBiomeAt(x, z);

        if (spec.kind === 'fish') {
          if (y > -0.35 || y < -9.8) {
            if (++misses >= MAX_CONSECUTIVE_MISSES) break;
            continue;
          }
        } else {
          if (biome === 'ocean' || y < 0.35) {
            if (++misses >= MAX_CONSECUTIVE_MISSES) break;
            continue;
          }
          if (spec.kind === 'metal_rock') {
            const goodMetalSpot =
              (biome === 'desert' && y > 6.2) ||
              (biome === 'snow' && y > 13.0) ||
              y > 14.2;
            if (!goodMetalSpot) {
              if (++misses >= MAX_CONSECUTIVE_MISSES) break;
              continue;
            }
          } else if (spec.kind === 'bush') {
            if (biome === 'desert' || biome === 'snow') {
              // Rải thêm bụi quả chịu hạn ở Sa mạc & bụi quả dại ở Vùng Tuyết (tối đa 10 bụi/chunk, đến độ cao 28m)
              if (y > 28 || harshBiomeBushCount >= 10) {
                if (++misses >= MAX_CONSECUTIVE_MISSES) break;
                continue;
              }
            }
          }
        }

        if (Math.hypot(x - spawnPoint.x, z - spawnPoint.z) < 7.5) {
          if (++misses >= MAX_CONSECUTIVE_MISSES) break;
          continue;
        }
        if (isTooCloseLocal(x, z, spec.minGap)) {
          if (++misses >= MAX_CONSECUTIVE_MISSES) break;
          continue;
        }

        misses = 0;

        localSeq += 1;
        const id = `c_${cx}_${cz}_${spec.kind}_${localSeq}`;
        const node = this.callbacks.createResourceNode(id, spec.kind, x, y, z, biome, rand);
        applyShadow(node);
        chunkGroup.add(node.group);
        outResources.push(node);
        placed += 1;
        if (spec.kind === 'bush' && (biome === 'desert' || biome === 'snow')) {
          harshBiomeBushCount += 1;
        }
      }
    }
  }

  private populateChunkBackgroundForest(
    cKey: string,
    cx: number,
    cz: number,
    minX: number,
    minZ: number,
    worldSeed: number,
    resources: WorldResourceNode[],
    outTrunks: ChunkTrunkCollider[],
    outMeshes: THREE.InstancedMesh[],
    chunkGroup: THREE.Group,
    enableShadows: boolean
  ): void {
    const rand = createChunkPrng(worldSeed, cx, cz, 202);
    const spawnPoint = getSafeSpawnCoords();
    const targetTrees =
      this.quality === 'low' ? 20 : this.quality === 'medium' ? 30 : this.isMobile ? 32 : 44;
    const maxAttempts = targetTrees * 3;

    type TreePlacement = {
      x: number;
      y: number;
      z: number;
      scale: number;
      yaw: number;
      tint: number;
      biome: BiomeId;
      node: WorldResourceNode;
    };
    const jungleTrees: TreePlacement[] = [];
    const snowTrees: TreePlacement[] = [];
    const swampTrees: TreePlacement[] = [];
    const placedPositions: Array<{ x: number; z: number }> = [];

    const hasNearby = (x: number, z: number, minGap: number): boolean => {
      const gSq = minGap * minGap;
      for (let i = 0; i < resources.length; i++) {
        const dx = resources[i].x - x;
        const dz = resources[i].z - z;
        if (dx * dx + dz * dz < gSq) return true;
      }
      for (let i = 0; i < placedPositions.length; i++) {
        const dx = placedPositions[i].x - x;
        const dz = placedPositions[i].z - z;
        if (dx * dx + dz * dz < gSq) return true;
      }
      return false;
    };

    let forestMisses = 0;
    let treeSeq = 0;
    for (let a = 0; a < maxAttempts; a++) {
      if (jungleTrees.length + snowTrees.length + swampTrees.length >= targetTrees) break;

      const x = minX + 2.5 + rand() * (CHUNK_SIZE - 5);
      const z = minZ + 2.5 + rand() * (CHUNK_SIZE - 5);
      const y = getTerrainHeight(x, z);
      if (y < 1.2) {
        if (++forestMisses >= 12) break;
        continue;
      }

      const biome = getBiomeAt(x, z);
      if (biome === 'ocean' || biome === 'desert') {
        if (++forestMisses >= 12) break;
        continue;
      }
      if (biome === 'beach' && y < 2.35) {
        if (++forestMisses >= 12) break;
        continue;
      }
      if (Math.hypot(x - spawnPoint.x, z - spawnPoint.z) < 16) {
        if (++forestMisses >= 12) break;
        continue;
      }

      const minGap = biome === 'jungle' ? 5.6 : 6.4;
      if (hasNearby(x, z, minGap)) {
        if (++forestMisses >= 12) break;
        continue;
      }
      forestMisses = 0;

      // Dải scale 0.90 -> 2.05 để tự nhiên có đủ 3 cỡ Cây nhỏ (<1.15), Cây vừa (1.15-1.75) và Cây lớn (>1.75)
      const scale = 0.9 + rand() * 1.15;
      const tierInfo = classifyTreeTier(scale);
      const id = `c_${cx}_${cz}_ftree_${treeSeq}`;
      const biomeLabel =
        biome === 'snow'
          ? 'Thông tuyết'
          : biome === 'swamp'
          ? 'Đước đầm lầy'
          : 'Cây rừng';

      const node: WorldResourceNode = {
        id,
        kind: 'tree',
        biome,
        name: `${tierInfo.tierLabel} • ${biomeLabel}`,
        x,
        y: y - 0.18,
        z,
        radius: tierInfo.trunkRadius,
        trunkRadius: tierInfo.trunkRadius,
        treeTier: tierInfo.treeTier,
        hp: tierInfo.maxHp,
        maxHp: tierInfo.maxHp,
        depleted: false,
        respawnTimer: 0,
        group: new THREE.Group(),
        baseScale: scale,
        shakeTimer: 0,
        respawnAnim: 1,
        forageCooldown: 0,
        chunkKey: cKey,
        treeIndex: treeSeq,
        isInstancedTree: true,
        instancedParts: [],
      };
      treeSeq += 1;

      const placement: TreePlacement = {
        x,
        y: y - 0.18,
        z,
        scale,
        yaw: rand() * Math.PI * 2,
        tint: 0.88 + rand() * 0.24,
        biome,
        node,
      };
      placedPositions.push({ x, z });
      resources.push(node);

      if (biome === 'snow') {
        snowTrees.push(placement);
      } else if (biome === 'swamp') {
        swampTrees.push(placement);
      } else {
        jungleTrees.push(placement);
      }
    }
    // Không cần đẩy vào outTrunks riêng vì toàn bộ cây rừng đã vào resources[] để vừa va chạm vừa chặt & hồi sinh!
    void outTrunks;

    const dummy = this.dummy;
    const col = this.tmpColor;
    const mats = this.callbacks.sharedMats;

    if (jungleTrees.length > 0) {
      const jTrunks = new THREE.InstancedMesh(
        this.bgJungleTrunkGeom,
        mats.jungleTrunk,
        jungleTrees.length
      );
      const jCanopies = new THREE.InstancedMesh(
        this.bgJungleCanopyGeom,
        mats.jungleLeafInstanced,
        jungleTrees.length * 3
      );
      const jTrunkIdMap: string[] = new Array(jungleTrees.length);
      const jCanopyIdMap: string[] = new Array(jungleTrees.length * 3);

      const canopyTints = [0x3b8f42, 0x4fa84b, 0x6ec255];
      let cIdx = 0;

      for (let i = 0; i < jungleTrees.length; i++) {
        const t = jungleTrees[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.set(t.scale, t.scale * 1.08, t.scale);
        dummy.updateMatrix();
        jTrunks.setMatrixAt(i, dummy.matrix);
        jTrunkIdMap[i] = t.node.id;
        t.node.instancedParts!.push({
          mesh: jTrunks,
          index: i,
          baseMatrix: dummy.matrix.clone(),
        });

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
          jCanopyIdMap[cIdx] = t.node.id;
          t.node.instancedParts!.push({
            mesh: jCanopies,
            index: cIdx,
            baseMatrix: dummy.matrix.clone(),
          });
          cIdx += 1;
        }
      }

      jTrunks.userData.isInteractableTreeMesh = true;
      jTrunks.userData.chunkKey = cKey;
      jTrunks.userData.instanceToNodeId = jTrunkIdMap;
      jCanopies.userData.isInteractableTreeMesh = true;
      jCanopies.userData.chunkKey = cKey;
      jCanopies.userData.instanceToNodeId = jCanopyIdMap;

      jTrunks.instanceMatrix.needsUpdate = true;
      jCanopies.instanceMatrix.needsUpdate = true;
      if (jCanopies.instanceColor) jCanopies.instanceColor.needsUpdate = true;
      jTrunks.castShadow = enableShadows;
      jTrunks.receiveShadow = enableShadows;
      jCanopies.castShadow = enableShadows;
      jCanopies.receiveShadow = enableShadows;
      jTrunks.computeBoundingBox();
      jTrunks.computeBoundingSphere();
      jCanopies.computeBoundingBox();
      jCanopies.computeBoundingSphere();
      outMeshes.push(jTrunks, jCanopies);
      chunkGroup.add(jTrunks, jCanopies);
    }

    if (snowTrees.length > 0) {
      const sTrunks = new THREE.InstancedMesh(this.bgSnowTrunkGeom, mats.snowTrunk, snowTrees.length);
      const sCones = new THREE.InstancedMesh(this.bgSnowConeGeom, mats.snowPine, snowTrees.length * 3);
      const sCaps = new THREE.InstancedMesh(this.bgSnowCapGeom, mats.snowCap, snowTrees.length * 2);
      const sTrunkIdMap: string[] = new Array(snowTrees.length);
      const sConeIdMap: string[] = new Array(snowTrees.length * 3);

      let cIdx = 0;
      let capIdx = 0;
      for (let i = 0; i < snowTrees.length; i++) {
        const t = snowTrees[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        sTrunks.setMatrixAt(i, dummy.matrix);
        sTrunkIdMap[i] = t.node.id;
        t.node.instancedParts!.push({
          mesh: sTrunks,
          index: i,
          baseMatrix: dummy.matrix.clone(),
        });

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
          sConeIdMap[cIdx] = t.node.id;
          t.node.instancedParts!.push({
            mesh: sCones,
            index: cIdx,
            baseMatrix: dummy.matrix.clone(),
          });
          cIdx += 1;

          if (k > 0) {
            dummy.position.set(t.x, t.y + (oy + 0.52 * s) * t.scale, t.z);
            dummy.scale.setScalar(t.scale * s * 0.98);
            dummy.updateMatrix();
            sCaps.setMatrixAt(capIdx, dummy.matrix);
            t.node.instancedParts!.push({
              mesh: sCaps,
              index: capIdx,
              baseMatrix: dummy.matrix.clone(),
            });
            capIdx += 1;
          }
        }
      }

      sTrunks.userData.isInteractableTreeMesh = true;
      sTrunks.userData.chunkKey = cKey;
      sTrunks.userData.instanceToNodeId = sTrunkIdMap;
      sCones.userData.isInteractableTreeMesh = true;
      sCones.userData.chunkKey = cKey;
      sCones.userData.instanceToNodeId = sConeIdMap;

      sTrunks.instanceMatrix.needsUpdate = true;
      sCones.instanceMatrix.needsUpdate = true;
      sCaps.instanceMatrix.needsUpdate = true;
      for (const m of [sTrunks, sCones, sCaps]) {
        m.castShadow = enableShadows;
        m.receiveShadow = enableShadows;
        m.computeBoundingBox();
        m.computeBoundingSphere();
      }
      outMeshes.push(sTrunks, sCones, sCaps);
      chunkGroup.add(sTrunks, sCones, sCaps);
    }

    if (swampTrees.length > 0) {
      const swTrunks = new THREE.InstancedMesh(
        this.bgSwampTrunkGeom,
        mats.swampTrunk,
        swampTrees.length
      );
      const swCanopies = new THREE.InstancedMesh(
        this.bgSwampCanopyGeom,
        mats.swampLeaf,
        swampTrees.length * 2
      );
      const swTrunkIdMap: string[] = new Array(swampTrees.length);
      const swCanopyIdMap: string[] = new Array(swampTrees.length * 2);

      let cIdx = 0;
      for (let i = 0; i < swampTrees.length; i++) {
        const t = swampTrees[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        swTrunks.setMatrixAt(i, dummy.matrix);
        swTrunkIdMap[i] = t.node.id;
        t.node.instancedParts!.push({
          mesh: swTrunks,
          index: i,
          baseMatrix: dummy.matrix.clone(),
        });

        dummy.position.set(t.x, t.y + 4.45 * t.scale, t.z);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        swCanopies.setMatrixAt(cIdx, dummy.matrix);
        swCanopyIdMap[cIdx] = t.node.id;
        t.node.instancedParts!.push({
          mesh: swCanopies,
          index: cIdx,
          baseMatrix: dummy.matrix.clone(),
        });
        cIdx += 1;

        dummy.position.set(
          t.x - 0.65 * Math.cos(t.yaw) * t.scale,
          t.y + 5.25 * t.scale,
          t.z + 0.65 * Math.sin(t.yaw) * t.scale
        );
        dummy.scale.setScalar(t.scale * 0.72);
        dummy.updateMatrix();
        swCanopies.setMatrixAt(cIdx, dummy.matrix);
        swCanopyIdMap[cIdx] = t.node.id;
        t.node.instancedParts!.push({
          mesh: swCanopies,
          index: cIdx,
          baseMatrix: dummy.matrix.clone(),
        });
        cIdx += 1;
      }

      swTrunks.userData.isInteractableTreeMesh = true;
      swTrunks.userData.chunkKey = cKey;
      swTrunks.userData.instanceToNodeId = swTrunkIdMap;
      swCanopies.userData.isInteractableTreeMesh = true;
      swCanopies.userData.chunkKey = cKey;
      swCanopies.userData.instanceToNodeId = swCanopyIdMap;

      swTrunks.instanceMatrix.needsUpdate = true;
      swCanopies.instanceMatrix.needsUpdate = true;
      swTrunks.castShadow = enableShadows;
      swTrunks.receiveShadow = enableShadows;
      swCanopies.castShadow = enableShadows;
      swCanopies.receiveShadow = enableShadows;
      swTrunks.computeBoundingBox();
      swTrunks.computeBoundingSphere();
      swCanopies.computeBoundingBox();
      swCanopies.computeBoundingSphere();
      outMeshes.push(swTrunks, swCanopies);
      chunkGroup.add(swTrunks, swCanopies);
    }

    // Đĩa Contact Shadow mềm bám sát độ dốc mặt đất dưới từng gốc cây rừng nền
    const allTrees = [...jungleTrees, ...snowTrees, ...swampTrees];
    if (allTrees.length > 0) {
      const shadowInst = new THREE.InstancedMesh(
        this.contactShadowGeom,
        this.contactShadowMat,
        allTrees.length
      );
      for (let i = 0; i < allTrees.length; i++) {
        const t = allTrees[i];
        const groundY = getTerrainHeight(t.x, t.z);
        const { pitchX, rollZ } = getTerrainSlopeAngles(t.x, t.z);
        const dia = 4.6 * t.scale;
        dummy.position.set(t.x, groundY + 0.08, t.z);
        dummy.rotation.set(pitchX, 0, rollZ);
        dummy.scale.set(dia, 1, dia);
        dummy.updateMatrix();
        shadowInst.setMatrixAt(i, dummy.matrix);
        t.node.instancedParts!.push({
          mesh: shadowInst,
          index: i,
          baseMatrix: dummy.matrix.clone(),
        });
      }
      shadowInst.instanceMatrix.needsUpdate = true;
      shadowInst.computeBoundingSphere();
      outMeshes.push(shadowInst);
      chunkGroup.add(shadowInst);
    }
  }

  private populateChunkSeaRocks(
    cx: number,
    cz: number,
    minX: number,
    minZ: number,
    worldSeed: number,
    chunkGroup: THREE.Group,
    enableShadows: boolean
  ): THREE.InstancedMesh | null {
    const rand = createChunkPrng(worldSeed, cx, cz, 303);
    if (rand() > 0.38) return null;

    const placements: Array<{
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      rx: number;
      ry: number;
      rz: number;
    }> = [];

    for (let i = 0; i < 3; i++) {
      const x = minX + 12 + rand() * (CHUNK_SIZE - 24);
      const z = minZ + 12 + rand() * (CHUNK_SIZE - 24);
      const y = getTerrainHeight(x, z);
      if (y > -3.5 || y < -13.5) continue;

      const radius = 5.5 + rand() * 7.5;
      placements.push({
        x,
        y: radius * 0.25 - 1.6,
        z,
        sx: radius * 1.2,
        sy: radius * (0.75 + rand() * 0.95),
        sz: radius,
        rx: rand(),
        ry: rand() * Math.PI,
        rz: rand(),
      });
    }

    if (placements.length === 0) return null;

    const mesh = new THREE.InstancedMesh(
      this.seaRockGeom,
      this.callbacks.sharedMats.seaRock,
      placements.length
    );
    const dummy = this.dummy;
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.receiveShadow = enableShadows;
    mesh.computeBoundingSphere();
    chunkGroup.add(mesh);
    return mesh;
  }

  /**
   * Rải 2–4 bãi phân tự nhiên trên mỗi chunk 128x128 thuộc Bãi biển, Rừng rậm hoặc Đầm lầy:
   * - Xác định theo worldSeed, cách nhau tối thiểu 30 đơn vị (mật độ vừa phải, không dày đặc).
   * - Đặt trên mặt đất khô hoặc bùn nông (terrainHeight >= WATER_LEVEL - 0.2).
   * - Dùng chung 1 BufferGeometry + 1 MeshStandardMaterial từ MaterialCache, tắt hoàn toàn bóng để nhẹ máy.
   */
  private populateChunkNaturalFeces(
    cx: number,
    cz: number,
    minX: number,
    minZ: number,
    worldSeed: number,
    outPiles: ChunkFecesPile[],
    chunkGroup: THREE.Group
  ): void {
    const rand = createChunkPrng(worldSeed, cx, cz, 409);
    const targetCount = 2 + Math.floor(rand() * 3); // 2..4 bãi mỗi chunk
    const minSpacingSq = 30 * 30;

    for (let attempt = 0; attempt < 32 && outPiles.length < targetCount; attempt++) {
      const x = minX + 8 + rand() * (CHUNK_SIZE - 16);
      const z = minZ + 8 + rand() * (CHUNK_SIZE - 16);
      const biome = getBiomeAt(x, z);
      if (biome !== 'beach' && biome !== 'jungle' && biome !== 'swamp') continue;

      const y = getTerrainHeight(x, z);
      if (y < WATER_LEVEL - 0.2) continue;

      let tooClose = false;
      for (let k = 0; k < outPiles.length; k++) {
        const dx = outPiles[k].x - x;
        const dz = outPiles[k].z - z;
        if (dx * dx + dz * dz < minSpacingSq) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const mesh = createSharedFecesMesh();
      const s = 0.94 + rand() * 0.22;
      mesh.scale.setScalar(s);
      mesh.position.set(x, y + 0.01, z);
      mesh.rotation.y = rand() * Math.PI * 2;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      chunkGroup.add(mesh);

      outPiles.push({
        id: `feces_${cx}_${cz}_${outPiles.length}`,
        x,
        y,
        z,
        mesh,
        collected: false,
        respawnTimer: 0,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  private unloadChunk(key: string, chunk: WorldChunk): void {
    this.chunks.delete(key);
    this.populateQueuedSet.delete(key);
    this.unloadQueuedSet.delete(key);
    if (chunk.populated) {
      this.callbacks.onChunkUnloaded(chunk);
    }
    this.group.remove(chunk.group);

    // 1. Trả lưới địa hình về Buffer Pool để tái sử dụng ở chunk kế tiếp (tránh rác GC)
    const terrainGeom = chunk.terrainMesh.geometry;
    if (this.terrainGeomPool.length < MAX_TERRAIN_GEOM_POOL) {
      this.terrainGeomPool.push(terrainGeom);
    } else {
      terrainGeom.dispose();
    }

    // 2. Giải phóng buffer của các InstancedMesh (không hủy geometry dùng chung)
    for (const bg of chunk.bgForestMeshes) {
      bg.dispose();
    }
    if (chunk.seaRockMesh) {
      chunk.seaRockMesh.dispose();
    }

    // 3. Giải phóng toàn bộ geometry tạo riêng trong các node tài nguyên (giữ lại sharedGeoms & sharedMats)
    const sharedGeoms = this.callbacks.sharedGeoms;
    for (const node of chunk.resources) {
      node.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !sharedGeoms.has(obj.geometry)) {
          obj.geometry.dispose();
        }
      });
    }

    // 4. Dọn danh sách điểm phân tự nhiên của chunk (không dispose sharedFecesGeometry / sharedFecesMaterial)
    chunk.fecesPiles.length = 0;
  }

  public dispose(): void {
    this.clearAllChunks();
    while (this.terrainGeomPool.length > 0) {
      this.terrainGeomPool.pop()!.dispose();
    }
    this.bgJungleTrunkGeom.dispose();
    this.bgJungleCanopyGeom.dispose();
    this.bgSnowTrunkGeom.dispose();
    this.bgSnowConeGeom.dispose();
    this.bgSnowCapGeom.dispose();
    this.bgSwampTrunkGeom.dispose();
    this.bgSwampCanopyGeom.dispose();
    this.seaRockGeom.dispose();
    this.contactShadowGeom.dispose();
  }
}

import * as THREE from 'three';
import { BiomeId, GraphicsQuality, ResourceNodeKind } from '../types/game';
import {
  getBiomeAt,
  getSafeSpawnCoords,
  getTerrainColorRGB,
  getTerrainHeight,
  getTerrainSlopeAngles,
} from './BiomeSystem';
import { getProceduralTextures, MaterialCache } from './TextureGenerator';
import { getWorldSeed } from './WorldGenerator';
import type { WorldResourceNode } from './World';

export const CHUNK_SIZE = 128;

export interface ChunkTrunkCollider {
  x: number;
  z: number;
  radius: number;
}

export interface WorldChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  resources: WorldResourceNode[];
  bgForestMeshes: THREE.InstancedMesh[];
  seaRockMesh: THREE.InstancedMesh | null;
  trunks: ChunkTrunkCollider[];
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

/**
 * Hệ thống Tải & Giải phóng Chunk Động (128x128 mỗi chunk):
 * - PC: tải lưới 7x7 chunk quanh người chơi (radius = 3).
 * - Mobile: tải lưới 5x5 chunk quanh người chơi (radius = 2).
 * - Đỉnh biên của 2 chunk kề nhau lấy cùng tọa độ chính xác nên liền mạch 100%, không khe hở.
 * - Giải phóng triệt để Geometry & InstancedMesh buffer khi rời tầm nhìn -> đi xa vô hạn không rò rỉ RAM.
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
  private pendingQueue: Array<{ cx: number; cz: number; distSq: number }> = [];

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
   * Tải ngay lập tức toàn bộ lưới chunk quanh (focusX, focusZ) — dùng khi khởi tạo, tải Save hoặc đổi Seed.
   */
  public forceLoadAround(focusX: number, focusZ: number): void {
    const centerCx = worldToChunkCoord(focusX);
    const centerCz = worldToChunkCoord(focusZ);
    this.lastCenterCx = centerCx;
    this.lastCenterCz = centerCz;
    this.pendingQueue = [];

    // Giải phóng các chunk nằm ngoài tầm tải
    for (const [key, chunk] of this.chunks.entries()) {
      const dx = Math.abs(chunk.cx - centerCx);
      const dz = Math.abs(chunk.cz - centerCz);
      if (dx > this.unloadRadius || dz > this.unloadRadius) {
        this.unloadChunk(key, chunk);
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
      this.loadChunk(item.cx, item.cz);
    }
  }

  /**
   * Cập nhật streaming động mỗi frame:
   * - Khi người chơi bước sang chunk mới: giải phóng chunk cũ quá xa & xếp hàng chunk mới.
   * - Xây dựng tối đa 2 chunk mỗi frame để di chuyển/bay tốc độ cao luôn mượt 60 FPS không khựng hình.
   */
  public update(focusX: number, focusZ: number): void {
    const centerCx = worldToChunkCoord(focusX);
    const centerCz = worldToChunkCoord(focusZ);

    if (centerCx !== this.lastCenterCx || centerCz !== this.lastCenterCz) {
      this.lastCenterCx = centerCx;
      this.lastCenterCz = centerCz;

      // 1. Giải phóng ngay các chunk vượt quá bán kính unload (hysteresis +1 chống nhấp nháy ở biên)
      for (const [key, chunk] of this.chunks.entries()) {
        const dx = Math.abs(chunk.cx - centerCx);
        const dz = Math.abs(chunk.cz - centerCz);
        if (dx > this.unloadRadius || dz > this.unloadRadius) {
          this.unloadChunk(key, chunk);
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
      this.pendingQueue = queue;
    }

    // 3. Xây tối đa 2 chunk/frame để khung hình luôn mượt
    let budget = this.isMobile ? 1 : 2;
    while (budget > 0 && this.pendingQueue.length > 0) {
      const next = this.pendingQueue.shift()!;
      if (this.chunks.has(chunkKey(next.cx, next.cz))) continue;
      if (
        Math.abs(next.cx - centerCx) > this.loadRadius ||
        Math.abs(next.cz - centerCz) > this.loadRadius
      ) {
        continue;
      }
      this.loadChunk(next.cx, next.cz);
      budget -= 1;
    }
  }

  /**
   * Xóa sạch toàn bộ chunk hiện tại (khi đổi World Seed / New Game / Load Save / Join Co-op).
   */
  public clearAllChunks(): void {
    for (const [key, chunk] of Array.from(this.chunks.entries())) {
      this.unloadChunk(key, chunk);
    }
    this.pendingQueue = [];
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

  private loadChunk(cx: number, cz: number): void {
    const key = chunkKey(cx, cz);
    if (this.chunks.has(key)) return;

    const worldSeed = getWorldSeed();
    const minX = cx * CHUNK_SIZE;
    const minZ = cz * CHUNK_SIZE;
    const maxX = minX + CHUNK_SIZE;
    const maxZ = minZ + CHUNK_SIZE;

    const group = new THREE.Group();
    const enableShadows = this.quality !== 'low';

    // 1. Xây lưới địa hình 128x128 khớp đỉnh biên tuyệt đối với chunk kề nhau
    const { mesh: terrainMesh, maxHeight, minHeight } = this.buildChunkTerrain(
      cx,
      cz,
      enableShadows
    );
    group.add(terrainMesh);

    const resources: WorldResourceNode[] = [];
    const trunks: ChunkTrunkCollider[] = [];
    const bgForestMeshes: THREE.InstancedMesh[] = [];
    let seaRockMesh: THREE.InstancedMesh | null = null;

    // 2. Sinh tài nguyên có thể thu thập (cây, đá, kim loại, bụi quả, đàn cá) xác định theo (seed, cx, cz)
    if (maxHeight > -10.0) {
      this.populateChunkResources(cx, cz, minX, minZ, maxX, maxZ, worldSeed, resources, group, enableShadows);
    }

    // 3. Sinh rừng nền InstancedMesh dày đặc nếu chunk có đất liền cao hơn mặt biển
    if (maxHeight > 1.1) {
      this.populateChunkBackgroundForest(
        cx,
        cz,
        minX,
        minZ,
        worldSeed,
        resources,
        trunks,
        bgForestMeshes,
        group,
        enableShadows
      );
    }

    // 4. Sinh các mỏm đá đại dương rải rác ở vùng biển sâu/ven đảo tạo cảnh quan sinh động
    if (minHeight < -4.5) {
      seaRockMesh = this.populateChunkSeaRocks(cx, cz, minX, minZ, worldSeed, group, enableShadows);
    }

    this.group.add(group);
    const chunk: WorldChunk = {
      key,
      cx,
      cz,
      group,
      terrainMesh,
      resources,
      bgForestMeshes,
      seaRockMesh,
      trunks,
    };

    this.chunks.set(key, chunk);
    this.callbacks.onChunkLoaded(chunk);
  }

  private buildChunkTerrain(
    cx: number,
    cz: number,
    enableShadows: boolean
  ): { mesh: THREE.Mesh; maxHeight: number; minHeight: number } {
    const segs = this.terrainSegments;
    const minX = cx * CHUNK_SIZE;
    const minZ = cz * CHUNK_SIZE;
    const centerX = minX + CHUNK_SIZE * 0.5;
    const centerZ = minZ + CHUNK_SIZE * 0.5;

    const geom = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segs, segs);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position as THREE.BufferAttribute;
    const uv = geom.attributes.uv as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const cols = segs + 1;
    let maxHeight = -Infinity;
    let minHeight = Infinity;

    for (let iz = 0; iz <= segs; iz++) {
      // PlaneGeometry sau rotateX(-PI/2): hàng iz=0 ở -CHUNK_SIZE/2 (minZ), hàng iz=segs ở +CHUNK_SIZE/2 (maxZ)
      const wz = iz === segs ? (cz + 1) * CHUNK_SIZE : minZ + (iz / segs) * CHUNK_SIZE;
      const lz = wz - centerZ;

      for (let ix = 0; ix <= segs; ix++) {
        const wx = ix === segs ? (cx + 1) * CHUNK_SIZE : minX + (ix / segs) * CHUNK_SIZE;
        const lx = wx - centerX;
        const i = iz * cols + ix;

        const wy = getTerrainHeight(wx, wz);
        if (wy > maxHeight) maxHeight = wy;
        if (wy < minHeight) minHeight = wy;

        pos.setXYZ(i, lx, wy, lz);
        // UV theo tọa độ thế giới (12m/lần lặp) giúp texture đất nối liền mạch 100% qua mọi ranh giới chunk
        uv.setXY(i, wx / 12, -wz / 12);

        // Tính độ dốc thực tế tại đỉnh để tự lộ đất nâu & đá vách núi ở sườn dốc (slope > 0.45)
        const slopeStep = 2.4;
        const hx = getTerrainHeight(wx + slopeStep, wz);
        const hz = getTerrainHeight(wx, wz + slopeStep);
        const slope = Math.hypot(hx - wy, hz - wy) / slopeStep;

        const [r, g, b] = getTerrainColorRGB(wx, wz, wy, slope);
        colors[i * 3] = r;
        colors[i * 3 + 1] = g;
        colors[i * 3 + 2] = b;
      }
    }

    pos.needsUpdate = true;
    uv.needsUpdate = true;
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();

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
    for (const spec of specs) {
      let placed = 0;
      for (let a = 0; a < spec.attempts && placed < spec.maxCount; a++) {
        const x = minX + 3 + rand() * (CHUNK_SIZE - 6);
        const z = minZ + 3 + rand() * (CHUNK_SIZE - 6);
        const y = getTerrainHeight(x, z);
        const biome = getBiomeAt(x, z);

        if (spec.kind === 'fish') {
          if (y > -0.35 || y < -9.8) continue;
        } else {
          if (biome === 'ocean' || y < 0.35) continue;
          if (spec.kind === 'metal_rock') {
            const goodMetalSpot =
              (biome === 'desert' && y > 6.2) ||
              (biome === 'snow' && y > 13.0) ||
              y > 14.2;
            if (!goodMetalSpot) continue;
          } else if (spec.kind === 'bush') {
            if (biome === 'desert' || biome === 'snow') {
              // Rải thêm bụi quả chịu hạn ở Sa mạc & bụi quả dại ở Vùng Tuyết (tối đa 10 bụi/chunk, đến độ cao 28m)
              if (y > 28 || harshBiomeBushCount >= 10) continue;
            }
          }
        }

        if (Math.hypot(x - spawnPoint.x, z - spawnPoint.z) < 7.5) continue;
        if (isTooCloseLocal(x, z, spec.minGap)) continue;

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

    type TreePlacement = { x: number; y: number; z: number; scale: number; yaw: number; tint: number };
    const jungleTrees: TreePlacement[] = [];
    const snowTrees: TreePlacement[] = [];
    const swampTrees: TreePlacement[] = [];

    const hasNearby = (x: number, z: number, minGap: number): boolean => {
      const gSq = minGap * minGap;
      for (let i = 0; i < resources.length; i++) {
        const dx = resources[i].x - x;
        const dz = resources[i].z - z;
        if (dx * dx + dz * dz < gSq) return true;
      }
      for (let i = 0; i < outTrunks.length; i++) {
        const dx = outTrunks[i].x - x;
        const dz = outTrunks[i].z - z;
        if (dx * dx + dz * dz < gSq) return true;
      }
      return false;
    };

    for (let a = 0; a < maxAttempts; a++) {
      if (jungleTrees.length + snowTrees.length + swampTrees.length >= targetTrees) break;

      const x = minX + 2.5 + rand() * (CHUNK_SIZE - 5);
      const z = minZ + 2.5 + rand() * (CHUNK_SIZE - 5);
      const y = getTerrainHeight(x, z);
      if (y < 1.2) continue;

      const biome = getBiomeAt(x, z);
      if (biome === 'ocean' || biome === 'desert') continue;
      if (biome === 'beach' && y < 2.35) continue;
      if (Math.hypot(x - spawnPoint.x, z - spawnPoint.z) < 16) continue;

      const minGap = biome === 'jungle' ? 5.2 : 6.0;
      if (hasNearby(x, z, minGap)) continue;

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
        snowTrees.push(placement);
        outTrunks.push({ x, z, radius: 0.52 * scale });
      } else if (biome === 'swamp') {
        swampTrees.push(placement);
        outTrunks.push({ x, z, radius: 0.54 * scale });
      } else {
        jungleTrees.push(placement);
        outTrunks.push({ x, z, radius: 0.62 * scale });
      }
    }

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

      const canopyTints = [0x3b8f42, 0x4fa84b, 0x6ec255];
      let cIdx = 0;

      for (let i = 0; i < jungleTrees.length; i++) {
        const t = jungleTrees[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.set(t.scale, t.scale * 1.08, t.scale);
        dummy.updateMatrix();
        jTrunks.setMatrixAt(i, dummy.matrix);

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
      jTrunks.castShadow = enableShadows;
      jTrunks.receiveShadow = enableShadows;
      jCanopies.castShadow = enableShadows;
      jCanopies.receiveShadow = enableShadows;
      jTrunks.computeBoundingSphere();
      jCanopies.computeBoundingSphere();
      outMeshes.push(jTrunks, jCanopies);
      chunkGroup.add(jTrunks, jCanopies);
    }

    if (snowTrees.length > 0) {
      const sTrunks = new THREE.InstancedMesh(this.bgSnowTrunkGeom, mats.snowTrunk, snowTrees.length);
      const sCones = new THREE.InstancedMesh(this.bgSnowConeGeom, mats.snowPine, snowTrees.length * 3);
      const sCaps = new THREE.InstancedMesh(this.bgSnowCapGeom, mats.snowCap, snowTrees.length * 2);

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
          sCones.setMatrixAt(cIdx++, dummy.matrix);

          if (k > 0) {
            dummy.position.set(t.x, t.y + (oy + 0.52 * s) * t.scale, t.z);
            dummy.scale.setScalar(t.scale * s * 0.98);
            dummy.updateMatrix();
            sCaps.setMatrixAt(capIdx++, dummy.matrix);
          }
        }
      }

      sTrunks.instanceMatrix.needsUpdate = true;
      sCones.instanceMatrix.needsUpdate = true;
      sCaps.instanceMatrix.needsUpdate = true;
      for (const m of [sTrunks, sCones, sCaps]) {
        m.castShadow = enableShadows;
        m.receiveShadow = enableShadows;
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
      swTrunks.castShadow = enableShadows;
      swTrunks.receiveShadow = enableShadows;
      swCanopies.castShadow = enableShadows;
      swCanopies.receiveShadow = enableShadows;
      swTrunks.computeBoundingSphere();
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

  private unloadChunk(key: string, chunk: WorldChunk): void {
    this.chunks.delete(key);
    this.callbacks.onChunkUnloaded(chunk);
    this.group.remove(chunk.group);

    // 1. Giải phóng lưới địa hình riêng của chunk
    chunk.terrainMesh.geometry.dispose();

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
  }

  public dispose(): void {
    this.clearAllChunks();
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

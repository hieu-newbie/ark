import * as THREE from 'three';
import { useGameStore } from '../store/gameStore';
import {
  BiomeId,
  DinoSpecies,
  GraphicsQuality,
  PoopHint,
  ResourceItemKey,
  ResourceNodeData,
  ResourceNodeKind,
  ToolItemKey,
} from '../types/game';
import {
  getBiomeAt,
  getSafeSpawnCoords,
  getTerrainHeight as sampleTerrainHeight,
  getTerrainSlopeAngles,
  WATER_LEVEL,
} from './BiomeSystem';
import {
  ChunkFecesPile,
  ChunkManager,
  ChunkTrunkCollider,
  classifyTreeTier,
  InstancedTreePartRef,
  WorldChunk,
  worldToChunkCoord,
} from './ChunkManager';
import { FoliageInteractor, FoliageSystem } from './FoliageSystem';
import { getSharedFecesMaterial } from './MaterialCache';
import { FecesFlyAnchor } from './ParticleSystem';
import { soundManager } from './SoundManager';
import { getProceduralTextures, MaterialCache } from './TextureGenerator';
import { WaterSystem } from './WaterSystem';
import { getWorldSeed, setWorldSeed as setGeneratorWorldSeed } from './WorldGenerator';

export interface WorldResourceNode extends ResourceNodeData {
  biome: BiomeId;
  group: THREE.Group;
  baseScale: number;
  shakeTimer: number;
  respawnAnim: number;
  forageCooldown: number;
  chunkKey?: string;
  treeIndex?: number;
  isInstancedTree?: boolean;
  instancedParts?: InstancedTreePartRef[];
}

interface HitParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface CloudBankEntry {
  group: THREE.Group;
  baseX: number;
  baseZ: number;
  baseY: number;
  driftSpeedX: number;
  driftSpeedZ: number;
}

const RESPAWN_SECONDS = 45;
const BUSH_RESPAWN_SECONDS = 30;
const GRID_CELL_SIZE = 32;
const CLOUD_WRAP_SPAN = 920; // Lặp vô hạn mây trên diện tích 920x920 bám quanh người chơi

/** Tiêm hiệu ứng gió đung đưa nhẹ cho tán lá cây — tự động tắt hoàn toàn ở khoảng cách > 40 đơn vị từ camera */
function applyCanopyWindSway(
  material: THREE.MeshStandardMaterial,
  windUniform: { value: number },
  camPosUniform: { value: THREE.Vector3 },
  swayAmp: number,
  cacheKey: string
): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCanopyWind = windUniform;
    shader.uniforms.uCanopyCamPos = camPosUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uCanopyWind;
        uniform vec3 uCanopyCamPos;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vec4 canopyW = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          canopyW = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        vec2 cCamDiff = canopyW.xz - uCanopyCamPos.xz;
        float cCamDistSq = dot(cCamDiff, cCamDiff);
        if (cCamDistSq < 1600.0) {
          float cFade = 1.0 - smoothstep(1024.0, 1600.0, cCamDistSq);
          float cWave = (sin(uCanopyWind * 1.45 + canopyW.x * 0.16 + canopyW.z * 0.12)
                      + 0.45 * cos(uCanopyWind * 2.3 + canopyW.z * 0.22)) * cFade;
          transformed.x += cWave * ${swayAmp.toFixed(4)};
          transformed.z += cWave * ${(swayAmp * 0.72).toFixed(4)};
        }
        `
      );
  };
}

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

function wrapAround(value: number, center: number, span: number): number {
  const half = span * 0.5;
  const rel = (((value - center + half) % span) + span) % span;
  return center - half + rel;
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
    0, 0, 0,   -0.26, 0.14, 0.34,   0, 0.22, 0.42,
    0, 0, 0,   0, 0.22, 0.42,   0.26, 0.14, 0.34,
    -0.26, 0.14, 0.34,   -0.18, 0.12, 0.68,   0, 0.04, 0.92,
    -0.26, 0.14, 0.34,   0, 0.04, 0.92,   0, 0.22, 0.42,
    0, 0.22, 0.42,   0, 0.04, 0.92,   0.18, 0.12, 0.68,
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
  public readonly water: WaterSystem;
  public onResourceHit?: (resourceId: string, damage: number, depleted: boolean) => void;
  public onResourcesTrampled?: (resourceIds: string[]) => void;
  public onFecesChanged?: (fecesId: string, collected: boolean, respawnSec: number) => void;

  private terrainMaterial!: THREE.MeshStandardMaterial;
  private chunkManager!: ChunkManager;
  private readonly canopyWindUniform = { value: 0 };
  private readonly canopyCamPosUniform = { value: new THREE.Vector3() };
  private readonly contactShadowGeom = new THREE.PlaneGeometry(1, 1);
  private contactShadowMat!: THREE.MeshBasicMaterial;

  private cloudLayerLow = new THREE.Group();
  private cloudLayerHigh = new THREE.Group();
  private cloudBanks: CloudBankEntry[] = [];
  private cloudPuffGeom!: THREE.BufferGeometry;
  private cloudMats: THREE.MeshStandardMaterial[] = [];

  private resources: WorldResourceNode[] = [];
  private resourceById = new Map<string, WorldResourceNode>();
  private depletedTimers = new Map<string, number>();
  private naturalFeces: ChunkFecesPile[] = [];
  private naturalFecesById = new Map<string, ChunkFecesPile>();
  private collectedFecesTimers = new Map<string, number>();
  private spatialGrid = new Map<string, WorldResourceNode[]>();
  private bgTrunkGrid = new Map<string, ChunkTrunkCollider[]>();
  private particles: HitParticle[] = [];

  private foliage!: FoliageSystem;
  private sharedLeafFrondGeom = createBroadLeafFrondGeometry();
  private sharedBushStemGeom = new THREE.CylinderGeometry(0.08, 0.14, 0.38, 5);
  private sharedBerryGeom = new THREE.IcosahedronGeometry(0.108, 0);
  private sharedGeoms: Set<THREE.BufferGeometry>;
  private cachedBushMats!: {
    stem: THREE.MeshStandardMaterial;
    lushDark: THREE.MeshStandardMaterial;
    lushBright: THREE.MeshStandardMaterial;
    desertDark: THREE.MeshStandardMaterial;
    desertBright: THREE.MeshStandardMaterial;
    snowDark: THREE.MeshStandardMaterial;
    snowBright: THREE.MeshStandardMaterial;
    berryRed: THREE.MeshStandardMaterial;
    berryPurple: THREE.MeshStandardMaterial;
    berryBlue: THREE.MeshStandardMaterial;
    berryYellow: THREE.MeshStandardMaterial;
  };

  private particleGeometry = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  private quality: GraphicsQuality;
  private readonly isMobileDevice: boolean;
  private cullRadius = 175;

  // Chia sẻ Material dùng chung theo Biome để giảm số lượng GPU state switches (tối ưu FPS Mobile)
  private sharedMats: Record<string, THREE.MeshStandardMaterial> = {};
  private readonly tmpVec = new THREE.Vector3();

  constructor(quality: GraphicsQuality) {
    this.quality = quality;
    this.isMobileDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    this.cullRadius =
      quality === 'high'
        ? this.isMobileDevice
          ? 145
          : 185
        : quality === 'medium'
        ? this.isMobileDevice
          ? 125
          : 145
        : this.isMobileDevice
        ? 92
        : 108;
    this.contactShadowGeom.rotateX(-Math.PI / 2);
    this.contactShadowMat = MaterialCache.getOrCreate(
      'world-contact-shadow',
      () =>
        new THREE.MeshBasicMaterial({
          map: getProceduralTextures().blobShadow,
          transparent: true,
          opacity: 0.66,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
    );
    this.sharedGeoms = new Set<THREE.BufferGeometry>([
      this.sharedLeafFrondGeom,
      this.sharedBushStemGeom,
      this.sharedBerryGeom,
      this.contactShadowGeom,
    ]);

    this.initSharedMaterials();
    this.initTerrainMaterial();

    // Hệ thống Streaming Chunk Vô hạn (128x128 mỗi chunk: 7x7 PC / 5x5 Mobile)
    this.chunkManager = new ChunkManager(quality, this.isMobileDevice, {
      terrainMaterial: this.terrainMaterial,
      sharedMats: this.sharedMats,
      sharedGeoms: this.sharedGeoms,
      createResourceNode: (id, kind, x, y, z, biome, rand) =>
        this.createResourceNode(id, kind, x, y, z, biome, rand),
      onChunkLoaded: (chunk) => this.handleChunkLoaded(chunk),
      onChunkUnloaded: (chunk) => this.handleChunkUnloaded(chunk),
    });
    this.group.add(this.chunkManager.group);

    // Mặt biển đại dương thế hệ mới (2 lớp Normal Map cuộn ngược chiều + phân tầng độ sâu + bọt sóng bờ biển)
    this.water = new WaterSystem(quality);
    this.group.add(this.water.group);
    this.buildClouds();

    // Hệ thống thảm thực vật dày (Cỏ rậm, Dương xỉ tiền sử, Hoa dại, Đá cuội, Vỏ sò, Cành khô) có gió thổi & rẽ cỏ
    this.foliage = new FoliageSystem(quality);
    this.group.add(this.foliage.group);

    const spawn = this.getSafeSpawnPoint();
    this.chunkManager.forceLoadAround(spawn.x, spawn.z);
    this.applyQuality(quality);
    this.foliage.rebuildAround(spawn.x, spawn.z);
    this.water.update(0, spawn);
  }

  public getSeed(): number {
    return getWorldSeed();
  }

  public getLoadedChunkCount(): number {
    return this.chunkManager.getLoadedChunkCount();
  }

  /** Trả về toàn bộ vật liệu dùng chung của 6 quần xã để Engine biên dịch sẵn 1 lần lúc khởi động */
  public getAllSharedMaterials(): THREE.Material[] {
    return [
      this.terrainMaterial,
      this.contactShadowMat,
      getSharedFecesMaterial(),
      ...Object.values(this.sharedMats),
      ...Object.values(this.cachedBushMats),
    ];
  }

  /**
   * Đổi World Seed (khi Chơi mới, Tải Save hoặc tham gia phòng Co-op) và tải lại toàn bộ chunk liền mạch.
   */
  public setWorldSeed(seed: number, focusPos?: { x: number; z: number }): number {
    const prevSeed = getWorldSeed();
    const nextSeed = setGeneratorWorldSeed(seed);
    const target = focusPos ?? this.getSafeSpawnPoint();

    if (prevSeed !== nextSeed || this.chunkManager.getLoadedChunkCount() === 0) {
      this.depletedTimers.clear();
      this.collectedFecesTimers.clear();
      this.chunkManager.clearAllChunks();
      this.resources = [];
      this.resourceById.clear();
      this.naturalFeces = [];
      this.naturalFecesById.clear();
      this.spatialGrid.clear();
      this.bgTrunkGrid.clear();
      this.chunkInteractableMeshes.clear();
      this.chunkManager.forceLoadAround(target.x, target.z);
      this.foliage.rebuildAround(target.x, target.z);
      this.water.invalidateDepthCache();
    } else {
      this.chunkManager.forceLoadAround(target.x, target.z);
      this.foliage.rebuildAround(target.x, target.z);
    }

    return nextSeed;
  }

  /**
   * Đảm bảo toàn bộ chunk quanh tọa độ mới đã được tải ngay (hữu ích khi dịch chuyển tức thời / hồi sinh giường ở đảo xa).
   */
  public ensureChunksAround(x: number, z: number): void {
    this.chunkManager.forceLoadAround(x, z);
    this.foliage.rebuildAround(x, z);
  }

  private readonly chunkInteractableMeshes = new Map<string, THREE.InstancedMesh[]>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly _instWorkMat = new THREE.Matrix4();
  private readonly _instPivotToOrigin = new THREE.Matrix4();
  private readonly _instPivotBack = new THREE.Matrix4();
  private readonly _instTiltMat = new THREE.Matrix4();
  private readonly _instScaleMat = new THREE.Matrix4();
  private readonly _instEuler = new THREE.Euler();

  private applyInstancedTreeVisual(
    node: WorldResourceNode,
    scaleFactor: number,
    tiltZ = 0,
    tiltX = 0
  ): void {
    const parts = node.instancedParts;
    if (!parts || parts.length === 0) return;

    if (scaleFactor <= 0.001) {
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        part.mesh.setMatrixAt(part.index, this._zeroMatrix);
        part.mesh.instanceMatrix.needsUpdate = true;
      }
      return;
    }

    if (Math.abs(scaleFactor - 1) < 0.001 && Math.abs(tiltZ) < 0.0005 && Math.abs(tiltX) < 0.0005) {
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        part.mesh.setMatrixAt(part.index, part.baseMatrix);
        part.mesh.instanceMatrix.needsUpdate = true;
      }
      return;
    }

    this._instPivotToOrigin.makeTranslation(-node.x, -node.y, -node.z);
    this._instPivotBack.makeTranslation(node.x, node.y, node.z);
    this._instEuler.set(tiltX, 0, tiltZ);
    this._instTiltMat.makeRotationFromEuler(this._instEuler);
    this._instScaleMat.makeScale(scaleFactor, scaleFactor, scaleFactor);

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      this._instWorkMat
        .copy(this._instPivotBack)
        .multiply(this._instTiltMat)
        .multiply(this._instScaleMat)
        .multiply(this._instPivotToOrigin)
        .multiply(part.baseMatrix);
      part.mesh.setMatrixAt(part.index, this._instWorkMat);
      part.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private handleChunkLoaded(chunk: WorldChunk): void {
    for (let i = 0; i < chunk.resources.length; i++) {
      const node = chunk.resources[i];
      const rem = this.depletedTimers.get(node.id);
      if (rem !== undefined && rem > 0) {
        node.hp = 0;
        node.depleted = true;
        node.respawnTimer = rem;
        if (node.isInstancedTree) {
          this.applyInstancedTreeVisual(node, 0);
        } else {
          node.group.visible = false;
        }
      }
      this.resources.push(node);
      this.resourceById.set(node.id, node);
      this.indexResourceInGrid(node);
    }

    const interactableMeshes = chunk.bgForestMeshes.filter(
      (m) => Boolean(m.userData.isInteractableTreeMesh)
    );
    if (interactableMeshes.length > 0) {
      this.chunkInteractableMeshes.set(chunk.key, interactableMeshes);
    }

    for (let i = 0; i < chunk.trunks.length; i++) {
      const t = chunk.trunks[i];
      const key = cellKey(Math.floor(t.x / GRID_CELL_SIZE), Math.floor(t.z / GRID_CELL_SIZE));
      let arr = this.bgTrunkGrid.get(key);
      if (!arr) {
        arr = [];
        this.bgTrunkGrid.set(key, arr);
      }
      arr.push(t);
    }

    // Đăng ký các bãi phân tự nhiên của chunk & đồng bộ bộ đếm hồi phục 100s nếu đã bị nhặt trước đó
    for (let i = 0; i < chunk.fecesPiles.length; i++) {
      const pile = chunk.fecesPiles[i];
      const rem = this.collectedFecesTimers.get(pile.id);
      if (rem !== undefined && rem > 0) {
        pile.collected = true;
        pile.respawnTimer = rem;
        pile.mesh.visible = false;
      } else {
        pile.collected = false;
        pile.respawnTimer = 0;
        pile.mesh.visible = true;
      }
      this.naturalFeces.push(pile);
      this.naturalFecesById.set(pile.id, pile);
    }
  }

  private handleChunkUnloaded(chunk: WorldChunk): void {
    this.chunkInteractableMeshes.delete(chunk.key);
    if (chunk.resources.length > 0) {
      const removedIds = new Set<string>();
      for (let i = 0; i < chunk.resources.length; i++) {
        const node = chunk.resources[i];
        removedIds.add(node.id);
        this.resourceById.delete(node.id);
        if (node.depleted && node.respawnTimer > 0) {
          this.depletedTimers.set(node.id, node.respawnTimer);
        }

        const key = cellKey(Math.floor(node.x / GRID_CELL_SIZE), Math.floor(node.z / GRID_CELL_SIZE));
        const bucket = this.spatialGrid.get(key);
        if (bucket) {
          const idx = bucket.indexOf(node);
          if (idx !== -1) {
            bucket.splice(idx, 1);
            if (bucket.length === 0) this.spatialGrid.delete(key);
          }
        }
      }

      if (removedIds.size > 0) {
        this.resources = this.resources.filter((r) => !removedIds.has(r.id));
      }
    }

    if (chunk.trunks.length > 0) {
      for (let i = 0; i < chunk.trunks.length; i++) {
        const t = chunk.trunks[i];
        const key = cellKey(Math.floor(t.x / GRID_CELL_SIZE), Math.floor(t.z / GRID_CELL_SIZE));
        const arr = this.bgTrunkGrid.get(key);
        if (arr) {
          const idx = arr.indexOf(t);
          if (idx !== -1) {
            arr.splice(idx, 1);
            if (arr.length === 0) this.bgTrunkGrid.delete(key);
          }
        }
      }
    }

    if (chunk.fecesPiles.length > 0) {
      const removedFecesIds = new Set<string>();
      for (let i = 0; i < chunk.fecesPiles.length; i++) {
        const pile = chunk.fecesPiles[i];
        removedFecesIds.add(pile.id);
        this.naturalFecesById.delete(pile.id);
        if (pile.collected && pile.respawnTimer > 0) {
          this.collectedFecesTimers.set(pile.id, pile.respawnTimer);
        }
      }
      if (removedFecesIds.size > 0) {
        this.naturalFeces = this.naturalFeces.filter((p) => !removedFecesIds.has(p.id));
      }
    }
  }

  private initTerrainMaterial(): void {
    const tex = getProceduralTextures();
    this.terrainMaterial = MaterialCache.getOrCreate(
      'world-terrain-standard',
      () =>
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          map: tex.terrainDiffuse,
          bumpMap: tex.terrainBump,
          bumpScale: 0.42,
          roughnessMap: tex.terrainRoughness,
          roughness: 1.0,
          metalness: 0.0,
          flatShading: true,
        })
    );
  }

  private initSharedMaterials(): void {
    const tex = getProceduralTextures();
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
      jungleLeafInstanced: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: tex.foliageDiffuse,
        bumpMap: tex.foliageBump,
        bumpScale: 0.16,
        emissive: 0x132e15,
        emissiveIntensity: 0.2,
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
        vertexColors: true,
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
      seaRock: new THREE.MeshStandardMaterial({
        color: 0x64707d,
        map: tex.rockDiffuse,
        bumpMap: tex.rockBump,
        bumpScale: 0.3,
        roughness: 0.94,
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

    // Bộ Material dùng chung qua MaterialCache cho toàn bộ bụi quả (không tạo trùng lặp khi tăng 3.5x mật độ)
    this.cachedBushMats = {
      stem: MaterialCache.getOrCreate(
        'bush-shared-stem',
        () =>
          new THREE.MeshStandardMaterial({
            color: 0x6b472a,
            map: tex.barkDiffuse,
            roughness: 0.95,
            metalness: 0.0,
            flatShading: true,
          })
      ),
      lushDark: MaterialCache.getOrCreate(
        'bush-shared-leaf-lush-dark',
        () =>
          new THREE.MeshStandardMaterial({
            color: 0x267c33,
            map: tex.foliageDiffuse,
            bumpMap: tex.foliageBump,
            bumpScale: 0.14,
            roughness: 0.9,
            metalness: 0.0,
            flatShading: true,
            side: THREE.DoubleSide,
          })
      ),
      lushBright: MaterialCache.getOrCreate(
        'bush-shared-leaf-lush-bright',
        () =>
          new THREE.MeshStandardMaterial({
            color: 0x4ca942,
            map: tex.foliageDiffuse,
            bumpMap: tex.foliageBump,
            bumpScale: 0.12,
            roughness: 0.88,
            metalness: 0.0,
            flatShading: true,
            side: THREE.DoubleSide,
          })
      ),
      desertDark: MaterialCache.getOrCreate(
        'bush-shared-leaf-desert-dark',
        () =>
          new THREE.MeshStandardMaterial({
            color: 0x4f7a3a,
            map: tex.foliageDiffuse,
            roughness: 0.92,
            metalness: 0.0,
            flatShading: true,
            side: THREE.DoubleSide,
          })
      ),
      desertBright: MaterialCache.getOrCreate(
        'bush-shared-leaf-desert-bright',
        () =>
          new THREE.MeshStandardMaterial({
            color: 0x769948,
            map: tex.foliageDiffuse,
            roughness: 0.9,
            metalness: 0.0,
            flatShading: true,
            side: THREE.DoubleSide,
          })
      ),
      snowDark: MaterialCache.getOrCreate(
        'bush-shared-leaf-snow-dark',
        () =>
          new THREE.MeshStandardMaterial({
            color: 0x245e52,
            map: tex.foliageDiffuse,
            roughness: 0.91,
            metalness: 0.0,
            flatShading: true,
            side: THREE.DoubleSide,
          })
      ),
      snowBright: MaterialCache.getOrCreate(
        'bush-shared-leaf-snow-bright',
        () =>
          new THREE.MeshStandardMaterial({
            color: 0x3b8672,
            map: tex.foliageDiffuse,
            roughness: 0.89,
            metalness: 0.0,
            flatShading: true,
            side: THREE.DoubleSide,
          })
      ),
      berryRed: MaterialCache.getOrCreate(
        'bush-shared-berry-red',
        () =>
          new THREE.MeshStandardMaterial({
            color: 0xf43f5e,
            emissive: 0x9f1239,
            emissiveIntensity: 0.34,
            roughness: 0.78,
            metalness: 0.0,
            flatShading: true,
          })
      ),
      berryPurple: MaterialCache.getOrCreate(
        'bush-shared-berry-purple',
        () =>
          new THREE.MeshStandardMaterial({
            color: 0xa855f7,
            emissive: 0x6b21a8,
            emissiveIntensity: 0.34,
            roughness: 0.78,
            metalness: 0.0,
            flatShading: true,
          })
      ),
      berryBlue: MaterialCache.getOrCreate(
        'bush-shared-berry-blue',
        () =>
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0369a1,
            emissiveIntensity: 0.36,
            roughness: 0.76,
            metalness: 0.0,
            flatShading: true,
          })
      ),
      berryYellow: MaterialCache.getOrCreate(
        'bush-shared-berry-yellow',
        () =>
          new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xa16207,
            emissiveIntensity: 0.36,
            roughness: 0.78,
            metalness: 0.0,
            flatShading: true,
          })
      ),
    };

    // Thêm hiệu ứng gió đung đưa mượt trên GPU cho tán lá cây (tự tắt ở khoảng cách > 40m từ camera)
    applyCanopyWindSway(this.sharedMats.palmLeaf, this.canopyWindUniform, this.canopyCamPosUniform, 0.11, 'ark-canopy-palm-v2');
    applyCanopyWindSway(this.sharedMats.palmLeafLight, this.canopyWindUniform, this.canopyCamPosUniform, 0.12, 'ark-canopy-palm-l-v2');
    applyCanopyWindSway(this.sharedMats.jungleLeaf, this.canopyWindUniform, this.canopyCamPosUniform, 0.08, 'ark-canopy-jungle-v2');
    applyCanopyWindSway(this.sharedMats.jungleLeafLight, this.canopyWindUniform, this.canopyCamPosUniform, 0.095, 'ark-canopy-jungle-l-v2');
    applyCanopyWindSway(this.sharedMats.jungleLeafInstanced, this.canopyWindUniform, this.canopyCamPosUniform, 0.09, 'ark-canopy-jinst-v2');
    applyCanopyWindSway(this.sharedMats.swampLeaf, this.canopyWindUniform, this.canopyCamPosUniform, 0.075, 'ark-canopy-swamp-v2');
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

  public setFoliageInteractors(interactors: FoliageInteractor[]): void {
    this.foliage.setInteractors(interactors);
  }

  public syncAtmosphere(
    horizonColor: THREE.Color,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    nightFactor: number
  ): void {
    this.water.syncAtmosphere(horizonColor, sunDir, sunColor, nightFactor);
  }

  /** Cụm mây mềm 2 tầng bồng bềnh lặp tuần hoàn vô hạn quanh vị trí người chơi */
  private buildClouds(): void {
    const rand = createSeededRandom(4242);
    this.cloudPuffGeom = createSoftCloudGeometry();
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
    this.cloudMats = [lowCloudMat, highCloudMat];

    const spawnLayer = (
      targetGroup: THREE.Group,
      count: number,
      minY: number,
      maxY: number,
      scaleMult: number,
      mat: THREE.MeshStandardMaterial,
      driftSpeed: number
    ) => {
      for (let i = 0; i < count; i++) {
        const bank = new THREE.Group();
        const puffs = 5 + Math.floor(rand() * 4);
        for (let p = 0; p < puffs; p++) {
          const isCore = p < 2;
          const r = (isCore ? 11 + rand() * 7 : 6.5 + rand() * 6.5) * scaleMult;
          const puff = new THREE.Mesh(this.cloudPuffGeom, mat);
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

        const baseX = (rand() - 0.5) * CLOUD_WRAP_SPAN;
        const baseZ = (rand() - 0.5) * CLOUD_WRAP_SPAN;
        const baseY = minY + rand() * (maxY - minY);
        bank.position.set(baseX, baseY, baseZ);
        bank.rotation.y = rand() * Math.PI * 2;
        targetGroup.add(bank);
        this.cloudBanks.push({
          group: bank,
          baseX,
          baseZ,
          baseY,
          driftSpeedX: driftSpeed * (0.85 + rand() * 0.3),
          driftSpeedZ: driftSpeed * 0.35 * (0.7 + rand() * 0.6),
        });
      }
    };

    spawnLayer(this.cloudLayerLow, 22, 68, 86, 1.0, lowCloudMat, 1.85);
    spawnLayer(this.cloudLayerHigh, 16, 102, 128, 1.35, highCloudMat, 1.1);
    this.group.add(this.cloudLayerLow, this.cloudLayerHigh);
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

  private createResourceNode(
    id: string,
    kind: ResourceNodeKind,
    x: number,
    y: number,
    z: number,
    biome: BiomeId,
    rand: () => number
  ): WorldResourceNode {
    const group = new THREE.Group();
    const isStarter = id.startsWith('starter-');
    let baseScale = 0.9 + rand() * 0.45;

    let name = '';
    let radius = 1;
    let trunkRadius: number | undefined;
    let treeTier: 'small' | 'medium' | 'large' | undefined;
    let maxHp = 100;

    if (kind === 'tree') {
      if (isStarter || biome === 'desert') {
        // Cây khởi đầu bãi biển & xương rồng luôn thuộc nhóm Cây nhỏ (chặt được ngay bằng tay không)
        baseScale = 0.92 + rand() * 0.14;
      } else if (biome === 'beach') {
        baseScale = 0.92 + rand() * 0.56;
      } else {
        baseScale = 0.92 + rand() * 1.05;
      }
      const tierInfo = classifyTreeTier(baseScale);
      treeTier = tierInfo.treeTier;
      trunkRadius = tierInfo.trunkRadius;
      radius = tierInfo.trunkRadius;
      maxHp = tierInfo.maxHp;

      if (biome === 'beach') {
        name = `${tierInfo.tierLabel} • Cây cọ`;
        this.populatePalmTree(group, rand);
      } else if (biome === 'snow') {
        name = `${tierInfo.tierLabel} • Thông tuyết`;
        this.populateSnowPine(group, rand);
      } else if (biome === 'desert') {
        name = `${tierInfo.tierLabel} • Xương rồng`;
        this.populateCactus(group, rand);
      } else if (biome === 'swamp') {
        name = `${tierInfo.tierLabel} • Đước đầm lầy`;
        this.populateMangroveTree(group, rand);
      } else {
        name = `${tierInfo.tierLabel} • Cây rừng`;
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
      name =
        biome === 'desert'
          ? 'Bụi quả chịu hạn'
          : biome === 'snow'
          ? 'Bụi quả dại vùng tuyết'
          : biome === 'jungle' && rand() < 0.35
          ? 'Cây quả nhiệt đới tầm thấp'
          : 'Bụi quả mọng';
      radius = 0.85 * baseScale;
      // Mỗi bụi quả chịu được 3–4 lần hái trước khi biến mất & tự mọc lại sau 30 giây
      maxHp = 80;
      this.populateBushMesh(group, biome, rand);
    }

    const posY = kind === 'fish' ? this.waterLevel - 0.18 : y - 0.15;
    const rotY = rand() * Math.PI * 2;
    group.position.set(x, posY, z);
    group.rotation.y = rotY;
    group.scale.setScalar(kind === 'fish' ? 1 : baseScale);

    // Đĩa Contact Shadow mềm bám sát độ dốc mặt đất dưới gốc cây, tảng đá và bụi quả (xóa cảm giác lơ lửng)
    if (kind !== 'fish') {
      const shadowDia =
        kind === 'tree'
          ? biome === 'desert'
            ? 2.2
            : 4.8
          : kind === 'rock' || kind === 'metal_rock'
          ? 3.4
          : 2.0;
      const shadowMesh = new THREE.Mesh(this.contactShadowGeom, this.contactShadowMat);
      shadowMesh.userData.isContactShadow = true;
      shadowMesh.position.y = 0.22;
      shadowMesh.scale.set(shadowDia, 1, shadowDia);
      const { pitchX, rollZ } = getTerrainSlopeAngles(x, z);
      const cosR = Math.cos(-rotY);
      const sinR = Math.sin(-rotY);
      shadowMesh.rotation.set(
        pitchX * cosR - rollZ * sinR,
        0,
        pitchX * sinR + rollZ * cosR
      );
      group.add(shadowMesh);
    }

    // Gắn resourceNodeId lên toàn bộ mesh thân/tán để Raycast nhận diện chính xác cả thân dưới lẫn tán thấp
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !obj.userData.isContactShadow) {
        obj.userData.resourceNodeId = id;
      }
    });

    return {
      id,
      kind,
      biome,
      name,
      x,
      y: posY,
      z,
      radius,
      ...(trunkRadius !== undefined ? { trunkRadius } : {}),
      ...(treeTier !== undefined ? { treeTier } : {}),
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
  }

  private populatePalmTree(group: THREE.Group, rand: () => number): void {
    const totalH = 5.0 + rand() * 1.6;
    const segments = 6;
    const segH = totalH / segments;
    let curX = 0;
    let curY = 0;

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

    for (let c = 0; c < 4; c++) {
      const ca = (c / 4) * Math.PI * 2 + rand();
      const coco = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.16, 1),
        this.sharedMats.coconut
      );
      coco.position.set(curX + Math.cos(ca) * 0.24, curY - 0.18, Math.sin(ca) * 0.24);
      group.add(coco);
    }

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

        const seg1 = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32 * lengthScale, 0.12 * lengthScale, 1.15 * lengthScale, 4),
          mat
        );
        seg1.scale.set(1.25, 1.0, 0.15);
        seg1.rotation.x = Math.PI / 2 - 0.34;
        seg1.position.set(0, 0.28 * lengthScale, 0.52 * lengthScale);

        const seg2 = new THREE.Mesh(
          new THREE.CylinderGeometry(0.36 * lengthScale, 0.34 * lengthScale, 1.2 * lengthScale, 4),
          mat
        );
        seg2.scale.set(1.3, 1.0, 0.14);
        seg2.rotation.x = Math.PI / 2 + 0.22 + droopBoost * 0.2;
        seg2.position.set(0, 0.26 * lengthScale, 1.56 * lengthScale);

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
    const trunkH = 5.4 + rand() * 2.1;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.68, trunkH, 8),
      this.sharedMats.jungleTrunk
    );
    trunk.position.y = trunkH * 0.5;
    group.add(trunk);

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

    const tier1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.85, 0), this.sharedMats.jungleLeaf);
    tier1.position.set(0, trunkH + 0.15, 0);
    tier1.scale.set(1.36, 0.66, 1.32);
    tier1.rotation.y = rand() * Math.PI;
    group.add(tier1);

    const tier2 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.15, 0), this.sharedMats.jungleLeafLight);
    tier2.position.set(0.95, trunkH + 1.15, 0.55);
    tier2.scale.set(1.25, 0.68, 1.22);
    tier2.rotation.y = rand() * Math.PI;
    group.add(tier2);

    const tier3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9, 0), this.sharedMats.jungleLeaf);
    tier3.position.set(-0.85, trunkH + 1.55, -0.55);
    tier3.scale.set(1.22, 0.66, 1.18);
    tier3.rotation.y = rand() * Math.PI;
    group.add(tier3);

    const tier4 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.42, 0), this.sharedMats.jungleLeafLight);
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

    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), this.sharedMats.jungleLeaf);
    crown1.position.y = h + 0.55;
    crown1.scale.set(1.38, 0.64, 1.28);
    group.add(crown1);

    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 0), this.sharedMats.mossCap);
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

    if (biome === 'snow') {
      const snowCap = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 0), this.sharedMats.snowCap);
      snowCap.position.set(0, 0.68 + mainScaleY * 0.6, 0);
      snowCap.scale.set(1.14, 0.34, 0.98);
      group.add(snowCap);
    } else if (biome === 'jungle' || biome === 'swamp' || (biome === 'beach' && rand() > 0.3)) {
      const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 0), this.sharedMats.mossCap);
      moss.position.set(0.05, 0.66 + mainScaleY * 0.58, -0.04);
      moss.scale.set(1.1, 0.3, 0.95);
      group.add(moss);
    }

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

  private populateBushMesh(group: THREE.Group, biome: BiomeId, rand: () => number): void {
    const bm = this.cachedBushMats;
    const leafDark =
      biome === 'desert' ? bm.desertDark : biome === 'snow' ? bm.snowDark : bm.lushDark;
    const leafBright =
      biome === 'desert' ? bm.desertBright : biome === 'snow' ? bm.snowBright : bm.lushBright;

    const stem = new THREE.Mesh(this.sharedBushStemGeom, bm.stem);
    stem.position.y = 0.19;
    stem.castShadow = false;
    group.add(stem);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const leaf = new THREE.Mesh(
        this.sharedLeafFrondGeom,
        i % 2 === 0 ? leafDark : leafBright
      );
      leaf.position.set(Math.cos(a) * 0.08, 0.26 + rand() * 0.08, Math.sin(a) * 0.08);
      leaf.rotation.set(0.06 + rand() * 0.14, a, (rand() - 0.5) * 0.2);
      const s = 1.12 + rand() * 0.28;
      leaf.scale.set(s * 1.18, s * 1.08, s * 1.18);
      leaf.castShadow = false;
      group.add(leaf);
    }

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.45 + rand() * 0.25;
      const leaf = new THREE.Mesh(
        this.sharedLeafFrondGeom,
        i === 0 ? leafBright : leafDark
      );
      leaf.position.set(0, 0.42 + rand() * 0.08, 0);
      leaf.rotation.set(-0.26 - rand() * 0.16, a, (rand() - 0.5) * 0.18);
      const s = 0.92 + rand() * 0.24;
      leaf.scale.set(s * 1.14, s * 1.05, s * 1.05);
      leaf.castShadow = false;
      group.add(leaf);
    }

    // Gắn 14 cụm quả tươi sáng (Đỏ, Tím, Xanh lam, Vàng) nhô rõ trên tán lá để dễ nhận diện từ xa
    const berryPalette = [bm.berryRed, bm.berryPurple, bm.berryBlue, bm.berryYellow];
    const primaryIdx =
      biome === 'snow'
        ? 2
        : biome === 'desert'
        ? 3
        : Math.floor(rand() * 4);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rand() * 0.3;
      const isCrownCluster = i >= 9;
      const r = isCrownCluster ? 0.14 + rand() * 0.34 : 0.36 + rand() * 0.48;
      const mat =
        i % 4 === 0
          ? berryPalette[(primaryIdx + 3) % 4]
          : i % 3 === 0
          ? berryPalette[(primaryIdx + 2) % 4]
          : i % 2 === 0
          ? berryPalette[(primaryIdx + 1) % 4]
          : berryPalette[primaryIdx];
      const berry = new THREE.Mesh(this.sharedBerryGeom, mat);
      berry.position.set(
        Math.cos(a) * r,
        isCrownCluster ? 0.64 + rand() * 0.18 : 0.46 + (1 - r / 0.95) * 0.22 + (rand() - 0.5) * 0.06,
        Math.sin(a) * r
      );
      berry.scale.setScalar(0.95 + rand() * 0.38);
      berry.castShadow = false;
      group.add(berry);
    }
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    this.cullRadius =
      quality === 'high'
        ? this.isMobileDevice
          ? 145
          : 185
        : quality === 'medium'
        ? this.isMobileDevice
          ? 125
          : 145
        : this.isMobileDevice
        ? 92
        : 108;

    this.water.applyQuality(quality);
    this.chunkManager.applyQuality(quality);
    this.foliage.applyQuality(quality);
  }

  /**
   * Xử lý va chạm với cây/đá & thân cây rừng nền trong các chunk đang tải — KHÔNG còn giới hạn biên bản đồ!
   */
  public resolveCollisions(position: THREE.Vector3, playerRadius: number): void {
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

  /**
   * Di chuyển có trượt dọc vật cản (Sliding Collision) cho khủng long & thú cưỡi:
   * - Chỉ xét thân cây cỡ vừa/lớn (`treeTier !== 'small'`) và tảng đá (`rock`, `metal_rock`);
   *   bỏ qua bụi quả, cỏ nhỏ và cây non.
   * - Khi chạm mép vật cản, chiếu vector bước đi lên tiếp tuyến (`slideVector`) để lách mượt quanh vật cản thay vì đứng khựng!
   */
  public resolveDinoSlidingStep(
    position: THREE.Vector3,
    stepX: number,
    stepZ: number,
    dinoRadius: number
  ): void {
    const effDinoR = Math.min(2.1, Math.max(0.55, dinoRadius * 0.44));
    let nextX = position.x + stepX;
    let nextZ = position.z + stepZ;

    const nearby = this.queryNearbyResources(nextX, nextZ, effDinoR + 3.6);
    let sx = stepX;
    let sz = stepZ;

    for (let i = 0; i < nearby.length; i++) {
      const node = nearby[i];
      if (node.depleted) continue;
      if (node.kind === 'bush' || node.kind === 'fish') continue;
      if (node.kind === 'tree' && node.treeTier === 'small') continue;

      const obsR =
        node.kind === 'tree'
          ? Math.min(1.45, (node.trunkRadius ?? node.radius) * 0.85)
          : Math.min(1.65, node.radius * 0.85);
      const minDist = obsR + effDinoR;
      const dx = nextX - node.x;
      const dz = nextZ - node.z;
      const distSq = dx * dx + dz * dz;

      if (distSq < minDist * minDist) {
        const dist = distSq > 0.0001 ? Math.sqrt(distSq) : 0.01;
        const nx = distSq > 0.0001 ? dx / dist : 1;
        const nz = distSq > 0.0001 ? dz / dist : 0;

        // Loại bỏ thành phần đâm thẳng vào vật cản -> giữ thành phần trượt dọc tiếp tuyến (slideVector)
        const intoDot = sx * nx + sz * nz;
        if (intoDot < 0) {
          sx -= nx * intoDot;
          sz -= nz * intoDot;
        }
        nextX = position.x + sx;
        nextZ = position.z + sz;

        // Đẩy nhẹ ra khỏi mép nếu vẫn hơi lún vào thân cây/đá
        const pdx = nextX - node.x;
        const pdz = nextZ - node.z;
        const pDistSq = pdx * pdx + pdz * pdz;
        if (pDistSq < minDist * minDist && pDistSq > 0.0001) {
          const pDist = Math.sqrt(pDistSq);
          const push = (minDist - pDist) * 0.85;
          nextX += (pdx / pDist) * push;
          nextZ += (pdz / pDist) * push;
        }
      }
    }

    position.x = nextX;
    position.z = nextZ;
  }

  /**
   * Bộ dò tài nguyên 2 lớp (Raycast lên cả Mesh đơn & InstancedMesh cây vừa/lớn + Proximity Cone Fallback)
   * luôn trừ `trunkRadius` khi tính tầm với để đứng sát thân cây lớn vẫn chặt được ngay!
   */
  public findTargetResource(
    cameraPos: THREE.Vector3,
    cameraForward: THREE.Vector3,
    playerPos: THREE.Vector3,
    maxReach = 4.6
  ): WorldResourceNode | null {
    const nearby = this.queryNearbyResources(playerPos.x, playerPos.z, maxReach + 6.5);

    // Lớp 1: Raycast trực tiếp vào thân & tán thấp của cây đơn + InstancedMesh cây rừng vừa/lớn
    const rayCandidates: THREE.Object3D[] = [];
    for (let i = 0; i < nearby.length; i++) {
      const node = nearby[i];
      if (node.depleted || node.isInstancedTree || !node.group.visible) continue;
      const trunkR = node.trunkRadius ?? node.radius;
      const edgeDist = Math.hypot(playerPos.x - node.x, playerPos.z - node.z) - trunkR;
      if (edgeDist > maxReach + 0.6) continue;
      rayCandidates.push(node.group);
    }

    const pCx = worldToChunkCoord(playerPos.x);
    const pCz = worldToChunkCoord(playerPos.z);
    for (let dcx = -1; dcx <= 1; dcx++) {
      for (let dcz = -1; dcz <= 1; dcz++) {
        const meshes = this.chunkInteractableMeshes.get(`${pCx + dcx},${pCz + dcz}`);
        if (!meshes) continue;
        for (let m = 0; m < meshes.length; m++) {
          rayCandidates.push(meshes[m]);
        }
      }
    }

    if (rayCandidates.length > 0) {
      this.raycaster.set(cameraPos, cameraForward);
      this.raycaster.near = 0.05;
      this.raycaster.far = maxReach + 12;
      const hits = this.raycaster.intersectObjects(rayCandidates, true);
      for (let h = 0; h < hits.length; h++) {
        const hit = hits[h];
        if (hit.object.userData.isContactShadow) continue;

        let nodeId: string | undefined;
        if (hit.object instanceof THREE.InstancedMesh && hit.instanceId !== undefined) {
          const mapArr = hit.object.userData.instanceToNodeId as string[] | undefined;
          nodeId = mapArr?.[hit.instanceId];
        } else {
          let obj: THREE.Object3D | null = hit.object;
          while (obj) {
            if (typeof obj.userData.resourceNodeId === 'string') {
              nodeId = obj.userData.resourceNodeId;
              break;
            }
            obj = obj.parent;
          }
        }

        if (!nodeId) continue;
        const node = this.resourceById.get(nodeId);
        if (!node || node.depleted) continue;

        const trunkR = node.trunkRadius ?? node.radius;
        const edgeDist = Math.hypot(playerPos.x - node.x, playerPos.z - node.z) - trunkR;
        if (edgeDist <= maxReach) {
          return node;
        }
      }
    }

    // Lớp 2: Proximity Cone Check (có bù góc bề ngang thân cây lớn & tính khoảng cách từ mép thân cây)
    let bestNode: WorldResourceNode | null = null;
    let bestScore = Infinity;
    const toCenter = this.tmpVec;

    for (let i = 0; i < nearby.length; i++) {
      const node = nearby[i];
      if (node.depleted) continue;

      const trunkR = node.trunkRadius ?? node.radius;
      const playerDist = Math.hypot(playerPos.x - node.x, playerPos.z - node.z);
      const edgeDist = playerDist - trunkR;
      if (edgeDist > maxReach) continue;

      const sampleHeights =
        node.kind === 'tree'
          ? [1.5, 2.9]
          : [
              node.kind === 'rock' || node.kind === 'metal_rock'
                ? 0.85
                : node.kind === 'fish'
                ? 0.25
                : 0.6,
            ];

      let bestDot = -1;
      let bestCamDist = Infinity;
      for (let s = 0; s < sampleHeights.length; s++) {
        toCenter.set(
          node.x - cameraPos.x,
          node.y + sampleHeights[s] - cameraPos.y,
          node.z - cameraPos.z
        );
        const camDist = toCenter.length();
        if (camDist < 0.01) continue;
        toCenter.divideScalar(camDist);
        const d = toCenter.dot(cameraForward);
        if (d > bestDot) {
          bestDot = d;
          bestCamDist = camDist;
        }
      }

      // Nới góc nón theo bán kính thân cây thực tế để nhìn vào bất kỳ mép thân cây lớn nào cũng bắt chuẩn
      const angularHalfWidth = Math.atan2(trunkR * 1.15, Math.max(1.2, bestCamDist));
      const minDot = Math.min(0.84, Math.cos(Math.min(0.85, 0.54 + angularHalfWidth)));
      if (bestDot < minDot) continue;

      const anglePenalty = (1 - bestDot) * 14;
      const score = Math.max(0, edgeDist) + anglePenalty;
      if (score < bestScore) {
        bestScore = score;
        bestNode = node;
      }
    }

    return bestNode;
  }

  /** Rung cực nhẹ khi gõ tay không vào cây vừa/lớn (0 sát thương, không rơi mảnh gỗ) */
  public nudgeResourceKnock(node: WorldResourceNode): void {
    if (node.depleted) return;
    node.shakeTimer = Math.max(node.shakeTimer, 0.14);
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
      const hitDamage = node.kind === 'bush' ? 25 : 45;
      const baseGains = this.hitResource(node, hitDamage, preferredTool, 1);
      const boosted: Partial<Record<ResourceItemKey, number>> = {};

      const isBerryHarvester =
        mountSpecies === 'parasaur' ||
        mountSpecies === 'trike' ||
        mountSpecies === 'moschops' ||
        mountSpecies === 'giant_bison' ||
        mountSpecies === 'stegosaurus' ||
        mountSpecies === 'brontosaurus' ||
        mountSpecies === 'titanosaur' ||
        mountSpecies === 'therizinosaurus';

      (Object.keys(baseGains) as ResourceItemKey[]).forEach((key) => {
        const v = baseGains[key] ?? 0;
        if (v <= 0) return;

        let mult = yieldMultiplier;
        const isFruitKey =
          key === 'berry' ||
          key === 'narcoberry' ||
          key === 'stimberry' ||
          key === 'tropical_fruit';

        if (node.kind === 'bush' && isBerryHarvester && isFruitKey) {
          // Thú cưỡi hái quả chuyên dụng nhân 2.5x – 3x sản lượng hoa quả!
          mult =
            mountSpecies === 'stegosaurus' ||
            mountSpecies === 'brontosaurus' ||
            mountSpecies === 'titanosaur' ||
            mountSpecies === 'therizinosaurus'
              ? 3.0
              : mountSpecies === 'trike' || mountSpecies === 'giant_bison'
              ? 2.8
              : 2.5;
        } else if (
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
          (key === 'wood' || key === 'fiber' || key === 'thatch')
        ) {
          mult = Math.max(4, yieldMultiplier);
        }
        boosted[key] = Math.max(1, Math.round(v * mult));
      });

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

    // Đảm bảo mỗi bụi quả luôn chịu được 3–4 lần hái trước khi biến mất
    const appliedDamage = node.kind === 'bush' ? Math.min(damage, 26) : damage;
    node.hp = Math.max(0, node.hp - appliedDamage);
    node.shakeTimer = 0.28;
    this.spawnHitParticles(node);

    const harvestMult = useGameStore.getState().settings.multipliers.harvestRate;
    const randInt = (min: number, max: number) =>
      Math.floor(Math.random() * (max - min + 1)) + min;
    const scaleYield = (base: number) =>
      Math.max(1, Math.round(base * (0.85 + 0.15 * meleeMultiplier) * harvestMult));

    let gains: Partial<Record<ResourceItemKey, number>>;

    if (node.kind === 'tree') {
      const tierYieldMult =
        node.treeTier === 'large' ? 1.45 : node.treeTier === 'medium' ? 1.2 : 1.0;
      if (node.biome === 'desert') {
        const mult = toolId === 'metal_hatchet' || toolId === 'metal_pick' ? 2.2 : 1;
        gains = {
          fiber: scaleYield(Math.round(randInt(3, 5) * mult)),
          thatch: scaleYield(Math.round(randInt(3, 6) * mult)),
          wood: scaleYield(Math.round(randInt(1, 2) * mult)),
        };
      } else if (toolId === 'metal_hatchet') {
        // Rìu Kim Loại: thu hoạch gấp 4x Gỗ so với tay không!
        gains = {
          wood: scaleYield(Math.round(randInt(5, 8) * tierYieldMult)),
          thatch: scaleYield(Math.round(randInt(2, 4) * tierYieldMult)),
        };
      } else if (toolId === 'metal_pick') {
        gains = {
          wood: scaleYield(Math.round(randInt(2, 3) * tierYieldMult)),
          thatch: scaleYield(Math.round(randInt(5, 8) * 2.2 * tierYieldMult)),
        };
      } else if (toolId === 'stone_hatchet') {
        // Rìu Đá: thu hoạch gấp 2x Gỗ so với tay không!
        gains = {
          wood: scaleYield(Math.round(randInt(3, 4) * tierYieldMult)),
          thatch: scaleYield(Math.round(randInt(1, 3) * tierYieldMult)),
        };
      } else if (toolId === 'stone_pick') {
        gains = {
          wood: scaleYield(randInt(1, 2)),
          thatch: scaleYield(randInt(5, 8)),
        };
      } else {
        // Tay không (chỉ chặt được Cây nhỏ): rơi 2–4 Rơm + 1–2 Gỗ
        gains = {
          thatch: scaleYield(randInt(2, 4)),
          wood: scaleYield(randInt(1, 2)),
        };
      }
      // Chặt/lắc Cây cọ (dừa) Bãi biển luôn rơi Dừa & Trái cây nhiệt đới; Cây rừng rậm có 35% tỉ lệ rơi thêm
      if (node.biome === 'beach') {
        gains.tropical_fruit = scaleYield(randInt(1, 2));
      } else if (node.biome === 'jungle' && Math.random() < 0.35) {
        gains.tropical_fruit = scaleYield(1);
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
      // Hái bụi quả: 3–6 Quả mọng, 1–3 Quả gây mê, 1–2 Quả kích thích, 2–4 Sợi (+ Trái cây nhiệt đới ở Rừng rậm)
      const fiberBase = randInt(2, 4);
      const fiberYield =
        toolId === 'metal_sickle' ? scaleYield(fiberBase * 5) : scaleYield(fiberBase);
      const tropicalDrop =
        node.biome === 'jungle' && Math.random() < 0.4 ? scaleYield(randInt(1, 2)) : 0;
      gains = {
        berry: scaleYield(randInt(3, 6)),
        narcoberry: scaleYield(randInt(1, 3)),
        stimberry: scaleYield(randInt(1, 2)),
        fiber: fiberYield,
        ...(tropicalDrop > 0 ? { tropical_fruit: tropicalDrop } : {}),
      };
    }

    const respawnSec = node.kind === 'bush' ? BUSH_RESPAWN_SECONDS : RESPAWN_SECONDS;
    if (node.hp <= 0) {
      node.depleted = true;
      node.respawnTimer = respawnSec;
      if (node.isInstancedTree) {
        this.applyInstancedTreeVisual(node, 0);
      } else {
        node.group.visible = false;
      }
      this.depletedTimers.set(node.id, respawnSec);
    }

    this.onResourceHit?.(node.id, appliedDamage, node.depleted);
    return gains;
  }

  public getResourceById(id: string): WorldResourceNode | undefined {
    return this.resourceById.get(id);
  }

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

  public triggerBushForageShake(bushId: string, cooldownSec = 15): boolean {
    const node = this.resourceById.get(bushId);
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
    return Array.from(this.depletedTimers.keys());
  }

  /** Tìm bãi phân tự nhiên gần nhất (ưu tiên bãi đang nằm trong hướng nhìn nếu có camPos/lookDir) */
  public findNearestNaturalFeces(
    pos: THREE.Vector3,
    maxDist = 3.5,
    camPos?: THREE.Vector3,
    lookDir?: THREE.Vector3
  ): PoopHint | null {
    let best: PoopHint | null = null;
    let bestScore = Infinity;
    const maxSq = maxDist * maxDist;
    for (let i = 0; i < this.naturalFeces.length; i++) {
      const p = this.naturalFeces[i];
      if (p.collected) continue;
      const dx = p.x - pos.x;
      const dz = p.z - pos.z;
      const dy = p.y - pos.y;
      const dSq = dx * dx + dz * dz;
      if (dSq > maxSq || Math.abs(dy) > 2.6) continue;
      const dist = Math.sqrt(dSq);
      let score = dist;
      if (camPos && lookDir) {
        const vx = p.x - camPos.x;
        const vy = p.y + 0.22 - camPos.y;
        const vz = p.z - camPos.z;
        const vLen = Math.hypot(vx, vy, vz) || 1;
        const dot = (vx * lookDir.x + vy * lookDir.y + vz * lookDir.z) / vLen;
        if (dot > 0.78) {
          score -= 1.25 * dot;
        }
      }
      if (score < bestScore) {
        bestScore = score;
        best = { id: p.id, distance: Number(dist.toFixed(1)) };
      }
    }
    return best;
  }

  /** Nhặt 1 bãi phân tự nhiên -> ẩn đi và tự mọc lại sau 100 giây, đồng thời đồng bộ Co-op */
  public collectNaturalFeces(
    fecesId: string,
    emitNet = true
  ): { ok: boolean; x: number; y: number; z: number } {
    const pile = this.naturalFecesById.get(fecesId);
    if (!pile || pile.collected) {
      return { ok: false, x: 0, y: 0, z: 0 };
    }
    const respawnSec = 100;
    pile.collected = true;
    pile.respawnTimer = respawnSec;
    pile.mesh.visible = false;
    this.collectedFecesTimers.set(pile.id, respawnSec);
    if (emitNet) {
      this.onFecesChanged?.(pile.id, true, respawnSec);
    }
    return { ok: true, x: pile.x, y: pile.y + 0.12, z: pile.z };
  }

  /** Thu thập tọa độ các bãi phân tự nhiên đang hiển thị trong bán kính 18m để hiển thị 2 đốm hạt bay vòng */
  public collectNearbyNaturalFecesPositions(
    focusPos: THREE.Vector3,
    maxRadius: number,
    out: FecesFlyAnchor[]
  ): void {
    const maxSq = maxRadius * maxRadius;
    for (let i = 0; i < this.naturalFeces.length; i++) {
      const p = this.naturalFeces[i];
      if (p.collected || !p.mesh.visible) continue;
      const dx = p.x - focusPos.x;
      const dz = p.z - focusPos.z;
      if (dx * dx + dz * dz <= maxSq) {
        out.push({ x: p.x, y: p.y, z: p.z, phase: p.phase });
      }
    }
  }

  public getCollectedFecesState(): Array<{ id: string; respawnSec: number }> {
    const out: Array<{ id: string; respawnSec: number }> = [];
    for (const [id, rem] of this.collectedFecesTimers.entries()) {
      if (rem > 0) {
        out.push({ id, respawnSec: Number(rem.toFixed(1)) });
      }
    }
    return out;
  }

  public applyCollectedFecesState(entries: Array<{ id: string; respawnSec: number }>): void {
    this.collectedFecesTimers.clear();
    for (let i = 0; i < this.naturalFeces.length; i++) {
      const p = this.naturalFeces[i];
      p.collected = false;
      p.respawnTimer = 0;
      p.mesh.visible = true;
    }
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const rem = Math.max(1, e.respawnSec);
      this.collectedFecesTimers.set(e.id, rem);
      const pile = this.naturalFecesById.get(e.id);
      if (pile) {
        pile.collected = true;
        pile.respawnTimer = rem;
        pile.mesh.visible = false;
      }
    }
  }

  public applyRemoteFecesChange(fecesId: string, collected: boolean, respawnSec: number): void {
    const pile = this.naturalFecesById.get(fecesId);
    if (collected) {
      const rem = Math.max(1, respawnSec || 100);
      this.collectedFecesTimers.set(fecesId, rem);
      if (pile) {
        pile.collected = true;
        pile.respawnTimer = rem;
        pile.mesh.visible = false;
      }
    } else {
      this.collectedFecesTimers.delete(fecesId);
      if (pile) {
        pile.collected = false;
        pile.respawnTimer = 0;
        pile.mesh.visible = true;
      }
    }
  }

  public applyDepletedResourceIds(ids: string[]): void {
    this.depletedTimers.clear();
    for (const id of ids) {
      this.depletedTimers.set(id, RESPAWN_SECONDS);
      const node = this.resourceById.get(id);
      if (node) {
        node.hp = 0;
        node.depleted = true;
        node.respawnTimer = RESPAWN_SECONDS;
        if (node.isInstancedTree) {
          this.applyInstancedTreeVisual(node, 0);
        } else {
          node.group.visible = false;
        }
      }
    }
  }

  public applyRemoteResourceHit(resourceId: string, damage: number, depleted: boolean): void {
    if (depleted) {
      this.depletedTimers.set(resourceId, RESPAWN_SECONDS);
    }
    const node = this.resourceById.get(resourceId);
    if (!node) return;
    node.hp = Math.max(0, node.hp - damage);
    node.shakeTimer = 0.25;
    if (node.isInstancedTree || node.group.visible) {
      this.spawnHitParticles(node);
    }
    if (depleted || node.hp <= 0) {
      const rSec = node.kind === 'bush' ? BUSH_RESPAWN_SECONDS : RESPAWN_SECONDS;
      node.hp = 0;
      node.depleted = true;
      node.respawnTimer = rSec;
      if (node.isInstancedTree) {
        this.applyInstancedTreeVisual(node, 0);
      } else {
        node.group.visible = false;
      }
      this.depletedTimers.set(resourceId, rSec);
    }
  }

  /**
   * Càn quét phá hủy tức thì Cây cối (small/medium/large) & Tảng đá (rock/metal_rock) trong vùng `trampleRadius`
   * của Giganotosaurus (4.5m) và Titanosaur (7.0m):
   * - Chỉ duyệt tài nguyên trong chunk hiện tại & các chunk kề sát qua `ChunkManager.forEachNearbyChunkResources`.
   * - Đưa HP về 0, ẩn instance trên InstancedMesh, đặt hẹn giờ tự mọc lại sau 45–60 giây.
   * - Thú đã thuần (`includeLoot = true`): trả về tài nguyên để nạp thẳng vào túi đồ thú; thú hoang: 0 vật phẩm rơi.
   */
  public trampleResourcesInRadius(
    center: THREE.Vector3,
    radius: number,
    includeLoot: boolean,
    playerPos: THREE.Vector3
  ): {
    destroyedIds: string[];
    destroyedPoints: Array<{ x: number; y: number; z: number; kind: 'tree' | 'rock' | 'metal_rock'; biome: BiomeId }>;
    gains: Partial<Record<ResourceItemKey, number>>;
  } {
    const destroyedIds: string[] = [];
    const destroyedPoints: Array<{
      x: number;
      y: number;
      z: number;
      kind: 'tree' | 'rock' | 'metal_rock';
      biome: BiomeId;
    }> = [];
    const gains: Partial<Record<ResourceItemKey, number>> = {};

    const harvestMult = includeLoot ? useGameStore.getState().settings.multipliers.harvestRate : 0;
    const randInt = (min: number, max: number) =>
      Math.floor(Math.random() * (max - min + 1)) + min;

    let playedTreeSound = false;
    let playedRockSound = false;

    this.chunkManager.forEachNearbyChunkResources(center.x, center.z, radius + 3.5, (node) => {
      if (node.depleted) return;
      if (node.kind !== 'tree' && node.kind !== 'rock' && node.kind !== 'metal_rock') return;

      const dx = node.x - center.x;
      const dz = node.z - center.z;
      const reach = radius + (node.trunkRadius ?? node.radius);
      if (dx * dx + dz * dz > reach * reach) return;

      // 1. Phá hủy ngay lập tức & hẹn giờ tự mọc lại sau 45–60 giây
      const respawnSec = 45 + Math.random() * 15;
      node.hp = 0;
      node.depleted = true;
      node.respawnTimer = respawnSec;
      if (node.isInstancedTree) {
        this.applyInstancedTreeVisual(node, 0);
      } else {
        node.group.visible = false;
      }
      this.depletedTimers.set(node.id, respawnSec);
      destroyedIds.push(node.id);
      destroyedPoints.push({
        x: node.x,
        y: node.y,
        z: node.z,
        kind: node.kind,
        biome: node.biome,
      });

      // 2. Hiệu ứng vỡ vụn + âm thanh chỉ khi người chơi đứng gần (< 50 đơn vị)
      const distPlayer = Math.hypot(node.x - playerPos.x, node.z - playerPos.z);
      if (distPlayer < 50) {
        this.spawnHitParticles(node);
        if (node.kind === 'tree' && !playedTreeSound) {
          playedTreeSound = true;
          soundManager.playTrampleBreak('tree', { x: node.x, y: node.y + 1.5, z: node.z });
        } else if (node.kind !== 'tree' && !playedRockSound) {
          playedRockSound = true;
          soundManager.playTrampleBreak('rock', { x: node.x, y: node.y + 1.0, z: node.z });
        }
      }

      // 3. Thu hoạch thông minh cho Giga / Titanosaur đã thuần hóa (thú hoang KHÔNG sinh loot!)
      if (includeLoot) {
        const scale = (base: number) => Math.max(1, Math.round(base * harvestMult));
        if (node.kind === 'tree') {
          const tierMult = node.treeTier === 'large' ? 1.6 : node.treeTier === 'medium' ? 1.25 : 1.0;
          gains.wood = (gains.wood ?? 0) + scale(Math.round(randInt(4, 7) * tierMult));
          gains.thatch = (gains.thatch ?? 0) + scale(Math.round(randInt(3, 6) * tierMult));
        } else if (node.kind === 'rock') {
          gains.stone = (gains.stone ?? 0) + scale(randInt(5, 9));
          gains.flint = (gains.flint ?? 0) + scale(randInt(2, 5));
        } else {
          gains.metal = (gains.metal ?? 0) + scale(randInt(3, 6));
          gains.stone = (gains.stone ?? 0) + scale(randInt(3, 6));
          gains.flint = (gains.flint ?? 0) + scale(randInt(2, 4));
        }
      }
    });

    if (destroyedIds.length > 0) {
      this.onResourcesTrampled?.(destroyedIds);
    }

    return { destroyedIds, destroyedPoints, gains };
  }

  /** Đồng bộ hàng loạt danh sách ID cây/đá bị Giga/Titanosaur càn quét từ máy Host sang Client Co-op */
  public applyRemoteTrampledResources(resourceIds: string[], playerPos?: THREE.Vector3): void {
    let playedTree = false;
    let playedRock = false;
    for (let i = 0; i < resourceIds.length; i++) {
      const resourceId = resourceIds[i];
      const respawnSec = 45 + Math.random() * 15;
      this.depletedTimers.set(resourceId, respawnSec);
      const node = this.resourceById.get(resourceId);
      if (!node || node.depleted) continue;
      node.hp = 0;
      node.depleted = true;
      node.respawnTimer = respawnSec;
      if (node.isInstancedTree) {
        this.applyInstancedTreeVisual(node, 0);
      } else {
        node.group.visible = false;
      }
      if (playerPos) {
        const dist = Math.hypot(node.x - playerPos.x, node.z - playerPos.z);
        if (dist < 50) {
          this.spawnHitParticles(node);
          if (node.kind === 'tree' && !playedTree) {
            playedTree = true;
            soundManager.playTrampleBreak('tree', { x: node.x, y: node.y + 1.5, z: node.z });
          } else if (node.kind !== 'tree' && !playedRock) {
            playedRock = true;
            soundManager.playTrampleBreak('rock', { x: node.x, y: node.y + 1.0, z: node.z });
          }
        }
      }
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

    const count = this.quality === 'high' ? 6 : this.quality === 'medium' ? 4 : 3;
    const colorHex = colorMap[node.kind];
    const mat = MaterialCache.getOrCreate(
      `world-hit-particle-${colorHex}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: colorHex,
          roughness: 0.9,
          flatShading: true,
        })
    );

    const baseY = node.y + (node.kind === 'tree' ? 1.6 : 0.7);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeometry, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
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

  public update(
    dt: number,
    elapsed: number,
    focusPos: THREE.Vector3,
    cameraPos?: THREE.Vector3
  ): void {
    const fx = focusPos.x;
    const fz = focusPos.z;
    const camPos = cameraPos ?? focusPos;

    // 1. Streaming Chunk Động quanh người chơi (tự giải phóng chunk cũ, không rò rỉ bộ nhớ)
    this.chunkManager.update(fx, fz);

    // 2. Gió đung đưa tán cây (ngắt sau 40m từ camera) & Mặt đại dương thế hệ mới
    this.canopyWindUniform.value = elapsed;
    this.canopyCamPosUniform.value.copy(camPos);
    this.water.update(elapsed, focusPos);

    // 3. Mây bầu trời trôi chậm và lặp tuần hoàn vô hạn quanh người chơi
    for (let i = 0; i < this.cloudBanks.length; i++) {
      const cb = this.cloudBanks[i];
      const wx = wrapAround(cb.baseX + elapsed * cb.driftSpeedX, fx, CLOUD_WRAP_SPAN);
      const wz = wrapAround(cb.baseZ + elapsed * cb.driftSpeedZ, fz, CLOUD_WRAP_SPAN);
      cb.group.position.set(wx, cb.baseY, wz);
    }

    // 5. Thảm cỏ & dương xỉ tiền sử InstancedMesh tự tái tạo vô hạn quanh người chơi (ẩn ngoài 65m PC / 45m Mobile)
    this.foliage.update(elapsed, focusPos, camPos);

    // 6. Đếm ngược hồi sinh tài nguyên & bãi phân tự nhiên (100s) cho cả các chunk đã unload
    for (const [id, rem] of this.depletedTimers.entries()) {
      const next = rem - dt;
      if (next <= 0) {
        this.depletedTimers.delete(id);
      } else {
        this.depletedTimers.set(id, next);
      }
    }
    for (const [id, rem] of this.collectedFecesTimers.entries()) {
      const next = rem - dt;
      if (next <= 0) {
        this.collectedFecesTimers.delete(id);
      } else {
        this.collectedFecesTimers.set(id, next);
      }
    }

    // 6b. Cập nhật hồi phục 100s & Distance Culling cho các bãi phân tự nhiên đang tải
    const detailCullEarly = this.isMobileDevice ? 45 : 65;
    const detailCullEarlySq = detailCullEarly * detailCullEarly;
    for (let i = 0; i < this.naturalFeces.length; i++) {
      const pile = this.naturalFeces[i];
      if (pile.collected) {
        pile.respawnTimer -= dt;
        if (pile.respawnTimer <= 0) {
          pile.collected = false;
          pile.respawnTimer = 0;
          this.collectedFecesTimers.delete(pile.id);
          const dx = pile.x - fx;
          const dz = pile.z - fz;
          pile.mesh.visible = dx * dx + dz * dz <= detailCullEarlySq;
          this.onFecesChanged?.(pile.id, false, 0);
        }
        continue;
      }
      const dx = pile.x - fx;
      const dz = pile.z - fz;
      const inRange = dx * dx + dz * dz <= detailCullEarlySq;
      if (pile.mesh.visible !== inRange) {
        pile.mesh.visible = inRange;
      }
    }

    // 7. Distance Culling, hồi sinh & hoạt ảnh cho các tài nguyên đang tải
    // Ẩn bụi quả & đàn cá ở cự ly gần hơn (65m PC / 45m Mobile) để giảm mạnh overdraw chi tiết nhỏ
    const cullSq = this.cullRadius * this.cullRadius;
    const detailCull = this.isMobileDevice ? 45 : 65;
    const detailCullSq = detailCull * detailCull;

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
          if (node.isInstancedTree) {
            this.applyInstancedTreeVisual(node, 0.05);
          } else {
            node.group.scale.setScalar(node.baseScale * 0.05);
          }
          this.depletedTimers.delete(node.id);
        }
        continue;
      }

      if (node.isInstancedTree) {
        let needsInstUpdate = false;
        let tiltZ = 0;
        let tiltX = 0;
        if (node.respawnAnim < 1) {
          node.respawnAnim = Math.min(1, node.respawnAnim + dt * 2.2);
          needsInstUpdate = true;
        }
        if (node.shakeTimer > 0) {
          node.shakeTimer = Math.max(0, node.shakeTimer - dt);
          const amp = (node.shakeTimer / 0.28) * 0.09;
          tiltZ = Math.sin(node.shakeTimer * 62) * amp;
          tiltX = Math.cos(node.shakeTimer * 48) * amp * 0.6;
          needsInstUpdate = true;
        }
        if (needsInstUpdate) {
          this.applyInstancedTreeVisual(node, node.respawnAnim, tiltZ, tiltX);
        }
        continue;
      }

      const dx = node.x - fx;
      const dz = node.z - fz;
      const maxDistSq = node.kind === 'bush' || node.kind === 'fish' ? detailCullSq : cullSq;
      const inRange = dx * dx + dz * dz <= maxDistSq;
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

    // 8. Hạt gỗ / đá / tuyết / kim loại (vật liệu dùng chung MaterialCache nên không dispose theo từng hạt)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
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
    this.chunkManager.dispose();
    this.foliage.dispose();
    this.water.dispose();
    this.contactShadowGeom.dispose();
    this.cloudPuffGeom.dispose();
    this.cloudMats.forEach((m) => m.dispose());
    this.sharedLeafFrondGeom.dispose();
    this.sharedBushStemGeom.dispose();
    this.sharedBerryGeom.dispose();
    this.particleGeometry.dispose();
    Object.values(this.sharedMats).forEach((m) => m.dispose());

    for (const p of this.particles) {
      this.group.remove(p.mesh);
    }
    this.particles = [];
  }
}

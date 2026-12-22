import * as THREE from 'three';
import { GraphicsQuality } from '../types/game';
import { getBiomeAt, getTerrainHeight as sampleTerrainHeight } from './BiomeSystem';
import { getProceduralTextures, MaterialCache } from './TextureGenerator';

/** Hàm băm tọa độ xác định giúp thảm thực vật cố định vị trí khi người chơi di chuyển trên map 800x800 */
function hash2D(gx: number, gz: number, salt: number): number {
  let h = (gx * 374761393 + gz * 668265263 + salt * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const MAX_INTERACTORS = 6;

export interface FoliageInteractor {
  x: number;
  y: number;
  z: number;
  radius: number;
}

/**
 * Tiêm hiệu ứng gió thổi + rẽ cỏ/lá tự động (GPU Vertex Shader) cho InstancedMesh:
 * - Tự động ngắt hoàn toàn tính toán gió và rẽ cỏ ở khoảng cách xa hơn 40 đơn vị tính từ camera.
 * - Khi nhân vật hoặc khủng long lớn đi xuyên qua (uInteractors[6]), lá cỏ tự rẽ ngang & cúi xuống mượt mà!
 */
function applyWindAndPartingShader(
  material: THREE.MeshStandardMaterial,
  windUniform: { value: number },
  cameraPosUniform: { value: THREE.Vector3 },
  interactorsUniform: { value: THREE.Vector4[] },
  swayAmp: number,
  heightFactor: number,
  bendStrength: number,
  cacheKey: string
): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.uniforms.uCameraPos = cameraPosUniform;
    shader.uniforms.uInteractors = interactorsUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uWindTime;
        uniform vec3 uCameraPos;
        uniform vec4 uInteractors[${MAX_INTERACTORS}];
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 instWorld = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #else
          vec3 instWorld = vec3(0.0);
        #endif
        vec2 camDiffXZ = instWorld.xz - uCameraPos.xz;
        float camDistSq = dot(camDiffXZ, camDiffXZ);
        // Tắt hoàn toàn hiệu ứng gió thổi & tương tác rẽ cỏ ở khoảng cách > 40 đơn vị từ camera
        if (camDistSq < 1600.0) {
          float windFade = 1.0 - smoothstep(1024.0, 1600.0, camDistSq);
          float windH = clamp(position.y * ${heightFactor.toFixed(3)}, 0.0, 1.35);
          float windBend = windH * windH * windFade;
          float gust = sin(uWindTime * 1.9 + instWorld.x * 0.2 + instWorld.z * 0.14)
                     + 0.42 * cos(uWindTime * 3.1 + instWorld.z * 0.28 - instWorld.x * 0.11);
          vec3 bendOffsetW = vec3(
            gust * ${swayAmp.toFixed(4)} * windBend,
            -abs(gust) * ${(swayAmp * 0.16).toFixed(4)} * windBend,
            gust * ${(swayAmp * 0.65).toFixed(4)} * windBend
          );

          // Hiệu ứng rẽ cỏ/dương xỉ khi nhân vật hoặc khủng long lớn đi qua
          for (int idx = 0; idx < ${MAX_INTERACTORS}; idx++) {
            vec4 actor = uInteractors[idx];
            if (actor.w > 0.01) {
              vec2 diffXZ = instWorld.xz - actor.xz;
              float distSq = dot(diffXZ, diffXZ);
              float rad = actor.w;
              if (distSq < rad * rad && abs(instWorld.y - actor.y) < rad + 2.2) {
                float d = sqrt(distSq) + 0.001;
                float push = (1.0 - d / rad);
                float pushEase = push * push * ${bendStrength.toFixed(3)} * windH;
                vec2 pushDir = diffXZ / d;
                bendOffsetW.x += pushDir.x * pushEase;
                bendOffsetW.z += pushDir.y * pushEase;
                bendOffsetW.y -= pushEase * 0.42;
              }
            }
          }

          // Chuyển đổi độ lệch từ không gian thế giới sang không gian local của instance
          #ifdef USE_INSTANCING
            mat3 invInstRot = mat3(
              normalize(instanceMatrix[0].xyz),
              normalize(instanceMatrix[1].xyz),
              normalize(instanceMatrix[2].xyz)
            );
            transformed += transpose(invInstRot) * bendOffsetW;
          #else
            transformed += bendOffsetW;
          #endif
        }
        `
      );
  };
}

/**
 * Cụm 6 lá cỏ đan chéo ngẫu nhiên độ cao & độ cong, có chuyển sắc Vertex Color
 * từ xanh đậm ở gốc đến vàng xanh tươi ở ngọn.
 */
function createDenseGrassClumpGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];

  const blades = 6;
  const rootColor = new THREE.Color(0x2d6424);
  const midColor = new THREE.Color(0x63ab36);
  const tipColor = new THREE.Color(0xc5e056);

  const pushVert = (
    p: [number, number, number],
    col: THREE.Color,
    u: number,
    v: number
  ) => {
    positions.push(p[0], p[1], p[2]);
    colors.push(col.r, col.g, col.b);
    uvs.push(u, v);
  };

  for (let i = 0; i < blades; i++) {
    const jitter = ((i * 73) % 17) / 17;
    const angle = (i / blades) * Math.PI * 2 + (jitter - 0.5) * 0.45;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const px = -sa;
    const pz = ca;

    // Thu nhỏ cụm cỏ ~25% để giảm chồng lấp (Overdraw) fragment shader mà vẫn xanh mướt tự nhiên
    const rootOff = 0.038 + (i % 3) * 0.042;
    const halfW = 0.056 + (i % 2) * 0.016;
    const hScale = (0.78 + jitter * 0.56) * 0.76;
    const mid1H = 0.24 * hScale;
    const mid2H = 0.48 * hScale;
    const tipH = 0.68 * hScale;

    const lean1 = rootOff + 0.08 * hScale;
    const lean2 = rootOff + 0.2 * hScale;
    const leanTip = rootOff + 0.34 * hScale;

    const bL: [number, number, number] = [ca * rootOff + px * halfW, 0, sa * rootOff + pz * halfW];
    const bR: [number, number, number] = [ca * rootOff - px * halfW, 0, sa * rootOff - pz * halfW];
    const m1L: [number, number, number] = [ca * lean1 + px * halfW * 0.74, mid1H, sa * lean1 + pz * halfW * 0.74];
    const m1R: [number, number, number] = [ca * lean1 - px * halfW * 0.74, mid1H, sa * lean1 - pz * halfW * 0.74];
    const m2L: [number, number, number] = [ca * lean2 + px * halfW * 0.42, mid2H, sa * lean2 + pz * halfW * 0.42];
    const m2R: [number, number, number] = [ca * lean2 - px * halfW * 0.42, mid2H, sa * lean2 - pz * halfW * 0.42];
    const tip: [number, number, number] = [ca * leanTip, tipH, sa * leanTip];

    const cMid1 = rootColor.clone().lerp(midColor, 0.55);
    const cMid2 = midColor.clone().lerp(tipColor, 0.52);

    // Đoạn gốc -> giữa 1
    pushVert(bL, rootColor, 0, 0);
    pushVert(bR, rootColor, 1, 0);
    pushVert(m1L, cMid1, 0.12, 0.35);
    pushVert(bR, rootColor, 1, 0);
    pushVert(m1R, cMid1, 0.88, 0.35);
    pushVert(m1L, cMid1, 0.12, 0.35);

    // Giữa 1 -> giữa 2
    pushVert(m1L, cMid1, 0.12, 0.35);
    pushVert(m1R, cMid1, 0.88, 0.35);
    pushVert(m2L, cMid2, 0.25, 0.7);
    pushVert(m1R, cMid1, 0.88, 0.35);
    pushVert(m2R, cMid2, 0.75, 0.7);
    pushVert(m2L, cMid2, 0.25, 0.7);

    // Giữa 2 -> ngọn nhọn
    pushVert(m2L, cMid2, 0.25, 0.7);
    pushVert(m2R, cMid2, 0.75, 0.7);
    pushVert(tip, tipColor, 0.5, 1.0);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Bụi Dương xỉ tiền sử (Prehistoric Fern): 8 nhánh lá bản rộng vươn cong rủ ra xung quanh,
 * tạo độ rậm rạp đặc trưng của rừng ARK.
 */
function createPrehistoricFernGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];

  const coreCol = new THREE.Color(0x1f5623);
  const midCol = new THREE.Color(0x3a8733);
  const tipCol = new THREE.Color(0x7cc446);

  const pushTri = (
    a: [number, number, number],
    ca: THREE.Color,
    ua: [number, number],
    b: [number, number, number],
    cb: THREE.Color,
    ub: [number, number],
    c: [number, number, number],
    cc: THREE.Color,
    uc: [number, number]
  ) => {
    positions.push(...a, ...b, ...c);
    colors.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };

  const fronds = 8;
  for (let i = 0; i < fronds; i++) {
    const upper = i % 2 === 1;
    const angle = (i / fronds) * Math.PI * 2 + (upper ? 0.22 : 0);
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const px = -sa;
    const pz = ca;

    const lenScale = upper ? 0.82 : 1.12;
    const lift = upper ? 0.16 : 0.0;

    // 4 đốt dọc theo sống lá dương xỉ vươn lên rồi rủ nhẹ
    const p0: [number, number, number] = [ca * 0.04, 0.03, sa * 0.04];
    const p1: [number, number, number] = [ca * 0.34 * lenScale, (0.34 + lift) * lenScale, sa * 0.34 * lenScale];
    const p2: [number, number, number] = [ca * 0.78 * lenScale, (0.52 + lift * 0.9) * lenScale, sa * 0.78 * lenScale];
    const p3: [number, number, number] = [ca * 1.18 * lenScale, (0.44 + lift * 0.55) * lenScale, sa * 1.18 * lenScale];
    const tip: [number, number, number] = [ca * 1.48 * lenScale, (0.24 + lift * 0.2) * lenScale, sa * 1.48 * lenScale];

    const w1 = 0.22 * lenScale;
    const w2 = 0.31 * lenScale;
    const w3 = 0.19 * lenScale;

    const l1: [number, number, number] = [p1[0] + px * w1, p1[1] - 0.03, p1[2] + pz * w1];
    const r1: [number, number, number] = [p1[0] - px * w1, p1[1] - 0.03, p1[2] - pz * w1];
    const l2: [number, number, number] = [p2[0] + px * w2, p2[1] - 0.05, p2[2] + pz * w2];
    const r2: [number, number, number] = [p2[0] - px * w2, p2[1] - 0.05, p2[2] - pz * w2];
    const l3: [number, number, number] = [p3[0] + px * w3, p3[1] - 0.04, p3[2] + pz * w3];
    const r3: [number, number, number] = [p3[0] - px * w3, p3[1] - 0.04, p3[2] - pz * w3];

    // Gốc -> đốt 1 (hình quạt có gân giữa nổi nhẹ)
    pushTri(p0, coreCol, [0.5, 0], l1, midCol, [0, 0.3], p1, midCol, [0.5, 0.3]);
    pushTri(p0, coreCol, [0.5, 0], p1, midCol, [0.5, 0.3], r1, midCol, [1, 0.3]);

    // Đốt 1 -> đốt 2 (bản lá xòe rộng)
    pushTri(p1, midCol, [0.5, 0.3], l1, midCol, [0, 0.3], l2, midCol, [0, 0.65]);
    pushTri(p1, midCol, [0.5, 0.3], l2, midCol, [0, 0.65], p2, midCol, [0.5, 0.65]);
    pushTri(p1, midCol, [0.5, 0.3], p2, midCol, [0.5, 0.65], r2, midCol, [1, 0.65]);
    pushTri(p1, midCol, [0.5, 0.3], r2, midCol, [1, 0.65], r1, midCol, [1, 0.3]);

    // Đốt 2 -> đốt 3 (thuôn dần)
    pushTri(p2, midCol, [0.5, 0.65], l2, midCol, [0, 0.65], l3, tipCol, [0.15, 0.85]);
    pushTri(p2, midCol, [0.5, 0.65], l3, tipCol, [0.15, 0.85], p3, tipCol, [0.5, 0.85]);
    pushTri(p2, midCol, [0.5, 0.65], p3, tipCol, [0.5, 0.85], r3, tipCol, [0.85, 0.85]);
    pushTri(p2, midCol, [0.5, 0.65], r3, tipCol, [0.85, 0.85], r2, midCol, [1, 0.65]);

    // Đốt 3 -> ngọn rủ nhọn
    pushTri(p3, tipCol, [0.5, 0.85], l3, tipCol, [0.15, 0.85], tip, tipCol, [0.5, 1]);
    pushTri(p3, tipCol, [0.5, 0.85], tip, tipCol, [0.5, 1], r3, tipCol, [0.85, 0.85]);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.computeVertexNormals();
  return geom;
}

/** Chùm hoa dại Stylized 3 bông có cuống xanh & cánh hoa sáng */
function createWildflowerGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const offsets: Array<[number, number, number, number]> = [
    [0, 0.36, 0, 0.13],
    [0.15, 0.28, 0.11, 0.1],
    [-0.13, 0.3, -0.1, 0.105],
  ];

  for (const [ox, oy, oz, r] of offsets) {
    const petals = 5;
    for (let p = 0; p < petals; p++) {
      const a0 = (p / petals) * Math.PI * 2;
      const a1 = ((p + 0.55) / petals) * Math.PI * 2;
      const a2 = ((p + 1) / petals) * Math.PI * 2;
      const tipX = ox + Math.cos(a1) * r;
      const tipY = oy + 0.035;
      const tipZ = oz + Math.sin(a1) * r;
      const s1X = ox + Math.cos(a0) * r * 0.45;
      const s1Z = oz + Math.sin(a0) * r * 0.45;
      const s2X = ox + Math.cos(a2) * r * 0.45;
      const s2Z = oz + Math.sin(a2) * r * 0.45;

      positions.push(
        ox, oy - 0.025, oz, s1X, oy, s1Z, tipX, tipY, tipZ,
        ox, oy - 0.025, oz, tipX, tipY, tipZ, s2X, oy, s2Z
      );
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/** Vỏ sò quạt ven biển (Seashell) Low-Poly */
function createSeashellGeometry(): THREE.BufferGeometry {
  const geom = new THREE.ConeGeometry(0.18, 0.12, 6);
  geom.scale(1.25, 0.55, 1.0);
  geom.rotateX(0.22);
  return geom;
}

/** Nhánh cây khô mục nằm trên mặt đất */
function createDryBranchGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const pushCylinder = (
    geom: THREE.CylinderGeometry,
    matrix: THREE.Matrix4
  ) => {
    const nonIndexed = geom.index ? geom.toNonIndexed() : geom;
    const pos = nonIndexed.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      positions.push(v.x, v.y, v.z);
    }
    if (nonIndexed !== geom) nonIndexed.dispose();
    geom.dispose();
  };

  const mainBranch = new THREE.CylinderGeometry(0.055, 0.085, 1.15, 5);
  const m1 = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0.06, 0);
  pushCylinder(mainBranch, m1);

  const twig = new THREE.CylinderGeometry(0.028, 0.048, 0.52, 5);
  const m2 = new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(0.15, 0.58, Math.PI / 2 - 0.25))
    .setPosition(0.18, 0.11, 0.16);
  pushCylinder(twig, m2);

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.computeVertexNormals();
  return merged;
}

// Giảm ~50% mật độ thảm cỏ & chi tiết nhỏ để giảm mạnh Overdraw GPU (giữ mát máy & mượt 60 FPS)
const MAX_GRASS_HIGH = 2400;
const MAX_FERN_HIGH = 420;
const MAX_FLOWER_HIGH = 210;
const MAX_PEBBLE_HIGH = 170;
const MAX_SHELL_HIGH = 85;
const MAX_BRANCH_HIGH = 90;

const FLOWER_PALETTE = [
  0xfde047, 0xfb7185, 0xf8fafc, 0xc084fc, 0x7dd3fc, 0xfb923c, 0xf43f5e, 0xa3e635,
];
const SHELL_PALETTE = [0xfef3c7, 0xfde2e4, 0xe2e8f0, 0xfcd5ce];
const FOLIAGE_SLICE_BUDGET_MS = 2.0;

interface FoliageRebuildJob {
  centerX: number;
  centerZ: number;
  grassStep: number;
  radSq: number;
  minGx: number;
  maxGx: number;
  minGz: number;
  maxGz: number;
  curGx: number;
  maxGrass: number;
  maxFerns: number;
  maxFlowers: number;
  maxPebbles: number;
  maxShells: number;
  maxBranches: number;
  grassCount: number;
  fernCount: number;
  flowerCount: number;
  pebbleCount: number;
  shellCount: number;
  branchCount: number;
}

export class FoliageSystem {
  public readonly group = new THREE.Group();

  private readonly windUniform = { value: 0 };
  private readonly cameraPosUniform = { value: new THREE.Vector3() };
  private readonly interactorsUniform: { value: THREE.Vector4[] } = {
    value: Array.from({ length: MAX_INTERACTORS }, () => new THREE.Vector4(0, -999, 0, 0)),
  };
  private grassInstanced!: THREE.InstancedMesh;
  private fernInstanced!: THREE.InstancedMesh;
  private flowerInstanced!: THREE.InstancedMesh;
  private pebbleInstanced!: THREE.InstancedMesh;
  private shellInstanced!: THREE.InstancedMesh;
  private branchInstanced!: THREE.InstancedMesh;

  // Bộ đệm staging dùng chung cho Time-Sliced Foliage Rebuild (tránh giật khung hình mỗi khi đi 10m)
  private readonly stageGrassMat = new Float32Array(MAX_GRASS_HIGH * 16);
  private readonly stageGrassCol = new Float32Array(MAX_GRASS_HIGH * 3);
  private readonly stageFernMat = new Float32Array(MAX_FERN_HIGH * 16);
  private readonly stageFernCol = new Float32Array(MAX_FERN_HIGH * 3);
  private readonly stageFlowerMat = new Float32Array(MAX_FLOWER_HIGH * 16);
  private readonly stageFlowerCol = new Float32Array(MAX_FLOWER_HIGH * 3);
  private readonly stagePebbleMat = new Float32Array(MAX_PEBBLE_HIGH * 16);
  private readonly stagePebbleCol = new Float32Array(MAX_PEBBLE_HIGH * 3);
  private readonly stageShellMat = new Float32Array(MAX_SHELL_HIGH * 16);
  private readonly stageShellCol = new Float32Array(MAX_SHELL_HIGH * 3);
  private readonly stageBranchMat = new Float32Array(MAX_BRANCH_HIGH * 16);
  private readonly stageBranchCol = new Float32Array(MAX_BRANCH_HIGH * 3);
  private rebuildJob: FoliageRebuildJob | null = null;

  private quality: GraphicsQuality;
  private readonly isMobileDevice: boolean;
  private lastCenterX = 99999;
  private lastCenterZ = 99999;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor(quality: GraphicsQuality) {
    this.quality = quality;
    this.isMobileDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    this.buildMeshes();
    this.applyQuality(quality);
  }

  private buildMeshes(): void {
    const tex = getProceduralTextures();

    // 1. Thảm cỏ tối ưu Overdraw (dùng MaterialCache toàn cục, tắt castShadow, gió ngắt sau 40m)
    const grassGeom = createDenseGrassClumpGeometry();
    const grassMat = MaterialCache.getOrCreate('foliage-grass', () => {
      const m = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: tex.foliageDiffuse,
        emissive: 0x1d3811,
        emissiveIntensity: 0.22,
        roughness: 0.9,
        metalness: 0.0,
        flatShading: true,
        side: THREE.DoubleSide,
      });
      applyWindAndPartingShader(
        m,
        this.windUniform,
        this.cameraPosUniform,
        this.interactorsUniform,
        0.11,
        1.85,
        0.52,
        'ark-grass-wind-part-v3'
      );
      return m;
    });
    this.grassInstanced = new THREE.InstancedMesh(grassGeom, grassMat, MAX_GRASS_HIGH);
    this.grassInstanced.frustumCulled = false;
    this.grassInstanced.castShadow = false;
    this.grassInstanced.receiveShadow = true;
    this.grassInstanced.count = 0;

    // 2. Dương xỉ tiền sử tán xòe + gió ngắt sau 40m (tắt castShadow để giảm tải shadowMap)
    const fernGeom = createPrehistoricFernGeometry();
    const fernMat = MaterialCache.getOrCreate('foliage-fern', () => {
      const m = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: tex.foliageDiffuse,
        emissive: 0x183310,
        emissiveIntensity: 0.2,
        roughness: 0.88,
        metalness: 0.0,
        flatShading: true,
        side: THREE.DoubleSide,
      });
      applyWindAndPartingShader(
        m,
        this.windUniform,
        this.cameraPosUniform,
        this.interactorsUniform,
        0.12,
        1.35,
        0.6,
        'ark-fern-wind-part-v3'
      );
      return m;
    });
    this.fernInstanced = new THREE.InstancedMesh(fernGeom, fernMat, MAX_FERN_HIGH);
    this.fernInstanced.frustumCulled = false;
    this.fernInstanced.castShadow = false;
    this.fernInstanced.receiveShadow = true;
    this.fernInstanced.count = 0;

    // 3. Hoa dại nhiều màu có gió thổi & rẽ nhẹ khi bước qua (ngắt sau 40m)
    const flowerGeom = createWildflowerGeometry();
    const flowerMat = MaterialCache.getOrCreate('foliage-flower', () => {
      const m = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.86,
        metalness: 0.0,
        flatShading: true,
        side: THREE.DoubleSide,
      });
      applyWindAndPartingShader(
        m,
        this.windUniform,
        this.cameraPosUniform,
        this.interactorsUniform,
        0.08,
        2.2,
        0.44,
        'ark-flower-wind-part-v3'
      );
      return m;
    });
    this.flowerInstanced = new THREE.InstancedMesh(flowerGeom, flowerMat, MAX_FLOWER_HIGH);
    this.flowerInstanced.frustumCulled = false;
    this.flowerInstanced.castShadow = false;
    this.flowerInstanced.count = 0;

    // 4. Đá cuội nhỏ (tắt castShadow, dùng MaterialCache)
    const pebbleGeom = new THREE.DodecahedronGeometry(0.22, 0);
    pebbleGeom.scale(1.22, 0.5, 0.94);
    const pebbleMat = MaterialCache.getOrCreate(
      'foliage-pebble',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: tex.rockDiffuse,
          bumpMap: tex.rockBump,
          bumpScale: 0.18,
          roughness: 0.94,
          metalness: 0.0,
          flatShading: true,
        })
    );
    this.pebbleInstanced = new THREE.InstancedMesh(pebbleGeom, pebbleMat, MAX_PEBBLE_HIGH);
    this.pebbleInstanced.frustumCulled = false;
    this.pebbleInstanced.castShadow = false;
    this.pebbleInstanced.receiveShadow = true;
    this.pebbleInstanced.count = 0;

    // 5. Vỏ sò ven biển (tắt castShadow, dùng MaterialCache)
    const shellGeom = createSeashellGeometry();
    const shellMat = MaterialCache.getOrCreate(
      'foliage-shell',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.85,
          metalness: 0.0,
          flatShading: true,
        })
    );
    this.shellInstanced = new THREE.InstancedMesh(shellGeom, shellMat, MAX_SHELL_HIGH);
    this.shellInstanced.frustumCulled = false;
    this.shellInstanced.castShadow = false;
    this.shellInstanced.receiveShadow = true;
    this.shellInstanced.count = 0;

    // 6. Nhánh cây khô mục trên nền rừng & bãi cát (tắt castShadow, dùng MaterialCache)
    const branchGeom = createDryBranchGeometry();
    const branchMat = MaterialCache.getOrCreate(
      'foliage-branch',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: tex.barkDiffuse,
          bumpMap: tex.barkBump,
          bumpScale: 0.2,
          roughness: 0.95,
          metalness: 0.0,
          flatShading: true,
        })
    );
    this.branchInstanced = new THREE.InstancedMesh(branchGeom, branchMat, MAX_BRANCH_HIGH);
    this.branchInstanced.frustumCulled = false;
    this.branchInstanced.castShadow = false;
    this.branchInstanced.receiveShadow = true;
    this.branchInstanced.count = 0;

    this.group.add(
      this.grassInstanced,
      this.fernInstanced,
      this.flowerInstanced,
      this.pebbleInstanced,
      this.shellInstanced,
      this.branchInstanced
    );
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const shadowsOk = quality !== 'low' && !this.isMobileDevice;
    // Tắt hoàn toàn castShadow trên toàn bộ cỏ, dương xỉ, hoa dại & sỏi đá để tối ưu GPU
    this.grassInstanced.castShadow = false;
    this.grassInstanced.receiveShadow = shadowsOk;
    this.fernInstanced.castShadow = false;
    this.fernInstanced.receiveShadow = shadowsOk;
    this.pebbleInstanced.castShadow = false;
    this.pebbleInstanced.receiveShadow = shadowsOk;
    this.shellInstanced.castShadow = false;
    this.shellInstanced.receiveShadow = shadowsOk;
    this.branchInstanced.castShadow = false;
    this.branchInstanced.receiveShadow = shadowsOk;

    if (this.lastCenterX < 50000) {
      this.rebuildAround(this.lastCenterX, this.lastCenterZ);
    }
  }

  public setInteractors(interactors: FoliageInteractor[]): void {
    const arr = this.interactorsUniform.value;
    for (let i = 0; i < MAX_INTERACTORS; i++) {
      const entry = interactors[i];
      if (entry) {
        arr[i].set(entry.x, entry.y, entry.z, entry.radius);
      } else {
        arr[i].set(0, -999, 0, 0);
      }
    }
  }

  private createRebuildJob(centerX: number, centerZ: number): FoliageRebuildJob {
    // 3 mức mật độ tối ưu nhiệt độ: Mát máy 40% • Cân bằng 60% • Đẹp tối đa 100%
    const densityMult =
      this.quality === 'high' ? 1.0 : this.quality === 'medium' ? 0.6 : 0.4;
    const maxGrass = Math.floor(MAX_GRASS_HIGH * densityMult);
    const maxFerns = Math.floor(MAX_FERN_HIGH * densityMult);
    const maxFlowers = Math.floor(MAX_FLOWER_HIGH * densityMult);
    const maxPebbles = Math.floor(MAX_PEBBLE_HIGH * densityMult);
    const maxShells = Math.floor(MAX_SHELL_HIGH * densityMult);
    const maxBranches = Math.floor(MAX_BRANCH_HIGH * densityMult);

    // Ẩn hoàn toàn cỏ & chi tiết nhỏ ngoài bán kính 65m (PC) / 45m (Mobile)
    const maxAllowedRadius = this.isMobileDevice ? 45 : 65;
    const grassRadius =
      this.quality === 'high'
        ? maxAllowedRadius
        : this.quality === 'medium'
        ? Math.min(maxAllowedRadius, this.isMobileDevice ? 42 : 56)
        : Math.min(maxAllowedRadius, this.isMobileDevice ? 36 : 46);
    const grassStep =
      this.quality === 'high' ? 2.08 : this.quality === 'medium' ? 2.28 : 2.52;
    const minGx = Math.floor((centerX - grassRadius) / grassStep);
    const maxGx = Math.ceil((centerX + grassRadius) / grassStep);
    const minGz = Math.floor((centerZ - grassRadius) / grassStep);
    const maxGz = Math.ceil((centerZ + grassRadius) / grassStep);

    return {
      centerX,
      centerZ,
      grassStep,
      radSq: grassRadius * grassRadius,
      minGx,
      maxGx,
      minGz,
      maxGz,
      curGx: minGx,
      maxGrass,
      maxFerns,
      maxFlowers,
      maxPebbles,
      maxShells,
      maxBranches,
      grassCount: 0,
      fernCount: 0,
      flowerCount: 0,
      pebbleCount: 0,
      shellCount: 0,
      branchCount: 0,
    };
  }

  private writeStage(
    matBuf: Float32Array,
    colBuf: Float32Array,
    idx: number,
    mat: THREE.Matrix4,
    col: THREE.Color
  ): void {
    mat.toArray(matBuf, idx * 16);
    const c3 = idx * 3;
    colBuf[c3] = col.r;
    colBuf[c3 + 1] = col.g;
    colBuf[c3 + 2] = col.b;
  }

  private processJobColumn(job: FoliageRebuildJob, gx: number): void {
    const {
      centerX,
      centerZ,
      grassStep,
      radSq,
      minGz,
      maxGz,
      maxGrass,
      maxFerns,
      maxFlowers,
      maxPebbles,
      maxShells,
      maxBranches,
    } = job;

    for (let gz = minGz; gz <= maxGz; gz++) {
      const jx = (hash2D(gx, gz, 1) - 0.5) * grassStep * 1.45;
      const jz = (hash2D(gx, gz, 2) - 0.5) * grassStep * 1.45;
      const wx = gx * grassStep + jx;
      const wz = gz * grassStep + jz;

      const dx = wx - centerX;
      const dz = wz - centerZ;
      if (dx * dx + dz * dz > radSq) continue;

      const wy = sampleTerrainHeight(wx, wz);
      if (wy < 0.28) continue;
      const biome = getBiomeAt(wx, wz);
      if (biome === 'ocean') continue;

      const roll = hash2D(gx, gz, 3);
      const rotY = hash2D(gx, gz, 4) * Math.PI * 2;
      const shade = 0.86 + hash2D(gx, gz, 5) * 0.28;
      const patch =
        Math.sin(wx * 0.13 + wz * 0.07) * Math.cos(wz * 0.14 - wx * 0.06) +
        Math.sin((wx - wz) * 0.06) * 0.42;

      // 1. Cỏ tối ưu Overdraw
      if (job.grassCount < maxGrass) {
        let spawn = false;
        let sXZ = (0.94 + hash2D(gx, gz, 6) * 0.62) * 0.85;
        let sY = (0.82 + hash2D(gx, gz, 7) * 0.62) * 0.88;

        if (biome === 'jungle') {
          spawn = roll < 0.78;
          sXZ *= 1.12;
          sY *= 1.1;
          this.color.setHex(roll < 0.5 ? 0xe0f8ca : 0xcbf0b0);
        } else if (biome === 'beach') {
          if (wy >= 2.2) {
            spawn = roll < 0.76;
            sXZ *= 1.1;
            sY *= 1.06;
            this.color.setHex(roll < 0.5 ? 0xe2f6be : 0xedf4ad);
          } else if (wy >= 0.85) {
            spawn = patch > 0.12 && roll < 0.68;
            sXZ *= 1.04;
            sY *= 0.92;
            this.color.setHex(roll < 0.45 ? 0xf5eba6 : 0xd4ec9f);
          }
        } else if (biome === 'swamp') {
          spawn = roll < 0.74;
          sY *= 1.32;
          this.color.setHex(roll < 0.5 ? 0xc2dd94 : 0xb0ce84);
        } else if (biome === 'desert') {
          spawn = patch > 0.24 && roll < 0.34;
          sY *= 0.76;
          this.color.setHex(0xeed288);
        } else if (biome === 'snow' && wy < 16.5) {
          spawn = patch > 0.14 && roll < 0.42;
          sY *= 0.8;
          this.color.setHex(0xd2e6e4);
        }

        if (spawn) {
          this.dummy.position.set(wx, wy - 0.04, wz);
          this.dummy.rotation.set(
            (hash2D(gx, gz, 21) - 0.5) * 0.14,
            rotY,
            (hash2D(gx, gz, 22) - 0.5) * 0.14
          );
          this.dummy.scale.set(sXZ, sY, sXZ);
          this.dummy.updateMatrix();
          this.color.multiplyScalar(shade);
          this.writeStage(
            this.stageGrassMat,
            this.stageGrassCol,
            job.grassCount,
            this.dummy.matrix,
            this.color
          );
          job.grassCount += 1;
        }
      }

      // 2. Dương xỉ tiền sử tán xòe rộng
      if (job.fernCount < maxFerns) {
        const rollFern = hash2D(gx, gz, 8);
        let fernChance = 0;
        if (biome === 'jungle') fernChance = 0.24;
        else if (biome === 'swamp') fernChance = 0.2;
        else if (biome === 'beach' && wy >= 1.55) fernChance = 0.15;
        else if (biome === 'beach' && wy >= 0.95 && patch > 0.15) fernChance = 0.09;

        if (rollFern < fernChance) {
          const fScale = 0.78 + hash2D(gx, gz, 23) * 0.72;
          const fx = wx + (hash2D(gx, gz, 24) - 0.5) * 0.9;
          const fz = wz + (hash2D(gx, gz, 25) - 0.5) * 0.9;
          const fy = sampleTerrainHeight(fx, fz);
          if (fy > 0.45) {
            this.dummy.position.set(fx, fy - 0.05, fz);
            this.dummy.rotation.set(0, rotY + 0.7, 0);
            this.dummy.scale.set(fScale, fScale * (0.9 + hash2D(gx, gz, 26) * 0.35), fScale);
            this.dummy.updateMatrix();
            this.color
              .setHex(biome === 'swamp' ? 0xb4d48c : rollFern < 0.08 ? 0xd9f5b8 : 0xc6eda8)
              .multiplyScalar(shade);
            this.writeStage(
              this.stageFernMat,
              this.stageFernCol,
              job.fernCount,
              this.dummy.matrix,
              this.color
            );
            job.fernCount += 1;
          }
        }
      }

      // 3. Hoa dại nhiều màu
      if (
        job.flowerCount < maxFlowers &&
        (biome === 'jungle' || biome === 'swamp' || (biome === 'beach' && wy >= 1.1))
      ) {
        const rollFlower = hash2D(gx, gz, 9);
        if (rollFlower < 0.115) {
          const fScale = 0.85 + hash2D(gx, gz, 10) * 0.55;
          const fx = wx + (hash2D(gx, gz, 11) - 0.5) * 0.75;
          const fz = wz + (hash2D(gx, gz, 12) - 0.5) * 0.75;
          const fy = sampleTerrainHeight(fx, fz);
          this.dummy.position.set(fx, fy - 0.02, fz);
          this.dummy.rotation.set(0, rotY + 1.1, 0);
          this.dummy.scale.setScalar(fScale);
          this.dummy.updateMatrix();
          const hex =
            FLOWER_PALETTE[
              Math.floor(hash2D(gx, gz, 13) * FLOWER_PALETTE.length) % FLOWER_PALETTE.length
            ];
          this.color.setHex(hex);
          this.writeStage(
            this.stageFlowerMat,
            this.stageFlowerCol,
            job.flowerCount,
            this.dummy.matrix,
            this.color
          );
          job.flowerCount += 1;
        }
      }

      // 4. Đá cuội nhỏ trên mặt đất
      if (job.pebbleCount < maxPebbles) {
        const rollPebble = hash2D(gx, gz, 14);
        const thresh = biome === 'desert' || biome === 'snow' || wy < 1.3 ? 0.1 : 0.055;
        if (rollPebble < thresh) {
          const pScale = 0.55 + hash2D(gx, gz, 15) * 0.9;
          const px = wx + (hash2D(gx, gz, 16) - 0.5) * 0.9;
          const pz = wz + (hash2D(gx, gz, 17) - 0.5) * 0.9;
          const py = sampleTerrainHeight(px, pz);
          if (py > 0.3) {
            this.dummy.position.set(px, py + 0.03 * pScale, pz);
            this.dummy.rotation.set(hash2D(gx, gz, 18) * 0.5, rotY, hash2D(gx, gz, 19) * 0.5);
            this.dummy.scale.set(pScale * 1.1, pScale, pScale);
            this.dummy.updateMatrix();
            const pHex =
              biome === 'desert'
                ? rollPebble < 0.04
                  ? 0x484a52
                  : 0xb88655
                : biome === 'snow'
                ? 0xa4b7c9
                : biome === 'swamp'
                ? 0x5c6655
                : biome === 'beach' && py < 1.4
                ? 0xc7b187
                : 0x7e878e;
            this.color.setHex(pHex).multiplyScalar(shade);
            this.writeStage(
              this.stagePebbleMat,
              this.stagePebbleCol,
              job.pebbleCount,
              this.dummy.matrix,
              this.color
            );
            job.pebbleCount += 1;
          }
        }
      }

      // 5. Vỏ sò ven biển trên dải cát thấp
      if (job.shellCount < maxShells && biome === 'beach' && wy >= 0.3 && wy < 2.2) {
        const rollShell = hash2D(gx, gz, 27);
        if (rollShell < 0.095) {
          const sScale = 0.7 + hash2D(gx, gz, 28) * 0.65;
          this.dummy.position.set(wx + 0.25, wy + 0.02, wz - 0.25);
          this.dummy.rotation.set(0.1, rotY * 1.3, (hash2D(gx, gz, 29) - 0.5) * 0.3);
          this.dummy.scale.setScalar(sScale);
          this.dummy.updateMatrix();
          const sHex =
            SHELL_PALETTE[
              Math.floor(hash2D(gx, gz, 30) * SHELL_PALETTE.length) % SHELL_PALETTE.length
            ];
          this.color.setHex(sHex);
          this.writeStage(
            this.stageShellMat,
            this.stageShellCol,
            job.shellCount,
            this.dummy.matrix,
            this.color
          );
          job.shellCount += 1;
        }
      }

      // 6. Nhánh cây khô mục
      if (job.branchCount < maxBranches && biome !== 'snow') {
        const rollBranch = hash2D(gx, gz, 31);
        const bThresh = biome === 'jungle' || biome === 'swamp' ? 0.042 : 0.024;
        if (rollBranch < bThresh) {
          const bScale = 0.75 + hash2D(gx, gz, 32) * 0.9;
          this.dummy.position.set(wx - 0.3, wy + 0.02, wz + 0.25);
          this.dummy.rotation.set(
            (hash2D(gx, gz, 33) - 0.5) * 0.14,
            rotY,
            (hash2D(gx, gz, 34) - 0.5) * 0.14
          );
          this.dummy.scale.setScalar(bScale);
          this.dummy.updateMatrix();
          this.color
            .setHex(biome === 'beach' ? 0x9c8669 : biome === 'swamp' ? 0x524838 : 0x6b4b2f)
            .multiplyScalar(shade);
          this.writeStage(
            this.stageBranchMat,
            this.stageBranchCol,
            job.branchCount,
            this.dummy.matrix,
            this.color
          );
          job.branchCount += 1;
        }
      }
    }
  }

  private commitStagedJob(job: FoliageRebuildJob): void {
    this.commitInstancedFromStage(this.grassInstanced, this.stageGrassMat, this.stageGrassCol, job.grassCount);
    this.commitInstancedFromStage(this.fernInstanced, this.stageFernMat, this.stageFernCol, job.fernCount);
    this.commitInstancedFromStage(this.flowerInstanced, this.stageFlowerMat, this.stageFlowerCol, job.flowerCount);
    this.commitInstancedFromStage(this.pebbleInstanced, this.stagePebbleMat, this.stagePebbleCol, job.pebbleCount);
    this.commitInstancedFromStage(this.shellInstanced, this.stageShellMat, this.stageShellCol, job.shellCount);
    this.commitInstancedFromStage(this.branchInstanced, this.stageBranchMat, this.stageBranchCol, job.branchCount);
    this.lastCenterX = job.centerX;
    this.lastCenterZ = job.centerZ;
  }

  private commitInstancedFromStage(
    mesh: THREE.InstancedMesh,
    matBuf: Float32Array,
    colBuf: Float32Array,
    count: number
  ): void {
    if (count > 0) {
      (mesh.instanceMatrix.array as Float32Array).set(matBuf.subarray(0, count * 16));
      if (!mesh.instanceColor) {
        mesh.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array((mesh.instanceMatrix.array.length / 16) * 3),
          3
        );
      }
      (mesh.instanceColor.array as Float32Array).set(colBuf.subarray(0, count * 3));
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  public rebuildAround(centerX: number, centerZ: number): void {
    this.rebuildJob = null;
    const job = this.createRebuildJob(centerX, centerZ);
    for (let gx = job.minGx; gx <= job.maxGx; gx++) {
      this.processJobColumn(job, gx);
    }
    this.commitStagedJob(job);
  }

  public update(elapsed: number, focusPos: THREE.Vector3, cameraPos?: THREE.Vector3): void {
    // Hiệu ứng gió thổi mượt trên GPU (tự ngắt hoàn toàn ngoài bán kính 40m tính từ camera)
    this.windUniform.value = elapsed;
    this.cameraPosUniform.value.copy(cameraPos ?? focusPos);

    // Nếu người chơi di chuyển xa > 10m -> chạy tái tạo thảm cỏ rải đều nhiều frame (<= 2ms/frame) không gây giật!
    if (
      !this.rebuildJob &&
      Math.hypot(focusPos.x - this.lastCenterX, focusPos.z - this.lastCenterZ) > 10
    ) {
      this.rebuildJob = this.createRebuildJob(focusPos.x, focusPos.z);
    }

    if (this.rebuildJob) {
      const startMs = performance.now();
      while (this.rebuildJob.curGx <= this.rebuildJob.maxGx) {
        this.processJobColumn(this.rebuildJob, this.rebuildJob.curGx);
        this.rebuildJob.curGx += 1;
        if (performance.now() - startMs >= FOLIAGE_SLICE_BUDGET_MS) {
          break;
        }
      }
      if (this.rebuildJob.curGx > this.rebuildJob.maxGx) {
        this.commitStagedJob(this.rebuildJob);
        this.rebuildJob = null;
      }
    }
  }

  public dispose(): void {
    const meshes = [
      this.grassInstanced,
      this.fernInstanced,
      this.flowerInstanced,
      this.pebbleInstanced,
      this.shellInstanced,
      this.branchInstanced,
    ];
    for (const m of meshes) {
      m.geometry.dispose();
    }
  }
}

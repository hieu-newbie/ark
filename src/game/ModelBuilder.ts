import * as THREE from 'three';
import { CREATURES_BY_ID } from '../data/creatures';
import {
  CreatureConfig,
  CreatureScaleAxis,
  DinoSpecies,
  DinoVariant,
} from '../types/game';
import { computeBoxScaleFactor, GLOBAL_DINO_SCALE } from './GLBModelCache';
import {
  buildPlayerAvatar,
  createBlobShadow,
  PLAYER_HEIGHT,
  PlayerAvatarRig,
} from './PlayerModelBuilder';
import {
  getAlphaVariantMaterials,
  getCreatureMaterialBundle,
  getCreaturePbrTextures,
  getEyeMaterialSet,
  getIvoryMaterial,
  getLavaCracksEmissiveTexture,
  getSaddleMaterialSet,
  getSharedFecesMaterial,
  getTekVariantMaterials,
  MaterialCache,
} from './MaterialCache';
import { getProceduralTextures } from './TextureGenerator';

export { buildPlayerAvatar, createBlobShadow, GLOBAL_DINO_SCALE, PLAYER_HEIGHT };
export type { PlayerAvatarRig };

export interface DinoMeshRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  legs: THREE.Group[];
  wings?: [THREE.Group, THREE.Group];
  outerWings?: [THREE.Group, THREE.Group];
  tailPivot?: THREE.Group;
  tailSegments?: THREE.Group[];
  headPivot?: THREE.Group;
  neckPivot?: THREE.Group;
  jawPivot?: THREE.Group;
  extraJawPivots?: THREE.Group[];
  foreArms?: [THREE.Group, THREE.Group];
  saddleMesh?: THREE.Group;
  blobShadow: THREE.Mesh;
  riderSeatLocal: THREE.Vector3;
  bodyBaseY: number;
  bodyBaseScale: number;
  scale: number;
  actualHeight: number;
  dinoHeight: number;
  colliderRadius: number;
  visualRadius: number;
  isGlb?: boolean;
  glbRoot?: THREE.Object3D;
  glbAnimations?: THREE.AnimationClip[];
}

/**
 * Ngưỡng độ sâu lội nước an toàn theo chiều cao đứng thực tế của từng cá thể khủng long
 * (giữ mực nước tối đa ngang cổ/vai ~85% chiều cao, phần đầu & mũi luôn nổi trên mặt nước).
 */
export function computeSafeWadeDepth(dinoHeight: number): number {
  return Math.max(1.2, dinoHeight * 0.85);
}

export interface GLBModelOverride {
  targetSize?: number;
  targetHeight?: number;
  scaleAxis?: CreatureScaleAxis;
  rotationY?: number;
  yOffset?: number;
  saddleOffset?: { y: number; z: number };
  riderSeatY?: number;
  riderSeatZ?: number;
}

/**
 * Bảng tùy chỉnh kích thước, trục chuẩn hóa & hướng mặt cho từng file `.glb`.
 */
export const GLB_OVERRIDES: Partial<
  Record<DinoSpecies | 'spino' | 'ankylo' | 'doed' | 'theri' | 'giga', GLBModelOverride>
> = {
  rex: { targetSize: 6.5, scaleAxis: 'height', rotationY: 0 },
  spinosaurus: { targetSize: 7.5, scaleAxis: 'height', rotationY: 0 },
  raptor: { targetSize: 2.2, scaleAxis: 'height', rotationY: 0 },
  trike: { targetSize: 3.2, scaleAxis: 'height', rotationY: 0 },
  stegosaurus: { targetSize: 3.8, scaleAxis: 'height', rotationY: 0 },
  parasaur: { targetSize: 3.0, scaleAxis: 'height', rotationY: 0 },
  ankylosaurus: { targetSize: 2.6, scaleAxis: 'height', rotationY: 0 },
  doedicurus: { targetSize: 2.6, scaleAxis: 'height', rotationY: 0 },
  therizinosaurus: { targetSize: 5.2, scaleAxis: 'height', rotationY: 0 },
  giganotosaurus: { targetSize: 19.5, scaleAxis: 'height', rotationY: 0 },
  evolution_giga: { targetSize: 39.0, scaleAxis: 'height', rotationY: 0 },
  carcharodontosaurus: { targetSize: 9.8, scaleAxis: 'height', rotationY: 0 },
  mammoth: { targetSize: 5.6, scaleAxis: 'height', rotationY: 0 },
  deinotherium: { targetSize: 6.4, scaleAxis: 'height', rotationY: 0 },
  yutyrannus: { targetSize: 5.8, scaleAxis: 'height', rotationY: 0 },
  cerberax: { targetSize: 6.2, scaleAxis: 'height', rotationY: 0 },
  boaratos: { targetSize: 5.5, scaleAxis: 'height', rotationY: 0 },
  argentavis: { targetSize: 6.0, scaleAxis: 'wingspan', rotationY: 0 },
  griffin: { targetSize: 6.5, scaleAxis: 'wingspan', rotationY: 0 },
  snow_owl: { targetSize: 5.5, scaleAxis: 'wingspan', rotationY: 0 },
  pteranodon: { targetSize: 3.8, scaleAxis: 'wingspan', rotationY: 0 },
  quetzal: { targetSize: 11.5, scaleAxis: 'wingspan', rotationY: 0 },
  dodo: { targetSize: 0.9, scaleAxis: 'height', rotationY: 0 },
  moschops: { targetSize: 1.55, scaleAxis: 'height', rotationY: 0 },
  phiomia: { targetSize: 1.75, scaleAxis: 'height', rotationY: 0 },
  ovis: { targetSize: 1.35, scaleAxis: 'height', rotationY: 0 },
  cat: { targetSize: 0.6, scaleAxis: 'height', rotationY: 0 },
  megalodon: { targetSize: 8.0, scaleAxis: 'length', rotationY: 0 },
  mosasaurus: { targetSize: 14.5, scaleAxis: 'length', rotationY: 0 },
  tusoteuthis: { targetSize: 14.0, scaleAxis: 'length', rotationY: 0 },
  sarco: { targetSize: 8.2, scaleAxis: 'length', rotationY: 0 },
  deinosuchus: { targetSize: 10.0, scaleAxis: 'length', rotationY: 0 },
  carbonemys: { targetSize: 2.8, scaleAxis: 'length', rotationY: 0 },
  grand_tortugar: { targetSize: 12.5, scaleAxis: 'length', rotationY: 0 },
  brontosaurus: { targetSize: 13.0, scaleAxis: 'height', rotationY: 0 },
  dreadnoughtus: { targetSize: 15.0, scaleAxis: 'height', rotationY: 0 },
  titanosaur: { targetSize: 29.9, scaleAxis: 'height', rotationY: 0 },
  allosaurus: { targetSize: 4.4, scaleAxis: 'height', rotationY: 0 },
  carnotaurus: { targetSize: 3.8, scaleAxis: 'height', rotationY: 0 },
  baryonyx: { targetSize: 3.6, scaleAxis: 'height', rotationY: 0 },
  megatherium: { targetSize: 4.2, scaleAxis: 'height', rotationY: 0 },
  dire_bear: { targetSize: 3.6, scaleAxis: 'height', rotationY: 0 },
  fire_wyvern: { targetSize: 10.0, scaleAxis: 'wingspan', rotationY: 0 },
  lightning_wyvern: { targetSize: 10.0, scaleAxis: 'wingspan', rotationY: 0 },
  ice_wyvern: { targetSize: 10.0, scaleAxis: 'wingspan', rotationY: 0 },
  storm_wyvern: { targetSize: 13.5, scaleAxis: 'wingspan', rotationY: 0 },
  drathorak: { targetSize: 12.0, scaleAxis: 'wingspan', rotationY: 0 },
};

const GLB_OVERRIDE_ALIAS: Partial<Record<DinoSpecies, 'spino' | 'ankylo' | 'doed' | 'theri' | 'giga'>> = {
  spinosaurus: 'spino',
  ankylosaurus: 'ankylo',
  doedicurus: 'doed',
  therizinosaurus: 'theri',
  giganotosaurus: 'giga',
};

interface CachedProceduralBox {
  scaleFactor: number;
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  bodyBaseY: number;
}

interface CachedGlbBox {
  scaleFactor: number;
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
}

// Cache kết quả Box3 đúng 1 lần duy nhất cho từng loài (`speciesId`) để tránh gọi `Box3.setFromObject`
// lặp lại khi sinh nhiều cá thể (đặc biệt với model `.glb` nhiều đỉnh gây khựng khung hình).
const proceduralBoxCache = new Map<string, CachedProceduralBox>();
const glbBoxCache = new Map<string, CachedGlbBox>();
const _sharedBox3 = new THREE.Box3();
const _sharedSizeVec = new THREE.Vector3();
const _sharedCenterVec = new THREE.Vector3();

type SkinPattern = 'scales' | 'stripes' | 'armor' | 'feathers' | 'leather' | 'plain';

interface SpineNode {
  pos: [number, number, number];
  rx: number;
  ry: number;
}

// ============================================================================
// HÀM TIỆN ÍCH HÌNH HỌC HỮU CƠ MƯỢT MÀ (flatShading: false + computeVertexNormals)
// ============================================================================

function makeOrganicMat(
  colorHex: number,
  pattern: SkinPattern = 'plain',
  roughness = 0.86,
  emissiveHex?: number,
  emissiveIntensity = 0,
  vertexColors = false,
  side: THREE.Side = THREE.FrontSide
): THREE.MeshStandardMaterial {
  const tex = getProceduralTextures();
  const params: THREE.MeshStandardMaterialParameters = {
    color: vertexColors ? 0xffffff : colorHex,
    roughness,
    metalness: 0.0,
    flatShading: false,
    vertexColors,
    side,
  };

  if (emissiveHex !== undefined && emissiveIntensity > 0) {
    params.emissive = emissiveHex;
    params.emissiveIntensity = emissiveIntensity;
  }

  if (pattern === 'scales') {
    params.map = tex.dinoScalesDiffuse;
    params.bumpMap = tex.dinoScalesBump;
    params.bumpScale = 0.14;
  } else if (pattern === 'stripes') {
    params.map = tex.dinoStripesDiffuse;
    params.bumpMap = tex.dinoStripesBump;
    params.bumpScale = 0.13;
  } else if (pattern === 'armor') {
    params.map = tex.dinoArmorDiffuse;
    params.bumpMap = tex.dinoArmorBump;
    params.bumpScale = 0.2;
  } else if (pattern === 'feathers') {
    params.map = tex.dinoFeathersDiffuse;
    params.bumpMap = tex.dinoFeathersBump;
    params.bumpScale = 0.14;
  } else if (pattern === 'leather') {
    params.map = tex.leatherDiffuse;
    params.bumpMap = tex.leatherBump;
    params.bumpScale = 0.1;
  }

  return new THREE.MeshStandardMaterial(params);
}

/**
 * Khởi tạo sẵn các vật liệu PBR dùng chung cho sinh vật (`scales`, `feathers_fur`, `chitin_armor`,
 * `alpha-lava`, `tek`, `ivory`, `saddle`) trong MaterialCache để `renderer.compile(scene, camera)`
 * biên dịch sẵn shader ngay lúc vào game, tránh khựng hình khi lần đầu xoay camera gặp sinh vật.
 */
export function prewarmSharedCreatureMaterials(): THREE.Material[] {
  const scalesPbr = getCreaturePbrTextures('scales');
  const furPbr = getCreaturePbrTextures('feathers_fur');
  const chitinPbr = getCreaturePbrTextures('chitin_armor');
  const alphaMats = getAlphaVariantMaterials();
  const tekMats = getTekVariantMaterials();
  const saddleMats = getSaddleMaterialSet(true);

  return [
    MaterialCache.getOrCreate('prewarm-creature-scales', () =>
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: scalesPbr.map,
        bumpMap: scalesPbr.bumpMap,
        bumpScale: 0.17,
        roughnessMap: scalesPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.0,
        vertexColors: true,
        flatShading: false,
      })
    ),
    MaterialCache.getOrCreate('prewarm-creature-feathers-fur', () =>
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: furPbr.map,
        bumpMap: furPbr.bumpMap,
        bumpScale: 0.13,
        roughnessMap: furPbr.roughnessMap,
        roughness: 0.88,
        metalness: 0.0,
        vertexColors: true,
        flatShading: false,
      })
    ),
    MaterialCache.getOrCreate('prewarm-creature-chitin-armor', () =>
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: chitinPbr.map,
        bumpMap: chitinPbr.bumpMap,
        bumpScale: 0.22,
        roughnessMap: chitinPbr.roughnessMap,
        roughness: 0.42,
        metalness: 0.12,
        vertexColors: true,
        flatShading: false,
      })
    ),
    alphaMats.primaryLavaMat,
    alphaMats.emberRidgeMat,
    tekMats.tekMetalMat,
    tekMats.tekGlowMat,
    getIvoryMaterial(),
    saddleMats.leatherMat,
    saddleMats.buckleMetalMat,
    MaterialCache.getOrCreate('prewarm-creature-alpha-aura', () =>
      new THREE.MeshBasicMaterial({
        color: 0xff2a1f,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    ),
  ];
}

/**
 * Tạo lưới thân hữu cơ liền khối dọc theo đường cong CatmullRomCurve3 với bán kính biến thiên (rx, ry):
 * - Dùng hệ trục World-Up ổn định (không bị xoắn ngược ở cổ/đuôi hình chữ S).
 * - Đóng bo tròn 2 đầu tự nhiên, gọi `computeVertexNormals()` cho bề mặt cơ bắp mượt mà.
 * - Tự động tô màu chuyển sắc Counter-shading (lưng đậm `dorsalHex` -> bụng sáng `ventralHex`)
 *   và ánh xạ UV v = 1 ở lưng -> v = 0 ở bụng khớp hoàn hảo với vân da 2 tông màu!
 */
function createOrganicLoftGeometry(
  nodes: SpineNode[],
  tubularSegs = 20,
  radialSegs = 14,
  dorsalHex?: number,
  ventralHex?: number,
  uRepeat = 1.6,
  capStart = true,
  capEnd = true
): THREE.BufferGeometry {
  const pts = nodes.map((n) => new THREE.Vector3(n.pos[0], n.pos[1], n.pos[2]));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);

  const sampleRadius = (t: number): [number, number] => {
    const f = t * (nodes.length - 1);
    const i0 = Math.min(nodes.length - 1, Math.floor(f));
    const i1 = Math.min(nodes.length - 1, i0 + 1);
    const localT = f - i0;
    const smoothT = localT * localT * (3 - 2 * localT);
    const rx = THREE.MathUtils.lerp(nodes[i0].rx, nodes[i1].rx, smoothT);
    const ry = THREE.MathUtils.lerp(nodes[i0].ry, nodes[i1].ry, smoothT);
    return [rx, ry];
  };

  interface RingSample {
    center: THREE.Vector3;
    rx: number;
    ry: number;
    t: number;
    tangent: THREE.Vector3;
  }

  const rings: RingSample[] = [];
  const tStart = curve.getTangentAt(0).normalize();
  const tEnd = curve.getTangentAt(1).normalize();

  if (capStart) {
    const p0 = curve.getPointAt(0);
    const [rx0, ry0] = sampleRadius(0);
    const capLen = Math.min(rx0, ry0) * 0.55;
    rings.push({
      center: p0.clone().addScaledVector(tStart, -capLen),
      rx: 0.002,
      ry: 0.002,
      t: 0,
      tangent: tStart.clone(),
    });
    rings.push({
      center: p0.clone().addScaledVector(tStart, -capLen * 0.45),
      rx: rx0 * 0.72,
      ry: ry0 * 0.72,
      t: 0,
      tangent: tStart.clone(),
    });
  }

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const [rx, ry] = sampleRadius(t);
    rings.push({
      center: curve.getPointAt(t),
      rx: Math.max(0.003, rx),
      ry: Math.max(0.003, ry),
      t,
      tangent: curve.getTangentAt(t).normalize(),
    });
  }

  if (capEnd) {
    const p1 = curve.getPointAt(1);
    const [rx1, ry1] = sampleRadius(1);
    const capLen = Math.min(rx1, ry1) * 0.55;
    rings.push({
      center: p1.clone().addScaledVector(tEnd, capLen * 0.45),
      rx: rx1 * 0.72,
      ry: ry1 * 0.72,
      t: 1,
      tangent: tEnd.clone(),
    });
    rings.push({
      center: p1.clone().addScaledVector(tEnd, capLen),
      rx: 0.002,
      ry: 0.002,
      t: 1,
      tangent: tEnd.clone(),
    });
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const useColors = dorsalHex !== undefined && ventralHex !== undefined;
  const colDorsal = new THREE.Color(dorsalHex ?? 0xffffff);
  const colVentral = new THREE.Color(ventralHex ?? 0xffffff);
  const tmpCol = new THREE.Color();

  const worldUp = new THREE.Vector3(0, 1, 0);
  const fallbackUp = new THREE.Vector3(0, 0, -1);
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  let prevRight = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    const T = ring.tangent;
    const refUp = Math.abs(T.dot(worldUp)) > 0.94 ? fallbackUp : worldUp;
    right.crossVectors(refUp, T);
    if (right.lengthSq() < 1e-6) {
      right.copy(prevRight);
    } else {
      right.normalize();
      // Giữ liên tục hướng ngang không bị đảo ngược đột ngột ở cổ đứng thẳng
      if (i > 0 && right.dot(prevRight) < 0) {
        right.negate();
      }
    }
    prevRight.copy(right);
    up.crossVectors(T, right).normalize();

    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const vx = ring.center.x + up.x * (ring.ry * cosT) + right.x * (ring.rx * sinT);
      const vy = ring.center.y + up.y * (ring.ry * cosT) + right.y * (ring.rx * sinT);
      const vz = ring.center.z + up.z * (ring.ry * cosT) + right.z * (ring.rx * sinT);
      positions.push(vx, vy, vz);

      // v = 1 ở lưng (cosT = 1), v = 0 ở bụng (cosT = -1) -> khớp Counter-shading TextureGenerator
      uvs.push(ring.t * uRepeat, (cosT + 1) * 0.5);

      if (useColors) {
        const dorsalWeight = THREE.MathUtils.smoothstep(cosT, -0.58, 0.32);
        tmpCol.copy(colVentral).lerp(colDorsal, dorsalWeight);
        colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (useColors) {
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/** Tạo sừng / ngà / móng vuốt cong mượt vuốt nhọn từ gốc tới ngọn */
function createCurvedHornMesh(
  points: THREE.Vector3[],
  baseR: number,
  tipR: number,
  mat: THREE.Material,
  tubularSegs = 12,
  radialSegs = 10
): THREE.Mesh {
  const nodes: SpineNode[] = points.map((p, idx) => {
    const t = idx / Math.max(1, points.length - 1);
    const r = THREE.MathUtils.lerp(baseR, tipR, Math.pow(t, 0.85));
    return { pos: [p.x, p.y, p.z], rx: r, ry: r };
  });
  const geom = createOrganicLoftGeometry(nodes, tubularSegs, radialSegs, undefined, undefined, 1, false, true);
  return new THREE.Mesh(geom, mat);
}

/**
 * Gán vertex color Counter-shading (trên lưng `dorsalHex`, dưới bụng `ventralHex`) cho bất kỳ
 * BufferGeometry nào dùng chung vật liệu `vertexColors: true`, đảm bảo không bao giờ bị đen do thiếu attribute `color`.
 */
function paintVertexCounterShading(
  geom: THREE.BufferGeometry,
  dorsalHex: number,
  ventralHex: number
): THREE.BufferGeometry {
  const pos = geom.attributes.position;
  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  const minY = bb ? bb.min.y : -1;
  const maxY = bb ? bb.max.y : 1;
  const span = Math.max(1e-4, maxY - minY);
  const cTop = new THREE.Color(dorsalHex);
  const cBot = new THREE.Color(ventralHex);
  const tmp = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp((pos.getY(i) - minY) / span, 0, 1);
    const w = THREE.MathUtils.smoothstep(t, 0.15, 0.72);
    tmp.copy(cBot).lerp(cTop, w);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geom;
}

/** Đánh dấu phụ kiện nhỏ (răng, gai lưng, móng vuốt, yên, mắt, lỗ mũi) không đổ bóng để giữ vững 60 FPS */
function markNoCastShadow(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = false;
      child.userData.noCastShadow = true;
    }
  });
}

/** Đôi mắt sinh vật nằm trong hốc mắt sâu: mắt cầu phản quang (roughness 0.08) & con ngươi dọc sắc bén cho thú săn mồi */
function createCreatureEye(
  irisColor: number,
  radius = 0.068,
  isReptile = true,
  browMat?: THREE.Material,
  browHex?: number
): THREE.Group {
  const eyeGroup = new THREE.Group();
  const { eyeballMat, pupilMat, glintMat } = getEyeMaterialSet(irisColor);

  // Hốc mắt sâu tối tạo độ chìm hốc mắt tự nhiên trên hộp sọ
  const socketGeom = new THREE.TorusGeometry(radius * 1.06, radius * 0.24, 6, 12);
  const socket = new THREE.Mesh(socketGeom, pupilMat);
  socket.position.z = -radius * 0.14;
  eyeGroup.add(socket);

  const eyeballGeom = new THREE.SphereGeometry(radius, 12, 10);
  eyeballGeom.computeVertexNormals();
  const eyeball = new THREE.Mesh(eyeballGeom, eyeballMat);

  // Con ngươi dọc sắc lẹm cho bò sát/khủng long/rồng/cá sấu; con ngươi tròn cho thú có vú & chim
  const pupilGeom = new THREE.SphereGeometry(radius * 0.56, 10, 8);
  if (isReptile) {
    pupilGeom.scale(0.28, 0.98, 0.45);
  } else {
    pupilGeom.scale(0.76, 0.76, 0.45);
  }
  pupilGeom.computeVertexNormals();
  const pupil = new THREE.Mesh(pupilGeom, pupilMat);
  pupil.position.z = radius * 0.74;

  // Điểm bắt sáng trên giác mạc phản quang
  const glint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.2, 6, 6), glintMat);
  glint.position.set(radius * 0.24, radius * 0.28, radius * 0.9);

  eyeGroup.add(eyeball, pupil, glint);

  if (browMat) {
    const browGeom = new THREE.SphereGeometry(radius * 1.24, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.48);
    browGeom.scale(1.16, 0.88, 1.2);
    browGeom.computeVertexNormals();
    if (browHex !== undefined) {
      paintVertexCounterShading(browGeom, browHex, browHex);
    }
    const brow = new THREE.Mesh(browGeom, browMat);
    brow.position.y = radius * 0.14;
    brow.rotation.x = -0.22;
    eyeGroup.add(brow);
  }

  markNoCastShadow(eyeGroup);
  return eyeGroup;
}

/** Yên cưỡi da thuộc có đệm ngồi, dây đai vòng bụng, khóa bạc (metalness 0.6) & túi hành trang 2 bên */
function makeSculptedSaddle(
  width: number,
  length: number,
  seatY: number,
  strapRadius: number,
  armored = false
): THREE.Group {
  const { leatherMat, cushionMat, strapMat, buckleMetalMat, bagMat } = getSaddleMaterialSet(armored);
  const saddle = new THREE.Group();

  // Khung yên da ôm lưng
  const seatGeom = new THREE.SphereGeometry(width * 0.58, 14, 10);
  seatGeom.scale(1.08, 0.24, length / width);
  seatGeom.computeVertexNormals();
  const seat = new THREE.Mesh(seatGeom, leatherMat);
  seat.position.set(0, seatY, 0);

  // Đệm ngồi da khâu êm ở trung tâm
  const cushionGeom = new THREE.SphereGeometry(width * 0.42, 12, 8);
  cushionGeom.scale(1.0, 0.2, (length / width) * 0.72);
  cushionGeom.computeVertexNormals();
  const cushion = new THREE.Mesh(cushionGeom, cushionMat);
  cushion.position.set(0, seatY + 0.06, -0.02);

  // Nắm yên trước (pommel) & tựa lưng sau (cantle)
  const pommelGeom = new THREE.CapsuleGeometry(width * 0.15, 0.14, 5, 8);
  pommelGeom.computeVertexNormals();
  const pommel = new THREE.Mesh(pommelGeom, strapMat);
  pommel.position.set(0, seatY + 0.16, length * 0.34);

  const cantleGeom = new THREE.SphereGeometry(width * 0.35, 10, 8);
  cantleGeom.scale(1.06, 0.68, 0.44);
  cantleGeom.computeVertexNormals();
  const cantle = new THREE.Mesh(cantleGeom, strapMat);
  cantle.position.set(0, seatY + 0.17, -length * 0.36);

  // Dây đai vòng qua bụng thú
  const girthGeom = new THREE.TorusGeometry(strapRadius, 0.062, 8, 18);
  girthGeom.computeVertexNormals();
  const girth = new THREE.Mesh(girthGeom, strapMat);
  girth.position.set(0, seatY - strapRadius * 0.72, 0);

  // Dây đai + bàn đạp + khóa kim loại ánh bạc (metalness 0.6) + túi hành trang 2 bên hông yên
  for (const side of [-1, 1]) {
    const stirrupStrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, strapRadius * 0.48, 0.08),
      strapMat
    );
    stirrupStrap.position.set(side * width * 0.56, seatY - strapRadius * 0.24, length * 0.08);
    const stirrupRing = new THREE.Mesh(
      new THREE.TorusGeometry(Math.max(0.07, width * 0.08), 0.02, 6, 10),
      buckleMetalMat
    );
    stirrupRing.position.set(side * width * 0.58, seatY - strapRadius * 0.48, length * 0.08);
    stirrupRing.rotation.y = Math.PI / 2;

    // Khóa kim loại ánh bạc cài trên dây đai hông
    const sideBuckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, Math.max(0.11, width * 0.14), Math.max(0.13, width * 0.16)),
      buckleMetalMat
    );
    sideBuckle.position.set(side * strapRadius * 0.96, seatY - strapRadius * 0.28, 0);

    // Túi hành trang (Saddlebag) 2 bên hông sau kèm nắp da & khóa bạc nhỏ
    const bagW = Math.max(0.14, width * 0.2);
    const bagH = Math.max(0.2, width * 0.28);
    const bagL = Math.max(0.24, length * 0.34);
    const bagBody = new THREE.Mesh(new THREE.BoxGeometry(bagW, bagH, bagL), bagMat);
    bagBody.position.set(side * width * 0.54, seatY - bagH * 0.38, -length * 0.22);
    bagBody.rotation.z = side * -0.14;
    const bagFlap = new THREE.Mesh(new THREE.BoxGeometry(bagW * 1.06, bagH * 0.34, bagL * 1.02), leatherMat);
    bagFlap.position.set(side * width * 0.55, seatY - bagH * 0.12, -length * 0.22);
    bagFlap.rotation.z = side * -0.14;
    const bagClasp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.06), buckleMetalMat);
    bagClasp.position.set(side * (width * 0.55 + bagW * 0.52), seatY - bagH * 0.28, -length * 0.22);

    saddle.add(stirrupStrap, stirrupRing, sideBuckle, bagBody, bagFlap, bagClasp);

    if (armored) {
      // Tấm giáp thép gia cường 2 bên mạn yên cho T-Rex, Spino, Giga, Apex & Rồng
      const flankPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, Math.max(0.24, width * 0.28), length * 0.78),
        buckleMetalMat
      );
      flankPlate.position.set(side * width * 0.58, seatY - 0.03, 0.02);
      flankPlate.rotation.z = side * -0.18;
      saddle.add(flankPlate);
    }
  }

  if (armored) {
    const frontRim = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.78, 0.1, 0.12),
      buckleMetalMat
    );
    frontRim.position.set(0, seatY + 0.15, length * 0.44);
    const backRim = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.86, 0.12, 0.12),
      buckleMetalMat
    );
    backRim.position.set(0, seatY + 0.19, -length * 0.45);
    saddle.add(frontRim, backRim);
  }

  saddle.add(seat, cushion, pommel, cantle, girth);
  markNoCastShadow(saddle);
  saddle.visible = false;
  return saddle;
}

/** Yên Bệ Đỡ sàn gỗ gia cường thép đồ sộ đặt trên lưng Titanosaur */
function makePlatformSaddle(
  width: number,
  length: number,
  seatY: number,
  strapRadius: number
): THREE.Group {
  const tex = getProceduralTextures();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x8d5b34,
    map: tex.barkDiffuse,
    bumpMap: tex.barkBump,
    bumpScale: 0.15,
    roughness: 0.88,
    metalness: 0.0,
    flatShading: true,
  });
  const plankMat = new THREE.MeshStandardMaterial({
    color: 0xb07d4f,
    map: tex.barkDiffuse,
    roughness: 0.86,
    metalness: 0.0,
    flatShading: true,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: tex.metalBrushedDiffuse,
    metalness: 0.75,
    roughness: 0.3,
  });
  const strapMat = makeOrganicMat(0x5c361f, 'leather', 0.88);
  const seatMat = makeOrganicMat(0x6b3e26, 'leather', 0.84);

  const saddle = new THREE.Group();
  const platW = width * 2.05;
  const platL = length * 2.35;
  const deckY = seatY + 0.16;

  // 2 dây đai bọc thép khổng lồ ôm quanh thân Titanosaur
  for (const sz of [-length * 0.62, length * 0.62]) {
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(strapRadius * 1.02, 0.09, 8, 22),
      strapMat
    );
    strap.position.set(0, seatY - strapRadius * 0.68, sz);
    saddle.add(strap);
  }

  // Khung dầm gỗ đỡ bên dưới sàn
  for (const bz of [-platL * 0.34, 0, platL * 0.34]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(platW * 0.96, 0.16, 0.22), woodMat);
    beam.position.set(0, deckY - 0.12, bz);
    saddle.add(beam);
  }

  // Mặt sàn gỗ rộng ghép ván + khung viền thép
  const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(platW, 0.14, platL), plankMat);
  mainDeck.position.set(0, deckY, 0);
  saddle.add(mainDeck);

  // Lan can gỗ & góc gia cường thép quanh bệ đỡ Titanosaur
  for (const side of [-1, 1]) {
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, platL), woodMat);
    sideRail.position.set(side * (platW * 0.48), deckY + 0.44, 0);
    const steelEdge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, platL + 0.08), steelMat);
    steelEdge.position.set(side * (platW * 0.5), deckY, 0);
    saddle.add(sideRail, steelEdge);

    for (const pz of [-platL * 0.45, 0, platL * 0.45]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.12), steelMat);
      post.position.set(side * (platW * 0.48), deckY + 0.24, pz);
      saddle.add(post);
    }
  }

  // Ghế chỉ huy bằng da bọc thép ở giữa phía trước bệ sàn
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.14, length * 0.62), seatMat);
  seatBase.position.set(0, deckY + 0.12, platL * 0.22);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.38, 0.12), steelMat);
  seatBack.position.set(0, deckY + 0.32, platL * 0.22 - length * 0.28);
  saddle.add(seatBase, seatBack);

  markNoCastShadow(saddle);
  saddle.visible = false;
  return saddle;
}

/**
 * Tạo đuôi hữu cơ 3 đốt nối tiếp nhau (tailSegments) uốn lượn mềm mại hình chữ S khi đi/bơi.
 */
function buildOrganicTail(
  startR: number,
  totalLen: number,
  dorsalHex: number,
  ventralHex: number,
  skinMat: THREE.Material,
  endTip?: THREE.Object3D,
  verticalRatio = 0.92
): { root: THREE.Group; segments: THREE.Group[] } {
  const segCount = 3;
  const segLen = totalLen / segCount;
  const segments: THREE.Group[] = [];
  let parent: THREE.Group | null = null;
  let root!: THREE.Group;

  for (let i = 0; i < segCount; i++) {
    const segGroup = new THREE.Group();
    if (i === 0) {
      root = segGroup;
    } else {
      segGroup.position.set(0, 0, -segLen * 0.92);
      parent!.add(segGroup);
    }

    const t0 = i / segCount;
    const t1 = (i + 1) / segCount;
    const r0 = Math.max(0.035, startR * Math.pow(1 - t0 * 0.86, 1.05));
    const rMid = Math.max(0.025, startR * Math.pow(1 - ((t0 + t1) * 0.5) * 0.86, 1.08));
    const r1 = i === segCount - 1 ? Math.max(0.014, startR * 0.07) : Math.max(0.028, startR * Math.pow(1 - t1 * 0.86, 1.08));

    const segGeom = createOrganicLoftGeometry(
      [
        { pos: [0, 0, 0.06], rx: r0 * 0.96, ry: r0 * verticalRatio * 0.96 },
        { pos: [0, -0.02 * i, -segLen * 0.5], rx: rMid, ry: rMid * verticalRatio },
        { pos: [0, -0.03 * i, -segLen], rx: r1, ry: r1 * verticalRatio },
      ],
      8,
      12,
      dorsalHex,
      ventralHex,
      0.8,
      i === 0,
      true
    );
    const mesh = new THREE.Mesh(segGeom, skinMat);
    segGroup.add(mesh);

    if (i === segCount - 1 && endTip) {
      endTip.position.z = -segLen * 0.96;
      segGroup.add(endTip);
    }

    segments.push(segGroup);
    parent = segGroup;
  }

  return { root, segments };
}

type FootStyle = 'clawed3' | 'raptor_sickle' | 'pillar' | 'paw' | 'talon' | 'flipper';

/**
 * Tạo chân giải phẫu có đùi cơ bắp -> khớp gối bo tròn -> cẳng chân thuôn -> bàn chân 3 ngón có móng vuốt đen!
 */
function buildOrganicLeg(
  thighLen: number,
  thighR: number,
  shinLen: number,
  shinR: number,
  footStyle: FootStyle,
  dorsalHex: number,
  ventralHex: number,
  skinMat: THREE.Material,
  clawMat: THREE.Material,
  side: 1 | -1 = 1
): THREE.Group {
  const legPivot = new THREE.Group();

  // Đùi cơ bắp cong nhẹ về sau -> khớp gối -> cẳng chân nghiêng tiến ra trước
  const kneeZ = footStyle === 'pillar' ? 0.02 : -thighLen * 0.14;
  const ankleZ = footStyle === 'pillar' ? 0.03 : footStyle === 'clawed3' || footStyle === 'raptor_sickle' ? 0.08 : 0.04;
  const totalH = thighLen + shinLen;

  const legNodes: SpineNode[] = [
    { pos: [0, 0.05, 0], rx: thighR * 0.98, ry: thighR * 1.15 },
    { pos: [0, -thighLen * 0.45, kneeZ * 0.5], rx: thighR * 0.88, ry: thighR * 1.05 },
    { pos: [0, -thighLen, kneeZ], rx: shinR * 1.12, ry: shinR * 1.12 },
    { pos: [0, -thighLen - shinLen * 0.52, (kneeZ + ankleZ) * 0.5], rx: shinR * 0.88, ry: shinR * 0.92 },
    { pos: [0, -totalH + 0.06, ankleZ], rx: shinR * 0.78, ry: shinR * 0.82 },
  ];
  const legGeom = createOrganicLoftGeometry(
    legNodes,
    14,
    12,
    dorsalHex,
    ventralHex,
    1.1,
    true,
    true
  );
  const legMesh = new THREE.Mesh(legGeom, skinMat);
  legPivot.add(legMesh);

  // Bàn chân & móng vuốt chạm mặt đất
  const footGroup = new THREE.Group();
  footGroup.position.set(0, -totalH + 0.05, ankleZ);

  if (footStyle === 'clawed3' || footStyle === 'raptor_sickle' || footStyle === 'talon') {
    const padGeom = paintVertexCounterShading(
      new THREE.SphereGeometry(shinR * 1.02, 10, 8),
      dorsalHex,
      ventralHex
    );
    padGeom.scale(1.15, 0.55, 1.35);
    padGeom.computeVertexNormals();
    const pad = new THREE.Mesh(padGeom, skinMat);
    pad.position.set(0, 0, shinR * 0.35);
    footGroup.add(pad);

    const toeAngles = [-0.36, 0, 0.36];
    toeAngles.forEach((ang, idx) => {
      const toeLen = idx === 1 ? shinR * 2.15 : shinR * 1.75;
      const toeGroup = new THREE.Group();
      toeGroup.rotation.y = ang;
      const toeGeom = new THREE.CapsuleGeometry(shinR * 0.32, toeLen * 0.58, 6, 8);
      toeGeom.rotateX(Math.PI / 2);
      toeGeom.computeVertexNormals();
      paintVertexCounterShading(toeGeom, dorsalHex, ventralHex);
      const toe = new THREE.Mesh(toeGeom, skinMat);
      toe.position.set(0, -shinR * 0.08, toeLen * 0.45);

      const isSickle = footStyle === 'raptor_sickle' && ((side > 0 && idx === 0) || (side < 0 && idx === 2));
      const clawPts = isSickle
        ? [
            new THREE.Vector3(0, 0.02, toeLen * 0.78),
            new THREE.Vector3(0, 0.14, toeLen * 1.05),
            new THREE.Vector3(0, -0.05, toeLen * 1.38),
          ]
        : [
            new THREE.Vector3(0, -shinR * 0.04, toeLen * 0.78),
            new THREE.Vector3(0, -shinR * 0.12, toeLen * 1.06),
            new THREE.Vector3(0, -shinR * 0.28, toeLen * 1.24),
          ];
      const claw = createCurvedHornMesh(
        clawPts,
        shinR * (isSickle ? 0.34 : 0.26),
        0.008,
        clawMat,
        6,
        6
      );
      markNoCastShadow(claw);
      toeGroup.add(toe, claw);
      footGroup.add(toeGroup);
    });
  } else if (footStyle === 'pillar') {
    const padGeom = paintVertexCounterShading(
      new THREE.CylinderGeometry(shinR * 0.96, shinR * 1.14, shinR * 0.75, 14),
      dorsalHex,
      ventralHex
    );
    padGeom.computeVertexNormals();
    const pad = new THREE.Mesh(padGeom, skinMat);
    pad.position.y = 0.04;
    footGroup.add(pad);
    for (let t = -1; t <= 1; t++) {
      const nailGeom = new THREE.SphereGeometry(shinR * 0.34, 8, 6);
      nailGeom.scale(0.85, 0.75, 0.95);
      nailGeom.computeVertexNormals();
      const nail = new THREE.Mesh(nailGeom, clawMat);
      nail.position.set(t * shinR * 0.56, -shinR * 0.12, shinR * 0.95);
      markNoCastShadow(nail);
      footGroup.add(nail);
    }
  } else if (footStyle === 'paw') {
    const pawGeom = paintVertexCounterShading(
      new THREE.SphereGeometry(shinR * 1.18, 12, 10),
      dorsalHex,
      ventralHex
    );
    pawGeom.scale(1.12, 0.58, 1.42);
    pawGeom.computeVertexNormals();
    const paw = new THREE.Mesh(pawGeom, skinMat);
    paw.position.set(0, 0, shinR * 0.42);
    footGroup.add(paw);
    for (let t = -1; t <= 1; t++) {
      const claw = createCurvedHornMesh(
        [
          new THREE.Vector3(t * shinR * 0.46, 0.02, shinR * 1.32),
          new THREE.Vector3(t * shinR * 0.48, -0.06, shinR * 1.72),
        ],
        shinR * 0.2,
        0.006,
        clawMat,
        5,
        6
      );
      footGroup.add(claw);
    }
  } else if (footStyle === 'flipper') {
    const flipGeom = createOrganicLoftGeometry(
      [
        { pos: [0, 0, 0], rx: shinR * 0.85, ry: shinR * 0.38 },
        { pos: [side * shinR * 1.8, -0.04, -shinR * 0.2], rx: shinR * 0.95, ry: shinR * 0.22 },
        { pos: [side * shinR * 3.6, -0.08, -shinR * 0.65], rx: shinR * 0.28, ry: shinR * 0.08 },
      ],
      10,
      10,
      dorsalHex,
      ventralHex
    );
    footGroup.add(new THREE.Mesh(flipGeom, skinMat));
  }

  legPivot.add(footGroup);
  return legPivot;
}

/**
 * Tạo màng cánh cong khí động học mượt mà có gân cánh nổi (cho Rồng, Pterosaur)
 * hoặc lông cánh xếp lớp mềm mại (cho Chim săn mồi).
 */
function createWingMembraneGeometry(
  span: number,
  chordRoot: number,
  chordTip: number,
  side: 1 | -1,
  scallops = 3
): THREE.BufferGeometry {
  const segX = 12;
  const segZ = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ix = 0; ix <= segX; ix++) {
    const u = ix / segX;
    const x = side * u * span;
    const leadZ = -Math.pow(u, 1.5) * chordRoot * 0.22;
    const baseChord = THREE.MathUtils.lerp(chordRoot, chordTip, Math.pow(u, 0.85));
    const scallopWave = Math.abs(Math.sin(u * Math.PI * scallops)) * (chordRoot * 0.16) * (1 - u * 0.5);
    const trailZ = leadZ - Math.max(0.06, baseChord - scallopWave);

    for (let iz = 0; iz <= segZ; iz++) {
      const v = iz / segZ;
      const z = THREE.MathUtils.lerp(leadZ, trailZ, v);
      // Độ cong khí động học (camber) nâng nhẹ ở giữa cánh
      const camber = Math.sin(v * Math.PI) * 0.12 * (1 - u * 0.45) - u * u * 0.08;
      positions.push(x, camber, z);
      uvs.push(u, v);
    }
  }

  const stride = segZ + 1;
  for (let ix = 0; ix < segX; ix++) {
    for (let iz = 0; iz < segZ; iz++) {
      const a = ix * stride + iz;
      const b = (ix + 1) * stride + iz;
      const c = (ix + 1) * stride + iz + 1;
      const d = ix * stride + iz + 1;
      if (side > 0) {
        indices.push(a, d, b);
        indices.push(b, d, c);
      } else {
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildOrganicWings(
  innerSpan: number,
  outerSpan: number,
  chord: number,
  style: 'feather' | 'membrane' | 'dragon',
  boneMat: THREE.Material,
  membraneMat: THREE.Material,
  accentMat: THREE.Material,
  attachX: number,
  attachY: number,
  attachZ: number,
  extraRearPair = false
): { wings: [THREE.Group, THREE.Group]; outerWings: [THREE.Group, THREE.Group] } {
  const buildSide = (side: 1 | -1) => {
    const root = new THREE.Group();
    root.position.set(side * attachX, attachY, attachZ);

    // Xương cánh trong (humerus -> khuỷu cánh)
    const innerSpar = createCurvedHornMesh(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * innerSpan * 0.55, 0.08, 0.06),
        new THREE.Vector3(side * innerSpan, 0.02, -0.05),
      ],
      chord * 0.12,
      chord * 0.085,
      boneMat,
      10,
      10
    );
    root.add(innerSpar);

    if (style === 'feather') {
      // Cánh chim săn mồi: lớp lông bao mượt + dải lông bay xếp lớp so le
      const innerPad = new THREE.Mesh(
        createWingMembraneGeometry(innerSpan, chord * 0.98, chord * 0.86, side, 2),
        boneMat
      );
      root.add(innerPad);
      const secCount = 6;
      for (let f = 0; f < secCount; f++) {
        const u = (f + 0.5) / secCount;
        const featherGeom = createOrganicLoftGeometry(
          [
            { pos: [0, 0, 0], rx: chord * 0.14, ry: 0.025 },
            { pos: [0, -0.02, -chord * 0.65], rx: chord * 0.16, ry: 0.018 },
            { pos: [0, -0.04, -chord * 1.15], rx: 0.02, ry: 0.008 },
          ],
          6,
          8
        );
        const feather = new THREE.Mesh(featherGeom, membraneMat);
        feather.position.set(side * u * innerSpan, 0.02, -0.04);
        feather.rotation.y = side * -0.14;
        root.add(feather);
      }
    } else {
      // Màng cánh mỏng uốn cong + các xương gân cánh tỏa quạt
      const innerMembrane = new THREE.Mesh(
        createWingMembraneGeometry(innerSpan, chord * 1.05, chord * 0.92, side, 2),
        membraneMat
      );
      root.add(innerMembrane);

      // Móng cánh ở khớp cổ tay (đặc trưng Rồng & Pterosaur)
      const thumbClaw = createCurvedHornMesh(
        [
          new THREE.Vector3(side * innerSpan, 0.05, 0.02),
          new THREE.Vector3(side * (innerSpan + 0.08), 0.16, 0.24),
          new THREE.Vector3(side * (innerSpan + 0.04), 0.08, 0.42),
        ],
        chord * 0.06,
        0.01,
        accentMat,
        6,
        7
      );
      root.add(thumbClaw);
    }

    // Đốt cánh ngoài (gập & vỗ trễ pha mượt mà)
    const outer = new THREE.Group();
    outer.position.set(side * innerSpan, 0.02, -0.05);

    const outerSpar = createCurvedHornMesh(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * outerSpan * 0.55, 0.05, -0.08),
        new THREE.Vector3(side * outerSpan, -0.04, -0.26),
      ],
      chord * 0.085,
      chord * 0.025,
      boneMat,
      10,
      8
    );
    outer.add(outerSpar);

    if (style === 'feather') {
      const outerPad = new THREE.Mesh(
        createWingMembraneGeometry(outerSpan, chord * 0.84, chord * 0.18, side, 1),
        boneMat
      );
      outer.add(outerPad);
      const priCount = 6;
      for (let f = 0; f < priCount; f++) {
        const u = f / (priCount - 1);
        const fLen = chord * (1.12 - u * 0.42);
        const fGeom = createOrganicLoftGeometry(
          [
            { pos: [0, 0, 0], rx: chord * 0.11, ry: 0.02 },
            { pos: [side * fLen * 0.35, -0.02, -fLen * 0.55], rx: chord * 0.12, ry: 0.014 },
            { pos: [side * fLen * 0.62, -0.04, -fLen], rx: 0.015, ry: 0.006 },
          ],
          6,
          8
        );
        const feather = new THREE.Mesh(fGeom, f % 2 === 0 ? membraneMat : accentMat);
        feather.position.set(side * u * outerSpan * 0.9, 0.01, -u * 0.18);
        outer.add(feather);
      }
    } else {
      const outerMembrane = new THREE.Mesh(
        createWingMembraneGeometry(outerSpan, chord * 0.92, chord * 0.12, side, 3),
        membraneMat
      );
      outer.add(outerMembrane);

      // 3 xương gân màng cánh tỏa từ khớp cánh ra mép sau
      const ribAngles = [0.22, 0.55, 0.88];
      for (const frac of ribAngles) {
        const rib = createCurvedHornMesh(
          [
            new THREE.Vector3(0, 0.02, 0),
            new THREE.Vector3(side * outerSpan * frac * 0.55, 0.06, -chord * (0.48 - frac * 0.14)),
            new THREE.Vector3(side * outerSpan * frac, -0.02, -chord * (0.94 - frac * 0.44)),
          ],
          chord * 0.042,
          0.012,
          boneMat,
          8,
          6
        );
        outer.add(rib);
      }
    }

    root.add(outer);

    // Đôi cánh sau thứ 2 (tổng 4 cánh cho Xeranox & Rhyniognatha)
    if (extraRearPair) {
      const rearGroup = new THREE.Group();
      rearGroup.position.set(0, -0.14, -chord * 0.72);
      rearGroup.rotation.y = side * -0.22;
      rearGroup.scale.setScalar(0.76);
      const rearSpar = createCurvedHornMesh(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(side * (innerSpan + outerSpan) * 0.5, 0.04, -0.08),
          new THREE.Vector3(side * (innerSpan + outerSpan) * 0.92, -0.05, -0.24),
        ],
        chord * 0.08,
        chord * 0.02,
        boneMat,
        8,
        7
      );
      const rearMem = new THREE.Mesh(
        createWingMembraneGeometry((innerSpan + outerSpan) * 0.92, chord * 0.76, chord * 0.12, side, 3),
        accentMat
      );
      rearGroup.add(rearSpar, rearMem);
      root.add(rearGroup);
    }

    return { root, outer };
  };

  const L = buildSide(1);
  const R = buildSide(-1);
  return {
    wings: [L.root, R.root],
    outerWings: [L.outer, R.outer],
  };
}

/**
 * Tạo đầu sinh vật hữu cơ có:
 * - Hộp sọ & mõm thuôn liền mạch (`createOrganicLoftGeometry`).
 * - Hàm dưới tách biệt (`jawPivot`) tự động há ra khi gầm/cắn + khoang miệng đỏ hồng.
 * - Hàng răng nanh trắng nhọn (cho thú ăn thịt / cá sấu / rồng / cá mập).
 * - Đôi mắt bóng có con ngươi dọc hoặc tròn + phụ kiện sừng/mào/diềm cổ.
 */
function buildOrganicHeadUnit(
  dorsalHex: number,
  ventralHex: number,
  skinMat: THREE.Material,
  accentMat: THREE.Material,
  fangMat: THREE.Material,
  mouthMat: THREE.Material,
  eyeColor: number,
  acc: NonNullable<CreatureConfig['accessories']>,
  headScale = 1,
  isHerbivore = false,
  isReptile = true,
  skullStyle: 'default' | 'boxy_apex' = 'default'
): { unit: THREE.Group; jawPivot: THREE.Group } {
  const unit = new THREE.Group();
  unit.scale.setScalar(headScale);

  const isCroc = Boolean(acc.crocSnout);
  const isBoxyApex = skullStyle === 'boxy_apex' && !isCroc && !isHerbivore;
  const snoutLen = isCroc ? 1.56 : isBoxyApex ? 1.18 : isHerbivore ? 0.82 : 0.96;

  // 1. Hộp sọ & hàm trên liền mạch theo hình thái từng loài (mõm cá sấu Spino, đầu vuông hàm bạnh Rex/Giga, mõm thon Raptor/Ăn cỏ)
  const upperNodes: SpineNode[] = isCroc
    ? [
        { pos: [0, 0.12, -0.06], rx: 0.34, ry: 0.28 },
        { pos: [0, 0.16, 0.3], rx: 0.32, ry: 0.26 },
        { pos: [0, 0.13, 0.78], rx: 0.19, ry: 0.15 },
        { pos: [0, 0.11, 1.32], rx: 0.15, ry: 0.12 },
        { pos: [0, 0.08, 1.62], rx: 0.13, ry: 0.1 },
      ]
    : isBoxyApex
    ? [
        { pos: [0, 0.16, -0.1], rx: 0.5, ry: 0.45 },
        { pos: [0, 0.25, 0.34], rx: 0.45, ry: 0.41 },
        { pos: [0, 0.21, 0.82], rx: 0.35, ry: 0.32 },
        { pos: [0, 0.17, 1.24], rx: 0.27, ry: 0.24 },
      ]
    : isHerbivore
    ? [
        { pos: [0, 0.12, -0.06], rx: 0.36, ry: 0.32 },
        { pos: [0, 0.16, 0.32], rx: 0.32, ry: 0.28 },
        { pos: [0, 0.1, 0.72], rx: 0.21, ry: 0.18 },
        { pos: [0, 0.04, 0.94], rx: 0.14, ry: 0.12 },
      ]
    : [
        { pos: [0, 0.14, -0.08], rx: 0.42, ry: 0.38 },
        { pos: [0, 0.22, 0.34], rx: 0.37, ry: 0.34 },
        { pos: [0, 0.18, 0.78], rx: 0.28, ry: 0.25 },
        { pos: [0, 0.14, 1.12], rx: 0.2, ry: 0.18 },
      ];

  const upperSkullGeom = createOrganicLoftGeometry(
    upperNodes,
    12,
    12,
    dorsalHex,
    ventralHex,
    1.0,
    true,
    true
  );
  const upperSkull = new THREE.Mesh(upperSkullGeom, skinMat);
  unit.add(upperSkull);

  // Gò xương mày nổi mạnh đặc trưng cho Rex / Giga / Carcharo
  if (isBoxyApex) {
    for (const side of [-1, 1]) {
      const browCrest = createCurvedHornMesh(
        [
          new THREE.Vector3(side * 0.34, 0.38, 0.2),
          new THREE.Vector3(side * 0.39, 0.44, 0.48),
          new THREE.Vector3(side * 0.32, 0.36, 0.74),
        ],
        0.095,
        0.04,
        skinMat,
        6,
        6
      );
      paintVertexCounterShading(browCrest.geometry, dorsalHex, dorsalHex);
      markNoCastShadow(browCrest);
      unit.add(browCrest);
    }
  }

  // Hai lỗ mũi (Nostrils) rõ nét gần chóp mõm
  const nostrilMat = getEyeMaterialSet(eyeColor).pupilMat;
  const nostrilZ = isCroc ? 1.46 : isBoxyApex ? 1.12 : isHerbivore ? 0.82 : 0.99;
  const nostrilX = isCroc ? 0.07 : isBoxyApex ? 0.15 : isHerbivore ? 0.085 : 0.11;
  const nostrilY = isCroc ? 0.145 : isBoxyApex ? 0.24 : isHerbivore ? 0.11 : 0.185;
  for (const side of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), nostrilMat);
    nostril.scale.set(0.65, 0.55, 1.35);
    nostril.position.set(side * nostrilX, nostrilY, nostrilZ);
    markNoCastShadow(nostril);
    unit.add(nostril);
  }

  // Vòm miệng trên
  const palateGeom = new THREE.SphereGeometry(isCroc ? 0.13 : isBoxyApex ? 0.25 : 0.2, 8, 6);
  palateGeom.scale(0.92, 0.22, snoutLen * 2.15);
  palateGeom.computeVertexNormals();
  const palate = new THREE.Mesh(palateGeom, mouthMat);
  palate.position.set(0, 0.02, snoutLen * 0.56);
  markNoCastShadow(palate);
  unit.add(palate);

  // Hàng răng nanh ngà xếp đều hàm trên (cho thú ăn thịt / cá sấu / rồng)
  if (!isHerbivore) {
    const fangZList = isCroc
      ? [0.64, 0.86, 1.08, 1.3, 1.5]
      : isBoxyApex
      ? [0.54, 0.72, 0.9, 1.06, 1.2]
      : [0.54, 0.72, 0.9, 1.05];
    const fangX = isCroc ? 0.115 : isBoxyApex ? 0.235 : 0.175;
    for (const tz of fangZList) {
      const taper = 1 - (tz - fangZList[0]) / (snoutLen * 1.45);
      const sx = Math.max(0.075, fangX * taper);
      for (const side of [-1, 1]) {
        const fang = createCurvedHornMesh(
          [
            new THREE.Vector3(side * sx, 0.04, tz),
            new THREE.Vector3(side * sx * 0.96, -0.06, tz + 0.01),
            new THREE.Vector3(side * sx * 0.9, isBoxyApex ? -0.155 : -0.125, tz - 0.02),
          ],
          isBoxyApex ? 0.036 : 0.028,
          0.004,
          fangMat,
          4,
          6
        );
        markNoCastShadow(fang);
        unit.add(fang);
      }
    }
  }

  // 2. Hàm dưới tách biệt có bản lề (`jawPivot`) để há miệng 35°–45° khi gầm hoặc cắn!
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.0, 0.14);

  const jawLen = isCroc ? 1.4 : isBoxyApex ? 1.06 : isHerbivore ? 0.72 : 0.92;
  const jawNodes: SpineNode[] = [
    { pos: [0, -0.06, 0.0], rx: isCroc ? 0.24 : isBoxyApex ? 0.37 : 0.29, ry: isCroc ? 0.11 : isBoxyApex ? 0.18 : 0.14 },
    { pos: [0, -0.09, jawLen * 0.45], rx: isCroc ? 0.15 : isBoxyApex ? 0.28 : 0.22, ry: isCroc ? 0.09 : isBoxyApex ? 0.15 : 0.12 },
    { pos: [0, -0.07, jawLen], rx: isCroc ? 0.11 : isBoxyApex ? 0.19 : 0.14, ry: isCroc ? 0.07 : isBoxyApex ? 0.11 : 0.09 },
  ];
  const jawGeom = createOrganicLoftGeometry(jawNodes, 8, 10, ventralHex, ventralHex, 0.8, true, true);
  const jawMesh = new THREE.Mesh(jawGeom, skinMat);
  jawPivot.add(jawMesh);

  // Lưỡi mềm nằm trong hàm dưới
  const tongueGeom = new THREE.SphereGeometry(isCroc ? 0.09 : isBoxyApex ? 0.16 : 0.13, 8, 6);
  tongueGeom.scale(0.82, 0.28, jawLen * 2.05);
  tongueGeom.computeVertexNormals();
  const tongue = new THREE.Mesh(tongueGeom, mouthMat);
  tongue.position.set(0, -0.01, jawLen * 0.46);
  markNoCastShadow(tongue);
  jawPivot.add(tongue);

  // Răng hàm dưới chĩa ngược lên khi há miệng
  if (!isHerbivore) {
    const lowZList = isCroc
      ? [0.46, 0.72, 0.98, 1.24]
      : isBoxyApex
      ? [0.36, 0.56, 0.76, 0.94]
      : [0.36, 0.56, 0.76];
    const lowX = isCroc ? 0.1 : isBoxyApex ? 0.19 : 0.145;
    for (const tz of lowZList) {
      const taper = 1 - tz / (jawLen * 1.4);
      const sx = Math.max(0.065, lowX * taper);
      for (const side of [-1, 1]) {
        const lFang = createCurvedHornMesh(
          [
            new THREE.Vector3(side * sx, -0.03, tz),
            new THREE.Vector3(side * sx * 0.96, isBoxyApex ? 0.075 : 0.06, tz - 0.01),
          ],
          isBoxyApex ? 0.028 : 0.022,
          0.004,
          fangMat,
          4,
          6
        );
        markNoCastShadow(lFang);
        jawPivot.add(lFang);
      }
    }
  }
  unit.add(jawPivot);

  // 3. Đôi mắt cầu phản quang nằm trong hốc mắt sâu có gò mày & đồng tử dọc/tròn
  const eyeX = isCroc ? 0.23 : isBoxyApex ? 0.37 : 0.31;
  const eyeY = isCroc ? 0.25 : isBoxyApex ? 0.32 : 0.28;
  const eyeZ = isCroc ? 0.38 : isBoxyApex ? 0.44 : 0.42;
  const eyeL = createCreatureEye(eyeColor, isBoxyApex ? 0.078 : 0.072, isReptile, skinMat, dorsalHex);
  eyeL.position.set(eyeX, eyeY, eyeZ);
  eyeL.rotation.y = 0.28;
  const eyeR = createCreatureEye(eyeColor, isBoxyApex ? 0.078 : 0.072, isReptile, skinMat, dorsalHex);
  eyeR.position.set(-eyeX, eyeY, eyeZ);
  eyeR.rotation.y = -0.28;
  unit.add(eyeL, eyeR);

  // Sống mũi đặc trưng Spinosaurus / Baryonyx
  if (isCroc) {
    const nasalCrest = createCurvedHornMesh(
      [
        new THREE.Vector3(0, 0.22, 0.55),
        new THREE.Vector3(0, 0.36, 0.66),
        new THREE.Vector3(0, 0.26, 0.85),
      ],
      0.06,
      0.015,
      accentMat,
      6,
      7
    );
    markNoCastShadow(nasalCrest);
    unit.add(nasalCrest);
  }

  // Sừng cong ngà cho Carno, Rồng, Cerberax, v.v.
  if (acc.horns) {
    for (const side of [-1, 1]) {
      const horn = createCurvedHornMesh(
        [
          new THREE.Vector3(side * 0.2, 0.36, 0.22),
          new THREE.Vector3(side * 0.34, 0.58, -0.02),
          new THREE.Vector3(side * 0.42, 0.72, -0.34),
        ],
        0.095,
        0.014,
        fangMat,
        8,
        8
      );
      markNoCastShadow(horn);
      unit.add(horn);
    }
  }

  // Mào cong mượt cho Parasaur / Raptor / Rồng
  if (acc.crest) {
    const crestPts = isHerbivore
      ? [
          new THREE.Vector3(0, 0.34, 0.26),
          new THREE.Vector3(0, 0.54, -0.18),
          new THREE.Vector3(0, 0.64, -0.78),
          new THREE.Vector3(0, 0.58, -1.24),
        ]
      : [
          new THREE.Vector3(0, 0.34, 0.14),
          new THREE.Vector3(0, 0.52, -0.24),
          new THREE.Vector3(0, 0.44, -0.68),
        ];
    const crest = createCurvedHornMesh(crestPts, isHerbivore ? 0.12 : 0.1, 0.032, accentMat, 10, 9);
    crest.scale.set(0.58, 1, 1);
    unit.add(crest);
  }

  // Diềm cổ Dilophosaur
  if (acc.frill) {
    const frillShape = new THREE.Shape();
    frillShape.absarc(0, 0, 0.62, -Math.PI * 0.15, Math.PI * 1.15, false);
    const frillGeom = new THREE.ExtrudeGeometry(frillShape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 3,
      curveSegments: 16,
    });
    frillGeom.center();
    frillGeom.computeVertexNormals();
    const frill = new THREE.Mesh(frillGeom, accentMat);
    frill.position.set(0, 0.18, 0.0);
    frill.rotation.x = -0.18;
    unit.add(frill);
  }

  return { unit, jawPivot };
}

/** Tạo tấm vây buồm bán nguyệt lớn liền khối + 11 gai xương nổi cho Spinosaurus */
function createSpinoSail(
  membraneMat: THREE.Material,
  spineMat: THREE.Material
): THREE.Group {
  const sailGroup = new THREE.Group();

  const shape = new THREE.Shape();
  shape.moveTo(-1.18, 0.2);
  shape.bezierCurveTo(-1.12, 1.78, -0.35, 2.38, 0.08, 2.35);
  shape.bezierCurveTo(0.65, 2.28, 1.08, 1.56, 1.12, 0.24);
  shape.lineTo(-1.18, 0.2);

  const extrudeGeom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.028,
    bevelSegments: 3,
    curveSegments: 22,
  });
  extrudeGeom.translate(0, 0, -0.035);
  extrudeGeom.rotateY(Math.PI / 2);
  extrudeGeom.computeVertexNormals();

  const membrane = new THREE.Mesh(extrudeGeom, membraneMat);
  membrane.position.set(0, 0.22, -0.05);
  sailGroup.add(membrane);

  // 11 gai xương dọc vây buồm nổi 2 mặt
  const spineCount = 11;
  for (let i = 0; i < spineCount; i++) {
    const t = i / (spineCount - 1);
    const zPos = 1.0 - t * 2.08;
    const arch = Math.sin(t * Math.PI);
    const h = 0.55 + Math.pow(arch, 0.72) * 1.82;
    const rib = createCurvedHornMesh(
      [
        new THREE.Vector3(0, 0.34, zPos),
        new THREE.Vector3(0, 0.34 + h * 0.55, zPos - 0.04),
        new THREE.Vector3(0, 0.34 + h, zPos - 0.08),
      ],
      0.055,
      0.018,
      spineMat,
      6,
      7
    );
    sailGroup.add(rib);
  }

  return sailGroup;
}

/** Tạo tấm giáp ngũ giác nổi sóng dọc sống lưng Stegosaurus bằng ExtrudeGeometry */
function createStegoPlateMesh(heightScale: number, mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-0.22, 0);
  shape.lineTo(-0.34, 0.36 * heightScale);
  shape.lineTo(0.0, 0.92 * heightScale);
  shape.lineTo(0.32, 0.42 * heightScale);
  shape.lineTo(0.2, 0);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.025,
    bevelSegments: 3,
  });
  geom.translate(0, 0, -0.0225);
  geom.rotateY(Math.PI / 2);
  geom.computeVertexNormals();
  return new THREE.Mesh(geom, mat);
}

/** Tạo diềm cổ quạt có hoa văn nổi + viền gai ngà bo tròn cho Triceratops bằng ExtrudeGeometry */
function createTrikeFrill(
  frillMat: THREE.Material,
  patternMat: THREE.Material,
  ivoryMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.48, -0.15);
  shape.bezierCurveTo(-1.12, 0.22, -1.14, 1.08, -0.42, 1.24);
  shape.bezierCurveTo(-0.12, 1.32, 0.12, 1.32, 0.42, 1.24);
  shape.bezierCurveTo(1.14, 1.08, 1.12, 0.22, 0.48, -0.15);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geom.translate(0, 0, -0.06);
  geom.computeVertexNormals();

  const shield = new THREE.Mesh(geom, frillMat);
  g.add(shield);

  // Hoa văn đốm tròn & dải viền nổi 2 bên mặt trước diềm cổ Triceratops
  for (const side of [-1, 1]) {
    const motif = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.05, 10), patternMat);
    motif.rotation.x = Math.PI / 2;
    motif.position.set(side * 0.46, 0.66, 0.08);
    markNoCastShadow(motif);
    g.add(motif);

    const innerDot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.06, 8), ivoryMat);
    innerDot.rotation.x = Math.PI / 2;
    innerDot.position.set(side * 0.46, 0.66, 0.095);
    markNoCastShadow(innerDot);
    g.add(innerDot);
  }

  // 11 gai xương ngà viền quanh mép diềm cổ (epoccipitals) — đặt noCastShadow để tối ưu FPS
  for (let i = 0; i < 11; i++) {
    const a = -Math.PI * 0.46 + (i / 10) * Math.PI * 0.92;
    const rx = Math.sin(a) * 0.98;
    const ry = 0.28 + Math.cos(a) * 0.96;
    const ep = createCurvedHornMesh(
      [
        new THREE.Vector3(rx * 0.92, ry * 0.95, 0),
        new THREE.Vector3(rx * 1.16, ry * 1.14, -0.04),
      ],
      0.075,
      0.014,
      ivoryMat,
      4,
      6
    );
    markNoCastShadow(ep);
    g.add(ep);
  }

  g.rotation.x = -0.34;
  g.position.set(0, 0.06, -0.02);
  return g;
}

function isDescendant(child: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = child;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
}

// ============================================================================
// HỆ THỐNG 12 KHUNG SINH VẬT HỮU CƠ LIỀN MẠCH (60+ LOÀI)
// ============================================================================

function buildArchetypeRig(config: CreatureConfig): DinoMeshRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const legs: THREE.Group[] = [];
  const extraJawPivots: THREE.Group[] = [];

  const acc = config.accessories ?? {};
  // Bộ vật liệu PBR chuẩn theo nhóm chất liệu (`scales`, `feathers_fur`, `chitin_armor`) & phối màu 2 tông (lưng/bụng +25-35%)
  const matBundle = getCreatureMaterialBundle(config);
  const dorsalHex = matBundle.dorsalHex;
  const ventralHex = matBundle.ventralHex;
  const counterShadedMat = matBundle.counterShadedMat;
  const primaryMat = matBundle.primaryMat;
  const secondaryMat = matBundle.secondaryMat;
  const membraneMat = matBundle.membraneMat;
  const accentMat = matBundle.accentMat;
  const glowMat = matBundle.glowMat;
  const clawMat = matBundle.clawMat;
  const fangMat = matBundle.ivoryMat;
  const mouthMat = matBundle.mouthMat;

  const eyeColor = config.emissiveColor ?? (config.diet === 'herbivore' ? 0xf59e0b : 0xfbbf24);

  let tailPivot: THREE.Group | undefined;
  let tailSegments: THREE.Group[] | undefined;
  let headPivot: THREE.Group | undefined;
  let neckPivot: THREE.Group | undefined;
  let jawPivot: THREE.Group | undefined;
  let foreArms: [THREE.Group, THREE.Group] | undefined;
  let wings: [THREE.Group, THREE.Group] | undefined;
  let outerWings: [THREE.Group, THREE.Group] | undefined;
  let saddleMesh: THREE.Group | undefined;
  let saddleSeatRawY = 0.7;
  let saddleSeatRawZ = 0.0;

  // --------------------------------------------------------------------------
  // 1. THEROPOD (Rex, Giga, Carcha, Spino, Baryonyx, Carno, Allo, Raptor, Theri, Yuty, Parasaur, Cerberax...)
  // --------------------------------------------------------------------------
  if (config.archetype === 'theropod') {
    const isHerbivore = config.diet === 'herbivore';
    const isSpino = Boolean(acc.quadrupedStance && acc.sail);
    const isTheri = Boolean(isHerbivore && acc.claws);
    const isRaptorType = config.id === 'raptor' || config.id === 'megaraptor' || config.id === 'dilophosaur';

    if (isSpino) {
      // SPINOSAURUS: Thân dài hữu cơ liền mạch + Vây buồm bán nguyệt lớn có gai xương + Mõm cá sấu há hàm + Đuôi mái chèo bơi!
      const torsoGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0.0, -1.38], rx: 0.42, ry: 0.44 },
          { pos: [0, 0.06, -0.68], rx: 0.62, ry: 0.68 },
          { pos: [0, 0.1, 0.14], rx: 0.66, ry: 0.72 },
          { pos: [0, 0.12, 0.92], rx: 0.56, ry: 0.6 },
          { pos: [0, 0.22, 1.38], rx: 0.36, ry: 0.38 },
        ],
        20,
        16,
        dorsalHex,
        ventralHex,
        2.0
      );
      bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

      // Vây buồm bán nguyệt lớn có 11 xương sống lưng nổi
      bodyPivot.add(createSpinoSail(membraneMat, accentMat));

      // Đuôi bơi 3 đốt + vây chèo đuôi mượt
      const paddleFinShape = new THREE.Shape();
      paddleFinShape.moveTo(0, -0.05);
      paddleFinShape.bezierCurveTo(-0.35, 0.42, -1.15, 0.46, -1.65, 0.02);
      paddleFinShape.lineTo(0, -0.05);
      const paddleGeom = new THREE.ExtrudeGeometry(paddleFinShape, {
        depth: 0.04,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.015,
        bevelSegments: 2,
      });
      paddleGeom.translate(0, 0, -0.02);
      paddleGeom.rotateY(-Math.PI / 2);
      paddleGeom.computeVertexNormals();
      const tailRes = buildOrganicTail(0.42, 3.0, dorsalHex, ventralHex, counterShadedMat);
      const tailPaddle = new THREE.Mesh(paddleGeom, accentMat);
      tailPaddle.position.set(0, 0.08, -0.2);
      tailRes.segments[1].add(tailPaddle);
      tailPivot = tailRes.root;
      tailSegments = tailRes.segments;
      tailPivot.position.set(0, 0.0, -1.32);
      bodyPivot.add(tailPivot);

      // Cổ cong chữ S liền mạch -> đầu mõm dài cá sấu có hàm răng há được
      neckPivot = new THREE.Group();
      neckPivot.position.set(0, 0.22, 1.28);
      const neckGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0, 0], rx: 0.36, ry: 0.38 },
          { pos: [0, 0.26, 0.34], rx: 0.28, ry: 0.32 },
          { pos: [0, 0.56, 0.68], rx: 0.24, ry: 0.26 },
        ],
        12,
        14,
        dorsalHex,
        ventralHex,
        1.0
      );
      neckPivot.add(new THREE.Mesh(neckGeom, counterShadedMat));

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.56, 0.64);
      const headRes = buildOrganicHeadUnit(
        dorsalHex,
        ventralHex,
        counterShadedMat,
        accentMat,
        fangMat,
        mouthMat,
        eyeColor,
        acc,
        0.96,
        false,
        true
      );
      headPivot.add(headRes.unit);
      jawPivot = headRes.jawPivot;
      neckPivot.add(headPivot);
      bodyPivot.add(neckPivot);

      // 4 chân có đùi cơ bắp & móng vuốt đen 3 ngón
      for (const sx of [-0.52, 0.52]) {
        const frontLeg = buildOrganicLeg(0.58, 0.2, 0.56, 0.14, 'clawed3', dorsalHex, ventralHex, counterShadedMat, clawMat, sx > 0 ? 1 : -1);
        frontLeg.position.set(sx, -0.1, 0.88);
        bodyPivot.add(frontLeg);
        legs.push(frontLeg);
      }
      for (const sx of [-0.56, 0.56]) {
        const backLeg = buildOrganicLeg(0.68, 0.28, 0.62, 0.17, 'clawed3', dorsalHex, ventralHex, counterShadedMat, clawMat, sx > 0 ? 1 : -1);
        backLeg.position.set(sx, -0.06, -0.66);
        bodyPivot.add(backLeg);
        legs.push(backLeg);
      }

      saddleSeatRawY = 0.68;
      saddleSeatRawZ = 0.96;
      saddleMesh = makeSculptedSaddle(0.86, 0.85, saddleSeatRawY, 0.66, true);
      saddleMesh.position.z = saddleSeatRawZ;
    } else if (isTheri) {
      // THERIZINOSAURUS: Thân bầu đứng thẳng phủ lông vũ + cổ S dài + 2 tay có 3 MÓNG VUỐT LƯỠI HÁI CONG DÀI!
      const torsoGeom = createOrganicLoftGeometry(
        [
          { pos: [0, -0.36, -0.68], rx: 0.44, ry: 0.44 },
          { pos: [0, -0.04, -0.18], rx: 0.82, ry: 0.88 },
          { pos: [0, 0.44, 0.2], rx: 0.78, ry: 0.82 },
          { pos: [0, 0.92, 0.42], rx: 0.42, ry: 0.44 },
        ],
        18,
        16,
        dorsalHex,
        ventralHex,
        1.8
      );
      bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

      const tailRes = buildOrganicTail(0.38, 1.9, dorsalHex, ventralHex, counterShadedMat);
      tailPivot = tailRes.root;
      tailSegments = tailRes.segments;
      tailPivot.position.set(0, -0.34, -0.7);
      bodyPivot.add(tailPivot);

      neckPivot = new THREE.Group();
      neckPivot.position.set(0, 0.92, 0.4);
      const neckGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0, 0], rx: 0.34, ry: 0.34 },
          { pos: [0, 0.48, 0.14], rx: 0.24, ry: 0.26 },
          { pos: [0, 0.98, 0.22], rx: 0.19, ry: 0.2 },
        ],
        12,
        12,
        dorsalHex,
        ventralHex,
        1.2
      );
      neckPivot.add(new THREE.Mesh(neckGeom, counterShadedMat));

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.98, 0.2);
      const headRes = buildOrganicHeadUnit(
        dorsalHex,
        ventralHex,
        counterShadedMat,
        accentMat,
        fangMat,
        mouthMat,
        eyeColor,
        acc,
        0.72,
        true,
        true
      );
      headPivot.add(headRes.unit);
      jawPivot = headRes.jawPivot;
      neckPivot.add(headPivot);
      bodyPivot.add(neckPivot);

      for (const sx of [-0.54, 0.54]) {
        const legPivot = buildOrganicLeg(0.72, 0.28, 0.68, 0.18, 'clawed3', dorsalHex, ventralHex, counterShadedMat, clawMat, sx > 0 ? 1 : -1);
        legPivot.position.set(sx, -0.32, -0.08);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }

      // 2 tay trước giải phẫu + 3 móng vuốt lưỡi hái cong dài sắc lẹm!
      const armsPair: THREE.Group[] = [];
      for (const sx of [-0.66, 0.66]) {
        const side: 1 | -1 = sx > 0 ? 1 : -1;
        const armPivot = new THREE.Group();
        armPivot.position.set(sx, 0.56, 0.36);

        const armGeom = createOrganicLoftGeometry(
          [
            { pos: [0, 0, 0], rx: 0.16, ry: 0.16 },
            { pos: [side * 0.14, -0.34, 0.26], rx: 0.13, ry: 0.13 },
            { pos: [side * 0.18, -0.62, 0.72], rx: 0.11, ry: 0.11 },
          ],
          12,
          10,
          dorsalHex,
          ventralHex,
          1.0
        );
        armPivot.add(new THREE.Mesh(armGeom, counterShadedMat));

        for (let c = -1; c <= 1; c++) {
          const clawLen = c === 0 ? 1.48 : 1.28;
          const claw = createCurvedHornMesh(
            [
              new THREE.Vector3(side * 0.18 + c * 0.1, -0.62, 0.72),
              new THREE.Vector3(side * 0.18 + c * 0.12, -0.78, 0.72 + clawLen * 0.56),
              new THREE.Vector3(side * 0.18 + c * 0.13, -1.16, 0.72 + clawLen),
            ],
            0.056,
            0.008,
            clawMat,
            10,
            8
          );
          armPivot.add(claw);
        }

        bodyPivot.add(armPivot);
        armsPair.push(armPivot);
      }
      foreArms = [armsPair[0], armsPair[1]];

      saddleSeatRawY = 1.08;
      saddleSeatRawZ = 0.05;
      saddleMesh = makeSculptedSaddle(0.92, 0.92, saddleSeatRawY, 0.78);
      saddleMesh.position.z = saddleSeatRawZ;
    } else {
      // THEROPOD 2 CHÂN TIÊU CHUẨN (Rex, Giga, Carcha, Allo, Carno, Raptor, Baryonyx, Parasaur, Yuty, Cerberax...)
      const torsoGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0.04, -1.08], rx: 0.44, ry: 0.46 },
          { pos: [0, 0.02, -0.45], rx: 0.64, ry: 0.74 },
          { pos: [0, 0.08, 0.25], rx: 0.68, ry: 0.78 },
          { pos: [0, 0.22, 0.88], rx: 0.56, ry: 0.62 },
          { pos: [0, 0.36, 1.16], rx: 0.38, ry: 0.42 },
        ],
        20,
        16,
        dorsalHex,
        ventralHex,
        1.8
      );
      bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

      if (acc.sail) {
        // Sống lưng cao cong mượt cho Acrocanthosaurus
        const ridgeShape = new THREE.Shape();
        ridgeShape.moveTo(-0.92, 0.42);
        ridgeShape.bezierCurveTo(-0.52, 1.24, 0.28, 1.32, 0.88, 0.52);
        ridgeShape.lineTo(-0.92, 0.42);
        const ridgeGeom = new THREE.ExtrudeGeometry(ridgeShape, {
          depth: 0.14,
          bevelEnabled: true,
          bevelThickness: 0.05,
          bevelSize: 0.04,
          bevelSegments: 3,
        });
        ridgeGeom.translate(0, 0, -0.07);
        ridgeGeom.rotateY(Math.PI / 2);
        ridgeGeom.computeVertexNormals();
        bodyPivot.add(new THREE.Mesh(ridgeGeom, accentMat));
      }

      if (acc.spikes) {
        for (let i = 0; i < 7; i++) {
          const z = 0.72 - i * 0.28;
          const sp = createCurvedHornMesh(
            [
              new THREE.Vector3(0, 0.68 - i * 0.03, z),
              new THREE.Vector3(0, 0.96 - i * 0.03, z - 0.14),
            ],
            0.095,
            0.015,
            accentMat,
            5,
            6
          );
          markNoCastShadow(sp);
          bodyPivot.add(sp);
        }
      }

      if (acc.obsidianTitan) {
        // TITAN CHÚA TỂ: Giáp đá đen hắc diện thạch + đường vân dung nham vàng-đỏ phát sáng (emissive, 0 PointLight!)
        const obsidianPlateMat = makeOrganicMat(0x161419, 'armor', 0.62, 0x260805, 0.22);
        const magmaVeinMat = new THREE.MeshStandardMaterial({
          color: 0xffa62b,
          emissive: 0xff4500,
          emissiveIntensity: 1.45,
          roughness: 0.25,
          metalness: 0.1,
          flatShading: false,
        });
        magmaVeinMat.userData = { isMagmaVein: true };

        // 5 cặp mảnh giáp vai & sống lưng đá hắc diện thạch góc cạnh
        for (let i = 0; i < 5; i++) {
          const z = 0.85 - i * 0.42;
          const y = 0.66 - i * 0.04;
          for (const side of [-1, 1]) {
            const plateGeom = new THREE.DodecahedronGeometry(0.32 - i * 0.025, 0);
            plateGeom.scale(0.85, 1.25, 1.35);
            const plate = new THREE.Mesh(plateGeom, obsidianPlateMat);
            plate.position.set(side * (0.48 - i * 0.03), y - 0.06, z);
            plate.rotation.set(0.18, side * 0.35, -side * 0.42);
            bodyPivot.add(plate);

            // Vân dung nham phát sáng chạy dọc khe giáp 2 bên hông
            const vein = new THREE.Mesh(
              new THREE.CapsuleGeometry(0.055, 0.42, 4, 6),
              magmaVeinMat
            );
            vein.position.set(side * (0.64 - i * 0.04), y - 0.34, z + 0.04);
            vein.rotation.set(0.35, 0, side * 0.62);
            vein.userData.isMagmaVein = true;
            bodyPivot.add(vein);
          }

          // Tinh thể dung nham bùng cháy dọc sống lưng
          const crest = new THREE.Mesh(
            new THREE.ConeGeometry(0.15 - i * 0.014, 0.72 - i * 0.06, 5),
            magmaVeinMat
          );
          crest.position.set(0, y + 0.36, z - 0.05);
          crest.rotation.x = -0.32;
          crest.userData.isMagmaVein = true;
          bodyPivot.add(crest);
        }

        // Lõi ngực dung nham rực lửa phía trước ức
        const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), magmaVeinMat);
        chestCore.scale.set(1.15, 0.95, 0.65);
        chestCore.position.set(0, 0.08, 0.98);
        chestCore.userData.isMagmaVein = true;
        bodyPivot.add(chestCore);

        // Vầng hào quang tro tàn & lửa nhẹ (Additive Mesh không dùng PointLight để giữ FPS mượt)
        const auraMat = new THREE.MeshBasicMaterial({
          color: 0xff5a1f,
          transparent: true,
          opacity: 0.12,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        auraMat.userData = { isMagmaVein: true };
        const auraShell = new THREE.Mesh(new THREE.SphereGeometry(1.42, 12, 10), auraMat);
        auraShell.scale.set(0.95, 0.9, 1.35);
        auraShell.position.set(0, 0.25, 0.1);
        auraShell.userData.isMagmaVein = true;
        bodyPivot.add(auraShell);
      }

      if (acc.evolutionCrystals) {
        // EVOLUTION GIGA: Sống lưng tinh thể năng lượng tím-lam phát sáng (emissive nhẹ, 0 PointLight!)
        const crystalVioletMat = new THREE.MeshStandardMaterial({
          color: 0xc084fc,
          emissive: 0x9333ea,
          emissiveIntensity: 1.35,
          roughness: 0.2,
          metalness: 0.25,
          flatShading: false,
        });
        const crystalCyanMat = new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          emissive: 0x0284c7,
          emissiveIntensity: 1.4,
          roughness: 0.18,
          metalness: 0.3,
          flatShading: false,
        });

        // 7 gai tinh thể sắc nhọn dọc sống lưng + vảy năng lượng 2 bên vai & hông
        for (let i = 0; i < 7; i++) {
          const z = 1.02 - i * 0.36;
          const y = 0.68 - Math.abs(i - 2) * 0.04;
          const h = 0.78 - Math.abs(i - 2) * 0.08;
          const mainShard = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.16 - i * 0.01, 0),
            i % 2 === 0 ? crystalVioletMat : crystalCyanMat
          );
          mainShard.scale.set(0.58, h * 3.1, 0.95);
          mainShard.position.set(0, y + h * 0.38, z);
          mainShard.rotation.x = -0.34;
          markNoCastShadow(mainShard);
          bodyPivot.add(mainShard);

          if (i < 5) {
            for (const side of [-1, 1]) {
              const flankShard = new THREE.Mesh(
                new THREE.ConeGeometry(0.11 - i * 0.01, 0.56 - i * 0.05, 5),
                i % 2 === 0 ? crystalCyanMat : crystalVioletMat
              );
              flankShard.position.set(side * (0.48 - i * 0.03), y - 0.05, z + 0.03);
              flankShard.rotation.set(-0.22, 0, -side * 0.52);
              markNoCastShadow(flankShard);
              bodyPivot.add(flankShard);
            }
          }
        }

        // Lõi tinh thể ngực phía trước ức
        const evoCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), crystalCyanMat);
        evoCore.scale.set(1.1, 0.9, 0.65);
        evoCore.position.set(0, 0.1, 0.96);
        markNoCastShadow(evoCore);
        bodyPivot.add(evoCore);
      }

      if (acc.furMane) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const fluff = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), secondaryMat);
          fluff.scale.set(1.1, 0.95, 1.3);
          fluff.position.set(Math.cos(a) * 0.34, 0.34 + Math.sin(a) * 0.24, 0.86);
          bodyPivot.add(fluff);
        }
      }

      // Đuôi 3 đốt uốn mượt
      const tailRes = buildOrganicTail(0.42, 2.5, dorsalHex, ventralHex, counterShadedMat);
      tailPivot = tailRes.root;
      tailSegments = tailRes.segments;
      tailPivot.position.set(0, 0.06, -1.04);
      bodyPivot.add(tailPivot);

      // Cổ cong mượt -> Đầu + Hàm dưới há được (hoặc 3 đầu cho Cerberax!)
      neckPivot = new THREE.Group();
      neckPivot.position.set(0, 0.36, 1.02);
      headPivot = new THREE.Group();

      const headCount = acc.heads ?? 1;
      if (headCount === 3) {
        // CERBERAX: 3 cổ uốn cong + 3 đầu nguyên tố Lửa / Sét / Độc đều há hàm riêng biệt!
        const triColors = [0xff4500, 0x38bdf8, 0x4ade80];
        const offsets: Array<[number, number, number]> = [
          [-0.58, 0.08, -0.38],
          [0, 0.24, 0],
          [0.58, 0.08, 0.38],
        ];
        offsets.forEach(([ox, oy, yaw], idx) => {
          const sub = new THREE.Group();
          sub.position.set(ox * 0.4, oy, 0);
          sub.rotation.y = yaw;
          const nGeom = createOrganicLoftGeometry(
            [
              { pos: [0, 0, 0], rx: 0.26, ry: 0.28 },
              { pos: [ox * 0.45, 0.32, 0.32], rx: 0.24, ry: 0.26 },
              { pos: [ox * 0.65, 0.62, 0.56], rx: 0.22, ry: 0.22 },
            ],
            10,
            12,
            dorsalHex,
            ventralHex,
            1.0
          );
          sub.add(new THREE.Mesh(nGeom, counterShadedMat));

          const headGlowMat = makeOrganicMat(triColors[idx], 'plain', 0.4, triColors[idx], 1.05);
          const hRes = buildOrganicHeadUnit(
            dorsalHex,
            ventralHex,
            counterShadedMat,
            headGlowMat,
            fangMat,
            mouthMat,
            triColors[idx],
            acc,
            0.86,
            false,
            true
          );
          hRes.unit.position.set(ox * 0.65, 0.62, 0.54);
          sub.add(hRes.unit);
          if (idx === 1) jawPivot = hRes.jawPivot;
          else extraJawPivots.push(hRes.jawPivot);
          headPivot!.add(sub);
        });
        neckPivot.add(headPivot);
      } else {
        const nGeom = createOrganicLoftGeometry(
          [
            { pos: [0, 0, -0.05], rx: 0.38, ry: 0.42 },
            { pos: [0, 0.34, 0.22], rx: 0.32, ry: 0.35 },
            { pos: [0, 0.62, 0.4], rx: 0.28, ry: 0.3 },
          ],
          12,
          14,
          dorsalHex,
          ventralHex,
          1.0
        );
        neckPivot.add(new THREE.Mesh(nGeom, counterShadedMat));

        headPivot.position.set(0, 0.62, 0.38);
        const isBoxyApexHead =
          config.id === 'rex' ||
          config.id === 'giganotosaurus' ||
          config.id === 'evolution_giga' ||
          config.id === 'carcharodontosaurus' ||
          config.id === 'acrocanthosaurus' ||
          config.id === 'apex_sovereign';
        const hRes = buildOrganicHeadUnit(
          dorsalHex,
          ventralHex,
          counterShadedMat,
          accentMat,
          fangMat,
          mouthMat,
          eyeColor,
          acc,
          isBoxyApexHead ? 1.12 : 1.05,
          isHerbivore,
          true,
          isBoxyApexHead ? 'boxy_apex' : 'default'
        );
        headPivot.add(hRes.unit);
        jawPivot = hRes.jawPivot;
        neckPivot.add(headPivot);
      }
      bodyPivot.add(neckPivot);

      // 2 chân sau cơ bắp (đùi to -> gối -> cẳng chân -> 3 ngón có móng vuốt đen, Raptor có móng liềm!)
      for (const sx of [-0.52, 0.52]) {
        const legPivot = buildOrganicLeg(
          0.76,
          0.28,
          0.74,
          0.17,
          isRaptorType ? 'raptor_sickle' : 'clawed3',
          dorsalHex,
          ventralHex,
          counterShadedMat,
          clawMat,
          sx > 0 ? 1 : -1
        );
        legPivot.position.set(sx, -0.1, -0.12);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }

      // 2 tay trước 2 đốt có móng vuốt
      const armsPair: THREE.Group[] = [];
      for (const sx of [-0.52, 0.52]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(sx, -0.02, 0.72);
        const armScale = acc.claws ? 1.55 : 1.0;
        const armGeom = createOrganicLoftGeometry(
          [
            { pos: [0, 0, 0], rx: 0.11, ry: 0.11 },
            { pos: [0, -0.24 * armScale, 0.12 * armScale], rx: 0.085, ry: 0.085 },
            { pos: [0, -0.34 * armScale, 0.34 * armScale], rx: 0.07, ry: 0.07 },
          ],
          8,
          8,
          dorsalHex,
          ventralHex,
          0.8
        );
        armPivot.add(new THREE.Mesh(armGeom, counterShadedMat));
        for (let c = -1; c <= 1; c++) {
          const claw = createCurvedHornMesh(
            [
              new THREE.Vector3(c * 0.055, -0.34 * armScale, 0.34 * armScale),
              new THREE.Vector3(c * 0.06, -0.46 * armScale, (0.48 + (acc.claws ? 0.24 : 0)) * armScale),
            ],
            0.028,
            0.005,
            clawMat,
            5,
            6
          );
          armPivot.add(claw);
        }
        bodyPivot.add(armPivot);
        armsPair.push(armPivot);
      }
      foreArms = [armsPair[0], armsPair[1]];

      saddleSeatRawY = 0.72;
      saddleSeatRawZ = 0.06;
      const isArmoredTheropod =
        config.id === 'rex' ||
        config.id === 'giganotosaurus' ||
        config.id === 'evolution_giga' ||
        config.id === 'carcharodontosaurus' ||
        config.id === 'cerberax' ||
        config.saddleItemId === 'saddle_apex' ||
        config.saddleItemId === 'saddle_tier2';
      saddleMesh = makeSculptedSaddle(0.95, 1.05, saddleSeatRawY, 0.72, isArmoredTheropod);
      saddleMesh.position.z = saddleSeatRawZ;
    }
  }

  // --------------------------------------------------------------------------
  // 2. QUADRUPED_ARMORED (Trike, Stego, Anky, Doed, Woolly Rhino, Boaratos, Magmasaur, Bison, Daeodon)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'quadruped_armored') {
    const isAnky = Boolean(acc.tailClub && acc.spikes);
    const isStego = Boolean(acc.stegoPlates);

    const torsoNodes: SpineNode[] = isAnky
      ? [
          { pos: [0, 0.0, -1.26], rx: 0.72, ry: 0.36 },
          { pos: [0, 0.08, -0.45], rx: 1.32, ry: 0.56 },
          { pos: [0, 0.1, 0.38], rx: 1.34, ry: 0.58 },
          { pos: [0, 0.04, 1.18], rx: 0.76, ry: 0.4 },
        ]
      : isStego
      ? [
          { pos: [0, -0.02, -1.32], rx: 0.56, ry: 0.58 },
          { pos: [0, 0.24, -0.38], rx: 0.92, ry: 0.96 },
          { pos: [0, 0.22, 0.44], rx: 0.88, ry: 0.88 },
          { pos: [0, 0.04, 1.24], rx: 0.52, ry: 0.54 },
        ]
      : [
          { pos: [0, 0.0, -1.24], rx: 0.68, ry: 0.64 },
          { pos: [0, 0.08, -0.36], rx: 1.04, ry: 0.88 },
          { pos: [0, 0.14, 0.46], rx: 1.08, ry: 0.92 },
          { pos: [0, 0.1, 1.2], rx: 0.68, ry: 0.64 },
        ];

    const torsoGeom = createOrganicLoftGeometry(
      torsoNodes,
      18,
      16,
      dorsalHex,
      ventralHex,
      2.0
    );
    bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

    if (isStego) {
      // STEGOSAURUS: 2 hàng tấm giáp ngũ giác so le trên lưng!
      const plateCount = 6;
      for (let i = 0; i < plateCount; i++) {
        const t = i / (plateCount - 1);
        const arch = Math.sin(t * Math.PI);
        const hScale = 0.58 + arch * 0.78;
        const zBase = 0.96 - i * 0.38;
        for (const side of [-1, 1]) {
          const plate = createStegoPlateMesh(hScale, accentMat);
          plate.position.set(
            side * 0.2,
            0.76 + arch * 0.28,
            zBase + (side > 0 ? 0.1 : -0.1)
          );
          plate.rotation.z = side * -0.16;
          bodyPivot.add(plate);
        }
      }
    } else if (isAnky) {
      // ANKYLOSAURUS: Mai giáp uốn cong + hàng gai nhọn cong hai bên hông & lưng
      for (let i = 0; i < 6; i++) {
        const zPos = 0.84 - i * 0.34;
        for (const side of [-1, 1]) {
          const sideSpike = createCurvedHornMesh(
            [
              new THREE.Vector3(side * 1.15, 0.1, zPos),
              new THREE.Vector3(side * 1.56, 0.18, zPos - 0.1),
              new THREE.Vector3(side * 1.78, 0.14, zPos - 0.24),
            ],
            0.13,
            0.016,
            accentMat,
            7,
            8
          );
          bodyPivot.add(sideSpike);
        }
        for (const sx of [-0.54, 0, 0.54]) {
          const stud = createCurvedHornMesh(
            [
              new THREE.Vector3(sx, sx === 0 ? 0.56 : 0.44, zPos),
              new THREE.Vector3(sx * 1.05, (sx === 0 ? 0.84 : 0.68), zPos - 0.08),
            ],
            0.11,
            0.018,
            accentMat,
            5,
            7
          );
          bodyPivot.add(stud);
        }
      }
    } else if (acc.spikes) {
      for (let i = 0; i < 5; i++) {
        for (const sx of [-0.58, 0, 0.58]) {
          const sp = createCurvedHornMesh(
            [
              new THREE.Vector3(sx, sx === 0 ? 0.84 : 0.48, 0.68 - i * 0.34),
              new THREE.Vector3(sx * 1.24, sx === 0 ? 1.18 : 0.72, 0.56 - i * 0.34),
            ],
            0.1,
            0.016,
            glowMat,
            5,
            7
          );
          bodyPivot.add(sp);
        }
      }
    }

    if (acc.furMane) {
      const humpGeom = new THREE.SphereGeometry(0.84, 16, 12);
      humpGeom.scale(1.12, 1.02, 0.96);
      humpGeom.computeVertexNormals();
      const hump = new THREE.Mesh(humpGeom, secondaryMat);
      hump.position.set(0, 0.44, 0.64);
      bodyPivot.add(hump);
    }

    // Chóp đuôi (Chùy nặng cho Anky/Doed hoặc 4 gai Thagomizer cho Stego)
    let tailTipObj: THREE.Object3D | undefined;
    if (acc.tailClub) {
      const clubGroup = new THREE.Group();
      const coreGeom = new THREE.SphereGeometry(isAnky ? 0.38 : 0.34, 14, 12);
      coreGeom.scale(1.15, 0.78, 1.15);
      coreGeom.computeVertexNormals();
      clubGroup.add(new THREE.Mesh(coreGeom, accentMat));
      for (const sx of [-0.28, 0.28]) {
        const lobeGeom = new THREE.SphereGeometry(isAnky ? 0.3 : 0.24, 12, 10);
        lobeGeom.scale(1.05, 0.85, 1.22);
        lobeGeom.computeVertexNormals();
        const lobe = new THREE.Mesh(lobeGeom, secondaryMat);
        lobe.position.set(sx, 0, -0.05);
        clubGroup.add(lobe);
      }
      tailTipObj = clubGroup;
    } else if (acc.tailSpikes) {
      const thagomizer = new THREE.Group();
      for (const tz of [0.22, -0.14]) {
        for (const side of [-1, 1]) {
          const sp = createCurvedHornMesh(
            [
              new THREE.Vector3(side * 0.08, 0.04, tz),
              new THREE.Vector3(side * 0.48, 0.2, tz - 0.14),
              new THREE.Vector3(side * 0.82, 0.34, tz - 0.3),
            ],
            0.078,
            0.01,
            clawMat,
            8,
            8
          );
          thagomizer.add(sp);
        }
      }
      tailTipObj = thagomizer;
    }

    const tailLen = isAnky ? 1.65 : isStego ? 1.6 : 1.24;
    const tailRes = buildOrganicTail(0.3, tailLen, dorsalHex, ventralHex, counterShadedMat, tailTipObj);
    tailPivot = tailRes.root;
    tailSegments = tailRes.segments;
    tailPivot.position.set(0, 0.02, -1.2);
    bodyPivot.add(tailPivot);

    // Đầu thú bọc giáp (có diềm cổ quạt + 3 sừng cong cho Trike, hoặc sừng tê giác/bò rừng)
    headPivot = new THREE.Group();
    headPivot.position.set(0, isAnky ? 0.06 : 0.18, 1.16);
    const skullRes = buildOrganicHeadUnit(
      dorsalHex,
      ventralHex,
      counterShadedMat,
      accentMat,
      fangMat,
      mouthMat,
      eyeColor,
      { ...acc, horns: false, frill: false },
      isStego ? 0.66 : isAnky ? 0.96 : 1.06,
      config.diet === 'herbivore',
      config.id !== 'woolly_rhino' && config.id !== 'giant_bison' && config.id !== 'daeodon'
    );
    headPivot.add(skullRes.unit);
    jawPivot = skullRes.jawPivot;

    if (acc.frill) {
      // TRICERATOPS: Diềm cổ quạt lớn có hoa văn nổi + viền gai ngà
      headPivot.add(createTrikeFrill(primaryMat, accentMat, fangMat));
    }

    if (acc.bullHorns) {
      for (const side of [-1, 1]) {
        const bHorn = createCurvedHornMesh(
          [
            new THREE.Vector3(side * 0.26, 0.32, 0.24),
            new THREE.Vector3(side * 0.64, 0.38, 0.28),
            new THREE.Vector3(side * 0.78, 0.74, 0.42),
          ],
          0.09,
          0.016,
          accentMat,
          10,
          9
        );
        headPivot.add(bHorn);
      }
    } else if (acc.horns) {
      if (acc.frill) {
        // TRICERATOPS: 2 sừng trán cong vút dài + 1 sừng mũi cong!
        for (const side of [-1, 1]) {
          const browHorn = createCurvedHornMesh(
            [
              new THREE.Vector3(side * 0.3, 0.36, 0.36),
              new THREE.Vector3(side * 0.42, 0.44, 0.94),
              new THREE.Vector3(side * 0.38, 0.66, 1.54),
            ],
            0.105,
            0.015,
            fangMat,
            12,
            10
          );
          headPivot.add(browHorn);
        }
        const noseHorn = createCurvedHornMesh(
          [
            new THREE.Vector3(0, 0.22, 0.88),
            new THREE.Vector3(0, 0.42, 1.02),
            new THREE.Vector3(0, 0.62, 0.98),
          ],
          0.088,
          0.015,
          fangMat,
          8,
          8
        );
        headPivot.add(noseHorn);
      } else if (isAnky) {
        for (const side of [-1, 1]) {
          const h1 = createCurvedHornMesh(
            [
              new THREE.Vector3(side * 0.36, 0.24, 0.16),
              new THREE.Vector3(side * 0.62, 0.32, -0.14),
            ],
            0.095,
            0.018,
            accentMat,
            6,
            8
          );
          const h2 = createCurvedHornMesh(
            [
              new THREE.Vector3(side * 0.38, 0.04, 0.14),
              new THREE.Vector3(side * 0.62, -0.02, -0.1),
            ],
            0.085,
            0.016,
            accentMat,
            6,
            8
          );
          headPivot.add(h1, h2);
        }
      } else {
        // Woolly Rhino: 2 sừng mũi cong về sau
        const mainHorn = createCurvedHornMesh(
          [
            new THREE.Vector3(0, 0.26, 0.86),
            new THREE.Vector3(0, 0.68, 1.02),
            new THREE.Vector3(0, 1.12, 0.84),
          ],
          0.135,
          0.02,
          fangMat,
          12,
          10
        );
        const rearHorn = createCurvedHornMesh(
          [
            new THREE.Vector3(0, 0.28, 0.56),
            new THREE.Vector3(0, 0.62, 0.52),
          ],
          0.085,
          0.018,
          fangMat,
          8,
          8
        );
        headPivot.add(mainHorn, rearHorn);
      }
    }

    if (acc.tusks) {
      for (const side of [-1, 1]) {
        const tusk = createCurvedHornMesh(
          [
            new THREE.Vector3(side * 0.26, -0.02, 0.64),
            new THREE.Vector3(side * 0.44, 0.08, 0.94),
            new THREE.Vector3(side * 0.48, 0.34, 0.92),
          ],
          0.075,
          0.012,
          fangMat,
          9,
          8
        );
        headPivot.add(tusk);
      }
    }
    bodyPivot.add(headPivot);

    // 4 chân trụ khỏe mạnh có móng bàn chân
    const legX = isAnky ? 0.9 : 0.72;
    const thighH = isAnky ? 0.34 : 0.48;
    const shinH = isAnky ? 0.34 : 0.48;
    for (const [lx, lz] of [
      [-legX, 0.68],
      [legX, 0.68],
      [-legX, -0.68],
      [legX, -0.68],
    ]) {
      const legPivot = buildOrganicLeg(
        thighH,
        0.24,
        shinH,
        0.19,
        'pillar',
        dorsalHex,
        ventralHex,
        counterShadedMat,
        clawMat,
        lx > 0 ? 1 : -1
      );
      legPivot.position.set(lx, -0.18, lz);
      bodyPivot.add(legPivot);
      legs.push(legPivot);
    }

    saddleSeatRawY = isAnky ? 0.62 : isStego ? 0.98 : 0.88;
    saddleSeatRawZ = 0.0;
    saddleMesh = makeSculptedSaddle(1.08, 0.96, saddleSeatRawY, 0.82);
  }

  // --------------------------------------------------------------------------
  // 3. SAUROPOD (Brontosaurus, Dreadnoughtus)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'sauropod') {
    const torsoGeom = createOrganicLoftGeometry(
      [
        { pos: [0, 0.04, -1.72], rx: 0.62, ry: 0.64 },
        { pos: [0, 0.16, -0.65], rx: 1.18, ry: 1.14 },
        { pos: [0, 0.32, 0.56], rx: 1.24, ry: 1.2 },
        { pos: [0, 0.58, 1.54], rx: 0.68, ry: 0.72 },
      ],
      20,
      16,
      dorsalHex,
      ventralHex,
      2.2
    );
    bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

    const tailRes = buildOrganicTail(0.52, 4.0, dorsalHex, ventralHex, counterShadedMat);
    tailPivot = tailRes.root;
    tailSegments = tailRes.segments;
    tailPivot.position.set(0, 0.04, -1.66);
    bodyPivot.add(tailPivot);

    // Cổ siêu dài hình chữ S mượt mà liền khối bằng CatmullRomCurve3!
    neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.56, 1.46);
    const longNeckGeom = createOrganicLoftGeometry(
      [
        { pos: [0, 0, 0], rx: 0.56, ry: 0.62 },
        { pos: [0, 0.95, 0.58], rx: 0.42, ry: 0.46 },
        { pos: [0, 2.05, 1.1], rx: 0.32, ry: 0.35 },
        { pos: [0, 3.15, 1.45], rx: 0.25, ry: 0.28 },
        { pos: [0, 3.65, 1.72], rx: 0.22, ry: 0.24 },
      ],
      20,
      14,
      dorsalHex,
      ventralHex,
      2.4
    );
    neckPivot.add(new THREE.Mesh(longNeckGeom, counterShadedMat));

    headPivot = new THREE.Group();
    headPivot.position.set(0, 3.62, 1.66);
    const sHead = buildOrganicHeadUnit(
      dorsalHex,
      ventralHex,
      counterShadedMat,
      accentMat,
      fangMat,
      mouthMat,
      eyeColor,
      acc,
      0.86,
      true,
      true
    );
    headPivot.add(sHead.unit);
    jawPivot = sHead.jawPivot;
    neckPivot.add(headPivot);
    bodyPivot.add(neckPivot);

    if (acc.dorsalRockPlates) {
      // Mỏm giáp đá núi đồ sộ chạy dọc sống lưng, vai & hông đặc trưng Titanosaur
      const rockPlateMat = makeOrganicMat(config.accentColor, 'armor', 0.94);
      const darkRockMat = makeOrganicMat(config.secondaryColor, 'armor', 0.95);
      const spinePlates: Array<[number, number, number, number, number]> = [
        [0, 1.38, 1.12, 0.56, 0.68],
        [0, 1.54, 0.52, 0.72, 0.88],
        [0, 1.56, -0.14, 0.76, 0.94],
        [0, 1.42, -0.78, 0.68, 0.82],
        [0, 1.18, -1.36, 0.52, 0.64],
      ];
      for (let i = 0; i < spinePlates.length; i++) {
        const [px, py, pz, r, h] = spinePlates[i];
        const crag = new THREE.Mesh(
          new THREE.DodecahedronGeometry(r, 0),
          i % 2 === 0 ? rockPlateMat : darkRockMat
        );
        crag.scale.set(0.72, h / r, 1.18);
        crag.position.set(px, py, pz);
        crag.rotation.set(-0.18 + (i - 2) * 0.08, i * 0.45, 0);
        bodyPivot.add(crag);
      }

      // Hai dãy mỏm đá bảo vệ sườn vai & hông Titanosaur
      for (const side of [-1, 1]) {
        for (const [ox, oy, oz, rad] of [
          [side * 1.06, 0.72, 0.88, 0.42],
          [side * 1.16, 0.76, 0.12, 0.48],
          [side * 1.04, 0.64, -0.68, 0.44],
        ]) {
          const osteo = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), rockPlateMat);
          osteo.scale.set(0.68, 0.85, 1.25);
          osteo.position.set(ox, oy, oz);
          osteo.rotation.set(0.12, side * 0.32, side * -0.42);
          bodyPivot.add(osteo);
        }
      }

      // Gờ giáp đá mọc dọc gáy cổ Titanosaur
      for (let i = 0; i < 4; i++) {
        const neckRock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.28 - i * 0.035, 0),
          rockPlateMat
        );
        neckRock.scale.set(0.65, 1.1, 0.95);
        neckRock.position.set(0, 0.55 + i * 0.76, 0.14 + i * 0.36);
        neckPivot.add(neckRock);
      }
    } else if (acc.spikes) {
      for (let i = 0; i < 6; i++) {
        const sp = createCurvedHornMesh(
          [
            new THREE.Vector3(0, 1.24, 0.95 - i * 0.44),
            new THREE.Vector3(0, 1.68, 0.82 - i * 0.44),
          ],
          0.13,
          0.02,
          accentMat,
          6,
          7
        );
        bodyPivot.add(sp);
      }
    }

    for (const [lx, lz] of [
      [-0.86, 1.02],
      [0.86, 1.02],
      [-0.86, -1.02],
      [0.86, -1.02],
    ]) {
      const legPivot = buildOrganicLeg(
        0.92,
        0.36,
        0.9,
        0.3,
        'pillar',
        dorsalHex,
        ventralHex,
        counterShadedMat,
        clawMat,
        lx > 0 ? 1 : -1
      );
      legPivot.position.set(lx, -0.22, lz);
      bodyPivot.add(legPivot);
      legs.push(legPivot);
    }

    saddleSeatRawY = 1.38;
    saddleSeatRawZ = 0.08;
    saddleMesh =
      config.id === 'titanosaur'
        ? makePlatformSaddle(1.22, 1.18, saddleSeatRawY, 1.08)
        : makeSculptedSaddle(1.22, 1.15, saddleSeatRawY, 1.08, config.saddleItemId === 'saddle_apex');
    saddleMesh.position.z = saddleSeatRawZ;
  }

  // --------------------------------------------------------------------------
  // 4. MAMMAL_PREDATOR (Mammoth/Deinotherium, Castoroides, Bears, Wolves, Big Cats...)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'mammal_predator') {
    if (acc.trunk) {
      // MAMMOTH & DEINOTHERIUM: Dáng Voi Cổ đại hữu cơ — đầu vòm, tai voi cong mềm, VÒI DÀI CONG S, 2 NGÀ CONG LỚN!
      const torsoGeom = createOrganicLoftGeometry(
        [
          { pos: [0, -0.08, -1.36], rx: 0.78, ry: 0.84 },
          { pos: [0, 0.14, -0.45], rx: 1.14, ry: 1.18 },
          { pos: [0, 0.36, 0.56], rx: 1.18, ry: 1.28 },
          { pos: [0, 0.32, 1.28], rx: 0.78, ry: 0.86 },
        ],
        18,
        16,
        dorsalHex,
        ventralHex,
        2.0
      );
      bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

      const tailRes = buildOrganicTail(0.14, 0.92, dorsalHex, ventralHex, counterShadedMat);
      tailPivot = tailRes.root;
      tailSegments = tailRes.segments;
      tailPivot.position.set(0, 0.02, -1.34);
      tailPivot.rotation.x = -0.68;
      bodyPivot.add(tailPivot);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.44, 1.18);

      const skullGeom = new THREE.SphereGeometry(0.68, 18, 14);
      skullGeom.scale(0.96, 1.18, 1.04);
      skullGeom.computeVertexNormals();
      const skull = new THREE.Mesh(skullGeom, primaryMat);
      skull.position.set(0, 0.28, 0.24);
      headPivot.add(skull);

      // Đôi tai voi mỏng cong mượt
      const earShape = new THREE.Shape();
      earShape.moveTo(0, 0.36);
      earShape.bezierCurveTo(0.64, 0.48, 0.78, -0.26, 0.28, -0.52);
      earShape.bezierCurveTo(0.05, -0.58, 0, -0.35, 0, 0.36);
      const earGeom = new THREE.ExtrudeGeometry(earShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2,
      });
      earGeom.computeVertexNormals();
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(earGeom, secondaryMat);
        ear.scale.x = side;
        ear.rotation.y = side * -0.45;
        ear.position.set(side * 0.56, 0.32, 0.06);
        headPivot.add(ear);
      }

      const eyeL = createCreatureEye(eyeColor, 0.072, false, primaryMat);
      eyeL.position.set(0.46, 0.36, 0.62);
      eyeL.rotation.y = 0.35;
      const eyeR = createCreatureEye(eyeColor, 0.072, false, primaryMat);
      eyeR.position.set(-0.46, 0.36, 0.62);
      eyeR.rotation.y = -0.35;
      headPivot.add(eyeL, eyeR);

      // Vòi voi dài liền khối uốn cong chữ S mượt mà
      const trunkGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0.14, 0.74], rx: 0.24, ry: 0.24 },
          { pos: [0, -0.28, 1.06], rx: 0.19, ry: 0.19 },
          { pos: [0, -0.82, 1.16], rx: 0.14, ry: 0.14 },
          { pos: [0, -1.32, 1.18], rx: 0.1, ry: 0.1 },
          { pos: [0, -1.48, 1.4], rx: 0.08, ry: 0.08 },
        ],
        18,
        12,
        dorsalHex,
        ventralHex,
        1.6
      );
      headPivot.add(new THREE.Mesh(trunkGeom, counterShadedMat));

      // 2 NGÀ CONG LỚN LIỀN MẠCH
      for (const side of [-1, 1]) {
        const tuskPts = acc.downwardTusks
          ? [
              new THREE.Vector3(side * 0.3, -0.22, 0.74),
              new THREE.Vector3(side * 0.36, -0.74, 0.76),
              new THREE.Vector3(side * 0.38, -1.24, 0.42),
              new THREE.Vector3(side * 0.36, -1.36, 0.14),
            ]
          : [
              new THREE.Vector3(side * 0.32, -0.06, 0.78),
              new THREE.Vector3(side * 0.56, -0.22, 1.44),
              new THREE.Vector3(side * 0.76, 0.22, 2.02),
              new THREE.Vector3(side * 0.72, 0.96, 2.18),
            ];
        headPivot.add(createCurvedHornMesh(tuskPts, 0.145, 0.022, fangMat, 16, 10));
      }
      bodyPivot.add(headPivot);

      for (const [lx, lz] of [
        [-0.68, 0.74],
        [0.68, 0.74],
        [-0.64, -0.78],
        [0.64, -0.78],
      ]) {
        const legPivot = buildOrganicLeg(
          0.78,
          0.32,
          0.74,
          0.27,
          'pillar',
          dorsalHex,
          ventralHex,
          counterShadedMat,
          clawMat,
          lx > 0 ? 1 : -1
        );
        legPivot.position.set(lx, -0.28, lz);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }

      saddleSeatRawY = 1.46;
      saddleSeatRawZ = 0.08;
      saddleMesh = makeSculptedSaddle(1.18, 1.1, saddleSeatRawY, 1.05);
      saddleMesh.position.z = saddleSeatRawZ;
    } else {
      const isBeaver = Boolean(acc.beaverTail);
      const torsoGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0.0, -0.94], rx: isBeaver ? 0.52 : 0.44, ry: isBeaver ? 0.44 : 0.46 },
          { pos: [0, 0.02, -0.32], rx: isBeaver ? 0.68 : 0.52, ry: isBeaver ? 0.52 : 0.5 },
          { pos: [0, 0.1, 0.45], rx: isBeaver ? 0.64 : 0.62, ry: isBeaver ? 0.52 : 0.62 },
          { pos: [0, 0.18, 0.96], rx: 0.42, ry: 0.44 },
        ],
        18,
        16,
        dorsalHex,
        ventralHex,
        1.8
      );
      bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

      if (acc.furMane) {
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), glowMat);
          tuft.scale.set(1.05, 0.95, 1.22);
          tuft.position.set(Math.cos(a) * 0.34, 0.2 + Math.sin(a) * 0.28, 0.84);
          bodyPivot.add(tuft);
        }
      }

      if (acc.woollyBody) {
        // Bộ lông cừu trắng dày xốp bo tròn bồng bềnh quanh thân cho Ovis
        const woolCoords: Array<[number, number, number, number]> = [
          [0, 0.24, 0.36, 0.56],
          [0, 0.22, -0.22, 0.58],
          [0, 0.16, -0.72, 0.44],
          [0.36, 0.12, 0.18, 0.42],
          [-0.36, 0.12, 0.18, 0.42],
          [0.34, 0.1, -0.36, 0.42],
          [-0.34, 0.1, -0.36, 0.42],
          [0, 0.32, 0.72, 0.38],
        ];
        for (const [wx, wy, wz, wr] of woolCoords) {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(wr, 12, 10), primaryMat);
          puff.position.set(wx, wy, wz);
          bodyPivot.add(puff);
        }
      }

      if (acc.wings) {
        // Màng lượn 2 bên hông (Maewing)
        for (const side of [-1, 1] as const) {
          const flap = new THREE.Mesh(
            createWingMembraneGeometry(0.75, 1.25, 0.72, side, 2),
            membraneMat
          );
          flap.position.set(side * 0.46, 0.04, 0.52);
          bodyPivot.add(flap);
        }
      }

      if (isBeaver) {
        tailPivot = new THREE.Group();
        tailPivot.position.set(0, -0.06, -0.92);
        const paddleGeom = createOrganicLoftGeometry(
          [
            { pos: [0, 0, 0], rx: 0.24, ry: 0.12 },
            { pos: [0, -0.05, -0.58], rx: 0.44, ry: 0.085 },
            { pos: [0, -0.08, -1.16], rx: 0.26, ry: 0.055 },
          ],
          10,
          12
        );
        tailPivot.add(new THREE.Mesh(paddleGeom, secondaryMat));
        tailSegments = [tailPivot];
        bodyPivot.add(tailPivot);
      } else {
        const tailRes = buildOrganicTail(0.2, 1.32, dorsalHex, ventralHex, counterShadedMat);
        tailPivot = tailRes.root;
        tailSegments = tailRes.segments;
        tailPivot.position.set(0, 0.12, -0.9);
        bodyPivot.add(tailPivot);
      }

      headPivot = new THREE.Group();
      headPivot.position.set(0, isBeaver ? 0.18 : 0.28, 0.92);
      const mHead = buildOrganicHeadUnit(
        dorsalHex,
        ventralHex,
        counterShadedMat,
        accentMat,
        fangMat,
        mouthMat,
        eyeColor,
        { ...acc, horns: false },
        isBeaver ? 0.82 : 0.88,
        config.diet === 'herbivore',
        false
      );
      headPivot.add(mHead.unit);
      jawPivot = mHead.jawPivot;

      // Đôi tai thú có vú (nhọn cho sói/mèo, tròn cho gấu/hải ly)
      for (const side of [-1, 1]) {
        const ear = isBeaver || config.id === 'dire_bear' || config.id === 'megatherium'
          ? new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), primaryMat)
          : createCurvedHornMesh(
              [
                new THREE.Vector3(0, 0, 0),
                new THREE.Vector3(side * 0.04, 0.24, -0.02),
              ],
              0.1,
              0.018,
              primaryMat,
              5,
              8
            );
        ear.position.set(side * 0.24, 0.38, 0.16);
        headPivot.add(ear);
      }

      if (acc.horns) {
        for (const side of [-1, 1]) {
          headPivot.add(
            createCurvedHornMesh(
              [
                new THREE.Vector3(side * 0.18, 0.36, 0.16),
                new THREE.Vector3(side * 0.26, 0.56, -0.14),
                new THREE.Vector3(side * 0.3, 0.64, -0.42),
              ],
              0.075,
              0.012,
              glowMat,
              8,
              8
            )
          );
        }
      }
      bodyPivot.add(headPivot);

      const tH = isBeaver ? 0.3 : 0.45;
      const sH = isBeaver ? 0.28 : 0.44;
      for (const [lx, lz] of [
        [-0.44, 0.6],
        [0.44, 0.6],
        [-0.44, -0.6],
        [0.44, -0.6],
      ]) {
        const legPivot = buildOrganicLeg(
          tH,
          0.17,
          sH,
          0.12,
          'paw',
          dorsalHex,
          ventralHex,
          counterShadedMat,
          clawMat,
          lx > 0 ? 1 : -1
        );
        legPivot.position.set(lx, -0.16, lz);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }

      saddleSeatRawY = 0.62;
      saddleSeatRawZ = 0.0;
      saddleMesh = makeSculptedSaddle(0.88, 0.92, saddleSeatRawY, 0.64);
    }
  }

  // --------------------------------------------------------------------------
  // 5. BIRD_FLYER (Argentavis, Snow Owl, Griffin)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'bird_flyer') {
    const torsoGeom = createOrganicLoftGeometry(
      [
        { pos: [0, -0.02, -1.04], rx: 0.34, ry: 0.32 },
        { pos: [0, 0.02, -0.25], rx: 0.72, ry: 0.66 },
        { pos: [0, 0.14, 0.48], rx: 0.74, ry: 0.68 },
        { pos: [0, 0.28, 0.98], rx: 0.42, ry: 0.42 },
      ],
      18,
      16,
      dorsalHex,
      ventralHex,
      1.8
    );
    bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

    // Quạt lông đuôi mượt mà
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.02, -1.02);
    for (let i = -2; i <= 2; i++) {
      const fGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0, 0], rx: 0.12, ry: 0.025 },
          { pos: [i * 0.12, 0.01, -0.52], rx: 0.15, ry: 0.018 },
          { pos: [i * 0.2, 0, -1.05], rx: 0.03, ry: 0.008 },
        ],
        8,
        8
      );
      const feather = new THREE.Mesh(fGeom, secondaryMat);
      tailPivot.add(feather);
    }
    tailSegments = [tailPivot];
    bodyPivot.add(tailPivot);

    // Cổ lông xù + đầu chim săn mồi có mỏ quặp sắc bén + hàm dưới mở được
    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.3, 0.86);
    const neckGeom = createOrganicLoftGeometry(
      [
        { pos: [0, -0.04, 0], rx: 0.4, ry: 0.38 },
        { pos: [0, 0.28, 0.1], rx: 0.32, ry: 0.3 },
        { pos: [0, 0.52, 0.22], rx: 0.28, ry: 0.26 },
      ],
      10,
      14,
      ventralHex,
      ventralHex,
      1.0
    );
    headPivot.add(new THREE.Mesh(neckGeom, secondaryMat));

    const skullGeom = new THREE.SphereGeometry(0.28, 16, 12);
    skullGeom.scale(0.95, 0.92, 1.18);
    skullGeom.computeVertexNormals();
    const skull = new THREE.Mesh(skullGeom, secondaryMat);
    skull.position.set(0, 0.56, 0.24);

    // Mỏ quặp chim ưng cong mượt
    const upperBeak = createCurvedHornMesh(
      [
        new THREE.Vector3(0, 0.57, 0.44),
        new THREE.Vector3(0, 0.54, 0.72),
        new THREE.Vector3(0, 0.41, 0.88),
      ],
      0.13,
      0.016,
      accentMat,
      9,
      9
    );
    jawPivot = new THREE.Group();
    jawPivot.position.set(0, 0.47, 0.42);
    const lowerBeak = createCurvedHornMesh(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.02, 0.28),
      ],
      0.08,
      0.014,
      accentMat,
      6,
      8
    );
    jawPivot.add(lowerBeak);

    const eyeL = createCreatureEye(eyeColor, 0.062, false, secondaryMat);
    eyeL.position.set(0.21, 0.6, 0.36);
    eyeL.rotation.y = 0.38;
    const eyeR = createCreatureEye(eyeColor, 0.062, false, secondaryMat);
    eyeR.position.set(-0.21, 0.6, 0.36);
    eyeR.rotation.y = -0.38;
    headPivot.add(skull, upperBeak, jawPivot, eyeL, eyeR);
    bodyPivot.add(headPivot);

    const wingRig = buildOrganicWings(
      1.48,
      1.42,
      1.04,
      'feather',
      primaryMat,
      secondaryMat,
      accentMat,
      0.62,
      0.18,
      0.16
    );
    wings = wingRig.wings;
    outerWings = wingRig.outerWings;
    bodyPivot.add(wings[0], wings[1]);

    for (const sx of [-0.32, 0.32]) {
      const legPivot = buildOrganicLeg(
        0.34,
        0.13,
        0.34,
        0.09,
        'talon',
        config.accentColor,
        config.accentColor,
        accentMat,
        clawMat,
        sx > 0 ? 1 : -1
      );
      legPivot.position.set(sx, -0.44, 0.06);
      bodyPivot.add(legPivot);
      legs.push(legPivot);
    }

    saddleSeatRawY = 0.72;
    saddleSeatRawZ = 0.05;
    saddleMesh = makeSculptedSaddle(0.96, 0.84, saddleSeatRawY, 0.72);
    saddleMesh.position.z = saddleSeatRawZ;
  }

  // --------------------------------------------------------------------------
  // 6. PTEROSAUR (Pteranodon, Quetzal, Tapejara, Desmodus, Rhyniognatha)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'pterosaur') {
    const torsoGeom = createOrganicLoftGeometry(
      [
        { pos: [0, -0.02, -0.62], rx: 0.2, ry: 0.2 },
        { pos: [0, 0.04, 0.04], rx: 0.36, ry: 0.32 },
        { pos: [0, 0.14, 0.62], rx: 0.26, ry: 0.26 },
      ],
      14,
      14,
      dorsalHex,
      ventralHex,
      1.4
    );
    bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.14, 0.58);
    const neckGeom = createOrganicLoftGeometry(
      [
        { pos: [0, 0, 0], rx: 0.2, ry: 0.2 },
        { pos: [0, 0.22, 0.26], rx: 0.15, ry: 0.16 },
        { pos: [0, 0.38, 0.46], rx: 0.18, ry: 0.18 },
      ],
      10,
      12,
      dorsalHex,
      ventralHex,
      1.0
    );
    headPivot.add(new THREE.Mesh(neckGeom, counterShadedMat));

    const beakUpper = createCurvedHornMesh(
      [
        new THREE.Vector3(0, 0.42, 0.52),
        new THREE.Vector3(0, 0.39, 1.04),
        new THREE.Vector3(0, 0.36, 1.56),
      ],
      0.13,
      0.015,
      accentMat,
      10,
      9
    );
    jawPivot = new THREE.Group();
    jawPivot.position.set(0, 0.33, 0.52);
    const beakLower = createCurvedHornMesh(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.01, 0.92),
      ],
      0.085,
      0.012,
      secondaryMat,
      8,
      8
    );
    jawPivot.add(beakLower);

    const eyeL = createCreatureEye(eyeColor, 0.054, true, primaryMat);
    eyeL.position.set(0.16, 0.44, 0.54);
    eyeL.rotation.y = 0.35;
    const eyeR = createCreatureEye(eyeColor, 0.054, true, primaryMat);
    eyeR.position.set(-0.16, 0.44, 0.54);
    eyeR.rotation.y = -0.35;
    headPivot.add(beakUpper, jawPivot, eyeL, eyeR);

    if (acc.crest) {
      const crest = createCurvedHornMesh(
        [
          new THREE.Vector3(0, 0.46, 0.42),
          new THREE.Vector3(0, 0.62, 0.04),
          new THREE.Vector3(0, 0.7, -0.44),
        ],
        0.12,
        0.015,
        secondaryMat,
        10,
        8
      );
      crest.scale.set(0.36, 1, 1);
      headPivot.add(crest);
    }
    bodyPivot.add(headPivot);

    const wingRig = buildOrganicWings(
      1.18,
      1.12,
      0.9,
      'membrane',
      primaryMat,
      membraneMat,
      accentMat,
      0.28,
      0.12,
      0.14,
      Boolean(acc.extraWings)
    );
    wings = wingRig.wings;
    outerWings = wingRig.outerWings;
    bodyPivot.add(wings[0], wings[1]);

    for (const sx of [-0.2, 0.2]) {
      const legPivot = buildOrganicLeg(
        0.3,
        0.08,
        0.28,
        0.055,
        'talon',
        dorsalHex,
        ventralHex,
        counterShadedMat,
        clawMat,
        sx > 0 ? 1 : -1
      );
      legPivot.position.set(sx, -0.18, -0.26);
      bodyPivot.add(legPivot);
      legs.push(legPivot);
    }

    saddleSeatRawY = 0.38;
    saddleSeatRawZ = 0.0;
    saddleMesh = makeSculptedSaddle(0.68, 0.72, saddleSeatRawY, 0.44);
  }

  // --------------------------------------------------------------------------
  // 7. DRAGON (Wyvern & 11 Rồng Dragontopia — hỗ trợ 2 đầu Khoron & 4 cánh Xeranox!)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'dragon') {
    const torsoGeom = createOrganicLoftGeometry(
      [
        { pos: [0, 0.02, -1.24], rx: 0.46, ry: 0.46 },
        { pos: [0, 0.08, -0.42], rx: 0.68, ry: 0.68 },
        { pos: [0, 0.16, 0.48], rx: 0.78, ry: 0.76 },
        { pos: [0, 0.28, 1.18], rx: 0.48, ry: 0.5 },
      ],
      20,
      16,
      dorsalHex,
      ventralHex,
      2.0
    );
    bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

    // Lõi ngực phát sáng nguyên tố rồng
    const coreChestGeom = new THREE.SphereGeometry(0.54, 14, 12);
    coreChestGeom.scale(0.92, 0.58, 1.25);
    coreChestGeom.computeVertexNormals();
    const coreChest = new THREE.Mesh(coreChestGeom, glowMat);
    coreChest.position.set(0, -0.22, 0.46);
    bodyPivot.add(coreChest);

    // Hàng gai lưng uốn cong phát sáng chạy dọc sống lưng rồng
    for (let i = 0; i < 8; i++) {
      const z = 0.92 - i * 0.29;
      const spine = createCurvedHornMesh(
        [
          new THREE.Vector3(0, 0.76 - i * 0.03, z),
          new THREE.Vector3(0, 1.12 - i * 0.03, z - 0.16),
          new THREE.Vector3(0, 1.22 - i * 0.03, z - 0.34),
        ],
        0.095,
        0.014,
        glowMat,
        7,
        7
      );
      bodyPivot.add(spine);
    }

    // Chóp đuôi rồng hình mũi giáo hoặc chùy nguyên tố (Wyvern Bão Táp có bộ 3 gai bão tố sắc bén ở chóp đuôi!)
    const tailTip: THREE.Object3D = acc.tailClub
      ? new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), glowMat)
      : (() => {
          const tipGroup = new THREE.Group();
          const spShape = new THREE.Shape();
          spShape.moveTo(0, 0.12);
          spShape.bezierCurveTo(0.42, -0.18, 0.34, -0.56, 0, -0.88);
          spShape.bezierCurveTo(-0.34, -0.56, -0.42, -0.18, 0, 0.12);
          const g = new THREE.ExtrudeGeometry(spShape, {
            depth: 0.06,
            bevelEnabled: true,
            bevelThickness: 0.02,
            bevelSize: 0.02,
            bevelSegments: 2,
          });
          g.rotateX(Math.PI / 2);
          g.computeVertexNormals();
          const spear = new THREE.Mesh(g, glowMat);
          markNoCastShadow(spear);
          tipGroup.add(spear);
          if (config.id === 'storm_wyvern') {
            for (const side of [-1, 1]) {
              const barb = createCurvedHornMesh(
                [
                  new THREE.Vector3(side * 0.12, 0.05, -0.14),
                  new THREE.Vector3(side * 0.44, 0.14, -0.48),
                ],
                0.065,
                0.012,
                fangMat,
                5,
                6
              );
              markNoCastShadow(barb);
              tipGroup.add(barb);
            }
          }
          return tipGroup;
        })();

    const tailRes = buildOrganicTail(0.44, 3.25, dorsalHex, ventralHex, counterShadedMat, tailTip);
    tailPivot = tailRes.root;
    tailSegments = tailRes.segments;
    tailPivot.position.set(0, 0.04, -1.18);
    bodyPivot.add(tailPivot);

    // Cổ rồng uốn lượn chữ S -> Đầu rồng có sừng uốn cong + bờm gai + hàm há phun lửa/nguyên tố!
    neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.28, 1.12);
    headPivot = new THREE.Group();

    const buildDragonHead = (ox: number, yaw: number, hScale: number, isPrimary: boolean) => {
      const hGroup = new THREE.Group();
      hGroup.position.set(ox * 0.45, 0, 0);
      hGroup.rotation.y = yaw;

      const neckGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0, 0], rx: 0.36, ry: 0.38 },
          { pos: [ox * 0.35, 0.46, 0.36], rx: 0.29, ry: 0.32 },
          { pos: [ox * 0.45, 0.96, 0.62], rx: 0.25, ry: 0.28 },
          { pos: [ox * 0.45, 1.24, 0.72], rx: 0.24, ry: 0.24 },
        ],
        14,
        12,
        dorsalHex,
        ventralHex,
        1.4
      );
      hGroup.add(new THREE.Mesh(neckGeom, counterShadedMat));

      const dHead = buildOrganicHeadUnit(
        dorsalHex,
        ventralHex,
        counterShadedMat,
        glowMat,
        fangMat,
        mouthMat,
        eyeColor,
        { ...acc, horns: true },
        hScale,
        false,
        true
      );
      dHead.unit.position.set(ox * 0.45, 1.22, 0.68);
      // Bờm gai sau đầu rồng
      for (const side of [-1, 1]) {
        const cheekHorn = createCurvedHornMesh(
          [
            new THREE.Vector3(side * 0.3, 0.14, 0.18),
            new THREE.Vector3(side * 0.54, 0.18, -0.18),
          ],
          0.07,
          0.012,
          glowMat,
          6,
          7
        );
        dHead.unit.add(cheekHorn);
      }
      hGroup.add(dHead.unit);

      if (isPrimary) jawPivot = dHead.jawPivot;
      else extraJawPivots.push(dHead.jawPivot);
      return hGroup;
    };

    if (acc.heads === 2) {
      // KHORON: Rồng Song Đầu tách rõ 2 cổ & 2 đầu đều há hàm!
      headPivot.add(
        buildDragonHead(-0.56, -0.26, 0.94, true),
        buildDragonHead(0.56, 0.26, 0.94, false)
      );
    } else {
      headPivot.add(buildDragonHead(0, 0, 1.08, true));
    }
    neckPivot.add(headPivot);
    bodyPivot.add(neckPivot);

    // Đôi cánh Rồng lớn có gân màng cánh (4 cánh cho XERANOX!)
    const wingRig = buildOrganicWings(
      1.98,
      1.92,
      1.32,
      'dragon',
      primaryMat,
      membraneMat,
      glowMat,
      0.62,
      0.34,
      0.26,
      Boolean(acc.extraWings)
    );
    wings = wingRig.wings;
    outerWings = wingRig.outerWings;
    bodyPivot.add(wings[0], wings[1]);

    for (const [lx, lz] of [
      [-0.58, 0.64],
      [0.58, 0.64],
      [-0.58, -0.68],
      [0.58, -0.68],
    ]) {
      const legPivot = buildOrganicLeg(
        0.58,
        0.22,
        0.56,
        0.15,
        'clawed3',
        dorsalHex,
        ventralHex,
        counterShadedMat,
        clawMat,
        lx > 0 ? 1 : -1
      );
      legPivot.position.set(lx, -0.24, lz);
      bodyPivot.add(legPivot);
      legs.push(legPivot);
    }

    saddleSeatRawY = 0.82;
    saddleSeatRawZ = 0.14;
    saddleMesh = makeSculptedSaddle(0.96, 1.05, saddleSeatRawY, 0.74);
    saddleMesh.position.z = saddleSeatRawZ;
  }

  // --------------------------------------------------------------------------
  // 8. AQUATIC_SHARK (Megalodon, Mosasaurus, Plesiosaur, Basilosaurus, Dunkleosteus, Helicoprion, Shastasaurus, Anglerfish)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'aquatic_shark') {
    const isPlesio = config.id === 'plesiosaur';

    // Thân cá/thú biển khí động học thuôn mượt liền khối (tuyệt đối KHÔNG có chân đi bộ)
    const torsoGeom = createOrganicLoftGeometry(
      [
        { pos: [0, 0, -1.45], rx: 0.34, ry: 0.38 },
        { pos: [0, 0.02, -0.6], rx: 0.56, ry: 0.62 },
        { pos: [0, 0.04, 0.38], rx: 0.62, ry: 0.66 },
        { pos: [0, 0.04, 1.25], rx: 0.46, ry: 0.48 },
      ],
      20,
      16,
      dorsalHex,
      ventralHex,
      2.0
    );
    bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

    if (!isPlesio) {
      // Vây lưng uốn cong sắc nét
      const dorsalShape = new THREE.Shape();
      dorsalShape.moveTo(-0.46, 0);
      dorsalShape.bezierCurveTo(-0.22, 0.56, -0.05, 0.94, -0.26, 1.08);
      dorsalShape.bezierCurveTo(0.18, 0.86, 0.42, 0.36, 0.54, 0);
      dorsalShape.closePath();
      const dorsalGeom = new THREE.ExtrudeGeometry(dorsalShape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.02,
        bevelSegments: 2,
      });
      dorsalGeom.translate(0, 0, -0.03);
      dorsalGeom.rotateY(Math.PI / 2);
      dorsalGeom.computeVertexNormals();
      const dorsal = new THREE.Mesh(dorsalGeom, primaryMat);
      dorsal.position.set(0, 0.52, 0.05);
      bodyPivot.add(dorsal);
    }

    // Vây bơi ngang khí động học
    const finZList = isPlesio || config.id === 'mosasaurus' ? [0.54, -0.68] : [0.44];
    for (const fz of finZList) {
      for (const side of [-1, 1] as const) {
        const fin = new THREE.Mesh(
          createWingMembraneGeometry(1.18, 0.56, 0.14, side, 1),
          secondaryMat
        );
        fin.position.set(side * 0.48, -0.18, fz);
        fin.rotation.z = side * -0.26;
        bodyPivot.add(fin);
      }
    }

    // Đuôi cá 3 đốt + vây đuôi hình lưỡi liềm mạnh mẽ
    const caudalShape = new THREE.Shape();
    caudalShape.moveTo(0, 0.16);
    caudalShape.bezierCurveTo(-0.25, 0.58, -0.68, 0.96, -0.84, 1.08);
    caudalShape.bezierCurveTo(-0.52, 0.52, -0.34, 0.14, -0.32, 0);
    caudalShape.bezierCurveTo(-0.34, -0.18, -0.5, -0.48, -0.72, -0.76);
    caudalShape.bezierCurveTo(-0.46, -0.58, -0.14, -0.24, 0, -0.16);
    caudalShape.closePath();
    const caudalGeom = new THREE.ExtrudeGeometry(caudalShape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    caudalGeom.translate(0, 0, -0.025);
    caudalGeom.rotateY(-Math.PI / 2);
    caudalGeom.computeVertexNormals();
    const tailFin = new THREE.Mesh(caudalGeom, primaryMat);

    const tailRes = buildOrganicTail(0.36, 1.7, dorsalHex, ventralHex, counterShadedMat, tailFin);
    tailPivot = tailRes.root;
    tailSegments = tailRes.segments;
    tailPivot.position.set(0, 0, -1.36);
    bodyPivot.add(tailPivot);

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.04, 1.18);
    if (isPlesio) {
      const longNeck = createOrganicLoftGeometry(
        [
          { pos: [0, 0, 0], rx: 0.3, ry: 0.3 },
          { pos: [0, 0.18, 0.85], rx: 0.21, ry: 0.22 },
          { pos: [0, 0.38, 1.68], rx: 0.17, ry: 0.17 },
        ],
        14,
        12,
        dorsalHex,
        ventralHex,
        1.5
      );
      headPivot.add(new THREE.Mesh(longNeck, counterShadedMat));
      const pHead = buildOrganicHeadUnit(
        dorsalHex,
        ventralHex,
        counterShadedMat,
        accentMat,
        fangMat,
        mouthMat,
        eyeColor,
        acc,
        0.72,
        false,
        true
      );
      pHead.unit.position.set(0, 0.34, 1.62);
      headPivot.add(pHead.unit);
      jawPivot = pHead.jawPivot;
    } else {
      const sHead = buildOrganicHeadUnit(
        dorsalHex,
        ventralHex,
        counterShadedMat,
        accentMat,
        fangMat,
        mouthMat,
        eyeColor,
        acc,
        1.14,
        false,
        true
      );
      sHead.unit.position.set(0, -0.08, -0.05);
      headPivot.add(sHead.unit);
      jawPivot = sHead.jawPivot;
    }

    if (acc.lureLight) {
      const stalk = createCurvedHornMesh(
        [
          new THREE.Vector3(0, 0.34, 0.28),
          new THREE.Vector3(0, 0.82, 0.64),
          new THREE.Vector3(0, 0.68, 1.16),
        ],
        0.04,
        0.015,
        secondaryMat,
        10,
        7
      );
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), glowMat);
      bulb.position.set(0, 0.64, 1.2);
      // Dùng vòng hào quang tự phát sáng thay vì thêm PointLight động (tránh biên dịch lại toàn bộ shader WebGL!)
      const lureHaloMat = MaterialCache.getOrCreate(
        `lure-halo-${config.emissiveColor ?? 0x38bdf8}`,
        () =>
          new THREE.MeshBasicMaterial({
            color: config.emissiveColor ?? 0x38bdf8,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
      );
      const lureHalo = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), lureHaloMat);
      lureHalo.position.copy(bulb.position);
      headPivot.add(stalk, bulb, lureHalo);
    }
    bodyPivot.add(headPivot);

    saddleSeatRawY = 0.64;
    saddleSeatRawZ = 0.32;
    saddleMesh = makeSculptedSaddle(0.84, 0.88, saddleSeatRawY, 0.6);
    saddleMesh.position.z = saddleSeatRawZ;
  }

  // --------------------------------------------------------------------------
  // 9. AQUATIC_CEPHALOPOD (Tusoteuthis, Palaeoctopus)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'aquatic_cephalopod') {
    const mantleGeom = createOrganicLoftGeometry(
      [
        { pos: [0, 0, -0.58], rx: 0.56, ry: 0.54 },
        { pos: [0, 0.04, 0.38], rx: 0.78, ry: 0.72 },
        { pos: [0, 0.02, 1.32], rx: 0.44, ry: 0.42 },
        { pos: [0, 0, 1.92], rx: 0.08, ry: 0.08 },
      ],
      18,
      16,
      dorsalHex,
      ventralHex,
      1.8
    );
    bodyPivot.add(new THREE.Mesh(mantleGeom, counterShadedMat));

    for (const side of [-1, 1] as const) {
      const fin = new THREE.Mesh(
        createWingMembraneGeometry(0.95, 0.82, 0.14, side, 1),
        secondaryMat
      );
      fin.position.set(side * 0.42, 0, 1.48);
      bodyPivot.add(fin);
    }

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0, -0.62);
    const headDome = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 14), secondaryMat);
    const eyeL = createCreatureEye(eyeColor, 0.13, true, primaryMat);
    eyeL.position.set(0.46, 0.14, 0.12);
    eyeL.rotation.y = 0.7;
    const eyeR = createCreatureEye(eyeColor, 0.13, true, primaryMat);
    eyeR.position.set(-0.46, 0.14, 0.12);
    eyeR.rotation.y = -0.7;
    headPivot.add(headDome, eyeL, eyeR);
    bodyPivot.add(headPivot);

    // 8 xúc tu uốn cong mượt mà
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -0.95);
    tailSegments = [tailPivot];
    for (let t = 0; t < 8; t++) {
      const a = (t / 8) * Math.PI * 2;
      const tentPivot = new THREE.Group();
      tentPivot.position.set(Math.cos(a) * 0.34, Math.sin(a) * 0.3, 0);
      const tentGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0, 0], rx: 0.13, ry: 0.13 },
          { pos: [Math.cos(a) * 0.24, Math.sin(a) * 0.24, -0.95], rx: 0.095, ry: 0.095 },
          { pos: [Math.cos(a) * 0.12, Math.sin(a) * 0.12, -1.85], rx: 0.055, ry: 0.055 },
          { pos: [Math.cos(a) * 0.34, Math.sin(a) * 0.34, -2.55], rx: 0.016, ry: 0.016 },
        ],
        14,
        10,
        dorsalHex,
        ventralHex,
        1.5
      );
      tentPivot.add(new THREE.Mesh(tentGeom, counterShadedMat));
      tailPivot.add(tentPivot);
      if (t < 4) legs.push(tentPivot);
    }
    bodyPivot.add(tailPivot);

    saddleSeatRawY = 0.72;
    saddleSeatRawZ = 0.3;
    saddleMesh = makeSculptedSaddle(0.86, 0.9, saddleSeatRawY, 0.72);
    saddleMesh.position.z = saddleSeatRawZ;
  }

  // --------------------------------------------------------------------------
  // 10. CROC_AMPHIBIAN (Deinosuchus, Sarco, Beelzebufo Frog, Karkinos Giant Crab)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'croc_amphibian') {
    if (acc.crabClaws) {
      // KARKINOS: Cua khổng lồ mai bo tròn, mắt có cuống, 2 càng lớn cong & 6 chân cua 2 đốt
      const carapaceGeom = new THREE.SphereGeometry(0.96, 20, 14);
      carapaceGeom.scale(1.26, 0.62, 1.06);
      carapaceGeom.computeVertexNormals();
      bodyPivot.add(new THREE.Mesh(carapaceGeom, primaryMat));

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        bodyPivot.add(
          createCurvedHornMesh(
            [
              new THREE.Vector3(Math.cos(a) * 0.86, 0.28, Math.sin(a) * 0.72),
              new THREE.Vector3(Math.cos(a) * 1.05, 0.56, Math.sin(a) * 0.85),
            ],
            0.095,
            0.016,
            accentMat,
            5,
            7
          )
        );
      }

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.18, 0.86);
      for (const sx of [-0.32, 0.32]) {
        const stalk = createCurvedHornMesh(
          [
            new THREE.Vector3(sx, 0.08, 0.06),
            new THREE.Vector3(sx, 0.34, 0.12),
          ],
          0.055,
          0.045,
          secondaryMat,
          5,
          8
        );
        const eye = createCreatureEye(eyeColor, 0.088, false);
        eye.position.set(sx, 0.38, 0.14);
        headPivot.add(stalk, eye);
      }
      for (const side of [-1, 1]) {
        const armGeom = createOrganicLoftGeometry(
          [
            { pos: [side * 0.72, 0.0, 0.02], rx: 0.17, ry: 0.16 },
            { pos: [side * 1.08, 0.2, 0.45], rx: 0.2, ry: 0.18 },
            { pos: [side * 1.06, 0.38, 0.94], rx: 0.28, ry: 0.24 },
          ],
          12,
          10,
          dorsalHex,
          ventralHex,
          1.0
        );
        headPivot.add(new THREE.Mesh(armGeom, counterShadedMat));
        // Hai gọng càng cong kẹp sắc bén
        const upperPincer = createCurvedHornMesh(
          [
            new THREE.Vector3(side * 1.06, 0.46, 0.96),
            new THREE.Vector3(side * 0.96, 0.56, 1.44),
            new THREE.Vector3(side * 0.78, 0.44, 1.66),
          ],
          0.14,
          0.02,
          accentMat,
          8,
          8
        );
        const lowerPincer = createCurvedHornMesh(
          [
            new THREE.Vector3(side * 1.06, 0.28, 0.96),
            new THREE.Vector3(side * 0.94, 0.22, 1.4),
            new THREE.Vector3(side * 0.8, 0.32, 1.62),
          ],
          0.12,
          0.018,
          accentMat,
          8,
          8
        );
        headPivot.add(upperPincer, lowerPincer);
      }
      bodyPivot.add(headPivot);

      for (const side of [-1, 1]) {
        for (let l = 0; l < 3; l++) {
          const legPivot = new THREE.Group();
          legPivot.position.set(side * 0.92, -0.04, 0.44 - l * 0.46);
          const crabLegGeom = createOrganicLoftGeometry(
            [
              { pos: [0, 0, 0], rx: 0.11, ry: 0.11 },
              { pos: [side * 0.52, 0.16, 0], rx: 0.09, ry: 0.09 },
              { pos: [side * 0.78, -0.58, 0], rx: 0.055, ry: 0.055 },
              { pos: [side * 0.68, -0.96, 0], rx: 0.02, ry: 0.02 },
            ],
            12,
            8,
            dorsalHex,
            ventralHex,
            1.0
          );
          legPivot.add(new THREE.Mesh(crabLegGeom, counterShadedMat));
          bodyPivot.add(legPivot);
          if (l < 2) legs.push(legPivot);
        }
      }

      saddleSeatRawY = 0.64;
      saddleSeatRawZ = 0.0;
      saddleMesh = makeSculptedSaddle(0.95, 0.85, saddleSeatRawY, 0.65);
    } else if (acc.frogBody) {
      // BEELZEBUFO: Ếch khổng lồ thân bầu mượt không đuôi + miệng rộng há được + 2 chân sau bật nhảy mạnh
      const torsoGeom = createOrganicLoftGeometry(
        [
          { pos: [0, -0.04, -0.92], rx: 0.58, ry: 0.44 },
          { pos: [0, 0.08, -0.15], rx: 0.94, ry: 0.66 },
          { pos: [0, 0.12, 0.62], rx: 0.82, ry: 0.56 },
        ],
        16,
        16,
        dorsalHex,
        ventralHex,
        1.6
      );
      bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.1, 0.62);
      const upperJawGeom = new THREE.SphereGeometry(0.64, 16, 12);
      upperJawGeom.scale(1.18, 0.54, 0.92);
      upperJawGeom.computeVertexNormals();
      const upperJaw = new THREE.Mesh(upperJawGeom, primaryMat);
      upperJaw.position.set(0, 0.1, 0.24);

      jawPivot = new THREE.Group();
      jawPivot.position.set(0, -0.02, 0.05);
      const lowerJawGeom = new THREE.SphereGeometry(0.56, 14, 10);
      lowerJawGeom.scale(1.14, 0.34, 0.86);
      lowerJawGeom.computeVertexNormals();
      const lowerJaw = new THREE.Mesh(lowerJawGeom, secondaryMat);
      lowerJaw.position.set(0, -0.08, 0.24);
      jawPivot.add(lowerJaw);

      const eyeL = createCreatureEye(eyeColor, 0.115, true, primaryMat);
      eyeL.position.set(0.38, 0.38, 0.34);
      const eyeR = createCreatureEye(eyeColor, 0.115, true, primaryMat);
      eyeR.position.set(-0.38, 0.38, 0.34);
      headPivot.add(upperJaw, jawPivot, eyeL, eyeR);
      bodyPivot.add(headPivot);

      for (const sx of [-0.62, 0.62]) {
        const fLeg = buildOrganicLeg(0.28, 0.14, 0.28, 0.1, 'paw', dorsalHex, ventralHex, counterShadedMat, clawMat, sx > 0 ? 1 : -1);
        fLeg.position.set(sx, -0.14, 0.54);
        bodyPivot.add(fLeg);
        legs.push(fLeg);
      }
      for (const sx of [-0.74, 0.74]) {
        const hLeg = buildOrganicLeg(0.38, 0.26, 0.38, 0.14, 'paw', dorsalHex, ventralHex, counterShadedMat, clawMat, sx > 0 ? 1 : -1);
        hLeg.position.set(sx, -0.06, -0.44);
        bodyPivot.add(hLeg);
        legs.push(hLeg);
      }

      saddleSeatRawY = 0.72;
      saddleSeatRawZ = -0.04;
      saddleMesh = makeSculptedSaddle(0.85, 0.78, saddleSeatRawY, 0.62);
      saddleMesh.position.z = saddleSeatRawZ;
    } else {
      // SARCO & DEINOSUCHUS: Cá sấu thân dài dẹt hữu cơ + hàng gai giáp lưng + hàm răng há rộng + đuôi mái chèo!
      const torsoGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0, -1.24], rx: 0.48, ry: 0.32 },
          { pos: [0, 0.02, -0.4], rx: 0.82, ry: 0.44 },
          { pos: [0, 0.04, 0.48], rx: 0.8, ry: 0.44 },
          { pos: [0, 0.06, 1.18], rx: 0.5, ry: 0.32 },
        ],
        20,
        16,
        dorsalHex,
        ventralHex,
        2.2
      );
      bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

      if (acc.spikes) {
        for (let i = 0; i < 7; i++) {
          for (const sx of [-0.26, 0.26]) {
            const scute = createCurvedHornMesh(
              [
                new THREE.Vector3(sx, 0.38, 0.84 - i * 0.3),
                new THREE.Vector3(sx, 0.56, 0.74 - i * 0.3),
              ],
              0.1,
              0.018,
              secondaryMat,
              5,
              7
            );
            bodyPivot.add(scute);
          }
        }
      }

      const tailRes = buildOrganicTail(0.42, 2.55, dorsalHex, ventralHex, counterShadedMat, undefined, 0.84);
      tailPivot = tailRes.root;
      tailSegments = tailRes.segments;
      tailPivot.position.set(0, 0, -1.18);
      bodyPivot.add(tailPivot);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.08, 1.12);
      const cHead = buildOrganicHeadUnit(
        dorsalHex,
        ventralHex,
        counterShadedMat,
        accentMat,
        fangMat,
        mouthMat,
        eyeColor,
        { ...acc, crocSnout: true },
        1.1,
        false,
        true
      );
      headPivot.add(cHead.unit);
      jawPivot = cHead.jawPivot;
      bodyPivot.add(headPivot);

      for (const [lx, lz] of [
        [-0.76, 0.68],
        [0.76, 0.68],
        [-0.76, -0.68],
        [0.76, -0.68],
      ]) {
        const legPivot = buildOrganicLeg(
          0.32,
          0.18,
          0.32,
          0.13,
          'clawed3',
          dorsalHex,
          ventralHex,
          counterShadedMat,
          clawMat,
          lx > 0 ? 1 : -1
        );
        legPivot.position.set(lx, -0.06, lz);
        legPivot.rotation.z = lx > 0 ? 0.28 : -0.28;
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }

      saddleSeatRawY = 0.48;
      saddleSeatRawZ = 0.05;
      saddleMesh = makeSculptedSaddle(0.95, 0.95, saddleSeatRawY, 0.54);
      saddleMesh.position.z = saddleSeatRawZ;
    }
  }

  // --------------------------------------------------------------------------
  // 11. TURTLE (Carbonemys, Archelon, Grand Tortugar)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'turtle') {
    const domeGeom = new THREE.SphereGeometry(1.18, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.58);
    domeGeom.scale(1.12, 0.72, 1.32);
    domeGeom.computeVertexNormals();
    const dome = new THREE.Mesh(domeGeom, primaryMat);
    dome.position.y = 0.04;

    const plastronGeom = new THREE.SphereGeometry(1.12, 18, 12);
    plastronGeom.scale(1.06, 0.24, 1.24);
    plastronGeom.computeVertexNormals();
    const plastron = new THREE.Mesh(plastronGeom, secondaryMat);
    plastron.position.y = -0.08;

    const rimGeom = new THREE.TorusGeometry(1.18, 0.14, 10, 24);
    rimGeom.rotateX(Math.PI / 2);
    rimGeom.scale(1.06, 0.85, 1.24);
    rimGeom.computeVertexNormals();
    const rim = new THREE.Mesh(rimGeom, secondaryMat);
    rim.position.y = 0.0;

    bodyPivot.add(dome, plastron, rim);

    if (acc.spikes) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        bodyPivot.add(
          createCurvedHornMesh(
            [
              new THREE.Vector3(Math.cos(a) * 0.56, 0.56, Math.sin(a) * 0.68),
              new THREE.Vector3(Math.cos(a) * 0.66, 1.15, Math.sin(a) * 0.78),
            ],
            0.18,
            0.024,
            glowMat,
            7,
            8
          )
        );
      }
    }

    const tailRes = buildOrganicTail(0.16, 0.72, ventralHex, ventralHex, secondaryMat);
    tailPivot = tailRes.root;
    tailSegments = tailRes.segments;
    tailPivot.position.set(0, -0.06, -1.36);
    bodyPivot.add(tailPivot);

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.02, 1.28);
    const neckGeom = createOrganicLoftGeometry(
      [
        { pos: [0, 0, 0], rx: 0.22, ry: 0.2 },
        { pos: [0, 0.08, 0.44], rx: 0.18, ry: 0.17 },
      ],
      8,
      12,
      ventralHex,
      ventralHex,
      0.8
    );
    headPivot.add(new THREE.Mesh(neckGeom, secondaryMat));
    const tHead = buildOrganicHeadUnit(
      ventralHex,
      ventralHex,
      secondaryMat,
      accentMat,
      fangMat,
      mouthMat,
      eyeColor,
      acc,
      0.66,
      true,
      true
    );
    tHead.unit.position.set(0, 0.08, 0.44);
    headPivot.add(tHead.unit);
    jawPivot = tHead.jawPivot;
    bodyPivot.add(headPivot);

    const isSeaTurtle = config.habitat === 'aquatic';
    for (const [lx, lz] of [
      [-0.95, 0.72],
      [0.95, 0.72],
      [-0.88, -0.72],
      [0.88, -0.72],
    ]) {
      const legPivot = buildOrganicLeg(
        isSeaTurtle ? 0.16 : 0.34,
        0.2,
        isSeaTurtle ? 0.16 : 0.34,
        0.16,
        isSeaTurtle ? 'flipper' : 'pillar',
        ventralHex,
        ventralHex,
        secondaryMat,
        clawMat,
        lx > 0 ? 1 : -1
      );
      legPivot.position.set(lx, -0.14, lz);
      bodyPivot.add(legPivot);
      legs.push(legPivot);
    }

    saddleSeatRawY = 0.88;
    saddleSeatRawZ = 0.0;
    saddleMesh = makeSculptedSaddle(1.15, 1.05, saddleSeatRawY, 0.95);
  }

  // --------------------------------------------------------------------------
  // 12. SMALL_PET_INSECT (Dodo, Parrot, Cat, Otter, Sinomacrops, Drakeling, Bulbdog, Araneo, Cosmo, Zuffin)
  // --------------------------------------------------------------------------
  else {
    if (acc.spiderLegs) {
      // Nhện Araneo & Cosmo bo tròn mượt mà với 6 chân khớp cong
      const abdomenGeom = new THREE.SphereGeometry(0.42, 16, 12);
      abdomenGeom.scale(1.06, 0.88, 1.32);
      abdomenGeom.computeVertexNormals();
      const abdomen = new THREE.Mesh(abdomenGeom, primaryMat);
      abdomen.position.set(0, 0.1, -0.38);

      const thoraxGeom = new THREE.SphereGeometry(0.28, 14, 10);
      thoraxGeom.computeVertexNormals();
      const thorax = new THREE.Mesh(thoraxGeom, secondaryMat);
      thorax.position.set(0, 0.04, 0.22);
      bodyPivot.add(abdomen, thorax);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.04, 0.44);
      for (const sx of [-0.11, 0.11]) {
        const eye = createCreatureEye(eyeColor, 0.056, false);
        eye.position.set(sx, 0.08, 0.12);
        headPivot.add(eye);
      }
      bodyPivot.add(headPivot);

      for (const side of [-1, 1]) {
        for (let l = 0; l < 3; l++) {
          const legPivot = new THREE.Group();
          legPivot.position.set(side * 0.24, 0.02, 0.22 - l * 0.24);
          const sLegGeom = createOrganicLoftGeometry(
            [
              { pos: [0, 0, 0], rx: 0.045, ry: 0.045 },
              { pos: [side * 0.28, 0.2, 0], rx: 0.036, ry: 0.036 },
              { pos: [side * 0.46, -0.36, 0], rx: 0.016, ry: 0.016 },
            ],
            10,
            8,
            dorsalHex,
            ventralHex,
            1.0
          );
          legPivot.add(new THREE.Mesh(sLegGeom, counterShadedMat));
          bodyPivot.add(legPivot);
          if (l < 2) legs.push(legPivot);
        }
      }
      saddleSeatRawY = 0.46;
      saddleSeatRawZ = -0.15;
      saddleMesh = makeSculptedSaddle(0.55, 0.58, saddleSeatRawY, 0.38);
      saddleMesh.position.z = saddleSeatRawZ;
    } else if (acc.birdPet) {
      // DODO & PARROT: Thân chim tròn mượt + mỏ cong + chùm lông đuôi + 2 chân chim có móng
      const isDodo = config.id === 'dodo';
      const torsoGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0.02, -0.44], rx: isDodo ? 0.26 : 0.18, ry: isDodo ? 0.26 : 0.2 },
          { pos: [0, 0.0, 0.0], rx: isDodo ? 0.36 : 0.28, ry: isDodo ? 0.34 : 0.28 },
          { pos: [0, 0.12, 0.36], rx: isDodo ? 0.24 : 0.2, ry: isDodo ? 0.24 : 0.2 },
        ],
        14,
        14,
        dorsalHex,
        ventralHex,
        1.4
      );
      bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

      tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.1, -0.42);
      for (let f = -1; f <= 1; f++) {
        const feather = createCurvedHornMesh(
          [
            new THREE.Vector3(f * 0.06, 0, 0),
            new THREE.Vector3(f * 0.1, isDodo ? 0.16 : -0.02, isDodo ? -0.22 : -0.46),
          ],
          0.068,
          0.015,
          secondaryMat,
          6,
          7
        );
        tailPivot.add(feather);
      }
      tailSegments = [tailPivot];
      bodyPivot.add(tailPivot);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.2, 0.28);
      const neckGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0, 0], rx: 0.15, ry: 0.15 },
          { pos: [0, isDodo ? 0.26 : 0.16, 0.06], rx: 0.12, ry: 0.12 },
        ],
        8,
        10,
        dorsalHex,
        ventralHex,
        1.0
      );
      const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), primaryMat);
      headSphere.position.set(0, isDodo ? 0.3 : 0.2, 0.08);
      const beak = createCurvedHornMesh(
        [
          new THREE.Vector3(0, isDodo ? 0.28 : 0.2, 0.22),
          new THREE.Vector3(0, isDodo ? 0.27 : 0.19, 0.38),
          new THREE.Vector3(0, isDodo ? 0.2 : 0.13, isDodo ? 0.48 : 0.42),
        ],
        isDodo ? 0.082 : 0.068,
        0.014,
        accentMat,
        8,
        8
      );
      const eyeL = createCreatureEye(eyeColor, 0.044, false, primaryMat);
      eyeL.position.set(0.12, isDodo ? 0.34 : 0.24, 0.18);
      const eyeR = createCreatureEye(eyeColor, 0.044, false, primaryMat);
      eyeR.position.set(-0.12, isDodo ? 0.34 : 0.24, 0.18);
      headPivot.add(new THREE.Mesh(neckGeom, counterShadedMat), headSphere, beak, eyeL, eyeR);

      if (acc.crest) {
        headPivot.add(
          createCurvedHornMesh(
            [
              new THREE.Vector3(0, 0.34, 0.06),
              new THREE.Vector3(0, 0.52, -0.06),
            ],
            0.055,
            0.012,
            accentMat,
            6,
            7
          )
        );
      }
      bodyPivot.add(headPivot);

      const wingRig = buildOrganicWings(
        isDodo ? 0.22 : 0.46,
        isDodo ? 0.18 : 0.4,
        0.26,
        'feather',
        secondaryMat,
        accentMat,
        primaryMat,
        0.28,
        0.05,
        0.04
      );
      wings = wingRig.wings;
      outerWings = wingRig.outerWings;
      bodyPivot.add(wings[0], wings[1]);

      for (const sx of [-0.14, 0.14]) {
        const legPivot = buildOrganicLeg(
          0.18,
          0.055,
          0.18,
          0.036,
          'talon',
          config.accentColor,
          config.accentColor,
          accentMat,
          clawMat,
          sx > 0 ? 1 : -1
        );
        legPivot.position.set(sx, -0.24, 0.02);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }
    } else {
      // Thú vai nhỏ hữu cơ mượt mà (Cat, Otter, Bulbdog, Sinomacrops, Drakeling, Zuffin)
      const torsoGeom = createOrganicLoftGeometry(
        [
          { pos: [0, 0, -0.38], rx: 0.22, ry: 0.21 },
          { pos: [0, 0.02, 0.02], rx: 0.3, ry: 0.27 },
          { pos: [0, 0.08, 0.36], rx: 0.24, ry: 0.23 },
        ],
        14,
        14,
        dorsalHex,
        ventralHex,
        1.4
      );
      bodyPivot.add(new THREE.Mesh(torsoGeom, counterShadedMat));

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.16, 0.32);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), primaryMat);
      head.scale.set(1.02, 0.94, 1.08);
      head.position.set(0, 0.12, 0.1);
      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), secondaryMat);
      muzzle.scale.set(1.0, 0.78, 1.35);
      muzzle.position.set(0, 0.07, 0.26);

      const isReptilePet = config.id === 'drakeling' || config.id === 'sinomacrops';
      const eyeL = createCreatureEye(eyeColor, 0.048, isReptilePet, primaryMat);
      eyeL.position.set(0.11, 0.16, 0.23);
      const eyeR = createCreatureEye(eyeColor, 0.048, isReptilePet, primaryMat);
      eyeR.position.set(-0.11, 0.16, 0.23);
      headPivot.add(head, muzzle, eyeL, eyeR);

      if (acc.horns) {
        for (const side of [-1, 1]) {
          headPivot.add(
            createCurvedHornMesh(
              [
                new THREE.Vector3(side * 0.1, 0.26, 0.08),
                new THREE.Vector3(side * 0.16, 0.4, -0.06),
              ],
              0.042,
              0.008,
              glowMat,
              6,
              7
            )
          );
        }
      } else {
        for (const side of [-1, 1]) {
          headPivot.add(
            createCurvedHornMesh(
              [
                new THREE.Vector3(side * 0.1, 0.26, 0.08),
                new THREE.Vector3(side * 0.14, 0.39, 0.08),
              ],
              0.056,
              0.012,
              primaryMat,
              5,
              7
            )
          );
        }
      }

      if (acc.lureLight) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), glowMat);
        bulb.position.set(0, 0.34, 0.22);
        headPivot.add(bulb);
      }
      bodyPivot.add(headPivot);

      const tailRes = buildOrganicTail(0.085, 0.56, dorsalHex, ventralHex, counterShadedMat);
      tailPivot = tailRes.root;
      tailSegments = tailRes.segments;
      tailPivot.position.set(0, 0.06, -0.36);
      bodyPivot.add(tailPivot);

      if (acc.wings) {
        const wingRig = buildOrganicWings(
          0.46,
          0.42,
          0.34,
          'membrane',
          primaryMat,
          membraneMat,
          glowMat,
          0.24,
          0.08,
          0.04
        );
        wings = wingRig.wings;
        outerWings = wingRig.outerWings;
        bodyPivot.add(wings[0], wings[1]);
      }

      for (const [lx, lz] of [
        [-0.14, 0.16],
        [0.14, 0.16],
        [-0.14, -0.18],
        [0.14, -0.18],
      ]) {
        const legPivot = buildOrganicLeg(
          0.16,
          0.056,
          0.15,
          0.042,
          'paw',
          dorsalHex,
          ventralHex,
          counterShadedMat,
          clawMat,
          lx > 0 ? 1 : -1
        );
        legPivot.position.set(lx, -0.16, lz);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }
    }
  }

  // ============================================================================
  // TỰ ĐỘNG CHUẨN HÓA KÍCH THƯỚC BẰNG THREE.Box3 (CACHE 1 LẦN DUY NHẤT THEO LOÀI)
  // ============================================================================
  let cachedProc = proceduralBoxCache.get(config.id);
  if (!cachedProc) {
    bodyPivot.updateMatrixWorld(true);
    _sharedBox3.setFromObject(bodyPivot);
    const sf = computeBoxScaleFactor(_sharedBox3, config.scaleAxis, config.targetSize);

    bodyPivot.scale.setScalar(sf);
    bodyPivot.updateMatrixWorld(true);

    _sharedBox3.setFromObject(bodyPivot);
    _sharedBox3.getSize(_sharedSizeVec);
    cachedProc = {
      scaleFactor: sf,
      sizeX: _sharedSizeVec.x,
      sizeY: _sharedSizeVec.y,
      sizeZ: _sharedSizeVec.z,
      bodyBaseY: !_sharedBox3.isEmpty() ? -_sharedBox3.min.y : 0,
    };
    proceduralBoxCache.set(config.id, cachedProc);
  } else {
    bodyPivot.scale.setScalar(cachedProc.scaleFactor);
  }

  const scaleFactor = cachedProc.scaleFactor;
  const bodyBaseY = cachedProc.bodyBaseY;
  bodyPivot.position.y = bodyBaseY;

  if (saddleMesh) {
    bodyPivot.add(saddleMesh);
  }

  const riderSeatLocal = new THREE.Vector3(
    0,
    bodyBaseY + saddleSeatRawY * scaleFactor + 0.08,
    saddleSeatRawZ * scaleFactor
  );

  const actualHeight = Math.max(0.45, cachedProc.sizeY);
  const isWinged =
    config.archetype === 'bird_flyer' ||
    config.archetype === 'pterosaur' ||
    config.archetype === 'dragon';
  const bodySpanX = isWinged
    ? Math.min(cachedProc.sizeX * 0.34, cachedProc.sizeZ * 0.52)
    : cachedProc.sizeX;
  const bodySpanZ = cachedProc.sizeZ;
  const colliderRadius = THREE.MathUtils.clamp(
    Math.min(bodySpanX, bodySpanZ) * 0.38 + Math.max(bodySpanX, bodySpanZ) * 0.14,
    0.34,
    14.5
  );
  // Bán kính hình học thực tế (Box3 X/Z) tính cả mõm & đuôi để giữ khoảng cách đi theo & né camera chính xác
  const visualRadius = Math.max(0.5, Math.max(cachedProc.sizeX, cachedProc.sizeZ) * 0.5);

  const shadowRx = THREE.MathUtils.clamp(bodySpanX * 0.48, 0.38, 22.0);
  const shadowRz = THREE.MathUtils.clamp(bodySpanZ * 0.44, 0.42, 26.0);
  const blobShadow = createBlobShadow(shadowRx, shadowRz);
  group.add(blobShadow, bodyPivot);

  return {
    group,
    bodyPivot,
    legs,
    wings,
    outerWings,
    tailPivot,
    tailSegments,
    headPivot,
    neckPivot,
    jawPivot,
    extraJawPivots: extraJawPivots.length > 0 ? extraJawPivots : undefined,
    foreArms,
    saddleMesh,
    blobShadow,
    riderSeatLocal,
    bodyBaseY,
    bodyBaseScale: scaleFactor,
    scale: 1.0,
    actualHeight,
    dinoHeight: actualHeight,
    colliderRadius,
    visualRadius,
  };
}

/**
 * Hàm chuẩn dựng hình thể 3D theo CreatureConfig (12 Body Archetypes hữu cơ).
 */
export function buildCreatureMesh(config: CreatureConfig): THREE.Group {
  return buildArchetypeRig(config).group;
}

/**
 * Dựng đầy đủ rig 3D + khớp chuyển động + biến thể Tek/Alpha cho DinoManager & PlayerController.
 */
export function buildDinoModel(
  species: DinoSpecies,
  variant: DinoVariant = 'normal'
): DinoMeshRig {
  const config = CREATURES_BY_ID[species] ?? CREATURES_BY_ID.dodo;
  const rig = buildArchetypeRig(config);

  if (variant === 'tek') {
    const { tekMetalMat, tekGlowMat } = getTekVariantMaterials();
    let idx = 0;
    rig.bodyPivot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (rig.saddleMesh && isDescendant(obj, rig.saddleMesh)) return;
        obj.material = idx % 3 === 1 ? tekGlowMat : tekMetalMat;
        idx += 1;
      }
    });
  } else if (variant === 'alpha') {
    const { primaryLavaMat, emberRidgeMat } = getAlphaVariantMaterials();
    rig.group.scale.setScalar(1.15);
    rig.scale = 1.15;
    rig.dinoHeight = rig.actualHeight * 1.15;
    rig.visualRadius *= 1.15;
    let idx = 0;
    rig.bodyPivot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (rig.saddleMesh && isDescendant(obj, rig.saddleMesh)) return;
        obj.material = idx % 4 === 2 ? emberRidgeMat : primaryLavaMat;
        idx += 1;
      }
    });

    // Dùng hào quang tự phát sáng (Additive Mesh) + Engine Fixed PointLight Pool — TUYỆT ĐỐI không add PointLight động!
    const alphaAuraMat = MaterialCache.getOrCreate(
      'alpha-aura-shell',
      () =>
        new THREE.MeshBasicMaterial({
          color: 0xff2222,
          transparent: true,
          opacity: 0.15,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
    );
    const aura = new THREE.Mesh(new THREE.SphereGeometry(1.22, 10, 8), alphaAuraMat);
    aura.position.y = 0.25;
    markNoCastShadow(aura);
    rig.bodyPivot.add(aura);
  }

  return rig;
}

function tintGlbMaterialForVariant(
  mat: THREE.Material,
  variant: 'alpha' | 'tek'
): THREE.Material {
  const cloned = mat.clone();
  cloned.userData = { ...cloned.userData, isGlbClonedMat: true };

  if (
    cloned instanceof THREE.MeshStandardMaterial ||
    cloned instanceof THREE.MeshPhysicalMaterial ||
    cloned instanceof THREE.MeshPhongMaterial
  ) {
    if (variant === 'alpha') {
      cloned.emissive.setHex(0xff3b18);
      cloned.emissiveMap = getLavaCracksEmissiveTexture();
      cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity ?? 0, 1.35);
    } else {
      cloned.emissive.setHex(0x0ea5e9);
      cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity ?? 0, 0.24);
      if (cloned instanceof THREE.MeshStandardMaterial) {
        cloned.metalness = Math.max(cloned.metalness, 0.55);
      }
    }
  }
  return cloned;
}

/**
 * Đóng gói model `.glb` đã nhân bản bằng `SkeletonUtils.clone()` (giữ nguyên 100% cơ chế override `.glb`).
 */
export function buildGlbDinoModel(
  species: DinoSpecies,
  variant: DinoVariant,
  clonedScene: THREE.Object3D,
  animations: THREE.AnimationClip[]
): DinoMeshRig {
  const config = CREATURES_BY_ID[species] ?? CREATURES_BY_ID.dodo;
  const aliasKey = GLB_OVERRIDE_ALIAS[species];
  const override = (aliasKey ? GLB_OVERRIDES[aliasKey] : undefined) ?? GLB_OVERRIDES[species];

  const resolvedAxis: CreatureScaleAxis = override?.scaleAxis ?? config.scaleAxis;
  const resolvedSize = Math.max(
    0.4,
    override?.targetSize ?? override?.targetHeight ?? config.targetSize
  );
  const rotationY = override?.rotationY ?? 0;
  const yOffset = override?.yOffset ?? 0;

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const modelHolder = new THREE.Group();
  const rotPivot = new THREE.Group();

  rotPivot.rotation.y = rotationY;
  rotPivot.add(clonedScene);
  modelHolder.add(rotPivot);

  // Cache kích thước Box3 đúng 1 lần duy nhất cho từng loài `.glb` (không quét lại hàng nghìn đỉnh mỗi lần spawn!)
  let cachedGlb = glbBoxCache.get(species);
  if (!cachedGlb) {
    modelHolder.updateMatrixWorld(true);
    _sharedBox3.setFromObject(modelHolder);
    const sf = computeBoxScaleFactor(_sharedBox3, resolvedAxis, resolvedSize);
    rotPivot.scale.setScalar(sf);
    modelHolder.updateMatrixWorld(true);

    _sharedBox3.setFromObject(modelHolder);
    _sharedBox3.getCenter(_sharedCenterVec);
    _sharedBox3.getSize(_sharedSizeVec);
    const empty = _sharedBox3.isEmpty();
    cachedGlb = {
      scaleFactor: sf,
      sizeX: _sharedSizeVec.x,
      sizeY: _sharedSizeVec.y,
      sizeZ: _sharedSizeVec.z,
      offsetX: empty ? 0 : -_sharedCenterVec.x,
      offsetY: empty ? 0 : -_sharedBox3.min.y + yOffset,
      offsetZ: empty ? 0 : -_sharedCenterVec.z,
    };
    glbBoxCache.set(species, cachedGlb);
  } else {
    rotPivot.scale.setScalar(cachedGlb.scaleFactor);
  }

  rotPivot.position.set(cachedGlb.offsetX, cachedGlb.offsetY, cachedGlb.offsetZ);

  bodyPivot.add(modelHolder);
  group.add(bodyPivot);

  const actualHeight = Math.max(0.45, cachedGlb.sizeY || config.height);
  const actualLength = Math.max(0.5, cachedGlb.sizeZ || cachedGlb.sizeX || config.targetSize);
  const isWingedGlb =
    config.archetype === 'bird_flyer' ||
    config.archetype === 'pterosaur' ||
    config.archetype === 'dragon';
  const glbSpanX = isWingedGlb
    ? Math.min((cachedGlb.sizeX || config.radius * 2) * 0.36, actualLength * 0.55)
    : cachedGlb.sizeX || config.radius * 2;
  const glbSpanZ = cachedGlb.sizeZ || config.radius * 2;
  const colliderRadius = THREE.MathUtils.clamp(
    Math.min(glbSpanX, glbSpanZ) * 0.38 + Math.max(glbSpanX, glbSpanZ) * 0.14,
    0.34,
    14.5
  );
  const alphaVisualMult = variant === 'alpha' ? 1.15 : 1.0;
  const visualRadius = Math.max(
    0.5,
    Math.max(cachedGlb.sizeX, cachedGlb.sizeZ) * 0.5 * alphaVisualMult
  );

  const shadowRx = THREE.MathUtils.clamp(glbSpanX * 0.48, 0.38, 22.0);
  const shadowRz = THREE.MathUtils.clamp(glbSpanZ * 0.44, 0.42, 26.0);
  const blobShadow = createBlobShadow(shadowRx, shadowRz);
  group.add(blobShadow);

  const saddleOff = override?.saddleOffset ?? config.saddleOffset;
  const riderSeatLocal = new THREE.Vector3(
    0,
    override?.riderSeatY ?? actualHeight * saddleOff.y + 0.08,
    override?.riderSeatZ ?? actualLength * saddleOff.z
  );

  // Dựng Yên 3D (hoặc Yên Bệ Đỡ gỗ cho Titanosaur) ngay trên model `.glb` để hiển thị trực quan khi lắp yên!
  let saddleMesh: THREE.Group | undefined;
  if (config.canMount && config.saddleItemId) {
    const sW = Math.max(0.55, Math.min(glbSpanX * 0.42, 4.2));
    const sL = Math.max(0.65, Math.min(actualLength * 0.22, 4.6));
    const sStrap = Math.max(0.45, Math.min(actualHeight * 0.28, 3.6));
    const armoredGlb =
      config.id === 'rex' ||
      config.id === 'spinosaurus' ||
      config.id === 'giganotosaurus' ||
      config.id === 'evolution_giga' ||
      config.saddleItemId === 'saddle_apex' ||
      config.saddleItemId === 'saddle_dragon' ||
      config.saddleItemId === 'saddle_tier2';
    saddleMesh =
      config.id === 'titanosaur'
        ? makePlatformSaddle(sW, sL, riderSeatLocal.y - 0.18, sStrap)
        : makeSculptedSaddle(sW, sL, riderSeatLocal.y - 0.14, sStrap, armoredGlb);
    saddleMesh.position.z = riderSeatLocal.z;
    bodyPivot.add(saddleMesh);
  }

  if (variant === 'alpha') {
    group.scale.setScalar(1.15);
    modelHolder.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material) {
        obj.material = Array.isArray(obj.material)
          ? obj.material.map((m) => tintGlbMaterialForVariant(m, 'alpha'))
          : tintGlbMaterialForVariant(obj.material, 'alpha');
      }
    });

    const auraRadius = Math.max(
      0.85,
      Math.max(cachedGlb.sizeX, cachedGlb.sizeY, cachedGlb.sizeZ) * 0.54
    );
    const alphaAuraMat = MaterialCache.getOrCreate(
      'alpha-aura-shell',
      () =>
        new THREE.MeshBasicMaterial({
          color: 0xff2222,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
    );
    const aura = new THREE.Mesh(new THREE.SphereGeometry(auraRadius, 12, 10), alphaAuraMat);
    aura.position.y = actualHeight * 0.5;
    bodyPivot.add(aura);
  } else if (variant === 'tek') {
    modelHolder.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material) {
        obj.material = Array.isArray(obj.material)
          ? obj.material.map((m) => tintGlbMaterialForVariant(m, 'tek'))
          : tintGlbMaterialForVariant(obj.material, 'tek');
      }
    });

    // Dùng hào quang Tek tự phát sáng (KHÔNG tạo PointLight động)
    const tekAuraMat = MaterialCache.getOrCreate(
      'tek-aura-shell',
      () =>
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.11,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
    );
    const tekAura = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(0.65, actualHeight * 0.45), 10, 8),
      tekAuraMat
    );
    tekAura.position.y = actualHeight * 0.5;
    bodyPivot.add(tekAura);
  }

  return {
    group,
    bodyPivot,
    legs: [],
    saddleMesh,
    blobShadow,
    riderSeatLocal,
    bodyBaseY: 0,
    bodyBaseScale: 1,
    scale: alphaVisualMult,
    actualHeight,
    dinoHeight: actualHeight * alphaVisualMult,
    colliderRadius,
    visualRadius,
    isGlb: true,
    glbRoot: modelHolder,
    glbAnimations: animations,
  };
}

let cachedSharedFecesGeometry: THREE.BufferGeometry | null = null;

/**
 * Tạo sẵn 1 BufferGeometry duy nhất hình khối xoắn 3 tầng (kích thước ~0.5 đơn vị)
 * dùng chung cho cả bãi phân tự nhiên theo chunk lẫn phân do khủng long thải ra.
 */
export function getSharedFecesGeometry(): THREE.BufferGeometry {
  if (cachedSharedFecesGeometry) return cachedSharedFecesGeometry;

  // Hồ sơ mặt cắt xoắn 3 tầng rõ khối (đáy rộng -> tầng giữa -> chóp nhọn uốn nhẹ)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.27, 0.055),
    new THREE.Vector2(0.25, 0.125),
    new THREE.Vector2(0.185, 0.16), // rãnh thắt tầng 1 -> 2
    new THREE.Vector2(0.215, 0.215),
    new THREE.Vector2(0.19, 0.285),
    new THREE.Vector2(0.125, 0.32), // rãnh thắt tầng 2 -> 3
    new THREE.Vector2(0.145, 0.365),
    new THREE.Vector2(0.1, 0.425),
    new THREE.Vector2(0.045, 0.475),
    new THREE.Vector2(0.0, 0.5),
  ];
  const geom = new THREE.LatheGeometry(profile, 12);

  // Uốn xoắn nhẹ theo chiều cao Y để tạo hình xoắn ốc 3 tầng tự nhiên dễ nhận ra
  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.min(1, Math.max(0, y / 0.5));
    const swirlAngle = t * Math.PI * 3.1;
    const swirlOffset = 0.028 * Math.sin(t * Math.PI);
    const tipLean = t * t * 0.045;
    pos.setXYZ(
      i,
      x + Math.cos(swirlAngle) * swirlOffset + tipLean,
      y,
      z + Math.sin(swirlAngle) * swirlOffset
    );
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  cachedSharedFecesGeometry = geom;
  return geom;
}

/**
 * Dựng 1 Mesh phân nhẹ máy dùng chung BufferGeometry & MaterialCache (tắt bóng hoàn toàn).
 */
export function createSharedFecesMesh(): THREE.Mesh {
  const mesh = new THREE.Mesh(getSharedFecesGeometry(), getSharedFecesMaterial());
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData = { isSharedGeom: true, isFecesMesh: true };
  return mesh;
}

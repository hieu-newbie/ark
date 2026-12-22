import * as THREE from 'three';
import { CreatureConfig } from '../types/game';
import { getProceduralTextures, MaterialCache, TextureCache } from './TextureGenerator';

export { MaterialCache, TextureCache };

export type CreaturePbrGroup = 'scales' | 'feathers_fur' | 'chitin_armor';

export interface PbrTextureTriplet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface CreatureMaterialBundle {
  group: CreaturePbrGroup;
  dorsalHex: number;
  ventralHex: number;
  counterShadedMat: THREE.MeshStandardMaterial;
  primaryMat: THREE.MeshStandardMaterial;
  secondaryMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  membraneMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshStandardMaterial;
  ivoryMat: THREE.MeshStandardMaterial;
  clawMat: THREE.MeshStandardMaterial;
  mouthMat: THREE.MeshStandardMaterial;
}

export interface SaddleMaterialSet {
  leatherMat: THREE.MeshStandardMaterial;
  cushionMat: THREE.MeshStandardMaterial;
  strapMat: THREE.MeshStandardMaterial;
  buckleMetalMat: THREE.MeshStandardMaterial;
  bagMat: THREE.MeshStandardMaterial;
}

export interface EyeMaterialSet {
  eyeballMat: THREE.MeshStandardMaterial;
  pupilMat: THREE.MeshStandardMaterial;
  glintMat: THREE.MeshBasicMaterial;
}

const PBR_TEX_SIZE = 256;

function makeDeterministicRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size = PBR_TEX_SIZE): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finishPbrTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function tagSharedMaterial<T extends THREE.Material>(mat: T): T {
  mat.userData = { ...mat.userData, isSharedCachedMat: true };
  return mat;
}

/**
 * 1. BỘ TEXTURE PBR `scales` (256x256):
 * - Dành cho Bò sát & Khủng long lớn (Rex, Giga, Spino, Carno, Raptor, Trike, Bronto, Titanosaur...).
 * - `map`: Loang màu tự nhiên có vằn/đốm lưng hữu cơ.
 * - `bumpMap`: Lưới vảy lục giác xếp lớp nổi khối rõ ràng.
 * - `roughnessMap`: Lưng hơi bóng tự nhiên (~0.55) chuyển mượt xuống bụng nhám (~0.85).
 */
function buildScalesPbrTriplet(): PbrTextureTriplet {
  const [cCol, ctxCol] = makeCanvas();
  const [cBump, ctxBump] = makeCanvas();
  const [cRough, ctxRough] = makeCanvas();
  const rand = makeDeterministicRand(3101);

  // Nền màu trung tính + chuyển sắc nhẹ từ lưng xuống bụng (v=1 top canvas -> lưng, v=0 bottom -> bụng)
  const bgCol = ctxCol.createLinearGradient(0, 0, 0, PBR_TEX_SIZE);
  bgCol.addColorStop(0.0, '#d6d4ce');
  bgCol.addColorStop(0.55, '#e8e6e0');
  bgCol.addColorStop(1.0, '#f5f2eb');
  ctxCol.fillStyle = bgCol;
  ctxCol.fillRect(0, 0, PBR_TEX_SIZE, PBR_TEX_SIZE);

  ctxBump.fillStyle = '#484848';
  ctxBump.fillRect(0, 0, PBR_TEX_SIZE, PBR_TEX_SIZE);

  // RoughnessMap: Lưng (top, v->1) bóng nhẹ ~0.55 (140/255) -> Bụng (bottom, v->0) nhám ~0.85 (217/255)
  const bgRough = ctxRough.createLinearGradient(0, 0, 0, PBR_TEX_SIZE);
  bgRough.addColorStop(0.0, 'rgb(138,138,138)');
  bgRough.addColorStop(0.5, 'rgb(174,174,174)');
  bgRough.addColorStop(1.0, 'rgb(218,218,218)');
  ctxRough.fillStyle = bgRough;
  ctxRough.fillRect(0, 0, PBR_TEX_SIZE, PBR_TEX_SIZE);

  // Đốm loang & vằn lưng tự nhiên trên nửa trên (dorsal)
  for (let i = 0; i < 18; i++) {
    const bx = rand() * PBR_TEX_SIZE;
    const by = rand() * (PBR_TEX_SIZE * 0.62);
    const rx = 12 + rand() * 24;
    const ry = 6 + rand() * 14;
    const rot = (rand() - 0.5) * 0.65;
    for (const ox of [-PBR_TEX_SIZE, 0, PBR_TEX_SIZE]) {
      ctxCol.fillStyle = i % 3 === 0 ? 'rgba(62,56,48,0.22)' : 'rgba(255,250,238,0.16)';
      ctxCol.beginPath();
      ctxCol.ellipse(bx + ox, by, rx, ry, rot, 0, Math.PI * 2);
      ctxCol.fill();
    }
  }

  // Lưới vảy lục giác hữu cơ liền mạch 4 cạnh (16 cột x 16 hàng)
  const cols = 16;
  const rows = 16;
  const cellW = PBR_TEX_SIZE / cols;
  const cellH = PBR_TEX_SIZE / rows;
  const hexR = cellW * 0.54;

  const drawHex = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number
  ) => {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + Math.PI / 6;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  for (let r = -1; r <= rows; r++) {
    for (let c = -1; c <= cols; c++) {
      const jitterX = (rand() - 0.5) * 1.8;
      const jitterY = (rand() - 0.5) * 1.4;
      const cx = (c + (r % 2 === 0 ? 0 : 0.5)) * cellW + jitterX;
      const cy = r * cellH + jitterY;
      const scaleSize = hexR * (0.86 + rand() * 0.22);

      // Viền rãnh tối giữa các vảy trên diffuse
      drawHex(ctxCol, cx, cy, scaleSize);
      ctxCol.strokeStyle = 'rgba(42,38,32,0.26)';
      ctxCol.lineWidth = 1.25;
      ctxCol.stroke();

      // Ánh sáng nhẹ trên gờ vảy
      ctxCol.fillStyle = rand() > 0.48 ? 'rgba(255,252,244,0.12)' : 'rgba(55,50,44,0.09)';
      ctxCol.fill();

      // BumpMap: Tâm vảy nhô cao (sáng), rãnh vảy chìm sâu (tối)
      const grad = ctxBump.createRadialGradient(
        cx - scaleSize * 0.14,
        cy - scaleSize * 0.18,
        scaleSize * 0.1,
        cx,
        cy,
        scaleSize
      );
      grad.addColorStop(0.0, 'rgba(242,242,242,0.95)');
      grad.addColorStop(0.68, 'rgba(170,170,170,0.85)');
      grad.addColorStop(1.0, 'rgba(28,28,28,0.95)');
      drawHex(ctxBump, cx, cy, scaleSize);
      ctxBump.fillStyle = grad;
      ctxBump.fill();

      // Vi mô roughness từng vảy (gờ vảy hơi bóng hơn rãnh vảy)
      drawHex(ctxRough, cx, cy, scaleSize * 0.72);
      ctxRough.fillStyle = cy < PBR_TEX_SIZE * 0.55 ? 'rgba(128,128,128,0.22)' : 'rgba(224,224,224,0.18)';
      ctxRough.fill();
    }
  }

  return {
    map: finishPbrTexture(cCol, 2, 1, true),
    bumpMap: finishPbrTexture(cBump, 2, 1, false),
    roughnessMap: finishPbrTexture(cRough, 2, 1, false),
  };
}

/**
 * 2. BỘ TEXTURE PBR `feathers_fur` (256x256):
 * - Dành cho Thú có lông & Chim (Dodo, Therizinosaurus, Argentavis, Mammoth, Sabertooth, Direwolf...).
 * - Vân sợi lông xếp lớp mềm mại + độ nhám cao mịn (`roughness ~0.88`).
 */
function buildFeathersFurPbrTriplet(): PbrTextureTriplet {
  const [cCol, ctxCol] = makeCanvas();
  const [cBump, ctxBump] = makeCanvas();
  const [cRough, ctxRough] = makeCanvas();
  const rand = makeDeterministicRand(3202);

  ctxCol.fillStyle = '#e5e0d7';
  ctxCol.fillRect(0, 0, PBR_TEX_SIZE, PBR_TEX_SIZE);
  ctxBump.fillStyle = '#707070';
  ctxBump.fillRect(0, 0, PBR_TEX_SIZE, PBR_TEX_SIZE);
  // Độ nhám lông mềm mại ~0.88 (224/255)
  ctxRough.fillStyle = 'rgb(224,224,224)';
  ctxRough.fillRect(0, 0, PBR_TEX_SIZE, PBR_TEX_SIZE);

  // Các lớp phiến lông xếp ngói mềm
  for (let row = 0; row < 18; row++) {
    const y = (row / 18) * PBR_TEX_SIZE;
    for (let col = 0; col < 14; col++) {
      const x = ((col + (row % 2) * 0.5) / 14) * PBR_TEX_SIZE + (rand() - 0.5) * 4;
      const w = 10 + rand() * 7;
      const h = 15 + rand() * 8;
      const light = rand() > 0.45;
      for (const ox of [-PBR_TEX_SIZE, 0, PBR_TEX_SIZE]) {
        ctxCol.fillStyle = light ? 'rgba(255,252,246,0.2)' : 'rgba(92,82,68,0.18)';
        ctxCol.beginPath();
        ctxCol.ellipse(x + ox, y, w * 0.45, h * 0.52, (rand() - 0.5) * 0.16, 0, Math.PI * 2);
        ctxCol.fill();

        ctxBump.fillStyle = light ? 'rgba(218,218,218,0.34)' : 'rgba(54,54,54,0.32)';
        ctxBump.beginPath();
        ctxBump.ellipse(x + ox, y, w * 0.42, h * 0.48, 0, 0, Math.PI * 2);
        ctxBump.fill();
      }
    }
  }

  // Hàng nghìn sợi lông mảnh xếp song song theo chiều thân
  for (let i = 0; i < 950; i++) {
    const x = rand() * PBR_TEX_SIZE;
    const y = rand() * PBR_TEX_SIZE;
    const len = 8 + rand() * 18;
    const sway = (rand() - 0.5) * 3.5;
    const bright = rand() > 0.48;

    ctxCol.strokeStyle = bright ? 'rgba(255,253,248,0.32)' : 'rgba(68,58,46,0.28)';
    ctxCol.lineWidth = 0.8 + rand() * 1.1;
    ctxCol.beginPath();
    ctxCol.moveTo(x, y);
    ctxCol.lineTo(x + sway, y + len);
    ctxCol.stroke();

    ctxBump.strokeStyle = bright ? 'rgba(235,235,235,0.45)' : 'rgba(38,38,38,0.45)';
    ctxBump.lineWidth = 1.0;
    ctxBump.beginPath();
    ctxBump.moveTo(x, y);
    ctxBump.lineTo(x + sway, y + len);
    ctxBump.stroke();

    ctxRough.strokeStyle = bright ? 'rgb(214,214,214)' : 'rgb(236,236,236)';
    ctxRough.lineWidth = 1.2;
    ctxRough.beginPath();
    ctxRough.moveTo(x, y);
    ctxRough.lineTo(x + sway, y + len);
    ctxRough.stroke();
  }

  return {
    map: finishPbrTexture(cCol, 2, 2, true),
    bumpMap: finishPbrTexture(cBump, 2, 2, false),
    roughnessMap: finishPbrTexture(cRough, 2, 2, false),
  };
}

/**
 * 3. BỘ TEXTURE PBR `chitin_armor` (256x256):
 * - Dành cho sinh vật giáp cứng (Ankylosaurus, Doedicurus, Carbonemys, Pulmonoscorpius, Boss Nhện...).
 * - Vân đốt mai/giáp sừng bóng nhẹ (`roughness ~0.42`, `metalness: 0.12`).
 */
function buildChitinArmorPbrTriplet(): PbrTextureTriplet {
  const [cCol, ctxCol] = makeCanvas();
  const [cBump, ctxBump] = makeCanvas();
  const [cRough, ctxRough] = makeCanvas();
  const rand = makeDeterministicRand(3303);

  ctxCol.fillStyle = '#ddd9d0';
  ctxCol.fillRect(0, 0, PBR_TEX_SIZE, PBR_TEX_SIZE);
  ctxBump.fillStyle = '#404040';
  ctxBump.fillRect(0, 0, PBR_TEX_SIZE, PBR_TEX_SIZE);
  // Giáp sừng bóng nhẹ quanh 0.42 (107/255)
  ctxRough.fillStyle = 'rgb(112,112,112)';
  ctxRough.fillRect(0, 0, PBR_TEX_SIZE, PBR_TEX_SIZE);

  // Các đốt giáp / tấm mai lục giác dày có rãnh khớp sâu
  const rows = 6;
  const cols = 6;
  const w = PBR_TEX_SIZE / cols;
  const h = PBR_TEX_SIZE / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = c * w + (r % 2 === 0 ? 0 : w * 0.5);
      const py = r * h;
      for (const ox of [-PBR_TEX_SIZE, 0]) {
        const x = px + ox;
        if (x + w < -2 || x > PBR_TEX_SIZE + 2) continue;

        // Tấm giáp nổi có viền tối và đỉnh sáng bóng
        const plateGrad = ctxCol.createLinearGradient(x, py, x + w, py + h);
        plateGrad.addColorStop(0.0, 'rgba(255,252,244,0.28)');
        plateGrad.addColorStop(0.55, 'rgba(218,214,205,0.16)');
        plateGrad.addColorStop(1.0, 'rgba(72,66,58,0.28)');
        ctxCol.fillStyle = plateGrad;
        ctxCol.fillRect(x + 2, py + 2, w - 4, h - 4);
        ctxCol.strokeStyle = 'rgba(34,30,26,0.52)';
        ctxCol.lineWidth = 2.4;
        ctxCol.strokeRect(x + 1.5, py + 1.5, w - 3, h - 3);

        // BumpMap: Tấm giáp nhô cao, khe đốt lõm tối
        const bGrad = ctxBump.createRadialGradient(
          x + w * 0.46,
          py + h * 0.44,
          3,
          x + w * 0.5,
          py + h * 0.5,
          w * 0.62
        );
        bGrad.addColorStop(0.0, '#f4f4f4');
        bGrad.addColorStop(0.75, '#b6b6b6');
        bGrad.addColorStop(1.0, '#1e1e1e');
        ctxBump.fillStyle = bGrad;
        ctxBump.fillRect(x + 2, py + 2, w - 4, h - 4);

        // RoughnessMap: Đỉnh mai bóng hơn (0.34), khe rãnh nhám hơn (0.68)
        ctxRough.fillStyle = 'rgb(96,96,96)';
        ctxRough.fillRect(x + 4, py + 4, w - 8, h - 8);
        ctxRough.strokeStyle = 'rgb(178,178,178)';
        ctxRough.lineWidth = 3;
        ctxRough.strokeRect(x + 1.5, py + 1.5, w - 3, h - 3);

        // Nốt sần xương nổi trên tấm giáp
        for (let k = 0; k < 2; k++) {
          const bx = x + 8 + rand() * (w - 16);
          const by = py + 8 + rand() * (h - 16);
          const br = 2.5 + rand() * 3.2;
          ctxBump.fillStyle = 'rgba(255,255,255,0.85)';
          ctxBump.beginPath();
          ctxBump.arc(bx, by, br, 0, Math.PI * 2);
          ctxBump.fill();
        }
      }
    }
  }

  return {
    map: finishPbrTexture(cCol, 2, 2, true),
    bumpMap: finishPbrTexture(cBump, 2, 2, false),
    roughnessMap: finishPbrTexture(cRough, 2, 2, false),
  };
}

/**
 * 4. TEXTURE VÂN RẠN DUNG NHAM PHÁT SÁNG (`lava_cracks`, 256x256):
 * - Dành riêng cho biến thể Alpha và Sinh vật Tối thượng (`apex_sovereign`).
 * - Tạo hiệu ứng rạn nứt dung nham phát sáng sắc nét qua `emissiveMap` mà KHÔNG tốn `PointLight` động!
 */
function buildLavaCracksEmissiveTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas();
  const rand = makeDeterministicRand(3404);

  ctx.fillStyle = '#060303';
  ctx.fillRect(0, 0, PBR_TEX_SIZE, PBR_TEX_SIZE);

  // Quầng nhiệt âm ỉ dọc các vết nứt
  for (let i = 0; i < 24; i++) {
    let x = rand() * PBR_TEX_SIZE;
    let y = rand() * PBR_TEX_SIZE;
    const segs = 6 + Math.floor(rand() * 8);

    const pts: Array<[number, number]> = [[x, y]];
    for (let s = 0; s < segs; s++) {
      x += (rand() - 0.5) * 44;
      y += (rand() - 0.5) * 44;
      pts.push([x, y]);
    }

    // Lớp quầng đỏ cam rộng
    ctx.strokeStyle = 'rgba(220,38,18,0.48)';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();

    // Lớp lõi dung nham cam sáng
    ctx.strokeStyle = 'rgba(255,118,20,0.88)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();

    // Lõi vàng trắng nóng rực
    ctx.strokeStyle = 'rgba(255,232,128,0.95)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();
  }

  return finishPbrTexture(c, 2, 2, true);
}

/** Texture Sprite "Zzz" dùng chung cho sinh vật đang bất tỉnh */
function buildZzzSpriteTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64);
  ctx.clearRect(0, 0, 64, 64);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.strokeText('Z', 24, 38);
  ctx.fillStyle = '#bae6fd';
  ctx.fillText('Z', 24, 38);

  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.lineWidth = 4;
  ctx.strokeText('z', 44, 22);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillText('z', 44, 22);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let cachedPbrTriplets: Record<CreaturePbrGroup, PbrTextureTriplet> | null = null;
let sharedContactShadowGeom: THREE.PlaneGeometry | null = null;

export function getCreaturePbrTextures(group: CreaturePbrGroup): PbrTextureTriplet {
  if (!cachedPbrTriplets) {
    const scales = buildScalesPbrTriplet();
    const feathers_fur = buildFeathersFurPbrTriplet();
    const chitin_armor = buildChitinArmorPbrTriplet();
    TextureCache.set('pbr-scales-map', scales.map);
    TextureCache.set('pbr-scales-bump', scales.bumpMap);
    TextureCache.set('pbr-scales-rough', scales.roughnessMap);
    TextureCache.set('pbr-feathers-map', feathers_fur.map);
    TextureCache.set('pbr-feathers-bump', feathers_fur.bumpMap);
    TextureCache.set('pbr-feathers-rough', feathers_fur.roughnessMap);
    TextureCache.set('pbr-chitin-map', chitin_armor.map);
    TextureCache.set('pbr-chitin-bump', chitin_armor.bumpMap);
    TextureCache.set('pbr-chitin-rough', chitin_armor.roughnessMap);
    cachedPbrTriplets = { scales, feathers_fur, chitin_armor };
  }
  return cachedPbrTriplets[group];
}

export function getLavaCracksEmissiveTexture(): THREE.CanvasTexture {
  return TextureCache.getOrCreate('pbr-lava-cracks-emissive', () =>
    buildLavaCracksEmissiveTexture()
  );
}

export function getZzzSpriteMaterial(): THREE.SpriteMaterial {
  return MaterialCache.getOrCreate('shared-dino-zzz-sprite', () => {
    const map = TextureCache.getOrCreate('shared-dino-zzz-tex', () => buildZzzSpriteTexture());
    return tagSharedMaterial(
      new THREE.SpriteMaterial({
        map,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );
  });
}

/** Lưới tròn/vuông đơn vị dùng chung cho toàn bộ Bóng Tiếp Xúc (Contact Shadow) để tiết kiệm bộ nhớ hình học */
export function getSharedContactShadowGeometry(): THREE.PlaneGeometry {
  if (!sharedContactShadowGeom) {
    sharedContactShadowGeom = new THREE.PlaneGeometry(2, 2);
    sharedContactShadowGeom.rotateX(-Math.PI / 2);
  }
  return sharedContactShadowGeom;
}

const CHITIN_ARMOR_SPECIES = new Set<string>([
  'ankylosaurus',
  'doedicurus',
  'carbonemys',
  'grand_tortugar',
  'pulmonoscorpius',
  'karkinos',
  'arthropluera',
  'mantis',
  'dung_beetle',
  'meganeura',
]);

const FEATHERS_FUR_SPECIES = new Set<string>([
  'dodo',
  'therizinosaurus',
  'argentavis',
  'mammoth',
  'sabertooth',
  'thylacoleo',
  'direwolf',
  'dire_bear',
  'megatherium',
  'yutyrannus',
  'ovis',
  'woolly_rhino',
  'giant_bison',
  'cat',
  'otter',
  'parrot',
  'griffin',
  'snow_owl',
  'sinomacrops',
]);

/**
 * Phân loại tự động loài sinh vật vào đúng 1 trong 3 nhóm chất liệu PBR:
 * - `chitin_armor`: Ankylosaurus, Doedicurus, Carbonemys, Pulmonoscorpius, Grand Tortugar, Karkinos, Boss Nhện...
 * - `feathers_fur`: Dodo, Therizinosaurus, Argentavis, Mammoth, Sabertooth, Direwolf, Ovis, Griffin, Snow Owl...
 * - `scales`: Bò sát & Khủng long lớn (Rex, Giga, Spino, Carno, Raptor, Trike, Bronto, Titanosaur, Wyvern...).
 */
export function classifyCreaturePbrGroup(config: CreatureConfig): CreaturePbrGroup {
  if (
    config.skinPattern === 'armor' ||
    config.archetype === 'turtle' ||
    CHITIN_ARMOR_SPECIES.has(config.id)
  ) {
    return 'chitin_armor';
  }
  if (
    config.skinPattern === 'feathers' ||
    config.archetype === 'bird_flyer' ||
    config.archetype === 'mammal_predator' ||
    FEATHERS_FUR_SPECIES.has(config.id)
  ) {
    return 'feathers_fur';
  }
  return 'scales';
}

const _tmpDorsal = new THREE.Color();
const _tmpVentral = new THREE.Color();
const _dorsalHsl = { h: 0, s: 0, l: 0 };
const _ventralHsl = { h: 0, s: 0, l: 0 };

/**
 * Phối màu 2 tông (Dorsal & Ventral Counter-Shading):
 * - Giữ màu lưng chính (`dorsalHex`).
 * - Đảm bảo màu bụng/cổ/dưới hàm (`ventralHex`) sáng hơn màu lưng đúng 25–35%
 *   (trừ các loài tối thượng hắc diện thạch có tông tối đặc trưng).
 */
export function resolveTwoToneColors(config: CreatureConfig): {
  dorsalHex: number;
  ventralHex: number;
} {
  if (config.id === 'apex_sovereign') {
    return { dorsalHex: config.primaryColor, ventralHex: 0x2a2026 };
  }
  _tmpDorsal.setHex(config.primaryColor);
  _tmpVentral.setHex(config.secondaryColor);
  _tmpDorsal.getHSL(_dorsalHsl);
  _tmpVentral.getHSL(_ventralHsl);

  // Tính mục tiêu độ sáng bụng cao hơn lưng từ +25% đến +35%
  const targetVentralL = THREE.MathUtils.clamp(_dorsalHsl.l + 0.28, 0.38, 0.86);
  const minVentralL = THREE.MathUtils.clamp(_dorsalHsl.l + 0.25, 0.34, 0.84);
  const maxVentralL = THREE.MathUtils.clamp(_dorsalHsl.l + 0.35, 0.44, 0.9);

  if (_ventralHsl.l < minVentralL || _ventralHsl.l > maxVentralL) {
    // Pha màu sắc nhẹ theo sắc độ tự nhiên của loài (ấm hơn 1 chút ở vùng bụng)
    const hueShift = (_ventralHsl.h + _dorsalHsl.h) * 0.5;
    const sat = THREE.MathUtils.clamp(_ventralHsl.s * 0.72, 0.14, 0.55);
    _tmpVentral.setHSL(hueShift, sat, targetVentralL);
  }
  return {
    dorsalHex: config.primaryColor,
    ventralHex: _tmpVentral.getHex(),
  };
}

/** Vật liệu sừng / móng / răng ngà riêng dùng chung (`#ece6d6`, `roughness: 0.35`) */
export function getIvoryMaterial(): THREE.MeshStandardMaterial {
  return MaterialCache.getOrCreate('shared-creature-ivory', () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xece6d6,
        roughness: 0.35,
        metalness: 0.05,
        flatShading: false,
      })
    )
  );
}

/** Vật liệu móng vuốt sừng sẫm bóng nhẹ dùng chung */
export function getDarkClawMaterial(): THREE.MeshStandardMaterial {
  return MaterialCache.getOrCreate('shared-creature-dark-claw', () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x26221e,
        roughness: 0.38,
        metalness: 0.06,
        flatShading: false,
      })
    )
  );
}

/** Vật liệu khoang miệng / lưỡi dùng chung */
export function getMouthInteriorMaterial(): THREE.MeshStandardMaterial {
  return MaterialCache.getOrCreate('shared-creature-mouth', () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x8c2d38,
        roughness: 0.45,
        metalness: 0.02,
        flatShading: false,
      })
    )
  );
}

/** Vật liệu mắt cầu phản quang & con ngươi dùng chung theo màu mống mắt */
export function getEyeMaterialSet(irisColor: number): EyeMaterialSet {
  const eyeballMat = MaterialCache.getOrCreate(`shared-eye-iris-${irisColor}`, () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: irisColor,
        emissive: irisColor,
        emissiveIntensity: 0.36,
        roughness: 0.08,
        metalness: 0.14,
        flatShading: false,
      })
    )
  );
  const pupilMat = MaterialCache.getOrCreate('shared-eye-pupil', () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x05070a,
        roughness: 0.06,
        metalness: 0.08,
        flatShading: false,
      })
    )
  );
  const glintMat = MaterialCache.getOrCreate('shared-eye-glint', () =>
    tagSharedMaterial(new THREE.MeshBasicMaterial({ color: 0xffffff }))
  );
  return { eyeballMat, pupilMat, glintMat };
}

/** Vật liệu Yên cưỡi sắc nét (đệm da, dây đai, khóa bạc metalness 0.6, túi hành trang) */
export function getSaddleMaterialSet(armored = false): SaddleMaterialSet {
  const tex = getProceduralTextures();
  const key = armored ? 'armored' : 'standard';
  const leatherMat = MaterialCache.getOrCreate(`shared-saddle-leather-${key}`, () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: armored ? 0x542c1a : 0x6e4128,
        map: tex.leatherDiffuse,
        bumpMap: tex.leatherBump,
        bumpScale: 0.11,
        roughness: 0.78,
        metalness: 0.02,
        flatShading: false,
      })
    )
  );
  const cushionMat = MaterialCache.getOrCreate(`shared-saddle-cushion-${key}`, () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: armored ? 0x3b1f14 : 0x4c2b1a,
        map: tex.leatherDiffuse,
        bumpMap: tex.leatherBump,
        bumpScale: 0.09,
        roughness: 0.86,
        metalness: 0.0,
        flatShading: false,
      })
    )
  );
  const strapMat = MaterialCache.getOrCreate('shared-saddle-strap', () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xc99663,
        map: tex.leatherDiffuse,
        bumpMap: tex.leatherBump,
        bumpScale: 0.08,
        roughness: 0.84,
        metalness: 0.0,
        flatShading: false,
      })
    )
  );
  const buckleMetalMat = MaterialCache.getOrCreate(`shared-saddle-buckle-${key}`, () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: armored ? 0xcbd5e1 : 0xb8c4d4,
        map: tex.metalBrushedDiffuse,
        bumpMap: tex.metalBrushedBump,
        bumpScale: 0.05,
        metalness: 0.6,
        roughness: 0.32,
        flatShading: false,
      })
    )
  );
  const bagMat = MaterialCache.getOrCreate('shared-saddle-bag', () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x8b6b46,
        map: tex.leatherDiffuse,
        bumpMap: tex.leatherBump,
        bumpScale: 0.1,
        roughness: 0.9,
        metalness: 0.0,
        flatShading: false,
      })
    )
  );
  return { leatherMat, cushionMat, strapMat, buckleMetalMat, bagMat };
}

/**
 * Bộ vật liệu PBR cache theo từng loài sinh vật (dùng chung across mọi cá thể cùng loài).
 */
export function getCreatureMaterialBundle(config: CreatureConfig): CreatureMaterialBundle {
  const group = classifyCreaturePbrGroup(config);
  const { dorsalHex, ventralHex } = resolveTwoToneColors(config);
  const pbr = getCreaturePbrTextures(group);
  const tex = getProceduralTextures();

  const isApexSovereign = config.id === 'apex_sovereign';
  const baseRoughness =
    group === 'chitin_armor' ? 0.42 : group === 'feathers_fur' ? 0.88 : 1.0; // scales: roughnessMap điều khiển trực tiếp 0.55..0.85
  const baseMetalness = group === 'chitin_armor' ? 0.12 : 0.0;
  const bumpScale = group === 'chitin_armor' ? 0.22 : group === 'scales' ? 0.17 : 0.13;

  const lavaMap = isApexSovereign ? getLavaCracksEmissiveTexture() : undefined;

  const counterShadedMat = MaterialCache.getOrCreate(`pbr-creature-cs-${config.id}`, () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbr.map,
        bumpMap: pbr.bumpMap,
        bumpScale,
        roughnessMap: pbr.roughnessMap,
        roughness: baseRoughness,
        metalness: baseMetalness,
        vertexColors: true,
        flatShading: false,
        ...(isApexSovereign
          ? {
              emissive: 0xff4500,
              emissiveMap: lavaMap,
              emissiveIntensity: 1.55,
            }
          : {}),
      })
    )
  );

  const primaryMat = MaterialCache.getOrCreate(`pbr-creature-pri-${config.id}`, () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: dorsalHex,
        map: pbr.map,
        bumpMap: pbr.bumpMap,
        bumpScale,
        roughnessMap: pbr.roughnessMap,
        roughness: baseRoughness,
        metalness: baseMetalness,
        flatShading: false,
        ...(isApexSovereign
          ? {
              emissive: 0xff4500,
              emissiveMap: lavaMap,
              emissiveIntensity: 1.45,
            }
          : {}),
      })
    )
  );

  const secondaryMat = MaterialCache.getOrCreate(`pbr-creature-sec-${config.id}`, () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: ventralHex,
        map: pbr.map,
        bumpMap: pbr.bumpMap,
        bumpScale: bumpScale * 0.85,
        roughnessMap: pbr.roughnessMap,
        roughness: group === 'chitin_armor' ? 0.46 : 0.86,
        metalness: baseMetalness * 0.7,
        flatShading: false,
      })
    )
  );

  const accentMat = MaterialCache.getOrCreate(`pbr-creature-acc-${config.id}`, () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: config.accentColor,
        map: config.emissiveColor ? undefined : pbr.map,
        bumpMap: config.emissiveColor ? undefined : pbr.bumpMap,
        bumpScale: 0.12,
        roughness: config.emissiveColor ? 0.45 : group === 'chitin_armor' ? 0.38 : 0.68,
        metalness: group === 'chitin_armor' ? 0.14 : 0.04,
        emissive: config.emissiveColor ?? 0x000000,
        emissiveIntensity: config.emissiveColor ? 0.55 : 0,
        flatShading: false,
      })
    )
  );

  const membraneMat = MaterialCache.getOrCreate(`pbr-creature-mem-${config.id}`, () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: ventralHex,
        map: tex.leatherDiffuse,
        bumpMap: tex.leatherBump,
        bumpScale: 0.1,
        roughness: 0.78,
        metalness: 0.0,
        emissive: config.emissiveColor ?? 0x000000,
        emissiveIntensity: config.emissiveColor ? 0.22 : 0,
        side: THREE.DoubleSide,
        flatShading: false,
      })
    )
  );

  const glowMat = config.emissiveColor
    ? MaterialCache.getOrCreate(`pbr-creature-glow-${config.id}`, () =>
        tagSharedMaterial(
          new THREE.MeshStandardMaterial({
            color: config.emissiveColor,
            emissive: config.emissiveColor,
            emissiveIntensity: 1.25,
            roughness: 0.32,
            metalness: 0.05,
            flatShading: false,
          })
        )
      )
    : accentMat;

  return {
    group,
    dorsalHex,
    ventralHex,
    counterShadedMat,
    primaryMat,
    secondaryMat,
    accentMat,
    membraneMat,
    glowMat,
    ivoryMat: getIvoryMaterial(),
    clawMat: getDarkClawMaterial(),
    mouthMat: getMouthInteriorMaterial(),
  };
}

/** Vật liệu Alpha có vân rạn dung nham phát sáng sắc nét (0 PointLight động) */
export function getAlphaVariantMaterials(): {
  primaryLavaMat: THREE.MeshStandardMaterial;
  emberRidgeMat: THREE.MeshStandardMaterial;
} {
  const scales = getCreaturePbrTextures('scales');
  const lavaEmissive = getLavaCracksEmissiveTexture();

  const primaryLavaMat = MaterialCache.getOrCreate('pbr-alpha-lava-primary', () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x3a1414,
        map: scales.map,
        bumpMap: scales.bumpMap,
        bumpScale: 0.19,
        roughnessMap: scales.roughnessMap,
        roughness: 0.76,
        metalness: 0.06,
        emissive: 0xff3b18,
        emissiveMap: lavaEmissive,
        emissiveIntensity: 1.55,
        flatShading: false,
      })
    )
  );

  const emberRidgeMat = MaterialCache.getOrCreate('pbr-alpha-lava-ember', () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        map: scales.map,
        bumpMap: scales.bumpMap,
        bumpScale: 0.16,
        roughness: 0.52,
        metalness: 0.08,
        emissive: 0xff6a1a,
        emissiveMap: lavaEmissive,
        emissiveIntensity: 1.4,
        flatShading: false,
      })
    )
  );

  return { primaryLavaMat, emberRidgeMat };
}

/** Vật liệu biến thể Tek dùng chung */
export function getTekVariantMaterials(): {
  tekMetalMat: THREE.MeshStandardMaterial;
  tekGlowMat: THREE.MeshStandardMaterial;
} {
  const tex = getProceduralTextures();
  const tekMetalMat = MaterialCache.getOrCreate('pbr-tek-metal', () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        map: tex.metalBrushedDiffuse,
        bumpMap: tex.metalBrushedBump,
        bumpScale: 0.08,
        metalness: 0.78,
        roughness: 0.26,
        flatShading: false,
      })
    )
  );
  const tekGlowMat = MaterialCache.getOrCreate('pbr-tek-glow', () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.25,
        metalness: 0.32,
        roughness: 0.2,
        flatShading: false,
      })
    )
  );
  return { tekMetalMat, tekGlowMat };
}

/** Vật liệu Chitin bóng nhẹ dùng cho Boss Nhện Broodmother Lysrix */
export function getBossChitinMaterial(
  keySuffix: string,
  colorHex: number,
  emissiveHex = 0x000000,
  emissiveIntensity = 0
): THREE.MeshStandardMaterial {
  const chitin = getCreaturePbrTextures('chitin_armor');
  return MaterialCache.getOrCreate(`pbr-boss-chitin-${keySuffix}`, () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        map: chitin.map,
        bumpMap: chitin.bumpMap,
        bumpScale: 0.22,
        roughnessMap: chitin.roughnessMap,
        roughness: 0.42,
        metalness: 0.12,
        emissive: emissiveHex,
        emissiveIntensity,
        flatShading: false,
      })
    )
  );
}

/**
 * Vật liệu Phân dùng chung cho cả bãi phân tự nhiên theo chunk lẫn phân khủng long thải ra
 * (màu nâu đất ấm #6e4726, roughness 0.85, không tạo bóng để giữ mát máy & mượt FPS).
 */
export function getSharedFecesMaterial(): THREE.MeshStandardMaterial {
  return MaterialCache.getOrCreate('shared-feces-warm-brown', () =>
    tagSharedMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x6e4726,
        roughness: 0.85,
        metalness: 0.0,
        flatShading: false,
      })
    )
  );
}

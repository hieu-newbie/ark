import * as THREE from 'three';

export interface ProceduralTextureSet {
  terrainDiffuse: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  terrainRoughness: THREE.CanvasTexture;
  sandDiffuse: THREE.CanvasTexture;
  grassDiffuse: THREE.CanvasTexture;
  snowDiffuse: THREE.CanvasTexture;
  barkDiffuse: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  foliageDiffuse: THREE.CanvasTexture;
  foliageBump: THREE.CanvasTexture;
  rockDiffuse: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  leatherDiffuse: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  waterNormal1: THREE.CanvasTexture;
  waterNormal2: THREE.CanvasTexture;
  shoreFoamAlpha: THREE.CanvasTexture;
  blobShadow: THREE.CanvasTexture;
  softParticle: THREE.CanvasTexture;
  dinoScalesDiffuse: THREE.CanvasTexture;
  dinoScalesBump: THREE.CanvasTexture;
  dinoStripesDiffuse: THREE.CanvasTexture;
  dinoStripesBump: THREE.CanvasTexture;
  dinoArmorDiffuse: THREE.CanvasTexture;
  dinoArmorBump: THREE.CanvasTexture;
  dinoFeathersDiffuse: THREE.CanvasTexture;
  dinoFeathersBump: THREE.CanvasTexture;
  skinDiffuse: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
  furDiffuse: THREE.CanvasTexture;
  furBump: THREE.CanvasTexture;
  metalBrushedDiffuse: THREE.CanvasTexture;
  metalBrushedBump: THREE.CanvasTexture;
  dispose: () => void;
}

const TEX_SIZE = 256;

/**
 * Bộ nhớ đệm Texture toàn cục (TextureCache):
 * - Đảm bảo toàn bộ CanvasTexture (diffuse, bumpMap, normalMap, roughnessMap) sinh tự động
 *   đều khóa ở độ phân giải tối đa 256x256 và tái sử dụng chung trên mọi chunk vô hạn,
 *   tuyệt đối không tạo mới hay biên dịch lại GPU texture khi di chuyển.
 */
class GlobalTextureCache {
  private readonly store = new Map<string, THREE.Texture>();

  public get<T extends THREE.Texture = THREE.Texture>(key: string): T | undefined {
    return this.store.get(key) as T | undefined;
  }

  public getOrCreate<T extends THREE.Texture>(key: string, factory: () => T): T {
    const existing = this.store.get(key);
    if (existing) return existing as T;
    const created = factory();
    this.store.set(key, created);
    return created;
  }

  public set(key: string, texture: THREE.Texture): void {
    this.store.set(key, texture);
  }

  public disposeAll(): void {
    for (const tex of this.store.values()) {
      tex.dispose();
    }
    this.store.clear();
  }
}

/**
 * Bộ nhớ đệm Material toàn cục (MaterialCache):
 * - Dùng chung vật liệu chuẩn trên mọi chunk, tài nguyên, hiệu ứng đánh/bụi để tránh
 *   biên dịch lại shader WebGL và giảm rác VRAM.
 */
class GlobalMaterialCache {
  private readonly store = new Map<string, THREE.Material>();

  public get<T extends THREE.Material = THREE.Material>(key: string): T | undefined {
    return this.store.get(key) as T | undefined;
  }

  public getOrCreate<T extends THREE.Material>(key: string, factory: () => T): T {
    const existing = this.store.get(key);
    if (existing) return existing as T;
    const created = factory();
    this.store.set(key, created);
    return created;
  }

  public disposeAll(): void {
    for (const mat of this.store.values()) {
      mat.dispose();
    }
    this.store.clear();
  }
}

export const TextureCache = new GlobalTextureCache();
export const MaterialCache = new GlobalMaterialCache();

function makeRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_SIZE;
  canvas.height = TEX_SIZE;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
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

/** Vẽ chấm/vệt lặp liền mạch ở cả 4 cạnh để không bị đường nối khi tile */
function drawWrappedEllipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
  fillStyle: string
): void {
  ctx.fillStyle = fillStyle;
  for (const ox of [-TEX_SIZE, 0, TEX_SIZE]) {
    for (const oy of [-TEX_SIZE, 0, TEX_SIZE]) {
      const px = x + ox;
      const py = y + oy;
      if (px + rx < -4 || px - rx > TEX_SIZE + 4 || py + ry < -4 || py - ry > TEX_SIZE + 4) {
        continue;
      }
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function generateTerrainPair(): {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const [cCol, ctxCol] = createCanvas();
  const [cBump, ctxBump] = createCanvas();
  const [cRough, ctxRough] = createCanvas();
  const rand = makeRand(101);

  // Nền trung tính sáng để nhân với Vertex Colors mà không làm xỉn màu 6 quần xã
  ctxCol.fillStyle = '#efefef';
  ctxCol.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  // Roughness map nền ~0.88 (224/255), biến thiên vi mô từ 0.72 (cát ẩm/đá mài) -> 0.98 (đất/cỏ nhám)
  ctxRough.fillStyle = '#e0e0e0';
  ctxRough.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Mảng đốm cỏ / đất / tuyết xốp lớn tạo chiều sâu bề mặt
  for (let i = 0; i < 240; i++) {
    const x = rand() * TEX_SIZE;
    const y = rand() * TEX_SIZE;
    const rx = 5 + rand() * 14;
    const ry = 4 + rand() * 11;
    const rot = rand() * Math.PI;
    const bright = rand() > 0.5;
    drawWrappedEllipse(
      ctxCol,
      x,
      y,
      rx,
      ry,
      rot,
      bright ? 'rgba(255,255,255,0.16)' : 'rgba(130,130,125,0.14)'
    );
    drawWrappedEllipse(
      ctxBump,
      x,
      y,
      rx,
      ry,
      rot,
      bright ? 'rgba(220,220,220,0.22)' : 'rgba(40,40,40,0.22)'
    );
    drawWrappedEllipse(
      ctxRough,
      x,
      y,
      rx,
      ry,
      rot,
      bright ? 'rgba(182,182,182,0.34)' : 'rgba(252,252,252,0.34)'
    );
  }

  // Hạt cát mịn, sỏi li ti & nhánh cỏ nhỏ tạo hiệu ứng tách ánh sáng thật
  for (let i = 0; i < 1600; i++) {
    const x = rand() * TEX_SIZE;
    const y = rand() * TEX_SIZE;
    const w = 1 + rand() * 2.5;
    const h = 1 + rand() * 3.5;
    const v = rand() > 0.45 ? 250 : 170;
    ctxCol.fillStyle = `rgba(${v},${v},${v - 5},0.22)`;
    ctxCol.fillRect(x, y, w, h);

    const bv = rand() > 0.5 ? 210 : 55;
    ctxBump.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    ctxBump.fillRect(x, y, w, h);

    const rv = rand() > 0.45 ? 248 : 175;
    ctxRough.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    ctxRough.fillRect(x, y, w, h);
  }

  return {
    // Repeat = (1, 1) vì mỗi chunk địa hình 128x128 tính trực tiếp UV theo tọa độ thế giới (wx / 12, wz / 12) để nối liền mạch tuyệt đối
    diffuse: finalizeTexture(cCol, 1, 1, true),
    bump: finalizeTexture(cBump, 1, 1, false),
    roughness: finalizeTexture(cRough, 1, 1, false),
  };
}

function generateSingleBiomeTexture(
  seed: number,
  baseHex: string,
  lightRgba: string,
  darkRgba: string,
  grainCount: number
): THREE.CanvasTexture {
  const [c, ctx] = createCanvas();
  const rand = makeRand(seed);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  for (let i = 0; i < 160; i++) {
    drawWrappedEllipse(
      ctx,
      rand() * TEX_SIZE,
      rand() * TEX_SIZE,
      4 + rand() * 14,
      3 + rand() * 10,
      rand() * Math.PI,
      rand() > 0.5 ? lightRgba : darkRgba
    );
  }

  for (let i = 0; i < grainCount; i++) {
    ctx.fillStyle = rand() > 0.5 ? lightRgba : darkRgba;
    ctx.fillRect(rand() * TEX_SIZE, rand() * TEX_SIZE, 2, 2);
  }

  return finalizeTexture(c, 2, 2, true);
}

function generateBarkPair(): {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const [cCol, ctxCol] = createCanvas();
  const [cBump, ctxBump] = createCanvas();
  const rand = makeRand(202);

  ctxCol.fillStyle = '#dcd4ca';
  ctxCol.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxBump.fillStyle = '#888888';
  ctxBump.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Sọc vỏ cây dọc tự nhiên kiểu stylized
  for (let i = 0; i < 110; i++) {
    const x = rand() * TEX_SIZE;
    const w = 2 + rand() * 7;
    const isGroove = rand() < 0.55;
    ctxCol.fillStyle = isGroove ? 'rgba(65,45,30,0.34)' : 'rgba(255,248,238,0.24)';
    ctxBump.fillStyle = isGroove ? 'rgba(25,25,25,0.55)' : 'rgba(225,225,225,0.45)';

    let curX = x;
    const segs = 12;
    const segH = TEX_SIZE / segs;
    for (let s = 0; s < segs; s++) {
      curX += (rand() - 0.5) * 4;
      const wx = ((curX % TEX_SIZE) + TEX_SIZE) % TEX_SIZE;
      ctxCol.fillRect(wx, s * segH, w, segH + 1);
      ctxBump.fillRect(wx, s * segH, w, segH + 1);
    }
  }

  // Mắt gỗ nhỏ
  for (let i = 0; i < 14; i++) {
    const x = rand() * TEX_SIZE;
    const y = rand() * TEX_SIZE;
    drawWrappedEllipse(ctxCol, x, y, 4 + rand() * 5, 8 + rand() * 10, 0, 'rgba(48,32,20,0.38)');
    drawWrappedEllipse(ctxBump, x, y, 4 + rand() * 5, 8 + rand() * 10, 0, 'rgba(20,20,20,0.65)');
  }

  return {
    diffuse: finalizeTexture(cCol, 2, 3, true),
    bump: finalizeTexture(cBump, 2, 3, false),
  };
}

function generateFoliagePair(): {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const [cCol, ctxCol] = createCanvas();
  const [cBump, ctxBump] = createCanvas();
  const rand = makeRand(303);

  ctxCol.fillStyle = '#dce8d8';
  ctxCol.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxBump.fillStyle = '#707070';
  ctxBump.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Cụm lá loang màu sáng/tối tự nhiên
  for (let i = 0; i < 360; i++) {
    const x = rand() * TEX_SIZE;
    const y = rand() * TEX_SIZE;
    const rx = 5 + rand() * 11;
    const ry = 3 + rand() * 6;
    const rot = rand() * Math.PI;
    const tier = rand();
    const col =
      tier < 0.35
        ? 'rgba(35,75,38,0.28)'
        : tier < 0.72
        ? 'rgba(245,255,220,0.24)'
        : 'rgba(180,220,145,0.26)';
    drawWrappedEllipse(ctxCol, x, y, rx, ry, rot, col);
    drawWrappedEllipse(
      ctxBump,
      x,
      y,
      rx,
      ry,
      rot,
      tier < 0.4 ? 'rgba(35,35,35,0.45)' : 'rgba(225,225,225,0.45)'
    );
  }

  return {
    diffuse: finalizeTexture(cCol, 2, 2, true),
    bump: finalizeTexture(cBump, 2, 2, false),
  };
}

function generateRockPair(): {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const [cCol, ctxCol] = createCanvas();
  const [cBump, ctxBump] = createCanvas();
  const rand = makeRand(404);

  ctxCol.fillStyle = '#e0e2e5';
  ctxCol.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxBump.fillStyle = '#888888';
  ctxBump.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Mảng đá phong hóa
  for (let i = 0; i < 180; i++) {
    const x = rand() * TEX_SIZE;
    const y = rand() * TEX_SIZE;
    const rx = 6 + rand() * 18;
    const ry = 4 + rand() * 12;
    const rot = rand() * Math.PI;
    const light = rand() > 0.5;
    drawWrappedEllipse(
      ctxCol,
      x,
      y,
      rx,
      ry,
      rot,
      light ? 'rgba(255,255,255,0.22)' : 'rgba(70,74,82,0.24)'
    );
    drawWrappedEllipse(
      ctxBump,
      x,
      y,
      rx,
      ry,
      rot,
      light ? 'rgba(220,220,220,0.35)' : 'rgba(45,45,45,0.35)'
    );
  }

  // Các vết nứt đá sắc nét
  ctxCol.strokeStyle = 'rgba(45,48,55,0.42)';
  ctxBump.strokeStyle = 'rgba(15,15,15,0.8)';
  for (let i = 0; i < 36; i++) {
    let x = rand() * TEX_SIZE;
    let y = rand() * TEX_SIZE;
    ctxCol.lineWidth = 1 + rand() * 1.6;
    ctxBump.lineWidth = ctxCol.lineWidth + 0.6;
    ctxCol.beginPath();
    ctxBump.beginPath();
    ctxCol.moveTo(x, y);
    ctxBump.moveTo(x, y);
    const steps = 4 + Math.floor(rand() * 4);
    for (let s = 0; s < steps; s++) {
      x += (rand() - 0.5) * 42;
      y += (rand() - 0.5) * 42;
      ctxCol.lineTo(x, y);
      ctxBump.lineTo(x, y);
    }
    ctxCol.stroke();
    ctxBump.stroke();
  }

  return {
    diffuse: finalizeTexture(cCol, 2, 2, true),
    bump: finalizeTexture(cBump, 2, 2, false),
  };
}

function generateLeatherPair(): {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const [cCol, ctxCol] = createCanvas();
  const [cBump, ctxBump] = createCanvas();
  const rand = makeRand(505);

  ctxCol.fillStyle = '#e5dacd';
  ctxCol.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  for (let i = 0; i < 700; i++) {
    const x = rand() * TEX_SIZE;
    const y = rand() * TEX_SIZE;
    const r = 1.5 + rand() * 3.5;
    const dark = rand() > 0.5;
    drawWrappedEllipse(
      ctxCol,
      x,
      y,
      r,
      r * 0.8,
      rand() * Math.PI,
      dark ? 'rgba(95,62,38,0.18)' : 'rgba(255,248,235,0.16)'
    );
    drawWrappedEllipse(
      ctxBump,
      x,
      y,
      r,
      r * 0.8,
      rand() * Math.PI,
      dark ? 'rgba(45,45,45,0.35)' : 'rgba(215,215,215,0.35)'
    );
  }

  // Đường chỉ khâu tinh tế
  ctxCol.strokeStyle = 'rgba(250,235,210,0.45)';
  ctxCol.setLineDash([6, 6]);
  ctxCol.lineWidth = 2;
  ctxCol.strokeRect(12, 12, TEX_SIZE - 24, TEX_SIZE - 24);
  ctxCol.setLineDash([]);

  return {
    diffuse: finalizeTexture(cCol, 1, 1, true),
    bump: finalizeTexture(cBump, 1, 1, false),
  };
}

function finalizeCounterShadedTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, 1);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tạo vân da sinh vật 2 tông màu Counter-shading chuyên nghiệp:
 * - Nửa trên (v gần 1, lưng/sống lưng): màu đậm giàu hoa văn vảy/sọc/đốm/giáp/lông vũ rõ nét.
 * - Vùng hông (v giữa): chuyển sắc hữu cơ tự nhiên có đốm loang.
 * - Nửa dưới (v gần 0, bụng): màu sáng dịu với các nếp da bụng mềm mại.
 */
function generateDinoSkinPair(
  pattern: 'scales' | 'stripes' | 'armor' | 'feathers',
  seed: number
): { diffuse: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const [cCol, ctxCol] = createCanvas();
  const [cBump, ctxBump] = createCanvas();
  const rand = makeRand(seed);

  // Nền Counter-shading dọc (Canvas y=0 là đỉnh lưng v=1, y=TEX_SIZE là bụng v=0)
  const csGrad = ctxCol.createLinearGradient(0, 0, 0, TEX_SIZE);
  csGrad.addColorStop(0.0, '#b8b6b0');
  csGrad.addColorStop(0.28, '#cfcdc6');
  csGrad.addColorStop(0.55, '#e2dfd7');
  csGrad.addColorStop(0.76, '#f4efe2');
  csGrad.addColorStop(1.0, '#fff9ec');
  ctxCol.fillStyle = csGrad;
  ctxCol.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Vẽ đường ngang nhẹ chỉ lặp theo X (seamless wrapS)
  const drawWrapXEllipse = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    ry: number,
    rot: number,
    fillStyle: string
  ) => {
    ctx.fillStyle = fillStyle;
    for (const ox of [-TEX_SIZE, 0, TEX_SIZE]) {
      const px = x + ox;
      if (px + rx < -4 || px - rx > TEX_SIZE + 4) continue;
      ctx.beginPath();
      ctx.ellipse(px, y, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (pattern === 'scales') {
    // Vảy bò sát lục giác/kim cương dày sắc nét trên lưng -> vảy nhỏ & nếp bụng phía dưới
    const step = 12;
    for (let row = 0; row < TEX_SIZE / step + 1; row++) {
      const y = row * step;
      const ventralFactor = y / TEX_SIZE;
      for (let col = 0; col < TEX_SIZE / step + 1; col++) {
        const x = col * step + (row % 2) * (step * 0.5);
        const shade = rand();
        if (ventralFactor < 0.72) {
          const darkAlpha = (1 - ventralFactor * 0.85) * (shade < 0.4 ? 0.34 : 0.16);
          drawWrapXEllipse(
            ctxCol,
            x,
            y,
            step * 0.46,
            step * 0.38,
            0,
            shade < 0.42
              ? `rgba(42,38,34,${darkAlpha.toFixed(3)})`
              : `rgba(255,250,240,${(0.14 + ventralFactor * 0.08).toFixed(3)})`
          );
          drawWrapXEllipse(ctxBump, x, y, step * 0.44, step * 0.36, 0, 'rgba(235,235,235,0.62)');
          drawWrapXEllipse(ctxBump, x, y + 2.4, step * 0.44, step * 0.15, 0, 'rgba(22,22,22,0.58)');
        } else {
          // Nếp da bụng mềm chạy ngang ở phần dưới
          drawWrapXEllipse(ctxBump, x, y, step * 0.72, step * 0.24, 0, 'rgba(205,205,205,0.36)');
          drawWrapXEllipse(ctxBump, x, y + 2.2, step * 0.72, step * 0.12, 0, 'rgba(55,55,55,0.32)');
        }
      }
    }
    // Đốm loang đậm ở vùng lưng & chuyển tiếp hông
    for (let i = 0; i < 48; i++) {
      const y = rand() * TEX_SIZE * 0.62;
      const rx = 10 + rand() * 20;
      const ry = 6 + rand() * 12;
      drawWrapXEllipse(
        ctxCol,
        rand() * TEX_SIZE,
        y,
        rx,
        ry,
        (rand() - 0.5) * 0.9,
        `rgba(32,28,24,${(0.32 * (1 - y / (TEX_SIZE * 0.72))).toFixed(3)})`
      );
    }
  } else if (pattern === 'stripes') {
    // Sọc vằn lưng kiểu Raptor / Hổ răng kiếm / Spino kéo từ sống lưng xuống giữa hông
    const stripeCount = 12;
    for (let i = 0; i < stripeCount; i++) {
      const cx = (i / stripeCount) * TEX_SIZE + rand() * 8;
      const w = 7 + rand() * 10;
      const reachY = TEX_SIZE * (0.48 + rand() * 0.22);
      for (const ox of [-TEX_SIZE, 0, TEX_SIZE]) {
        const sx = cx + ox;
        if (sx + w * 2 < 0 || sx - w * 2 > TEX_SIZE) continue;
        const grad = ctxCol.createLinearGradient(sx, 0, sx, reachY);
        grad.addColorStop(0.0, 'rgba(28,24,20,0.52)');
        grad.addColorStop(0.65, 'rgba(38,32,26,0.38)');
        grad.addColorStop(1.0, 'rgba(38,32,26,0.0)');
        ctxCol.fillStyle = grad;
        ctxCol.beginPath();
        ctxCol.moveTo(sx - w * 0.55, 0);
        for (let y = 0; y <= reachY; y += 18) {
          const wave = Math.sin(y * 0.045 + i * 1.4) * 6;
          const taper = 1 - (y / reachY) * 0.68;
          ctxCol.lineTo(sx + wave + w * 0.5 * taper, y);
        }
        for (let y = reachY; y >= 0; y -= 18) {
          const wave = Math.sin(y * 0.045 + i * 1.4) * 6;
          const taper = 1 - (y / reachY) * 0.68;
          ctxCol.lineTo(sx + wave - w * 0.5 * taper, y);
        }
        ctxCol.closePath();
        ctxCol.fill();
      }
    }
    // Hạt vảy mịn & lỗ chân lông sần trên toàn bề mặt
    for (let i = 0; i < 360; i++) {
      const x = rand() * TEX_SIZE;
      const y = rand() * TEX_SIZE;
      const r = 2 + rand() * 3.5;
      drawWrapXEllipse(
        ctxCol,
        x,
        y,
        r * 1.2,
        r * 0.85,
        rand() * Math.PI,
        y < TEX_SIZE * 0.65 ? 'rgba(255,248,235,0.16)' : 'rgba(180,165,145,0.12)'
      );
      drawWrapXEllipse(
        ctxBump,
        x,
        y,
        r * 1.25,
        r * 0.9,
        rand() * Math.PI,
        rand() > 0.45 ? 'rgba(220,220,220,0.45)' : 'rgba(42,42,42,0.4)'
      );
    }
  } else if (pattern === 'armor') {
    // Vân giáp xương (osteoderms) dày nổi khối ở phần lưng + da nhăn sáng ở bụng
    for (let i = 0; i < 120; i++) {
      const x = rand() * TEX_SIZE;
      const y = rand() * TEX_SIZE * 0.74;
      const rx = 8 + rand() * 14;
      const ry = 6 + rand() * 11;
      const rot = (rand() - 0.5) * 0.8;
      drawWrapXEllipse(ctxCol, x, y, rx, ry, rot, 'rgba(62,54,46,0.32)');
      drawWrapXEllipse(ctxCol, x - 1.5, y - 1.5, rx * 0.74, ry * 0.7, rot, 'rgba(255,248,236,0.22)');
      drawWrapXEllipse(ctxBump, x, y, rx, ry, rot, 'rgba(240,240,240,0.65)');
      drawWrapXEllipse(ctxBump, x, y, rx * 0.45, ry * 0.42, rot, 'rgba(255,255,255,0.78)');
      drawWrapXEllipse(ctxBump, x, y + ry * 0.65, rx * 0.9, ry * 0.25, rot, 'rgba(25,25,25,0.52)');
    }
    // Nếp gấp da dày ở bụng
    for (let y = TEX_SIZE * 0.74; y < TEX_SIZE; y += 11) {
      ctxBump.fillStyle = 'rgba(45,45,45,0.34)';
      ctxBump.fillRect(0, y, TEX_SIZE, 2.5);
      ctxBump.fillStyle = 'rgba(215,215,215,0.34)';
      ctxBump.fillRect(0, y + 2.5, TEX_SIZE, 3);
    }
  } else {
    // Lông vũ / lông thú mịn xếp lớp theo chiều thân + bụng lông tơ sáng
    for (let i = 0; i < 420; i++) {
      const x = rand() * TEX_SIZE;
      const y = rand() * TEX_SIZE;
      const rx = 3 + rand() * 4.5;
      const ry = 9 + rand() * 13;
      const tilt = (rand() - 0.5) * 0.3;
      const isBelly = y > TEX_SIZE * 0.66;
      const bright = isBelly ? rand() > 0.22 : rand() > 0.55;
      drawWrapXEllipse(
        ctxCol,
        x,
        y,
        rx,
        ry,
        tilt,
        bright ? 'rgba(255,252,244,0.28)' : 'rgba(52,44,36,0.28)'
      );
      drawWrapXEllipse(
        ctxBump,
        x,
        y,
        rx,
        ry,
        tilt,
        bright ? 'rgba(232,232,232,0.52)' : 'rgba(38,38,38,0.46)'
      );
    }
  }

  // Dải nhấn sống lưng tối đậm tạo khối cơ bắp nổi bật từ góc nhìn trên
  const spineGrad = ctxCol.createLinearGradient(0, 0, 0, TEX_SIZE * 0.24);
  spineGrad.addColorStop(0.0, 'rgba(24,20,16,0.26)');
  spineGrad.addColorStop(1.0, 'rgba(24,20,16,0.0)');
  ctxCol.fillStyle = spineGrad;
  ctxCol.fillRect(0, 0, TEX_SIZE, TEX_SIZE * 0.24);

  return {
    diffuse: finalizeCounterShadedTexture(cCol, 2, true),
    bump: finalizeCounterShadedTexture(cBump, 2, false),
  };
}

function generateHumanSkinPair(): {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const [cCol, ctxCol] = createCanvas();
  const [cBump, ctxBump] = createCanvas();
  const rand = makeRand(901);

  ctxCol.fillStyle = '#f2e6dc';
  ctxCol.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Sắc da tự nhiên có độ ấm nhẹ & lỗ chân lông siêu mịn (xóa cảm giác nhựa trơn)
  for (let i = 0; i < 420; i++) {
    const x = rand() * TEX_SIZE;
    const y = rand() * TEX_SIZE;
    const r = 3 + rand() * 8;
    drawWrappedEllipse(
      ctxCol,
      x,
      y,
      r,
      r * 0.85,
      rand() * Math.PI,
      rand() > 0.5 ? 'rgba(255,232,216,0.14)' : 'rgba(205,152,126,0.1)'
    );
    drawWrappedEllipse(
      ctxBump,
      x,
      y,
      1.8 + rand() * 2.2,
      1.8 + rand() * 2.2,
      0,
      rand() > 0.5 ? 'rgba(175,175,175,0.26)' : 'rgba(95,95,95,0.24)'
    );
  }

  return {
    diffuse: finalizeTexture(cCol, 2, 2, true),
    bump: finalizeTexture(cBump, 2, 2, false),
  };
}

function generateFurArmorPair(): {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const [cCol, ctxCol] = createCanvas();
  const [cBump, ctxBump] = createCanvas();
  const rand = makeRand(902);

  ctxCol.fillStyle = '#d8cec2';
  ctxCol.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxBump.fillStyle = '#787878';
  ctxBump.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  for (let i = 0; i < 650; i++) {
    const x = rand() * TEX_SIZE;
    const y = rand() * TEX_SIZE;
    const w = 1.6 + rand() * 2.6;
    const h = 10 + rand() * 14;
    const rot = (rand() - 0.5) * 0.45;
    const light = rand() > 0.46;
    drawWrappedEllipse(
      ctxCol,
      x,
      y,
      w,
      h,
      rot,
      light ? 'rgba(255,250,242,0.34)' : 'rgba(82,64,48,0.32)'
    );
    drawWrappedEllipse(
      ctxBump,
      x,
      y,
      w,
      h,
      rot,
      light ? 'rgba(235,235,235,0.58)' : 'rgba(30,30,30,0.52)'
    );
  }

  return {
    diffuse: finalizeTexture(cCol, 2, 2, true),
    bump: finalizeTexture(cBump, 2, 2, false),
  };
}

function generateBrushedMetalPair(): {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const [cCol, ctxCol] = createCanvas();
  const [cBump, ctxBump] = createCanvas();
  const rand = makeRand(903);

  ctxCol.fillStyle = '#dce2ea';
  ctxCol.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Vệt xước phay kim loại ngang + vết búa rèn nhẹ
  for (let i = 0; i < 320; i++) {
    const y = rand() * TEX_SIZE;
    const bright = rand() > 0.5;
    ctxCol.fillStyle = bright ? 'rgba(255,255,255,0.2)' : 'rgba(80,92,108,0.18)';
    ctxCol.fillRect(0, y, TEX_SIZE, 1 + rand() * 1.5);
    ctxBump.fillStyle = bright ? 'rgba(215,215,215,0.32)' : 'rgba(45,45,45,0.32)';
    ctxBump.fillRect(0, y, TEX_SIZE, 1 + rand() * 1.5);
  }
  for (let i = 0; i < 40; i++) {
    drawWrappedEllipse(
      ctxBump,
      rand() * TEX_SIZE,
      rand() * TEX_SIZE,
      6 + rand() * 10,
      5 + rand() * 8,
      rand() * Math.PI,
      'rgba(60,60,60,0.28)'
    );
  }

  return {
    diffuse: finalizeTexture(cCol, 2, 2, true),
    bump: finalizeTexture(cBump, 2, 2, false),
  };
}

function generateWaterBump(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas();
  const rand = makeRand(707);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Gợn sóng lăn tăn liền mạch
  for (let i = 0; i < 190; i++) {
    const x = rand() * TEX_SIZE;
    const y = rand() * TEX_SIZE;
    const rx = 12 + rand() * 24;
    const ry = 3 + rand() * 7;
    drawWrappedEllipse(
      ctx,
      x,
      y,
      rx,
      ry,
      (rand() - 0.5) * 0.45,
      rand() > 0.5 ? 'rgba(235,235,235,0.34)' : 'rgba(30,30,30,0.34)'
    );
  }
  return finalizeTexture(c, 34, 34, false);
}

/**
 * Sinh Normal Map sóng biển liền mạch (tangent-space RGB) từ trường sóng tuần hoàn đa tần số,
 * giúp mặt nước có ánh nắng lấp lánh và phản chiếu bầu trời sắc nét ở 2 tầng cuộn ngược chiều nhau.
 */
function generateWaterNormalMap(seed: number, strength: number, fineScale: boolean): THREE.CanvasTexture {
  const [c, ctx] = createCanvas();
  const img = ctx.createImageData(TEX_SIZE, TEX_SIZE);
  const rand = makeRand(seed);

  // Tập các thành phần sóng tuần hoàn nguyên (k_x, k_y là số nguyên => tile 100% liền mạch 4 cạnh!)
  const waves: Array<{ kx: number; ky: number; amp: number; phase: number }> = [];
  const count = fineScale ? 18 : 14;
  for (let i = 0; i < count; i++) {
    const baseFreq = fineScale ? 3 + Math.floor(rand() * 7) : 1 + Math.floor(rand() * 5);
    const kx = (rand() > 0.5 ? 1 : -1) * baseFreq;
    const ky = (rand() > 0.5 ? 1 : -1) * (1 + Math.floor(rand() * (fineScale ? 6 : 4)));
    waves.push({
      kx,
      ky,
      amp: (0.45 + rand() * 0.75) / Math.hypot(kx, ky),
      phase: rand() * Math.PI * 2,
    });
  }

  const heightField = new Float32Array(TEX_SIZE * TEX_SIZE);
  const twoPi = Math.PI * 2;
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      let h = 0;
      for (let w = 0; w < waves.length; w++) {
        const wv = waves[w];
        const arg = twoPi * (wv.kx * u + wv.ky * v) + wv.phase;
        h += Math.sin(arg) * wv.amp + 0.25 * Math.cos(arg * 2 + 0.5) * wv.amp;
      }
      heightField[py * TEX_SIZE + px] = h;
    }
  }

  const data = img.data;
  for (let py = 0; py < TEX_SIZE; py++) {
    const yUp = (py - 1 + TEX_SIZE) % TEX_SIZE;
    const yDn = (py + 1) % TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const xLt = (px - 1 + TEX_SIZE) % TEX_SIZE;
      const xRt = (px + 1) % TEX_SIZE;

      const dX = (heightField[py * TEX_SIZE + xRt] - heightField[py * TEX_SIZE + xLt]) * strength;
      const dY = (heightField[yDn * TEX_SIZE + px] - heightField[yUp * TEX_SIZE + px]) * strength;

      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (py * TEX_SIZE + px) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, 1, 1, false);
}

function generateSoftParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.78, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function generateShoreFoamTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas();
  const rand = makeRand(808);
  ctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Dải bọt sóng trắng mềm mại ven bờ cát
  const grad = ctx.createLinearGradient(0, 0, 0, TEX_SIZE);
  grad.addColorStop(0.0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.28, 'rgba(240,252,255,0.55)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.88)');
  grad.addColorStop(0.82, 'rgba(235,250,255,0.35)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  for (let i = 0; i < 220; i++) {
    const x = rand() * TEX_SIZE;
    const y = 36 + rand() * (TEX_SIZE - 72);
    const r = 3 + rand() * 11;
    drawWrappedEllipse(ctx, x, y, r * 1.4, r * 0.8, 0, 'rgba(255,255,255,0.45)');
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(42, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function generateBlobShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas();
  const half = TEX_SIZE / 2;
  // Bóng tiếp xúc (Contact Shadow) lõi đậm ấm tự nhiên + viền tỏa mờ mịn loại bỏ cảm giác vật thể lơ lửng
  const grad = ctx.createRadialGradient(half, half, 6, half, half, half - 4);
  grad.addColorStop(0, 'rgba(10, 14, 22, 0.84)');
  grad.addColorStop(0.32, 'rgba(12, 18, 28, 0.62)');
  grad.addColorStop(0.65, 'rgba(12, 18, 28, 0.28)');
  grad.addColorStop(1, 'rgba(12, 18, 28, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

let cachedSet: ProceduralTextureSet | null = null;

export function getProceduralTextures(): ProceduralTextureSet {
  if (cachedSet) return cachedSet;

  const terrain = generateTerrainPair();
  const bark = generateBarkPair();
  const foliage = generateFoliagePair();
  const rock = generateRockPair();
  const leather = generateLeatherPair();
  const scales = generateDinoSkinPair('scales', 601);
  const stripes = generateDinoSkinPair('stripes', 602);
  const armor = generateDinoSkinPair('armor', 603);
  const feathers = generateDinoSkinPair('feathers', 604);
  const skin = generateHumanSkinPair();
  const fur = generateFurArmorPair();
  const metalBrushed = generateBrushedMetalPair();

  const sandDiffuse = generateSingleBiomeTexture(
    111,
    '#e8cf97',
    'rgba(255,248,225,0.32)',
    'rgba(180,145,88,0.22)',
    1200
  );
  const grassDiffuse = generateSingleBiomeTexture(
    112,
    '#5c9c4e',
    'rgba(180,235,120,0.26)',
    'rgba(32,78,34,0.25)',
    1100
  );
  const snowDiffuse = generateSingleBiomeTexture(
    113,
    '#eef5fc',
    'rgba(255,255,255,0.45)',
    'rgba(165,195,222,0.28)',
    900
  );

  const waterBump = generateWaterBump();
  const waterNormal1 = generateWaterNormalMap(711, 2.4, false);
  const waterNormal2 = generateWaterNormalMap(733, 1.85, true);
  const shoreFoamAlpha = generateShoreFoamTexture();
  const blobShadow = generateBlobShadowTexture();
  const softParticle = generateSoftParticleTexture();

  const allTextures = [
    terrain.diffuse,
    terrain.bump,
    terrain.roughness,
    sandDiffuse,
    grassDiffuse,
    snowDiffuse,
    bark.diffuse,
    bark.bump,
    foliage.diffuse,
    foliage.bump,
    rock.diffuse,
    rock.bump,
    leather.diffuse,
    leather.bump,
    waterBump,
    waterNormal1,
    waterNormal2,
    shoreFoamAlpha,
    blobShadow,
    softParticle,
    scales.diffuse,
    scales.bump,
    stripes.diffuse,
    stripes.bump,
    armor.diffuse,
    armor.bump,
    feathers.diffuse,
    feathers.bump,
    skin.diffuse,
    skin.bump,
    fur.diffuse,
    fur.bump,
    metalBrushed.diffuse,
    metalBrushed.bump,
  ];

  cachedSet = {
    terrainDiffuse: terrain.diffuse,
    terrainBump: terrain.bump,
    terrainRoughness: terrain.roughness,
    sandDiffuse,
    grassDiffuse,
    snowDiffuse,
    barkDiffuse: bark.diffuse,
    barkBump: bark.bump,
    foliageDiffuse: foliage.diffuse,
    foliageBump: foliage.bump,
    rockDiffuse: rock.diffuse,
    rockBump: rock.bump,
    leatherDiffuse: leather.diffuse,
    leatherBump: leather.bump,
    waterBump,
    waterNormal1,
    waterNormal2,
    shoreFoamAlpha,
    blobShadow,
    softParticle,
    dinoScalesDiffuse: scales.diffuse,
    dinoScalesBump: scales.bump,
    dinoStripesDiffuse: stripes.diffuse,
    dinoStripesBump: stripes.bump,
    dinoArmorDiffuse: armor.diffuse,
    dinoArmorBump: armor.bump,
    dinoFeathersDiffuse: feathers.diffuse,
    dinoFeathersBump: feathers.bump,
    skinDiffuse: skin.diffuse,
    skinBump: skin.bump,
    furDiffuse: fur.diffuse,
    furBump: fur.bump,
    metalBrushedDiffuse: metalBrushed.diffuse,
    metalBrushedBump: metalBrushed.bump,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
      TextureCache.disposeAll();
      MaterialCache.disposeAll();
      cachedSet = null;
    },
  };

  return cachedSet;
}

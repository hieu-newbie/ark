import * as THREE from 'three';

export interface ProceduralTextureSet {
  terrainDiffuse: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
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
  shoreFoamAlpha: THREE.CanvasTexture;
  blobShadow: THREE.CanvasTexture;
  dinoScalesDiffuse: THREE.CanvasTexture;
  dinoScalesBump: THREE.CanvasTexture;
  dinoStripesDiffuse: THREE.CanvasTexture;
  dinoStripesBump: THREE.CanvasTexture;
  dinoArmorDiffuse: THREE.CanvasTexture;
  dinoArmorBump: THREE.CanvasTexture;
  dinoFeathersDiffuse: THREE.CanvasTexture;
  dinoFeathersBump: THREE.CanvasTexture;
  dispose: () => void;
}

const TEX_SIZE = 256;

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
} {
  const [cCol, ctxCol] = createCanvas();
  const [cBump, ctxBump] = createCanvas();
  const rand = makeRand(101);

  // Nền trung tính sáng để nhân với Vertex Colors mà không làm xỉn màu 6 quần xã
  ctxCol.fillStyle = '#efefef';
  ctxCol.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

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
  }

  // Hạt cát mịn & nhánh cỏ nhỏ li ti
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
  }

  return {
    diffuse: finalizeTexture(cCol, 68, 68, true),
    bump: finalizeTexture(cBump, 68, 68, false),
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

function generateDinoSkinPair(
  pattern: 'scales' | 'stripes' | 'armor' | 'feathers',
  seed: number
): { diffuse: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const [cCol, ctxCol] = createCanvas();
  const [cBump, ctxBump] = createCanvas();
  const rand = makeRand(seed);

  // Giữ nền sáng trung tính để màu loài nhân lên giữ đúng sắc thái tự nhiên nhưng giàu chi tiết da
  ctxCol.fillStyle = '#e8e8e6';
  ctxCol.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  if (pattern === 'scales') {
    // Vảy bò sát đậm nhạt (Rex, Spino, Megalodon)
    const step = 18;
    for (let row = 0; row < TEX_SIZE / step + 1; row++) {
      for (let col = 0; col < TEX_SIZE / step + 1; col++) {
        const x = col * step + (row % 2) * (step * 0.5);
        const y = row * step;
        const shade = rand();
        drawWrappedEllipse(
          ctxCol,
          x,
          y,
          step * 0.46,
          step * 0.4,
          0,
          shade < 0.35 ? 'rgba(60,60,55,0.22)' : 'rgba(255,255,245,0.16)'
        );
        drawWrappedEllipse(ctxBump, x, y, step * 0.44, step * 0.38, 0, 'rgba(225,225,225,0.5)');
        drawWrappedEllipse(ctxBump, x, y + 3, step * 0.42, step * 0.16, 0, 'rgba(30,30,30,0.45)');
      }
    }
    // Đốm loang lớn tự nhiên
    for (let i = 0; i < 32; i++) {
      drawWrappedEllipse(
        ctxCol,
        rand() * TEX_SIZE,
        rand() * TEX_SIZE,
        12 + rand() * 22,
        8 + rand() * 14,
        rand() * Math.PI,
        'rgba(40,40,38,0.22)'
      );
    }
  } else if (pattern === 'stripes') {
    // Sọc vằn lưng + đốm (Raptor, Parasaur, Cat)
    for (let i = 0; i < 10; i++) {
      const y = (i / 10) * TEX_SIZE + rand() * 10;
      const h = 8 + rand() * 12;
      ctxCol.fillStyle = 'rgba(42,36,32,0.34)';
      ctxBump.fillStyle = 'rgba(55,55,55,0.4)';
      ctxCol.beginPath();
      ctxCol.moveTo(0, y);
      for (let x = 0; x <= TEX_SIZE; x += 32) {
        ctxCol.lineTo(x, y + Math.sin(x * 0.05 + i) * 9);
      }
      ctxCol.lineTo(TEX_SIZE, y + h);
      for (let x = TEX_SIZE; x >= 0; x -= 32) {
        ctxCol.lineTo(x, y + h + Math.sin(x * 0.05 + i) * 9);
      }
      ctxCol.closePath();
      ctxCol.fill();
    }
    for (let i = 0; i < 180; i++) {
      const x = rand() * TEX_SIZE;
      const y = rand() * TEX_SIZE;
      drawWrappedEllipse(ctxCol, x, y, 2 + rand() * 5, 2 + rand() * 4, rand() * Math.PI, 'rgba(255,255,245,0.18)');
      drawWrappedEllipse(ctxBump, x, y, 3 + rand() * 5, 3 + rand() * 4, rand() * Math.PI, 'rgba(210,210,210,0.38)');
    }
  } else if (pattern === 'armor') {
    // Vân giáp xương & vết nứt cổ (Trike, Anky, Doed)
    for (let i = 0; i < 95; i++) {
      const x = rand() * TEX_SIZE;
      const y = rand() * TEX_SIZE;
      const rx = 10 + rand() * 16;
      const ry = 8 + rand() * 14;
      const rot = rand() * Math.PI;
      drawWrappedEllipse(ctxCol, x, y, rx, ry, rot, 'rgba(85,78,68,0.24)');
      drawWrappedEllipse(ctxCol, x - 2, y - 2, rx * 0.72, ry * 0.72, rot, 'rgba(255,250,240,0.2)');
      drawWrappedEllipse(ctxBump, x, y, rx, ry, rot, 'rgba(235,235,235,0.58)');
      drawWrappedEllipse(ctxBump, x, y, rx * 0.45, ry * 0.45, rot, 'rgba(255,255,255,0.65)');
    }
  } else {
    // Vân lông vũ xếp lớp (Dodo, Theri, Pteranodon, Argentavis)
    for (let i = 0; i < 240; i++) {
      const x = rand() * TEX_SIZE;
      const y = rand() * TEX_SIZE;
      const rx = 4 + rand() * 6;
      const ry = 10 + rand() * 14;
      const bright = rand() > 0.45;
      drawWrappedEllipse(
        ctxCol,
        x,
        y,
        rx,
        ry,
        (rand() - 0.5) * 0.35,
        bright ? 'rgba(255,252,245,0.26)' : 'rgba(65,58,52,0.24)'
      );
      drawWrappedEllipse(
        ctxBump,
        x,
        y,
        rx,
        ry,
        (rand() - 0.5) * 0.35,
        bright ? 'rgba(225,225,225,0.48)' : 'rgba(45,45,45,0.42)'
      );
    }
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
  const grad = ctx.createRadialGradient(half, half, 10, half, half, half - 4);
  grad.addColorStop(0, 'rgba(8, 15, 26, 0.74)');
  grad.addColorStop(0.55, 'rgba(8, 15, 26, 0.42)');
  grad.addColorStop(1, 'rgba(8, 15, 26, 0)');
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
  const shoreFoamAlpha = generateShoreFoamTexture();
  const blobShadow = generateBlobShadowTexture();

  const allTextures = [
    terrain.diffuse,
    terrain.bump,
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
    shoreFoamAlpha,
    blobShadow,
    scales.diffuse,
    scales.bump,
    stripes.diffuse,
    stripes.bump,
    armor.diffuse,
    armor.bump,
    feathers.diffuse,
    feathers.bump,
  ];

  cachedSet = {
    terrainDiffuse: terrain.diffuse,
    terrainBump: terrain.bump,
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
    shoreFoamAlpha,
    blobShadow,
    dinoScalesDiffuse: scales.diffuse,
    dinoScalesBump: scales.bump,
    dinoStripesDiffuse: stripes.diffuse,
    dinoStripesBump: stripes.bump,
    dinoArmorDiffuse: armor.diffuse,
    dinoArmorBump: armor.bump,
    dinoFeathersDiffuse: feathers.diffuse,
    dinoFeathersBump: feathers.bump,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
      cachedSet = null;
    },
  };

  return cachedSet;
}

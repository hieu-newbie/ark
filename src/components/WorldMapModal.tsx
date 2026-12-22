import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BedDouble,
  Compass,
  Globe,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Sailboat,
  ShieldCheck,
  Thermometer,
  Users,
  X,
} from 'lucide-react';
import {
  BIOME_CONFIGS,
  getBiomeAt,
  getTerrainColorRGB,
  getTerrainHeight,
} from '../game/BiomeSystem';
import { useGameStore } from '../store/gameStore';
import { BiomeId } from '../types/game';

const MINIMAP_BUF_RES = 128;
const MINIMAP_BUF_SPAN = 520; // Vùng đệm 520x520 quanh tâm cache
const MINIMAP_VIEW_SPAN = 380; // Khung hiển thị ±190 đơn vị quanh người chơi
const MINIMAP_REBUILD_DIST = 48;

const WORLDMAP_MIN_SPAN = 320;
const WORLDMAP_MAX_SPAN = 5600;
const WORLDMAP_DEFAULT_SPAN = 1600;

/**
 * Vẽ địa hình vô hạn trực tiếp từ WorldGenerator (getTerrainHeight + getTerrainColorRGB)
 * quanh (centerX, centerZ) với độ rộng viewSpan và độ bóng nổi (hillshade) thích ứng theo mức thu phóng.
 */
function renderTerrainRegionToCanvas(
  canvas: HTMLCanvasElement,
  centerX: number,
  centerZ: number,
  viewSpan: number,
  resolution: number
): void {
  if (canvas.width !== resolution || canvas.height !== resolution) {
    canvas.width = resolution;
    canvas.height = resolution;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const img = ctx.createImageData(resolution, resolution);
  const data = img.data;
  const halfSpan = viewSpan * 0.5;
  const startX = centerX - halfSpan;
  const startZ = centerZ - halfSpan;
  const step = viewSpan / Math.max(1, resolution - 1);
  const hillStep = Math.max(2.5, step * 1.15);
  const hillSlopeScale = 0.065 * (4 / Math.max(3, hillStep));

  for (let py = 0; py < resolution; py++) {
    const wz = startZ + py * step;
    for (let px = 0; px < resolution; px++) {
      const wx = startX + px * step;
      const h = getTerrainHeight(wx, wz);

      let r: number;
      let g: number;
      let b: number;

      if (h < -0.35) {
        // Mặt biển sâu dần từ xanh ngọc lam ven bờ ra xanh thẫm đại dương
        const shallow = Math.max(0, Math.min(1, (h + 13.5) / 13.15));
        const shoreGlow = h > -1.35 ? ((h + 1.35) / 1.0) * 18 : 0;
        r = 10 + shallow * 26 + shoreGlow;
        g = 52 + shallow * 102 + shoreGlow * 1.2;
        b = 94 + shallow * 88 + shoreGlow * 0.8;
      } else {
        const [cr, cg, cb] = getTerrainColorRGB(wx, wz, h);
        const hRight = getTerrainHeight(wx + hillStep, wz);
        const hDown = getTerrainHeight(wx, wz + hillStep);
        const shade = Math.max(
          0.74,
          Math.min(1.18, 0.98 + ((h - hRight) + (h - hDown)) * hillSlopeScale)
        );
        r = Math.min(255, cr * 255 * shade);
        g = Math.min(255, cg * 255 * shade);
        b = Math.min(255, cb * 255 * shade);
      }

      const idx = (py * resolution + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
}

function chooseGridSpacing(viewSpan: number): number {
  if (viewSpan <= 650) return 100;
  if (viewSpan <= 1400) return 250;
  if (viewSpan <= 3000) return 500;
  return 1000;
}

interface MinimapProps {
  onOpenMap: () => void;
  compact?: boolean;
}

export const Minimap: React.FC<MinimapProps> = ({ onOpenMap, compact = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastDrawMsRef = useRef<number>(0);
  const pendingDrawTimerRef = useRef<number | null>(null);
  const terrainBufRef = useRef<{
    canvas: HTMLCanvasElement | null;
    centerX: number;
    centerZ: number;
    seed: number;
  }>({
    canvas: null,
    centerX: Number.NaN,
    centerZ: Number.NaN,
    seed: -1,
  });

  const playerPos = useGameStore((s) => s.playerPos);
  const tamedMarkers = useGameStore((s) => s.tamedDinoMarkers);
  const bedMarkers = useGameStore((s) => s.bedMarkers);
  const boatMarkers = useGameStore((s) => s.boatMarkers);
  const supplyDropMarkers = useGameStore((s) => s.supplyDropMarkers);
  const obeliskMarkers = useGameStore((s) => s.obeliskMarkers);
  const dungeonPortalMarkers = useGameStore((s) => s.dungeonPortalMarkers);
  const wildSovereignMarkers = useGameStore((s) => s.wildSovereignMarkers);
  const remotePlayers = useGameStore((s) => s.remotePlayerMarkers);
  const currentBiome = useGameStore((s) => s.currentBiome);
  const worldSeed = useGameStore((s) => s.worldSeed);

  useEffect(() => {
    const drawMinimap = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      lastDrawMsRef.current = performance.now();

      const cache = terrainBufRef.current;
      if (!cache.canvas) {
        cache.canvas = document.createElement('canvas');
      }

      // Chỉ vẽ lại vùng đệm địa hình vô hạn khi di chuyển > 48m hoặc đổi World Seed -> cực nhẹ CPU!
      const needRebuild =
        cache.seed !== worldSeed ||
        !Number.isFinite(cache.centerX) ||
        Math.hypot(playerPos.x - cache.centerX, playerPos.z - cache.centerZ) > MINIMAP_REBUILD_DIST;

      if (needRebuild) {
        cache.centerX = playerPos.x;
        cache.centerZ = playerPos.z;
        cache.seed = worldSeed;
        renderTerrainRegionToCanvas(
          cache.canvas,
          cache.centerX,
          cache.centerZ,
          MINIMAP_BUF_SPAN,
          MINIMAP_BUF_RES
        );
      }

      const size = canvas.width;
      const half = size / 2;

      ctx.clearRect(0, 0, size, size);
      ctx.save();

      // Cắt khung tròn radar
      ctx.beginPath();
      ctx.arc(half, half, half, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = '#0c3f68';
      ctx.fillRect(0, 0, size, size);

      // Cắt chính xác cửa sổ 380x380 quanh playerPos từ vùng đệm 520x520
      const pxPerWorld = MINIMAP_BUF_RES / MINIMAP_BUF_SPAN;
      const srcSize = MINIMAP_VIEW_SPAN * pxPerWorld;
      const offsetX = (playerPos.x - cache.centerX) * pxPerWorld;
      const offsetZ = (playerPos.z - cache.centerZ) * pxPerWorld;
      const srcX = (MINIMAP_BUF_RES - srcSize) * 0.5 + offsetX;
      const srcY = (MINIMAP_BUF_RES - srcSize) * 0.5 + offsetZ;

      ctx.drawImage(cache.canvas, srcX, srcY, srcSize, srcSize, 0, 0, size, size);

      const scale = size / MINIMAP_VIEW_SPAN;
      const pulsePhase = (Date.now() % 1000) / 1000;

      // Chấm xanh lá cho các thú đã thuần hóa (ghim viền nhấp nháy nếu đang Ping ở đảo xa!)
      for (const dino of tamedMarkers) {
        const dx = (dino.x - playerPos.x) * scale;
        const dz = (dino.z - playerPos.z) * scale;
        let px = half + dx;
        let py = half + dz;
        const distPx = Math.hypot(dx, dz);
        if (distPx > half - 5) {
          if (!dino.isPinged) continue;
          px = half + (dx / distPx) * (half - 7);
          py = half + (dz / distPx) * (half - 7);
        }

        if (dino.isPinged) {
          ctx.beginPath();
          ctx.arc(px, py, 5 + pulsePhase * 9, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(110, 231, 183, ${(1 - pulsePhase).toFixed(2)})`;
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(px, py, dino.isPinged ? 4.6 : 3.6, 0, Math.PI * 2);
        ctx.fillStyle = dino.isPinged ? '#6ee7b7' : '#34d399';
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#064e3b';
        ctx.stroke();
      }

      // Dấu mốc Điểm hồi sinh Giường / Túi ngủ trên Minimap
      for (const bed of bedMarkers) {
        const dx = (bed.x - playerPos.x) * scale;
        const dz = (bed.z - playerPos.z) * scale;
        const px = half + dx;
        const py = half + dz;
        if (Math.hypot(dx, dz) > half - 5) continue;

        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#082f49';
        ctx.lineWidth = 1.4;
        ctx.fillRect(px - 3.5, py - 3.5, 7, 7);
        ctx.strokeRect(px - 3.5, py - 3.5, 7, 7);
      }

      // Dấu mốc Thuyền (Bè Gỗ / Thuyền Máy) dạng hình thoi màu xanh ngọc
      for (const boat of boatMarkers) {
        const dx = (boat.x - playerPos.x) * scale;
        const dz = (boat.z - playerPos.z) * scale;
        const px = half + dx;
        const py = half + dz;
        if (Math.hypot(dx, dz) > half - 5) continue;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = boat.kind === 'motorboat' ? '#22d3ee' : '#f59e0b';
        ctx.strokeStyle = boat.isMounted ? '#ffffff' : '#083344';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-3.5, -3.5, 7, 7);
        ctx.strokeRect(-3.5, -3.5, 7, 7);
        ctx.restore();
      }

      // 3 Tháp Obelisk Boss (Xanh lá / Xanh dương / Đỏ — luôn ghim hướng ở viền Minimap nếu ở xa)
      for (const ob of obeliskMarkers) {
        const dx = (ob.x - playerPos.x) * scale;
        const dz = (ob.z - playerPos.z) * scale;
        const distPx = Math.hypot(dx, dz);
        let px = half + dx;
        let py = half + dz;
        if (distPx > half - 7) {
          px = half + (dx / distPx) * (half - 7.5);
          py = half + (dz / distPx) * (half - 7.5);
        }
        ctx.beginPath();
        ctx.moveTo(px, py - 5.5);
        ctx.lineTo(px + 5, py + 4);
        ctx.lineTo(px - 5, py + 4);
        ctx.closePath();
        ctx.fillStyle = ob.colorHex;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }

      // Sinh Vật Tối Thượng & Evolution Giga Siêu Hiếm (luôn ghim hướng ở viền Minimap nếu ở xa)
      for (const sov of wildSovereignMarkers) {
        const dx = (sov.x - playerPos.x) * scale;
        const dz = (sov.z - playerPos.z) * scale;
        const distPx = Math.hypot(dx, dz);
        let px = half + dx;
        let py = half + dz;
        if (distPx > half - 7) {
          px = half + (dx / distPx) * (half - 7.5);
          py = half + (dz / distPx) * (half - 7.5);
        }
        const isEvo = sov.species === 'evolution_giga';
        ctx.beginPath();
        ctx.arc(px, py, 4.5 + pulsePhase * 5, 0, Math.PI * 2);
        ctx.strokeStyle = isEvo ? '#a855f7' : '#ef4444';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = isEvo ? '#7c3aed' : '#dc2626';
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = isEvo ? '#38bdf8' : '#fbbf24';
        ctx.stroke();
      }

      // Cột sáng Tiếp tế (Supply Drops) có vòng xung sáng nhấp nháy
      for (const drop of supplyDropMarkers) {
        const dx = (drop.x - playerPos.x) * scale;
        const dz = (drop.z - playerPos.z) * scale;
        const distPx = Math.hypot(dx, dz);
        let px = half + dx;
        let py = half + dz;
        if (distPx > half - 6) {
          px = half + (dx / distPx) * (half - 6.5);
          py = half + (dz / distPx) * (half - 6.5);
        }
        ctx.beginPath();
        ctx.arc(px, py, 3.8 + pulsePhase * 5.5, 0, Math.PI * 2);
        ctx.strokeStyle = drop.colorHex;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = drop.colorHex;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();
      }

      // Đồng đội Co-op: chấm xanh dương nổi bật (ghim viền nếu đồng đội ở quần đảo xa)
      for (const mate of remotePlayers) {
        const dx = (mate.x - playerPos.x) * scale;
        const dz = (mate.z - playerPos.z) * scale;
        const distPx = Math.hypot(dx, dz);
        let px = half + dx;
        let py = half + dz;
        if (distPx > half - 6) {
          px = half + (dx / distPx) * (half - 6.5);
          py = half + (dz / distPx) * (half - 6.5);
        }

        ctx.beginPath();
        ctx.arc(px, py, 4.4, 0, Math.PI * 2);
        ctx.fillStyle = '#3b82f6';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#eff6ff';
        ctx.stroke();
      }

      // Mũi tên chỉ hướng nhìn của người chơi (yaw = 0 nhìn lên Bắc / -Z)
      ctx.save();
      ctx.translate(half, half);
      ctx.rotate(-playerPos.yaw);
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(5, 5.5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-5, 5.5);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    };

    // Giảm tần suất vẽ lại Canvas Minimap xuống tối đa 10 lần/giây (mỗi 100ms)
    const now = performance.now();
    const elapsedSinceDraw = now - lastDrawMsRef.current;
    if (pendingDrawTimerRef.current !== null) {
      window.clearTimeout(pendingDrawTimerRef.current);
      pendingDrawTimerRef.current = null;
    }
    if (elapsedSinceDraw >= 100 || lastDrawMsRef.current === 0) {
      drawMinimap();
    } else {
      pendingDrawTimerRef.current = window.setTimeout(() => {
        pendingDrawTimerRef.current = null;
        drawMinimap();
      }, 100 - elapsedSinceDraw);
    }

    return () => {
      if (pendingDrawTimerRef.current !== null) {
        window.clearTimeout(pendingDrawTimerRef.current);
        pendingDrawTimerRef.current = null;
      }
    };
  }, [
    playerPos,
    tamedMarkers,
    bedMarkers,
    boatMarkers,
    supplyDropMarkers,
    obeliskMarkers,
    dungeonPortalMarkers,
    wildSovereignMarkers,
    remotePlayers,
    worldSeed,
  ]);

  return (
    <button
      type="button"
      onClick={onOpenMap}
      title="Mở Bản đồ Thế giới Vô hạn (Phím M)"
      className="group relative flex flex-col items-center cursor-pointer active:scale-95 transition"
    >
      <div
        className={`relative rounded-full border-2 border-white/25 bg-slate-950/75 shadow-xl shadow-black/50 backdrop-blur-md overflow-hidden group-hover:border-emerald-400/70 transition ${
          compact ? 'h-20 w-20' : 'h-24 w-24 sm:h-28 sm:w-28'
        }`}
      >
        <canvas
          ref={canvasRef}
          width={120}
          height={120}
          className="h-full w-full block"
        />
        <span className="pointer-events-none absolute top-0.5 left-1/2 -translate-x-1/2 rounded bg-slate-950/80 px-1 text-[8px] sm:text-[9px] font-black text-amber-300 leading-tight">
          B
        </span>
      </div>
      <span
        className={`rounded-full border border-white/15 bg-slate-950/80 font-bold text-slate-200 backdrop-blur-md whitespace-nowrap ${
          compact ? 'mt-0.5 px-1.5 py-0 text-[9px] leading-tight' : 'mt-1 px-2 py-0.5 text-[10px]'
        }`}
      >
        {compact
          ? BIOME_CONFIGS[currentBiome].shortName
          : `${BIOME_CONFIGS[currentBiome].shortName} • [M]`}
      </span>
    </button>
  );
};

interface WorldMapModalProps {
  onClose: () => void;
}

const BIOME_ORDER: BiomeId[] = ['snow', 'desert', 'jungle', 'swamp', 'beach', 'ocean'];

export const WorldMapModal: React.FC<WorldMapModalProps> = ({ onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const terrainOffscreenRef = useRef<HTMLCanvasElement | null>(null);
  const lastTerrainKeyRef = useRef<string>('');

  const playerPos = useGameStore((s) => s.playerPos);
  const tamedMarkers = useGameStore((s) => s.tamedDinoMarkers);
  const bedMarkers = useGameStore((s) => s.bedMarkers);
  const boatMarkers = useGameStore((s) => s.boatMarkers);
  const supplyDropMarkers = useGameStore((s) => s.supplyDropMarkers);
  const obeliskMarkers = useGameStore((s) => s.obeliskMarkers);
  const dungeonPortalMarkers = useGameStore((s) => s.dungeonPortalMarkers);
  const wildSovereignMarkers = useGameStore((s) => s.wildSovereignMarkers);
  const remotePlayers = useGameStore((s) => s.remotePlayerMarkers);
  const currentBiome = useGameStore((s) => s.currentBiome);
  const temperatureC = useGameStore((s) => s.temperatureC);
  const worldSeed = useGameStore((s) => s.worldSeed);

  // Tâm & độ rộng hiển thị hiện tại trên bản đồ vô hạn (mặc định đặt tại vị trí người chơi)
  const [viewCenter, setViewCenter] = useState<{ x: number; z: number }>(() => ({
    x: playerPos.x,
    z: playerPos.z,
  }));
  const [viewSpan, setViewSpan] = useState<number>(WORLDMAP_DEFAULT_SPAN);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [cursorProbe, setCursorProbe] = useState<{
    x: number;
    z: number;
    biome: BiomeId;
  } | null>(null);

  // Lưu trạng thái kéo chuột / cảm ứng đa điểm (Pan + Pinch Zoom)
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartSpanRef = useRef<number>(WORLDMAP_DEFAULT_SPAN);
  const dragPrevRef = useRef<{ x: number; y: number } | null>(null);

  const handleRecenter = useCallback(() => {
    setViewCenter({ x: playerPos.x, z: playerPos.z });
    setViewSpan(1400);
  }, [playerPos.x, playerPos.z]);

  const handleZoomIn = useCallback(() => {
    setViewSpan((prev) => Math.max(WORLDMAP_MIN_SPAN, Math.round(prev * 0.72)));
  }, []);

  const handleZoomOut = useCallback(() => {
    setViewSpan((prev) => Math.min(WORLDMAP_MAX_SPAN, Math.round(prev * 1.38)));
  }, []);

  const handleJumpTo = useCallback((x: number, z: number) => {
    setViewCenter({ x, z });
    setViewSpan((prev) => Math.min(prev, 1200));
  }, []);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number): { x: number; z: number } | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const nx = (clientX - rect.left) / rect.width - 0.5;
      const nz = (clientY - rect.top) / rect.height - 0.5;
      return {
        x: viewCenter.x + nx * viewSpan,
        z: viewCenter.z + nz * viewSpan,
      };
    },
    [viewCenter.x, viewCenter.z, viewSpan]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      dragPrevRef.current = { x: e.clientX, y: e.clientY };
      pinchStartDistRef.current = null;
      setIsDragging(true);
    } else if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchStartDistRef.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartSpanRef.current = viewSpan;
      dragPrevRef.current = null;
      setIsDragging(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const worldPt = screenToWorld(e.clientX, e.clientY);
    if (worldPt) {
      setCursorProbe({
        x: Math.round(worldPt.x),
        z: Math.round(worldPt.z),
        biome: getBiomeAt(worldPt.x, worldPt.z),
      });
    }

    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;

    if (activePointersRef.current.size === 2 && pinchStartDistRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const curDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (curDist > 12) {
        const ratio = pinchStartDistRef.current / curDist;
        setViewSpan(
          Math.max(
            WORLDMAP_MIN_SPAN,
            Math.min(WORLDMAP_MAX_SPAN, Math.round(pinchStartSpanRef.current * ratio))
          )
        );
      }
      return;
    }

    if (activePointersRef.current.size === 1 && dragPrevRef.current) {
      const dxPx = e.clientX - dragPrevRef.current.x;
      const dyPx = e.clientY - dragPrevRef.current.y;
      dragPrevRef.current = { x: e.clientX, y: e.clientY };

      const worldPerPx = viewSpan / rect.width;
      setViewCenter((prev) => ({
        x: prev.x - dxPx * worldPerPx,
        z: prev.z - dyPx * worldPerPx,
      }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size === 1) {
      const remaining = Array.from(activePointersRef.current.values())[0];
      dragPrevRef.current = { x: remaining.x, y: remaining.y };
      pinchStartDistRef.current = null;
    } else if (activePointersRef.current.size === 0) {
      dragPrevRef.current = null;
      pinchStartDistRef.current = null;
      setIsDragging(false);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.18 : 0.85;
      setViewSpan((prev) =>
        Math.max(WORLDMAP_MIN_SPAN, Math.min(WORLDMAP_MAX_SPAN, Math.round(prev * factor)))
      );
    };
    canvas.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', onNativeWheel);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!terrainOffscreenRef.current) {
      terrainOffscreenRef.current = document.createElement('canvas');
    }

    const size = canvas.width;
    const terrainRes = isDragging ? 144 : 256;
    const terrainKey = `${worldSeed}|${Math.round(viewCenter.x * 2)}|${Math.round(viewCenter.z * 2)}|${Math.round(viewSpan)}|${terrainRes}`;

    if (lastTerrainKeyRef.current !== terrainKey) {
      lastTerrainKeyRef.current = terrainKey;
      renderTerrainRegionToCanvas(
        terrainOffscreenRef.current,
        viewCenter.x,
        viewCenter.z,
        viewSpan,
        terrainRes
      );
    }

    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(terrainOffscreenRef.current, 0, 0, size, size);

    const halfSpan = viewSpan * 0.5;
    const minWorldX = viewCenter.x - halfSpan;
    const minWorldZ = viewCenter.z - halfSpan;
    const toPxX = (wx: number) => ((wx - minWorldX) / viewSpan) * size;
    const toPxY = (wz: number) => ((wz - minWorldZ) / viewSpan) * size;

    // 1. Lưới tọa độ động thích ứng theo mức thu phóng + nhãn số tọa độ X, Z
    const gridStep = chooseGridSpacing(viewSpan);
    const firstGridX = Math.ceil(minWorldX / gridStep) * gridStep;
    const firstGridZ = Math.ceil(minWorldZ / gridStep) * gridStep;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let gx = firstGridX; gx <= minWorldX + viewSpan; gx += gridStep) {
      const px = toPxX(gx);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, size);
      ctx.stroke();
      if (px > 26 && px < size - 26) {
        ctx.fillText(`X:${gx}`, px, 6);
      }
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let gz = firstGridZ; gz <= minWorldZ + viewSpan; gz += gridStep) {
      const py = toPxY(gz);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(size, py);
      ctx.stroke();
      if (py > 24 && py < size - 24) {
        ctx.fillText(`Z:${gz}`, 6, py);
      }
    }

    // 2. Đánh dấu Đảo Khởi Đầu (0, 0) & tên 6 quần xã khi nằm trong khung nhìn
    const originX = toPxX(0);
    const originY = toPxY(0);
    if (viewSpan <= 1850) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      for (const id of BIOME_ORDER) {
        if (id === 'ocean') continue;
        const cfg = BIOME_CONFIGS[id];
        const lx = toPxX(cfg.labelCoord.x);
        const ly = toPxY(cfg.labelCoord.z);
        if (lx < -40 || lx > size + 40 || ly < -20 || ly > size + 20) continue;

        const textWidth = ctx.measureText(cfg.name).width;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
        ctx.beginPath();
        ctx.roundRect(lx - textWidth / 2 - 7, ly - 9, textWidth + 14, 18, 7);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.fillText(cfg.name, lx, ly);
      }
    } else if (originX >= -30 && originX <= size + 30 && originY >= -20 && originY <= size + 20) {
      const label = 'Đảo Khởi Đầu (0, 0)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.beginPath();
      ctx.roundRect(originX - tw / 2 - 7, originY - 9, tw + 14, 18, 7);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.fillText(label, originX, originY);
    }

    const clampEdge = (x: number, y: number, pad = 16): { x: number; y: number; clamped: boolean } => {
      const cx = Math.max(pad, Math.min(size - pad, x));
      const cy = Math.max(pad, Math.min(size - pad, y));
      return { x: cx, y: cy, clamped: cx !== x || cy !== y };
    };

    // 3. Thú đã thuần hóa (chấm xanh lá + vòng Ping; ghim cạnh màn hình nếu đang Ping ở ngoài khung)
    const mapPulse = (Date.now() % 1000) / 1000;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    for (const dino of tamedMarkers) {
      const rawX = toPxX(dino.x);
      const rawY = toPxY(dino.z);
      const inBounds = rawX >= -10 && rawX <= size + 10 && rawY >= -10 && rawY <= size + 10;
      if (!inBounds && !dino.isPinged) continue;

      const pt = inBounds ? { x: rawX, y: rawY, clamped: false } : clampEdge(rawX, rawY, 18);

      if (dino.isPinged) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 8 + mapPulse * 18, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(110, 231, 183, ${(1 - mapPulse).toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, dino.isPinged ? 7 : 5.5, 0, Math.PI * 2);
      ctx.fillStyle = dino.isPinged ? '#6ee7b7' : '#34d399';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#022c22';
      ctx.stroke();

      ctx.fillStyle = dino.isPinged ? '#6ee7b7' : '#d1fae5';
      ctx.fillText(dino.isPinged ? `📍 ${dino.name}` : dino.name, pt.x, pt.y - 14);
    }

    // 4. Điểm hồi sinh Giường / Túi ngủ
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    for (const bed of bedMarkers) {
      const bx = toPxX(bed.x);
      const by = toPxY(bed.z);
      if (bx < -16 || bx > size + 16 || by < -16 || by > size + 16) continue;

      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#082f49';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx - 6, by - 6, 12, 12, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#bae6fd';
      ctx.fillText(bed.kind === 'sleeping_bag' ? 'Túi ngủ' : 'Giường', bx, by - 13);
    }

    // 4b. Thuyền vượt đại dương (Bè Gỗ / Thuyền Máy)
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    for (const boat of boatMarkers) {
      const bx = toPxX(boat.x);
      const by = toPxY(boat.z);
      if (bx < -16 || bx > size + 16 || by < -16 || by > size + 16) continue;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = boat.kind === 'motorboat' ? '#22d3ee' : '#f59e0b';
      ctx.strokeStyle = boat.isMounted ? '#ffffff' : '#083344';
      ctx.lineWidth = 2;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.restore();

      ctx.fillStyle = boat.kind === 'motorboat' ? '#a5f3fc' : '#fde68a';
      ctx.fillText(`⛵ ${boat.name}`, bx, by - 14);
    }

    // 4c. 3 Tháp Obelisk Boss Khổng Lồ (luôn hiện rõ & ghim cạnh nếu ở đảo ngoài khung)
    ctx.font = '800 11px Inter, system-ui, sans-serif';
    for (const ob of obeliskMarkers) {
      const rawX = toPxX(ob.x);
      const rawY = toPxY(ob.z);
      const pt = clampEdge(rawX, rawY, 20);

      // Vòng hào quang Obelisk
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 11 + mapPulse * 5, 0, Math.PI * 2);
      ctx.strokeStyle = ob.colorHex;
      ctx.globalAlpha = 0.55 * (1 - mapPulse * 0.5);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Biểu tượng tháp tam giác lớn
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - 10);
      ctx.lineTo(pt.x + 8.5, pt.y + 7);
      ctx.lineTo(pt.x - 8.5, pt.y + 7);
      ctx.closePath();
      ctx.fillStyle = ob.colorHex;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.fillText(pt.clamped ? `↗ ${ob.name}` : ob.name, pt.x, pt.y - 16);
    }

    // 4c2. Cổng Hầm Ngục Cổ Đại (Ancient Dungeons - vòng tím viền vàng)
    ctx.font = '800 10px Inter, system-ui, sans-serif';
    for (const dng of dungeonPortalMarkers) {
      const rawX = toPxX(dng.x);
      const rawY = toPxY(dng.z);
      const pt = clampEdge(rawX, rawY, 20);

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = '#7e22ce';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#fbbf24';
      ctx.stroke();

      ctx.fillStyle = '#fde68a';
      ctx.fillText(pt.clamped ? `↗ 🌀 Hầm Ngục` : `🌀 ${dng.name}`, pt.x, pt.y - 13);
    }

    // 4c3. Sinh Vật Tối Thượng & Evolution Giga Siêu Hiếm Hoang Dã
    ctx.font = '900 11px Inter, system-ui, sans-serif';
    for (const sov of wildSovereignMarkers) {
      const rawX = toPxX(sov.x);
      const rawY = toPxY(sov.z);
      const pt = clampEdge(rawX, rawY, 22);
      const isEvo = sov.species === 'evolution_giga';

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 12 + mapPulse * 7, 0, Math.PI * 2);
      ctx.strokeStyle = isEvo ? '#a855f7' : '#ef4444';
      ctx.globalAlpha = 0.85 * (1 - mapPulse * 0.5);
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = isEvo ? '#6d28d9' : '#dc2626';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = isEvo ? '#38bdf8' : '#fbbf24';
      ctx.stroke();

      ctx.fillStyle = isEvo ? '#e0f2fe' : '#fef08a';
      ctx.fillText(
        isEvo
          ? `🧬 Evolution Giga (${Math.round(sov.hp / 1000)}k HP)`
          : `👑 Titan Chúa Tể (${Math.round(sov.hp / 1000)}k HP)`,
        pt.x,
        pt.y - 16
      );
    }

    // 4d. Cột sáng Tiếp tế (Supply Drops)
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    for (const drop of supplyDropMarkers) {
      const rawX = toPxX(drop.x);
      const rawY = toPxY(drop.z);
      if (rawX < -24 || rawX > size + 24 || rawY < -24 || rawY > size + 24) continue;

      ctx.beginPath();
      ctx.arc(rawX, rawY, 6 + mapPulse * 11, 0, Math.PI * 2);
      ctx.strokeStyle = drop.colorHex;
      ctx.globalAlpha = 1 - mapPulse * 0.7;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      ctx.arc(rawX, rawY, 5, 0, Math.PI * 2);
      ctx.fillStyle = drop.colorHex;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.fillText(`📦 Lv${drop.requiredLevel}`, rawX, rawY - 12);
    }

    // 5. Đồng đội Co-op (ghim ở cạnh nếu ở quần đảo ngoài khung)
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    for (const mate of remotePlayers) {
      const rawX = toPxX(mate.x);
      const rawY = toPxY(mate.z);
      const pt = clampEdge(rawX, rawY, 18);

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6.2, 0, Math.PI * 2);
      ctx.fillStyle = '#3b82f6';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#eff6ff';
      ctx.stroke();

      ctx.fillStyle = '#bfdbfe';
      ctx.fillText(pt.clamped ? `↗ ${mate.name}` : mate.name, pt.x, pt.y - 13);
    }

    // 6. Vị trí & hướng nhìn của người chơi (nếu đã kéo bản đồ ra xa thì ghim mũi tên vàng ở cạnh)
    const rawPx = toPxX(playerPos.x);
    const rawPy = toPxY(playerPos.z);
    const pPt = clampEdge(rawPx, rawPy, 18);

    ctx.save();
    ctx.translate(pPt.x, pPt.y);
    if (pPt.clamped) {
      const dirAng = Math.atan2(rawPy - pPt.y, rawPx - pPt.x) + Math.PI / 2;
      ctx.rotate(dirAng);
    } else {
      ctx.rotate(-playerPos.yaw);
    }
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();
    ctx.restore();

    // 7. Thước tỷ lệ góc dưới trái
    const scaleWorldLen = gridStep;
    const scalePxLen = (scaleWorldLen / viewSpan) * size;
    if (scalePxLen >= 34 && scalePxLen <= 170) {
      const sx = 14;
      const sy = size - 16;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.roundRect(sx - 6, sy - 18, scalePxLen + 12, 24, 6);
      ctx.fill();

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + scalePxLen, sy);
      ctx.moveTo(sx, sy - 4);
      ctx.lineTo(sx, sy + 2);
      ctx.moveTo(sx + scalePxLen, sy - 4);
      ctx.lineTo(sx + scalePxLen, sy + 2);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${scaleWorldLen}m`, sx + scalePxLen * 0.5, sy - 3);
    }
  }, [
    viewCenter.x,
    viewCenter.z,
    viewSpan,
    isDragging,
    playerPos,
    tamedMarkers,
    bedMarkers,
    boatMarkers,
    supplyDropMarkers,
    obeliskMarkers,
    dungeonPortalMarkers,
    wildSovereignMarkers,
    remotePlayers,
    worldSeed,
  ]);

  const centerBiome = getBiomeAt(viewCenter.x, viewCenter.z);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-2 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-4xl max-h-[92dvh] rounded-3xl border border-white/15 bg-slate-900/95 shadow-2xl overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/65 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Compass className="w-5 h-5 text-emerald-400 shrink-0" />
            <h2 className="text-base sm:text-lg font-extrabold text-white">
              Bản đồ Thế giới Vô hạn
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
              <MapPin className="w-3.5 h-3.5" />
              {BIOME_CONFIGS[currentBiome].name}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-xs font-bold text-slate-200 tabular-nums">
              <Thermometer className="w-3.5 h-3.5 text-amber-300" />
              {temperatureC}°C • X:{Math.round(playerPos.x)} Z:{Math.round(playerPos.z)}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-200 tabular-nums">
              <Globe className="w-3.5 h-3.5" />
              Seed: #{worldSeed}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bản đồ"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Thân bản đồ vô hạn + Chú giải 6 quần xã */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 grid grid-cols-1 md:grid-cols-5 gap-4 items-start">
          {/* Canvas Bản đồ Vô hạn hỗ trợ Kéo (Pan) + Phóng to/Thu nhỏ (Zoom) */}
          <div className="md:col-span-3 flex flex-col items-center">
            <div className="relative w-full max-w-[480px] aspect-square rounded-2xl border-2 border-white/20 overflow-hidden shadow-2xl bg-slate-950">
              <canvas
                ref={canvasRef}
                width={512}
                height={512}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onPointerLeave={() => setCursorProbe(null)}
                className={`h-full w-full block touch-none ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
              />

              {/* Nhãn hướng Bắc */}
              <span className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-slate-950/80 border border-white/15 px-2.5 py-0.5 text-[10px] font-black text-amber-300">
                BẮC (-Z)
              </span>

              {/* Cụm nút Zoom (+/-) & Về vị trí của tôi (tối thiểu 44px cho cảm ứng) */}
              <div className="absolute right-2.5 bottom-2.5 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={handleZoomIn}
                  aria-label="Phóng to bản đồ"
                  title="Phóng to"
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-slate-950/85 text-white shadow-lg backdrop-blur-md hover:bg-slate-800/90 active:scale-95 transition cursor-pointer"
                >
                  <Plus className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={handleZoomOut}
                  aria-label="Thu nhỏ bản đồ"
                  title="Thu nhỏ"
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-slate-950/85 text-white shadow-lg backdrop-blur-md hover:bg-slate-800/90 active:scale-95 transition cursor-pointer"
                >
                  <Minus className="w-5 h-5" />
                </button>
              </div>

              {/* Nút Về vị trí của tôi */}
              <button
                type="button"
                onClick={handleRecenter}
                title="Quay về vị trí hiện tại của bạn"
                className="absolute left-2.5 top-2.5 flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-400/45 bg-slate-950/85 px-3 py-2 text-xs font-extrabold text-amber-200 shadow-lg backdrop-blur-md hover:bg-amber-500/20 active:scale-95 transition cursor-pointer"
              >
                <LocateFixed className="w-4 h-4 text-amber-300" />
                <span>Về vị trí của tôi</span>
              </button>
            </div>

            {/* Thanh tọa độ đang xem / hướng dẫn kéo-zoom */}
            <div className="mt-2 w-full max-w-[480px] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-1.5 text-[11px] text-slate-300">
              <span className="tabular-nums">
                {cursorProbe ? (
                  <>
                    Đang soi: <strong className="text-white">{BIOME_CONFIGS[cursorProbe.biome].name}</strong> (X:{cursorProbe.x}, Z:{cursorProbe.z})
                  </>
                ) : (
                  <>
                    Tâm nhìn: <strong className="text-white">{BIOME_CONFIGS[centerBiome].name}</strong> (X:{Math.round(viewCenter.x)}, Z:{Math.round(viewCenter.z)})
                  </>
                )}
              </span>
              <span className="text-slate-400 tabular-nums">
                Khung: {Math.round(viewSpan)}m • Kéo để soi đảo xa
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-amber-400 border border-slate-900" />
                Bạn
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-emerald-400 border border-emerald-950" />
                Thú thuần ({tamedMarkers.length})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-sky-400 border border-sky-950" />
                Giường ({bedMarkers.length})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rotate-45 bg-cyan-400 border border-cyan-950" />
                Thuyền ({boatMarkers.length})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0 w-0 border-l-[6px] border-r-[6px] border-b-[11px] border-l-transparent border-r-transparent border-b-rose-400" />
                Obelisk ({obeliskMarkers.length})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-purple-700 border-2 border-amber-400" />
                Hầm Ngục ({dungeonPortalMarkers.length})
              </span>
              {wildSovereignMarkers.some((m) => m.species !== 'evolution_giga') && (
                <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold">
                  👑 Titan Chúa Tể ({wildSovereignMarkers.filter((m) => m.species !== 'evolution_giga').length})
                </span>
              )}
              {wildSovereignMarkers.some((m) => m.species === 'evolution_giga') && (
                <span className="inline-flex items-center gap-1.5 text-purple-300 font-bold">
                  🧬 Evolution Giga ({wildSovereignMarkers.filter((m) => m.species === 'evolution_giga').length})
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-amber-300 ring-2 ring-amber-400/50" />
                Tiếp tế ({supplyDropMarkers.length})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-blue-500 border border-white" />
                Đồng đội ({remotePlayers.length})
              </span>
            </div>
          </div>

          {/* Danh sách 6 Quần xã trên Quần đảo Vô hạn */}
          <div className="md:col-span-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                6 Quần xã trên Quần đảo Vô hạn
              </div>
              <button
                type="button"
                onClick={() => handleJumpTo(0, 0)}
                className="rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-white/10 active:scale-95 transition cursor-pointer"
              >
                Đảo Khởi Đầu
              </button>
            </div>

            {BIOME_ORDER.map((id) => {
              const cfg = BIOME_CONFIGS[id];
              const isHere = currentBiome === id;
              return (
                <div
                  key={id}
                  className={`rounded-2xl border p-2.5 transition ${
                    isHere
                      ? 'border-emerald-400/60 bg-emerald-500/15'
                      : 'border-white/10 bg-slate-950/55'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3.5 w-3.5 rounded-md border border-white/25 shrink-0"
                        style={{ backgroundColor: cfg.mapColor }}
                      />
                      <span className="text-xs sm:text-sm font-bold text-white truncate">
                        {cfg.name}
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-amber-200 tabular-nums shrink-0">
                      ~{cfg.baseTempC}°C
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-300 leading-snug">{cfg.summary}</p>
                </div>
              );
            })}

            {wildSovereignMarkers.length > 0 && (
              <div className="rounded-2xl border border-purple-400/65 bg-gradient-to-r from-red-950/60 via-purple-950/55 to-sky-950/50 p-2.5">
                <div className="text-xs font-black text-amber-300 mb-1.5">
                  👑 SINH VẬT TỐI THƯỢNG &amp; 🧬 EVOLUTION GIGA ĐANG XUẤT HIỆN!
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {wildSovereignMarkers.map((sov) => {
                    const isEvo = sov.species === 'evolution_giga';
                    return (
                      <button
                        type="button"
                        key={sov.id}
                        onClick={() => handleJumpTo(sov.x, sov.z)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold cursor-pointer ${
                          isEvo
                            ? 'border-cyan-300/70 bg-purple-900/75 text-cyan-100 hover:bg-purple-800/85'
                            : 'border-amber-400/60 bg-red-900/70 text-amber-100 hover:bg-red-800/80'
                        }`}
                      >
                        <span>
                          {isEvo ? '🧬' : '👑'} {sov.name} ({Math.round(sov.x)}, {Math.round(sov.z)}) •{' '}
                          {sov.hp.toLocaleString('vi-VN')} HP
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {dungeonPortalMarkers.length > 0 && (
              <div className="rounded-2xl border border-purple-400/45 bg-purple-950/30 p-2.5">
                <div className="text-xs font-extrabold text-amber-200 mb-1.5">
                  🌀 Cổng Hầm Ngục Cổ Đại ({dungeonPortalMarkers.length} cổng • Bấm để soi tọa độ)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {dungeonPortalMarkers.map((dng) => (
                    <button
                      type="button"
                      key={dng.id}
                      onClick={() => handleJumpTo(dng.x, dng.z)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-purple-800/45 cursor-pointer"
                    >
                      <span>
                        🌀 {dng.name} ({Math.round(dng.x)}, {Math.round(dng.z)})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {obeliskMarkers.length > 0 && (
              <div className="rounded-2xl border border-rose-400/35 bg-rose-950/25 p-2.5">
                <div className="text-xs font-extrabold text-rose-200 mb-1.5">
                  🔺 3 Tháp Obelisk Boss (Bấm để soi tọa độ)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {obeliskMarkers.map((ob) => (
                    <button
                      type="button"
                      key={ob.id}
                      onClick={() => handleJumpTo(ob.x, ob.z)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/15 cursor-pointer"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: ob.colorHex }}
                      />
                      <span>
                        {ob.name} ({Math.round(ob.x)}, {Math.round(ob.z)})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {supplyDropMarkers.length > 0 && (
              <div className="rounded-2xl border border-amber-400/35 bg-amber-950/25 p-2.5">
                <div className="text-xs font-extrabold text-amber-200 mb-1.5">
                  📦 Cột sáng Tiếp tế đang rơi ({supplyDropMarkers.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {supplyDropMarkers.map((drop) => (
                    <button
                      type="button"
                      key={drop.id}
                      onClick={() => handleJumpTo(drop.x, drop.z)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-white/15 cursor-pointer"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: drop.colorHex }}
                      />
                      <span>
                        {drop.tierName} • Lv{drop.requiredLevel} ({Math.round(drop.x)}, {Math.round(drop.z)})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {remotePlayers.length > 0 && (
              <div className="rounded-2xl border border-blue-400/40 bg-blue-950/35 p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-300 mb-1">
                  <Users className="w-4 h-4" />
                  <span>Đồng đội Co-op ({remotePlayers.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {remotePlayers.map((mate) => (
                    <button
                      type="button"
                      key={mate.peerId}
                      onClick={() => handleJumpTo(mate.x, mate.z)}
                      title="Bấm để chuyển bản đồ tới đồng đội"
                      className="rounded-lg bg-blue-500/20 border border-blue-400/30 px-2 py-0.5 text-[11px] font-semibold text-blue-100 hover:bg-blue-500/35 cursor-pointer"
                    >
                      {mate.name} ({Math.round(mate.x)}, {Math.round(mate.z)})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {bedMarkers.length > 0 && (
              <div className="rounded-2xl border border-sky-400/30 bg-sky-950/30 p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300 mb-1">
                  <BedDouble className="w-4 h-4" />
                  <span>Điểm hồi sinh đã đặt ({bedMarkers.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {bedMarkers.map((bed, idx) => (
                    <button
                      type="button"
                      key={`${bed.x}-${bed.z}-${idx}`}
                      onClick={() => handleJumpTo(bed.x, bed.z)}
                      className="rounded-lg bg-sky-500/20 border border-sky-400/30 px-2 py-0.5 text-[11px] font-semibold text-sky-100 hover:bg-sky-500/35 cursor-pointer"
                    >
                      {bed.kind === 'sleeping_bag' ? 'Túi ngủ' : 'Giường'} ({Math.round(bed.x)}, {Math.round(bed.z)})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {boatMarkers.length > 0 && (
              <div className="rounded-2xl border border-cyan-400/35 bg-cyan-950/30 p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300 mb-1">
                  <Sailboat className="w-4 h-4" />
                  <span>Thuyền đang neo đậu ({boatMarkers.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {boatMarkers.map((boat) => (
                    <button
                      type="button"
                      key={boat.id}
                      onClick={() => handleJumpTo(boat.x, boat.z)}
                      className="rounded-lg bg-cyan-500/20 border border-cyan-400/35 px-2 py-0.5 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-500/35 cursor-pointer"
                    >
                      ⛵ {boat.name} ({Math.round(boat.x)}, {Math.round(boat.z)})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-sky-400/25 bg-sky-500/10 p-2.5 text-[11px] text-sky-100 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <span>
                Vượt qua biển quanh <strong>Đảo Khởi Đầu</strong> theo mọi hướng để khám phá vô hạn
                các <strong>Đảo Núi Lửa, Đảo Tuyết, Rừng Rậm &amp; Đầm Lầy</strong> mới! Hãy chế{' '}
                <strong>Bè Gỗ (Lv 16)</strong>, <strong>Thuyền Máy (Lv 45)</strong>, hoặc dùng thú
                bay/bơi để chở đàn thú vượt đại dương.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

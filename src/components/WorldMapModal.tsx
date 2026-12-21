import React, { useEffect, useRef } from 'react';
import { BedDouble, Compass, MapPin, ShieldCheck, Thermometer, Users, X } from 'lucide-react';
import {
  BIOME_CONFIGS,
  getTerrainColorRGB,
  getTerrainHeight,
  WORLD_HALF,
  WORLD_SIZE,
} from '../game/BiomeSystem';
import { useGameStore } from '../store/gameStore';
import { BiomeId } from '../types/game';

let cachedMapCanvas: HTMLCanvasElement | null = null;
const MAP_TEX_SIZE = 256;

/**
 * Tạo bản đồ địa hình 2D 800x800 có đổ bóng nổi (hillshade) 1 lần duy nhất và tái sử dụng cho cả Minimap & WorldMap.
 */
function getWorldMapCanvas(): HTMLCanvasElement {
  if (cachedMapCanvas) return cachedMapCanvas;

  const canvas = document.createElement('canvas');
  canvas.width = MAP_TEX_SIZE;
  canvas.height = MAP_TEX_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const img = ctx.createImageData(MAP_TEX_SIZE, MAP_TEX_SIZE);
  const data = img.data;

  for (let py = 0; py < MAP_TEX_SIZE; py++) {
    const wz = (py / (MAP_TEX_SIZE - 1)) * WORLD_SIZE - WORLD_HALF;
    for (let px = 0; px < MAP_TEX_SIZE; px++) {
      const wx = (px / (MAP_TEX_SIZE - 1)) * WORLD_SIZE - WORLD_HALF;
      const h = getTerrainHeight(wx, wz);

      let r: number;
      let g: number;
      let b: number;

      if (h < -0.35) {
        // Mặt biển xanh đậm dần theo độ sâu + viền nước nông ngọc lam quanh bờ đảo
        const shallow = Math.max(0, Math.min(1, (h + 10) / 9.65));
        r = 12 + shallow * 26;
        g = 62 + shallow * 98;
        b = 104 + shallow * 82;
      } else {
        const [cr, cg, cb] = getTerrainColorRGB(wx, wz, h);
        // Đổ bóng địa hình nhẹ giúp đỉnh núi tuyết & núi lửa nổi khối rõ nét trên bản đồ
        const hRight = getTerrainHeight(wx + 4, wz);
        const hDown = getTerrainHeight(wx, wz + 4);
        const shade = Math.max(
          0.74,
          Math.min(1.18, 0.98 + ((h - hRight) + (h - hDown)) * 0.065)
        );
        r = Math.min(255, cr * 255 * shade);
        g = Math.min(255, cg * 255 * shade);
        b = Math.min(255, cb * 255 * shade);
      }

      const idx = (py * MAP_TEX_SIZE + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedMapCanvas = canvas;
  return canvas;
}

function worldToMapPx(coord: number, canvasSize: number): number {
  return ((coord + WORLD_HALF) / WORLD_SIZE) * canvasSize;
}

interface MinimapProps {
  onOpenMap: () => void;
}

export const Minimap: React.FC<MinimapProps> = ({ onOpenMap }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerPos = useGameStore((s) => s.playerPos);
  const tamedMarkers = useGameStore((s) => s.tamedDinoMarkers);
  const bedMarkers = useGameStore((s) => s.bedMarkers);
  const remotePlayers = useGameStore((s) => s.remotePlayerMarkers);
  const currentBiome = useGameStore((s) => s.currentBiome);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = size / 2;
    const mapTex = getWorldMapCanvas();

    ctx.clearRect(0, 0, size, size);
    ctx.save();

    // Cắt khung tròn radar
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.clip();

    // Nền đại dương khi đứng gần rìa map
    ctx.fillStyle = '#0d446e';
    ctx.fillRect(0, 0, size, size);

    // Hiển thị vùng ±190 đơn vị quanh người chơi
    const viewSpanWorld = 380;
    const scale = size / viewSpanWorld;
    const texPxPerWorld = MAP_TEX_SIZE / WORLD_SIZE;

    const srcSize = viewSpanWorld * texPxPerWorld;
    const srcX = (playerPos.x + WORLD_HALF) * texPxPerWorld - srcSize / 2;
    const srcY = (playerPos.z + WORLD_HALF) * texPxPerWorld - srcSize / 2;

    ctx.drawImage(mapTex, srcX, srcY, srcSize, srcSize, 0, 0, size, size);

    // Chấm xanh lá cho các thú đã thuần hóa (có vòng nhấp nháy nổi bật khi đang Ping định vị!)
    const pulsePhase = (Date.now() % 1000) / 1000;
    for (const dino of tamedMarkers) {
      const dx = (dino.x - playerPos.x) * scale;
      const dz = (dino.z - playerPos.z) * scale;
      let px = half + dx;
      let py = half + dz;
      const distPx = Math.hypot(dx, dz);
      if (distPx > half - 5) {
        if (!dino.isPinged) continue;
        // Nếu thú đang được Ping ở ngoài bán kính Minimap -> ghim chấm nhấp nháy ở viền Minimap chỉ đúng hướng!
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

    // Đồng đội Co-op: chấm xanh dương nổi bật trên Minimap
    for (const mate of remotePlayers) {
      const dx = (mate.x - playerPos.x) * scale;
      const dz = (mate.z - playerPos.z) * scale;
      const px = half + dx;
      const py = half + dz;
      if (Math.hypot(dx, dz) > half - 5) continue;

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
  }, [playerPos, tamedMarkers, bedMarkers, remotePlayers]);

  return (
    <button
      type="button"
      onClick={onOpenMap}
      title="Mở Bản đồ Toàn đảo 800x800 (Phím M)"
      className="group relative flex flex-col items-center cursor-pointer active:scale-95 transition"
    >
      <div className="relative h-24 w-24 sm:h-28 sm:w-28 rounded-full border-2 border-white/25 bg-slate-950/75 shadow-xl shadow-black/50 backdrop-blur-md overflow-hidden group-hover:border-emerald-400/70 transition">
        <canvas
          ref={canvasRef}
          width={120}
          height={120}
          className="h-full w-full block"
        />
        <span className="pointer-events-none absolute top-0.5 left-1/2 -translate-x-1/2 rounded bg-slate-950/80 px-1 text-[9px] font-black text-amber-300 leading-tight">
          B
        </span>
      </div>
      <span className="mt-1 rounded-full border border-white/15 bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold text-slate-200 backdrop-blur-md whitespace-nowrap">
        {BIOME_CONFIGS[currentBiome].shortName} • [M]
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
  const playerPos = useGameStore((s) => s.playerPos);
  const tamedMarkers = useGameStore((s) => s.tamedDinoMarkers);
  const bedMarkers = useGameStore((s) => s.bedMarkers);
  const remotePlayers = useGameStore((s) => s.remotePlayerMarkers);
  const currentBiome = useGameStore((s) => s.currentBiome);
  const temperatureC = useGameStore((s) => s.temperatureC);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const mapTex = getWorldMapCanvas();
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(mapTex, 0, 0, size, size);

    // Lưới tọa độ nhẹ
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const p = (size / 4) * i;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Tên 6 quần xã trên bản đồ
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 13px Inter, system-ui, sans-serif';
    for (const id of BIOME_ORDER) {
      const cfg = BIOME_CONFIGS[id];
      const lx = worldToMapPx(cfg.labelCoord.x, size);
      const ly = worldToMapPx(cfg.labelCoord.z, size);

      const textWidth = ctx.measureText(cfg.name).width;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.roundRect(lx - textWidth / 2 - 7, ly - 10, textWidth + 14, 20, 8);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.fillText(cfg.name, lx, ly);
    }

    // Chấm xanh lá + tên cho từng thú đã thuần hóa (có vòng sóng nhấp nháy khi đang Ping!)
    const mapPulse = (Date.now() % 1000) / 1000;
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    for (const dino of tamedMarkers) {
      const dx = worldToMapPx(dino.x, size);
      const dy = worldToMapPx(dino.z, size);

      if (dino.isPinged) {
        ctx.beginPath();
        ctx.arc(dx, dy, 8 + mapPulse * 18, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(110, 231, 183, ${(1 - mapPulse).toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(dx, dy, 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(dx, dy, dino.isPinged ? 7 : 5.5, 0, Math.PI * 2);
      ctx.fillStyle = dino.isPinged ? '#6ee7b7' : '#34d399';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#022c22';
      ctx.stroke();

      ctx.fillStyle = dino.isPinged ? '#6ee7b7' : '#d1fae5';
      ctx.fillText(dino.isPinged ? `📍 ${dino.name}` : dino.name, dx, dy - 14);
    }

    // Dấu mốc Điểm hồi sinh Giường / Túi ngủ màu xanh dương
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    for (const bed of bedMarkers) {
      const bx = worldToMapPx(bed.x, size);
      const by = worldToMapPx(bed.z, size);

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

    // Đồng đội Co-op: chấm xanh dương + tên trên Bản đồ Toàn đảo 800x800
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    for (const mate of remotePlayers) {
      const mx = worldToMapPx(mate.x, size);
      const my = worldToMapPx(mate.z, size);

      ctx.beginPath();
      ctx.arc(mx, my, 6.2, 0, Math.PI * 2);
      ctx.fillStyle = '#3b82f6';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#eff6ff';
      ctx.stroke();

      ctx.fillStyle = '#bfdbfe';
      ctx.fillText(mate.name, mx, my - 13);
    }

    // Vị trí & hướng nhìn của người chơi
    const px = worldToMapPx(playerPos.x, size);
    const py = worldToMapPx(playerPos.z, size);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-playerPos.yaw);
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
  }, [playerPos, tamedMarkers, bedMarkers, remotePlayers]);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-2 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-4xl max-h-[92vh] rounded-3xl border border-white/15 bg-slate-900/95 shadow-2xl overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/65 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Compass className="w-5 h-5 text-emerald-400 shrink-0" />
            <h2 className="text-base sm:text-lg font-extrabold text-white">
              Bản đồ Toàn đảo (800×800)
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
              <MapPin className="w-3.5 h-3.5" />
              {BIOME_CONFIGS[currentBiome].name}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-xs font-bold text-slate-200 tabular-nums">
              <Thermometer className="w-3.5 h-3.5 text-amber-300" />
              {temperatureC}°C • X:{Math.round(playerPos.x)} Z:{Math.round(playerPos.z)}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bản đồ"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Thân bản đồ + Chú giải 6 quần xã */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 grid grid-cols-1 md:grid-cols-5 gap-4 items-start">
          {/* Canvas 800x800 */}
          <div className="md:col-span-3 flex flex-col items-center">
            <div className="relative w-full max-w-[460px] aspect-square rounded-2xl border-2 border-white/20 overflow-hidden shadow-2xl bg-slate-950">
              <canvas
                ref={canvasRef}
                width={512}
                height={512}
                className="h-full w-full block"
              />
              <span className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-slate-950/80 border border-white/15 px-2.5 py-0.5 text-[10px] font-black text-amber-300">
                BẮC (Vùng Tuyết)
              </span>
              <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-slate-950/80 border border-white/15 px-2.5 py-0.5 text-[10px] font-bold text-slate-200">
                NAM (Bãi biển Xuất phát)
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-amber-400 border border-slate-900" />
                Vị trí &amp; hướng nhìn của bạn
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-emerald-400 border border-emerald-950" />
                Thú đã thuần hóa ({tamedMarkers.length})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-sky-400 border border-sky-950" />
                Điểm hồi sinh Giường ({bedMarkers.length})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-blue-500 border border-white" />
                Đồng đội Co-op ({remotePlayers.length})
              </span>
            </div>
          </div>

          {/* Danh sách 6 Quần xã */}
          <div className="md:col-span-2 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              6 Quần xã trên hòn đảo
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

            {remotePlayers.length > 0 && (
              <div className="rounded-2xl border border-blue-400/40 bg-blue-950/35 p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-300 mb-1">
                  <Users className="w-4 h-4" />
                  <span>Đồng đội Co-op ({remotePlayers.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {remotePlayers.map((mate) => (
                    <span
                      key={mate.peerId}
                      className="rounded-lg bg-slate-950/70 border border-blue-400/40 px-2 py-0.5 text-[11px] font-semibold text-blue-100 tabular-nums"
                    >
                      {mate.name} ({Math.round(mate.x)}, {Math.round(mate.z)})
                    </span>
                  ))}
                </div>
              </div>
            )}

            {bedMarkers.length > 0 && (
              <div className="rounded-2xl border border-sky-400/35 bg-sky-950/35 p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300 mb-1">
                  <BedDouble className="w-4 h-4" />
                  <span>Điểm hồi sinh Căn cứ ({bedMarkers.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {bedMarkers.map((b) => (
                    <span
                      key={b.id}
                      className="rounded-lg bg-slate-950/70 border border-sky-400/35 px-2 py-0.5 text-[11px] font-semibold text-sky-100 tabular-nums"
                    >
                      {b.name} ({Math.round(b.x)}, {Math.round(b.z)})
                    </span>
                  ))}
                </div>
              </div>
            )}

            {tamedMarkers.length > 0 && (
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/30 p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 mb-1">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Thú đã thuần hóa ({tamedMarkers.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {tamedMarkers.map((m) => (
                    <span
                      key={m.id}
                      className="rounded-lg bg-slate-950/70 border border-emerald-400/30 px-2 py-0.5 text-[11px] font-semibold text-emerald-100 tabular-nums"
                    >
                      {m.name} ({Math.round(m.x)}, {Math.round(m.z)})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  Heart,
  MapPin,
  Settings,
  ShieldCheck,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import { BIOME_CONFIGS } from '../game/BiomeSystem';
import { MAX_TAMED_DINOS, useGameStore } from '../store/gameStore';
import { TamedBehavior } from '../types/game';

interface TamedDinosModalProps {
  onClose: () => void;
  onSetAllBehavior: (mode: TamedBehavior) => void;
  onSetBehavior: (dinoId: string, mode: TamedBehavior) => void;
  onToggleAutoForaging: (dinoId: string, enabled: boolean) => void;
  onPingDino: (dinoId: string) => void;
  onRecallDino: (dinoId: string) => void;
  onOpenDinoModal: (dinoId: string) => void;
  onUnclaimDino: (dinoId: string) => void;
}

export const TamedDinosModal: React.FC<TamedDinosModalProps> = ({
  onClose,
  onSetAllBehavior,
  onSetBehavior,
  onToggleAutoForaging,
  onPingDino,
  onRecallDino,
  onOpenDinoModal,
  onUnclaimDino,
}) => {
  const dinos = useGameStore((s) => s.tamedDinoSummaries);
  const [confirmUnclaimId, setConfirmUnclaimId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmUnclaimId) return;
    const timer = window.setTimeout(() => setConfirmUnclaimId(null), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmUnclaimId]);

  const isAtLimit = dinos.length >= MAX_TAMED_DINOS;
  const isNearLimit = dinos.length >= MAX_TAMED_DINOS - 5 && !isAtLimit;

  const handleUnclaimClick = (dinoId: string) => {
    if (confirmUnclaimId === dinoId) {
      setConfirmUnclaimId(null);
      onUnclaimDino(dinoId);
    } else {
      setConfirmUnclaimId(dinoId);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-2.5 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-3xl max-h-[90vh] rounded-3xl border border-white/15 bg-slate-900/95 shadow-2xl shadow-black/75 overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/65 px-4 py-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl leading-none" aria-hidden="true">
              🦖
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-extrabold text-emerald-300 truncate">
                  Đàn thú của bạn ({dinos.length} / {MAX_TAMED_DINOS})
                </h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${
                    isAtLimit
                      ? 'border-rose-400/75 bg-rose-500/25 text-rose-100'
                      : isNearLimit
                      ? 'border-orange-400/70 bg-orange-500/25 text-orange-100'
                      : 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                  }`}
                >
                  {dinos.length}/{MAX_TAMED_DINOS}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                Theo dõi vị trí, ra lệnh toàn đàn, định vị, gọi về &amp; hủy liên kết từ xa
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng Quản Lý Đàn Thú"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Banner cảnh báo đỏ nhạt khi đã đầy giới hạn 50/50 */}
        {isAtLimit && (
          <div className="flex items-center gap-2 border-b border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-100 shrink-0">
            <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
            <span>
              Đã đầy giới hạn {MAX_TAMED_DINOS}/{MAX_TAMED_DINOS}. Hãy hủy liên kết bớt thú bên dưới
              để thu phục thêm.
            </span>
          </div>
        )}

        {/* Thanh Lệnh Toàn Đàn */}
        {dinos.length > 0 && (
          <div className="border-b border-white/10 bg-slate-950/45 px-4 py-2.5 shrink-0">
            <div className="text-[11px] font-bold text-slate-400 mb-1.5 uppercase tracking-wider">
              Lệnh toàn đàn
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onSetAllBehavior('tamed_attack')}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-2xl border border-rose-400/50 bg-rose-500/20 hover:bg-rose-500/35 px-2.5 py-2 text-xs font-extrabold text-rose-100 active:scale-95 transition cursor-pointer"
              >
                <span>⚔️ Tất cả Tấn công</span>
              </button>
              <button
                type="button"
                onClick={() => onSetAllBehavior('tamed_stay')}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-2xl border border-amber-400/50 bg-amber-500/20 hover:bg-amber-500/35 px-2.5 py-2 text-xs font-extrabold text-amber-100 active:scale-95 transition cursor-pointer"
              >
                <span>🛑 Tất cả Đứng yên</span>
              </button>
              <button
                type="button"
                onClick={() => onSetAllBehavior('tamed_follow')}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-2xl border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-500/35 px-2.5 py-2 text-xs font-extrabold text-emerald-100 active:scale-95 transition cursor-pointer"
              >
                <span>👣 Tất cả Đi theo</span>
              </button>
            </div>
          </div>
        )}

        {/* Danh sách từng con thú (cuộn mượt) */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
          {dinos.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/15 bg-slate-950/50 px-6 py-12 text-center">
              <div className="text-4xl mb-3" aria-hidden="true">
                🦖
              </div>
              <p className="max-w-md text-sm sm:text-base font-semibold text-slate-200 leading-relaxed">
                Bạn chưa thuần hóa loài khủng long nào. Hãy đánh ngất bằng Tay không / Tên độc / Đạn
                độc rồi cho ăn nhé!
              </p>
              <p className="mt-2 text-xs text-slate-400">
                Mẹo: Các loài hiền lành ven biển như Moschops, Phiomia, Ovis hoặc Mèo có thể lại gần
                bấm [E] đút ăn thuần hóa trực tiếp!
              </p>
            </div>
          ) : (
            dinos.map((dino) => {
              const hpPct = Math.max(0, Math.min(100, (dino.hp / Math.max(1, dino.maxHp)) * 100));
              const biomeShort = BIOME_CONFIGS[dino.biome]?.shortName ?? dino.biome;
              const isBusy = dino.isRidden || dino.isShoulder;

              return (
                <div
                  key={dino.id}
                  className={`rounded-2xl border p-3.5 transition ${
                    dino.pingRemaining > 0
                      ? 'border-emerald-400/75 bg-emerald-950/25 shadow-[0_0_16px_rgba(52,211,153,0.18)]'
                      : dino.isRidden
                      ? 'border-teal-400/55 bg-teal-950/20'
                      : 'border-white/12 bg-slate-950/55 hover:border-white/20'
                  }`}
                >
                  {/* Hàng trên: Tên + Cấp + Nhãn trạng thái + Biome & Khoảng cách */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span className="text-sm sm:text-base font-extrabold text-white truncate">
                          {dino.displayName}
                        </span>
                        <span className="rounded-lg bg-white/10 px-1.5 py-0.5 text-[11px] font-bold text-emerald-200 tabular-nums">
                          Cấp {dino.level}
                        </span>
                        {dino.variant === 'tek' && (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-sky-400/50 bg-sky-500/20 px-2 py-0.5 text-[10px] font-extrabold text-sky-200">
                            <Cpu className="w-3 h-3" />
                            Tek
                          </span>
                        )}
                        {dino.isRidden && (
                          <span className="rounded-full border border-emerald-400/60 bg-emerald-500/25 px-2 py-0.5 text-[10px] font-extrabold text-emerald-100">
                            Đang cưỡi
                          </span>
                        )}
                        {dino.isShoulder && (
                          <span className="rounded-full border border-amber-400/60 bg-amber-500/25 px-2 py-0.5 text-[10px] font-extrabold text-amber-100">
                            Đeo vai
                          </span>
                        )}
                        {dino.isAutoForaging && !isBusy && (
                          <span className="rounded-full border border-lime-400/55 bg-lime-500/20 px-2 py-0.5 text-[10px] font-extrabold text-lime-200">
                            🌾 Đang tìm hoa quả
                          </span>
                        )}
                        {dino.isAutoForaging && dino.isForageBagFull && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/75 bg-amber-500/25 px-2 py-0.5 text-[10px] font-extrabold text-amber-100 animate-pulse">
                            <AlertTriangle className="w-3 h-3" />
                            Túi đầy
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-slate-200 shrink-0 tabular-nums">
                      <MapPin className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>
                        {biomeShort} •{' '}
                        {dino.isRidden || dino.isShoulder ? 'Bên cạnh' : `${dino.distance}m`}
                      </span>
                    </div>
                  </div>

                  {/* Thanh Máu (HP) */}
                  <div className="mt-2.5">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="flex items-center gap-1.5 font-semibold text-rose-300">
                        <Heart className="w-3.5 h-3.5" />
                        <span>Máu (HP)</span>
                        {dino.isRegeneratingHp && (
                          <span className="rounded-full border border-emerald-400/60 bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-200 animate-pulse">
                            {dino.regenBoosted ? '+3%/s 🍖' : '+1.5%/s'}
                          </span>
                        )}
                      </span>
                      <span className="font-bold tabular-nums text-slate-100">
                        {dino.hp} / {dino.maxHp}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/12">
                      <div
                        className={`h-full rounded-full transition-all duration-150 ${
                          hpPct < 30 ? 'bg-rose-500' : 'bg-gradient-to-r from-emerald-500 to-lime-400'
                        }`}
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Hàng nút thao tác nhanh trên từng thẻ */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    {/* 1. Đổi chế độ AI nhanh: ⚔️ / 🛑 / 👣 (+ 🌾 nếu là gia súc) */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        title="⚔️ Tấn công (Hộ vệ & hỗ trợ mục tiêu)"
                        onClick={() => onSetBehavior(dino.id, 'tamed_attack')}
                        className={`flex min-w-[44px] min-h-[42px] items-center justify-center rounded-xl border px-2.5 text-sm font-bold transition ${
                          isBusy
                            ? 'border-white/10 bg-white/5 text-slate-600 cursor-not-allowed'
                            : dino.tamedBehavior === 'tamed_attack'
                            ? 'border-rose-400 bg-rose-500/35 text-rose-100 shadow-[0_0_10px_rgba(244,63,94,0.3)] cursor-pointer'
                            : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/15 cursor-pointer active:scale-95'
                        }`}
                      >
                        ⚔️
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        title="🛑 Đứng yên tại chỗ"
                        onClick={() => onSetBehavior(dino.id, 'tamed_stay')}
                        className={`flex min-w-[44px] min-h-[42px] items-center justify-center rounded-xl border px-2.5 text-sm font-bold transition ${
                          isBusy
                            ? 'border-white/10 bg-white/5 text-slate-600 cursor-not-allowed'
                            : dino.tamedBehavior === 'tamed_stay'
                            ? 'border-amber-400 bg-amber-500/30 text-amber-100 shadow-[0_0_10px_rgba(251,191,36,0.25)] cursor-pointer'
                            : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/15 cursor-pointer active:scale-95'
                        }`}
                      >
                        🛑
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        title="👣 Đi theo, đánh phụ khi bạn tấn công hoặc bị đánh"
                        onClick={() => onSetBehavior(dino.id, 'tamed_follow')}
                        className={`flex min-w-[44px] min-h-[42px] items-center justify-center rounded-xl border px-2.5 text-sm font-bold transition ${
                          isBusy
                            ? 'border-white/10 bg-white/5 text-slate-600 cursor-not-allowed'
                            : dino.tamedBehavior === 'tamed_follow'
                            ? 'border-emerald-400 bg-emerald-500/30 text-emerald-100 shadow-[0_0_10px_rgba(52,211,153,0.25)] cursor-pointer'
                            : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/15 cursor-pointer active:scale-95'
                        }`}
                      >
                        👣
                      </button>

                      {dino.canAutoForage && (
                        <button
                          type="button"
                          disabled={isBusy}
                          title={
                            dino.isAutoForaging
                              ? 'Tắt chế độ Tự tìm hoa quả'
                              : 'Bật chế độ Tự tìm hoa quả quanh vị trí thú'
                          }
                          onClick={() => onToggleAutoForaging(dino.id, !dino.isAutoForaging)}
                          className={`flex min-w-[44px] min-h-[42px] items-center justify-center rounded-xl border px-2.5 text-sm font-bold transition ${
                            isBusy
                              ? 'border-white/10 bg-white/5 text-slate-600 cursor-not-allowed'
                              : dino.isAutoForaging
                              ? 'border-lime-400 bg-lime-500/30 text-lime-100 shadow-[0_0_10px_rgba(163,230,53,0.3)] cursor-pointer'
                              : 'border-lime-400/30 bg-lime-500/10 text-lime-200 hover:bg-lime-500/20 cursor-pointer active:scale-95'
                          }`}
                        >
                          🌾
                        </button>
                      )}
                    </div>

                    {/* 2. Định vị (Ping 15s) • 3. Gọi về (Recall 15s) • 4. Quản lý / Túi đồ */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={dino.isShoulder}
                        onClick={() => onPingDino(dino.id)}
                        className={`flex min-h-[42px] items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                          dino.isShoulder
                            ? 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                            : dino.pingRemaining > 0
                            ? 'border-emerald-300 bg-emerald-500/35 text-emerald-100 animate-pulse cursor-pointer'
                            : 'border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-200 cursor-pointer active:scale-95'
                        }`}
                      >
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {dino.pingRemaining > 0
                            ? `Đang định vị (${dino.pingRemaining}s)`
                            : 'Định vị'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={dino.isRidden || dino.recallCooldown > 0}
                        onClick={() => onRecallDino(dino.id)}
                        className={`flex min-h-[42px] items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                          dino.isRidden || dino.recallCooldown > 0
                            ? 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                            : 'border-amber-400/55 bg-amber-500/20 hover:bg-amber-500/35 text-amber-100 cursor-pointer active:scale-95'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {dino.recallCooldown > 0
                            ? `Gọi về (${dino.recallCooldown}s)`
                            : 'Gọi về'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={!dino.inInteractRange}
                        onClick={() => onOpenDinoModal(dino.id)}
                        className={`flex min-h-[42px] items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                          dino.inInteractRange
                            ? 'border-sky-400/65 bg-sky-500/25 hover:bg-sky-500/40 text-sky-100 cursor-pointer active:scale-95'
                            : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <Settings className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Quản lý / Túi đồ
                          {dino.inventoryCount > 0 ? ` (${dino.inventoryCount})` : ''}
                        </span>
                      </button>

                      <button
                        type="button"
                        title="Hủy liên kết từ xa — tự động thu hồi Yên cưỡi & vật phẩm trong túi thú về túi bạn"
                        onClick={() => handleUnclaimClick(dino.id)}
                        className={`flex min-h-[42px] items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer active:scale-95 ${
                          confirmUnclaimId === dino.id
                            ? 'border-rose-400 bg-rose-500/35 text-rose-50 shadow-[0_0_12px_rgba(244,63,94,0.35)] animate-pulse'
                            : 'border-orange-400/45 bg-orange-500/15 hover:bg-rose-500/25 hover:border-rose-400/60 text-orange-200'
                        }`}
                      >
                        {confirmUnclaimId === dino.id ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-200 shrink-0" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {confirmUnclaimId === dino.id
                            ? 'Bấm lần nữa để xác nhận'
                            : 'Hủy liên kết'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {!dino.inInteractRange && !dino.isRidden && !dino.isShoulder && (
                    <div className="mt-2 text-[11px] text-slate-400">
                      Lại gần hoặc bấm <span className="font-bold text-amber-300">⚡ Gọi về</span> để
                      mở túi đồ / cưỡi thú này.
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

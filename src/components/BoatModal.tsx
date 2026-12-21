import React from 'react';
import {
  Anchor,
  ArrowDownToLine,
  ArrowLeftRight,
  Box,
  Compass,
  Heart,
  Lightbulb,
  RotateCcw,
  Sailboat,
  Ship,
  Users,
  X,
} from 'lucide-react';
import { ITEMS } from '../data/items';
import { useGameStore } from '../store/gameStore';
import { BoatSnapshot } from '../types/game';
import { ItemIcon } from './ItemIcon';

interface BoatModalProps {
  boat: BoatSnapshot;
  onClose: () => void;
  onDriveBoat: (boatId: string) => void;
  onRecoverBoat: (boatId: string) => void;
  onToggleHeadlight: (boatId: string) => void;
  onTransferToBoat: (boatId: string, playerItemUid: string, amount?: number) => void;
  onTransferFromBoat: (boatId: string, boatItemUid: string, amount?: number) => void;
  onTakeAllFromBoat: (boatId: string) => void;
}

export const BoatModal: React.FC<BoatModalProps> = ({
  boat,
  onClose,
  onDriveBoat,
  onRecoverBoat,
  onToggleHeadlight,
  onTransferToBoat,
  onTransferFromBoat,
  onTakeAllFromBoat,
}) => {
  const playerItems = useGameStore((s) => s.items);
  const hpPct = Math.max(0, Math.min(100, (boat.hp / boat.maxHp) * 100));
  const isMotorboat = boat.kind === 'motorboat';
  const canRecover = boat.inventory.length === 0;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-2.5 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-3xl max-h-[92vh] rounded-3xl border border-cyan-400/30 bg-slate-900/95 shadow-2xl shadow-black/80 overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/75 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
                isMotorboat
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-300'
                  : 'border-amber-400/60 bg-amber-500/20 text-amber-300'
              }`}
            >
              {isMotorboat ? <Ship className="w-6 h-6" /> : <Sailboat className="w-6 h-6" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                  {boat.name}
                </h2>
                <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200 tabular-nums">
                  Tốc độ {boat.maxSpeed}/s
                </span>
                <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200 tabular-nums">
                  Boong chở: {boat.passengerCount}/{boat.maxDinos} thú
                </span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-300">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Heart className="w-3.5 h-3.5 text-rose-400" />
                  {boat.hp.toLocaleString('vi-VN')} / {boat.maxHp.toLocaleString('vi-VN')} HP
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums text-amber-200">
                  <Box className="w-3.5 h-3.5 text-amber-300" />
                  Khoang đồ: {boat.inventory.length}/{boat.maxSlots} ô
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng thuyền"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nội dung cuộn mượt */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4">
          {/* Thanh máu thuyền */}
          <div className="space-y-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-150"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                Khi thuyền bắt đầu di chuyển, tối đa <strong>{boat.maxDinos} thú thuần</strong> ở chế
                độ <strong>Đi theo / Tấn công</strong> trong bán kính 10m sẽ tự động lên boong vượt
                biển cùng bạn!
              </span>
            </p>
          </div>

          {/* 3 Nút hành động chính: ⛵ Lái thuyền | 💡 Đèn pha (Thuyền máy) | 🔄 Thu hồi thuyền */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => onDriveBoat(boat.id)}
              className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-cyan-950/60 active:scale-95 transition cursor-pointer"
            >
              <Compass className="w-5 h-5" />
              <span>⛵ Lái thuyền</span>
            </button>

            {boat.hasHeadlight ? (
              <button
                type="button"
                onClick={() => onToggleHeadlight(boat.id)}
                className={`flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-xs sm:text-sm font-extrabold active:scale-95 transition cursor-pointer ${
                  boat.headlightOn
                    ? 'border-amber-300 bg-amber-500/25 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.28)]'
                    : 'border-white/15 bg-white/5 hover:bg-white/10 text-slate-200'
                }`}
              >
                <Lightbulb className="w-4 h-4 text-amber-300" />
                <span>{boat.headlightOn ? '💡 Đèn pha: ĐANG BẬT' : '💡 Bật đèn pha đêm'}</span>
              </button>
            ) : (
              <div className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-white/10 bg-slate-950/55 px-3 py-2 text-xs text-slate-300">
                <Anchor className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Khoang chứa 12 ô • Boong 3 thú</span>
              </div>
            )}

            <button
              type="button"
              disabled={!canRecover}
              onClick={() => onRecoverBoat(boat.id)}
              title={
                canRecover
                  ? 'Thu hồi thuyền về lại túi đồ'
                  : 'Chỉ có thể thu hồi khi khoang chứa đang trống'
              }
              className={`flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-xs sm:text-sm font-extrabold transition ${
                canRecover
                  ? 'border-amber-400/70 bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 cursor-pointer active:scale-95'
                  : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                {canRecover ? '🔄 Thu hồi thuyền' : `🔄 Làm trống khoang (${boat.inventory.length} ô)`}
              </span>
            </button>
          </div>

          {/* Khoang chứa đồ tích hợp (12 ô Bè Gỗ / 24 ô Thuyền Máy) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Khoang chứa thuyền */}
            <div className="rounded-2xl border border-cyan-400/25 bg-slate-950/65 p-3 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-200">
                    <Box className="w-4 h-4 text-cyan-300" />
                    <span>
                      📦 Khoang chứa {boat.name} ({boat.inventory.length}/{boat.maxSlots} ô)
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400">Chạm để lấy về túi</span>
                </div>

                {boat.inventory.length === 0 ? (
                  <div className="min-h-[150px] flex items-center justify-center rounded-xl border border-dashed border-white/10 text-xs text-slate-500 text-center p-4">
                    Khoang chứa đang trống. Chọn vật phẩm bên Túi đồ để cất lên thuyền vượt biển.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5 max-h-[250px] overflow-y-auto pr-1">
                    {boat.inventory.map((it) => {
                      const def = ITEMS[it.itemId];
                      return (
                        <button
                          key={it.uid}
                          type="button"
                          onClick={() => onTransferFromBoat(boat.id, it.uid)}
                          className="flex min-h-[48px] items-center gap-2 rounded-xl border border-cyan-400/25 bg-white/5 hover:bg-cyan-500/20 px-2.5 py-1.5 text-left transition active:scale-95 cursor-pointer"
                        >
                          <ItemIcon itemId={it.itemId} className="w-5 h-5 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-white truncate">
                              {it.cryoData ? `Cryo: ${it.cryoData.displayName}` : def.name}
                            </div>
                            <div className="text-[10px] text-slate-300 tabular-nums">
                              x{it.quantity}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {boat.inventory.length > 0 && (
                <button
                  type="button"
                  onClick={() => onTakeAllFromBoat(boat.id)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-400 hover:from-emerald-400 hover:to-cyan-300 px-3 py-2 text-xs font-extrabold text-slate-950 shadow-md active:scale-95 transition cursor-pointer"
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  <span>Lấy toàn bộ về túi</span>
                </button>
              )}
            </div>

            {/* Túi đồ nhân vật */}
            <div className="rounded-2xl border border-white/10 bg-slate-950/65 p-3 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-200">
                  <ArrowLeftRight className="w-4 h-4 text-emerald-300" />
                  <span>Túi đồ của bạn ({playerItems.length})</span>
                </div>
                <span className="text-[10px] text-slate-400">Chạm để cất lên thuyền</span>
              </div>

              {playerItems.length === 0 ? (
                <div className="flex-1 min-h-[150px] flex items-center justify-center rounded-xl border border-dashed border-white/10 text-xs text-slate-500 text-center p-4">
                  Túi đồ của bạn đang trống.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-1.5 max-h-[250px] overflow-y-auto pr-1">
                  {playerItems.map((it) => {
                    const def = ITEMS[it.itemId];
                    return (
                      <div
                        key={it.uid}
                        className="flex min-h-[46px] items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <ItemIcon itemId={it.itemId} className="w-5 h-5 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {it.cryoData ? `Cryo: ${it.cryoData.displayName}` : def.name}
                            </div>
                            <div className="text-[10px] text-slate-400 tabular-nums">
                              SL: {it.quantity}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {def.stackable && it.quantity > 1 && (
                            <button
                              type="button"
                              onClick={() => onTransferToBoat(boat.id, it.uid, 1)}
                              className="min-h-[36px] min-w-[36px] rounded-lg border border-white/15 bg-white/5 hover:bg-cyan-500/20 px-2 text-[11px] font-bold text-slate-200 active:scale-95 transition cursor-pointer"
                            >
                              +1
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onTransferToBoat(boat.id, it.uid)}
                            className="min-h-[36px] rounded-lg border border-cyan-400/50 bg-cyan-500/20 hover:bg-cyan-500/35 px-2.5 text-[11px] font-bold text-cyan-100 active:scale-95 transition cursor-pointer"
                          >
                            Cất
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

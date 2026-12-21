import React from 'react';
import { Clock, PackageCheck, Sparkles, X } from 'lucide-react';
import { ITEMS } from '../data/items';
import { SupplyDropSnapshot } from '../types/game';
import { ItemIcon } from './ItemIcon';

interface SupplyDropModalProps {
  drop: SupplyDropSnapshot;
  onClose: () => void;
  onTakeItem: (dropId: string, itemUid: string) => void;
  onTakeAll: (dropId: string) => void;
}

export const SupplyDropModal: React.FC<SupplyDropModalProps> = ({
  drop,
  onClose,
  onTakeItem,
  onTakeAll,
}) => {
  const mins = Math.floor(drop.remainingSec / 60);
  const secs = String(drop.remainingSec % 60).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-2 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-lg max-h-[88dvh] rounded-3xl border border-white/15 bg-slate-900/95 shadow-2xl overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/75 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-2xl border shrink-0"
              style={{
                borderColor: `${drop.colorHex}88`,
                backgroundColor: `${drop.colorHex}22`,
                color: drop.colorHex,
              }}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                Cột Tiếp Tế {drop.tierName} (Lv {drop.requiredLevel}+)
              </h2>
              <p className="text-[11px] text-slate-300 flex items-center gap-1.5">
                <Clock className="w-3 h-3 text-amber-300" />
                <span>Còn lại {mins}:{secs} • {drop.items.length} vật phẩm</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng rương tiếp tế"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Danh sách vật phẩm trong rương tiếp tế */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-2">
          {drop.items.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-6">
              Rương tiếp tế đã trống!
            </p>
          ) : (
            drop.items.map((item) => {
              const def = ITEMS[item.itemId];
              return (
                <div
                  key={item.uid}
                  className="flex items-center justify-between gap-2.5 rounded-2xl border border-white/10 bg-slate-950/65 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 shrink-0">
                      <ItemIcon itemId={item.itemId} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-white truncate">
                        {def.name}{' '}
                        {item.quantity > 1 && (
                          <span className="text-emerald-300 tabular-nums">×{item.quantity}</span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 line-clamp-1">
                        {def.description}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTakeItem(drop.id, item.uid)}
                    className="min-h-[44px] shrink-0 rounded-xl border border-emerald-400/60 bg-emerald-500/20 hover:bg-emerald-500/35 px-3 py-2 text-xs font-extrabold text-emerald-100 active:scale-95 transition cursor-pointer"
                  >
                    Nhận
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-slate-950/75 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 px-4 py-2 text-xs font-bold text-slate-200 active:scale-95 transition cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => onTakeAll(drop.id)}
            disabled={drop.items.length === 0}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 px-5 py-2 text-xs sm:text-sm font-extrabold text-slate-950 active:scale-95 transition cursor-pointer"
          >
            <PackageCheck className="w-4 h-4" />
            <span>Lấy tất cả (+XP)</span>
          </button>
        </div>
      </div>
    </div>
  );
};

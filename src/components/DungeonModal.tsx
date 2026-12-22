import React, { useState } from 'react';
import {
  AlertTriangle,
  Crown,
  Flame,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { MAX_DUNGEON_ALLIED_DINOS } from '../game/DungeonManager';
import { DungeonModalSnapshot } from '../types/game';

interface DungeonModalProps {
  dungeon: DungeonModalSnapshot;
  onClose: () => void;
  onEnterDungeon: (dungeonId: string) => { ok: true } | { ok: false; error: string };
}

export const DungeonModal: React.FC<DungeonModalProps> = ({
  dungeon,
  onClose,
  onEnterDungeon,
}) => {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleEnter = () => {
    setErrorMsg(null);
    const res = onEnterDungeon(dungeon.dungeonId);
    if (!res.ok) {
      setErrorMsg(res.error);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/82 backdrop-blur-md p-2 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-2xl max-h-[92dvh] rounded-3xl border border-amber-400/35 bg-slate-900/95 shadow-2xl overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-gradient-to-r from-purple-950/90 via-slate-950/90 to-amber-950/75 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-500/20 text-amber-300 shrink-0">
              <Crown className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-white truncate">
                {dungeon.name}
              </h2>
              <p className="text-[11px] text-amber-200/90 truncate">
                {dungeon.subtitle} • Đấu trường Hầm Ngục Cổ Đại (3 Tầng)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng Hầm Ngục"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nội dung */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5">
          {/* Đàn thú đồng minh sẵn sàng vào Hầm Ngục */}
          <div className="rounded-2xl border border-emerald-400/35 bg-emerald-950/25 px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-200">
              <span>🦖 Đàn thú tham chiến cùng bạn (Tối đa {MAX_DUNGEON_ALLIED_DINOS} con):</span>
              <span className="tabular-nums">
                {dungeon.nearbyTamedCount}/{MAX_DUNGEON_ALLIED_DINOS}
              </span>
            </div>
            {dungeon.nearbyTamedNames.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {dungeon.nearbyTamedNames.map((n, i) => (
                  <span
                    key={`${n}-${i}`}
                    className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-100"
                  >
                    {n}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-[11px] text-slate-300">
                Mẹo: Hãy dẫn tối đa 10 khủng long mạnh (Rex, Spino, Giga, Rồng...) đứng quanh cổng trước khi bước vào để tăng cơ hội hạ gục Titan Chúa Tể!
              </p>
            )}
          </div>

          {/* Lộ trình 3 Tầng */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded-2xl border border-purple-400/30 bg-purple-950/30 p-3">
              <div className="font-extrabold text-purple-200">Tầng 1 • Vệ Binh</div>
              <p className="mt-1 text-[11px] text-slate-300">
                4 Quái Tinh Anh Lv 80 (Rex, Spino, Allo, Yutyrannus) bảo vệ cổng vào.
              </p>
            </div>
            <div className="rounded-2xl border border-rose-400/35 bg-rose-950/30 p-3">
              <div className="font-extrabold text-rose-200">Tầng 2 • Alpha</div>
              <p className="mt-1 text-[11px] text-slate-300">
                3 Quái Đột Biến Alpha Lv 110 sức tấn công cực mạnh.
              </p>
            </div>
            <div className="rounded-2xl border border-amber-400/50 bg-amber-950/35 p-3">
              <div className="font-extrabold text-amber-300 flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" /> Tầng 3 • Chúa Tể
              </div>
              <p className="mt-1 text-[11px] text-amber-100/90">
                <strong>Titan Chúa Tể (150.000 HP)</strong> • KHÔNG THỂ THU PHỤC • Gầm Địa Chấn 35m!
              </p>
            </div>
          </div>

          {/* Cảnh báo tuyệt kỹ Gầm Địa Chấn */}
          <div className="rounded-2xl border border-orange-400/40 bg-orange-950/35 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-orange-100">
            <ShieldAlert className="w-4 h-4 text-orange-300 shrink-0 mt-0.5" />
            <div>
              <span className="font-extrabold text-orange-200">Cơ chế né Gầm Địa Chấn: </span>
              Khi Titan Chúa Tể ngửa đầu gầm (vòng cam báo trước 1.5s), hãy{' '}
              <strong className="text-amber-300">NHẢY LÊN KHÔNG</strong> hoặc{' '}
              <strong className="text-sky-300">CƯỠI THÚ BAY</strong> để né hoàn toàn 420 sát thương & làm chậm! Dưới 50% HP nó sẽ Cuồng Nộ & gọi 2 Quái Alpha.
            </div>
          </div>

          {/* Phần thưởng Thần Thoại */}
          <div className="rounded-2xl border border-amber-400/45 bg-gradient-to-br from-amber-950/50 to-rose-950/40 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
              <Trophy className="w-4 h-4" />
              <span>PHẦN THƯỞNG CHIẾN THẮNG TỐI THƯỢNG (100% RƠI KHI HẠ GỤC)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-amber-100">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span><strong>+50.000 XP</strong> Người chơi & <strong>+25.000 XP</strong> toàn đàn thú</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span><strong>Súng Tek Thần Thoại</strong> (450 dmg, vô hạn năng lượng)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                <span><strong>Kiếm Năng Lượng Tối Thượng</strong> (380 dmg, lướt chém)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span><strong>Giáp Tek Chúa Tể</strong> (+250 Giáp, +25% Chạy, +35% Nhảy)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-orange-300 shrink-0" />
                <span><strong>Yên Huyền Thoại</strong> (+80 Giáp, +20% Dmg Rex/Giga/Rồng)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
                <span><strong>5x Thuốc Thuần Hóa x10</strong> + <strong>Cúp Chúa Tể</strong></span>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-2xl border border-rose-400/60 bg-rose-950/60 px-3.5 py-2.5 text-xs font-bold text-rose-100">
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Nút Khiêu chiến */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer"
            >
              Để sau
            </button>
            <button
              type="button"
              onClick={handleEnter}
              disabled={dungeon.dungeonActive}
              className={`min-h-[46px] px-5 rounded-xl font-black text-xs sm:text-sm flex items-center gap-2 transition active:scale-95 ${
                dungeon.dungeonActive
                  ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                  : 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 text-white shadow-lg shadow-orange-500/30 hover:brightness-110 cursor-pointer'
              }`}
            >
              <Swords className="w-4 h-4" />
              <span>
                {dungeon.dungeonActive
                  ? 'Đang trong Hầm Ngục...'
                  : '⚔️ Khiêu chiến Hầm Ngục'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  Info,
  ShieldAlert,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { getItemObtainHint, ITEMS } from '../data/items';
import { BOSS_CONFIGS, BOSS_ORDER, MAX_BOSS_ALLIED_DINOS } from '../game/ObeliskBossManager';
import { countItemInList, useGameStore } from '../store/gameStore';
import { BossId, ItemId, ObeliskModalSnapshot } from '../types/game';
import { ItemIcon } from './ItemIcon';

interface ObeliskModalProps {
  obelisk: ObeliskModalSnapshot;
  onClose: () => void;
  onSummonBoss: (obeliskId: string, bossId: BossId) => { ok: true } | { ok: false; error: string };
}

export const ObeliskModal: React.FC<ObeliskModalProps> = ({
  obelisk,
  onClose,
  onSummonBoss,
}) => {
  const level = useGameStore((s) => s.level);
  const items = useGameStore((s) => s.items);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedHint, setSelectedHint] = useState<{ bossId: BossId; itemId: ItemId } | null>(null);

  // Xếp Boss bản địa của Tháp lên đầu danh sách để dễ triệu hồi nhất
  const orderedBosses = [
    obelisk.nativeBossId,
    ...BOSS_ORDER.filter((id) => id !== obelisk.nativeBossId),
  ];

  const handleSummon = (bossId: BossId) => {
    setErrorMsg(null);
    const res = onSummonBoss(obelisk.obeliskId, bossId);
    if (!res.ok) {
      setErrorMsg(res.error);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-2 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-3xl max-h-[92dvh] rounded-3xl border border-white/15 bg-slate-900/95 shadow-2xl overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/80 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl border shrink-0"
              style={{
                borderColor: `${obelisk.colorHex}88`,
                backgroundColor: `${obelisk.colorHex}22`,
                color: obelisk.colorHex,
              }}
            >
              <Flame className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                {obelisk.obeliskName} • Bàn Triệu Hồi Trùm Cuối
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Đàn thú sẵn sàng vào trận: <strong className="text-emerald-300">{obelisk.nearbyTamedCount}/{MAX_BOSS_ALLIED_DINOS} thú</strong> (trong bán kính 60m quanh tháp)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bàn triệu hồi Obelisk"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nội dung danh sách 3 Boss Khổng Lồ */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5">
          {/* Danh sách thú đồng minh gần tháp */}
          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/25 px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-200">
              <span>🦖 Đàn thú tham chiến cùng bạn (Tối đa {MAX_BOSS_ALLIED_DINOS} con):</span>
              <span className="tabular-nums">{obelisk.nearbyTamedCount}/{MAX_BOSS_ALLIED_DINOS}</span>
            </div>
            {obelisk.nearbyTamedNames.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {obelisk.nearbyTamedNames.map((n, i) => (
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
                Chưa có thú đã thuần nào đứng gần Tháp Obelisk. Bạn có thể dẫn theo tối đa 10 khủng long (Rex, Spino, Giga, Rồng...) đứng quanh bệ tháp trước khi triệu hồi!
              </p>
            )}
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-2xl border border-rose-400/60 bg-rose-950/60 px-3.5 py-2.5 text-xs font-bold text-rose-100">
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 3 Thẻ Trùm Cuối */}
          <div className="grid grid-cols-1 gap-3">
            {orderedBosses.map((bossId) => {
              const cfg = BOSS_CONFIGS[bossId];
              const isNative = bossId === obelisk.nativeBossId;
              const meetsLevel = level >= cfg.requiredLevel;
              const tributeChecks = cfg.tributes.map((t) => {
                const owned = countItemInList(items, t.itemId);
                return { ...t, owned, ok: owned >= t.amount };
              });
              const hasAllTributes = tributeChecks.every((t) => t.ok);
              const canSummon = meetsLevel && hasAllTributes && !obelisk.bossActive;

              const accentBorder =
                bossId === 'broodmother'
                  ? 'border-emerald-400/50'
                  : bossId === 'megapithecus'
                  ? 'border-sky-400/50'
                  : 'border-rose-400/55';
              const accentBadge =
                bossId === 'broodmother'
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                  : bossId === 'megapithecus'
                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                  : 'bg-rose-500/20 text-rose-200 border-rose-400/40';

              return (
                <div
                  key={bossId}
                  className={`rounded-2xl border bg-slate-950/75 p-3.5 sm:p-4 space-y-2.5 ${accentBorder}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-base font-black text-white">
                          {cfg.name}
                        </h3>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${accentBadge}`}>
                          {cfg.title}
                        </span>
                        {isNative && (
                          <span className="rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
                            Trùm Bản Địa
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                        {cfg.description}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0 text-right">
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${
                          meetsLevel
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                            : 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                        }`}
                      >
                        Yêu cầu Lv {cfg.requiredLevel}+
                      </span>
                      <span className="text-[11px] font-bold text-rose-300 tabular-nums">
                        ❤️ {cfg.maxHp.toLocaleString()} HP
                      </span>
                    </div>
                  </div>

                  {/* Kỹ năng & Phần thưởng */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-slate-200 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{cfg.abilitySummary}</span>
                    </div>
                    <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-2.5 py-1.5 text-amber-100 flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>+{cfg.xpReward.toLocaleString()} XP • {cfg.rewardSummary}</span>
                    </div>
                  </div>

                  {/* Danh sách cống phẩm (chạm vào nguyên liệu để xem hướng dẫn nơi kiếm/chế tạo) + Nút Triệu hồi */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {tributeChecks.map((t) => {
                        const isPicked =
                          selectedHint?.bossId === bossId && selectedHint.itemId === t.itemId;
                        const hintText = getItemObtainHint(t.itemId);
                        return (
                          <button
                            key={t.itemId}
                            type="button"
                            title={`${ITEMS[t.itemId].name} — ${hintText}`}
                            onClick={() =>
                              setSelectedHint(isPicked ? null : { bossId, itemId: t.itemId })
                            }
                            className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-2 py-1 text-[11px] font-bold tabular-nums transition cursor-pointer active:scale-95 ${
                              t.ok
                                ? 'border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100'
                                : 'border-rose-400/45 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200'
                            } ${isPicked ? 'ring-2 ring-amber-300/80' : ''}`}
                          >
                            <ItemIcon itemId={t.itemId} className="w-3.5 h-3.5" />
                            <span>{ITEMS[t.itemId].shortName}:</span>
                            <span>
                              {t.owned}/{t.amount}
                            </span>
                            {t.ok && <CheckCircle2 className="w-3 h-3 text-emerald-300" />}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSummon(bossId)}
                      disabled={!canSummon}
                      className={`inline-flex min-h-[46px] items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition shrink-0 ${
                        canSummon
                          ? 'bg-gradient-to-r from-rose-500 via-orange-500 to-amber-400 hover:brightness-110 text-slate-950 shadow-lg shadow-rose-950/60 active:scale-95 cursor-pointer'
                          : 'border border-white/10 bg-white/5 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <Swords className="w-4 h-4" />
                      <span>Triệu hồi {cfg.name}</span>
                    </button>
                  </div>

                  {selectedHint?.bossId === bossId && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100">
                      <Info className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="font-extrabold text-amber-200">
                          {ITEMS[selectedHint.itemId].name}:{' '}
                        </span>
                        <span>{getItemObtainHint(selectedHint.itemId)}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

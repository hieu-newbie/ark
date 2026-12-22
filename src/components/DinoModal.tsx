import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  Cat,
  Cherry,
  FlaskConical,
  Heart,
  Moon,
  Scale,
  Shield,
  ShieldCheck,
  Snowflake,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { DINO_SPECIES, HABITAT_LABELS } from '../data/dinos';
import { getAcceptedSaddleIds, ITEMS } from '../data/items';
import { getEngramForItem } from '../data/recipes';
import {
  countItemInList,
  getItemSpoilTime,
  MAX_TAMED_DINOS,
  useGameStore,
} from '../store/gameStore';
import { DinoSnapshot, FollowDistanceMode, ItemId, TamedBehavior } from '../types/game';
import { ItemIcon } from './ItemIcon';

interface DinoModalProps {
  dino: DinoSnapshot;
  onClose: () => void;
  onFeedTame: (dinoId: string, count?: number) => void;
  onFeedPassive: (dinoId: string) => void;
  onApplySoothingBalm: (dinoId: string) => void;
  onForceNarco: (dinoId: string, count?: number) => void;
  onForceNarcotic: (dinoId: string, count?: number) => void;
  onFeedHeal: (dinoId: string, count?: number) => void;
  onSetBehavior: (dinoId: string, mode: TamedBehavior) => void;
  onSetFollowDistance: (dinoId: string, distance: FollowDistanceMode) => void;
  onToggleAutoForaging: (dinoId: string, enabled: boolean) => void;
  onEquipSaddle: (dinoId: string) => void;
  onMount: (dinoId: string) => void;
  onEquipShoulder: (dinoId: string) => void;
  onCaptureCryopod: (dinoId: string) => void;
  onTransferToDino: (dinoId: string, playerItemUid: string) => void;
  onTransferFromDino: (dinoId: string, dinoItemUid: string) => void;
  onTransferAllFromDino: (dinoId: string) => void;
  onUnclaimDino: (dinoId: string) => void;
  onClaimDino: (dinoId: string) => void;
  onReleaseToWild: (dinoId: string) => void;
}

export const DinoModal: React.FC<DinoModalProps> = ({
  dino,
  onClose,
  onFeedTame,
  onFeedPassive,
  onApplySoothingBalm,
  onForceNarco,
  onForceNarcotic,
  onFeedHeal,
  onSetBehavior,
  onSetFollowDistance,
  onToggleAutoForaging,
  onEquipSaddle,
  onMount,
  onEquipShoulder,
  onCaptureCryopod,
  onTransferToDino,
  onTransferFromDino,
  onTransferAllFromDino,
  onUnclaimDino,
  onClaimDino,
  onReleaseToWild,
}) => {
  const [confirmUnclaim, setConfirmUnclaim] = useState(false);

  useEffect(() => {
    setConfirmUnclaim(false);
  }, [dino.id, dino.tamed, dino.isUnclaimed]);

  useEffect(() => {
    if (!confirmUnclaim) return;
    const timer = window.setTimeout(() => {
      setConfirmUnclaim(false);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [confirmUnclaim]);

  const playerItems = useGameStore((s) => s.items);
  const tamedCount = useGameStore((s) => s.tamedDinoSummaries.length);
  const isAtTamedLimit = tamedCount >= MAX_TAMED_DINOS;
  const cfg = DINO_SPECIES[dino.species];

  const acceptedFoodNames = cfg.acceptedFoods.map((f) => ITEMS[f].name).join(' / ');
  const acceptedFoodOwned = cfg.acceptedFoods.reduce(
    (sum, f) => sum + countItemInList(playerItems, f),
    0
  );
  const narcoOwned = countItemInList(playerItems, 'narcoberry');
  const narcoticOwned = countItemInList(playerItems, 'poison_narcotic');
  const balmOwned = countItemInList(playerItems, 'soothing_balm_x10');
  const cryopodOwned = countItemInList(playerItems, 'cryopod');
  const tamingMult = Math.max(1, dino.tamingMultiplier || 1);
  const feedGainLabel = cfg.tamingPerFeedRange
    ? `+${Math.round(cfg.tamingPerFeedRange[0] * tamingMult)}%–${Math.round(
        cfg.tamingPerFeedRange[1] * tamingMult
      )}%`
    : `+${Math.round(cfg.tamingPerFeed * tamingMult)}%`;
  const saddleDef = dino.saddleItemId ? ITEMS[dino.saddleItemId] : null;
  const saddleEngram = dino.saddleItemId ? getEngramForItem(dino.saddleItemId) : undefined;
  const acceptedSaddles = dino.saddleItemId
    ? getAcceptedSaddleIds(dino.species, dino.saddleItemId)
    : [];
  const ownedCompatibleSaddleId =
    acceptedSaddles.find((sid) => countItemInList(playerItems, sid) > 0) ?? null;
  const saddleOwned = acceptedSaddles.reduce(
    (sum, sid) => sum + countItemInList(playerItems, sid),
    0
  );
  const equippedSaddleDef =
    dino.hasSaddle && dino.equippedSaddle
      ? ITEMS[dino.equippedSaddle]
      : dino.hasSaddle && saddleDef
      ? saddleDef
      : null;

  const hpPct = Math.max(0, Math.min(100, (dino.hp / dino.maxHp) * 100));
  const torporPct = Math.max(0, Math.min(100, (dino.torpor / dino.maxTorpor) * 100));
  const staminaPct = Math.max(0, Math.min(100, (dino.stamina / dino.maxStamina) * 100));
  const weightPct = Math.max(0, Math.min(100, (dino.weight / dino.maxWeight) * 100));

  const isUnconscious = dino.aiState === 'unconscious' && !dino.tamed && !dino.isUnclaimed;
  const isUnclaimed = dino.isUnclaimed && !dino.tamed;
  const isWildPassive =
    !dino.tamed && !isUnclaimed && !isUnconscious && dino.tameType === 'passive';
  const reductionEntries = Object.entries(cfg.weightReductions) as Array<[ItemId, number]>;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-2.5 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl border border-white/15 bg-slate-900/95 shadow-2xl shadow-black/70 text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/60 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {dino.tamed ? (
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              ) : isUnclaimed ? (
                <Shield className="w-5 h-5 text-amber-400 shrink-0" />
              ) : isWildPassive ? (
                <Cat className="w-5 h-5 text-amber-300 shrink-0" />
              ) : (
                <Moon className="w-5 h-5 text-fuchsia-400 shrink-0" />
              )}
              <h2
                className={`text-base sm:text-lg font-extrabold truncate ${
                  dino.tamed
                    ? 'text-emerald-300'
                    : isUnclaimed || isWildPassive
                    ? 'text-amber-300'
                    : 'text-fuchsia-200'
                }`}
              >
                {dino.displayName} • Cấp {dino.level}
              </h2>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                {HABITAT_LABELS[dino.habitat]}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  dino.tamed
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : isUnclaimed || isWildPassive
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                    : 'bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/40'
                }`}
              >
                {dino.tamed
                  ? 'Đã thuần hóa'
                  : isUnclaimed
                  ? 'Vô chủ • Nhận nuôi / Thả tự do'
                  : isWildPassive
                  ? 'Thuần thụ động • Cho ăn trực tiếp'
                  : 'Đang bất tỉnh'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400 leading-snug">{cfg.description}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng sinh vật"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nội dung chính */}
        <div className="p-4 space-y-4">
          {/* Kỹ năng & giảm trọng lượng */}
          {reductionEntries.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
              <Scale className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="font-bold">Giảm trọng lượng:</span>
              {reductionEntries.map(([itemId, pct]) => (
                <span
                  key={itemId}
                  className="rounded-lg bg-slate-950/65 px-2 py-0.5 text-[11px] font-semibold text-amber-200"
                >
                  -{Math.round(pct * 100)}% {ITEMS[itemId].name}
                </span>
              ))}
            </div>
          )}

          {/* Thanh chỉ số */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-white/10 bg-slate-950/55 p-3.5">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="flex items-center gap-1.5 font-semibold text-rose-300">
                  <Heart className="w-3.5 h-3.5" />
                  Máu (HP)
                </span>
                <span className="font-bold tabular-nums text-white">
                  {dino.hp.toLocaleString('vi-VN')} / {dino.maxHp.toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-rose-500 transition-all duration-150"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>

            {isUnconscious ? (
              <>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-1.5 font-semibold text-fuchsia-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      Độ mê (Torpor)
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        torporPct < 25 ? 'text-rose-300 animate-pulse' : 'text-fuchsia-200'
                      }`}
                    >
                      {dino.torpor} / {dino.maxTorpor}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-purple-500 to-fuchsia-400 transition-all duration-150"
                      style={{ width: `${torporPct}%` }}
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2 text-xs mb-1 flex-wrap">
                    <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Tiến độ thuần hóa
                      {tamingMult >= 10 && (
                        <span className="rounded-full border border-amber-300/80 bg-amber-500/25 px-2 py-0.5 text-[10px] font-extrabold text-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.4)]">
                          ⚡ Hiệu ứng Thuần hóa x10
                        </span>
                      )}
                    </span>
                    <span className="font-bold tabular-nums text-emerald-200">
                      {dino.tamingProgress}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        tamingMult >= 10
                          ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400'
                          : 'bg-gradient-to-r from-emerald-500 to-lime-300'
                      }`}
                      style={{ width: `${dino.tamingProgress}%` }}
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-1.5 font-semibold text-amber-300">
                      <Zap className="w-3.5 h-3.5" />
                      Thể lực (Stamina)
                    </span>
                    <span className="font-bold tabular-nums text-white">
                      {dino.stamina} / {dino.maxStamina}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-150"
                      style={{ width: `${staminaPct}%` }}
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-1.5 font-semibold text-sky-300">
                      <Scale className="w-3.5 h-3.5" />
                      Trọng lượng túi thú
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        dino.weight > dino.maxWeight ? 'text-rose-400' : 'text-white'
                      }`}
                    >
                      {dino.weight} / {dino.maxWeight}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${
                        dino.weight > dino.maxWeight ? 'bg-rose-500' : 'bg-sky-400'
                      }`}
                      style={{ width: `${weightPct}%` }}
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Cảnh báo đỏ khi đã đạt giới hạn 50/50 thú thuần */}
          {!dino.tamed && isAtTamedLimit && (
            <div className="flex items-center gap-2 rounded-2xl border border-rose-400/60 bg-rose-500/20 px-3.5 py-2.5 text-xs font-bold text-rose-100">
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
              <span>
                Đã đạt giới hạn {MAX_TAMED_DINOS}/{MAX_TAMED_DINOS} khủng long! Hãy mở bảng{' '}
                <strong className="text-white">🦖 Thú (P)</strong> và Hủy liên kết 1 con để thu phục
                / nhận nuôi tiếp.
              </span>
            </div>
          )}

          {/* BẢNG THUẦN THỤ ĐỘNG (Titanosaur, Cat, Moschops, Phiomia, Ovis, Otter, Bulbdog...) */}
          {isWildPassive && (
            <div className="space-y-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs mb-1 flex-wrap">
                  <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Tiến độ thuần hóa thụ động
                    {tamingMult >= 10 && (
                      <span className="rounded-full border border-amber-300/80 bg-amber-500/30 px-2 py-0.5 text-[10px] font-extrabold text-amber-100 shadow-[0_0_10px_rgba(251,191,36,0.4)]">
                        ⚡ Hiệu ứng Thuần hóa x10
                      </span>
                    )}
                  </span>
                  <span className="font-bold tabular-nums text-emerald-200">
                    {dino.tamingProgress}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      tamingMult >= 10
                        ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400'
                        : 'bg-gradient-to-r from-emerald-500 to-lime-300'
                    }`}
                    style={{ width: `${Math.min(100, dino.tamingProgress)}%` }}
                  />
                </div>
              </div>

              {tamingMult < 10 && (
                <button
                  type="button"
                  disabled={balmOwned <= 0}
                  onClick={() => onApplySoothingBalm(dino.id)}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left transition ${
                    balmOwned > 0
                      ? 'border-amber-300/90 bg-gradient-to-r from-amber-500/30 via-yellow-500/25 to-amber-500/30 hover:from-amber-500/45 hover:to-yellow-500/40 text-amber-50 shadow-[0_0_16px_rgba(251,191,36,0.28)] cursor-pointer active:scale-95'
                      : 'border-white/10 bg-white/5 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ItemIcon itemId="soothing_balm_x10" className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-amber-200">
                        ✨ Dùng Thuốc x10 (Thuần hóa nhanh gấp 10 lần)
                      </div>
                      <div className="text-[11px] text-amber-100/80">
                        {balmOwned > 0
                          ? cfg.tamingPerFeedRange
                            ? `Tăng mỗi lần cho ăn từ ${cfg.tamingPerFeedRange[0]}%–${cfg.tamingPerFeedRange[1]}% lên ${
                                cfg.tamingPerFeedRange[0] * 10
                              }%–${cfg.tamingPerFeedRange[1] * 10}%!`
                            : 'Tiêu hao 1 Thuốc Thuần Hóa x10 để nhân 10 tốc độ thuần hóa!'
                          : 'Hạ gục quái Alpha (60% rơi) hoặc chế tại Engram Lv 35 để có Thuốc x10'}
                      </div>
                    </div>
                  </div>
                  <span className="rounded-lg bg-slate-950/70 px-2.5 py-1 text-xs font-bold tabular-nums shrink-0 text-amber-200">
                    Có: {balmOwned}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={acceptedFoodOwned <= 0 || dino.passiveFeedCooldown > 0}
                onClick={() => onFeedPassive(dino.id)}
                className={`flex min-h-[50px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left transition ${
                  acceptedFoodOwned > 0 && dino.passiveFeedCooldown <= 0
                    ? 'border-emerald-400/70 bg-emerald-500/25 hover:bg-emerald-500/35 text-white cursor-pointer active:scale-95'
                    : 'border-white/10 bg-white/5 text-slate-400 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ItemIcon itemId={dino.favoriteFood} className="w-5 h-5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold">
                      {dino.passiveFeedCooldown > 0
                        ? `⏳ Đang tiêu hóa... chờ ${dino.passiveFeedCooldown}s để cho ăn tiếp`
                        : `Đút ăn ${acceptedFoodNames} (${feedGainLabel}${
                            tamingMult >= 10 ? ' ⚡x10' : ''
                          })`}
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {dino.passiveFeedCooldown > 0
                        ? 'Cự thú cần nghỉ tiêu hóa trước khi nhận lượt thức ăn kế tiếp'
                        : acceptedFoodOwned > 0
                        ? cfg.passiveFeedInterval && cfg.passiveFeedInterval >= 10
                          ? `Không cần đánh ngất — mỗi lượt nghỉ tiêu hóa ${cfg.passiveFeedInterval}s`
                          : 'Không cần đánh ngất — đút thức ăn yêu thích để thuần hóa ngay'
                        : `Cần có ${acceptedFoodNames} trong túi đồ để đút ăn`}
                    </div>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-950/70 px-2.5 py-1 text-xs font-bold tabular-nums shrink-0">
                  Có: {acceptedFoodOwned}
                </span>
              </button>
            </div>
          )}

          {/* BẢNG THUẦN HÓA (Bất tỉnh) */}
          {isUnconscious && (
            <div className="space-y-2.5">
              {tamingMult < 10 && (
                <button
                  type="button"
                  disabled={balmOwned <= 0}
                  onClick={() => onApplySoothingBalm(dino.id)}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left transition ${
                    balmOwned > 0
                      ? 'border-amber-300/90 bg-gradient-to-r from-amber-500/30 via-yellow-500/25 to-amber-500/30 hover:from-amber-500/45 hover:to-yellow-500/40 text-amber-50 shadow-[0_0_16px_rgba(251,191,36,0.28)] cursor-pointer active:scale-95'
                      : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ItemIcon itemId="soothing_balm_x10" className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-amber-200">
                        ✨ Dùng Thuốc x10
                      </div>
                      <div className="text-[11px] text-amber-100/80">
                        {balmOwned > 0
                          ? 'Gắn buff ⚡ Thuần hóa x10 — mỗi miếng ăn tăng tiến độ nhanh gấp 10 lần!'
                          : 'Rơi 60% từ quái Alpha hoặc chế tại Engram Lv 35'}
                      </div>
                    </div>
                  </div>
                  <span className="rounded-lg bg-slate-950/70 px-2.5 py-1 text-xs font-bold tabular-nums shrink-0 text-amber-200">
                    Có: {balmOwned}
                  </span>
                </button>
              )}

              <div className="flex flex-wrap sm:flex-nowrap items-stretch gap-2">
                <button
                  type="button"
                  disabled={acceptedFoodOwned <= 0}
                  onClick={() => onFeedTame(dino.id, 1)}
                  className={`flex min-h-[48px] flex-1 items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                    acceptedFoodOwned > 0
                      ? 'border-emerald-400/60 bg-emerald-500/20 hover:bg-emerald-500/30 text-white cursor-pointer active:scale-95'
                      : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ItemIcon itemId={dino.favoriteFood} className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold">
                        Cho ăn {acceptedFoodNames} ({feedGainLabel}
                        {tamingMult >= 10 ? ' ⚡x10' : ''})
                      </div>
                      <div className="text-[11px] text-slate-300">
                        Tăng tiến độ thuần hóa
                      </div>
                    </div>
                  </div>
                  <span className="rounded-lg bg-slate-950/70 px-2 py-1 text-xs font-bold tabular-nums shrink-0">
                    Có: {acceptedFoodOwned}
                  </span>
                </button>

                {acceptedFoodOwned >= 2 && (
                  <button
                    type="button"
                    onClick={() => onFeedTame(dino.id, Math.min(10, acceptedFoodOwned))}
                    className="flex min-h-[48px] items-center justify-center rounded-2xl border border-emerald-300/70 bg-emerald-400 hover:bg-emerald-300 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-slate-950 transition cursor-pointer active:scale-95 shrink-0"
                  >
                    Cho ăn x{Math.min(10, acceptedFoodOwned)}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-stretch gap-2">
                <button
                  type="button"
                  disabled={narcoOwned <= 0}
                  onClick={() => onForceNarco(dino.id, 1)}
                  className={`flex min-h-[48px] flex-1 items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                    narcoOwned > 0
                      ? 'border-fuchsia-400/60 bg-fuchsia-500/20 hover:bg-fuchsia-500/30 text-white cursor-pointer active:scale-95'
                      : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Cherry className="w-5 h-5 text-purple-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold">Ép ăn Quả gây mê (+40 Độ mê)</div>
                      <div className="text-[11px] text-slate-300">
                        Giữ sinh vật tiếp tục ngủ không bị tỉnh dậy
                      </div>
                    </div>
                  </div>
                  <span className="rounded-lg bg-slate-950/70 px-2 py-1 text-xs font-bold tabular-nums shrink-0">
                    Có: {narcoOwned}
                  </span>
                </button>

                {narcoOwned >= 2 && (
                  <button
                    type="button"
                    onClick={() => onForceNarco(dino.id, Math.min(10, narcoOwned))}
                    className="flex min-h-[48px] items-center justify-center rounded-2xl border border-fuchsia-300/70 bg-fuchsia-400 hover:bg-fuchsia-300 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-slate-950 transition cursor-pointer active:scale-95 shrink-0"
                  >
                    Gây mê x{Math.min(10, narcoOwned)}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-stretch gap-2">
                <button
                  type="button"
                  disabled={narcoticOwned <= 0}
                  onClick={() => onForceNarcotic(dino.id, 1)}
                  className={`flex min-h-[48px] flex-1 items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                    narcoticOwned > 0
                      ? 'border-emerald-400/60 bg-gradient-to-r from-fuchsia-500/20 to-emerald-500/20 hover:from-fuchsia-500/30 hover:to-emerald-500/30 text-white cursor-pointer active:scale-95'
                      : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FlaskConical className="w-5 h-5 text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold">
                        Ép uống Thuốc độc gây mê (+80 Độ mê)
                      </div>
                      <div className="text-[11px] text-slate-300">
                        Hiệu quả gấp đôi Quả gây mê — giữ quái lớn ngủ an toàn
                      </div>
                    </div>
                  </div>
                  <span className="rounded-lg bg-slate-950/70 px-2 py-1 text-xs font-bold tabular-nums shrink-0">
                    Có: {narcoticOwned}
                  </span>
                </button>

                {narcoticOwned >= 2 && (
                  <button
                    type="button"
                    onClick={() => onForceNarcotic(dino.id, Math.min(10, narcoticOwned))}
                    className="flex min-h-[48px] items-center justify-center rounded-2xl border border-emerald-300/70 bg-gradient-to-r from-fuchsia-300 to-emerald-300 hover:from-fuchsia-200 hover:to-emerald-200 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-slate-950 transition cursor-pointer active:scale-95 shrink-0"
                  >
                    Gây mê x{Math.min(10, narcoticOwned)}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* BẢNG THÚ VÔ CHỦ (Nhận nuôi / Chuyển giao Co-op / Thả về hoang dã) */}
          {isUnclaimed && (
            <div className="space-y-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4">
              <div className="text-xs sm:text-sm text-amber-100 leading-relaxed">
                <span className="font-extrabold text-amber-300">{dino.displayName}</span> hiện đang
                ở trạng thái <span className="font-bold text-amber-200">Vô chủ</span>. Bạn hoặc đồng
                đội trong phòng Co-op có thể nhận nuôi ngay lập tức, hoặc thả hẳn về tự nhiên.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onClaimDino(dino.id)}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 px-4 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-950/50 transition cursor-pointer active:scale-95"
                >
                  <span>🤝 Nhận nuôi (Claim)</span>
                </button>

                <button
                  type="button"
                  onClick={() => onReleaseToWild(dino.id)}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-amber-400/60 bg-slate-950/70 hover:bg-amber-500/20 px-4 py-3 text-sm font-bold text-amber-200 transition cursor-pointer active:scale-95"
                >
                  <span>🌿 Thả về hoang dã</span>
                </button>
              </div>
            </div>
          )}

          {/* BẢNG QUẢN LÝ THÚ (Đã thuần hóa) */}
          {dino.tamed && (
            <div className="space-y-3">
              {/* 3 Chế độ hành vi AI chuẩn: ⚔️ Tấn công / 🛑 Đứng yên / 👣 Đi theo */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  title="Chủ động đánh quái bạn nhắm tâm, bạn đánh hoặc kẻ tấn công bạn"
                  onClick={() => onSetBehavior(dino.id, 'tamed_attack')}
                  className={`flex min-h-[46px] items-center justify-center gap-1 rounded-2xl border px-2 py-2 text-xs font-extrabold transition cursor-pointer active:scale-95 ${
                    dino.tamedBehavior === 'tamed_attack'
                      ? 'border-rose-400 bg-rose-500/30 text-rose-100 shadow-[0_0_12px_rgba(244,63,94,0.3)]'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span>⚔️ Tấn công</span>
                </button>

                <button
                  type="button"
                  title="Đứng yên tại chỗ, không đi theo và không rời vị trí đánh"
                  onClick={() => onSetBehavior(dino.id, 'tamed_stay')}
                  className={`flex min-h-[46px] items-center justify-center gap-1 rounded-2xl border px-2 py-2 text-xs font-extrabold transition cursor-pointer active:scale-95 ${
                    dino.tamedBehavior === 'tamed_stay'
                      ? 'border-amber-400 bg-amber-500/25 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.25)]'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span>🛑 Đứng yên</span>
                </button>

                <button
                  type="button"
                  title="Đi theo, đánh phụ khi bạn tấn công hoặc bị đánh"
                  onClick={() => onSetBehavior(dino.id, 'tamed_follow')}
                  className={`flex min-h-[46px] flex-col items-center justify-center rounded-2xl border px-2 py-1.5 text-xs font-extrabold transition cursor-pointer active:scale-95 ${
                    dino.tamedBehavior === 'tamed_follow'
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 shadow-[0_0_12px_rgba(52,211,153,0.25)]'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span>👣 Đi theo</span>
                  <span className="text-[9px] font-medium opacity-80 leading-tight hidden sm:inline">
                    Đánh phụ &amp; bảo vệ chủ
                  </span>
                </button>
              </div>

              {dino.tamedBehavior === 'tamed_attack' && (
                <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-200">
                  Hộ vệ chủ động — tự tấn công quái hoang bạn nhắm tâm (&le;25m), bạn vừa đánh hoặc kẻ tấn công bạn; tự ngừng khi mục tiêu ngất/chết/quá 45m.
                </div>
              )}

              {dino.tamedBehavior === 'tamed_follow' && (
                <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] text-emerald-200">
                  Đi theo, đánh phụ khi bạn tấn công hoặc bị đánh • Giữ khoảng cách an toàn né camera, tự ngừng khi mục tiêu ngất/chết/quá 50m.
                </div>
              )}

              {/* Chọn nhanh Khoảng cách đi theo: Gần | Vừa | Xa (lưu theo từng con thú) */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-950/45 px-3 py-2">
                <span className="text-[11px] font-bold text-slate-300">
                  📏 Khoảng cách đi theo:
                </span>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'near', label: 'Gần' },
                      { id: 'medium', label: 'Vừa' },
                      { id: 'far', label: 'Xa' },
                    ] as Array<{ id: FollowDistanceMode; label: string }>
                  ).map((opt) => {
                    const active = (dino.followDistance ?? 'medium') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSetFollowDistance(dino.id, opt.id)}
                        className={`min-h-[36px] min-w-[56px] rounded-xl border px-3 py-1 text-xs font-extrabold transition cursor-pointer active:scale-95 ${
                          active
                            ? 'border-emerald-400 bg-emerald-500/30 text-emerald-100 shadow-[0_0_10px_rgba(52,211,153,0.28)]'
                            : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {dino.tamedBehavior === 'tamed_stay' && !dino.isAutoForaging && (
                <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
                  Đứng yên tại chỗ — không đi theo và không rời vị trí để tấn công.
                </div>
              )}

              {/* Công tắc riêng cho nhóm Gia súc: 🌾 Tự tìm hoa quả quanh đây */}
              {dino.canAutoForage && (
                <div className="space-y-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={dino.isAutoForaging}
                    onClick={() => onToggleAutoForaging(dino.id, !dino.isAutoForaging)}
                    className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2 text-left transition cursor-pointer active:scale-[0.99] ${
                      dino.isAutoForaging
                        ? 'border-lime-400/70 bg-lime-500/20 text-lime-100 shadow-[0_0_12px_rgba(163,230,53,0.2)]'
                        : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold">
                        🌾 Tự tìm hoa quả quanh đây
                      </div>
                      <div className="text-[11px] text-slate-300">
                        {dino.isAutoForaging
                          ? `Đang bật (bán kính 35m • Năng suất x${dino.forageRate.toFixed(1)}) — Tự tắt khi đổi sang Đi theo / Tấn công`
                          : `Thả gia súc tự hái bụi quả vào túi (x${dino.forageRate.toFixed(1)}) quanh điểm đứng hiện tại`}
                      </div>
                    </div>
                    <span
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        dino.isAutoForaging ? 'bg-lime-400' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-slate-950 shadow transition-transform ${
                          dino.isAutoForaging ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>

                  {dino.isAutoForaging && dino.isForageBagFull && (
                    <div className="flex items-center gap-2 rounded-2xl border border-amber-400/60 bg-amber-500/20 px-3.5 py-2 text-xs font-semibold text-amber-100">
                      <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                      <span>Túi đồ đầy — Cần thu hoạch để thú tiếp tục đi tìm ăn!</span>
                    </div>
                  )}
                </div>
              )}

              {/* Nút Hồi máu cho thú (Đơn & x10) */}
              <div className="flex flex-wrap sm:flex-nowrap items-stretch gap-2">
                <button
                  type="button"
                  disabled={acceptedFoodOwned <= 0 || dino.hp >= dino.maxHp}
                  onClick={() => onFeedHeal(dino.id, 1)}
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                    acceptedFoodOwned > 0 && dino.hp < dino.maxHp
                      ? 'border-rose-400/50 bg-rose-500/20 hover:bg-rose-500/30 text-white cursor-pointer active:scale-95'
                      : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Heart className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>
                    {dino.hp >= dino.maxHp
                      ? 'Đã đầy máu'
                      : `Cho ăn hồi máu (+45 HP • Có ${acceptedFoodOwned})`}
                  </span>
                </button>

                {acceptedFoodOwned >= 2 && dino.hp < dino.maxHp && (
                  <button
                    type="button"
                    onClick={() => onFeedHeal(dino.id, Math.min(10, acceptedFoodOwned))}
                    className="flex min-h-[44px] items-center justify-center gap-1 rounded-2xl border border-rose-300/70 bg-rose-400 hover:bg-rose-300 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-slate-950 transition cursor-pointer active:scale-95 shrink-0"
                  >
                    <span>Cho ăn x{Math.min(10, acceptedFoodOwned)}</span>
                  </button>
                )}
              </div>

              {/* Đeo lên vai (Thú vai / Pyromane) & Lắp yên + Cưỡi ngay */}
              {dino.isShoulderPet && (
                <button
                  type="button"
                  onClick={() => onEquipShoulder(dino.id)}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 px-4 py-3 text-xs sm:text-sm font-extrabold text-slate-950 shadow-lg transition cursor-pointer active:scale-95"
                >
                  <Cat className="w-5 h-5 shrink-0" />
                  <span>Đeo lên vai • {cfg.specialAbility}</span>
                </button>
              )}

              {dino.canMount ? (
                !saddleDef || dino.hasSaddle ? (
                  <div className="space-y-2">
                    {equippedSaddleDef && (
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-100">
                        <span className="flex items-center gap-1.5 font-bold">
                          <Shield className="w-4 h-4 text-emerald-300 shrink-0" />
                          <span>Đã lắp: {equippedSaddleDef.name}</span>
                        </span>
                        {dino.saddleArmor > 0 && (
                          <span className="rounded-lg bg-emerald-500/25 border border-emerald-300/40 px-2 py-0.5 text-[11px] font-extrabold text-emerald-200 tabular-nums">
                            +{dino.saddleArmor} Giáp
                          </span>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => onMount(dino.id)}
                      className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 px-4 py-3 text-sm sm:text-base font-extrabold text-slate-950 shadow-lg shadow-emerald-950/60 transition cursor-pointer active:scale-95"
                    >
                      <ShieldCheck className="w-5 h-5" />
                      <span>
                        {dino.canFly
                          ? 'Cưỡi bay ngay'
                          : dino.habitat === 'aquatic'
                          ? 'Cưỡi bơi ngay'
                          : !saddleDef
                          ? 'Cưỡi ngay (Không cần yên)'
                          : 'Cưỡi ngay'}
                      </span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={saddleOwned <= 0}
                    onClick={() => onEquipSaddle(dino.id)}
                    className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left transition ${
                      saddleOwned > 0
                        ? 'border-amber-400/70 bg-amber-500/25 hover:bg-amber-500/35 text-amber-100 cursor-pointer active:scale-95'
                        : 'border-white/15 bg-white/5 text-slate-300 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Shield className="w-5 h-5 text-amber-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold">
                          {ownedCompatibleSaddleId
                            ? `Lắp ${ITEMS[ownedCompatibleSaddleId].name}${
                                ITEMS[ownedCompatibleSaddleId].armor
                                  ? ` (+${ITEMS[ownedCompatibleSaddleId].armor} Giáp)`
                                  : ''
                              }`
                            : `Cần: ${saddleDef.name}${
                                saddleEngram ? ` (Mở khóa Lv ${saddleEngram.requiredLevel})` : ''
                              }`}
                        </div>
                        <div className="text-[11px] text-slate-300">
                          {ownedCompatibleSaddleId
                            ? ownedCompatibleSaddleId !== dino.saddleItemId
                              ? `Đang dùng yên tương thích thay thế cho ${saddleDef.name}`
                              : 'Bấm để lắp yên lên lưng thú (tăng Giáp & mở khóa cưỡi)'
                            : `${
                                saddleDef.armor ? `+${saddleDef.armor} Giáp • ` : ''
                              }Chế tạo tại Tab Chế tạo / Bàn rèn${
                                acceptedSaddles.length > 1
                                  ? ` (hoặc dùng ${ITEMS[acceptedSaddles[1]].name})`
                                  : ''
                              }`}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-lg bg-slate-950/70 px-2.5 py-1 text-xs font-bold tabular-nums shrink-0">
                      Có: {saddleOwned}
                    </span>
                  </button>
                )
              ) : !dino.isShoulderPet ? (
                <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-slate-300 text-center">
                  {dino.displayName} là thú đồng hành hỗ trợ (không cưỡi được).
                </div>
              ) : null}

              {/* Thu thú vào Cầu Cryopod (nếu có Cryopod trong túi) */}
              {cryopodOwned > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onCaptureCryopod(dino.id);
                    onClose();
                  }}
                  className="flex min-h-[46px] w-full items-center justify-between gap-2 rounded-2xl border border-cyan-400/60 bg-cyan-500/20 hover:bg-cyan-500/30 px-4 py-2.5 text-xs sm:text-sm font-bold text-cyan-100 transition cursor-pointer active:scale-95"
                >
                  <span className="flex items-center gap-2">
                    <Snowflake className="w-4 h-4 text-cyan-300" />
                    <span>Thu {dino.displayName} vào Cầu Cryopod</span>
                  </span>
                  <span className="rounded-lg bg-slate-950/70 px-2 py-0.5 text-[11px] tabular-nums">
                    Có: {cryopodOwned}
                  </span>
                </button>
              )}

              {/* Chuyển đồ giữa Túi người chơi <-> Túi thú để tận dụng giảm trọng lượng */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="rounded-2xl border border-white/10 bg-slate-950/55 p-3">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 mb-2">
                    <span>Túi của bạn (Chạm để gửi vào thú)</span>
                    <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
                  </div>
                  {playerItems.length === 0 ? (
                    <div className="text-[11px] text-slate-500 text-center py-3">Trống</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                      {playerItems.map((it) => {
                        const spoilMax = getItemSpoilTime(it.itemId);
                        const spoilRem =
                          spoilMax !== undefined
                            ? Math.max(0, Math.min(spoilMax, it.spoilRemaining ?? spoilMax))
                            : null;
                        const spoilPct =
                          spoilMax && spoilRem !== null
                            ? Math.max(0, Math.min(100, (spoilRem / spoilMax) * 100))
                            : null;
                        const spoilSec =
                          spoilRem !== null ? Math.max(1, Math.ceil(spoilRem)) : null;
                        const spoilBarColor =
                          spoilPct === null
                            ? ''
                            : spoilPct > 55
                            ? 'bg-emerald-400'
                            : spoilPct > 25
                            ? 'bg-amber-400'
                            : 'bg-rose-500';
                        return (
                          <button
                            key={it.uid}
                            type="button"
                            title={
                              spoilSec !== null
                                ? `${ITEMS[it.itemId].name} • ⏳ Bị thối sau: ${spoilSec}s`
                                : ITEMS[it.itemId].name
                            }
                            onClick={() => onTransferToDino(dino.id, it.uid)}
                            className="relative overflow-hidden flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-emerald-500/20 hover:border-emerald-400/40 px-2 py-1 text-[11px] font-semibold text-slate-100 transition cursor-pointer"
                          >
                            <ItemIcon itemId={it.itemId} className="w-3.5 h-3.5" />
                            <span>{ITEMS[it.itemId].shortName}</span>
                            <span className="text-slate-400 tabular-nums">x{it.quantity}</span>
                            {spoilSec !== null && (
                              <span className="text-[10px] text-amber-300 tabular-nums">
                                ⏳{spoilSec}s
                              </span>
                            )}
                            {spoilPct !== null && (
                              <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/15">
                                <div
                                  className={`h-full transition-all duration-300 ${spoilBarColor}`}
                                  style={{ width: `${spoilPct}%` }}
                                />
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-white/10 bg-slate-950/55 p-3 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-emerald-300 mb-2">
                      <span>Túi của {dino.displayName} (Chạm lấy lẻ)</span>
                      <span
                        className={`tabular-nums ${
                          dino.isForageBagFull ? 'text-amber-300' : 'text-slate-300'
                        }`}
                      >
                        {dino.weight}/{dino.maxWeight}
                      </span>
                    </div>
                    {dino.inventory.length === 0 ? (
                      <div className="text-[11px] text-slate-500 text-center py-3">
                        Chưa chứa vật phẩm nào
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                        {dino.inventory.map((it) => {
                          const spoilMax = getItemSpoilTime(it.itemId);
                          const spoilRem =
                            spoilMax !== undefined
                              ? Math.max(0, Math.min(spoilMax, it.spoilRemaining ?? spoilMax))
                              : null;
                          const spoilPct =
                            spoilMax && spoilRem !== null
                              ? Math.max(0, Math.min(100, (spoilRem / spoilMax) * 100))
                              : null;
                          // Túi đồ khủng long bảo quản gấp đôi (2.0x)
                          const spoilSec =
                            spoilRem !== null ? Math.max(1, Math.ceil(spoilRem * 2.0)) : null;
                          const spoilBarColor =
                            spoilPct === null
                              ? ''
                              : spoilPct > 55
                              ? 'bg-emerald-400'
                              : spoilPct > 25
                              ? 'bg-amber-400'
                              : 'bg-rose-500';
                          return (
                            <button
                              key={it.uid}
                              type="button"
                              title={
                                spoilSec !== null
                                  ? `${ITEMS[it.itemId].name} • ⏳ Bị thối sau: ${spoilSec}s (bảo quản x2)`
                                  : ITEMS[it.itemId].name
                              }
                              onClick={() => onTransferFromDino(dino.id, it.uid)}
                              className="relative overflow-hidden flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 hover:bg-sky-500/20 px-2 py-1 text-[11px] font-semibold text-emerald-100 transition cursor-pointer active:scale-95"
                            >
                              <ItemIcon itemId={it.itemId} className="w-3.5 h-3.5" />
                              <span>{ITEMS[it.itemId].shortName}</span>
                              <span className="text-emerald-300 tabular-nums">x{it.quantity}</span>
                              {spoilSec !== null && (
                                <span className="text-[10px] text-amber-300 tabular-nums">
                                  ⏳{spoilSec}s
                                </span>
                              )}
                              {spoilPct !== null && (
                                <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/15">
                                  <div
                                    className={`h-full transition-all duration-300 ${spoilBarColor}`}
                                    style={{ width: `${spoilPct}%` }}
                                  />
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {dino.inventory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onTransferAllFromDino(dino.id)}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-lime-400 hover:from-emerald-400 hover:to-lime-300 px-3 py-2 text-xs font-extrabold text-slate-950 shadow-md transition cursor-pointer active:scale-95"
                    >
                      <ArrowDownToLine className="w-4 h-4 shrink-0" />
                      <span>Lấy tất cả về túi</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Khu vực Hủy liên kết (Unclaim) tách biệt ở góc dưới cùng, xác nhận 2 bước (4s) */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 border-t border-white/10 pt-3 mt-1">
                <p className="text-[11px] text-slate-400 leading-snug">
                  Hủy liên kết sẽ tự động hoàn trả Yên cưỡi &amp; toàn bộ vật phẩm trong túi thú về
                  túi đồ của bạn, chuyển thú sang trạng thái Vô chủ (để nhường đồng đội Co-op hoặc
                  thả về tự nhiên).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmUnclaim) {
                      setConfirmUnclaim(true);
                    } else {
                      setConfirmUnclaim(false);
                      onUnclaimDino(dino.id);
                    }
                  }}
                  className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border px-4 py-2 text-xs font-extrabold transition cursor-pointer active:scale-95 ${
                    confirmUnclaim
                      ? 'border-rose-400 bg-rose-500/35 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.35)] animate-pulse'
                      : 'border-orange-400/50 bg-orange-500/15 hover:bg-rose-500/25 hover:border-rose-400/60 text-orange-200'
                  }`}
                >
                  <span>
                    {confirmUnclaim
                      ? '⚠️ Bấm lần nữa để xác nhận thả thú'
                      : '🔓 Hủy liên kết'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

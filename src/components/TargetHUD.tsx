import React from 'react';
import {
  AlertTriangle,
  Cpu,
  Droplets,
  Flame,
  Heart,
  Lock,
  Moon,
  Shield,
  ShieldCheck,
  Skull,
  Sparkles,
  Sprout,
  Swords,
} from 'lucide-react';
import { HABITAT_LABELS, RARITY_LABELS } from '../data/dinos';
import { useGameStore } from '../store/gameStore';

interface TargetHUDProps {
  isCompactMobile?: boolean;
}

export const TargetHUD: React.FC<TargetHUDProps> = ({ isCompactMobile = false }) => {
  const targetDino = useGameStore((s) => s.targetDino);
  const isInventoryOpen = useGameStore((s) => s.isInventoryOpen);
  const isWorldMapOpen = useGameStore((s) => s.isWorldMapOpen);
  const isTamedDinosOpen = useGameStore((s) => s.isTamedDinosOpen);
  const isSettingsOpen = useGameStore((s) => s.isSettingsOpen);
  const isLobbyOpen = useGameStore((s) => s.isLobbyOpen);
  const activeDinoModalId = useGameStore((s) => s.activeDinoModalId);
  const activeStationId = useGameStore((s) => s.activeStationId);
  const activeBoatModalId = useGameStore((s) => s.activeBoatModalId);
  const activeSupplyDropId = useGameStore((s) => s.activeSupplyDropId);
  const activeObeliskId = useGameStore((s) => s.activeObeliskId);
  const isDead = useGameStore((s) => s.isDead);

  if (
    !targetDino ||
    isInventoryOpen ||
    isWorldMapOpen ||
    isTamedDinosOpen ||
    isSettingsOpen ||
    isLobbyOpen ||
    activeDinoModalId ||
    activeStationId ||
    activeBoatModalId ||
    activeSupplyDropId ||
    activeObeliskId ||
    isDead
  ) {
    return null;
  }

  const isDeadDino = targetDino.aiState === 'dead';
  const isUnconscious = targetDino.aiState === 'unconscious';
  const isTamed = targetDino.tamed;
  const isUnclaimed = targetDino.isUnclaimed && !isTamed;
  const isAlpha = targetDino.isAlpha || targetDino.variant === 'alpha';
  const isTek = targetDino.variant === 'tek';
  const hasBalmX10 = !isTamed && !isUnclaimed && !isDeadDino && targetDino.tamingMultiplier >= 10;
  const isDigestingPassive =
    !isTamed &&
    !isUnclaimed &&
    !isDeadDino &&
    targetDino.tameType === 'passive' &&
    targetDino.passiveFeedCooldown > 0;

  const hpPct = Math.max(0, Math.min(100, (targetDino.hp / targetDino.maxHp) * 100));
  const torporPct = Math.max(
    0,
    Math.min(100, (targetDino.torpor / targetDino.maxTorpor) * 100)
  );

  const statusLabel = isDeadDino
    ? `Xác sinh vật (${targetDino.corpseRemaining ?? 0}s)`
    : isTamed
    ? targetDino.tamedBehavior === 'tamed_attack'
      ? targetDino.isAttackingTarget
        ? 'Đã thuần • ⚔️ Đang tấn công mục tiêu!'
        : 'Đã thuần • ⚔️ Tấn công (Hộ vệ)'
      : targetDino.isAutoForaging
      ? targetDino.isForageBagFull
        ? 'Đã thuần • 🌾 Tạm nghỉ (Túi đầy)'
        : targetDino.isGrazing
        ? 'Đã thuần • 🌾 Đang hái bụi quả'
        : 'Đã thuần • 🌾 Tự tìm hoa quả'
      : targetDino.tamedBehavior === 'tamed_stay'
      ? 'Đã thuần • 🛑 Đứng yên'
      : targetDino.isAttackingTarget
      ? 'Đã thuần • 👣 Đang đánh phụ mục tiêu!'
      : 'Đã thuần • 👣 Đi theo'
    : isUnclaimed
    ? 'Vô chủ • Bấm [E] để nhận nuôi'
    : isAlpha
    ? 'Biến thể Alpha • Không thể thuần hóa'
    : isUnconscious
    ? 'Đang ngất'
    : targetDino.aiState === 'torpor_flee'
    ? 'Gần đầy Độ mê • Bỏ chạy'
    : targetDino.aiState === 'warning'
    ? 'Cảnh báo lãnh thổ!'
    : targetDino.tameType === 'passive'
    ? 'Thuần thụ động • Lại gần đút ăn [E]'
    : targetDino.behavior === 'aggressive'
    ? 'Hoang dã • Hung dữ'
    : targetDino.behavior === 'territorial'
    ? 'Hoang dã • Bảo vệ lãnh thổ'
    : targetDino.behavior === 'neutral'
    ? 'Hoang dã • Trung lập'
    : 'Hoang dã • Thụ động';

  const sizeLabel =
    targetDino.sizeClass === 'small'
      ? 'Nhỏ'
      : targetDino.sizeClass === 'medium'
      ? 'Vừa'
      : 'Lớn';

  const nameColor = isTamed
    ? 'text-emerald-300'
    : isUnclaimed
    ? 'text-amber-300'
    : isAlpha
    ? 'text-red-500 drop-shadow-[0_0_8px_rgba(239,68,68,0.85)]'
    : isTek
    ? 'text-sky-300'
    : isUnconscious
    ? 'text-fuchsia-300'
    : isDeadDino
    ? 'text-slate-300'
    : targetDino.behavior === 'aggressive'
    ? 'text-rose-300'
    : 'text-amber-200';

  const borderColor = isTamed
    ? 'border-emerald-400/50'
    : isUnclaimed
    ? 'border-amber-400/80 shadow-[0_0_16px_rgba(251,191,36,0.3)]'
    : isAlpha
    ? 'border-red-500/95 shadow-[0_0_22px_rgba(239,68,68,0.5)]'
    : isTek
    ? 'border-sky-400/70'
    : isUnconscious
    ? 'border-fuchsia-400/55'
    : 'border-white/20';

  return (
    <div
      style={
        isCompactMobile
          ? { top: 'calc(44px + env(safe-area-inset-top, 0px))' }
          : undefined
      }
      className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-20 select-none ${
        isCompactMobile
          ? 'w-[230px]'
          : 'top-[104px] xl:top-[66px] w-[264px] sm:w-[308px]'
      }`}
    >
      <div
        className={`rounded-2xl border ${borderColor} bg-slate-950/88 backdrop-blur-md shadow-xl ${
          isCompactMobile ? 'p-2' : 'px-3.5 py-2.5'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 min-w-0">
            {isTamed && <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
            {isUnclaimed && !isDeadDino && <Shield className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
            {isAlpha && !isDeadDino && <Flame className="w-3.5 h-3.5 text-rose-500 shrink-0 animate-pulse" />}
            {isTek && !isTamed && !isDeadDino && <Cpu className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
            {isUnconscious && <Moon className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />}
            {isDeadDino && <Skull className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
            <span
              className={`font-extrabold truncate ${nameColor} ${
                isCompactMobile ? 'text-[12px] leading-tight' : 'text-xs sm:text-sm'
              }`}
            >
              {targetDino.displayName} • Cấp {targetDino.level}
            </span>
          </div>
          <span className="text-[10px] font-semibold text-slate-300 shrink-0 tabular-nums">
            {targetDino.distance}m
          </span>
        </div>

        <div
          className={`mt-0.5 flex items-center justify-between gap-1 ${
            isCompactMobile ? 'text-[10px]' : 'text-[10px]'
          }`}
        >
          <span className="font-semibold text-slate-200 truncate">{statusLabel}</span>
          {!isCompactMobile && (
            <div className="flex items-center gap-1 shrink-0">
              {targetDino.rarity === 'mythic' && (
                <span className="rounded bg-fuchsia-500/30 border border-fuchsia-400/50 px-1.5 py-0.5 text-[9px] font-bold text-fuchsia-200">
                  {RARITY_LABELS.mythic}
                </span>
              )}
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-slate-300">
                {sizeLabel}
              </span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-slate-300">
                {HABITAT_LABELS[targetDino.habitat]}
              </span>
            </div>
          )}
        </div>

        {/* Cảnh báo Phase 3.6, 3.8, Gia súc, Hồi máu tự động, Hiệu ứng Thuần hóa x10 & Thời gian nghỉ tiêu hóa */}
        {(hasBalmX10 ||
          isDigestingPassive ||
          (isTamed && targetDino.isRegeneratingHp) ||
          targetDino.poisonRemaining > 0 ||
          targetDino.aiState === 'torpor_flee' ||
          targetDino.isBolaTrapped ||
          targetDino.bearTrapRemaining > 0 ||
          targetDino.isCurled ||
          targetDino.waterBuffTimer > 0 ||
          (isTamed && targetDino.isForageBagFull) ||
          (isTamed && targetDino.isAutoForaging && !targetDino.isForageBagFull) ||
          (isTamed && targetDino.isAttackingTarget)) &&
          !isDeadDino && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {hasBalmX10 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-500/35 to-yellow-400/30 border border-amber-300/90 px-2 py-0.5 text-[10px] font-extrabold text-amber-100 shadow-[0_0_10px_rgba(251,191,36,0.45)]">
                  ⚡ Hiệu ứng Thuần hóa x10
                </span>
              )}
              {isDigestingPassive && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/25 border border-amber-400/80 px-2 py-0.5 text-[10px] font-extrabold text-amber-100 tabular-nums">
                  ⏳ Đang tiêu hóa... chờ {targetDino.passiveFeedCooldown}s để cho ăn tiếp
                </span>
              )}
              {isTamed && targetDino.isRegeneratingHp && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 border border-emerald-400/75 px-2 py-0.5 text-[10px] font-extrabold text-emerald-200 animate-pulse">
                  <Heart className="w-3 h-3 text-emerald-300 fill-emerald-300" />
                  {targetDino.regenBoosted
                    ? 'Đang hồi máu (+3%/s • Thức ăn)'
                    : 'Đang hồi máu (+1.5%/s)'}
                </span>
              )}
              {isTamed && targetDino.isAttackingTarget && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/30 border border-rose-400/80 px-2 py-0.5 text-[10px] font-extrabold text-rose-100 animate-pulse">
                  <Swords className="w-3 h-3 text-rose-300" />
                  Đang truy đuổi mục tiêu!
                </span>
              )}
              {isTamed && targetDino.isForageBagFull && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/30 border border-amber-400/80 px-2 py-0.5 text-[10px] font-extrabold text-amber-100 animate-pulse">
                  <AlertTriangle className="w-3 h-3 text-amber-300" />
                  Túi đồ đầy — Cần thu hoạch!
                </span>
              )}
              {isTamed && targetDino.isAutoForaging && !targetDino.isForageBagFull && (
                <span className="inline-flex items-center gap-1 rounded-full bg-lime-500/20 border border-lime-400/50 px-2 py-0.5 text-[10px] font-bold text-lime-200">
                  <Sprout className="w-3 h-3 text-lime-300" />
                  {targetDino.isGrazing ? 'Đang ăn bụi quả...' : 'Tự tìm hoa quả'}
                </span>
              )}
              {targetDino.poisonRemaining > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-fuchsia-500/30 to-emerald-500/30 border border-emerald-400/70 px-2 py-0.5 text-[10px] font-extrabold text-emerald-100 animate-pulse">
                  <Sparkles className="w-3 h-3 text-fuchsia-300" />
                  Đang ngấm độc +Torpor ({targetDino.poisonRemaining}s)
                </span>
              )}
              {targetDino.aiState === 'torpor_flee' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/25 border border-amber-400/70 px-2 py-0.5 text-[10px] font-extrabold text-amber-200 animate-pulse">
                  <AlertTriangle className="w-3 h-3 text-amber-300" />
                  Đang hoảng loạn bỏ chạy!
                </span>
              )}
              {targetDino.isBolaTrapped && (
                <span className="inline-flex items-center gap-1 rounded-full bg-yellow-500/25 border border-yellow-400/70 px-2 py-0.5 text-[10px] font-extrabold text-yellow-200">
                  <Lock className="w-3 h-3" />
                  Bị trói: {targetDino.bolaRemaining}s
                </span>
              )}
              {targetDino.bearTrapRemaining > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 border border-rose-400/70 px-2 py-0.5 text-[10px] font-extrabold text-rose-200">
                  <Lock className="w-3 h-3" />
                  Kẹt bẫy gấu: {targetDino.bearTrapRemaining}s
                </span>
              )}
              {targetDino.isCurled && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  <Shield className="w-3 h-3" />
                  Cuộn tròn (+70% kháng ST)
                </span>
              )}
              {targetDino.waterBuffTimer > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/20 border border-cyan-400/40 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                  <Droplets className="w-3 h-3" />
                  Buff Nước +25% ({Math.ceil(targetDino.waterBuffTimer)}s)
                </span>
              )}
            </div>
          )}

        {isDeadDino ? (
          <div className="mt-2 rounded-lg bg-white/5 px-2 py-1 text-[10px] text-amber-200 text-center">
            {targetDino.habitat === 'aquatic'
              ? 'Đánh vào xác để thu Thịt cá, Da thú (& Ngọc trai đen)'
              : 'Đánh vào xác bằng Cuốc/Rìu/Giáo để thu Thịt sống & Da'}
          </div>
        ) : (
          <div className={isCompactMobile ? 'mt-1 space-y-1' : 'mt-2 space-y-1.5'}>
            <div>
              <div className="flex items-center justify-between text-[11px] leading-tight mb-0.5">
                <span className="flex items-center gap-1 text-rose-300 font-semibold">
                  <Heart className="w-3 h-3" />
                  Máu
                </span>
                <span className="text-white font-bold tabular-nums">
                  {targetDino.hp.toLocaleString('vi-VN')}/{targetDino.maxHp.toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    isTamed ? 'bg-emerald-400' : isUnclaimed ? 'bg-amber-400' : 'bg-rose-500'
                  }`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>

            {!isTamed && !isUnclaimed && !isAlpha && targetDino.tameType === 'knockout' && (
              <div>
                <div className="flex items-center justify-between text-[11px] leading-tight mb-0.5">
                  <span className="flex items-center gap-1 text-fuchsia-300 font-semibold">
                    <Sparkles className="w-3 h-3" />
                    Độ mê
                  </span>
                  <span className="text-white font-bold tabular-nums">
                    {targetDino.torpor}/{targetDino.maxTorpor}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-500 to-fuchsia-400 transition-all duration-150"
                    style={{ width: `${torporPct}%` }}
                  />
                </div>
              </div>
            )}

            {((isUnconscious && !isTamed) ||
              (!isTamed &&
                targetDino.tameType === 'passive' &&
                (targetDino.tamingProgress > 0 || targetDino.tamingMultiplier >= 10))) && (
              <div>
                <div className="flex items-center justify-between text-[10px] mb-0.5">
                  <span className="text-emerald-300 font-semibold flex items-center gap-1">
                    <span>Tiến độ thuần hóa</span>
                    {targetDino.tamingMultiplier >= 10 && (
                      <span className="rounded bg-amber-400/25 border border-amber-300/70 px-1 text-[9px] font-extrabold text-amber-200">
                        ⚡x10
                      </span>
                    )}
                  </span>
                  <span className="text-emerald-200 font-bold tabular-nums">
                    {targetDino.tamingProgress}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${
                      targetDino.tamingMultiplier >= 10
                        ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400'
                        : 'bg-gradient-to-r from-emerald-500 to-lime-300'
                    }`}
                    style={{ width: `${targetDino.tamingProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

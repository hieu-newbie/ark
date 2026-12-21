import React from 'react';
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
import { ITEMS } from '../data/items';
import { countItemInList, useGameStore } from '../store/gameStore';
import { DinoSnapshot, ItemId, TamedBehavior } from '../types/game';
import { ItemIcon } from './ItemIcon';

interface DinoModalProps {
  dino: DinoSnapshot;
  onClose: () => void;
  onFeedTame: (dinoId: string) => void;
  onForceNarco: (dinoId: string) => void;
  onForceNarcotic: (dinoId: string) => void;
  onFeedHeal: (dinoId: string) => void;
  onSetBehavior: (dinoId: string, mode: TamedBehavior) => void;
  onToggleAutoForaging: (dinoId: string, enabled: boolean) => void;
  onEquipSaddle: (dinoId: string) => void;
  onMount: (dinoId: string) => void;
  onEquipShoulder: (dinoId: string) => void;
  onCaptureCryopod: (dinoId: string) => void;
  onTransferToDino: (dinoId: string, playerItemUid: string) => void;
  onTransferFromDino: (dinoId: string, dinoItemUid: string) => void;
  onTransferAllFromDino: (dinoId: string) => void;
}

export const DinoModal: React.FC<DinoModalProps> = ({
  dino,
  onClose,
  onFeedTame,
  onForceNarco,
  onForceNarcotic,
  onFeedHeal,
  onSetBehavior,
  onToggleAutoForaging,
  onEquipSaddle,
  onMount,
  onEquipShoulder,
  onCaptureCryopod,
  onTransferToDino,
  onTransferFromDino,
  onTransferAllFromDino,
}) => {
  const playerItems = useGameStore((s) => s.items);
  const cfg = DINO_SPECIES[dino.species];

  const acceptedFoodNames = cfg.acceptedFoods.map((f) => ITEMS[f].name).join(' / ');
  const acceptedFoodOwned = cfg.acceptedFoods.reduce(
    (sum, f) => sum + countItemInList(playerItems, f),
    0
  );
  const narcoOwned = countItemInList(playerItems, 'narcoberry');
  const narcoticOwned = countItemInList(playerItems, 'poison_narcotic');
  const cryopodOwned = countItemInList(playerItems, 'cryopod');
  const saddleDef = dino.saddleItemId ? ITEMS[dino.saddleItemId] : null;
  const saddleOwned = dino.saddleItemId
    ? countItemInList(playerItems, dino.saddleItemId)
    : 0;

  const hpPct = Math.max(0, Math.min(100, (dino.hp / dino.maxHp) * 100));
  const torporPct = Math.max(0, Math.min(100, (dino.torpor / dino.maxTorpor) * 100));
  const staminaPct = Math.max(0, Math.min(100, (dino.stamina / dino.maxStamina) * 100));
  const weightPct = Math.max(0, Math.min(100, (dino.weight / dino.maxWeight) * 100));

  const isUnconscious = dino.aiState === 'unconscious' && !dino.tamed;
  const reductionEntries = Object.entries(cfg.weightReductions) as Array<[ItemId, number]>;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-2.5 sm:p-4 select-none"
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
              ) : (
                <Moon className="w-5 h-5 text-fuchsia-400 shrink-0" />
              )}
              <h2
                className={`text-base sm:text-lg font-extrabold truncate ${
                  dino.tamed ? 'text-emerald-300' : 'text-fuchsia-200'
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
                    : 'bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/40'
                }`}
              >
                {dino.tamed ? 'Đã thuần hóa' : 'Đang bất tỉnh'}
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
                  {dino.hp} / {dino.maxHp}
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
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Tiến độ thuần hóa
                    </span>
                    <span className="font-bold tabular-nums text-emerald-200">
                      {dino.tamingProgress}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-lime-300 transition-all duration-200"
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

          {/* BẢNG THUẦN HÓA (Bất tỉnh) */}
          {isUnconscious && (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={acceptedFoodOwned <= 0}
                onClick={() => onFeedTame(dino.id)}
                className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left transition ${
                  acceptedFoodOwned > 0
                    ? 'border-emerald-400/60 bg-emerald-500/20 hover:bg-emerald-500/30 text-white cursor-pointer active:scale-95'
                    : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ItemIcon itemId={dino.favoriteFood} className="w-5 h-5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold">
                      Cho ăn {acceptedFoodNames} (+{cfg.tamingPerFeed}%)
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Tiêu hao 1 thức ăn yêu thích để tăng tiến độ thuần hóa
                    </div>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-950/70 px-2.5 py-1 text-xs font-bold tabular-nums shrink-0">
                  Có: {acceptedFoodOwned}
                </span>
              </button>

              <button
                type="button"
                disabled={narcoOwned <= 0}
                onClick={() => onForceNarco(dino.id)}
                className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left transition ${
                  narcoOwned > 0
                    ? 'border-fuchsia-400/60 bg-fuchsia-500/20 hover:bg-fuchsia-500/30 text-white cursor-pointer active:scale-95'
                    : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Cherry className="w-5 h-5 text-purple-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold">Ép ăn Quả gây mê (+40 Độ mê)</div>
                    <div className="text-[11px] text-slate-300">
                      Giữ sinh vật tiếp tục ngủ không bị tỉnh dậy
                    </div>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-950/70 px-2.5 py-1 text-xs font-bold tabular-nums shrink-0">
                  Có: {narcoOwned}
                </span>
              </button>

              <button
                type="button"
                disabled={narcoticOwned <= 0}
                onClick={() => onForceNarcotic(dino.id)}
                className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left transition ${
                  narcoticOwned > 0
                    ? 'border-emerald-400/60 bg-gradient-to-r from-fuchsia-500/20 to-emerald-500/20 hover:from-fuchsia-500/30 hover:to-emerald-500/30 text-white cursor-pointer active:scale-95'
                    : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FlaskConical className="w-5 h-5 text-emerald-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold">Ép uống Thuốc độc gây mê (+80 Độ mê)</div>
                    <div className="text-[11px] text-slate-300">
                      Hiệu quả gấp đôi Quả gây mê — giữ quái lớn ngủ an toàn
                    </div>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-950/70 px-2.5 py-1 text-xs font-bold tabular-nums shrink-0">
                  Có: {narcoticOwned}
                </span>
              </button>
            </div>
          )}

          {/* BẢNG QUẢN LÝ THÚ (Đã thuần hóa) */}
          {dino.tamed && (
            <div className="space-y-3">
              {/* 3 Chế độ hành vi AI chuẩn: ⚔️ Tấn công / 🛑 Đứng yên / 👣 Đi theo */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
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
                  onClick={() => onSetBehavior(dino.id, 'tamed_follow')}
                  className={`flex min-h-[46px] items-center justify-center gap-1 rounded-2xl border px-2 py-2 text-xs font-extrabold transition cursor-pointer active:scale-95 ${
                    dino.tamedBehavior === 'tamed_follow'
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 shadow-[0_0_12px_rgba(52,211,153,0.25)]'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span>👣 Đi theo</span>
                </button>
              </div>

              {dino.tamedBehavior === 'tamed_attack' && (
                <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-200">
                  Hộ vệ quanh bạn (~4–5m) • Chỉ truy đuổi thú hoang bạn nhắm tâm (&le;25m) hoặc vừa đánh trúng (10s), tự ngừng khi mục tiêu ngất/chết/quá 40m.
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

              {/* Nút Hồi máu cho thú */}
              <button
                type="button"
                disabled={acceptedFoodOwned <= 0 || dino.hp >= dino.maxHp}
                onClick={() => onFeedHeal(dino.id)}
                className={`flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-bold transition ${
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
                ) : (
                  <button
                    type="button"
                    disabled={saddleOwned <= 0}
                    onClick={() => onEquipSaddle(dino.id)}
                    className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left transition ${
                      saddleOwned > 0
                        ? 'border-amber-400/70 bg-amber-500/25 hover:bg-amber-500/35 text-amber-100 cursor-pointer active:scale-95'
                        : 'border-white/10 bg-white/5 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Shield className="w-5 h-5 text-amber-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-bold">Lắp {saddleDef.name}</div>
                        <div className="text-[11px] text-slate-300">
                          {saddleOwned > 0
                            ? 'Bấm để lắp yên đa năng và mở khóa khả năng cưỡi'
                            : `Cần ${saddleDef.name} (Chế tạo ở Tab Chế tạo)`}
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
                      {playerItems.map((it) => (
                        <button
                          key={it.uid}
                          type="button"
                          onClick={() => onTransferToDino(dino.id, it.uid)}
                          className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-emerald-500/20 hover:border-emerald-400/40 px-2 py-1 text-[11px] font-semibold text-slate-100 transition cursor-pointer"
                        >
                          <ItemIcon itemId={it.itemId} className="w-3.5 h-3.5" />
                          <span>{ITEMS[it.itemId].shortName}</span>
                          <span className="text-slate-400 tabular-nums">x{it.quantity}</span>
                        </button>
                      ))}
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
                        {dino.inventory.map((it) => (
                          <button
                            key={it.uid}
                            type="button"
                            onClick={() => onTransferFromDino(dino.id, it.uid)}
                            className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 hover:bg-sky-500/20 px-2 py-1 text-[11px] font-semibold text-emerald-100 transition cursor-pointer active:scale-95"
                          >
                            <ItemIcon itemId={it.itemId} className="w-3.5 h-3.5" />
                            <span>{ITEMS[it.itemId].shortName}</span>
                            <span className="text-emerald-300 tabular-nums">x{it.quantity}</span>
                          </button>
                        ))}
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

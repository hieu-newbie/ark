import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  BedDouble,
  Box,
  CheckCircle2,
  Flame,
  Hammer,
  MapPin,
  Package,
  Power,
  Trash2,
  X,
} from 'lucide-react';
import { getItemObtainHint, ITEMS } from '../data/items';
import { getStationCraftableRecipes } from '../game/BuildingManager';
import {
  countItemInList,
  getItemSpoilTime,
  getMaxCraftableCount,
  useGameStore,
} from '../store/gameStore';
import { InventoryItem, ItemId, StationSnapshot } from '../types/game';
import { ItemIcon } from './ItemIcon';

interface StationModalProps {
  station: StationSnapshot;
  onClose: () => void;
  onToggleFire: (buildingId: string) => void;
  onTransferToStation: (buildingId: string, playerItemUid: string, amount?: number) => void;
  onTransferFromStation: (buildingId: string, stationItemUid: string, amount?: number) => void;
  onTakeOutputs: (buildingId: string) => void;
  onSetRespawnBed: (buildingId: string) => void;
  onOpenCrafting: () => void;
  onCraftAtStation: (buildingId: string, recipeId: string, count: number) => void;
  onDismantle: (buildingId: string) => void;
}

export const StationModal: React.FC<StationModalProps> = ({
  station,
  onClose,
  onToggleFire,
  onTransferToStation,
  onTransferFromStation,
  onTakeOutputs,
  onSetRespawnBed,
  onOpenCrafting,
  onCraftAtStation,
  onDismantle,
}) => {
  const playerItems = useGameStore((s) => s.items);
  const playerWater = useGameStore((s) => s.stats.water);
  const unlockedEngrams = useGameStore((s) => s.unlockedEngrams);
  const [selectedIngHint, setSelectedIngHint] = useState<{
    recipeId: string;
    itemId: ItemId;
  } | null>(null);

  const isCampfire = station.kind === 'campfire';
  const isForge = station.kind === 'refining_forge';
  const isBurner = isCampfire || isForge;
  const isBed = station.kind === 'sleeping_bag' || station.kind === 'simple_bed';
  const isCraftingBench =
    station.kind === 'mortar_pestle' ||
    station.kind === 'smithy' ||
    station.kind === 'fabricator';

  const combinedItems = useMemo(
    () => [...station.inventory, ...playerItems],
    [station.inventory, playerItems]
  );

  const stationRecipes = useMemo(
    () => getStationCraftableRecipes(station.kind, unlockedEngrams),
    [station.kind, unlockedEngrams]
  );

  const findPlayerItem = (itemId: ItemId): InventoryItem | undefined =>
    playerItems.find((it) => it.itemId === itemId && it.quantity > 0);

  const woodInPlayer = findPlayerItem('wood');
  const rawMeatInPlayer = findPlayerItem('raw_meat') ?? findPlayerItem('raw_fish');

  const countInStation = (itemId: ItemId): number =>
    station.inventory
      .filter((it) => it.itemId === itemId)
      .reduce((acc, it) => acc + it.quantity, 0);

  const stationWood = countInStation('wood');
  const stationRaw = countInStation('raw_meat') + countInStation('raw_fish');
  const readyOutputs = isCampfire
    ? countInStation('cooked_meat') + countInStation('charcoal')
    : isForge
    ? countInStation('charcoal')
    : 0;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-2 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-3xl max-h-[92vh] rounded-3xl border border-white/15 bg-slate-900/95 shadow-2xl overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/70 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-2xl border shrink-0 ${
                isBurner
                  ? station.isLit
                    ? 'border-orange-400/70 bg-orange-500/25 text-orange-300'
                    : 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                  : isBed
                  ? 'border-sky-400/50 bg-sky-500/20 text-sky-300'
                  : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {isBurner ? (
                <Flame className={`w-5 h-5 ${station.isLit ? 'animate-pulse' : ''}`} />
              ) : isBed ? (
                <BedDouble className="w-5 h-5" />
              ) : isCraftingBench ? (
                <Hammer className="w-5 h-5" />
              ) : (
                <Box className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                  {station.name}
                </h2>
                {isBurner && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      station.isLit
                        ? 'border-orange-400/70 bg-orange-500/25 text-orange-200'
                        : 'border-white/15 bg-white/5 text-slate-300'
                    }`}
                  >
                    {station.isLit ? 'Đang cháy' : 'Đang tắt'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {ITEMS[station.kind].description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng công trình"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nội dung chính */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3.5">
          {/* Khu vực Lửa trại / Lò nung đá */}
          {isBurner && (
            <div className="rounded-2xl border border-orange-400/35 bg-gradient-to-br from-orange-950/45 to-slate-950/80 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="space-y-0.5">
                  <div className="text-xs sm:text-sm font-bold text-orange-200">
                    {isCampfire
                      ? 'Nướng mỗi 3 giây: 1 Thịt sống / Thịt cá → 1 Thịt chín (+35 Đói, +10 Máu) + Than củi'
                      : 'Đốt mỗi 4 giây: 1 Gỗ → 2 Than củi • Tỏa nhiệt sưởi ấm vùng tuyết'}
                  </div>
                  <div className="text-[11px] text-slate-300 flex flex-wrap gap-3 tabular-nums">
                    <span>
                      Nhiên liệu Gỗ trong lò:{' '}
                      <strong className="text-amber-300">{stationWood}</strong>
                      {station.fuelRemaining > 0 && ` (còn ${Math.ceil(station.fuelRemaining)}s)`}
                    </span>
                    {isCampfire && (
                      <span>
                        Thịt tươi chờ nướng:{' '}
                        <strong className="text-emerald-300">{stationRaw}</strong>
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleFire(station.id)}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-extrabold active:scale-95 transition cursor-pointer ${
                    station.isLit
                      ? 'border-rose-400/70 bg-rose-500/25 hover:bg-rose-500/35 text-rose-100'
                      : 'border-orange-400 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-slate-950 shadow-lg shadow-orange-950/50'
                  }`}
                >
                  <Power className="w-4 h-4" />
                  <span>{station.isLit ? 'Tắt lửa' : 'Đốt lửa'}</span>
                </button>
              </div>

              {/* Thanh tiến trình nướng / nung */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>
                    {station.isLit
                      ? isCampfire
                        ? stationRaw > 0
                          ? 'Đang nướng Thịt chín...'
                          : 'Lửa đang cháy — bỏ thêm Thịt sống / Thịt cá để nướng'
                        : stationWood >= 1
                        ? 'Đang đốt Gỗ tạo Than củi...'
                        : 'Lửa đang cháy — bỏ thêm Gỗ để sản xuất Than củi'
                      : 'Bỏ Gỗ làm nhiên liệu rồi bấm Đốt lửa'}
                  </span>
                  <span className="font-bold tabular-nums text-orange-300">
                    {Math.round(station.processProgress * 100)}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300 transition-all duration-150"
                    style={{ width: `${Math.round(station.processProgress * 100)}%` }}
                  />
                </div>
              </div>

              {/* Nút nạp nguyên liệu nhanh & lấy thành phẩm */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!woodInPlayer}
                  onClick={() =>
                    woodInPlayer &&
                    onTransferToStation(
                      station.id,
                      woodInPlayer.uid,
                      Math.min(5, woodInPlayer.quantity)
                    )
                  }
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    woodInPlayer
                      ? 'border-amber-400/55 bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 cursor-pointer active:scale-95'
                      : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>
                    + Bỏ {woodInPlayer ? Math.min(5, woodInPlayer.quantity) : 0} Gỗ (Nhiên liệu)
                  </span>
                </button>

                {isCampfire && (
                  <button
                    type="button"
                    disabled={!rawMeatInPlayer}
                    onClick={() =>
                      rawMeatInPlayer &&
                      onTransferToStation(
                        station.id,
                        rawMeatInPlayer.uid,
                        Math.min(5, rawMeatInPlayer.quantity)
                      )
                    }
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      rawMeatInPlayer
                        ? 'border-rose-400/55 bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 cursor-pointer active:scale-95'
                        : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                    <span>
                      + Bỏ {rawMeatInPlayer ? Math.min(5, rawMeatInPlayer.quantity) : 0}{' '}
                      {rawMeatInPlayer ? ITEMS[rawMeatInPlayer.itemId].name : 'Thịt sống'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={readyOutputs <= 0}
                  onClick={() => onTakeOutputs(station.id)}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    readyOutputs > 0
                      ? 'border-emerald-400/65 bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100 cursor-pointer active:scale-95'
                      : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Lấy thành phẩm ({readyOutputs})</span>
                </button>
              </div>
            </div>
          )}

          {/* Khu vực Túi ngủ / Giường gỗ */}
          {isBed && (
            <div className="rounded-2xl border border-sky-400/35 bg-sky-950/35 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-sky-200">
                  <MapPin className="w-4 h-4 text-sky-300" />
                  <span>
                    Tọa độ hồi sinh: X {Math.round(station.position.x)} • Z{' '}
                    {Math.round(station.position.z)}
                  </span>
                </div>
                {station.isRespawnPoint && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Điểm hồi sinh đang chọn
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {station.kind === 'sleeping_bag'
                  ? 'Túi ngủ là điểm hồi sinh dùng 1 lần (biến mất sau khi bạn hồi sinh tại đây). Vị trí được đánh dấu bằng biểu tượng Giường màu xanh trên Bản đồ Toàn đảo [M].'
                  : 'Giường gỗ là điểm hồi sinh cố định vĩnh viễn. Khi gục ngã, bạn có thể chọn "Hồi sinh tại Giường" để quay thẳng về căn cứ!'}
              </p>

              <button
                type="button"
                onClick={() => onSetRespawnBed(station.id)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-sky-400/70 bg-sky-500/25 hover:bg-sky-500/35 px-4 py-2 text-xs sm:text-sm font-extrabold text-sky-100 active:scale-95 transition cursor-pointer"
              >
                <BedDouble className="w-4 h-4" />
                <span>
                  {station.isRespawnPoint
                    ? 'Đang là Điểm hồi sinh chính'
                    : 'Đặt làm Điểm hồi sinh chính'}
                </span>
              </button>
            </div>
          )}

          {/* Khu vực bàn chế tạo & công thức trực tiếp tại trạm (dùng nguyên liệu từ kho trạm + túi đồ) */}
          {(isCraftingBench || (isBurner && stationRecipes.length > 0)) && (
            <div className="rounded-2xl border border-emerald-400/35 bg-emerald-950/25 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="text-xs sm:text-sm text-emerald-100">
                  <div className="font-bold">
                    Chế tạo trực tiếp tại {station.name} ({stationRecipes.length} công thức đã mở)
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    Ưu tiên dùng nguyên liệu trong kho {station.name}, phần thiếu tự lấy từ túi đồ của bạn.
                  </div>
                </div>
                {isCraftingBench && (
                  <button
                    type="button"
                    onClick={onOpenCrafting}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-400/60 bg-emerald-500/20 hover:bg-emerald-500/35 px-3 py-1.5 text-xs font-extrabold text-emerald-100 active:scale-95 transition cursor-pointer shrink-0"
                  >
                    <Hammer className="w-4 h-4" />
                    <span>Tất cả công thức</span>
                  </button>
                )}
              </div>

              {stationRecipes.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[260px] overflow-y-auto pr-1">
                  {stationRecipes.map((recipe) => {
                    const outDef = ITEMS[recipe.outputItemId];
                    const maxCraftable = getMaxCraftableCount(recipe, combinedItems, playerWater);
                    const canCraft1 = maxCraftable >= 1;
                    const batchCount = maxCraftable >= 2 ? Math.min(10, maxCraftable) : 10;
                    const canCraftBatch = maxCraftable >= 2;

                    return (
                      <div
                        key={recipe.id}
                        className="flex flex-col justify-between gap-2.5 rounded-xl border border-white/10 bg-slate-950/70 p-2.5"
                      >
                        <div>
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5">
                              <ItemIcon itemId={recipe.outputItemId} className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-white truncate">
                                  {outDef.name}
                                </span>
                                {recipe.outputQuantity > 1 && (
                                  <span className="rounded bg-sky-500/25 px-1 py-0.5 text-[9px] font-bold text-sky-200">
                                    x{recipe.outputQuantity}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-emerald-300">
                                +{recipe.xpReward} XP
                              </div>
                            </div>
                          </div>

                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {recipe.ingredients.map((ing) => {
                              const owned = countItemInList(combinedItems, ing.itemId);
                              const altOwned = ing.altItemId
                                ? countItemInList(combinedItems, ing.altItemId)
                                : 0;
                              const enough =
                                owned >= ing.amount ||
                                (Boolean(ing.altItemId && ing.altAmount) &&
                                  altOwned >= ing.altAmount!);
                              const isPicked =
                                selectedIngHint?.recipeId === recipe.id &&
                                selectedIngHint.itemId === ing.itemId;
                              return (
                                <button
                                  key={ing.itemId}
                                  type="button"
                                  title={`${ITEMS[ing.itemId].name} — ${getItemObtainHint(ing.itemId)}`}
                                  onClick={() =>
                                    setSelectedIngHint(
                                      isPicked
                                        ? null
                                        : { recipeId: recipe.id, itemId: ing.itemId }
                                    )
                                  }
                                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums cursor-pointer transition ${
                                    enough
                                      ? 'border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200'
                                      : 'border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200'
                                  } ${isPicked ? 'ring-1 ring-amber-300' : ''}`}
                                >
                                  <ItemIcon itemId={ing.itemId} className="w-3 h-3 shrink-0" />
                                  <span>
                                    {ITEMS[ing.itemId].shortName}: {owned}/{ing.amount}
                                    {ing.altItemId && ing.altAmount
                                      ? ` | ${ITEMS[ing.altItemId].shortName}: ${altOwned}/${ing.altAmount}`
                                      : ''}
                                  </span>
                                </button>
                              );
                            })}
                            {recipe.waterCost && (
                              <span
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                                  playerWater >= recipe.waterCost
                                    ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                                    : 'border-rose-400/35 bg-rose-500/15 text-rose-200'
                                }`}
                              >
                                💧 {Math.floor(playerWater)}/{recipe.waterCost}
                              </span>
                            )}
                          </div>

                          {selectedIngHint?.recipeId === recipe.id && (
                            <div className="mt-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-100 leading-snug">
                              <span className="font-bold text-amber-200">
                                {ITEMS[selectedIngHint.itemId].name}:{' '}
                              </span>
                              {getItemObtainHint(selectedIngHint.itemId)}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!canCraft1}
                            onClick={() => onCraftAtStation(station.id, recipe.id, 1)}
                            className={`flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                              canCraft1
                                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer active:scale-95'
                                : 'bg-white/10 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <Hammer className="w-3.5 h-3.5 shrink-0" />
                            <span>Chế tạo</span>
                          </button>

                          <button
                            type="button"
                            disabled={!canCraftBatch}
                            onClick={() => onCraftAtStation(station.id, recipe.id, batchCount)}
                            className={`flex min-h-[38px] items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs font-extrabold transition shrink-0 ${
                              canCraftBatch
                                ? 'border-cyan-300/60 bg-cyan-400 hover:bg-cyan-300 text-slate-950 cursor-pointer active:scale-95'
                                : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed opacity-60'
                            }`}
                          >
                            <span>Chế tạo x{batchCount}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Chuyển đồ 2 chiều giữa Kho công trình (Rương 20 ô / Lửa trại / Lò nung) và Túi đồ nhân vật */}
          {station.maxSlots > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Kho công trình */}
              <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-3 flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                    <Box className="w-4 h-4 text-amber-300" />
                    <span>
                      Kho {station.name} ({station.inventory.length}/{station.maxSlots} ô)
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400">Bấm để lấy về túi</span>
                </div>

                {station.inventory.length === 0 ? (
                  <div className="flex-1 min-h-[140px] flex items-center justify-center rounded-xl border border-dashed border-white/10 text-xs text-slate-500 text-center p-4">
                    Kho đang trống. Chọn vật phẩm từ Túi đồ bên cạnh để cất vào đây.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5 max-h-[260px] overflow-y-auto pr-1">
                    {station.inventory.map((it) => {
                      const def = ITEMS[it.itemId];
                      const stationSpoilMult = station.kind === 'storage_box' ? 2.0 : 1.0;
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
                        spoilRem !== null
                          ? Math.max(1, Math.ceil(spoilRem * stationSpoilMult))
                          : null;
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
                              ? `${def.name} • ⏳ Bị thối sau: ${spoilSec}s`
                              : def.name
                          }
                          onClick={() => onTransferFromStation(station.id, it.uid)}
                          className="relative overflow-hidden flex min-h-[48px] items-center gap-2 rounded-xl border border-amber-400/25 bg-white/5 hover:bg-amber-500/15 px-2.5 py-1.5 text-left transition active:scale-95 cursor-pointer"
                        >
                          <ItemIcon itemId={it.itemId} className="w-5 h-5 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-white truncate">
                              {it.cryoData ? `Cryo: ${it.cryoData.displayName}` : def.name}
                            </div>
                            <div className="text-[10px] text-slate-300 flex items-center gap-1.5 tabular-nums">
                              <span>x{it.quantity}</span>
                              {spoilSec !== null && (
                                <span
                                  className={
                                    spoilPct !== null && spoilPct <= 25
                                      ? 'text-rose-300 font-bold'
                                      : 'text-amber-300'
                                  }
                                >
                                  ⏳ {spoilSec}s
                                </span>
                              )}
                            </div>
                          </div>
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

              {/* Túi đồ nhân vật */}
              <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-3 flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-200">
                    <ArrowLeftRight className="w-4 h-4 text-emerald-300" />
                    <span>Túi đồ của bạn ({playerItems.length})</span>
                  </div>
                  <span className="text-[10px] text-slate-400">Bấm để chuyển vào kho</span>
                </div>

                {playerItems.length === 0 ? (
                  <div className="flex-1 min-h-[140px] flex items-center justify-center rounded-xl border border-dashed border-white/10 text-xs text-slate-500 text-center p-4">
                    Túi đồ của bạn đang trống.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-1.5 max-h-[260px] overflow-y-auto pr-1">
                    {playerItems.map((it) => {
                      const def = ITEMS[it.itemId];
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
                        <div
                          key={it.uid}
                          title={
                            spoilSec !== null
                              ? `${def.name} • ⏳ Bị thối sau: ${spoilSec}s`
                              : def.name
                          }
                          className="relative overflow-hidden flex min-h-[46px] items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <ItemIcon itemId={it.itemId} className="w-5 h-5 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {it.cryoData ? `Cryo: ${it.cryoData.displayName}` : def.name}
                              </div>
                              <div className="text-[10px] text-slate-400 flex items-center gap-1.5 tabular-nums">
                                <span>SL: {it.quantity}</span>
                                {spoilSec !== null && (
                                  <span
                                    className={
                                      spoilPct !== null && spoilPct <= 25
                                        ? 'text-rose-300 font-bold'
                                        : 'text-amber-300'
                                    }
                                  >
                                    ⏳ {spoilSec}s
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          {spoilPct !== null && (
                            <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/15">
                              <div
                                className={`h-full transition-all duration-300 ${spoilBarColor}`}
                                style={{ width: `${spoilPct}%` }}
                              />
                            </div>
                          )}

                          <div className="flex items-center gap-1 shrink-0">
                            {def.stackable && it.quantity > 1 && (
                              <button
                                type="button"
                                onClick={() => onTransferToStation(station.id, it.uid, 1)}
                                className="min-h-[36px] rounded-lg border border-white/15 bg-white/10 hover:bg-white/20 px-2 py-1 text-[11px] font-bold text-slate-200 active:scale-95 transition cursor-pointer"
                              >
                                +1
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onTransferToStation(station.id, it.uid)}
                              className="min-h-[36px] rounded-lg border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-500/35 px-2.5 py-1 text-[11px] font-bold text-emerald-100 active:scale-95 transition cursor-pointer"
                            >
                              {it.quantity > 1 ? 'Cất hết' : 'Cất vào'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer: Phá dỡ hoàn 50% nguyên liệu */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-950/70 px-4 py-2.5">
          <button
            type="button"
            onClick={() => onDismantle(station.id)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-500/15 hover:bg-rose-500/25 px-3.5 py-2 text-xs font-bold text-rose-200 active:scale-95 transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Phá dỡ (+50% nguyên liệu)</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 px-4 py-2 text-xs sm:text-sm font-bold text-white active:scale-95 transition cursor-pointer"
          >
            <span>Đóng</span>
          </button>
        </div>
      </div>
    </div>
  );
};

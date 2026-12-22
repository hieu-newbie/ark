import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Backpack,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Droplets,
  Flame,
  Footprints,
  Hammer,
  Heart,
  Lock,
  Plus,
  Scale,
  Search,
  Shield,
  ShieldCheck,
  Swords,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  DIET_LABELS,
  DINO_SPECIES_LIST,
  HABITAT_LABELS,
  RARITY_LABELS,
} from '../data/dinos';
import { getItemObtainHint, isArmorItem, isEquippableOnHotbar, ITEMS } from '../data/items';
import { ENGRAM_CATEGORY_LABELS, ENGRAMS, RECIPES } from '../data/recipes';
import { BIOME_CONFIGS } from '../game/BiomeSystem';
import {
  countItemInList,
  getItemSpoilTime,
  getMaxCraftableCount,
  HOTBAR_SIZE,
  MAX_INVENTORY_SLOTS,
  MAX_LEVEL,
  useGameStore,
} from '../store/gameStore';
import {
  ArmorSlot,
  CreatureCategory,
  DinoSpecies,
  EngramCategory,
  ItemId,
  RifleAmmoKey,
} from '../types/game';
import { ItemIcon } from './ItemIcon';

type ModalTab = 'inventory' | 'crafting' | 'engrams' | 'dinodex';
type DexFilter = 'all' | CreatureCategory;
type EngramFilter = 'all' | EngramCategory;
type EngramLevelBand = 'all' | '1-25' | '26-50' | '51-100';

interface InventoryModalProps {
  onClose: () => void;
  initialTab?: ModalTab;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  onClose,
  initialTab = 'inventory',
}) => {
  const items = useGameStore((s) => s.items);
  const equippedArmor = useGameStore((s) => s.equippedArmor);
  const hotbar = useGameStore((s) => s.hotbar);
  const stats = useGameStore((s) => s.stats);
  const level = useGameStore((s) => s.level);
  const xp = useGameStore((s) => s.xp);
  const nextLevelXp = useGameStore((s) => s.nextLevelXp);
  const statPoints = useGameStore((s) => s.statPoints);
  const engramPoints = useGameStore((s) => s.engramPoints);
  const unlockedEngrams = useGameStore((s) => s.unlockedEngrams);
  const discoveredSpecies = useGameStore((s) => s.discoveredSpecies);
  const tamedSpecies = useGameStore((s) => s.tamedSpecies);
  const shoulderPetName = useGameStore((s) => s.shoulderPetName);
  const getPlayerWeight = useGameStore((s) => s.getPlayerWeight);
  const getArmorSummary = useGameStore((s) => s.getArmorSummary);

  const assignToHotbar = useGameStore((s) => s.assignToHotbar);
  const clearHotbarSlot = useGameStore((s) => s.clearHotbarSlot);
  const useItemByUid = useGameStore((s) => s.useItemByUid);
  const useItemBatchByUid = useGameStore((s) => s.useItemBatchByUid);
  const equipArmorByUid = useGameStore((s) => s.equipArmorByUid);
  const unequipArmorSlot = useGameStore((s) => s.unequipArmorSlot);
  const dropItemByUid = useGameStore((s) => s.dropItemByUid);
  const preferredArrow = useGameStore((s) => s.preferredArrow);
  const setPreferredArrow = useGameStore((s) => s.setPreferredArrow);
  const preferredRifleAmmo = useGameStore((s) => s.preferredRifleAmmo);
  const setPreferredRifleAmmo = useGameStore((s) => s.setPreferredRifleAmmo);
  const spendStatPoint = useGameStore((s) => s.spendStatPoint);
  const unlockEngram = useGameStore((s) => s.unlockEngram);
  const craftItemBatch = useGameStore((s) => s.craftItemBatch);

  const [activeTab, setActiveTab] = useState<ModalTab>(initialTab);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [craftQuery, setCraftQuery] = useState('');
  const [craftIngHint, setCraftIngHint] = useState<{ recipeId: string; itemId: ItemId } | null>(
    null
  );
  const [engramFilter, setEngramFilter] = useState<EngramFilter>('all');
  const [engramLevelBand, setEngramLevelBand] = useState<EngramLevelBand>('all');
  const [dexQuery, setDexQuery] = useState('');
  const [dexFilter, setDexFilter] = useState<DexFilter>('all');
  const [selectedDexSpecies, setSelectedDexSpecies] = useState<DinoSpecies | null>(null);

  const [craftingRecipeId, setCraftingRecipeId] = useState<string | null>(null);
  const [craftingBatchCount, setCraftingBatchCount] = useState<number>(1);
  const [craftProgress, setCraftProgress] = useState(0);
  const craftTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (craftTimerRef.current !== null) {
        window.clearInterval(craftTimerRef.current);
      }
    };
  }, []);

  const selectedItem = useMemo(
    () => items.find((it) => it.uid === selectedUid) ?? null,
    [items, selectedUid]
  );

  const unlockedRecipes = useMemo(
    () => RECIPES.filter((r) => unlockedEngrams.includes(r.engramId)),
    [unlockedEngrams]
  );

  const filteredUnlockedRecipes = useMemo(() => {
    const q = craftQuery.trim().toLowerCase();
    if (!q) return unlockedRecipes;
    return unlockedRecipes.filter((r) => {
      const def = ITEMS[r.outputItemId];
      return (
        def.name.toLowerCase().includes(q) ||
        def.description.toLowerCase().includes(q)
      );
    });
  }, [craftQuery, unlockedRecipes]);

  const filteredEngrams = useMemo(() => {
    return ENGRAMS.filter((e) => {
      if (engramFilter !== 'all' && e.category !== engramFilter) return false;
      if (engramLevelBand === '1-25') return e.requiredLevel <= 25;
      if (engramLevelBand === '26-50') return e.requiredLevel >= 26 && e.requiredLevel <= 50;
      if (engramLevelBand === '51-100') return e.requiredLevel >= 51;
      return true;
    }).sort((a, b) => a.requiredLevel - b.requiredLevel);
  }, [engramFilter, engramLevelBand]);

  const filteredDexCreatures = useMemo(() => {
    const q = dexQuery.trim().toLowerCase();
    return DINO_SPECIES_LIST.filter((c) => {
      if (dexFilter !== 'all') {
        if (dexFilter === 'shoulder_pet') {
          if (c.category !== 'shoulder_pet' && !c.isShoulderPet) return false;
        } else if (c.category !== dexFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        c.specialAbility.toLowerCase().includes(q) ||
        c.biomes.some((b) => BIOME_CONFIGS[b].name.toLowerCase().includes(q))
      );
    });
  }, [dexFilter, dexQuery]);

  const handleStartCraft = (recipeId: string, craftTimeMs: number, count = 1) => {
    if (craftingRecipeId || count <= 0) return;
    const durationMs = count > 1 ? Math.min(1250, Math.round(craftTimeMs * 1.25)) : craftTimeMs;
    setCraftingRecipeId(recipeId);
    setCraftingBatchCount(count);
    setCraftProgress(0);

    const startTime = performance.now();
    craftTimerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - startTime;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setCraftProgress(pct);

      if (elapsed >= durationMs) {
        if (craftTimerRef.current !== null) {
          window.clearInterval(craftTimerRef.current);
          craftTimerRef.current = null;
        }
        craftItemBatch(recipeId, count);
        setCraftingRecipeId(null);
        setCraftingBatchCount(1);
        setCraftProgress(0);
      }
    }, 35);
  };

  const xpPct = level >= MAX_LEVEL ? 100 : Math.min(100, Math.round((xp / nextLevelXp) * 100));
  const currentWeight = getPlayerWeight();
  const armorSummary = getArmorSummary();
  const armorDamageReductionPct =
    armorSummary.totalArmor > 0
      ? Math.round((1 - 100 / (100 + armorSummary.totalArmor * 1.5)) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-2 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-4xl max-h-[92vh] rounded-3xl border border-white/15 bg-slate-900/92 shadow-2xl shadow-black/70 overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/60 px-3.5 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-xs sm:text-sm font-bold text-emerald-300">
              <Award className="w-4 h-4 shrink-0" />
              <span>
                Cấp {level}/{MAX_LEVEL}
              </span>
            </div>

            <div className="w-28 sm:w-40">
              <div className="flex justify-between text-[10px] text-slate-300 mb-0.5 tabular-nums">
                <span>Kinh nghiệm</span>
                <span>
                  {level >= MAX_LEVEL
                    ? 'MAX LEVEL'
                    : `${xp.toLocaleString('vi-VN')}/${nextLevelXp.toLocaleString('vi-VN')} XP`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-300 transition-all duration-200"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] font-semibold">
              <span
                className={`rounded-lg border px-2 py-1 tabular-nums ${
                  statPoints > 0
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                Chỉ số: {statPoints}
              </span>
              <span
                className={`rounded-lg border px-2 py-1 tabular-nums ${
                  engramPoints > 0
                    ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                    : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                Engram: {engramPoints}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng túi đồ"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4 Tab chuyển đổi: Túi đồ | Chế tạo | Engram | Bách khoa */}
        <div className="grid grid-cols-4 gap-1.5 border-b border-white/10 bg-slate-950/35 px-2.5 py-2 sm:px-5">
          {(
            [
              {
                id: 'inventory',
                label: 'Túi đồ',
                icon: Backpack,
                badge: statPoints > 0 ? `+${statPoints}` : undefined,
              },
              {
                id: 'crafting',
                label: 'Chế tạo',
                icon: Hammer,
                badge: `${unlockedRecipes.length}`,
              },
              {
                id: 'engrams',
                label: 'Engram',
                icon: BookOpen,
                badge: engramPoints > 0 ? `${engramPoints}đ` : undefined,
              },
              {
                id: 'dinodex',
                label: 'Bách khoa',
                icon: Compass,
                badge: `${tamedSpecies.length}/${DINO_SPECIES_LIST.length}`,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-1.5 sm:px-2 py-2 text-[11px] sm:text-sm font-bold transition cursor-pointer ${
                  active
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
                {tab.badge && (
                  <span className="hidden sm:inline-block rounded-full bg-amber-400/25 border border-amber-300/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Nội dung Tab */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5">
          {/* TAB 1: TÚI ĐỒ & CHỈ SỐ */}
          {activeTab === 'inventory' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 flex flex-col gap-3 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="font-semibold uppercase tracking-wider">
                    Vật phẩm đang có ({items.length}/{MAX_INVENTORY_SLOTS})
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      currentWeight > stats.maxWeight ? 'text-rose-400' : 'text-sky-300'
                    }`}
                  >
                    Trọng lượng: {currentWeight}/{stats.maxWeight}
                    {shoulderPetName ? ' (Mèo -50%)' : ''}
                  </span>
                </div>

                {items.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/15 bg-slate-950/40 p-8 text-center text-sm text-slate-400">
                    Túi đồ đang trống. Hãy chặt cây, đập đá, đào quặng kim loại hoặc bắt cá ven biển!
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                    {items.map((item) => {
                      const def = ITEMS[item.itemId];
                      const isSel = selectedUid === item.uid;
                      const hotbarIdx = hotbar.indexOf(item.uid);
                      const durPct =
                        item.durability !== undefined && item.maxDurability
                          ? Math.round((item.durability / item.maxDurability) * 100)
                          : null;
                      const spoilMax = getItemSpoilTime(item.itemId);
                      const spoilRem =
                        spoilMax !== undefined
                          ? Math.max(0, Math.min(spoilMax, item.spoilRemaining ?? spoilMax))
                          : null;
                      const spoilPct =
                        spoilMax && spoilRem !== null
                          ? Math.max(0, Math.min(100, (spoilRem / spoilMax) * 100))
                          : null;
                      const spoilBarColor =
                        spoilPct === null
                          ? ''
                          : spoilPct > 55
                          ? 'bg-emerald-400'
                          : spoilPct > 25
                          ? 'bg-amber-400'
                          : 'bg-rose-500';
                      const spoilSecsDisplay =
                        spoilRem !== null ? Math.max(1, Math.ceil(spoilRem)) : null;

                      return (
                        <button
                          key={item.uid}
                          type="button"
                          onClick={() => setSelectedUid(isSel ? null : item.uid)}
                          title={
                            spoilSecsDisplay !== null
                              ? `${def.name} • ⏳ Bị thối sau: ${spoilSecsDisplay}s`
                              : def.name
                          }
                          className={`relative overflow-hidden flex min-h-[76px] flex-col items-center justify-center rounded-2xl border p-2 text-center transition cursor-pointer active:scale-95 ${
                            isSel
                              ? 'border-emerald-400 bg-emerald-500/20 shadow-md shadow-emerald-950/50'
                              : 'border-white/10 bg-slate-950/55 hover:border-white/25 hover:bg-slate-800/60'
                          }`}
                        >
                          {hotbarIdx !== -1 && (
                            <span className="absolute top-1 left-1 rounded bg-sky-500/30 border border-sky-400/40 px-1 text-[9px] font-bold text-sky-200">
                              H{hotbarIdx + 1}
                            </span>
                          )}

                          <ItemIcon itemId={item.itemId} className="w-6 h-6" />
                          <span className="mt-1 w-full truncate text-[11px] font-semibold text-slate-100">
                            {item.cryoData ? item.cryoData.displayName : def.name}
                          </span>

                          {item.cryoData ? (
                            <span className="mt-0.5 rounded bg-emerald-500/25 px-1 text-[9px] font-bold text-emerald-200 tabular-nums">
                              Lv {item.cryoData.level} • {item.cryoData.hp} HP
                            </span>
                          ) : def.category === 'armor' && def.armor ? (
                            <span className="mt-0.5 rounded bg-sky-500/20 px-1 text-[9px] font-bold text-sky-200 tabular-nums">
                              +{def.armor} Giáp
                            </span>
                          ) : def.isWaterContainer ? (
                            <span className="mt-0.5 inline-flex items-center gap-0.5 rounded bg-cyan-500/20 px-1 text-[9px] font-bold text-cyan-200 tabular-nums">
                              <Droplets className="w-2.5 h-2.5" />
                              {item.durability ?? 0}/{item.maxDurability ?? 1}
                            </span>
                          ) : def.stackable ? (
                            <div className="flex flex-col items-center">
                              <span className="text-[10px] font-bold text-slate-300 tabular-nums">
                                x{item.quantity}
                              </span>
                              {spoilSecsDisplay !== null && (
                                <span
                                  className={`mt-0.5 rounded px-1 text-[9px] font-bold tabular-nums ${
                                    spoilPct !== null && spoilPct <= 25
                                      ? 'bg-rose-500/30 text-rose-200 animate-pulse'
                                      : spoilPct !== null && spoilPct <= 55
                                      ? 'bg-amber-500/25 text-amber-200'
                                      : 'bg-emerald-500/20 text-emerald-200'
                                  }`}
                                >
                                  ⏳ {spoilSecsDisplay}s
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="mt-1 w-full">
                              <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                                <div
                                  className="h-full rounded-full bg-emerald-400"
                                  style={{ width: `${durPct ?? 100}%` }}
                                />
                              </div>
                              <div className="text-[9px] text-slate-400 tabular-nums mt-0.5">
                                {item.durability !== undefined
                                  ? `${item.durability}/${item.maxDurability}`
                                  : `${def.weight}kg`}
                              </div>
                            </div>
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

                {selectedItem && (
                  <div className="rounded-2xl border border-emerald-400/35 bg-slate-950/75 p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 border border-white/10">
                          <ItemIcon itemId={selectedItem.itemId} className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
                            <span>
                              {selectedItem.cryoData
                                ? `Cryopod: ${selectedItem.cryoData.displayName} (Cấp ${selectedItem.cryoData.level})`
                                : ITEMS[selectedItem.itemId].name}
                            </span>
                            <span className="text-[11px] font-semibold text-sky-300">
                              {(ITEMS[selectedItem.itemId].weight * selectedItem.quantity).toFixed(1)}kg
                            </span>
                            {selectedItem.cryoData && (
                              <span className="text-xs font-bold text-emerald-300">
                                HP: {selectedItem.cryoData.hp}/{selectedItem.cryoData.maxHp} •{' '}
                                {selectedItem.cryoData.hasSaddle ? 'Đã lắp Yên' : 'Chưa có Yên'}
                              </span>
                            )}
                            {ITEMS[selectedItem.itemId].armor && (
                              <span className="text-xs font-bold text-sky-300">
                                +{ITEMS[selectedItem.itemId].armor} Giáp
                              </span>
                            )}
                            {selectedItem.durability !== undefined && (
                              <span className="text-xs font-medium text-emerald-300">
                                {ITEMS[selectedItem.itemId].isWaterContainer
                                  ? `Lượt uống: ${selectedItem.durability}/${selectedItem.maxDurability}`
                                  : `Độ bền: ${selectedItem.durability}/${selectedItem.maxDurability}`}
                              </span>
                            )}
                            {(() => {
                              const selSpoilMax = getItemSpoilTime(selectedItem.itemId);
                              if (selSpoilMax === undefined) return null;
                              const selRem = Math.max(
                                0,
                                Math.min(selSpoilMax, selectedItem.spoilRemaining ?? selSpoilMax)
                              );
                              const selPct = (selRem / selSpoilMax) * 100;
                              const selSec = Math.max(1, Math.ceil(selRem));
                              return (
                                <span
                                  className={`text-xs font-bold tabular-nums ${
                                    selPct <= 25
                                      ? 'text-rose-300'
                                      : selPct <= 55
                                      ? 'text-amber-300'
                                      : 'text-emerald-300'
                                  }`}
                                >
                                  ⏳ Bị thối sau: {selSec}s → Thịt thối
                                </span>
                              );
                            })()}
                          </div>
                          <p className="text-xs text-slate-300 leading-snug">
                            {ITEMS[selectedItem.itemId].description}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                        Gắn vào thanh Hotbar:
                      </div>
                      <div className="grid grid-cols-6 gap-1.5">
                        {Array.from({ length: HOTBAR_SIZE }).map((_, slotIdx) => {
                          const assignedHere = hotbar[slotIdx] === selectedItem.uid;
                          return (
                            <button
                              key={slotIdx}
                              type="button"
                              onClick={() =>
                                assignedHere
                                  ? clearHotbarSlot(slotIdx)
                                  : assignToHotbar(selectedItem.uid, slotIdx)
                              }
                              className={`min-h-[44px] rounded-xl border text-xs font-bold transition cursor-pointer active:scale-95 ${
                                assignedHere
                                  ? 'border-sky-400 bg-sky-500/30 text-sky-100'
                                  : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15'
                              }`}
                            >
                              {assignedHere ? `Bỏ Ô ${slotIdx + 1}` : `Ô ${slotIdx + 1}`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {(selectedItem.itemId === 'tranq_arrow' ||
                        selectedItem.itemId === 'stone_arrow') && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreferredArrow(
                              selectedItem.itemId as 'tranq_arrow' | 'stone_arrow'
                            )
                          }
                          className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold transition cursor-pointer active:scale-95 ${
                            preferredArrow === selectedItem.itemId
                              ? 'border border-fuchsia-400/60 bg-fuchsia-500/25 text-fuchsia-100'
                              : 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                          <span>
                            {preferredArrow === selectedItem.itemId
                              ? 'Đang ưu tiên bắn loại tên này'
                              : 'Chọn bắn loại tên này'}
                          </span>
                        </button>
                      )}

                      {(selectedItem.itemId === 'tranq_dart' ||
                        selectedItem.itemId === 'shocking_tranq_dart' ||
                        selectedItem.itemId === 'rifle_ammo') && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreferredRifleAmmo(selectedItem.itemId as RifleAmmoKey)
                          }
                          className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold transition cursor-pointer active:scale-95 ${
                            preferredRifleAmmo === selectedItem.itemId
                              ? 'border border-emerald-400/60 bg-emerald-500/25 text-emerald-100'
                              : 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                          <span>
                            {preferredRifleAmmo === selectedItem.itemId
                              ? 'Đang nạp loại đạn súng này'
                              : 'Chọn nạp loại đạn súng này'}
                          </span>
                        </button>
                      )}

                      {isArmorItem(selectedItem.itemId) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (equipArmorByUid(selectedItem.uid)) {
                              setSelectedUid(null);
                            }
                          }}
                          className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 px-3 py-2 text-xs sm:text-sm font-bold text-slate-950 transition cursor-pointer active:scale-95"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>Mặc Giáp (+{ITEMS[selectedItem.itemId].armor} Giáp)</span>
                        </button>
                      )}

                      {(ITEMS[selectedItem.itemId].category === 'consumable' ||
                        isEquippableOnHotbar(selectedItem.itemId)) &&
                        (() => {
                          const selDef = ITEMS[selectedItem.itemId];
                          const isBatchConsumable =
                            selDef.category === 'consumable' &&
                            selectedItem.itemId !== 'soothing_balm_x10';
                          const availUseQty = selDef.isWaterContainer
                            ? selectedItem.durability ?? 0
                            : selectedItem.quantity;
                          const batchUseCount = Math.min(10, availUseQty);

                          return (
                            <>
                              <button
                                type="button"
                                onClick={() => useItemByUid(selectedItem.uid)}
                                className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 py-2 text-xs sm:text-sm font-bold text-slate-950 transition cursor-pointer active:scale-95"
                              >
                                <Check className="w-4 h-4" />
                                <span>
                                  {selDef.isWaterContainer
                                    ? 'Uống ngay'
                                    : selDef.category === 'consumable'
                                    ? 'Dùng'
                                    : 'Trang bị lên Hotbar'}
                                </span>
                              </button>

                              {isBatchConsumable && availUseQty >= 2 && (
                                <button
                                  type="button"
                                  onClick={() => useItemBatchByUid(selectedItem.uid, batchUseCount)}
                                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-teal-300/60 bg-teal-400 hover:bg-teal-300 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-slate-950 transition cursor-pointer active:scale-95 shrink-0"
                                >
                                  <Check className="w-4 h-4" />
                                  <span>
                                    {selDef.isWaterContainer
                                      ? `Uống x${batchUseCount}`
                                      : `Dùng x${batchUseCount}`}
                                  </span>
                                </button>
                              )}
                            </>
                          );
                        })()}

                      <button
                        type="button"
                        onClick={() => dropItemByUid(selectedItem.uid, 1)}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-200 transition cursor-pointer active:scale-95"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>{selectedItem.quantity > 1 ? 'Vứt 1' : 'Vứt bỏ'}</span>
                      </button>

                      {selectedItem.quantity > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            dropItemByUid(selectedItem.uid);
                            setSelectedUid(null);
                          }}
                          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-200 transition cursor-pointer active:scale-95"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Vứt tất cả</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Cột phải: Ô Trang bị Giáp + Bảng Chỉ số nhân vật */}
              <div className="flex flex-col gap-3 h-fit">
                {/* Ô Trang bị Giáp */}
                <div className="rounded-2xl border border-sky-400/30 bg-slate-950/65 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-200">
                      <Shield className="w-4 h-4 text-sky-300" />
                      Trang bị Giáp
                    </span>
                    <span className="rounded-full border border-sky-400/40 bg-sky-500/20 px-2 py-0.5 text-[11px] font-extrabold text-sky-200 tabular-nums">
                      Giáp: {armorSummary.totalArmor}
                      {armorDamageReductionPct > 0 ? ` (-${armorDamageReductionPct}% ST)` : ''}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { slot: 'chest' as ArmorSlot, label: 'Thân / Bộ giáp' },
                        { slot: 'legs' as ArmorSlot, label: 'Mũ & Quần' },
                      ] as const
                    ).map(({ slot, label }) => {
                      const piece = equippedArmor[slot];
                      const def = piece ? ITEMS[piece.itemId] : null;
                      return (
                        <div
                          key={slot}
                          className={`rounded-xl border p-2.5 flex flex-col justify-between gap-1.5 ${
                            piece
                              ? 'border-sky-400/50 bg-sky-500/15'
                              : 'border-dashed border-white/15 bg-white/5'
                          }`}
                        >
                          <div className="text-[10px] font-semibold text-slate-400">{label}</div>
                          {piece && def ? (
                            <>
                              <div className="flex items-center gap-1.5 min-w-0">
                                <ItemIcon itemId={piece.itemId} className="w-5 h-5 shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-[11px] font-bold text-white truncate">
                                    {def.shortName}
                                  </div>
                                  <div className="text-[10px] font-bold text-sky-300">
                                    +{def.armor} Giáp
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => unequipArmorSlot(slot)}
                                className="min-h-[30px] rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/30 text-[10px] font-bold text-rose-200 transition cursor-pointer active:scale-95"
                              >
                                Tháo giáp
                              </button>
                            </>
                          ) : (
                            <div className="py-2 text-center text-[10px] text-slate-500">
                              Chưa mặc
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {(armorSummary.coldImmune ||
                    armorSummary.heatImmune ||
                    armorSummary.speedBonus > 0 ||
                    armorSummary.coldResist > 0 ||
                    armorSummary.heatResist > 0) && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {armorSummary.coldImmune && (
                        <span className="rounded-md bg-sky-500/20 border border-sky-400/40 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                          Miễn nhiễm lạnh
                        </span>
                      )}
                      {armorSummary.heatImmune && (
                        <span className="rounded-md bg-orange-500/20 border border-orange-400/40 px-1.5 py-0.5 text-[10px] font-bold text-orange-200">
                          Miễn nhiễm nóng
                        </span>
                      )}
                      {armorSummary.speedBonus > 0 && (
                        <span className="rounded-md bg-cyan-500/20 border border-cyan-400/40 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                          Tốc chạy +{Math.round(armorSummary.speedBonus * 100)}%
                        </span>
                      )}
                      {!armorSummary.heatImmune && armorSummary.heatResist > 0 && (
                        <span className="rounded-md bg-amber-500/20 border border-amber-400/35 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                          Giảm nóng -{armorSummary.heatResist}°C
                        </span>
                      )}
                      {!armorSummary.coldImmune && armorSummary.coldResist > 0 && (
                        <span className="rounded-md bg-sky-500/15 border border-sky-400/30 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                          Giữ ấm +{armorSummary.coldResist}°C
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Bảng chỉ số nhân vật & cộng điểm */}
                <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-3.5 flex flex-col gap-3 h-fit">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Chỉ số nhân vật
                  </span>
                  {statPoints > 0 && (
                    <span className="rounded-full bg-amber-500/25 border border-amber-400/50 px-2 py-0.5 text-[11px] font-bold text-amber-200 animate-pulse">
                      +{statPoints} điểm
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {[
                    {
                      key: 'hp' as const,
                      label: 'Máu tối đa',
                      val: `${Math.ceil(stats.hp)} / ${stats.maxHp}`,
                      add: '10',
                      icon: Heart,
                      color: 'text-rose-400',
                    },
                    {
                      key: 'stamina' as const,
                      label: 'Thể lực tối đa',
                      val: `${Math.ceil(stats.stamina)} / ${stats.maxStamina}`,
                      add: '10',
                      icon: Zap,
                      color: 'text-amber-300',
                    },
                    {
                      key: 'food' as const,
                      label: 'Thức ăn tối đa',
                      val: `${Math.ceil(stats.food)} / ${stats.maxFood}`,
                      add: '15',
                      icon: Flame,
                      color: 'text-orange-300',
                    },
                    {
                      key: 'water' as const,
                      label: 'Nước uống tối đa',
                      val: `${Math.ceil(stats.water)} / ${stats.maxWater}`,
                      add: '15',
                      icon: Droplets,
                      color: 'text-cyan-300',
                    },
                    {
                      key: 'weight' as const,
                      label: 'Trọng lượng',
                      val: `${currentWeight} / ${stats.maxWeight}`,
                      add: '30',
                      icon: Scale,
                      color: 'text-sky-300',
                    },
                    {
                      key: 'melee' as const,
                      label: 'Sát thương',
                      val: `${Math.round(stats.meleeMultiplier * 100)}%`,
                      add: '10%',
                      icon: Swords,
                      color: 'text-emerald-300',
                    },
                    {
                      key: 'speed' as const,
                      label: 'Tốc độ chạy',
                      val: `${Math.round((stats.speedMultiplier ?? 1) * 100)}%`,
                      add: '3%',
                      icon: Footprints,
                      color: 'text-lime-300',
                    },
                  ].map((row) => {
                    const Icon = row.icon;
                    return (
                      <div
                        key={row.key}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon className={`w-4 h-4 shrink-0 ${row.color}`} />
                          <div className="text-xs leading-tight">
                            <div className="text-slate-300">{row.label}</div>
                            <div className="font-bold text-white tabular-nums">{row.val}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={statPoints <= 0}
                          onClick={() => spendStatPoint(row.key)}
                          className={`flex min-w-[44px] min-h-[44px] items-center justify-center gap-0.5 rounded-xl border px-2 text-xs font-bold transition ${
                            statPoints > 0
                              ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/40 cursor-pointer active:scale-95'
                              : 'border-white/10 bg-white/5 text-slate-600 cursor-not-allowed'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{row.add}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
              </div>
            </div>
          )}

          {/* TAB 2: CHẾ TẠO */}
          {activeTab === 'crafting' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={craftQuery}
                  onChange={(e) => setCraftQuery(e.target.value)}
                  placeholder="Tìm nhanh công thức đã mở khóa (vd: Thuốc súng, Rìu, Giáp, Súng, Cryopod...)"
                  className="w-full min-h-[42px] rounded-xl border border-white/15 bg-slate-950/75 pl-10 pr-10 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-emerald-400/70 focus:outline-none"
                />
                {craftQuery && (
                  <button
                    type="button"
                    onClick={() => setCraftQuery('')}
                    aria-label="Xóa tìm kiếm chế tạo"
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredUnlockedRecipes.map((recipe) => {
                const outDef = ITEMS[recipe.outputItemId];
                const maxCraftable = getMaxCraftableCount(recipe, items, stats.water);
                const hasEnoughWater = !recipe.waterCost || stats.water >= recipe.waterCost;
                const canAfford = maxCraftable >= 1;
                const batchCraftCount = maxCraftable >= 2 ? Math.min(10, maxCraftable) : 10;
                const canCraftBatch = maxCraftable >= 2;
                const isCraftingThis = craftingRecipeId === recipe.id;

                return (
                  <div
                    key={recipe.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                          <ItemIcon itemId={recipe.outputItemId} className="w-6 h-6" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-white">{outDef.name}</span>
                            {recipe.outputQuantity > 1 && (
                              <span className="rounded-md bg-sky-500/25 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                                x{recipe.outputQuantity}
                              </span>
                            )}
                            {recipe.craftedAt === 'mortar_pestle' && (
                              <span className="rounded-md border border-purple-400/45 bg-purple-950/75 px-1.5 py-0.5 text-[10px] font-bold text-purple-200">
                                ⚗️ Cối giã
                              </span>
                            )}
                            {recipe.craftedAt === 'smithy' && (
                              <span className="rounded-md border border-slate-400/40 bg-slate-800/85 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                                🔨 Bàn rèn
                              </span>
                            )}
                            {outDef.category === 'saddle' && outDef.armor && (
                              <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                                +{outDef.armor} Giáp
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-emerald-300 font-medium">
                            +{recipe.xpReward} XP khi chế tạo
                          </div>
                        </div>
                      </div>

                      <p className="mt-2 text-xs text-slate-300 leading-snug">
                        {outDef.description}
                      </p>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {recipe.ingredients.map((ing) => {
                          const owned = countItemInList(items, ing.itemId);
                          const altOwned = ing.altItemId
                            ? countItemInList(items, ing.altItemId)
                            : 0;
                          const enough =
                            owned >= ing.amount ||
                            (Boolean(ing.altItemId && ing.altAmount) &&
                              altOwned >= ing.altAmount!);
                          const isHintOpen =
                            craftIngHint?.recipeId === recipe.id &&
                            craftIngHint.itemId === ing.itemId;
                          return (
                            <button
                              key={ing.itemId}
                              type="button"
                              title={`${ITEMS[ing.itemId].name} — ${getItemObtainHint(ing.itemId)}`}
                              onClick={() =>
                                setCraftIngHint(
                                  isHintOpen ? null : { recipeId: recipe.id, itemId: ing.itemId }
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold tabular-nums cursor-pointer transition active:scale-95 ${
                                enough
                                  ? 'border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200'
                                  : 'border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200'
                              } ${isHintOpen ? 'ring-1 ring-amber-300' : ''}`}
                            >
                              <ItemIcon itemId={ing.itemId} className="w-3 h-3 shrink-0" />
                              <span>
                                {ITEMS[ing.itemId].name}: {owned}/{ing.amount}
                              </span>
                              {ing.altItemId && ing.altAmount && (
                                <span className="opacity-85">
                                  (hoặc {ITEMS[ing.altItemId].name}: {altOwned}/{ing.altAmount})
                                </span>
                              )}
                            </button>
                          );
                        })}
                        {recipe.waterCost && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold tabular-nums ${
                              hasEnoughWater
                                ? 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                                : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                            }`}
                          >
                            💧 Nước: {Math.floor(stats.water)}/{recipe.waterCost}
                          </span>
                        )}
                      </div>

                      {craftIngHint?.recipeId === recipe.id && (
                        <div className="mt-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-100 leading-snug">
                          <span className="font-bold text-amber-200">
                            {ITEMS[craftIngHint.itemId].name}:{' '}
                          </span>
                          {getItemObtainHint(craftIngHint.itemId)}
                        </div>
                      )}
                    </div>

                    <div>
                      {isCraftingThis && (
                        <div className="mb-2">
                          <div className="flex justify-between text-[10px] font-semibold text-emerald-300 mb-1">
                            <span>
                              {craftingBatchCount > 1
                                ? `Đang chế tạo x${craftingBatchCount}...`
                                : 'Đang chế tạo...'}
                            </span>
                            <span>{Math.round(craftProgress)}%</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all duration-75"
                              style={{ width: `${craftProgress}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!canAfford || Boolean(craftingRecipeId)}
                          onClick={() => handleStartCraft(recipe.id, recipe.craftTimeMs, 1)}
                          className={`flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold transition ${
                            canAfford && !craftingRecipeId
                              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer active:scale-95'
                              : 'bg-white/10 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <Hammer className="w-4 h-4 shrink-0" />
                          <span>
                            {isCraftingThis && craftingBatchCount === 1
                              ? 'Đang chế tạo...'
                              : canAfford
                              ? 'Chế tạo'
                              : 'Thiếu nguyên liệu'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={!canCraftBatch || Boolean(craftingRecipeId)}
                          onClick={() =>
                            handleStartCraft(recipe.id, recipe.craftTimeMs, batchCraftCount)
                          }
                          className={`flex min-h-[42px] items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs sm:text-sm font-extrabold transition shrink-0 ${
                            canCraftBatch && !craftingRecipeId
                              ? 'border-cyan-300/60 bg-cyan-400 hover:bg-cyan-300 text-slate-950 cursor-pointer active:scale-95'
                              : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed opacity-60'
                          }`}
                        >
                          <span>
                            {isCraftingThis && craftingBatchCount > 1
                              ? `x${craftingBatchCount}...`
                              : `Chế tạo x${batchCraftCount}`}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              </div>
            </div>
          )}

          {/* TAB 3: ENGRAM (CÂY CÔNG NGHỆ LV 1 -> LV 100 CÓ LỌC NHÓM & MỐC CẤP) */}
          {activeTab === 'engrams' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-100">
                <span>
                  Cây công nghệ <strong>Cấp 1 → Cấp {MAX_LEVEL}</strong> (giữ nguyên mốc Lv 1–50 &amp; mở thêm mốc Thần Thoại Lv 60–100).
                </span>
                <span className="font-bold text-sky-200 tabular-nums">
                  Cấp {level}/{MAX_LEVEL} • Đã mở {unlockedEngrams.length}/{ENGRAMS.length} • Còn {engramPoints}đ Engram
                </span>
              </div>

              {/* Bộ lọc mốc cấp độ (Lv 1–100) */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Tất cả Lv 1–100' },
                    { id: '1-25', label: 'Lv 1–25' },
                    { id: '26-50', label: 'Lv 26–50' },
                    { id: '51-100', label: '✨ Lv 51–100 (Cuối game)' },
                  ] as Array<{ id: EngramLevelBand; label: string }>
                ).map((band) => {
                  const active = engramLevelBand === band.id;
                  return (
                    <button
                      key={band.id}
                      type="button"
                      onClick={() => setEngramLevelBand(band.id)}
                      className={`min-h-[36px] rounded-xl border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer active:scale-95 ${
                        active
                          ? band.id === '51-100'
                            ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                            : 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {band.label}
                    </button>
                  );
                })}
              </div>

              {/* Bộ lọc 6 nhóm Engram */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    'all',
                    'tools_weapons',
                    'armor_survival',
                    'saddles',
                    'building_traps',
                    'tek',
                  ] as EngramFilter[]
                ).map((cat) => {
                  const active = engramFilter === cat;
                  const count =
                    cat === 'all'
                      ? ENGRAMS.length
                      : ENGRAMS.filter((e) => e.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setEngramFilter(cat)}
                      className={`min-h-[38px] rounded-xl border px-2.5 py-1.5 text-[11px] sm:text-xs font-bold transition cursor-pointer active:scale-95 ${
                        active
                          ? cat === 'tek'
                            ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100'
                            : 'border-sky-400 bg-sky-500/25 text-sky-100'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {ENGRAM_CATEGORY_LABELS[cat]} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredEngrams.map((engram) => {
                  const isUnlocked = unlockedEngrams.includes(engram.id);
                  const meetsLevel = level >= engram.requiredLevel;
                  const meetsPoints = engramPoints >= engram.cost;
                  const canUnlock = !isUnlocked && meetsLevel && meetsPoints;

                  return (
                    <div
                      key={engram.id}
                      className={`flex flex-col justify-between gap-3 rounded-2xl border p-3.5 transition ${
                        isUnlocked
                          ? 'border-emerald-400/40 bg-emerald-950/25'
                          : meetsLevel
                          ? 'border-sky-400/65 bg-sky-950/30 shadow-md shadow-sky-950/40'
                          : 'border-white/10 bg-slate-950/45 opacity-60'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                              engram.category === 'tek'
                                ? 'border-cyan-400/40 bg-cyan-500/15'
                                : 'border-white/10 bg-white/5'
                            }`}
                          >
                            <ItemIcon itemId={engram.iconItemId} className="w-6 h-6" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-sm font-bold text-white truncate">
                                {engram.name}
                              </div>
                              <span
                                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                                  meetsLevel
                                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                                    : 'bg-slate-800 text-slate-300 border border-white/15'
                                }`}
                              >
                                Lv {engram.requiredLevel}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] mt-0.5">
                              <span
                                className={`rounded px-1.5 py-0.5 font-semibold ${
                                  meetsLevel
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                Yêu cầu Cấp {engram.requiredLevel}
                              </span>
                              {engram.cost > 0 ? (
                                <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-semibold text-sky-200">
                                  {engram.cost} điểm
                                </span>
                              ) : (
                                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-semibold text-emerald-200">
                                  Mở sẵn
                                </span>
                              )}
                              <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] text-slate-300">
                                {ENGRAM_CATEGORY_LABELS[engram.category]}
                              </span>
                            </div>
                          </div>
                        </div>
                        <p className="mt-2 text-xs text-slate-300 leading-snug">
                          {engram.description}
                        </p>
                      </div>

                      {isUnlocked ? (
                        <div className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-xs sm:text-sm font-bold text-emerald-300">
                          <Check className="w-4 h-4" />
                          <span>Đã mở khóa</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!canUnlock}
                          onClick={() => unlockEngram(engram.id)}
                          className={`flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition ${
                            canUnlock
                              ? 'bg-sky-400 hover:bg-sky-300 text-slate-950 cursor-pointer active:scale-95'
                              : 'bg-white/10 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          {!meetsLevel ? (
                            <>
                              <Lock className="w-4 h-4" />
                              <span>Yêu cầu Cấp {engram.requiredLevel}</span>
                            </>
                          ) : !meetsPoints ? (
                            <>
                              <Lock className="w-4 h-4" />
                              <span>Thiếu điểm Engram ({engram.cost} điểm)</span>
                            </>
                          ) : (
                            <>
                              <BookOpen className="w-4 h-4" />
                              <span>Mở khóa ngay ({engram.cost} điểm)</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: BÁCH KHOA SINH VẬT (DINODEX 60+ LOÀI CÓ TÌM KIẾM & LỌC) */}
          {activeTab === 'dinodex' && (
            <div className="space-y-3">
              {/* Thanh tiến độ tổng */}
              <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-100 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>Bách khoa Sinh vật (DinoDex)</strong> — Hệ sinh thái{' '}
                    <strong>{DINO_SPECIES_LIST.length} loài</strong> (Cạn, Hỗ trợ, Biển, Bay &amp; 12 Rồng Dragontopia).
                  </span>
                  <span className="font-bold tabular-nums text-emerald-200">
                    Đã thuần hóa: {tamedSpecies.length} / {DINO_SPECIES_LIST.length} loài • Đã gặp:{' '}
                    {discoveredSpecies.length}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-950/60">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all duration-300"
                    style={{
                      width: `${Math.round((tamedSpecies.length / Math.max(1, DINO_SPECIES_LIST.length)) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {/* Thanh tìm kiếm & Bộ lọc 7 nhóm */}
              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={dexQuery}
                    onChange={(e) => setDexQuery(e.target.value)}
                    placeholder="Tìm tên loài (vd: Rex, Giga, Qilin, Drathorak, Anky, Tuyết...)"
                    className="w-full min-h-[44px] rounded-xl border border-white/15 bg-slate-950/75 pl-10 pr-10 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-emerald-400/70 focus:outline-none"
                  />
                  {dexQuery && (
                    <button
                      type="button"
                      onClick={() => setDexQuery('')}
                      aria-label="Xóa từ khóa"
                      className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: `Tất cả (${DINO_SPECIES_LIST.length})` },
                      { id: 'land_combat', label: 'Cạn' },
                      { id: 'utility_support', label: 'Khai thác/Hỗ trợ' },
                      { id: 'ocean_amphibian', label: 'Biển & Lưỡng cư' },
                      { id: 'flyer', label: 'Thú bay' },
                      { id: 'dragontopia', label: 'Rồng Dragontopia' },
                      { id: 'shoulder_pet', label: 'Thú vai' },
                    ] as const
                  ).map((f) => {
                    const active = dexFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setDexFilter(f.id)}
                        className={`min-h-[38px] rounded-xl border px-2.5 py-1.5 text-[11px] sm:text-xs font-bold transition cursor-pointer active:scale-95 ${
                          active
                            ? f.id === 'dragontopia'
                              ? 'border-fuchsia-400 bg-fuchsia-500/25 text-fuchsia-100'
                              : 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {filteredDexCreatures.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-slate-950/40 p-8 text-center text-xs sm:text-sm text-slate-400">
                  Không tìm thấy sinh vật nào khớp với bộ lọc hiện tại.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {filteredDexCreatures.map((sp) => {
                    const isTamed = tamedSpecies.includes(sp.species);
                    const isDiscovered = discoveredSpecies.includes(sp.species);
                    const isExpanded = selectedDexSpecies === sp.species;
                    const reductions = Object.entries(sp.weightReductions) as Array<[ItemId, number]>;
                    const foods = sp.acceptedFoods.map((f) => ITEMS[f].name).join(' / ');
                    const saddleName = sp.saddleItemId ? ITEMS[sp.saddleItemId].name : null;

                    const rarityBadgeClass =
                      sp.rarity === 'super_rare'
                        ? 'bg-gradient-to-r from-purple-500/35 to-cyan-500/35 text-cyan-100 border-purple-300/70'
                        : sp.rarity === 'mythic'
                        ? 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/50'
                        : sp.rarity === 'rare'
                        ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                        : sp.rarity === 'uncommon'
                        ? 'bg-sky-500/20 text-sky-200 border-sky-400/35'
                        : 'bg-white/10 text-slate-300 border-white/15';

                    const habitatBadgeClass =
                      sp.habitat === 'air'
                        ? 'bg-sky-500/20 text-sky-200 border-sky-400/35'
                        : sp.habitat === 'aquatic'
                        ? 'bg-blue-500/20 text-blue-200 border-blue-400/35'
                        : sp.habitat === 'semi_aquatic'
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/35'
                        : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35';

                    return (
                      <div
                        key={sp.species}
                        className={`rounded-2xl border transition ${
                          isExpanded
                            ? 'border-emerald-400/70 bg-slate-950/85 shadow-lg shadow-emerald-950/40'
                            : isTamed
                            ? 'border-emerald-400/40 bg-emerald-950/25 hover:border-emerald-400/60'
                            : sp.category === 'dragontopia'
                            ? 'border-fuchsia-400/30 bg-fuchsia-950/15 hover:border-fuchsia-400/55'
                            : 'border-white/10 bg-slate-950/55 hover:border-white/25'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedDexSpecies(isExpanded ? null : sp.species)
                          }
                          className="w-full text-left p-3 flex flex-col gap-1.5 cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className="inline-block h-2.5 w-2.5 rounded-full shrink-0 border border-white/30"
                                  style={{
                                    backgroundColor: `#${sp.primaryColor.toString(16).padStart(6, '0')}`,
                                  }}
                                />
                                <span className="text-sm font-extrabold text-white">{sp.name}</span>
                                <span
                                  className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${rarityBadgeClass}`}
                                >
                                  {RARITY_LABELS[sp.rarity]}
                                </span>
                                <span
                                  className={`rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${habitatBadgeClass}`}
                                >
                                  {HABITAT_LABELS[sp.habitat]}
                                </span>
                              </div>
                              <div className="text-[11px] text-amber-300 font-medium mt-0.5 truncate">
                                {sp.role}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  isTamed
                                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                                    : isDiscovered
                                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                                    : 'bg-white/5 text-slate-400 border border-white/10'
                                }`}
                              >
                                {isTamed ? 'Đã thuần' : isDiscovered ? 'Đã gặp' : 'Chưa gặp'}
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4 text-slate-400" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-300">
                            {sp.biomes.map((b) => (
                              <span
                                key={b}
                                className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] text-slate-200"
                              >
                                {BIOME_CONFIGS[b].shortName}
                              </span>
                            ))}
                            {reductions.slice(0, 2).map(([id, pct]) => (
                              <span
                                key={id}
                                className="rounded bg-amber-500/20 border border-amber-400/30 px-1.5 py-0.5 text-[10px] font-bold text-amber-200"
                              >
                                -{Math.round(pct * 100)}% {ITEMS[id].shortName}
                              </span>
                            ))}
                            {sp.skill && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-fuchsia-500/20 border border-fuchsia-400/35 px-1.5 py-0.5 text-[10px] font-bold text-fuchsia-200">
                                <Flame className="w-2.5 h-2.5" />
                                [F] {sp.skill.name}
                              </span>
                            )}
                          </div>
                        </button>

                        {/* Chi tiết đầy đủ khi bấm vào từng loài */}
                        {isExpanded && (
                          <div className="border-t border-white/10 px-3 pb-3 pt-2.5 space-y-2 text-[11px]">
                            <p className="text-slate-300 leading-snug">{sp.description}</p>

                            <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-white/5 p-2 text-center tabular-nums">
                              <div>
                                <div className="text-[9px] text-slate-400">HP</div>
                                <div className="font-bold text-rose-300">
                                  {sp.hp.toLocaleString('vi-VN')}
                                </div>
                              </div>
                              <div>
                                <div className="text-[9px] text-slate-400">Torpor</div>
                                <div className="font-bold text-fuchsia-300">
                                  {sp.torpor.toLocaleString('vi-VN')}
                                </div>
                              </div>
                              <div>
                                <div className="text-[9px] text-slate-400">Sát thương</div>
                                <div className="font-bold text-amber-300">{sp.damage}</div>
                              </div>
                              <div>
                                <div className="text-[9px] text-slate-400">Tải trọng</div>
                                <div className="font-bold text-sky-300">
                                  {sp.weight.toLocaleString('vi-VN')}
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/5 p-2 text-slate-300">
                              <div>
                                <span className="text-slate-400">Nhóm: </span>
                                <span className="font-semibold text-white">
                                  {CATEGORY_LABELS[sp.category]}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400">Khẩu phần: </span>
                                <span className="font-semibold text-white">
                                  {DIET_LABELS[sp.diet]} ({foods})
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400">Cách thuần: </span>
                                <span className="font-semibold text-white">
                                  {sp.tameType === 'passive' ? 'Thuần thụ động [E]' : 'Đánh ngất'}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400">Yên cưỡi: </span>
                                <span className="font-semibold text-emerald-300">
                                  {saddleName
                                    ? saddleName
                                    : sp.canMount
                                    ? 'Không cần yên (Cưỡi thẳng)'
                                    : sp.isShoulderPet
                                    ? 'Đeo lên vai'
                                    : 'Thú cưng'}
                                </span>
                              </div>
                              <div className="col-span-2">
                                <span className="text-slate-400">Vùng xuất hiện: </span>
                                <span className="font-semibold text-sky-200">
                                  {sp.biomes.map((b) => BIOME_CONFIGS[b].name).join(', ')}
                                </span>
                              </div>
                              <div className="col-span-2">
                                <span className="text-slate-400">Khống chế: </span>
                                <span
                                  className={`font-semibold ${
                                    sp.sizeClass === 'large' ? 'text-amber-300' : 'text-emerald-300'
                                  }`}
                                >
                                  {sp.sizeClass === 'large'
                                    ? 'Quái lớn — Cần Bẫy trụ đá / Bẫy gấu lớn'
                                    : 'Nhỏ/Vừa — Trói được bằng Dây Bola (30s)'}
                                </span>
                              </div>
                            </div>

                            {reductions.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                <span className="text-slate-400 font-semibold mr-1">Giảm cân:</span>
                                {reductions.map(([id, pct]) => (
                                  <span
                                    key={id}
                                    className="rounded-md bg-amber-500/20 border border-amber-400/35 px-1.5 py-0.5 text-[10px] font-bold text-amber-200"
                                  >
                                    -{Math.round(pct * 100)}% {ITEMS[id].name}
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-2 text-emerald-100">
                              <div className="font-bold text-emerald-300 mb-0.5">
                                Kỹ năng đặc biệt:
                              </div>
                              <ul className="space-y-0.5 list-disc list-inside text-slate-200">
                                {sp.abilities.map((ab, idx) => (
                                  <li key={idx}>{ab}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

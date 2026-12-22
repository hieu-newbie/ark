import React from 'react';
import {
  ArrowLeftRight,
  Binoculars,
  Bird,
  Flame,
  Lightbulb,
  LogOut,
  Sailboat,
  Ship,
} from 'lucide-react';
import { DINO_SPECIES } from '../data/dinos';
import { isBoatItem, isBuildingItem, isPureTrapItem, ITEMS } from '../data/items';
import { countItemInList, getItemSpoilTime, useGameStore } from '../store/gameStore';
import { RifleAmmoKey } from '../types/game';
import { ItemIcon } from './ItemIcon';

interface HotbarProps {
  isCompactMobile?: boolean;
  onDismount?: () => void;
  onExitBoat?: () => void;
  onToggleBoatHeadlight?: (boatId: string) => void;
  onToggleCarry?: () => void;
  onUseSkill?: () => void;
}

export const Hotbar: React.FC<HotbarProps> = ({
  isCompactMobile = false,
  onDismount,
  onExitBoat,
  onToggleBoatHeadlight,
  onToggleCarry,
  onUseSkill,
}) => {
  const items = useGameStore((s) => s.items);
  const hotbar = useGameStore((s) => s.hotbar);
  const activeHotbarIndex = useGameStore((s) => s.activeHotbarIndex);
  const preferredArrow = useGameStore((s) => s.preferredArrow);
  const preferredRifleAmmo = useGameStore((s) => s.preferredRifleAmmo);
  const isSpyglassZoomed = useGameStore((s) => s.isSpyglassZoomed);
  const selectHotbarSlot = useGameStore((s) => s.selectHotbarSlot);
  const togglePreferredArrow = useGameStore((s) => s.togglePreferredArrow);
  const togglePreferredRifleAmmo = useGameStore((s) => s.togglePreferredRifleAmmo);
  const toggleSpyglassZoom = useGameStore((s) => s.toggleSpyglassZoom);
  const isDead = useGameStore((s) => s.isDead);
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
  const activeDungeonModalId = useGameStore((s) => s.activeDungeonModalId);
  const riddenDino = useGameStore((s) => s.riddenDino);
  const mountedBoatSnapshot = useGameStore((s) => s.mountedBoatSnapshot);

  if (
    isDead ||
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
    activeDungeonModalId
  )
    return null;

  // Thanh điều khiển thú cưỡi (Cạn / Bay / Biển / Argentavis cắp thú)
  if (riddenDino) {
    const cfg = DINO_SPECIES[riddenDino.species];
    const hintText = riddenDino.canFly
      ? riddenDino.isFlying
        ? 'Đang bay • Space: Lên cao • Ctrl: Hạ cánh'
        : 'Đang đậu • Space: Cất cánh bay lên'
      : riddenDino.habitat === 'aquatic'
      ? 'Bơi đại dương • Space: Nổi lên • Ctrl: Lặn xuống'
      : cfg.harvestKinds && cfg.harvestKinds.length > 0
      ? `Tấn công để khai thác tài nguyên x${cfg.harvestMultiplier ?? 3}`
      : 'Di chuyển tốc độ cao & tấn công mạnh';

    return (
      <div
        style={{ bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-emerald-400/45 bg-slate-950/82 px-3.5 py-2 backdrop-blur-md shadow-2xl max-w-[94vw]"
      >
        <div className="text-xs leading-tight">
          <div className="font-extrabold text-emerald-300">
            Đang cưỡi: {riddenDino.displayName} (Cấp {riddenDino.level})
          </div>
          <div className="text-[10px] text-slate-300">{hintText}</div>
        </div>

        {riddenDino.skillName && (
          <button
            type="button"
            disabled={riddenDino.skillCooldown > 0}
            onClick={() => onUseSkill?.()}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold active:scale-95 transition ${
              riddenDino.skillCooldown > 0
                ? 'border-white/15 bg-white/10 text-slate-400 cursor-not-allowed'
                : 'border-fuchsia-400/75 bg-gradient-to-r from-fuchsia-600/40 to-amber-500/35 hover:from-fuchsia-500/55 hover:to-amber-400/45 text-fuchsia-100 cursor-pointer shadow-md shadow-fuchsia-950/50'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-amber-300" />
            <span>
              {riddenDino.skillCooldown > 0
                ? `${riddenDino.skillName} (${Math.ceil(riddenDino.skillCooldown)}s)`
                : `${riddenDino.skillName} [F]`}
            </span>
          </button>
        )}

        {riddenDino.canCarry && (
          <button
            type="button"
            onClick={() => onToggleCarry?.()}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold active:scale-95 transition cursor-pointer ${
              riddenDino.carriedDinoName
                ? 'border-fuchsia-400 bg-fuchsia-500/25 text-fuchsia-100'
                : 'border-sky-400/50 bg-sky-500/20 text-sky-100 hover:bg-sky-500/35'
            }`}
          >
            <Bird className="w-3.5 h-3.5" />
            <span>
              {riddenDino.carriedDinoName
                ? `Thả ${riddenDino.carriedDinoName} [C]`
                : 'Cắp thú [C]'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onDismount?.()}
          className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/20 hover:bg-amber-500/35 px-3 py-1.5 text-xs font-bold text-amber-100 active:scale-95 transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Xuống thú [E]</span>
        </button>
      </div>
    );
  }

  // Thanh điều khiển khi đang lái Thuyền (Bè Gỗ / Thuyền Máy vượt đại dương)
  if (mountedBoatSnapshot) {
    const isMotor = mountedBoatSnapshot.kind === 'motorboat';
    return (
      <div
        style={{ bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-cyan-400/55 bg-slate-950/86 px-3.5 py-2 backdrop-blur-md shadow-2xl max-w-[94vw]"
      >
        <div className="flex items-center gap-2 text-xs leading-tight">
          {isMotor ? (
            <Ship className="w-5 h-5 text-cyan-300 shrink-0" />
          ) : (
            <Sailboat className="w-5 h-5 text-amber-300 shrink-0" />
          )}
          <div>
            <div className="font-extrabold text-cyan-200 tabular-nums">
              Đang lái: {mountedBoatSnapshot.name} • Tốc độ {mountedBoatSnapshot.speed}/
              {mountedBoatSnapshot.maxSpeed}
            </div>
            <div className="text-[10px] text-slate-300 tabular-nums">
              HP {mountedBoatSnapshot.hp.toLocaleString('vi-VN')}/
              {mountedBoatSnapshot.maxHp.toLocaleString('vi-VN')} • Boong chở:{' '}
              {mountedBoatSnapshot.passengerCount}/{mountedBoatSnapshot.maxDinos} thú • WASD /
              Joystick điều khiển
            </div>
          </div>
        </div>

        {mountedBoatSnapshot.hasHeadlight && (
          <button
            type="button"
            onClick={() => onToggleBoatHeadlight?.(mountedBoatSnapshot.id)}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold active:scale-95 transition cursor-pointer ${
              mountedBoatSnapshot.headlightOn
                ? 'border-amber-300 bg-amber-500/30 text-amber-100'
                : 'border-white/20 bg-white/10 hover:bg-white/20 text-slate-200'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
            <span>{mountedBoatSnapshot.headlightOn ? 'Đèn: BẬT [F]' : 'Đèn: TẮT [F]'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onExitBoat?.()}
          className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/25 hover:bg-amber-500/40 px-3 py-1.5 text-xs font-bold text-amber-100 active:scale-95 transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Rời lái [E]</span>
        </button>
      </div>
    );
  }

  const activeUid = activeHotbarIndex !== null ? hotbar[activeHotbarIndex] : null;
  const activeItem = activeUid ? items.find((it) => it.uid === activeUid) ?? null : null;
  const activeDef = activeItem ? ITEMS[activeItem.itemId] : null;
  const stoneArrowCount = countItemInList(items, 'stone_arrow');
  const tranqArrowCount = countItemInList(items, 'tranq_arrow');
  const rifleAmmoCount = countItemInList(items, 'rifle_ammo');
  const tranqDartCount = countItemInList(items, 'tranq_dart');
  const shockingDartCount = countItemInList(items, 'shocking_tranq_dart');
  const shotgunAmmoCount = countItemInList(items, 'shotgun_ammo');

  const resolvedArrow =
    preferredArrow === 'tranq_arrow'
      ? tranqArrowCount > 0
        ? 'tranq_arrow'
        : stoneArrowCount > 0
        ? 'stone_arrow'
        : 'tranq_arrow'
      : stoneArrowCount > 0
      ? 'stone_arrow'
      : tranqArrowCount > 0
      ? 'tranq_arrow'
      : 'stone_arrow';

  const rifleCounts: Record<RifleAmmoKey, number> = {
    tranq_dart: tranqDartCount,
    shocking_tranq_dart: shockingDartCount,
    rifle_ammo: rifleAmmoCount,
  };
  const resolvedRifleAmmo: RifleAmmoKey =
    rifleCounts[preferredRifleAmmo] > 0
      ? preferredRifleAmmo
      : shockingDartCount > 0
      ? 'shocking_tranq_dart'
      : tranqDartCount > 0
      ? 'tranq_dart'
      : rifleAmmoCount > 0
      ? 'rifle_ammo'
      : preferredRifleAmmo;

  return (
    <div
      style={{
        bottom: isCompactMobile
          ? 'calc(8px + env(safe-area-inset-bottom, 0px))'
          : 'calc(10px + env(safe-area-inset-bottom, 0px))',
      }}
      className="pointer-events-none fixed left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1 select-none max-w-[96vw]"
    >
      {activeHotbarIndex === null && !isCompactMobile && (
        <div className="pointer-events-none flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-950/70 px-3 py-0.5 text-[10px] font-semibold text-slate-300 backdrop-blur-md shadow">
          <span>Tay không (Fist)</span>
          <span className="text-slate-400">• Hái quả / Đấm gây Mê</span>
        </div>
      )}
      {activeDef && activeItem && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className={`pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-full border border-white/15 bg-slate-950/85 font-semibold text-slate-100 backdrop-blur-md shadow ${
            isCompactMobile ? 'px-2.5 py-0.5 text-[10px]' : 'px-3 py-0.5 text-[11px]'
          }`}
        >
          <span>
            {activeItem.cryoData
              ? `Cryopod: ${activeItem.cryoData.displayName} (Lv ${activeItem.cryoData.level})`
              : activeDef.name}
          </span>
          {activeItem.durability !== undefined && activeItem.maxDurability !== undefined && (
            <span className="text-emerald-300 tabular-nums">
              ({activeItem.durability}/{activeItem.maxDurability})
            </span>
          )}
          {activeItem.itemId === 'bola' && (
            <span className="text-amber-300 text-[10px]">• Ném trói thú nhỏ/vừa (30s)</span>
          )}
          {activeItem.itemId === 'cryopod' && (
            <span className="text-cyan-300 text-[10px]">• Bấm [E] gần thú đã thuần để thu</span>
          )}
          {activeItem.itemId === 'cryopod_filled' && (
            <span className="text-emerald-300 text-[10px]">• Chuột trái để thả thú ra</span>
          )}
          {activeItem.itemId === 'soothing_balm_x10' && (
            <span className="text-amber-300 text-[10px] font-bold">
              • Bấm [E] gần thú bất tỉnh / thuần thụ động để bật ⚡ x10!
            </span>
          )}
          {activeItem.itemId === 'berry' && (
            <span className="text-emerald-300 text-[10px]">
              • Bấm [E] gần Titanosaur / thú ăn cỏ thụ động để cho ăn trực tiếp
            </span>
          )}
          {activeItem.itemId === 'spyglass' && (
            <button
              type="button"
              onClick={() => toggleSpyglassZoom()}
              className={`ml-1 inline-flex min-h-[28px] items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer active:scale-95 ${
                isSpyglassZoomed
                  ? 'border-amber-400 bg-amber-500/30 text-amber-100'
                  : 'border-white/25 bg-white/10 hover:bg-white/20 text-amber-200'
              }`}
            >
              <Binoculars className="w-3 h-3" />
              <span>{isSpyglassZoomed ? 'Tắt phóng đại' : 'Phóng đại 3x (Chuột phải)'}</span>
            </button>
          )}
          {isBoatItem(activeItem.itemId) && (
            <span className="text-cyan-300 text-[10px]">
              • Nhìn ra mặt nước (bóng xanh) → Chuột trái hạ thủy • [R]: Xoay
            </span>
          )}
          {isBuildingItem(activeItem.itemId) && (
            <span className="text-emerald-300 text-[10px]">
              • Chuột trái: Xây (Bắt lưới) • [R]: Xoay 90°
            </span>
          )}
          {isPureTrapItem(activeItem.itemId) && (
            <span className="text-emerald-300 text-[10px]">• Chuột trái / Đặt để dựng bẫy</span>
          )}
          {(activeItem.itemId === 'bow' || activeItem.itemId === 'crossbow') && (
            <button
              type="button"
              onClick={() => togglePreferredArrow()}
              title="Đổi nhanh giữa Mũi tên tẩm độc (Gây mê) và Mũi tên đá (Sát thương) — Phím [R]"
              className="ml-1 inline-flex min-h-[28px] items-center gap-1 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer active:scale-95"
            >
              <span
                className={
                  resolvedArrow === 'tranq_arrow' ? 'text-fuchsia-300' : 'text-sky-300'
                }
              >
                {resolvedArrow === 'tranq_arrow'
                  ? `Tên tẩm độc (Mê): ${tranqArrowCount}`
                  : `Tên đá (ST): ${stoneArrowCount}`}
              </span>
              <ArrowLeftRight className="w-3 h-3 text-slate-300" />
              <span className="text-[9px] text-slate-400">[R]</span>
            </button>
          )}
          {activeItem.itemId === 'longneck_rifle' && (
            <button
              type="button"
              onClick={() => togglePreferredRifleAmmo()}
              title="Đổi nhanh giữa Đạn tẩm độc, Đạn gây mê siêu cấp và Đạn súng trường — Phím [R]"
              className="ml-1 inline-flex min-h-[28px] items-center gap-1 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer active:scale-95"
            >
              <span
                className={
                  resolvedRifleAmmo === 'shocking_tranq_dart'
                    ? 'text-cyan-300'
                    : resolvedRifleAmmo === 'tranq_dart'
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }
              >
                {resolvedRifleAmmo === 'shocking_tranq_dart'
                  ? `Đạn siêu mê (+450): ${shockingDartCount}`
                  : resolvedRifleAmmo === 'tranq_dart'
                  ? `Đạn tẩm độc (+220): ${tranqDartCount}`
                  : `Đạn súng (ST): ${rifleAmmoCount}`}
              </span>
              <ArrowLeftRight className="w-3 h-3 text-slate-300" />
              <span className="text-[9px] text-slate-400">[R]</span>
            </button>
          )}
          {activeItem.itemId === 'shotgun' && (
            <span className="text-rose-300 text-[10px] tabular-nums">
              • Đạn ghém: {shotgunAmmoCount} (0 Torpor)
            </span>
          )}
          {activeItem.itemId === 'assault_rifle' && (
            <span className="text-indigo-300 text-[10px] tabular-nums">
              • Đạn súng: {rifleAmmoCount} (Liên thanh)
            </span>
          )}
          {activeItem.itemId === 'tek_rifle' && (
            <span className="text-cyan-300 text-[10px]">
              • Tia Plasma 140 HP (0 Torpor)
            </span>
          )}
        </div>
      )}

      <div
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        className={`pointer-events-auto flex items-center border border-white/15 bg-slate-950/78 backdrop-blur-md shadow-2xl ${
          isCompactMobile ? 'gap-1.5 rounded-xl p-1' : 'gap-1 sm:gap-1.5 rounded-2xl p-1.5'
        }`}
      >
        {hotbar.map((uid, idx) => {
          const item = uid ? items.find((it) => it.uid === uid) ?? null : null;
          const isSelected = activeHotbarIndex !== null && idx === activeHotbarIndex;
          const durPct =
            item && item.durability !== undefined && item.maxDurability
              ? Math.max(0, Math.min(100, (item.durability / item.maxDurability) * 100))
              : null;

          const durBarColor =
            durPct === null
              ? ''
              : durPct > 50
              ? 'bg-emerald-400'
              : durPct > 20
              ? 'bg-amber-400'
              : 'bg-rose-500';

          const spoilMax = item ? getItemSpoilTime(item.itemId) : undefined;
          const spoilRem =
            item && spoilMax !== undefined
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
              key={idx}
              type="button"
              onClick={() => selectHotbarSlot(idx)}
              title={
                item
                  ? `${item.cryoData ? `Cryopod: ${item.cryoData.displayName}` : ITEMS[item.itemId].name}${
                      spoilSecsDisplay !== null ? ` • ⏳ Bị thối sau: ${spoilSecsDisplay}s` : ''
                    } (Phím ${idx + 1}${isSelected ? ' • Bấm lại để về Tay không' : ''})`
                  : `Ô trống ${idx + 1}${isSelected ? ' • Bấm lại để bỏ chọn' : ''}`
              }
              className={`relative overflow-hidden flex flex-col items-center justify-center rounded-xl border-2 transition cursor-pointer active:scale-95 ${
                isCompactMobile
                  ? 'min-w-[42px] min-h-[42px] h-[42px] w-[42px]'
                  : 'min-w-[44px] min-h-[44px] h-11 w-11 sm:h-14 sm:w-14'
              } ${
                isSelected
                  ? 'border-emerald-400 bg-emerald-500/20 shadow-[0_0_12px_rgba(52,211,153,0.45)] -translate-y-0.5'
                  : 'border-white/15 bg-slate-900/80 hover:border-white/30'
              }`}
            >
              <span
                className={`absolute top-0.5 left-1 text-[8px] sm:text-[9px] font-bold leading-none ${
                  isSelected ? 'text-emerald-300' : 'text-slate-400'
                }`}
              >
                {idx + 1}
              </span>

              {item ? (
                <>
                  <ItemIcon
                    itemId={item.itemId}
                    className={isCompactMobile ? 'w-[18px] h-[18px]' : 'w-5 h-5 sm:w-6 sm:h-6'}
                  />
                  {!isCompactMobile && (
                    <span className="mt-0.5 hidden sm:block max-w-[48px] truncate text-[9px] font-medium text-slate-200 leading-none">
                      {item.cryoData ? item.cryoData.name : ITEMS[item.itemId].shortName}
                    </span>
                  )}

                  {ITEMS[item.itemId].stackable && (
                    <span
                      className={`absolute bottom-0.5 right-0.5 rounded bg-slate-950/85 px-1 font-bold text-white tabular-nums leading-tight ${
                        isCompactMobile ? 'text-[9px]' : 'text-[10px]'
                      }`}
                    >
                      {item.quantity}
                    </span>
                  )}

                  {durPct !== null && (
                    <div className="absolute bottom-1 left-1 right-1 h-1 overflow-hidden rounded-full bg-white/15">
                      <div
                        className={`h-full rounded-full transition-all duration-150 ${durBarColor}`}
                        style={{ width: `${durPct}%` }}
                      />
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
                </>
              ) : (
                <span className="text-[10px] text-slate-600">—</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

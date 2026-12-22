import React from 'react';
import {
  Anvil,
  Apple,
  Axe,
  BedDouble,
  Beef,
  Binoculars,
  Biohazard,
  Box,
  Cherry,
  CircleDot,
  Columns3,
  Cpu,
  Crosshair,
  DoorOpen,
  Droplets,
  Egg,
  Fish,
  Flame,
  FlaskConical,
  Gavel,
  Gem,
  HeartPulse,
  Milk,
  Mountain,
  MoveUpRight,
  OctagonAlert,
  Orbit,
  Package,
  Pickaxe,
  Sailboat,
  Shield,
  ShieldCheck,
  Ship,
  Shirt,
  Snowflake,
  Sparkles,
  Sprout,
  Square,
  Sword,
  Syringe,
  Target,
  Tent,
  Trees,
  Trophy,
  Wheat,
  Zap,
} from 'lucide-react';
import { ITEMS } from '../data/items';
import { ItemId } from '../types/game';

interface ItemIconProps {
  itemId: ItemId;
  className?: string;
}

export const ItemIcon: React.FC<ItemIconProps> = ({ itemId, className = 'w-5 h-5' }) => {
  const def = ITEMS[itemId];
  const color = def?.accentColor ?? 'text-slate-200';
  const cls = `${className} ${color}`;

  switch (itemId) {
    case 'wood':
      return <Trees className={cls} />;
    case 'thatch':
      return <Wheat className={cls} />;
    case 'stone':
      return <Mountain className={cls} />;
    case 'flint':
      return <Sparkles className={cls} />;
    case 'metal':
      return <Gem className={cls} />;
    case 'fiber':
      return <Sprout className={cls} />;
    case 'berry':
    case 'narcoberry':
    case 'stimberry':
      return <Cherry className={cls} />;
    case 'stimulant':
      return (
        <FlaskConical
          className={`${className} text-yellow-200 drop-shadow-[0_0_6px_rgba(250,204,21,0.8)]`}
        />
      );
    case 'tropical_fruit':
      return <Apple className={cls} />;
    case 'raw_meat':
      return <Beef className={cls} />;
    case 'cooked_meat':
      return <Flame className={cls} />;
    case 'raw_fish':
      return <Fish className={cls} />;
    case 'egg':
      return <Egg className={cls} />;
    case 'bison_milk':
      return <Milk className={cls} />;
    case 'spoiled_meat':
      return <Biohazard className={cls} />;
    case 'dino_poop':
      return <CircleDot className={cls} />;
    case 'poison_narcotic':
      return <FlaskConical className={cls} />;
    case 'soothing_balm_x10':
      return (
        <FlaskConical
          className={`${className} text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.95)]`}
        />
      );
    case 'gunpowder':
      return <Sparkles className={cls} />;
    case 'medical_brew':
      return <HeartPulse className={cls} />;
    case 'waterskin':
    case 'canteen':
      return <Droplets className={cls} />;
    case 'hide':
      return <Shield className={cls} />;
    case 'charcoal':
      return <Flame className={cls} />;
    case 'alpha_trophy':
      return <Trophy className={cls} />;
    case 'broodmother_trophy':
      return (
        <Trophy
          className={`${className} text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.9)]`}
        />
      );
    case 'megapithecus_trophy':
      return (
        <Trophy
          className={`${className} text-sky-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.9)]`}
        />
      );
    case 'dragon_trophy':
      return (
        <Trophy
          className={`${className} text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.95)]`}
        />
      );
    case 'sovereign_trophy':
      return (
        <Trophy
          className={`${className} text-orange-300 drop-shadow-[0_0_12px_rgba(249,115,22,0.98)]`}
        />
      );

    // Tools & Weapons
    case 'stone_pick':
    case 'metal_pick':
      return <Pickaxe className={cls} />;
    case 'stone_hatchet':
    case 'metal_hatchet':
      return <Axe className={cls} />;
    case 'metal_sickle':
      return <Sprout className={cls} />;
    case 'torch':
      return <Flame className={cls} />;
    case 'spear':
    case 'pike':
      return <Sword className={cls} />;
    case 'wooden_club':
      return <Gavel className={cls} />;
    case 'bow':
    case 'crossbow':
      return <Crosshair className={cls} />;
    case 'longneck_rifle':
    case 'shotgun':
    case 'assault_rifle':
      return <Target className={cls} />;
    case 'tek_rifle':
      return <Zap className={cls} />;
    case 'sovereign_tek_rifle':
      return (
        <Zap
          className={`${className} text-amber-300 drop-shadow-[0_0_10px_rgba(245,158,11,0.95)]`}
        />
      );
    case 'sovereign_tek_blade':
      return (
        <Sword
          className={`${className} text-rose-300 drop-shadow-[0_0_10px_rgba(244,63,94,0.95)]`}
        />
      );
    case 'spyglass':
      return <Binoculars className={cls} />;
    case 'cryopod':
    case 'cryopod_filled':
      return <Snowflake className={cls} />;
    case 'bola':
      return <Orbit className={cls} />;

    // Ammo
    case 'stone_arrow':
      return <MoveUpRight className={cls} />;
    case 'tranq_arrow':
    case 'tranq_dart':
      return <Syringe className={cls} />;
    case 'shocking_tranq_dart':
      return <Zap className={cls} />;
    case 'rifle_ammo':
    case 'shotgun_ammo':
      return <CircleDot className={cls} />;

    // Armor
    case 'cloth_armor':
    case 'hide_chest':
    case 'hide_legs':
    case 'fur_armor':
      return <Shirt className={cls} />;
    case 'flak_chest':
    case 'flak_legs':
      return <Shield className={cls} />;
    case 'tek_armor':
      return <ShieldCheck className={cls} />;
    case 'sovereign_tek_armor':
      return (
        <ShieldCheck
          className={`${className} text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.95)]`}
        />
      );
    case 'mythic_apex_saddle':
      return (
        <ShieldCheck
          className={`${className} text-orange-300 drop-shadow-[0_0_10px_rgba(249,115,22,0.95)]`}
        />
      );
    case 'wyvern_saddle':
      return (
        <ShieldCheck
          className={`${className} text-sky-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.85)]`}
        />
      );
    case 'evolution_giga_saddle':
      return (
        <ShieldCheck
          className={`${className} text-purple-300 drop-shadow-[0_0_10px_rgba(168,85,247,0.95)]`}
        />
      );

    // Traps, Stations & Building
    case 'stone_pillar':
      return <Columns3 className={cls} />;
    case 'bear_trap':
    case 'large_bear_trap':
      return <OctagonAlert className={cls} />;
    case 'campfire':
    case 'refining_forge':
      return <Flame className={cls} />;
    case 'sleeping_bag':
      return <Tent className={cls} />;
    case 'simple_bed':
      return <BedDouble className={cls} />;
    case 'storage_box':
      return <Package className={cls} />;
    case 'mortar_pestle':
      return <FlaskConical className={cls} />;
    case 'smithy':
      return <Anvil className={cls} />;
    case 'fabricator':
      return <Cpu className={cls} />;
    case 'thatch_foundation':
    case 'wood_foundation':
    case 'stone_foundation':
    case 'metal_foundation':
      return <Square className={cls} />;
    case 'thatch_wall':
    case 'wood_wall':
    case 'stone_wall':
    case 'metal_wall':
      return <Box className={cls} />;
    case 'wood_door':
    case 'dino_gate':
      return <DoorOpen className={cls} />;

    // Boats
    case 'wooden_raft':
      return <Sailboat className={cls} />;
    case 'motorboat':
      return <Ship className={cls} />;

    default:
      if (def?.category === 'saddle') {
        return <ShieldCheck className={cls} />;
      }
      return <Sparkles className={cls} />;
  }
};

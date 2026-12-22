import {
  BiomeId,
  CreatureAccessories,
  CreatureArchetype,
  CreatureCategory,
  CreatureConfig,
  CreatureDiet,
  CreatureRarity,
  CreatureScaleAxis,
  CreatureSkillConfig,
  DinoBehavior,
  DinoHabitat,
  DinoSizeClass,
  DinoSpecies,
  DinoTameType,
  ItemId,
  ResourceNodeKind,
  SaddleItemKey,
} from '../../types/game';

export interface CreatureInput {
  id: DinoSpecies;
  name: string;
  category: CreatureCategory;
  rarity: CreatureRarity;
  habitat: DinoHabitat;
  biomes: BiomeId[];
  sizeClass: DinoSizeClass;
  archetype: CreatureArchetype;
  role: string;
  behavior: DinoBehavior;
  diet: CreatureDiet;
  tameType?: DinoTameType;
  tamingMethod?: 'knockout' | 'passive' | 'passive_berry';
  passiveFeedInterval?: number;
  tamingPerFeedRange?: [number, number];
  tamedHpMultiplier?: number;
  canMount: boolean;
  isShoulderPet?: boolean;
  canFly?: boolean;
  canSwim?: boolean;
  canJump?: boolean;
  canCarry?: boolean;
  canAutoForage?: boolean;
  forageRate?: number;
  poopRateMultiplier?: number;
  hasRage?: boolean;
  shoulderWeightMult?: number;
  shoulderInsulates?: boolean;
  shoulderLightColor?: number;
  weightReductions?: Partial<Record<ItemId, number>>;
  specialAbility: string;
  extraAbilities?: string[];
  description: string;
  hp: number;
  torpor: number;
  torporDecayPerSec?: number;
  torporFleeThreshold?: number;
  stamina?: number;
  damage: number;
  maxBiteDamage?: number;
  damageReduction?: number;
  speed: number;
  flySpeed?: number;
  sprintFlySpeed?: number;
  flyStaminaDrainMult?: number;
  weight: number;
  saddleItemId?: SaddleItemKey;
  harvestKinds?: ResourceNodeKind[];
  harvestMultiplier?: number;
  supportsTek?: boolean;
  supportsAlpha?: boolean;
  canBeAlpha?: boolean;
  untameable?: boolean;
  torporImmune?: boolean;
  isUltimateBoss?: boolean;
  skill?: CreatureSkillConfig;
  /** Trục chuẩn hóa kích thước: 'height' (trục Y) hoặc 'length' (chiều dài lớn nhất X/Z) */
  scaleAxis?: CreatureScaleAxis;
  /** Kích thước chuẩn tính bằng đơn vị thế giới (tỷ lệ theo Nhân vật = 1.8) */
  targetSize: number;
  /** Ghi đè tỷ lệ vị trí ngồi (y: tỉ lệ chiều cao lưng, z: tỉ lệ chiều dài thân) */
  saddleOffset?: { y: number; z: number };
  /** Giữ tương thích ngược nếu cần; mặc định suy từ targetSize */
  scale?: number;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  emissiveColor?: number;
  skinPattern?: 'scales' | 'stripes' | 'armor' | 'feathers' | 'leather' | 'plain';
  accessories?: CreatureAccessories;
}

const LENGTH_SCALED_ARCHETYPES: ReadonlySet<CreatureArchetype> = new Set([
  'croc_amphibian',
  'turtle',
  'aquatic_shark',
  'aquatic_cephalopod',
]);

const WINGSPAN_SCALED_ARCHETYPES: ReadonlySet<CreatureArchetype> = new Set([
  'bird_flyer',
  'pterosaur',
  'dragon',
]);

export function getDefaultScaleAxis(archetype: CreatureArchetype): CreatureScaleAxis {
  if (WINGSPAN_SCALED_ARCHETYPES.has(archetype)) return 'wingspan';
  if (LENGTH_SCALED_ARCHETYPES.has(archetype)) return 'length';
  return 'height';
}

function computeSaddleOffset(
  archetype: CreatureArchetype,
  acc: CreatureAccessories
): { y: number; z: number } {
  if (archetype === 'theropod') {
    if (acc.quadrupedStance && acc.sail) {
      // Spinosaurus: ngồi trên vai trước vây buồm để không chìm vào vây
      return { y: 0.45, z: 0.14 };
    }
    if (acc.claws && !acc.sail && !acc.spikes) {
      // Therizinosaurus đứng thẳng: ngồi trên lưng giữa
      return { y: 0.56, z: 0.02 };
    }
    return { y: 0.58, z: 0.03 };
  }
  if (archetype === 'sauropod') {
    // Sauropod cổ rất cao -> lưng ở khoảng 44% tổng chiều cao
    return { y: 0.44, z: 0.0 };
  }
  if (archetype === 'quadruped_armored') {
    if (acc.stegoPlates) return { y: 0.72, z: 0.02 };
    if (acc.tailClub && acc.spikes) return { y: 0.84, z: 0.04 };
    if (acc.frill) return { y: 0.78, z: -0.02 };
    return { y: 0.82, z: 0.0 };
  }
  if (archetype === 'mammal_predator') {
    if (acc.trunk) return { y: 0.8, z: 0.04 };
    return { y: 0.74, z: 0.0 };
  }
  if (archetype === 'bird_flyer') {
    return { y: 0.66, z: 0.02 };
  }
  if (archetype === 'pterosaur') {
    return { y: 0.58, z: 0.0 };
  }
  if (archetype === 'dragon') {
    return { y: 0.52, z: 0.04 };
  }
  if (archetype === 'aquatic_shark') {
    return { y: 0.72, z: 0.08 };
  }
  if (archetype === 'aquatic_cephalopod') {
    return { y: 0.76, z: 0.1 };
  }
  if (archetype === 'croc_amphibian') {
    if (acc.crabClaws) return { y: 0.78, z: 0.0 };
    if (acc.frogBody) return { y: 0.82, z: -0.04 };
    return { y: 0.76, z: 0.04 };
  }
  if (archetype === 'turtle') {
    return { y: 0.9, z: 0.0 };
  }
  return { y: 0.82, z: 0.0 };
}

function computeNormalizedBounds(
  archetype: CreatureArchetype,
  scaleAxis: CreatureScaleAxis,
  targetSize: number,
  acc: CreatureAccessories
): { height: number; radius: number } {
  let height: number;
  let radius: number;

  if (scaleAxis === 'wingspan') {
    // targetSize là sải cánh chuẩn (Pteranodon 3.8, Argentavis 6.0, Wyvern/Rồng 9.2–12.0)
    if (archetype === 'dragon') {
      height = targetSize * 0.46;
      radius = targetSize * 0.24;
    } else if (archetype === 'bird_flyer') {
      height = targetSize * 0.44;
      radius = targetSize * 0.24;
    } else {
      // pterosaur
      height = targetSize * 0.4;
      radius = targetSize * 0.22;
    }
  } else if (scaleAxis === 'height') {
    height = targetSize;
    if (archetype === 'sauropod') {
      radius = targetSize * 0.28;
    } else if (archetype === 'dragon') {
      radius = targetSize * 0.36;
    } else if (archetype === 'quadruped_armored') {
      // Thú 4 chân bọc giáp (Trike, Anky, Doed, Stego, Boaratos): chiều dài ~1.95× chiều cao
      radius = targetSize * 0.56;
    } else if (archetype === 'theropod') {
      radius = acc.quadrupedStance ? targetSize * 0.42 : targetSize * 0.36;
    } else if (archetype === 'mammal_predator') {
      radius = acc.trunk ? targetSize * 0.42 : targetSize * 0.44;
    } else if (archetype === 'bird_flyer' || archetype === 'pterosaur') {
      radius = targetSize * 0.36;
    } else {
      // small_pet_insect (Dodo, Cat, Parrot, Bulbdog...)
      radius = targetSize * 0.46;
    }
  } else {
    // scaleAxis === 'length' (chiều dài lớn nhất trục Z/X = targetSize)
    if (archetype === 'quadruped_armored') {
      const hRatio = acc.stegoPlates ? 0.58 : acc.frill ? 0.56 : acc.tailClub && acc.spikes ? 0.48 : 0.54;
      height = targetSize * hRatio;
      radius = targetSize * 0.35;
    } else if (archetype === 'croc_amphibian') {
      const hRatio = acc.crabClaws ? 0.56 : acc.frogBody ? 0.52 : 0.28;
      height = targetSize * hRatio;
      radius = targetSize * (acc.crabClaws || acc.frogBody ? 0.38 : 0.28);
    } else if (archetype === 'turtle') {
      height = targetSize * 0.48;
      radius = targetSize * 0.38;
    } else if (archetype === 'aquatic_shark') {
      height = targetSize * 0.36;
      radius = targetSize * 0.28;
    } else if (archetype === 'aquatic_cephalopod') {
      height = targetSize * 0.38;
      radius = targetSize * 0.28;
    } else {
      // Castoroides, Araneo, Maewing, Armadoggo
      height = targetSize * 0.5;
      radius = targetSize * 0.36;
    }
  }

  return {
    height: Number(Math.max(0.45, height).toFixed(2)),
    radius: Number(Math.max(0.34, Math.min(14.5, radius)).toFixed(2)),
  };
}

export function defineCreature(c: CreatureInput): CreatureConfig {
  const acc = c.accessories ?? {};
  const scaleAxis = c.scaleAxis ?? getDefaultScaleAxis(c.archetype);
  const targetSize = c.targetSize;
  const saddleOffset = c.saddleOffset ?? computeSaddleOffset(c.archetype, acc);
  const { height, radius } = computeNormalizedBounds(
    c.archetype,
    scaleAxis,
    targetSize,
    acc
  );

  const favoriteFood: 'berry' | 'raw_meat' | 'raw_fish' =
    c.diet === 'herbivore'
      ? 'berry'
      : c.diet === 'piscivore'
      ? 'raw_fish'
      : 'raw_meat';

  const acceptedFoods: ItemId[] =
    c.diet === 'herbivore'
      ? ['berry', 'tropical_fruit']
      : c.diet === 'piscivore'
      ? ['raw_fish', 'raw_meat']
      : c.diet === 'omnivore'
      ? ['berry', 'tropical_fruit', 'raw_meat', 'raw_fish']
      : ['raw_meat', 'raw_fish'];

  const isPassive = (c.tameType ?? 'knockout') === 'passive';
  const tamingPerFeed = c.tamingPerFeedRange
    ? Number(((c.tamingPerFeedRange[0] + c.tamingPerFeedRange[1]) * 0.5).toFixed(1))
    : c.rarity === 'super_rare'
    ? 8
    : c.rarity === 'mythic'
    ? 10
    : c.rarity === 'rare'
    ? 15
    : c.rarity === 'uncommon'
    ? 20
    : isPassive
    ? 34
    : 26;

  const resolvedCanBeAlpha =
    c.canBeAlpha !== undefined
      ? c.canBeAlpha
      : !c.isShoulderPet && c.behavior !== 'passive';

  const walkSpeed = Math.max(2.0, Number((c.speed * 0.34).toFixed(1)));
  const runSpeed = c.speed;
  const isFlyer = Boolean(c.canFly || c.habitat === 'air');
  const isSwim = Boolean(c.canSwim || c.habitat === 'aquatic' || c.habitat === 'semi_aquatic');

  const abilities: string[] = [c.specialAbility, ...(c.extraAbilities ?? [])];
  if (c.skill) {
    abilities.push(`Kỹ năng [F]: ${c.skill.name} — ${c.skill.description}`);
  }
  if (c.supportsTek && resolvedCanBeAlpha) {
    abilities.push('Có biến thể Tek (8%) & Đột biến Alpha x2 sức mạnh (6.5%)');
  } else if (c.supportsTek) {
    abilities.push('Có biến thể Tek (8%)');
  } else if (resolvedCanBeAlpha) {
    abilities.push('Có thể đột biến Alpha (6.5% • HP & ST x2, rơi Thuốc x10)');
  } else if (c.canBeAlpha === false) {
    abilities.push('Miễn nhiễm đột biến Alpha');
  }

  return {
    id: c.id,
    species: c.id,
    name: c.name,
    category: c.category,
    rarity: c.rarity,
    habitat: c.habitat,
    biomes: c.biomes,
    sizeClass: c.sizeClass,
    archetype: c.archetype,
    role: c.role,
    behavior: c.behavior,
    diet: c.diet,
    tameType: c.tameType ?? 'knockout',
    tamingMethod: c.tamingMethod ?? (isPassive ? 'passive' : 'knockout'),
    passiveFeedInterval: c.passiveFeedInterval,
    tamingPerFeedRange: c.tamingPerFeedRange,
    tamedHpMultiplier: c.tamedHpMultiplier,
    canMount: c.canMount,
    isShoulderPet: Boolean(c.isShoulderPet),
    canFly: isFlyer,
    canSwim: isSwim,
    canJump: Boolean(c.canJump),
    canCarry: Boolean(c.canCarry),
    canAutoForage: Boolean(c.canAutoForage),
    forageRate: c.forageRate ?? 1.0,
    poopRateMultiplier: c.poopRateMultiplier ?? 1.0,
    hasRage: Boolean(c.hasRage),
    shoulderWeightMult: c.shoulderWeightMult,
    shoulderInsulates: c.shoulderInsulates,
    shoulderLightColor: c.shoulderLightColor,
    weightReductions: c.weightReductions ?? {},
    specialAbility: c.specialAbility,
    abilities,
    description: c.description,

    hp: c.hp,
    torpor: c.torpor,
    damage: c.damage,
    speed: c.speed,
    weight: c.weight,
    baseHp: c.hp,
    baseTorpor: c.torpor,
    baseStamina: c.stamina ?? Math.round(120 + c.speed * 8),
    baseWeight: c.weight,

    favoriteFood,
    acceptedFoods,
    tamingPerFeed,
    saddleItemId: c.canMount ? c.saddleItemId : undefined,

    walkSpeed,
    runSpeed,
    swimSpeed: isSwim ? Math.max(10.5, Number((c.speed * 1.1).toFixed(1))) : undefined,
    flySpeed: isFlyer
      ? c.flySpeed ?? Math.max(14.5, Number((c.speed * 1.28).toFixed(1)))
      : undefined,
    sprintFlySpeed: isFlyer
      ? c.sprintFlySpeed ??
        Math.round((c.flySpeed ?? Math.max(14.5, c.speed * 1.28)) * 1.45)
      : undefined,
    flyStaminaDrainMult: c.flyStaminaDrainMult ?? 1.0,
    wildDamage:
      c.behavior === 'passive'
        ? 0
        : c.isUltimateBoss || c.maxBiteDamage !== undefined
        ? c.damage
        : Math.round(c.damage * 0.72),
    riddenDamage: c.damage,
    maxBiteDamage: c.maxBiteDamage,
    damageReduction: c.damageReduction,
    attackRange: Number(
      Math.max(2.6, c.isUltimateBoss ? radius * 1.65 + 4.5 : radius * 2.0 + 1.2).toFixed(1)
    ),
    detectRange:
      c.behavior === 'aggressive'
        ? c.isUltimateBoss
          ? 52
          : c.rarity === 'super_rare'
          ? 38
          : c.rarity === 'mythic'
          ? 24
          : 16
        : c.behavior === 'territorial'
        ? 11
        : 0,
    radius,
    height,
    harvestKinds: c.harvestKinds,
    harvestMultiplier: c.harvestMultiplier,
    torporDecayPerSec:
      c.torporDecayPerSec ??
      (c.rarity === 'super_rare'
        ? 12
        : c.rarity === 'mythic'
        ? 2.6
        : c.rarity === 'rare'
        ? 2.1
        : 1.5),
    torporFleeThreshold: c.torporFleeThreshold,
    supportsTek: c.supportsTek,
    supportsAlpha: c.supportsAlpha ?? resolvedCanBeAlpha,
    canBeAlpha: resolvedCanBeAlpha,
    untameable: Boolean(c.untameable),
    torporImmune: Boolean(c.torporImmune || c.untameable),
    isUltimateBoss: Boolean(c.isUltimateBoss),
    skill: c.skill,

    scaleAxis,
    targetSize,
    saddleOffset,
    scale: c.scale ?? Number((targetSize / 2.2).toFixed(2)),
    primaryColor: c.primaryColor,
    secondaryColor: c.secondaryColor,
    accentColor: c.accentColor,
    emissiveColor: c.emissiveColor,
    skinPattern: c.skinPattern ?? 'scales',
    accessories: acc,
  };
}

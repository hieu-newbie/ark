export type GraphicsQuality = 'low' | 'medium' | 'high';

export type FpsLimitOption = 30 | 60;

export type ControlMode = 'auto' | 'pc' | 'mobile';

export type CameraMode = 'first' | 'third';

export type GameScreen = 'menu' | 'playing';

export type ResourceItemKey =
  | 'wood'
  | 'thatch'
  | 'stone'
  | 'flint'
  | 'metal'
  | 'fiber'
  | 'berry'
  | 'narcoberry'
  | 'stimberry'
  | 'stimulant'
  | 'tropical_fruit'
  | 'raw_meat'
  | 'cooked_meat'
  | 'raw_fish'
  | 'egg'
  | 'bison_milk'
  | 'spoiled_meat'
  | 'dino_poop'
  | 'poison_narcotic'
  | 'soothing_balm_x10'
  | 'gunpowder'
  | 'medical_brew'
  | 'waterskin'
  | 'canteen'
  | 'hide'
  | 'charcoal'
  | 'alpha_trophy';

export type ToolItemKey =
  | 'stone_pick'
  | 'stone_hatchet'
  | 'metal_pick'
  | 'metal_hatchet'
  | 'metal_sickle'
  | 'torch'
  | 'spear'
  | 'pike'
  | 'wooden_club'
  | 'bow'
  | 'crossbow'
  | 'longneck_rifle'
  | 'shotgun'
  | 'assault_rifle'
  | 'tek_rifle'
  | 'sovereign_tek_rifle'
  | 'sovereign_tek_blade'
  | 'spyglass'
  | 'cryopod'
  | 'cryopod_filled'
  | 'bola';

export type BuildingItemKey =
  | 'campfire'
  | 'sleeping_bag'
  | 'simple_bed'
  | 'storage_box'
  | 'mortar_pestle'
  | 'refining_forge'
  | 'smithy'
  | 'fabricator'
  | 'thatch_foundation'
  | 'thatch_wall'
  | 'wood_foundation'
  | 'wood_wall'
  | 'wood_door'
  | 'stone_foundation'
  | 'stone_wall'
  | 'dino_gate'
  | 'metal_foundation'
  | 'metal_wall'
  | 'broodmother_trophy'
  | 'megapithecus_trophy'
  | 'dragon_trophy'
  | 'sovereign_trophy';

export type TrapItemKey = 'stone_pillar' | 'bear_trap' | 'large_bear_trap' | BuildingItemKey;

export type BoatItemKey = 'wooden_raft' | 'motorboat';

export type ArmorSlot = 'chest' | 'legs';

export type ArmorItemKey =
  | 'cloth_armor'
  | 'hide_chest'
  | 'hide_legs'
  | 'fur_armor'
  | 'flak_chest'
  | 'flak_legs'
  | 'tek_armor'
  | 'sovereign_tek_armor';

export type BowAmmoKey = 'stone_arrow' | 'tranq_arrow';
export type RifleAmmoKey = 'rifle_ammo' | 'tranq_dart' | 'shocking_tranq_dart';
export type ShotgunAmmoKey = 'shotgun_ammo';
export type AmmoItemKey = BowAmmoKey | RifleAmmoKey | ShotgunAmmoKey;
export type TekRifleMode = 'plasma' | 'tranq';

/** 5 hạng Yên đa năng + 4 bộ Yên chuyên dụng cho T-Rex, Spino, Giga, Titanosaur */
export type SaddleItemKey =
  | 'saddle_tier1'
  | 'saddle_utility'
  | 'saddle_tier2'
  | 'saddle_apex'
  | 'saddle_dragon'
  | 'wyvern_saddle'
  | 'rex_saddle'
  | 'spino_saddle'
  | 'giga_saddle'
  | 'evolution_giga_saddle'
  | 'titanosaur_saddle'
  | 'mythic_apex_saddle';

export type ItemId =
  | ResourceItemKey
  | ToolItemKey
  | TrapItemKey
  | BoatItemKey
  | ArmorItemKey
  | AmmoItemKey
  | SaddleItemKey;

export type ItemCategory =
  | 'resource'
  | 'consumable'
  | 'tool'
  | 'weapon'
  | 'armor'
  | 'ammo'
  | 'saddle'
  | 'trap'
  | 'boat'
  | 'trophy';

export type EngramCategory =
  | 'tools_weapons'
  | 'armor_survival'
  | 'saddles'
  | 'building_traps'
  | 'tek';

export type ResourceNodeKind = 'tree' | 'rock' | 'metal_rock' | 'bush' | 'fish';

export type TreeTier = 'small' | 'medium' | 'large';

export type BiomeId = 'beach' | 'jungle' | 'snow' | 'desert' | 'swamp' | 'ocean';

export type TemperatureStatus = 'normal' | 'cold' | 'hot';

export type CreatureArchetype =
  | 'theropod'
  | 'quadruped_armored'
  | 'sauropod'
  | 'mammal_predator'
  | 'bird_flyer'
  | 'pterosaur'
  | 'dragon'
  | 'aquatic_shark'
  | 'aquatic_cephalopod'
  | 'croc_amphibian'
  | 'turtle'
  | 'small_pet_insect';

export type CreatureCategory =
  | 'land_combat'
  | 'utility_support'
  | 'ocean_amphibian'
  | 'flyer'
  | 'dragontopia'
  | 'shoulder_pet';

export type CreatureRarity = 'common' | 'uncommon' | 'rare' | 'mythic' | 'super_rare';

export type CreatureDiet = 'herbivore' | 'carnivore' | 'piscivore' | 'omnivore';

export type CreatureSkillType =
  | 'fire_breath'
  | 'lightning_breath'
  | 'ice_breath'
  | 'poison_spit'
  | 'shadow_orb'
  | 'light_beam'
  | 'tri_breath'
  | 'dragon_nova'
  | 'spine_barrage'
  | 'web_shot'
  | 'sonic_blast'
  | 'ink_cloud'
  | 'rage_roar'
  | 'rally_roar'
  | 'stun_roar'
  | 'pack_howl'
  | 'heal_pulse'
  | 'quake_stomp'
  | 'tail_sweep'
  | 'fire_charge'
  | 'shadow_pounce'
  | 'claw_frenzy'
  | 'bleed_bite'
  | 'glide_boost'
  | 'radar_pulse'
  | 'shell_fortress'
  | 'water_surge'
  | 'seismic_roar'
  | 'wing_gust';

export type CreatureScaleAxis = 'height' | 'length' | 'wingspan';

export interface CreatureAccessories {
  horns?: boolean;
  bullHorns?: boolean; // Cặp sừng bò uốn cong 2 bên (Giant Bison)
  spikes?: boolean;
  sail?: boolean; // Vây buồm lưng (Spinosaurus bán nguyệt lớn, Acrocanthosaurus)
  stegoPlates?: boolean; // 2 hàng vây giáp hình thoi dọc sống lưng (Stegosaurus)
  tailSpikes?: boolean; // 4 gai đuôi thagomizer (Stegosaurus)
  tailClub?: boolean; // Chùy đuôi lớn (Ankylosaurus, Doedicurus, Gargantar)
  wings?: boolean;
  extraWings?: boolean; // 4 cánh cho Xeranox & Rhyniognatha
  heads?: 1 | 2 | 3; // 2 đầu cho Khoron, 3 đầu cho Cerberax
  crest?: boolean;
  tusks?: boolean;
  downwardTusks?: boolean; // Ngà cong ngược hướng xuống đặc trưng Deinotherium
  trunk?: boolean; // Vòi dài + dáng voi cổ đại (Mammoth, Deinotherium)
  lureLight?: boolean; // Đèn phát sáng cho Anglerfish / Bulbdog
  furMane?: boolean;
  claws?: boolean;
  spiderLegs?: boolean;
  crabClaws?: boolean; // Dáng cua 2 càng khổng lồ (Karkinos)
  frill?: boolean;
  crocSnout?: boolean; // Mõm dài hẹp kiểu cá sấu (Spinosaurus, Baryonyx)
  quadrupedStance?: boolean; // Dáng 4 chân thấp/bán 2 chân (Spinosaurus)
  birdPet?: boolean; // Dáng chim 2 chân + mỏ cong (Dodo, Parrot)
  frogBody?: boolean; // Dáng ếch không đuôi (Beelzebufo)
  beaverTail?: boolean; // Đuôi dẹt rộng (Castoroides)
  woollyBody?: boolean; // Bộ lông cừu trắng dày xốp (Ovis)
  dorsalRockPlates?: boolean; // Các mỏm giáp đá lớn dọc sống lưng (Titanosaur)
  obsidianTitan?: boolean; // Giáp đá hắc diện thạch + vân dung nham phát sáng (Titan Chúa Tể)
  evolutionCrystals?: boolean; // Sống lưng tinh thể năng lượng tím-xanh lam (Evolution Giga)
}

export interface CreatureSkillConfig {
  type: CreatureSkillType;
  name: string;
  description: string;
  cooldown: number;
  staminaCost: number;
  colorHex: number;
  damageMultiplier?: number;
}

export type DinoSpecies =
  // Sinh Vật Tối Thượng (1) & Chiến đấu Cạn (23)
  | 'apex_sovereign'
  | 'giganotosaurus'
  | 'evolution_giga'
  | 'carcharodontosaurus'
  | 'rex'
  | 'therizinosaurus'
  | 'dreadnoughtus'
  | 'acrocanthosaurus'
  | 'cerberax'
  | 'boaratos'
  | 'pyromane'
  | 'shadowmane'
  | 'megaraptor'
  | 'megatherium'
  | 'thylacoleo'
  | 'velonasaur'
  | 'managarmr'
  | 'araneo'
  | 'allosaurus'
  | 'carnotaurus'
  | 'raptor'
  | 'dilophosaur'
  | 'direwolf'
  | 'dire_bear'
  | 'woolly_rhino'
  // Khai thác, Hỗ trợ & Thú vai (23)
  | 'ankylosaurus'
  | 'doedicurus'
  | 'deinotherium'
  | 'mammoth'
  | 'castoroides'
  | 'magmasaur'
  | 'giant_bison'
  | 'stegosaurus'
  | 'trike'
  | 'brontosaurus'
  | 'titanosaur'
  | 'parasaur'
  | 'dodo'
  | 'moschops'
  | 'phiomia'
  | 'ovis'
  | 'yutyrannus'
  | 'daeodon'
  | 'maewing'
  | 'armadoggo'
  | 'cat'
  | 'drakeling'
  | 'parrot'
  | 'sinomacrops'
  | 'bulbdog'
  | 'otter'
  | 'cosmo'
  // Đại dương & Lưỡng cư (19)
  | 'tusoteuthis'
  | 'shastasaurus'
  | 'palaeoctopus'
  | 'helicoprion'
  | 'basilosaurus'
  | 'mosasaurus'
  | 'plesiosaur'
  | 'megalodon'
  | 'dunkleosteus'
  | 'anglerfish'
  | 'archelon'
  | 'grand_tortugar'
  | 'deinosuchus'
  | 'spinosaurus'
  | 'baryonyx'
  | 'karkinos'
  | 'beelzebufo'
  | 'sarco'
  | 'carbonemys'
  // Thú bay & 12 Rồng Dragontopia (24)
  | 'argentavis'
  | 'rhyniognatha'
  | 'quetzal'
  | 'desmodus'
  | 'fire_wyvern'
  | 'lightning_wyvern'
  | 'ice_wyvern'
  | 'storm_wyvern'
  | 'snow_owl'
  | 'rock_drake'
  | 'griffin'
  | 'pteranodon'
  | 'tapejara'
  | 'qilin'
  | 'zuffin'
  | 'silvanor'
  | 'vitryon'
  | 'nanuqo'
  | 'pyraxus'
  | 'gargantar'
  | 'umbra'
  | 'lumina'
  | 'khoron'
  | 'xeranox'
  | 'drathorak';

export interface TamedDinoMarker {
  id: string;
  name: string;
  species: DinoSpecies;
  x: number;
  z: number;
  isRidden: boolean;
  isPinged?: boolean;
}

export interface TamedDinoSummary {
  id: string;
  species: DinoSpecies;
  variant: DinoVariant;
  name: string;
  displayName: string;
  level: number;
  hp: number;
  maxHp: number;
  biome: BiomeId;
  distance: number;
  tamedBehavior: TamedBehavior;
  canAutoForage: boolean;
  isAutoForaging: boolean;
  isForageBagFull: boolean;
  isRidden: boolean;
  isShoulder: boolean;
  hasSaddle: boolean;
  equippedSaddle: SaddleItemKey | null;
  saddleArmor: number;
  canMount: boolean;
  inInteractRange: boolean;
  recallCooldown: number;
  pingRemaining: number;
  inventoryCount: number;
  isRegeneratingHp?: boolean;
  regenBoosted?: boolean;
  untameable?: boolean;
  torporImmune?: boolean;
  isUltimateBoss?: boolean;
  isEnraged?: boolean;
  seismicWarning?: boolean;
}

export type DinoHabitat = 'land' | 'semi_aquatic' | 'aquatic' | 'air';

export type DinoBehavior = 'passive' | 'neutral' | 'aggressive' | 'territorial';

export type DinoTameType = 'knockout' | 'passive';

export type DinoVariant = 'normal' | 'tek' | 'alpha';

export type DinoSizeClass = 'small' | 'medium' | 'large';

export type TamedBehavior = 'tamed_attack' | 'tamed_stay' | 'tamed_follow';
export type FollowDistanceMode = 'near' | 'medium' | 'far';

export type DinoAIState =
  | 'wander'
  | 'flee'
  | 'torpor_flee'
  | 'warning'
  | 'chase'
  | 'attack'
  | 'unconscious'
  | 'dead'
  | 'tamed_attack'
  | 'tamed_stay'
  | 'tamed_follow'
  | 'ridden'
  | 'shoulder'
  | 'carried';

export interface CryopodDinoData {
  species: DinoSpecies;
  variant: DinoVariant;
  name: string;
  displayName: string;
  level: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  maxWeight: number;
  hasSaddle: boolean;
  equippedSaddle?: SaddleItemKey | null;
  tamedPreference: TamedBehavior;
  followDistance?: FollowDistanceMode;
  isAutoForaging?: boolean;
  forageAnchor?: { x: number; z: number } | null;
  inventory: InventoryItem[];
}

export interface ItemDefinition {
  id: ItemId;
  name: string;
  shortName: string;
  description: string;
  category: ItemCategory;
  stackable: boolean;
  weight: number;
  maxDurability?: number;
  toolType?: 'axe' | 'pick' | 'sickle' | 'weapon';
  damage?: number;
  torpor?: number;
  torporDot?: number;
  torporDotDuration?: number;
  spoilTime?: number;
  spoilSeconds?: number;
  spoilsInto?: ItemId;
  reach?: number;
  isRanged?: boolean;
  emitsLight?: boolean;
  foodRestore?: number;
  waterRestore?: number;
  hpRestore?: number;
  staminaRestore?: number;
  isWaterContainer?: boolean;
  armor?: number;
  armorSlot?: ArmorSlot;
  coldImmune?: boolean;
  heatImmune?: boolean;
  coldResist?: number;
  heatResist?: number;
  speedBonus?: number;
  jumpBonus?: number;
  mountDamageBonus?: number;
  saddleTier?: SaddleItemKey;
  fireModes?: {
    plasmaMode: { damage: number; torpor: number; color: string };
    tranqMode: { damage: number; torpor: number; color: string };
  };
  accentColor: string;
}

export interface RecipeIngredient {
  itemId: ItemId;
  amount: number;
  altItemId?: ItemId;
  altAmount?: number;
}

export interface RecipeDefinition {
  id: string;
  engramId: string;
  outputItemId: ItemId;
  outputQuantity: number;
  xpReward: number;
  craftTimeMs: number;
  craftedAt?: 'mortar_pestle' | 'smithy' | 'fabricator';
  waterCost?: number;
  ingredients: RecipeIngredient[];
}

export interface EngramDefinition {
  id: string;
  name: string;
  description: string;
  requiredLevel: number;
  cost: number;
  category: EngramCategory;
  iconItemId: ItemId;
  unlocksRecipes: string[];
  unlockedByDefault?: boolean;
}

export interface InventoryItem {
  uid: string;
  itemId: ItemId;
  quantity: number;
  durability?: number;
  maxDurability?: number;
  spoilRemaining?: number; // Thời gian hết hạn còn lại (giây) cho Thịt sống / Thịt cá
  cryoData?: CryopodDinoData; // Dữ liệu thú lưu bên trong Cầu Cryopod
}

export interface EquippedArmorState {
  chest: InventoryItem | null;
  legs: InventoryItem | null;
}

export interface RespawnPoint {
  x: number;
  y: number;
  z: number;
  kind: 'sleeping_bag' | 'simple_bed';
  trapId: string;
}

export interface PlayerStats {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  food: number;
  maxFood: number;
  water: number;
  maxWater: number;
  maxWeight: number;
  meleeMultiplier: number; // 1.0 = 100%
  speedMultiplier?: number; // 1.0 = 100%
}

export type StatUpgradeKey = 'hp' | 'stamina' | 'food' | 'water' | 'weight' | 'melee' | 'speed';

export interface GameMultipliers {
  harvestRate: number; // 1x..10x
  tamingSpeed: number; // 1x..10x
  xpMultiplier: number; // 1x..10x
  foodWaterDrain: number; // 0.2x..2.0x
}

export interface GameSettings {
  quality: GraphicsQuality;
  controlMode: ControlMode;
  cameraSensitivity: number; // 0.3..2.0 (lưu vào localStorage)
  fpsLimit: FpsLimitOption; // 30 hoặc 60 FPS (giới hạn tần số quét chống nóng máy)
  showFps: boolean; // Bật/tắt bộ đếm FPS gọn ở góc màn hình
  soundVolume: number; // 0.0..1.0 âm lượng Web Audio
  soundMuted: boolean; // Tắt/Bật âm thanh
  multipliers: GameMultipliers;
}

export type RespawnMode = 'bed' | 'beach';

export interface BedMarker {
  id: string;
  kind: 'sleeping_bag' | 'simple_bed';
  name: string;
  x: number;
  z: number;
}

export interface BoatMarker {
  id: string;
  kind: BoatItemKey;
  name: string;
  x: number;
  z: number;
  isMounted: boolean;
}

export interface BoatHint {
  id: string;
  kind: BoatItemKey;
  name: string;
  hp: number;
  maxHp: number;
  distance: number;
  cargoUsed: number;
  maxSlots: number;
  passengerCount: number;
  maxDinos: number;
  hasHeadlight: boolean;
}

export interface BoatSnapshot {
  id: string;
  kind: BoatItemKey;
  name: string;
  hp: number;
  maxHp: number;
  speed: number;
  maxSpeed: number;
  maxSlots: number;
  maxDinos: number;
  passengerCount: number;
  passengerNames: string[];
  hasHeadlight: boolean;
  headlightOn: boolean;
  inventory: InventoryItem[];
  position: { x: number; y: number; z: number };
}

export interface BuildingHint {
  id: string;
  kind: BuildingItemKey;
  name: string;
  distance: number;
  isDoor: boolean;
  isOpen: boolean;
  hasStationUI: boolean;
  isLit: boolean;
}

export interface StationSnapshot {
  id: string;
  kind: BuildingItemKey;
  name: string;
  isLit: boolean;
  fuelRemaining: number;
  processProgress: number; // 0..1
  inventory: InventoryItem[];
  maxSlots: number;
  position: { x: number; y: number; z: number };
  isRespawnPoint: boolean;
}

export interface ResourceNodeData {
  id: string;
  kind: ResourceNodeKind;
  name: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  trunkRadius?: number;
  treeTier?: TreeTier;
  hp: number;
  maxHp: number;
  depleted: boolean;
  respawnTimer: number;
}

export interface TargetHint {
  id: string;
  name: string;
  kind: ResourceNodeKind;
  hp: number;
  maxHp: number;
  treeTier?: TreeTier;
  requiresAxe?: boolean;
  distance?: number;
}

export interface PickupToast {
  id: string;
  text: string;
  variant?: 'default' | 'levelup' | 'warning';
  createdAt: number;
}

/** Cấu hình Data-Driven thống nhất cho toàn bộ 60+ sinh vật + 12 khung hình thể 3D */
export interface CreatureConfig {
  id: DinoSpecies;
  species: DinoSpecies;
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
  tameType: DinoTameType;
  tamingMethod?: 'knockout' | 'passive' | 'passive_berry';
  passiveFeedInterval?: number; // Thời gian nghỉ tiêu hóa giữa 2 lần đút ăn (vd: 45s cho Titanosaur)
  tamingPerFeedRange?: [number, number]; // Biên độ % thuần mỗi lần cho ăn (vd: [2, 3] cho Titanosaur)
  tamedHpMultiplier?: number; // Hệ số cân bằng HP ngay sau khi thuần hóa (vd: 0.4 cho Giganotosaurus: 50k -> 20k)
  canMount: boolean;
  isShoulderPet: boolean;
  canFly?: boolean;
  canSwim?: boolean;
  canJump?: boolean;
  canCarry?: boolean;
  canAutoForage?: boolean; // Có thể bật chế độ Tự tìm hoa quả (Gia súc/Ăn cỏ)
  forageRate?: number; // Hệ số năng suất tìm hoa quả (mặc định 1.0)
  poopRateMultiplier?: number; // Hệ số tốc độ thải Phân khủng long (Phiomia = 3.0)
  hasRage?: boolean; // Thanh Cuồng nộ cho Giganotosaurus
  shoulderWeightMult?: number; // vd: 0.5 cho Cat (-50%), 0.75 cho Drakeling/Sinomacrops
  shoulderInsulates?: boolean; // Otter điều hòa nhiệt độ
  shoulderLightColor?: number; // Bulbdog / Drakeling / Pyromane phát sáng
  weightReductions: Partial<Record<ItemId, number>>;
  specialAbility: string;
  abilities: string[];
  description: string;

  // Chỉ số sinh tồn & chiến đấu
  hp: number;
  torpor: number;
  damage: number;
  speed: number;
  weight: number;
  baseHp: number;
  baseTorpor: number;
  baseStamina: number;
  baseWeight: number;

  favoriteFood: 'berry' | 'raw_meat' | 'raw_fish';
  acceptedFoods: ItemId[];
  tamingPerFeed: number;
  saddleItemId?: SaddleItemKey;

  walkSpeed: number;
  runSpeed: number;
  swimSpeed?: number;
  flySpeed?: number;
  sprintFlySpeed?: number;
  flyStaminaDrainMult?: number;
  wildDamage: number;
  riddenDamage: number;
  maxBiteDamage?: number; // Trần sát thương cận chiến cứng (vd: 500 cho Evolution Giga)
  damageReduction?: number; // Tỉ lệ giáp tự nhiên giảm sát thương HP nhận vào (vd: 0.45 cho Evolution Giga)
  attackRange: number;
  detectRange: number;
  radius: number;
  height: number;
  harvestKinds?: ResourceNodeKind[];
  harvestMultiplier?: number;
  torporDecayPerSec: number;
  torporFleeThreshold?: number; // Ngưỡng % độ mê bắt đầu hoảng loạn bỏ chạy (mặc định 0.75; Evolution Giga = 0.97)
  supportsTek?: boolean;
  supportsAlpha?: boolean;
  canBeAlpha?: boolean; // false = tuyệt đối không bao giờ đột biến Alpha (Giganotosaurus, Titanosaur)
  untameable?: boolean; // true = tuyệt đối không thể thu phục (Titan Chúa Tể)
  torporImmune?: boolean; // true = miễn nhiễm 100% gây mê & tên/đạn độc
  isUltimateBoss?: boolean; // true = Sinh Vật Tối Thượng 150.000 HP
  skill?: CreatureSkillConfig;

  // Thông số tạo hình 3D theo 12 Khung Hình Thể (Archetype) & Chuẩn kích thước theo Player = 1.8m
  scaleAxis: CreatureScaleAxis;
  targetSize: number; // Chiều cao (height) hoặc chiều dài lớn nhất X/Z (length) chuẩn tính theo mét
  saddleOffset: { y: number; z: number }; // Tỉ lệ vị trí yên ngồi theo chiều cao & chiều dài model
  scale: number;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  emissiveColor?: number;
  skinPattern?: 'scales' | 'stripes' | 'armor' | 'feathers' | 'leather' | 'plain';
  accessories?: CreatureAccessories;
}

export type DinoSpeciesConfig = CreatureConfig;

export interface DinoSnapshot {
  id: string;
  species: DinoSpecies;
  variant: DinoVariant;
  isAlpha: boolean;
  sizeClass: DinoSizeClass;
  name: string;
  displayName: string;
  habitat: DinoHabitat;
  category: CreatureCategory;
  rarity: CreatureRarity;
  tameType: DinoTameType;
  level: number;
  hp: number;
  maxHp: number;
  torpor: number;
  maxTorpor: number;
  stamina: number;
  maxStamina: number;
  weight: number;
  maxWeight: number;
  rage: number; // 0..100 cho Giganotosaurus
  hasRage: boolean;
  tamingProgress: number;
  tamingMultiplier: number; // 1 mặc định, 10 khi đã dùng Thuốc Thuần Hóa x10
  passiveFeedCooldown: number; // Thời gian nghỉ tiêu hóa còn lại (giây) cho thú thuần thụ động
  tamed: boolean;
  isUnclaimed: boolean;
  ownerId: string | null;
  ownerName?: string | null;
  hasSaddle: boolean;
  equippedSaddle: SaddleItemKey | null;
  saddleArmor: number;
  canMount: boolean;
  isShoulderPet: boolean;
  canFly: boolean;
  canSwim: boolean;
  canCarry: boolean;
  canAutoForage: boolean;
  forageRate: number;
  tamedBehavior: TamedBehavior;
  followDistance: FollowDistanceMode;
  isAutoForaging: boolean;
  isAttackingTarget: boolean;
  isForageBagFull: boolean;
  isGrazing: boolean;
  isFlying: boolean;
  isCurled: boolean;
  isBolaTrapped: boolean;
  bolaRemaining: number;
  bearTrapRemaining: number;
  waterBuffTimer: number;
  rallyBuffTimer: number;
  poisonRemaining: number;
  skillCooldown: number;
  skillName: string | null;
  carriedDinoName: string | null;
  inventory: InventoryItem[];
  aiState: DinoAIState;
  behavior: DinoBehavior;
  favoriteFood: 'berry' | 'raw_meat' | 'raw_fish';
  acceptedFoods: ItemId[];
  saddleItemId?: SaddleItemKey;
  distance: number;
  corpseRemaining?: number;
  isRegeneratingHp?: boolean;
  regenBoosted?: boolean;
  untameable?: boolean;
  torporImmune?: boolean;
  isUltimateBoss?: boolean;
  isEnraged?: boolean;
  seismicWarning?: boolean;
}

export interface TrapHint {
  id: string;
  kind: TrapItemKey;
  name: string;
  triggered: boolean;
  distance: number;
  canCook?: boolean;
}

export interface PoopHint {
  id: string;
  distance: number;
}

/** Cấu trúc dữ liệu Công trình cho các Phase mở rộng tiếp theo */
export type BuildingMaterial = 'thatch' | 'wood' | 'stone' | 'metal';
export type BuildingPieceType = 'foundation' | 'wall' | 'doorframe' | 'roof' | 'campfire';

export interface BuildingPiece {
  id: string;
  type: BuildingPieceType;
  material: BuildingMaterial;
  hp: number;
  maxHp: number;
  position: { x: number; y: number; z: number };
  rotationY: number;
}

/** === PHASE 5: MULTIPLAYER CO-OP (PEERJS P2P) & CHAT === */
export type MultiplayerRole = 'solo' | 'host' | 'client';
export type MultiplayerStatus = 'idle' | 'creating' | 'connecting' | 'connected' | 'error';
export type CoopStartMode = 'bring_roster' | 'fresh_start';

export interface LobbyMember {
  peerId: string;
  name: string;
  isHost: boolean;
  colorHex: string;
  level?: number;
}

export interface RemotePlayerMarker {
  peerId: string;
  name: string;
  x: number;
  z: number;
  yaw: number;
  colorHex: string;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
  colorHex?: string;
}

/** === CỘT SÁNG TIẾP TẾ (SUPPLY DROPS / BEACONS) === */
export type SupplyDropTier = 'white' | 'green' | 'blue' | 'purple' | 'yellow';

export interface SupplyDropMarker {
  id: string;
  tier: SupplyDropTier;
  tierName: string;
  requiredLevel: number;
  colorHex: string;
  x: number;
  z: number;
  remainingSec: number;
}

export interface SupplyDropHint {
  id: string;
  tier: SupplyDropTier;
  tierName: string;
  requiredLevel: number;
  colorHex: string;
  distance: number;
  itemCount: number;
  landed: boolean;
}

export interface SupplyDropSnapshot {
  id: string;
  tier: SupplyDropTier;
  tierName: string;
  requiredLevel: number;
  colorHex: string;
  remainingSec: number;
  items: InventoryItem[];
}

/** === THÁP OBELISK & ĐẤU TRƯỜNG TRÙM CUỐI (BOSS ARENAS) === */
export type ObeliskColor = 'green' | 'blue' | 'red';
export type BossId = 'broodmother' | 'megapithecus' | 'dragon';

export interface ObeliskMarker {
  id: string;
  color: ObeliskColor;
  name: string;
  colorHex: string;
  nativeBossId: BossId;
  x: number;
  z: number;
}

export interface ObeliskHint {
  id: string;
  color: ObeliskColor;
  name: string;
  colorHex: string;
  nativeBossId: BossId;
  distance: number;
  nearbyTamedCount: number;
}

export interface BossTributeItem {
  itemId: ItemId;
  amount: number;
}

export interface BossConfigSummary {
  id: BossId;
  name: string;
  title: string;
  obeliskColor: ObeliskColor;
  requiredLevel: number;
  maxHp: number;
  description: string;
  abilitySummary: string;
  tributes: BossTributeItem[];
  rewardSummary: string;
  xpReward: number;
  trophyItemId: 'broodmother_trophy' | 'megapithecus_trophy' | 'dragon_trophy';
}

export interface ObeliskModalSnapshot {
  obeliskId: string;
  obeliskColor: ObeliskColor;
  obeliskName: string;
  colorHex: string;
  nativeBossId: BossId;
  nearbyTamedCount: number;
  nearbyTamedNames: string[];
  bossActive: boolean;
}

export interface ActiveBossHudState {
  bossId: BossId;
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  colorHex: string;
  phaseLabel: string;
  abilityWarning: string | null;
  timeRemainingSec: number;
  alliedDinosAlive: number;
  alliedDinosTotal: number;
  minionCount: number;
  playerWebSlowSec: number;
}

export interface DungeonPortalMarker {
  id: string;
  name: string;
  x: number;
  z: number;
  biome?: BiomeId;
  colorHex?: string;
}

export interface DungeonHint {
  id: string;
  name: string;
  distance: number;
  nearbyTamedCount?: number;
  inDungeon?: boolean;
}

export interface DungeonModalSnapshot {
  dungeonId: string;
  name: string;
  subtitle: string;
  nearbyTamedCount: number;
  nearbyTamedNames: string[];
  dungeonActive: boolean;
}

export interface ActiveDungeonHudState {
  dungeonId: string;
  dungeonName: string;
  stage: 1 | 2 | 3;
  stageTitle: string;
  enemiesRemaining: number;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  isBossEnraged: boolean;
  seismicWarning: string | null;
  timeRemainingSec: number;
  alliedDinoCount: number;
}

export interface WildSovereignMarker {
  id: string;
  species?: 'apex_sovereign' | 'evolution_giga';
  name: string;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
}

import { BoatItemKey, DinoSpecies, InventoryItem, ItemDefinition, ItemId, SaddleItemKey } from '../types/game';

export function getItemObtainHint(itemId: ItemId): string {
  switch (itemId) {
    case 'gunpowder':
      return '⚗️ Chế tại Cối giã thuốc (Lv 18): 2 Đá lửa + 1 Đá → 1 Thuốc súng (hoặc mẻ lớn 6 Đá lửa + 3 Đá → 4 Thuốc súng ở Lv 31).';
    case 'poison_narcotic':
      return '⚗️ Chế tại Cối giã thuốc / Tab Chế tạo (Lv 4): 2 Thịt thối + 1 Phân khủng long + 4 Quả gây mê.';
    case 'metal':
      return '⛏️ Đào từ mỏ đá ánh vàng ở vùng đồi cao / Sa mạc / Vùng Tuyết bằng Cuốc đá, Cuốc kim loại hoặc Ankylosaurus.';
    case 'flint':
      return '⛏️ Đập tảng đá bằng Cuốc đá / Cuốc kim loại hoặc nhặt quanh bãi biển.';
    case 'stone':
      return '🪓 Đập tảng đá bằng Rìu đá / Rìu kim loại hoặc Doedicurus.';
    case 'wood':
      return '🪓 Chặt cây bằng Tay không (cây nhỏ) hoặc Rìu đá / Rìu kim loại (cây vừa & lớn).';
    case 'thatch':
      return '⛏️ Chặt cây bằng Cuốc đá hoặc Tay không (cây nhỏ).';
    case 'fiber':
      return '🌿 Hái từ bụi quả mọng bằng tay hoặc cắt x5 bằng Liềm kim loại.';
    case 'hide':
      return '🦴 Thu hoạch từ xác khủng long bằng Rìu đá / Rìu kim loại / Giáo.';
    case 'charcoal':
      return '🔥 Thu được khi đốt Gỗ trong Lửa trại hoặc Lò nung đá.';
    case 'alpha_trophy':
      return '🔥 Chiến lợi phẩm rơi 100% khi hạ gục khủng long biến thể Alpha (có hào quang lửa đỏ) hoặc mở Cột sáng Vàng.';
    case 'spoiled_meat':
      return '⏳ Thịt sống tự phân hủy thành Thịt thối sau 35 giây trong túi đồ (70 giây trong túi thú / Rương gỗ).';
    case 'dino_poop':
      return '💩 Nhặt trên mặt đất gần khủng long (rơi định kỳ mỗi 45–90s, Phiomia rơi nhanh gấp 3 lần).';
    case 'narcoberry':
      return '🫐 Hái từ các bụi quả mọng mọc dày trên đảo (hoặc thả Moschops tự tìm quả).';
    default:
      return ITEMS[itemId]?.description ?? '';
  }
}

export const ITEMS: Record<ItemId, ItemDefinition> = {
  // === TÀI NGUYÊN & NGUYÊN LIỆU TRUNG GIAN ===
  wood: {
    id: 'wood',
    name: 'Gỗ',
    shortName: 'Gỗ',
    description:
      'Nguyên liệu cơ bản thu được khi chặt cây. Rìu đá, Rìu kim loại, Castoroides & Mammoth khai thác cực nhiều.',
    category: 'resource',
    stackable: true,
    weight: 0.6,
    accentColor: 'text-amber-400',
  },
  thatch: {
    id: 'thatch',
    name: 'Rơm',
    shortName: 'Rơm',
    description:
      'Vỏ cây và cành khô từ thân cây. Dùng Cuốc đá, Cuốc kim loại hoặc Brontosaurus để thu hoạch nhiều rơm hơn.',
    category: 'resource',
    stackable: true,
    weight: 0.1,
    accentColor: 'text-yellow-300',
  },
  stone: {
    id: 'stone',
    name: 'Đá',
    shortName: 'Đá',
    description:
      'Đá tảng cứng. Rìu đá, Rìu kim loại và Doedicurus khai thác rất nhiều đá (Doedicurus giảm 75% trọng lượng).',
    category: 'resource',
    stackable: true,
    weight: 0.8,
    accentColor: 'text-slate-300',
  },
  flint: {
    id: 'flint',
    name: 'Đá lửa',
    shortName: 'Đá lửa',
    description:
      'Mảnh đá sắc bén tạo tia lửa, dùng chế Thuốc súng & đạn. Cuốc hoặc Ankylosaurus khai thác rất nhiều.',
    category: 'resource',
    stackable: true,
    weight: 0.25,
    accentColor: 'text-orange-300',
  },
  metal: {
    id: 'metal',
    name: 'Kim loại',
    shortName: 'Kim loại',
    description:
      'Quặng kim loại đào từ các mỏ đá ánh vàng vùng cao/sa mạc. Dùng trực tiếp chế công cụ thép, súng, giáp, yên cưỡi & triệu hồi Obelisk. Ankylosaurus giảm 85% cân nặng.',
    category: 'resource',
    stackable: true,
    weight: 1.2,
    accentColor: 'text-yellow-300',
  },
  fiber: {
    id: 'fiber',
    name: 'Sợi thực vật',
    shortName: 'Sợi',
    description:
      'Sợi dẻo dai hái từ bụi cây (Liềm kim loại cắt x5), dùng bện dây cung, giáp vải và Yên cưỡi.',
    category: 'resource',
    stackable: true,
    weight: 0.05,
    accentColor: 'text-emerald-400',
  },
  hide: {
    id: 'hide',
    name: 'Da thú',
    shortName: 'Da',
    description:
      'Da thu hoạch từ xác sinh vật, nguyên liệu thiết yếu để may Giáp da, Áo lông thú, Bình nước da & Yên cưỡi.',
    category: 'resource',
    stackable: true,
    weight: 0.15,
    accentColor: 'text-amber-300',
  },
  charcoal: {
    id: 'charcoal',
    name: 'Than củi',
    shortName: 'Than củi',
    description:
      'Thu được khi đốt gỗ ở Lửa trại / Lò nung đá hoặc từ Boaratos & Magmasaur. Kết hợp Đá lửa chế Thuốc súng.',
    category: 'resource',
    stackable: true,
    weight: 0.2,
    accentColor: 'text-orange-400',
  },
  gunpowder: {
    id: 'gunpowder',
    name: 'Thuốc súng',
    shortName: 'Thuốc súng',
    description:
      'Chế tạo tại Cối giã thuốc (2 Đá lửa + 1 Đá → 1 Thuốc súng). Dùng nạp Đạn súng trường, Đạn ghém Shotgun và triệu hồi Rồng Lửa Obelisk.',
    category: 'resource',
    stackable: true,
    weight: 0.12,
    accentColor: 'text-amber-200',
  },
  alpha_trophy: {
    id: 'alpha_trophy',
    name: 'Huy hiệu Alpha',
    shortName: 'Alpha',
    description:
      'Chiến lợi phẩm quý hiếm rơi khi hạ gục biến thể Alpha. Dùng chế Yên Rồng Thần thoại và công nghệ Tek.',
    category: 'trophy',
    stackable: true,
    weight: 1.5,
    accentColor: 'text-rose-400',
  },
  spoiled_meat: {
    id: 'spoiled_meat',
    name: 'Thịt thối',
    shortName: 'Thịt thối',
    description:
      'Hình thành khi Thịt sống (35s) hoặc Thịt chín (70s) hết hạn. Ăn trực tiếp gây đau bụng (-8 Máu, -6 Thức ăn), nhưng là thức ăn của thú ăn xác và nguyên liệu chính cùng Quả gây mê để chế Thuốc độc gây mê trong Cối giã.',
    category: 'consumable',
    stackable: true,
    weight: 0.15,
    foodRestore: -6,
    waterRestore: 0,
    hpRestore: -8,
    accentColor: 'text-lime-400',
  },
  dino_poop: {
    id: 'dino_poop',
    name: 'Phân khủng long',
    shortName: 'Phân',
    description:
      'Tìm thấy tự nhiên trên Bãi biển, Rừng rậm, Đầm lầy (mọc lại sau 100s) hoặc do khủng long thải ra. Dùng kết hợp Thịt thối & Quả gây mê để chế Thuốc độc.',
    category: 'resource',
    stackable: true,
    weight: 0.3,
    accentColor: 'text-amber-600',
  },
  poison_narcotic: {
    id: 'poison_narcotic',
    name: 'Thuốc độc gây mê',
    shortName: 'Thuốc độc',
    description:
      'Chiết xuất từ Thịt thối, Phân khủng long và Quả gây mê. Dùng chế Tên/Đạn tẩm độc hoặc ép thú ngất uống (+80 Torpor).',
    category: 'resource',
    stackable: true,
    weight: 0.15,
    accentColor: 'text-fuchsia-400',
  },
  soothing_balm_x10: {
    id: 'soothing_balm_x10',
    name: 'Thuốc Thuần Hóa x10',
    shortName: 'Thuốc x10',
    description:
      'Tinh chất thuần hóa hoàng kim quý hiếm (rơi 60% từ quái Alpha hoặc chế tại Engram Lv 35). Dùng lên thú bất tỉnh hoặc cầm trên Hotbar bấm [E] vào thú thuần thụ động để tăng x10 tốc độ thuần hóa!',
    category: 'consumable',
    stackable: true,
    weight: 0.25,
    accentColor: 'text-amber-300',
  },

  // === VẬT PHẨM TIÊU HAO & BÌNH NƯỚC ===
  berry: {
    id: 'berry',
    name: 'Quả mọng',
    shortName: 'Quả',
    description: 'Ăn hồi +14 Thức ăn, +4 Nước, +3 Máu. Thức ăn yêu thích của các loài ăn cỏ.',
    category: 'consumable',
    stackable: true,
    weight: 0.1,
    foodRestore: 14,
    waterRestore: 4,
    hpRestore: 3,
    accentColor: 'text-rose-400',
  },
  narcoberry: {
    id: 'narcoberry',
    name: 'Quả gây mê',
    shortName: 'Quả mê',
    description: 'Dùng chế Thuốc độc gây mê hoặc ép khủng long bất tỉnh ăn để hồi +40 Torpor.',
    category: 'consumable',
    stackable: true,
    weight: 0.1,
    foodRestore: 4,
    waterRestore: 1,
    accentColor: 'text-purple-400',
  },
  stimberry: {
    id: 'stimberry',
    name: 'Quả kích thích',
    shortName: 'Kích thích',
    description:
      'Rơi khi hái bụi quả: ăn trực tiếp hồi ngay +25 Thể lực, giảm buồn ngủ (Torpor) và trừ nhẹ -5 Nước. Dùng 20 Quả kích thích + 2 Nước trong Cối giã để chế Thuốc Hồi Thể Lực.',
    category: 'consumable',
    stackable: true,
    weight: 0.1,
    foodRestore: 2,
    waterRestore: -5,
    staminaRestore: 25,
    accentColor: 'text-amber-300',
  },
  stimulant: {
    id: 'stimulant',
    name: 'Thuốc hồi thể lực',
    shortName: 'Hồi thể lực',
    description:
      'Bào chế trong Cối giã (20 Quả kích thích + 2 Nước): uống hồi tức thì +65 Thể lực, xóa cơn buồn ngủ và trừ nhẹ -8 Nước.',
    category: 'consumable',
    stackable: true,
    weight: 0.12,
    waterRestore: -8,
    staminaRestore: 65,
    accentColor: 'text-yellow-200',
  },
  tropical_fruit: {
    id: 'tropical_fruit',
    name: 'Dừa & Trái cây nhiệt đới',
    shortName: 'Trái cây',
    description:
      'Rơi khi chặt/lắc cây dừa Bãi biển hoặc hái bụi quả tầm thấp Rừng rậm. Ăn hồi đồng thời +20 Thức ăn, +20 Nước và +5 Máu — cực kỳ hữu ích khi vượt đại dương!',
    category: 'consumable',
    stackable: true,
    weight: 0.22,
    foodRestore: 20,
    waterRestore: 20,
    hpRestore: 5,
    accentColor: 'text-lime-300',
  },
  raw_meat: {
    id: 'raw_meat',
    name: 'Thịt sống',
    shortName: 'Thịt sống',
    description:
      'Thu hoạch từ xác sinh vật. Hết hạn sau 35 giây thành Thịt thối (70s trong túi thú / Rương gỗ). Nướng ở Lửa trại thành Thịt chín hoặc thuần thú ăn thịt.',
    category: 'consumable',
    stackable: true,
    weight: 0.2,
    spoilTime: 35,
    spoilSeconds: 35,
    spoilsInto: 'spoiled_meat',
    foodRestore: 8,
    waterRestore: 0,
    hpRestore: 2,
    accentColor: 'text-red-400',
  },
  cooked_meat: {
    id: 'cooked_meat',
    name: 'Thịt chín',
    shortName: 'Thịt chín',
    description:
      'Nướng chín từ Thịt sống trên Lửa trại. Ăn hồi +35 Thức ăn, +10 Máu và bảo quản lâu gấp đôi thịt sống (70s, 140s trong túi thú / Rương gỗ)!',
    category: 'consumable',
    stackable: true,
    weight: 0.18,
    spoilTime: 70,
    spoilSeconds: 70,
    spoilsInto: 'spoiled_meat',
    foodRestore: 35,
    waterRestore: 0,
    hpRestore: 10,
    accentColor: 'text-orange-300',
  },
  raw_fish: {
    id: 'raw_fish',
    name: 'Thịt cá',
    shortName: 'Thịt cá',
    description:
      'Rơi từ thú biển hoặc đàn cá ven biển. Hết hạn sau 35 giây thành Thịt thối (70s trong túi thú / Rương gỗ). Thức ăn yêu thích của Mèo, Rái cá & Spino.',
    category: 'consumable',
    stackable: true,
    weight: 0.2,
    spoilTime: 35,
    spoilSeconds: 35,
    spoilsInto: 'spoiled_meat',
    foodRestore: 10,
    waterRestore: 2,
    hpRestore: 3,
    accentColor: 'text-cyan-300',
  },
  egg: {
    id: 'egg',
    name: 'Trứng khủng long',
    shortName: 'Trứng',
    description:
      'Trứng tươi do Dodo tự đẻ khi đi tự tìm ăn quanh căn cứ. Ăn trực tiếp hồi +25 Thức ăn, +10 Máu.',
    category: 'consumable',
    stackable: true,
    weight: 0.4,
    foodRestore: 25,
    waterRestore: 0,
    hpRestore: 10,
    accentColor: 'text-amber-200',
  },
  bison_milk: {
    id: 'bison_milk',
    name: 'Sữa dinh dưỡng',
    shortName: 'Sữa',
    description:
      'Sữa tươi giàu dinh dưỡng thu được trong túi của Giant Bison khi đi tự tìm ăn. Uống hồi +40 Thức ăn, +40 Nước, +20 Máu!',
    category: 'consumable',
    stackable: true,
    weight: 0.5,
    foodRestore: 40,
    waterRestore: 40,
    hpRestore: 20,
    accentColor: 'text-sky-100',
  },
  medical_brew: {
    id: 'medical_brew',
    name: 'Thuốc hồi máu',
    shortName: 'Hồi máu',
    description:
      'Dược phẩm cô đặc (Lv 38): uống lập tức hồi nhanh +50 Máu và +15 Nước trong chiến đấu!',
    category: 'consumable',
    stackable: true,
    weight: 0.15,
    hpRestore: 50,
    waterRestore: 15,
    foodRestore: 0,
    accentColor: 'text-rose-300',
  },
  waterskin: {
    id: 'waterskin',
    name: 'Bình nước da',
    shortName: 'Bình da',
    description:
      'Bình đựng nước di động (1 lần uống = +60 Nước mọi lúc). Tự nạp đầy khi uống nước gần bờ biển!',
    category: 'consumable',
    stackable: false,
    weight: 0.8,
    maxDurability: 1,
    waterRestore: 60,
    isWaterContainer: true,
    accentColor: 'text-sky-300',
  },
  canteen: {
    id: 'canteen',
    name: 'Bình nước kim loại',
    shortName: 'Bình KL',
    description:
      'Bình giữ nước cao cấp (Lv 42): uống được 3 lần, mỗi lần hồi đầy 100% Nước! Tự nạp đầy 3/3 khi tới gần mặt nước.',
    category: 'consumable',
    stackable: false,
    weight: 1.0,
    maxDurability: 3,
    waterRestore: 100,
    isWaterContainer: true,
    accentColor: 'text-cyan-200',
  },

  // === ĐẠN DƯỢC (GIỮ CHẶT QUY TẮC TORPOR PHASE 3.8) ===
  stone_arrow: {
    id: 'stone_arrow',
    name: 'Mũi tên đá',
    shortName: 'Tên đá',
    description:
      'Đạn cho Cung (45 HP) & Nỏ (72 HP). Tuyệt đối 0 Torpor — chỉ gây sát thương HP.',
    category: 'ammo',
    stackable: true,
    weight: 0.1,
    damage: 45,
    torpor: 0,
    accentColor: 'text-sky-300',
  },
  tranq_arrow: {
    id: 'tranq_arrow',
    name: 'Mũi tên tẩm độc',
    shortName: 'Tên độc',
    description:
      'Cung: 10 HP, +85 Torpor (+45 ngay & +40/4s). Nỏ mạnh x1.6: 16 HP, +136 Torpor (+72 ngay & +64/4s) & bắn được dưới nước!',
    category: 'ammo',
    stackable: true,
    weight: 0.12,
    damage: 10,
    torpor: 45,
    torporDot: 40,
    torporDotDuration: 4,
    accentColor: 'text-fuchsia-400',
  },
  rifle_ammo: {
    id: 'rifle_ammo',
    name: 'Đạn súng trường',
    shortName: 'Đạn súng',
    description:
      'Đạn kim loại tốc độ cao cho Súng trường (45 HP) & Súng trường tấn công (34 HP liên thanh). 0 Torpor.',
    category: 'ammo',
    stackable: true,
    weight: 0.15,
    damage: 45,
    torpor: 0,
    accentColor: 'text-amber-300',
  },
  tranq_dart: {
    id: 'tranq_dart',
    name: 'Đạn tẩm độc',
    shortName: 'Đạn độc',
    description:
      'Phi tiêu gây mê hạng nặng cho Súng trường: 8 HP & +220 Torpor (+120 tức thì & +100 trong 5 giây)!',
    category: 'ammo',
    stackable: true,
    weight: 0.18,
    damage: 8,
    torpor: 120,
    torporDot: 100,
    torporDotDuration: 5,
    accentColor: 'text-emerald-300',
  },
  shocking_tranq_dart: {
    id: 'shocking_tranq_dart',
    name: 'Đạn gây mê siêu cấp',
    shortName: 'Đạn siêu mê',
    description:
      'Đạn gây mê điện tử tối thượng (Lv 46) cho Súng trường: 10 HP & +450 Torpor (+250 tức thì & +200 trong 5s) — chuyên trị Giga & Rồng!',
    category: 'ammo',
    stackable: true,
    weight: 0.2,
    damage: 10,
    torpor: 250,
    torporDot: 200,
    torporDotDuration: 5,
    accentColor: 'text-cyan-300',
  },
  shotgun_ammo: {
    id: 'shotgun_ammo',
    name: 'Đạn ghém Shotgun',
    shortName: 'Đạn ghém',
    description:
      'Vỏ đạn ghém cho Súng săn Shotgun: mỗi phát bắn 5 viên sát thương tầm gần cực lớn (5x28 = 140 HP, 0 Torpor).',
    category: 'ammo',
    stackable: true,
    weight: 0.2,
    damage: 28,
    torpor: 0,
    accentColor: 'text-rose-300',
  },

  // === CÔNG CỤ & VŨ KHÍ CẬN CHIẾN / TẦM XA ===
  stone_pick: {
    id: 'stone_pick',
    name: 'Cuốc đá',
    shortName: 'Cuốc đá',
    description:
      'Đập đá cho nhiều Đá lửa & Quặng kim loại, chặt cây cho nhiều Rơm. (0 Torpor).',
    category: 'tool',
    toolType: 'pick',
    stackable: false,
    weight: 2.0,
    maxDurability: 45,
    damage: 30,
    torpor: 0,
    reach: 4.8,
    accentColor: 'text-amber-300',
  },
  stone_hatchet: {
    id: 'stone_hatchet',
    name: 'Rìu đá',
    shortName: 'Rìu đá',
    description:
      'Mở sẵn ở Cấp 1. Chặt được cả Cây nhỏ, Cây vừa & Cây lớn (28 ST/nhát, gấp 2x Gỗ), đập đá nhiều Đá, thu hoạch xác nhiều Da thú. (0 Torpor).',
    category: 'tool',
    toolType: 'axe',
    stackable: false,
    weight: 2.0,
    maxDurability: 55,
    damage: 28,
    torpor: 0,
    reach: 4.8,
    accentColor: 'text-cyan-300',
  },
  metal_pick: {
    id: 'metal_pick',
    name: 'Cuốc kim loại',
    shortName: 'Cuốc KL',
    description:
      'Khai thác Quặng kim loại, Đá lửa & Rơm gấp x2.5 lần Cuốc đá, độ bền cực cao (110). (0 Torpor).',
    category: 'tool',
    toolType: 'pick',
    stackable: false,
    weight: 2.5,
    maxDurability: 110,
    damage: 44,
    torpor: 0,
    reach: 5.0,
    accentColor: 'text-sky-200',
  },
  metal_hatchet: {
    id: 'metal_hatchet',
    name: 'Rìu kim loại',
    shortName: 'Rìu KL',
    description:
      'Chế tạo tại Bàn rèn (Lv 20). Chặt Cây vừa & Cây lớn cực nhanh (55 ST/nhát, thu hoạch gấp 4x Gỗ), độ bền cao (120). (0 Torpor).',
    category: 'tool',
    toolType: 'axe',
    stackable: false,
    weight: 2.5,
    maxDurability: 120,
    damage: 55,
    torpor: 0,
    reach: 5.2,
    accentColor: 'text-slate-200',
  },
  metal_sickle: {
    id: 'metal_sickle',
    name: 'Liềm kim loại',
    shortName: 'Liềm KL',
    description:
      'Lưỡi liềm sắc bén cắt bụi cây cho Sợi thực vật gấp x5 lần! (0 Torpor).',
    category: 'tool',
    toolType: 'sickle',
    stackable: false,
    weight: 2.0,
    maxDurability: 100,
    damage: 36,
    torpor: 0,
    reach: 5.0,
    accentColor: 'text-emerald-300',
  },
  torch: {
    id: 'torch',
    name: 'Ngọn đuốc',
    shortName: 'Đuốc',
    description: 'Cầm trên tay thắp sáng ban đêm và sưởi ấm ở Vùng Tuyết. (0 Torpor).',
    category: 'tool',
    stackable: false,
    weight: 1.0,
    maxDurability: 100,
    damage: 18,
    torpor: 0,
    reach: 4.5,
    emitsLight: true,
    accentColor: 'text-orange-400',
  },
  spear: {
    id: 'spear',
    name: 'Giáo gỗ',
    shortName: 'Giáo gỗ',
    description: 'Vũ khí cận chiến tầm đánh xa và sát thương tốt chống lại thú dữ. (0 Torpor).',
    category: 'weapon',
    stackable: false,
    weight: 2.5,
    maxDurability: 35,
    damage: 46,
    torpor: 0,
    reach: 6.2,
    accentColor: 'text-emerald-300',
  },
  pike: {
    id: 'pike',
    name: 'Giáo thép',
    shortName: 'Giáo thép',
    description:
      'Thương kim loại hạng nặng (Lv 24): sát thương cận chiến rất cao (78 HP), tầm đánh 6.6m, độ bền 95. (0 Torpor).',
    category: 'weapon',
    stackable: false,
    weight: 3.5,
    maxDurability: 95,
    damage: 78,
    torpor: 0,
    reach: 6.6,
    accentColor: 'text-cyan-200',
  },
  wooden_club: {
    id: 'wooden_club',
    name: 'Chùy gỗ',
    shortName: 'Chùy gỗ',
    description:
      'Vũ khí gỗ cận chiến cơ bản (0 Torpor — hãy dùng Tay không, Tên tẩm độc hoặc Đạn gây mê để đánh ngất!).',
    category: 'weapon',
    stackable: false,
    weight: 2.0,
    maxDurability: 40,
    damage: 24,
    torpor: 0,
    reach: 4.6,
    accentColor: 'text-yellow-400',
  },
  bow: {
    id: 'bow',
    name: 'Cung gỗ',
    shortName: 'Cung gỗ',
    description:
      'Bắn Mũi tên đá (45 HP, 0 Torpor) hoặc Mũi tên tẩm độc (+85 Torpor). Bấm [R] đổi nhanh loại tên.',
    category: 'weapon',
    stackable: false,
    weight: 2.5,
    maxDurability: 50,
    damage: 45,
    torpor: 0,
    reach: 5.0,
    isRanged: true,
    accentColor: 'text-lime-300',
  },
  crossbow: {
    id: 'crossbow',
    name: 'Nỏ',
    shortName: 'Nỏ',
    description:
      'Nỏ cơ học (Lv 25): bắn Mũi tên đá (72 HP) / Mũi tên tẩm độc (+136 Torpor) mạnh hơn Cung x1.6 và bắn được dưới nước! Bấm [R] đổi tên.',
    category: 'weapon',
    stackable: false,
    weight: 3.5,
    maxDurability: 85,
    damage: 72,
    torpor: 0,
    reach: 5.0,
    isRanged: true,
    accentColor: 'text-teal-300',
  },
  longneck_rifle: {
    id: 'longneck_rifle',
    name: 'Súng trường',
    shortName: 'Súng trường',
    description:
      'Súng nòng dài cực chính xác: nạp Đạn súng trường (45 HP), Đạn tẩm độc (+220 Torpor) hoặc Đạn gây mê siêu cấp (+450 Torpor). Bấm [R] đổi đạn.',
    category: 'weapon',
    stackable: false,
    weight: 4.5,
    maxDurability: 80,
    damage: 45,
    torpor: 0,
    reach: 5.0,
    isRanged: true,
    accentColor: 'text-sky-300',
  },
  shotgun: {
    id: 'shotgun',
    name: 'Súng săn Shotgun',
    shortName: 'Shotgun',
    description:
      'Hỏa lực tầm gần hủy diệt (Lv 40): bắn chùm 5 viên Đạn ghém (140 HP tổng, 0 Torpor). Chuyên phòng thủ trước Raptor/Rex áp sát!',
    category: 'weapon',
    stackable: false,
    weight: 5.0,
    maxDurability: 85,
    damage: 140,
    torpor: 0,
    reach: 5.0,
    isRanged: true,
    accentColor: 'text-rose-300',
  },
  assault_rifle: {
    id: 'assault_rifle',
    name: 'Súng trường tấn công',
    shortName: 'Súng tự động',
    description:
      'Súng trường liên thanh tốc độ bắn cực cao (Lv 47), dùng Đạn súng trường (34 HP/viên, 0 Torpor).',
    category: 'weapon',
    stackable: false,
    weight: 5.5,
    maxDurability: 140,
    damage: 34,
    torpor: 0,
    reach: 5.0,
    isRanged: true,
    accentColor: 'text-indigo-300',
  },
  tek_rifle: {
    id: 'tek_rifle',
    name: 'Súng Tek Plasma',
    shortName: 'Súng Tek',
    description:
      'Vũ khí công nghệ Tek tối thượng (Lv 50): bắn tia năng lượng plasma xanh sát thương cực đại (140 HP + lan nổ nhẹ, 0 Torpor, không tốn đạn thường)!',
    category: 'weapon',
    stackable: false,
    weight: 4.5,
    maxDurability: 180,
    damage: 140,
    torpor: 0,
    reach: 5.0,
    isRanged: true,
    accentColor: 'text-cyan-300',
  },
  sovereign_tek_rifle: {
    id: 'sovereign_tek_rifle',
    name: 'Súng Trường Tek Thần Thoại',
    shortName: 'Tek Thần Thoại',
    description:
      'Đỉnh cao công nghệ Cấp 100: tự chế tạo Súng Tek Thần Thoại năng lượng vô hạn không tốn đạn. Hỗ trợ 2 chế độ: Plasma Hủy Diệt (450 sát thương) và Xung Điện Gây Mê (400 Torpor/viên)!',
    category: 'weapon',
    stackable: false,
    weight: 4.0,
    maxDurability: 500,
    damage: 450,
    torpor: 400,
    reach: 6.0,
    isRanged: true,
    fireModes: {
      plasmaMode: { damage: 450, torpor: 0, color: '#38bdf8' },
      tranqMode: { damage: 15, torpor: 400, color: '#a855f7' },
    },
    accentColor: 'text-amber-300',
  },
  sovereign_tek_blade: {
    id: 'sovereign_tek_blade',
    name: 'Kiếm Năng Lượng Tối Thượng',
    shortName: 'Kiếm Chúa Tể',
    description:
      'Thánh kiếm plasma cận chiến mạnh nhất game rơi từ Titan Chúa Tể: 380 sát thương/nhát chém, tốc độ siêu nhanh, tự lao lướt áp sát (Dash-Slash)!',
    category: 'weapon',
    stackable: false,
    weight: 3.0,
    maxDurability: 500,
    damage: 380,
    torpor: 0,
    reach: 8.2,
    accentColor: 'text-rose-300',
  },
  spyglass: {
    id: 'spyglass',
    name: 'Ống nhòm',
    shortName: 'Ống nhòm',
    description:
      'Cầm trên Hotbar và bấm Chuột phải (hoặc nút Nhắm trên Mobile) để phóng to 3x và soi chỉ số TargetHUD khủng long từ khoảng cách 80m!',
    category: 'tool',
    stackable: false,
    weight: 0.8,
    maxDurability: 200,
    accentColor: 'text-amber-300',
  },
  cryopod: {
    id: 'cryopod',
    name: 'Cầu Cryopod',
    shortName: 'Cryopod',
    description:
      'Công nghệ đông lạnh Tek (Lv 50): cầm trên tay và bấm [E] gần thú đã thuần để thu vào túi đồ mang theo bất cứ đâu!',
    category: 'tool',
    stackable: true,
    weight: 0.5,
    accentColor: 'text-cyan-300',
  },
  cryopod_filled: {
    id: 'cryopod_filled',
    name: 'Cầu Cryopod (Có thú)',
    shortName: 'Cryo Thú',
    description:
      'Chứa sinh vật đã thuần hóa bên trong. Cầm trên Hotbar và bấm Chuột trái / nút Thả để triệu hồi thú ra ngay trước mặt!',
    category: 'tool',
    stackable: false,
    weight: 1.0,
    accentColor: 'text-emerald-300',
  },
  bola: {
    id: 'bola',
    name: 'Dây trói Bola',
    shortName: 'Bola',
    description:
      'Ném trói chặt sinh vật nhỏ & vừa (Raptor, Parasaur, Pteranodon, Direwolf...) trong 30 giây.',
    category: 'tool',
    stackable: true,
    weight: 0.5,
    isRanged: true,
    accentColor: 'text-amber-300',
  },

  // === TRANG BỊ GIÁP (ARMOR) ===
  cloth_armor: {
    id: 'cloth_armor',
    name: 'Bộ giáp vải',
    shortName: 'Giáp vải',
    description:
      'Mặc ở ô Thân giáp: +15 Giáp, thoáng mát giúp giảm nóng nhẹ ở Sa mạc.',
    category: 'armor',
    stackable: false,
    weight: 1.5,
    maxDurability: 50,
    armor: 15,
    armorSlot: 'chest',
    heatResist: 6,
    accentColor: 'text-amber-200',
  },
  hide_chest: {
    id: 'hide_chest',
    name: 'Áo giáp da',
    shortName: 'Áo da',
    description:
      'Mặc ở ô Thân giáp: +35 Giáp, giữ ấm nhẹ (+4°C) chống lạnh tốt hơn giáp vải.',
    category: 'armor',
    stackable: false,
    weight: 3.0,
    maxDurability: 80,
    armor: 35,
    armorSlot: 'chest',
    coldResist: 4,
    accentColor: 'text-amber-400',
  },
  hide_legs: {
    id: 'hide_legs',
    name: 'Mũ & Quần giáp da',
    shortName: 'Quần da',
    description:
      'Mặc ở ô Mũ & Quần: +25 Giáp và giữ ấm nhẹ (+3°C). Có thể mặc cùng Áo giáp da/Lông thú/Flak/Tek!',
    category: 'armor',
    stackable: false,
    weight: 2.5,
    maxDurability: 80,
    armor: 25,
    armorSlot: 'legs',
    coldResist: 3,
    accentColor: 'text-orange-300',
  },
  fur_armor: {
    id: 'fur_armor',
    name: 'Áo lông thú',
    shortName: 'Áo lông',
    description:
      'Mặc ở ô Thân giáp (Lv 30): +45 Giáp và MIỄN NHIỄM LẠNH hoàn toàn ở Vùng Tuyết!',
    category: 'armor',
    stackable: false,
    weight: 4.5,
    maxDurability: 100,
    armor: 45,
    armorSlot: 'chest',
    coldImmune: true,
    accentColor: 'text-sky-200',
  },
  flak_chest: {
    id: 'flak_chest',
    name: 'Áo giáp kim loại Flak',
    shortName: 'Áo Flak',
    description:
      'Mặc ở ô Thân giáp (Lv 36): +80 Giáp thép dày chịu đòn trực diện từ thú dữ!',
    category: 'armor',
    stackable: false,
    weight: 5.5,
    maxDurability: 140,
    armor: 80,
    armorSlot: 'chest',
    accentColor: 'text-slate-200',
  },
  flak_legs: {
    id: 'flak_legs',
    name: 'Mũ & Quần Flak',
    shortName: 'Quần Flak',
    description:
      'Mặc ở ô Mũ & Quần (Lv 37): +60 Giáp thép kiên cố, kết hợp Áo Flak đạt 140 Giáp!',
    category: 'armor',
    stackable: false,
    weight: 4.5,
    maxDurability: 140,
    armor: 60,
    armorSlot: 'legs',
    accentColor: 'text-slate-300',
  },
  tek_armor: {
    id: 'tek_armor',
    name: 'Giáp Tek nguyên mẫu',
    shortName: 'Giáp Tek',
    description:
      'Siêu giáp công nghệ Tek (Lv 48): +150 Giáp, tăng +30% tốc độ chạy và MIỄN NHIỄM cả Nóng lẫn Lạnh mọi quần xã!',
    category: 'armor',
    stackable: false,
    weight: 4.0,
    maxDurability: 250,
    armor: 150,
    armorSlot: 'chest',
    coldImmune: true,
    heatImmune: true,
    speedBonus: 0.3,
    accentColor: 'text-cyan-300',
  },
  sovereign_tek_armor: {
    id: 'sovereign_tek_armor',
    name: 'Bộ Giáp Tek Chúa Tể',
    shortName: 'Giáp Chúa Tể',
    description:
      'Bộ giáp Thần Thoại tối thượng rơi từ Titan Chúa Tể: +250 Giáp, MIỄN NHIỄM Nóng/Lạnh tuyệt đối, +25% tốc độ chạy & +35% lực nhảy né Sóng Địa Chấn!',
    category: 'armor',
    stackable: false,
    weight: 3.5,
    maxDurability: 600,
    armor: 250,
    armorSlot: 'chest',
    coldImmune: true,
    heatImmune: true,
    speedBonus: 0.25,
    jumpBonus: 0.35,
    accentColor: 'text-amber-300',
  },

  // === CÔNG TRÌNH, TRẠM CHẾ TẠO & BẪY ĐẶT ĐƯỢC RA THẾ GIỚI 3D ===
  stone_pillar: {
    id: 'stone_pillar',
    name: 'Trụ đá bẫy',
    shortName: 'Trụ đá',
    description:
      'Đặt xuống đất làm hàng rào chữ U nhốt quái lớn (Rex, Giga, Spino, Trike). Người chơi lách qua khe được.',
    category: 'trap',
    stackable: true,
    weight: 3.0,
    accentColor: 'text-slate-300',
  },
  bear_trap: {
    id: 'bear_trap',
    name: 'Bẫy Gấu',
    shortName: 'Bẫy Gấu',
    description:
      'Bẫy hàm răng cưa thép (Lv 22). Đặt xuống đất: khi Wyvern Bão Táp / thú bay sà thấp (<= 6.5m) hoặc quái vừa/lớn đi qua bán kính 3.5m sẽ bật khép, kéo xuống đất và làm tê liệt hoàn toàn (20s cho Wyvern / 10s cho thú cạn)!',
    category: 'trap',
    stackable: true,
    weight: 4.5,
    accentColor: 'text-orange-300',
  },
  large_bear_trap: {
    id: 'large_bear_trap',
    name: 'Bẫy gấu lớn',
    shortName: 'Bẫy gấu',
    description:
      'Đặt xuống đất để sập giữ chân quái lớn trong 12 giây, đủ thời gian dựng trụ hoặc bắn đạn gây mê.',
    category: 'trap',
    stackable: true,
    weight: 4.0,
    accentColor: 'text-rose-400',
  },
  campfire: {
    id: 'campfire',
    name: 'Lửa trại',
    shortName: 'Lửa trại',
    description:
      'Đặt ra đất để chiếu sáng, sưởi ấm ban đêm và bấm [E] nướng Thịt sống thành Thịt chín + Than củi!',
    category: 'trap',
    stackable: true,
    weight: 2.0,
    accentColor: 'text-orange-400',
  },
  sleeping_bag: {
    id: 'sleeping_bag',
    name: 'Túi ngủ',
    shortName: 'Túi ngủ',
    description:
      'Đặt xuống đất tạo điểm hồi sinh 1 lần khi bị hạ gục (sẽ tiêu hao sau khi hồi sinh).',
    category: 'trap',
    stackable: true,
    weight: 1.5,
    accentColor: 'text-amber-300',
  },
  simple_bed: {
    id: 'simple_bed',
    name: 'Giường gỗ',
    shortName: 'Giường gỗ',
    description:
      'Đặt trong căn cứ để tạo điểm hồi sinh cố định vĩnh viễn mỗi khi bị gục ngã.',
    category: 'trap',
    stackable: true,
    weight: 4.0,
    accentColor: 'text-emerald-300',
  },
  storage_box: {
    id: 'storage_box',
    name: 'Rương gỗ nhỏ',
    shortName: 'Rương gỗ',
    description: 'Đặt tại căn cứ làm hòm chứa đồ và đánh dấu khu vực sinh tồn.',
    category: 'trap',
    stackable: true,
    weight: 3.0,
    accentColor: 'text-amber-400',
  },
  mortar_pestle: {
    id: 'mortar_pestle',
    name: 'Cối giã thuốc',
    shortName: 'Cối thuốc',
    description:
      'Trạm bào chế (Lv 18): chế Thuốc súng (2 Đá lửa + 1 Đá), Thuốc độc gây mê x2 & Thuốc Hồi Thể Lực!',
    category: 'trap',
    stackable: true,
    weight: 3.0,
    accentColor: 'text-fuchsia-300',
  },
  refining_forge: {
    id: 'refining_forge',
    name: 'Lò nung đá',
    shortName: 'Lò nung',
    description:
      'Trạm đốt lửa mạnh (Lv 19): tỏa nhiệt sưởi ấm vùng tuyết và đốt Gỗ tạo nhiều Than củi!',
    category: 'trap',
    stackable: true,
    weight: 6.0,
    accentColor: 'text-orange-400',
  },
  smithy: {
    id: 'smithy',
    name: 'Bàn rèn',
    shortName: 'Bàn rèn',
    description:
      'Trạm chế tạo kim loại chuyên dụng (Lv 20) để rèn Cuốc/Rìu/Liềm thép, Giáo thép, Nỏ & Giáp Flak.',
    category: 'trap',
    stackable: true,
    weight: 6.0,
    accentColor: 'text-slate-300',
  },
  fabricator: {
    id: 'fabricator',
    name: 'Bàn công nghiệp',
    shortName: 'Bàn CN',
    description:
      'Trạm cơ khí hiện đại (Lv 41) để chế tạo vũ khí hiện đại, Bình nước kim loại và công nghệ Tek.',
    category: 'trap',
    stackable: true,
    weight: 8.0,
    accentColor: 'text-cyan-300',
  },
  thatch_foundation: {
    id: 'thatch_foundation',
    name: 'Nền rơm',
    shortName: 'Nền rơm',
    description: 'Sàn nhà rơm cơ bản để dựng nơi trú ẩn đầu game.',
    category: 'trap',
    stackable: true,
    weight: 2.0,
    accentColor: 'text-yellow-300',
  },
  thatch_wall: {
    id: 'thatch_wall',
    name: 'Tường rơm',
    shortName: 'Tường rơm',
    description: 'Vách tường rơm chắn gió và ngăn thú nhỏ tiến vào nhà.',
    category: 'trap',
    stackable: true,
    weight: 2.0,
    accentColor: 'text-yellow-200',
  },
  wood_foundation: {
    id: 'wood_foundation',
    name: 'Nền gỗ',
    shortName: 'Nền gỗ',
    description: 'Sàn gỗ chắc chắn để mở rộng căn cứ sinh tồn.',
    category: 'trap',
    stackable: true,
    weight: 3.0,
    accentColor: 'text-amber-400',
  },
  wood_wall: {
    id: 'wood_wall',
    name: 'Tường gỗ',
    shortName: 'Tường gỗ',
    description: 'Tường gỗ kiên cố chắn được hầu hết thú ăn thịt nhỏ và vừa.',
    category: 'trap',
    stackable: true,
    weight: 3.0,
    accentColor: 'text-amber-300',
  },
  wood_door: {
    id: 'wood_door',
    name: 'Cửa gỗ',
    shortName: 'Cửa gỗ',
    description: 'Khung cửa gỗ cho căn cứ giúp người chơi ra vào thuận tiện.',
    category: 'trap',
    stackable: true,
    weight: 2.5,
    accentColor: 'text-amber-300',
  },
  stone_foundation: {
    id: 'stone_foundation',
    name: 'Nền đá',
    shortName: 'Nền đá',
    description: 'Sàn đá kiên cố chịu lực tốt trước khủng long lớn.',
    category: 'trap',
    stackable: true,
    weight: 4.5,
    accentColor: 'text-slate-300',
  },
  stone_wall: {
    id: 'stone_wall',
    name: 'Tường đá',
    shortName: 'Tường đá',
    description: 'Bức tường đá dày chắc chắn bảo vệ căn cứ và nhốt thú.',
    category: 'trap',
    stackable: true,
    weight: 4.5,
    accentColor: 'text-slate-300',
  },
  dino_gate: {
    id: 'dino_gate',
    name: 'Cổng đá lớn',
    shortName: 'Cổng đá',
    description:
      'Khung cổng đá đồ sộ (Lv 29) làm lối vào chuồng nuôi khủng long và bẫy thú khổng lồ.',
    category: 'trap',
    stackable: true,
    weight: 7.0,
    accentColor: 'text-slate-200',
  },
  metal_foundation: {
    id: 'metal_foundation',
    name: 'Nền kim loại',
    shortName: 'Nền KL',
    description: 'Sàn thép siêu bền chống phá hủy từ Rex, Giga & Rồng.',
    category: 'trap',
    stackable: true,
    weight: 5.5,
    accentColor: 'text-sky-200',
  },
  metal_wall: {
    id: 'metal_wall',
    name: 'Tường & Cửa kim loại',
    shortName: 'Tường KL',
    description: 'Tường thép gia cường hạng nặng tạo pháo đài bất khả xâm phạm.',
    category: 'trap',
    stackable: true,
    weight: 5.5,
    accentColor: 'text-sky-200',
  },

  // === THUYỀN VƯỢT ĐẠI DƯƠNG (BÈ GỖ & THUYỀN MÁY) ===
  wooden_raft: {
    id: 'wooden_raft',
    name: 'Bè Gỗ',
    shortName: 'Bè Gỗ',
    description:
      'Phương tiện vượt biển khởi đầu (Lv 16): 1.500 HP, tốc độ 14/s, chở tối đa 3 thú thuần trên boong, tích hợp khoang chứa 12 ô. Cầm trên Hotbar nhìn ra mặt nước để hạ thủy!',
    category: 'boat',
    stackable: false,
    weight: 8.0,
    accentColor: 'text-amber-300',
  },
  motorboat: {
    id: 'motorboat',
    name: 'Thuyền Máy',
    shortName: 'Thuyền Máy',
    description:
      'Tàu máy hiện đại vượt đại dương vô hạn (Lv 45): 4.000 HP, tốc độ cực nhanh 32/s, chở tối đa 6 thú thuần trên boong, khoang chứa 24 ô và đèn pha chiếu sáng ban đêm!',
    category: 'boat',
    stackable: false,
    weight: 14.0,
    accentColor: 'text-cyan-300',
  },

  // === 5 HẠNG YÊN ĐA NĂNG + 4 YÊN CHUYÊN DỤNG (REX, SPINO, GIGA, TITANOSAUR) ===
  saddle_tier1: {
    id: 'saddle_tier1',
    name: 'Yên Sơ cấp',
    shortName: 'Yên Cấp 1',
    description:
      'Yên đa năng (+12 Giáp) lắp cho thú cỡ nhỏ/trung: Parasaur, Raptor, Trike, Pteranodon, Tapejara, Direwolf, Carbonemys, Beelzebufo, Sarco, Baryonyx, Anglerfish...',
    category: 'saddle',
    stackable: false,
    weight: 3.0,
    armor: 12,
    saddleTier: 'saddle_tier1',
    accentColor: 'text-emerald-300',
  },
  saddle_utility: {
    id: 'saddle_utility',
    name: 'Yên Khai thác & Chuyên dụng',
    shortName: 'Yên Khai thác',
    description:
      'Yên đa năng (+15 Giáp) lắp cho thú thu hoạch & hỗ trợ: Ankylosaurus, Doedicurus, Castoroides, Mammoth, Deinotherium, Stego, Bronto, Giant Bison, Daeodon, Maewing, Archelon, Dunkleosteus...',
    category: 'saddle',
    stackable: false,
    weight: 4.0,
    armor: 15,
    saddleTier: 'saddle_utility',
    accentColor: 'text-amber-300',
  },
  saddle_tier2: {
    id: 'saddle_tier2',
    name: 'Yên Chiến đấu & Bay cao cấp',
    shortName: 'Yên Cao cấp',
    description:
      'Yên đa năng (+22 Giáp) cho thú chiến đấu & bay mạnh: Argentavis, Snow Owl, Griffin, Desmodus, Rock Drake, Therizino, Allo, Carno, Yutyrannus, Megatherium, Thylacoleo, Shadowmane, Pyromane, Deinosuchus, Megalodon... (cũng tương thích thay thế cho Rex & Spino).',
    category: 'saddle',
    stackable: false,
    weight: 4.5,
    armor: 22,
    saddleTier: 'saddle_tier2',
    accentColor: 'text-sky-300',
  },
  saddle_apex: {
    id: 'saddle_apex',
    name: 'Yên Cổ đại & Đại dương sâu',
    shortName: 'Yên Cổ đại',
    description:
      'Yên hạng nặng (+30 Giáp) cho quái thú khổng lồ: Carcharodontosaurus, Dreadnoughtus, Cerberax, Boaratos, Magmasaur, Mosasaurus, Tusoteuthis, Shastasaurus, Grand Tortugar, Rhyniognatha, Quetzal (cũng tương thích thay thế cho Giga & Titanosaur).',
    category: 'saddle',
    stackable: false,
    weight: 6.0,
    armor: 30,
    saddleTier: 'saddle_apex',
    accentColor: 'text-rose-400',
  },
  saddle_dragon: {
    id: 'saddle_dragon',
    name: 'Yên Rồng Thần thoại',
    shortName: 'Yên Rồng',
    description:
      'Yên thần thoại (+35 Giáp) kháng nguyên tố dành riêng cho Wyvern (Lửa/Sét/Băng) & các loài Rồng Dragontopia (Qilin, Silvanor, Vitryon, Nanuqo, Pyraxus, Gargantar, Umbra, Lumina, Khoron, Xeranox, Drathorak).',
    category: 'saddle',
    stackable: false,
    weight: 5.5,
    armor: 35,
    saddleTier: 'saddle_dragon',
    accentColor: 'text-fuchsia-300',
  },
  wyvern_saddle: {
    id: 'wyvern_saddle',
    name: 'Yên Wyvern Bão Táp',
    shortName: 'Yên Wyvern',
    description:
      'Yên bay khí động học gia cường kim loại (+45 Giáp, Lv 55) rèn tại Bàn Rèn dành cho Wyvern Bão Táp và các loài Wyvern.',
    category: 'saddle',
    stackable: false,
    weight: 6.0,
    armor: 45,
    saddleTier: 'wyvern_saddle',
    accentColor: 'text-sky-300',
  },
  rex_saddle: {
    id: 'rex_saddle',
    name: 'Yên T-Rex',
    shortName: 'Yên Rex',
    description:
      'Yên chiến đấu chuyên dụng cho T-Rex & Tek Rex (Lv 38, Bàn rèn): +25 Giáp giảm mạnh sát thương nhận vào và mở khóa cưỡi Chúa tể Chiến đấu!',
    category: 'saddle',
    stackable: false,
    weight: 5.0,
    armor: 25,
    saddleTier: 'rex_saddle',
    accentColor: 'text-orange-300',
  },
  spino_saddle: {
    id: 'spino_saddle',
    name: 'Yên Spinosaurus',
    shortName: 'Yên Spino',
    description:
      'Yên chuyên dụng ôm vai vây buồm cho Spinosaurus (Lv 40, Bàn rèn): +28 Giáp chống chịu vượt trội cả trên cạn lẫn dưới nước!',
    category: 'saddle',
    stackable: false,
    weight: 5.5,
    armor: 28,
    saddleTier: 'spino_saddle',
    accentColor: 'text-teal-300',
  },
  giga_saddle: {
    id: 'giga_saddle',
    name: 'Yên Giganotosaurus',
    shortName: 'Yên Giga',
    description:
      'Yên thép hạng siêu nặng cho Siêu Bạo Chúa Giganotosaurus (Lv 48, Bàn rèn): +35 Giáp chịu đòn trực diện từ mọi quái vật Apex!',
    category: 'saddle',
    stackable: false,
    weight: 7.5,
    armor: 35,
    saddleTier: 'giga_saddle',
    accentColor: 'text-rose-300',
  },
  evolution_giga_saddle: {
    id: 'evolution_giga_saddle',
    name: 'Yên Evolution Giga',
    shortName: 'Yên Evo Giga',
    description:
      'Yên giáp tinh thể siêu trọng rèn tại Bàn rèn (Lv 65) dành cho Chúa Tể Tiến Hóa Evolution Giga: +55 Giáp tối thượng, hỗ trợ vừa cưỡi vừa ngắm bắn Cung/Súng chuẩn xác!',
    category: 'saddle',
    stackable: false,
    weight: 9.0,
    armor: 55,
    saddleTier: 'evolution_giga_saddle',
    accentColor: 'text-purple-300',
  },
  titanosaur_saddle: {
    id: 'titanosaur_saddle',
    name: 'Yên Bệ Đỡ Titanosaur',
    shortName: 'Yên Titan',
    description:
      'Yên bệ sàn gỗ gia cường thép khổng lồ cho Titanosaur (Lv 50, Bàn rèn): +40 Giáp tối thượng và dựng bệ sàn gỗ đồ sộ ngay trên lưng Cự Thú!',
    category: 'saddle',
    stackable: false,
    weight: 10.0,
    armor: 40,
    saddleTier: 'titanosaur_saddle',
    accentColor: 'text-amber-200',
  },
  mythic_apex_saddle: {
    id: 'mythic_apex_saddle',
    name: 'Yên Cưỡi Huyền Thoại',
    shortName: 'Yên Huyền Thoại',
    description:
      'Yên Thần Thoại rơi từ Titan Chúa Tể: +80 Giáp & tăng +20% sát thương thú cưỡi! Lắp được cho T-Rex, Spinosaurus, Giganotosaurus, Titanosaur và mọi loài Rồng / Wyvern.',
    category: 'saddle',
    stackable: false,
    weight: 5.0,
    armor: 80,
    mountDamageBonus: 0.2,
    saddleTier: 'mythic_apex_saddle',
    accentColor: 'text-amber-300',
  },

  // === CÚP CHIẾN THẮNG TRÙM CUỐI OBELISK & HẦM NGỤC (ĐẶT TRƯNG BÀY TẠI CĂN CỨ) ===
  broodmother_trophy: {
    id: 'broodmother_trophy',
    name: 'Cúp Chiến Thắng: Nhện Chúa',
    shortName: 'Cúp Nhện',
    description:
      'Bệ cúp chiến thắng bằng vàng & ngọc lục bảo minh chứng hạ gục Broodmother Lysrix. Gắn lên Hotbar để đặt trưng bày tại căn cứ!',
    category: 'trap',
    stackable: true,
    weight: 2.0,
    accentColor: 'text-emerald-300',
  },
  megapithecus_trophy: {
    id: 'megapithecus_trophy',
    name: 'Cúp Chiến Thắng: Khỉ Đột Khổng Lồ',
    shortName: 'Cúp Khỉ Đột',
    description:
      'Bệ cúp chiến thắng băng tinh minh chứng hạ gục Megapithecus. Gắn lên Hotbar để đặt trưng bày tại căn cứ!',
    category: 'trap',
    stackable: true,
    weight: 2.0,
    accentColor: 'text-sky-300',
  },
  dragon_trophy: {
    id: 'dragon_trophy',
    name: 'Cúp Chiến Thắng: Rồng Lửa Tối Thượng',
    shortName: 'Cúp Rồng',
    description:
      'Bệ cúp chiến thắng tối thượng ánh lửa hoàng kim minh chứng chinh phục Dragon Lv 50. Gắn lên Hotbar để đặt trưng bày tại căn cứ!',
    category: 'trap',
    stackable: true,
    weight: 2.5,
    accentColor: 'text-amber-300',
  },
  sovereign_trophy: {
    id: 'sovereign_trophy',
    name: 'Cúp Sinh Vật Tối Thượng',
    shortName: 'Cúp Chúa Tể',
    description:
      'Bệ cúp hắc diện thạch & lõi dung nham rực lửa minh chứng hạ gục Titan Chúa Tể (150.000 HP)! Gắn lên Hotbar để đặt trưng bày tại căn cứ.',
    category: 'trap',
    stackable: true,
    weight: 3.0,
    accentColor: 'text-amber-300',
  },
};

export function isToolOrWeapon(itemId: ItemId): boolean {
  const cat = ITEMS[itemId].category;
  return cat === 'tool' || cat === 'weapon';
}

export function isPlaceableTrap(itemId: ItemId): boolean {
  return ITEMS[itemId].category === 'trap';
}

const PURE_TRAP_IDS: ReadonlySet<ItemId> = new Set(['stone_pillar', 'bear_trap', 'large_bear_trap']);

export function isPureTrapItem(itemId: ItemId): boolean {
  return PURE_TRAP_IDS.has(itemId);
}

export function isBuildingItem(itemId: ItemId): boolean {
  return ITEMS[itemId].category === 'trap' && !PURE_TRAP_IDS.has(itemId);
}

export function isBoatItem(itemId: ItemId): itemId is BoatItemKey {
  return ITEMS[itemId].category === 'boat';
}

export function isArmorItem(itemId: ItemId): boolean {
  return ITEMS[itemId].category === 'armor';
}

export function isRangedWeaponItem(itemId: ItemId | null | undefined): boolean {
  if (!itemId) return false;
  return Boolean(ITEMS[itemId]?.isRanged);
}

export function isBowWeaponItem(itemId: ItemId | null | undefined): boolean {
  return itemId === 'bow';
}

export function isEquippableOnHotbar(itemId: ItemId): boolean {
  if (itemId === 'soothing_balm_x10') return true;
  const cat = ITEMS[itemId].category;
  return cat === 'tool' || cat === 'weapon' || cat === 'trap' || cat === 'boat';
}

/**
 * Danh sách các mã yên tương thích cho một loài (ưu tiên yên chuyên dụng trước,
 * sau đó vẫn chấp nhận yên đa năng hạng nặng cũ để tương thích ngược với Save cũ).
 */
export function getAcceptedSaddleIds(
  species: DinoSpecies,
  primarySaddle?: SaddleItemKey
): SaddleItemKey[] {
  const list: SaddleItemKey[] = [];
  const supportsMythicSaddle =
    species === 'rex' ||
    species === 'spinosaurus' ||
    species === 'giganotosaurus' ||
    species === 'evolution_giga' ||
    species === 'titanosaur' ||
    species === 'storm_wyvern' ||
    primarySaddle === 'saddle_dragon' ||
    primarySaddle === 'wyvern_saddle';
  if (supportsMythicSaddle) {
    list.push('mythic_apex_saddle');
  }
  if (primarySaddle && !list.includes(primarySaddle)) list.push(primarySaddle);
  if (species === 'evolution_giga') {
    if (!list.includes('evolution_giga_saddle')) list.push('evolution_giga_saddle');
    if (!list.includes('giga_saddle')) list.push('giga_saddle');
    if (!list.includes('saddle_apex')) list.push('saddle_apex');
  }
  if (species === 'storm_wyvern') {
    if (!list.includes('wyvern_saddle')) list.push('wyvern_saddle');
    if (!list.includes('saddle_dragon')) list.push('saddle_dragon');
  } else if (
    species === 'fire_wyvern' ||
    species === 'lightning_wyvern' ||
    species === 'ice_wyvern'
  ) {
    if (!list.includes('wyvern_saddle')) list.push('wyvern_saddle');
  }
  if (species === 'rex' || species === 'spinosaurus') {
    if (!list.includes('saddle_tier2')) list.push('saddle_tier2');
  } else if (species === 'giganotosaurus' || species === 'titanosaur') {
    if (!list.includes('saddle_apex')) list.push('saddle_apex');
  }
  return list;
}

/**
 * Tính tổng trọng lượng của danh sách vật phẩm có áp dụng:
 * - reductionMap: phần trăm giảm trọng lượng theo từng loại vật phẩm (vd: { metal: 0.85 })
 * - globalMultiplier: hệ số giảm chung (vd: 0.5 khi đeo Mèo trên vai)
 */
export function computeItemsWeight(
  items: InventoryItem[],
  reductionMap?: Partial<Record<ItemId, number>>,
  globalMultiplier = 1
): number {
  let total = 0;
  for (const item of items) {
    const unitWeight = ITEMS[item.itemId]?.weight ?? 0.1;
    const itemReduction = reductionMap?.[item.itemId] ?? 0;
    const effectiveUnit = unitWeight * (1 - itemReduction) * globalMultiplier;
    total += effectiveUnit * item.quantity;
  }
  return Number(total.toFixed(1));
}

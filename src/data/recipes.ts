import { EngramCategory, EngramDefinition, ItemId, RecipeDefinition } from '../types/game';

export const ENGRAM_CATEGORY_LABELS: Record<'all' | EngramCategory, string> = {
  all: 'Tất cả',
  tools_weapons: 'Công cụ & Vũ khí',
  armor_survival: 'Giáp & Sinh tồn',
  saddles: 'Yên cưỡi',
  building_traps: 'Xây dựng & Bẫy',
  tek: 'Công nghệ Tek',
};

/**
 * Toàn bộ cây công nghệ 50 cấp độ (Lv 1 -> Lv 50) — mọi cấp đều có vật phẩm mở khóa!
 * Tổng điểm mở hết toàn bộ Engram = 271 điểm (trong khi lên Lv 50 nhận 49 * 8 = 392 điểm).
 */
export const ENGRAMS: EngramDefinition[] = [
  // === LV 1 ===
  {
    id: 'stone_pick',
    name: 'Cuốc đá',
    description: 'Mở sẵn ở Cấp 1. Đập đá cho nhiều Đá lửa & Quặng kim loại, chặt cây cho nhiều Rơm.',
    requiredLevel: 1,
    cost: 0,
    category: 'tools_weapons',
    iconItemId: 'stone_pick',
    unlocksRecipes: ['recipe_stone_pick'],
    unlockedByDefault: true,
  },
  {
    id: 'torch',
    name: 'Ngọn đuốc',
    description: 'Mở sẵn ở Cấp 1. Thắp sáng ban đêm và sưởi ấm ở Vùng Tuyết.',
    requiredLevel: 1,
    cost: 0,
    category: 'armor_survival',
    iconItemId: 'torch',
    unlocksRecipes: ['recipe_torch'],
    unlockedByDefault: true,
  },

  {
    id: 'stone_hatchet',
    name: 'Rìu đá',
    description:
      'Mở sẵn ở Cấp 1. Chặt được Cây nhỏ, Cây vừa & Cây lớn (28 ST/nhát, x2 Gỗ), đập đá nhiều Đá, thu hoạch xác nhiều Da.',
    requiredLevel: 1,
    cost: 0,
    category: 'tools_weapons',
    iconItemId: 'stone_hatchet',
    unlocksRecipes: ['recipe_stone_hatchet'],
    unlockedByDefault: true,
  },

  // === LV 2 ===
  {
    id: 'bola',
    name: 'Dây trói Bola',
    description: 'Ném trói chặt sinh vật nhỏ/vừa (Raptor, Parasaur, Pteranodon, Direwolf...) trong 30 giây.',
    requiredLevel: 2,
    cost: 2,
    category: 'tools_weapons',
    iconItemId: 'bola',
    unlocksRecipes: ['recipe_bola'],
  },

  // === LV 3 ===
  {
    id: 'spear',
    name: 'Giáo gỗ',
    description: 'Vũ khí cận chiến tầm đánh xa hơn, sát thương cao chống lại thú dữ (0 Torpor).',
    requiredLevel: 3,
    cost: 2,
    category: 'tools_weapons',
    iconItemId: 'spear',
    unlocksRecipes: ['recipe_spear'],
  },
  {
    id: 'campfire',
    name: 'Lửa trại',
    description: 'Đặt ra đất để sưởi ấm và mở khóa nướng Thịt sống thành Thịt chín (+38 Thức ăn, +15 Máu) + Than củi.',
    requiredLevel: 3,
    cost: 2,
    category: 'armor_survival',
    iconItemId: 'campfire',
    unlocksRecipes: ['recipe_campfire', 'recipe_cooked_meat'],
  },
  {
    id: 'wooden_club',
    name: 'Chùy gỗ',
    description: 'Vũ khí cận chiến bằng gỗ thô gọn nhẹ (0 Torpor).',
    requiredLevel: 3,
    cost: 2,
    category: 'tools_weapons',
    iconItemId: 'wooden_club',
    unlocksRecipes: ['recipe_wooden_club'],
  },

  // === LV 4 ===
  {
    id: 'poison_narcotic',
    name: 'Thuốc độc gây mê',
    description: 'Chế từ 2 Thịt thối + 1 Phân khủng long + 4 Quả gây mê. Dùng chế Tên/Đạn độc hoặc ép thú ngất uống (+80 Torpor).',
    requiredLevel: 4,
    cost: 2,
    category: 'armor_survival',
    iconItemId: 'poison_narcotic',
    unlocksRecipes: ['recipe_poison_narcotic'],
  },
  {
    id: 'stone_arrow',
    name: 'Mũi tên đá',
    description: 'Chế 5 Mũi tên đá cho Cung gỗ và Nỏ (sát thương HP cao, 0 Torpor).',
    requiredLevel: 4,
    cost: 2,
    category: 'tools_weapons',
    iconItemId: 'stone_arrow',
    unlocksRecipes: ['recipe_stone_arrow'],
  },

  // === LV 5 ===
  {
    id: 'bow',
    name: 'Cung gỗ',
    description: 'Vũ khí tầm xa bắn Mũi tên đá (0 Torpor) hoặc Mũi tên tẩm độc (+85 Torpor).',
    requiredLevel: 5,
    cost: 3,
    category: 'tools_weapons',
    iconItemId: 'bow',
    unlocksRecipes: ['recipe_bow'],
  },
  {
    id: 'sleeping_bag',
    name: 'Túi ngủ',
    description: 'Đặt điểm hồi sinh 1 lần tại vị trí mong muốn khi bị hạ gục.',
    requiredLevel: 5,
    cost: 2,
    category: 'armor_survival',
    iconItemId: 'sleeping_bag',
    unlocksRecipes: ['recipe_sleeping_bag'],
  },

  // === LV 6 ===
  {
    id: 'tranq_arrow',
    name: 'Mũi tên tẩm độc',
    description: 'Chế 3 Mũi tên tẩm độc (10 HP, +85 Torpor trên Cung / +136 Torpor trên Nỏ) từ Mũi tên đá + Thuốc độc.',
    requiredLevel: 6,
    cost: 3,
    category: 'tools_weapons',
    iconItemId: 'tranq_arrow',
    unlocksRecipes: ['recipe_tranq_arrow'],
  },

  // === LV 7 ===
  {
    id: 'cloth_armor',
    name: 'Bộ giáp vải',
    description: 'Trang bị giáp đầu game: +15 Giáp và thoáng mát giảm nóng nhẹ ở Sa mạc.',
    requiredLevel: 7,
    cost: 3,
    category: 'armor_survival',
    iconItemId: 'cloth_armor',
    unlocksRecipes: ['recipe_cloth_armor'],
  },

  // === LV 8 ===
  {
    id: 'stone_pillar',
    name: 'Trụ đá bẫy',
    description: 'Dựng hàng rào chữ U nhốt quái lớn (Rex, Giga, Trike, Spino) không cho chạy thoát khi gần đầy Torpor.',
    requiredLevel: 8,
    cost: 2,
    category: 'building_traps',
    iconItemId: 'stone_pillar',
    unlocksRecipes: ['recipe_stone_pillar'],
  },
  {
    id: 'thatch_foundation',
    name: 'Nền rơm',
    description: 'Nền sàn nhà rơm cơ bản để dựng nơi trú ẩn đầu tiên.',
    requiredLevel: 8,
    cost: 2,
    category: 'building_traps',
    iconItemId: 'thatch_foundation',
    unlocksRecipes: ['recipe_thatch_foundation'],
  },

  // === LV 9 ===
  {
    id: 'thatch_wall',
    name: 'Tường rơm',
    description: 'Vách tường rơm dựng quanh nền nhà chắn thú hoang.',
    requiredLevel: 9,
    cost: 2,
    category: 'building_traps',
    iconItemId: 'thatch_wall',
    unlocksRecipes: ['recipe_thatch_wall'],
  },

  // === LV 10 ===
  {
    id: 'saddle_tier1',
    name: 'Yên Sơ cấp',
    description: 'Yên đa năng lắp cho thú nhỏ/trung: Parasaur, Raptor, Trike, Pteranodon, Tapejara, Direwolf, Sarco, Carbonemys...',
    requiredLevel: 10,
    cost: 3,
    category: 'saddles',
    iconItemId: 'saddle_tier1',
    unlocksRecipes: ['recipe_saddle_tier1'],
  },
  {
    id: 'waterskin',
    name: 'Bình nước da',
    description: 'Uống nước mọi lúc mọi nơi (+60 Nước), tự nạp đầy khi uống nước ven biển.',
    requiredLevel: 10,
    cost: 2,
    category: 'armor_survival',
    iconItemId: 'waterskin',
    unlocksRecipes: ['recipe_waterskin'],
  },

  // === LV 11 ===
  {
    id: 'storage_box',
    name: 'Rương gỗ nhỏ',
    description: 'Đặt tại căn cứ để sắp xếp khu lưu trữ vật phẩm sinh tồn.',
    requiredLevel: 11,
    cost: 3,
    category: 'building_traps',
    iconItemId: 'storage_box',
    unlocksRecipes: ['recipe_storage_box'],
  },

  // === LV 12 ===
  {
    id: 'wood_foundation',
    name: 'Nền gỗ',
    description: 'Sàn nhà bằng gỗ vững chắc thay thế nền rơm.',
    requiredLevel: 12,
    cost: 3,
    category: 'building_traps',
    iconItemId: 'wood_foundation',
    unlocksRecipes: ['recipe_wood_foundation'],
  },

  // === LV 13 ===
  {
    id: 'wood_wall',
    name: 'Tường gỗ',
    description: 'Tường gỗ dày dặn bảo vệ căn cứ trước thú săn mồi.',
    requiredLevel: 13,
    cost: 3,
    category: 'building_traps',
    iconItemId: 'wood_wall',
    unlocksRecipes: ['recipe_wood_wall'],
  },

  // === LV 14 ===
  {
    id: 'wood_door',
    name: 'Cửa gỗ',
    description: 'Khung cửa gỗ cho căn cứ giúp người chơi ra vào an toàn.',
    requiredLevel: 14,
    cost: 3,
    category: 'building_traps',
    iconItemId: 'wood_door',
    unlocksRecipes: ['recipe_wood_door'],
  },

  // === LV 15 ===
  {
    id: 'simple_bed',
    name: 'Giường gỗ',
    description: 'Đặt điểm hồi sinh cố định vĩnh viễn tại căn cứ (không biến mất sau khi hồi sinh).',
    requiredLevel: 15,
    cost: 4,
    category: 'armor_survival',
    iconItemId: 'simple_bed',
    unlocksRecipes: ['recipe_simple_bed'],
  },

  // === LV 16 ===
  {
    id: 'hide_chest',
    name: 'Áo giáp da',
    description: 'Mặc ô Thân giáp: +35 Giáp, bảo vệ tốt hơn và chống lạnh nhẹ (+4°C).',
    requiredLevel: 16,
    cost: 4,
    category: 'armor_survival',
    iconItemId: 'hide_chest',
    unlocksRecipes: ['recipe_hide_chest'],
  },
  {
    id: 'wooden_raft',
    name: 'Bè Gỗ',
    description:
      'Thuyền gỗ vượt đại dương: 1.500 HP, tốc độ 14/s, chở tối đa 3 thú đã thuần trên boong, tích hợp khoang chứa 12 ô!',
    requiredLevel: 16,
    cost: 2,
    category: 'building_traps',
    iconItemId: 'wooden_raft',
    unlocksRecipes: ['recipe_wooden_raft'],
  },

  // === LV 17 ===
  {
    id: 'hide_legs',
    name: 'Mũ & Quần giáp da',
    description: 'Mặc ô Mũ & Quần: +25 Giáp và giữ ấm (+3°C), cộng dồn cùng Áo giáp!',
    requiredLevel: 17,
    cost: 4,
    category: 'armor_survival',
    iconItemId: 'hide_legs',
    unlocksRecipes: ['recipe_hide_legs'],
  },

  // === LV 18 ===
  {
    id: 'mortar_pestle',
    name: 'Cối giã thuốc',
    description:
      'Đặt trạm bào chế và mở khóa chế Thuốc súng (2 Đá lửa + 1 Đá), Thuốc độc gây mê x2 và Thuốc Hồi Thể Lực!',
    requiredLevel: 18,
    cost: 4,
    category: 'armor_survival',
    iconItemId: 'mortar_pestle',
    unlocksRecipes: [
      'recipe_mortar_pestle',
      'recipe_gunpowder',
      'recipe_poison_narcotic_x2',
      'recipe_stimulant',
    ],
  },

  // === LV 19 ===
  {
    id: 'refining_forge',
    name: 'Lò nung đá',
    description: 'Lò đốt công suất lớn giúp sưởi ấm Vùng Tuyết và đốt Gỗ nhanh thành Than củi!',
    requiredLevel: 19,
    cost: 5,
    category: 'armor_survival',
    iconItemId: 'refining_forge',
    unlocksRecipes: ['recipe_refining_forge', 'recipe_charcoal'],
  },

  // === LV 20 ===
  {
    id: 'smithy',
    name: 'Bàn rèn',
    description: 'Trạm rèn công cụ thép, vũ khí cận chiến cao cấp và giáp kim loại.',
    requiredLevel: 20,
    cost: 5,
    category: 'armor_survival',
    iconItemId: 'smithy',
    unlocksRecipes: ['recipe_smithy'],
  },
  {
    id: 'saddle_utility',
    name: 'Yên Khai thác',
    description: 'Lắp cho Ankylosaurus, Doedicurus, Castoroides, Mammoth, Deinotherium, Stego, Brontosaurus, Daeodon, Maewing...',
    requiredLevel: 20,
    cost: 4,
    category: 'saddles',
    iconItemId: 'saddle_utility',
    unlocksRecipes: ['recipe_saddle_utility'],
  },

  // === LV 21 ===
  {
    id: 'metal_pick',
    name: 'Cuốc kim loại',
    description: 'Khai thác Quặng kim loại, Đá lửa & Rơm gấp x2.5 lần, độ bền cao (110). (0 Torpor).',
    requiredLevel: 21,
    cost: 5,
    category: 'tools_weapons',
    iconItemId: 'metal_pick',
    unlocksRecipes: ['recipe_metal_pick'],
  },

  // === LV 20 (Bàn rèn) ===
  {
    id: 'metal_hatchet',
    name: 'Rìu kim loại',
    description:
      'Chế tạo tại Bàn rèn (Lv 20). Chặt Cây vừa & Cây lớn cực nhanh (55 ST/nhát, x4 Gỗ), độ bền cao (120). (0 Torpor).',
    requiredLevel: 20,
    cost: 3,
    category: 'tools_weapons',
    iconItemId: 'metal_hatchet',
    unlocksRecipes: ['recipe_metal_hatchet'],
  },

  // === LV 22 ===
  {
    id: 'bear_trap',
    name: 'Bẫy Gấu',
    description:
      'Bẫy hàm răng cưa thép (Lv 22). Đặt xuống đất để kéo Wyvern Bão Táp bay sà thấp (<= 6.5m) xuống đất và làm tê liệt hoàn toàn 20 giây (10 giây với quái trên cạn)!',
    requiredLevel: 22,
    cost: 2,
    category: 'building_traps',
    iconItemId: 'bear_trap',
    unlocksRecipes: ['recipe_bear_trap'],
  },

  // === LV 23 ===
  {
    id: 'metal_sickle',
    name: 'Liềm kim loại',
    description: 'Cắt bụi cây thu hoạch Sợi thực vật gấp x5 lần! (0 Torpor).',
    requiredLevel: 23,
    cost: 5,
    category: 'tools_weapons',
    iconItemId: 'metal_sickle',
    unlocksRecipes: ['recipe_metal_sickle'],
  },

  // === LV 24 ===
  {
    id: 'pike',
    name: 'Giáo thép',
    description: 'Vũ khí cận chiến thép tầm dài 6.6m, sát thương rất cao (78 HP, 0 Torpor).',
    requiredLevel: 24,
    cost: 5,
    category: 'tools_weapons',
    iconItemId: 'pike',
    unlocksRecipes: ['recipe_pike'],
  },

  // === LV 25 ===
  {
    id: 'crossbow',
    name: 'Nỏ',
    description: 'Bắn Tên đá (72 HP) / Tên tẩm độc (+136 Torpor) mạnh hơn Cung 1.6x và bắn được dưới nước!',
    requiredLevel: 25,
    cost: 6,
    category: 'tools_weapons',
    iconItemId: 'crossbow',
    unlocksRecipes: ['recipe_crossbow'],
  },

  // === LV 26 ===
  {
    id: 'large_bear_trap',
    name: 'Bẫy gấu lớn',
    description: 'Bẫy sập giữ chân quái lớn (Rex, Giga, Spino, Therizino) trong 12 giây.',
    requiredLevel: 26,
    cost: 4,
    category: 'building_traps',
    iconItemId: 'large_bear_trap',
    unlocksRecipes: ['recipe_large_bear_trap'],
  },

  // === LV 27 ===
  {
    id: 'stone_foundation',
    name: 'Nền đá',
    description: 'Sàn đá dày chắc chắn cho căn cứ phòng thủ cấp cao.',
    requiredLevel: 27,
    cost: 4,
    category: 'building_traps',
    iconItemId: 'stone_foundation',
    unlocksRecipes: ['recipe_stone_foundation'],
  },

  // === LV 28 ===
  {
    id: 'stone_wall',
    name: 'Tường đá',
    description: 'Bức tường đá kiên cố chặn đứng các loài ăn thịt lớn.',
    requiredLevel: 28,
    cost: 4,
    category: 'building_traps',
    iconItemId: 'stone_wall',
    unlocksRecipes: ['recipe_stone_wall'],
  },

  // === LV 29 ===
  {
    id: 'dino_gate',
    name: 'Cổng đá lớn',
    description: 'Khung cổng đá khổng lồ làm chuồng nuôi khủng long và bẫy taming.',
    requiredLevel: 29,
    cost: 5,
    category: 'building_traps',
    iconItemId: 'dino_gate',
    unlocksRecipes: ['recipe_dino_gate'],
  },

  // === LV 30 ===
  {
    id: 'fur_armor',
    name: 'Áo lông thú',
    description: 'Mặc ô Thân giáp: +45 Giáp và MIỄN NHIỄM LẠNH hoàn toàn khi khám phá Vùng Tuyết!',
    requiredLevel: 30,
    cost: 6,
    category: 'armor_survival',
    iconItemId: 'fur_armor',
    unlocksRecipes: ['recipe_fur_armor'],
  },

  // === LV 31 ===
  {
    id: 'gunpowder',
    name: 'Thuốc súng (Mẻ lớn)',
    description: 'Chế tạo số lượng lớn tại Cối giã thuốc (6 Đá lửa + 3 Đá → 4 Thuốc súng) cho Đạn súng và triệu hồi Rồng Lửa.',
    requiredLevel: 31,
    cost: 4,
    category: 'tools_weapons',
    iconItemId: 'gunpowder',
    unlocksRecipes: ['recipe_gunpowder_bulk'],
  },

  // === LV 32 ===
  {
    id: 'rifle_ammo',
    name: 'Đạn súng trường',
    description: 'Chế 5 viên Đạn súng trường (45 HP, 0 Torpor) cho Súng trường & Súng trường tấn công.',
    requiredLevel: 32,
    cost: 4,
    category: 'tools_weapons',
    iconItemId: 'rifle_ammo',
    unlocksRecipes: ['recipe_rifle_ammo'],
  },

  // === LV 33 ===
  {
    id: 'longneck_rifle',
    name: 'Súng trường',
    description: 'Súng nòng dài uy lực cao, hỗ trợ Đạn thường, Đạn tẩm độc (+220) và Đạn gây mê siêu cấp (+450).',
    requiredLevel: 33,
    cost: 6,
    category: 'tools_weapons',
    iconItemId: 'longneck_rifle',
    unlocksRecipes: ['recipe_longneck_rifle'],
  },

  // === LV 34 ===
  {
    id: 'tranq_dart',
    name: 'Đạn tẩm độc',
    description: 'Chế 3 viên Đạn tẩm độc (8 HP, +220 Torpor trong 5s) chuyên trị Rex, Spino, Therizino!',
    requiredLevel: 34,
    cost: 5,
    category: 'tools_weapons',
    iconItemId: 'tranq_dart',
    unlocksRecipes: ['recipe_tranq_dart'],
  },

  // === LV 35 ===
  {
    id: 'saddle_tier2',
    name: 'Yên Chiến đấu & Bay cao cấp',
    description: 'Lắp cho Argentavis, Snow Owl, Griffin, Desmodus, Rock Drake, Spino, Therizino, Rex, Allo, Carno, Yutyrannus, Megalodon...',
    requiredLevel: 35,
    cost: 6,
    category: 'saddles',
    iconItemId: 'saddle_tier2',
    unlocksRecipes: ['recipe_saddle_tier2'],
  },
  {
    id: 'soothing_balm_x10',
    name: 'Thuốc Thuần Hóa x10',
    description:
      'Chế lọ thuốc hoàng kim tăng x10 tốc độ thuần hóa cho cả thú bất tỉnh (Giga, Rex, Spino) và thú thuần thụ động (Titanosaur, Moschops)!',
    requiredLevel: 35,
    cost: 6,
    category: 'armor_survival',
    iconItemId: 'soothing_balm_x10',
    unlocksRecipes: ['recipe_soothing_balm_x10'],
  },

  // === LV 36 ===
  {
    id: 'flak_chest',
    name: 'Áo giáp kim loại Flak',
    description: 'Mặc ô Thân giáp: +80 Giáp thép dày giảm mạnh sát thương từ thú dữ lớn.',
    requiredLevel: 36,
    cost: 6,
    category: 'armor_survival',
    iconItemId: 'flak_chest',
    unlocksRecipes: ['recipe_flak_chest'],
  },

  // === LV 37 ===
  {
    id: 'flak_legs',
    name: 'Mũ & Quần Flak',
    description: 'Mặc ô Mũ & Quần: +60 Giáp thép, ghép với Áo Flak đạt 140 Giáp!',
    requiredLevel: 37,
    cost: 6,
    category: 'armor_survival',
    iconItemId: 'flak_legs',
    unlocksRecipes: ['recipe_flak_legs'],
  },

  // === LV 38 ===
  {
    id: 'medical_brew',
    name: 'Thuốc hồi máu',
    description: 'Dược phẩm chiến đấu: uống hồi nhanh +50 Máu và +15 Nước lập tức!',
    requiredLevel: 38,
    cost: 5,
    category: 'armor_survival',
    iconItemId: 'medical_brew',
    unlocksRecipes: ['recipe_medical_brew'],
  },
  {
    id: 'rex_saddle',
    name: 'Yên T-Rex',
    description:
      'Yên chuyên dụng rèn tại Bàn rèn cho T-Rex & Tek Rex (+25 Giáp giảm sát thương khi chiến đấu).',
    requiredLevel: 38,
    cost: 5,
    category: 'saddles',
    iconItemId: 'rex_saddle',
    unlocksRecipes: ['recipe_rex_saddle'],
  },

  // === LV 39 ===
  {
    id: 'spyglass',
    name: 'Ống nhòm',
    description: 'Phóng to tầm nhìn 3x (chuột phải / nút Nhắm) và soi chỉ số TargetHUD khủng long từ khoảng cách 80m!',
    requiredLevel: 39,
    cost: 5,
    category: 'armor_survival',
    iconItemId: 'spyglass',
    unlocksRecipes: ['recipe_spyglass'],
  },

  // === LV 40 ===
  {
    id: 'shotgun',
    name: 'Súng săn Shotgun',
    description: 'Súng 2 nòng bắn chùm 5 viên Đạn ghém sát thương tầm gần cực lớn (140 HP, 0 Torpor).',
    requiredLevel: 40,
    cost: 7,
    category: 'tools_weapons',
    iconItemId: 'shotgun',
    unlocksRecipes: ['recipe_shotgun'],
  },
  {
    id: 'shotgun_ammo',
    name: 'Đạn ghém Shotgun',
    description: 'Chế 4 viên Đạn ghém cho Súng săn Shotgun (0 Torpor).',
    requiredLevel: 40,
    cost: 4,
    category: 'tools_weapons',
    iconItemId: 'shotgun_ammo',
    unlocksRecipes: ['recipe_shotgun_ammo'],
  },
  {
    id: 'spino_saddle',
    name: 'Yên Spinosaurus',
    description:
      'Yên chuyên dụng rèn tại Bàn rèn cho Spinosaurus (+28 Giáp chịu đòn cả trên cạn lẫn khi bơi).',
    requiredLevel: 40,
    cost: 6,
    category: 'saddles',
    iconItemId: 'spino_saddle',
    unlocksRecipes: ['recipe_spino_saddle'],
  },

  // === LV 41 ===
  {
    id: 'fabricator',
    name: 'Bàn công nghiệp',
    description: 'Trạm công nghệ cao cấp mở đường cho thiết bị công nghiệp & vũ khí Tek.',
    requiredLevel: 41,
    cost: 7,
    category: 'tek',
    iconItemId: 'fabricator',
    unlocksRecipes: ['recipe_fabricator'],
  },

  // === LV 42 ===
  {
    id: 'canteen',
    name: 'Bình nước kim loại',
    description: 'Bình nước 3 lần uống (mỗi lần hồi đầy 100% Nước), tự nạp đầy 3/3 khi tới gần nước.',
    requiredLevel: 42,
    cost: 5,
    category: 'armor_survival',
    iconItemId: 'canteen',
    unlocksRecipes: ['recipe_canteen'],
  },

  // === LV 43 ===
  {
    id: 'metal_foundation',
    name: 'Nền kim loại',
    description: 'Sàn thép hạng nặng cho pháo đài sinh tồn kiên cố tối đa.',
    requiredLevel: 43,
    cost: 6,
    category: 'building_traps',
    iconItemId: 'metal_foundation',
    unlocksRecipes: ['recipe_metal_foundation'],
  },

  // === LV 44 ===
  {
    id: 'metal_wall',
    name: 'Tường & Cửa kim loại',
    description: 'Tường thép gia cường hạng nặng chống lại mọi loài khủng long hung dữ.',
    requiredLevel: 44,
    cost: 6,
    category: 'building_traps',
    iconItemId: 'metal_wall',
    unlocksRecipes: ['recipe_metal_wall'],
  },

  // === LV 45 ===
  {
    id: 'saddle_apex',
    name: 'Yên Cổ đại & Đại dương sâu',
    description: 'Lắp cho Carcharodontosaurus, Dreadnoughtus, Cerberax, Boaratos, Magmasaur, Mosasaurus, Tusoteuthis, Shastasaurus, Quetzal... (+30 Giáp).',
    requiredLevel: 45,
    cost: 7,
    category: 'saddles',
    iconItemId: 'saddle_apex',
    unlocksRecipes: ['recipe_saddle_apex'],
  },
  {
    id: 'motorboat',
    name: 'Thuyền Máy',
    description:
      'Tàu máy siêu tốc vượt quần đảo vô hạn: 4.000 HP, tốc độ 32/s, chở tối đa 6 thú trên boong, khoang chứa 24 ô & đèn pha ban đêm!',
    requiredLevel: 45,
    cost: 5,
    category: 'building_traps',
    iconItemId: 'motorboat',
    unlocksRecipes: ['recipe_motorboat'],
  },

  // === LV 46 ===
  {
    id: 'shocking_tranq_dart',
    name: 'Đạn gây mê siêu cấp',
    description: 'Chế 3 viên Đạn gây mê điện tử (10 HP, +450 Torpor trong 5s) cho Súng trường — chuyên đánh ngất Giga & Rồng!',
    requiredLevel: 46,
    cost: 7,
    category: 'tools_weapons',
    iconItemId: 'shocking_tranq_dart',
    unlocksRecipes: ['recipe_shocking_tranq_dart'],
  },

  // === LV 47 ===
  {
    id: 'assault_rifle',
    name: 'Súng trường tấn công',
    description: 'Súng trường liên thanh tốc độ cao, dùng Đạn súng trường (34 HP/viên, 0 Torpor).',
    requiredLevel: 47,
    cost: 8,
    category: 'tools_weapons',
    iconItemId: 'assault_rifle',
    unlocksRecipes: ['recipe_assault_rifle'],
  },

  // === LV 48 ===
  {
    id: 'tek_armor',
    name: 'Giáp Tek nguyên mẫu',
    description: 'Siêu giáp công nghệ Tek: +150 Giáp, tăng +30% tốc độ chạy và MIỄN NHIỄM Nóng/Lạnh mọi vùng!',
    requiredLevel: 48,
    cost: 10,
    category: 'tek',
    iconItemId: 'tek_armor',
    unlocksRecipes: ['recipe_tek_armor'],
  },
  {
    id: 'giga_saddle',
    name: 'Yên Giganotosaurus',
    description:
      'Yên bọc thép chuyên dụng rèn tại Bàn rèn cho Siêu Bạo Chúa Giganotosaurus (+35 Giáp).',
    requiredLevel: 48,
    cost: 8,
    category: 'saddles',
    iconItemId: 'giga_saddle',
    unlocksRecipes: ['recipe_giga_saddle'],
  },

  // === LV 49 ===
  {
    id: 'saddle_dragon',
    name: 'Yên Rồng Thần thoại',
    description: 'Lắp cho Wyvern (Lửa/Sét/Băng) & toàn bộ Rồng Dragontopia cưỡi được (Qilin, Silvanor, Vitryon, Nanuqo, Pyraxus, Drathorak...).',
    requiredLevel: 49,
    cost: 8,
    category: 'saddles',
    iconItemId: 'saddle_dragon',
    unlocksRecipes: ['recipe_saddle_dragon'],
  },

  // === LV 50 ===
  {
    id: 'tek_rifle',
    name: 'Súng Tek Plasma',
    description: 'Vũ khí tối thượng Cấp 50: bắn tia Plasma năng lượng xanh sát thương cực đại (140 HP, 0 Torpor)!',
    requiredLevel: 50,
    cost: 12,
    category: 'tek',
    iconItemId: 'tek_rifle',
    unlocksRecipes: ['recipe_tek_rifle'],
  },
  {
    id: 'cryopod',
    name: 'Cầu Cryopod',
    description: 'Thu thú đã thuần vào túi đồ (bấm [E] gần thú khi cầm Cryopod) và ném/thả ra lại bất cứ đâu!',
    requiredLevel: 50,
    cost: 10,
    category: 'tek',
    iconItemId: 'cryopod',
    unlocksRecipes: ['recipe_cryopod'],
  },
  {
    id: 'titanosaur_saddle',
    name: 'Yên Bệ Đỡ Titanosaur',
    description:
      'Yên bệ sàn gỗ gia cường thép rèn tại Bàn rèn cho Titanosaur (+40 Giáp tối thượng & sàn gỗ rộng trên lưng).',
    requiredLevel: 50,
    cost: 10,
    category: 'saddles',
    iconItemId: 'titanosaur_saddle',
    unlocksRecipes: ['recipe_titanosaur_saddle'],
  },

  // === LV 55 ===
  {
    id: 'wyvern_saddle',
    name: 'Yên Wyvern Bão Táp',
    description:
      'Yên bay cấp cao (+45 Giáp) rèn tại Bàn Rèn cho Wyvern Bão Táp (30.000 HP) và các loài Wyvern.',
    requiredLevel: 55,
    cost: 5,
    category: 'saddles',
    iconItemId: 'wyvern_saddle',
    unlocksRecipes: ['recipe_wyvern_saddle'],
  },

  // === LV 60 ===
  {
    id: 'soothing_balm_x10_bulk',
    name: 'Thuốc Thuần Hóa x10 (Lô x3)',
    description:
      'Công thức bậc thầy Cấp 60: điều chế nhanh 3 lọ Thuốc Thuần Hóa x10 cùng lúc tại Cối giã thuốc!',
    requiredLevel: 60,
    cost: 12,
    category: 'armor_survival',
    iconItemId: 'soothing_balm_x10',
    unlocksRecipes: ['recipe_soothing_balm_x10_bulk'],
  },

  // === LV 65 ===
  {
    id: 'evolution_giga_saddle',
    name: 'Yên Evolution Giga',
    description:
      'Yên giáp tinh thể siêu trọng (+55 Giáp) rèn tại Bàn Rèn cho Chúa Tể Tiến Hóa Evolution Giga (2x Giga).',
    requiredLevel: 65,
    cost: 6,
    category: 'saddles',
    iconItemId: 'evolution_giga_saddle',
    unlocksRecipes: ['recipe_evolution_giga_saddle'],
  },
  {
    id: 'shocking_tranq_dart_bulk',
    name: 'Đạn Gây Mê Siêu Cấp (Bó x10)',
    description:
      'Chế tạo bó 10 viên Đạn gây mê siêu cấp (+450 Torpor/viên) tại Bàn công nghiệp — tiết kiệm nguyên liệu khi săn Giga/Rồng cấp 100!',
    requiredLevel: 60,
    cost: 12,
    category: 'tek',
    iconItemId: 'shocking_tranq_dart',
    unlocksRecipes: ['recipe_shocking_tranq_dart_bulk'],
  },

  // === LV 75 ===
  {
    id: 'mythic_apex_saddle',
    name: 'Yên Cưỡi Huyền Thoại',
    description:
      'Mốc Cấp 75: tự chế tạo Yên Huyền Thoại (+80 Giáp, +20% sát thương thú cưỡi) cho Rex, Spino, Giga, Titanosaur & Rồng (cũng rơi từ Titan Chúa Tể)!',
    requiredLevel: 75,
    cost: 16,
    category: 'saddles',
    iconItemId: 'mythic_apex_saddle',
    unlocksRecipes: ['recipe_mythic_apex_saddle'],
  },

  // === LV 90 ===
  {
    id: 'sovereign_tek_armor',
    name: 'Bộ Giáp Tek Chúa Tể',
    description:
      'Mốc Cấp 90: chế tạo Siêu Giáp Chúa Tể (+250 Giáp, miễn nhiễm Nóng/Lạnh, +25% tốc chạy, +35% lực nhảy) tại Bàn công nghiệp!',
    requiredLevel: 90,
    cost: 20,
    category: 'tek',
    iconItemId: 'sovereign_tek_armor',
    unlocksRecipes: ['recipe_sovereign_tek_armor'],
  },
  {
    id: 'sovereign_tek_blade',
    name: 'Kiếm Năng Lượng Tối Thượng',
    description:
      'Mốc Cấp 90: chế tạo Thánh Kiếm Plasma cận chiến (380 sát thương, tốc độ siêu nhanh + lướt chém áp sát)!',
    requiredLevel: 90,
    cost: 20,
    category: 'tek',
    iconItemId: 'sovereign_tek_blade',
    unlocksRecipes: ['recipe_sovereign_tek_blade'],
  },

  // === LV 100 ===
  {
    id: 'sovereign_tek_rifle',
    name: 'Súng Trường Tek Thần Thoại',
    description:
      'Đỉnh cao công nghệ Cấp 100: tự chế tạo Súng Tek Thần Thoại năng lượng vô hạn không tốn đạn. Hỗ trợ 2 chế độ: Plasma Hủy Diệt (450 sát thương) và Xung Điện Gây Mê (400 Torpor/viên)!',
    requiredLevel: 100,
    cost: 25,
    category: 'tek',
    iconItemId: 'sovereign_tek_rifle',
    unlocksRecipes: ['recipe_sovereign_tek_rifle'],
  },
];

export const RECIPES: RecipeDefinition[] = [
  // === LV 1 ===
  {
    id: 'recipe_stone_pick',
    engramId: 'stone_pick',
    outputItemId: 'stone_pick',
    outputQuantity: 1,
    xpReward: 12,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'stone', amount: 1 },
      { itemId: 'wood', amount: 1 },
      { itemId: 'thatch', amount: 10 },
    ],
  },
  {
    id: 'recipe_torch',
    engramId: 'torch',
    outputItemId: 'torch',
    outputQuantity: 1,
    xpReward: 10,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'flint', amount: 1 },
      { itemId: 'stone', amount: 1 },
      { itemId: 'wood', amount: 1 },
    ],
  },

  // === LV 2 ===
  {
    id: 'recipe_stone_hatchet',
    engramId: 'stone_hatchet',
    outputItemId: 'stone_hatchet',
    outputQuantity: 1,
    xpReward: 15,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'flint', amount: 1 },
      { itemId: 'wood', amount: 1 },
      { itemId: 'thatch', amount: 10 },
    ],
  },
  {
    id: 'recipe_bola',
    engramId: 'bola',
    outputItemId: 'bola',
    outputQuantity: 1,
    xpReward: 14,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'thatch', amount: 10 },
      { itemId: 'stone', amount: 3 },
      { itemId: 'fiber', amount: 15 },
      { itemId: 'hide', amount: 3 },
    ],
  },

  // === LV 3 ===
  {
    id: 'recipe_spear',
    engramId: 'spear',
    outputItemId: 'spear',
    outputQuantity: 1,
    xpReward: 18,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'wood', amount: 8 },
      { itemId: 'fiber', amount: 12 },
      { itemId: 'flint', amount: 2 },
    ],
  },
  {
    id: 'recipe_campfire',
    engramId: 'campfire',
    outputItemId: 'campfire',
    outputQuantity: 1,
    xpReward: 16,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'stone', amount: 12 },
      { itemId: 'wood', amount: 4 },
      { itemId: 'thatch', amount: 10 },
      { itemId: 'flint', amount: 2 },
    ],
  },
  {
    id: 'recipe_cooked_meat',
    engramId: 'campfire',
    outputItemId: 'cooked_meat',
    outputQuantity: 1,
    xpReward: 10,
    craftTimeMs: 800,
    ingredients: [
      { itemId: 'raw_meat', amount: 1, altItemId: 'raw_fish', altAmount: 1 },
      { itemId: 'wood', amount: 1, altItemId: 'thatch', altAmount: 2 },
    ],
  },
  {
    id: 'recipe_wooden_club',
    engramId: 'wooden_club',
    outputItemId: 'wooden_club',
    outputQuantity: 1,
    xpReward: 18,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'wood', amount: 4 },
      { itemId: 'fiber', amount: 15 },
    ],
  },

  // === LV 4 ===
  {
    id: 'recipe_poison_narcotic',
    engramId: 'poison_narcotic',
    outputItemId: 'poison_narcotic',
    outputQuantity: 1,
    xpReward: 16,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'spoiled_meat', amount: 2 },
      { itemId: 'dino_poop', amount: 1 },
      { itemId: 'narcoberry', amount: 4 },
    ],
  },
  {
    id: 'recipe_stone_arrow',
    engramId: 'stone_arrow',
    outputItemId: 'stone_arrow',
    outputQuantity: 5,
    xpReward: 14,
    craftTimeMs: 850,
    ingredients: [
      { itemId: 'flint', amount: 2 },
      { itemId: 'thatch', amount: 2 },
      { itemId: 'fiber', amount: 2 },
    ],
  },

  // === LV 5 ===
  {
    id: 'recipe_bow',
    engramId: 'bow',
    outputItemId: 'bow',
    outputQuantity: 1,
    xpReward: 25,
    craftTimeMs: 1000,
    ingredients: [
      { itemId: 'wood', amount: 15 },
      { itemId: 'fiber', amount: 50 },
    ],
  },
  {
    id: 'recipe_sleeping_bag',
    engramId: 'sleeping_bag',
    outputItemId: 'sleeping_bag',
    outputQuantity: 1,
    xpReward: 20,
    craftTimeMs: 950,
    ingredients: [
      { itemId: 'hide', amount: 15 },
      { itemId: 'fiber', amount: 12 },
    ],
  },

  // === LV 6 ===
  {
    id: 'recipe_tranq_arrow',
    engramId: 'tranq_arrow',
    outputItemId: 'tranq_arrow',
    outputQuantity: 3,
    xpReward: 22,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'stone_arrow', amount: 3 },
      { itemId: 'poison_narcotic', amount: 1 },
    ],
  },

  // === LV 7 ===
  {
    id: 'recipe_cloth_armor',
    engramId: 'cloth_armor',
    outputItemId: 'cloth_armor',
    outputQuantity: 1,
    xpReward: 26,
    craftTimeMs: 950,
    ingredients: [
      { itemId: 'fiber', amount: 35 },
      { itemId: 'hide', amount: 4 },
    ],
  },

  // === LV 8 ===
  {
    id: 'recipe_stone_pillar',
    engramId: 'stone_pillar',
    outputItemId: 'stone_pillar',
    outputQuantity: 1,
    xpReward: 18,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'stone', amount: 12 },
      { itemId: 'wood', amount: 6 },
      { itemId: 'thatch', amount: 4 },
    ],
  },
  {
    id: 'recipe_thatch_foundation',
    engramId: 'thatch_foundation',
    outputItemId: 'thatch_foundation',
    outputQuantity: 1,
    xpReward: 16,
    craftTimeMs: 850,
    ingredients: [
      { itemId: 'thatch', amount: 20 },
      { itemId: 'wood', amount: 6 },
      { itemId: 'fiber', amount: 12 },
    ],
  },

  // === LV 9 ===
  {
    id: 'recipe_thatch_wall',
    engramId: 'thatch_wall',
    outputItemId: 'thatch_wall',
    outputQuantity: 1,
    xpReward: 16,
    craftTimeMs: 850,
    ingredients: [
      { itemId: 'thatch', amount: 14 },
      { itemId: 'wood', amount: 3 },
      { itemId: 'fiber', amount: 8 },
    ],
  },

  // === LV 10 ===
  {
    id: 'recipe_saddle_tier1',
    engramId: 'saddle_tier1',
    outputItemId: 'saddle_tier1',
    outputQuantity: 1,
    xpReward: 28,
    craftTimeMs: 1000,
    ingredients: [
      { itemId: 'hide', amount: 14 },
      { itemId: 'fiber', amount: 20 },
      { itemId: 'wood', amount: 8 },
    ],
  },
  {
    id: 'recipe_waterskin',
    engramId: 'waterskin',
    outputItemId: 'waterskin',
    outputQuantity: 1,
    xpReward: 18,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'hide', amount: 6 },
      { itemId: 'fiber', amount: 10 },
    ],
  },

  // === LV 11 ===
  {
    id: 'recipe_storage_box',
    engramId: 'storage_box',
    outputItemId: 'storage_box',
    outputQuantity: 1,
    xpReward: 22,
    craftTimeMs: 950,
    ingredients: [
      { itemId: 'wood', amount: 18 },
      { itemId: 'thatch', amount: 12 },
      { itemId: 'fiber', amount: 10 },
    ],
  },

  // === LV 12 ===
  {
    id: 'recipe_wood_foundation',
    engramId: 'wood_foundation',
    outputItemId: 'wood_foundation',
    outputQuantity: 1,
    xpReward: 26,
    craftTimeMs: 950,
    ingredients: [
      { itemId: 'wood', amount: 25 },
      { itemId: 'thatch', amount: 12 },
      { itemId: 'fiber', amount: 12 },
    ],
  },

  // === LV 13 ===
  {
    id: 'recipe_wood_wall',
    engramId: 'wood_wall',
    outputItemId: 'wood_wall',
    outputQuantity: 1,
    xpReward: 24,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'wood', amount: 18 },
      { itemId: 'thatch', amount: 8 },
      { itemId: 'fiber', amount: 8 },
    ],
  },

  // === LV 14 ===
  {
    id: 'recipe_wood_door',
    engramId: 'wood_door',
    outputItemId: 'wood_door',
    outputQuantity: 1,
    xpReward: 24,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'wood', amount: 14 },
      { itemId: 'thatch', amount: 8 },
      { itemId: 'fiber', amount: 8 },
    ],
  },

  // === LV 15 ===
  {
    id: 'recipe_simple_bed',
    engramId: 'simple_bed',
    outputItemId: 'simple_bed',
    outputQuantity: 1,
    xpReward: 34,
    craftTimeMs: 1000,
    ingredients: [
      { itemId: 'wood', amount: 15 },
      { itemId: 'thatch', amount: 40 },
      { itemId: 'fiber', amount: 30 },
      { itemId: 'hide', amount: 20 },
    ],
  },

  // === LV 16 ===
  {
    id: 'recipe_hide_chest',
    engramId: 'hide_chest',
    outputItemId: 'hide_chest',
    outputQuantity: 1,
    xpReward: 34,
    craftTimeMs: 1000,
    ingredients: [
      { itemId: 'hide', amount: 22 },
      { itemId: 'fiber', amount: 14 },
    ],
  },
  {
    id: 'recipe_wooden_raft',
    engramId: 'wooden_raft',
    outputItemId: 'wooden_raft',
    outputQuantity: 1,
    xpReward: 68,
    craftTimeMs: 1200,
    ingredients: [
      { itemId: 'wood', amount: 60 },
      { itemId: 'fiber', amount: 40 },
      { itemId: 'hide', amount: 30 },
    ],
  },

  // === LV 17 ===
  {
    id: 'recipe_hide_legs',
    engramId: 'hide_legs',
    outputItemId: 'hide_legs',
    outputQuantity: 1,
    xpReward: 32,
    craftTimeMs: 1000,
    ingredients: [
      { itemId: 'hide', amount: 18 },
      { itemId: 'fiber', amount: 12 },
    ],
  },

  // === LV 18 ===
  {
    id: 'recipe_mortar_pestle',
    engramId: 'mortar_pestle',
    outputItemId: 'mortar_pestle',
    outputQuantity: 1,
    xpReward: 32,
    craftTimeMs: 1000,
    ingredients: [
      { itemId: 'stone', amount: 30 },
      { itemId: 'hide', amount: 10 },
    ],
  },
  {
    id: 'recipe_poison_narcotic_x2',
    engramId: 'mortar_pestle',
    outputItemId: 'poison_narcotic',
    outputQuantity: 2,
    xpReward: 24,
    craftTimeMs: 800,
    craftedAt: 'mortar_pestle',
    ingredients: [
      { itemId: 'spoiled_meat', amount: 2 },
      { itemId: 'dino_poop', amount: 1 },
      { itemId: 'narcoberry', amount: 5 },
    ],
  },
  {
    id: 'recipe_gunpowder',
    engramId: 'mortar_pestle',
    outputItemId: 'gunpowder',
    outputQuantity: 1,
    xpReward: 10,
    craftTimeMs: 650,
    craftedAt: 'mortar_pestle',
    ingredients: [
      { itemId: 'flint', amount: 2 },
      { itemId: 'stone', amount: 1 },
    ],
  },
  {
    id: 'recipe_stimulant',
    engramId: 'mortar_pestle',
    outputItemId: 'stimulant',
    outputQuantity: 2,
    xpReward: 28,
    craftTimeMs: 800,
    craftedAt: 'mortar_pestle',
    waterCost: 2,
    ingredients: [{ itemId: 'stimberry', amount: 20 }],
  },

  // === LV 19 ===
  {
    id: 'recipe_refining_forge',
    engramId: 'refining_forge',
    outputItemId: 'refining_forge',
    outputQuantity: 1,
    xpReward: 42,
    craftTimeMs: 1050,
    ingredients: [
      { itemId: 'stone', amount: 40 },
      { itemId: 'flint', amount: 10 },
      { itemId: 'wood', amount: 15 },
      { itemId: 'hide', amount: 12 },
    ],
  },
  {
    id: 'recipe_charcoal',
    engramId: 'refining_forge',
    outputItemId: 'charcoal',
    outputQuantity: 3,
    xpReward: 12,
    craftTimeMs: 750,
    ingredients: [{ itemId: 'wood', amount: 2 }],
  },

  // === LV 20 ===
  {
    id: 'recipe_smithy',
    engramId: 'smithy',
    outputItemId: 'smithy',
    outputQuantity: 1,
    xpReward: 45,
    craftTimeMs: 1050,
    ingredients: [
      { itemId: 'metal', amount: 10 },
      { itemId: 'stone', amount: 30 },
      { itemId: 'wood', amount: 25 },
      { itemId: 'hide', amount: 15 },
    ],
  },
  {
    id: 'recipe_saddle_utility',
    engramId: 'saddle_utility',
    outputItemId: 'saddle_utility',
    outputQuantity: 1,
    xpReward: 38,
    craftTimeMs: 1000,
    ingredients: [
      { itemId: 'hide', amount: 22 },
      { itemId: 'fiber', amount: 28 },
      { itemId: 'metal', amount: 8 },
    ],
  },

  // === LV 21 ===
  {
    id: 'recipe_metal_pick',
    engramId: 'metal_pick',
    outputItemId: 'metal_pick',
    outputQuantity: 1,
    xpReward: 42,
    craftTimeMs: 1000,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'metal', amount: 6 },
      { itemId: 'wood', amount: 4 },
      { itemId: 'hide', amount: 6 },
    ],
  },

  // === LV 20 ===
  {
    id: 'recipe_metal_hatchet',
    engramId: 'metal_hatchet',
    outputItemId: 'metal_hatchet',
    outputQuantity: 1,
    xpReward: 42,
    craftTimeMs: 1000,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'metal', amount: 8 },
      { itemId: 'wood', amount: 10 },
      { itemId: 'hide', amount: 10 },
    ],
  },

  // === LV 23 ===
  {
    id: 'recipe_metal_sickle',
    engramId: 'metal_sickle',
    outputItemId: 'metal_sickle',
    outputQuantity: 1,
    xpReward: 42,
    craftTimeMs: 1000,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'metal', amount: 10 },
      { itemId: 'wood', amount: 4 },
      { itemId: 'hide', amount: 10 },
    ],
  },

  // === LV 22 ===
  {
    id: 'recipe_bear_trap',
    engramId: 'bear_trap',
    outputItemId: 'bear_trap',
    outputQuantity: 1,
    xpReward: 48,
    craftTimeMs: 700,
    ingredients: [
      { itemId: 'metal', amount: 12 },
      { itemId: 'wood', amount: 8 },
      { itemId: 'fiber', amount: 10 },
    ],
  },

  // === LV 24 ===
  {
    id: 'recipe_pike',
    engramId: 'pike',
    outputItemId: 'pike',
    outputQuantity: 1,
    xpReward: 48,
    craftTimeMs: 1000,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'metal', amount: 12 },
      { itemId: 'wood', amount: 10 },
      { itemId: 'hide', amount: 10 },
    ],
  },

  // === LV 25 ===
  {
    id: 'recipe_crossbow',
    engramId: 'crossbow',
    outputItemId: 'crossbow',
    outputQuantity: 1,
    xpReward: 55,
    craftTimeMs: 1050,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'metal', amount: 14 },
      { itemId: 'wood', amount: 12 },
      { itemId: 'fiber', amount: 35 },
    ],
  },

  // === LV 26 ===
  {
    id: 'recipe_large_bear_trap',
    engramId: 'large_bear_trap',
    outputItemId: 'large_bear_trap',
    outputQuantity: 1,
    xpReward: 34,
    craftTimeMs: 950,
    ingredients: [
      { itemId: 'metal', amount: 10 },
      { itemId: 'fiber', amount: 15 },
      { itemId: 'hide', amount: 4 },
    ],
  },

  // === LV 27 ===
  {
    id: 'recipe_stone_foundation',
    engramId: 'stone_foundation',
    outputItemId: 'stone_foundation',
    outputQuantity: 1,
    xpReward: 36,
    craftTimeMs: 950,
    ingredients: [
      { itemId: 'stone', amount: 35 },
      { itemId: 'wood', amount: 14 },
      { itemId: 'thatch', amount: 10 },
    ],
  },

  // === LV 28 ===
  {
    id: 'recipe_stone_wall',
    engramId: 'stone_wall',
    outputItemId: 'stone_wall',
    outputQuantity: 1,
    xpReward: 34,
    craftTimeMs: 950,
    ingredients: [
      { itemId: 'stone', amount: 25 },
      { itemId: 'wood', amount: 10 },
      { itemId: 'thatch', amount: 8 },
    ],
  },

  // === LV 29 ===
  {
    id: 'recipe_dino_gate',
    engramId: 'dino_gate',
    outputItemId: 'dino_gate',
    outputQuantity: 1,
    xpReward: 50,
    craftTimeMs: 1100,
    ingredients: [
      { itemId: 'stone', amount: 55 },
      { itemId: 'wood', amount: 25 },
      { itemId: 'thatch', amount: 15 },
    ],
  },

  // === LV 30 ===
  {
    id: 'recipe_fur_armor',
    engramId: 'fur_armor',
    outputItemId: 'fur_armor',
    outputQuantity: 1,
    xpReward: 58,
    craftTimeMs: 1050,
    ingredients: [
      { itemId: 'hide', amount: 35 },
      { itemId: 'fiber', amount: 30 },
      { itemId: 'metal', amount: 8 },
    ],
  },

  // === LV 31 ===
  {
    id: 'recipe_gunpowder_bulk',
    engramId: 'gunpowder',
    outputItemId: 'gunpowder',
    outputQuantity: 4,
    xpReward: 20,
    craftTimeMs: 800,
    craftedAt: 'mortar_pestle',
    ingredients: [
      { itemId: 'flint', amount: 6 },
      { itemId: 'stone', amount: 3, altItemId: 'charcoal', altAmount: 2 },
    ],
  },

  // === LV 32 ===
  {
    id: 'recipe_rifle_ammo',
    engramId: 'rifle_ammo',
    outputItemId: 'rifle_ammo',
    outputQuantity: 5,
    xpReward: 24,
    craftTimeMs: 850,
    ingredients: [
      { itemId: 'metal', amount: 4 },
      { itemId: 'gunpowder', amount: 3, altItemId: 'flint', altAmount: 6 },
    ],
  },

  // === LV 33 ===
  {
    id: 'recipe_longneck_rifle',
    engramId: 'longneck_rifle',
    outputItemId: 'longneck_rifle',
    outputQuantity: 1,
    xpReward: 68,
    craftTimeMs: 1100,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'metal', amount: 24 },
      { itemId: 'wood', amount: 15 },
      { itemId: 'hide', amount: 12 },
    ],
  },

  // === LV 34 ===
  {
    id: 'recipe_tranq_dart',
    engramId: 'tranq_dart',
    outputItemId: 'tranq_dart',
    outputQuantity: 3,
    xpReward: 36,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'rifle_ammo', amount: 3 },
      { itemId: 'poison_narcotic', amount: 2 },
    ],
  },

  // === LV 35 ===
  {
    id: 'recipe_saddle_tier2',
    engramId: 'saddle_tier2',
    outputItemId: 'saddle_tier2',
    outputQuantity: 1,
    xpReward: 64,
    craftTimeMs: 1050,
    ingredients: [
      { itemId: 'hide', amount: 32 },
      { itemId: 'fiber', amount: 40 },
      { itemId: 'metal', amount: 14 },
    ],
  },
  {
    id: 'recipe_soothing_balm_x10',
    engramId: 'soothing_balm_x10',
    outputItemId: 'soothing_balm_x10',
    outputQuantity: 1,
    xpReward: 70,
    craftTimeMs: 1100,
    ingredients: [
      { itemId: 'poison_narcotic', amount: 10 },
      { itemId: 'narcoberry', amount: 20 },
      { itemId: 'cooked_meat', amount: 10 },
      { itemId: 'berry', amount: 10 },
    ],
  },

  // === LV 36 ===
  {
    id: 'recipe_flak_chest',
    engramId: 'flak_chest',
    outputItemId: 'flak_chest',
    outputQuantity: 1,
    xpReward: 72,
    craftTimeMs: 1050,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'metal', amount: 22 },
      { itemId: 'hide', amount: 16 },
      { itemId: 'fiber', amount: 12 },
    ],
  },

  // === LV 37 ===
  {
    id: 'recipe_flak_legs',
    engramId: 'flak_legs',
    outputItemId: 'flak_legs',
    outputQuantity: 1,
    xpReward: 68,
    craftTimeMs: 1050,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'metal', amount: 18 },
      { itemId: 'hide', amount: 14 },
      { itemId: 'fiber', amount: 10 },
    ],
  },

  // === LV 38 ===
  {
    id: 'recipe_medical_brew',
    engramId: 'medical_brew',
    outputItemId: 'medical_brew',
    outputQuantity: 2,
    xpReward: 34,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'berry', amount: 16 },
      { itemId: 'poison_narcotic', amount: 1, altItemId: 'narcoberry', altAmount: 4 },
    ],
  },
  {
    id: 'recipe_rex_saddle',
    engramId: 'rex_saddle',
    outputItemId: 'rex_saddle',
    outputQuantity: 1,
    xpReward: 95,
    craftTimeMs: 1150,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'hide', amount: 60 },
      { itemId: 'fiber', amount: 40 },
      { itemId: 'metal', amount: 35 },
    ],
  },

  // === LV 39 ===
  {
    id: 'recipe_spyglass',
    engramId: 'spyglass',
    outputItemId: 'spyglass',
    outputQuantity: 1,
    xpReward: 48,
    craftTimeMs: 950,
    ingredients: [
      { itemId: 'metal', amount: 8 },
      { itemId: 'wood', amount: 8 },
      { itemId: 'hide', amount: 8 },
      { itemId: 'flint', amount: 6 },
    ],
  },

  // === LV 40 ===
  {
    id: 'recipe_shotgun',
    engramId: 'shotgun',
    outputItemId: 'shotgun',
    outputQuantity: 1,
    xpReward: 85,
    craftTimeMs: 1100,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'metal', amount: 30 },
      { itemId: 'wood', amount: 14 },
      { itemId: 'hide', amount: 12 },
    ],
  },
  {
    id: 'recipe_shotgun_ammo',
    engramId: 'shotgun_ammo',
    outputItemId: 'shotgun_ammo',
    outputQuantity: 4,
    xpReward: 32,
    craftTimeMs: 900,
    ingredients: [
      { itemId: 'metal', amount: 4 },
      { itemId: 'gunpowder', amount: 4, altItemId: 'flint', altAmount: 8 },
    ],
  },
  {
    id: 'recipe_spino_saddle',
    engramId: 'spino_saddle',
    outputItemId: 'spino_saddle',
    outputQuantity: 1,
    xpReward: 105,
    craftTimeMs: 1150,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'hide', amount: 70 },
      { itemId: 'fiber', amount: 45 },
      { itemId: 'metal', amount: 40 },
    ],
  },

  // === LV 41 ===
  {
    id: 'recipe_fabricator',
    engramId: 'fabricator',
    outputItemId: 'fabricator',
    outputQuantity: 1,
    xpReward: 95,
    craftTimeMs: 1200,
    ingredients: [
      { itemId: 'metal', amount: 38 },
      { itemId: 'stone', amount: 30 },
      { itemId: 'flint', amount: 20 },
      { itemId: 'hide', amount: 16 },
    ],
  },

  // === LV 42 ===
  {
    id: 'recipe_canteen',
    engramId: 'canteen',
    outputItemId: 'canteen',
    outputQuantity: 1,
    xpReward: 56,
    craftTimeMs: 950,
    ingredients: [
      { itemId: 'metal', amount: 12 },
      { itemId: 'hide', amount: 8 },
    ],
  },

  // === LV 43 ===
  {
    id: 'recipe_metal_foundation',
    engramId: 'metal_foundation',
    outputItemId: 'metal_foundation',
    outputQuantity: 1,
    xpReward: 64,
    craftTimeMs: 1000,
    ingredients: [
      { itemId: 'metal', amount: 22 },
      { itemId: 'stone', amount: 15 },
    ],
  },

  // === LV 44 ===
  {
    id: 'recipe_metal_wall',
    engramId: 'metal_wall',
    outputItemId: 'metal_wall',
    outputQuantity: 1,
    xpReward: 60,
    craftTimeMs: 1000,
    ingredients: [
      { itemId: 'metal', amount: 18 },
      { itemId: 'stone', amount: 10 },
    ],
  },

  // === LV 45 ===
  {
    id: 'recipe_saddle_apex',
    engramId: 'saddle_apex',
    outputItemId: 'saddle_apex',
    outputQuantity: 1,
    xpReward: 90,
    craftTimeMs: 1100,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'hide', amount: 42 },
      { itemId: 'fiber', amount: 50 },
      { itemId: 'metal', amount: 26 },
    ],
  },
  {
    id: 'recipe_motorboat',
    engramId: 'motorboat',
    outputItemId: 'motorboat',
    outputQuantity: 1,
    xpReward: 165,
    craftTimeMs: 1350,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'metal', amount: 80 },
      { itemId: 'wood', amount: 50 },
      { itemId: 'hide', amount: 40 },
      { itemId: 'fiber', amount: 20 },
    ],
  },

  // === LV 46 ===
  {
    id: 'recipe_shocking_tranq_dart',
    engramId: 'shocking_tranq_dart',
    outputItemId: 'shocking_tranq_dart',
    outputQuantity: 3,
    xpReward: 72,
    craftTimeMs: 950,
    ingredients: [
      { itemId: 'tranq_dart', amount: 3 },
      { itemId: 'metal', amount: 6 },
      { itemId: 'poison_narcotic', amount: 2 },
    ],
  },

  // === LV 47 ===
  {
    id: 'recipe_assault_rifle',
    engramId: 'assault_rifle',
    outputItemId: 'assault_rifle',
    outputQuantity: 1,
    xpReward: 110,
    craftTimeMs: 1150,
    ingredients: [
      { itemId: 'metal', amount: 42 },
      { itemId: 'gunpowder', amount: 10, altItemId: 'flint', altAmount: 20 },
      { itemId: 'hide', amount: 14 },
    ],
  },

  // === LV 48 ===
  {
    id: 'recipe_tek_armor',
    engramId: 'tek_armor',
    outputItemId: 'tek_armor',
    outputQuantity: 1,
    xpReward: 150,
    craftTimeMs: 1200,
    ingredients: [
      { itemId: 'metal', amount: 50 },
      { itemId: 'flint', amount: 30 },
      { itemId: 'hide', amount: 25 },
    ],
  },
  {
    id: 'recipe_giga_saddle',
    engramId: 'giga_saddle',
    outputItemId: 'giga_saddle',
    outputQuantity: 1,
    xpReward: 155,
    craftTimeMs: 1250,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'hide', amount: 120 },
      { itemId: 'fiber', amount: 80 },
      { itemId: 'metal', amount: 90 },
    ],
  },

  // === LV 49 ===
  {
    id: 'recipe_saddle_dragon',
    engramId: 'saddle_dragon',
    outputItemId: 'saddle_dragon',
    outputQuantity: 1,
    xpReward: 140,
    craftTimeMs: 1150,
    ingredients: [
      { itemId: 'hide', amount: 45 },
      { itemId: 'fiber', amount: 55 },
      { itemId: 'metal', amount: 32 },
      { itemId: 'alpha_trophy', amount: 1, altItemId: 'flint', altAmount: 25 },
    ],
  },

  // === LV 50 ===
  {
    id: 'recipe_tek_rifle',
    engramId: 'tek_rifle',
    outputItemId: 'tek_rifle',
    outputQuantity: 1,
    xpReward: 200,
    craftTimeMs: 1250,
    ingredients: [
      { itemId: 'metal', amount: 55 },
      { itemId: 'gunpowder', amount: 20, altItemId: 'flint', altAmount: 35 },
      { itemId: 'alpha_trophy', amount: 1 },
    ],
  },
  {
    id: 'recipe_cryopod',
    engramId: 'cryopod',
    outputItemId: 'cryopod',
    outputQuantity: 1,
    xpReward: 130,
    craftTimeMs: 1000,
    ingredients: [
      { itemId: 'metal', amount: 16 },
      { itemId: 'fiber', amount: 15 },
      { itemId: 'hide', amount: 10 },
      { itemId: 'flint', amount: 10 },
    ],
  },
  {
    id: 'recipe_titanosaur_saddle',
    engramId: 'titanosaur_saddle',
    outputItemId: 'titanosaur_saddle',
    outputQuantity: 1,
    xpReward: 210,
    craftTimeMs: 1400,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'wood', amount: 150 },
      { itemId: 'metal', amount: 120 },
      { itemId: 'hide', amount: 100 },
      { itemId: 'fiber', amount: 80 },
    ],
  },

  // === LV 55 ===
  {
    id: 'recipe_wyvern_saddle',
    engramId: 'wyvern_saddle',
    outputItemId: 'wyvern_saddle',
    outputQuantity: 1,
    xpReward: 185,
    craftTimeMs: 1200,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'hide', amount: 45 },
      { itemId: 'metal', amount: 30 },
      { itemId: 'fiber', amount: 25 },
    ],
  },

  // === LV 65 ===
  {
    id: 'recipe_evolution_giga_saddle',
    engramId: 'evolution_giga_saddle',
    outputItemId: 'evolution_giga_saddle',
    outputQuantity: 1,
    xpReward: 320,
    craftTimeMs: 1500,
    craftedAt: 'smithy',
    ingredients: [
      { itemId: 'hide', amount: 60 },
      { itemId: 'metal', amount: 45 },
      { itemId: 'fiber', amount: 35 },
    ],
  },

  // === LV 60 ===
  {
    id: 'recipe_soothing_balm_x10_bulk',
    engramId: 'soothing_balm_x10_bulk',
    outputItemId: 'soothing_balm_x10',
    outputQuantity: 3,
    xpReward: 260,
    craftTimeMs: 1200,
    craftedAt: 'mortar_pestle',
    ingredients: [
      { itemId: 'tropical_fruit', amount: 24, altItemId: 'berry', altAmount: 45 },
      { itemId: 'poison_narcotic', amount: 12 },
      { itemId: 'alpha_trophy', amount: 1 },
    ],
  },
  {
    id: 'recipe_shocking_tranq_dart_bulk',
    engramId: 'shocking_tranq_dart_bulk',
    outputItemId: 'shocking_tranq_dart',
    outputQuantity: 10,
    xpReward: 280,
    craftTimeMs: 1200,
    craftedAt: 'fabricator',
    ingredients: [
      { itemId: 'tranq_dart', amount: 8 },
      { itemId: 'poison_narcotic', amount: 16 },
      { itemId: 'metal', amount: 15 },
    ],
  },

  // === LV 75 ===
  {
    id: 'recipe_mythic_apex_saddle',
    engramId: 'mythic_apex_saddle',
    outputItemId: 'mythic_apex_saddle',
    outputQuantity: 1,
    xpReward: 420,
    craftTimeMs: 1500,
    craftedAt: 'fabricator',
    ingredients: [
      { itemId: 'metal', amount: 140 },
      { itemId: 'hide', amount: 120 },
      { itemId: 'fiber', amount: 90 },
      { itemId: 'alpha_trophy', amount: 3 },
    ],
  },

  // === LV 90 ===
  {
    id: 'recipe_sovereign_tek_armor',
    engramId: 'sovereign_tek_armor',
    outputItemId: 'sovereign_tek_armor',
    outputQuantity: 1,
    xpReward: 650,
    craftTimeMs: 1600,
    craftedAt: 'fabricator',
    ingredients: [
      { itemId: 'metal', amount: 180 },
      { itemId: 'hide', amount: 100 },
      { itemId: 'gunpowder', amount: 40 },
      { itemId: 'alpha_trophy', amount: 5 },
    ],
  },
  {
    id: 'recipe_sovereign_tek_blade',
    engramId: 'sovereign_tek_blade',
    outputItemId: 'sovereign_tek_blade',
    outputQuantity: 1,
    xpReward: 650,
    craftTimeMs: 1500,
    craftedAt: 'fabricator',
    ingredients: [
      { itemId: 'metal', amount: 160 },
      { itemId: 'flint', amount: 80 },
      { itemId: 'gunpowder', amount: 35 },
      { itemId: 'alpha_trophy', amount: 5 },
    ],
  },

  // === LV 100 ===
  {
    id: 'recipe_sovereign_tek_rifle',
    engramId: 'sovereign_tek_rifle',
    outputItemId: 'sovereign_tek_rifle',
    outputQuantity: 1,
    xpReward: 950,
    craftTimeMs: 1800,
    craftedAt: 'fabricator',
    ingredients: [
      { itemId: 'metal', amount: 220 },
      { itemId: 'gunpowder', amount: 60 },
      { itemId: 'flint', amount: 90 },
      { itemId: 'alpha_trophy', amount: 8 },
    ],
  },
];

export const DEFAULT_UNLOCKED_ENGRAMS = ENGRAMS.filter((e) => e.unlockedByDefault).map(
  (e) => e.id
);

export function getRecipeById(recipeId: string): RecipeDefinition | undefined {
  return RECIPES.find((r) => r.id === recipeId);
}

export function getEngramById(engramId: string): EngramDefinition | undefined {
  return ENGRAMS.find((e) => e.id === engramId);
}

export function getEngramForItem(itemId: ItemId): EngramDefinition | undefined {
  return ENGRAMS.find((e) => e.iconItemId === itemId);
}

export function getEngramNamesAtLevel(level: number): string[] {
  return ENGRAMS.filter((e) => e.requiredLevel === level).map((e) => e.name);
}

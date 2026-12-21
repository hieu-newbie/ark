================================================================================
  ARK POCKET 3D — HƯỚNG DẪN THÊM MODEL 3D CHÂN THẬT (.GLB) CHO SINH VẬT
================================================================================

1. CÁCH SỬ DỤNG
--------------------------------------------------------------------------------
- Thả trực tiếp file model 3D định dạng `.glb` vào thư mục này (`public/models/`).
- Tải lại trang game (F5). Game tự động phát hiện file `.glb`, thay thế model
  Low-Poly mặc định, tự căn tỉ lệ chiều cao, đặt bàn chân chạm đất (y = 0),
  bật đổ bóng (castShadow & receiveShadow) và tự kích hoạt hoạt ảnh xương!
- Có con nào thả con đó — những loài chưa có file `.glb` vẫn tự động hiển thị
  model Low-Poly mặc định mà không gây lỗi console hay đứng game.

2. DANH SÁCH TÊN FILE .GLB CHO CÁC LOÀI CHỦ LỰC
--------------------------------------------------------------------------------
Game hỗ trợ cả ID đầy đủ trong dữ liệu lẫn tên viết tắt phổ biến:

  [Chiến đấu Cạn & Đỉnh cao]
  - rex.glb                       -> Tyrannosaurus Rex
  - spino.glb / spinosaurus.glb   -> Spinosaurus
  - raptor.glb                    -> Raptor
  - trike.glb / triceratops.glb   -> Triceratops (Trike)
  - giga.glb / giganotosaurus.glb -> Giganotosaurus
  - carcha.glb / carcharodontosaurus.glb -> Carcharodontosaurus
  - theri.glb / therizinosaurus.glb      -> Therizinosaurus
  - allo.glb / allosaurus.glb     -> Allosaurus
  - carno.glb / carnotaurus.glb   -> Carnotaurus
  - dilo.glb / dilophosaur.glb    -> Dilophosaur
  - direwolf.glb                  -> Direwolf
  - dire_bear.glb                 -> Dire Bear
  - thylacoleo.glb                -> Thylacoleo
  - shadowmane.glb                -> Shadowmane
  - pyromane.glb                  -> Pyromane
  - cerberax.glb                  -> Cerberax
  - dreadnoughtus.glb             -> Dreadnoughtus

  [Khai thác, Hỗ trợ & Thú vai]
  - parasaur.glb                  -> Parasaur
  - dodo.glb                      -> Dodo
  - cat.glb                       -> Cat (Mèo thú vai)
  - ankylo.glb / ankylosaurus.glb -> Ankylosaurus
  - doed.glb / doedicurus.glb     -> Doedicurus
  - castoroides.glb               -> Castoroides (Hải ly)
  - bronto.glb / brontosaurus.glb -> Brontosaurus
  - stego.glb / stegosaurus.glb   -> Stegosaurus
  - mammoth.glb                   -> Mammoth
  - yutyrannus.glb                -> Yutyrannus
  - otter.glb / parrot.glb / bulbdog.glb / sinomacrops.glb

  [Thú bay & Rồng Dragontopia]
  - argentavis.glb / argy.glb     -> Argentavis
  - pteranodon.glb / ptera.glb    -> Pteranodon
  - quetzal.glb                   -> Quetzal
  - griffin.glb                   -> Griffin
  - snow_owl.glb                  -> Snow Owl
  - fire_wyvern.glb / lightning_wyvern.glb / ice_wyvern.glb
  - qilin.glb / silvanor.glb / pyraxus.glb / umbra.glb / lumina.glb / drathorak.glb

  [Đại dương & Lưỡng cư]
  - megalodon.glb / mega.glb      -> Megalodon
  - mosasaurus.glb / mosa.glb     -> Mosasaurus
  - tusoteuthis.glb / tuso.glb    -> Tusoteuthis
  - basilosaurus.glb              -> Basilosaurus
  - deinosuchus.glb / sarco.glb / baryonyx.glb / carbonemys.glb

  (*) Ngoài danh sách trên, toàn bộ 89 loài trong `src/data/creatures/` đều được
      hỗ trợ bằng đúng định dạng `<id>.glb` (ví dụ: `magmasaur.glb`, `khoron.glb`).

3. QUY ƯỚC TÊN HOẠT ẢNH (ANIMATION CLIPS TRONG FILE .GLB)
--------------------------------------------------------------------------------
Game tự nhận diện clip theo từ khóa (không phân biệt chữ hoa/thường):
  - Đứng yên:   idle, stand, breath
  - Di chuyển:  walk, run, move, swim, fly, glide
  - Tấn công:   attack, bite, roar, claw
  - Chết/Ngất:  die, death, sleep, knockout (nếu không có, game tự xoay nghiêng model)

4. CĂN CHỈNH HƯỚNG MẶT & CHIỀU CAO (NẾU MODEL BỊ NGƯỢC ĐẦU)
--------------------------------------------------------------------------------
Nếu model tải về từ Sketchfab/Blender bị quay ngược hướng hoặc quá to/nhỏ,
hãy chỉnh nhanh trong bảng `GLB_OVERRIDES` tại file `src/game/ModelBuilder.ts`:
  Ví dụ:
    spinosaurus: { targetHeight: 5.0, rotationY: Math.PI },
    rex:         { targetHeight: 4.5, rotationY: 0 },

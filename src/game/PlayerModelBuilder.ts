import * as THREE from 'three';
import { ArmorItemKey, EquippedArmorState } from '../types/game';
import { getSharedContactShadowGeometry } from './MaterialCache';
import { getProceduralTextures } from './TextureGenerator';

export const PLAYER_HEIGHT = 1.8;

export interface PlayerAvatarRig {
  avatar: THREE.Group;
  upperBodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  rightKneePivot: THREE.Group;
  leftArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  headbandTailL: THREE.Group;
  headbandTailR: THREE.Group;
  tpsToolMount: THREE.Group;
  shoulderPetMount: THREE.Group;
  blobShadow: THREE.Mesh;
  updateArmorVisuals: (armor: EquippedArmorState) => void;
}

export interface FirstPersonArmsRig {
  root: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  fpsToolMount: THREE.Group;
  updateArmorVisuals: (armor: EquippedArmorState) => void;
}

/** Bóng tiếp xúc mềm (Contact Shadow) dùng chung PlaneGeometry bám sát mặt đất ngay dưới chân nhân vật & sinh vật */
export function createBlobShadow(radiusX: number, radiusZ: number): THREE.Mesh {
  const tex = getProceduralTextures();
  const geom = getSharedContactShadowGeometry();
  const mat = new THREE.MeshBasicMaterial({
    map: tex.blobShadow,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.scale.set(radiusX, 1, radiusZ);
  mesh.userData = {
    isSharedGeom: true,
    noCastShadow: true,
    baseRadiusX: radiusX,
    baseRadiusZ: radiusZ,
  };
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.position.y = 0.06;
  mesh.renderOrder = 2;
  return mesh;
}

/** Tạo hình khối tròn xoay giải phẫu mượt mà bằng LatheGeometry (bật smooth normals) */
function createLatheGeometry(
  profile: Array<[number, number]>,
  segments = 16,
  scaleX = 1,
  scaleZ = 1
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const geom = new THREE.LatheGeometry(pts, segments);
  if (scaleX !== 1 || scaleZ !== 1) {
    geom.scale(scaleX, 1, scaleZ);
  }
  geom.computeVertexNormals();
  return geom;
}

/** Tạo ống cong biến thiên bán kính mượt dọc theo CatmullRomCurve3 (tóc, dây băng đô, quai balo) */
function createTaperedStrandGeometry(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegs = 12,
  radialSegs = 8,
  flattenZ = 1.0
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const p = curve.getPointAt(t);
    const r = THREE.MathUtils.lerp(rStart, rEnd, t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a) * flattenZ;
      const vx = p.x + r * (ca * N.x + sa * B.x);
      const vy = p.y + r * (ca * N.y + sa * B.y);
      const vz = p.z + r * (ca * N.z + sa * B.z);
      positions.push(vx, vy, vz);
      uvs.push(j / radialSegs, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/** Tạo bàn tay có lòng bàn tay, ngón cái và 4 ngón tay uốn cong để cầm nắm công cụ tự nhiên */
function createSculptedHand(
  side: 1 | -1,
  skinMat: THREE.Material,
  gloveOverlayMat?: THREE.Material,
  clenched = false
): { handGroup: THREE.Group; gloveOverlays: THREE.Mesh[] } {
  const handGroup = new THREE.Group();
  const gloveOverlays: THREE.Mesh[] = [];

  const palmGeom = new THREE.SphereGeometry(0.052, 12, 10);
  palmGeom.scale(clenched ? 0.92 : 0.84, clenched ? 1.02 : 1.12, clenched ? 0.68 : 0.56);
  palmGeom.computeVertexNormals();
  const palm = new THREE.Mesh(palmGeom, skinMat);
  palm.position.set(0, -0.042, 0.008);
  handGroup.add(palm);

  if (gloveOverlayMat) {
    const gloveGeom = new THREE.SphereGeometry(0.056, 12, 10);
    gloveGeom.scale(clenched ? 0.96 : 0.88, clenched ? 1.05 : 1.1, clenched ? 0.74 : 0.62);
    gloveGeom.computeVertexNormals();
    const glove = new THREE.Mesh(gloveGeom, gloveOverlayMat);
    glove.position.copy(palm.position);
    glove.visible = false;
    handGroup.add(glove);
    gloveOverlays.push(glove);
  }

  // 4 ngón tay khum nắm tự nhiên (khum sâu thành nắm đấm ở góc nhìn thứ nhất 1P)
  const fingerSpecs: Array<[number, number, number]> = [
    [-0.028, 0.054, 0.0135],
    [-0.01, 0.06, 0.014],
    [0.009, 0.056, 0.0135],
    [0.026, 0.046, 0.012],
  ];
  for (const [fx, len, rad] of fingerSpecs) {
    const fGeom = new THREE.CapsuleGeometry(rad, len * (clenched ? 0.5 : 0.62), 6, 8);
    fGeom.computeVertexNormals();
    const finger = new THREE.Mesh(fGeom, skinMat);
    finger.position.set(
      fx * side,
      clenched ? -0.088 : -0.102,
      clenched ? 0.032 : 0.022
    );
    finger.rotation.x = clenched ? 0.92 : 0.42;
    handGroup.add(finger);

    if (clenched) {
      const tipGeom = new THREE.CapsuleGeometry(rad * 0.9, len * 0.38, 5, 7);
      tipGeom.computeVertexNormals();
      const tip = new THREE.Mesh(tipGeom, skinMat);
      tip.position.set(fx * side, -0.078, 0.054);
      tip.rotation.x = 1.92;
      handGroup.add(tip);
    }
  }

  // Ngón cái áp ngang nắm tay (tư thế nắm công cụ / nắm đấm ARK)
  const thumbGeom = new THREE.CapsuleGeometry(0.015, 0.038, 6, 8);
  thumbGeom.computeVertexNormals();
  const thumb = new THREE.Mesh(thumbGeom, skinMat);
  thumb.position.set(-0.042 * side, clenched ? -0.052 : -0.056, clenched ? 0.046 : 0.034);
  thumb.rotation.set(clenched ? 0.82 : 0.35, 0, side * (clenched ? -0.82 : -0.58));
  handGroup.add(thumb);

  return { handGroup, gloveOverlays };
}

/** Tạo đôi mắt người có nhãn cầu bóng, mống mắt xanh lục/nâu ấm, con ngươi và mí mắt */
function createHumanEye(skinMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();

  const scleraGeom = new THREE.SphereGeometry(0.026, 12, 10);
  scleraGeom.computeVertexNormals();
  const sclera = new THREE.Mesh(
    scleraGeom,
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.14,
      metalness: 0.04,
      flatShading: false,
    })
  );

  const irisGeom = new THREE.SphereGeometry(0.0155, 10, 8);
  irisGeom.computeVertexNormals();
  const iris = new THREE.Mesh(
    irisGeom,
    new THREE.MeshStandardMaterial({
      color: 0x3b6e5c,
      roughness: 0.12,
      metalness: 0.08,
      flatShading: false,
    })
  );
  iris.position.z = 0.014;

  const pupilGeom = new THREE.SphereGeometry(0.0085, 8, 6);
  pupilGeom.computeVertexNormals();
  const pupil = new THREE.Mesh(
    pupilGeom,
    new THREE.MeshStandardMaterial({
      color: 0x090d14,
      roughness: 0.1,
      flatShading: false,
    })
  );
  pupil.position.z = 0.021;

  // Mí mắt trên tạo ánh nhìn có hồn
  const lidGeom = new THREE.SphereGeometry(0.029, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.45);
  lidGeom.computeVertexNormals();
  const lid = new THREE.Mesh(lidGeom, skinMat);
  lid.rotation.x = -0.22;

  g.add(sclera, iris, pupil, lid);
  return g;
}

interface ArmorPaletteMaterials {
  clothMat: THREE.MeshStandardMaterial;
  hideMat: THREE.MeshStandardMaterial;
  hideTrimMat: THREE.MeshStandardMaterial;
  furCoatMat: THREE.MeshStandardMaterial;
  furFluffMat: THREE.MeshStandardMaterial;
  flakSteelMat: THREE.MeshStandardMaterial;
  flakDarkMat: THREE.MeshStandardMaterial;
  tekBodyMat: THREE.MeshStandardMaterial;
  tekGlowMat: THREE.MeshStandardMaterial;
}

function createArmorMaterials(): ArmorPaletteMaterials {
  const tex = getProceduralTextures();
  return {
    clothMat: new THREE.MeshStandardMaterial({
      color: 0xd6bfa0,
      map: tex.leatherDiffuse,
      bumpMap: tex.leatherBump,
      bumpScale: 0.08,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: false,
    }),
    hideMat: new THREE.MeshStandardMaterial({
      color: 0x7c4d2b,
      map: tex.leatherDiffuse,
      bumpMap: tex.leatherBump,
      bumpScale: 0.15,
      roughness: 0.88,
      metalness: 0.0,
      flatShading: false,
    }),
    hideTrimMat: new THREE.MeshStandardMaterial({
      color: 0xb79066,
      map: tex.furDiffuse,
      bumpMap: tex.furBump,
      bumpScale: 0.12,
      roughness: 0.93,
      metalness: 0.0,
      flatShading: false,
    }),
    furCoatMat: new THREE.MeshStandardMaterial({
      color: 0x6b5340,
      map: tex.furDiffuse,
      bumpMap: tex.furBump,
      bumpScale: 0.22,
      roughness: 0.95,
      metalness: 0.0,
      flatShading: false,
    }),
    furFluffMat: new THREE.MeshStandardMaterial({
      color: 0xd6cbbd,
      map: tex.furDiffuse,
      bumpMap: tex.furBump,
      bumpScale: 0.26,
      roughness: 0.96,
      metalness: 0.0,
      flatShading: false,
    }),
    flakSteelMat: new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: tex.metalBrushedDiffuse,
      bumpMap: tex.metalBrushedBump,
      bumpScale: 0.12,
      roughness: 0.32,
      metalness: 0.78,
      flatShading: false,
    }),
    flakDarkMat: new THREE.MeshStandardMaterial({
      color: 0x475569,
      map: tex.metalBrushedDiffuse,
      bumpMap: tex.metalBrushedBump,
      bumpScale: 0.1,
      roughness: 0.42,
      metalness: 0.68,
      flatShading: false,
    }),
    tekBodyMat: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      map: tex.metalBrushedDiffuse,
      roughness: 0.28,
      metalness: 0.82,
      flatShading: false,
    }),
    tekGlowMat: new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.45,
      roughness: 0.18,
      metalness: 0.2,
      flatShading: false,
    }),
  };
}

/**
 * Dựng mô hình Nhân vật Sinh tồn chuẩn giải phẫu (cao 1.8 đơn vị):
 * - Bề mặt bo tròn mượt mà (`flatShading: false` + `computeVertexNormals()`).
 * - Đầu bầu dục có cằm, cổ rõ ràng, mắt có tròng, lông mày, tóc nhiều lọn, băng đô 2 dải bay.
 * - Thân hình chữ V, tay chân 2 đốt có khớp vai/khuỷu/hông/gối, bàn tay nắm công cụ, ủng da.
 * - Hiển thị Giáp trực tiếp trên người (`updateArmorVisuals`).
 */
export function buildPlayerAvatar(): PlayerAvatarRig {
  const avatar = new THREE.Group();
  const tex = getProceduralTextures();
  const armorMats = createArmorMaterials();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xeeb890,
    map: tex.skinDiffuse,
    bumpMap: tex.skinBump,
    bumpScale: 0.04,
    roughness: 0.78,
    metalness: 0.0,
    flatShading: false,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x3b2416,
    map: tex.furDiffuse,
    bumpMap: tex.furBump,
    bumpScale: 0.1,
    roughness: 0.86,
    metalness: 0.0,
    flatShading: false,
  });
  const headbandMat = new THREE.MeshStandardMaterial({
    color: 0xd94816,
    map: tex.leatherDiffuse,
    roughness: 0.85,
    metalness: 0.0,
    flatShading: false,
  });
  const tunicMat = new THREE.MeshStandardMaterial({
    color: 0x2f6f5b,
    map: tex.leatherDiffuse,
    bumpMap: tex.leatherBump,
    bumpScale: 0.08,
    roughness: 0.88,
    metalness: 0.0,
    flatShading: false,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x4b3f35,
    map: tex.leatherDiffuse,
    bumpMap: tex.leatherBump,
    bumpScale: 0.09,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: false,
  });
  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a21,
    map: tex.leatherDiffuse,
    bumpMap: tex.leatherBump,
    bumpScale: 0.11,
    roughness: 0.87,
    metalness: 0.0,
    flatShading: false,
  });
  const packMat = new THREE.MeshStandardMaterial({
    color: 0x855a36,
    map: tex.leatherDiffuse,
    bumpMap: tex.leatherBump,
    bumpScale: 0.12,
    roughness: 0.89,
    metalness: 0.0,
    flatShading: false,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x2a211b,
    map: tex.leatherDiffuse,
    bumpMap: tex.leatherBump,
    bumpScale: 0.12,
    roughness: 0.86,
    metalness: 0.0,
    flatShading: false,
  });
  const buckleMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    roughness: 0.36,
    metalness: 0.65,
    flatShading: false,
  });
  const rollMat = new THREE.MeshStandardMaterial({
    color: 0x889e64,
    map: tex.leatherDiffuse,
    roughness: 0.91,
    metalness: 0.0,
    flatShading: false,
  });

  const blobShadow = createBlobShadow(0.76, 0.76);
  avatar.add(blobShadow);

  // Các nhóm giáp theo tầng (bật/tắt mượt trong updateArmorVisuals)
  const chestGroups: Record<'cloth' | 'hide' | 'fur' | 'flak' | 'tek', THREE.Object3D[]> = {
    cloth: [],
    hide: [],
    fur: [],
    flak: [],
    tek: [],
  };
  const legGroups: Record<'cloth' | 'hide' | 'fur' | 'flak' | 'tek', THREE.Object3D[]> = {
    cloth: [],
    hide: [],
    fur: [],
    flak: [],
    tek: [],
  };

  // 1. HÔNG & CHẬU MƯỢT MÀ
  const pelvisGeom = createLatheGeometry(
    [
      [0.145, 0.0],
      [0.185, 0.07],
      [0.19, 0.14],
      [0.165, 0.21],
    ],
    18,
    1.18,
    0.78
  );
  const pelvis = new THREE.Mesh(pelvisGeom, pantsMat);
  pelvis.position.y = 0.78;
  avatar.add(pelvis);

  // 2. HAI CHÂN 2 ĐỐT CÓ KHỚP HÔNG + ĐÙI + ĐẦU GỐI + CẲNG CHÂN + ỦNG DA (chạm đúng y = 0)
  const buildLeg = (side: 1 | -1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.125, 0.86, 0);

    const hipCapGeom = new THREE.SphereGeometry(0.102, 14, 12);
    hipCapGeom.computeVertexNormals();
    const hipCap = new THREE.Mesh(hipCapGeom, pantsMat);

    // Đùi cơ bắp thuôn mượt từ hông xuống đầu gối (dài 0.42)
    const thighGeom = createLatheGeometry(
      [
        [0.074, -0.42],
        [0.088, -0.28],
        [0.104, -0.11],
        [0.102, 0.0],
      ],
      16,
      0.98,
      1.04
    );
    const thigh = new THREE.Mesh(thighGeom, pantsMat);

    // Giáp đùi theo từng bộ (Hide / Fur / Flak / Tek)
    const hideThigh = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.084, -0.36],
          [0.106, -0.18],
          [0.11, -0.04],
        ],
        14,
        1.0,
        1.06
      ),
      armorMats.hideMat
    );
    const furThigh = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.094, -0.38],
          [0.116, -0.18],
          [0.118, -0.02],
        ],
        14,
        1.02,
        1.08
      ),
      armorMats.furCoatMat
    );
    const flakThigh = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.086, -0.36],
          [0.11, -0.16],
          [0.112, -0.05],
        ],
        16,
        1.02,
        1.08
      ),
      armorMats.flakSteelMat
    );
    const tekThighGroup = new THREE.Group();
    const tekThighPlate = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.084, -0.37],
          [0.108, -0.17],
          [0.112, -0.04],
        ],
        16,
        1.02,
        1.07
      ),
      armorMats.tekBodyMat
    );
    const tekThighStrip = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.012, 0.24, 6, 8),
      armorMats.tekGlowMat
    );
    tekThighStrip.position.set(side * 0.1, -0.21, 0.03);
    tekThighGroup.add(tekThighPlate, tekThighStrip);

    legGroups.hide.push(hideThigh);
    legGroups.fur.push(furThigh);
    legGroups.flak.push(flakThigh);
    legGroups.tek.push(tekThighGroup);

    // Khớp gối (y = -0.42 -> mặt đất cách thêm 0.44)
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.42, 0);

    const kneeBallGeom = new THREE.SphereGeometry(0.076, 12, 10);
    kneeBallGeom.computeVertexNormals();
    const kneeBall = new THREE.Mesh(kneeBallGeom, pantsMat);

    // Ốp đầu gối giáp
    const hideKnee = new THREE.Mesh(
      new THREE.SphereGeometry(0.084, 12, 10),
      armorMats.hideTrimMat
    );
    hideKnee.scale.set(0.95, 1.0, 0.82);
    hideKnee.position.z = 0.024;

    const flakKnee = new THREE.Mesh(
      new THREE.SphereGeometry(0.086, 12, 10),
      armorMats.flakSteelMat
    );
    flakKnee.scale.set(0.95, 1.05, 0.85);
    flakKnee.position.z = 0.028;

    const tekKnee = new THREE.Mesh(
      new THREE.SphereGeometry(0.084, 12, 10),
      armorMats.tekGlowMat
    );
    tekKnee.scale.set(0.7, 0.72, 0.55);
    tekKnee.position.z = 0.056;

    legGroups.hide.push(hideKnee);
    legGroups.flak.push(flakKnee);
    legGroups.tek.push(tekKnee);

    // Cẳng chân & bắp chân thon gọn
    const calfGeom = createLatheGeometry(
      [
        [0.056, -0.35],
        [0.074, -0.17],
        [0.078, -0.06],
        [0.072, 0.0],
      ],
      16,
      0.95,
      1.04
    );
    const calf = new THREE.Mesh(calfGeom, pantsMat);

    // Ủng da cổ cao (y = -0.18 .. -0.44 chạm đất)
    const bootShaftGeom = createLatheGeometry(
      [
        [0.064, -0.38],
        [0.068, -0.26],
        [0.082, -0.18],
        [0.086, -0.15],
      ],
      16,
      1.0,
      1.06
    );
    const bootShaft = new THREE.Mesh(bootShaftGeom, bootMat);

    const bootCuffGeom = new THREE.TorusGeometry(0.078, 0.016, 8, 16);
    bootCuffGeom.rotateX(Math.PI / 2);
    bootCuffGeom.computeVertexNormals();
    const bootCuff = new THREE.Mesh(bootCuffGeom, strapMat);
    bootCuff.position.y = -0.155;

    const bootFootGeom = new THREE.SphereGeometry(0.084, 14, 10);
    bootFootGeom.scale(0.84, 0.58, 1.62);
    bootFootGeom.computeVertexNormals();
    const bootFoot = new THREE.Mesh(bootFootGeom, bootMat);
    bootFoot.position.set(0, -0.392, 0.056);

    const bootSoleGeom = new THREE.CylinderGeometry(0.068, 0.072, 0.028, 14);
    bootSoleGeom.scale(0.95, 1, 1.82);
    bootSoleGeom.computeVertexNormals();
    const bootSole = new THREE.Mesh(bootSoleGeom, armorMats.flakDarkMat);
    bootSole.position.set(0, -0.426, 0.056);

    // Giáp ống quyển Flak / Tek / Fur
    const flakGreave = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.072, -0.34],
          [0.088, -0.16],
          [0.084, -0.04],
        ],
        16,
        1.0,
        1.08
      ),
      armorMats.flakSteelMat
    );
    const furBootTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.088, 0.028, 10, 16),
      armorMats.furFluffMat
    );
    furBootTrim.rotation.x = Math.PI / 2;
    furBootTrim.position.y = -0.15;

    const tekGreave = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.072, -0.35],
          [0.086, -0.15],
          [0.084, -0.04],
        ],
        16,
        1.0,
        1.08
      ),
      armorMats.tekBodyMat
    );

    legGroups.flak.push(flakGreave);
    legGroups.fur.push(furBootTrim);
    legGroups.tek.push(tekGreave);

    kneePivot.add(
      kneeBall,
      hideKnee,
      flakKnee,
      tekKnee,
      calf,
      bootShaft,
      bootCuff,
      bootFoot,
      bootSole,
      flakGreave,
      furBootTrim,
      tekGreave
    );
    legPivot.add(hipCap, thigh, hideThigh, furThigh, flakThigh, tekThighGroup, kneePivot);
    return { legPivot, kneePivot };
  };

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);
  avatar.add(leftLeg.legPivot, rightLeg.legPivot);

  // 3. THÂN TRÊN HÌNH CHỮ V (VAI RỘNG, EO THON, NGỰC NỞ)
  const upperBodyPivot = new THREE.Group();
  upperBodyPivot.position.y = 0.9;

  const torsoGeom = createLatheGeometry(
    [
      [0.158, 0.0],
      [0.152, 0.11],
      [0.184, 0.25],
      [0.228, 0.4],
      [0.236, 0.49],
      [0.155, 0.56],
      [0.082, 0.585],
    ],
    20,
    1.18,
    0.72
  );
  const torso = new THREE.Mesh(torsoGeom, tunicMat);

  // Cơ ngực tạo độ khối giải phẫu
  const pecGeom = new THREE.SphereGeometry(0.115, 14, 10);
  pecGeom.scale(1.18, 0.78, 0.62);
  pecGeom.computeVertexNormals();
  const pecL = new THREE.Mesh(pecGeom, tunicMat);
  pecL.position.set(0.092, 0.39, 0.11);
  const pecR = new THREE.Mesh(pecGeom, tunicMat);
  pecR.position.set(-0.092, 0.39, 0.11);

  // Thắt lưng da + khóa đồng + túi hông
  const beltGeom = createLatheGeometry(
    [
      [0.17, 0.0],
      [0.174, 0.04],
      [0.17, 0.08],
    ],
    18,
    1.19,
    0.78
  );
  const belt = new THREE.Mesh(beltGeom, strapMat);
  belt.position.y = -0.01;

  const buckleGeom = new THREE.SphereGeometry(0.044, 12, 10);
  buckleGeom.scale(1.15, 0.92, 0.36);
  buckleGeom.computeVertexNormals();
  const buckle = new THREE.Mesh(buckleGeom, buckleMat);
  buckle.position.set(0, 0.03, 0.138);

  const sidePouchGeom = new THREE.SphereGeometry(0.068, 12, 10);
  sidePouchGeom.scale(0.65, 1.05, 0.85);
  sidePouchGeom.computeVertexNormals();
  const sidePouch = new THREE.Mesh(sidePouchGeom, packMat);
  sidePouch.position.set(0.21, 0.02, -0.01);

  // === CÁC BỘ GIÁP THÂN HIỂN THỊ TRỰC TIẾP TRÊN NGƯỜI ===
  // Cloth Armor: áo vải quấn vai + khăn choàng sa mạc
  const clothChestGroup = new THREE.Group();
  const clothTunic = new THREE.Mesh(
    createLatheGeometry(
      [
        [0.168, 0.02],
        [0.164, 0.14],
        [0.204, 0.31],
        [0.244, 0.48],
        [0.155, 0.56],
      ],
      18,
      1.19,
      0.75
    ),
    armorMats.clothMat
  );
  const clothScarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.135, 0.036, 10, 18),
    armorMats.clothMat
  );
  clothScarf.rotation.x = Math.PI / 2 + 0.12;
  clothScarf.scale.set(1.15, 0.9, 1);
  clothScarf.position.set(0, 0.535, 0.01);
  clothChestGroup.add(clothTunic, clothScarf);
  chestGroups.cloth.push(clothChestGroup);

  // Hide Armor: giáp da khâu tay + viền lông nhẹ
  const hideChestGroup = new THREE.Group();
  const hideCuirass = new THREE.Mesh(
    createLatheGeometry(
      [
        [0.172, 0.04],
        [0.172, 0.15],
        [0.212, 0.32],
        [0.248, 0.48],
        [0.16, 0.555],
      ],
      18,
      1.2,
      0.78
    ),
    armorMats.hideMat
  );
  const hideTrimTop = new THREE.Mesh(
    new THREE.TorusGeometry(0.145, 0.026, 8, 18),
    armorMats.hideTrimMat
  );
  hideTrimTop.rotation.x = Math.PI / 2;
  hideTrimTop.scale.set(1.15, 0.88, 1);
  hideTrimTop.position.set(0, 0.53, 0.01);
  hideChestGroup.add(hideCuirass, hideTrimTop);
  chestGroups.hide.push(hideChestGroup);

  // Fur Armor: áo lông thú dày ấm + cổ lông xù lớn quanh vai cổ
  const furChestGroup = new THREE.Group();
  const furCoat = new THREE.Mesh(
    createLatheGeometry(
      [
        [0.195, -0.08],
        [0.188, 0.12],
        [0.23, 0.32],
        [0.264, 0.49],
        [0.175, 0.57],
      ],
      20,
      1.22,
      0.84
    ),
    armorMats.furCoatMat
  );
  // Cổ lông dày nhiều chùm bo tròn tự nhiên
  const furCollarRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.165, 0.062, 12, 20),
    armorMats.furFluffMat
  );
  furCollarRing.rotation.x = Math.PI / 2 + 0.08;
  furCollarRing.scale.set(1.22, 0.94, 1);
  furCollarRing.position.set(0, 0.54, 0.0);
  furChestGroup.add(furCoat, furCollarRing);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), armorMats.furFluffMat);
    tuft.scale.set(1.15, 0.85, 1.15);
    tuft.position.set(Math.cos(a) * 0.185, 0.535, Math.sin(a) * 0.145);
    furChestGroup.add(tuft);
  }
  chestGroups.fur.push(furChestGroup);

  // Flak Armor: giáp ngực thép sáng phay xước + tấm vai kim loại nổi khối
  const flakChestGroup = new THREE.Group();
  const flakBreastplate = new THREE.Mesh(
    createLatheGeometry(
      [
        [0.176, 0.06],
        [0.178, 0.18],
        [0.222, 0.34],
        [0.256, 0.49],
        [0.165, 0.56],
      ],
      20,
      1.21,
      0.8
    ),
    armorMats.flakSteelMat
  );
  const flakGorget = new THREE.Mesh(
    new THREE.TorusGeometry(0.142, 0.028, 10, 18),
    armorMats.flakDarkMat
  );
  flakGorget.rotation.x = Math.PI / 2 + 0.1;
  flakGorget.scale.set(1.12, 0.9, 1);
  flakGorget.position.set(0, 0.54, 0.01);
  const flakChestRidge = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 14, 10),
    armorMats.flakSteelMat
  );
  flakChestRidge.scale.set(1.65, 0.88, 0.52);
  flakChestRidge.position.set(0, 0.38, 0.155);
  flakChestGroup.add(flakBreastplate, flakGorget, flakChestRidge);
  chestGroups.flak.push(flakChestGroup);

  // Tek Armor: bộ giáp công nghệ cao đen titan + lõi năng lượng & mạch phát sáng xanh cyan
  const tekChestGroup = new THREE.Group();
  const tekCuirass = new THREE.Mesh(
    createLatheGeometry(
      [
        [0.176, 0.04],
        [0.178, 0.18],
        [0.224, 0.35],
        [0.258, 0.5],
        [0.165, 0.565],
      ],
      20,
      1.22,
      0.8
    ),
    armorMats.tekBodyMat
  );
  const tekCoreRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.056, 0.014, 10, 18),
    armorMats.tekGlowMat
  );
  tekCoreRing.position.set(0, 0.38, 0.182);
  const tekCoreDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 12, 10),
    armorMats.tekGlowMat
  );
  tekCoreDot.scale.set(1, 1, 0.45);
  tekCoreDot.position.set(0, 0.38, 0.184);
  const tekSpineLine = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.016, 0.34, 6, 10),
    armorMats.tekGlowMat
  );
  tekSpineLine.position.set(0, 0.33, -0.185);
  tekChestGroup.add(tekCuirass, tekCoreRing, tekCoreDot, tekSpineLine);
  for (const sx of [-1, 1]) {
    const circuit = new THREE.Mesh(
      createTaperedStrandGeometry(
        [
          new THREE.Vector3(sx * 0.06, 0.38, 0.175),
          new THREE.Vector3(sx * 0.19, 0.45, 0.125),
          new THREE.Vector3(sx * 0.25, 0.48, 0.02),
        ],
        0.012,
        0.01,
        10,
        6
      ),
      armorMats.tekGlowMat
    );
    tekChestGroup.add(circuit);
  }
  chestGroups.tek.push(tekChestGroup);

  // 4. BALO SINH TỒN CÓ QUAI UỐN MƯỢT QUA VAI & CUỘN TÚI NGỦ
  const packGroup = new THREE.Group();
  const packBodyGeom = new THREE.SphereGeometry(0.21, 16, 14);
  packBodyGeom.scale(0.95, 1.12, 0.54);
  packBodyGeom.computeVertexNormals();
  const packBody = new THREE.Mesh(packBodyGeom, packMat);
  packBody.position.set(0, 0.31, -0.22);

  const packFlapGeom = new THREE.SphereGeometry(0.185, 14, 10);
  packFlapGeom.scale(1.02, 0.48, 0.62);
  packFlapGeom.computeVertexNormals();
  const packFlap = new THREE.Mesh(packFlapGeom, strapMat);
  packFlap.position.set(0, 0.455, -0.23);

  const bedrollGeom = new THREE.CapsuleGeometry(0.068, 0.28, 8, 14);
  bedrollGeom.rotateZ(Math.PI / 2);
  bedrollGeom.computeVertexNormals();
  const bedroll = new THREE.Mesh(bedrollGeom, rollMat);
  bedroll.position.set(0, 0.545, -0.22);
  packGroup.add(packBody, packFlap, bedroll);

  for (const sx of [-1, 1]) {
    const strap = new THREE.Mesh(
      createTaperedStrandGeometry(
        [
          new THREE.Vector3(sx * 0.15, 0.11, -0.17),
          new THREE.Vector3(sx * 0.21, 0.26, 0.1),
          new THREE.Vector3(sx * 0.165, 0.52, 0.07),
          new THREE.Vector3(sx * 0.145, 0.48, -0.18),
        ],
        0.024,
        0.024,
        14,
        8,
        0.48
      ),
      strapMat
    );
    packGroup.add(strap);
  }

  upperBodyPivot.add(
    torso,
    pecL,
    pecR,
    belt,
    buckle,
    sidePouch,
    clothChestGroup,
    hideChestGroup,
    furChestGroup,
    flakChestGroup,
    tekChestGroup,
    packGroup
  );

  // 5. CỔ & ĐẦU BẦU DỤC CÓ CẰM, MẮT CÓ TRÒNG, LÔNG MÀY, TÓC NHIỀU LỌN, BĂNG ĐÔ 2 DẢI BAY
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0.01);

  const neckGeom = createLatheGeometry(
    [
      [0.088, -0.02],
      [0.068, 0.04],
      [0.066, 0.11],
      [0.072, 0.15],
    ],
    16,
    1.0,
    1.02
  );
  const neck = new THREE.Mesh(neckGeom, skinMat);

  // Đầu bầu dục có cằm thuôn mượt (y = 0.11 .. 0.38 -> tổng chiều cao nhân vật = 0.90 + 0.56 + 0.36 = 1.82 -> khớp 1.8!)
  const headGeom = createLatheGeometry(
    [
      [0.001, 0.098],
      [0.056, 0.112],
      [0.098, 0.148],
      [0.122, 0.205],
      [0.126, 0.265],
      [0.112, 0.315],
      [0.068, 0.342],
      [0.001, 0.348],
    ],
    22,
    0.92,
    1.02
  );
  // Nắn nhẹ vùng cằm tiến ra trước (+Z) và gáy bo tròn tự nhiên
  const hPos = headGeom.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const vy = hPos.getY(i);
    const vz = hPos.getZ(i);
    if (vy < 0.18 && vz > 0) {
      hPos.setZ(i, vz + (0.18 - vy) * 0.22);
    } else if (vy > 0.22 && vz < 0) {
      hPos.setZ(i, vz - (vy - 0.22) * 0.14);
    }
  }
  headGeom.computeVertexNormals();
  const cranium = new THREE.Mesh(headGeom, skinMat);

  // Mũi, tai & miệng tinh tế
  const noseGeom = new THREE.CapsuleGeometry(0.014, 0.032, 6, 8);
  noseGeom.computeVertexNormals();
  const nose = new THREE.Mesh(noseGeom, skinMat);
  nose.position.set(0, 0.202, 0.126);
  nose.rotation.x = -0.32;

  for (const sx of [-1, 1]) {
    const earGeom = new THREE.SphereGeometry(0.028, 10, 8);
    earGeom.scale(0.42, 1.15, 0.72);
    earGeom.computeVertexNormals();
    const ear = new THREE.Mesh(earGeom, skinMat);
    ear.position.set(sx * 0.116, 0.215, -0.005);
    headGroup.add(ear);
  }

  // Đôi mắt có tròng & lông mày có khối
  const eyeL = createHumanEye(skinMat);
  eyeL.position.set(0.048, 0.226, 0.108);
  const eyeR = createHumanEye(skinMat);
  eyeR.position.set(-0.048, 0.226, 0.108);

  for (const sx of [-1, 1]) {
    const brow = new THREE.Mesh(
      createTaperedStrandGeometry(
        [
          new THREE.Vector3(sx * 0.022, 0.256, 0.122),
          new THREE.Vector3(sx * 0.052, 0.264, 0.116),
          new THREE.Vector3(sx * 0.08, 0.254, 0.098),
        ],
        0.0095,
        0.006,
        8,
        6
      ),
      hairMat
    );
    headGroup.add(brow);
  }

  // Mái tóc nhiều lọn bồng bềnh (KHÔNG dán bệt)
  const hairBaseGeom = new THREE.SphereGeometry(0.132, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62);
  hairBaseGeom.scale(0.95, 0.96, 1.08);
  hairBaseGeom.computeVertexNormals();
  const hairBase = new THREE.Mesh(hairBaseGeom, hairMat);
  hairBase.position.set(0, 0.238, -0.016);
  headGroup.add(hairBase);

  const hairLocks: Array<THREE.Vector3[]> = [
    // Các lọn mái hất sang phải & vuốt ngược trên đỉnh đầu
    [
      new THREE.Vector3(-0.02, 0.34, 0.05),
      new THREE.Vector3(0.03, 0.355, 0.115),
      new THREE.Vector3(0.09, 0.31, 0.125),
      new THREE.Vector3(0.12, 0.25, 0.085),
    ],
    [
      new THREE.Vector3(-0.05, 0.34, 0.03),
      new THREE.Vector3(-0.09, 0.33, 0.095),
      new THREE.Vector3(-0.12, 0.27, 0.085),
    ],
    [
      new THREE.Vector3(0.0, 0.355, 0.02),
      new THREE.Vector3(0.01, 0.365, -0.06),
      new THREE.Vector3(0.01, 0.31, -0.145),
      new THREE.Vector3(0.0, 0.21, -0.158),
    ],
    [
      new THREE.Vector3(0.06, 0.34, 0.0),
      new THREE.Vector3(0.095, 0.32, -0.075),
      new THREE.Vector3(0.09, 0.23, -0.14),
    ],
    [
      new THREE.Vector3(-0.06, 0.34, 0.0),
      new THREE.Vector3(-0.095, 0.32, -0.075),
      new THREE.Vector3(-0.09, 0.23, -0.14),
    ],
    [
      new THREE.Vector3(0.09, 0.31, 0.04),
      new THREE.Vector3(0.128, 0.26, 0.01),
      new THREE.Vector3(0.122, 0.19, -0.04),
    ],
    [
      new THREE.Vector3(-0.09, 0.31, 0.04),
      new THREE.Vector3(-0.128, 0.26, 0.01),
      new THREE.Vector3(-0.122, 0.19, -0.04),
    ],
  ];
  for (const pts of hairLocks) {
    const lock = new THREE.Mesh(
      createTaperedStrandGeometry(pts, 0.038, 0.012, 10, 8, 0.72),
      hairMat
    );
    headGroup.add(lock);
  }

  // Băng đô vải quanh trán + nút thắt & 2 dải bay nhẹ theo gió
  const headbandGeom = new THREE.TorusGeometry(0.126, 0.022, 10, 24);
  headbandGeom.rotateX(Math.PI / 2 - 0.08);
  headbandGeom.scale(0.95, 1.0, 1.07);
  headbandGeom.computeVertexNormals();
  const headband = new THREE.Mesh(headbandGeom, headbandMat);
  headband.position.set(0, 0.278, -0.005);

  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), headbandMat);
  knot.position.set(0, 0.268, -0.142);

  const headbandTailL = new THREE.Group();
  headbandTailL.position.set(0.018, 0.266, -0.146);
  const tailLMesh = new THREE.Mesh(
    createTaperedStrandGeometry(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.03, -0.055, -0.085),
        new THREE.Vector3(0.065, -0.125, -0.155),
        new THREE.Vector3(0.08, -0.185, -0.22),
      ],
      0.022,
      0.008,
      10,
      6,
      0.32
    ),
    headbandMat
  );
  headbandTailL.add(tailLMesh);

  const headbandTailR = new THREE.Group();
  headbandTailR.position.set(-0.018, 0.266, -0.146);
  const tailRMesh = new THREE.Mesh(
    createTaperedStrandGeometry(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-0.028, -0.048, -0.075),
        new THREE.Vector3(-0.052, -0.105, -0.135),
        new THREE.Vector3(-0.062, -0.155, -0.185),
      ],
      0.019,
      0.007,
      10,
      6,
      0.32
    ),
    headbandMat
  );
  headbandTailR.add(tailRMesh);

  // Mũ Tek Visor nhẹ khi mặc giáp Tek
  const tekVisor = new THREE.Mesh(
    new THREE.TorusGeometry(0.126, 0.018, 8, 20, Math.PI * 1.15),
    armorMats.tekGlowMat
  );
  tekVisor.rotation.x = Math.PI / 2;
  tekVisor.rotation.z = -Math.PI * 0.075;
  tekVisor.position.set(0, 0.23, 0.015);
  chestGroups.tek.push(tekVisor);

  headGroup.add(
    neck,
    cranium,
    nose,
    eyeL,
    eyeR,
    headband,
    knot,
    headbandTailL,
    headbandTailR,
    tekVisor
  );
  upperBodyPivot.add(headGroup);

  // 6. HAI CÁNH TAY 2 ĐỐT CÓ KHỚP VAI + BẮP TAY + KHUỶU + CẲNG TAY + BÀN TAY NẮM CÔNG CỤ
  const buildArm = (side: 1 | -1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.295, 0.465, 0);

    // Cơ vai (deltoid) bo tròn liền khối
    const shoulderGeom = new THREE.SphereGeometry(0.086, 14, 12);
    shoulderGeom.scale(1.02, 1.06, 0.94);
    shoulderGeom.computeVertexNormals();
    const shoulder = new THREE.Mesh(shoulderGeom, tunicMat);

    // Bắp tay trên thuôn cơ bắp (dài 0.27)
    const upperGeom = createLatheGeometry(
      [
        [0.056, -0.27],
        [0.068, -0.14],
        [0.074, -0.04],
        [0.068, 0.0],
      ],
      14,
      0.96,
      1.02
    );
    const upperArm = new THREE.Mesh(upperGeom, skinMat);

    // Tay áo ngắn cơ bản
    const sleeveGeom = createLatheGeometry(
      [
        [0.074, -0.12],
        [0.082, -0.04],
        [0.078, 0.02],
      ],
      14
    );
    const sleeve = new THREE.Mesh(sleeveGeom, tunicMat);

    // Cầu vai & giáp bắp tay theo từng loại giáp!
    const clothPauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.096, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      armorMats.clothMat
    );
    clothPauldron.position.y = 0.01;
    chestGroups.cloth.push(clothPauldron);

    const hidePauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.104, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.66),
      armorMats.hideMat
    );
    hidePauldron.scale.set(1.08, 0.95, 1.02);
    hidePauldron.position.set(side * 0.015, 0.015, 0);
    chestGroups.hide.push(hidePauldron);

    const furPauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 14, 10),
      armorMats.furFluffMat
    );
    furPauldron.scale.set(1.12, 0.95, 1.08);
    furPauldron.position.set(side * 0.015, 0.02, 0);
    chestGroups.fur.push(furPauldron);

    // Cầu vai kim loại sáng đặc trưng của Giáp Flak
    const flakPauldronGroup = new THREE.Group();
    const flakCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      armorMats.flakSteelMat
    );
    flakCap.scale.set(1.16, 0.98, 1.08);
    flakCap.rotation.z = side * -0.26;
    flakCap.position.set(side * 0.024, 0.026, 0);
    const flakRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.106, 0.014, 8, 16),
      armorMats.flakDarkMat
    );
    flakRim.rotation.x = Math.PI / 2;
    flakRim.rotation.y = side * -0.26;
    flakRim.position.set(side * 0.032, -0.022, 0);
    flakPauldronGroup.add(flakCap, flakRim);
    chestGroups.flak.push(flakPauldronGroup);

    // Cầu vai Tek có viền năng lượng xanh cyan
    const tekPauldronGroup = new THREE.Group();
    const tekCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65),
      armorMats.tekBodyMat
    );
    tekCap.scale.set(1.18, 0.95, 1.06);
    tekCap.rotation.z = side * -0.24;
    tekCap.position.set(side * 0.022, 0.028, 0);
    const tekShoulderGlow = new THREE.Mesh(
      new THREE.TorusGeometry(0.088, 0.012, 8, 16),
      armorMats.tekGlowMat
    );
    tekShoulderGlow.rotation.x = Math.PI / 2;
    tekShoulderGlow.rotation.y = side * -0.24;
    tekShoulderGlow.position.set(side * 0.024, 0.032, 0);
    tekPauldronGroup.add(tekCap, tekShoulderGlow);
    chestGroups.tek.push(tekPauldronGroup);

    // Khớp khuỷu tay & Cẳng tay pivot
    const elbowGeom = new THREE.SphereGeometry(0.056, 12, 10);
    elbowGeom.computeVertexNormals();
    const elbow = new THREE.Mesh(elbowGeom, skinMat);
    elbow.position.y = -0.27;

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.27, 0);

    const forearmGeom = createLatheGeometry(
      [
        [0.044, -0.255],
        [0.054, -0.14],
        [0.06, -0.04],
        [0.055, 0.0],
      ],
      14,
      0.95,
      1.02
    );
    const forearm = new THREE.Mesh(forearmGeom, skinMat);

    // Bảo vệ cẳng tay theo giáp
    const hideBracer = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.053, -0.22],
          [0.062, -0.1],
        ],
        14
      ),
      armorMats.hideMat
    );
    const furBracer = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.066, -0.23],
          [0.074, -0.08],
        ],
        14
      ),
      armorMats.furFluffMat
    );
    const flakBracer = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.056, -0.23],
          [0.066, -0.08],
        ],
        16
      ),
      armorMats.flakSteelMat
    );
    const tekBracerGroup = new THREE.Group();
    const tekBracer = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.056, -0.235],
          [0.066, -0.075],
        ],
        16
      ),
      armorMats.tekBodyMat
    );
    const tekWristGlow = new THREE.Mesh(
      new THREE.TorusGeometry(0.056, 0.009, 8, 16),
      armorMats.tekGlowMat
    );
    tekWristGlow.rotation.x = Math.PI / 2;
    tekWristGlow.position.y = -0.205;
    tekBracerGroup.add(tekBracer, tekWristGlow);

    chestGroups.hide.push(hideBracer);
    chestGroups.fur.push(furBracer);
    chestGroups.flak.push(flakBracer);
    chestGroups.tek.push(tekBracerGroup);

    // Bàn tay có ngón cái & 4 ngón tay
    const { handGroup, gloveOverlays } = createSculptedHand(side, skinMat, armorMats.flakDarkMat);
    handGroup.position.set(0, -0.255, 0.004);
    for (const gl of gloveOverlays) {
      chestGroups.flak.push(gl);
    }

    forearmPivot.add(
      forearm,
      hideBracer,
      furBracer,
      flakBracer,
      tekBracerGroup,
      handGroup
    );
    armPivot.add(
      shoulder,
      sleeve,
      upperArm,
      clothPauldron,
      hidePauldron,
      furPauldron,
      flakPauldronGroup,
      tekPauldronGroup,
      elbow,
      forearmPivot
    );

    return { armPivot, forearmPivot };
  };

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  const tpsToolMount = new THREE.Group();
  tpsToolMount.position.set(-0.018, -0.31, 0.06);
  tpsToolMount.rotation.set(Math.PI * 0.42, 0, -0.08);
  rightArm.forearmPivot.add(tpsToolMount);

  const shoulderPetMount = new THREE.Group();
  shoulderPetMount.position.set(0.31, 0.59, 0.02);

  upperBodyPivot.add(leftArm.armPivot, rightArm.armPivot, shoulderPetMount);
  avatar.add(upperBodyPivot);

  avatar.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj !== blobShadow) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  const resolveArmorTier = (itemId: ArmorItemKey | undefined): 'none' | 'cloth' | 'hide' | 'fur' | 'flak' | 'tek' => {
    if (!itemId) return 'none';
    if (itemId === 'cloth_armor') return 'cloth';
    if (itemId === 'hide_chest' || itemId === 'hide_legs') return 'hide';
    if (itemId === 'fur_armor') return 'fur';
    if (itemId === 'flak_chest' || itemId === 'flak_legs') return 'flak';
    if (itemId === 'tek_armor') return 'tek';
    return 'none';
  };

  const updateArmorVisuals = (armor: EquippedArmorState) => {
    const chestTier = resolveArmorTier(armor.chest?.itemId as ArmorItemKey | undefined);
    const legsTier =
      armor.legs?.itemId
        ? resolveArmorTier(armor.legs.itemId as ArmorItemKey)
        : chestTier === 'fur' || chestTier === 'tek'
        ? chestTier
        : 'none';

    (Object.keys(chestGroups) as Array<keyof typeof chestGroups>).forEach((tier) => {
      const visible = tier === chestTier;
      for (const obj of chestGroups[tier]) {
        obj.visible = visible;
      }
    });

    (Object.keys(legGroups) as Array<keyof typeof legGroups>).forEach((tier) => {
      const visible = tier === legsTier;
      for (const obj of legGroups[tier]) {
        obj.visible = visible;
      }
    });
  };

  // Mặc định ban đầu: không mặc giáp
  updateArmorVisuals({ chest: null, legs: null });

  return {
    avatar,
    upperBodyPivot,
    headGroup,
    leftLegPivot: leftLeg.legPivot,
    rightLegPivot: rightLeg.legPivot,
    leftKneePivot: leftLeg.kneePivot,
    rightKneePivot: rightLeg.kneePivot,
    leftArmPivot: leftArm.armPivot,
    leftForearmPivot: leftArm.forearmPivot,
    rightArmPivot: rightArm.armPivot,
    rightForearmPivot: rightArm.forearmPivot,
    headbandTailL,
    headbandTailR,
    tpsToolMount,
    shoulderPetMount,
    blobShadow,
    updateArmorVisuals,
  };
}

/**
 * Dựng bộ Đôi Cánh Tay & Bàn Tay Góc Nhìn Thứ Nhất (`1P` - giống ARK Mobile gốc):
 * - Cả tay trái và tay phải có da mượt, cổ tay, lòng bàn tay, ngón cái & 4 ngón tay cầm nắm trực tiếp công cụ.
 * - Đồng bộ trực tiếp giáp cánh tay/găng tay (Cloth / Hide / Fur / Flak / Tek phát sáng cyan).
 */
export function buildFirstPersonArms(): FirstPersonArmsRig {
  const root = new THREE.Group();
  const tex = getProceduralTextures();
  const armorMats = createArmorMaterials();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xeeb890,
    map: tex.skinDiffuse,
    bumpMap: tex.skinBump,
    bumpScale: 0.045,
    roughness: 0.76,
    metalness: 0.0,
    flatShading: false,
  });
  const baseSleeveMat = new THREE.MeshStandardMaterial({
    color: 0x2f6f5b,
    map: tex.leatherDiffuse,
    roughness: 0.88,
    metalness: 0.0,
    flatShading: false,
  });
  const wristStrapMat = new THREE.MeshStandardMaterial({
    color: 0x6b4226,
    map: tex.leatherDiffuse,
    bumpMap: tex.leatherBump,
    bumpScale: 0.1,
    roughness: 0.88,
    metalness: 0.0,
    flatShading: false,
  });

  const armArmorGroups: Record<'cloth' | 'hide' | 'fur' | 'flak' | 'tek', THREE.Object3D[]> = {
    cloth: [],
    hide: [],
    fur: [],
    flak: [],
    tek: [],
  };

  const buildFpSideArm = (side: 1 | -1) => {
    const pivot = new THREE.Group();
    // Khớp vai/khuỷu nằm ngoài rìa dưới màn hình; cẳng tay vươn về phía trước (-Z)
    pivot.position.set(side * 0.36, -0.34, -0.44);

    // Cẳng tay giải phẫu thuôn từ khuỷu về cổ tay dọc theo trục -Z
    const forearmGeom = createLatheGeometry(
      [
        [0.044, 0.0],
        [0.056, 0.12],
        [0.068, 0.28],
        [0.072, 0.44],
      ],
      16,
      0.96,
      1.04
    );
    forearmGeom.rotateX(Math.PI / 2);
    forearmGeom.computeVertexNormals();
    const forearm = new THREE.Mesh(forearmGeom, skinMat);
    forearm.position.set(0, -0.02, -0.18);

    // Tay áo gần góc nhìn
    const sleeveGeom = createLatheGeometry(
      [
        [0.071, 0.26],
        [0.078, 0.36],
        [0.082, 0.48],
      ],
      14
    );
    sleeveGeom.rotateX(Math.PI / 2);
    sleeveGeom.computeVertexNormals();
    const sleeve = new THREE.Mesh(sleeveGeom, baseSleeveMat);
    sleeve.position.set(0, -0.02, -0.18);

    // Vòng đeo cổ tay kiểu ARK (cấy chip sinh tồn phát sáng xanh dịu trên tay trái!)
    const implantGroup = new THREE.Group();
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.05, 0.011, 8, 16),
      wristStrapMat
    );
    strap.position.set(0, -0.018, -0.12);
    implantGroup.add(strap);
    if (side === -1) {
      // Chip sinh tồn hình thoi xanh dương trên cổ tay trái giống ARK!
      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.018, 0),
        armorMats.tekGlowMat
      );
      diamond.scale.set(0.65, 0.32, 1.35);
      diamond.position.set(0.012, 0.032, -0.11);
      implantGroup.add(diamond);
    }

    // Các lớp giáp cẳng tay 1P
    const clothWrap = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.052, 0.04],
          [0.064, 0.2],
        ],
        14
      )
        .rotateX(Math.PI / 2),
      armorMats.clothMat
    );
    clothWrap.geometry.computeVertexNormals();
    clothWrap.position.set(0, -0.02, -0.18);
    armArmorGroups.cloth.push(clothWrap);

    const hideBracer = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.054, 0.04],
          [0.066, 0.22],
        ],
        14
      )
        .rotateX(Math.PI / 2),
      armorMats.hideMat
    );
    hideBracer.geometry.computeVertexNormals();
    hideBracer.position.set(0, -0.02, -0.18);
    armArmorGroups.hide.push(hideBracer);

    const furCuff = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.066, 0.03],
          [0.078, 0.24],
        ],
        16
      )
        .rotateX(Math.PI / 2),
      armorMats.furFluffMat
    );
    furCuff.geometry.computeVertexNormals();
    furCuff.position.set(0, -0.02, -0.18);
    armArmorGroups.fur.push(furCuff);

    const flakBracer = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.056, 0.02],
          [0.068, 0.24],
        ],
        16
      )
        .rotateX(Math.PI / 2),
      armorMats.flakSteelMat
    );
    flakBracer.geometry.computeVertexNormals();
    flakBracer.position.set(0, -0.02, -0.18);
    armArmorGroups.flak.push(flakBracer);

    const tekBracerGroup = new THREE.Group();
    const tekSleeve = new THREE.Mesh(
      createLatheGeometry(
        [
          [0.056, 0.02],
          [0.072, 0.28],
        ],
        16
      )
        .rotateX(Math.PI / 2),
      armorMats.tekBodyMat
    );
    tekSleeve.geometry.computeVertexNormals();
    tekSleeve.position.set(0, -0.02, -0.18);
    const tekRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.058, 0.008, 8, 16),
      armorMats.tekGlowMat
    );
    tekRing.position.set(0, -0.02, -0.15);
    const tekRail = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.008, 0.18, 6, 8),
      armorMats.tekGlowMat
    );
    tekRail.rotation.x = Math.PI / 2;
    tekRail.position.set(0, 0.044, -0.05);
    tekBracerGroup.add(tekSleeve, tekRing, tekRail);
    armArmorGroups.tek.push(tekBracerGroup);

    // Bàn tay nắm đấm xoay nghiêng tự nhiên về phía trước (ngón cái hướng lên trong, đốt ngón hướng ra trước)
    const { handGroup, gloveOverlays } = createSculptedHand(
      side === 1 ? -1 : 1,
      skinMat,
      armorMats.flakDarkMat,
      true
    );
    handGroup.rotation.set(Math.PI * 0.46, side * 0.14, side * 1.12);
    handGroup.position.set(side * -0.012, -0.014, -0.18);
    for (const gl of gloveOverlays) {
      armArmorGroups.flak.push(gl);
    }

    pivot.add(
      forearm,
      sleeve,
      implantGroup,
      clothWrap,
      hideBracer,
      furCuff,
      flakBracer,
      tekBracerGroup,
      handGroup
    );
    return pivot;
  };

  const leftArmPivot = buildFpSideArm(-1);
  const rightArmPivot = buildFpSideArm(1);

  const fpsToolMount = new THREE.Group();
  fpsToolMount.position.set(-0.02, 0.02, -0.24);
  fpsToolMount.rotation.set(0.15, Math.PI, 0);
  rightArmPivot.add(fpsToolMount);

  root.add(leftArmPivot, rightArmPivot);

  const updateArmorVisuals = (armor: EquippedArmorState) => {
    const chestId = armor.chest?.itemId as ArmorItemKey | undefined;
    const tier: 'none' | 'cloth' | 'hide' | 'fur' | 'flak' | 'tek' =
      chestId === 'cloth_armor'
        ? 'cloth'
        : chestId === 'hide_chest'
        ? 'hide'
        : chestId === 'fur_armor'
        ? 'fur'
        : chestId === 'flak_chest'
        ? 'flak'
        : chestId === 'tek_armor'
        ? 'tek'
        : 'none';

    (Object.keys(armArmorGroups) as Array<keyof typeof armArmorGroups>).forEach((k) => {
      const visible = k === tier;
      for (const obj of armArmorGroups[k]) {
        obj.visible = visible;
      }
    });
  };

  updateArmorVisuals({ chest: null, legs: null });

  return {
    root,
    leftArmPivot,
    rightArmPivot,
    fpsToolMount,
    updateArmorVisuals,
  };
}

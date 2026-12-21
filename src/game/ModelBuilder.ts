import * as THREE from 'three';
import { CREATURES_BY_ID } from '../data/creatures';
import {
  CreatureConfig,
  CreatureScaleAxis,
  DinoSpecies,
  DinoVariant,
} from '../types/game';
import { computeBoxScaleFactor, GLOBAL_DINO_SCALE } from './GLBModelCache';
import { getProceduralTextures } from './TextureGenerator';

export { GLOBAL_DINO_SCALE };
export const PLAYER_HEIGHT = 1.8;

export interface PlayerAvatarRig {
  avatar: THREE.Group;
  upperBodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  tpsToolMount: THREE.Group;
  shoulderPetMount: THREE.Group;
  blobShadow: THREE.Mesh;
}

export interface DinoMeshRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  legs: THREE.Group[];
  wings?: [THREE.Group, THREE.Group];
  outerWings?: [THREE.Group, THREE.Group];
  tailPivot?: THREE.Group;
  headPivot?: THREE.Group;
  saddleMesh?: THREE.Group;
  blobShadow: THREE.Mesh;
  riderSeatLocal: THREE.Vector3;
  bodyBaseY: number;
  bodyBaseScale: number;
  actualHeight: number;
  colliderRadius: number;
  isGlb?: boolean;
  glbRoot?: THREE.Object3D;
  glbAnimations?: THREE.AnimationClip[];
}

export interface GLBModelOverride {
  targetSize?: number;
  targetHeight?: number;
  scaleAxis?: CreatureScaleAxis;
  rotationY?: number;
  yOffset?: number;
  saddleOffset?: { y: number; z: number };
  riderSeatY?: number;
  riderSeatZ?: number;
}

/**
 * Bảng tùy chỉnh kích thước, trục chuẩn hóa & hướng mặt cho từng file `.glb`.
 * Mặc định tự đọc `scaleAxis` và `targetSize` chuẩn (tỷ lệ theo Nhân vật = 1.8m) từ `src/data/creatures/`.
 * Nếu model tải về bị ngược đầu, chỉ cần chỉnh `rotationY: Math.PI` (hoặc `Math.PI / 2`).
 */
export const GLB_OVERRIDES: Partial<
  Record<DinoSpecies | 'spino' | 'ankylo' | 'doed' | 'theri' | 'giga', GLBModelOverride>
> = {
  rex: { targetSize: 6.5, scaleAxis: 'height', rotationY: 0 },
  spinosaurus: { targetSize: 7.5, scaleAxis: 'height', rotationY: 0 },
  raptor: { targetSize: 2.2, scaleAxis: 'height', rotationY: 0 },
  trike: { targetSize: 3.2, scaleAxis: 'height', rotationY: 0 },
  stegosaurus: { targetSize: 3.8, scaleAxis: 'height', rotationY: 0 },
  parasaur: { targetSize: 3.0, scaleAxis: 'height', rotationY: 0 },
  ankylosaurus: { targetSize: 2.6, scaleAxis: 'height', rotationY: 0 },
  doedicurus: { targetSize: 2.6, scaleAxis: 'height', rotationY: 0 },
  therizinosaurus: { targetSize: 5.2, scaleAxis: 'height', rotationY: 0 },
  giganotosaurus: { targetSize: 10.0, scaleAxis: 'height', rotationY: 0 },
  carcharodontosaurus: { targetSize: 9.8, scaleAxis: 'height', rotationY: 0 },
  mammoth: { targetSize: 5.6, scaleAxis: 'height', rotationY: 0 },
  deinotherium: { targetSize: 6.4, scaleAxis: 'height', rotationY: 0 },
  yutyrannus: { targetSize: 5.8, scaleAxis: 'height', rotationY: 0 },
  cerberax: { targetSize: 6.2, scaleAxis: 'height', rotationY: 0 },
  boaratos: { targetSize: 5.5, scaleAxis: 'height', rotationY: 0 },
  argentavis: { targetSize: 6.0, scaleAxis: 'wingspan', rotationY: 0 },
  griffin: { targetSize: 6.5, scaleAxis: 'wingspan', rotationY: 0 },
  snow_owl: { targetSize: 5.5, scaleAxis: 'wingspan', rotationY: 0 },
  pteranodon: { targetSize: 3.8, scaleAxis: 'wingspan', rotationY: 0 },
  quetzal: { targetSize: 11.5, scaleAxis: 'wingspan', rotationY: 0 },
  dodo: { targetSize: 0.9, scaleAxis: 'height', rotationY: 0 },
  cat: { targetSize: 0.6, scaleAxis: 'height', rotationY: 0 },
  megalodon: { targetSize: 8.0, scaleAxis: 'length', rotationY: 0 },
  mosasaurus: { targetSize: 14.5, scaleAxis: 'length', rotationY: 0 },
  tusoteuthis: { targetSize: 14.0, scaleAxis: 'length', rotationY: 0 },
  sarco: { targetSize: 8.2, scaleAxis: 'length', rotationY: 0 },
  deinosuchus: { targetSize: 10.0, scaleAxis: 'length', rotationY: 0 },
  carbonemys: { targetSize: 2.8, scaleAxis: 'length', rotationY: 0 },
  grand_tortugar: { targetSize: 12.5, scaleAxis: 'length', rotationY: 0 },
  brontosaurus: { targetSize: 13.0, scaleAxis: 'height', rotationY: 0 },
  dreadnoughtus: { targetSize: 15.0, scaleAxis: 'height', rotationY: 0 },
  allosaurus: { targetSize: 4.4, scaleAxis: 'height', rotationY: 0 },
  carnotaurus: { targetSize: 3.8, scaleAxis: 'height', rotationY: 0 },
  baryonyx: { targetSize: 3.6, scaleAxis: 'height', rotationY: 0 },
  megatherium: { targetSize: 4.2, scaleAxis: 'height', rotationY: 0 },
  dire_bear: { targetSize: 3.6, scaleAxis: 'height', rotationY: 0 },
  fire_wyvern: { targetSize: 10.0, scaleAxis: 'wingspan', rotationY: 0 },
  lightning_wyvern: { targetSize: 10.0, scaleAxis: 'wingspan', rotationY: 0 },
  ice_wyvern: { targetSize: 10.0, scaleAxis: 'wingspan', rotationY: 0 },
  drathorak: { targetSize: 12.0, scaleAxis: 'wingspan', rotationY: 0 },
};

const GLB_OVERRIDE_ALIAS: Partial<Record<DinoSpecies, 'spino' | 'ankylo' | 'doed' | 'theri' | 'giga'>> = {
  spinosaurus: 'spino',
  ankylosaurus: 'ankylo',
  doedicurus: 'doed',
  therizinosaurus: 'theri',
  giganotosaurus: 'giga',
};

type SkinPattern = 'scales' | 'stripes' | 'armor' | 'feathers' | 'leather' | 'plain';

function makeMat(
  colorHex: number,
  pattern: SkinPattern = 'plain',
  roughness = 0.9,
  emissiveHex?: number,
  emissiveIntensity = 0
): THREE.MeshStandardMaterial {
  const tex = getProceduralTextures();
  const params: THREE.MeshStandardMaterialParameters = {
    color: colorHex,
    roughness,
    metalness: 0.0,
    flatShading: true,
  };

  if (emissiveHex !== undefined && emissiveIntensity > 0) {
    params.emissive = emissiveHex;
    params.emissiveIntensity = emissiveIntensity;
  }

  if (pattern === 'scales') {
    params.map = tex.dinoScalesDiffuse;
    params.bumpMap = tex.dinoScalesBump;
    params.bumpScale = 0.16;
  } else if (pattern === 'stripes') {
    params.map = tex.dinoStripesDiffuse;
    params.bumpMap = tex.dinoStripesBump;
    params.bumpScale = 0.14;
  } else if (pattern === 'armor') {
    params.map = tex.dinoArmorDiffuse;
    params.bumpMap = tex.dinoArmorBump;
    params.bumpScale = 0.22;
  } else if (pattern === 'feathers') {
    params.map = tex.dinoFeathersDiffuse;
    params.bumpMap = tex.dinoFeathersBump;
    params.bumpScale = 0.14;
  } else if (pattern === 'leather') {
    params.map = tex.leatherDiffuse;
    params.bumpMap = tex.leatherBump;
    params.bumpScale = 0.12;
  }

  return new THREE.MeshStandardMaterial(params);
}

/** Bóng tròn mềm (Blob Shadow) bám sát mặt đất ngay dưới chân nhân vật & sinh vật */
export function createBlobShadow(radiusX: number, radiusZ: number): THREE.Mesh {
  const tex = getProceduralTextures();
  const geom = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  geom.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex.blobShadow,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.y = 0.06;
  mesh.renderOrder = 2;
  return mesh;
}

/** Tạo đôi mắt có tròng sáng + đồng tử giúp nhân vật & sinh vật có hồn */
function createExpressiveEye(irisColor: number, radius = 0.055): THREE.Group {
  const eyeGroup = new THREE.Group();
  const sclera = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 7, 6),
    new THREE.MeshStandardMaterial({
      color: irisColor,
      emissive: irisColor,
      emissiveIntensity: 0.28,
      roughness: 0.35,
      metalness: 0.0,
    })
  );
  const pupil = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.54, 6, 5),
    new THREE.MeshStandardMaterial({
      color: 0x090d14,
      roughness: 0.25,
      metalness: 0.0,
    })
  );
  pupil.position.z = radius * 0.58;
  eyeGroup.add(sclera, pupil);
  return eyeGroup;
}

/** Dựng mô hình Nhân vật Sinh tồn Stylized tỷ lệ cân đối, tay chân mượt mà ít góc cạnh, có giáp da, băng đô & balo */
export function buildPlayerAvatar(): PlayerAvatarRig {
  const avatar = new THREE.Group();

  const makeSmoothMat = (colorHex: number, pattern: SkinPattern, roughness: number) => {
    const m = makeMat(colorHex, pattern, roughness);
    m.flatShading = false;
    return m;
  };

  const skinMat = makeSmoothMat(0xebb88f, 'plain', 0.86);
  const hairMat = makeSmoothMat(0x472f1e, 'feathers', 0.91);
  const headbandMat = makeSmoothMat(0xd94816, 'leather', 0.86);
  const tunicMat = makeSmoothMat(0x367a63, 'leather', 0.89);
  const armorMat = makeSmoothMat(0x8e5d38, 'leather', 0.88);
  const strapMat = makeSmoothMat(0x5d3b22, 'leather', 0.9);
  const pantsMat = makeSmoothMat(0x52463c, 'leather', 0.91);
  const bootMat = makeSmoothMat(0x302721, 'leather', 0.9);
  const buckleMat = makeSmoothMat(0xd4a038, 'plain', 0.68);
  const rollMat = makeSmoothMat(0x95aa70, 'leather', 0.91);

  const blobShadow = createBlobShadow(0.78, 0.78);
  avatar.add(blobShadow);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.2, 12), pantsMat);
  pelvis.scale.set(1.15, 1, 0.82);
  pelvis.position.y = 0.77;
  avatar.add(pelvis);

  const buildLeg = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.74, 0);

    const hip = new THREE.Mesh(new THREE.SphereGeometry(0.112, 10, 8), pantsMat);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.092, 0.36, 12), pantsMat);
    thigh.position.y = -0.18;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8), armorMat);
    knee.position.set(0, -0.36, 0.02);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.08, 0.28, 12), bootMat);
    calf.position.y = -0.5;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.096, 0.08, 12), armorMat);
    cuff.position.y = -0.39;
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.108, 10, 8), bootMat);
    foot.scale.set(0.92, 0.62, 1.48);
    foot.position.set(0, -0.66, 0.06);

    pivot.add(hip, thigh, knee, cuff, calf, foot);
    return pivot;
  };

  const leftLegPivot = buildLeg(0.14);
  const rightLegPivot = buildLeg(-0.14);
  avatar.add(leftLegPivot, rightLegPivot);

  const upperBodyPivot = new THREE.Group();
  upperBodyPivot.position.y = 0.84;

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.2, 0.56, 12), tunicMat);
  torso.scale.set(1.18, 1, 0.76);
  torso.position.y = 0.28;

  const chestArmor = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.215, 0.36, 12), armorMat);
  chestArmor.scale.set(1.16, 1, 0.8);
  chestArmor.position.y = 0.32;

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.09, 12), strapMat);
  belt.scale.set(1.18, 1, 0.82);
  belt.position.y = 0.04;

  const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), buckleMat);
  buckle.rotation.x = Math.PI / 2;
  buckle.position.set(0, 0.04, 0.19);

  const packGroup = new THREE.Group();
  const packBody = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), armorMat);
  packBody.scale.set(0.92, 1.08, 0.58);
  packBody.position.set(0, 0.3, -0.24);
  const packFlap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.14, 10), strapMat);
  packFlap.scale.set(1.1, 1, 0.65);
  packFlap.position.set(0, 0.43, -0.25);
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 10), rollMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.54, -0.24);
  packGroup.add(packBody, packFlap, bedroll);

  for (const sx of [-0.15, 0.15]) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 8, 14), strapMat);
    strap.rotation.y = Math.PI / 2;
    strap.scale.set(1.05, 1.55, 0.8);
    strap.position.set(sx, 0.33, -0.04);
    packGroup.add(strap);
  }

  upperBodyPivot.add(torso, chestArmor, belt, buckle, packGroup);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0.01);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.108, 0.12, 10), skinMat);
  neck.position.y = 0.03;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skinMat);
  cranium.scale.set(0.96, 1.06, 0.98);
  cranium.position.y = 0.22;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.068, 8), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.21, 0.205);

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.224, 12, 10), hairMat);
  hairCap.scale.set(1.02, 0.72, 1.04);
  hairCap.position.set(0, 0.31, -0.02);
  const hairTuft = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.17, 7), hairMat);
  hairTuft.position.set(0.04, 0.42, 0.06);
  hairTuft.rotation.x = 0.45;

  const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.065, 14), headbandMat);
  headband.position.set(0, 0.3, 0);
  const bandTail1 = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.22, 6), headbandMat);
  bandTail1.position.set(0.05, 0.23, -0.24);
  bandTail1.rotation.set(-0.55, 0, -0.2);
  const bandTail2 = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.18, 6), headbandMat);
  bandTail2.position.set(-0.04, 0.24, -0.23);
  bandTail2.rotation.set(-0.48, 0, 0.25);

  const eyeL = createExpressiveEye(0xf8fafc, 0.036);
  eyeL.position.set(0.078, 0.23, 0.18);
  const eyeR = createExpressiveEye(0xf8fafc, 0.036);
  eyeR.position.set(-0.078, 0.23, 0.18);

  headGroup.add(neck, cranium, nose, hairCap, hairTuft, headband, bandTail1, bandTail2, eyeL, eyeR);
  upperBodyPivot.add(headGroup);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(0.34, 0.48, 0);
  const leftShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.108, 10, 8), armorMat);
  const leftUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.28, 12), skinMat);
  leftUpper.position.y = -0.15;
  const leftElbow = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), skinMat);
  leftElbow.position.set(0, -0.28, 0.01);
  const leftFore = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.26, 12), skinMat);
  leftFore.position.set(0, -0.39, 0.02);
  const leftBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.068, 0.14, 12), armorMat);
  leftBracer.position.set(0, -0.4, 0.02);
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 8), skinMat);
  leftHand.position.set(0, -0.54, 0.03);
  leftArmPivot.add(leftShoulder, leftUpper, leftElbow, leftFore, leftBracer, leftHand);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-0.34, 0.48, 0);
  const rightShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.108, 10, 8), armorMat);
  const rightUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.28, 12), skinMat);
  rightUpper.position.y = -0.15;
  const rightElbow = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), skinMat);
  rightElbow.position.y = -0.28;

  const rightForearmPivot = new THREE.Group();
  rightForearmPivot.position.set(0, -0.28, 0);
  const rightFore = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.26, 12), skinMat);
  rightFore.position.y = -0.13;
  const rightBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.068, 0.14, 12), armorMat);
  rightBracer.position.y = -0.14;
  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 8), skinMat);
  rightHand.position.y = -0.27;

  const tpsToolMount = new THREE.Group();
  tpsToolMount.position.set(-0.02, -0.27, 0.08);
  tpsToolMount.rotation.set(Math.PI * 0.42, 0, -0.1);
  rightForearmPivot.add(rightFore, rightBracer, rightHand, tpsToolMount);
  rightArmPivot.add(rightShoulder, rightUpper, rightElbow, rightForearmPivot);

  const shoulderPetMount = new THREE.Group();
  shoulderPetMount.position.set(0.32, 0.62, 0.02);

  upperBodyPivot.add(leftArmPivot, rightArmPivot, shoulderPetMount);
  avatar.add(upperBodyPivot);

  avatar.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj !== blobShadow) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    avatar,
    upperBodyPivot,
    headGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    rightForearmPivot,
    tpsToolMount,
    shoulderPetMount,
    blobShadow,
  };
}

// ============================================================================
// HỆ THỐNG 12 KHUNG HÌNH THỂ 3D TÁI SỬ DỤNG (BODY ARCHETYPES) CHO 60+ LOÀI
// ============================================================================

function makeSculptedSaddle(
  width: number,
  length: number,
  seatY: number,
  strapRadius: number
): THREE.Group {
  const leatherMat = makeMat(0x6b3e26, 'leather', 0.9);
  const strapMat = makeMat(0xd4a373, 'leather', 0.92);
  const saddle = new THREE.Group();

  const seat = new THREE.Mesh(new THREE.IcosahedronGeometry(width * 0.55, 1), leatherMat);
  seat.scale.set(1.05, 0.22, length / width);
  seat.position.set(0, seatY, 0);

  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.18, width * 0.24, 0.24, 6), strapMat);
  pommel.position.set(0, seatY + 0.14, length * 0.34);

  const cantle = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.34, width * 0.42, 0.26, 6), strapMat);
  cantle.scale.set(1, 1, 0.45);
  cantle.position.set(0, seatY + 0.15, -length * 0.36);

  const girth = new THREE.Mesh(new THREE.TorusGeometry(strapRadius, 0.06, 5, 12), strapMat);
  girth.position.set(0, seatY - strapRadius * 0.72, 0);

  saddle.add(seat, pommel, cantle, girth);
  saddle.visible = false;
  return saddle;
}

function buildTaperedTail(
  segments: number,
  startR: number,
  totalLen: number,
  mat: THREE.Material,
  endTip?: THREE.Object3D
): THREE.Group {
  const pivot = new THREE.Group();
  const segLen = totalLen / segments;
  for (let i = 0; i < segments; i++) {
    const r0 = startR * (1 - i / segments);
    const r1 = Math.max(0.03, startR * (1 - (i + 1) / segments));
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, segLen * 1.08, 6), mat);
    seg.rotation.x = -Math.PI / 2;
    seg.position.z = -(i + 0.5) * segLen;
    pivot.add(seg);
  }
  if (endTip) {
    endTip.position.z = -totalLen;
    pivot.add(endTip);
  }
  return pivot;
}

function buildArticulatedWings(
  innerSpan: number,
  outerSpan: number,
  chord: number,
  innerMat: THREE.Material,
  tipMat: THREE.Material,
  attachX: number,
  attachY: number,
  attachZ: number,
  extraRearPair = false
): { wings: [THREE.Group, THREE.Group]; outerWings: [THREE.Group, THREE.Group] } {
  const buildSide = (side: 1 | -1) => {
    const root = new THREE.Group();
    root.position.set(side * attachX, attachY, attachZ);

    const innerMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(chord * 0.34, chord * 0.48, innerSpan, 5),
      innerMat
    );
    innerMesh.scale.set(0.18, 1, 1.38);
    innerMesh.rotation.z = (side * -Math.PI) / 2;
    innerMesh.position.set(side * (innerSpan * 0.5), 0, -0.06);
    root.add(innerMesh);

    const outer = new THREE.Group();
    outer.position.set(side * innerSpan, 0, -0.08);
    const outerMesh = new THREE.Mesh(new THREE.ConeGeometry(chord * 0.4, outerSpan, 5), tipMat);
    outerMesh.scale.set(0.16, 1, 1.32);
    outerMesh.rotation.z = (side * -Math.PI) / 2;
    outerMesh.position.set(side * (outerSpan * 0.5), 0, -0.1);
    outer.add(outerMesh);
    root.add(outer);

    // Đôi cánh thứ 2 (tổng 4 cánh cho Xeranox & Rhyniognatha!) gắn đồng bộ nhịp vỗ
    if (extraRearPair) {
      const rearInner = new THREE.Mesh(
        new THREE.CylinderGeometry(chord * 0.25, chord * 0.36, innerSpan * 0.82, 5),
        tipMat
      );
      rearInner.scale.set(0.14, 1, 1.25);
      rearInner.rotation.z = (side * -Math.PI) / 2;
      rearInner.rotation.y = side * 0.22;
      rearInner.position.set(side * (innerSpan * 0.42), -0.1, -chord * 0.72);

      const rearTip = new THREE.Mesh(
        new THREE.ConeGeometry(chord * 0.3, outerSpan * 0.78, 5),
        innerMat
      );
      rearTip.scale.set(0.14, 1, 1.2);
      rearTip.rotation.z = (side * -Math.PI) / 2;
      rearTip.position.set(side * (innerSpan * 0.8 + outerSpan * 0.35), -0.14, -chord * 0.92);
      root.add(rearInner, rearTip);
    }

    return { root, outer };
  };

  const L = buildSide(1);
  const R = buildSide(-1);
  return {
    wings: [L.root, R.root],
    outerWings: [L.outer, R.outer],
  };
}

function isDescendant(child: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = child;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
}

function buildDinoHeadUnit(
  primaryMat: THREE.Material,
  secondaryMat: THREE.Material,
  accentMat: THREE.Material,
  eyeColor: number,
  acc: NonNullable<CreatureConfig['accessories']>,
  headScale = 1,
  isHerbivore = false
): THREE.Group {
  const unit = new THREE.Group();
  unit.scale.setScalar(headScale);

  const isCroc = Boolean(acc.crocSnout);

  const cranium = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), primaryMat);
  cranium.scale.set(isCroc ? 0.72 : 0.85, isCroc ? 0.68 : 0.88, isCroc ? 1.25 : 1.18);
  cranium.position.set(0, 0.14, 0.26);

  const snoutLen = isCroc ? 1.48 : isHerbivore ? 0.68 : 0.74;
  const snout = new THREE.Mesh(
    new THREE.CylinderGeometry(
      isCroc ? 0.11 : isHerbivore ? 0.15 : 0.22,
      isCroc ? 0.24 : 0.32,
      snoutLen,
      6
    ),
    primaryMat
  );
  snout.rotation.x = Math.PI / 2;
  snout.scale.set(isCroc ? 0.78 : isHerbivore ? 1.02 : 0.95, 1, isCroc ? 0.58 : 0.78);
  snout.position.set(0, isCroc ? 0.09 : 0.1, isCroc ? 1.12 : 0.78);

  const jawLen = isCroc ? 1.38 : 0.6;
  const jaw = new THREE.Mesh(
    new THREE.CylinderGeometry(isCroc ? 0.09 : 0.16, isCroc ? 0.2 : 0.24, jawLen, 6),
    secondaryMat
  );
  jaw.rotation.x = Math.PI / 2 + 0.07;
  jaw.scale.set(isCroc ? 0.74 : 0.88, 1, isCroc ? 0.45 : 0.56);
  jaw.position.set(0, -0.07, isCroc ? 1.06 : 0.72);

  const eyeL = createExpressiveEye(eyeColor, 0.072);
  eyeL.position.set(isCroc ? 0.24 : 0.28, 0.24, 0.42);
  const eyeR = createExpressiveEye(eyeColor, 0.072);
  eyeR.position.set(isCroc ? -0.24 : -0.28, 0.24, 0.42);

  unit.add(cranium, snout, jaw, eyeL, eyeR);

  if (isCroc) {
    // Sống mũi hẹp đặc trưng Spinosaurus / Baryonyx + hàm răng nanh dài kiểu cá sấu
    const nasalCrest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 4), accentMat);
    nasalCrest.scale.set(0.35, 1, 1.3);
    nasalCrest.position.set(0, 0.32, 0.62);
    nasalCrest.rotation.x = -0.25;
    unit.add(nasalCrest);

    for (const sx of [-0.11, 0.11]) {
      for (const tz of [0.72, 0.98, 1.24, 1.5]) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.13, 4), accentMat);
        tooth.rotation.x = Math.PI;
        tooth.position.set(sx, -0.01, tz);
        unit.add(tooth);
      }
    }
  } else if (!isHerbivore) {
    for (const sx of [-0.14, 0.14]) {
      for (const tz of [0.68, 0.92]) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 4), accentMat);
        tooth.rotation.x = Math.PI;
        tooth.position.set(sx, -0.02, tz);
        unit.add(tooth);
      }
    }
  }

  if (acc.horns) {
    for (const sx of [-0.22, 0.22]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.52, 5), accentMat);
      horn.position.set(sx, 0.46, 0.18);
      horn.rotation.set(-0.55, 0, sx > 0 ? -0.32 : 0.32);
      unit.add(horn);
    }
  }

  if (acc.crest) {
    if (isHerbivore) {
      // Mào ống cong dài đặc trưng của Parasaur
      const paraCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.14, 1.22, 6), accentMat);
      paraCrest.scale.set(0.55, 1, 1.05);
      paraCrest.rotation.x = -1.18;
      paraCrest.position.set(0, 0.52, -0.32);
      unit.add(paraCrest);
    } else {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.78, 5), accentMat);
      crest.scale.set(0.45, 1, 1);
      crest.rotation.x = -1.15;
      crest.position.set(0, 0.4, -0.15);
      unit.add(crest);
    }
  }

  if (acc.frill) {
    const frill = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.54, 0.08, 8), accentMat);
    frill.rotation.x = Math.PI / 2 - 0.18;
    frill.position.set(0, 0.18, 0.02);
    unit.add(frill);
  }

  return unit;
}

/**
 * 12 Khung Hình Thể 3D Stylized Low-Poly tái sử dụng cho toàn bộ 60+ sinh vật,
 * chuẩn hóa tự động qua `THREE.Box3` theo `scaleAxis` ('height' | 'length') & `targetSize`.
 */
function buildArchetypeRig(config: CreatureConfig): DinoMeshRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const legs: THREE.Group[] = [];

  const pattern: SkinPattern = config.skinPattern ?? 'scales';
  const acc = config.accessories ?? {};
  const primaryMat = makeMat(config.primaryColor, pattern, 0.9);
  const secondaryMat = makeMat(config.secondaryColor, pattern, 0.92);
  const accentMat = makeMat(
    config.accentColor,
    config.emissiveColor ? 'plain' : 'leather',
    config.emissiveColor ? 0.75 : 0.88,
    config.emissiveColor,
    config.emissiveColor ? 0.42 : 0
  );
  const glowMat = config.emissiveColor
    ? makeMat(config.emissiveColor, 'plain', 0.45, config.emissiveColor, 1.1)
    : accentMat;
  const eyeColor = config.emissiveColor ?? (config.diet === 'herbivore' ? 0xfef08a : 0xfbbf24);

  let tailPivot: THREE.Group | undefined;
  let headPivot: THREE.Group | undefined;
  let wings: [THREE.Group, THREE.Group] | undefined;
  let outerWings: [THREE.Group, THREE.Group] | undefined;
  let saddleMesh: THREE.Group | undefined;
  let saddleSeatRawY = 0.7;
  let saddleSeatRawZ = 0.0;

  // --------------------------------------------------------------------------
  // 1. THEROPOD (Rex, Giga, Carcha, Spino, Baryonyx, Carno, Allo, Raptor, Theri, Yuty, Parasaur, Cerberax...)
  // --------------------------------------------------------------------------
  if (config.archetype === 'theropod') {
    const isHerbivore = config.diet === 'herbivore';
    const isSpino = Boolean(acc.quadrupedStance && acc.sail);
    const isTheri = Boolean(isHerbivore && acc.claws);

    if (isSpino) {
      // SPINOSAURUS: Dáng bán 2 chân / 4 chân thấp, mõm dài hẹp kiểu cá sấu & VÂY BUỒM BÁN NGUYỆT LỚN
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 2.75, 7), primaryMat);
      torso.rotation.x = Math.PI / 2 - 0.04;
      torso.scale.set(0.92, 1, 1.05);
      bodyPivot.add(torso);

      const belly = new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 1), secondaryMat);
      belly.scale.set(0.88, 0.72, 1.95);
      belly.position.set(0, -0.2, 0.05);
      bodyPivot.add(belly);

      // Vây buồm hình bán nguyệt lớn nổi bật dọc toàn bộ sống lưng
      const sailSpineCount = 11;
      for (let i = 0; i < sailSpineCount; i++) {
        const t = i / (sailSpineCount - 1);
        const arch = Math.sin(t * Math.PI);
        const h = 0.45 + Math.pow(arch, 0.72) * 1.85;
        const zPos = 1.02 - t * 2.15;

        const web = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, h, 0.28),
          i % 2 === 0 ? accentMat : secondaryMat
        );
        web.position.set(0, 0.45 + h * 0.48, zPos);
        bodyPivot.add(web);

        const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, h + 0.14, 5), accentMat);
        rib.position.set(0, 0.45 + h * 0.5, zPos);
        bodyPivot.add(rib);
      }

      tailPivot = buildTaperedTail(5, 0.44, 2.95, primaryMat);
      // Vây chèo đuôi bơi cho Spinosaurus
      const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 1.85), accentMat);
      tailFin.position.set(0, 0.16, -1.65);
      tailPivot.add(tailFin);
      tailPivot.position.set(0, 0.02, -1.28);
      bodyPivot.add(tailPivot);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.36, 1.28);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 1.05, 7), primaryMat);
      neck.position.set(0, 0.28, 0.35);
      neck.rotation.x = 0.72;
      const hUnit = buildDinoHeadUnit(primaryMat, secondaryMat, accentMat, eyeColor, acc, 0.96, false);
      hUnit.position.set(0, 0.56, 0.62);
      headPivot.add(neck, hUnit);
      bodyPivot.add(headPivot);

      // 4 chân chạm đất vững chãi (2 chân trước có vuốt + 2 chân sau cơ bắp)
      for (const sx of [-0.52, 0.52]) {
        const frontLeg = new THREE.Group();
        frontLeg.position.set(sx, -0.14, 0.88);
        const fUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.68, 6), primaryMat);
        fUpper.position.set(0, -0.32, 0.05);
        const fLower = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.64, 6), secondaryMat);
        fLower.position.set(0, -0.88, 0.12);
        const fPaw = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 4), accentMat);
        fPaw.rotation.x = Math.PI / 2;
        fPaw.scale.set(1, 1, 0.38);
        fPaw.position.set(0, -1.18, 0.26);
        frontLeg.add(fUpper, fLower, fPaw);
        bodyPivot.add(frontLeg);
        legs.push(frontLeg);
      }
      for (const sx of [-0.56, 0.56]) {
        const backLeg = new THREE.Group();
        backLeg.position.set(sx, -0.12, -0.68);
        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.72, 7), primaryMat);
        thigh.position.set(0, -0.34, -0.04);
        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.68, 6), secondaryMat);
        shin.position.set(0, -0.9, 0.04);
        const foot = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.48, 4), accentMat);
        foot.rotation.x = Math.PI / 2;
        foot.scale.set(1, 1, 0.36);
        foot.position.set(0, -1.2, 0.2);
        backLeg.add(thigh, shin, foot);
        bodyPivot.add(backLeg);
        legs.push(backLeg);
      }

      // Yên ngồi đặt ở phần vai trước vây buồm để người chơi không chìm vào vây
      saddleSeatRawY = 0.68;
      saddleSeatRawZ = 0.96;
      saddleMesh = makeSculptedSaddle(0.86, 0.85, saddleSeatRawY, 0.66);
      saddleMesh.position.z = saddleSeatRawZ;
    } else if (isTheri) {
      // THERIZINOSAURUS: Dáng 2 chân đứng thẳng, thân bầu lông vũ + 3 MÓNG VUỐT TAY TRƯỚC RẤT DÀI
      const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(0.88, 1), primaryMat);
      torso.scale.set(0.96, 1.24, 1.05);
      torso.position.set(0, 0.18, -0.05);
      torso.rotation.x = 0.28;
      bodyPivot.add(torso);

      const chestPlume = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 1), secondaryMat);
      chestPlume.scale.set(0.92, 1.02, 0.88);
      chestPlume.position.set(0, 0.52, 0.38);
      bodyPivot.add(chestPlume);

      tailPivot = buildTaperedTail(4, 0.38, 1.85, primaryMat);
      tailPivot.position.set(0, -0.32, -0.78);
      bodyPivot.add(tailPivot);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 1.05, 0.42);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 1.15, 7), primaryMat);
      neck.position.set(0, 0.48, 0.14);
      neck.rotation.x = 0.18;
      const hUnit = buildDinoHeadUnit(primaryMat, secondaryMat, accentMat, eyeColor, acc, 0.72, true);
      hUnit.position.set(0, 1.02, 0.22);
      headPivot.add(neck, hUnit);
      bodyPivot.add(headPivot);

      // 2 chân sau vạm vỡ đứng thẳng
      for (const sx of [-0.54, 0.54]) {
        const legPivot = new THREE.Group();
        legPivot.position.set(sx, -0.42, -0.08);
        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.78, 7), primaryMat);
        thigh.position.set(0, -0.36, 0);
        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.72, 6), secondaryMat);
        shin.position.set(0, -0.98, 0.04);
        const foot = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.52, 4), accentMat);
        foot.rotation.x = Math.PI / 2;
        foot.scale.set(1, 1, 0.36);
        foot.position.set(0, -1.34, 0.18);
        legPivot.add(thigh, shin, foot);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }

      // 2 tay trước dài + 3 MÓNG VUỐT LƯỠI HÁI RẤT DÀI mỗi tay!
      for (const sx of [-0.66, 0.66]) {
        const armGroup = new THREE.Group();
        armGroup.position.set(sx, 0.55, 0.42);
        const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.78, 6), primaryMat);
        upperArm.position.set(sx > 0 ? 0.12 : -0.12, -0.32, 0.22);
        upperArm.rotation.x = 0.68;
        const foreArm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.72, 6), secondaryMat);
        foreArm.position.set(sx > 0 ? 0.18 : -0.18, -0.68, 0.62);
        foreArm.rotation.x = 1.05;
        armGroup.add(upperArm, foreArm);

        // 3 móng vuốt lưỡi hái dài nổi bật
        for (let c = -1; c <= 1; c++) {
          const clawLen = c === 0 ? 1.42 : 1.24;
          const claw = new THREE.Mesh(new THREE.ConeGeometry(0.058, clawLen, 4), accentMat);
          claw.scale.set(0.55, 1, 1.3);
          claw.position.set(
            (sx > 0 ? 0.18 : -0.18) + c * 0.12,
            -0.96 - (c === 0 ? 0.06 : 0),
            1.28
          );
          claw.rotation.x = Math.PI * 0.64;
          claw.rotation.z = c * -0.12;
          armGroup.add(claw);
        }
        bodyPivot.add(armGroup);
      }

      saddleSeatRawY = 1.08;
      saddleSeatRawZ = 0.05;
      saddleMesh = makeSculptedSaddle(0.92, 0.92, saddleSeatRawY, 0.78);
      saddleMesh.position.z = saddleSeatRawZ;
    } else {
      // THEROPOD 2 CHÂN TIÊU CHUẨN (Rex, Giga, Carcha, Allo, Carno, Raptor, Baryonyx, Parasaur, Yuty, Cerberax...)
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 2.15, 7), primaryMat);
      torso.rotation.x = Math.PI / 2 - 0.1;
      torso.scale.set(0.95, 1, 1.1);
      bodyPivot.add(torso);

      const belly = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 1), secondaryMat);
      belly.scale.set(0.92, 0.78, 1.65);
      belly.position.set(0, -0.22, 0.05);
      bodyPivot.add(belly);

      if (acc.sail) {
        // Sống lưng cao (Acrocanthosaurus)
        const sailCount = 7;
        for (let i = 0; i < sailCount; i++) {
          const t = i / (sailCount - 1);
          const h = 0.45 + Math.sin(t * Math.PI) * 0.72;
          const fin = new THREE.Mesh(new THREE.ConeGeometry(0.22, h, 4), accentMat);
          fin.scale.set(0.32, 1, 1.05);
          fin.position.set(0, 0.56 + h * 0.36, 0.75 - i * 0.28);
          bodyPivot.add(fin);
        }
      }

      if (acc.spikes) {
        for (let i = 0; i < 6; i++) {
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 4), accentMat);
          sp.position.set(0, 0.68 - i * 0.04, 0.65 - i * 0.3);
          sp.rotation.x = -0.25;
          bodyPivot.add(sp);
        }
      }

      if (acc.furMane) {
        const mane = new THREE.Mesh(new THREE.IcosahedronGeometry(0.68, 1), secondaryMat);
        mane.scale.set(1.05, 0.92, 1.1);
        mane.position.set(0, 0.35, 0.82);
        bodyPivot.add(mane);
      }

      tailPivot = buildTaperedTail(4, 0.44, 2.35, primaryMat);
      tailPivot.position.set(0, 0.08, -0.98);
      bodyPivot.add(tailPivot);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.48, 0.95);

      const headCount = acc.heads ?? 1;
      if (headCount === 3) {
        // Cerberax 3 đầu riêng biệt Lửa / Sét / Độc!
        const triColors = [0xff4500, 0x38bdf8, 0x4ade80];
        const offsets: Array<[number, number, number]> = [
          [-0.72, 0.12, -0.42],
          [0, 0.34, 0],
          [0.72, 0.12, 0.42],
        ];
        offsets.forEach(([ox, oy, yaw], idx) => {
          const sub = new THREE.Group();
          sub.position.set(ox, oy, 0);
          sub.rotation.y = yaw;
          const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.05, 6), primaryMat);
          neck.position.set(0, 0.32, 0.26);
          neck.rotation.x = 0.46;
          const headGlowMat = makeMat(triColors[idx], 'plain', 0.45, triColors[idx], 1.05);
          const hUnit = buildDinoHeadUnit(
            primaryMat,
            secondaryMat,
            headGlowMat,
            triColors[idx],
            acc,
            0.88,
            false
          );
          hUnit.position.set(0, 0.68, 0.42);
          sub.add(neck, hUnit);
          headPivot!.add(sub);
        });
      } else {
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.95, 7), primaryMat);
        neck.position.set(0, 0.35, 0.22);
        neck.rotation.x = 0.42;
        const hUnit = buildDinoHeadUnit(
          primaryMat,
          secondaryMat,
          accentMat,
          eyeColor,
          acc,
          1.05,
          isHerbivore
        );
        hUnit.position.set(0, 0.68, 0.34);
        headPivot.add(neck, hUnit);
      }
      bodyPivot.add(headPivot);

      for (const sx of [-0.52, 0.52]) {
        const legPivot = new THREE.Group();
        legPivot.position.set(sx, -0.18, -0.12);
        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.82, 7), primaryMat);
        thigh.position.set(0, -0.38, -0.05);
        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.78, 6), secondaryMat);
        shin.position.set(0, -1.04, 0.05);
        const foot = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.52, 4), accentMat);
        foot.rotation.x = Math.PI / 2;
        foot.scale.set(1, 1, 0.36);
        foot.position.set(0, -1.42, 0.22);
        legPivot.add(thigh, shin, foot);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }

      for (const sx of [-0.52, 0.52]) {
        const armLen = acc.claws ? 0.88 : 0.46;
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, armLen, 6), secondaryMat);
        arm.position.set(sx, -0.05, 0.78);
        arm.rotation.x = 0.65;
        bodyPivot.add(arm);
        if (acc.claws) {
          for (let c = -1; c <= 1; c++) {
            const claw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.56, 4), accentMat);
            claw.position.set(sx + c * 0.08, -0.4, 1.12);
            claw.rotation.x = Math.PI * 0.68;
            bodyPivot.add(claw);
          }
        }
      }

      saddleSeatRawY = 0.68;
      saddleSeatRawZ = 0.06;
      saddleMesh = makeSculptedSaddle(0.95, 1.05, saddleSeatRawY, 0.72);
      saddleMesh.position.z = saddleSeatRawZ;
    }
  }

  // --------------------------------------------------------------------------
  // 2. QUADRUPED_ARMORED (Trike, Stego, Anky, Doed, Woolly Rhino, Boaratos, Magmasaur, Bison, Daeodon)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'quadruped_armored') {
    const isAnky = Boolean(acc.tailClub && acc.spikes);
    const isStego = Boolean(acc.stegoPlates);

    const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), primaryMat);
    if (isAnky) {
      // Ankylosaurus thân dẹt bè rộng chắc nịch
      torso.scale.set(1.42, 0.56, 1.44);
    } else if (isStego) {
      // Stegosaurus lưng vồng cao ở giữa
      torso.scale.set(0.96, 0.96, 1.48);
    } else {
      torso.scale.set(1.08, 0.88, 1.38);
    }
    bodyPivot.add(torso);

    const carapace = new THREE.Mesh(new THREE.IcosahedronGeometry(0.88, 1), secondaryMat);
    if (isAnky) {
      carapace.scale.set(1.46, 0.42, 1.38);
      carapace.position.y = 0.22;
    } else if (isStego) {
      carapace.scale.set(0.88, 0.62, 1.32);
      carapace.position.y = 0.36;
    } else {
      carapace.scale.set(1.1, 0.55, 1.32);
      carapace.position.y = 0.32;
    }
    bodyPivot.add(carapace);

    if (isStego) {
      // STEGOSAURUS: 2 hàng vây giáp HÌNH THOI (diamond plates) so le dọc sống lưng!
      const plateCount = 6;
      for (let i = 0; i < plateCount; i++) {
        const t = i / (plateCount - 1);
        const arch = Math.sin(t * Math.PI);
        const hScale = 0.52 + arch * 0.72;
        const zBase = 0.96 - i * 0.38;
        for (const side of [-1, 1]) {
          const plate = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), accentMat);
          plate.scale.set(0.18, hScale * 1.45, 0.82);
          plate.position.set(
            side * 0.22,
            0.74 + arch * 0.32,
            zBase + (side > 0 ? 0.08 : -0.08)
          );
          plate.rotation.z = side * -0.14;
          bodyPivot.add(plate);
        }
      }
    } else if (isAnky) {
      // ANKYLOSAURUS: Hàng gai nhọn lớn chìa ngang 2 bên hông + gai giáp lưng
      for (let i = 0; i < 6; i++) {
        const zPos = 0.85 - i * 0.34;
        for (const side of [-1, 1]) {
          const sideSpike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.58, 4), accentMat);
          sideSpike.position.set(side * 1.28, 0.14, zPos);
          sideSpike.rotation.z = side * -1.28;
          sideSpike.rotation.y = side * -0.18;
          bodyPivot.add(sideSpike);
        }
        // Gai giáp trên mai
        for (const sx of [-0.52, 0, 0.52]) {
          const dorsalStud = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), accentMat);
          dorsalStud.position.set(sx, sx === 0 ? 0.58 : 0.46, zPos);
          bodyPivot.add(dorsalStud);
        }
      }
    } else if (acc.spikes) {
      for (let i = 0; i < 5; i++) {
        for (const sx of [-0.62, 0, 0.62]) {
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 4), glowMat);
          sp.position.set(sx, sx === 0 ? 0.78 : 0.42, 0.68 - i * 0.34);
          sp.rotation.z = sx > 0 ? -0.5 : sx < 0 ? 0.5 : 0;
          bodyPivot.add(sp);
        }
      }
    }

    if (acc.furMane) {
      const hump = new THREE.Mesh(new THREE.IcosahedronGeometry(0.78, 1), secondaryMat);
      hump.scale.set(1.12, 1.05, 0.92);
      hump.position.set(0, 0.38, 0.64);
      bodyPivot.add(hump);
    }

    let tailTipObj: THREE.Object3D | undefined;
    if (acc.tailClub) {
      // Chùy tròn lớn 2 múi đặc trưng ở chóp đuôi Ankylosaurus & Doedicurus
      const clubGroup = new THREE.Group();
      const core = new THREE.Mesh(new THREE.DodecahedronGeometry(isAnky ? 0.42 : 0.36, 0), accentMat);
      clubGroup.add(core);
      if (isAnky) {
        for (const sx of [-0.26, 0.26]) {
          const lobe = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), secondaryMat);
          lobe.position.set(sx, 0, -0.06);
          clubGroup.add(lobe);
        }
      }
      tailTipObj = clubGroup;
    } else if (acc.tailSpikes) {
      // STEGOSAURUS: 4 gai đuôi nhọn sắc (Thagomizer)
      const thagomizer = new THREE.Group();
      for (const tz of [0.18, -0.14]) {
        for (const side of [-1, 1]) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.72, 4), accentMat);
          spike.position.set(side * 0.32, 0.14, tz);
          spike.rotation.z = side * -1.1;
          spike.rotation.x = -0.22;
          thagomizer.add(spike);
        }
      }
      tailTipObj = thagomizer;
    }

    const tailLen = isAnky ? 1.55 : isStego ? 1.5 : 1.18;
    tailPivot = buildTaperedTail(3, 0.28, tailLen, primaryMat, tailTipObj);
    tailPivot.position.set(0, 0.02, -1.18);
    bodyPivot.add(tailPivot);

    headPivot = new THREE.Group();
    headPivot.position.set(0, isAnky ? 0.06 : 0.18, 1.14);
    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(isStego ? 0.32 : 0.46, 1), primaryMat);
    skull.scale.set(isAnky ? 1.25 : 1.05, isAnky ? 0.68 : 0.85, isStego ? 1.38 : 1.25);
    skull.position.set(0, 0.04, 0.34);
    const eyeL = createExpressiveEye(eyeColor, isStego ? 0.05 : 0.068);
    eyeL.position.set(isStego ? 0.24 : 0.34, 0.14, 0.46);
    const eyeR = createExpressiveEye(eyeColor, isStego ? 0.05 : 0.068);
    eyeR.position.set(isStego ? -0.24 : -0.34, 0.14, 0.46);
    headPivot.add(skull, eyeL, eyeR);

    if (acc.frill) {
      // TRICERATOPS: Diềm cổ tròn lớn nổi bật có viền gai xương quanh mép
      const frill = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.82, 0.14, 11), secondaryMat);
      frill.rotation.x = Math.PI / 2 - 0.36;
      frill.position.set(0, 0.44, 0.04);
      headPivot.add(frill);

      for (let k = 0; k < 9; k++) {
        const angle = -Math.PI * 0.44 + (k / 8) * Math.PI * 0.88;
        const knob = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 4), accentMat);
        knob.position.set(
          Math.sin(angle) * 0.96,
          0.44 + Math.cos(angle) * 0.82,
          0.04 - Math.cos(angle) * 0.28
        );
        knob.rotation.z = -angle;
        headPivot.add(knob);
      }
    }

    if (acc.bullHorns) {
      // Cặp sừng bò rừng uốn cong rộng sang 2 bên (Giant Bison)
      for (const side of [-1, 1]) {
        const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 0.44, 5), accentMat);
        h1.rotation.z = side * -1.25;
        h1.position.set(side * 0.48, 0.3, 0.3);
        const h2 = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.42, 5), accentMat);
        h2.rotation.z = side * -0.22;
        h2.position.set(side * 0.72, 0.54, 0.34);
        headPivot.add(h1, h2);
      }
    } else if (acc.horns) {
      if (acc.frill) {
        // TRICERATOPS: 2 sừng dài trên trán + 1 sừng ngắn trên mũi
        for (const sx of [-0.34, 0.34]) {
          const browHorn = new THREE.Mesh(new THREE.ConeGeometry(0.095, 1.15, 6), accentMat);
          browHorn.rotation.x = Math.PI / 2 - 0.16;
          browHorn.rotation.z = sx > 0 ? -0.1 : 0.1;
          browHorn.position.set(sx, 0.38, 0.88);
          headPivot.add(browHorn);
        }
        const noseHorn = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.46, 5), accentMat);
        noseHorn.rotation.x = Math.PI / 2 - 0.65;
        noseHorn.position.set(0, 0.24, 0.96);
        headPivot.add(noseHorn);
      } else if (isAnky) {
        // Ankylosaurus: 2 cặp sừng giáp ngắn vuốt ngược 2 bên đầu (KHÔNG có sừng tê giác)
        for (const side of [-1, 1]) {
          const browHorn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 4), accentMat);
          browHorn.position.set(side * 0.46, 0.22, 0.12);
          browHorn.rotation.set(-0.75, 0, side * -0.55);
          headPivot.add(browHorn);
        }
      } else {
        // Woolly Rhino: 1 sừng mũi lớn cong + 1 sừng sau nhỏ
        const mainHorn = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.96, 6), accentMat);
        mainHorn.rotation.x = Math.PI / 2 - 0.68;
        mainHorn.position.set(0, 0.4, 0.92);
        const rearHorn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.44, 5), accentMat);
        rearHorn.rotation.x = Math.PI / 2 - 0.85;
        rearHorn.position.set(0, 0.32, 0.62);
        headPivot.add(mainHorn, rearHorn);
      }
    }

    if (acc.tusks) {
      for (const sx of [-0.34, 0.34]) {
        const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.62, 5), accentMat);
        tusk.position.set(sx, 0.04, 0.78);
        tusk.rotation.set(0.68, 0, sx > 0 ? -0.45 : 0.45);
        headPivot.add(tusk);
      }
    }
    bodyPivot.add(headPivot);

    const legX = isAnky ? 0.92 : 0.72;
    const legH = isAnky ? 0.64 : 0.92;
    const legCoords: Array<[number, number]> = [
      [-legX, 0.68],
      [legX, 0.68],
      [-legX, -0.68],
      [legX, -0.68],
    ];
    for (const [lx, lz] of legCoords) {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, -0.22, lz);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, legH, 7), secondaryMat);
      col.position.y = -legH * 0.5;
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.16, 6), accentMat);
      hoof.position.y = -legH + 0.04;
      legPivot.add(col, hoof);
      bodyPivot.add(legPivot);
      legs.push(legPivot);
    }

    saddleSeatRawY = isAnky ? 0.58 : isStego ? 0.92 : 0.8;
    saddleSeatRawZ = 0.0;
    saddleMesh = makeSculptedSaddle(1.08, 0.96, saddleSeatRawY, 0.82);
  }

  // --------------------------------------------------------------------------
  // 3. SAUROPOD (Brontosaurus, Dreadnoughtus)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'sauropod') {
    const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(1.18, 1), primaryMat);
    torso.scale.set(1.05, 0.92, 1.65);
    bodyPivot.add(torso);

    tailPivot = buildTaperedTail(5, 0.46, 3.6, primaryMat);
    tailPivot.position.set(0, 0.05, -1.65);
    bodyPivot.add(tailPivot);

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.55, 1.48);
    let ny = 0;
    let nz = 0;
    for (let s = 0; s < 5; s++) {
      const r0 = THREE.MathUtils.lerp(0.42, 0.2, s / 5);
      const r1 = THREE.MathUtils.lerp(0.42, 0.17, (s + 1) / 5);
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 0.78, 7), primaryMat);
      seg.position.set(0, ny + 0.34, nz + 0.18);
      seg.rotation.x = 0.42;
      headPivot.add(seg);
      ny += 0.64;
      nz += 0.3;
    }
    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), primaryMat);
    skull.scale.set(0.85, 0.85, 1.45);
    skull.position.set(0, ny + 0.12, nz + 0.32);
    const eyeL = createExpressiveEye(eyeColor, 0.055);
    eyeL.position.set(0.22, ny + 0.18, nz + 0.42);
    const eyeR = createExpressiveEye(eyeColor, 0.055);
    eyeR.position.set(-0.22, ny + 0.18, nz + 0.42);
    headPivot.add(skull, eyeL, eyeR);
    bodyPivot.add(headPivot);

    if (acc.spikes) {
      for (let i = 0; i < 6; i++) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 4), accentMat);
        sp.position.set(0, 1.05, 1.0 - i * 0.44);
        bodyPivot.add(sp);
      }
    }

    for (const [lx, lz] of [
      [-0.86, 1.02],
      [0.86, 1.02],
      [-0.86, -1.02],
      [0.86, -1.02],
    ]) {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, -0.35, lz);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 1.75, 7), secondaryMat);
      pillar.position.y = -0.85;
      legPivot.add(pillar);
      bodyPivot.add(legPivot);
      legs.push(legPivot);
    }

    saddleSeatRawY = 1.05;
    saddleSeatRawZ = 0.05;
    saddleMesh = makeSculptedSaddle(1.22, 1.15, saddleSeatRawY, 1.02);
    saddleMesh.position.z = saddleSeatRawZ;
  }

  // --------------------------------------------------------------------------
  // 4. MAMMAL_PREDATOR (Elephant/Mammoth/Deinotherium, Castoroides, Bears, Wolves, Big Cats...)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'mammal_predator') {
    if (acc.trunk) {
      // MAMMOTH & DEINOTHERIUM: Dáng Voi Cổ đại (KHÔNG dùng dáng sói/gấu) — vòi dài, tai voi to, 2 ngà cong lớn, chân trụ!
      const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 1), primaryMat);
      torso.scale.set(1.06, 1.08, 1.38);
      bodyPivot.add(torso);

      const shoulderDome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), secondaryMat);
      shoulderDome.scale.set(1.02, 1.12, 0.92);
      shoulderDome.position.set(0, 0.46, 0.56);
      bodyPivot.add(shoulderDome);

      tailPivot = buildTaperedTail(2, 0.12, 0.85, secondaryMat);
      tailPivot.position.set(0, 0.08, -1.42);
      tailPivot.rotation.x = -0.7;
      bodyPivot.add(tailPivot);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.52, 1.24);
      const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.64, 1), primaryMat);
      skull.scale.set(0.96, 1.14, 1.02);
      skull.position.set(0, 0.28, 0.28);

      // Đôi tai voi rộng dẹt hai bên đầu
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.34, 0.09, 7), secondaryMat);
        ear.scale.set(1, 1, 1.25);
        ear.rotation.z = side * (Math.PI / 2 - 0.32);
        ear.rotation.y = side * -0.25;
        ear.position.set(side * 0.7, 0.28, 0.08);
        headPivot.add(ear);
      }

      const eyeL = createExpressiveEye(eyeColor, 0.072);
      eyeL.position.set(0.44, 0.34, 0.62);
      const eyeR = createExpressiveEye(eyeColor, 0.072);
      eyeR.position.set(-0.44, 0.34, 0.62);
      headPivot.add(skull, eyeL, eyeR);

      // Vòi voi dài 4 đốt cong mềm xuống đất
      const trunkCoords: Array<[number, number, number, number, number]> = [
        [0, -0.02, 0.88, 0.22, 0.58],
        [0, -0.46, 1.12, 0.17, 0.32],
        [0, -0.94, 1.2, 0.13, 0.05],
        [0, -1.36, 1.28, 0.09, -0.35],
      ];
      trunkCoords.forEach(([tx, ty, tz, r, rx]) => {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r, 0.56, 7), primaryMat);
        seg.position.set(tx, ty, tz);
        seg.rotation.x = rx;
        headPivot!.add(seg);
      });

      // 2 NGÀ CONG LỚN: Mammoth cong vút lên trước, Deinotherium cong ngược xuống dưới hàm
      for (const side of [-1, 1]) {
        if (acc.downwardTusks) {
          const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.72, 6), accentMat);
          t1.position.set(side * 0.34, -0.42, 0.72);
          t1.rotation.set(0.28, 0, side * -0.14);
          const t2 = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.82, 6), accentMat);
          t2.position.set(side * 0.38, -0.96, 0.48);
          t2.rotation.set(Math.PI + 0.55, 0, side * 0.12);
          headPivot.add(t1, t2);
        } else {
          const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.78, 6), accentMat);
          t1.position.set(side * 0.38, -0.18, 1.05);
          t1.rotation.set(Math.PI * 0.48, 0, side * -0.25);
          const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.12, 0.82, 6), accentMat);
          t2.position.set(side * 0.62, -0.02, 1.66);
          t2.rotation.set(Math.PI * 0.24, 0, side * -0.34);
          const t3 = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.78, 6), accentMat);
          t3.position.set(side * 0.76, 0.52, 1.98);
          t3.rotation.set(-0.22, 0, side * -0.18);
          headPivot.add(t1, t2, t3);
        }
      }
      bodyPivot.add(headPivot);

      // 4 chân trụ voi to khỏe thẳng đứng
      for (const [lx, lz] of [
        [-0.68, 0.74],
        [0.68, 0.74],
        [-0.64, -0.78],
        [0.64, -0.78],
      ]) {
        const legPivot = new THREE.Group();
        legPivot.position.set(lx, -0.35, lz);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 1.48, 8), secondaryMat);
        col.position.y = -0.74;
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.34, 0.2, 8), accentMat);
        pad.position.y = -1.42;
        legPivot.add(col, pad);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }

      saddleSeatRawY = 1.18;
      saddleSeatRawZ = 0.08;
      saddleMesh = makeSculptedSaddle(1.18, 1.1, saddleSeatRawY, 1.02);
      saddleMesh.position.z = saddleSeatRawZ;
    } else {
      const isBeaver = Boolean(acc.beaverTail);
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.5, 1.72, 7), primaryMat);
      torso.rotation.x = Math.PI / 2;
      torso.scale.set(isBeaver ? 1.24 : 1.08, 1, isBeaver ? 0.88 : 0.96);
      bodyPivot.add(torso);

      const chest = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), secondaryMat);
      chest.position.set(0, 0.06, 0.65);
      bodyPivot.add(chest);

      if (acc.furMane) {
        const mane = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 1), glowMat);
        mane.scale.set(1.05, 1.02, 0.82);
        mane.position.set(0, 0.22, 0.85);
        bodyPivot.add(mane);
      }

      if (acc.wings) {
        for (const sx of [-0.72, 0.72]) {
          const glideFlap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 1.25), accentMat);
          glideFlap.position.set(sx, 0.04, 0);
          glideFlap.rotation.z = sx > 0 ? -0.22 : 0.22;
          bodyPivot.add(glideFlap);
        }
      }

      if (isBeaver) {
        // Đuôi mái chèo dẹt rộng đặc trưng của Castoroides (Hải ly)
        tailPivot = new THREE.Group();
        tailPivot.position.set(0, -0.06, -0.92);
        const paddle = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.26, 1.18, 6), secondaryMat);
        paddle.rotation.x = Math.PI / 2;
        paddle.scale.set(1.25, 1, 0.22);
        paddle.position.set(0, -0.08, -0.58);
        tailPivot.add(paddle);
        bodyPivot.add(tailPivot);
      } else {
        tailPivot = buildTaperedTail(3, 0.22, 1.25, primaryMat);
        tailPivot.position.set(0, 0.12, -0.88);
        bodyPivot.add(tailPivot);
      }

      headPivot = new THREE.Group();
      headPivot.position.set(0, isBeaver ? 0.18 : 0.34, 0.95);
      const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 1), primaryMat);
      skull.scale.set(isBeaver ? 1.08 : 0.98, 0.92, 1.15);
      skull.position.set(0, 0.12, 0.28);
      const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.45, 6), secondaryMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, 0.04, 0.64);
      for (const sx of [-0.24, 0.24]) {
        const ear = isBeaver
          ? new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), primaryMat)
          : new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), primaryMat);
        ear.position.set(sx, isBeaver ? 0.42 : 0.46, 0.18);
        ear.rotation.z = sx > 0 ? -0.2 : 0.2;
        headPivot.add(ear);
      }
      if (isBeaver) {
        for (const sx of [-0.06, 0.06]) {
          const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.05), accentMat);
          tooth.position.set(sx, -0.1, 0.85);
          headPivot.add(tooth);
        }
      }
      const eyeL = createExpressiveEye(eyeColor, 0.062);
      eyeL.position.set(0.24, 0.22, 0.5);
      const eyeR = createExpressiveEye(eyeColor, 0.062);
      eyeR.position.set(-0.24, 0.22, 0.5);
      headPivot.add(skull, snout, eyeL, eyeR);

      if (acc.horns) {
        for (const sx of [-0.2, 0.2]) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.55, 4), glowMat);
          horn.position.set(sx, 0.52, 0.16);
          horn.rotation.x = -0.6;
          headPivot.add(horn);
        }
      }
      bodyPivot.add(headPivot);

      const legLen = isBeaver ? 0.56 : 0.84;
      for (const [lx, lz] of [
        [-0.46, 0.62],
        [0.46, 0.62],
        [-0.46, -0.62],
        [0.46, -0.62],
      ]) {
        const legPivot = new THREE.Group();
        legPivot.position.set(lx, -0.22, lz);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, legLen, 6), secondaryMat);
        leg.position.y = -legLen * 0.5;
        const paw = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), accentMat);
        paw.scale.set(1, 0.55, 1.35);
        paw.position.set(0, -legLen, 0.06);
        legPivot.add(leg, paw);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }

      saddleSeatRawY = 0.56;
      saddleSeatRawZ = 0.0;
      saddleMesh = makeSculptedSaddle(0.88, 0.92, saddleSeatRawY, 0.62);
    }
  }

  // --------------------------------------------------------------------------
  // 5. BIRD_FLYER (Argentavis, Snow Owl, Griffin)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'bird_flyer') {
    const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(0.76, 1), primaryMat);
    torso.scale.set(0.95, 0.84, 1.38);
    bodyPivot.add(torso);

    tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.02, -0.98);
    for (let i = -2; i <= 2; i++) {
      const feather = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.92, 4), secondaryMat);
      feather.scale.set(1, 1, 0.2);
      feather.rotation.x = -Math.PI / 2;
      feather.rotation.z = i * 0.2;
      feather.position.set(i * 0.16, 0, -0.44);
      tailPivot.add(feather);
    }
    bodyPivot.add(tailPivot);

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.32, 0.8);
    const ruff = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.44, 0.52, 7), secondaryMat);
    ruff.position.set(0, 0.18, 0.08);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), secondaryMat);
    head.scale.set(0.94, 0.9, 1.15);
    head.position.set(0, 0.52, 0.22);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 5), accentMat);
    beak.rotation.x = Math.PI / 2 + 0.38;
    beak.position.set(0, 0.44, 0.6);
    const eyeL = createExpressiveEye(eyeColor, 0.062);
    eyeL.position.set(0.21, 0.56, 0.34);
    const eyeR = createExpressiveEye(eyeColor, 0.062);
    eyeR.position.set(-0.21, 0.56, 0.34);
    headPivot.add(ruff, head, beak, eyeL, eyeR);
    bodyPivot.add(headPivot);

    const wingRig = buildArticulatedWings(1.45, 1.35, 1.0, primaryMat, secondaryMat, 0.62, 0.14, 0.08);
    wings = wingRig.wings;
    outerWings = wingRig.outerWings;
    bodyPivot.add(wings[0], wings[1]);

    for (const sx of [-0.32, 0.32]) {
      const legPivot = new THREE.Group();
      legPivot.position.set(sx, -0.44, 0.06);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.6, 6), accentMat);
      leg.position.y = -0.3;
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.26, 4), accentMat);
      talon.rotation.x = Math.PI / 2;
      talon.position.set(0, -0.6, 0.1);
      legPivot.add(leg, talon);
      bodyPivot.add(legPivot);
      legs.push(legPivot);
    }

    saddleSeatRawY = 0.66;
    saddleSeatRawZ = 0.05;
    saddleMesh = makeSculptedSaddle(0.96, 0.84, saddleSeatRawY, 0.72);
    saddleMesh.position.z = saddleSeatRawZ;
  }

  // --------------------------------------------------------------------------
  // 6. PTEROSAUR (Pteranodon, Quetzal, Tapejara, Desmodus, Rhyniognatha)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'pterosaur') {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.12, 7), primaryMat);
    torso.rotation.x = Math.PI / 2;
    torso.scale.set(1.05, 1, 0.86);
    bodyPivot.add(torso);

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.18, 0.56);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.52, 6), primaryMat);
    neck.rotation.x = 0.58;
    neck.position.set(0, 0.16, 0.18);
    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), primaryMat);
    skull.position.set(0, 0.38, 0.42);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.98, 5), accentMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.34, 1.02);
    const eyeL = createExpressiveEye(eyeColor, 0.05);
    eyeL.position.set(0.16, 0.42, 0.5);
    const eyeR = createExpressiveEye(eyeColor, 0.05);
    eyeR.position.set(-0.16, 0.42, 0.5);
    headPivot.add(neck, skull, beak, eyeL, eyeR);

    if (acc.crest) {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.95, 4), secondaryMat);
      crest.scale.set(0.35, 1, 1);
      crest.rotation.x = -1.25;
      crest.position.set(0, 0.52, -0.02);
      headPivot.add(crest);
    }
    bodyPivot.add(headPivot);

    const wingRig = buildArticulatedWings(
      1.12,
      1.04,
      0.86,
      secondaryMat,
      primaryMat,
      0.26,
      0.1,
      0.1,
      Boolean(acc.extraWings)
    );
    wings = wingRig.wings;
    outerWings = wingRig.outerWings;
    bodyPivot.add(wings[0], wings[1]);

    for (const sx of [-0.2, 0.2]) {
      const legPivot = new THREE.Group();
      legPivot.position.set(sx, -0.22, -0.26);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.58, 6), primaryMat);
      leg.position.y = -0.28;
      legPivot.add(leg);
      bodyPivot.add(legPivot);
      legs.push(legPivot);
    }

    saddleSeatRawY = 0.36;
    saddleSeatRawZ = 0.0;
    saddleMesh = makeSculptedSaddle(0.68, 0.72, saddleSeatRawY, 0.44);
  }

  // --------------------------------------------------------------------------
  // 7. DRAGON (Wyvern & 11 Rồng Dragontopia cưỡi được, hỗ trợ 2 đầu Khoron & 4 cánh Xeranox!)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'dragon') {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.76, 2.35, 7), primaryMat);
    torso.rotation.x = Math.PI / 2;
    torso.scale.set(1.02, 1, 0.94);
    bodyPivot.add(torso);

    const coreChest = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 1), glowMat);
    coreChest.scale.set(0.88, 0.65, 1.35);
    coreChest.position.set(0, -0.18, 0.45);
    bodyPivot.add(coreChest);

    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 4), glowMat);
      sp.position.set(0, 0.74 - i * 0.03, 0.75 - i * 0.34);
      sp.rotation.x = -0.35;
      bodyPivot.add(sp);
    }

    const tailTip = acc.tailClub
      ? new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), glowMat)
      : new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 4), glowMat);
    if (!acc.tailClub) {
      tailTip.rotation.x = -Math.PI / 2;
      tailTip.scale.set(1.2, 1, 0.28);
    }
    tailPivot = buildTaperedTail(5, 0.42, 3.1, primaryMat, tailTip);
    tailPivot.position.set(0, 0.05, -1.12);
    bodyPivot.add(tailPivot);

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.38, 1.05);

    const buildDragonHead = (ox: number, yaw: number, hScale: number) => {
      const hGroup = new THREE.Group();
      hGroup.position.set(ox, 0, 0);
      hGroup.rotation.y = yaw;
      const neck1 = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 0.92, 7), primaryMat);
      neck1.rotation.x = 0.55;
      neck1.position.set(0, 0.34, 0.32);
      const neck2 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.72, 7), secondaryMat);
      neck2.rotation.x = 0.25;
      neck2.position.set(0, 0.85, 0.56);
      const headUnit = buildDinoHeadUnit(
        primaryMat,
        secondaryMat,
        glowMat,
        eyeColor,
        { ...acc, horns: true },
        hScale,
        false
      );
      headUnit.position.set(0, 1.08, 0.56);
      hGroup.add(neck1, neck2, headUnit);
      return hGroup;
    };

    if (acc.heads === 2) {
      // KHORON: Rồng Song Đầu tách rõ 2 cổ & 2 đầu
      headPivot.add(buildDragonHead(-0.56, -0.28, 0.94), buildDragonHead(0.56, 0.28, 0.94));
    } else {
      headPivot.add(buildDragonHead(0, 0, 1.08));
    }
    bodyPivot.add(headPivot);

    // Đôi cánh Rồng lớn (4 cánh cho XERANOX!)
    const wingRig = buildArticulatedWings(
      1.95,
      1.85,
      1.28,
      secondaryMat,
      glowMat,
      0.56,
      0.34,
      0.22,
      Boolean(acc.extraWings)
    );
    wings = wingRig.wings;
    outerWings = wingRig.outerWings;
    bodyPivot.add(wings[0], wings[1]);

    for (const [lx, lz] of [
      [-0.58, 0.65],
      [0.58, 0.65],
      [-0.58, -0.68],
      [0.58, -0.68],
    ]) {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, -0.28, lz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 1.12, 6), secondaryMat);
      leg.position.y = -0.56;
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 4), accentMat);
      claw.rotation.x = Math.PI / 2;
      claw.position.set(0, -1.14, 0.14);
      legPivot.add(leg, claw);
      bodyPivot.add(legPivot);
      legs.push(legPivot);
    }

    saddleSeatRawY = 0.7;
    saddleSeatRawZ = 0.1;
    saddleMesh = makeSculptedSaddle(0.96, 1.05, saddleSeatRawY, 0.72);
    saddleMesh.position.z = saddleSeatRawZ;
  }

  // --------------------------------------------------------------------------
  // 8. AQUATIC_SHARK (Megalodon, Mosasaurus, Plesiosaur, Basilosaurus, Dunkleosteus, Helicoprion, Shastasaurus, Anglerfish)
  //    Bắt buộc thân cá thuôn dài nằm ngang, vây lưng & đuôi cá — KHÔNG có chân đi bộ!
  // --------------------------------------------------------------------------
  else if (config.archetype === 'aquatic_shark') {
    const isPlesio = config.id === 'plesiosaur';
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 2.55, 8), primaryMat);
    torso.rotation.x = Math.PI / 2;
    torso.scale.set(0.94, 1, 1.12);
    bodyPivot.add(torso);

    const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.34, 2.1, 7), secondaryMat);
    belly.rotation.x = Math.PI / 2;
    belly.position.set(0, -0.2, 0.05);
    bodyPivot.add(belly);

    if (!isPlesio) {
      const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.96, 4), primaryMat);
      dorsal.scale.set(0.3, 1, 1.15);
      dorsal.position.set(0, 0.8, -0.05);
      dorsal.rotation.x = -0.3;
      bodyPivot.add(dorsal);
    }

    // Vây ngực bơi ngang (và vây sau cho Plesiosaur/Mosasaurus)
    const finZList = isPlesio || config.id === 'mosasaurus' ? [0.52, -0.68] : [0.4];
    for (const fz of finZList) {
      for (const sx of [-0.62, 0.62]) {
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.08, 4), secondaryMat);
        fin.scale.set(0.22, 1, 1.1);
        fin.rotation.z = sx > 0 ? -1.25 : 1.25;
        fin.position.set(sx * 1.15, -0.18, fz);
        bodyPivot.add(fin);
      }
    }

    const tailFin = new THREE.Group();
    const topLobe = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.08, 4), primaryMat);
    topLobe.scale.set(0.26, 1, 1.1);
    topLobe.rotation.x = -0.42;
    topLobe.position.set(0, 0.36, -0.18);
    const botLobe = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.74, 4), secondaryMat);
    botLobe.scale.set(0.26, 1, 1.1);
    botLobe.rotation.x = Math.PI + 0.42;
    botLobe.position.set(0, -0.25, -0.14);
    tailFin.add(topLobe, botLobe);

    tailPivot = buildTaperedTail(3, 0.38, 1.55, primaryMat, tailFin);
    tailPivot.position.set(0, 0, -1.2);
    bodyPivot.add(tailPivot);

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.04, 1.2);
    if (isPlesio) {
      const longNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 1.8, 7), primaryMat);
      longNeck.rotation.x = Math.PI / 2 - 0.18;
      longNeck.position.set(0, 0.22, 0.78);
      const pHead = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), primaryMat);
      pHead.scale.set(0.88, 0.75, 1.45);
      pHead.position.set(0, 0.38, 1.72);
      const eyeL = createExpressiveEye(eyeColor, 0.06);
      eyeL.position.set(0.2, 0.44, 1.82);
      const eyeR = createExpressiveEye(eyeColor, 0.06);
      eyeR.position.set(-0.2, 0.44, 1.82);
      headPivot.add(longNeck, pHead, eyeL, eyeR);
    } else {
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.54, 1.18, 7), primaryMat);
      snout.rotation.x = Math.PI / 2;
      snout.scale.set(0.95, 1, 0.78);
      snout.position.set(0, 0.06, 0.54);
      const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.85, 6), secondaryMat);
      jaw.rotation.x = Math.PI / 2;
      jaw.position.set(0, -0.22, 0.42);
      const eyeL = createExpressiveEye(eyeColor, 0.075);
      eyeL.position.set(0.36, 0.14, 0.32);
      const eyeR = createExpressiveEye(eyeColor, 0.075);
      eyeR.position.set(-0.36, 0.14, 0.32);
      headPivot.add(snout, jaw, eyeL, eyeR);
    }

    if (acc.lureLight) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.85, 5), secondaryMat);
      stalk.position.set(0, 0.48, 0.65);
      stalk.rotation.x = 0.72;
      const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 1), glowMat);
      bulb.position.set(0, 0.72, 1.08);
      const lureLight = new THREE.PointLight(config.emissiveColor ?? 0x38bdf8, 2.2, 16);
      lureLight.position.copy(bulb.position);
      headPivot.add(stalk, bulb, lureLight);
    }
    bodyPivot.add(headPivot);

    saddleSeatRawY = 0.56;
    saddleSeatRawZ = 0.35;
    saddleMesh = makeSculptedSaddle(0.84, 0.88, saddleSeatRawY, 0.56);
    saddleMesh.position.z = saddleSeatRawZ;
  }

  // --------------------------------------------------------------------------
  // 9. AQUATIC_CEPHALOPOD (Tusoteuthis, Palaeoctopus)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'aquatic_cephalopod') {
    const mantle = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.4, 8), primaryMat);
    mantle.rotation.x = Math.PI / 2;
    mantle.position.z = 0.55;
    bodyPivot.add(mantle);

    for (const sx of [-0.68, 0.68]) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 4), secondaryMat);
      fin.scale.set(0.22, 1, 1.1);
      fin.rotation.z = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      fin.position.set(sx, 0, 1.15);
      bodyPivot.add(fin);
    }

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0, -0.55);
    const headDome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), secondaryMat);
    const eyeL = createExpressiveEye(eyeColor, 0.12);
    eyeL.position.set(0.45, 0.14, 0.15);
    const eyeR = createExpressiveEye(eyeColor, 0.12);
    eyeR.position.set(-0.45, 0.14, 0.15);
    headPivot.add(headDome, eyeL, eyeR);
    bodyPivot.add(headPivot);

    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -0.95);
    for (let t = 0; t < 8; t++) {
      const a = (t / 8) * Math.PI * 2;
      const tentPivot = new THREE.Group();
      tentPivot.position.set(Math.cos(a) * 0.36, Math.sin(a) * 0.32, 0);
      const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 1.25, 5), primaryMat);
      seg1.rotation.x = Math.PI / 2;
      seg1.position.z = -0.6;
      const seg2 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 1.15, 5), glowMat);
      seg2.rotation.x = -Math.PI / 2;
      seg2.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, -1.65);
      tentPivot.add(seg1, seg2);
      tailPivot.add(tentPivot);
      if (t < 4) legs.push(tentPivot);
    }
    bodyPivot.add(tailPivot);

    saddleSeatRawY = 0.65;
    saddleSeatRawZ = 0.3;
    saddleMesh = makeSculptedSaddle(0.86, 0.9, saddleSeatRawY, 0.68);
    saddleMesh.position.z = saddleSeatRawZ;
  }

  // --------------------------------------------------------------------------
  // 10. CROC_AMPHIBIAN (Deinosuchus, Sarco, Beelzebufo Frog, Karkinos Giant Crab)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'croc_amphibian') {
    if (acc.crabClaws) {
      // KARKINOS: Cua khổng lồ mai tròn rộng, 2 càng to giơ lên & 6 chân cua (KHÔNG có đuôi/mõm cá sấu)
      const carapace = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), primaryMat);
      carapace.scale.set(1.25, 0.64, 1.05);
      bodyPivot.add(carapace);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 4), accentMat);
        sp.position.set(Math.cos(a) * 0.88, 0.38, Math.sin(a) * 0.72);
        bodyPivot.add(sp);
      }

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.2, 0.88);
      for (const sx of [-0.32, 0.32]) {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.28, 5), secondaryMat);
        stalk.position.set(sx, 0.22, 0.08);
        const eye = createExpressiveEye(eyeColor, 0.085);
        eye.position.set(sx, 0.38, 0.12);
        headPivot.add(stalk, eye);
      }
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.92, 6), secondaryMat);
        arm.rotation.x = Math.PI / 2 - 0.32;
        arm.position.set(side * 0.85, 0.12, 0.28);
        const pincer = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), accentMat);
        pincer.scale.set(0.85, 0.68, 1.48);
        pincer.position.set(side * 1.05, 0.36, 0.88);
        headPivot.add(arm, pincer);
      }
      bodyPivot.add(headPivot);

      for (const side of [-1, 1]) {
        for (let l = 0; l < 3; l++) {
          const legPivot = new THREE.Group();
          legPivot.position.set(side * 0.92, -0.06, 0.42 - l * 0.46);
          const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.72, 5), secondaryMat);
          upper.position.set(side * 0.28, 0.02, 0);
          upper.rotation.z = side * -1.15;
          const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.88, 5), primaryMat);
          lower.position.set(side * 0.62, -0.38, 0);
          lower.rotation.z = side * 0.22;
          legPivot.add(upper, lower);
          bodyPivot.add(legPivot);
          if (l < 2) legs.push(legPivot);
        }
      }

      saddleSeatRawY = 0.64;
      saddleSeatRawZ = 0.0;
      saddleMesh = makeSculptedSaddle(0.95, 0.85, saddleSeatRawY, 0.65);
    } else if (acc.frogBody) {
      // BEELZEBUFO: Ếch khổng lồ thân bầu không đuôi + 2 chân sau bật nhảy mạnh
      const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(0.78, 1), primaryMat);
      torso.scale.set(1.18, 0.78, 1.24);
      bodyPivot.add(torso);

      const belly = new THREE.Mesh(new THREE.IcosahedronGeometry(0.68, 1), secondaryMat);
      belly.scale.set(1.12, 0.56, 1.1);
      belly.position.set(0, -0.22, 0.05);
      bodyPivot.add(belly);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.1, 0.72);
      const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 1), primaryMat);
      head.scale.set(1.26, 0.66, 0.95);
      head.position.set(0, 0.08, 0.24);
      const eyeL = createExpressiveEye(eyeColor, 0.11);
      eyeL.position.set(0.36, 0.34, 0.34);
      const eyeR = createExpressiveEye(eyeColor, 0.11);
      eyeR.position.set(-0.36, 0.34, 0.34);
      headPivot.add(head, eyeL, eyeR);
      bodyPivot.add(headPivot);

      for (const sx of [-0.62, 0.62]) {
        const fLeg = new THREE.Group();
        fLeg.position.set(sx, -0.2, 0.55);
        const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.55, 6), secondaryMat);
        limb.position.y = -0.26;
        fLeg.add(limb);
        bodyPivot.add(fLeg);
        legs.push(fLeg);
      }
      for (const sx of [-0.74, 0.74]) {
        const hLeg = new THREE.Group();
        hLeg.position.set(sx, -0.1, -0.42);
        const thigh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), primaryMat);
        thigh.scale.set(0.85, 0.92, 1.45);
        thigh.position.set(0, -0.1, 0.05);
        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.62, 6), secondaryMat);
        shin.position.set(0, -0.34, -0.12);
        hLeg.add(thigh, shin);
        bodyPivot.add(hLeg);
        legs.push(hLeg);
      }

      saddleSeatRawY = 0.64;
      saddleSeatRawZ = -0.06;
      saddleMesh = makeSculptedSaddle(0.85, 0.78, saddleSeatRawY, 0.58);
      saddleMesh.position.z = saddleSeatRawZ;
    } else {
      // SARCO & DEINOSUCHUS: Cá sấu thân dài dẹt + mõm dài có răng + đuôi dài
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.65, 2.25, 7), primaryMat);
      torso.rotation.x = Math.PI / 2;
      torso.scale.set(1.22, 1, 0.62);
      bodyPivot.add(torso);

      if (acc.spikes) {
        for (let i = 0; i < 6; i++) {
          for (const sx of [-0.26, 0.26]) {
            const scute = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 4), secondaryMat);
            scute.position.set(sx, 0.44, 0.8 - i * 0.34);
            bodyPivot.add(scute);
          }
        }
      }

      tailPivot = buildTaperedTail(4, 0.38, 2.3, primaryMat);
      tailPivot.position.set(0, 0, -1.08);
      bodyPivot.add(tailPivot);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.14, 1.08);
      const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.44, 1), primaryMat);
      skull.scale.set(1.15, 0.62, 1.2);
      skull.position.set(0, 0.06, 0.28);
      const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.36, 1.35, 6), primaryMat);
      snout.rotation.x = Math.PI / 2;
      snout.scale.set(1.06, 1, 0.48);
      snout.position.set(0, 0.02, 1.05);
      const eyeL = createExpressiveEye(eyeColor, 0.072);
      eyeL.position.set(0.32, 0.22, 0.42);
      const eyeR = createExpressiveEye(eyeColor, 0.072);
      eyeR.position.set(-0.32, 0.22, 0.42);
      headPivot.add(skull, snout, eyeL, eyeR);
      bodyPivot.add(headPivot);

      for (const [lx, lz] of [
        [-0.78, 0.68],
        [0.78, 0.68],
        [-0.78, -0.68],
        [0.78, -0.68],
      ]) {
        const legPivot = new THREE.Group();
        legPivot.position.set(lx, -0.1, lz);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.62, 6), secondaryMat);
        leg.position.set(lx > 0 ? 0.12 : -0.12, -0.28, 0);
        leg.rotation.z = lx > 0 ? 0.32 : -0.32;
        legPivot.add(leg);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }

      saddleSeatRawY = 0.48;
      saddleSeatRawZ = 0.05;
      saddleMesh = makeSculptedSaddle(0.95, 0.95, saddleSeatRawY, 0.54);
      saddleMesh.position.z = saddleSeatRawZ;
    }
  }

  // --------------------------------------------------------------------------
  // 11. TURTLE (Carbonemys, Archelon, Grand Tortugar)
  // --------------------------------------------------------------------------
  else if (config.archetype === 'turtle') {
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), primaryMat);
    dome.scale.set(1.15, 0.68, 1.32);
    dome.position.y = 0.24;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.28, 0.22, 9), secondaryMat);
    rim.scale.set(1.05, 1, 1.18);
    rim.position.y = -0.02;
    bodyPivot.add(dome, rim);

    if (acc.spikes) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 5), glowMat);
        spire.position.set(Math.cos(a) * 0.62, 0.75, Math.sin(a) * 0.72);
        bodyPivot.add(spire);
      }
    }

    tailPivot = buildTaperedTail(2, 0.16, 0.65, secondaryMat);
    tailPivot.position.set(0, -0.05, -1.32);
    bodyPivot.add(tailPivot);

    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.02, 1.25);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.52, 6), secondaryMat);
    neck.rotation.x = Math.PI / 2 - 0.18;
    neck.position.set(0, 0.05, 0.22);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), secondaryMat);
    head.scale.set(0.95, 0.85, 1.2);
    head.position.set(0, 0.12, 0.56);
    const eyeL = createExpressiveEye(eyeColor, 0.055);
    eyeL.position.set(0.2, 0.18, 0.66);
    const eyeR = createExpressiveEye(eyeColor, 0.055);
    eyeR.position.set(-0.2, 0.18, 0.66);
    headPivot.add(neck, head, eyeL, eyeR);
    bodyPivot.add(headPivot);

    const isSeaTurtle = config.habitat === 'aquatic';
    for (const [lx, lz] of [
      [-0.95, 0.72],
      [0.95, 0.72],
      [-0.88, -0.72],
      [0.88, -0.72],
    ]) {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, -0.14, lz);
      if (isSeaTurtle) {
        const flipper = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.95, 4), accentMat);
        flipper.scale.set(0.25, 1, 1.1);
        flipper.rotation.z = lx > 0 ? -1.35 : 1.35;
        flipper.position.set(lx > 0 ? 0.35 : -0.35, -0.12, 0);
        legPivot.add(flipper);
      } else {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.65, 6), secondaryMat);
        foot.position.y = -0.32;
        legPivot.add(foot);
      }
      bodyPivot.add(legPivot);
      legs.push(legPivot);
    }

    saddleSeatRawY = 0.96;
    saddleSeatRawZ = 0.0;
    saddleMesh = makeSculptedSaddle(1.15, 1.05, saddleSeatRawY, 0.95);
  }

  // --------------------------------------------------------------------------
  // 12. SMALL_PET_INSECT (Dodo, Parrot, Cat, Otter, Sinomacrops, Drakeling, Bulbdog, Araneo, Cosmo, Zuffin)
  // --------------------------------------------------------------------------
  else {
    if (acc.spiderLegs) {
      // Nhện Araneo & Cosmo
      const abdomen = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), primaryMat);
      abdomen.scale.set(1.05, 0.88, 1.32);
      abdomen.position.set(0, 0.08, -0.36);
      const thorax = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), secondaryMat);
      thorax.position.set(0, 0.02, 0.22);
      bodyPivot.add(abdomen, thorax);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.04, 0.44);
      for (const sx of [-0.12, 0.12]) {
        const eye = createExpressiveEye(eyeColor, 0.055);
        eye.position.set(sx, 0.08, 0.12);
        headPivot.add(eye);
      }
      bodyPivot.add(headPivot);

      for (const side of [-1, 1]) {
        for (let l = 0; l < 3; l++) {
          const legPivot = new THREE.Group();
          legPivot.position.set(side * 0.24, 0, 0.22 - l * 0.24);
          const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.42, 5), primaryMat);
          upper.position.set(side * 0.18, 0.08, 0);
          upper.rotation.z = side * -1.05;
          const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.02, 0.5, 5), glowMat);
          lower.position.set(side * 0.36, -0.18, 0);
          lower.rotation.z = side * 0.25;
          legPivot.add(upper, lower);
          bodyPivot.add(legPivot);
          if (l < 2) legs.push(legPivot);
        }
      }
      saddleSeatRawY = 0.44;
      saddleSeatRawZ = -0.15;
      saddleMesh = makeSculptedSaddle(0.55, 0.58, saddleSeatRawY, 0.38);
      saddleMesh.position.z = saddleSeatRawZ;
    } else if (acc.birdPet) {
      // DODO & PARROT: Dáng chim 2 chân tròn trịa, mỏ cong đặc trưng & cánh lông (KHÔNG 4 chân, KHÔNG tai thú)
      const isDodo = config.id === 'dodo';
      const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), primaryMat);
      torso.scale.set(isDodo ? 1.05 : 0.82, isDodo ? 0.98 : 0.85, isDodo ? 1.28 : 1.32);
      bodyPivot.add(torso);

      // Chùm lông đuôi phía sau
      tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.12, -0.38);
      for (let f = -1; f <= 1; f++) {
        const feather = new THREE.Mesh(
          new THREE.ConeGeometry(0.08, isDodo ? 0.26 : 0.46, 4),
          secondaryMat
        );
        feather.rotation.x = isDodo ? -0.65 : -Math.PI / 2 + 0.22;
        feather.rotation.z = f * 0.24;
        feather.position.set(f * 0.08, isDodo ? 0.1 : -0.02, isDodo ? -0.08 : -0.22);
        tailPivot.add(feather);
      }
      bodyPivot.add(tailPivot);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.22, 0.28);
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.16, isDodo ? 0.32 : 0.2, 6),
        primaryMat
      );
      neck.position.set(0, 0.12, 0.04);
      const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 1), primaryMat);
      head.position.set(0, isDodo ? 0.3 : 0.22, 0.08);
      // Mỏ cong đặc trưng Dodo/Parrot
      const beak = new THREE.Mesh(
        new THREE.ConeGeometry(isDodo ? 0.095 : 0.075, isDodo ? 0.32 : 0.24, 5),
        accentMat
      );
      beak.rotation.x = Math.PI / 2 + 0.28;
      beak.position.set(0, isDodo ? 0.25 : 0.18, 0.3);
      const eyeL = createExpressiveEye(eyeColor, 0.044);
      eyeL.position.set(0.12, isDodo ? 0.34 : 0.26, 0.18);
      const eyeR = createExpressiveEye(eyeColor, 0.044);
      eyeR.position.set(-0.12, isDodo ? 0.34 : 0.26, 0.18);
      headPivot.add(neck, head, beak, eyeL, eyeR);

      if (acc.crest) {
        const crest = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), accentMat);
        crest.position.set(0, 0.38, 0.04);
        crest.rotation.x = -0.35;
        headPivot.add(crest);
      }
      bodyPivot.add(headPivot);

      const wingRig = buildArticulatedWings(
        isDodo ? 0.22 : 0.44,
        isDodo ? 0.18 : 0.38,
        0.26,
        secondaryMat,
        accentMat,
        0.28,
        0.04,
        0.02
      );
      wings = wingRig.wings;
      outerWings = wingRig.outerWings;
      bodyPivot.add(wings[0], wings[1]);

      // CHỈ 2 chân chim mảnh có bàn chân 3 ngón
      for (const sx of [-0.14, 0.14]) {
        const legPivot = new THREE.Group();
        legPivot.position.set(sx, -0.24, 0.02);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.34, 5), accentMat);
        leg.position.y = -0.17;
        const foot = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 3), accentMat);
        foot.rotation.x = Math.PI / 2;
        foot.scale.set(1, 1, 0.3);
        foot.position.set(0, -0.34, 0.06);
        legPivot.add(leg, foot);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }
    } else {
      // Thú vai nhỏ (Cat, Otter, Bulbdog, Sinomacrops, Drakeling, Zuffin)
      const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), primaryMat);
      torso.scale.set(0.95, 0.85, 1.32);
      bodyPivot.add(torso);

      const belly = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), secondaryMat);
      belly.position.set(0, -0.05, 0.2);
      bodyPivot.add(belly);

      headPivot = new THREE.Group();
      headPivot.position.set(0, 0.18, 0.32);
      const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), primaryMat);
      head.position.set(0, 0.12, 0.1);
      const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 5), accentMat);
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.set(0, 0.08, 0.28);
      const eyeL = createExpressiveEye(eyeColor, 0.046);
      eyeL.position.set(0.11, 0.16, 0.22);
      const eyeR = createExpressiveEye(eyeColor, 0.046);
      eyeR.position.set(-0.11, 0.16, 0.22);
      headPivot.add(head, muzzle, eyeL, eyeR);

      if (acc.horns) {
        for (const sx of [-0.1, 0.1]) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.18, 4), glowMat);
          horn.position.set(sx, 0.32, 0.06);
          horn.rotation.x = -0.4;
          headPivot.add(horn);
        }
      } else {
        for (const sx of [-0.1, 0.1]) {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 4), primaryMat);
          ear.position.set(sx, 0.28, 0.08);
          headPivot.add(ear);
        }
      }

      if (acc.lureLight) {
        const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), glowMat);
        bulb.position.set(0, 0.34, 0.22);
        headPivot.add(bulb);
      }
      bodyPivot.add(headPivot);

      tailPivot = buildTaperedTail(2, 0.08, 0.45, secondaryMat);
      tailPivot.position.set(0, 0.06, -0.36);
      bodyPivot.add(tailPivot);

      if (acc.wings) {
        const wingRig = buildArticulatedWings(0.45, 0.4, 0.32, secondaryMat, glowMat, 0.25, 0.06, 0.02);
        wings = wingRig.wings;
        outerWings = wingRig.outerWings;
        bodyPivot.add(wings[0], wings[1]);
      }

      for (const [lx, lz] of [
        [-0.14, 0.16],
        [0.14, 0.16],
        [-0.14, -0.18],
        [0.14, -0.18],
      ]) {
        const legPivot = new THREE.Group();
        legPivot.position.set(lx, -0.18, lz);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.28, 5), secondaryMat);
        leg.position.y = -0.14;
        legPivot.add(leg);
        bodyPivot.add(legPivot);
        legs.push(legPivot);
      }
    }
  }

  // ============================================================================
  // TỰ ĐỘNG CHUẨN HÓA KÍCH THƯỚC BẰNG THREE.Box3 THEO `scaleAxis` ('height' | 'length')
  // (Đo trước khi gắn saddleMesh để yên không làm sai lệch chiều cao chuẩn)
  // ============================================================================
  bodyPivot.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(bodyPivot);
  const scaleFactor = computeBoxScaleFactor(rawBox, config.scaleAxis, config.targetSize);

  bodyPivot.scale.setScalar(scaleFactor);
  bodyPivot.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(bodyPivot);
  const scaledSize = new THREE.Vector3();
  scaledBox.getSize(scaledSize);

  const bodyBaseY = !scaledBox.isEmpty() ? -scaledBox.min.y : 0;
  bodyPivot.position.y = bodyBaseY;

  if (saddleMesh) {
    bodyPivot.add(saddleMesh);
  }

  const riderSeatLocal = new THREE.Vector3(
    0,
    bodyBaseY + saddleSeatRawY * scaleFactor + 0.08,
    saddleSeatRawZ * scaleFactor
  );

  const actualHeight = Math.max(0.45, scaledSize.y);
  const isWinged =
    config.archetype === 'bird_flyer' ||
    config.archetype === 'pterosaur' ||
    config.archetype === 'dragon';
  // Với loài có cánh xòe rộng, tính bán kính va chạm theo thân (Z) thay vì sải cánh X để không bị tường vô hình
  const bodySpanX = isWinged ? Math.min(scaledSize.x * 0.34, scaledSize.z * 0.52) : scaledSize.x;
  const bodySpanZ = scaledSize.z;
  const colliderRadius = THREE.MathUtils.clamp(
    Math.min(bodySpanX, bodySpanZ) * 0.38 + Math.max(bodySpanX, bodySpanZ) * 0.14,
    0.34,
    6.2
  );

  // Bóng tròn mềm dưới chân (Blob Shadow) phóng to tương ứng kích thước thực của khủng long (kể cả Bronto/Giga/Rex)
  const shadowRx = THREE.MathUtils.clamp(bodySpanX * 0.48, 0.38, 8.8);
  const shadowRz = THREE.MathUtils.clamp(bodySpanZ * 0.44, 0.42, 10.5);
  const blobShadow = createBlobShadow(shadowRx, shadowRz);
  group.add(blobShadow, bodyPivot);

  return {
    group,
    bodyPivot,
    legs,
    wings,
    outerWings,
    tailPivot,
    headPivot,
    saddleMesh,
    blobShadow,
    riderSeatLocal,
    bodyBaseY,
    bodyBaseScale: scaleFactor,
    actualHeight,
    colliderRadius,
  };
}

/**
 * Hàm chuẩn dựng hình thể 3D theo CreatureConfig (12 Body Archetypes).
 */
export function buildCreatureMesh(config: CreatureConfig): THREE.Group {
  return buildArchetypeRig(config).group;
}

/**
 * Dựng đầy đủ rig 3D + khớp chuyển động + biến thể Tek/Alpha cho DinoManager & PlayerController.
 */
export function buildDinoModel(
  species: DinoSpecies,
  variant: DinoVariant = 'normal'
): DinoMeshRig {
  const config = CREATURES_BY_ID[species] ?? CREATURES_BY_ID.dodo;
  const rig = buildArchetypeRig(config);

  if (variant === 'tek') {
    const tekMetalMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.72,
      roughness: 0.28,
      flatShading: true,
    });
    const tekGlowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.15,
      metalness: 0.35,
      roughness: 0.24,
      flatShading: true,
    });
    let idx = 0;
    rig.bodyPivot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (rig.saddleMesh && isDescendant(obj, rig.saddleMesh)) return;
        obj.material = idx % 3 === 1 ? tekGlowMat : tekMetalMat;
        idx += 1;
      }
    });
  } else if (variant === 'alpha') {
    const tex = getProceduralTextures();
    rig.group.scale.setScalar(1.25);
    const alphaRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      map: tex.dinoScalesDiffuse,
      bumpMap: tex.dinoScalesBump,
      bumpScale: 0.18,
      emissive: 0x991b1b,
      emissiveIntensity: 0.55,
      roughness: 0.86,
      metalness: 0.0,
      flatShading: true,
    });
    const alphaEmberMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      map: tex.dinoStripesDiffuse,
      emissive: 0xea580c,
      emissiveIntensity: 0.65,
      roughness: 0.85,
      metalness: 0.0,
      flatShading: true,
    });
    let idx = 0;
    rig.bodyPivot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (rig.saddleMesh && isDescendant(obj, rig.saddleMesh)) return;
        obj.material = idx % 4 === 2 ? alphaEmberMat : alphaRedMat;
        idx += 1;
      }
    });

    const aura = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.15, 1),
      new THREE.MeshBasicMaterial({
        color: 0xff4522,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    aura.position.y = 0.25;
    rig.bodyPivot.add(aura);

    const alphaLight = new THREE.PointLight(0xff3b22, 2.4, 14);
    alphaLight.position.set(0, 1.2, 0);
    rig.bodyPivot.add(alphaLight);
  }

  return rig;
}

function tintGlbMaterialForVariant(
  mat: THREE.Material,
  variant: 'alpha' | 'tek'
): THREE.Material {
  const cloned = mat.clone();
  cloned.userData = { ...cloned.userData, isGlbClonedMat: true };

  if (
    cloned instanceof THREE.MeshStandardMaterial ||
    cloned instanceof THREE.MeshPhysicalMaterial ||
    cloned instanceof THREE.MeshPhongMaterial
  ) {
    if (variant === 'alpha') {
      cloned.emissive.setHex(0xb91c1c);
      cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity ?? 0, 0.34);
    } else {
      cloned.emissive.setHex(0x0ea5e9);
      cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity ?? 0, 0.24);
      if (cloned instanceof THREE.MeshStandardMaterial) {
        cloned.metalness = Math.max(cloned.metalness, 0.55);
      }
    }
  }
  return cloned;
}

/**
 * Đóng gói model `.glb` đã nhân bản bằng `SkeletonUtils.clone()`:
 * - Tự tính `THREE.Box3` -> tự scale theo `scaleAxis` ('height' hoặc 'length') khớp `targetSize`
 *   chuẩn tỷ lệ Nhân vật (1.8m), đặt bàn chân chạm đúng `y = 0`.
 * - Tự tính `riderSeatLocal` theo `saddleOffset` và `colliderRadius` khớp kích thước thực.
 * - Gắn hào quang đỏ + PointLight cho biến thể Alpha và ánh xanh kỹ thuật số cho bản Tek.
 */
export function buildGlbDinoModel(
  species: DinoSpecies,
  variant: DinoVariant,
  clonedScene: THREE.Object3D,
  animations: THREE.AnimationClip[]
): DinoMeshRig {
  const config = CREATURES_BY_ID[species] ?? CREATURES_BY_ID.dodo;
  const aliasKey = GLB_OVERRIDE_ALIAS[species];
  const override = (aliasKey ? GLB_OVERRIDES[aliasKey] : undefined) ?? GLB_OVERRIDES[species];

  const resolvedAxis: CreatureScaleAxis = override?.scaleAxis ?? config.scaleAxis;
  const resolvedSize = Math.max(
    0.4,
    override?.targetSize ?? override?.targetHeight ?? config.targetSize
  );
  const rotationY = override?.rotationY ?? 0;
  const yOffset = override?.yOffset ?? 0;

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const modelHolder = new THREE.Group();
  const rotPivot = new THREE.Group();

  rotPivot.rotation.y = rotationY;
  rotPivot.add(clonedScene);
  modelHolder.add(rotPivot);
  modelHolder.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(modelHolder);
  const scaleFactor = computeBoxScaleFactor(rawBox, resolvedAxis, resolvedSize);
  rotPivot.scale.setScalar(scaleFactor);
  modelHolder.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(modelHolder);
  const scaledCenter = new THREE.Vector3();
  const scaledSize = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  scaledBox.getSize(scaledSize);

  if (!scaledBox.isEmpty()) {
    rotPivot.position.set(
      -scaledCenter.x,
      -scaledBox.min.y + yOffset,
      -scaledCenter.z
    );
  }
  modelHolder.updateMatrixWorld(true);

  bodyPivot.add(modelHolder);
  group.add(bodyPivot);

  const actualHeight = Math.max(0.45, scaledSize.y || config.height);
  const actualLength = Math.max(0.5, scaledSize.z || scaledSize.x || config.targetSize);
  const isWingedGlb =
    config.archetype === 'bird_flyer' ||
    config.archetype === 'pterosaur' ||
    config.archetype === 'dragon';
  const glbSpanX = isWingedGlb
    ? Math.min((scaledSize.x || config.radius * 2) * 0.36, actualLength * 0.55)
    : scaledSize.x || config.radius * 2;
  const glbSpanZ = scaledSize.z || config.radius * 2;
  const colliderRadius = THREE.MathUtils.clamp(
    Math.min(glbSpanX, glbSpanZ) * 0.38 + Math.max(glbSpanX, glbSpanZ) * 0.14,
    0.34,
    6.2
  );

  const shadowRx = THREE.MathUtils.clamp(glbSpanX * 0.48, 0.38, 8.8);
  const shadowRz = THREE.MathUtils.clamp(glbSpanZ * 0.44, 0.42, 10.5);
  const blobShadow = createBlobShadow(shadowRx, shadowRz);
  group.add(blobShadow);

  const saddleOff = override?.saddleOffset ?? config.saddleOffset;
  const riderSeatLocal = new THREE.Vector3(
    0,
    override?.riderSeatY ?? actualHeight * saddleOff.y + 0.08,
    override?.riderSeatZ ?? actualLength * saddleOff.z
  );

  if (variant === 'alpha') {
    group.scale.setScalar(1.25);
    modelHolder.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material) {
        obj.material = Array.isArray(obj.material)
          ? obj.material.map((m) => tintGlbMaterialForVariant(m, 'alpha'))
          : tintGlbMaterialForVariant(obj.material, 'alpha');
      }
    });

    const auraRadius = Math.max(
      0.85,
      Math.max(scaledSize.x, scaledSize.y, scaledSize.z) * 0.52
    );
    const aura = new THREE.Mesh(
      new THREE.IcosahedronGeometry(auraRadius, 1),
      new THREE.MeshBasicMaterial({
        color: 0xff3b22,
        transparent: true,
        opacity: 0.11,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    aura.position.y = actualHeight * 0.5;
    bodyPivot.add(aura);

    const alphaLight = new THREE.PointLight(
      0xff3b22,
      2.8,
      Math.max(12, actualHeight * 3.5)
    );
    alphaLight.position.set(0, actualHeight * 0.65, 0);
    bodyPivot.add(alphaLight);
  } else if (variant === 'tek') {
    modelHolder.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material) {
        obj.material = Array.isArray(obj.material)
          ? obj.material.map((m) => tintGlbMaterialForVariant(m, 'tek'))
          : tintGlbMaterialForVariant(obj.material, 'tek');
      }
    });

    const tekLight = new THREE.PointLight(0x38bdf8, 1.5, Math.max(9, actualHeight * 2.5));
    tekLight.position.set(0, actualHeight * 0.55, 0);
    bodyPivot.add(tekLight);
  }

  return {
    group,
    bodyPivot,
    legs: [],
    blobShadow,
    riderSeatLocal,
    bodyBaseY: 0,
    bodyBaseScale: 1,
    actualHeight,
    colliderRadius,
    isGlb: true,
    glbRoot: modelHolder,
    glbAnimations: animations,
  };
}

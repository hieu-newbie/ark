import * as THREE from 'three';
import { ToolItemKey } from '../types/game';
import { createSharedFecesMesh } from './ModelBuilder';
import { getProceduralTextures, MaterialCache } from './TextureGenerator';

export interface ToolMeshRig {
  group: THREE.Group;
  flameGroup?: THREE.Group;
  nockedArrow?: THREE.Group;
  bowString?: THREE.Mesh;
  muzzleFlash?: THREE.Group;
}

function createMuzzleFlashMesh(colorHex: number, scale = 1): THREE.Group {
  const flash = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.09 * scale, 0.34 * scale, 6), outerMat);
  cone.rotation.x = Math.PI / 2;
  cone.position.z = 0.14 * scale;
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.095 * scale, 0), coreMat);
  star.scale.set(1.2, 1.2, 1.5);
  flash.add(cone, star);
  flash.visible = false;
  return flash;
}

export function createToolMesh(toolId: ToolItemKey): ToolMeshRig {
  const group = new THREE.Group();
  const tex = getProceduralTextures();

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x855832,
    map: tex.barkDiffuse,
    bumpMap: tex.barkBump,
    bumpScale: 0.14,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: true,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x54361d,
    map: tex.barkDiffuse,
    bumpMap: tex.barkBump,
    bumpScale: 0.16,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: tex.rockDiffuse,
    bumpMap: tex.rockBump,
    bumpScale: 0.18,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
  });
  const flintMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    map: tex.rockDiffuse,
    bumpMap: tex.rockBump,
    bumpScale: 0.18,
    roughness: 0.88,
    metalness: 0.0,
    flatShading: true,
  });
  const wrapMat = new THREE.MeshStandardMaterial({
    color: 0xb08d57,
    map: tex.leatherDiffuse,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.42,
    metalness: 0.65,
    flatShading: true,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.48,
    metalness: 0.55,
    flatShading: true,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.55,
    roughness: 0.4,
    flatShading: true,
  });

  if (toolId === 'stone_pick' || toolId === 'metal_pick') {
    const isMetal = toolId === 'metal_pick';
    const headMat = isMetal ? steelMat : stoneMat;
    const backMat = isMetal ? darkMetalMat : flintMat;

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.78, 6), woodMat);
    handle.position.y = 0.24;
    group.add(handle);

    const wrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.11, 6),
      isMetal ? darkMetalMat : wrapMat
    );
    wrap.position.y = 0.56;
    group.add(wrap);

    const frontTip = new THREE.Mesh(
      new THREE.ConeGeometry(isMetal ? 0.068 : 0.075, isMetal ? 0.42 : 0.34, 5),
      headMat
    );
    frontTip.rotation.x = Math.PI / 2 + 0.16;
    frontTip.position.set(0, 0.57, isMetal ? 0.2 : 0.17);
    group.add(frontTip);

    const backHead = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.18), backMat);
    backHead.position.set(0, 0.59, -0.1);
    group.add(backHead);
  } else if (toolId === 'stone_hatchet' || toolId === 'metal_hatchet') {
    const isMetal = toolId === 'metal_hatchet';
    const bladeMat = isMetal ? steelMat : stoneMat;
    const edgeMat = isMetal ? darkMetalMat : flintMat;

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.72, 6), woodMat);
    handle.position.y = 0.22;
    group.add(handle);

    const wrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.12, 6),
      isMetal ? darkMetalMat : wrapMat
    );
    wrap.position.y = 0.52;
    group.add(wrap);

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, isMetal ? 0.28 : 0.24, isMetal ? 0.32 : 0.28),
      bladeMat
    );
    blade.position.set(0, 0.53, 0.15);
    group.add(blade);

    const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.038, 0.28, 3), edgeMat);
    edge.position.set(0, 0.53, isMetal ? 0.31 : 0.28);
    edge.rotation.y = Math.PI / 2;
    group.add(edge);
  } else if (toolId === 'metal_sickle') {
    // Liềm kim loại lưỡi cong sắc bén cắt Sợi x5
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.04, 0.34, 6), wrapMat);
    grip.position.y = 0.12;
    group.add(grip);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.08, 6), darkMetalMat);
    collar.position.y = 0.3;
    group.add(collar);

    const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.08), steelMat);
    seg1.position.set(0, 0.42, 0.04);
    seg1.rotation.x = 0.25;
    const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.28, 0.075), steelMat);
    seg2.position.set(0, 0.58, 0.16);
    seg2.rotation.x = 0.92;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.22, 4), steelMat);
    tip.position.set(0, 0.59, 0.36);
    tip.rotation.x = Math.PI * 0.65;
    group.add(seg1, seg2, tip);
  } else if (toolId === 'torch') {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.62, 6), woodMat);
    stick.position.y = 0.2;
    group.add(stick);

    const charHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.05, 0.13, 6),
      new THREE.MeshStandardMaterial({
        color: 0x292524,
        emissive: 0x7c2d12,
        emissiveIntensity: 0.7,
        roughness: 0.9,
        flatShading: true,
      })
    );
    charHead.position.y = 0.54;
    group.add(charHead);

    const flameGroup = new THREE.Group();
    flameGroup.position.y = 0.66;

    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.095, 0.28, 6),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    outerFlame.position.y = 0.08;

    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.19, 5),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    innerFlame.position.y = 0.05;

    flameGroup.add(outerFlame, innerFlame);
    group.add(flameGroup);
    return { group, flameGroup };
  } else if (toolId === 'spear' || toolId === 'pike') {
    const isPike = toolId === 'pike';
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.034, isPike ? 1.72 : 1.55, 6),
      isPike ? darkMetalMat : woodMat
    );
    shaft.position.y = 0.5;
    group.add(shaft);

    const wrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.14, 6),
      isPike
        ? new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.85, flatShading: true })
        : wrapMat
    );
    wrap.position.y = isPike ? 1.28 : 1.18;
    group.add(wrap);

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(isPike ? 0.085 : 0.07, isPike ? 0.46 : 0.34, 4),
      isPike ? steelMat : flintMat
    );
    tip.position.y = isPike ? 1.55 : 1.38;
    group.add(tip);

    if (isPike) {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.06), brassMat);
      guard.position.y = 1.32;
      group.add(guard);
    }
  } else if (toolId === 'wooden_club') {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.36, 6), woodMat);
    grip.position.y = 0.12;
    group.add(grip);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.052, 0.44, 7), darkWoodMat);
    head.position.y = 0.48;
    group.add(head);

    const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), darkWoodMat);
    cap.position.y = 0.7;
    group.add(cap);
  } else if (toolId === 'bow') {
    const bowCenter = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.055), wrapMat);
    bowCenter.position.set(0, 0.06, 0.08);
    group.add(bowCenter);

    const upperLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.46, 5), woodMat);
    upperLimb.position.set(0, 0.37, 0.01);
    upperLimb.rotation.x = -0.34;
    group.add(upperLimb);

    const lowerLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.46, 5), woodMat);
    lowerLimb.position.set(0, -0.25, 0.01);
    lowerLimb.rotation.x = 0.34;
    group.add(lowerLimb);

    const stringMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 1.04, 4),
      new THREE.MeshBasicMaterial({ color: 0xe5e7eb })
    );
    stringMesh.position.set(0, 0.06, -0.08);
    group.add(stringMesh);

    const nockedArrow = createArrowProjectileMesh();
    nockedArrow.scale.setScalar(0.82);
    nockedArrow.position.set(0.02, 0.06, 0.18);
    group.add(nockedArrow);

    return { group, nockedArrow, bowString: stringMesh };
  } else if (toolId === 'crossbow') {
    // Nỏ cơ học ngang hướng +Z
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.85), darkWoodMat);
    stock.position.set(0, 0.02, 0.18);
    group.add(stock);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.62), darkMetalMat);
    rail.position.set(0, 0.085, 0.34);
    group.add(rail);

    const leftLimb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.065), steelMat);
    leftLimb.position.set(-0.22, 0.08, 0.56);
    leftLimb.rotation.y = 0.28;
    const rightLimb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.065), steelMat);
    rightLimb.position.set(0.22, 0.08, 0.56);
    rightLimb.rotation.y = -0.28;
    group.add(leftLimb, rightLimb);

    const bowString = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 0.84, 4),
      new THREE.MeshBasicMaterial({ color: 0xe5e7eb })
    );
    bowString.rotation.z = Math.PI / 2;
    bowString.position.set(0, 0.085, 0.44);
    group.add(bowString);

    const nockedArrow = createArrowProjectileMesh();
    nockedArrow.scale.setScalar(0.75);
    nockedArrow.position.set(0, 0.115, 0.42);
    group.add(nockedArrow);

    return { group, nockedArrow };
  } else if (toolId === 'longneck_rifle') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.14, 0.44), woodMat);
    stock.position.set(0, -0.02, -0.18);
    stock.rotation.x = 0.12;
    group.add(stock);

    const forend = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.085, 0.56), darkWoodMat);
    forend.position.set(0, 0.02, 0.28);
    group.add(forend);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.09, 0.28), darkMetalMat);
    receiver.position.set(0, 0.06, 0.08);
    group.add(receiver);

    const boltHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.09, 5), brassMat);
    boltHandle.rotation.z = Math.PI / 2;
    boltHandle.position.set(-0.055, 0.075, 0.04);
    const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 4, 8), brassMat);
    triggerGuard.rotation.y = Math.PI / 2;
    triggerGuard.position.set(0, -0.02, 0.02);
    group.add(boltHandle, triggerGuard);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.98, 7), darkMetalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.085, 0.66);
    group.add(barrel);

    const frontSight = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.048, 4), brassMat);
    frontSight.position.set(0, 0.122, 1.09);
    const muzzleFlash = createMuzzleFlashMesh(0xfbbf24, 1.0);
    muzzleFlash.position.set(0, 0.085, 1.18);
    group.add(frontSight, muzzleFlash);
    return { group, muzzleFlash };
  } else if (toolId === 'shotgun') {
    // Súng săn Shotgun 2 nòng ngắn uy lực tầm gần
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.15, 0.42), darkWoodMat);
    stock.position.set(0, -0.02, -0.16);
    stock.rotation.x = 0.15;
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.085, 0.34), woodMat);
    pump.position.set(0, 0.015, 0.36);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.26), darkMetalMat);
    body.position.set(0, 0.055, 0.1);
    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.72, 6), steelMat);
    barrelL.rotation.x = Math.PI / 2;
    barrelL.position.set(-0.024, 0.085, 0.54);
    const barrelR = barrelL.clone();
    barrelR.position.x = 0.024;
    const muzzleFlash = createMuzzleFlashMesh(0xf97316, 1.35);
    muzzleFlash.position.set(0, 0.085, 0.94);
    group.add(stock, pump, body, barrelL, barrelR, muzzleFlash);
    return { group, muzzleFlash };
  } else if (toolId === 'assault_rifle') {
    // Súng trường tấn công liên thanh
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.14, 0.34), darkMetalMat);
    stock.position.set(0, 0.01, -0.18);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.13, 0.48), darkMetalMat);
    receiver.position.set(0, 0.05, 0.2);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.095), steelMat);
    mag.position.set(0, -0.11, 0.26);
    mag.rotation.x = 0.24;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.56, 7), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.065, 0.64);
    const scope = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.055, 0.2), brassMat);
    scope.position.set(0, 0.14, 0.18);
    const muzzleFlash = createMuzzleFlashMesh(0xfde047, 0.95);
    muzzleFlash.position.set(0, 0.065, 0.95);
    group.add(stock, receiver, mag, barrel, scope, muzzleFlash);
    return { group, muzzleFlash };
  } else if (toolId === 'tek_rifle') {
    // Súng Tek Plasma công nghệ cao phát sáng năng lượng xanh cyan
    const tekShellMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.65,
      roughness: 0.3,
      flatShading: true,
    });
    const tekGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.72), tekShellMat);
    body.position.set(0, 0.05, 0.18);
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.12, 0.42), darkMetalMat);
    muzzle.position.set(0, 0.065, 0.68);
    const coreTop = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.035, 0.76), tekGlowMat);
    coreTop.position.set(0, 0.14, 0.34);
    const coreSideL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.65), tekGlowMat);
    coreSideL.position.set(-0.062, 0.06, 0.36);
    const coreSideR = coreSideL.clone();
    coreSideR.position.x = 0.062;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.015, 6, 8), tekGlowMat);
    ring.position.set(0, 0.065, 0.9);
    const muzzleFlash = createMuzzleFlashMesh(0x38bdf8, 1.25);
    muzzleFlash.position.set(0, 0.065, 0.96);
    group.add(body, muzzle, coreTop, coreSideL, coreSideR, ring, muzzleFlash);
    return { group, muzzleFlash };
  } else if (toolId === 'spyglass') {
    // Ống nhòm đồng thau & da
    const tube1 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.28, 8), wrapMat);
    tube1.rotation.x = Math.PI / 2;
    tube1.position.set(0, 0.08, 0.1);
    const tube2 = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.042, 0.24, 8), brassMat);
    tube2.rotation.x = Math.PI / 2;
    tube2.position.set(0, 0.08, 0.32);
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.044, 0.02, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.08, 0.44);
    group.add(tube1, tube2, lens);
  } else if (toolId === 'cryopod' || toolId === 'cryopod_filled') {
    // Cầu Cryopod Tek phát sáng lục giác
    const isFilled = toolId === 'cryopod_filled';
    const shell = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 1),
      new THREE.MeshStandardMaterial({
        color: isFilled ? 0x34d399 : 0x38bdf8,
        emissive: isFilled ? 0x059669 : 0x0284c7,
        emissiveIntensity: isFilled ? 0.8 : 0.55,
        transparent: true,
        opacity: 0.78,
        roughness: 0.2,
        metalness: 0.4,
        flatShading: true,
      })
    );
    shell.position.set(0, 0.24, 0.14);

    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(isFilled ? 0.095 : 0.06, 0),
      new THREE.MeshBasicMaterial({ color: isFilled ? 0xfef08a : 0xe0f2fe })
    );
    core.position.copy(shell.position);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.018, 5, 10),
      steelMat
    );
    ring.position.copy(shell.position);
    ring.rotation.x = Math.PI / 2;
    group.add(shell, core, ring);
  } else if (toolId === 'sovereign_tek_rifle') {
    // Súng Trường Tek Thần Thoại (hắc diện thạch + đường ray plasma hoàng kim rực cháy)
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x141118,
      metalness: 0.72,
      roughness: 0.3,
      flatShading: true,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      metalness: 0.75,
      roughness: 0.25,
      flatShading: true,
    });
    const magmaGlowMat = new THREE.MeshBasicMaterial({ color: 0xff5500 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.96), obsidianMat);
    chassis.position.set(0, 0.05, 0.24);
    const upperRail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.98), goldMat);
    upperRail.position.set(0, 0.135, 0.32);
    const plasmaCore = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.72, 8), magmaGlowMat);
    plasmaCore.rotation.x = Math.PI / 2;
    plasmaCore.position.set(0, 0.075, 0.42);
    const sideVeinL = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.028, 0.72), magmaGlowMat);
    sideVeinL.position.set(-0.062, 0.06, 0.34);
    const sideVeinR = sideVeinL.clone();
    sideVeinR.position.x = 0.062;
    const muzzleCrown = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.015, 6, 8), goldMat);
    muzzleCrown.position.set(0, 0.075, 0.8);
    const muzzleFlash = createMuzzleFlashMesh(0xff6b00, 1.45);
    muzzleFlash.position.set(0, 0.075, 0.88);
    group.add(chassis, upperRail, plasmaCore, sideVeinL, sideVeinR, muzzleCrown, muzzleFlash);
    return { group, muzzleFlash };
  } else if (toolId === 'sovereign_tek_blade') {
    // Kiếm Năng Lượng Tối Thượng (chuôi hắc diện thạch + lưỡi plasma vàng-đỏ rực sáng)
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x16121c,
      metalness: 0.75,
      roughness: 0.28,
      flatShading: true,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.6,
      metalness: 0.8,
      roughness: 0.24,
      flatShading: true,
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xff6b00,
      emissive: 0xff3b00,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.15,
      flatShading: true,
    });
    const coreEdgeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.34, 6), obsidianMat);
    hilt.position.y = 0.12;
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), goldMat);
    pommel.position.y = -0.06;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.085), goldMat);
    guard.position.y = 0.31;
    const bladeBody = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.12, 0.115), bladeMat);
    bladeBody.position.y = 0.89;
    const bladeCore = new THREE.Mesh(new THREE.BoxGeometry(0.044, 1.06, 0.038), coreEdgeMat);
    bladeCore.position.y = 0.88;
    const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.26, 4), bladeMat);
    bladeTip.position.y = 1.57;
    bladeTip.rotation.y = Math.PI / 4;
    group.add(hilt, pommel, guard, bladeBody, bladeCore, bladeTip);
  } else if (toolId === 'bola') {
    const bolaMesh = createBolaProjectileMesh();
    bolaMesh.scale.setScalar(0.72);
    bolaMesh.position.set(0, 0.25, 0.12);
    group.add(bolaMesh);
  }

  return { group };
}

/**
 * Quả cầu dây trói Bola 3D (dây thừng + 3 viên đá đối trọng xoay trong không trung).
 */
export function createBolaProjectileMesh(): THREE.Group {
  const bola = new THREE.Group();
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xd4a373,
    roughness: 0.92,
    flatShading: true,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.85,
    flatShading: true,
  });

  const knot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), ropeMat);
  bola.add(knot);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.38, 5), ropeMat);
    arm.position.set(Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19);
    arm.rotation.z = Math.PI / 2;
    arm.rotation.y = -a;

    const weight = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), stoneMat);
    weight.position.set(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38);
    bola.add(arm, weight);
  }

  return bola;
}

/**
 * Vòng dây thừng 3D quấn chặt quanh chân sinh vật khi trúng Bola.
 */
export function createBolaWrapMesh(radius: number): THREE.Group {
  const wrap = new THREE.Group();
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    emissive: 0x713f12,
    emissiveIntensity: 0.28,
    roughness: 0.9,
    flatShading: true,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.88,
    flatShading: true,
  });

  const r = Math.max(0.45, radius * 0.85);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.055, 5, 10), ropeMat);
    ring.rotation.x = Math.PI / 2 + (i - 1) * 0.16;
    ring.position.y = 0.22 + i * 0.22;
    wrap.add(ring);
  }

  for (const angle of [0, 2.1, 4.2]) {
    const weight = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), stoneMat);
    weight.position.set(Math.cos(angle) * (r + 0.08), 0.35, Math.sin(angle) * (r + 0.08));
    wrap.add(weight);
  }

  return wrap;
}

/**
 * Tạo mũi tên 3D hướng đầu nhọn theo +Z (thuận tiện dùng lookAt theo vector vận tốc).
 */
export function createArrowProjectileMesh(isTranq = false): THREE.Group {
  const arrow = new THREE.Group();

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.85, 5),
    new THREE.MeshStandardMaterial({
      color: 0x8a5a32,
      roughness: 0.9,
      flatShading: true,
    })
  );
  shaft.rotation.x = Math.PI / 2;
  arrow.add(shaft);

  const head = new THREE.Mesh(
    new THREE.ConeGeometry(0.045, 0.17, 4),
    isTranq
      ? new THREE.MeshBasicMaterial({ color: 0xd946ef })
      : new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          roughness: 0.7,
          metalness: 0.15,
          flatShading: true,
        })
  );
  head.rotation.x = Math.PI / 2;
  head.position.z = 0.48;
  arrow.add(head);

  const fletchMat = new THREE.MeshStandardMaterial({
    color: isTranq ? 0xa855f7 : 0xf43f5e,
    emissive: isTranq ? 0x6b21a8 : 0x000000,
    emissiveIntensity: isTranq ? 0.5 : 0,
    roughness: 0.85,
    flatShading: true,
  });
  const fletchH = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.16), fletchMat);
  fletchH.position.z = -0.34;
  const fletchV = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.11, 0.16), fletchMat);
  fletchV.position.z = -0.34;
  arrow.add(fletchH, fletchV);

  return arrow;
}

/** Tạo đạn Súng trường / Phi tiêu tẩm độc / Đạn gây mê siêu cấp / Tia Tek Plasma 3D hướng +Z */
export function createRifleProjectileMesh(
  variant: 'bullet' | 'dart' | 'shocking_dart' | 'plasma' | 'plasma_tranq'
): THREE.Group {
  const proj = new THREE.Group();
  if (variant === 'shocking_dart') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.52, 6),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    body.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.032, 0.2, 5),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.34;
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.065, 0.014, 5, 8),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    halo.position.z = 0.05;
    proj.add(body, tip, halo);
  } else if (variant === 'dart') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.44, 6),
      new THREE.MeshBasicMaterial({ color: 0x4ade80 })
    );
    body.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.024, 0.16, 5),
      new THREE.MeshBasicMaterial({ color: 0xe879f9 })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.28;
    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.14, 4),
      new THREE.MeshBasicMaterial({ color: 0xd946ef })
    );
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -0.24;
    proj.add(body, tip, tail);
  } else if (variant === 'plasma' || variant === 'plasma_tranq') {
    const isTranqPulse = variant === 'plasma_tranq';
    const coreMat = MaterialCache.getOrCreate(
      isTranqPulse ? 'proj-plasma-tranq-core' : 'proj-plasma-core',
      () => {
        const m = new THREE.MeshBasicMaterial({
          color: isTranqPulse ? 0xf3e8ff : 0xe0f2fe,
        });
        m.userData = { isSharedCachedMat: true };
        return m;
      }
    );
    const glowMat = MaterialCache.getOrCreate(
      isTranqPulse ? 'proj-plasma-tranq-glow' : 'proj-plasma-glow',
      () => {
        const m = new THREE.MeshBasicMaterial({
          color: isTranqPulse ? 0xa855f7 : 0x38bdf8,
          transparent: true,
          opacity: isTranqPulse ? 0.78 : 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        m.userData = { isSharedCachedMat: true };
        return m;
      }
    );
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.9, 6), coreMat);
    core.rotation.x = Math.PI / 2;
    const glow = new THREE.Mesh(
      new THREE.CylinderGeometry(isTranqPulse ? 0.1 : 0.09, isTranqPulse ? 0.1 : 0.09, 1.18, 6),
      glowMat
    );
    glow.rotation.x = Math.PI / 2;
    proj.add(core, glow);
  } else {
    const slug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.022, 0.26, 6),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    slug.rotation.x = Math.PI / 2;
    const tracer = new THREE.Mesh(
      new THREE.ConeGeometry(0.032, 0.48, 5),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.72,
      })
    );
    tracer.rotation.x = -Math.PI / 2;
    tracer.position.z = -0.32;
    proj.add(slug, tracer);
  }
  return proj;
}

/** Tạo cục Phân 3D xoắn 3 tầng dùng chung BufferGeometry & MaterialCache (tắt hoàn toàn đổ/nhận bóng) */
export function createDinoPoopMesh(): THREE.Group {
  const poop = new THREE.Group();
  const mesh = createSharedFecesMesh();
  poop.add(mesh);
  return poop;
}

export function disposeObjectGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const isSharedGlb = Boolean(obj.userData?.isGlbShared);
      const isSharedGeom = Boolean(obj.userData?.isSharedGeom);
      if (!isSharedGlb && !isSharedGeom) {
        obj.geometry.dispose();
      }
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => {
          if (m.userData?.isSharedCachedMat) return;
          if (!isSharedGlb || m.userData?.isGlbClonedMat) {
            m.dispose();
          }
        });
      } else if (obj.material) {
        if (obj.material.userData?.isSharedCachedMat) return;
        if (!isSharedGlb || obj.material.userData?.isGlbClonedMat) {
          obj.material.dispose();
        }
      }
    }
  });
}

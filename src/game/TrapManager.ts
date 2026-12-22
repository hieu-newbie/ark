import * as THREE from 'three';
import { ITEMS } from '../data/items';
import { RECIPES } from '../data/recipes';
import { useGameStore } from '../store/gameStore';
import {
  DinoSizeClass,
  GraphicsQuality,
  ItemId,
  TrapHint,
  TrapItemKey,
} from '../types/game';
import { disposeObjectGroup } from './ToolMeshFactory';
import { soundManager } from './SoundManager';
import { World } from './World';

export interface PlacedTrap {
  id: string;
  kind: TrapItemKey;
  position: THREE.Vector3;
  rotationY: number;
  radius: number;
  blocksMovement: boolean;
  isHeatSource: boolean;
  triggered: boolean;
  trappedDinoId: string | null;
  expireTimer: number;
  group: THREE.Group;
  jawLeft?: THREE.Group;
  jawRight?: THREE.Group;
  flameMesh?: THREE.Object3D;
  snapProgress: number;
}

interface TrapParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

const PILLAR_COLLIDER_RADIUS = 0.62;
const BEAR_TRAP_TRIGGER_RADIUS = 3.5;
const BEAR_TRAP_AERIAL_MAX_HEIGHT = 6.5;
const BEAR_TRAP_FLYER_HOLD_SECONDS = 20;
const BEAR_TRAP_GROUND_HOLD_SECONDS = 10;

export interface BearTrapTriggerResult {
  trapId: string;
  duration: number;
  trapX: number;
  trapY: number;
  trapZ: number;
}

function getStructureSpecs(kind: TrapItemKey): {
  placeDist: number;
  radius: number;
  blocksMovement: boolean;
  isHeatSource: boolean;
} {
  switch (kind) {
    case 'stone_pillar':
      return { placeDist: 3.8, radius: PILLAR_COLLIDER_RADIUS, blocksMovement: true, isHeatSource: false };
    case 'bear_trap':
    case 'large_bear_trap':
      return { placeDist: 3.4, radius: 0.9, blocksMovement: false, isHeatSource: false };
    case 'campfire':
      return { placeDist: 3.2, radius: 0.8, blocksMovement: false, isHeatSource: true };
    case 'sleeping_bag':
    case 'simple_bed':
      return { placeDist: 3.4, radius: 0.9, blocksMovement: false, isHeatSource: false };
    case 'thatch_foundation':
    case 'wood_foundation':
    case 'stone_foundation':
    case 'metal_foundation':
      return { placeDist: 4.4, radius: 1.8, blocksMovement: false, isHeatSource: false };
    case 'thatch_wall':
    case 'wood_wall':
    case 'stone_wall':
    case 'metal_wall':
      return { placeDist: 4.2, radius: 1.5, blocksMovement: true, isHeatSource: false };
    case 'wood_door':
      return { placeDist: 4.2, radius: 0.6, blocksMovement: false, isHeatSource: false };
    case 'dino_gate':
      return { placeDist: 5.5, radius: 1.1, blocksMovement: false, isHeatSource: false };
    case 'refining_forge':
      return { placeDist: 4.0, radius: 1.05, blocksMovement: true, isHeatSource: true };
    case 'smithy':
    case 'fabricator':
    case 'storage_box':
    case 'mortar_pestle':
      return { placeDist: 3.6, radius: 0.85, blocksMovement: true, isHeatSource: false };
    case 'broodmother_trophy':
    case 'megapithecus_trophy':
    case 'dragon_trophy':
    case 'sovereign_trophy':
      return { placeDist: 3.6, radius: 0.72, blocksMovement: true, isHeatSource: false };
  }
}

export class TrapManager {
  public readonly group = new THREE.Group();
  public onTrapPlaced?: (trap: {
    id: string;
    kind: TrapItemKey;
    position: { x: number; y: number; z: number };
    rotationY: number;
  }) => void;
  public onTrapRemoved?: (trapId: string) => void;

  private traps: PlacedTrap[] = [];
  private particles: TrapParticle[] = [];
  private particleGeom = new THREE.BoxGeometry(0.14, 0.14, 0.14);

  private ghostGroup: THREE.Group | null = null;
  private ghostKind: TrapItemKey | null = null;
  private ghostValid = false;
  private ghostPosition = new THREE.Vector3();
  private ghostRotationY = 0;

  private world: World;
  private quality: GraphicsQuality;
  private idSeq = 0;
  private elapsed = 0;

  constructor(world: World, quality: GraphicsQuality) {
    this.world = world;
    this.quality = quality;
  }

  private playBearTrapSnapSound(pos?: THREE.Vector3): void {
    soundManager.playBearTrapSnap(pos);
  }

  private createTrapMesh(
    kind: TrapItemKey,
    isGhost = false
  ): {
    group: THREE.Group;
    jawLeft?: THREE.Group;
    jawRight?: THREE.Group;
    flameMesh?: THREE.Object3D;
  } {
    const group = new THREE.Group();

    const makeMat = (
      color: number,
      metalness = 0.05,
      roughness = 0.9,
      emissive = 0x000000,
      emissiveIntensity = 0
    ) =>
      new THREE.MeshStandardMaterial({
        color: isGhost ? 0x22c55e : color,
        emissive: isGhost ? 0x16a34a : emissive,
        emissiveIntensity: isGhost ? 0.45 : emissiveIntensity,
        metalness: isGhost ? 0 : metalness,
        roughness: isGhost ? 0.5 : roughness,
        transparent: isGhost,
        opacity: isGhost ? 0.55 : 1,
        flatShading: true,
      });

    const thatchMat = makeMat(0xc8a962, 0.0, 0.95);
    const woodMat = makeMat(0x855832, 0.0, 0.92);
    const darkWoodMat = makeMat(0x5c3a1e, 0.0, 0.94);
    const stoneMat = makeMat(0x78716c, 0.04, 0.94);
    const trimStoneMat = makeMat(0x57534e, 0.05, 0.95);
    const metalMat = makeMat(0x94a3b8, 0.55, 0.42);
    const darkMetalMat = makeMat(0x475569, 0.6, 0.45);
    const clothMat = makeMat(0xd6c7a1, 0.0, 0.94);

    if (kind === 'stone_pillar') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.42, 6), trimStoneMat);
      base.position.y = 0.21;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 3.1, 6), stoneMat);
      shaft.position.y = 1.92;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.58, 0.34, 6), trimStoneMat);
      cap.position.y = 3.55;
      group.add(base, shaft, cap);
      return { group };
    }

    if (kind === 'bear_trap' || kind === 'large_bear_trap') {
      const toothMat = makeMat(0xe2e8f0, 0.75, 0.3);
      const plateMat = makeMat(0x991b1b, 0.35, 0.6);

      const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 0.14, 8), darkMetalMat);
      frame.position.y = 0.07;
      const triggerPad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.12, 6), plateMat);
      triggerPad.position.y = 0.15;
      group.add(frame, triggerPad);

      const buildJaw = (side: 1 | -1): THREE.Group => {
        const pivot = new THREE.Group();
        pivot.position.set(0, 0.14, 0);
        const arch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 1.48), darkMetalMat);
        arch.position.set(side * 0.72, 0.06, 0);
        pivot.add(arch);
        const strutF = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.14), darkMetalMat);
        strutF.position.set(side * 0.36, 0.04, 0.68);
        const strutB = strutF.clone();
        strutB.position.z = -0.68;
        pivot.add(strutF, strutB);
        for (let i = -2; i <= 2; i++) {
          const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 4), toothMat);
          tooth.position.set(side * 0.66, 0.2, i * 0.28);
          tooth.rotation.z = side * 0.35;
          pivot.add(tooth);
        }
        return pivot;
      };
      const jawLeft = buildJaw(1);
      const jawRight = buildJaw(-1);
      group.add(jawLeft, jawRight);
      return { group, jawLeft, jawRight };
    }

    if (kind === 'campfire') {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat);
        rock.position.set(Math.cos(a) * 0.72, 0.14, Math.sin(a) * 0.72);
        group.add(rock);
      }
      for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.05, 5), darkWoodMat);
        log.rotation.z = Math.PI / 2 - 0.18;
        log.rotation.y = (i / 3) * Math.PI;
        log.position.y = 0.2;
        group.add(log);
      }
      const flameGroup = new THREE.Group();
      flameGroup.position.y = 0.32;
      const outerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.85, 6),
        isGhost ? makeMat(0x22c55e) : new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      outerFlame.position.y = 0.34;
      const innerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.56, 5),
        isGhost ? makeMat(0x22c55e) : new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      innerFlame.position.y = 0.24;
      flameGroup.add(outerFlame, innerFlame);
      group.add(flameGroup);
      return { group, flameMesh: flameGroup };
    }

    if (kind === 'sleeping_bag') {
      const matMesh = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 2.0), clothMat);
      matMesh.position.y = 0.08;
      const blanket = new THREE.Mesh(
        new THREE.BoxGeometry(0.96, 0.12, 1.35),
        makeMat(0x9a6b42, 0.0, 0.94)
      );
      blanket.position.set(0, 0.15, 0.22);
      const pillow = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.82, 6), clothMat);
      pillow.rotation.z = Math.PI / 2;
      pillow.position.set(0, 0.2, -0.72);
      group.add(matMesh, blanket, pillow);
      return { group };
    }

    if (kind === 'simple_bed') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.22, 2.3), woodMat);
      frame.position.y = 0.44;
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.2, 2.1), clothMat);
      mattress.position.y = 0.62;
      const blanket = new THREE.Mesh(
        new THREE.BoxGeometry(1.24, 0.14, 1.4),
        makeMat(0x2d6a4f, 0.0, 0.94)
      );
      blanket.position.set(0, 0.69, 0.28);
      const headBoard = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.85, 0.14), darkWoodMat);
      headBoard.position.set(0, 0.68, -1.12);
      for (const sx of [-0.58, 0.58]) {
        for (const sz of [-1.02, 1.02]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.14), darkWoodMat);
          leg.position.set(sx, 0.22, sz);
          group.add(leg);
        }
      }
      group.add(frame, mattress, blanket, headBoard);
      return { group };
    }

    if (kind === 'storage_box') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.78, 0.82), woodMat);
      body.position.y = 0.39;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.18, 0.88), darkWoodMat);
      lid.position.y = 0.84;
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.08), darkMetalMat);
      clasp.position.set(0, 0.72, 0.44);
      group.add(body, lid, clasp);
      return { group };
    }

    if (kind === 'mortar_pestle') {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.66, 0.45, 7), woodMat);
      stand.position.y = 0.22;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.32, 0.38, 8), stoneMat);
      bowl.position.y = 0.62;
      const pestle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.52, 6), trimStoneMat);
      pestle.position.set(0.12, 0.88, 0);
      pestle.rotation.z = -0.42;
      group.add(stand, bowl, pestle);
      return { group };
    }

    if (kind === 'refining_forge') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 1.35, 7), stoneMat);
      base.position.y = 0.68;
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.95, 1.5, 7), trimStoneMat);
      chimney.position.y = 2.05;
      const ember = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.55, 0.35),
        isGhost
          ? makeMat(0x22c55e)
          : new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      ember.position.set(0, 0.52, 0.96);
      group.add(base, chimney, ember);
      return { group, flameMesh: ember };
    }

    if (kind === 'smithy') {
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.82, 1.05), darkWoodMat);
      table.position.y = 0.41;
      const anvilBase = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.42), darkMetalMat);
      anvilBase.position.set(-0.4, 0.98, 0);
      const anvilTop = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 0.46), metalMat);
      anvilTop.position.set(-0.35, 1.24, 0);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.12), woodMat);
      rack.position.set(0.45, 1.05, -0.35);
      group.add(table, anvilBase, anvilTop, rack);
      return { group };
    }

    if (kind === 'fabricator') {
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.05, 1.2), darkMetalMat);
      chassis.position.y = 0.52;
      const consoleTop = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.32, 1.05), metalMat);
      consoleTop.position.y = 1.18;
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.55, 0.08),
        isGhost
          ? makeMat(0x22c55e)
          : makeMat(0x0ea5e9, 0.2, 0.3, 0x38bdf8, 0.85)
      );
      screen.position.set(0, 1.62, -0.38);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.18), metalMat);
      arm.position.set(0.75, 1.56, 0.15);
      arm.rotation.z = 0.32;
      group.add(chassis, consoleTop, screen, arm);
      return { group };
    }

    if (
      kind === 'thatch_foundation' ||
      kind === 'wood_foundation' ||
      kind === 'stone_foundation' ||
      kind === 'metal_foundation'
    ) {
      const mat =
        kind === 'thatch_foundation'
          ? thatchMat
          : kind === 'wood_foundation'
          ? woodMat
          : kind === 'stone_foundation'
          ? stoneMat
          : metalMat;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.48, 3.8), mat);
      slab.position.y = 0.24;
      group.add(slab);
      return { group };
    }

    if (
      kind === 'thatch_wall' ||
      kind === 'wood_wall' ||
      kind === 'stone_wall' ||
      kind === 'metal_wall'
    ) {
      const mat =
        kind === 'thatch_wall'
          ? thatchMat
          : kind === 'wood_wall'
          ? woodMat
          : kind === 'stone_wall'
          ? stoneMat
          : metalMat;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.1, 0.38), mat);
      wall.position.y = 1.55;
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(3.86, 0.2, 0.44),
        kind === 'metal_wall' ? darkMetalMat : darkWoodMat
      );
      trim.position.y = 3.12;
      group.add(wall, trim);
      return { group };
    }

    if (kind === 'wood_door') {
      const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.1, 0.38), woodMat);
      leftPost.position.set(-1.42, 1.55, 0);
      const rightPost = leftPost.clone();
      rightPost.position.x = 1.42;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.65, 0.4), darkWoodMat);
      lintel.position.set(0, 2.78, 0);
      const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.72, 2.35, 0.16), darkWoodMat);
      doorLeaf.position.set(-0.65, 1.2, 0.52);
      doorLeaf.rotation.y = 0.85;
      group.add(leftPost, rightPost, lintel, doorLeaf);
      return { group };
    }

    // dino_gate: Cổng đá khổng lồ cho khủng long đi qua & dựng chuồng/bẫy
    const postL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 5.4, 1.15), stoneMat);
    postL.position.set(-2.35, 2.7, 0);
    const postR = postL.clone();
    postR.position.x = 2.35;
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(5.9, 1.05, 1.25), trimStoneMat);
    archTop.position.set(0, 5.45, 0);
    group.add(postL, postR, archTop);
    return { group };
  }

  public updateGhostPreview(
    kind: TrapItemKey | null,
    playerPos: THREE.Vector3,
    yaw: number
  ): void {
    if (!kind) {
      this.clearGhost();
      return;
    }

    if (this.ghostKind !== kind) {
      this.clearGhost();
      this.ghostKind = kind;
      const built = this.createTrapMesh(kind, true);
      this.ghostGroup = built.group;
      this.group.add(this.ghostGroup);
    }

    if (!this.ghostGroup) return;

    const spec = getStructureSpecs(kind);
    const tx = playerPos.x - Math.sin(yaw) * spec.placeDist;
    const tz = playerPos.z - Math.cos(yaw) * spec.placeDist;
    const ty = this.world.getTerrainHeight(tx, tz);

    this.ghostPosition.set(tx, ty, tz);
    this.ghostRotationY = yaw;
    this.ghostGroup.position.set(tx, ty, tz);
    this.ghostGroup.rotation.y = yaw;

    const minOverlap = kind.endsWith('foundation') || kind.endsWith('wall') ? 0.9 : 1.25;
    const tooCloseToOther = this.traps.some(
      (t) => Math.hypot(t.position.x - tx, t.position.z - tz) < minOverlap
    );
    const valid = ty > 0.15 && !tooCloseToOther;
    this.ghostValid = valid;

    const colorHex = valid ? 0x22c55e : 0xef4444;
    const emissiveHex = valid ? 0x16a34a : 0xb91c1c;
    this.ghostGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.color.setHex(colorHex);
        obj.material.emissive.setHex(emissiveHex);
      }
    });
  }

  public clearGhost(): void {
    if (this.ghostGroup) {
      this.group.remove(this.ghostGroup);
      disposeObjectGroup(this.ghostGroup);
      this.ghostGroup = null;
    }
    this.ghostKind = null;
    this.ghostValid = false;
  }

  public placeActiveTrap(kind: TrapItemKey): boolean {
    const store = useGameStore.getState();
    if (!this.ghostGroup || this.ghostKind !== kind) return false;

    if (!this.ghostValid) {
      store.pushNotice('Không thể đặt ở đây (quá sát công trình khác hoặc ngập nước)!', 'warning');
      return false;
    }

    if (!store.consumeItemById(kind, 1)) return false;

    this.idSeq += 1;
    const id = `${kind}-${Date.now().toString(36)}-${this.idSeq}`;
    const spec = getStructureSpecs(kind);
    const built = this.createTrapMesh(kind, false);
    built.group.position.copy(this.ghostPosition);
    built.group.rotation.y = this.ghostRotationY;

    const enableShadow = this.quality !== 'low';
    built.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = enableShadow;
        obj.receiveShadow = enableShadow;
      }
    });

    this.group.add(built.group);
    this.traps.push({
      id,
      kind,
      position: this.ghostPosition.clone(),
      rotationY: this.ghostRotationY,
      radius: spec.radius,
      blocksMovement: spec.blocksMovement,
      isHeatSource: spec.isHeatSource,
      triggered: false,
      trappedDinoId: null,
      expireTimer: 0,
      group: built.group,
      jawLeft: built.jawLeft,
      jawRight: built.jawRight,
      flameMesh: built.flameMesh,
      snapProgress: 0,
    });

    // Đăng ký điểm hồi sinh nếu đặt Túi ngủ hoặc Giường gỗ
    if (kind === 'sleeping_bag' || kind === 'simple_bed') {
      store.setRespawnPoint({
        x: this.ghostPosition.x,
        y: this.ghostPosition.y + 0.35,
        z: this.ghostPosition.z,
        kind,
        trapId: id,
      });
    }

    this.spawnParticles(this.ghostPosition, spec.isHeatSource ? 0xf97316 : 0x94a3b8, 6);
    const label = ITEMS[kind].name;
    const extraMsg =
      kind === 'stone_pillar'
        ? ' Xếp thành chữ U chừa khe nhỏ để nhốt quái lớn.'
        : kind === 'large_bear_trap'
        ? ' Dụ quái lớn giẫm vào để kẹp 12s.'
        : kind === 'campfire'
        ? ' Lại gần bấm [E] để nướng Thịt sống thành Thịt chín + Than củi!'
        : kind === 'sleeping_bag'
        ? ' Đã lưu điểm hồi sinh 1 lần tại đây!'
        : kind === 'simple_bed'
        ? ' Đã lưu điểm hồi sinh cố định tại đây!'
        : '';
    store.pushNotice(`Đã đặt ${label}!${extraMsg}`);
    this.onTrapPlaced?.({
      id,
      kind,
      position: {
        x: this.ghostPosition.x,
        y: this.ghostPosition.y,
        z: this.ghostPosition.z,
      },
      rotationY: this.ghostRotationY,
    });
    return true;
  }

  public applyRemoteTrapPlace(st: {
    id: string;
    kind: TrapItemKey;
    position: { x: number; y: number; z: number };
    rotationY: number;
  }): void {
    if (!ITEMS[st.kind]) return;
    if (this.traps.some((t) => t.id === st.id)) return;
    const spec = getStructureSpecs(st.kind);
    const built = this.createTrapMesh(st.kind, false);
    const pos = new THREE.Vector3(st.position.x, st.position.y, st.position.z);
    built.group.position.copy(pos);
    built.group.rotation.y = st.rotationY;
    const enableShadow = this.quality !== 'low';
    built.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = enableShadow;
        obj.receiveShadow = enableShadow;
      }
    });
    this.group.add(built.group);
    this.traps.push({
      id: st.id,
      kind: st.kind,
      position: pos,
      rotationY: st.rotationY,
      radius: spec.radius,
      blocksMovement: spec.blocksMovement,
      isHeatSource: spec.isHeatSource,
      triggered: false,
      trappedDinoId: null,
      expireTimer: 0,
      group: built.group,
      jawLeft: built.jawLeft,
      jawRight: built.jawRight,
      flameMesh: built.flameMesh,
      snapProgress: 0,
    });
    this.spawnParticles(pos, 0x94a3b8, 5);
  }

  public applyRemoteTrapRemove(trapId: string): void {
    this.removeTrapById(trapId);
  }

  public removeTrapById(trapId: string): void {
    const idx = this.traps.findIndex((t) => t.id === trapId);
    if (idx === -1) return;
    const [trap] = this.traps.splice(idx, 1);
    this.group.remove(trap.group);
    disposeObjectGroup(trap.group);
  }

  public isNearHeatSource(pos: THREE.Vector3, radius = 9.5): boolean {
    const rSq = radius * radius;
    for (const trap of this.traps) {
      if (!trap.isHeatSource) continue;
      const dx = trap.position.x - pos.x;
      const dz = trap.position.z - pos.z;
      if (dx * dx + dz * dz <= rSq) return true;
    }
    return false;
  }

  /** Nướng 1 Thịt sống / Thịt cá ngay trên Lửa trại đã đặt -> +1 Thịt chín & +1 Than củi */
  public cookAtCampfire(trapId: string): boolean {
    const trap = this.traps.find((t) => t.id === trapId && t.kind === 'campfire');
    if (!trap) return false;
    const store = useGameStore.getState();
    const usedMeat =
      store.consumeItemById('raw_meat', 1) || store.consumeItemById('raw_fish', 1);
    if (!usedMeat) {
      store.pushNotice('Cần có Thịt sống hoặc Thịt cá trong túi để nướng trên Lửa trại!', 'warning');
      return false;
    }
    store.addResources({ cooked_meat: 1, charcoal: 1 }, 10);
    this.spawnParticles(trap.position, 0xfb923c, 6);
    return true;
  }

  public resolvePlayerCollisions(position: THREE.Vector3, playerRadius: number): void {
    for (const trap of this.traps) {
      if (!trap.blocksMovement) continue;
      const dx = position.x - trap.position.x;
      const dz = position.z - trap.position.z;
      const minDist = trap.radius + playerRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq > 0.0001 && distSq < minDist * minDist) {
        const d = Math.sqrt(distSq);
        const push = (minDist - d) / d;
        position.x += dx * push;
        position.z += dz * push;
      }
    }
  }

  public resolveDinoCollisions(
    position: THREE.Vector3,
    dinoRadius: number,
    sizeClass: DinoSizeClass
  ): void {
    const extraMargin = sizeClass === 'large' ? 0.25 : 0.05;
    for (const trap of this.traps) {
      if (!trap.blocksMovement) continue;
      const dx = position.x - trap.position.x;
      const dz = position.z - trap.position.z;
      const minDist = trap.radius + dinoRadius + extraMargin;
      const distSq = dx * dx + dz * dz;
      if (distSq > 0.0001 && distSq < minDist * minDist) {
        const d = Math.sqrt(distSq);
        const push = (minDist - d) / d;
        position.x += dx * push;
        position.z += dz * push;
      }
    }
  }

  /**
   * Kiểm tra kích hoạt Bẫy Gấu (`bear_trap` / `large_bear_trap`, bán kính 3.5m):
   * - Kéo Wyvern Bão Táp / thú bay sà thấp (độ cao cách mặt đất <= 6.5m) xuống đất & làm tê liệt hoàn toàn 20 giây!
   * - Giữ chân thú săn mồi / quái vừa & lớn trên mặt đất trong 10 giây (12 giây với Bẫy gấu lớn).
   */
  public tryTriggerBearTrap(
    dinoId: string,
    dinoPos: THREE.Vector3,
    sizeClass: DinoSizeClass,
    isFlyer: boolean,
    isStormWyvern: boolean,
    dinoDisplayName: string
  ): BearTrapTriggerResult | null {
    if (!isStormWyvern && !isFlyer && sizeClass !== 'medium' && sizeClass !== 'large') {
      return null;
    }

    for (const trap of this.traps) {
      if ((trap.kind !== 'bear_trap' && trap.kind !== 'large_bear_trap') || trap.triggered) {
        continue;
      }
      const dx = dinoPos.x - trap.position.x;
      const dz = dinoPos.z - trap.position.z;
      if (dx * dx + dz * dz > BEAR_TRAP_TRIGGER_RADIUS * BEAR_TRAP_TRIGGER_RADIUS) {
        continue;
      }
      const heightAboveTrap = dinoPos.y - trap.position.y;
      if (heightAboveTrap > BEAR_TRAP_AERIAL_MAX_HEIGHT) {
        continue;
      }

      const holdSeconds =
        isStormWyvern || isFlyer
          ? BEAR_TRAP_FLYER_HOLD_SECONDS
          : trap.kind === 'large_bear_trap'
          ? 12
          : BEAR_TRAP_GROUND_HOLD_SECONDS;

      trap.triggered = true;
      trap.trappedDinoId = dinoId;
      trap.expireTimer = holdSeconds;
      this.playBearTrapSnapSound(trap.position);
      this.spawnParticles(trap.position, 0xf59e0b, 12);
      useGameStore
        .getState()
        .pushNotice(
          isStormWyvern || isFlyer
            ? `🪤 Bẫy Gấu đã kéo ${dinoDisplayName} xuống đất & làm tê liệt hoàn toàn ${holdSeconds} giây!`
            : `🪤 Bẫy Gấu đã sập! Làm tê liệt ${dinoDisplayName} tại chỗ trong ${holdSeconds} giây!`,
          'levelup'
        );
      return {
        trapId: trap.id,
        duration: holdSeconds,
        trapX: trap.position.x,
        trapY: trap.position.y,
        trapZ: trap.position.z,
      };
    }
    return null;
  }

  /** Đồng bộ trạng thái Bẫy Gấu vừa sập từ đồng đội trong phòng Co-op */
  public applyRemoteBearTrapTriggered(trapId: string, duration: number): void {
    const trap = this.traps.find((t) => t.id === trapId);
    if (!trap || trap.triggered) return;
    trap.triggered = true;
    trap.expireTimer = Math.max(1, duration);
    this.playBearTrapSnapSound(trap.position);
    this.spawnParticles(trap.position, 0xf59e0b, 10);
  }

  public findNearestTrap(playerPos: THREE.Vector3, maxDist = 4.6): TrapHint | null {
    let best: PlacedTrap | null = null;
    let bestDist = maxDist;
    for (const trap of this.traps) {
      const dist = Math.hypot(
        trap.position.x - playerPos.x,
        trap.position.z - playerPos.z
      );
      if (dist <= bestDist) {
        bestDist = dist;
        best = trap;
      }
    }
    if (!best) return null;
    return {
      id: best.id,
      kind: best.kind,
      name: ITEMS[best.kind].name,
      triggered: best.triggered,
      distance: Number(bestDist.toFixed(1)),
      canCook: best.kind === 'campfire',
    };
  }

  /**
   * Thu hồi / tháo dỡ bất kỳ bẫy hoặc công trình nào -> hoàn trả 50% nguyên liệu công thức!
   */
  public dismantleTrap(trapId: string): boolean {
    const idx = this.traps.findIndex((t) => t.id === trapId);
    if (idx === -1) return false;
    const [trap] = this.traps.splice(idx, 1);

    this.spawnParticles(trap.position, 0x94a3b8, 6);
    this.group.remove(trap.group);
    disposeObjectGroup(trap.group);

    const store = useGameStore.getState();
    if (store.respawnPoint?.trapId === trapId) {
      store.setRespawnPoint(null);
    }

    const recipe = RECIPES.find((r) => r.outputItemId === trap.kind);
    const refund: Partial<Record<ItemId, number>> = {};
    if (recipe) {
      for (const ing of recipe.ingredients) {
        const half = Math.max(1, Math.floor(ing.amount * 0.5));
        refund[ing.itemId] = (refund[ing.itemId] ?? 0) + half;
      }
    } else {
      refund.wood = 2;
      refund.stone = 2;
    }

    store.addResources(refund, 0);
    store.pushNotice(`Đã thu hồi ${ITEMS[trap.kind].name} (hoàn 50% nguyên liệu)`);
    this.onTrapRemoved?.(trapId);
    return true;
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const enable = quality !== 'low';
    for (const trap of this.traps) {
      trap.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = enable;
          obj.receiveShadow = enable;
        }
      });
    }
  }

  public update(dt: number, focusPos: THREE.Vector3, cullRadius: number): void {
    this.elapsed += dt;
    const cullSq = cullRadius * cullRadius;

    for (let i = this.traps.length - 1; i >= 0; i--) {
      const trap = this.traps[i];
      const dx = trap.position.x - focusPos.x;
      const dz = trap.position.z - focusPos.z;
      const inView = dx * dx + dz * dz <= cullSq;
      if (trap.group.visible !== inView) {
        trap.group.visible = inView;
      }

      if (trap.flameMesh && inView) {
        const flicker = 1 + Math.sin(this.elapsed * 16 + i) * 0.14;
        trap.flameMesh.scale.set(flicker, 1 + Math.cos(this.elapsed * 21 + i) * 0.2, flicker);
      }

      if ((trap.kind === 'bear_trap' || trap.kind === 'large_bear_trap') && trap.triggered) {
        if (trap.snapProgress < 1) {
          trap.snapProgress = Math.min(1, trap.snapProgress + dt * 10);
          const angle = trap.snapProgress * 0.92;
          if (trap.jawLeft) trap.jawLeft.rotation.z = angle;
          if (trap.jawRight) trap.jawRight.rotation.z = -angle;
        }

        trap.expireTimer -= dt;
        if (trap.expireTimer <= 0) {
          this.spawnParticles(trap.position, 0x64748b, 8);
          this.group.remove(trap.group);
          disposeObjectGroup(trap.group);
          this.traps.splice(i, 1);
        }
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.velocity.y -= 14 * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.scale.setScalar(Math.max(0.01, 1 - p.life / p.maxLife));
    }
  }

  private spawnParticles(origin: THREE.Vector3, colorHex: number, count: number): void {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.75,
      flatShading: true,
    });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeom, mat);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.9,
        origin.y + 0.5 + Math.random() * 0.6,
        origin.z + (Math.random() - 0.5) * 0.9
      );
      this.group.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 4.5,
          2.6 + Math.random() * 2.5,
          (Math.random() - 0.5) * 4.5
        ),
        life: 0,
        maxLife: 0.55,
      });
    }
  }

  public serializeTraps(): Array<{
    id: string;
    kind: TrapItemKey;
    position: { x: number; y: number; z: number };
    rotationY: number;
  }> {
    return this.traps
      .filter((t) => !t.triggered)
      .map((t) => ({
        id: t.id,
        kind: t.kind,
        position: { x: t.position.x, y: t.position.y, z: t.position.z },
        rotationY: t.rotationY,
      }));
  }

  public clearAllTraps(): void {
    for (const trap of this.traps) {
      this.group.remove(trap.group);
      disposeObjectGroup(trap.group);
    }
    this.traps = [];
  }

  public restoreTraps(
    list: Array<{
      id: string;
      kind: TrapItemKey;
      position: { x: number; y: number; z: number };
      rotationY: number;
    }>
  ): void {
    this.clearAllTraps();
    const enableShadow = this.quality !== 'low';
    for (const st of list) {
      if (!ITEMS[st.kind]) continue;
      this.idSeq += 1;
      const spec = getStructureSpecs(st.kind);
      const built = this.createTrapMesh(st.kind, false);
      const pos = new THREE.Vector3(st.position.x, st.position.y, st.position.z);
      built.group.position.copy(pos);
      built.group.rotation.y = st.rotationY;
      built.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = enableShadow;
          obj.receiveShadow = enableShadow;
        }
      });
      this.group.add(built.group);
      this.traps.push({
        id: st.id || `${st.kind}-${this.idSeq}`,
        kind: st.kind,
        position: pos,
        rotationY: st.rotationY,
        radius: spec.radius,
        blocksMovement: spec.blocksMovement,
        isHeatSource: spec.isHeatSource,
        triggered: false,
        trappedDinoId: null,
        expireTimer: 0,
        group: built.group,
        jawLeft: built.jawLeft,
        jawRight: built.jawRight,
        flameMesh: built.flameMesh,
        snapProgress: 0,
      });
    }
  }

  public dispose(): void {
    this.clearGhost();
    this.particleGeom.dispose();
    for (const trap of this.traps) {
      this.group.remove(trap.group);
      disposeObjectGroup(trap.group);
    }
    this.traps = [];
    for (const p of this.particles) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
  }
}

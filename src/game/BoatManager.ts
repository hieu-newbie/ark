import * as THREE from 'three';
import { ITEMS } from '../data/items';
import {
  getItemSpoilTime,
  nextItemUid,
  tickInventoryListSpoil,
  useGameStore,
} from '../store/gameStore';
import {
  BoatHint,
  BoatItemKey,
  BoatMarker,
  BoatSnapshot,
  GraphicsQuality,
  InventoryItem,
} from '../types/game';
import type { DinoEntity, DinoManager } from './DinoManager';
import { soundManager } from './SoundManager';
import { getProceduralTextures } from './TextureGenerator';
import { disposeObjectGroup } from './ToolMeshFactory';
import { World } from './World';

export interface SerializedBoat {
  id: string;
  kind: BoatItemKey;
  hp: number;
  maxHp: number;
  position: { x: number; y: number; z: number };
  yaw: number;
  headlightOn?: boolean;
  inventory: InventoryItem[];
  ownerId?: string | null;
}

export interface BoatSpec {
  kind: BoatItemKey;
  name: string;
  maxHp: number;
  maxSpeed: number;
  turnSpeed: number;
  maxDinos: number;
  maxSlots: number;
  hasHeadlight: boolean;
  halfWidth: number;
  halfLength: number;
  deckHeight: number;
  helmLocal: { x: number; y: number; z: number };
  cameraDist: number;
  cameraHeight: number;
  dinoSlots: Array<{ x: number; z: number }>;
}

export const BOAT_SPECS: Record<BoatItemKey, BoatSpec> = {
  wooden_raft: {
    kind: 'wooden_raft',
    name: 'Bè Gỗ',
    maxHp: 1500,
    maxSpeed: 14,
    turnSpeed: 2.5,
    maxDinos: 3,
    maxSlots: 12,
    hasHeadlight: false,
    halfWidth: 2.65,
    halfLength: 3.55,
    deckHeight: 0.38,
    helmLocal: { x: 0, y: 0.38, z: -2.35 },
    cameraDist: 11.8,
    cameraHeight: 4.4,
    dinoSlots: [
      { x: 0, z: 1.55 },
      { x: -1.35, z: 0.15 },
      { x: 1.35, z: 0.15 },
    ],
  },
  motorboat: {
    kind: 'motorboat',
    name: 'Thuyền Máy',
    maxHp: 4000,
    maxSpeed: 32,
    turnSpeed: 3.2,
    maxDinos: 6,
    maxSlots: 24,
    hasHeadlight: true,
    halfWidth: 3.35,
    halfLength: 5.15,
    deckHeight: 0.62,
    helmLocal: { x: 0, y: 0.62, z: -3.05 },
    cameraDist: 15.8,
    cameraHeight: 5.6,
    dinoSlots: [
      { x: -1.5, z: 2.35 },
      { x: 1.5, z: 2.35 },
      { x: -1.65, z: 0.55 },
      { x: 1.65, z: 0.55 },
      { x: -1.45, z: -1.15 },
      { x: 1.45, z: -1.15 },
    ],
  },
};

export interface PlacedBoat {
  id: string;
  kind: BoatItemKey;
  hp: number;
  maxHp: number;
  position: THREE.Vector3;
  yaw: number;
  currentSpeed: number;
  rollAngle: number;
  pitchAngle: number;
  headlightOn: boolean;
  headlightManualOverride: boolean | null;
  inventory: InventoryItem[];
  passengerDinoIds: string[];
  ownerId: string | null;
  group: THREE.Group;
  hullPivot: THREE.Group;
  sailMesh?: THREE.Mesh;
  propellerGroup?: THREE.Group;
  headlightBeam?: THREE.Mesh;
  headlightLenses?: THREE.MeshStandardMaterial[];
  wakeAcc: number;
  netSyncAcc: number;
  bobSeed: number;
}

interface WakeFoamPuff {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
}

export class BoatManager {
  public readonly group = new THREE.Group();
  public onBoatPlaced?: (boat: SerializedBoat) => void;
  public onBoatRemoved?: (boatId: string) => void;
  public onBoatStateChanged?: (boat: SerializedBoat) => void;

  private boats: PlacedBoat[] = [];
  private wakePuffs: WakeFoamPuff[] = [];
  private oarSoundAcc = 0;
  private wakeGeom = new THREE.IcosahedronGeometry(0.28, 1);

  private ghostGroup: THREE.Group | null = null;
  private ghostKind: BoatItemKey | null = null;
  private ghostValid = false;
  private ghostPosition = new THREE.Vector3();
  private ghostYaw = 0;
  private manualRotationSteps = 0;

  private world: World;
  private quality: GraphicsQuality;
  private idSeq = 0;
  private elapsed = 0;
  private lastNightFactor = 0;

  private readonly _tmpVec1 = new THREE.Vector3();
  private readonly _tmpVec2 = new THREE.Vector3();

  constructor(world: World, quality: GraphicsQuality) {
    this.world = world;
    this.quality = quality;
  }

  public getBoats(): PlacedBoat[] {
    return this.boats;
  }

  public getBoatById(id: string): PlacedBoat | undefined {
    return this.boats.find((b) => b.id === id);
  }

  public rotateGhost(): void {
    this.manualRotationSteps = (this.manualRotationSteps + 1) % 8;
    const deg = this.manualRotationSteps * 45;
    useGameStore.getState().pushNotice(`Xoay hướng hạ thủy thuyền: ${deg}°`);
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const enableShadows = quality !== 'low';
    for (const boat of this.boats) {
      this.applyShadowsToBoat(boat.group, enableShadows);
    }
  }

  private applyShadowsToBoat(obj: THREE.Object3D, enable: boolean): void {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh && !child.userData.isContactShadow) {
        child.castShadow = enable;
        child.receiveShadow = enable;
      }
    });
  }

  // ============================================================================
  // DỰNG MÔ HÌNH 3D STYLIZED CHO BÈ GỖ & THUYỀN MÁY
  // ============================================================================

  private createBoatMesh(
    kind: BoatItemKey,
    isGhost = false
  ): {
    group: THREE.Group;
    hullPivot: THREE.Group;
    sailMesh?: THREE.Mesh;
    propellerGroup?: THREE.Group;
    headlightBeam?: THREE.Mesh;
    headlightLenses?: THREE.MeshStandardMaterial[];
  } {
    const tex = getProceduralTextures();
    const group = new THREE.Group();
    const hullPivot = new THREE.Group();
    group.add(hullPivot);

    // Đĩa Contact Shadow mềm dưới thân thuyền tạo độ bám mặt nước & bóng trên đáy cát nông
    if (!isGhost) {
      const spec = BOAT_SPECS[kind];
      const shadowPlane = new THREE.PlaneGeometry(spec.halfWidth * 2.35, spec.halfLength * 2.25);
      shadowPlane.rotateX(-Math.PI / 2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: tex.blobShadow,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      });
      const boatShadow = new THREE.Mesh(shadowPlane, shadowMat);
      boatShadow.userData.isContactShadow = true;
      boatShadow.position.y = -0.08;
      boatShadow.renderOrder = 0;
      group.add(boatShadow);
    }

    if (kind === 'wooden_raft') {
      const logMat = new THREE.MeshStandardMaterial({
        color: 0x7a5130,
        map: tex.barkDiffuse,
        bumpMap: tex.barkBump,
        bumpScale: 0.16,
        roughness: 0.9,
        metalness: 0.0,
        flatShading: true,
      });
      const plankMat = new THREE.MeshStandardMaterial({
        color: 0xa47449,
        map: tex.barkDiffuse,
        roughness: 0.88,
        metalness: 0.0,
        flatShading: true,
      });
      const ropeMat = new THREE.MeshStandardMaterial({
        color: 0xd4b282,
        map: tex.leatherDiffuse,
        roughness: 0.92,
        metalness: 0.0,
      });
      const sailMat = new THREE.MeshStandardMaterial({
        color: 0xf5ead6,
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.DoubleSide,
      });
      const chestMat = new THREE.MeshStandardMaterial({
        color: 0x6b4226,
        map: tex.barkDiffuse,
        roughness: 0.86,
        metalness: 0.0,
        flatShading: true,
      });
      const metalTrimMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        metalness: 0.65,
        roughness: 0.4,
      });

      // 8 thân gỗ tròn ghép thành phao bè nổi chắc chắn
      const logCount = 8;
      const logSpacing = 0.62;
      const startX = -((logCount - 1) * logSpacing) * 0.5;
      for (let i = 0; i < logCount; i++) {
        const edgeShorten = i === 0 || i === logCount - 1 ? 0.5 : 0;
        const logLen = 6.9 - edgeShorten;
        const logGeom = new THREE.CylinderGeometry(0.28, 0.28, logLen, 10);
        logGeom.rotateX(Math.PI / 2);
        const logMesh = new THREE.Mesh(logGeom, logMat);
        logMesh.position.set(startX + i * logSpacing, 0.04, edgeShorten * 0.12);
        hullPivot.add(logMesh);
      }

      // 4 thanh ngang buộc dây thừng + mặt sàn ván gỗ rộng phẳng để chở 3 thú
      for (const lz of [-2.55, -0.85, 0.85, 2.55]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.16, 0.28), ropeMat);
        beam.position.set(0, 0.28, lz);
        hullPivot.add(beam);
      }

      const deck = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.12, 6.55), plankMat);
      deck.position.set(0, 0.32, 0.05);
      hullPivot.add(deck);

      // Lan can thấp 2 bên mạn bè
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 5.6), plankMat);
        rail.position.set(side * 2.48, 0.82, 0.1);
        hullPivot.add(rail);
        for (const pz of [-2.4, -0.6, 1.2, 2.75]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.62, 7), logMat);
          post.position.set(side * 2.48, 0.58, pz);
          hullPivot.add(post);
        }
      }

      // Cột buồm gỗ đặt lệch phải phía mũi để không che tầm nhìn người lái + Cánh buồm vải đón gió
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 4.9, 8), logMat);
      mast.position.set(1.75, 2.75, 1.95);
      hullPivot.add(mast);

      const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.0, 8), logMat);
      yard.rotation.z = Math.PI / 2;
      yard.position.set(1.05, 4.35, 2.02);
      hullPivot.add(yard);

      const sailGeom = new THREE.PlaneGeometry(2.75, 2.45, 6, 4);
      const sPos = sailGeom.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sPos.count; i++) {
        const u = sPos.getX(i) / 1.375;
        const v = sPos.getY(i) / 1.225;
        const belly = (1 - u * u * 0.45) * (1 - v * v * 0.65) * 0.48;
        sPos.setZ(i, belly);
      }
      sailGeom.computeVertexNormals();
      const sailMesh = new THREE.Mesh(sailGeom, sailMat);
      sailMesh.position.set(1.05, 3.15, 2.15);
      hullPivot.add(sailMesh);

      // Rương khoang chứa đồ 12 ô tích hợp ở mạn sau trái
      const chestGroup = new THREE.Group();
      chestGroup.position.set(-1.68, 0.7, -2.25);
      const chestBody = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.65, 0.78), chestMat);
      const chestBand = new THREE.Mesh(new THREE.BoxGeometry(1.19, 0.1, 0.82), metalTrimMat);
      chestBand.position.y = 0.08;
      const chestLock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.08), metalTrimMat);
      chestLock.position.set(0, 0.04, 0.41);
      chestGroup.add(chestBody, chestBand, chestLock);
      hullPivot.add(chestGroup);

      // Bánh lái + cần lái bằng gỗ ở đuôi bè
      const helmStand = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, 0.36), logMat);
      helmStand.position.set(0, 0.82, -2.92);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 14), ropeMat);
      wheel.position.set(0, 1.18, -2.7);
      const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 0.85), plankMat);
      rudder.position.set(0, -0.05, -3.55);
      hullPivot.add(helmStand, wheel, rudder);

      return { group, hullPivot, sailMesh };
    }

    // === THUYỀN MÁY (MOTORBOAT): Thân thép mũi nhọn, sàn rộng chở 6 thú, cabin lái, chân vịt & đèn pha đêm ===
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      map: tex.metalBrushedDiffuse,
      bumpMap: tex.metalBrushedBump,
      bumpScale: 0.08,
      metalness: 0.62,
      roughness: 0.42,
      flatShading: true,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.5,
      metalness: 0.25,
      flatShading: true,
    });
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      map: tex.metalBrushedDiffuse,
      roughness: 0.68,
      metalness: 0.45,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.78,
      roughness: 0.28,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      roughness: 0.15,
      metalness: 0.3,
    });
    const engineMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.72,
      roughness: 0.36,
    });
    const lockerMat = new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      map: tex.metalBrushedDiffuse,
      metalness: 0.45,
      roughness: 0.45,
    });

    // Thân chính + Mũi tàu vát nhọn rẽ sóng
    const mainHull = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.12, 8.2), hullMat);
    mainHull.position.set(0, 0.05, -0.55);
    hullPivot.add(mainHull);

    const bowGeom = new THREE.ConeGeometry(4.45, 2.9, 4);
    bowGeom.rotateY(Math.PI / 4);
    bowGeom.rotateX(Math.PI / 2);
    bowGeom.scale(1.01, 0.18, 1.0);
    const bowProw = new THREE.Mesh(bowGeom, hullMat);
    bowProw.position.set(0, 0.08, 4.95);
    hullPivot.add(bowProw);

    // Đường viền mạn tàu màu cam nổi bật trên nền đại dương xanh
    const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 8.25), trimMat);
    stripeL.position.set(-3.24, 0.38, -0.55);
    const stripeR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 8.25), trimMat);
    stripeR.position.set(3.24, 0.38, -0.55);
    hullPivot.add(stripeL, stripeR);

    // Mặt sàn chống trượt rộng rãi (chở 6 thú thuần)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(6.05, 0.12, 8.2), deckMat);
    deck.position.set(0, 0.62, -0.45);
    hullPivot.add(deck);

    // Lan can thép 2 bên mạn tàu
    for (const side of [-1, 1]) {
      const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 7.6, 8), railMat);
      topRail.rotation.x = Math.PI / 2;
      topRail.position.set(side * 3.05, 1.28, -0.35);
      hullPivot.add(topRail);
      for (const pz of [-3.9, -2.0, -0.1, 1.8, 3.4]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.68, 6), railMat);
        post.position.set(side * 3.05, 0.96, pz);
        hullPivot.add(post);
      }
    }

    // Khoang chứa đồ 24 ô (hòm container thép đặt ở mạn sau trái)
    const locker = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.92, 1.25), lockerMat);
    locker.position.set(-2.05, 1.08, -3.25);
    const lockerTrim = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 1.32), railMat);
    lockerTrim.position.set(-2.05, 1.52, -3.25);
    hullPivot.add(locker, lockerTrim);

    // Bàn điều khiển + kính chắn gió + vô-lăng thép ở đuôi tàu
    const consoleBody = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.1, 0.88), engineMat);
    consoleBody.position.set(0, 1.18, -2.35);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.68, 0.08), glassMat);
    windshield.position.set(0, 1.98, -2.05);
    windshield.rotation.x = -0.38;
    const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 8, 16), railMat);
    steeringWheel.position.set(0, 1.52, -2.82);
    steeringWheel.rotation.x = 0.25;
    hullPivot.add(consoleBody, windshield, steeringWheel);

    // Động cơ đôi ở đuôi tàu + Chân vịt quay dưới nước
    for (const sx of [-1.05, 1.05]) {
      const motorCowl = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.05, 1.05), engineMat);
      motorCowl.position.set(sx, 0.78, -4.85);
      const motorCap = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.18, 1.08), trimMat);
      motorCap.position.set(sx, 1.28, -4.85);
      hullPivot.add(motorCowl, motorCap);
    }

    const propellerGroup = new THREE.Group();
    propellerGroup.position.set(0, -0.1, -5.05);
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.06), railMat);
      blade.rotation.z = (i / 3) * Math.PI * 2;
      propellerGroup.add(blade);
    }
    hullPivot.add(propellerGroup);

    // Đèn pha đôi phía mũi tàu chiếu sáng đại dương ban đêm
    const headlightLenses: THREE.MeshStandardMaterial[] = [];
    for (const sx of [-1.7, 1.7]) {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.36, 10), engineMat);
      housing.rotation.x = Math.PI / 2;
      housing.position.set(sx, 0.92, 3.62);
      const lensMat = new THREE.MeshStandardMaterial({
        color: 0xfef9c3,
        emissive: 0xfef08a,
        emissiveIntensity: 0.2,
        roughness: 0.15,
      });
      headlightLenses.push(lensMat);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.19, 10), lensMat);
      lens.position.set(sx, 0.92, 3.81);
      hullPivot.add(housing, lens);
    }

    // Thay SpotLight động (gây biên dịch lại shader toàn cảnh) bằng chùm tia đèn pha Additive + nguồn sáng từ Fixed PointLight Pool
    let headlightBeam: THREE.Mesh | undefined;
    if (!isGhost) {
      const beamGeom = new THREE.ConeGeometry(2.6, 13.5, 10, 1, true);
      beamGeom.translate(0, -6.75, 0);
      beamGeom.rotateX(Math.PI / 2);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfff7d6,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      headlightBeam = new THREE.Mesh(beamGeom, beamMat);
      headlightBeam.position.set(0, 1.05, 3.85);
      headlightBeam.visible = false;
      hullPivot.add(headlightBeam);
    }

    return { group, hullPivot, propellerGroup, headlightBeam, headlightLenses };
  }

  // ============================================================================
  // BÓNG XEM TRƯỚC (GHOST PREVIEW) & HẠ THỦY XUỐNG MẶT NƯỚC
  // ============================================================================

  public clearGhost(): void {
    if (!this.ghostGroup) return;
    this.group.remove(this.ghostGroup);
    disposeObjectGroup(this.ghostGroup);
    this.ghostGroup = null;
    this.ghostKind = null;
    this.ghostValid = false;
  }

  private isWaterClearForBoat(
    x: number,
    z: number,
    yaw: number,
    spec: BoatSpec,
    ignoreBoatId?: string
  ): boolean {
    const centerH = this.world.getTerrainHeight(x, z);
    if (centerH >= -0.5) return false;

    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    // Kiểm tra mũi, đuôi và 2 mạn thuyền không bị cắm vào bờ đất cao
    const probes: Array<[number, number]> = [
      [fwdX * (spec.halfLength * 0.85), fwdZ * (spec.halfLength * 0.85)],
      [-fwdX * (spec.halfLength * 0.85), -fwdZ * (spec.halfLength * 0.85)],
      [rightX * (spec.halfWidth * 0.85), rightZ * (spec.halfWidth * 0.85)],
      [-rightX * (spec.halfWidth * 0.85), -rightZ * (spec.halfWidth * 0.85)],
    ];
    for (let i = 0; i < probes.length; i++) {
      const h = this.world.getTerrainHeight(x + probes[i][0], z + probes[i][1]);
      if (h > -0.18) return false;
    }

    // Không chồng lên thuyền khác
    for (const other of this.boats) {
      if (other.id === ignoreBoatId) continue;
      const otherSpec = BOAT_SPECS[other.kind];
      const minSep = spec.halfLength + otherSpec.halfLength - 1.2;
      const dist = Math.hypot(other.position.x - x, other.position.z - z);
      if (dist < minSep) return false;
    }

    return true;
  }

  public updateGhostPreview(
    kind: BoatItemKey | null,
    playerPos: THREE.Vector3,
    playerYaw: number
  ): void {
    if (!kind) {
      this.clearGhost();
      return;
    }

    if (this.ghostKind !== kind || !this.ghostGroup) {
      this.clearGhost();
      const built = this.createBoatMesh(kind, true);
      built.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false;
          obj.receiveShadow = false;
          obj.material = new THREE.MeshStandardMaterial({
            color: 0x22c55e,
            transparent: true,
            opacity: 0.45,
            depthWrite: false,
          });
        }
      });
      this.ghostGroup = built.group;
      this.ghostKind = kind;
      this.group.add(this.ghostGroup);
    }

    const spec = BOAT_SPECS[kind];
    const lookDist = kind === 'motorboat' ? 9.5 : 7.8;
    const gx = playerPos.x - Math.sin(playerYaw) * lookDist;
    const gz = playerPos.z - Math.cos(playerYaw) * lookDist;
    const gy = this.world.waterLevel;
    const gyaw = playerYaw + Math.PI + this.manualRotationSteps * (Math.PI / 4);

    this.ghostPosition.set(gx, gy, gz);
    this.ghostYaw = gyaw;
    this.ghostValid = this.isWaterClearForBoat(gx, gz, gyaw, spec);

    this.ghostGroup.position.copy(this.ghostPosition);
    this.ghostGroup.rotation.y = this.ghostYaw;
    const tint = this.ghostValid ? 0x22c55e : 0xef4444;
    this.ghostGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.color.setHex(tint);
      }
    });
  }

  public placeActiveBoat(kind: BoatItemKey, ownerId: string): boolean {
    const store = useGameStore.getState();
    if (!this.ghostGroup || this.ghostKind !== kind || !this.ghostValid) {
      store.pushNotice(
        'Hãy đứng ven bờ và nhìn ra vùng nước sâu (độ sâu > 0.5m) đến khi bóng thuyền chuyển xanh lá!',
        'warning'
      );
      return false;
    }

    if (!store.consumeItemById(kind, 1)) {
      store.pushNotice(`Không tìm thấy ${ITEMS[kind].name} trong túi đồ!`, 'warning');
      return false;
    }

    this.idSeq += 1;
    const id = `boat-${Date.now().toString(36)}-${this.idSeq}`;
    const boat = this.spawnBoatEntity({
      id,
      kind,
      hp: BOAT_SPECS[kind].maxHp,
      maxHp: BOAT_SPECS[kind].maxHp,
      position: {
        x: this.ghostPosition.x,
        y: this.world.waterLevel,
        z: this.ghostPosition.z,
      },
      yaw: this.ghostYaw,
      headlightOn: false,
      inventory: [],
      ownerId,
    });

    this.spawnSplashParticles(boat.position, 10);
    this.clearGhost();
    store.pushNotice(
      `⛵ Đã hạ thủy ${BOAT_SPECS[kind].name}! Lại gần bấm [E] để Lái thuyền hoặc mở Khoang đồ.`,
      'levelup'
    );
    this.onBoatPlaced?.(this.serializeSingleBoat(boat));
    return true;
  }

  private spawnBoatEntity(data: SerializedBoat): PlacedBoat {
    const spec = BOAT_SPECS[data.kind] ?? BOAT_SPECS.wooden_raft;
    const built = this.createBoatMesh(spec.kind, false);
    const pos = new THREE.Vector3(data.position.x, this.world.waterLevel, data.position.z);
    built.group.position.copy(pos);
    built.group.rotation.y = data.yaw ?? 0;
    this.applyShadowsToBoat(built.group, this.quality !== 'low');
    this.group.add(built.group);

    const entity: PlacedBoat = {
      id: data.id,
      kind: spec.kind,
      hp: Math.max(1, Math.min(spec.maxHp, data.hp ?? spec.maxHp)),
      maxHp: spec.maxHp,
      position: pos,
      yaw: data.yaw ?? 0,
      currentSpeed: 0,
      rollAngle: 0,
      pitchAngle: 0,
      headlightOn: Boolean(data.headlightOn),
      headlightManualOverride: null,
      inventory: Array.isArray(data.inventory) ? data.inventory.map((it) => ({ ...it })) : [],
      passengerDinoIds: [],
      ownerId: data.ownerId ?? null,
      group: built.group,
      hullPivot: built.hullPivot,
      sailMesh: built.sailMesh,
      propellerGroup: built.propellerGroup,
      headlightBeam: built.headlightBeam,
      headlightLenses: built.headlightLenses,
      wakeAcc: 0,
      netSyncAcc: 0,
      bobSeed: Math.random() * Math.PI * 2,
    };

    this.boats.push(entity);
    return entity;
  }

  // ============================================================================
  // TÌM THUYỀN GẦN NHẤT, SÀN BOONG ĐI BỘ ĐƯỢC & SNAPSHOT UI
  // ============================================================================

  public findNearestBoat(playerPos: THREE.Vector3, maxEdgeDist = 5.5): BoatHint | null {
    let best: PlacedBoat | null = null;
    let bestEdgeDist = maxEdgeDist;

    for (let i = 0; i < this.boats.length; i++) {
      const b = this.boats[i];
      const spec = BOAT_SPECS[b.kind];
      const dx = playerPos.x - b.position.x;
      const dz = playerPos.z - b.position.z;
      const cos = Math.cos(-b.yaw);
      const sin = Math.sin(-b.yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const cx = Math.max(-spec.halfWidth, Math.min(spec.halfWidth, lx));
      const cz = Math.max(-spec.halfLength, Math.min(spec.halfLength, lz));
      const edgeDist = Math.hypot(lx - cx, lz - cz);
      const centerDist = Math.hypot(dx, dz);
      const effDist = Math.min(edgeDist, centerDist);

      if (effDist <= bestEdgeDist) {
        bestEdgeDist = effDist;
        best = b;
      }
    }

    if (!best) return null;
    const spec = BOAT_SPECS[best.kind];
    return {
      id: best.id,
      kind: best.kind,
      name: spec.name,
      hp: Math.ceil(best.hp),
      maxHp: best.maxHp,
      distance: Number(bestEdgeDist.toFixed(1)),
      cargoUsed: best.inventory.length,
      maxSlots: spec.maxSlots,
      passengerCount: best.passengerDinoIds.length,
      maxDinos: spec.maxDinos,
      hasHeadlight: spec.hasHeadlight,
    };
  }

  /** Cho phép người chơi đứng và đi lại vững chắc trên boong Bè Gỗ / Thuyền Máy */
  public getSupportDeckY(x: number, z: number): number | null {
    for (let i = 0; i < this.boats.length; i++) {
      const b = this.boats[i];
      const spec = BOAT_SPECS[b.kind];
      const dx = x - b.position.x;
      const dz = z - b.position.z;
      const cos = Math.cos(-b.yaw);
      const sin = Math.sin(-b.yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= spec.halfWidth + 0.15 && Math.abs(lz) <= spec.halfLength + 0.15) {
        return this.world.waterLevel + spec.deckHeight;
      }
    }
    return null;
  }

  public getHelmWorldPosition(boat: PlacedBoat, out: THREE.Vector3): THREE.Vector3 {
    const spec = BOAT_SPECS[boat.kind];
    const cos = Math.cos(boat.yaw);
    const sin = Math.sin(boat.yaw);
    const wx = boat.position.x + spec.helmLocal.x * cos + spec.helmLocal.z * sin;
    const wz = boat.position.z - spec.helmLocal.x * sin + spec.helmLocal.z * cos;
    const wy = this.world.waterLevel + spec.helmLocal.y + boat.hullPivot.position.y;
    return out.set(wx, wy, wz);
  }

  public getSafeDismountPosition(boat: PlacedBoat, out: THREE.Vector3): THREE.Vector3 {
    const spec = BOAT_SPECS[boat.kind];
    const fwdX = Math.sin(boat.yaw);
    const fwdZ = Math.cos(boat.yaw);
    const rightX = Math.cos(boat.yaw);
    const rightZ = -Math.sin(boat.yaw);

    // Nếu sát bờ đất (< 6.5m ở mạn/mũi), bước thẳng lên bờ khô an toàn!
    const shoreCandidates: Array<[number, number]> = [
      [boat.position.x + fwdX * (spec.halfLength + 2.2), boat.position.z + fwdZ * (spec.halfLength + 2.2)],
      [boat.position.x + rightX * (spec.halfWidth + 2.2), boat.position.z + rightZ * (spec.halfWidth + 2.2)],
      [boat.position.x - rightX * (spec.halfWidth + 2.2), boat.position.z - rightZ * (spec.halfWidth + 2.2)],
      [boat.position.x - fwdX * (spec.halfLength + 2.2), boat.position.z - fwdZ * (spec.halfLength + 2.2)],
    ];
    for (let i = 0; i < shoreCandidates.length; i++) {
      const [sx, sz] = shoreCandidates[i];
      const sh = this.world.getTerrainHeight(sx, sz);
      if (sh >= this.world.waterLevel + 0.1) {
        return out.set(sx, sh + 0.08, sz);
      }
    }

    // Ngoài khơi -> đứng an toàn ngay trên boong thuyền trước bánh lái
    const deckX = boat.position.x + fwdX * (spec.helmLocal.z + 1.15);
    const deckZ = boat.position.z + fwdZ * (spec.helmLocal.z + 1.15);
    return out.set(deckX, this.world.waterLevel + spec.deckHeight + 0.05, deckZ);
  }

  public toBoatSnapshot(boat: PlacedBoat, dinos?: DinoManager): BoatSnapshot {
    const spec = BOAT_SPECS[boat.kind];
    const passengerNames: string[] = [];
    if (dinos) {
      for (const did of boat.passengerDinoIds) {
        const d = dinos.getDinoById(did);
        if (d) passengerNames.push(d.displayName);
      }
    }
    return {
      id: boat.id,
      kind: boat.kind,
      name: spec.name,
      hp: Math.ceil(boat.hp),
      maxHp: boat.maxHp,
      speed: Number(boat.currentSpeed.toFixed(1)),
      maxSpeed: spec.maxSpeed,
      maxSlots: spec.maxSlots,
      maxDinos: spec.maxDinos,
      passengerCount: boat.passengerDinoIds.length,
      passengerNames,
      hasHeadlight: spec.hasHeadlight,
      headlightOn: boat.headlightOn,
      inventory: boat.inventory.map((it) => ({ ...it })),
      position: {
        x: boat.position.x,
        y: boat.position.y,
        z: boat.position.z,
      },
    };
  }

  public getBoatMarkers(mountedBoatId: string | null): BoatMarker[] {
    return this.boats.map((b) => ({
      id: b.id,
      kind: b.kind,
      name: BOAT_SPECS[b.kind].name,
      x: b.position.x,
      z: b.position.z,
      isMounted: b.id === mountedBoatId,
    }));
  }

  public toggleHeadlight(boatId: string): boolean {
    const boat = this.getBoatById(boatId);
    if (!boat || !BOAT_SPECS[boat.kind].hasHeadlight) return false;
    boat.headlightOn = !boat.headlightOn;
    boat.headlightManualOverride = boat.headlightOn;
    this.syncBoatHeadlightVisuals(boat);
    useGameStore
      .getState()
      .pushNotice(
        boat.headlightOn ? '💡 Đã bật Đèn pha Thuyền Máy!' : 'Đã tắt Đèn pha Thuyền Máy.'
      );
    this.onBoatStateChanged?.(this.serializeSingleBoat(boat));
    return true;
  }

  // ============================================================================
  // LÁI THUYỀN, BỌT SÓNG, CHẶN VA CHẠM BỜ ĐẤT & CHỞ THÚ THUẦN VƯỢT ĐẢO
  // ============================================================================

  public driveBoat(
    boat: PlacedBoat,
    moveVec: THREE.Vector3,
    isMoving: boolean,
    isSprinting: boolean,
    dt: number,
    dinos: DinoManager
  ): void {
    const spec = BOAT_SPECS[boat.kind];
    const targetSpeed = isMoving ? spec.maxSpeed * (isSprinting ? 1.1 : 0.94) : 0;
    const accel = isMoving ? 14 : 9;
    boat.currentSpeed += (targetSpeed - boat.currentSpeed) * Math.min(1, dt * accel * 0.35);
    if (!isMoving && boat.currentSpeed < 0.15) boat.currentSpeed = 0;

    let yawDelta = 0;
    if (isMoving) {
      const targetYaw = Math.atan2(moveVec.x, moveVec.z);
      let diff = ((targetYaw - boat.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      const step = diff * Math.min(1, dt * spec.turnSpeed);
      boat.yaw += step;
      yawDelta = step / Math.max(0.001, dt);
    }

    // Nghiêng thân nhẹ khi bẻ lái & nâng mũi khi tăng tốc lướt sóng
    const targetRoll = THREE.MathUtils.clamp(-yawDelta * 0.085, -0.14, 0.14);
    const targetPitch = THREE.MathUtils.clamp(-(boat.currentSpeed / spec.maxSpeed) * 0.075, -0.09, 0);
    boat.rollAngle += (targetRoll - boat.rollAngle) * Math.min(1, dt * 6);
    boat.pitchAngle += (targetPitch - boat.pitchAngle) * Math.min(1, dt * 5);

    if (boat.currentSpeed > 0.05) {
      const fwdX = Math.sin(boat.yaw);
      const fwdZ = Math.cos(boat.yaw);
      const stepX = fwdX * boat.currentSpeed * dt;
      const stepZ = fwdZ * boat.currentSpeed * dt;

      const canGoBoth = this.canBoatNavigateTo(
        boat.position.x + stepX,
        boat.position.z + stepZ,
        boat.yaw,
        spec,
        boat.id
      );

      if (canGoBoth) {
        boat.position.x += stepX;
        boat.position.z += stepZ;
      } else {
        // Trượt êm dọc theo bờ biển thay vì kẹt cứng khi chạm bãi cạn
        const canGoX = this.canBoatNavigateTo(
          boat.position.x + stepX,
          boat.position.z,
          boat.yaw,
          spec,
          boat.id
        );
        const canGoZ = this.canBoatNavigateTo(
          boat.position.x,
          boat.position.z + stepZ,
          boat.yaw,
          spec,
          boat.id
        );
        if (canGoX) {
          boat.position.x += stepX * 0.72;
        } else if (canGoZ) {
          boat.position.z += stepZ * 0.72;
        } else {
          boat.currentSpeed *= 0.45;
        }
      }
    }

    boat.position.y = this.world.waterLevel;
    boat.group.position.copy(boat.position);
    boat.group.rotation.y = boat.yaw;

    // Khi thuyền bắt đầu di chuyển -> tự động đưa thú thuần (Đi theo / Tấn công) trong 10m lên boong!
    if (boat.currentSpeed > 0.8) {
      this.boardNearbyTamedDinos(boat, dinos);
    }

    // Hiệu ứng bọt sóng trắng phía sau đuôi thuyền khi lướt trên đại dương
    if (boat.currentSpeed > 1.2) {
      const spawnInterval = boat.kind === 'motorboat' ? 0.045 : 0.085;
      boat.wakeAcc += dt;
      if (boat.wakeAcc >= spawnInterval) {
        boat.wakeAcc = 0;
        this.spawnWakeFoam(boat);
      }
    }

    // Đồng bộ vị trí thuyền qua Co-op (12Hz khi đang chạy)
    boat.netSyncAcc += dt;
    if (boat.netSyncAcc >= 0.085) {
      boat.netSyncAcc = 0;
      this.onBoatStateChanged?.(this.serializeSingleBoat(boat));
    }
  }

  private canBoatNavigateTo(
    x: number,
    z: number,
    yaw: number,
    spec: BoatSpec,
    selfId: string
  ): boolean {
    // Tâm thuyền & 5 điểm mũi/mạn phải nằm trong vùng nước (chặn lao lên bờ đất cao > -0.35)
    if (this.world.getTerrainHeight(x, z) > -0.35) return false;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    const probes: Array<[number, number]> = [
      [fwdX * spec.halfLength, fwdZ * spec.halfLength],
      [fwdX * (spec.halfLength * 0.72) + rightX * (spec.halfWidth * 0.75), fwdZ * (spec.halfLength * 0.72) + rightZ * (spec.halfWidth * 0.75)],
      [fwdX * (spec.halfLength * 0.72) - rightX * (spec.halfWidth * 0.75), fwdZ * (spec.halfLength * 0.72) - rightZ * (spec.halfWidth * 0.75)],
      [rightX * (spec.halfWidth * 0.88), rightZ * (spec.halfWidth * 0.88)],
      [-rightX * (spec.halfWidth * 0.88), -rightZ * (spec.halfWidth * 0.88)],
    ];
    for (let i = 0; i < probes.length; i++) {
      if (this.world.getTerrainHeight(x + probes[i][0], z + probes[i][1]) > -0.25) {
        return false;
      }
    }

    for (const other of this.boats) {
      if (other.id === selfId) continue;
      const otherSpec = BOAT_SPECS[other.kind];
      const minSep = spec.halfWidth + otherSpec.halfWidth + 0.8;
      if (Math.hypot(other.position.x - x, other.position.z - z) < minSep) {
        return false;
      }
    }
    return true;
  }

  /** Đưa tự động các thú đã thuần ở chế độ Đi theo / Tấn công trong 10m lên boong thuyền (tối đa 3 hoặc 6 con) */
  public boardNearbyTamedDinos(boat: PlacedBoat, dinos: DinoManager): number {
    const spec = BOAT_SPECS[boat.kind];
    // Dọn các ID không còn hợp lệ
    boat.passengerDinoIds = boat.passengerDinoIds.filter((id) => {
      const d = dinos.getDinoById(id);
      return Boolean(
        d &&
          d.tamed &&
          d.aiState !== 'dead' &&
          d.aiState !== 'ridden' &&
          d.aiState !== 'shoulder' &&
          d.boardedBoatId === boat.id
      );
    });

    if (boat.passengerDinoIds.length >= spec.maxDinos) return 0;

    const candidates = dinos.getTamedBoardingCandidates(boat.position, 10.5);
    let newlyBoarded = 0;
    const newlyNames: string[] = [];

    for (const dino of candidates) {
      if (boat.passengerDinoIds.length >= spec.maxDinos) break;
      if (dino.boardedBoatId) continue;
      if (boat.passengerDinoIds.includes(dino.id)) continue;

      dino.boardedBoatId = boat.id;
      dino.isFlying = false;
      dino.combatTargetId = null;
      dino.velocityY = 0;
      boat.passengerDinoIds.push(dino.id);
      newlyBoarded += 1;
      newlyNames.push(dino.displayName);
    }

    if (newlyBoarded > 0) {
      useGameStore
        .getState()
        .pushNotice(
          `⛵ ${newlyNames.join(', ')} đã lên boong ${spec.name} (${boat.passengerDinoIds.length}/${spec.maxDinos} thú)!`,
          'levelup'
        );
    }
    return newlyBoarded;
  }

  public removeDinoFromAllBoats(dinoId: string): void {
    for (const b of this.boats) {
      const idx = b.passengerDinoIds.indexOf(dinoId);
      if (idx !== -1) {
        b.passengerDinoIds.splice(idx, 1);
      }
    }
  }

  private disembarkBoatPassengers(boat: PlacedBoat, dinos: DinoManager, landHintPos?: THREE.Vector3): void {
    if (boat.passengerDinoIds.length === 0) return;
    const spec = BOAT_SPECS[boat.kind];
    const ids = [...boat.passengerDinoIds];
    boat.passengerDinoIds = [];

    ids.forEach((did, idx) => {
      const dino = dinos.getDinoById(did);
      if (!dino) return;
      dino.boardedBoatId = null;

      if (landHintPos) {
        const ang = (idx / Math.max(1, ids.length)) * Math.PI * 1.4 - Math.PI * 0.7;
        const dropX = landHintPos.x + Math.cos(ang) * (2.5 + dino.colliderRadius * 0.5);
        const dropZ = landHintPos.z + Math.sin(ang) * (2.5 + dino.colliderRadius * 0.5);
        const groundY = this.world.getTerrainHeight(dropX, dropZ);
        if (groundY >= this.world.waterLevel - 0.2) {
          dino.position.set(dropX, Math.max(groundY, this.world.waterLevel + 0.05), dropZ);
          dino.group.position.copy(dino.position);
          return;
        }
      }

      const fwdX = Math.sin(boat.yaw);
      const fwdZ = Math.cos(boat.yaw);
      const sideX = Math.cos(boat.yaw);
      const sideZ = -Math.sin(boat.yaw);
      const offset = (idx % 2 === 0 ? 1 : -1) * (spec.halfWidth + 1.5);
      const dx = boat.position.x + sideX * offset + fwdX * (idx * 0.8);
      const dz = boat.position.z + sideZ * offset + fwdZ * (idx * 0.8);
      const gy = this.world.getTerrainHeight(dx, dz);
      dino.position.set(dx, Math.max(gy, this.world.waterLevel + 0.05), dz);
      dino.group.position.copy(dino.position);
    });
  }

  private syncPassengersOnDeck(boat: PlacedBoat, dinos: DinoManager): void {
    const spec = BOAT_SPECS[boat.kind];
    const cos = Math.cos(boat.yaw);
    const sin = Math.sin(boat.yaw);
    const deckY = this.world.waterLevel + spec.deckHeight + boat.hullPivot.position.y;

    for (let i = boat.passengerDinoIds.length - 1; i >= 0; i--) {
      const did = boat.passengerDinoIds[i];
      const dino: DinoEntity | undefined = dinos.getDinoById(did);
      if (
        !dino ||
        !dino.tamed ||
        dino.aiState === 'dead' ||
        dino.aiState === 'ridden' ||
        dino.aiState === 'shoulder' ||
        dino.boardedBoatId !== boat.id
      ) {
        boat.passengerDinoIds.splice(i, 1);
        continue;
      }

      const slot = spec.dinoSlots[i % spec.dinoSlots.length];
      const wx = boat.position.x + slot.x * cos + slot.z * sin;
      const wz = boat.position.z - slot.x * sin + slot.z * cos;
      dino.position.set(wx, deckY, wz);
      dino.yaw = boat.yaw;
      dino.velocityY = 0;
      dino.isFlying = false;
      dino.group.position.copy(dino.position);
      dino.group.rotation.y = boat.yaw;
      dino.group.visible = true;
    }
  }

  // ============================================================================
  // KHOANG CHỨA ĐỒ (12 Ô / 24 Ô) & THU HỒI THUYỀN
  // ============================================================================

  public transferToBoat(boatId: string, playerItemUid: string, amount?: number): boolean {
    const boat = this.getBoatById(boatId);
    if (!boat) return false;
    const spec = BOAT_SPECS[boat.kind];
    const store = useGameStore.getState();

    const source = store.items.find((it) => it.uid === playerItemUid);
    if (!source) return false;
    const def = ITEMS[source.itemId];
    const spoilMax = getItemSpoilTime(source.itemId);

    const canStack =
      def.stackable && boat.inventory.some((it) => it.itemId === source.itemId);
    if (!canStack && boat.inventory.length >= spec.maxSlots) {
      store.pushNotice(
        `Khoang chứa ${spec.name} đã đầy (${spec.maxSlots}/${spec.maxSlots} ô)!`,
        'warning'
      );
      return false;
    }

    const extracted = store.extractItemFromPlayer(playerItemUid, amount);
    if (!extracted) return false;

    if (def.stackable) {
      const existing = boat.inventory.find((it) => it.itemId === extracted.itemId);
      if (existing) {
        existing.quantity += extracted.quantity;
        if (spoilMax !== undefined && existing.spoilRemaining === undefined) {
          existing.spoilRemaining = Math.min(spoilMax, extracted.spoilRemaining ?? spoilMax);
        }
      } else {
        boat.inventory.push({
          ...extracted,
          ...(spoilMax !== undefined
            ? { spoilRemaining: Math.min(spoilMax, extracted.spoilRemaining ?? spoilMax) }
            : {}),
        });
      }
    } else {
      boat.inventory.push(extracted);
    }

    store.pushNotice(`Đã cất ${def.name} x${extracted.quantity} vào khoang ${spec.name}`);
    this.syncBoatModalIfActive(boat);
    this.onBoatStateChanged?.(this.serializeSingleBoat(boat));
    return true;
  }

  public transferFromBoat(boatId: string, boatItemUid: string, amount?: number): boolean {
    const boat = this.getBoatById(boatId);
    if (!boat) return false;
    const idx = boat.inventory.findIndex((it) => it.uid === boatItemUid);
    if (idx === -1) return false;

    const item = boat.inventory[idx];
    const def = ITEMS[item.itemId];
    const takeQty =
      amount && def.stackable ? Math.max(1, Math.min(item.quantity, amount)) : item.quantity;

    let taken: InventoryItem;
    if (takeQty >= item.quantity) {
      taken = boat.inventory.splice(idx, 1)[0];
    } else {
      item.quantity -= takeQty;
      taken = { ...item, uid: nextItemUid(item.itemId), quantity: takeQty };
    }

    const store = useGameStore.getState();
    store.addInventoryItemSilent(taken);
    store.pushNotice(`Đã lấy ${def.name} x${taken.quantity} từ khoang ${BOAT_SPECS[boat.kind].name}`);
    this.syncBoatModalIfActive(boat);
    this.onBoatStateChanged?.(this.serializeSingleBoat(boat));
    return true;
  }

  public takeAllFromBoat(boatId: string): boolean {
    const boat = this.getBoatById(boatId);
    if (!boat || boat.inventory.length === 0) return false;
    const store = useGameStore.getState();
    let count = 0;
    for (const it of boat.inventory) {
      store.addInventoryItemSilent({ ...it });
      count += it.quantity;
    }
    boat.inventory = [];
    store.pushNotice(
      `Đã lấy toàn bộ ${count} vật phẩm từ khoang ${BOAT_SPECS[boat.kind].name} về túi!`,
      'levelup'
    );
    this.syncBoatModalIfActive(boat);
    this.onBoatStateChanged?.(this.serializeSingleBoat(boat));
    return true;
  }

  public recoverBoat(boatId: string, dinos: DinoManager): boolean {
    const idx = this.boats.findIndex((b) => b.id === boatId);
    if (idx === -1) return false;
    const boat = this.boats[idx];
    const spec = BOAT_SPECS[boat.kind];
    const store = useGameStore.getState();

    if (store.mountedBoatId === boat.id) {
      store.pushNotice('Hãy rời khỏi bánh lái trước khi thu hồi thuyền!', 'warning');
      return false;
    }

    if (boat.inventory.length > 0) {
      store.pushNotice(
        `Khoang chứa ${spec.name} còn ${boat.inventory.length} ô đồ! Hãy lấy hết đồ ra trước khi thu hồi.`,
        'warning'
      );
      return false;
    }

    // Cho toàn bộ thú trên boong xuống an toàn trước khi thu thuyền
    this.disembarkBoatPassengers(boat, dinos);

    this.group.remove(boat.group);
    disposeObjectGroup(boat.group);
    this.boats.splice(idx, 1);

    store.addInventoryItemSilent({
      uid: nextItemUid(boat.kind),
      itemId: boat.kind,
      quantity: 1,
    });
    if (store.activeBoatModalId === boat.id) {
      store.closeBoatModal();
    }
    if (store.interactableBoat?.id === boat.id) {
      store.setInteractableBoat(null);
    }
    store.pushNotice(`🔄 Đã thu hồi ${spec.name} về lại túi đồ!`, 'levelup');
    this.onBoatRemoved?.(boat.id);
    return true;
  }

  private syncBoatModalIfActive(boat: PlacedBoat): void {
    const store = useGameStore.getState();
    if (store.activeBoatModalId === boat.id) {
      store.setActiveBoatSnapshot(this.toBoatSnapshot(boat));
    }
  }

  // ============================================================================
  // HIỆU ỨNG SÓNG NƯỚC, ĐÈN PHA ĐÊM & VÒNG LẶP UPDATE
  // ============================================================================

  private spawnWakeFoam(boat: PlacedBoat): void {
    const spec = BOAT_SPECS[boat.kind];
    const fwdX = Math.sin(boat.yaw);
    const fwdZ = Math.cos(boat.yaw);
    const rightX = Math.cos(boat.yaw);
    const rightZ = -Math.sin(boat.yaw);

    const streamOffsets =
      boat.kind === 'motorboat' ? [-1.15, 0, 1.15] : [-1.05, 1.05];
    const maxPuffs = this.quality === 'high' ? 68 : this.quality === 'medium' ? 44 : 24;
    if (this.wakePuffs.length >= maxPuffs) return;

    for (const lat of streamOffsets) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf0f9ff,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.wakeGeom, mat);
      const sx =
        boat.position.x -
        fwdX * (spec.halfLength + 0.35) +
        rightX * (lat + (Math.random() - 0.5) * 0.35);
      const sz =
        boat.position.z -
        fwdZ * (spec.halfLength + 0.35) +
        rightZ * (lat + (Math.random() - 0.5) * 0.35);
      mesh.position.set(sx, this.world.waterLevel + 0.08, sz);
      const startScale = boat.kind === 'motorboat' ? 1.15 : 0.88;
      mesh.scale.set(startScale, 0.35, startScale);
      this.group.add(mesh);

      this.wakePuffs.push({
        mesh,
        velocity: new THREE.Vector3(
          -fwdX * (1.8 + Math.random() * 1.4) + rightX * lat * 0.85,
          0.35 + Math.random() * 0.45,
          -fwdZ * (1.8 + Math.random() * 1.4) + rightZ * lat * 0.85
        ),
        life: 0,
        maxLife: boat.kind === 'motorboat' ? 0.9 : 0.75,
        startScale,
      });
    }
  }

  private spawnSplashParticles(origin: THREE.Vector3, count: number): void {
    const n =
      this.quality === 'high'
        ? count
        : this.quality === 'medium'
        ? Math.max(5, Math.floor(count * 0.7))
        : Math.max(4, Math.floor(count * 0.5));
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.wakeGeom, mat);
      const a = Math.random() * Math.PI * 2;
      const r = 1.2 + Math.random() * 2.2;
      mesh.position.set(
        origin.x + Math.cos(a) * r,
        this.world.waterLevel + 0.25,
        origin.z + Math.sin(a) * r
      );
      this.group.add(mesh);
      this.wakePuffs.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(a) * 2.8, 2.5 + Math.random() * 2.4, Math.sin(a) * 2.8),
        life: 0,
        maxLife: 0.75,
        startScale: 1.0,
      });
    }
  }

  private syncBoatHeadlightVisuals(boat: PlacedBoat): void {
    if (!BOAT_SPECS[boat.kind].hasHeadlight) return;
    if (boat.headlightBeam) {
      boat.headlightBeam.visible = boat.headlightOn;
    }
    if (boat.headlightLenses) {
      for (const m of boat.headlightLenses) {
        m.emissiveIntensity = boat.headlightOn ? 1.8 : 0.15;
      }
    }
  }

  /** Cấp nguồn sáng đèn pha Thuyền Máy vào Fixed PointLight Pool của Engine (0 SpotLight động!) */
  public collectActiveLightSources(
    playerPos: THREE.Vector3,
    mountedBoatId: string | null,
    out: Array<{ x: number; y: number; z: number; color: number; intensity: number; distance: number; priority: number }>
  ): void {
    const maxDistSq = 55 * 55;
    for (let i = 0; i < this.boats.length; i++) {
      const boat = this.boats[i];
      if (!boat.headlightOn || !BOAT_SPECS[boat.kind].hasHeadlight) continue;
      const dx = boat.position.x - playerPos.x;
      const dz = boat.position.z - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > maxDistSq) continue;
      const fwdX = Math.sin(boat.yaw);
      const fwdZ = Math.cos(boat.yaw);
      out.push({
        x: boat.position.x + fwdX * 8.5,
        y: boat.position.y + 2.2,
        z: boat.position.z + fwdZ * 8.5,
        color: 0xfff7d6,
        intensity: 5.5,
        distance: 42,
        priority: boat.id === mountedBoatId ? 280 : 160 - Math.sqrt(dSq),
      });
    }
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    mountedBoatId: string | null,
    nightFactor: number,
    dinos: DinoManager,
    cullRadius: number
  ): void {
    this.elapsed += dt;
    this.lastNightFactor = nightFactor;
    const cullSq = (cullRadius + 65) * (cullRadius + 65);
    const playerTerrainH = this.world.getTerrainHeight(playerPos.x, playerPos.z);
    let activeMotorboat = false;
    let motorboatSpeedRatio = 0;

    for (let i = 0; i < this.boats.length; i++) {
      const boat = this.boats[i];
      const spec = BOAT_SPECS[boat.kind];
      const isMounted = boat.id === mountedBoatId;

      if (isMounted) {
        const speedRatio = Math.min(1, Math.abs(boat.currentSpeed) / Math.max(1, spec.maxSpeed));
        if (boat.kind === 'motorboat') {
          activeMotorboat = true;
          motorboatSpeedRatio = speedRatio;
        } else if (boat.currentSpeed > 0.7) {
          // Bè Gỗ: tiếng mái chèo khua nước theo nhịp di chuyển
          this.oarSoundAcc += dt * (0.7 + speedRatio * 0.95);
          if (this.oarSoundAcc >= 0.78) {
            this.oarSoundAcc = 0;
            soundManager.playBoatOarStroke(speedRatio);
          }
        }
      }

      if (!isMounted && boat.currentSpeed > 0.01) {
        boat.currentSpeed = Math.max(0, boat.currentSpeed - 12 * dt);
        boat.rollAngle *= Math.exp(-5 * dt);
        boat.pitchAngle *= Math.exp(-5 * dt);
      }

      // Nhấp nhô nhẹ theo sóng biển
      const bob = Math.sin(this.elapsed * 2.1 + boat.bobSeed) * 0.075;
      const waveRoll = Math.cos(this.elapsed * 1.6 + boat.bobSeed) * 0.025;
      const wavePitch = Math.sin(this.elapsed * 1.85 + boat.bobSeed) * 0.02;
      boat.hullPivot.position.y = bob;
      boat.hullPivot.rotation.z = boat.rollAngle + waveRoll;
      boat.hullPivot.rotation.x = boat.pitchAngle + wavePitch;

      // Hiệu ứng buồm phồng gió / chân vịt quay
      if (boat.sailMesh) {
        const billow = 1 + Math.min(0.32, boat.currentSpeed * 0.022) + Math.sin(this.elapsed * 3.5 + boat.bobSeed) * 0.05;
        boat.sailMesh.scale.z = billow;
      }
      if (boat.propellerGroup) {
        const spin = isMounted ? 4 + boat.currentSpeed * 1.45 : 0.6;
        boat.propellerGroup.rotation.z += dt * spin;
      }

      // Tự động bật đèn pha Thuyền Máy vào ban đêm / chạng vạng (trừ khi người chơi tắt tay)
      if (spec.hasHeadlight) {
        const autoOn = nightFactor > 0.28;
        const desired = boat.headlightManualOverride !== null ? boat.headlightManualOverride : autoOn;
        if (boat.headlightOn !== desired) {
          boat.headlightOn = desired;
        }
        this.syncBoatHeadlightVisuals(boat);
      }

      // Đồng bộ toàn bộ thú thuần đang đứng trên boong thuyền
      if (boat.passengerDinoIds.length > 0) {
        this.syncPassengersOnDeck(boat, dinos);

        // Khi người chơi rời lái và đã bước lên bờ đất đảo mới -> thú tự động xuống boong đi theo chủ!
        if (!isMounted && boat.currentSpeed <= 0.5 && playerTerrainH > 0.35) {
          const distP = Math.hypot(
            playerPos.x - boat.position.x,
            playerPos.z - boat.position.z
          );
          if (distP > spec.halfLength + 3.6) {
            this.disembarkBoatPassengers(boat, dinos, playerPos);
          }
        }
      }

      const dx = boat.position.x - playerPos.x;
      const dz = boat.position.z - playerPos.z;
      boat.group.visible = isMounted || dx * dx + dz * dz <= cullSq;
    }

    // Đồng bộ tiếng động cơ Thuyền Máy trầm ấm thay đổi theo tốc độ ga (tự tắt khi không lái Thuyền Máy)
    soundManager.updateBoatEngine(activeMotorboat, motorboatSpeedRatio, dt);

    // Cập nhật hạt bọt sóng trắng
    for (let i = this.wakePuffs.length - 1; i >= 0; i--) {
      const p = this.wakePuffs[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.wakePuffs.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.velocity.y -= 5.2 * dt;
      p.mesh.position.y = Math.max(this.world.waterLevel + 0.05, p.mesh.position.y);
      const s = p.startScale * (1 + t * 1.45);
      p.mesh.scale.set(s, 0.25 * (1 - t * 0.5), s);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.72;
    }

    // Dọn biển tránh memory warning unused
    void this._tmpVec1;
    void this._tmpVec2;
    void this.lastNightFactor;
  }

  // ============================================================================
  // LƯU / TẢI GAME & ĐỒNG BỘ CO-OP
  // ============================================================================

  public serializeSingleBoat(boat: PlacedBoat): SerializedBoat {
    return {
      id: boat.id,
      kind: boat.kind,
      hp: Math.ceil(boat.hp),
      maxHp: boat.maxHp,
      position: {
        x: Number(boat.position.x.toFixed(2)),
        y: Number(boat.position.y.toFixed(2)),
        z: Number(boat.position.z.toFixed(2)),
      },
      yaw: Number(boat.yaw.toFixed(3)),
      headlightOn: boat.headlightOn,
      inventory: boat.inventory.map((it) => ({ ...it })),
      ownerId: boat.ownerId,
    };
  }

  public serializeBoats(): SerializedBoat[] {
    return this.boats.map((b) => this.serializeSingleBoat(b));
  }

  public clearAllBoats(dinos?: DinoManager): void {
    for (const b of this.boats) {
      if (dinos) {
        this.disembarkBoatPassengers(b, dinos);
      }
      this.group.remove(b.group);
      disposeObjectGroup(b.group);
    }
    this.boats = [];
    this.clearGhost();
  }

  public restoreBoats(list?: SerializedBoat[], dinos?: DinoManager): void {
    this.clearAllBoats(dinos);
    if (!Array.isArray(list) || list.length === 0) return;
    for (const sb of list) {
      if (sb.kind !== 'wooden_raft' && sb.kind !== 'motorboat') continue;
      this.spawnBoatEntity(sb);
    }
  }

  public applyRemoteBoatPlace(sb: SerializedBoat): void {
    if (this.getBoatById(sb.id)) {
      this.applyRemoteBoatState(sb);
      return;
    }
    if (sb.kind !== 'wooden_raft' && sb.kind !== 'motorboat') return;
    const boat = this.spawnBoatEntity(sb);
    this.spawnSplashParticles(boat.position, 6);
  }

  public applyRemoteBoatRemove(boatId: string, dinos: DinoManager): void {
    const idx = this.boats.findIndex((b) => b.id === boatId);
    if (idx === -1) return;
    const boat = this.boats[idx];
    this.disembarkBoatPassengers(boat, dinos);
    this.group.remove(boat.group);
    disposeObjectGroup(boat.group);
    this.boats.splice(idx, 1);

    const store = useGameStore.getState();
    if (store.activeBoatModalId === boatId) store.closeBoatModal();
    if (store.interactableBoat?.id === boatId) store.setInteractableBoat(null);
  }

  public applyRemoteBoatState(sb: SerializedBoat): void {
    const boat = this.getBoatById(sb.id);
    if (!boat) {
      this.applyRemoteBoatPlace(sb);
      return;
    }
    const store = useGameStore.getState();
    if (store.mountedBoatId !== boat.id) {
      boat.position.set(sb.position.x, this.world.waterLevel, sb.position.z);
      boat.yaw = sb.yaw;
      boat.group.position.copy(boat.position);
      boat.group.rotation.y = boat.yaw;
    }
    boat.hp = Math.max(1, Math.min(boat.maxHp, sb.hp));
    if (typeof sb.headlightOn === 'boolean') {
      boat.headlightOn = sb.headlightOn;
      this.syncBoatHeadlightVisuals(boat);
    }
    if (Array.isArray(sb.inventory)) {
      boat.inventory = sb.inventory.map((it) => ({ ...it }));
    }
    this.syncBoatModalIfActive(boat);
  }

  /** Đếm ngược phân hủy thực phẩm mỗi 1 giây trong khoang chứa thuyền (bảo quản 2.0x như Rương gỗ) */
  public tickBoatInventorySpoilTimers(dtSeconds: number): void {
    for (let i = 0; i < this.boats.length; i++) {
      const boat = this.boats[i];
      if (boat.inventory.length === 0) continue;
      const res = tickInventoryListSpoil(boat.inventory, dtSeconds, 2.0);
      if (!res.changed) continue;
      boat.inventory = res.items;
      this.syncBoatModalIfActive(boat);
      if (res.spoiledCount > 0) {
        this.onBoatStateChanged?.(this.serializeSingleBoat(boat));
      }
    }
  }

  public dispose(): void {
    this.clearAllBoats();
    for (const p of this.wakePuffs) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.wakePuffs = [];
    this.wakeGeom.dispose();
  }
}

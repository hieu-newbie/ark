import * as THREE from 'three';
import { BiomeId, GraphicsQuality } from '../types/game';
import { getTerrainHeight, WATER_LEVEL } from './BiomeSystem';

interface AmbientDatum {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  phase: number;
  speed: number;
  size: number;
}

interface BurstParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  r: number;
  g: number;
  b: number;
}

const MAX_AMBIENT_PC = 150;
const MAX_AMBIENT_MOBILE = 70;
const MAX_BURST = 120;
const MAX_FECES_FLY_PILES = 16;
const MAX_FECES_FLIES = MAX_FECES_FLY_PILES * 2;

export interface FecesFlyAnchor {
  x: number;
  y: number;
  z: number;
  phase: number;
}

/**
 * Hệ thống Hạt Môi Trường & Tác Động InstancedMesh (GPU-friendly, 0 cấp phát rác bộ nhớ trong vòng lặp):
 * - Giới hạn tối đa 150 hạt môi trường trên PC và 70 hạt trên Mobile để giữ mát máy & mượt FPS.
 * - Bụi nắng lấp lánh ban ngày & đom đóm phát sáng ban đêm (Rừng rậm / Bãi biển / Đầm lầy).
 * - Tuyết rơi bồng bềnh ở Vùng Tuyết.
 * - Tro tàn & tàn lửa hồng bay lên ở Sa mạc / Núi Lửa.
 * - Bụi đất tung lên dưới chân khủng long khổng lồ (Rex, Spino, Giga, Titanosaur, Bronto, Mammoth) & bọt nước khi bơi.
 */
export class ParticleSystem {
  public readonly group = new THREE.Group();

  private readonly ambientMesh: THREE.InstancedMesh;
  private readonly ambientData: AmbientDatum[] = [];
  private readonly burstMesh: THREE.InstancedMesh;
  private readonly burstPool: BurstParticle[] = [];
  private burstCursor = 0;
  private readonly fecesFlyMesh: THREE.InstancedMesh;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private readonly maxAmbientPlatform: number;
  private quality: GraphicsQuality;
  private activeAmbientCount: number;

  constructor(quality: GraphicsQuality, isMobile = false) {
    this.quality = quality;
    this.maxAmbientPlatform = isMobile ? MAX_AMBIENT_MOBILE : MAX_AMBIENT_PC;
    this.activeAmbientCount = this.maxAmbientPlatform;

    // 1. InstancedMesh hạt môi trường (đom đóm, bụi nắng, tuyết rơi, tro tàn núi lửa)
    const ambGeom = new THREE.IcosahedronGeometry(0.11, 0);
    const ambMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.NormalBlending,
      toneMapped: false, // Cho phép tàn lửa & đom đóm phát sáng HDR nhẹ qua UnrealBloom
    });
    this.ambientMesh = new THREE.InstancedMesh(ambGeom, ambMat, this.maxAmbientPlatform);
    this.ambientMesh.frustumCulled = false;
    this.ambientMesh.castShadow = false;
    this.ambientMesh.receiveShadow = false;

    for (let i = 0; i < this.maxAmbientPlatform; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 3 + Math.random() * 34;
      this.ambientData.push({
        offsetX: Math.cos(a) * r,
        offsetY: 0.8 + Math.random() * 14,
        offsetZ: Math.sin(a) * r,
        phase: Math.random() * Math.PI * 2,
        speed: 0.65 + Math.random() * 1.15,
        size: 0.55 + Math.random() * 0.9,
      });
    }
    this.group.add(this.ambientMesh);

    // 2. InstancedMesh hạt tác động (bụi bước chân khủng long khổng lồ, bụi chạy, bọt nước khi bơi)
    const burstGeom = new THREE.IcosahedronGeometry(0.22, 0);
    const burstMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
      flatShading: true,
    });
    this.burstMesh = new THREE.InstancedMesh(burstGeom, burstMat, MAX_BURST);
    this.burstMesh.frustumCulled = false;
    this.burstMesh.castShadow = false;
    this.burstMesh.receiveShadow = false;
    this.burstMesh.count = 0;

    for (let i = 0; i < MAX_BURST; i++) {
      this.burstPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 4,
        life: 0,
        maxLife: 0.7,
        startScale: 0.6,
        endScale: 1.6,
        r: 1,
        g: 1,
        b: 1,
      });
    }
    this.group.add(this.burstMesh);

    // 3. InstancedMesh 2 đốm hạt bay vòng nhẹ phía trên các bãi phân gần người chơi (<= 18m)
    const flyGeom = new THREE.IcosahedronGeometry(0.036, 0);
    const flyMat = new THREE.MeshBasicMaterial({
      color: 0xd9f99d,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.fecesFlyMesh = new THREE.InstancedMesh(flyGeom, flyMat, MAX_FECES_FLIES);
    this.fecesFlyMesh.frustumCulled = false;
    this.fecesFlyMesh.castShadow = false;
    this.fecesFlyMesh.receiveShadow = false;
    this.fecesFlyMesh.count = 0;
    this.group.add(this.fecesFlyMesh);

    this.applyQuality(quality);
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const mult = quality === 'high' ? 1.0 : quality === 'medium' ? 0.6 : 0.25;
    this.activeAmbientCount = Math.max(12, Math.round(this.maxAmbientPlatform * mult));
    this.ambientMesh.count = this.activeAmbientCount;
  }

  /** Tung bụi đất dưới chân khủng long khổng lồ (Rex, Spino, Giga, Titanosaur) hoặc chạy nước rút */
  public emitDustBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    scale = 1.0,
    colorHex = 0xd6bfa0
  ): void {
    const budget = this.quality === 'high' ? count : this.quality === 'medium' ? Math.ceil(count * 0.65) : Math.min(3, count);
    this.tmpColor.setHex(colorHex);

    for (let i = 0; i < budget; i++) {
      const p = this.burstPool[this.burstCursor];
      this.burstCursor = (this.burstCursor + 1) % MAX_BURST;

      const ang = Math.random() * Math.PI * 2;
      const spd = (1.1 + Math.random() * 2.4) * Math.sqrt(scale);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.8 * scale;
      p.y = y + 0.14;
      p.z = z + (Math.random() - 0.5) * 0.8 * scale;
      p.vx = Math.cos(ang) * spd;
      p.vy = (0.9 + Math.random() * 1.6) * Math.min(2.2, Math.sqrt(scale));
      p.vz = Math.sin(ang) * spd;
      p.gravity = 1.8;
      p.life = 0;
      p.maxLife = 0.58 + Math.random() * 0.34;
      p.startScale = (0.45 + Math.random() * 0.35) * scale;
      p.endScale = (1.35 + Math.random() * 0.65) * scale;
      const shade = 0.88 + Math.random() * 0.22;
      p.r = Math.min(1, this.tmpColor.r * shade);
      p.g = Math.min(1, this.tmpColor.g * shade);
      p.b = Math.min(1, this.tmpColor.b * shade);
    }
  }

  /** Bắn bọt nước trắng khi nhân vật hoặc sinh vật bơi / lội ven biển */
  public emitWaterSplash(x: number, z: number, count: number, scale = 1.0): void {
    const budget = this.quality === 'high' ? count : this.quality === 'medium' ? Math.ceil(count * 0.65) : Math.min(2, count);
    for (let i = 0; i < budget; i++) {
      const p = this.burstPool[this.burstCursor];
      this.burstCursor = (this.burstCursor + 1) % MAX_BURST;

      const ang = Math.random() * Math.PI * 2;
      const spd = (1.3 + Math.random() * 2.4) * Math.sqrt(scale);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.5 * scale;
      p.y = WATER_LEVEL + 0.12;
      p.z = z + (Math.random() - 0.5) * 0.5 * scale;
      p.vx = Math.cos(ang) * spd;
      p.vy = (2.1 + Math.random() * 2.2) * Math.min(1.8, Math.sqrt(scale));
      p.vz = Math.sin(ang) * spd;
      p.gravity = 8.8;
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.25;
      p.startScale = (0.38 + Math.random() * 0.28) * scale;
      p.endScale = (0.95 + Math.random() * 0.35) * scale;
      p.r = 0.9;
      p.g = 0.97;
      p.b = 1.0;
    }
  }

  public update(
    dt: number,
    elapsed: number,
    focusPos: THREE.Vector3,
    biome: BiomeId,
    nightFactor: number
  ): void {
    // 1. Cập nhật Hạt Môi Trường theo Quần Xã & Ngày/Đêm
    const n = this.activeAmbientCount;
    const isSnow = biome === 'snow';
    const isDesert = biome === 'desert';
    const isOcean = biome === 'ocean';
    const isFireflyMode = !isSnow && !isDesert && !isOcean && nightFactor > 0.26;
    const ambMat = this.ambientMesh.material as THREE.MeshBasicMaterial;

    if (isOcean && nightFactor <= 0.3) {
      // Ngoài khơi ban ngày: bụi sương muối siêu nhẹ
      ambMat.opacity = 0.35;
      ambMat.blending = THREE.NormalBlending;
    } else if (isFireflyMode) {
      ambMat.opacity = THREE.MathUtils.clamp((nightFactor - 0.24) / 0.5, 0.25, 0.92);
      ambMat.blending = THREE.AdditiveBlending;
    } else if (isSnow) {
      ambMat.opacity = 0.85;
      ambMat.blending = THREE.NormalBlending;
    } else if (isDesert) {
      ambMat.opacity = 0.78;
      ambMat.blending = THREE.NormalBlending;
    } else {
      // Bụi nắng lấp lánh ban ngày trong rừng / bãi biển / đầm lầy
      ambMat.opacity = 0.52;
      ambMat.blending = THREE.AdditiveBlending;
    }

    for (let i = 0; i < n; i++) {
      const d = this.ambientData[i];
      let wx: number;
      let wy: number;
      let wz: number;
      let scale = d.size;

      if (isSnow) {
        // Tuyết rơi xoáy nhẹ liên tục quanh người chơi
        const fallH = 16;
        const relY = ((d.offsetY - elapsed * (1.8 + d.speed * 0.9)) % fallH + fallH) % fallH;
        wx = focusPos.x + d.offsetX + Math.sin(elapsed * d.speed + d.phase) * 2.4;
        wz = focusPos.z + d.offsetZ + Math.cos(elapsed * d.speed * 0.8 + d.phase) * 2.4;
        wy = Math.max(WATER_LEVEL + 0.15, focusPos.y - 2.0 + relY);
        scale = d.size * 0.78;
        this.tmpColor.setRGB(0.95, 0.98, 1.0);
      } else if (isDesert) {
        // Tro tàn xám & tàn lửa đỏ cam bay lên ở vùng Sa mạc / Núi Lửa
        const riseH = 14;
        const relY = ((d.offsetY + elapsed * (1.1 + d.speed * 0.75)) % riseH + riseH) % riseH;
        wx = focusPos.x + d.offsetX + Math.sin(elapsed * 1.4 + d.phase) * 2.1;
        wz = focusPos.z + d.offsetZ + Math.cos(elapsed * 1.1 + d.phase) * 2.1;
        const groundY = Math.max(WATER_LEVEL + 0.2, getTerrainHeight(wx, wz));
        wy = groundY + 0.35 + relY;
        const isEmber = i % 3 === 0;
        if (isEmber) {
          const glow = 1.25 + Math.sin(elapsed * 6.5 + d.phase) * 0.35;
          this.tmpColor.setRGB(1.45 * glow, 0.56 * glow, 0.14);
          scale = d.size * 0.72;
        } else {
          this.tmpColor.setRGB(0.45, 0.43, 0.42);
          scale = d.size * 0.65;
        }
      } else if (isFireflyMode) {
        // Đom đóm phát sáng xanh vàng bay lơ lửng ban đêm
        wx = focusPos.x + d.offsetX + Math.sin(elapsed * d.speed + d.phase) * 2.4;
        wz = focusPos.z + d.offsetZ + Math.cos(elapsed * d.speed * 0.85 + d.phase) * 2.4;
        const groundY = Math.max(WATER_LEVEL + 0.2, getTerrainHeight(wx, wz));
        wy = groundY + 0.8 + (d.offsetY % 2.8) + Math.sin(elapsed * 2.3 + d.phase * 1.7) * 0.45;
        const pulse = 0.75 + Math.sin(elapsed * 4.2 + d.phase * 3.1) * 0.45;
        this.tmpColor.setRGB(1.18 * pulse, 1.42 * pulse, 0.42 * pulse);
        scale = d.size * (0.65 + pulse * 0.35);
      } else {
        // Bụi nắng / phấn hoa lơ lửng nhẹ ban ngày
        wx = focusPos.x + d.offsetX * 0.75 + Math.sin(elapsed * 0.55 * d.speed + d.phase) * 1.8;
        wz = focusPos.z + d.offsetZ * 0.75 + Math.cos(elapsed * 0.48 * d.speed + d.phase) * 1.8;
        const groundY = Math.max(WATER_LEVEL + 0.3, getTerrainHeight(wx, wz));
        wy = groundY + 0.6 + (d.offsetY % 5.8) + Math.sin(elapsed * 0.9 + d.phase) * 0.4;
        const shimmer = 0.72 + Math.sin(elapsed * 2.4 + d.phase * 2.0) * 0.28;
        this.tmpColor.setRGB(1.0 * shimmer, 0.94 * shimmer, 0.72 * shimmer);
        scale = d.size * 0.46;
      }

      this.dummy.position.set(wx, wy, wz);
      this.dummy.rotation.set(elapsed * 0.7 + d.phase, elapsed * 0.5, 0);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.ambientMesh.setMatrixAt(i, this.dummy.matrix);
      this.ambientMesh.setColorAt(i, this.tmpColor);
    }

    this.ambientMesh.count = n;
    this.ambientMesh.instanceMatrix.needsUpdate = true;
    if (this.ambientMesh.instanceColor) this.ambientMesh.instanceColor.needsUpdate = true;

    // 2. Cập nhật Bể hạt tác động (Bụi bước chân khủng long lớn & Bọt nước khi bơi)
    let activeBursts = 0;
    for (let i = 0; i < MAX_BURST; i++) {
      const p = this.burstPool[i];
      if (!p.active) continue;

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }

      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= Math.exp(-2.2 * dt);
      p.vz *= Math.exp(-2.2 * dt);

      const t = p.life / p.maxLife;
      const scale = (p.startScale + (p.endScale - p.startScale) * t) * (1 - t * 0.55);

      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.life * 2.5, p.life * 1.9, 0);
      this.dummy.scale.setScalar(Math.max(0.01, scale));
      this.dummy.updateMatrix();
      this.burstMesh.setMatrixAt(activeBursts, this.dummy.matrix);
      this.tmpColor.setRGB(p.r, p.g, p.b);
      this.burstMesh.setColorAt(activeBursts, this.tmpColor);
      activeBursts += 1;
    }

    this.burstMesh.count = activeBursts;
    if (activeBursts > 0) {
      this.burstMesh.instanceMatrix.needsUpdate = true;
      if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;
    }
  }

  /** Cập nhật 2 đốm hạt nhỏ bay vòng nhẹ phía trên mỗi bãi phân trong bán kính 18m (0 cấp phát GC) */
  public updateFecesFlies(elapsed: number, piles: ReadonlyArray<FecesFlyAnchor>): void {
    const pileCount = Math.min(piles.length, MAX_FECES_FLY_PILES);
    if (pileCount === 0) {
      if (this.fecesFlyMesh.count !== 0) {
        this.fecesFlyMesh.count = 0;
      }
      return;
    }

    let idx = 0;
    for (let i = 0; i < pileCount; i++) {
      const p = piles[i];
      for (let f = 0; f < 2; f++) {
        const speed = f === 0 ? 3.2 : -2.65;
        const ang = elapsed * speed + p.phase + f * Math.PI;
        const radius = f === 0 ? 0.28 : 0.21;
        const hoverY = 0.44 + f * 0.14 + Math.sin(elapsed * 4.4 + p.phase + f * 2.1) * 0.08;
        this.dummy.position.set(
          p.x + Math.cos(ang) * radius,
          p.y + hoverY,
          p.z + Math.sin(ang) * radius
        );
        this.dummy.rotation.set(0, ang, 0);
        this.dummy.scale.setScalar(f === 0 ? 1.0 : 0.82);
        this.dummy.updateMatrix();
        this.fecesFlyMesh.setMatrixAt(idx, this.dummy.matrix);
        idx += 1;
      }
    }

    this.fecesFlyMesh.count = idx;
    this.fecesFlyMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.ambientMesh.geometry.dispose();
    (this.ambientMesh.material as THREE.Material).dispose();
    this.burstMesh.geometry.dispose();
    (this.burstMesh.material as THREE.Material).dispose();
    this.fecesFlyMesh.geometry.dispose();
    (this.fecesFlyMesh.material as THREE.Material).dispose();
  }
}

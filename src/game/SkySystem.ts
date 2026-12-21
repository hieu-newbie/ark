import * as THREE from 'three';
import { BiomeId, GraphicsQuality } from '../types/game';
import { BIOME_CONFIGS, getBiomeAt } from './BiomeSystem';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunGlow;
  uniform float uTime;
  uniform float uAuroraStrength;
  varying vec3 vDir;

  float auroraHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float auroraNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(auroraHash(i + vec2(0.0, 0.0)), auroraHash(i + vec2(1.0, 0.0)), u.x),
      mix(auroraHash(i + vec2(0.0, 1.0)), auroraHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = clamp(dir.y, 0.0, 1.0);
    float midMix = pow(h, 0.44);
    float topMix = smoothstep(0.15, 0.84, h);

    vec3 col = mix(uHorizonColor, uMidColor, midMix);
    col = mix(col, uTopColor, topMix);

    if (dir.y < 0.0) {
      col = mix(uHorizonColor, uHorizonColor * 0.72, clamp(-dir.y * 3.0, 0.0, 1.0));
    }

    // Tán xạ khí quyển Rayleigh & đĩa Mặt Trời rực rỡ (ngưỡng > 0.85 để UnrealBloom làm dịu nhẹ)
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float halo = pow(sunDot, 9.0) * 0.38 * uSunGlow;
    float corona = pow(sunDot, 68.0) * 0.72 * uSunGlow;
    float sunDisc = smoothstep(0.9978, 0.9993, sunDot) * 1.45 * uSunGlow;
    col += uSunColor * (halo + corona + sunDisc);

    // Dải Cực Quang (Aurora Borealis) mờ ảo lung linh trên bầu trời đêm Vùng Tuyết
    if (uAuroraStrength > 0.01 && dir.y > 0.06) {
      vec2 skyUv = dir.xz / (dir.y + 0.34);
      float bandWave = sin(skyUv.x * 2.2 + uTime * 0.24 + auroraNoise(skyUv * 1.6 + uTime * 0.08) * 3.4);
      float curtain = smoothstep(0.12, 0.92, bandWave * 0.5 + 0.5);
      float streaks = auroraNoise(vec2(skyUv.x * 4.5 + uTime * 0.14, skyUv.y * 1.8 - uTime * 0.09));
      float heightFade = smoothstep(0.08, 0.28, dir.y) * (1.0 - smoothstep(0.55, 0.92, dir.y));
      float northBias = smoothstep(-0.35, 0.45, -dir.z);
      float intensity = curtain * streaks * heightFade * (0.45 + 0.55 * northBias) * uAuroraStrength;
      vec3 auroraCol = mix(vec3(0.14, 0.95, 0.68), vec3(0.42, 0.48, 0.98), clamp(dir.y * 1.6, 0.0, 1.0));
      col += auroraCol * intensity * 0.95;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export interface SkyUpdateResult {
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  horizonColor: THREE.Color;
  dayFactor: number;
  nightFactor: number;
  twilightFactor: number;
  biomeId: BiomeId;
}

/**
 * Hệ thống Bầu Trời Động, Thiên Thể (Mặt Trời / Mặt Trăng / Sao),
 * Cực Quang Vùng Tuyết & Đồng Bộ Sương Mù Chân Trời (FogExp2).
 */
export class SkySystem {
  public readonly group = new THREE.Group();
  public readonly fog: THREE.FogExp2;

  private readonly skyDome: THREE.Mesh;
  private readonly skyUniforms: {
    uTopColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSunGlow: { value: number };
    uTime: { value: number };
    uAuroraStrength: { value: number };
  };
  private readonly sunMesh: THREE.Mesh;
  private readonly moonMesh: THREE.Mesh;
  private readonly moonHalo: THREE.Mesh;
  private readonly starPoints: THREE.Points;

  private readonly blendedAtmosphereColor = new THREE.Color(0x9fd9f6);
  private readonly targetAtmosphereColor = new THREE.Color(0x9fd9f6);
  private readonly biomeTintColor = new THREE.Color(0x9ad8f4);
  private readonly tmpTopCol = new THREE.Color();
  private readonly tmpMidCol = new THREE.Color();
  private readonly tmpHorCol = new THREE.Color();
  private readonly tmpScratchCol = new THREE.Color();
  private readonly sunDirOut = new THREE.Vector3(0.5, 0.6, -0.3);
  private readonly sunColorOut = new THREE.Color(0xfff7e0);
  private auroraStrength = 0;

  constructor(scene: THREE.Scene) {
    this.fog = new THREE.FogExp2(this.blendedAtmosphereColor.getHex(), 0.0042);
    scene.background = this.blendedAtmosphereColor;
    scene.fog = this.fog;

    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(0x1b6ec2) },
      uMidColor: { value: new THREE.Color(0x5bb2f2) },
      uHorizonColor: { value: new THREE.Color(0xbce7fc) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.6, -0.3).normalize() },
      uSunColor: { value: new THREE.Color(0xffe6a3) },
      uSunGlow: { value: 0.75 },
      uTime: { value: 0 },
      uAuroraStrength: { value: 0 },
    };

    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(540, 28, 18),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      })
    );
    this.skyDome.renderOrder = -10;
    this.group.add(this.skyDome);

    // Đĩa Mặt Trời HDR nhẹ (toneMapped=false để Bloom ngưỡng 0.85 làm rực sáng quầng nắng điện ảnh)
    this.sunMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(12.5, 2),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.45, 1.32, 0.88),
        fog: false,
        toneMapped: false,
      })
    );
    this.group.add(this.sunMesh);

    this.moonMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(15.5, 2),
      new THREE.MeshBasicMaterial({ color: 0xeaf4ff, fog: false })
    );
    this.group.add(this.moonMesh);

    this.moonHalo = new THREE.Mesh(
      new THREE.SphereGeometry(24.5, 14, 10),
      new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.group.add(this.moonHalo);

    this.starPoints = this.createStarField();
    this.group.add(this.starPoints);
  }

  private createStarField(): THREE.Points {
    const count = 480;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.1 + Math.random() * 0.9);
      const r = 450;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xf1f5f9,
      size: 2.7,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    const points = new THREE.Points(geom, mat);
    points.frustumCulled = false;
    return points;
  }

  public update(
    dt: number,
    elapsed: number,
    gameHours: number,
    cameraPos: THREE.Vector3,
    samplePos: THREE.Vector3,
    quality: GraphicsQuality,
    isMobile: boolean
  ): SkyUpdateResult {
    // 6h mọc ở Đông (góc 0), 12h đỉnh trời (PI/2), 18h lặn ở Tây (PI), 0h đáy trời
    const sunAngle = ((gameHours - 6) / 24) * Math.PI * 2;
    const orbitRadius = 340;
    const sunDirX = Math.cos(sunAngle);
    const sunDirY = Math.sin(sunAngle);
    const sunDirZ = -0.28;
    this.sunDirOut.set(sunDirX, sunDirY, sunDirZ).normalize();
    this.skyUniforms.uSunDir.value.copy(this.sunDirOut);
    this.skyUniforms.uTime.value = elapsed;

    // Neo vòm trời, Mặt trời, Mặt trăng và Sao theo Camera để chân trời luôn vô tận
    this.skyDome.position.copy(cameraPos);
    this.starPoints.position.copy(cameraPos);
    this.sunMesh.position.set(
      cameraPos.x + this.sunDirOut.x * orbitRadius,
      cameraPos.y + this.sunDirOut.y * orbitRadius,
      cameraPos.z + this.sunDirOut.z * orbitRadius
    );
    this.moonMesh.position.set(
      cameraPos.x - this.sunDirOut.x * orbitRadius,
      cameraPos.y - this.sunDirOut.y * orbitRadius,
      cameraPos.z - this.sunDirOut.z * orbitRadius
    );
    this.moonHalo.position.copy(this.moonMesh.position);

    const sunElev = this.sunDirOut.y;
    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.1) / 0.5, 0, 1);
    const twilightFactor = THREE.MathUtils.clamp(1 - Math.abs(sunElev - 0.04) / 0.28, 0, 1);
    const isDawn = gameHours < 12;
    const dawnFactor = isDawn ? twilightFactor : 0;
    const sunsetFactor = isDawn ? 0 : twilightFactor;
    const nightFactor = 1 - dayFactor;

    // Bầu trời chuyển sắc thực: Bình minh cam vàng -> Trưa xanh trong -> Hoàng hôn đỏ tím -> Đêm sao & Cực quang
    const topNight = 0x071226;
    const topDay = 0x1a6cc4;
    const topDawn = 0x3b4d8e;
    const topSunset = 0x2e1f5e;

    const midNight = 0x122647;
    const midDay = 0x5ab2f2;
    const midDawn = 0xe88672;
    const midSunset = 0xc94d6e;

    const horNight = 0x203c66;
    const horDay = 0xbbe6fc;
    const horDawn = 0xfdb46b;
    const horSunset = 0xf47a42;

    this.tmpTopCol.setHex(topNight).lerp(this.tmpScratchCol.setHex(topDay), dayFactor);
    this.tmpTopCol.lerp(this.tmpScratchCol.setHex(topDawn), dawnFactor * 0.74);
    this.tmpTopCol.lerp(this.tmpScratchCol.setHex(topSunset), sunsetFactor * 0.8);

    this.tmpMidCol.setHex(midNight).lerp(this.tmpScratchCol.setHex(midDay), dayFactor);
    this.tmpMidCol.lerp(this.tmpScratchCol.setHex(midDawn), dawnFactor * 0.8);
    this.tmpMidCol.lerp(this.tmpScratchCol.setHex(midSunset), sunsetFactor * 0.82);

    this.tmpHorCol.setHex(horNight).lerp(this.tmpScratchCol.setHex(horDay), dayFactor);
    this.tmpHorCol.lerp(this.tmpScratchCol.setHex(horDawn), dawnFactor * 0.84);
    this.tmpHorCol.lerp(this.tmpScratchCol.setHex(horSunset), sunsetFactor * 0.88);

    // Đồng bộ màu sương mù FogExp2 với đường chân trời & Quần xã hiện tại để các hòn đảo xa ẩn hiện tự nhiên
    const biomeId = getBiomeAt(samplePos.x, samplePos.z);
    const biomeCfg = BIOME_CONFIGS[biomeId];
    this.biomeTintColor.setHex(biomeCfg.fogTintHex);
    const biomeNightScale = THREE.MathUtils.lerp(0.36, 1.0, dayFactor);
    this.biomeTintColor.multiplyScalar(biomeNightScale);

    const warmSunHaze = this.tmpScratchCol.setHex(0xe2d9be);
    this.targetAtmosphereColor
      .copy(this.tmpHorCol)
      .lerp(warmSunHaze, dayFactor * 0.16)
      .lerp(this.biomeTintColor, biomeCfg.fogBlend);
    this.blendedAtmosphereColor.lerp(
      this.targetAtmosphereColor,
      dt > 0 ? Math.min(1, dt * 2.4) : 1
    );

    const baseFogDensity =
      quality === 'high'
        ? isMobile
          ? 0.0046
          : 0.0038
        : quality === 'medium'
        ? isMobile
          ? 0.0054
          : 0.0046
        : isMobile
        ? 0.0078
        : 0.0068;

    const biomeDensityMult =
      biomeId === 'swamp'
        ? 1.45
        : biomeId === 'snow'
        ? 1.2
        : biomeId === 'desert'
        ? 1.12
        : 1.0;

    const targetDensity =
      baseFogDensity * biomeDensityMult * THREE.MathUtils.lerp(1.14, 1.0, dayFactor);
    this.fog.density += (targetDensity - this.fog.density) * (dt > 0 ? Math.min(1, dt * 2.5) : 1);
    this.fog.color.copy(this.blendedAtmosphereColor);

    // Cực quang ban đêm ở Vùng Tuyết (chỉ kích hoạt mượt khi ở snow + nightFactor > 0.35)
    const targetAurora =
      biomeId === 'snow' && nightFactor > 0.32
        ? THREE.MathUtils.clamp((nightFactor - 0.32) / 0.55, 0, 1)
        : 0;
    this.auroraStrength +=
      (targetAurora - this.auroraStrength) * (dt > 0 ? Math.min(1, dt * 1.4) : 1);
    this.skyUniforms.uAuroraStrength.value = this.auroraStrength;

    this.skyUniforms.uTopColor.value.copy(this.tmpTopCol);
    this.skyUniforms.uMidColor.value
      .copy(this.tmpMidCol)
      .lerp(this.blendedAtmosphereColor, 0.24);
    this.skyUniforms.uHorizonColor.value.copy(this.blendedAtmosphereColor);

    this.sunColorOut.setHex(0xfff1b8).lerp(this.tmpScratchCol.setHex(0xff7c43), twilightFactor);
    this.skyUniforms.uSunColor.value.copy(this.sunColorOut);
    this.skyUniforms.uSunGlow.value = THREE.MathUtils.clamp(
      dayFactor * 0.78 + twilightFactor * 0.88,
      0,
      1.3
    );

    this.sunMesh.visible = sunElev > -0.15;
    (this.sunMesh.material as THREE.MeshBasicMaterial).color
      .copy(this.sunColorOut)
      .multiplyScalar(1.38);

    (this.moonHalo.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.lerp(
      0.04,
      0.26,
      nightFactor
    );
    (this.starPoints.material as THREE.PointsMaterial).opacity = THREE.MathUtils.clamp(
      (nightFactor - 0.18) / 0.72,
      0,
      0.95
    );

    return {
      sunDir: this.sunDirOut,
      sunColor: this.sunColorOut,
      horizonColor: this.blendedAtmosphereColor,
      dayFactor,
      nightFactor,
      twilightFactor,
      biomeId,
    };
  }

  public dispose(): void {
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    this.sunMesh.geometry.dispose();
    (this.sunMesh.material as THREE.Material).dispose();
    this.moonMesh.geometry.dispose();
    (this.moonMesh.material as THREE.Material).dispose();
    this.moonHalo.geometry.dispose();
    (this.moonHalo.material as THREE.Material).dispose();
    this.starPoints.geometry.dispose();
    (this.starPoints.material as THREE.Material).dispose();
  }
}

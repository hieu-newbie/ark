import * as THREE from 'three';
import { GraphicsQuality } from '../types/game';
import { getTerrainHeight, OCEAN_SIZE, WATER_LEVEL } from './BiomeSystem';
import { getProceduralTextures } from './TextureGenerator';

const INNER_SPAN = 256;
const OUTER_HALF = OCEAN_SIZE * 0.5; // 640
const INNER_HALF = INNER_SPAN * 0.5; // 128

interface WaterShaderUniforms {
  uTime: { value: number };
  uWaveAmp: { value: number };
  uDetailTier: { value: number };
  uWaterNormal1: { value: THREE.Texture };
  uWaterNormal2: { value: THREE.Texture };
  uHorizonColor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uNightFactor: { value: number };
}

function buildWaterGeometrySet(innerSegs: number): {
  inner: THREE.BufferGeometry;
  outer: THREE.BufferGeometry;
} {
  // 1. Lưới mặt nước vùng gần độ phân giải cao (256x256, mật độ 3.2m/đỉnh ở mức Cao)
  // giúp phân tầng độ sâu & dải bọt sóng trắng ôm sát từng đường bờ cát của mọi hòn đảo!
  const inner = new THREE.PlaneGeometry(INNER_SPAN, INNER_SPAN, innerSegs, innerSegs);
  inner.rotateX(-Math.PI / 2);
  const innerCount = (inner.attributes.position as THREE.BufferAttribute).count;
  inner.setAttribute('aWaterDepth', new THREE.BufferAttribute(new Float32Array(innerCount), 1));

  // 2. 4 dải mặt biển vòng ngoài nối liền mạch từ ±128 ra ±640 (tới tận đường chân trời)
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const depths: number[] = [];
  const indices: number[] = [];
  let baseVert = 0;

  const pushStrip = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    segX: number,
    segZ: number
  ) => {
    const cols = segX + 1;
    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ;
      const z = z0 + (z1 - z0) * tz;
      for (let ix = 0; ix <= segX; ix++) {
        const tx = ix / segX;
        const x = x0 + (x1 - x0) * tx;
        positions.push(x, 0, z);
        normals.push(0, 1, 0);
        uvs.push((x + OUTER_HALF) / OCEAN_SIZE, (z + OUTER_HALF) / OCEAN_SIZE);
        depths.push(10);
      }
    }
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = baseVert + iz * cols + ix;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    baseVert += (segX + 1) * (segZ + 1);
  };

  // Bắc (-Z), Nam (+Z), Tây (-X), Đông (+X) bao quanh khung [-128, +128]
  pushStrip(-OUTER_HALF, OUTER_HALF, -OUTER_HALF, -INNER_HALF, 28, 10);
  pushStrip(-OUTER_HALF, OUTER_HALF, INNER_HALF, OUTER_HALF, 28, 10);
  pushStrip(-OUTER_HALF, -INNER_HALF, -INNER_HALF, INNER_HALF, 10, 14);
  pushStrip(INNER_HALF, OUTER_HALF, -INNER_HALF, INNER_HALF, 10, 14);

  const outer = new THREE.BufferGeometry();
  outer.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  outer.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  outer.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  outer.setAttribute('aWaterDepth', new THREE.Float32BufferAttribute(depths, 1));
  outer.setIndex(indices);

  return { inner, outer };
}

/**
 * Hệ thống Mặt Nước Đại Dương Thế Hệ Mới:
 * - 2 lớp Normal Map sóng nước cuộn ngược chiều nhau tạo ánh nắng lấp lánh & phản chiếu bầu trời.
 * - Phân tầng độ sâu (waterDepth = SEA_LEVEL - terrainHeight): nông xanh ngọc trong suốt thấy đáy cát, sâu xanh thẫm đại dương.
 * - Dải bọt sóng trắng nhấp nhô tự động bám theo mọi bờ cát của toàn bộ Quần đảo Vô hạn (0 < waterDepth < 0.85).
 */
export class WaterSystem {
  public readonly group = new THREE.Group();
  public readonly waterLevel = WATER_LEVEL;

  private innerMesh!: THREE.Mesh;
  private outerMesh!: THREE.Mesh;
  private material!: THREE.MeshStandardMaterial;
  private uniforms: WaterShaderUniforms;

  private currentInnerSegs = 80;
  private snapStep = 16;
  private lastSnapX = Number.NaN;
  private lastSnapZ = Number.NaN;

  constructor(quality: GraphicsQuality) {
    const tex = getProceduralTextures();

    this.uniforms = {
      uTime: { value: 0 },
      uWaveAmp: { value: 1.0 },
      uDetailTier: { value: quality === 'high' ? 2.0 : quality === 'medium' ? 1.0 : 0.0 },
      uWaterNormal1: { value: tex.waterNormal1 },
      uWaterNormal2: { value: tex.waterNormal2 },
      uHorizonColor: { value: new THREE.Color(0xbce7fc) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, -0.3).normalize() },
      uSunColor: { value: new THREE.Color(0xfff4d6) },
      uNightFactor: { value: 0 },
    };

    this.material = this.createWaterMaterial();
    this.rebuildMeshesForQuality(quality);
  }

  private createWaterMaterial(): THREE.MeshStandardMaterial {
    const tex = getProceduralTextures();
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      normalMap: tex.waterNormal1,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.14,
      metalness: 0.1,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      flatShading: false,
    });

    mat.customProgramCacheKey = () => 'ark-nextgen-ocean-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uniforms.uTime;
      shader.uniforms.uWaveAmp = this.uniforms.uWaveAmp;
      shader.uniforms.uDetailTier = this.uniforms.uDetailTier;
      shader.uniforms.uWaterNormal1 = this.uniforms.uWaterNormal1;
      shader.uniforms.uWaterNormal2 = this.uniforms.uWaterNormal2;
      shader.uniforms.uHorizonColor = this.uniforms.uHorizonColor;
      shader.uniforms.uSunDir = this.uniforms.uSunDir;
      shader.uniforms.uSunColor = this.uniforms.uSunColor;
      shader.uniforms.uNightFactor = this.uniforms.uNightFactor;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          attribute float aWaterDepth;
          uniform float uTime;
          uniform float uWaveAmp;
          varying vec3 vWaterWorldPos;
          varying float vWaterDepth;
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          vec4 wPosPre = modelMatrix * vec4(transformed, 1.0);
          float shoreAtten = smoothstep(-0.15, 2.2, aWaterDepth);
          float w1 = sin(wPosPre.x * 0.065 + uTime * 1.45 + cos(wPosPre.z * 0.04) * 1.2) * 0.16;
          float w2 = cos(wPosPre.z * 0.058 - uTime * 1.18 + sin(wPosPre.x * 0.048) * 1.1) * 0.13;
          float w3 = sin((wPosPre.x + wPosPre.z) * 0.11 + uTime * 2.15) * 0.05;
          transformed.y += (w1 + w2 + w3) * shoreAtten * uWaveAmp;
          vec4 wPosFinal = modelMatrix * vec4(transformed, 1.0);
          vWaterWorldPos = wPosFinal.xyz;
          vWaterDepth = aWaterDepth;
          `
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uTime;
          uniform float uDetailTier;
          uniform sampler2D uWaterNormal1;
          uniform sampler2D uWaterNormal2;
          uniform vec3 uHorizonColor;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uNightFactor;
          varying vec3 vWaterWorldPos;
          varying float vWaterDepth;
          `
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          #include <color_fragment>
          float wDepth = max(0.0, vWaterDepth);
          // Phân tầng độ sâu: nước nông xanh ngọc bích -> xanh lam ven bờ -> xanh thẫm đại dương
          vec3 shallowCol = vec3(0.14, 0.78, 0.72);
          vec3 midCol = vec3(0.05, 0.48, 0.70);
          vec3 deepCol = vec3(0.022, 0.17, 0.34);

          float tMid = smoothstep(0.25, 3.8, wDepth);
          float tDeep = smoothstep(3.2, 11.5, wDepth);
          vec3 depthTint = mix(shallowCol, midCol, tMid);
          depthTint = mix(depthTint, deepCol, tDeep);
          depthTint *= mix(1.0, 0.44, uNightFactor);

          // Bọt sóng bờ biển nhấp nhô (0 < waterDepth < 0.85)
          float foamMask = 0.0;
          if (uDetailTier > 0.5 && vWaterDepth > -0.08 && vWaterDepth < 1.15) {
            float shoreZone = 1.0 - smoothstep(0.06, 0.88, wDepth);
            float rippleNoise =
              sin(vWaterWorldPos.x * 0.68 + uTime * 1.35) *
              cos(vWaterWorldPos.z * 0.62 - uTime * 1.15);
            float waveBand = sin(wDepth * 13.5 - uTime * 2.8 + rippleNoise * 2.2) * 0.5 + 0.5;
            float crestFoam = smoothstep(0.56, 0.92, waveBand) * shoreZone;
            float edgeFoam = (1.0 - smoothstep(0.0, 0.28, wDepth)) * smoothstep(-0.08, 0.06, vWaterDepth);
            float foamBoost = uDetailTier > 1.5 ? 1.0 : 0.68;
            foamMask = clamp((crestFoam * 0.82 + edgeFoam * 0.92) * foamBoost, 0.0, 1.0);
          }

          vec3 foamCol = mix(vec3(0.95, 0.99, 1.0), uHorizonColor * 0.75 + vec3(0.28), uNightFactor * 0.75);
          diffuseColor.rgb = mix(depthTint, foamCol, foamMask);

          // Độ trong suốt thấy đáy cát ở nước nông -> đục sâu ngoài đại dương
          float baseAlpha = mix(0.26, 0.82, smoothstep(0.0, 2.5, wDepth));
          baseAlpha = mix(baseAlpha, 0.95, smoothstep(2.5, 9.5, wDepth));
          float dryClip = smoothstep(-0.14, 0.05, vWaterDepth);
          diffuseColor.a = clamp(max(baseAlpha, foamMask * 0.94) * dryClip, 0.0, 0.96);
          `
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
          // 2 lớp Normal Map sóng nước cuộn ngược chiều nhau theo tọa độ thế giới
          vec2 wnUv1 = vWaterWorldPos.xz * 0.036 + vec2(uTime * 0.032, uTime * 0.019);
          vec3 n1 = texture2D(uWaterNormal1, wnUv1).xyz * 2.0 - 1.0;
          vec3 blendedWaveN = n1;
          if (uDetailTier > 0.5) {
            vec2 wnUv2 = vWaterWorldPos.xz * 0.072 + vec2(-uTime * 0.025, uTime * 0.031);
            vec3 n2 = texture2D(uWaterNormal2, wnUv2).xyz * 2.0 - 1.0;
            blendedWaveN = normalize(vec3(n1.xy + n2.xy * 0.85, n1.z * n2.z));
          }
          float ripplePower = (uDetailTier > 1.5 ? 0.55 : uDetailTier > 0.5 ? 0.42 : 0.24)
            * smoothstep(0.0, 1.2, max(0.0, vWaterDepth));
          vec3 worldWaveNormal = normalize(vec3(
            blendedWaveN.x * ripplePower,
            1.0,
            blendedWaveN.y * ripplePower
          ));
          normal = normalize((viewMatrix * vec4(worldWaveNormal, 0.0)).xyz);
          `
        )
        .replace(
          '#include <dithering_fragment>',
          /* glsl */ `
          // Phản chiếu bầu trời Fresnel & ánh nắng lấp lánh trên đỉnh sóng
          if (uDetailTier > 0.5) {
            vec3 toCamW = normalize(cameraPosition - vWaterWorldPos);
            vec2 spUv1 = vWaterWorldPos.xz * 0.036 + vec2(uTime * 0.032, uTime * 0.019);
            vec2 spUv2 = vWaterWorldPos.xz * 0.072 + vec2(-uTime * 0.025, uTime * 0.031);
            vec3 sn1 = texture2D(uWaterNormal1, spUv1).xyz * 2.0 - 1.0;
            vec3 sn2 = texture2D(uWaterNormal2, spUv2).xyz * 2.0 - 1.0;
            vec3 wNorm = normalize(vec3((sn1.x + sn2.x) * 0.28, 1.0, (sn1.y + sn2.y) * 0.28));

            float fresnel = pow(1.0 - max(dot(wNorm, toCamW), 0.0), 3.4);
            float reflAmt = fresnel * (uDetailTier > 1.5 ? 0.52 : 0.36) * smoothstep(0.05, 1.6, max(0.0, vWaterDepth));
            gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizonColor * (1.0 - uNightFactor * 0.25), reflAmt);

            // Đốm lấp lánh mặt trời / ánh trăng trên gợn sóng
            vec3 lightDir = normalize(uSunDir);
            vec3 halfVec = normalize(lightDir + toCamW);
            float specGlint = pow(max(dot(wNorm, halfVec), 0.0), 120.0);
            float glintStrength = (1.0 - uNightFactor * 0.72) * (uDetailTier > 1.5 ? 1.15 : 0.65);
            gl_FragColor.rgb += uSunColor * specGlint * glintStrength * smoothstep(0.05, 1.0, max(0.0, vWaterDepth));
          }
          #include <dithering_fragment>
          `
        );
    };

    return mat;
  }

  private rebuildMeshesForQuality(quality: GraphicsQuality): void {
    const targetSegs = quality === 'high' ? 80 : quality === 'medium' ? 64 : 40;
    const cellStep = INNER_SPAN / targetSegs;
    this.snapStep = cellStep * (quality === 'high' ? 5 : 4);

    if (this.innerMesh && this.currentInnerSegs === targetSegs) {
      return;
    }

    if (this.innerMesh) {
      this.group.remove(this.innerMesh);
      this.innerMesh.geometry.dispose();
    }
    if (this.outerMesh) {
      this.group.remove(this.outerMesh);
      this.outerMesh.geometry.dispose();
    }

    this.currentInnerSegs = targetSegs;
    const geoms = buildWaterGeometrySet(targetSegs);

    this.innerMesh = new THREE.Mesh(geoms.inner, this.material);
    this.innerMesh.position.y = this.waterLevel;
    this.innerMesh.receiveShadow = quality !== 'low';
    this.innerMesh.renderOrder = 1;

    this.outerMesh = new THREE.Mesh(geoms.outer, this.material);
    this.outerMesh.position.y = this.waterLevel;
    this.outerMesh.receiveShadow = false;
    this.outerMesh.renderOrder = 1;

    this.group.add(this.innerMesh, this.outerMesh);
    this.lastSnapX = Number.NaN;
    this.lastSnapZ = Number.NaN;
  }

  private refreshDepthAttributes(snapX: number, snapZ: number): void {
    const updateGeomDepth = (geom: THREE.BufferGeometry) => {
      const pos = geom.attributes.position as THREE.BufferAttribute;
      const depthAttr = geom.attributes.aWaterDepth as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const wx = pos.getX(i) + snapX;
        const wz = pos.getZ(i) + snapZ;
        const terrainY = getTerrainHeight(wx, wz);
        depthAttr.setX(i, WATER_LEVEL - terrainY);
      }
      depthAttr.needsUpdate = true;
    };

    updateGeomDepth(this.innerMesh.geometry);
    updateGeomDepth(this.outerMesh.geometry);
  }

  public invalidateDepthCache(): void {
    this.lastSnapX = Number.NaN;
    this.lastSnapZ = Number.NaN;
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.uniforms.uDetailTier.value = quality === 'high' ? 2.0 : quality === 'medium' ? 1.0 : 0.0;
    this.uniforms.uWaveAmp.value = quality === 'low' ? 0.65 : 1.0;
    this.material.roughness = quality === 'high' ? 0.14 : quality === 'medium' ? 0.18 : 0.26;
    this.rebuildMeshesForQuality(quality);
    if (this.innerMesh) {
      this.innerMesh.receiveShadow = quality !== 'low';
    }
  }

  public syncAtmosphere(
    horizonColor: THREE.Color,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    nightFactor: number
  ): void {
    this.uniforms.uHorizonColor.value.copy(horizonColor);
    this.uniforms.uSunDir.value.copy(sunDir);
    this.uniforms.uSunColor.value.copy(sunColor);
    this.uniforms.uNightFactor.value = nightFactor;
  }

  public update(elapsed: number, focusPos: THREE.Vector3): void {
    this.uniforms.uTime.value = elapsed;

    const snapX = Math.round(focusPos.x / this.snapStep) * this.snapStep;
    const snapZ = Math.round(focusPos.z / this.snapStep) * this.snapStep;

    if (snapX !== this.lastSnapX || snapZ !== this.lastSnapZ) {
      this.lastSnapX = snapX;
      this.lastSnapZ = snapZ;
      this.innerMesh.position.set(snapX, this.waterLevel, snapZ);
      this.outerMesh.position.set(snapX, this.waterLevel, snapZ);
      this.refreshDepthAttributes(snapX, snapZ);
    }
  }

  public dispose(): void {
    if (this.innerMesh) {
      this.group.remove(this.innerMesh);
      this.innerMesh.geometry.dispose();
    }
    if (this.outerMesh) {
      this.group.remove(this.outerMesh);
      this.outerMesh.geometry.dispose();
    }
    this.material.dispose();
  }
}

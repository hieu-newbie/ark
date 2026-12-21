import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CreatureScaleAxis, DinoSpecies } from '../types/game';

/** Hệ số điều chỉnh kích thước tổng toàn bộ sinh vật 3D (so với chiều cao Nhân vật = 1.8) */
export const GLOBAL_DINO_SCALE = 1.0;

/**
 * Tính hệ số scale đồng nhất theo trục chuẩn của loài:
 * - 'height': căn theo chiều cao trục Y (Theropod, Sauropod, Quadruped, Mammal, Thú vai...)
 * - 'length': căn theo chiều dài lớn nhất trục Z/X (Cá sấu, Rùa, Cá mập, Mực khổng lồ...)
 * - 'wingspan': căn theo sải cánh ngang trục X (Thú bay, Wyvern, 12 Rồng Dragontopia...)
 */
export function computeBoxScaleFactor(
  box: THREE.Box3,
  scaleAxis: CreatureScaleAxis,
  targetSize: number
): number {
  if (box.isEmpty()) return 1;
  const size = new THREE.Vector3();
  box.getSize(size);
  const refDim =
    scaleAxis === 'wingspan'
      ? Math.max(size.x, size.z)
      : scaleAxis === 'length'
      ? Math.max(size.z, size.x)
      : size.y;
  if (refDim < 0.0001) return 1;
  return (targetSize * GLOBAL_DINO_SCALE) / refDim;
}

export interface CachedGLBAsset {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  url: string;
}

export interface ClonedGLBModel {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

/**
 * Danh sách tên file alias phổ biến trong public/models/ cho từng loài.
 * Ví dụ: thả `spino.glb` hay `spinosaurus.glb` đều tự khớp với loài `spinosaurus`.
 */
const SPECIES_FILENAME_ALIASES: Partial<Record<DinoSpecies, string[]>> = {
  rex: ['rex', 't_rex', 'trex', 'tyrannosaurus'],
  spinosaurus: ['spinosaurus', 'spino'],
  ankylosaurus: ['ankylosaurus', 'ankylo', 'anky'],
  doedicurus: ['doedicurus', 'doed'],
  therizinosaurus: ['therizinosaurus', 'theri', 'therizino'],
  giganotosaurus: ['giganotosaurus', 'giga'],
  carcharodontosaurus: ['carcharodontosaurus', 'carcha'],
  trike: ['trike', 'triceratops'],
  argentavis: ['argentavis', 'argy'],
  pteranodon: ['pteranodon', 'ptera'],
  brontosaurus: ['brontosaurus', 'bronto'],
  stegosaurus: ['stegosaurus', 'stego'],
  allosaurus: ['allosaurus', 'allo'],
  carnotaurus: ['carnotaurus', 'carno'],
  dilophosaur: ['dilophosaur', 'dilo'],
  megalodon: ['megalodon', 'mega'],
  mosasaurus: ['mosasaurus', 'mosa'],
  tusoteuthis: ['tusoteuthis', 'tuso'],
  dreadnoughtus: ['dreadnoughtus', 'dread'],
  acrocanthosaurus: ['acrocanthosaurus', 'acro'],
  carbonemys: ['carbonemys', 'turtle'],
  castoroides: ['castoroides', 'beaver'],
  yutyrannus: ['yutyrannus', 'yuty'],
  thylacoleo: ['thylacoleo', 'thyla'],
  deinosuchus: ['deinosuchus', 'croc'],
  beelzebufo: ['beelzebufo', 'frog'],
  baryonyx: ['baryonyx', 'bary'],
  basilosaurus: ['basilosaurus', 'basilo'],
  dunkleosteus: ['dunkleosteus', 'dunkleo'],
  plesiosaur: ['plesiosaur', 'plesio'],
  rhyniognatha: ['rhyniognatha', 'rhynio'],
  velonasaur: ['velonasaur', 'velo'],
  managarmr: ['managarmr', 'mana'],
  megatherium: ['megatherium', 'sloth'],
  sinomacrops: ['sinomacrops', 'sino'],
  magmasaur: ['magmasaur', 'magma'],
  shadowmane: ['shadowmane', 'shadow'],
  pyromane: ['pyromane', 'pyro'],
};

function getCandidateBaseNames(species: DinoSpecies): string[] {
  const aliases = SPECIES_FILENAME_ALIASES[species];
  if (!aliases) return [species];
  return aliases.includes(species) ? aliases : [species, ...aliases];
}

function tagAndEnableShadows(root: THREE.Object3D): void {
  root.traverse((obj) => {
    obj.userData.isGlbShared = true;
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      // Tránh SkinnedMesh bị ẩn nhầm khi bounding sphere gốc lệch khỏi xương
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        obj.frustumCulled = false;
      }
    }
  });
}

class GLBModelCacheManager {
  private readonly loader = new GLTFLoader();
  private readonly loadedAssets = new Map<DinoSpecies, CachedGLBAsset>();
  private readonly inFlight = new Map<DinoSpecies, Promise<CachedGLBAsset | null>>();
  private readonly missingIds = new Set<DinoSpecies>();

  /** Map tên file chữ thường không đuôi `.glb` -> URL thực tế `/models/<filename>` */
  private readonly availableFiles = new Map<string, string>();
  private manifestPromise: Promise<void> | null = null;
  private manifestReady = false;

  /**
   * Tải danh sách file `.glb` có trong `public/models/` một lần duy nhất
   * qua `/models/manifest.json` để tránh hoàn toàn lỗi 404 console.
   */
  public ensureManifest(): Promise<void> {
    if (this.manifestReady) return Promise.resolve();
    if (this.manifestPromise) return this.manifestPromise;

    this.manifestPromise = (async () => {
      const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
      try {
        const res = await fetch(`${base}models/manifest.json`, { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as { models?: unknown };
          if (Array.isArray(data.models)) {
            for (const entry of data.models) {
              if (typeof entry !== 'string' || !entry.toLowerCase().endsWith('.glb')) continue;
              const baseName = entry.slice(0, -4).toLowerCase();
              this.availableFiles.set(baseName, `${base}models/${encodeURIComponent(entry)}`);
            }
          }
        }
      } catch {
        // Fallback an toàn: giữ danh sách trống và dùng model Low-Poly mặc định
      } finally {
        this.manifestReady = true;
      }
    })();

    return this.manifestPromise;
  }

  public isManifestReady(): boolean {
    return this.manifestReady;
  }

  private resolveModelUrl(species: DinoSpecies): string | null {
    const candidates = getCandidateBaseNames(species);
    for (const base of candidates) {
      const found = this.availableFiles.get(base.toLowerCase());
      if (found) return found;
    }
    return null;
  }

  public hasAvailableModel(species: DinoSpecies): boolean {
    if (this.missingIds.has(species)) return false;
    if (this.loadedAssets.has(species)) return true;
    if (!this.manifestReady) return false;
    return this.resolveModelUrl(species) !== null;
  }

  public isCached(species: DinoSpecies): boolean {
    return this.loadedAssets.has(species);
  }

  /**
   * Nhân bản ngay từ cache bằng `SkeletonUtils.clone()` để hỗ trợ nhiều SkinnedMesh cùng loài.
   */
  public cloneModel(species: DinoSpecies): ClonedGLBModel | null {
    const asset = this.loadedAssets.get(species);
    if (!asset) return null;

    const clonedScene = SkeletonUtils.clone(asset.scene);
    tagAndEnableShadows(clonedScene);
    return {
      scene: clonedScene,
      animations: asset.animations,
    };
  }

  /**
   * Nạp bất đồng bộ file `.glb` (chỉ gọi fetch nếu có trong manifest và chưa nằm trong missingIds).
   * Mọi lỗi mạng/parse đều được bắt an toàn để fallback sang model Low-Poly.
   */
  public async loadModel(species: DinoSpecies): Promise<ClonedGLBModel | null> {
    await this.ensureManifest();

    if (this.missingIds.has(species)) return null;
    if (this.loadedAssets.has(species)) {
      return this.cloneModel(species);
    }

    const url = this.resolveModelUrl(species);
    if (!url) {
      this.missingIds.add(species);
      return null;
    }

    let pending = this.inFlight.get(species);
    if (!pending) {
      pending = (async () => {
        try {
          const gltf = await this.loader.loadAsync(url);
          tagAndEnableShadows(gltf.scene);
          const asset: CachedGLBAsset = {
            scene: gltf.scene,
            animations: gltf.animations ?? [],
            url,
          };
          this.loadedAssets.set(species, asset);
          return asset;
        } catch {
          this.missingIds.add(species);
          return null;
        } finally {
          this.inFlight.delete(species);
        }
      })();
      this.inFlight.set(species, pending);
    }

    const loaded = await pending;
    if (!loaded) return null;
    return this.cloneModel(species);
  }
}

export const glbModelCache = new GLBModelCacheManager();

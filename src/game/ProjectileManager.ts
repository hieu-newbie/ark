import * as THREE from 'three';
import { DinoManager } from './DinoManager';
import { DungeonManager } from './DungeonManager';
import { ObeliskBossManager } from './ObeliskBossManager';
import { soundManager } from './SoundManager';
import {
  createArrowProjectileMesh,
  createBolaProjectileMesh,
  createRifleProjectileMesh,
  disposeObjectGroup,
} from './ToolMeshFactory';
import { World } from './World';
import { useGameStore } from '../store/gameStore';
import { ToolItemKey } from '../types/game';

interface ProjectileEntity {
  kind: 'arrow' | 'bola' | 'elemental' | 'rifle' | 'plasma';
  weaponId: ToolItemKey | null;
  mesh: THREE.Group;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  torpor: number;
  torporDot: number;
  torporDotDuration: number;
  colorHex: number;
  splashRadius: number;
  allowUnderwater: boolean;
  ownerMountId?: string;
  visualOnly?: boolean;
  stuck: boolean;
  life: number;
}

const ARROW_GRAVITY = 18.5;
const BOLA_GRAVITY = 16.5;
const ELEMENTAL_GRAVITY = 2.4;
const RIFLE_GRAVITY = 3.0;
const MAX_FLY_LIFE = 8;
const MAX_STUCK_LIFE = 12;

export class ProjectileManager {
  public readonly group = new THREE.Group();
  private projectiles: ProjectileEntity[] = [];
  private readonly lookTarget = new THREE.Vector3();

  public fireArrow(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    speed: number,
    damage: number,
    torpor = 0,
    isTranq = false,
    torporDot = 0,
    torporDotDuration = 0,
    allowUnderwater = false,
    weaponId: ToolItemKey = 'bow',
    ignoreDinoId?: string,
    visualOnly = false
  ): void {
    const mesh = createArrowProjectileMesh(isTranq);
    const pos = origin.clone();
    const vel = direction.clone().normalize().multiplyScalar(speed);
    vel.y += allowUnderwater ? 1.1 : 2.0;

    mesh.position.copy(pos);
    this.lookTarget.copy(pos).add(vel);
    mesh.lookAt(this.lookTarget);

    this.group.add(mesh);
    this.projectiles.push({
      kind: 'arrow',
      weaponId,
      mesh,
      position: pos,
      velocity: vel,
      damage,
      torpor,
      torporDot,
      torporDotDuration,
      colorHex: isTranq ? 0xd946ef : 0x94a3b8,
      splashRadius: 0,
      allowUnderwater,
      ownerMountId: ignoreDinoId,
      visualOnly,
      stuck: false,
      life: 0,
    });
  }

  /** Bắn Súng trường / Shotgun / Súng tự động / Đạn tẩm độc / Đạn gây mê siêu cấp / Tia Tek Plasma */
  public fireRifleShot(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    speed: number,
    damage: number,
    instantTorpor: number,
    torporDot: number,
    torporDotDuration: number,
    variant: 'bullet' | 'dart' | 'shocking_dart' | 'plasma' | 'plasma_tranq',
    weaponId: ToolItemKey = 'longneck_rifle',
    splashRadius = 0,
    ignoreDinoId?: string,
    visualOnly = false
  ): void {
    const isPlasmaLike = variant === 'plasma' || variant === 'plasma_tranq';
    const mesh = createRifleProjectileMesh(variant);
    const pos = origin.clone();
    const vel = direction.clone().normalize().multiplyScalar(speed);
    if (!isPlasmaLike) {
      vel.y += 0.32;
    }

    mesh.position.copy(pos);
    this.lookTarget.copy(pos).add(vel);
    mesh.lookAt(this.lookTarget);

    this.group.add(mesh);
    this.projectiles.push({
      kind: isPlasmaLike ? 'plasma' : 'rifle',
      weaponId,
      mesh,
      position: pos,
      velocity: vel,
      damage,
      torpor: instantTorpor,
      torporDot,
      torporDotDuration,
      colorHex:
        variant === 'plasma_tranq'
          ? 0xa855f7
          : variant === 'plasma'
          ? 0x38bdf8
          : variant === 'shocking_dart'
          ? 0x22d3ee
          : variant === 'dart'
          ? 0x4ade80
          : 0xfde047,
      splashRadius,
      allowUnderwater: isPlasmaLike,
      ownerMountId: ignoreDinoId,
      visualOnly,
      stuck: false,
      life: 0,
    });
  }

  public fireBola(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    speed = 26
  ): void {
    const mesh = createBolaProjectileMesh();
    const pos = origin.clone();
    const vel = direction.clone().normalize().multiplyScalar(speed);
    vel.y += 2.6;

    mesh.position.copy(pos);
    this.group.add(mesh);
    this.projectiles.push({
      kind: 'bola',
      weaponId: 'bola',
      mesh,
      position: pos,
      velocity: vel,
      damage: 0,
      torpor: 0,
      torporDot: 0,
      torporDotDuration: 0,
      colorHex: 0xeab308,
      splashRadius: 0,
      allowUnderwater: false,
      stuck: false,
      life: 0,
    });
  }

  /** Bắn cầu / tia nguyên tố 3D cho Rồng Dragontopia, Wyvern, Velonasaur, Cerberax, Managarmr... */
  public fireElementalBolt(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    speed: number,
    damage: number,
    torpor: number,
    colorHex: number,
    radius = 0.42,
    ownerMountId?: string,
    splashRadius = 5.5
  ): void {
    const boltGroup = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    const shell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius * 1.48, 1),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(radius * 0.9, radius * 3.6, 5),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -radius * 1.8;
    boltGroup.add(core, shell, tail);

    const pos = origin.clone();
    const vel = direction.clone().normalize().multiplyScalar(speed);
    boltGroup.position.copy(pos);
    this.lookTarget.copy(pos).add(vel);
    boltGroup.lookAt(this.lookTarget);

    this.group.add(boltGroup);
    this.projectiles.push({
      kind: 'elemental',
      weaponId: null,
      mesh: boltGroup,
      position: pos,
      velocity: vel,
      damage,
      torpor,
      torporDot: 0,
      torporDotDuration: 0,
      colorHex,
      splashRadius,
      allowUnderwater: true,
      ownerMountId,
      stuck: false,
      life: 0,
    });
  }

  public update(
    dt: number,
    world: World,
    dinos: DinoManager,
    bosses?: ObeliskBossManager,
    dungeons?: DungeonManager
  ): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.life += dt;

      if (proj.stuck) {
        if (proj.life >= MAX_STUCK_LIFE) {
          this.removeAt(i);
        }
        continue;
      }

      const maxLife =
        proj.kind === 'elemental'
          ? 4.2
          : proj.kind === 'rifle' || proj.kind === 'plasma'
          ? 2.8
          : MAX_FLY_LIFE;
      if (proj.life >= maxLife) {
        this.removeAt(i);
        continue;
      }

      const gravity =
        proj.kind === 'bola'
          ? BOLA_GRAVITY
          : proj.kind === 'plasma'
          ? 0
          : proj.kind === 'elemental'
          ? ELEMENTAL_GRAVITY
          : proj.kind === 'rifle'
          ? RIFLE_GRAVITY
          : proj.allowUnderwater
          ? ARROW_GRAVITY * 0.55
          : ARROW_GRAVITY;

      const subSteps =
        proj.kind === 'rifle' || proj.kind === 'plasma' || proj.kind === 'elemental' ? 3 : 1;
      const stepDt = dt / subSteps;
      let hitHandled = false;

      for (let s = 0; s < subSteps; s++) {
        proj.velocity.y -= gravity * stepDt;
        proj.position.addScaledVector(proj.velocity, stepDt);
        proj.mesh.position.copy(proj.position);

        if (proj.kind === 'bola') {
          proj.mesh.rotation.y += stepDt * 18;
          proj.mesh.rotation.x += stepDt * 6;
        } else if (proj.kind === 'elemental') {
          this.lookTarget.copy(proj.position).add(proj.velocity);
          proj.mesh.lookAt(this.lookTarget);
          proj.mesh.rotation.z += stepDt * 12;
        } else {
          this.lookTarget.copy(proj.position).add(proj.velocity);
          proj.mesh.lookAt(this.lookTarget);
        }

        // 0. Kiểm tra trúng Boss Obelisk & Hầm Ngục Cổ Đại (ngoại trừ Bola & đạn đồng bộ hình ảnh Co-op)
        if (!proj.visualOnly && bosses && proj.kind !== 'bola') {
          const hitBoss = bosses.tryProjectileHit(
            proj.position,
            proj.damage,
            proj.splashRadius
          );
          if (hitBoss) {
            soundManager.playHitImpact(proj.damage >= 50);
            this.removeAt(i);
            hitHandled = true;
            break;
          }
        }
        if (!proj.visualOnly && dungeons && proj.kind !== 'bola') {
          const hitDungeon = dungeons.tryProjectileHit(
            proj.position,
            proj.damage,
            Math.max(0.8, proj.splashRadius),
            dinos
          );
          if (hitDungeon) {
            soundManager.playHitImpact(proj.damage >= 50);
            this.removeAt(i);
            hitHandled = true;
            break;
          }
        }

        // 1. Kiểm tra trúng Khủng long (bỏ qua `ownerMountId` để KHÔNG tự bắn trúng thú mình đang cưỡi!)
        const hitDino = dinos.findProjectileHit(proj.position, proj.ownerMountId);
        if (hitDino && hitDino.id !== proj.ownerMountId) {
          if (proj.visualOnly) {
            this.removeAt(i);
            hitHandled = true;
            break;
          }
          if (proj.kind !== 'bola') {
            soundManager.playHitImpact(proj.damage >= 50);
          }
          if (proj.kind === 'bola') {
            dinos.applyBolaHit(hitDino.id);
          } else if (proj.kind === 'elemental') {
            dinos.applyElementalSplash(
              proj.position,
              proj.splashRadius,
              proj.damage,
              proj.torpor,
              proj.colorHex,
              proj.ownerMountId
            );
          } else if (proj.kind === 'plasma') {
            if (proj.torpor > 0) {
              // Xung Điện Gây Mê từ Súng Tek Thần Thoại (400 Torpor, bắn trúng đầu x1.2 = 480 Torpor)
              const isHeadshot = dinos.isProjectileHeadshot(hitDino, proj.position);
              const appliedTorpor = isHeadshot ? Math.round(proj.torpor * 1.2) : proj.torpor;
              dinos.damageDino(
                hitDino.id,
                proj.damage,
                appliedTorpor,
                proj.weaponId ?? 'sovereign_tek_rifle',
                1
              );
              dinos.spawnTekImpactBurst(proj.position, proj.colorHex, isHeadshot);
              if (
                isHeadshot &&
                hitDino.aiState !== 'dead' &&
                hitDino.aiState !== 'unconscious' &&
                hitDino.variant !== 'alpha' &&
                hitDino.species !== 'apex_sovereign'
              ) {
                useGameStore
                  .getState()
                  .pushNotice(`🎯 Trúng đầu! +${appliedTorpor} Torpor`, 'levelup');
              }
            } else {
              dinos.damageDino(hitDino.id, proj.damage, 0, proj.weaponId ?? 'tek_rifle', 1);
              if (proj.splashRadius > 0) {
                dinos.applyElementalSplash(
                  proj.position,
                  proj.splashRadius,
                  Math.round(proj.damage * 0.45),
                  0,
                  proj.colorHex,
                  proj.ownerMountId ?? hitDino.id
                );
              }
            }
          } else if (proj.kind === 'rifle') {
            dinos.damageDino(
              hitDino.id,
              proj.damage,
              proj.torpor,
              proj.weaponId ?? 'longneck_rifle',
              1,
              undefined,
              proj.torporDot,
              proj.torporDotDuration
            );
          } else {
            const meleeMult = useGameStore.getState().stats.meleeMultiplier;
            dinos.damageDino(
              hitDino.id,
              proj.damage,
              proj.torpor,
              proj.weaponId ?? 'bow',
              meleeMult,
              undefined,
              proj.torporDot,
              proj.torporDotDuration
            );
          }
          this.removeAt(i);
          hitHandled = true;
          break;
        }

        // 2. Va chạm với Cây / Đá / Bụi quả
        if (
          proj.kind === 'arrow' ||
          proj.kind === 'elemental' ||
          proj.kind === 'rifle' ||
          proj.kind === 'plasma'
        ) {
          const hitNode = world.findProjectileHit(proj.position);
          if (hitNode) {
            if (proj.kind === 'elemental' || proj.kind === 'plasma') {
              if (proj.kind === 'plasma' && proj.torpor > 0) {
                // Xung Gây Mê bắn trúng cây/đá chỉ tạo vòng tia tím nhỏ (không gây sát thương nổ lan)
                dinos.spawnTekImpactBurst(proj.position, proj.colorHex, false);
              } else {
                const sRad = proj.splashRadius > 0 ? proj.splashRadius : 3.5;
                const sDmg = proj.kind === 'plasma' ? Math.round(proj.damage * 0.5) : proj.damage;
                dinos.applyElementalSplash(
                  proj.position,
                  sRad,
                  sDmg,
                  proj.torpor,
                  proj.colorHex,
                  proj.ownerMountId
                );
                bosses?.tryProjectileHit(proj.position, sDmg, sRad);
              }
              this.removeAt(i);
            } else if (proj.kind === 'rifle') {
              this.removeAt(i);
            } else {
              proj.stuck = true;
              proj.life = 0;
              const meleeMult = useGameStore.getState().stats.meleeMultiplier;
              const gains = world.hitResource(
                hitNode,
                proj.damage,
                proj.weaponId ?? 'bow',
                meleeMult
              );
              useGameStore.getState().addResources(gains, 5);
            }
            hitHandled = true;
            break;
          }
        }

        // 3. Kiểm tra chạm địa hình / nước sâu (hoặc sàn Đấu trường Hầm Ngục)
        const terrainY = dungeons?.isInDungeon()
          ? dungeons.getArenaFloorY()
          : world.getTerrainHeight(proj.position.x, proj.position.z);
        if (proj.position.y <= terrainY + 0.12) {
          if (proj.kind === 'elemental' || proj.kind === 'plasma') {
            const sRad = proj.splashRadius > 0 ? proj.splashRadius : 3.5;
            const sDmg = proj.kind === 'plasma' ? Math.round(proj.damage * 0.5) : proj.damage;
            dinos.applyElementalSplash(
              proj.position,
              sRad,
              sDmg,
              proj.torpor,
              proj.colorHex,
              proj.ownerMountId
            );
            bosses?.tryProjectileHit(proj.position, sDmg, sRad);
            this.removeAt(i);
          } else if (proj.kind === 'bola' || proj.kind === 'rifle') {
            this.removeAt(i);
          } else {
            proj.position.y = terrainY + 0.08;
            proj.mesh.position.copy(proj.position);
            proj.stuck = true;
            proj.life = 0;
          }
          hitHandled = true;
          break;
        }
      }

      if (
        !hitHandled &&
        !proj.allowUnderwater &&
        proj.position.y < world.waterLevel - 2.5
      ) {
        this.removeAt(i);
      }
    }
  }

  private removeAt(index: number): void {
    const [removed] = this.projectiles.splice(index, 1);
    this.group.remove(removed.mesh);
    disposeObjectGroup(removed.mesh);
  }

  public dispose(): void {
    while (this.projectiles.length > 0) {
      this.removeAt(this.projectiles.length - 1);
    }
  }
}

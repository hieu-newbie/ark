import Peer, { DataConnection } from 'peerjs';
import * as THREE from 'three';
import {
  ActiveDungeonHudState,
  ChatMessage,
  DinoAIState,
  DinoSpecies,
  DinoVariant,
  GameMultipliers,
  InventoryItem,
  LobbyMember,
  MultiplayerRole,
  RemotePlayerMarker,
  SaddleItemKey,
  ToolItemKey,
} from '../types/game';
import { SerializedBoat } from '../game/BoatManager';
import { SerializedBuilding } from '../game/BuildingManager';
import { isRangedWeaponItem } from '../data/items';
import { buildPlayerAvatar, PlayerAvatarRig } from '../game/ModelBuilder';
import type { NetPlayerShotPayload } from '../game/PlayerController';
import { SerializedTamedDino, SerializedTrap } from '../game/SaveManager';
import { createToolMesh, disposeObjectGroup, ToolMeshRig } from '../game/ToolMeshFactory';
import { World } from '../game/World';
import { useGameStore } from '../store/gameStore';

export const MAX_ROOM_PLAYERS = 4; // 1 Host + tối đa 3 Client để giữ FPS mượt
export const PLAYER_NAME_STORAGE_KEY = 'ark_pocket_3d_player_name';

const PEER_PREFIX = 'ark-pocket-3d-';
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CONNECT_TIMEOUT_MS = 15_000;
const PLAYER_COLORS = ['#38bdf8', '#34d399', '#f472b6', '#facc15'];

const PEER_OPTIONS = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  },
};

export interface NetDinoState {
  id: string;
  species: DinoSpecies;
  variant: DinoVariant;
  isAlpha?: boolean;
  name: string;
  displayName: string;
  level: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  torpor: number;
  maxTorpor: number;
  aiState: DinoAIState;
  tamed: boolean;
  isUnclaimed?: boolean;
  ownerId?: string | null;
  ownerName?: string | null;
  tamingProgress: number;
  tamingMultiplier?: number;
  passiveFeedCooldown?: number;
  hasSaddle: boolean;
  equippedSaddle?: SaddleItemKey | null;
  isFlying: boolean;
  isAttacking?: boolean;
  isBolaTrapped?: boolean;
  bolaRemaining?: number;
  isEatingCorpse?: boolean;
  aggroTargetType?: 'none' | 'player' | 'dino' | 'tamed_ally';
  isAutoForaging?: boolean;
  isAttackingTarget?: boolean;
  isForageBagFull?: boolean;
  isGrazing?: boolean;
  isRegeneratingHp?: boolean;
  regenBoosted?: boolean;
  forageAnchor?: { x: number; z: number } | null;
  inventory?: InventoryItem[];
}

export interface PlayerRosterTransferPayload {
  peerId: string;
  playerName: string;
  level: number;
  spawnPos: { x: number; y: number; z: number };
  tamedDinos: SerializedTamedDino[];
}

export interface NetDinoHitPayload {
  dinoId: string;
  damage: number;
  torpor: number;
  torporDot?: number;
  torporDotDuration?: number;
  toolId: ToolItemKey | null;
  meleeMultiplier: number;
  attackerMountId?: string;
}

export interface WorldSnapshotPayload {
  roomCode: string;
  hostPeerId: string;
  worldSeed: number;
  members: LobbyMember[];
  dayCount: number;
  timeOfDay: number;
  multipliers: GameMultipliers;
  buildings: SerializedBuilding[];
  traps: SerializedTrap[];
  boats?: SerializedBoat[];
  tamedDinos: SerializedTamedDino[];
  wildDinos: NetDinoState[];
  depletedResourceIds: string[];
  collectedFeces?: Array<{ id: string; respawnSec: number }>;
}

export interface LocalPlayerPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  aimPitch?: number;
  isDrawingBow?: boolean;
  isRunning: boolean;
  isAttacking: boolean;
  heldItemId: ToolItemKey | null;
  mountedDinoId: string | null;
  mountedDinoFlying?: boolean;
  mountedBoatId?: string | null;
}

type NetPacket =
  | { type: 'hello'; name: string; level?: number }
  | { type: 'player_level'; peerId: string; level: number }
  | { type: 'room_full'; reason: string }
  | { type: 'welcome_snapshot'; snapshot: WorldSnapshotPayload }
  | { type: 'members_update'; members: LobbyMember[] }
  | {
      type: 'player_state';
      peerId: string;
      name: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      aimPitch?: number;
      isDrawingBow?: boolean;
      isRunning: boolean;
      isAttacking: boolean;
      heldItemId: ToolItemKey | null;
      mountedDinoId: string | null;
      mountedDinoFlying?: boolean;
      mountedBoatId?: string | null;
    }
  | {
      type: 'player_shot';
      peerId: string;
      shot: NetPlayerShotPayload;
    }
  | {
      type: 'world_time_mult';
      dayCount: number;
      timeOfDay: number;
      multipliers: GameMultipliers;
    }
  | { type: 'dino_sync'; dinos: NetDinoState[] }
  | { type: 'building_place'; building: SerializedBuilding }
  | { type: 'building_remove'; buildingId: string }
  | { type: 'building_door'; buildingId: string; isOpen: boolean }
  | { type: 'building_state'; building: SerializedBuilding }
  | { type: 'trap_place'; trap: SerializedTrap }
  | { type: 'trap_remove'; trapId: string }
  | { type: 'boat_place'; boat: SerializedBoat }
  | { type: 'boat_remove'; boatId: string }
  | { type: 'boat_state'; boat: SerializedBoat }
  | { type: 'resource_hit'; resourceId: string; damage: number; depleted: boolean }
  | { type: 'resources_trampled'; resourceIds: string[] }
  | { type: 'feces_state'; fecesId: string; collected: boolean; respawnSec: number }
  | { type: 'dino_hit'; hit: NetDinoHitPayload }
  | { type: 'dino_bola'; dinoId: string }
  | {
      type: 'dino_bear_trap';
      dinoId: string;
      trapId: string;
      duration: number;
      x: number;
      y: number;
      z: number;
    }
  | { type: 'dino_balm'; dinoId: string; multiplier: number }
  | {
      type: 'dino_tame_progress';
      dinoId: string;
      tamingProgress: number;
      passiveFeedCooldown: number;
      tamingMultiplier: number;
    }
  | { type: 'dino_mount_attack'; dinoId: string; yaw: number }
  | { type: 'dino_tamed'; dino: SerializedTamedDino; tamerName: string }
  | { type: 'dino_state'; dino: SerializedTamedDino }
  | {
      type: 'DINO_UNCLAIM';
      dinoId: string;
      dino: SerializedTamedDino;
      actorName: string;
      releaseToWild?: boolean;
    }
  | {
      type: 'DINO_CLAIM';
      dinoId: string;
      dino: SerializedTamedDino;
      newOwnerId: string;
      newOwnerName: string;
    }
  | { type: 'PLAYER_ROSTER_TRANSFER'; payload: PlayerRosterTransferPayload }
  | {
      type: 'PLAYER_ROSTER_SYNC';
      ownerPeerId: string;
      ownerName: string;
      dinos: SerializedTamedDino[];
    }
  | { type: 'dungeon_sync'; hud: ActiveDungeonHudState | null }
  | { type: 'sovereign_victory'; sourceLabel: string }
  | { type: 'chat'; message: ChatMessage };

export interface MultiplayerHandlers {
  buildWorldSnapshot: (roomCode: string, hostPeerId: string, members: LobbyMember[]) => WorldSnapshotPayload;
  applyWorldSnapshot: (snapshot: WorldSnapshotPayload) => void;
  applyTimeAndMultipliers: (dayCount: number, timeOfDay: number, multipliers: GameMultipliers) => void;
  applyDinoSync: (dinos: NetDinoState[]) => void;
  applyRemoteBuildingPlace: (building: SerializedBuilding) => void;
  applyRemoteBuildingRemove: (buildingId: string) => void;
  applyRemoteDoorToggle: (buildingId: string, isOpen: boolean) => void;
  applyRemoteBuildingState: (building: SerializedBuilding) => void;
  applyRemoteTrapPlace: (trap: SerializedTrap) => void;
  applyRemoteTrapRemove: (trapId: string) => void;
  applyRemoteBoatPlace: (boat: SerializedBoat) => void;
  applyRemoteBoatRemove: (boatId: string) => void;
  applyRemoteBoatState: (boat: SerializedBoat) => void;
  applyRemoteResourceHit: (resourceId: string, damage: number, depleted: boolean) => void;
  applyRemoteResourcesTrampled: (resourceIds: string[]) => void;
  applyRemoteFecesState?: (fecesId: string, collected: boolean, respawnSec: number) => void;
  applyRemoteRiddenDinoPose?: (
    dinoId: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    isFlying?: boolean
  ) => void;
  applyRemoteDinoHit: (hit: NetDinoHitPayload) => void;
  applyRemoteDinoBola: (dinoId: string) => void;
  applyRemoteDinoBalm: (dinoId: string, multiplier: number) => void;
  applyRemoteDinoTameProgress: (
    dinoId: string,
    tamingProgress: number,
    passiveFeedCooldown: number,
    tamingMultiplier: number
  ) => void;
  applyRemoteMountAttack: (dinoId: string, yaw: number) => void;
  applyRemoteDinoTamed: (dino: SerializedTamedDino, tamerName: string) => void;
  applyRemoteDinoState: (dino: SerializedTamedDino) => void;
  applyRemoteDinoUnclaim: (
    dino: SerializedTamedDino,
    actorName: string,
    releaseToWild?: boolean
  ) => void;
  applyRemoteDinoClaim: (
    dino: SerializedTamedDino,
    newOwnerId: string,
    newOwnerName: string
  ) => void;
  applyRemoteRosterTransfer: (
    clientPeerId: string,
    payload: PlayerRosterTransferPayload
  ) => SerializedTamedDino[];
  applyRemoteRosterSync: (
    ownerPeerId: string,
    ownerName: string,
    dinos: SerializedTamedDino[]
  ) => void;
  applyRemotePlayerShot?: (shot: NetPlayerShotPayload) => void;
  applyRemoteDinoBearTrapped?: (
    dinoId: string,
    trapId: string,
    duration: number,
    x: number,
    y: number,
    z: number
  ) => void;
  onNetworkRoleChanged: (role: MultiplayerRole) => void;
}

interface RemotePeerAvatar {
  peerId: string;
  name: string;
  colorHex: string;
  rig: PlayerAvatarRig;
  nameplate: THREE.Sprite;
  nameplateTex: THREE.CanvasTexture;
  toolRig: ToolMeshRig | null;
  heldItemId: ToolItemKey | null;
  targetPos: THREE.Vector3;
  currentPos: THREE.Vector3;
  targetYaw: number;
  currentYaw: number;
  aimPitch: number;
  isDrawingBow: boolean;
  isRunning: boolean;
  isAttacking: boolean;
  mountedDinoId: string | null;
  mountedBoatId: string | null;
  walkPhase: number;
  swingPhase: number;
  lastUpdateAt: number;
}

export function getSavedPlayerName(): string {
  if (typeof window === 'undefined') return 'Người sống sót';
  try {
    const raw = window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)?.trim();
    if (raw && raw.length >= 1) return raw.slice(0, 18);
  } catch {
    // Bỏ qua nếu localStorage bị chặn
  }
  const suffix = Math.floor(10 + Math.random() * 89);
  return `SinhTon${suffix}`;
}

export function savePlayerName(name: string): string {
  const clean = name.trim().slice(0, 18) || 'Người sống sót';
  try {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, clean);
  } catch {
    // Bỏ qua lỗi quota
  }
  return clean;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/^ARK-?POCKET-?3D-?/i, '')
    .replace(/^ARK-?/i, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

let chatIdSeq = 0;
function nextChatId(): string {
  chatIdSeq += 1;
  return `chat-${Date.now()}-${chatIdSeq}`;
}

function createNameplateSprite(name: string, colorHex: string): {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.beginPath();
  ctx.roundRect(14, 12, 228, 40, 18);
  ctx.fill();

  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.arc(36, 32, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const clipped = name.length > 14 ? `${name.slice(0, 13)}…` : name;
  ctx.fillText(clipped, 52, 33);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.9, 0.48, 1);
  sprite.position.set(0, 2.28, 0);
  return { sprite, texture };
}

export class MultiplayerManager {
  public readonly group = new THREE.Group();

  private readonly world: World;
  private readonly handlers: MultiplayerHandlers;

  private peer: Peer | null = null;
  private role: MultiplayerRole = 'solo';
  private roomCode: string | null = null;
  private selfPeerId: string | null = null;
  private selfName = getSavedPlayerName();
  private selfColorHex = PLAYER_COLORS[0];

  // Host: danh sách kết nối tới các Client (tối đa 3)
  private clientConns = new Map<string, DataConnection>();
  // Client: kết nối duy nhất tới Host
  private hostConn: DataConnection | null = null;

  private members: LobbyMember[] = [];
  private remoteAvatars = new Map<string, RemotePeerAvatar>();

  private connectTimerId: number | null = null;
  private lastPlayerSendTime = 0;
  private lastDinoSyncTime = 0;
  private lastTimeSyncTime = 0;
  private disposed = false;

  constructor(world: World, handlers: MultiplayerHandlers) {
    this.world = world;
    this.handlers = handlers;
  }

  public getRole(): MultiplayerRole {
    return this.role;
  }

  public isHost(): boolean {
    return this.role === 'host';
  }

  public isClient(): boolean {
    return this.role === 'client';
  }

  public isConnected(): boolean {
    return this.role !== 'solo' && useGameStore.getState().mpStatus === 'connected';
  }

  public getRoomCode(): string | null {
    return this.roomCode;
  }

  public getPlayerName(): string {
    return this.selfName;
  }

  public getSelfOwnerId(): string {
    return this.selfPeerId ?? 'local-player';
  }

  // === TẠO PHÒNG (HOST) ===
  public async createRoom(playerName: string): Promise<string> {
    this.disconnect(true);
    this.selfName = savePlayerName(playerName);
    this.selfColorHex = PLAYER_COLORS[0];

    const store = useGameStore.getState();
    store.setMultiplayerState({
      mpRole: 'host',
      mpStatus: 'creating',
      mpRoomCode: null,
      mpError: null,
      mpHostDisconnected: false,
      mpMembers: [],
      mpPlayerName: this.selfName,
    });

    const maxRetries = 3;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const code = generateRoomCode();
      const peerId = `${PEER_PREFIX}${code}`;

      try {
        const createdPeer = await this.openPeer(peerId);
        this.peer = createdPeer;
        this.role = 'host';
        this.roomCode = code;
        this.selfPeerId = peerId;
        this.members = [
          {
            peerId,
            name: this.selfName,
            isHost: true,
            colorHex: this.selfColorHex,
            level: Math.min(100, Math.max(1, useGameStore.getState().level)),
          },
        ];

        this.bindHostEvents(createdPeer);
        this.handlers.onNetworkRoleChanged('host');

        useGameStore.getState().setMultiplayerState({
          mpRole: 'host',
          mpStatus: 'connected',
          mpRoomCode: code,
          mpError: null,
          mpHostDisconnected: false,
          mpMembers: [...this.members],
        });

        this.pushSystemChat(`Đã tạo phòng Co-op thành công! Mã phòng: ${code} (Tối đa 4 người).`);
        return code;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('unavailable-id') && attempt < maxRetries - 1) {
          continue;
        }
        const friendly =
          'Không thể khởi tạo phòng PeerJS. Vui lòng kiểm tra kết nối mạng và thử lại.';
        useGameStore.getState().setMultiplayerState({
          mpRole: 'solo',
          mpStatus: 'error',
          mpRoomCode: null,
          mpError: friendly,
        });
        throw new Error(friendly);
      }
    }

    throw new Error('Không thể tạo mã phòng duy nhất, hãy thử lại.');
  }

  // === VÀO PHÒNG (CLIENT) ===
  public async joinRoom(rawRoomCode: string, playerName: string): Promise<void> {
    this.disconnect(true);
    const code = normalizeRoomCode(rawRoomCode);
    this.selfName = savePlayerName(playerName);

    if (code.length !== 6) {
      const errMsg = 'Mã phòng phải gồm đúng 6 ký tự chữ in hoa và số (ví dụ: 7X92K4).';
      useGameStore.getState().setMultiplayerState({
        mpRole: 'solo',
        mpStatus: 'error',
        mpError: errMsg,
        mpPlayerName: this.selfName,
      });
      throw new Error(errMsg);
    }

    const store = useGameStore.getState();
    store.setMultiplayerState({
      mpRole: 'client',
      mpStatus: 'connecting',
      mpRoomCode: code,
      mpError: null,
      mpHostDisconnected: false,
      mpMembers: [],
      mpPlayerName: this.selfName,
    });

    const hostPeerId = `${PEER_PREFIX}${code}`;

    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const failWith = (reason: string) => {
        if (settled) return;
        settled = true;
        this.clearConnectTimer();
        this.destroyPeerOnly();
        this.role = 'solo';
        this.roomCode = null;
        this.handlers.onNetworkRoleChanged('solo');
        useGameStore.getState().setMultiplayerState({
          mpRole: 'solo',
          mpStatus: 'error',
          mpRoomCode: null,
          mpError: reason,
          mpMembers: [],
        });
        reject(new Error(reason));
      };

      this.connectTimerId = window.setTimeout(() => {
        failWith(
          `Không thể kết nối tới phòng ${code} sau 15 giây (sai mã phòng, Host đã thoát hoặc mạng chặn WebRTC).`
        );
      }, CONNECT_TIMEOUT_MS);

      const clientPeer = new Peer(PEER_OPTIONS);
      this.peer = clientPeer;

      clientPeer.on('error', (err) => {
        const type = (err as { type?: string }).type ?? '';
        if (!settled) {
          if (type === 'peer-unavailable') {
            failWith(`Không tìm thấy phòng ${code}. Hãy kiểm tra lại mã phòng hoặc hỏi Chủ phòng!`);
          } else if (type === 'network' || type === 'server-error' || type === 'socket-error') {
            failWith('Lỗi kết nối máy chủ trung gian PeerJS. Hãy kiểm tra Internet và Thử lại.');
          } else {
            failWith(`Lỗi kết nối phòng ${code}: ${err.message || 'Không xác định'}`);
          }
        }
      });

      clientPeer.on('open', (id) => {
        if (settled) return;
        this.selfPeerId = id;
        const conn = clientPeer.connect(hostPeerId, {
          reliable: true,
          serialization: 'json',
        });
        this.hostConn = conn;

        conn.on('open', () => {
          if (settled) return;
          this.sendPacket(conn, {
            type: 'hello',
            name: this.selfName,
            level: Math.min(100, Math.max(1, useGameStore.getState().level)),
          });
        });

        conn.on('data', (raw) => {
          const packet = raw as NetPacket;
          if (!packet || typeof packet !== 'object') return;

          if (!settled && packet.type === 'room_full') {
            failWith(packet.reason || 'Phòng đã đầy (tối đa 4 người chơi)!');
            return;
          }

          if (!settled && packet.type === 'welcome_snapshot') {
            settled = true;
            this.clearConnectTimer();
            this.role = 'client';
            this.roomCode = packet.snapshot.roomCode;
            this.members = packet.snapshot.members;
            const selfEntry = this.members.find((m) => m.peerId === this.selfPeerId);
            if (selfEntry) this.selfColorHex = selfEntry.colorHex;

            this.handlers.onNetworkRoleChanged('client');
            this.handlers.applyWorldSnapshot(packet.snapshot);

            useGameStore.getState().setMultiplayerState({
              mpRole: 'client',
              mpStatus: 'connected',
              mpRoomCode: this.roomCode,
              mpError: null,
              mpHostDisconnected: false,
              mpMembers: [...this.members],
            });
            this.pushSystemChat(`Đã tham gia phòng ${this.roomCode} thành công!`);
            resolve();
            return;
          }

          this.handleClientPacket(packet);
        });

        conn.on('close', () => {
          if (!settled) {
            failWith('Chủ phòng đã đóng kết nối trước khi vào thế giới.');
            return;
          }
          // Host ngắt kết nối khi đang chơi -> cho Client lưu túi đồ cá nhân rồi về Menu!
          if (this.role === 'client') {
            this.handleHostLostConnection();
          }
        });

        conn.on('error', () => {
          if (!settled) {
            failWith(`Mất tín hiệu P2P tới phòng ${code}. Hãy bấm Thử lại.`);
          } else if (this.role === 'client') {
            this.handleHostLostConnection();
          }
        });
      });
    });
  }

  private openPeer(desiredId: string): Promise<Peer> {
    return new Promise((resolve, reject) => {
      const peer = new Peer(desiredId, PEER_OPTIONS);
      let done = false;
      const timer = window.setTimeout(() => {
        if (done) return;
        done = true;
        peer.destroy();
        reject(new Error('timeout'));
      }, 12_000);

      peer.on('open', () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        resolve(peer);
      });

      peer.on('error', (err) => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        peer.destroy();
        const type = (err as { type?: string }).type ?? err.message;
        reject(new Error(type));
      });
    });
  }

  private bindHostEvents(peer: Peer): void {
    peer.on('connection', (conn) => {
      conn.on('open', () => {
        if (this.members.length >= MAX_ROOM_PLAYERS) {
          this.sendPacket(conn, {
            type: 'room_full',
            reason: `Phòng đã đầy (${MAX_ROOM_PLAYERS}/${MAX_ROOM_PLAYERS} người chơi)!`,
          });
          window.setTimeout(() => conn.close(), 250);
          return;
        }
      });

      conn.on('data', (raw) => {
        const packet = raw as NetPacket;
        if (!packet || typeof packet !== 'object') return;
        this.handleHostPacket(conn, packet);
      });

      conn.on('close', () => {
        this.handleClientDisconnected(conn.peer);
      });

      conn.on('error', () => {
        this.handleClientDisconnected(conn.peer);
      });
    });
  }

  private handleHostPacket(conn: DataConnection, packet: NetPacket): void {
    if (packet.type === 'hello') {
      if (this.members.length >= MAX_ROOM_PLAYERS && !this.clientConns.has(conn.peer)) {
        this.sendPacket(conn, {
          type: 'room_full',
          reason: `Phòng đã đầy (${MAX_ROOM_PLAYERS}/${MAX_ROOM_PLAYERS} người chơi)!`,
        });
        window.setTimeout(() => conn.close(), 250);
        return;
      }

      this.clientConns.set(conn.peer, conn);
      const cleanName = (packet.name || 'Đồng đội').trim().slice(0, 18) || 'Đồng đội';
      const usedColors = new Set(this.members.map((m) => m.colorHex));
      const pickedColor =
        PLAYER_COLORS.find((c) => !usedColors.has(c)) ??
        PLAYER_COLORS[this.members.length % PLAYER_COLORS.length];

      const cleanLevel =
        typeof packet.level === 'number' && Number.isFinite(packet.level)
          ? Math.max(1, Math.min(100, Math.floor(packet.level)))
          : 1;
      const existingIdx = this.members.findIndex((m) => m.peerId === conn.peer);
      const member: LobbyMember = {
        peerId: conn.peer,
        name: cleanName,
        isHost: false,
        colorHex: pickedColor,
        level: cleanLevel,
      };
      if (existingIdx >= 0) {
        this.members[existingIdx] = member;
      } else {
        this.members.push(member);
      }

      useGameStore.getState().setMultiplayerState({ mpMembers: [...this.members] });

      // Gửi toàn bộ World Snapshot cho Client mới vào
      const snapshot = this.handlers.buildWorldSnapshot(
        this.roomCode ?? '',
        this.selfPeerId ?? '',
        [...this.members]
      );
      this.sendPacket(conn, { type: 'welcome_snapshot', snapshot });

      // Thông báo danh sách thành viên & tin nhắn hệ thống tới cả phòng
      this.broadcastFromHost({ type: 'members_update', members: [...this.members] });
      const joinMsg: ChatMessage = {
        id: nextChatId(),
        senderName: 'Hệ thống',
        text: `${cleanName} đã tham gia phòng Co-op!`,
        timestamp: Date.now(),
        isSystem: true,
      };
      useGameStore.getState().pushChatMessage(joinMsg);
      this.broadcastFromHost({ type: 'chat', message: joinMsg });
      useGameStore.getState().pushNotice(`${cleanName} vừa vào phòng!`, 'levelup');
      return;
    }

    if (packet.type === 'player_state') {
      const sender = this.members.find((m) => m.peerId === conn.peer);
      const authoritativePacket: NetPacket = {
        ...packet,
        peerId: conn.peer,
        name: sender?.name ?? packet.name,
      };
      this.upsertRemoteAvatar(authoritativePacket, sender?.colorHex ?? PLAYER_COLORS[1]);
      // Chuyển tiếp vị trí Client này cho các Client khác
      this.broadcastFromHost(authoritativePacket, conn.peer);
      return;
    }

    if (packet.type === 'building_place') {
      this.handlers.applyRemoteBuildingPlace(packet.building);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'building_remove') {
      this.handlers.applyRemoteBuildingRemove(packet.buildingId);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'building_door') {
      this.handlers.applyRemoteDoorToggle(packet.buildingId, packet.isOpen);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'building_state') {
      this.handlers.applyRemoteBuildingState(packet.building);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'trap_place') {
      this.handlers.applyRemoteTrapPlace(packet.trap);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'trap_remove') {
      this.handlers.applyRemoteTrapRemove(packet.trapId);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'boat_place') {
      this.handlers.applyRemoteBoatPlace(packet.boat);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'boat_remove') {
      this.handlers.applyRemoteBoatRemove(packet.boatId);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'boat_state') {
      this.handlers.applyRemoteBoatState(packet.boat);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'resource_hit') {
      this.handlers.applyRemoteResourceHit(packet.resourceId, packet.damage, packet.depleted);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'feces_state') {
      this.handlers.applyRemoteFecesState?.(packet.fecesId, packet.collected, packet.respawnSec);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'dino_hit') {
      this.handlers.applyRemoteDinoHit(packet.hit);
      return;
    }

    if (packet.type === 'dino_bola') {
      this.handlers.applyRemoteDinoBola(packet.dinoId);
      return;
    }

    if (packet.type === 'dino_balm') {
      this.handlers.applyRemoteDinoBalm(packet.dinoId, packet.multiplier);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'dino_tame_progress') {
      this.handlers.applyRemoteDinoTameProgress(
        packet.dinoId,
        packet.tamingProgress,
        packet.passiveFeedCooldown,
        packet.tamingMultiplier
      );
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'dino_mount_attack') {
      this.handlers.applyRemoteMountAttack(packet.dinoId, packet.yaw);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'dino_tamed') {
      const ownedDino: SerializedTamedDino = {
        ...packet.dino,
        ownerId: packet.dino.ownerId || conn.peer,
        ownerName: packet.dino.ownerName || packet.tamerName,
      };
      const syncedPacket = { ...packet, dino: ownedDino };
      this.handlers.applyRemoteDinoTamed(ownedDino, packet.tamerName);
      this.broadcastFromHost(syncedPacket, conn.peer);
      const tameChat: ChatMessage = {
        id: nextChatId(),
        senderName: 'Hệ thống',
        text: `${packet.tamerName} vừa thuần hóa thành công ${ownedDino.displayName} (Cấp ${ownedDino.level})!`,
        timestamp: Date.now(),
        isSystem: true,
      };
      useGameStore.getState().pushChatMessage(tameChat);
      this.broadcastFromHost({ type: 'chat', message: tameChat });
      return;
    }

    if (packet.type === 'dino_state') {
      this.handlers.applyRemoteDinoState(packet.dino);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'DINO_UNCLAIM') {
      this.handlers.applyRemoteDinoUnclaim(packet.dino, packet.actorName, packet.releaseToWild);
      this.broadcastFromHost(packet, conn.peer);
      const msg: ChatMessage = {
        id: nextChatId(),
        senderName: 'Hệ thống',
        text: packet.releaseToWild
          ? `${packet.actorName} đã thả ${packet.dino.displayName} về tự nhiên.`
          : `${packet.actorName} đã hủy liên kết ${packet.dino.displayName} (Vô chủ — có thể nhận nuôi!).`,
        timestamp: Date.now(),
        isSystem: true,
      };
      useGameStore.getState().pushChatMessage(msg);
      this.broadcastFromHost({ type: 'chat', message: msg });
      return;
    }

    if (packet.type === 'DINO_CLAIM') {
      const claimOwnerId = packet.newOwnerId || conn.peer;
      const syncedPacket = { ...packet, newOwnerId: claimOwnerId };
      this.handlers.applyRemoteDinoClaim(packet.dino, claimOwnerId, packet.newOwnerName);
      this.broadcastFromHost(syncedPacket, conn.peer);
      const msg: ChatMessage = {
        id: nextChatId(),
        senderName: 'Hệ thống',
        text: `${packet.newOwnerName} đã nhận nuôi ${packet.dino.displayName} (Cấp ${packet.dino.level})!`,
        timestamp: Date.now(),
        isSystem: true,
      };
      useGameStore.getState().pushChatMessage(msg);
      this.broadcastFromHost({ type: 'chat', message: msg });
      return;
    }

    if (packet.type === 'PLAYER_ROSTER_TRANSFER') {
      const sender = this.members.find((m) => m.peerId === conn.peer);
      const safeName = sender?.name ?? packet.payload.playerName ?? 'Đồng đội';
      const payload: PlayerRosterTransferPayload = {
        ...packet.payload,
        peerId: conn.peer,
        playerName: safeName,
      };
      const summoned = this.handlers.applyRemoteRosterTransfer(conn.peer, payload);
      if (summoned.length > 0) {
        // Phát đồng bộ đàn thú đã gắn tiền tố & xếp vòng cung cho TOÀN BỘ Client (gồm cả chủ sở hữu!)
        this.broadcastFromHost({
          type: 'PLAYER_ROSTER_SYNC',
          ownerPeerId: conn.peer,
          ownerName: safeName,
          dinos: summoned,
        });
        const msg: ChatMessage = {
          id: nextChatId(),
          senderName: 'Hệ thống',
          text: `🦖 ${safeName} (Lv ${payload.level}) đã mang theo ${summoned.length} khủng long vào phòng (chế độ Đứng yên quanh điểm xuất hiện)!`,
          timestamp: Date.now(),
          isSystem: true,
        };
        useGameStore.getState().pushChatMessage(msg);
        this.broadcastFromHost({ type: 'chat', message: msg });
        useGameStore
          .getState()
          .pushNotice(`${safeName} đã triệu hồi ${summoned.length} khủng long vào phòng!`, 'levelup');
      }
      return;
    }

    if (packet.type === 'player_level') {
      const lv = Math.max(1, Math.min(100, Math.floor(packet.level || 1)));
      const idx = this.members.findIndex((m) => m.peerId === conn.peer);
      if (idx >= 0) {
        this.members[idx] = { ...this.members[idx], level: lv };
        useGameStore.getState().setMultiplayerState({ mpMembers: [...this.members] });
        this.broadcastFromHost({ type: 'members_update', members: [...this.members] });
      }
      return;
    }

    if (packet.type === 'resources_trampled') {
      this.handlers.applyRemoteResourcesTrampled(packet.resourceIds);
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'player_shot') {
      this.handlers.applyRemotePlayerShot?.(packet.shot);
      this.broadcastFromHost({ ...packet, peerId: conn.peer }, conn.peer);
      return;
    }

    if (packet.type === 'dino_bear_trap') {
      this.handlers.applyRemoteDinoBearTrapped?.(
        packet.dinoId,
        packet.trapId,
        packet.duration,
        packet.x,
        packet.y,
        packet.z
      );
      this.broadcastFromHost(packet, conn.peer);
      return;
    }

    if (packet.type === 'chat') {
      const sender = this.members.find((m) => m.peerId === conn.peer);
      const cleanMsg: ChatMessage = {
        ...packet.message,
        senderName: sender?.name ?? packet.message.senderName,
        colorHex: sender?.colorHex ?? PLAYER_COLORS[1],
      };
      useGameStore.getState().pushChatMessage(cleanMsg);
      this.broadcastFromHost({ type: 'chat', message: cleanMsg }, conn.peer);
    }
  }

  private handleClientPacket(packet: NetPacket): void {
    if (packet.type === 'members_update') {
      this.members = packet.members;
      useGameStore.getState().setMultiplayerState({ mpMembers: [...this.members] });
      // Xóa avatar của thành viên đã thoát khỏi danh sách
      const activeIds = new Set(this.members.map((m) => m.peerId));
      for (const peerId of Array.from(this.remoteAvatars.keys())) {
        if (!activeIds.has(peerId)) {
          this.removeRemoteAvatar(peerId);
        }
      }
      return;
    }

    if (packet.type === 'player_state') {
      if (packet.peerId === this.selfPeerId) return;
      const sender = this.members.find((m) => m.peerId === packet.peerId);
      this.upsertRemoteAvatar(packet, sender?.colorHex ?? PLAYER_COLORS[0]);
      return;
    }

    if (packet.type === 'world_time_mult') {
      this.handlers.applyTimeAndMultipliers(
        packet.dayCount,
        packet.timeOfDay,
        packet.multipliers
      );
      return;
    }

    if (packet.type === 'dino_sync') {
      this.handlers.applyDinoSync(packet.dinos);
      return;
    }

    if (packet.type === 'building_place') {
      this.handlers.applyRemoteBuildingPlace(packet.building);
      return;
    }

    if (packet.type === 'building_remove') {
      this.handlers.applyRemoteBuildingRemove(packet.buildingId);
      return;
    }

    if (packet.type === 'building_door') {
      this.handlers.applyRemoteDoorToggle(packet.buildingId, packet.isOpen);
      return;
    }

    if (packet.type === 'building_state') {
      this.handlers.applyRemoteBuildingState(packet.building);
      return;
    }

    if (packet.type === 'trap_place') {
      this.handlers.applyRemoteTrapPlace(packet.trap);
      return;
    }

    if (packet.type === 'trap_remove') {
      this.handlers.applyRemoteTrapRemove(packet.trapId);
      return;
    }

    if (packet.type === 'boat_place') {
      this.handlers.applyRemoteBoatPlace(packet.boat);
      return;
    }

    if (packet.type === 'boat_remove') {
      this.handlers.applyRemoteBoatRemove(packet.boatId);
      return;
    }

    if (packet.type === 'boat_state') {
      this.handlers.applyRemoteBoatState(packet.boat);
      return;
    }

    if (packet.type === 'resource_hit') {
      this.handlers.applyRemoteResourceHit(packet.resourceId, packet.damage, packet.depleted);
      return;
    }

    if (packet.type === 'resources_trampled') {
      this.handlers.applyRemoteResourcesTrampled(packet.resourceIds);
      return;
    }

    if (packet.type === 'feces_state') {
      this.handlers.applyRemoteFecesState?.(packet.fecesId, packet.collected, packet.respawnSec);
      return;
    }

    if (packet.type === 'player_shot') {
      if (packet.peerId !== this.selfPeerId) {
        this.handlers.applyRemotePlayerShot?.(packet.shot);
      }
      return;
    }

    if (packet.type === 'dino_bear_trap') {
      this.handlers.applyRemoteDinoBearTrapped?.(
        packet.dinoId,
        packet.trapId,
        packet.duration,
        packet.x,
        packet.y,
        packet.z
      );
      return;
    }

    if (packet.type === 'dino_mount_attack') {
      this.handlers.applyRemoteMountAttack(packet.dinoId, packet.yaw);
      return;
    }

    if (packet.type === 'dino_balm') {
      this.handlers.applyRemoteDinoBalm(packet.dinoId, packet.multiplier);
      return;
    }

    if (packet.type === 'dino_tame_progress') {
      this.handlers.applyRemoteDinoTameProgress(
        packet.dinoId,
        packet.tamingProgress,
        packet.passiveFeedCooldown,
        packet.tamingMultiplier
      );
      return;
    }

    if (packet.type === 'dino_tamed') {
      this.handlers.applyRemoteDinoTamed(packet.dino, packet.tamerName);
      return;
    }

    if (packet.type === 'dino_state') {
      this.handlers.applyRemoteDinoState(packet.dino);
      return;
    }

    if (packet.type === 'DINO_UNCLAIM') {
      this.handlers.applyRemoteDinoUnclaim(packet.dino, packet.actorName, packet.releaseToWild);
      return;
    }

    if (packet.type === 'DINO_CLAIM') {
      this.handlers.applyRemoteDinoClaim(packet.dino, packet.newOwnerId, packet.newOwnerName);
      return;
    }

    if (packet.type === 'PLAYER_ROSTER_SYNC') {
      this.handlers.applyRemoteRosterSync(
        packet.ownerPeerId,
        packet.ownerName,
        packet.dinos
      );
      return;
    }

    if (packet.type === 'dungeon_sync') {
      useGameStore.getState().setActiveDungeonHud(packet.hud);
      return;
    }

    if (packet.type === 'sovereign_victory') {
      useGameStore.getState().grantSovereignVictoryRewards(packet.sourceLabel);
      return;
    }

    if (packet.type === 'chat') {
      useGameStore.getState().pushChatMessage(packet.message);
    }
  }

  private handleClientDisconnected(peerId: string): void {
    if (!this.clientConns.has(peerId)) return;
    this.clientConns.delete(peerId);
    const departing = this.members.find((m) => m.peerId === peerId);
    this.members = this.members.filter((m) => m.peerId !== peerId);
    this.removeRemoteAvatar(peerId);

    useGameStore.getState().setMultiplayerState({ mpMembers: [...this.members] });
    this.broadcastFromHost({ type: 'members_update', members: [...this.members] });

    const name = departing?.name ?? 'Đồng đội';
    const leaveMsg: ChatMessage = {
      id: nextChatId(),
      senderName: 'Hệ thống',
      text: `${name} đã rời khỏi phòng.`,
      timestamp: Date.now(),
      isSystem: true,
    };
    useGameStore.getState().pushChatMessage(leaveMsg);
    this.broadcastFromHost({ type: 'chat', message: leaveMsg });
    useGameStore.getState().pushNotice(`${name} đã rời phòng Co-op`, 'warning');
  }

  private handleHostLostConnection(): void {
    this.clearConnectTimer();
    this.destroyPeerOnly();
    this.clearAllRemoteAvatars();
    this.role = 'solo';
    this.roomCode = null;
    this.members = [];
    this.handlers.onNetworkRoleChanged('solo');

    const store = useGameStore.getState();
    store.setMultiplayerState({
      mpRole: 'solo',
      mpStatus: 'idle',
      mpRoomCode: null,
      mpMembers: [],
      mpHostDisconnected: true,
      mpError: 'Chủ phòng đã thoát hoặc mất kết nối.',
      remotePlayerMarkers: [],
    });
    this.pushSystemChat('Chủ phòng đã ngắt kết nối! Bạn có thể lưu túi đồ cá nhân trước khi về Menu.');
  }

  // === GỬI DỮ LIỆU & SỰ KIỆN ĐỒNG BỘ ===

  private sendPacket(conn: DataConnection | null, packet: NetPacket): void {
    if (!conn || !conn.open) return;
    try {
      conn.send(packet);
    } catch {
      // Tránh crash nếu kênh vừa đóng
    }
  }

  private broadcastFromHost(packet: NetPacket, excludePeerId?: string): void {
    for (const [peerId, conn] of this.clientConns.entries()) {
      if (excludePeerId && peerId === excludePeerId) continue;
      this.sendPacket(conn, packet);
    }
  }

  private sendEvent(packet: NetPacket): void {
    if (this.role === 'host') {
      this.broadcastFromHost(packet);
    } else if (this.role === 'client') {
      this.sendPacket(this.hostConn, packet);
    }
  }

  public sendLocalPlayerState(pose: LocalPlayerPose, nowSec: number): void {
    if (this.role === 'solo' || !this.selfPeerId) return;
    // 18 lần/giây (~55ms) để di chuyển mượt & tiết kiệm băng thông
    if (nowSec - this.lastPlayerSendTime < 0.055) return;
    this.lastPlayerSendTime = nowSec;

    const packet: NetPacket = {
      type: 'player_state',
      peerId: this.selfPeerId,
      name: this.selfName,
      x: Number(pose.x.toFixed(3)),
      y: Number(pose.y.toFixed(3)),
      z: Number(pose.z.toFixed(3)),
      yaw: Number(pose.yaw.toFixed(3)),
      aimPitch: pose.aimPitch !== undefined ? Number(pose.aimPitch.toFixed(3)) : 0,
      isDrawingBow: Boolean(pose.isDrawingBow),
      isRunning: pose.isRunning,
      isAttacking: pose.isAttacking,
      heldItemId: pose.heldItemId,
      mountedDinoId: pose.mountedDinoId,
      mountedDinoFlying: pose.mountedDinoFlying,
      mountedBoatId: pose.mountedBoatId ?? null,
    };
    this.sendEvent(packet);

    // Tự đồng bộ cấp độ hiện tại (1..100) của người chơi vào danh sách thành viên phòng Co-op khi vừa lên cấp
    const curLv = Math.max(1, Math.min(100, useGameStore.getState().level));
    const selfMember = this.members.find((m) => m.peerId === this.selfPeerId);
    if (selfMember && selfMember.level !== curLv) {
      selfMember.level = curLv;
      if (this.role === 'host') {
        useGameStore.getState().setMultiplayerState({ mpMembers: [...this.members] });
        this.broadcastFromHost({ type: 'members_update', members: [...this.members] });
      } else if (this.role === 'client') {
        this.sendPacket(this.hostConn, {
          type: 'player_level',
          peerId: this.selfPeerId,
          level: curLv,
        });
      }
    }
  }

  public broadcastDinoSync(dinos: NetDinoState[], nowSec: number): void {
    if (this.role !== 'host' || this.clientConns.size === 0) return;
    // 10 lần/giây (100ms) cho vị trí & trạng thái khủng long gần người chơi
    if (nowSec - this.lastDinoSyncTime < 0.1) return;
    this.lastDinoSyncTime = nowSec;
    this.broadcastFromHost({ type: 'dino_sync', dinos });
  }

  public broadcastTimeAndMultipliers(
    dayCount: number,
    timeOfDay: number,
    multipliers: GameMultipliers,
    nowSec: number,
    force = false
  ): void {
    if (this.role !== 'host' || this.clientConns.size === 0) return;
    if (!force && nowSec - this.lastTimeSyncTime < 1.0) return;
    this.lastTimeSyncTime = nowSec;
    this.broadcastFromHost({
      type: 'world_time_mult',
      dayCount,
      timeOfDay: Number(timeOfDay.toFixed(3)),
      multipliers,
    });
  }

  public emitBuildingPlace(building: SerializedBuilding): void {
    this.sendEvent({ type: 'building_place', building });
  }

  public emitBuildingRemove(buildingId: string): void {
    this.sendEvent({ type: 'building_remove', buildingId });
  }

  public emitBuildingDoor(buildingId: string, isOpen: boolean): void {
    this.sendEvent({ type: 'building_door', buildingId, isOpen });
  }

  public emitBuildingState(building: SerializedBuilding): void {
    this.sendEvent({ type: 'building_state', building });
  }

  public emitDungeonSync(hud: ActiveDungeonHudState | null): void {
    if (this.role !== 'host' || this.clientConns.size === 0) return;
    this.broadcastFromHost({ type: 'dungeon_sync', hud });
  }

  public emitResourcesTrampled(resourceIds: string[]): void {
    if (resourceIds.length === 0 || this.role === 'solo') return;
    this.sendEvent({ type: 'resources_trampled', resourceIds });
  }

  public emitSovereignVictory(sourceLabel: string): void {
    if (this.role === 'host') {
      this.broadcastFromHost({ type: 'sovereign_victory', sourceLabel });
    } else if (this.role === 'client') {
      this.sendPacket(this.hostConn, { type: 'sovereign_victory', sourceLabel });
    }
  }

  public emitTrapPlace(trap: SerializedTrap): void {
    this.sendEvent({ type: 'trap_place', trap });
  }

  public emitTrapRemove(trapId: string): void {
    this.sendEvent({ type: 'trap_remove', trapId });
  }

  public emitBoatPlace(boat: SerializedBoat): void {
    if (this.role === 'solo') return;
    this.sendEvent({ type: 'boat_place', boat });
  }

  public emitBoatRemove(boatId: string): void {
    if (this.role === 'solo') return;
    this.sendEvent({ type: 'boat_remove', boatId });
  }

  public emitBoatState(boat: SerializedBoat): void {
    if (this.role === 'solo') return;
    this.sendEvent({ type: 'boat_state', boat });
  }

  public emitResourceHit(resourceId: string, damage: number, depleted: boolean): void {
    this.sendEvent({ type: 'resource_hit', resourceId, damage, depleted });
  }

  public emitFecesState(fecesId: string, collected: boolean, respawnSec: number): void {
    if (this.role === 'solo') return;
    this.sendEvent({ type: 'feces_state', fecesId, collected, respawnSec });
  }

  public emitPlayerShot(shot: NetPlayerShotPayload): void {
    if (this.role === 'solo' || !this.selfPeerId) return;
    this.sendEvent({ type: 'player_shot', peerId: this.selfPeerId, shot });
  }

  public emitDinoBearTrapped(
    dinoId: string,
    trapId: string,
    duration: number,
    x: number,
    y: number,
    z: number
  ): void {
    if (this.role === 'solo') return;
    this.sendEvent({ type: 'dino_bear_trap', dinoId, trapId, duration, x, y, z });
  }

  public emitPlayerRosterTransfer(
    payload: Omit<PlayerRosterTransferPayload, 'peerId'>
  ): void {
    if (this.role !== 'client' || !this.hostConn || !this.hostConn.open) return;
    this.sendPacket(this.hostConn, {
      type: 'PLAYER_ROSTER_TRANSFER',
      payload: {
        ...payload,
        peerId: this.getSelfOwnerId(),
      },
    });
  }

  public emitDinoHit(hit: NetDinoHitPayload): void {
    if (this.role === 'client') {
      this.sendPacket(this.hostConn, { type: 'dino_hit', hit });
    }
  }

  public emitDinoBola(dinoId: string): void {
    if (this.role === 'client') {
      this.sendPacket(this.hostConn, { type: 'dino_bola', dinoId });
    }
  }

  public emitDinoBalm(dinoId: string, multiplier: number): void {
    if (this.role === 'solo') return;
    this.sendEvent({ type: 'dino_balm', dinoId, multiplier });
  }

  public emitDinoTameProgress(
    dinoId: string,
    tamingProgress: number,
    passiveFeedCooldown: number,
    tamingMultiplier: number
  ): void {
    if (this.role === 'solo') return;
    this.sendEvent({
      type: 'dino_tame_progress',
      dinoId,
      tamingProgress,
      passiveFeedCooldown,
      tamingMultiplier,
    });
  }

  public emitMountAttack(dinoId: string, yaw: number): void {
    if (this.role === 'solo') return;
    this.sendEvent({
      type: 'dino_mount_attack',
      dinoId,
      yaw: Number(yaw.toFixed(3)),
    });
  }

  public emitDinoTamed(dino: SerializedTamedDino): void {
    if (this.role === 'solo') return;
    this.sendEvent({ type: 'dino_tamed', dino, tamerName: this.selfName });
    if (this.role === 'host') {
      const msg: ChatMessage = {
        id: nextChatId(),
        senderName: 'Hệ thống',
        text: `${this.selfName} vừa thuần hóa thành công ${dino.displayName} (Cấp ${dino.level})!`,
        timestamp: Date.now(),
        isSystem: true,
      };
      useGameStore.getState().pushChatMessage(msg);
      this.broadcastFromHost({ type: 'chat', message: msg });
    }
  }

  public emitDinoState(dino: SerializedTamedDino): void {
    if (this.role === 'solo') return;
    this.sendEvent({ type: 'dino_state', dino });
  }

  public emitDinoUnclaim(dino: SerializedTamedDino, releaseToWild = false): void {
    if (this.role === 'solo') return;
    this.sendEvent({
      type: 'DINO_UNCLAIM',
      dinoId: dino.id,
      dino,
      actorName: this.selfName,
      releaseToWild,
    });
    if (this.role === 'host') {
      const msg: ChatMessage = {
        id: nextChatId(),
        senderName: 'Hệ thống',
        text: releaseToWild
          ? `${this.selfName} đã thả ${dino.displayName} về tự nhiên.`
          : `${this.selfName} đã hủy liên kết ${dino.displayName} (Vô chủ — có thể nhận nuôi!).`,
        timestamp: Date.now(),
        isSystem: true,
      };
      useGameStore.getState().pushChatMessage(msg);
      this.broadcastFromHost({ type: 'chat', message: msg });
    }
  }

  public emitDinoClaim(
    dino: SerializedTamedDino,
    newOwnerId: string,
    newOwnerName: string
  ): void {
    if (this.role === 'solo') return;
    this.sendEvent({
      type: 'DINO_CLAIM',
      dinoId: dino.id,
      dino,
      newOwnerId,
      newOwnerName,
    });
    if (this.role === 'host') {
      const msg: ChatMessage = {
        id: nextChatId(),
        senderName: 'Hệ thống',
        text: `${newOwnerName} đã nhận nuôi ${dino.displayName} (Cấp ${dino.level})!`,
        timestamp: Date.now(),
        isSystem: true,
      };
      useGameStore.getState().pushChatMessage(msg);
      this.broadcastFromHost({ type: 'chat', message: msg });
    }
  }

  public sendChat(rawText: string): void {
    const text = rawText.trim().slice(0, 140);
    if (!text) return;
    const msg: ChatMessage = {
      id: nextChatId(),
      senderName: this.selfName,
      text,
      timestamp: Date.now(),
      colorHex: this.selfColorHex,
    };
    useGameStore.getState().pushChatMessage(msg);
    if (this.role !== 'solo') {
      this.sendEvent({ type: 'chat', message: msg });
    }
  }

  private pushSystemChat(text: string): void {
    useGameStore.getState().pushChatMessage({
      id: nextChatId(),
      senderName: 'Hệ thống',
      text,
      timestamp: Date.now(),
      isSystem: true,
    });
  }

  // === MODEL ĐỒNG ĐỘI 3D + NAMEPLATE + NỘI SUY MƯỢT (LERP) ===

  private upsertRemoteAvatar(
    packet: Extract<NetPacket, { type: 'player_state' }>,
    colorHex: string
  ): void {
    let entry = this.remoteAvatars.get(packet.peerId);
    if (!entry) {
      const rig = buildPlayerAvatar();
      const { sprite, texture } = createNameplateSprite(packet.name, colorHex);
      rig.avatar.add(sprite);
      rig.avatar.position.set(packet.x, packet.y, packet.z);
      rig.avatar.rotation.y = packet.yaw + Math.PI;
      this.group.add(rig.avatar);

      entry = {
        peerId: packet.peerId,
        name: packet.name,
        colorHex,
        rig,
        nameplate: sprite,
        nameplateTex: texture,
        toolRig: null,
        heldItemId: null,
        targetPos: new THREE.Vector3(packet.x, packet.y, packet.z),
        currentPos: new THREE.Vector3(packet.x, packet.y, packet.z),
        targetYaw: packet.yaw,
        currentYaw: packet.yaw,
        aimPitch: packet.aimPitch ?? 0,
        isDrawingBow: Boolean(packet.isDrawingBow),
        isRunning: packet.isRunning,
        isAttacking: packet.isAttacking,
        mountedDinoId: packet.mountedDinoId,
        mountedBoatId: packet.mountedBoatId ?? null,
        walkPhase: 0,
        swingPhase: 0,
        lastUpdateAt: performance.now(),
      };
      this.remoteAvatars.set(packet.peerId, entry);
    }

    entry.targetPos.set(packet.x, packet.y, packet.z);
    entry.targetYaw = packet.yaw;
    entry.aimPitch = packet.aimPitch ?? 0;
    entry.isDrawingBow = Boolean(packet.isDrawingBow);
    entry.isRunning = packet.isRunning;
    entry.isAttacking = packet.isAttacking;
    entry.mountedDinoId = packet.mountedDinoId;
    entry.mountedBoatId = packet.mountedBoatId ?? null;
    entry.lastUpdateAt = performance.now();

    if (packet.mountedDinoId) {
      this.handlers.applyRemoteRiddenDinoPose?.(
        packet.mountedDinoId,
        packet.x,
        packet.y,
        packet.z,
        packet.yaw,
        packet.mountedDinoFlying
      );
    }

    if (entry.heldItemId !== packet.heldItemId) {
      if (entry.toolRig) {
        entry.rig.tpsToolMount.remove(entry.toolRig.group);
        disposeObjectGroup(entry.toolRig.group);
        entry.toolRig = null;
      }
      entry.heldItemId = packet.heldItemId;
      if (packet.heldItemId) {
        entry.toolRig = createToolMesh(packet.heldItemId);
        if (isRangedWeaponItem(packet.heldItemId)) {
          entry.rig.tpsToolMount.position.set(-0.02, -0.24, 0.16);
          entry.rig.tpsToolMount.rotation.set(0, 0, 0);
        } else {
          entry.rig.tpsToolMount.position.set(-0.02, -0.26, 0.1);
          entry.rig.tpsToolMount.rotation.set(Math.PI * 0.42, 0, 0);
        }
        entry.rig.tpsToolMount.add(entry.toolRig.group);
      }
    }
  }

  private removeRemoteAvatar(peerId: string): void {
    const entry = this.remoteAvatars.get(peerId);
    if (!entry) return;
    if (entry.toolRig) {
      entry.rig.tpsToolMount.remove(entry.toolRig.group);
      disposeObjectGroup(entry.toolRig.group);
    }
    entry.rig.avatar.remove(entry.nameplate);
    (entry.nameplate.material as THREE.Material).dispose();
    entry.nameplateTex.dispose();
    this.group.remove(entry.rig.avatar);
    disposeObjectGroup(entry.rig.avatar);
    this.remoteAvatars.delete(peerId);
  }

  private clearAllRemoteAvatars(): void {
    for (const peerId of Array.from(this.remoteAvatars.keys())) {
      this.removeRemoteAvatar(peerId);
    }
  }

  public update(dt: number, elapsed: number): void {
    if (this.disposed) return;

    for (const entry of this.remoteAvatars.values()) {
      const distSq = entry.currentPos.distanceToSquared(entry.targetPos);
      if (distSq > 400) {
        // Nếu đồng đội dịch chuyển quá xa (>20m, vd hồi sinh) -> đặt thẳng vị trí
        entry.currentPos.copy(entry.targetPos);
      } else {
        entry.currentPos.lerp(entry.targetPos, Math.min(1, dt * 14));
      }

      // Nội suy góc xoay đường ngắn nhất
      let diff = ((entry.targetYaw - entry.currentYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      entry.currentYaw += diff * Math.min(1, dt * 14);

      entry.rig.avatar.position.copy(entry.currentPos);
      entry.rig.avatar.rotation.y = entry.currentYaw + Math.PI;

      const horizontalSpeed = Math.hypot(
        entry.targetPos.x - entry.currentPos.x,
        entry.targetPos.z - entry.currentPos.z
      );
      const isMoving = horizontalSpeed > 0.04;

      // Hoạt ảnh bước đi 2 đốt / chạy nghiêng người / ngồi cưỡi / băng đô bay / vung tay đánh
      const breath = Math.sin(elapsed * 2.5);
      entry.rig.upperBodyPivot.position.y = 0.9 + breath * 0.012;
      entry.rig.headbandTailL.rotation.x =
        (entry.isRunning ? 0.32 : 0.06) + Math.sin(elapsed * (entry.isRunning ? 8 : 3)) * 0.14;
      entry.rig.headbandTailR.rotation.x =
        (entry.isRunning ? 0.28 : 0.05) + Math.cos(elapsed * (entry.isRunning ? 8.5 : 3.2)) * 0.14;

      if (entry.mountedDinoId) {
        entry.rig.leftLegPivot.rotation.set(-0.92, 0, 0.24);
        entry.rig.rightLegPivot.rotation.set(-0.92, 0, -0.24);
        entry.rig.leftKneePivot.rotation.x = 1.05;
        entry.rig.rightKneePivot.rotation.x = 1.05;
        if (entry.heldItemId && isRangedWeaponItem(entry.heldItemId)) {
          // Đồng đội đang ngồi trên yên thú ngắm bắn Cung / Súng
          entry.rig.upperBodyPivot.rotation.x = -entry.aimPitch * 0.34;
          const draw = entry.isDrawingBow ? 0.85 : 0;
          entry.rig.leftArmPivot.rotation.set(-1.32 - entry.aimPitch * 0.65, 0.26, -0.15);
          entry.rig.leftForearmPivot.rotation.x = -0.4;
          entry.rig.rightArmPivot.rotation.set(-1.42 - entry.aimPitch * 0.65, -0.12, 0.16);
          entry.rig.rightForearmPivot.rotation.x = -0.32 - draw * 0.8;
        } else {
          entry.rig.upperBodyPivot.rotation.x = 0.1;
          entry.rig.leftArmPivot.rotation.set(-0.65, 0, -0.12);
          entry.rig.leftForearmPivot.rotation.x = -0.42;
          entry.rig.rightArmPivot.rotation.set(-0.65, 0, 0.12);
          entry.rig.rightForearmPivot.rotation.x = -0.42;
        }
        entry.rig.blobShadow.visible = false;
      } else if (entry.mountedBoatId) {
        entry.rig.upperBodyPivot.rotation.x = 0.04;
        entry.rig.leftLegPivot.rotation.set(0, 0, 0.08);
        entry.rig.rightLegPivot.rotation.set(0, 0, -0.08);
        entry.rig.leftKneePivot.rotation.x = 0.06;
        entry.rig.rightKneePivot.rotation.x = 0.06;
        entry.rig.leftArmPivot.rotation.set(-0.72, 0, -0.14);
        entry.rig.leftForearmPivot.rotation.x = -0.35;
        entry.rig.rightArmPivot.rotation.set(-0.72, 0, 0.14);
        entry.rig.rightForearmPivot.rotation.x = -0.35;
        entry.rig.blobShadow.visible = false;
      } else {
        entry.rig.blobShadow.visible = true;
        const groundY = Math.max(
          this.world.getTerrainHeight(entry.currentPos.x, entry.currentPos.z),
          this.world.waterLevel - 0.55
        );
        entry.rig.blobShadow.position.y = -Math.max(0, entry.currentPos.y - groundY) + 0.06;
        entry.rig.leftLegPivot.rotation.z = 0;
        entry.rig.rightLegPivot.rotation.z = 0;
        entry.rig.upperBodyPivot.rotation.x = isMoving ? (entry.isRunning ? 0.16 : 0.05) : 0;

        if (isMoving) {
          entry.walkPhase += dt * (entry.isRunning ? 13 : 8.5);
          const legSwing = Math.sin(entry.walkPhase) * (entry.isRunning ? 0.78 : 0.52);
          entry.rig.leftLegPivot.rotation.x = legSwing;
          entry.rig.rightLegPivot.rotation.x = -legSwing;
          entry.rig.leftKneePivot.rotation.x = Math.max(0.06, -Math.cos(entry.walkPhase) * 0.65);
          entry.rig.rightKneePivot.rotation.x = Math.max(0.06, Math.cos(entry.walkPhase) * 0.65);
          entry.rig.leftArmPivot.rotation.set(-legSwing * 0.65, 0, 0);
          entry.rig.leftForearmPivot.rotation.x = -0.22;
        } else {
          entry.rig.leftLegPivot.rotation.x *= 0.82;
          entry.rig.rightLegPivot.rotation.x *= 0.82;
          entry.rig.leftKneePivot.rotation.x *= 0.82;
          entry.rig.rightKneePivot.rotation.x *= 0.82;
          entry.rig.leftArmPivot.rotation.x *= 0.82;
          entry.rig.leftForearmPivot.rotation.x = -0.14;
        }

        if (entry.isAttacking) {
          entry.swingPhase += dt * 15;
          const swing = Math.abs(Math.sin(entry.swingPhase));
          entry.rig.rightArmPivot.rotation.set(-0.35 - swing * 1.25, 0, 0);
          entry.rig.rightForearmPivot.rotation.x = -0.3 - swing * 0.5;
        } else {
          entry.swingPhase = 0;
          entry.rig.rightArmPivot.rotation.set(entry.heldItemId ? -0.35 : 0, 0, 0);
          entry.rig.rightForearmPivot.rotation.x = entry.heldItemId ? -0.35 : -0.14;
        }
      }
    }
  }

  public getRemotePlayerPositions(): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (const entry of this.remoteAvatars.values()) {
      out.push(entry.currentPos);
    }
    return out;
  }

  public getRemotePlayerMarkers(): RemotePlayerMarker[] {
    const markers: RemotePlayerMarker[] = [];
    for (const entry of this.remoteAvatars.values()) {
      markers.push({
        peerId: entry.peerId,
        name: entry.name,
        x: entry.currentPos.x,
        z: entry.currentPos.z,
        yaw: entry.currentYaw,
        colorHex: entry.colorHex,
      });
    }
    return markers;
  }

  private clearConnectTimer(): void {
    if (this.connectTimerId !== null) {
      window.clearTimeout(this.connectTimerId);
      this.connectTimerId = null;
    }
  }

  private destroyPeerOnly(): void {
    for (const conn of this.clientConns.values()) {
      try {
        conn.close();
      } catch {
        // Bỏ qua
      }
    }
    this.clientConns.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // Bỏ qua
      }
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Bỏ qua
      }
      this.peer = null;
    }
  }

  public disconnect(silent = false): void {
    const wasConnected = this.role !== 'solo';
    this.clearConnectTimer();
    this.destroyPeerOnly();
    this.clearAllRemoteAvatars();

    this.role = 'solo';
    this.roomCode = null;
    this.selfPeerId = null;
    this.members = [];
    this.handlers.onNetworkRoleChanged('solo');

    useGameStore.getState().setMultiplayerState({
      mpRole: 'solo',
      mpStatus: 'idle',
      mpRoomCode: null,
      mpMembers: [],
      mpError: null,
      mpHostDisconnected: false,
      remotePlayerMarkers: [],
    });

    if (wasConnected && !silent) {
      this.pushSystemChat('Đã rời khỏi phòng Co-op (quay về chế độ Chơi đơn).');
      useGameStore.getState().pushNotice('Đã rời phòng Co-op');
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.disconnect(true);
  }
}

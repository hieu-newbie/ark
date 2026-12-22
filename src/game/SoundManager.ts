import { DINO_SPECIES } from '../data/dinos';
import { DinoSpecies } from '../types/game';

/**
 * Hệ thống Âm thanh Vật lý Nhiều Lớp (Layered Web Audio Foley) cho ARK Pocket 3D:
 * - Tạo sẵn 3 AudioBuffer nhiễu dùng chung (White, Pink, Brown) + đường cong WaveShaper,
 *   tuyệt đối KHÔNG cấp phát lại buffer mới mỗi lần phát âm (tránh rác GC gây khựng game).
 * - Âm lượng giảm mượt theo khoảng cách 3D (`gain = max(0, 1 - dist / maxRange)`) + lọc âm vọng từ xa.
 * - Giới hạn tối đa 8 kênh phát đồng thời (polyphony limiter) tránh rè loa hay tụt FPS khi quái đánh nhau.
 * - Hỗ trợ ghi đè bằng file âm thanh thật trong `public/sounds/` (qua `public/sounds/manifest.json`,
 *   tự động dùng Web Audio API nếu chưa có file mà không gây lỗi 404 đỏ Console).
 */
export type FootstepSurface = 'sand' | 'grass' | 'snow' | 'water' | 'stone';
export type FootstepWeightClass = 'human' | 'human_sprint' | 'medium_dino' | 'giant_dino';
export type GunSoundVariant = 'rifle' | 'shotgun' | 'assault' | 'tek' | 'tek_tranq';
export type BossAttackSoundKind = 'web' | 'boulder' | 'fire';
export type BuildMaterialKind = 'wood' | 'stone' | 'metal';
export type DinoVocalType = 'roar' | 'hurt' | 'bite';

export interface SoundPosition {
  x: number;
  y: number;
  z: number;
}

export interface DinoVocalOptions {
  isAlpha?: boolean;
  pos?: SoundPosition;
  pitchScale?: number;
}

type NoiseColor = 'white' | 'pink' | 'brown';
type VocalTier = 'small' | 'medium' | 'giant';

const VOLUME_STORAGE_KEY = 'ark_pocket_3d_sound_volume';
const MUTED_STORAGE_KEY = 'ark_pocket_3d_sound_muted';
const MAX_CONCURRENT_VOICES = 8;

const GIANT_VOCAL_SPECIES = new Set<string>([
  'rex',
  'spinosaurus',
  'giganotosaurus',
  'carcharodontosaurus',
  'titanosaur',
  'brontosaurus',
  'dreadnoughtus',
  'fire_wyvern',
  'lightning_wyvern',
  'ice_wyvern',
  'drathorak',
  'cerberax',
  'yutyrannus',
  'deinosuchus',
  'mosasaurus',
  'tusoteuthis',
  'grand_tortugar',
  'megalodon',
  'acrocanthosaurus',
  'deinotherium',
  'boaratos',
]);

const SMALL_VOCAL_SPECIES = new Set<string>([
  'dodo',
  'raptor',
  'dilophosaur',
  'pteranodon',
  'cat',
  'otter',
  'parrot',
  'bulbdog',
  'sinomacrops',
  'cosmo',
  'drakeling',
  'zuffin',
  'araneo',
  'beelzebufo',
  'pelagornis',
  'direwolf',
  'sabertooth',
]);

export function clampSoundVolume(raw: unknown): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0.7;
  return Math.max(0, Math.min(1, Number(n.toFixed(2))));
}

export function loadSoundVolume(): number {
  if (typeof window === 'undefined') return 0.7;
  try {
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw === null) return 0.7;
    return clampSoundVolume(Number(raw));
  } catch {
    return 0.7;
  }
}

export function saveSoundVolume(volume: number): number {
  const clamped = clampSoundVolume(volume);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // Bỏ qua khi localStorage bị chặn
    }
  }
  return clamped;
}

export function loadSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveSoundMuted(muted: boolean): boolean {
  const safe = Boolean(muted);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MUTED_STORAGE_KEY, safe ? '1' : '0');
    } catch {
      // Bỏ qua khi localStorage bị chặn
    }
  }
  return safe;
}

function getSoundsBaseUrl(): string {
  const rawBase =
    (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  return `${rawBase.endsWith('/') ? rawBase : `${rawBase}/`}sounds/`;
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // 3 bộ đệm nhiễu dùng chung cố định (White / Pink / Brown) + đường cong bão hòa súng
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private gunSaturationCurve: Float32Array<ArrayBuffer> | null = null;

  // Bộ đệm ghi đè từ file âm thanh thật trong `public/sounds/`
  private overrideBuffers = new Map<string, AudioBuffer>();
  private overrideManifestLoaded = false;

  // Kênh sóng biển nền liên tục (1 node duy nhất)
  private oceanSource: AudioBufferSourceNode | null = null;
  private oceanFilter: BiquadFilterNode | null = null;
  private oceanGain: GainNode | null = null;
  private oceanWavePhase = 0;

  // Kênh động cơ Thuyền Máy liên tục (thay đổi tần số mượt theo tốc độ ga)
  private motorOsc: OscillatorNode | null = null;
  private motorNoise: AudioBufferSourceNode | null = null;
  private motorFilter: BiquadFilterNode | null = null;
  private motorGain: GainNode | null = null;

  // Vị trí người nghe (Camera 3D) để tính giảm âm khoảng cách
  private listenerX = 0;
  private listenerY = 0;
  private listenerZ = 0;

  // Bộ giới hạn tối đa 8 kênh phát đồng thời
  private activeVoiceExpiries: number[] = [];

  private volume = loadSoundVolume();
  private muted = loadSoundMuted();
  private unlocked = false;
  private listenersAttached = false;
  private lastPlayed = new Map<string, number>();

  private unlockHandler = () => {
    this.unlock();
  };

  public attachUnlockListeners(): void {
    if (this.listenersAttached || typeof window === 'undefined') return;
    this.listenersAttached = true;
    window.addEventListener('pointerdown', this.unlockHandler, { passive: true });
    window.addEventListener('touchstart', this.unlockHandler, { passive: true });
    window.addEventListener('keydown', this.unlockHandler, { passive: true });
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);

        // Cấp phát sẵn 3 Noise Buffer (2s) và đường cong WaveShaper đúng 1 lần duy nhất
        this.whiteNoiseBuffer = this.createWhiteNoiseBuffer(this.ctx, 2.0);
        this.pinkNoiseBuffer = this.createPinkNoiseBuffer(this.ctx, 2.0);
        this.brownNoiseBuffer = this.createBrownNoiseBuffer(this.ctx, 2.5);
        this.gunSaturationCurve = this.createSoftClipCurve(256, 3.2);

        this.initOceanAmbience(this.ctx);
        this.initBoatEngine(this.ctx);
        void this.loadOverrideManifest(this.ctx);
      } catch {
        this.ctx = null;
        return;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    this.unlocked = true;
    if (this.listenersAttached) {
      window.removeEventListener('pointerdown', this.unlockHandler);
      window.removeEventListener('touchstart', this.unlockHandler);
      window.removeEventListener('keydown', this.unlockHandler);
      this.listenersAttached = false;
    }
  }

  public setListenerPosition(x: number, y: number, z: number): void {
    this.listenerX = x;
    this.listenerY = y;
    this.listenerZ = z;
  }

  public setVolume(volume: number): void {
    this.volume = clampSoundVolume(volume);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.025
      );
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.025
      );
    }
  }

  public syncSettings(volume: number, muted: boolean): void {
    const clamped = clampSoundVolume(volume);
    const safeMuted = Boolean(muted);
    if (this.volume === clamped && this.muted === safeMuted) return;
    this.volume = clamped;
    this.muted = safeMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.025
      );
    }
  }

  /**
   * Nạp tùy chọn các file âm thanh thật trong `public/sounds/` được liệt kê ở `public/sounds/manifest.json`.
   * Không bao giờ gây lỗi 404 đỏ console nếu người dùng chưa chép file .mp3/.wav vào.
   */
  private async loadOverrideManifest(ctx: AudioContext): Promise<void> {
    if (this.overrideManifestLoaded || typeof fetch === 'undefined') return;
    this.overrideManifestLoaded = true;
    try {
      const base = getSoundsBaseUrl();
      const res = await fetch(`${base}manifest.json`, { cache: 'force-cache' });
      if (!res.ok) return;
      const json = (await res.json()) as { overrides?: Record<string, string> };
      const overrides = json?.overrides;
      if (!overrides || typeof overrides !== 'object') return;

      const entries = Object.entries(overrides).filter(
        ([k, v]) => typeof k === 'string' && typeof v === 'string' && v.trim().length > 0
      );
      await Promise.all(
        entries.map(async ([key, fileName]) => {
          await this.loadSingleOverride(ctx, key, `${base}${fileName.replace(/^\.?\//, '')}`);
        })
      );
    } catch {
      // Lặng lẽ dùng bộ tổng hợp Web Audio API
    }
  }

  /** Cho phép đăng ký thêm file âm thanh thật theo khóa (ví dụ 'chop_wood', 'rex_roar') */
  public async registerOverrideSound(key: string, url: string): Promise<boolean> {
    if (!this.ctx) return false;
    return this.loadSingleOverride(this.ctx, key, url);
  }

  private async loadSingleOverride(
    ctx: AudioContext,
    key: string,
    url: string
  ): Promise<boolean> {
    try {
      const resp = await fetch(url);
      if (!resp.ok) return false;
      const arr = await resp.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      this.overrideBuffers.set(key, decoded);
      if (key === 'ocean_ambient' && this.oceanSource) {
        this.swapOceanAmbientBuffer(ctx, decoded);
      }
      return true;
    } catch {
      return false;
    }
  }

  private swapOceanAmbientBuffer(ctx: AudioContext, buffer: AudioBuffer): void {
    if (!this.oceanFilter) return;
    try {
      this.oceanSource?.stop();
    } catch {
      // Bỏ qua
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.oceanFilter);
    src.start();
    this.oceanSource = src;
  }

  private playOverrideIfAvailable(
    ctx: AudioContext,
    key: string,
    gainScale: number,
    playbackRate = 1.0
  ): boolean {
    const buf = this.overrideBuffers.get(key);
    if (!buf || !this.masterGain || gainScale <= 0.01) return false;
    if (!this.tryAcquireVoiceSlot(ctx, Math.min(2.0, buf.duration / playbackRate))) return true;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;

    const gain = ctx.createGain();
    gain.gain.value = Math.min(1.0, gainScale);

    src.connect(gain);
    gain.connect(this.masterGain);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
    };
    src.start(ctx.currentTime);
    return true;
  }

  private getReadyCtx(): AudioContext | null {
    if (this.muted || this.volume <= 0.005) return null;
    if (!this.unlocked || !this.ctx || !this.masterGain) return null;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
      return null;
    }
    return this.ctx;
  }

  private canTrigger(tag: string, minIntervalMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayed.get(tag) ?? 0;
    if (now - prev < minIntervalMs) return false;
    this.lastPlayed.set(tag, now);
    return true;
  }

  /** Giảm âm mượt theo khoảng cách 3D: gain = max(0, 1 - dist / maxRange) */
  private computeDistanceFactor(sourcePos?: SoundPosition, maxRange = 45): number {
    if (!sourcePos) return 1.0;
    const dx = sourcePos.x - this.listenerX;
    const dy = sourcePos.y - this.listenerY;
    const dz = sourcePos.z - this.listenerZ;
    const dist = Math.hypot(dx, dy, dz);
    if (dist >= maxRange) return 0;
    return Math.max(0, 1 - dist / maxRange);
  }

  /** Giới hạn tối đa 8 kênh âm thanh đồng thời để không bị rè loa hay tụt FPS */
  private tryAcquireVoiceSlot(ctx: AudioContext, durationSec: number): boolean {
    const now = ctx.currentTime;
    let write = 0;
    for (let i = 0; i < this.activeVoiceExpiries.length; i++) {
      if (this.activeVoiceExpiries[i] > now) {
        this.activeVoiceExpiries[write++] = this.activeVoiceExpiries[i];
      }
    }
    this.activeVoiceExpiries.length = write;

    if (this.activeVoiceExpiries.length >= MAX_CONCURRENT_VOICES) {
      return false;
    }
    this.activeVoiceExpiries.push(now + Math.max(0.05, durationSec));
    return true;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Bộ lọc Paul Kellet tạo nhiễu hồng tự nhiên (giàu âm trung, mượt tai cho lá, gió, cát, gỗ)
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.12;
      b6 = white * 0.115926;
      data[i] = Math.max(-1, Math.min(1, pink));
    }
    return buf;
  }

  private createBrownNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Nhiễu nâu trầm ấm cho tiếng sóng biển, động cơ thuyền và tiếng gầm rền khủng long
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.025 * white) / 1.025;
      data[i] = Math.max(-1, Math.min(1, lastOut * 3.1));
    }
    return buf;
  }

  private createSoftClipCurve(samples: number, drive: number): Float32Array<ArrayBuffer> {
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * drive);
    }
    return curve;
  }

  private getNoiseBuffer(color: NoiseColor): AudioBuffer | null {
    if (color === 'white') return this.whiteNoiseBuffer;
    if (color === 'brown') return this.brownNoiseBuffer;
    return this.pinkNoiseBuffer;
  }

  private initOceanAmbience(ctx: AudioContext): void {
    if (!this.brownNoiseBuffer || !this.masterGain) return;
    const src = ctx.createBufferSource();
    src.buffer = this.brownNoiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.oceanSource = src;
    this.oceanFilter = filter;
    this.oceanGain = gain;
  }

  private initBoatEngine(ctx: AudioContext): void {
    if (!this.brownNoiseBuffer || !this.masterGain) return;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 46;

    const noise = ctx.createBufferSource();
    noise.buffer = this.brownNoiseBuffer;
    noise.loop = true;

    const noiseSubGain = ctx.createGain();
    noiseSubGain.gain.value = 0.55;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    osc.connect(filter);
    noise.connect(noiseSubGain);
    noiseSubGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start();
    noise.start();

    this.motorOsc = osc;
    this.motorNoise = noise;
    this.motorFilter = filter;
    this.motorGain = gain;
  }

  /** Cập nhật tiếng sóng biển rì rào nhẹ khi đứng gần bờ nước hoặc đi thuyền */
  public updateOceanAmbience(shoreProximity: number, dt: number): void {
    if (!this.ctx || !this.oceanGain || !this.oceanFilter) return;
    if (this.muted || this.volume <= 0.005 || this.ctx.state !== 'running') {
      this.oceanGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
      return;
    }

    this.oceanWavePhase += dt * 0.58;
    const swell = 0.55 + 0.45 * Math.sin(this.oceanWavePhase);
    const prox = Math.max(0, Math.min(1, shoreProximity));
    const targetGain = prox * (0.045 + swell * 0.06);
    const targetFreq = 220 + swell * 310 + prox * 150;

    const now = this.ctx.currentTime;
    this.oceanGain.gain.setTargetAtTime(targetGain, now, 0.18);
    this.oceanFilter.frequency.setTargetAtTime(targetFreq, now, 0.22);
  }

  /** Cập nhật tiếng động cơ Thuyền Máy trầm ấm thay đổi tần số mượt theo tốc độ ga */
  public updateBoatEngine(active: boolean, speedRatio: number, _dt: number): void {
    if (!this.ctx || !this.motorGain || !this.motorOsc || !this.motorFilter) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted || this.volume <= 0.005 || this.ctx.state !== 'running') {
      this.motorGain.gain.setTargetAtTime(0, now, 0.16);
      return;
    }

    const throttle = Math.max(0, Math.min(1, speedRatio));
    const targetFreq = 44 + throttle * 68;
    const targetCutoff = 165 + throttle * 260;
    const targetGain = 0.045 + throttle * 0.075;

    this.motorOsc.frequency.setTargetAtTime(targetFreq, now, 0.1);
    this.motorFilter.frequency.setTargetAtTime(targetCutoff, now, 0.12);
    this.motorGain.gain.setTargetAtTime(targetGain, now, 0.14);
  }

  /** Tiếng mái chèo khua nước theo nhịp di chuyển cho Bè Gỗ */
  public playBoatOarStroke(speedRatio = 0.7): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('boat-oar', 420)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.34)) return;

    const t = ctx.currentTime;
    const intensity = 0.55 + Math.max(0, Math.min(1, speedRatio)) * 0.45;
    const jitter = 0.92 + Math.random() * 0.16;

    // Nước rẽ mái chèo + âm trầm thân gỗ lướt nước
    this.spawnNoise(
      ctx,
      'pink',
      t,
      0.26,
      'bandpass',
      1150 * jitter,
      420 * jitter,
      0.13 * intensity,
      1.2,
      0.045
    );
    this.spawnNoise(
      ctx,
      'white',
      t + 0.03,
      0.16,
      'bandpass',
      2100 * jitter,
      950,
      0.065 * intensity,
      1.6,
      0.025
    );
    this.spawnTone(ctx, t, 0.14, 'sine', 165 * jitter, 92, 0.055 * intensity, 0.03);
  }

  private spawnNoise(
    ctx: AudioContext,
    color: NoiseColor,
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    q = 1.0,
    attack = 0.014,
    useWaveShaper = false
  ): void {
    const buf = this.getNoiseBuffer(color);
    if (!buf || !this.masterGain || gainPeak <= 0.0005) return;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const maxOffset = Math.max(0.05, buf.duration - duration - 0.05);
    const offset = Math.random() * maxOffset;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(
      gainPeak,
      startTime + Math.min(attack, duration * 0.35)
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    let shaper: WaveShaperNode | null = null;
    if (useWaveShaper && this.gunSaturationCurve) {
      shaper = ctx.createWaveShaper();
      shaper.curve = this.gunSaturationCurve;
      shaper.oversample = 'none';
      src.connect(filter);
      filter.connect(shaper);
      shaper.connect(gain);
    } else {
      src.connect(filter);
      filter.connect(gain);
    }
    gain.connect(this.masterGain);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      shaper?.disconnect();
      gain.disconnect();
    };
    src.start(startTime, offset, duration + 0.03);
  }

  private spawnTone(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    attack = 0.008,
    lowpassCutoff?: number
  ): void {
    if (!this.masterGain || gainPeak <= 0.0005) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freqStart), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), startTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(attack, duration * 0.35));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    let lp: BiquadFilterNode | null = null;
    if (lowpassCutoff && lowpassCutoff > 60) {
      lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = lowpassCutoff;
      osc.connect(lp);
      lp.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(this.masterGain);
    osc.onended = () => {
      osc.disconnect();
      lp?.disconnect();
      gain.disconnect();
    };
    osc.start(startTime);
    osc.stop(startTime + duration + 0.025);
  }

  // === 1. THAO TÁC, CÔNG CỤ & CHẤT LIỆU (LAYERED FOLEY) ===

  /** Vung tay / Vũ khí: Bandpass Pink Noise quét nhanh 600Hz -> 250Hz dài 0.12s */
  public playSwing(heavy = false): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('swing', 100)) return;
    const dur = heavy ? 0.16 : 0.12;
    if (!this.tryAcquireVoiceSlot(ctx, dur)) return;
    const t = ctx.currentTime;
    const jitter = 0.93 + Math.random() * 0.14;
    this.spawnNoise(
      ctx,
      'pink',
      t,
      dur,
      'bandpass',
      (heavy ? 500 : 600) * jitter,
      (heavy ? 190 : 250) * jitter,
      heavy ? 0.17 : 0.12,
      1.5,
      0.018
    );
  }

  /** Chặt gỗ: xung trầm 140Hz -> 45Hz + tiếng tách thớ gỗ khô Bandpass 900Hz (0.09s, ±12% pitch) */
  public playChopWood(sourcePos?: SoundPosition): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('chop', 95)) return;
    const distGain = this.computeDistanceFactor(sourcePos, 32);
    if (distGain <= 0.02) return;

    const pitchJitter = 0.88 + Math.random() * 0.24; // ±12%
    if (this.playOverrideIfAvailable(ctx, 'chop_wood', 0.85 * distGain, pitchJitter)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.14)) return;

    const t = ctx.currentTime;
    this.spawnTone(
      ctx,
      t,
      0.11,
      'triangle',
      140 * pitchJitter,
      45 * pitchJitter,
      0.3 * distGain,
      0.004,
      520
    );
    this.spawnNoise(
      ctx,
      'pink',
      t,
      0.09,
      'bandpass',
      900 * pitchJitter,
      560 * pitchJitter,
      0.26 * distGain,
      2.1,
      0.004
    );
    // Tiếng thớ gỗ nứt tách rất gọn
    this.spawnNoise(
      ctx,
      'white',
      t + 0.012,
      0.055,
      'bandpass',
      1650 * pitchJitter,
      980,
      0.11 * distGain,
      2.6,
      0.003
    );
  }

  /** Tiếng gõ gỗ nhẹ (không sát thương) khi dùng tay không hoặc công cụ sai đấm vào Cây vừa / Cây lớn */
  public playWoodKnock(sourcePos?: SoundPosition): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('wood_knock', 120)) return;
    const distGain = this.computeDistanceFactor(sourcePos, 20);
    if (distGain <= 0.02) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.1)) return;

    const t = ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;
    this.spawnTone(
      ctx,
      t,
      0.085,
      'triangle',
      210 * jitter,
      95 * jitter,
      0.22 * distGain,
      0.003,
      640
    );
    this.spawnNoise(
      ctx,
      'pink',
      t,
      0.045,
      'bandpass',
      620 * jitter,
      360,
      0.11 * distGain,
      3.0,
      0.003
    );
  }

  /** Đập đá: Highpass Noise 1800Hz + tiếng va trầm nặng */
  public playMineStone(sourcePos?: SoundPosition): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('mine-stone', 95)) return;
    const distGain = this.computeDistanceFactor(sourcePos, 34);
    if (distGain <= 0.02) return;

    const jitter = 0.9 + Math.random() * 0.2;
    if (this.playOverrideIfAvailable(ctx, 'mine_stone', 0.85 * distGain, jitter)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.15)) return;

    const t = ctx.currentTime;
    this.spawnNoise(
      ctx,
      'white',
      t,
      0.11,
      'highpass',
      1800 * jitter,
      1150 * jitter,
      0.22 * distGain,
      0.9,
      0.003
    );
    this.spawnTone(
      ctx,
      t,
      0.095,
      'triangle',
      175 * jitter,
      54 * jitter,
      0.25 * distGain,
      0.003,
      460
    );
    this.spawnNoise(
      ctx,
      'pink',
      t + 0.018,
      0.075,
      'bandpass',
      1250 * jitter,
      620,
      0.14 * distGain,
      1.6,
      0.004
    );
  }

  /** Đập quặng kim loại: đá vỡ + tiếng choang vang cộng hưởng 1400Hz & 2100Hz tắt dần trong 0.25s */
  public playMineMetal(sourcePos?: SoundPosition): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('mine-metal', 95)) return;
    const distGain = this.computeDistanceFactor(sourcePos, 38);
    if (distGain <= 0.02) return;

    const jitter = 0.92 + Math.random() * 0.16;
    if (this.playOverrideIfAvailable(ctx, 'mine_metal', 0.88 * distGain, jitter)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.28)) return;

    const t = ctx.currentTime;
    this.spawnNoise(
      ctx,
      'white',
      t,
      0.09,
      'highpass',
      1800 * jitter,
      1200,
      0.19 * distGain,
      1.0,
      0.003
    );
    this.spawnTone(ctx, t, 0.085, 'triangle', 190 * jitter, 62, 0.21 * distGain, 0.003, 520);
    // Cộng hưởng kim loại "choang" 1400Hz + 2100Hz tắt dần 0.25s
    this.spawnTone(
      ctx,
      t,
      0.25,
      'sine',
      1400 * jitter,
      1375 * jitter,
      0.17 * distGain,
      0.002
    );
    this.spawnTone(
      ctx,
      t,
      0.24,
      'triangle',
      2100 * jitter,
      2040 * jitter,
      0.1 * distGain,
      0.002
    );
  }

  /** Alias giữ tương thích cũ */
  public playMineRock(isMetal = false, sourcePos?: SoundPosition): void {
    if (isMetal) {
      this.playMineMetal(sourcePos);
    } else {
      this.playMineStone(sourcePos);
    }
  }

  /** Hái bụi quả: lá cây sột soạt Bandpass Pink Noise 2200Hz dài 0.16s */
  public playHarvestBush(sourcePos?: SoundPosition): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('bush', 110)) return;
    const distGain = this.computeDistanceFactor(sourcePos, 30);
    if (distGain <= 0.02) return;

    const jitter = 0.9 + Math.random() * 0.2;
    if (this.playOverrideIfAvailable(ctx, 'harvest_bush', 0.8 * distGain, jitter)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.18)) return;

    const t = ctx.currentTime;
    this.spawnNoise(
      ctx,
      'pink',
      t,
      0.16,
      'bandpass',
      2200 * jitter,
      1650 * jitter,
      0.18 * distGain,
      1.6,
      0.022
    );
    this.spawnNoise(
      ctx,
      'white',
      t + 0.045,
      0.095,
      'bandpass',
      2750 * jitter,
      1950,
      0.075 * distGain,
      2.0,
      0.015
    );
  }

  /** Alias giữ tương thích cũ */
  public playPickBush(sourcePos?: SoundPosition): void {
    this.playHarvestBush(sourcePos);
  }

  /** Ăn quả / thịt: tiếng nhai giòn tự nhiên */
  public playEat(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('eat', 240)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.36)) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const st = t + i * 0.105;
      const f = 1450 + i * 190 + Math.random() * 140;
      this.spawnNoise(ctx, 'pink', st, 0.07, 'bandpass', f, f * 0.62, 0.16, 2.0, 0.008);
      this.spawnNoise(ctx, 'white', st + 0.01, 0.04, 'highpass', 2200, 1600, 0.06, 1.2, 0.004);
      this.spawnTone(ctx, st, 0.045, 'triangle', 175 + i * 18, 82, 0.07, 0.004, 400);
    }
  }

  /** Uống nước */
  public playDrink(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('drink', 260)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.3)) return;
    const t = ctx.currentTime;
    this.spawnTone(ctx, t, 0.11, 'sine', 280, 540, 0.14, 0.018);
    this.spawnTone(ctx, t + 0.11, 0.12, 'sine', 250, 510, 0.13, 0.018);
    this.spawnNoise(ctx, 'pink', t, 0.24, 'bandpass', 1050, 1550, 0.085, 1.6, 0.02);
  }

  /** Chế tạo vật phẩm gọn gàng */
  public playCraft(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('craft', 140)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.16)) return;
    const t = ctx.currentTime;
    this.spawnTone(ctx, t, 0.07, 'triangle', 320, 160, 0.12, 0.004, 800);
    this.spawnNoise(ctx, 'pink', t + 0.03, 0.08, 'bandpass', 1450, 900, 0.11, 1.8, 0.006);
  }

  /** Xây công trình: tiếng búa gõ gỗ / đá / kim loại chắc nịch */
  public playBuildPlace(material: BuildMaterialKind = 'wood'): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('build', 110)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.22)) return;
    const t = ctx.currentTime;
    if (material === 'metal') {
      this.spawnTone(ctx, t, 0.12, 'triangle', 165, 55, 0.24, 0.005, 550);
      this.spawnTone(ctx, t + 0.015, 0.2, 'sine', 1280, 1180, 0.13, 0.003);
      this.spawnNoise(ctx, 'white', t, 0.07, 'highpass', 1600, 950, 0.14, 1.0, 0.004);
    } else if (material === 'stone') {
      this.spawnTone(ctx, t, 0.14, 'triangle', 140, 44, 0.28, 0.005, 420);
      this.spawnNoise(ctx, 'white', t, 0.09, 'highpass', 1500, 750, 0.16, 1.1, 0.004);
    } else {
      // Tiếng búa đóng gỗ 2 nhịp cực tự nhiên
      this.spawnTone(ctx, t, 0.11, 'triangle', 165, 58, 0.24, 0.004, 520);
      this.spawnNoise(ctx, 'pink', t, 0.075, 'bandpass', 920, 460, 0.18, 1.7, 0.004);
      this.spawnTone(ctx, t + 0.075, 0.09, 'triangle', 210, 82, 0.16, 0.004, 620);
    }
  }

  /** Tiếng mở túi đồ / rương gọn nhẹ (0.05s, không chói tai) */
  public playUiOpen(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('ui-open', 120)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.06)) return;
    const t = ctx.currentTime;
    this.spawnNoise(ctx, 'pink', t, 0.05, 'bandpass', 1500, 1050, 0.065, 1.6, 0.008);
    this.spawnTone(ctx, t, 0.045, 'sine', 420, 560, 0.035, 0.006);
  }

  // === 2. BẮN CUNG, SÚNG & CHIẾN ĐẤU ===

  /** Bắn cung: bật dây đàn hồi 180Hz -> 90Hz + gió mũi tên */
  public playBowShoot(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('bow', 100)) return;
    const jitter = 0.94 + Math.random() * 0.12;
    if (this.playOverrideIfAvailable(ctx, 'bow_shoot', 0.85, jitter)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.2)) return;
    const t = ctx.currentTime;
    this.spawnTone(ctx, t, 0.14, 'triangle', 180 * jitter, 90 * jitter, 0.24, 0.004, 720);
    this.spawnNoise(
      ctx,
      'pink',
      t + 0.015,
      0.16,
      'bandpass',
      2200 * jitter,
      820,
      0.15,
      1.5,
      0.01
    );
  }

  /** Alias giữ tương thích cũ */
  public playBowShot(): void {
    this.playBowShoot();
  }

  /** Bắn súng: White Noise qua WaveShaper bão hòa nhẹ + đuôi vang 0.35s */
  public playGunShoot(variant: GunSoundVariant = 'rifle'): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger(`gun-${variant}`, variant === 'assault' ? 75 : 130)) return;
    const jitter = 0.95 + Math.random() * 0.1;
    if (variant !== 'tek' && variant !== 'tek_tranq' && this.playOverrideIfAvailable(ctx, 'gun_shoot', 0.9, jitter)) return;

    const dur = variant === 'assault' ? 0.22 : 0.36;
    if (!this.tryAcquireVoiceSlot(ctx, dur)) return;
    const t = ctx.currentTime;

    if (variant === 'tek_tranq') {
      // Xung điện gây mê tần số cao đặc trưng cho Súng Tek Thần Thoại chế độ Gây Mê
      this.spawnTone(ctx, t, 0.18, 'sine', 2650 * jitter, 920, 0.15, 0.003);
      this.spawnTone(ctx, t + 0.012, 0.16, 'triangle', 3750 * jitter, 1480, 0.11, 0.004, 4200);
      this.spawnNoise(ctx, 'white', t, 0.11, 'bandpass', 4200, 1800, 0.09, 2.2, 0.003);
      return;
    }

    if (variant === 'tek') {
      this.spawnTone(ctx, t, 0.22, 'sawtooth', 1420 * jitter, 240, 0.16, 0.004, 2400);
      this.spawnTone(ctx, t, 0.24, 'sine', 780 * jitter, 150, 0.15, 0.006);
      this.spawnNoise(ctx, 'white', t, 0.14, 'highpass', 2400, 950, 0.11, 1.0, 0.004);
      return;
    }

    if (variant === 'shotgun') {
      this.spawnNoise(ctx, 'white', t, 0.14, 'bandpass', 1850 * jitter, 340, 0.34, 0.7, 0.002, true);
      this.spawnNoise(ctx, 'brown', t + 0.02, 0.35, 'lowpass', 1200, 180, 0.24, 0.8, 0.01);
      this.spawnTone(ctx, t, 0.18, 'triangle', 145 * jitter, 34, 0.32, 0.002, 420);
      return;
    }

    if (variant === 'assault') {
      this.spawnNoise(ctx, 'white', t, 0.09, 'bandpass', 2100 * jitter, 460, 0.24, 0.8, 0.002, true);
      this.spawnNoise(ctx, 'pink', t + 0.015, 0.18, 'lowpass', 1400, 260, 0.13, 0.7, 0.008);
      this.spawnTone(ctx, t, 0.08, 'triangle', 175 * jitter, 52, 0.19, 0.002, 520);
      return;
    }

    // Súng trường Longneck Rifle: tiếng nổ đanh bão hòa WaveShaper + đuôi vang 0.35s
    this.spawnNoise(ctx, 'white', t, 0.12, 'bandpass', 2200 * jitter, 420, 0.32, 0.7, 0.002, true);
    this.spawnNoise(ctx, 'pink', t + 0.02, 0.35, 'lowpass', 1500, 220, 0.19, 0.7, 0.012);
    this.spawnTone(ctx, t, 0.15, 'triangle', 180 * jitter, 40, 0.27, 0.002, 480);
  }

  /** Alias giữ tương thích cũ */
  public playGunShot(variant: GunSoundVariant): void {
    this.playGunShoot(variant);
  }

  /** Đánh trúng da thịt (có giảm âm khoảng cách 3D) */
  public playHitFlesh(heavy = false, sourcePos?: SoundPosition): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('hit', 65)) return;
    const distGain = this.computeDistanceFactor(sourcePos, 40);
    if (distGain <= 0.02) return;
    if (!this.tryAcquireVoiceSlot(ctx, heavy ? 0.18 : 0.12)) return;

    const t = ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;
    this.spawnTone(
      ctx,
      t,
      heavy ? 0.15 : 0.095,
      'sine',
      (heavy ? 128 : 165) * jitter,
      40,
      (heavy ? 0.28 : 0.18) * distGain,
      0.003
    );
    this.spawnNoise(
      ctx,
      'pink',
      t,
      heavy ? 0.12 : 0.08,
      'lowpass',
      (heavy ? 950 : 1250) * jitter,
      260,
      (heavy ? 0.22 : 0.14) * distGain,
      1.0,
      0.004
    );
  }

  /** Alias giữ tương thích cũ */
  public playHitImpact(heavy = false, sourcePos?: SoundPosition): void {
    this.playHitFlesh(heavy, sourcePos);
  }

  // === 3. TIẾNG GẦM KHỦNG LONG PHÂN CẤP 3 NHÓM + GIẢM ÂM KHOẢNG CÁCH 3D ===

  private classifyVocalTier(speciesId: string, isAlpha = false): VocalTier {
    if (isAlpha || GIANT_VOCAL_SPECIES.has(speciesId)) return 'giant';
    if (SMALL_VOCAL_SPECIES.has(speciesId)) return 'small';
    const cfg = DINO_SPECIES[speciesId as DinoSpecies];
    if (!cfg) return 'medium';
    if (cfg.sizeClass === 'small') return 'small';
    if (cfg.targetSize >= 5.5 || cfg.rarity === 'mythic') return 'giant';
    return 'medium';
  }

  /**
   * Phát giọng sinh vật phân 3 nhóm (Nhỏ/Nhanh, Trung/Giáp, Khổng lồ/Alpha) kèm giảm âm 3D:
   * - `roar`: tiếng gầm / rống (maxRange 70m cho nhóm Khổng lồ/Alpha, 48m cho Trung, 35m cho Nhỏ).
   * - `bite`: tiếng đớp hàm / húc trúng khớp nhịp lao tới.
   * - `hurt`: tiếng kêu đau khi trúng đòn.
   */
  public playDinoVocal(
    speciesId: string,
    type: DinoVocalType,
    options?: DinoVocalOptions
  ): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;

    const isAlpha = Boolean(options?.isAlpha);
    const tier = this.classifyVocalTier(speciesId, isAlpha);
    const maxRange =
      type === 'roar'
        ? tier === 'giant'
          ? 70
          : tier === 'medium'
          ? 48
          : 35
        : tier === 'giant'
        ? 55
        : 38;
    const distGain = this.computeDistanceFactor(options?.pos, maxRange);
    if (distGain <= 0.025) return;

    const cooldownMs = type === 'roar' ? 420 : type === 'bite' ? 190 : 210;
    if (!this.canTrigger(`vocal-${tier}-${type}`, cooldownMs)) return;

    const jitter = (0.91 + Math.random() * 0.18) * (options?.pitchScale ?? 1.0);
    if (type === 'roar') {
      if (tier === 'giant' && this.playOverrideIfAvailable(ctx, 'rex_roar', 0.9 * distGain, jitter)) {
        return;
      }
      if (tier === 'small' && this.playOverrideIfAvailable(ctx, 'raptor_cry', 0.85 * distGain, jitter)) {
        return;
      }
    }

    const dur =
      type === 'roar'
        ? tier === 'giant'
          ? 0.95
          : tier === 'medium'
          ? 0.58
          : 0.32
        : type === 'bite'
        ? tier === 'giant'
          ? 0.28
          : 0.2
        : tier === 'giant'
        ? 0.36
        : 0.24;

    if (!this.tryAcquireVoiceSlot(ctx, dur)) return;
    const t = ctx.currentTime;
    // Giảm dải cao nhẹ khi ở xa để tạo cảm giác âm thanh vọng qua không gian mở
    const airDamp = 0.55 + distGain * 0.45;

    if (type === 'bite') {
      // Tiếng đớp hàm / húc vật lý khớp đúng nhịp đầu thú lao tới
      const snapFreq = tier === 'giant' ? 520 : tier === 'medium' ? 880 : 1450;
      this.spawnNoise(
        ctx,
        'pink',
        t,
        0.09,
        'bandpass',
        snapFreq * jitter * airDamp,
        snapFreq * 0.38,
        (tier === 'giant' ? 0.24 : 0.17) * distGain,
        1.5,
        0.004
      );
      if (tier === 'giant') {
        this.spawnTone(ctx, t, 0.22, 'sawtooth', 120 * jitter, 44, 0.2 * distGain, 0.008, 300 * airDamp);
        this.spawnNoise(ctx, 'brown', t, 0.25, 'lowpass', 300 * airDamp, 110, 0.19 * distGain, 1.0, 0.01);
      } else if (tier === 'medium') {
        this.spawnTone(ctx, t, 0.18, 'sawtooth', 220 * jitter, 115, 0.15 * distGain, 0.008, 520 * airDamp);
      } else {
        this.spawnTone(ctx, t, 0.14, 'sawtooth', 980 * jitter, 1480 * jitter, 0.11 * distGain, 0.006, 2200 * airDamp);
      }
      return;
    }

    if (tier === 'small') {
      // Nhóm Nhỏ / Nhanh (Dodo, Raptor, Dilo, Pteranodon, Cat): tiếng kêu/rít cao tần 900Hz -> 1600Hz biến điệu nhanh
      const startF = (type === 'hurt' ? 1120 : 900) * jitter;
      const peakF = (type === 'hurt' ? 1720 : 1600) * jitter;
      this.spawnTone(ctx, t, 0.11, 'sawtooth', startF, peakF, 0.13 * distGain, 0.008, 2800 * airDamp);
      this.spawnTone(
        ctx,
        t + 0.095,
        dur - 0.09,
        'triangle',
        peakF * 0.94,
        startF * 0.65,
        0.11 * distGain,
        0.008,
        2400 * airDamp
      );
      this.spawnNoise(
        ctx,
        'pink',
        t,
        dur * 0.75,
        'bandpass',
        2100 * airDamp,
        1250 * airDamp,
        0.075 * distGain,
        1.8,
        0.01
      );
      return;
    }

    if (tier === 'medium') {
      // Nhóm Trung / Giáp (Trike, Stego, Anky, Parasaur, Carno): tiếng rống trung trầm 240Hz -> 130Hz
      const f0 = (type === 'hurt' ? 275 : 240) * jitter;
      const f1 = (type === 'hurt' ? 160 : 130) * jitter;
      this.spawnTone(ctx, t, dur, 'sawtooth', f0, f1, 0.18 * distGain, 0.028, 620 * airDamp);
      this.spawnTone(ctx, t, dur * 0.9, 'triangle', f0 * 0.5, f1 * 0.5, 0.16 * distGain, 0.03, 420 * airDamp);
      this.spawnNoise(
        ctx,
        'pink',
        t + 0.02,
        dur * 0.85,
        'bandpass',
        480 * airDamp,
        210 * airDamp,
        0.13 * distGain,
        1.5,
        0.03
      );
      return;
    }

    // Nhóm Khổng Lồ & Alpha (Rex, Spino, Giga, Titanosaur, Wyvern, Alpha):
    // Sawtooth + Brown Noise khàn qua LowpassFilter (320Hz) trượt sâu 130Hz -> 42Hz
    if (!this.masterGain) return;
    const baseStart = (isAlpha ? 112 : 130) * jitter * (type === 'hurt' ? 1.15 : 1.0);
    const baseEnd = (isAlpha ? 36 : 42) * jitter;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(26, baseEnd), t + dur);

    // Biến điệu thanh quản gằn khàn (growl LFO)
    const lfo = ctx.createOscillator();
    lfo.frequency.value = isAlpha ? 20 : 25;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 16 * jitter;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320 * airDamp, t);
    lp.frequency.exponentialRampToValueAtTime(145 * airDamp, t + dur);
    lp.Q.value = 2.0;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.29 * distGain, t + Math.min(0.08, dur * 0.2));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(lp);
    lp.connect(env);
    env.connect(this.masterGain);

    osc.onended = () => {
      osc.disconnect();
      lfo.disconnect();
      lfoGain.disconnect();
      lp.disconnect();
      env.disconnect();
    };
    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.03);
    lfo.stop(t + dur + 0.03);

    // Lớp Brown Noise khàn qua Lowpass 320Hz + sub-bass rung nền
    this.spawnNoise(
      ctx,
      'brown',
      t + 0.02,
      dur * 0.92,
      'lowpass',
      320 * airDamp,
      115,
      0.26 * distGain,
      1.1,
      0.045
    );
    this.spawnTone(ctx, t, dur * 0.88, 'sine', baseStart * 0.52, Math.max(26, baseEnd * 0.72), 0.22 * distGain, 0.05);
  }

  /** Alias giữ tương thích Boss/cũ cho tiếng gầm lớn */
  public playRoarLarge(pitchScale = 1.0, sourcePos?: SoundPosition): void {
    this.playDinoVocal('rex', 'roar', { pitchScale, pos: sourcePos });
  }

  /** Alias giữ tương thích Boss/cũ cho tiếng rít nhỏ */
  public playScreechSmall(sourcePos?: SoundPosition): void {
    this.playDinoVocal('raptor', 'roar', { pos: sourcePos });
  }

  /** Gầm Địa Chấn (Seismic Roar) siêu trầm của Titan Chúa Tể khi tụ lực cảnh báo 1.5s */
  public playSeismicRoar(sourcePos?: SoundPosition): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('seismic_roar', 700)) return;
    const distGain = this.computeDistanceFactor(sourcePos, 140);
    if (distGain <= 0.02) return;
    if (!this.tryAcquireVoiceSlot(ctx, 1.35)) return;

    const t = ctx.currentTime;
    // Lớp sub-bass địa chấn rung sâu 58Hz -> 22Hz
    this.spawnTone(ctx, t, 1.35, 'sawtooth', 58, 22, 0.34 * distGain, 0.08, 190);
    this.spawnTone(ctx, t + 0.04, 1.25, 'triangle', 112, 42, 0.24 * distGain, 0.06, 360);
    // Lớp gầm rền gắt tạo cảm giác cổ thần khổng lồ
    this.spawnNoise(ctx, 'brown', t, 1.3, 'lowpass', 280, 95, 0.36 * distGain, 2.2, 0.1);
    this.spawnNoise(ctx, 'pink', t + 0.12, 1.05, 'bandpass', 520, 180, 0.18 * distGain, 2.5, 0.08);
  }

  /** Vụ nổ sóng xung kích Gầm Địa Chấn khi lan tỏa bán kính 35m */
  public playSeismicShockwave(sourcePos?: SoundPosition): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('seismic_blast', 400)) return;
    const distGain = this.computeDistanceFactor(sourcePos, 150);
    if (distGain <= 0.02) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.85)) return;

    const t = ctx.currentTime;
    this.spawnTone(ctx, t, 0.72, 'sine', 92, 24, 0.44 * distGain, 0.008, 220);
    this.spawnTone(ctx, t, 0.48, 'sawtooth', 145, 34, 0.24 * distGain, 0.006, 420);
    this.spawnNoise(ctx, 'brown', t, 0.82, 'lowpass', 420, 90, 0.42 * distGain, 1.4, 0.01);
    this.spawnNoise(ctx, 'white', t, 0.28, 'bandpass', 1400, 420, 0.16 * distGain, 1.8, 0.005);
  }

  public playBossAttack(kind: BossAttackSoundKind, sourcePos?: SoundPosition): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger(`boss-atk-${kind}`, 220)) return;
    const distGain = this.computeDistanceFactor(sourcePos, 80);
    if (distGain <= 0.02) return;
    if (!this.tryAcquireVoiceSlot(ctx, kind === 'fire' ? 0.72 : 0.45)) return;

    const t = ctx.currentTime;
    if (kind === 'web') {
      this.spawnNoise(ctx, 'pink', t, 0.28, 'bandpass', 1800, 620, 0.22 * distGain, 2.2);
      this.spawnTone(ctx, t, 0.22, 'triangle', 540, 210, 0.16 * distGain, 0.01, 1400);
    } else if (kind === 'boulder') {
      this.spawnTone(ctx, t, 0.42, 'sine', 95, 28, 0.36 * distGain, 0.008);
      this.spawnNoise(ctx, 'brown', t, 0.45, 'lowpass', 620, 120, 0.32 * distGain, 0.9);
    } else {
      // Rồng phun lửa thiêu đốt
      this.spawnNoise(ctx, 'pink', t, 0.72, 'bandpass', 1200, 260, 0.28 * distGain, 0.9);
      this.spawnNoise(ctx, 'brown', t, 0.65, 'lowpass', 360, 120, 0.24 * distGain, 0.8);
      this.spawnTone(ctx, t, 0.55, 'sawtooth', 115, 44, 0.17 * distGain, 0.04, 340);
    }
  }

  // === 4. TIẾNG BƯỚC CHÂN THEO BỀ MẶT & CÂN NẶNG (GIẢM ÂM 3D) ===

  public playFootstep(
    surface: FootstepSurface,
    weightOrSprint: FootstepWeightClass | boolean = 'human',
    sourcePos?: SoundPosition
  ): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;

    const weight: FootstepWeightClass =
      typeof weightOrSprint === 'boolean'
        ? weightOrSprint
          ? 'human_sprint'
          : 'human'
        : weightOrSprint;

    const maxRange = weight === 'giant_dino' ? 58 : weight === 'medium_dino' ? 36 : 30;
    const distGain = this.computeDistanceFactor(sourcePos, maxRange);
    if (distGain <= 0.025) return;

    const cooldown =
      weight === 'giant_dino'
        ? 300
        : weight === 'medium_dino'
        ? 230
        : weight === 'human_sprint'
        ? 200
        : 300;
    if (!this.canTrigger(`footstep-${weight}`, cooldown)) return;

    const dur = weight === 'giant_dino' ? 0.26 : surface === 'water' ? 0.17 : 0.11;
    if (!this.tryAcquireVoiceSlot(ctx, dur)) return;

    const t = ctx.currentTime;
    const jitter = 0.88 + Math.random() * 0.24;
    const volScale =
      (weight === 'giant_dino'
        ? 0.21
        : weight === 'medium_dino'
        ? 0.125
        : weight === 'human_sprint'
        ? 0.09
        : 0.06) * distGain;

    // 1. Chất liệu bề mặt dưới chân
    if (surface === 'water') {
      // Lội nước nông: Filtered Noise quét tần số
      this.spawnNoise(
        ctx,
        'white',
        t,
        0.16,
        'bandpass',
        1450 * jitter,
        520 * jitter,
        volScale * 1.45,
        1.1,
        0.015
      );
      this.spawnTone(ctx, t, 0.09, 'sine', 230 * jitter, 120, volScale * 0.55, 0.008);
    } else if (surface === 'sand') {
      // Bãi biển / Sa mạc: hạt cát lạo xạo mềm (Bandpass Pink Noise 1100Hz)
      this.spawnNoise(
        ctx,
        'pink',
        t,
        0.1,
        'bandpass',
        1100 * jitter,
        720 * jitter,
        volScale * 1.35,
        1.15,
        0.018
      );
    } else if (surface === 'snow') {
      // Vùng Tuyết: tiếng nén tuyết giòn (Bandpass 1500Hz, attack chậm hơn)
      this.spawnNoise(
        ctx,
        'pink',
        t,
        0.125,
        'bandpass',
        1500 * jitter,
        1050 * jitter,
        volScale * 1.35,
        1.7,
        0.032
      );
    } else if (surface === 'stone') {
      // Đá / Sàn gỗ / Boong thuyền
      this.spawnTone(ctx, t, 0.06, 'triangle', 195 * jitter, 76, volScale * 1.15, 0.004, 520);
      this.spawnNoise(ctx, 'white', t, 0.055, 'highpass', 1650 * jitter, 900, volScale * 0.72, 1.0, 0.004);
    } else {
      // Cỏ / Rừng rậm / Đầm lầy (Bandpass Pink Noise 1900Hz)
      this.spawnNoise(
        ctx,
        'pink',
        t,
        0.095,
        'bandpass',
        1900 * jitter,
        1150 * jitter,
        volScale * 1.25,
        1.5,
        0.014
      );
      this.spawnTone(ctx, t, 0.055, 'sine', 115 * jitter, 58, volScale * 0.55, 0.006);
    }

    // 2. Trọng lượng khủng long (Khổng lồ tạo âm trầm địa chấn 75Hz -> 30Hz uy lực!)
    if (weight === 'giant_dino') {
      this.spawnTone(ctx, t, 0.24, 'sine', 75 * jitter, 30, 0.34 * distGain, 0.008);
      this.spawnNoise(ctx, 'brown', t, 0.22, 'lowpass', 180, 65, 0.24 * distGain, 0.9, 0.01);
    } else if (weight === 'medium_dino') {
      this.spawnTone(ctx, t, 0.13, 'sine', 110 * jitter, 46, 0.16 * distGain, 0.006);
    }
  }

  /**
   * Tiếng lội nước trầm nhẹ cho khủng long băng qua sông nông / đầm lầy:
   * - Giảm âm 3D theo khoảng cách
   * - Giới hạn tần suất kích hoạt (280ms) + voice slot để cả đàn lội nước cùng lúc không bị rè âm
   */
  public playWaterWade(sourcePos?: SoundPosition, isLarge = false): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;

    const maxRange = isLarge ? 46 : 32;
    const distGain = this.computeDistanceFactor(sourcePos, maxRange);
    if (distGain <= 0.025) return;

    if (!this.canTrigger('dino-water-wade', 280)) return;
    const dur = isLarge ? 0.24 : 0.18;
    if (!this.tryAcquireVoiceSlot(ctx, dur)) return;

    const t = ctx.currentTime;
    const jitter = 0.9 + Math.random() * 0.2;
    const vol = (isLarge ? 0.125 : 0.085) * distGain;

    // Tiếng rẽ nước trầm dịu (Pink Noise bandpass quét tần số xuống thấp)
    this.spawnNoise(
      ctx,
      'pink',
      t,
      dur,
      'bandpass',
      (isLarge ? 820 : 1080) * jitter,
      (isLarge ? 260 : 380) * jitter,
      vol * 1.35,
      1.15,
      0.024
    );
    // Độ nặng khi nhấc/đạp chân đẩy khối nước
    this.spawnTone(
      ctx,
      t,
      isLarge ? 0.16 : 0.11,
      'sine',
      (isLarge ? 122 : 172) * jitter,
      isLarge ? 56 : 84,
      vol * 0.65,
      0.015
    );
  }

  /** Tiếng hàm răng cưa thép Bẫy Gấu bật khép đanh gọn (giảm âm 3D, không cấp phát AudioContext mới) */
  public playBearTrapSnap(sourcePos?: SoundPosition): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('bear-trap-snap', 160)) return;
    const distGain = this.computeDistanceFactor(sourcePos, 65);
    if (distGain <= 0.02) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.28)) return;

    const t = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;
    this.spawnTone(ctx, t, 0.14, 'triangle', 1280 * jitter, 410, 0.32 * distGain, 0.002);
    this.spawnTone(ctx, t, 0.22, 'sawtooth', 330 * jitter, 64, 0.28 * distGain, 0.003, 980);
    this.spawnNoise(ctx, 'white', t, 0.09, 'highpass', 1900, 900, 0.26 * distGain, 1.1, 0.002);
    this.spawnTone(ctx, t + 0.03, 0.24, 'sine', 1620 * jitter, 1520, 0.14 * distGain, 0.004);
  }

  /** Tiếng Đập Cánh Lốc Gió uy lực của Wyvern Bão Táp [F] */
  public playWingGust(sourcePos?: SoundPosition): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('wing-gust', 260)) return;
    const distGain = this.computeDistanceFactor(sourcePos, 75);
    if (distGain <= 0.02) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.52)) return;

    const t = ctx.currentTime;
    this.spawnNoise(ctx, 'pink', t, 0.48, 'bandpass', 720, 220, 0.34 * distGain, 0.85, 0.03);
    this.spawnNoise(ctx, 'white', t + 0.04, 0.36, 'bandpass', 1650, 540, 0.18 * distGain, 1.2, 0.02);
    this.spawnTone(ctx, t, 0.32, 'sine', 140, 42, 0.3 * distGain, 0.02);
  }

  /** Bước chân siêu trầm riêng cho Giganotosaurus (tầm 45m) và Titanosaur (tầm 65m): 65Hz -> 28Hz */
  public playColossusFootstep(sourcePos: SoundPosition, isTitanosaur: boolean): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const maxRange = isTitanosaur ? 65 : 45;
    const distGain = this.computeDistanceFactor(sourcePos, maxRange);
    if (distGain <= 0.02) return;
    if (!this.canTrigger(isTitanosaur ? 'colossus-titan' : 'colossus-giga', 260)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.32)) return;

    const t = ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;
    const startFreq = (isTitanosaur ? 62 : 65) * jitter;
    const endFreq = isTitanosaur ? 26 : 28;
    const vol = (isTitanosaur ? 0.46 : 0.38) * distGain;

    this.spawnTone(ctx, t, 0.3, 'sine', startFreq, endFreq, vol, 0.008);
    this.spawnNoise(ctx, 'brown', t, 0.26, 'lowpass', 150, 48, vol * 0.72, 0.85, 0.01);
  }

  /** Tiếng gỗ gãy / đá vỡ khi Giga hoặc Titanosaur càn quét ngang qua (tầm nghe 50m) */
  public playTrampleBreak(kind: 'tree' | 'rock', sourcePos: SoundPosition): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const distGain = this.computeDistanceFactor(sourcePos, 50);
    if (distGain <= 0.025) return;
    if (!this.canTrigger(`trample-${kind}`, 135)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.24)) return;

    const t = ctx.currentTime;
    const jitter = 0.88 + Math.random() * 0.24;
    if (kind === 'tree') {
      // Tiếng thân cây gãy rắc + tiếng đổ trầm
      this.spawnNoise(ctx, 'pink', t, 0.18, 'bandpass', 1120 * jitter, 380, 0.28 * distGain, 1.4, 0.006);
      this.spawnTone(ctx, t, 0.16, 'triangle', 155 * jitter, 52, 0.22 * distGain, 0.006, 360);
    } else {
      // Tiếng tảng đá nứt vỡ vụn nặng nề
      this.spawnNoise(ctx, 'white', t, 0.2, 'bandpass', 1750 * jitter, 620, 0.26 * distGain, 1.1, 0.005);
      this.spawnTone(ctx, t, 0.18, 'sine', 120 * jitter, 42, 0.28 * distGain, 0.006);
    }
  }

  // === 5. ÂM THANH SỰ KIỆN & GIAO DIỆN ===

  public playLevelUp(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('levelup', 500)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.65)) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const st = t + idx * 0.095;
      const dur = idx === notes.length - 1 ? 0.52 : 0.2;
      this.spawnTone(ctx, st, dur, 'triangle', freq, freq * 1.004, 0.17, 0.012);
      this.spawnTone(ctx, st, dur * 0.9, 'sine', freq * 0.5, freq * 0.5, 0.09, 0.015);
    });
  }

  public playTameSuccess(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('tame', 500)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.65)) return;
    const t = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((freq, idx) => {
      const st = t + idx * 0.085;
      const dur = idx === notes.length - 1 ? 0.55 : 0.22;
      this.spawnTone(ctx, st, dur, 'triangle', freq, freq, 0.17, 0.015);
    });
  }

  public playSupplyDropOpen(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('supply-open', 350)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 0.45)) return;
    const t = ctx.currentTime;
    const notes = [587.33, 880, 1174.66];
    notes.forEach((f, i) => {
      this.spawnTone(ctx, t + i * 0.07, 0.34, 'sine', f, f * 1.015, 0.14, 0.01);
    });
  }

  public playBossSummon(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('boss-summon', 600)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 1.35)) return;
    const t = ctx.currentTime;
    this.spawnTone(ctx, t, 1.35, 'sawtooth', 78, 195, 0.2, 0.12, 420);
    this.spawnTone(ctx, t + 0.15, 1.25, 'sine', 110, 55, 0.24, 0.1);
    this.spawnNoise(ctx, 'brown', t, 1.1, 'bandpass', 320, 1150, 0.15, 1.8);
  }

  public playBossVictory(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('boss-victory', 800)) return;
    if (!this.tryAcquireVoiceSlot(ctx, 1.1)) return;
    const t = ctx.currentTime;
    const fanfare = [392.0, 523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((f, i) => {
      const st = t + i * 0.11;
      const dur = i === fanfare.length - 1 ? 0.85 : 0.24;
      this.spawnTone(ctx, st, dur, 'triangle', f, f, 0.2, 0.015);
      this.spawnTone(ctx, st, dur, 'sawtooth', f * 0.5, f * 0.5, 0.08, 0.02, 1200);
    });
  }

  public dispose(): void {
    if (this.listenersAttached && typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.unlockHandler);
      window.removeEventListener('touchstart', this.unlockHandler);
      window.removeEventListener('keydown', this.unlockHandler);
      this.listenersAttached = false;
    }
    try {
      this.oceanSource?.stop();
    } catch {
      // Bỏ qua
    }
    try {
      this.motorOsc?.stop();
      this.motorNoise?.stop();
    } catch {
      // Bỏ qua
    }
    this.oceanSource = null;
    this.oceanFilter = null;
    this.oceanGain = null;
    this.motorOsc = null;
    this.motorNoise = null;
    this.motorFilter = null;
    this.motorGain = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.whiteNoiseBuffer = null;
    this.pinkNoiseBuffer = null;
    this.brownNoiseBuffer = null;
    this.gunSaturationCurve = null;
    this.overrideBuffers.clear();
    this.activeVoiceExpiries.length = 0;
    this.unlocked = false;
  }
}

export const soundManager = new SoundManager();

/**
 * Hệ thống Âm thanh Tổng hợp (Procedural Web Audio API) siêu nhẹ cho ARK Pocket 3D:
 * - 100% tổng hợp theo thời gian thực bằng Web Audio API (không tải file .mp3/.wav, chạy tốt khi offline PWA).
 * - Tái sử dụng 1 Noise Buffer duy nhất & có giới hạn cooldown từng loại tiếng để không gây giật hay tốn CPU.
 * - Tự động mở khóa AudioContext ở lần chạm/nhấn phím đầu tiên của người chơi.
 */
export type FootstepSurface = 'sand' | 'grass' | 'snow' | 'water' | 'stone';
export type GunSoundVariant = 'rifle' | 'shotgun' | 'assault' | 'tek';
export type BossAttackSoundKind = 'web' | 'boulder' | 'fire';

const VOLUME_STORAGE_KEY = 'ark_pocket_3d_sound_volume';
const MUTED_STORAGE_KEY = 'ark_pocket_3d_sound_muted';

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

class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Kênh tiếng sóng biển nền chạy liên tục bằng 1 node duy nhất (gần như 0% CPU)
  private oceanSource: AudioBufferSourceNode | null = null;
  private oceanFilter: BiquadFilterNode | null = null;
  private oceanGain: GainNode | null = null;
  private oceanWavePhase = 0;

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
        this.noiseBuffer = this.createNoiseBuffer(this.ctx, 1.5);
        this.initOceanAmbience(this.ctx);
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

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Nhiễu trắng pha nhẹ nhiễu hồng cho tiếng thiên nhiên ấm áp không chói tai
    let b0 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.72 * b0 + 0.28 * white;
      data[i] = white * 0.55 + b0 * 0.45;
    }
    return buf;
  }

  private initOceanAmbience(ctx: AudioContext): void {
    if (!this.noiseBuffer || !this.masterGain) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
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

  /** Cập nhật tiếng sóng biển rì rào nhẹ khi nhân vật đứng gần mép nước hoặc đi thuyền */
  public updateOceanAmbience(shoreProximity: number, dt: number): void {
    if (!this.ctx || !this.oceanGain || !this.oceanFilter) return;
    if (this.muted || this.volume <= 0.005 || this.ctx.state !== 'running') {
      this.oceanGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
      return;
    }

    this.oceanWavePhase += dt * 0.62;
    const swell = 0.55 + 0.45 * Math.sin(this.oceanWavePhase);
    const prox = Math.max(0, Math.min(1, shoreProximity));
    const targetGain = prox * (0.045 + swell * 0.055);
    const targetFreq = 240 + swell * 320 + prox * 160;

    const now = this.ctx.currentTime;
    this.oceanGain.gain.setTargetAtTime(targetGain, now, 0.18);
    this.oceanFilter.frequency.setTargetAtTime(targetFreq, now, 0.22);
  }

  private spawnNoise(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    q = 1.0
  ): void {
    if (!this.noiseBuffer || !this.masterGain) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const offset = Math.random() * Math.max(0.05, this.noiseBuffer.duration - duration - 0.05);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.018, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime, offset, duration + 0.02);
  }

  private spawnTone(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    attack = 0.01
  ): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freqStart), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), startTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(attack, duration * 0.35));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  // === 1. THAO TÁC & THU THẬP ===

  public playSwing(heavy = false): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('swing', 110)) return;
    const t = ctx.currentTime;
    const dur = heavy ? 0.22 : 0.14;
    this.spawnNoise(ctx, t, dur, 'bandpass', heavy ? 780 : 1250, heavy ? 240 : 420, heavy ? 0.16 : 0.11, 1.4);
  }

  public playChopWood(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('chop', 110)) return;
    const t = ctx.currentTime;
    const pitchJitter = 0.92 + Math.random() * 0.16;
    this.spawnTone(ctx, t, 0.12, 'triangle', 175 * pitchJitter, 62 * pitchJitter, 0.26, 0.006);
    this.spawnNoise(ctx, t, 0.09, 'bandpass', 780 * pitchJitter, 340, 0.22, 1.8);
  }

  public playMineRock(isMetal = false): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('mine', 110)) return;
    const t = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.14;
    this.spawnNoise(ctx, t, 0.1, 'highpass', 1800 * jitter, 900, 0.22, 0.9);
    this.spawnTone(ctx, t, 0.09, 'triangle', 220 * jitter, 75, 0.2, 0.005);
    if (isMetal) {
      // Tiếng keng vang đặc trưng khi cuốc đập trúng Quặng kim loại
      this.spawnTone(ctx, t, 0.28, 'sine', 1520 * jitter, 1460 * jitter, 0.16, 0.004);
      this.spawnTone(ctx, t, 0.22, 'triangle', 2380 * jitter, 2240 * jitter, 0.09, 0.004);
    }
  }

  public playPickBush(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('bush', 120)) return;
    const t = ctx.currentTime;
    this.spawnNoise(ctx, t, 0.11, 'bandpass', 2100, 3200, 0.14, 1.6);
    this.spawnNoise(ctx, t + 0.055, 0.1, 'bandpass', 2600, 1700, 0.11, 1.8);
  }

  public playEat(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('eat', 240)) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const st = t + i * 0.11;
      const f = 1400 + i * 220;
      this.spawnNoise(ctx, st, 0.075, 'bandpass', f, f * 0.65, 0.15, 2.2);
      this.spawnTone(ctx, st, 0.05, 'triangle', 190 + i * 25, 95, 0.08, 0.005);
    }
  }

  public playDrink(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('drink', 260)) return;
    const t = ctx.currentTime;
    this.spawnTone(ctx, t, 0.13, 'sine', 290, 620, 0.16, 0.015);
    this.spawnTone(ctx, t + 0.12, 0.14, 'sine', 260, 560, 0.15, 0.015);
    this.spawnNoise(ctx, t, 0.24, 'bandpass', 950, 1650, 0.08, 1.5);
  }

  public playBuildPlace(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('build', 120)) return;
    const t = ctx.currentTime;
    this.spawnTone(ctx, t, 0.14, 'triangle', 165, 58, 0.26, 0.008);
    this.spawnTone(ctx, t + 0.04, 0.1, 'sine', 340, 220, 0.12, 0.006);
    this.spawnNoise(ctx, t, 0.08, 'lowpass', 950, 280, 0.14, 1.0);
  }

  // === 2. CHIẾN ĐẤU & SINH VẬT ===

  public playBowShot(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('bow', 100)) return;
    const t = ctx.currentTime;
    this.spawnTone(ctx, t, 0.16, 'triangle', 220, 92, 0.22, 0.005);
    this.spawnNoise(ctx, t + 0.02, 0.17, 'bandpass', 2400, 950, 0.14, 1.4);
  }

  public playGunShot(variant: GunSoundVariant): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger(`gun-${variant}`, variant === 'assault' ? 75 : 140)) return;
    const t = ctx.currentTime;

    if (variant === 'tek') {
      this.spawnTone(ctx, t, 0.24, 'sawtooth', 1480, 220, 0.18, 0.005);
      this.spawnTone(ctx, t, 0.26, 'sine', 880, 140, 0.16, 0.008);
      this.spawnNoise(ctx, t, 0.12, 'highpass', 2600, 1100, 0.12, 1.0);
      return;
    }

    if (variant === 'shotgun') {
      this.spawnNoise(ctx, t, 0.34, 'lowpass', 3200, 240, 0.36, 0.8);
      this.spawnTone(ctx, t, 0.22, 'sawtooth', 140, 34, 0.32, 0.004);
      return;
    }

    if (variant === 'assault') {
      this.spawnNoise(ctx, t, 0.14, 'bandpass', 2200, 480, 0.24, 0.7);
      this.spawnTone(ctx, t, 0.09, 'triangle', 175, 52, 0.2, 0.003);
      return;
    }

    // Súng trường (Longneck Rifle)
    this.spawnNoise(ctx, t, 0.26, 'lowpass', 3600, 320, 0.32, 0.7);
    this.spawnTone(ctx, t, 0.18, 'triangle', 185, 42, 0.28, 0.004);
  }

  public playHitImpact(heavy = false): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('hit', 70)) return;
    const t = ctx.currentTime;
    this.spawnTone(ctx, t, heavy ? 0.16 : 0.1, 'sine', heavy ? 135 : 175, 42, heavy ? 0.28 : 0.18, 0.004);
    this.spawnNoise(ctx, t, 0.08, 'lowpass', 1400, 360, heavy ? 0.22 : 0.14, 1.0);
  }

  /** Tiếng gầm trầm uy lực cho thú lớn (Rex, Spino, Giga, Titanosaur, Alpha, Rồng, Boss) */
  public playRoarLarge(pitchScale = 1.0): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('roar-large', 450)) return;
    const t = ctx.currentTime;
    const dur = 0.92;
    const base = 92 * pitchScale;

    if (!this.masterGain) return;
    // Dao động gằn FM (growl) + sóng sawtooth trầm qua bộ lọc lowpass
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base * 1.25, t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.52, t + dur);

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 24;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 18 * pitchScale;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520 * pitchScale, t);
    filter.frequency.exponentialRampToValueAtTime(160 * pitchScale, t + dur);
    filter.Q.value = 2.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.28, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.03);
    lfo.stop(t + dur + 0.03);

    this.spawnTone(ctx, t, dur * 0.85, 'sine', 58 * pitchScale, 28 * pitchScale, 0.24, 0.06);
    this.spawnNoise(ctx, t + 0.04, dur * 0.8, 'bandpass', 420 * pitchScale, 150, 0.18, 1.3);
  }

  /** Tiếng rít sắc cho thú săn mồi nhỏ (Raptor, Dilo, Direwolf, Nhện, Pteranodon) */
  public playScreechSmall(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('screech-small', 380)) return;
    const t = ctx.currentTime;
    const jitter = 0.9 + Math.random() * 0.22;
    this.spawnTone(ctx, t, 0.14, 'sawtooth', 720 * jitter, 1340 * jitter, 0.14, 0.01);
    this.spawnTone(ctx, t + 0.11, 0.2, 'sawtooth', 1280 * jitter, 520 * jitter, 0.13, 0.01);
    this.spawnNoise(ctx, t, 0.22, 'highpass', 2400, 1500, 0.09, 1.4);
  }

  public playBossAttack(kind: BossAttackSoundKind): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger(`boss-atk-${kind}`, 220)) return;
    const t = ctx.currentTime;
    if (kind === 'web') {
      this.spawnNoise(ctx, t, 0.28, 'bandpass', 1800, 620, 0.22, 2.2);
      this.spawnTone(ctx, t, 0.22, 'triangle', 540, 210, 0.16, 0.01);
    } else if (kind === 'boulder') {
      this.spawnTone(ctx, t, 0.42, 'sine', 110, 28, 0.38, 0.008);
      this.spawnNoise(ctx, t, 0.45, 'lowpass', 950, 140, 0.34, 0.9);
    } else {
      // Rồng phun lửa thiêu đốt
      this.spawnNoise(ctx, t, 0.72, 'bandpass', 1400, 280, 0.3, 0.9);
      this.spawnTone(ctx, t, 0.55, 'sawtooth', 120, 48, 0.18, 0.04);
    }
  }

  // === 3. MÔI TRƯỜNG & GIAO DIỆN ===

  public playFootstep(surface: FootstepSurface, isSprint = false): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('footstep', isSprint ? 210 : 320)) return;
    const t = ctx.currentTime;
    const vol = isSprint ? 0.085 : 0.055;
    const jitter = 0.88 + Math.random() * 0.24;

    if (surface === 'water') {
      this.spawnNoise(ctx, t, 0.14, 'bandpass', 1350 * jitter, 650, vol * 1.45, 1.1);
      this.spawnTone(ctx, t, 0.08, 'sine', 240 * jitter, 140, vol * 0.6, 0.006);
    } else if (surface === 'sand') {
      this.spawnNoise(ctx, t, 0.085, 'bandpass', 2200 * jitter, 1100, vol * 1.1, 1.2);
    } else if (surface === 'snow') {
      this.spawnNoise(ctx, t, 0.095, 'highpass', 2600 * jitter, 1400, vol * 1.15, 1.5);
    } else if (surface === 'stone') {
      this.spawnTone(ctx, t, 0.055, 'triangle', 220 * jitter, 85, vol * 1.1, 0.004);
      this.spawnNoise(ctx, t, 0.05, 'highpass', 1700, 900, vol * 0.8, 1.0);
    } else {
      // Cỏ / Đất rừng
      this.spawnNoise(ctx, t, 0.075, 'bandpass', 950 * jitter, 420, vol * 1.0, 1.3);
      this.spawnTone(ctx, t, 0.05, 'sine', 125 * jitter, 60, vol * 0.7, 0.005);
    }
  }

  public playLevelUp(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('levelup', 500)) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
    notes.forEach((freq, idx) => {
      const st = t + idx * 0.095;
      const dur = idx === notes.length - 1 ? 0.52 : 0.2;
      this.spawnTone(ctx, st, dur, 'triangle', freq, freq * 1.005, 0.19, 0.012);
      this.spawnTone(ctx, st, dur * 0.9, 'sine', freq * 0.5, freq * 0.5, 0.1, 0.015);
    });
  }

  public playTameSuccess(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('tame', 500)) return;
    const t = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99]; // G4 - B4 - D5 - G5
    notes.forEach((freq, idx) => {
      const st = t + idx * 0.085;
      const dur = idx === notes.length - 1 ? 0.55 : 0.22;
      this.spawnTone(ctx, st, dur, 'triangle', freq, freq, 0.18, 0.015);
    });
  }

  public playSupplyDropOpen(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('supply-open', 350)) return;
    const t = ctx.currentTime;
    const notes = [587.33, 880, 1174.66];
    notes.forEach((f, i) => {
      this.spawnTone(ctx, t + i * 0.07, 0.34, 'sine', f, f * 1.02, 0.16, 0.01);
    });
  }

  public playBossSummon(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('boss-summon', 600)) return;
    const t = ctx.currentTime;
    this.spawnTone(ctx, t, 1.35, 'sawtooth', 78, 195, 0.22, 0.12);
    this.spawnTone(ctx, t + 0.15, 1.25, 'sine', 110, 55, 0.26, 0.1);
    this.spawnNoise(ctx, t, 1.1, 'bandpass', 320, 1250, 0.16, 1.8);
  }

  public playBossVictory(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.canTrigger('boss-victory', 800)) return;
    const t = ctx.currentTime;
    const fanfare = [392.0, 523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((f, i) => {
      const st = t + i * 0.11;
      const dur = i === fanfare.length - 1 ? 0.85 : 0.24;
      this.spawnTone(ctx, st, dur, 'triangle', f, f, 0.22, 0.015);
      this.spawnTone(ctx, st, dur, 'sawtooth', f * 0.5, f * 0.5, 0.09, 0.02);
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
      // Bỏ qua nếu đã dừng
    }
    this.oceanSource = null;
    this.oceanFilter = null;
    this.oceanGain = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.noiseBuffer = null;
    this.unlocked = false;
  }
}

export const soundManager = new SoundManager();

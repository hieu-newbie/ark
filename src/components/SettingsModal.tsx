import React, { useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  Gamepad2,
  Gauge,
  Home,
  Monitor,
  Play,
  RotateCcw,
  Save,
  Sliders,
  Smartphone,
  Snowflake,
  Sparkles,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { ControlMode, FpsLimitOption, GraphicsQuality } from '../types/game';

interface SettingsModalProps {
  onClose: () => void;
  onSaveNow: () => void;
  onExportSave: () => void;
  onImportSave: (jsonText: string) => { ok: true } | { ok: false; error: string };
  onOpenLobby: () => void;
  onReturnToMenu: () => void;
}

function formatSavedTime(timestamp: number | null): string {
  if (!timestamp) return 'Chưa lưu thủ công (tự lưu mỗi 60 giây)';
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `Lưu gần nhất lúc ${hh}:${mm}:${ss}`;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  onClose,
  onSaveNow,
  onExportSave,
  onImportSave,
  onOpenLobby,
  onReturnToMenu,
}) => {
  const settings = useGameStore((s) => s.settings);
  const lastSavedAt = useGameStore((s) => s.lastSavedAt);
  const dayCount = useGameStore((s) => s.dayCount);
  const level = useGameStore((s) => s.level);
  const mpRole = useGameStore((s) => s.mpRole);
  const mpRoomCode = useGameStore((s) => s.mpRoomCode);
  const mpMembers = useGameStore((s) => s.mpMembers);
  const isFreshCoopSession = useGameStore((s) => s.isFreshCoopSession);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const updateMultipliers = useGameStore((s) => s.updateMultipliers);
  const resetMultipliers = useGameStore((s) => s.resetMultipliers);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importFeedback, setImportFeedback] = useState<{
    type: 'ok' | 'err';
    message: string;
  } | null>(null);

  const mult = settings.multipliers;

  const setQuality = (quality: GraphicsQuality) => updateSettings({ quality });
  const setControlMode = (controlMode: ControlMode) => updateSettings({ controlMode });
  const setFpsLimit = (fpsLimit: FpsLimitOption) => updateSettings({ fpsLimit });
  const toggleShowFps = () => updateSettings({ showFps: !settings.showFps });
  const toggleSoundMuted = () => updateSettings({ soundMuted: !settings.soundMuted });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = onImportSave(text);
      if (result.ok) {
        setImportFeedback({
          type: 'ok',
          message: 'Đã khôi phục toàn bộ thế giới từ file Save JSON thành công!',
        });
      } else {
        setImportFeedback({ type: 'err', message: result.error });
      }
    } catch {
      setImportFeedback({
        type: 'err',
        message: 'Không thể đọc tệp được chọn. Hãy kiểm tra lại quyền truy cập tệp.',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-2 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-2xl max-h-[92vh] rounded-3xl border border-white/15 bg-slate-900/95 shadow-2xl overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/70 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-emerald-400/45 bg-emerald-500/15 text-emerald-300 shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                Cài đặt, Lưu game &amp; Multiplier
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Ngày {dayCount} • Cấp {level} • {formatSavedTime(lastSavedAt)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Thân nội dung */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4">
          {/* 0. Chơi chung Co-op (PeerJS P2P) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-sky-400/35 bg-sky-950/35 p-3.5">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-sky-200 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-sky-300 shrink-0" />
                <span>
                  {mpRole !== 'solo' && mpRoomCode
                    ? `Đang chơi chung Co-op • Phòng ${mpRoomCode} (${mpMembers.length}/4)`
                    : 'Chơi chung Co-op qua Mã phòng (PeerJS P2P)'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Tạo phòng mời tối đa 3 bạn bè vào cùng thế giới hoặc nhập mã 6 ký tự để tham gia.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenLobby}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-sky-400 bg-sky-500 hover:bg-sky-400 px-4 py-2 text-xs sm:text-sm font-extrabold text-slate-950 active:scale-95 transition cursor-pointer shrink-0"
            >
              <Users className="w-4 h-4" />
              <span>Chơi chung (Co-op)</span>
            </button>
          </div>

          {/* 1. Lưu & Xuất / Nhập Save */}
          <div className="rounded-2xl border border-emerald-400/30 bg-slate-950/65 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                Lưu tiến trình &amp; Sao lưu JSON
              </span>
              <span className="text-[10px] text-slate-400">
                {isFreshCoopSession
                  ? 'Auto-Save tạm tắt để bảo vệ file Solo gốc'
                  : 'Tự động lưu lúc rảnh (60s)'}
              </span>
            </div>

            {isFreshCoopSession && (
              <div className="rounded-xl border border-sky-400/45 bg-sky-500/15 px-3 py-2 text-[11px] font-semibold text-sky-100">
                🌱 Phiên Co-op <strong>Chơi lại từ đầu (Lv 1)</strong> đang chạy — file lưu chơi đơn gốc của bạn được bảo vệ. Bấm nút bên dưới chỉ khi bạn muốn ghi lưu tiến trình Co-op này về máy.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onSaveNow}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-400 bg-emerald-500 hover:bg-emerald-400 px-3 py-2 text-xs sm:text-sm font-extrabold text-slate-950 active:scale-95 transition cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>
                  {mpRole !== 'solo' || isFreshCoopSession
                    ? 'Lưu tiến trình Co-op về máy'
                    : 'Lưu game'}
                </span>
              </button>

              <button
                type="button"
                onClick={onExportSave}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-sky-400/60 bg-sky-500/20 hover:bg-sky-500/30 px-3 py-2 text-xs sm:text-sm font-bold text-sky-100 active:scale-95 transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Xuất file Save (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/20 hover:bg-amber-500/30 px-3 py-2 text-xs sm:text-sm font-bold text-amber-100 active:scale-95 transition cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Nhập file Save (.json)</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {importFeedback && (
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  importFeedback.type === 'ok'
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                }`}
              >
                {importFeedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                <span>{importFeedback.message}</span>
              </div>
            )}
          </div>

          {/* 2. Bảng chỉnh Multiplier */}
          <div className="rounded-2xl border border-white/10 bg-slate-950/65 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                Bảng chỉnh Multiplier {mpRole === 'client' ? '(Do Chủ phòng điều khiển)' : '(Lưu cùng file Save)'}
              </span>
              {mpRole !== 'client' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateMultipliers({
                      harvestRate: 5,
                      tamingSpeed: 5,
                      xpMultiplier: 5,
                      foodWaterDrain: 0.5,
                    })
                  }
                  className="min-h-[34px] rounded-lg border border-amber-400/50 bg-amber-500/20 hover:bg-amber-500/30 px-2.5 py-1 text-[11px] font-bold text-amber-200 active:scale-95 transition cursor-pointer"
                >
                  Đặt nhanh 5x
                </button>
                <button
                  type="button"
                  onClick={resetMultipliers}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 px-2.5 py-1 text-[11px] font-bold text-slate-300 active:scale-95 transition cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Mặc định 1x</span>
                </button>
              </div>
              )}
            </div>

            {/* Harvest Rate */}
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">
                  Tốc độ Khai thác (Harvest Rate)
                </span>
                <span className="rounded-md bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 font-extrabold text-emerald-300 tabular-nums">
                  {mult.harvestRate}x
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={mult.harvestRate}
                disabled={mpRole === 'client'}
                onChange={(e) => updateMultipliers({ harvestRate: Number(e.target.value) })}
                aria-label="Tốc độ Khai thác"
                className="w-full accent-emerald-400 cursor-pointer h-2"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>1x (Chuẩn)</span>
                <span>5x</span>
                <span>10x (Siêu tốc)</span>
              </div>
            </label>

            {/* Taming Speed */}
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">
                  Tốc độ Thuần hóa (Taming Speed)
                </span>
                <span className="rounded-md bg-fuchsia-500/20 border border-fuchsia-400/40 px-2 py-0.5 font-extrabold text-fuchsia-300 tabular-nums">
                  {mult.tamingSpeed}x
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={mult.tamingSpeed}
                disabled={mpRole === 'client'}
                onChange={(e) => updateMultipliers({ tamingSpeed: Number(e.target.value) })}
                aria-label="Tốc độ Thuần hóa"
                className="w-full accent-fuchsia-400 cursor-pointer h-2"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>1x (Chuẩn)</span>
                <span>5x</span>
                <span>10x (Rất nhanh)</span>
              </div>
            </label>

            {/* XP Multiplier */}
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">
                  Tốc độ Nhận XP (XP Multiplier)
                </span>
                <span className="rounded-md bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 font-extrabold text-sky-300 tabular-nums">
                  {mult.xpMultiplier}x
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={mult.xpMultiplier}
                disabled={mpRole === 'client'}
                onChange={(e) => updateMultipliers({ xpMultiplier: Number(e.target.value) })}
                aria-label="Tốc độ Nhận XP"
                className="w-full accent-sky-400 cursor-pointer h-2"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>1x (Chuẩn)</span>
                <span>5x</span>
                <span>10x (Lên cấp nhanh)</span>
              </div>
            </label>

            {/* Food / Water Drain */}
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">
                  Tốc độ Đói / Khát (Food/Water Drain)
                </span>
                <span className="rounded-md bg-orange-500/20 border border-orange-400/40 px-2 py-0.5 font-extrabold text-orange-300 tabular-nums">
                  {mult.foodWaterDrain.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={2}
                step={0.1}
                value={mult.foodWaterDrain}
                disabled={mpRole === 'client'}
                onChange={(e) => updateMultipliers({ foodWaterDrain: Number(e.target.value) })}
                aria-label="Tốc độ Đói và Khát"
                className="w-full accent-orange-400 cursor-pointer h-2"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>0.2x (Chậm)</span>
                <span>1.0x (Chuẩn)</span>
                <span>2.0x (Khắc nghiệt)</span>
              </div>
            </label>
          </div>

          {/* 3. Âm thanh Web Audio (Tổng hợp nhẹ máy) */}
          <div className="rounded-2xl border border-emerald-400/25 bg-slate-950/65 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {settings.soundMuted || settings.soundVolume <= 0 ? (
                  <VolumeX className="w-4 h-4 text-rose-300 shrink-0" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-300 shrink-0" />
                )}
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  Âm thanh (Web Audio tổng hợp)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-xs font-extrabold text-emerald-200 tabular-nums">
                  {settings.soundMuted ? 'Tắt' : `${Math.round(settings.soundVolume * 100)}%`}
                </span>
                <button
                  type="button"
                  onClick={toggleSoundMuted}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold active:scale-95 transition cursor-pointer ${
                    settings.soundMuted
                      ? 'border-rose-400/70 bg-rose-500/25 text-rose-100 hover:bg-rose-500/35'
                      : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                  }`}
                >
                  {settings.soundMuted ? (
                    <>
                      <VolumeX className="w-4 h-4" />
                      <span>Đang tắt tiếng</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4" />
                      <span>Bật tiếng</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(settings.soundVolume * 100)}
              disabled={settings.soundMuted}
              onChange={(e) =>
                updateSettings({
                  soundVolume: Number(e.target.value) / 100,
                  soundMuted: false,
                })
              }
              aria-label="Âm lượng tổng"
              className="w-full accent-emerald-400 cursor-pointer h-2 disabled:opacity-45"
            />
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>0% (Yên tĩnh)</span>
              <span>65% (Mặc định)</span>
              <span>100% (Sống động)</span>
            </div>
          </div>

          {/* 4. Đồ họa, Độ nhạy Camera & Thiết bị điều khiển */}
          <div className="rounded-2xl border border-white/10 bg-slate-950/65 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                Độ nhạy xoay Camera (Lưu tự động)
              </span>
              <div className="flex items-center gap-1.5">
                <span className="rounded-md bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-xs font-extrabold text-sky-200 tabular-nums">
                  {settings.cameraSensitivity.toFixed(1)}x
                </span>
                <button
                  type="button"
                  onClick={() => updateSettings({ cameraSensitivity: 1.0 })}
                  className="min-h-[30px] rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 px-2 py-0.5 text-[10px] font-bold text-slate-300 active:scale-95 transition cursor-pointer"
                >
                  1.0x
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0.3}
              max={2.0}
              step={0.1}
              value={settings.cameraSensitivity}
              onChange={(e) =>
                updateSettings({ cameraSensitivity: Number(e.target.value) })
              }
              aria-label="Độ nhạy xoay Camera"
              className="w-full accent-sky-400 cursor-pointer h-2"
            />
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>0.3x (Chậm &amp; Chính xác)</span>
              <span>1.0x (Chuẩn)</span>
              <span>2.0x (Nhanh)</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl border border-white/10 bg-slate-950/65 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Chất lượng đồ họa &amp; Nhiệt độ máy
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setQuality('low')}
                  className={`flex min-h-[58px] flex-col items-start justify-center gap-0.5 rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                    settings.quality === 'low'
                      ? 'border-sky-400/80 bg-sky-500/20 text-sky-100'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Snowflake className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span>❄️ Mát máy</span>
                  </div>
                  <span className="text-[10px] text-slate-400 leading-tight">
                    Tắt bóng mềm (giữ Contact Shadow), tắt Bloom, tỉ lệ 1.0x, cỏ 40%
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuality('medium')}
                  className={`flex min-h-[58px] flex-col items-start justify-center gap-0.5 rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                    settings.quality === 'medium'
                      ? 'border-emerald-400/80 bg-emerald-500/20 text-emerald-100'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Gauge className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span>⚖️ Cân bằng (Mặc định)</span>
                  </div>
                  <span className="text-[10px] text-slate-400 leading-tight">
                    Bóng mềm giãn nhịp, bỏ qua EffectComposer, cỏ 60% • Mát &amp; Mượt
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuality('high')}
                  className={`flex min-h-[58px] flex-col items-start justify-center gap-0.5 rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                    settings.quality === 'high'
                      ? 'border-amber-400/80 bg-amber-500/20 text-amber-100'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>✨ Đẹp tối đa</span>
                  </div>
                  <span className="text-[10px] text-slate-400 leading-tight">
                    Bloom 0.5x độ phân giải, bóng 1024px, hạt 100%, cỏ 100%
                  </span>
                </button>
              </div>
            </div>

            {/* Giới hạn FPS & Hiển thị bộ đếm FPS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/10 bg-slate-950/65 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Giới hạn FPS (Chống nóng màn hình 120Hz+)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFpsLimit(30)}
                    className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                      settings.fpsLimit === 30
                        ? 'border-sky-400/80 bg-sky-500/20 text-sky-100'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span>30 FPS</span>
                    <span className="text-[10px] font-normal text-slate-400">Siêu mát / Tiết kiệm pin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFpsLimit(60)}
                    className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                      settings.fpsLimit === 60
                        ? 'border-emerald-400/80 bg-emerald-500/20 text-emerald-100'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span>60 FPS (Mặc định)</span>
                    <span className="text-[10px] font-normal text-slate-400">Mượt ổn định</span>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-950/65 p-3 flex flex-col justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Bộ đếm hiệu năng trên màn hình
                </p>
                <button
                  type="button"
                  onClick={toggleShowFps}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                    settings.showFps
                      ? 'border-emerald-400/75 bg-emerald-500/20 text-emerald-100'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>Hiển thị FPS ở góc màn hình</span>
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                      settings.showFps
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {settings.showFps ? 'ĐANG BẬT' : 'ĐANG TẮT'}
                  </span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-950/65 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Chế độ điều khiển
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'auto', label: 'Tự động', icon: Gamepad2 },
                    { id: 'pc', label: 'PC', icon: Monitor },
                    { id: 'mobile', label: 'Mobile', icon: Smartphone },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = settings.controlMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setControlMode(opt.id)}
                      className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? 'border-sky-400/75 bg-sky-500/20 text-sky-200'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-950/70 px-4 py-3">
          <button
            type="button"
            onClick={onReturnToMenu}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 px-3.5 py-2 text-xs font-bold text-slate-200 active:scale-95 transition cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Lưu &amp; Về Màn hình chính</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 px-5 py-2 text-xs sm:text-sm font-extrabold text-slate-950 active:scale-95 transition cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>Tiếp tục chơi</span>
          </button>
        </div>
      </div>
    </div>
  );
};

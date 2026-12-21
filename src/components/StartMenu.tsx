import React, { useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Gamepad2,
  Gauge,
  Monitor,
  Play,
  RotateCcw,
  Save,
  Smartphone,
  Snowflake,
  Sparkles,
  Users,
} from 'lucide-react';
import { getSaveSummary } from '../game/SaveManager';
import { useGameStore } from '../store/gameStore';
import { ControlMode, FpsLimitOption, GraphicsQuality } from '../types/game';

interface StartMenuProps {
  onContinue: () => void;
  onNewGame: () => void;
  onOpenLobby: () => void;
}

export const StartMenu: React.FC<StartMenuProps> = ({
  onContinue,
  onNewGame,
  onOpenLobby,
}) => {
  const settings = useGameStore((s) => s.settings);
  const mpRole = useGameStore((s) => s.mpRole);
  const mpRoomCode = useGameStore((s) => s.mpRoomCode);
  const mpMembers = useGameStore((s) => s.mpMembers);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const [confirmNewGame, setConfirmNewGame] = useState(false);

  const saveSummary = getSaveSummary();

  const setQuality = (quality: GraphicsQuality) => updateSettings({ quality });
  const setControlMode = (controlMode: ControlMode) => updateSettings({ controlMode });
  const setFpsLimit = (fpsLimit: FpsLimitOption) => updateSettings({ fpsLimit });

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto">
      <div className="relative w-full max-w-2xl rounded-3xl border border-white/15 bg-slate-900/85 shadow-2xl shadow-black/60 backdrop-blur-xl p-5 sm:p-7 text-slate-100 my-auto">
        {/* Tiêu đề game */}
        <div className="flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300 mb-2">
            <Compass className="w-3.5 h-3.5" />
            <span>Xây Căn Cứ Snap-Grid • 89 Loài Sinh Vật • 6 Quần Xã 3D</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight bg-gradient-to-r from-emerald-300 via-teal-200 to-amber-300 bg-clip-text text-transparent drop-shadow">
            ARK Pocket 3D
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-300 max-w-lg">
            Sinh tồn, chế tạo 50 cấp Engram, thuần hóa khủng long &amp; rồng, dựng căn cứ bắt lưới và lưu tiến trình mọi lúc.
          </p>
        </div>

        {/* Nút Tiếp tục chơi (nếu có Save) & Chơi mới */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {saveSummary ? (
            <>
              <button
                type="button"
                onClick={onContinue}
                className="group inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 active:scale-95 px-6 py-3 text-sm sm:text-base font-extrabold text-slate-950 shadow-lg shadow-emerald-900/50 transition cursor-pointer"
              >
                <Play className="w-5 h-5 fill-slate-950 transition-transform group-hover:translate-x-0.5 shrink-0" />
                <div className="text-left leading-tight">
                  <div>
                    Tiếp tục chơi (Ngày {saveSummary.dayCount} • Cấp {saveSummary.level})
                  </div>
                  <div className="text-[11px] font-bold text-slate-900/80">
                    {saveSummary.buildingCount} công trình • {saveSummary.tamedCount} thú đã thuần
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setConfirmNewGame(true)}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 hover:bg-white/20 active:scale-95 px-5 py-3 text-sm font-bold text-slate-100 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Chơi mới</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onNewGame}
              className="group inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 active:scale-95 px-8 py-3.5 text-base sm:text-lg font-bold text-slate-950 shadow-lg shadow-emerald-900/50 transition cursor-pointer"
            >
              <Play className="w-5 h-5 fill-slate-950 transition-transform group-hover:translate-x-0.5" />
              <span>Chơi Ngay</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenLobby}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-sky-400/65 bg-sky-500/20 hover:bg-sky-500/35 active:scale-95 px-5 py-3 text-sm sm:text-base font-extrabold text-sky-100 shadow-lg shadow-sky-950/40 transition cursor-pointer"
          >
            <Users className="w-5 h-5 text-sky-300" />
            <span>
              {mpRole !== 'solo' && mpRoomCode
                ? `Phòng ${mpRoomCode} (${mpMembers.length}/4)`
                : 'Chơi chung (Co-op)'}
            </span>
          </button>
        </div>

        {saveSummary && (
          <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-emerald-300/90">
            <Save className="w-3.5 h-3.5" />
            <span>Đã phát hiện bản lưu tự động trên thiết bị này</span>
          </div>
        )}

        {/* Cài đặt đồ họa & thiết bị */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Chọn chất lượng đồ họa */}
          <div className="rounded-2xl border border-white/10 bg-slate-950/55 p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Mức đồ họa &amp; Nhiệt độ máy
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => setQuality('low')}
                className={`flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 py-1.5 text-left text-xs font-medium transition cursor-pointer ${
                  settings.quality === 'low'
                    ? 'border-sky-400/75 bg-sky-500/20 text-sky-100'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Snowflake className="w-4 h-4 shrink-0 text-sky-300" />
                <div>
                  <div className="font-bold">❄️ Mát máy (30/60 FPS)</div>
                  <div className="text-[10px] text-slate-400">
                    Tắt bóng mềm (giữ Contact Shadow), tắt Bloom, tỉ lệ 1.0x, cỏ 40%
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setQuality('medium')}
                className={`flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 py-1.5 text-left text-xs font-medium transition cursor-pointer ${
                  settings.quality === 'medium'
                    ? 'border-emerald-400/75 bg-emerald-500/20 text-emerald-100'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Gauge className="w-4 h-4 shrink-0 text-emerald-300" />
                <div>
                  <div className="font-bold">⚖️ Cân bằng (Mặc định - 60 FPS)</div>
                  <div className="text-[10px] text-slate-400">
                    Bóng mềm giãn nhịp, bỏ qua EffectComposer, cỏ 60%
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setQuality('high')}
                className={`flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 py-1.5 text-left text-xs font-medium transition cursor-pointer ${
                  settings.quality === 'high'
                    ? 'border-amber-400/75 bg-amber-500/20 text-amber-100'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0 text-amber-300" />
                <div>
                  <div className="font-bold">✨ Đẹp tối đa</div>
                  <div className="text-[10px] text-slate-400">
                    Bloom 0.5x độ phân giải, bóng mềm toàn cảnh, hạt 100%
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Chọn chế độ điều khiển & Giới hạn FPS */}
          <div className="rounded-2xl border border-white/10 bg-slate-950/55 p-3.5 flex flex-col justify-between gap-2.5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Thiết bị điều khiển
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
                      className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-medium transition cursor-pointer ${
                        active
                          ? 'border-sky-400/70 bg-sky-500/20 text-sky-200'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Giới hạn FPS (Chống nóng máy)
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setFpsLimit(30)}
                  className={`min-h-[44px] rounded-xl border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    settings.fpsLimit === 30
                      ? 'border-sky-400/75 bg-sky-500/20 text-sky-100'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  30 FPS (Siêu mát)
                </button>
                <button
                  type="button"
                  onClick={() => setFpsLimit(60)}
                  className={`min-h-[44px] rounded-xl border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    settings.fpsLimit === 60
                      ? 'border-emerald-400/75 bg-emerald-500/20 text-emerald-100'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  60 FPS (Mặc định)
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Hướng dẫn điều khiển ngắn */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-300 mb-1.5">
              <Monitor className="w-3.5 h-3.5" />
              <span>Điều khiển trên PC</span>
            </div>
            <ul className="space-y-1 text-slate-300 leading-snug">
              <li>
                <span className="text-white font-semibold">WASD</span>: Di chuyển •{' '}
                <span className="text-white font-semibold">Shift</span>: Chạy •{' '}
                <span className="text-white font-semibold">Space</span>: Nhảy / Bay
              </li>
              <li>
                <span className="text-white font-semibold">Chuột trái</span>: Chặt / Đặt công trình •{' '}
                <span className="text-white font-semibold">R</span>: Xoay 90° / Đổi đạn
              </li>
              <li>
                <span className="text-white font-semibold">I/Tab</span>: Túi đồ •{' '}
                <span className="text-white font-semibold">M</span>: Bản đồ •{' '}
                <span className="text-white font-semibold">E</span>: Mở Cửa / Lửa trại / Rương •{' '}
                <span className="text-white font-semibold">ESC</span>: Cài đặt &amp; Lưu
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center gap-1.5 font-semibold text-sky-300 mb-1.5">
              <Smartphone className="w-3.5 h-3.5" />
              <span>Điều khiển trên Mobile</span>
            </div>
            <ul className="space-y-1 text-slate-300 leading-snug">
              <li>
                <span className="text-white font-semibold">Nửa trái</span>: Joystick ảo di chuyển 360°
              </li>
              <li>
                <span className="text-white font-semibold">Nửa phải</span>: Vuốt xoay camera mượt mà
              </li>
              <li>
                <span className="text-white font-semibold">Nút góc phải</span>: Đặt &amp; Xoay 90° công trình, Mở/Đóng cửa, Tương tác Lửa trại/Rương
              </li>
            </ul>
          </div>
        </div>

        {/* Hộp thoại xác nhận trước khi xóa Save cũ để Chơi mới */}
        {confirmNewGame && saveSummary && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-3xl border border-amber-400/40 bg-slate-900 p-5 shadow-2xl space-y-4 text-left">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300 shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Xác nhận tạo thế giới mới?
                  </h3>
                  <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                    Bắt đầu chơi mới sẽ <strong className="text-rose-300">xóa bản lưu hiện tại</strong>{' '}
                    (Ngày {saveSummary.dayCount} • Cấp {saveSummary.level}, {saveSummary.buildingCount} công trình, {saveSummary.tamedCount} thú đã thuần). Bạn có thể vào Cài đặt để xuất file JSON sao lưu trước.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmNewGame(false)}
                  className="min-h-[44px] rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 px-4 py-2 text-xs sm:text-sm font-bold text-slate-100 active:scale-95 transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmNewGame(false);
                    onNewGame();
                  }}
                  className="min-h-[44px] rounded-xl bg-rose-500 hover:bg-rose-400 px-4 py-2 text-xs sm:text-sm font-extrabold text-slate-950 active:scale-95 transition cursor-pointer"
                >
                  Xóa bản lưu &amp; Chơi mới
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

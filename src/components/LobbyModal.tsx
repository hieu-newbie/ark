import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  Check,
  Copy,
  Crown,
  Loader2,
  LogIn,
  LogOut,
  Play,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Sprout,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { ITEMS } from '../data/items';
import { loadFromLocalStorage } from '../game/SaveManager';
import {
  MAX_ROOM_PLAYERS,
  normalizeRoomCode,
  savePlayerName,
} from '../network/MultiplayerManager';
import { MAX_LEVEL, MAX_TAMED_DINOS, useGameStore } from '../store/gameStore';
import { CoopStartMode } from '../types/game';

interface LobbyModalProps {
  onClose: () => void;
  onHostRoom: (playerName: string, mode: CoopStartMode) => Promise<void>;
  onJoinRoom: (roomCode: string, playerName: string, mode: CoopStartMode) => Promise<void>;
  onLeaveRoom: () => void;
  onEnterWorld?: () => void;
}

export const LobbyModal: React.FC<LobbyModalProps> = ({
  onClose,
  onHostRoom,
  onJoinRoom,
  onLeaveRoom,
  onEnterWorld,
}) => {
  const screen = useGameStore((s) => s.screen);
  const mpRole = useGameStore((s) => s.mpRole);
  const mpStatus = useGameStore((s) => s.mpStatus);
  const mpRoomCode = useGameStore((s) => s.mpRoomCode);
  const mpError = useGameStore((s) => s.mpError);
  const mpMembers = useGameStore((s) => s.mpMembers);
  const mpPlayerName = useGameStore((s) => s.mpPlayerName);
  const isFreshCoopSession = useGameStore((s) => s.isFreshCoopSession);
  const liveLevel = useGameStore((s) => s.level);
  const liveItems = useGameStore((s) => s.items);
  const liveEquippedArmor = useGameStore((s) => s.equippedArmor);
  const liveTamedCount = useGameStore((s) => s.tamedDinoSummaries.length);
  const setMultiplayerState = useGameStore((s) => s.setMultiplayerState);

  // Tóm tắt dữ liệu nhân vật & đàn thú sắp mang theo khi vào Co-op
  const rosterPreview = useMemo(() => {
    const saved = loadFromLocalStorage();
    if (screen === 'playing') {
      const armorNames = [liveEquippedArmor.chest, liveEquippedArmor.legs]
        .filter(Boolean)
        .map((it) => ITEMS[it!.itemId]?.name)
        .filter(Boolean);
      const gearLabel =
        armorNames.length > 0
          ? armorNames.join(' + ')
          : `${liveItems.length} vật phẩm trong túi`;
      return {
        hasExistingData: liveLevel > 1 || liveTamedCount > 0 || liveItems.length > 0 || Boolean(saved),
        level: liveLevel,
        tamedCount: Math.min(MAX_TAMED_DINOS, liveTamedCount),
        gearLabel,
      };
    }

    if (saved) {
      const ownedSaved = saved.tamedDinos.filter((d) => !d.isUnclaimed);
      const armorNames = [saved.player.equippedArmor.chest, saved.player.equippedArmor.legs]
        .filter(Boolean)
        .map((it) => ITEMS[it!.itemId]?.name)
        .filter(Boolean);
      const gearLabel =
        armorNames.length > 0
          ? armorNames.join(' + ')
          : `${saved.player.items.length} vật phẩm trong túi`;
      return {
        hasExistingData: true,
        level: saved.player.level,
        tamedCount: Math.min(MAX_TAMED_DINOS, ownedSaved.length),
        gearLabel,
      };
    }

    return {
      hasExistingData: false,
      level: 1,
      tamedCount: 0,
      gearLabel: 'Chưa có trang bị (Nhân vật Lv 1)',
    };
  }, [screen, liveLevel, liveItems.length, liveEquippedArmor, liveTamedCount]);

  const [tab, setTab] = useState<'host' | 'join'>(mpRole === 'client' ? 'join' : 'host');
  const [coopMode, setCoopMode] = useState<CoopStartMode>(
    rosterPreview.hasExistingData ? 'bring_roster' : 'fresh_start'
  );
  const [nameInput, setNameInput] = useState(mpPlayerName);
  const [codeInput, setCodeInput] = useState(mpRoomCode ?? '');
  const [copied, setCopied] = useState(false);

  const isBusy = mpStatus === 'creating' || mpStatus === 'connecting';
  const isConnected = mpStatus === 'connected' && mpRole !== 'solo';

  const commitName = () => {
    const clean = savePlayerName(nameInput);
    setNameInput(clean);
    setMultiplayerState({ mpPlayerName: clean });
    return clean;
  };

  const handleHost = async () => {
    const cleanName = commitName();
    try {
      await onHostRoom(cleanName, coopMode);
    } catch {
      // Lỗi đã được hiển thị trong mpError
    }
  };

  const handleJoin = async () => {
    const cleanName = commitName();
    const cleanCode = normalizeRoomCode(codeInput);
    setCodeInput(cleanCode);
    try {
      await onJoinRoom(cleanCode, cleanName, coopMode);
    } catch {
      // Lỗi đã được hiển thị trong mpError
    }
  };

  const handleCopyCode = async () => {
    if (!mpRoomCode) return;
    try {
      await navigator.clipboard.writeText(mpRoomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback sao chép đơn giản nếu clipboard API bị hạn chế
      const ta = document.createElement('textarea');
      ta.value = mpRoomCode;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-2 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-xl max-h-[92vh] rounded-3xl border border-white/15 bg-slate-900/95 shadow-2xl overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/75 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-sky-400/50 bg-sky-500/20 text-sky-300 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                Chơi chung Co-op (PeerJS P2P)
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Kết nối trực tiếp qua mã phòng 6 ký tự • Tối đa {MAX_ROOM_PLAYERS} người chơi
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng sảnh chơi chung"
            className="flex min-w-[44px] min-h-[44px] h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 active:scale-95 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nội dung chính */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Ô nhập Tên hiển thị */}
          <div className="rounded-2xl border border-white/10 bg-slate-950/65 p-3.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Tên hiển thị của bạn
            </label>
            <input
              type="text"
              value={nameInput}
              maxLength={18}
              disabled={isConnected || isBusy}
              onChange={(e) => setNameInput(e.target.value)}
              onBlur={commitName}
              placeholder="Nhập tên nhân vật (VD: HùngARK)"
              className="w-full min-h-[44px] rounded-xl border border-white/15 bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none disabled:opacity-60 select-text"
            />
          </div>

          {/* Lựa chọn mang theo Đàn thú & Nhân vật hay Chơi lại từ đầu Lv 1 (hiện trước khi kết nối) */}
          {!isConnected && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Chọn chế độ nhân vật &amp; đàn thú khi vào Co-op
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Thẻ 1: Mang theo đàn thú & nhân vật */}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setCoopMode('bring_roster')}
                  className={`text-left rounded-2xl border p-3 transition cursor-pointer active:scale-[0.99] ${
                    coopMode === 'bring_roster'
                      ? 'border-emerald-400 bg-emerald-500/18 shadow-[0_0_16px_rgba(52,211,153,0.2)]'
                      : 'border-white/12 bg-slate-950/60 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs sm:text-sm font-extrabold text-emerald-200 leading-snug">
                      🦖 Mang theo đàn thú &amp; nhân vật của tôi
                    </div>
                    {rosterPreview.hasExistingData && (
                      <span className="rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 text-[9px] font-extrabold text-emerald-200 shrink-0">
                        Mặc định
                      </span>
                    )}
                  </div>
                  <div className="mt-2 space-y-1 text-[11px] text-slate-200">
                    <div className="flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>
                        Cấp <strong className="text-white">{rosterPreview.level}</strong> • Đàn thú:{' '}
                        <strong className="text-emerald-300">
                          {rosterPreview.tamedCount} / {MAX_TAMED_DINOS} con
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <Backpack className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">{rosterPreview.gearLabel}</span>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-400 leading-relaxed">
                    Giữ nguyên cấp độ, yên, túi đồ thú và triệu hồi vòng cung (chế độ Đứng yên) quanh bạn.
                  </p>
                </button>

                {/* Thẻ 2: Chơi lại từ đầu Lv 1 */}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setCoopMode('fresh_start')}
                  className={`text-left rounded-2xl border p-3 transition cursor-pointer active:scale-[0.99] ${
                    coopMode === 'fresh_start'
                      ? 'border-sky-400 bg-sky-500/18 shadow-[0_0_16px_rgba(56,189,248,0.2)]'
                      : 'border-white/12 bg-slate-950/60 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs sm:text-sm font-extrabold text-sky-200 leading-snug">
                      🌱 Chơi lại từ đầu (Nhân vật mới Lv 1)
                    </div>
                  </div>
                  <div className="mt-2 space-y-1 text-[11px] text-slate-200">
                    <div className="flex items-center gap-1.5">
                      <Sprout className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span>
                        Nhân vật mới <strong className="text-white">Cấp 1</strong> •{' '}
                        <strong className="text-sky-300">0 thú thuần</strong>
                      </span>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-400 leading-relaxed">
                    Bảo vệ tuyệt đối file lưu chơi đơn gốc (Auto-Save không ghi đè trừ khi bạn tự bấm lưu trong Cài đặt).
                  </p>
                </button>
              </div>
            </div>
          )}

          {isConnected && isFreshCoopSession && (
            <div className="flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-[11px] font-semibold text-sky-100">
              <Sprout className="w-4 h-4 text-sky-300 shrink-0" />
              <span>
                Đang chơi phiên Co-op mới từ Lv 1 — file lưu chơi đơn gốc của bạn đang được bảo vệ an toàn.
              </span>
            </div>
          )}

          {/* 2 Tab Tạo phòng / Vào phòng */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setTab('host');
                setMultiplayerState({ mpError: null });
              }}
              className={`flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                tab === 'host'
                  ? 'border-emerald-400/80 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>Tạo phòng (Host)</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setTab('join');
                setMultiplayerState({ mpError: null });
              }}
              className={`flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                tab === 'join'
                  ? 'border-sky-400/80 bg-sky-500/20 text-sky-200'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>Vào phòng (Client)</span>
            </button>
          </div>

          {/* TAB TẠO PHÒNG (HOST) */}
          {tab === 'host' && (
            <div className="rounded-2xl border border-emerald-400/30 bg-slate-950/65 p-4 space-y-3.5">
              {mpRole === 'host' && mpRoomCode && isConnected ? (
                <>
                  <div className="flex flex-col items-center text-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-3 py-0.5 text-[11px] font-bold text-emerald-200">
                      <Wifi className="w-3.5 h-3.5 animate-pulse" />
                      <span>Phòng Co-op đang mở • Gửi mã này cho bạn bè</span>
                    </span>

                    <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5">
                      <div
                        data-testid="room-code-display"
                        className="rounded-2xl border-2 border-emerald-400/75 bg-slate-900 px-5 py-2.5 font-mono text-2xl sm:text-3xl font-black tracking-[0.25em] text-emerald-300 shadow-inner select-text"
                      >
                        {mpRoomCode}
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className={`inline-flex min-h-[48px] items-center gap-2 rounded-2xl border px-4 py-2 text-xs sm:text-sm font-extrabold active:scale-95 transition cursor-pointer ${
                          copied
                            ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                            : 'border-emerald-400/60 bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-100'
                        }`}
                      >
                        {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>{copied ? 'Đã sao chép!' : 'Sao chép mã phòng'}</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    Máy của bạn sẽ làm <strong className="text-emerald-300">Chủ phòng (Host)</strong> — điều phối Ngày/Đêm, AI khủng long, công trình đã xây và hệ số Multiplier cho cả phòng (tối đa {MAX_ROOM_PLAYERS} người).
                  </p>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleHost}
                    className="w-full flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-60 px-5 py-3 text-sm sm:text-base font-extrabold text-slate-950 shadow-lg active:scale-95 transition cursor-pointer"
                  >
                    {mpStatus === 'creating' ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Đang tạo mã phòng...</span>
                      </>
                    ) : (
                      <>
                        <PlusCircle className="w-5 h-5" />
                        <span>Tạo phòng Co-op ngay</span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          )}

          {/* TAB VÀO PHÒNG (CLIENT) */}
          {tab === 'join' && (
            <div className="rounded-2xl border border-sky-400/30 bg-slate-950/65 p-4 space-y-3.5">
              {mpRole === 'client' && mpRoomCode && isConnected ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-sky-200">
                    <Wifi className="w-4 h-4 text-emerald-400 animate-pulse" />
                    <span>
                      Đã kết nối vào phòng{' '}
                      <strong className="font-mono text-emerald-300 tracking-wider">
                        {mpRoomCode}
                      </strong>
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                      Nhập mã phòng 6 ký tự từ Chủ phòng
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={codeInput}
                        maxLength={16}
                        disabled={isBusy}
                        onChange={(e) => setCodeInput(normalizeRoomCode(e.target.value))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !isBusy) {
                            void handleJoin();
                          }
                        }}
                        placeholder="VD: 7X92K4"
                        aria-label="Mã phòng 6 ký tự"
                        className="flex-1 min-h-[48px] rounded-2xl border border-white/15 bg-slate-900 px-4 py-2 font-mono text-lg font-black uppercase tracking-[0.22em] text-sky-200 placeholder-slate-600 focus:border-sky-400 focus:outline-none select-text"
                      />
                      <button
                        type="button"
                        disabled={isBusy || normalizeRoomCode(codeInput).length < 6}
                        onClick={handleJoin}
                        className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-emerald-500 hover:from-sky-400 hover:to-emerald-400 disabled:opacity-50 px-6 py-2.5 text-sm font-extrabold text-slate-950 active:scale-95 transition cursor-pointer shrink-0"
                      >
                        {mpStatus === 'connecting' ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Đang kết nối...</span>
                          </>
                        ) : (
                          <>
                            <LogIn className="w-4 h-4" />
                            <span>Tham gia</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {mpStatus === 'connecting' && (
                    <div className="flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-2.5 text-xs font-semibold text-sky-200">
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>
                        Đang kết nối P2P tới phòng <strong className="font-mono">{codeInput}</strong>... (tự động báo lỗi nếu quá 15 giây)
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Thông báo lỗi kèm nút Thử lại */}
          {mpError && (
            <div className="rounded-2xl border border-rose-400/50 bg-rose-950/55 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-rose-200">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{mpError}</span>
              </div>
              <button
                type="button"
                onClick={tab === 'host' ? handleHost : handleJoin}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-300/60 bg-rose-500/25 hover:bg-rose-500/35 px-4 py-2 text-xs font-extrabold text-rose-100 active:scale-95 transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Thử lại</span>
              </button>
            </div>
          )}

          {/* Danh sách thành viên đang trong phòng */}
          {isConnected && (
            <div className="rounded-2xl border border-white/10 bg-slate-950/65 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
                <span>
                  Thành viên trong phòng ({mpMembers.length}/{MAX_ROOM_PLAYERS})
                </span>
                <span className="text-emerald-300 normal-case font-semibold">
                  {mpRole === 'host' ? 'Bạn là Chủ phòng' : 'Bạn là Khách (Client)'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {mpMembers.map((m) => (
                  <div
                    key={m.peerId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 rounded-full shrink-0 border border-slate-950"
                        style={{ backgroundColor: m.colorHex }}
                      />
                      <span className="text-xs sm:text-sm font-bold text-white truncate">
                        {m.name}
                      </span>
                      <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200 tabular-nums shrink-0">
                        Lv {m.level ?? 1}/{MAX_LEVEL}
                      </span>
                    </div>
                    {m.isHost && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200 shrink-0">
                        <Crown className="w-3 h-3" />
                        Host
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-950/75 px-4 py-3">
          {isConnected ? (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-500/15 hover:bg-rose-500/25 px-3.5 py-2 text-xs font-bold text-rose-200 active:scale-95 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{mpRole === 'host' ? 'Đóng phòng Co-op' : 'Rời phòng'}</span>
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">
              STUN: Google Public ICE Servers
            </span>
          )}

          <div className="flex items-center gap-2">
            {isConnected && screen === 'menu' && onEnterWorld ? (
              <button
                type="button"
                onClick={onEnterWorld}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 px-5 py-2 text-xs sm:text-sm font-extrabold text-slate-950 active:scale-95 transition cursor-pointer"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                <span>Vào thế giới ngay</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 px-4 py-2 text-xs sm:text-sm font-bold text-white active:scale-95 transition cursor-pointer"
              >
                <span>{isConnected ? 'Tiếp tục chơi' : 'Đóng'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

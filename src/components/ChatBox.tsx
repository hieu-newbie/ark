import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';

interface ChatBoxProps {
  isMobileMode: boolean;
  isCompactMobile?: boolean;
  onSendChat: (text: string) => void;
}

const QUICK_CHATS = [
  'Lại đây giúp tôi!',
  'Có quái lớn!',
  'Đang thuần thú!',
  'Về căn cứ!',
];

export const ChatBox: React.FC<ChatBoxProps> = ({
  isMobileMode,
  isCompactMobile = false,
  onSendChat,
}) => {
  const chatMessages = useGameStore((s) => s.chatMessages);
  const isChatOpen = useGameStore((s) => s.isChatOpen);
  const setChatOpen = useGameStore((s) => s.setChatOpen);
  const mpRole = useGameStore((s) => s.mpRole);
  const mpRoomCode = useGameStore((s) => s.mpRoomCode);
  const isDead = useGameStore((s) => s.isDead);
  const isInventoryOpen = useGameStore((s) => s.isInventoryOpen);
  const isSettingsOpen = useGameStore((s) => s.isSettingsOpen);
  const isWorldMapOpen = useGameStore((s) => s.isWorldMapOpen);
  const isTamedDinosOpen = useGameStore((s) => s.isTamedDinosOpen);
  const isLobbyOpen = useGameStore((s) => s.isLobbyOpen);
  const activeDinoModalId = useGameStore((s) => s.activeDinoModalId);
  const activeStationId = useGameStore((s) => s.activeStationId);
  const activeBoatModalId = useGameStore((s) => s.activeBoatModalId);
  const activeSupplyDropId = useGameStore((s) => s.activeSupplyDropId);
  const activeObeliskId = useGameStore((s) => s.activeObeliskId);

  const [draft, setDraft] = useState('');
  const [recentActive, setRecentActive] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const compact = isMobileMode || isCompactMobile;

  const anyModalOpen =
    isDead ||
    isInventoryOpen ||
    isSettingsOpen ||
    isWorldMapOpen ||
    isTamedDinosOpen ||
    isLobbyOpen ||
    Boolean(activeDinoModalId) ||
    Boolean(activeStationId) ||
    Boolean(activeBoatModalId) ||
    Boolean(activeSupplyDropId) ||
    Boolean(activeObeliskId);

  useEffect(() => {
    if (chatMessages.length === 0) return;
    setRecentActive(true);
    const timer = window.setTimeout(() => setRecentActive(false), 8000);
    return () => window.clearTimeout(timer);
  }, [chatMessages.length]);

  useEffect(() => {
    if (isChatOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isChatOpen]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [chatMessages.length, isChatOpen]);

  if (anyModalOpen) return null;

  const submitMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      setChatOpen(false);
      return;
    }
    onSendChat(trimmed);
    setDraft('');
    setChatOpen(false);
  };

  const visibleMessages = isChatOpen ? chatMessages.slice(-14) : chatMessages.slice(-4);
  const dimmed = !isChatOpen && !recentActive;

  return (
    <div
      style={
        compact
          ? {
              left: 'calc(12px + env(safe-area-inset-left, 0px))',
              bottom: 'calc(144px + env(safe-area-inset-bottom, 0px))',
            }
          : {
              left: 'calc(12px + env(safe-area-inset-left, 0px))',
            }
      }
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className={`pointer-events-none fixed z-30 flex flex-col gap-1.5 transition-opacity duration-500 ${
        compact
          ? isChatOpen
            ? 'w-[250px]'
            : 'w-auto'
          : 'top-[112px] xl:top-[76px] w-[285px] sm:w-[310px]'
      } ${dimmed ? 'opacity-70 hover:opacity-100' : 'opacity-100'}`}
    >
      {/* Nút mở Chat nhanh: trên Mobile là nút tròn nhỏ gọn 34x34px phía trên Joystick, hoàn toàn tách rời bảng chỉ số */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        {compact ? (
          <button
            type="button"
            onClick={() => setChatOpen(!isChatOpen)}
            aria-label="Mở Chat nhanh"
            title="Mở Chat nhanh"
            className={`relative flex h-[34px] w-[34px] items-center justify-center rounded-full border shadow-lg backdrop-blur-md active:scale-95 transition cursor-pointer ${
              isChatOpen
                ? 'border-sky-400/90 bg-sky-950/90 text-sky-100'
                : 'border-white/20 bg-slate-950/80 text-sky-300 hover:bg-slate-900/90'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            {recentActive && !isChatOpen && (
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-950" />
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setChatOpen(!isChatOpen)}
            title="Mở khung Chat (Phím Enter)"
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold backdrop-blur-md active:scale-95 transition cursor-pointer ${
              isChatOpen
                ? 'border-sky-400/80 bg-sky-950/90 text-sky-100'
                : 'border-white/15 bg-slate-950/65 text-slate-200 hover:bg-slate-900/85'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-sky-300" />
            <span>Chat [Enter]</span>
            {mpRole !== 'solo' && mpRoomCode && (
              <span className="rounded bg-emerald-500/25 border border-emerald-400/40 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200">
                {mpRoomCode}
              </span>
            )}
          </button>
        )}

        {isChatOpen && (
          <button
            type="button"
            onClick={() => setChatOpen(false)}
            aria-label="Đóng khung chat"
            className={`flex items-center justify-center rounded-xl border border-white/15 bg-slate-950/85 text-slate-300 hover:bg-slate-900 active:scale-95 transition cursor-pointer ${
              compact ? 'h-[34px] w-[34px]' : 'min-w-[40px] min-h-[40px] h-10 w-10'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Danh sách tin nhắn (trên Mobile chỉ hiện khi đang mở hoặc vừa có tin mới) */}
      {visibleMessages.length > 0 && (!compact || isChatOpen || recentActive) && (
        <div
          ref={listRef}
          className={`rounded-2xl border border-white/15 bg-slate-950/82 backdrop-blur-md px-2.5 py-1.5 space-y-1 text-[11px] leading-snug ${
            compact ? 'max-w-[230px]' : ''
          } ${
            isChatOpen ? 'pointer-events-auto max-h-[120px] overflow-y-auto' : 'max-h-[82px] overflow-hidden'
          }`}
        >
          {visibleMessages.map((msg) => (
            <div key={msg.id} className="break-words">
              {msg.isSystem ? (
                <span className="italic text-amber-200/95">• {msg.text}</span>
              ) : (
                <>
                  <span
                    className="font-extrabold mr-1.5"
                    style={{ color: msg.colorHex ?? '#38bdf8' }}
                  >
                    {msg.senderName}:
                  </span>
                  <span className="text-slate-100">{msg.text}</span>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Ô nhập Chat & 4 câu chat nhanh (khi đang mở) */}
      {isChatOpen && (
        <div className="pointer-events-auto rounded-2xl border border-sky-400/40 bg-slate-950/90 backdrop-blur-xl p-2 space-y-2 shadow-2xl">
          <div className="flex flex-wrap gap-1">
            {QUICK_CHATS.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => submitMessage(phrase)}
                className="min-h-[34px] rounded-xl border border-white/15 bg-white/10 hover:bg-sky-500/25 hover:border-sky-400/50 px-2.5 py-1 text-[11px] font-semibold text-slate-100 active:scale-95 transition cursor-pointer"
              >
                {phrase}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitMessage(draft);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              ref={inputRef}
              type="text"
              value={draft}
              maxLength={140}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setChatOpen(false);
                }
              }}
              placeholder="Nhập tin nhắn rồi nhấn Enter..."
              aria-label="Nhập tin nhắn chat"
              className="flex-1 min-h-[44px] rounded-xl border border-white/15 bg-slate-900 px-3 py-1.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none select-text"
            />
            <button
              type="submit"
              aria-label="Gửi tin nhắn"
              className="flex min-w-[44px] min-h-[44px] h-11 w-11 items-center justify-center rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 active:scale-95 transition cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

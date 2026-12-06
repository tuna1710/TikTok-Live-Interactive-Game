import React, { useState } from 'react';
import { LiveConnectionStatus, LiveEventStats, SpecialEffectType } from '../types/game';
import { Radio, X, PlugZap, Loader2, Sparkles, MessageSquare, Gift, Heart, UserPlus, Play } from 'lucide-react';

interface TikTokLivePanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  liveStatus: LiveConnectionStatus;
  connectedChannel: string;
  liveError: string;
  liveStats: LiveEventStats;
  recentChannels: string[];
  onConnectLive: (channel: string) => void;
  onDisconnectLive: () => void;
  onSimulateEvent: (
    kind: 'chat' | 'follow' | 'like50' | 'gift20' | 'gift100',
    specificEffect?: SpecialEffectType
  ) => void;
}

export const TikTokLivePanelModal: React.FC<TikTokLivePanelModalProps> = ({
  isOpen,
  onClose,
  liveStatus,
  connectedChannel,
  liveError,
  liveStats,
  recentChannels,
  onConnectLive,
  onDisconnectLive,
  onSimulateEvent,
}) => {
  const [inputChannel, setInputChannel] = useState(connectedChannel || '');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (liveStatus === 'connected' || liveStatus === 'reconnecting') {
      onDisconnectLive();
      return;
    }
    if (!inputChannel.trim()) return;
    onConnectLive(inputChannel.trim());
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-[425px] bg-slate-950 border-2 border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-900/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-rose-600 to-amber-500 flex items-center justify-center text-white shadow-lg">
              <Radio className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white">
                Module Kết Nối TikTok Live
              </h2>
              <p className="text-xs text-slate-400">
                Kết nối trực tiếp không cần mật khẩu · Tự đồng bộ Chat, Tim, Follow &amp; Quà
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {/* Direct Connect Form */}
          <form onSubmit={handleSubmit} className="space-y-2.5">
            <label className="block text-xs font-bold text-slate-300">
              Nhập @username TikTok, link Live hoặc Room ID số:
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={inputChannel}
                onChange={(e) => setInputChannel(e.target.value)}
                disabled={liveStatus === 'connected' || liveStatus === 'connecting'}
                placeholder="Ví dụ: @ten_kenh_cua_ban hoặc 741234567890..."
                className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                disabled={liveStatus === 'connecting'}
                className={`px-4 py-2.5 rounded-xl font-black text-xs whitespace-nowrap transition-all active:scale-95 flex items-center gap-1.5 ${
                  liveStatus === 'connected' || liveStatus === 'reconnecting'
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                }`}
              >
                {liveStatus === 'connecting' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <PlugZap className="w-4 h-4" />
                )}
                <span>
                  {liveStatus === 'connecting'
                    ? 'Đang nối...'
                    : liveStatus === 'connected' || liveStatus === 'reconnecting'
                    ? 'Ngắt Kết Nối'
                    : 'Kết Nối Ngay'}
                </span>
              </button>
            </div>
          </form>

          {/* Status & Live Event Counters */}
          <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-400">Trạng thái luồng:</span>
              <span
                className={`font-black ${
                  liveStatus === 'connected'
                    ? 'text-emerald-400'
                    : liveStatus === 'connecting' || liveStatus === 'reconnecting'
                    ? 'text-amber-400'
                    : liveStatus === 'error'
                    ? 'text-rose-400'
                    : 'text-slate-300'
                }`}
              >
                {liveStatus === 'connected' && `🟢 Đang kết nối trực tiếp: @${connectedChannel}`}
                {liveStatus === 'connecting' && '🟡 Đang tìm Room ID & mở kết nối...'}
                {liveStatus === 'reconnecting' && '🟠 Mất sóng tạm thời, đang tự nối lại...'}
                {liveStatus === 'error' && '🔴 Kết nối thất bại'}
                {liveStatus === 'offline' && '⚪ Chế độ Tự Chơi (Chưa nối phòng Live)'}
              </span>
            </div>

            {liveError && (
              <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/50 text-xs text-rose-200">
                {liveError}
              </div>
            )}

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="p-2 rounded-xl bg-slate-950/80 border border-slate-800">
                <MessageSquare className="w-3.5 h-3.5 text-sky-400 mx-auto mb-1" />
                <div className="text-sm font-black text-white tabular-nums">{liveStats.chats}</div>
                <div className="text-[10px] text-slate-400">Chat</div>
              </div>
              <div className="p-2 rounded-xl bg-slate-950/80 border border-slate-800">
                <Gift className="w-3.5 h-3.5 text-amber-400 mx-auto mb-1" />
                <div className="text-sm font-black text-white tabular-nums">{liveStats.gifts}</div>
                <div className="text-[10px] text-slate-400">Quà</div>
              </div>
              <div className="p-2 rounded-xl bg-slate-950/80 border border-slate-800">
                <Heart className="w-3.5 h-3.5 text-pink-400 mx-auto mb-1" />
                <div className="text-sm font-black text-white tabular-nums">{liveStats.likes}</div>
                <div className="text-[10px] text-slate-400">Tim</div>
              </div>
              <div className="p-2 rounded-xl bg-slate-950/80 border border-slate-800">
                <UserPlus className="w-3.5 h-3.5 text-emerald-400 mx-auto mb-1" />
                <div className="text-sm font-black text-white tabular-nums">{liveStats.follows}</div>
                <div className="text-[10px] text-slate-400">Follow</div>
              </div>
            </div>
          </div>

          {/* Recent Channels */}
          {recentChannels.length > 0 && (
            <div>
              <div className="text-xs font-bold text-slate-400 mb-1.5">Kênh đã kết nối gần đây:</div>
              <div className="flex flex-wrap gap-1.5">
                {recentChannels.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => {
                      setInputChannel(ch);
                      onConnectLive(ch);
                    }}
                    className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300 border border-slate-700 transition-colors"
                  >
                    @{ch}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Gift & Event Rules + Interactive Stream Tester */}
          <div className="p-3 rounded-2xl bg-indigo-950/30 border border-indigo-500/30 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-black text-indigo-300">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Thử Nhanh Sự Kiện TikTok (Test Giọng Nói Sếp &amp; 5 Hiệu Ứng 20 Xu)</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onSimulateEvent('chat')}
                className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold flex items-center justify-center gap-1.5 active:scale-95"
              >
                <Play className="w-3 h-3 text-sky-400" />
                <span>Test Chat Ném</span>
              </button>
              <button
                type="button"
                onClick={() => onSimulateEvent('follow')}
                className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold flex items-center justify-center gap-1.5 active:scale-95"
              >
                <Play className="w-3 h-3 text-emerald-400" />
                <span>Test Follow</span>
              </button>
              <button
                type="button"
                onClick={() => onSimulateEvent('like50')}
                className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold flex items-center justify-center gap-1.5 active:scale-95"
              >
                <Play className="w-3 h-3 text-pink-400" />
                <span>Test +50 Tim</span>
              </button>
              <button
                type="button"
                onClick={() => onSimulateEvent('gift20', 'pigeon_storm')}
                className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 font-bold active:scale-95"
              >
                🕊️ Bão Bồ Câu
              </button>
              <button
                type="button"
                onClick={() => onSimulateEvent('gift20', 'ice_bucket')}
                className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300 font-bold active:scale-95"
              >
                🧊 Xô Nước Đá
              </button>
              <button
                type="button"
                onClick={() => onSimulateEvent('gift20', 'electric_fan')}
                className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-teal-300 font-bold active:scale-95"
              >
                🌀 Quạt Thổi Tóc
              </button>
              <button
                type="button"
                onClick={() => onSimulateEvent('gift20', 'tomato_barrage')}
                className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-rose-300 font-bold active:scale-95"
              >
                🍅 Mưa Cà Chua
              </button>
              <button
                type="button"
                onClick={() => onSimulateEvent('gift20', 'deadline_tornado')}
                className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-purple-300 font-bold active:scale-95"
              >
                🌪️ Lốc Xoáy KPI
              </button>
              <button
                type="button"
                onClick={() => onSimulateEvent('gift100')}
                className="px-2.5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 text-white font-black active:scale-95"
              >
                🚀 Quà 100 Xu
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

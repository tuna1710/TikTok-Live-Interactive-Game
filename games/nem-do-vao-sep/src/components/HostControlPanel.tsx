import React, { useState, useEffect } from 'react';
import {
  BossId,
  BossProfile,
  LiveConnectionStatus,
  LiveEventStats,
  SpecialEffectType,
  WeaponItem,
} from '../types/game';
import { BOSS_PROFILES } from '../utils/bosses';
import { WEAPONS } from '../utils/bossQuotes';
import {
  Radio,
  PlugZap,
  Loader2,
  Volume2,
  VolumeX,
  RotateCcw,
  User,
  Zap,
  Heart,
  Sparkles,
  BookOpen,
  Trophy,
  Trash2,
  EyeOff,
  Copy,
  Check,
  MessageSquare,
  Gift,
  UserPlus,
  Pause,
  Play,
  Plus,
  Swords,
  X,
  SlidersHorizontal,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';

interface HostControlPanelProps {
  boss: BossProfile;
  onSelectBoss: (bossId: BossId) => void;
  playerName: string;
  onChangePlayerName: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onResetGame: () => void;
  liveStatus: LiveConnectionStatus;
  connectedChannel: string;
  liveError: string;
  liveStats: LiveEventStats;
  recentChannels: string[];
  onConnectLive: (channel: string) => void;
  onDisconnectLive: () => void;
  onClearLiveError: () => void;
  selectedWeapon: WeaponItem;
  onSelectWeapon: (weapon: WeaponItem) => void;
  onManualThrow: () => void;
  isAutoSpam: boolean;
  onToggleAutoSpam: () => void;
  onTapHeart: (e: React.MouseEvent) => void;
  onTriggerSpecialEffect: (effect?: SpecialEffectType) => void;
  onSimulateEvent: (
    kind: 'chat' | 'follow' | 'like50' | 'gift20' | 'gift100',
    specificEffect?: SpecialEffectType
  ) => void;
  onOpenBlacklist: () => void;
  onClearBlacklist: () => void;
  onOpenLeaderboard: () => void;
  blacklistCount: number;
  // Voting controls when Boss is defeated
  isVotingOpen: boolean;
  voteCounts: Record<1 | 2 | 3 | 4, number>;
  voteSecondsLeft: number;
  isVotePaused: boolean;
  onToggleVotePause: () => void;
  onAddVoteTime: () => void;
  onSimulateVotes: () => void;
  onConfirmVoteWinner: () => void;
  onCastHostVote: (choice: 1 | 2 | 3 | 4) => void;
  // Pure Broadcast Mode toggle
  onHidePanelForBroadcast: () => void;
  isDrawer?: boolean;
  onCloseDrawer?: () => void;
}

export const HostControlPanel: React.FC<HostControlPanelProps> = ({
  boss,
  onSelectBoss,
  playerName,
  onChangePlayerName,
  isMuted,
  onToggleMute,
  onResetGame,
  liveStatus,
  connectedChannel,
  liveError,
  liveStats,
  recentChannels,
  onConnectLive,
  onDisconnectLive,
  onClearLiveError,
  selectedWeapon,
  onSelectWeapon,
  onManualThrow,
  isAutoSpam,
  onToggleAutoSpam,
  onTapHeart,
  onTriggerSpecialEffect,
  onSimulateEvent,
  onOpenBlacklist,
  onClearBlacklist,
  onOpenLeaderboard,
  blacklistCount,
  isVotingOpen,
  voteCounts,
  voteSecondsLeft,
  isVotePaused,
  onToggleVotePause,
  onAddVoteTime,
  onSimulateVotes,
  onConfirmVoteWinner,
  onCastHostVote,
  onHidePanelForBroadcast,
  isDrawer = false,
  onCloseDrawer,
}) => {
  const [channelInput, setChannelInput] = useState(connectedChannel || '');
  const [copiedObsLink, setCopiedObsLink] = useState(false);
  const [copiedSharedLink, setCopiedSharedLink] = useState(false);

  useEffect(() => {
    if (connectedChannel) {
      setChannelInput(connectedChannel);
    }
  }, [connectedChannel]);

  const handleSubmitConnect = (e: React.FormEvent) => {
    e.preventDefault();
    if (liveStatus === 'connected' || liveStatus === 'reconnecting') {
      onDisconnectLive();
      return;
    }
    if (!channelInput.trim()) return;
    onConnectLive(channelInput.trim());
  };

  const buildObsUrl = (useSharedHost = false) => {
    const url = new URL(window.location.href);
    if (useSharedHost && url.hostname.startsWith('ais-dev-')) {
      url.hostname = url.hostname.replace(/^ais-dev-/, 'ais-pre-');
    }
    url.searchParams.set('view', 'live');
    if (connectedChannel) {
      url.searchParams.set('channel', connectedChannel);
    }
    return url.toString();
  };

  const isPrivateDevPreview =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-');

  const obsLiveTabUrl = typeof window !== 'undefined' ? buildObsUrl(false) : '?view=live';

  const handleCopyObsLink = async () => {
    try {
      await navigator.clipboard.writeText(buildObsUrl(false));
      setCopiedObsLink(true);
      setTimeout(() => setCopiedObsLink(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopySharedObsLink = async () => {
    try {
      await navigator.clipboard.writeText(buildObsUrl(true));
      setCopiedSharedLink(true);
      setTimeout(() => setCopiedSharedLink(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="h-full flex flex-col bg-slate-900/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-black text-white truncate">Bảng Điều Khiển Riêng</h2>
            <p className="text-[11px] text-slate-400 truncate">
              Khán giả trên khung Live không thấy bảng này
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onHidePanelForBroadcast}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-bold flex items-center gap-1"
            title="Ẩn bảng điều khiển để chỉ hiện màn hình Live"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>Ẩn Bảng</span>
          </button>

          {isDrawer && onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Host Sections */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* 1. TikTok Live Connection */}
        <section className="space-y-2">
          <div className="flex items-center justify-between text-xs font-black text-slate-300">
            <span className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-rose-400" />
              <span>1. Kết Nối TikTok Live (Không Mật Khẩu)</span>
            </span>
            <span
              className={`text-[11px] font-bold ${
                liveStatus === 'connected'
                  ? 'text-emerald-400'
                  : liveStatus === 'error'
                  ? 'text-rose-400'
                  : 'text-slate-400'
              }`}
            >
              {liveStatus === 'connected'
                ? `@${connectedChannel}`
                : liveStatus === 'connecting'
                ? 'Đang nối...'
                : liveStatus === 'reconnecting'
                ? 'Thử lại...'
                : 'Chế độ tự chơi'}
            </span>
          </div>

          <form onSubmit={handleSubmitConnect} className="flex items-center gap-1.5">
            <input
              type="text"
              value={channelInput}
              onChange={(e) => setChannelInput(e.target.value)}
              disabled={liveStatus === 'connected' || liveStatus === 'connecting'}
              placeholder="Nhập @username hoặc Room ID..."
              className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={liveStatus === 'connecting'}
              className={`px-3 py-2 rounded-xl font-black text-xs whitespace-nowrap flex items-center gap-1 transition-all active:scale-95 ${
                liveStatus === 'connected' || liveStatus === 'reconnecting'
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              {liveStatus === 'connecting' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <PlugZap className="w-3.5 h-3.5" />
              )}
              <span>
                {liveStatus === 'connected' || liveStatus === 'reconnecting' ? 'Ngắt Live' : 'Vào Live'}
              </span>
            </button>
          </form>

          {liveError && (
            <div className="p-2 rounded-xl bg-rose-950/70 border border-rose-500/60 text-[11px] text-rose-200 flex items-start justify-between gap-2">
              <span>{liveError}</span>
              <button type="button" onClick={onClearLiveError} className="text-rose-300 hover:text-white shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {recentChannels.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {recentChannels.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => {
                    setChannelInput(ch);
                    onConnectLive(ch);
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-[11px] font-bold text-amber-300 border border-slate-800"
                >
                  @{ch}
                </button>
              ))}
            </div>
          )}

          {/* Live Counters */}
          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="p-1.5 rounded-xl bg-slate-950 border border-slate-800">
              <MessageSquare className="w-3 h-3 text-sky-400 mx-auto mb-0.5" />
              <div className="text-xs font-black tabular-nums">{liveStats.chats}</div>
              <div className="text-[9px] text-slate-400">Chat</div>
            </div>
            <div className="p-1.5 rounded-xl bg-slate-950 border border-slate-800">
              <Gift className="w-3 h-3 text-amber-400 mx-auto mb-0.5" />
              <div className="text-xs font-black tabular-nums">{liveStats.gifts}</div>
              <div className="text-[9px] text-slate-400">Quà</div>
            </div>
            <div className="p-1.5 rounded-xl bg-slate-950 border border-slate-800">
              <Heart className="w-3 h-3 text-pink-400 mx-auto mb-0.5" />
              <div className="text-xs font-black tabular-nums">{liveStats.likes}</div>
              <div className="text-[9px] text-slate-400">Tim</div>
            </div>
            <div className="p-1.5 rounded-xl bg-slate-950 border border-slate-800">
              <UserPlus className="w-3 h-3 text-emerald-400 mx-auto mb-0.5" />
              <div className="text-xs font-black tabular-nums">{liveStats.follows}</div>
              <div className="text-[9px] text-slate-400">Follow</div>
            </div>
          </div>
        </section>

        {/* 2. Active Audience 1-2-3-4 Voting Controls (Shown prominently when Boss is defeated) */}
        {isVotingOpen && (
          <section className="p-3 rounded-2xl bg-indigo-950/60 border border-indigo-400/60 space-y-2">
            <div className="flex items-center justify-between text-xs font-black text-amber-300">
              <span>🗳️ Điều Khiển Bình Chọn ({voteSecondsLeft}s)</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleVotePause}
                  className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white border border-slate-700"
                  title={isVotePaused ? 'Tiếp tục' : 'Tạm dừng'}
                >
                  {isVotePaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={onAddVoteTime}
                  className="px-1.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 border border-slate-700 text-[10px] font-black flex items-center"
                >
                  <Plus className="w-3 h-3" />
                  10s
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {([1, 2, 3, 4] as const).map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => onCastHostVote(num)}
                  className="py-1.5 rounded-xl bg-slate-900 hover:bg-amber-500 hover:text-slate-950 border border-slate-700 text-xs font-black tabular-nums transition-colors"
                >
                  #{num} ({voteCounts[num]})
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onSimulateVotes}
                className="py-1.5 px-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold"
              >
                🎲 Thử 5 Vote
              </button>
              <button
                type="button"
                onClick={onConfirmVoteWinner}
                className="py-1.5 px-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black flex items-center justify-center gap-1"
              >
                <Swords className="w-3.5 h-3.5" />
                <span>Chốt Sếp Ngay</span>
              </button>
            </div>
          </section>
        )}

        {/* 3. Boss Selection & Streamer Settings */}
        <section className="space-y-2 pt-2 border-t border-slate-800">
          <div className="text-xs font-black text-slate-300">2. Chọn Sếp &amp; Cài Đặt Nhanh</div>

          <div className="grid grid-cols-2 gap-1.5">
            {BOSS_PROFILES.map((b, idx) => {
              const isActive = b.id === boss.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBoss(b.id)}
                  className={`p-2 rounded-xl border text-left transition-all text-xs flex items-center gap-2 ${
                    isActive
                      ? 'bg-amber-500/20 border-amber-400 text-white'
                      : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-300'
                  }`}
                >
                  <span className="text-lg shrink-0">{b.emoji}</span>
                  <div className="min-w-0">
                    <div className="font-black truncate text-[11px]">
                      {idx + 1}. {b.shortName}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{b.fullName}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={onToggleMute}
              className={`py-2 px-2 rounded-xl border font-bold flex items-center justify-center gap-1 ${
                isMuted
                  ? 'bg-slate-950 text-slate-400 border-slate-800'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
              }`}
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{isMuted ? 'Đã Tắt' : 'Âm Thanh'}</span>
            </button>

            <button
              type="button"
              onClick={onResetGame}
              className="py-2 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-200 font-bold flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Hồi Máu</span>
            </button>

            <button
              type="button"
              onClick={onChangePlayerName}
              className="py-2 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-200 font-bold flex items-center justify-center gap-1 truncate"
              title={`Tên hiện tại: ${playerName}`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Đổi Tên</span>
            </button>
          </div>
        </section>

        {/* 4. Host Weapons & Quick Actions */}
        <section className="space-y-2 pt-2 border-t border-slate-800">
          <div className="flex items-center justify-between text-xs font-black text-slate-300">
            <span>3. Vũ Khí &amp; Tương Tác Nhanh</span>
            <button
              type="button"
              onClick={onManualThrow}
              className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black"
            >
              Ném {selectedWeapon.emoji}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {WEAPONS.map((weapon) => {
              const isSelected = selectedWeapon.id === weapon.id;
              return (
                <button
                  key={weapon.id}
                  type="button"
                  onClick={() => onSelectWeapon(weapon)}
                  className={`p-1.5 rounded-xl border text-center transition-all ${
                    isSelected
                      ? 'bg-amber-500/20 border-amber-400 text-white'
                      : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="text-lg leading-none">{weapon.emoji}</div>
                  <div className="text-[9px] font-bold truncate mt-1">{weapon.name}</div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => onTriggerSpecialEffect()}
              className="py-2 px-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-bold flex items-center justify-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Quà 20 Xu</span>
            </button>

            <button
              type="button"
              onClick={onToggleAutoSpam}
              className={`py-2 px-2 rounded-xl border font-bold flex items-center justify-center gap-1 ${
                isAutoSpam
                  ? 'bg-rose-600 text-white border-rose-400 animate-pulse'
                  : 'bg-slate-950 hover:bg-slate-800 text-slate-200 border-slate-800'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>{isAutoSpam ? 'Dừng Ném' : 'Cả Phòng'}</span>
            </button>

            <button
              type="button"
              onClick={onTapHeart}
              className="py-2 px-2 rounded-xl bg-gradient-to-r from-pink-600 to-rose-500 text-white font-bold flex items-center justify-center gap-1"
            >
              <Heart className="w-3.5 h-3.5 fill-white" />
              <span>Thả Tim</span>
            </button>
          </div>
        </section>

        {/* 5. Test Simulator Buttons (Private to Host) */}
        <section className="space-y-2 pt-2 border-t border-slate-800">
          <div className="text-xs font-black text-slate-300">4. Test Sự Kiện &amp; 5 Hiệu Ứng Quà</div>
          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => onSimulateEvent('chat')}
              className="py-1.5 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-sky-300 font-bold"
            >
              💬 Test Chat
            </button>
            <button
              type="button"
              onClick={() => onSimulateEvent('follow')}
              className="py-1.5 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-emerald-300 font-bold"
            >
              ➕ Follow
            </button>
            <button
              type="button"
              onClick={() => onSimulateEvent('like50')}
              className="py-1.5 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-pink-300 font-bold"
            >
              ❤️ +50 Tim
            </button>
            <button
              type="button"
              onClick={() => onSimulateEvent('gift20', 'pigeon_storm')}
              className="py-1.5 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-amber-300 font-bold"
            >
              🕊️ Bồ Câu
            </button>
            <button
              type="button"
              onClick={() => onSimulateEvent('gift20', 'ice_bucket')}
              className="py-1.5 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-sky-300 font-bold"
            >
              🧊 Nước Đá
            </button>
            <button
              type="button"
              onClick={() => onSimulateEvent('gift20', 'electric_fan')}
              className="py-1.5 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-teal-300 font-bold"
            >
              🌀 Quạt Gió
            </button>
            <button
              type="button"
              onClick={() => onSimulateEvent('gift20', 'tomato_barrage')}
              className="py-1.5 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-rose-300 font-bold"
            >
              🍅 Cà Chua
            </button>
            <button
              type="button"
              onClick={() => onSimulateEvent('gift20', 'deadline_tornado')}
              className="py-1.5 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-purple-300 font-bold"
            >
              🌪️ Lốc KPI
            </button>
            <button
              type="button"
              onClick={() => onSimulateEvent('gift100')}
              className="py-1.5 px-2 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 text-white font-black"
            >
              🚀 100 Xu
            </button>
          </div>
        </section>

        {/* 6. Blacklist, Leaderboard & OBS Pure-Live Link */}
        <section className="space-y-2 pt-2 border-t border-slate-800">
          <div className="text-xs font-black text-slate-300">5. Quản Lý Sổ &amp; Link OBS Dọc</div>
          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={onOpenBlacklist}
              className="py-2 px-2 rounded-xl bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-red-200 font-bold flex items-center justify-center gap-1"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Sổ ({blacklistCount})</span>
            </button>
            <button
              type="button"
              onClick={onClearBlacklist}
              className="py-2 px-2 rounded-xl bg-slate-950 hover:bg-red-950/60 border border-slate-800 text-slate-300 font-bold flex items-center justify-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xé Sổ</span>
            </button>
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="py-2 px-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-amber-300 font-bold flex items-center justify-center gap-1"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>BXH Full</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleCopyObsLink}
              className="py-2 px-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 flex items-center justify-center gap-1.5"
            >
              {copiedObsLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-emerald-300 truncate">Đã copy Link</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="truncate">Copy Link OBS</span>
                </>
              )}
            </button>

            <a
              href={obsLiveTabUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2 px-2.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-[11px] font-bold text-sky-200 flex items-center justify-center gap-1.5"
              title="Mở khung Live sạch trên Chrome để quay bằng Window Capture"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Mở Tab Live Sạch</span>
            </a>
          </div>

          {isPrivateDevPreview && (
            <div className="p-2.5 rounded-xl bg-amber-950/50 border border-amber-500/40 text-[11px] text-amber-100 space-y-1.5 leading-snug">
              <div className="flex items-center gap-1.5 font-black text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Lưu ý khi dán Link vào TikTok LIVE Studio</span>
              </div>
              <p className="text-amber-100/90">
                Link preview <code className="text-amber-300">ais-dev</code> khóa theo Google Account nên TikTok Studio sẽ bắt đăng nhập. Hãy chọn 1 trong 2 cách:
              </p>
              <ul className="list-disc pl-4 space-y-0.5 text-amber-100/90">
                <li>
                  <strong>Nhanh nhất:</strong> Bấm <em>Mở Tab Live Sạch</em> (hoặc <em>Ẩn Bảng</em>), rồi trong TikTok Studio chọn <strong>Add source → Window Capture</strong> quay cửa sổ Chrome đó.
                </li>
                <li>
                  <strong>Dùng Link trực tiếp:</strong> Bấm <strong>Share / Deploy</strong> trên AI Studio (hoặc chạy trên máy / GitHub Codespaces công khai).
                </li>
              </ul>
              <button
                type="button"
                onClick={handleCopySharedObsLink}
                className="w-full py-1.5 px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-bold flex items-center justify-center gap-1.5"
              >
                {copiedSharedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Đã copy Link Shared (ais-pre)</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link Shared (ais-pre) sau khi Share</span>
                  </>
                )}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

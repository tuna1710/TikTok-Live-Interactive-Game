import React from 'react';
import { BossPhase, BossProfile, LiveConnectionStatus } from '../types/game';
import { Heart, Flame } from 'lucide-react';

interface TikTokLiveHeaderProps {
  boss: BossProfile;
  currentHp: number;
  maxHp: number;
  phase: BossPhase;
  viewers: number;
  likes: number;
  likeRoundProgress: number;
  topLikerLabel: string;
  comboCount: number;
  comboMultiplier: number;
  liveStatus: LiveConnectionStatus;
  connectedChannel: string;
}

export const TikTokLiveHeader: React.FC<TikTokLiveHeaderProps> = ({
  boss,
  currentHp,
  maxHp,
  phase,
  viewers,
  likes,
  likeRoundProgress,
  topLikerLabel,
  comboCount,
  comboMultiplier,
  liveStatus,
  connectedChannel,
}) => {
  const hpPercent = Math.max(0, Math.min(100, (currentHp / maxHp) * 100));

  const getHpBarGradient = () => {
    if (hpPercent > 75) return 'from-emerald-500 to-green-600';
    if (hpPercent > 45) return 'from-amber-400 to-yellow-600';
    if (hpPercent > 20) return 'from-orange-500 to-red-600';
    return 'from-rose-600 to-red-800 animate-pulse';
  };

  return (
    <header className="relative w-full px-2.5 pt-2 pb-1 z-30 shrink-0 space-y-1.5">
      {/* Row 1: Clean Broadcast Host Identity & Live Combo */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 bg-slate-900/90 backdrop-blur-md px-2.5 py-1 rounded-full border border-slate-700/80 shadow-md min-w-0">
          <div className="relative shrink-0">
            <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-amber-500 to-red-500 flex items-center justify-center text-sm shadow">
              {boss.emoji}
            </div>
            <span
              className={`absolute -bottom-1 -right-1 px-1 text-[7px] font-black text-white rounded-full uppercase tracking-tighter ${
                liveStatus === 'connected' ? 'bg-emerald-600' : 'bg-red-600'
              }`}
            >
              LIVE
            </span>
          </div>

          <div className="flex flex-col min-w-0">
            <span className="text-[11px] font-black text-white truncate max-w-[165px]">
              {liveStatus === 'connected' ? `@${connectedChannel}` : 'Đại Chiến Văn Phòng'}
            </span>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-medium">
              <span className="tabular-nums">👁️ {viewers.toLocaleString('vi-VN')}</span>
              <span>·</span>
              <span className="tabular-nums flex items-center gap-0.5 text-pink-400">
                <Heart className="w-2.5 h-2.5 fill-pink-400" />
                {likes.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>
        </div>

        {/* Live Combo Power Indicator */}
        <div
          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black shrink-0 transition-all ${
            comboCount > 20
              ? 'bg-gradient-to-r from-red-600 via-orange-500 to-amber-500 text-white shadow-lg animate-flame'
              : comboCount > 5
              ? 'bg-amber-500 text-slate-950 shadow-md'
              : 'bg-slate-900/90 text-slate-300 border border-slate-700/80'
          }`}
        >
          <Flame className="w-3.5 h-3.5 shrink-0" />
          <span className="tabular-nums whitespace-nowrap">
            COMBO x{comboCount} (+{Math.round((comboMultiplier - 1) * 100)}%)
          </span>
        </div>
      </div>

      {/* Row 2: Boss Health Bar + 100-Like Pigeon Storm Tracker */}
      <div className="bg-slate-950/85 backdrop-blur-md border border-slate-800/90 rounded-xl px-2.5 py-2 shadow-xl space-y-1.5">
        <div className="flex items-center justify-between text-[11px] gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-black text-slate-100 truncate">
              {boss.emoji} {boss.shortName} · {boss.fullName}
            </span>
            <span className="text-[9px] px-1.5 py-0.5 rounded font-bold bg-slate-800 text-amber-300 shrink-0">
              {phase === 'SMUG' && 'Kiêu Ngạo'}
              {phase === 'ANGRY' && 'Trừ KPI'}
              {phase === 'PANIC' && 'Hoảng Loạn'}
              {phase === 'CRYING' && 'Khóc Van'}
              {phase === 'DEFEATED' && 'Gục Ngã'}
            </span>
          </div>

          <div className="font-mono text-[11px] font-black text-amber-400 tabular-nums shrink-0">
            {currentHp.toLocaleString('vi-VN')} / {maxHp.toLocaleString('vi-VN')}
            <span className="text-slate-400 ml-1">({hpPercent.toFixed(0)}%)</span>
          </div>
        </div>

        {/* HP Progress Track */}
        <div className="relative w-full h-3 bg-slate-900 rounded-full overflow-hidden border border-slate-700 shadow-inner">
          <div
            className={`h-full bg-gradient-to-r ${getHpBarGradient()} transition-all duration-200 rounded-full shadow-lg relative`}
            style={{ width: `${hpPercent}%` }}
          >
            <div className="absolute inset-x-0 top-0 h-1 bg-white/30 rounded-t-full" />
          </div>
        </div>

        {/* 100-Like Cycle Tracker */}
        <div className="flex items-center justify-between text-[10px] text-slate-400 gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <span className="text-pink-400 font-bold shrink-0">🕊️ Chu kỳ 100 Tim:</span>
            <span className="font-mono font-black text-pink-300 tabular-nums shrink-0">
              {likeRoundProgress}/100
            </span>
            {topLikerLabel && (
              <span className="text-amber-300 font-semibold truncate">· Top: {topLikerLabel}</span>
            )}
          </div>
          <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden shrink-0">
            <div
              className="h-full bg-gradient-to-r from-pink-500 to-rose-400 transition-all duration-200"
              style={{ width: `${Math.min(100, likeRoundProgress)}%` }}
            />
          </div>
        </div>
      </div>
    </header>
  );
};

import React from 'react';
import { WeaponItem } from '../types/game';
import { WEAPONS } from '../utils/bossQuotes';
import { BookOpen, Trophy, Flame, Zap, Heart, Sparkles } from 'lucide-react';

interface TikTokToolbarProps {
  selectedWeapon: WeaponItem;
  onSelectWeapon: (weapon: WeaponItem) => void;
  comboCount: number;
  comboMultiplier: number;
  isAutoSpam: boolean;
  onToggleAutoSpam: () => void;
  onTapHeart: (e: React.MouseEvent) => void;
  onTriggerSpecialEffect: () => void;
  onOpenBlacklist: () => void;
  onOpenLeaderboard: () => void;
}

export const TikTokToolbar: React.FC<TikTokToolbarProps> = ({
  selectedWeapon,
  onSelectWeapon,
  comboCount,
  comboMultiplier,
  isAutoSpam,
  onToggleAutoSpam,
  onTapHeart,
  onTriggerSpecialEffect,
  onOpenBlacklist,
  onOpenLeaderboard,
}) => {
  return (
    <div className="relative w-full px-2.5 pb-2 z-20 shrink-0">
      {/* Compact Combo & Shortcuts Row */}
      <div className="flex items-center justify-between mb-1.5 gap-1.5">
        <div
          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black transition-all truncate ${
            comboCount > 20
              ? 'bg-gradient-to-r from-red-600 via-orange-500 to-amber-500 text-white shadow-lg animate-flame'
              : comboCount > 5
              ? 'bg-amber-500 text-slate-900 shadow-md'
              : 'bg-slate-800 text-slate-300'
          }`}
        >
          <Flame className="w-3.5 h-3.5 shrink-0" />
          <span className="tabular-nums whitespace-nowrap">
            x{comboCount} (+{Math.round((comboMultiplier - 1) * 100)}%)
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onOpenBlacklist}
            className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-red-600/90 hover:bg-red-600 text-white text-[11px] font-bold shadow-md transition-all active:scale-95 border border-red-400 whitespace-nowrap"
            title="Xem Sổ Thù Vặt Của Sếp"
          >
            <BookOpen className="w-3 h-3" />
            <span>Sổ Thù Vặt</span>
          </button>

          <button
            onClick={onOpenLeaderboard}
            className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-500/90 hover:bg-amber-500 text-slate-950 text-[11px] font-black shadow-md transition-all active:scale-95 border border-amber-300 whitespace-nowrap"
            title="Xem Bảng Xếp Hạng Phá Phách"
          >
            <Trophy className="w-3 h-3" />
            <span>BXH</span>
          </button>
        </div>
      </div>

      {/* Main Weapons Selector Dock */}
      <div className="bg-slate-950/90 backdrop-blur-md border border-slate-800/90 rounded-2xl p-1.5 shadow-2xl">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {WEAPONS.map((weapon) => {
            const isSelected = selectedWeapon.id === weapon.id;
            return (
              <button
                key={weapon.id}
                onClick={() => onSelectWeapon(weapon)}
                className={`relative flex flex-col items-center justify-between p-1.5 rounded-xl transition-all shrink-0 min-w-[64px] h-[62px] border ${
                  isSelected
                    ? 'bg-gradient-to-b from-amber-500/20 to-red-500/30 border-amber-400 ring-1 ring-amber-400/60 shadow-lg'
                    : 'bg-slate-900/60 hover:bg-slate-800/80 border-slate-700/60 text-slate-300'
                }`}
              >
                <span className="text-xl filter drop-shadow-md leading-none mt-0.5">
                  {weapon.emoji}
                </span>

                <div className="text-center w-full">
                  <span className="block text-[10px] font-bold truncate leading-tight">
                    {weapon.name}
                  </span>
                  <span className="block text-[9px] font-extrabold text-amber-400 tabular-nums">
                    +{Math.round(weapon.damage * comboMultiplier)}
                  </span>
                </div>

                {isSelected && (
                  <div className="absolute -top-1 -right-1 w-2 h-2 bg-amber-400 rounded-full animate-ping" />
                )}
              </button>
            );
          })}
        </div>

        {/* 3 Single-Row Vertical Action Controls */}
        <div className="mt-1.5 pt-1.5 border-t border-slate-800 grid grid-cols-3 gap-1.5 text-[11px]">
          <button
            onClick={onTriggerSpecialEffect}
            className="flex items-center justify-center gap-1 px-2 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white font-extrabold shadow-lg transition-transform active:scale-95 border border-fuchsia-400 whitespace-nowrap"
            title="Kích hoạt ngẫu nhiên 1 trong 5 hiệu ứng Tầng 3 (Quà 20 xu)"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>Quà 20 Xu</span>
          </button>

          <button
            onClick={onToggleAutoSpam}
            className={`flex items-center justify-center gap-1 px-2 py-2 rounded-xl font-bold transition-all active:scale-95 shadow-md border whitespace-nowrap ${
              isAutoSpam
                ? 'bg-rose-600 text-white border-rose-400 animate-pulse'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600'
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{isAutoSpam ? 'Đang Ném!' : 'Cả Phòng'}</span>
          </button>

          <button
            onClick={onTapHeart}
            className="flex items-center justify-center gap-1 px-2 py-2 rounded-xl bg-gradient-to-r from-pink-600 to-rose-500 hover:from-pink-500 hover:to-rose-400 text-white font-extrabold shadow-lg transition-transform active:scale-95 border border-pink-400 whitespace-nowrap"
          >
            <Heart className="w-3.5 h-3.5 fill-white shrink-0" />
            <span>Thả Tim</span>
          </button>
        </div>
      </div>
    </div>
  );
};

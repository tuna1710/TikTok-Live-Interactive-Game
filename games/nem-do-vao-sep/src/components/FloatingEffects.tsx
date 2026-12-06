import React from 'react';
import { Projectile, SplatEffect, FloatingDamage, FloatingHeart } from '../types/game';

interface FloatingEffectsProps {
  projectiles: Projectile[];
  splats: SplatEffect[];
  damages: FloatingDamage[];
  hearts: FloatingHeart[];
}

export const FloatingEffects: React.FC<FloatingEffectsProps> = ({
  projectiles,
  splats,
  damages,
  hearts,
}) => {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-25">
      {/* Active Flying Projectiles */}
      {projectiles.map((p) => {
        return (
          <div
            key={p.id}
            className="absolute transform -translate-x-1/2 -translate-y-1/2 will-change-transform"
            style={{
              left: `${p.currentX}px`,
              top: `${p.currentY}px`,
              transform: `translate(-50%, -50%) rotate(${p.rotation}deg) scale(${p.scale})`,
            }}
          >
            <div className="text-3xl sm:text-4xl filter drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)]">
              {p.emoji}
            </div>
            {p.isCrit && (
              <span className="absolute -top-2 -right-4 px-1 py-0.2 bg-red-600 text-white text-[9px] font-black rounded uppercase shadow">
                CRIT!
              </span>
            )}
          </div>
        );
      })}

      {/* Hit Splats on Boss Area */}
      {splats.map((s) => {
        return (
          <div
            key={s.id}
            className="absolute transform -translate-x-1/2 -translate-y-1/2 transition-opacity duration-500"
            style={{
              left: `${s.x}px`,
              top: `${s.y}px`,
              opacity: s.alpha,
            }}
          >
            {s.type === 'tea' && (
              <div
                className="rounded-full bg-amber-600/70 border border-amber-800 blur-[0.5px]"
                style={{ width: `${s.size}px`, height: `${s.size}px` }}
              />
            )}
            {s.type === 'cake' && (
              <div
                className="rounded-full bg-pink-200/90 border border-pink-400 shadow-md"
                style={{ width: `${s.size}px`, height: `${s.size * 0.8}px` }}
              />
            )}
            {s.type === 'durian' && (
              <div className="text-2xl filter drop-shadow">💥</div>
            )}
            {s.type === 'keyboard' && (
              <div className="text-sm font-mono font-bold text-sky-400 bg-slate-900 px-1 py-0.5 rounded border border-sky-400">
                [ESC]
              </div>
            )}
            {s.type === 'paper' && (
              <div className="text-sm font-bold text-slate-200 bg-white/80 text-slate-900 px-1 rounded shadow">
                KPI
              </div>
            )}
            {s.type === 'slipper' && (
              <div className="text-2xl font-black text-amber-400 filter drop-shadow">
                💥
              </div>
            )}
            {s.type === 'glove' && (
              <div className="text-3xl filter drop-shadow animate-ping">
                ⭐
              </div>
            )}
          </div>
        );
      })}

      {/* Floating Damage Numbers */}
      {damages.map((d) => (
        <div
          key={d.id}
          className="absolute transform -translate-x-1/2 animate-damage-pop font-black text-center whitespace-nowrap"
          style={{
            left: `${d.x}px`,
            top: `${d.y}px`,
          }}
        >
          <div
            className={`font-black ${
              d.isCrit
                ? 'text-2xl sm:text-3xl text-rose-500 stroke-red-950 filter drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]'
                : 'text-lg sm:text-xl text-amber-400 filter drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]'
            }`}
          >
            {d.isCrit ? `🔥 CRIT +${d.damage}!` : `+${d.damage}`}
          </div>
        </div>
      ))}

      {/* TikTok Floating Hearts Stream */}
      {hearts.map((h) => (
        <div
          key={h.id}
          className="absolute transform -translate-x-1/2 pointer-events-none"
          style={{
            left: `${h.x}px`,
            top: `${h.y}px`,
            animation: 'float-up-heart 1.2s cubic-bezier(0.16, 1, 0.3, 1) forwards',
          }}
        >
          <span className="text-2xl filter drop-shadow-md select-none">{h.emoji}</span>
        </div>
      ))}
    </div>
  );
};

import React from 'react';
import { BossId, BossProfile } from '../types/game';
import { BOSS_PROFILES } from '../utils/bosses';
import { X, Users } from 'lucide-react';

interface BossSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBoss: BossProfile;
  onSelectBoss: (bossId: BossId) => void;
}

export const BossSelectModal: React.FC<BossSelectModalProps> = ({
  isOpen,
  onClose,
  currentBoss,
  onSelectBoss,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-[425px] bg-slate-950 border-2 border-amber-500/60 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-900/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-white">Chọn Sếp Lên Thớt</h2>
              <p className="text-xs text-slate-400">
                4 Sếp công sở với tạo hình &amp; kịch bản thoại riêng biệt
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

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto">
          {BOSS_PROFILES.map((boss) => {
            const isActive = boss.id === currentBoss.id;
            return (
              <button
                key={boss.id}
                onClick={() => {
                  onSelectBoss(boss.id);
                  onClose();
                }}
                className={`p-3.5 rounded-2xl border text-left transition-all active:scale-95 flex flex-col justify-between gap-2 ${
                  isActive
                    ? 'bg-amber-950/40 border-amber-400 ring-1 ring-amber-400/50'
                    : 'bg-slate-900/80 hover:bg-slate-800 border-slate-700 hover:border-amber-400/70'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-11 h-11 rounded-xl bg-slate-800 border border-slate-600 flex items-center justify-center text-2xl shrink-0">
                    {boss.emoji}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-black text-white truncate">{boss.shortName}</span>
                      {isActive && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-black">
                          ĐANG ĐẤU
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-amber-300 font-bold">
                      {boss.fullName} · {boss.roleTitle}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                      HP: {boss.maxHp.toLocaleString('vi-VN')}
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-300 italic border-t border-slate-800 pt-2 leading-snug">
                  &ldquo;{boss.tagline}&rdquo;
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, Clock } from 'lucide-react';
import { BossProfile, BossVoteRecord } from '../types/game';
import { BOSS_PROFILES } from '../utils/bosses';

interface VictoryModalProps {
  isOpen: boolean;
  currentBoss: BossProfile;
  defeatQuote: string;
  onCastVote: (choice: 1 | 2 | 3 | 4) => void;
  voteCounts: Record<1 | 2 | 3 | 4, number>;
  recentVotes: BossVoteRecord[];
  secondsLeft: number;
  isPaused: boolean;
  playerDamage: number;
  playerHits: number;
  playerName: string;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  isOpen,
  currentBoss,
  defeatQuote,
  onCastVote,
  voteCounts,
  recentVotes,
  secondsLeft,
  isPaused,
  playerDamage,
  playerHits,
  playerName,
}) => {
  useEffect(() => {
    if (isOpen) {
      confetti({
        particleCount: 90,
        spread: 65,
        origin: { y: 0.55 },
        colors: ['#f59e0b', '#ef4444', '#3b82f6', '#10b981', '#ec4899'],
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const totalVotes = voteCounts[1] + voteCounts[2] + voteCounts[3] + voteCounts[4];
  const maxVotes = Math.max(voteCounts[1], voteCounts[2], voteCounts[3], voteCounts[4]);

  const currentIdx = BOSS_PROFILES.findIndex((b) => b.id === currentBoss.id);
  const defaultNextBoss = BOSS_PROFILES[(currentIdx + 1) % BOSS_PROFILES.length];
  let leadingBoss = defaultNextBoss;
  if (maxVotes > 0) {
    const winningIndex = ([1, 2, 3, 4] as const).find((k) => voteCounts[k] === maxVotes) ?? 1;
    leadingBoss = BOSS_PROFILES[winningIndex - 1] || defaultNextBoss;
  }

  return (
    <div className="absolute inset-0 z-40 bg-black/82 backdrop-blur-md flex items-center justify-center p-3">
      <div className="w-full bg-gradient-to-b from-slate-900 via-slate-950 to-amber-950/35 border-2 border-amber-500 rounded-3xl p-3.5 text-center shadow-[0_0_50px_rgba(245,158,11,0.3)] max-h-[94%] overflow-y-auto">
        {/* Victory Header */}
        <div className="flex items-center justify-center gap-2.5 mb-2">
          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 flex items-center justify-center shadow-lg border-2 border-amber-200 shrink-0">
            <Trophy className="w-5 h-5 text-slate-950" />
          </div>
          <div className="text-left min-w-0">
            <div className="text-[10px] font-black text-amber-400 uppercase tracking-wider">
              Đã hạ gục {currentBoss.shortName}
            </div>
            <h2 className="text-sm sm:text-base font-black text-white leading-tight truncate">
              {currentBoss.fullName.toUpperCase()} ĐẦU HÀNG!
            </h2>
          </div>
        </div>

        {/* Boss Surrender Quote & Mini Stats */}
        <div className="p-2.5 rounded-2xl bg-slate-900/90 border border-slate-700 text-left space-y-1">
          <p className="text-[11px] sm:text-xs font-bold text-amber-300 italic leading-snug">
            &ldquo;{defeatQuote}&rdquo;
          </p>
          <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-800 tabular-nums">
            <span>
              {playerName}: <strong className="text-amber-400">{playerDamage.toLocaleString('vi-VN')}</strong> dame
            </span>
            <span>
              <strong className="text-rose-400">{playerHits.toLocaleString('vi-VN')}</strong> lượt ném
            </span>
          </div>
        </div>

        {/* Clean Audience 1-2-3-4 Voting Box */}
        <div className="mt-2.5 p-2.5 rounded-2xl bg-indigo-950/55 border border-indigo-400/50 text-left space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-black text-white">
                🗳️ KHÁN GIẢ BÌNH CHỌN SẾP TIẾP THEO
              </div>
              <p className="text-[10px] text-indigo-200 font-semibold">
                Bình luận phím <strong className="text-amber-300">1, 2, 3 hoặc 4</strong> ngay trên Live!
              </p>
            </div>

            <div
              className={`px-2.5 py-1 rounded-xl font-mono font-black text-xs tabular-nums flex items-center gap-1 border shrink-0 ${
                isPaused
                  ? 'bg-slate-800 text-slate-300 border-slate-600'
                  : secondsLeft <= 5
                  ? 'bg-rose-600/90 text-white border-rose-300 animate-pulse'
                  : 'bg-slate-900 text-amber-300 border-amber-500/50'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{isPaused ? 'Tạm dừng' : `${secondsLeft}s`}</span>
            </div>
          </div>

          {/* 4 Numbered Vote Options */}
          <div className="space-y-1.5">
            {BOSS_PROFILES.map((boss, idx) => {
              const choice = (idx + 1) as 1 | 2 | 3 | 4;
              const votes = voteCounts[choice];
              const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
              const isLeader = maxVotes > 0 && votes === maxVotes;

              return (
                <div
                  key={boss.id}
                  onClick={() => onCastVote(choice)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onCastVote(choice);
                    }
                  }}
                  className={`relative overflow-hidden rounded-xl border p-2 cursor-pointer transition-all active:scale-[0.98] ${
                    isLeader
                      ? 'border-amber-400 bg-amber-950/35 ring-1 ring-amber-400/60'
                      : 'border-slate-700/80 bg-slate-900/85 hover:border-slate-500'
                  }`}
                >
                  <div
                    className={`absolute inset-y-0 left-0 transition-all duration-300 pointer-events-none ${
                      isLeader ? 'bg-amber-500/20' : 'bg-indigo-500/15'
                    }`}
                    style={{ width: `${pct}%` }}
                  />

                  <div className="relative flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg font-black text-sm flex items-center justify-center shrink-0 border ${
                          isLeader
                            ? 'bg-amber-400 text-slate-950 border-amber-200'
                            : 'bg-slate-800 text-white border-slate-600'
                        }`}
                      >
                        {choice}
                      </span>

                      <span className="text-xl shrink-0">{boss.emoji}</span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-white truncate">
                            {boss.shortName}
                          </span>
                          {isLeader && (
                            <span className="text-[9px] font-black text-amber-300 shrink-0">
                              👑 Dẫn đầu
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {boss.fullName} · {boss.maxHp.toLocaleString('vi-VN')} HP
                        </div>
                      </div>
                    </div>

                    <div className="text-right tabular-nums shrink-0">
                      <div className="text-xs font-black text-amber-300">{votes} phiếu</div>
                      <div className="text-[10px] text-slate-400 font-bold">{pct}%</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Recent Voters Feed */}
          <div className="pt-1 text-[10px] text-slate-300 truncate">
            {recentVotes.length > 0 ? (
              <span>
                Vừa bình chọn:{' '}
                {recentVotes.slice(0, 3).map((v, i) => (
                  <span key={v.id}>
                    {i > 0 && ' · '}
                    <strong className="text-amber-300">{v.voter}</strong> ({v.choice})
                  </span>
                ))}
              </span>
            ) : (
              <span className="text-slate-400">
                Tổng {totalVotes} phiếu · Tự động chọn {leadingBoss.shortName} khi hết giờ
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { BlacklistEntry, LeaderboardUser } from '../types/game';
import { Trophy, BookOpen } from 'lucide-react';
import { UserAvatar } from './UserAvatar';

interface LiveSidePanelProps {
  users: LeaderboardUser[];
  blacklist: BlacklistEntry[];
  onOpenLeaderboard: () => void;
  onOpenBlacklist: () => void;
}

export const LiveSidePanel: React.FC<LiveSidePanelProps> = ({
  users,
  blacklist,
  onOpenLeaderboard,
  onOpenBlacklist,
}) => {
  const sortedUsers = [...users].sort((a, b) => b.damage - a.damage);
  const totalDamage = sortedUsers.reduce((sum, u) => sum + u.damage, 0);

  return (
    <aside className="w-[146px] sm:w-[158px] shrink-0 h-full flex flex-col gap-1.5 py-1 pr-2 z-20 min-h-0">
      {/* Top Half: Live Contribution Leaderboard */}
      <div
        onClick={onOpenLeaderboard}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') onOpenLeaderboard();
        }}
        className="flex-1 min-h-0 bg-slate-950/85 backdrop-blur-md border border-amber-500/35 rounded-xl p-1.5 flex flex-col cursor-pointer hover:border-amber-400/70 transition-colors"
        title="Bấm xem bảng xếp hạng đầy đủ"
      >
        <div className="flex items-center justify-between gap-1 pb-1 mb-1 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-1 min-w-0">
            <Trophy className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="text-[10px] font-black text-amber-300 uppercase truncate">
              BXH Đóng Góp
            </span>
          </div>
          <span className="text-[9px] text-slate-400 font-mono tabular-nums shrink-0">
            {sortedUsers.length}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
          {sortedUsers.length === 0 ? (
            <div className="h-full flex items-center justify-center text-center text-[10px] text-slate-400 px-1.5 leading-snug">
              Chưa có ai ném! Comment hoặc tặng quà để lên Top 1!
            </div>
          ) : (
            sortedUsers.slice(0, 6).map((user, idx) => {
              const rank = idx + 1;
              const share = totalDamage > 0 ? Math.round((user.damage / totalDamage) * 100) : 0;
              const rankLabel = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;

              return (
                <div
                  key={user.id}
                  className={`px-1.5 py-1 rounded-lg border text-[10px] ${
                    user.isPlayer
                      ? 'bg-amber-950/45 border-amber-500/50'
                      : rank === 1
                      ? 'bg-slate-900/90 border-amber-500/30'
                      : 'bg-slate-900/60 border-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] font-black shrink-0 w-4 text-center">{rankLabel}</span>
                    <UserAvatar
                      name={user.name}
                      avatarUrl={user.avatarUrl}
                      fallbackEmoji={user.avatar}
                      size="xs"
                      ringClassName={
                        rank === 1
                          ? 'ring-1 ring-amber-400'
                          : rank === 2
                          ? 'ring-1 ring-slate-300'
                          : rank === 3
                          ? 'ring-1 ring-amber-700'
                          : 'ring-1 ring-white/15'
                      }
                    />
                    <span className="font-black text-slate-100 truncate min-w-0">
                      {user.name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[9px] mt-0.5 tabular-nums pl-5">
                    <span className="font-mono font-black text-amber-400">
                      {user.damage.toLocaleString('vi-VN')}
                    </span>
                    <span className="text-slate-400 font-semibold">
                      {share}% · {user.hits}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom Half: Boss's Blacklist / Grudge Notebook */}
      <div
        onClick={onOpenBlacklist}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') onOpenBlacklist();
        }}
        className="flex-1 min-h-0 bg-gradient-to-b from-red-950/75 to-slate-950/90 backdrop-blur-md border border-red-500/45 rounded-xl p-1.5 flex flex-col cursor-pointer hover:border-red-400/80 transition-colors"
        title="Bấm xem Sổ Thù Vặt đầy đủ"
      >
        <div className="flex items-center justify-between gap-1 pb-1 mb-1 border-b border-red-900/60 shrink-0">
          <div className="flex items-center gap-1 min-w-0">
            <BookOpen className="w-3 h-3 text-red-400 shrink-0" />
            <span className="text-[10px] font-black text-red-300 uppercase truncate">
              Sổ Thù Vặt
            </span>
          </div>
          <span className="text-[9px] text-red-300/80 font-mono tabular-nums shrink-0">
            {blacklist.length}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
          {blacklist.length === 0 ? (
            <div className="h-full flex items-center justify-center text-center text-[10px] text-slate-400 px-1.5 leading-snug">
              Sổ đang trống! Ai ném sếp sẽ bị ghi tên trừ KPI ngay!
            </div>
          ) : (
            blacklist.slice(0, 6).map((entry) => (
              <div
                key={entry.id}
                className="px-1.5 py-1 rounded-lg bg-slate-950/80 border border-red-900/50 text-[10px]"
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <UserAvatar
                      name={entry.employeeName}
                      avatarUrl={entry.avatarUrl}
                      fallbackEmoji={entry.avatar}
                      size="xs"
                      ringClassName="ring-1 ring-red-400/50"
                    />
                    <span className="font-black text-amber-300 truncate">
                      {entry.employeeName}
                    </span>
                  </div>
                  <span className="text-[9px] text-slate-400 font-mono shrink-0">
                    x{entry.count}
                  </span>
                </div>
                <div className="text-[9px] text-rose-300 font-bold truncate mt-0.5">
                  {entry.kpiPenalty}
                </div>
                <div className="text-[9px] text-slate-400 truncate">
                  {entry.itemName}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  );
};

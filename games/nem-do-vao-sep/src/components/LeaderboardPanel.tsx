import React from 'react';
import { LeaderboardUser } from '../types/game';
import { Trophy, Flame, X, ShieldAlert } from 'lucide-react';
import { UserAvatar } from './UserAvatar';

interface LeaderboardPanelProps {
  users: LeaderboardUser[];
  isOpen: boolean;
  onClose: () => void;
  isFloatingOverlay?: boolean;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  users,
  isOpen,
  onClose,
  isFloatingOverlay = false,
}) => {
  // Sort users descending by damage
  const sortedUsers = [...users].sort((a, b) => b.damage - a.damage);

  const content = (
    <div className="bg-slate-950/90 backdrop-blur-md border border-slate-800 rounded-2xl p-3 shadow-2xl flex flex-col h-full max-h-[85vh]">
      {/* Header */}
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-amber-500/20 text-amber-400 rounded-lg">
            <Trophy className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
              <span>Báo Thủ Văn Phòng</span>
              <span className="text-[10px] px-1.5 py-0.2 bg-red-600 text-white rounded font-bold">TOP DAME</span>
            </h3>
            <p className="text-[10px] text-slate-400 font-medium">Bảng xếp hạng phá phách sếp</p>
          </div>
        </div>

        {(isFloatingOverlay || isOpen) && (
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* User list */}
      <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
        {sortedUsers.length === 0 ? (
          <div className="py-10 text-center text-slate-400 text-xs">
            <span className="text-3xl block mb-2">🏆</span>
            <p className="font-bold text-slate-300">Chưa có khán giả nào ghi điểm!</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Khi khán giả comment, thả tim hoặc tặng quà sẽ hiện ngay ở đây.
            </p>
          </div>
        ) : (
          sortedUsers.map((user, idx) => {
          const rank = idx + 1;
          const isTop3 = rank <= 3;
          const rankBadge =
            rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;

          return (
            <div
              key={user.id}
              className={`p-2 rounded-xl transition-all border ${
                user.isPlayer
                  ? 'bg-amber-950/40 border-amber-500/60 ring-1 ring-amber-400/40 shadow-md'
                  : isTop3
                  ? 'bg-slate-900/80 border-slate-700/80'
                  : 'bg-slate-900/40 border-slate-800/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-black w-6 text-center shrink-0">
                    {rankBadge}
                  </span>
                  <UserAvatar
                    name={user.name}
                    avatarUrl={user.avatarUrl}
                    fallbackEmoji={user.avatar}
                    size="md"
                    ringClassName={
                      rank === 1
                        ? 'ring-2 ring-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.45)]'
                        : rank === 2
                        ? 'ring-2 ring-slate-300'
                        : rank === 3
                        ? 'ring-2 ring-amber-700'
                        : 'ring-1 ring-slate-700'
                    }
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-xs font-black truncate ${
                          user.isPlayer ? 'text-amber-300' : 'text-slate-100'
                        }`}
                      >
                        {user.name}
                      </span>
                      {user.isPlayer && (
                        <span className="text-[9px] px-1 bg-amber-500 text-slate-950 font-black rounded shrink-0">
                          BẠN
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate font-medium">
                      {user.role}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-xs font-black text-amber-400 font-mono tabular-nums">
                    {user.damage.toLocaleString('vi-VN')}
                  </div>
                  <div className="text-[9px] text-slate-400 font-medium">
                    {user.hits} lượt ném
                  </div>
                </div>
              </div>

              {/* Title & Favorite weapon */}
              <div className="mt-1.5 pt-1 border-t border-slate-800/80 flex items-center justify-between text-[10px]">
                <span className="text-rose-400 font-extrabold flex items-center gap-0.5 truncate">
                  <Flame className="w-2.5 h-2.5 shrink-0" />
                  {user.title}
                </span>
                <span className="text-slate-400 font-medium truncate ml-1 text-right">
                  {user.favoriteWeapon}
                </span>
              </div>
            </div>
          );
          })
        )}
      </div>

      {/* Footer hint */}
      <div className="mt-2 pt-2 border-t border-slate-800 text-[10px] text-slate-400 flex items-center gap-1">
        <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
        <span>Ném càng nhiều, thứ hạng càng tăng cao!</span>
      </div>
    </div>
  );

  if (isFloatingOverlay) {
    if (!isOpen) return null;
    return (
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="w-full max-w-md animate-in fade-in zoom-in-95 duration-200">
          {content}
        </div>
      </div>
    );
  }

  // Persistent sidebar on desktop
  return (
    <aside className="hidden lg:block absolute right-3 top-20 bottom-24 w-72 z-20 pointer-events-auto">
      {content}
    </aside>
  );
};

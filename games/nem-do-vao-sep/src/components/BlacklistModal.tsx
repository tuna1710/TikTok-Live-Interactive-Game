import React from 'react';
import { BlacklistEntry } from '../types/game';
import { BookOpen, X, AlertTriangle, Trash2 } from 'lucide-react';
import { UserAvatar } from './UserAvatar';

interface BlacklistModalProps {
  isOpen: boolean;
  onClose: () => void;
  entries: BlacklistEntry[];
  onClearBlacklist: () => void;
}

export const BlacklistModal: React.FC<BlacklistModalProps> = ({
  isOpen,
  onClose,
  entries,
  onClearBlacklist,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="relative w-full max-w-[425px] bg-gradient-to-b from-red-950 via-slate-900 to-slate-950 border-2 border-red-600/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] animate-in fade-in zoom-in-95 duration-200">
        {/* Leather Notebook Binding Accent */}
        <div className="absolute top-0 inset-x-0 h-2 bg-gradient-to-r from-red-800 via-amber-500 to-red-800" />

        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-red-800/60 bg-red-950/40 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-red-600/20 border border-red-500/50 flex items-center justify-center text-2xl shadow-inner shrink-0">
              📕
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-red-200 tracking-tight uppercase flex items-center gap-1.5">
                  <BookOpen className="w-5 h-5 text-red-400" />
                  Sổ Thù Vặt Của Sếp Tổng
                </h2>
                <span className="text-[10px] px-2 py-0.5 rounded bg-red-600 text-white font-extrabold uppercase">
                  Tuyệt Mật
                </span>
              </div>
              <p className="text-xs text-red-300/80 font-medium mt-0.5">
                Danh sách nhân viên phá phách, ném đồ — Quyết định trừ KPI & Thưởng Tết 2026
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Warning Banner */}
        <div className="bg-amber-950/40 border-b border-amber-900/50 px-4 py-2 flex items-center justify-between text-xs text-amber-300">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Sếp ghi chép liên tục mỗi khi bị ném trúng!</span>
          </div>
          <span className="font-bold tabular-nums">
            Đã ghi sổ: {entries.length} nhân viên
          </span>
        </div>

        {/* Notebook Entries List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[radial-gradient(#1e1b4b_1px,transparent_1px)] [background-size:16px_16px]">
          {entries.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <span className="text-4xl block mb-2">📜</span>
              <p className="font-bold text-slate-300">Sổ thù vặt hiện đang trống!</p>
              <p className="text-xs text-slate-500 mt-1">
                Hãy ném đồ vào sếp để tên bạn được vinh danh ghi vào sổ đen!
              </p>
            </div>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="bg-slate-900/90 border border-red-500/30 hover:border-red-500/60 rounded-xl p-3 sm:p-3.5 transition-all shadow-md relative group"
              >
                <div className="flex items-start justify-between gap-3">
                  {/* Offender Profile */}
                  <div className="flex items-center gap-2.5">
                    <UserAvatar
                      name={entry.employeeName}
                      avatarUrl={entry.avatarUrl}
                      fallbackEmoji={entry.avatar}
                      size="md"
                      ringClassName="ring-2 ring-red-500/60"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-amber-300">
                          {entry.employeeName}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {entry.timestamp}
                        </span>
                      </div>
                      <div className="text-xs text-slate-300 mt-0.5">
                        Tội danh: <span className="text-rose-400 font-bold">{entry.itemName}</span> ({entry.count} lần)
                      </div>
                    </div>
                  </div>

                  {/* Penalty Badge */}
                  <div className="text-right shrink-0">
                    <div className="px-2.5 py-1 rounded bg-red-950/80 border border-red-600/60 text-red-300 font-black text-xs">
                      {entry.kpiPenalty}
                    </div>
                  </div>
                </div>

                {/* Punishment Details */}
                <div className="mt-2 pt-2 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                      Hình phạt bổ sung:
                    </span>
                    <span className="font-medium text-amber-200">
                      {entry.punishment}
                    </span>
                  </div>

                  <div className="bg-red-950/30 p-2 rounded-lg border border-red-900/40">
                    <span className="text-[10px] uppercase font-bold text-red-400 block mb-0.5">
                      Sếp phê tay cay đắng:
                    </span>
                    <span className="italic font-medium text-red-200">
                      &ldquo;{entry.bossNote}&rdquo;
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 sm:p-4 bg-slate-950/90 border-t border-slate-800 flex items-center justify-between gap-2">
          {entries.length > 0 && (
            <button
              onClick={onClearBlacklist}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-red-900/60 text-slate-300 hover:text-white text-xs font-bold transition-all border border-slate-700"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xé Sổ (Tẩy Trắng KPI)</span>
            </button>
          )}

          <button
            onClick={onClose}
            className="ml-auto px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs shadow-lg transition-all active:scale-95 border border-red-400"
          >
            Đóng Lại & Tiếp Tục Ném
          </button>
        </div>
      </div>
    </div>
  );
};

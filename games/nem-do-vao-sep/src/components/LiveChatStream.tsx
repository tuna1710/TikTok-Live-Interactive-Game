import React, { useState, useEffect, useRef } from 'react';
import { ChatMessage } from '../types/game';
import { Send, MessageSquare, ChevronDown, ChevronUp } from 'lucide-react';
import { UserAvatar } from './UserAvatar';

interface LiveChatStreamProps {
  messages: ChatMessage[];
  onSendMessage: (msg: string) => void;
  playerName: string;
  isVotingActive?: boolean;
}

export const LiveChatStream: React.FC<LiveChatStreamProps> = ({
  messages,
  onSendMessage,
  playerName,
  isVotingActive = false,
}) => {
  const [inputText, setInputText] = useState('');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    onSendMessage(inputText.trim());
    setInputText('');
  };

  return (
    <div className="relative w-full pl-2 pr-1 pb-1 z-20 shrink-0">
      {/* Compact TikTok Vertical Chat Bar */}
      <div className="flex items-center justify-between px-2 py-1 bg-slate-950/75 backdrop-blur-md rounded-t-xl border-t border-x border-slate-800/90 text-[10px] font-bold text-slate-300 gap-1">
        <span className="flex items-center gap-1 min-w-0 truncate">
          <MessageSquare className="w-3 h-3 text-amber-400 shrink-0" />
          <span className="truncate">
            Chat Live ({messages.length}){isVotingActive ? ' · Vote 1-4' : ''}
          </span>
        </span>
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="text-slate-400 hover:text-white p-0.5 shrink-0"
          title={isCollapsed ? 'Mở rộng chat' : 'Thu nhỏ chat'}
        >
          {isCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {!isCollapsed && (
        <div className="bg-slate-950/70 backdrop-blur-md border-b border-x border-slate-800/90 rounded-b-xl shadow-xl overflow-hidden flex flex-col">
          {/* Messages list */}
          <div
            ref={scrollRef}
            className="h-24 sm:h-28 overflow-y-auto px-2 py-1.5 space-y-1 text-[11px] scroll-smooth"
          >
            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center text-[10px] text-slate-400 px-2">
                Đang chờ bình luận &amp; quà tặng thật từ khán giả Live...
              </div>
            ) : (
              messages.map((item) => (
              <div
                key={item.id}
                className={`px-2 py-1 rounded-lg transition-all ${
                  item.highlight
                    ? 'bg-gradient-to-r from-fuchsia-600/35 via-rose-600/30 to-amber-500/30 border border-pink-400/60 text-pink-100'
                    : item.gift
                    ? 'bg-gradient-to-r from-amber-500/20 to-red-500/20 border border-amber-500/40 text-amber-200'
                    : item.sender === playerName
                    ? 'bg-amber-950/40 border border-amber-500/30 text-amber-100'
                    : 'bg-slate-900/65 text-slate-200'
                }`}
              >
                {item.gift ? (
                  <div className="flex items-center gap-1.5 font-black text-amber-300 text-[11px] flex-wrap">
                    <UserAvatar
                      name={item.sender}
                      avatarUrl={item.avatarUrl}
                      fallbackEmoji={item.avatar}
                      size="xs"
                    />
                    <span className="text-white underline">{item.sender}</span>
                    <span>vừa ném</span>
                    <span>{item.gift.emoji}</span>
                    <span className="text-rose-400 font-extrabold">
                      {item.gift.name} x{item.gift.count}!
                    </span>
                  </div>
                ) : (
                  <div className="flex items-start gap-1.5 leading-snug">
                    <div className="pt-0.5 shrink-0">
                      <UserAvatar
                        name={item.sender}
                        avatarUrl={item.avatarUrl}
                        fallbackEmoji={item.avatar}
                        size="xs"
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold text-amber-400 mr-1">
                        {item.sender}
                        <span className="text-[9px] text-slate-400 font-normal ml-1">({item.role})</span>:
                      </span>
                      <span className="font-medium text-slate-100 break-words">{item.message}</span>
                    </div>
                  </div>
                )}
              </div>
              ))
            )}
          </div>

          {/* Quick Chat Input */}
          <form onSubmit={handleSubmit} className="p-1 bg-slate-900/90 border-t border-slate-800 flex items-center gap-1.5">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                isVotingActive
                  ? 'Bấm 1, 2, 3 hoặc 4 để bình chọn sếp...'
                  : 'Cổ vũ / Chat cùng đồng nghiệp...'
              }
              maxLength={80}
              className="flex-1 min-w-0 bg-slate-800/80 text-white placeholder-slate-400 text-[11px] px-2.5 py-1 rounded-lg border border-slate-700 focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              className="p-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg font-bold transition-all active:scale-95 shrink-0"
              title="Gửi bình luận"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

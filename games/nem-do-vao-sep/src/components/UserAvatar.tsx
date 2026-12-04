import React, { useEffect, useState } from 'react';

interface UserAvatarProps {
  name: string;
  avatarUrl?: string;
  fallbackEmoji?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  ringClassName?: string;
}

const AVATAR_GRADIENTS = [
  'from-rose-500 to-amber-500',
  'from-amber-500 to-orange-600',
  'from-emerald-500 to-teal-600',
  'from-sky-500 to-indigo-600',
  'from-fuchsia-500 to-pink-600',
  'from-violet-500 to-purple-700',
  'from-cyan-500 to-blue-600',
];

const GENERIC_EMOJI_SET = new Set(['🎥', '💬', '🎁', '➕', '']);

function pickGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

function getInitial(name: string): string {
  const clean = name.trim();
  if (!clean) return '?';
  const match = clean.match(/[\p{L}\p{N}]/u);
  return (match ? match[0] : clean[0]).toUpperCase();
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-5 h-5 text-[9px]',
  sm: 'w-6 h-6 text-[10px]',
  md: 'w-8 h-8 text-xs',
  lg: 'w-10 h-10 text-sm',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  avatarUrl,
  fallbackEmoji,
  size = 'sm',
  ringClassName = 'ring-1 ring-white/20',
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [avatarUrl]);

  const validUrl =
    avatarUrl &&
    !hasError &&
    (avatarUrl.startsWith('http://') || avatarUrl.startsWith('https://') || avatarUrl.startsWith('/'));

  const sizeClass = SIZE_CLASSES[size];

  if (validUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 bg-slate-800 ${ringClassName}`}
      />
    );
  }

  const showCustomEmoji = fallbackEmoji && !GENERIC_EMOJI_SET.has(fallbackEmoji);
  const gradient = pickGradient(name || 'viewer');

  return (
    <div
      className={`${sizeClass} rounded-full shrink-0 bg-gradient-to-br ${gradient} text-white font-black flex items-center justify-center shadow-inner ${ringClassName}`}
      aria-label={name}
    >
      {showCustomEmoji ? (
        <span className="leading-none">{fallbackEmoji}</span>
      ) : (
        <span className="leading-none">{getInitial(name)}</span>
      )}
    </div>
  );
};

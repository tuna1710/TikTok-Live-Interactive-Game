export type BossPhase = 'SMUG' | 'ANGRY' | 'PANIC' | 'CRYING' | 'DEFEATED';

export type LiveConnectionStatus = 'offline' | 'connecting' | 'reconnecting' | 'connected' | 'error';

export type BossId = 'ceo' | 'accountant' | 'hr' | 'techlead';

export type TauntCategory =
  | 'slipper'
  | 'paper'
  | 'tea'
  | 'keyboard'
  | 'durian'
  | 'cake'
  | 'glove'
  | 'rocket'
  | 'storm'
  | 'ultimate'
  | 'rage'
  | 'healSuccess'
  | 'knockout'
  | 'follow'
  | 'likeStorm';

export type SpecialEffectType =
  | 'pigeon_storm'
  | 'ice_bucket'
  | 'electric_fan'
  | 'tomato_barrage'
  | 'deadline_tornado';

export interface ActiveSpecialEffect {
  id: string;
  type: SpecialEffectType;
  senderName: string;
  title: string;
  startedAt: number;
  durationMs: number;
}

export interface BossProfile {
  id: BossId;
  shortName: string;
  fullName: string;
  roleTitle: string;
  emoji: string;
  maxHp: number;
  suitColor: string;
  suitStroke: string;
  tieColor: string;
  hairStyle: 'slick' | 'bun' | 'bob' | 'messy';
  hairColor: string;
  propLabel: string;
  tagline: string;
  introQuote: string;
  taunts: Record<TauntCategory, string[]>;
}

export interface WeaponItem {
  id: string;
  name: string;
  emoji: string;
  damage: number;
  speed: number;
  cooldown: number;
  color: string;
  splatType: 'slipper' | 'paper' | 'tea' | 'keyboard' | 'durian' | 'cake' | 'glove' | 'rocket';
  kpiPenalty: string;
  sếpReaction: string;
  description: string;
}

export interface Projectile {
  id: string;
  itemId: string;
  emoji: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  currentX: number;
  currentY: number;
  rotation: number;
  scale: number;
  progress: number; // 0 to 1
  splatType: string;
  damage: number;
  isCrit: boolean;
  senderName: string;
  avatarUrl?: string;
}

export interface SplatEffect {
  id: string;
  x: number;
  y: number;
  type: string;
  color: string;
  size: number;
  rotation: number;
  alpha: number;
}

export interface FloatingDamage {
  id: string;
  x: number;
  y: number;
  damage: number;
  isCrit: boolean;
  color: string;
}

export interface FloatingHeart {
  id: string;
  x: number;
  y: number;
  color: string;
  emoji: string;
}

export interface BlacklistEntry {
  id: string;
  employeeName: string;
  avatar: string;
  avatarUrl?: string;
  itemName: string;
  count: number;
  totalDamage: number;
  kpiPenalty: string;
  punishment: string;
  bossNote: string;
  timestamp: string;
}

export interface LeaderboardUser {
  id: string;
  rank: number;
  name: string;
  role: string;
  avatar: string;
  avatarUrl?: string;
  damage: number;
  hits: number;
  favoriteWeapon: string;
  title: string;
  isPlayer?: boolean;
}

export interface ChatMessage {
  id: string;
  sender: string;
  role: string;
  avatar: string;
  avatarUrl?: string;
  message: string;
  gift?: {
    name: string;
    emoji: string;
    count: number;
  };
  highlight?: boolean;
  timestamp: number;
}

export interface LiveEventStats {
  chats: number;
  gifts: number;
  likes: number;
  follows: number;
}

export interface BossVoteRecord {
  id: string;
  voter: string;
  choice: 1 | 2 | 3 | 4;
  bossId: BossId;
  bossName: string;
  timestamp: number;
}


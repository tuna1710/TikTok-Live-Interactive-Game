import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  WeaponItem,
  Projectile,
  SplatEffect,
  FloatingDamage,
  FloatingHeart,
  BossPhase,
  BossId,
  BossVoteRecord,
  BlacklistEntry,
  LeaderboardUser,
  ChatMessage,
  LiveConnectionStatus,
  LiveEventStats,
  SpecialEffectType,
  ActiveSpecialEffect,
  TauntCategory,
} from './types/game';
import {
  WEAPONS,
  PUNISHMENTS,
  BOSS_NOTES,
  BOT_CHATTERS,
} from './utils/bossQuotes';
import { BOSS_PROFILES, getBossById, pickBossTaunt } from './utils/bosses';
import { sounds } from './utils/audio';
import { bossTts } from './utils/tts';
import { BossVisual } from './components/BossVisual';
import { TikTokLiveHeader } from './components/TikTokLiveHeader';
import { LiveSidePanel } from './components/LiveSidePanel';
import { LiveChatStream } from './components/LiveChatStream';
import { HostControlPanel } from './components/HostControlPanel';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { BlacklistModal } from './components/BlacklistModal';
import { FloatingEffects } from './components/FloatingEffects';
import { VictoryModal } from './components/VictoryModal';
import { SlidersHorizontal } from 'lucide-react';

const SPECIAL_EFFECT_META: Record<SpecialEffectType, { title: string; damage: number }> = {
  pigeon_storm: { title: 'Bão Đàn Chim Bồ Câu', damage: 2800 },
  ice_bucket: { title: 'Dội Xô Nước Đá', damage: 3000 },
  electric_fan: { title: 'Quạt Công Nghiệp Thổi Tóc', damage: 2600 },
  tomato_barrage: { title: 'Mưa Cà Chua Thối', damage: 3200 },
  deadline_tornado: { title: 'Lốc Xoáy Hồ Sơ KPI', damage: 3500 },
};

const SPECIAL_EFFECT_TYPES: SpecialEffectType[] = [
  'pigeon_storm',
  'ice_bucket',
  'electric_fan',
  'tomato_barrage',
  'deadline_tornado',
];

function parseVoteChoice(text: string): 1 | 2 | 3 | 4 | null {
  const trimmed = text.trim();
  if (/^([1-4])\1{0,4}$/.test(trimmed)) {
    return Number(trimmed[0]) as 1 | 2 | 3 | 4;
  }
  const match = trimmed.match(/^(?:chọn|chon|vote|phím|phim|bấm|bam|sếp|sep|#)\s*([1-4])[.!]*$/i);
  if (match) {
    return Number(match[1]) as 1 | 2 | 3 | 4;
  }
  return null;
}

export default function App() {
  const stageRef = useRef<HTMLDivElement>(null);
  const bossTargetRef = useRef<HTMLDivElement>(null);

  const searchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const isObsLiveMode = searchParams?.get('view') === 'live';
  const initialAutoChannel = searchParams?.get('channel') || '';

  // Host panel visibility (separate from public broadcast screen)
  const [showHostPanel, setShowHostPanel] = useState<boolean>(!isObsLiveMode);
  const [isMobileHostDrawerOpen, setIsMobileHostDrawerOpen] = useState<boolean>(false);

  // --- Boss Profile & Health States ---
  const [bossId, setBossId] = useState<BossId>('ceo');
  const currentBoss = getBossById(bossId);
  const [currentHp, setCurrentHp] = useState<number>(currentBoss.maxHp);
  const [phase, setPhase] = useState<BossPhase>('SMUG');
  const [isHurt, setIsHurt] = useState<boolean>(false);
  const [isRaging, setIsRaging] = useState<boolean>(false);
  const hasTriggeredRageRef = useRef<boolean>(false);
  const [ttsPlaying, setTtsPlaying] = useState<boolean>(false);
  const [bossDialogue, setBossDialogue] = useState<string>(currentBoss.introQuote);
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponItem>(WEAPONS[0]);

  // Player stats
  const [playerName, setPlayerName] = useState<string>('Bạn (Chiến Thần Ném)');
  const [playerDamage, setPlayerDamage] = useState<number>(0);
  const [playerHits, setPlayerHits] = useState<number>(0);

  // Combo system
  const [comboCount, setComboCount] = useState<number>(0);
  const comboTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Boss visual wound counters
  const [totalHits, setTotalHits] = useState<number>(0);
  const [cakeSplats, setCakeSplats] = useState<number>(0);
  const [teaSplats, setTeaSplats] = useState<number>(0);
  const [slipperMarks, setSlipperMarks] = useState<number>(0);
  const [durianHits, setDurianHits] = useState<number>(0);
  const [tomatoSplats, setTomatoSplats] = useState<number>(0);
  const [pigeonSplats, setPigeonSplats] = useState<number>(0);

  // Active Tier-3 Special Effect
  const [activeEffect, setActiveEffect] = useState<ActiveSpecialEffect | null>(null);
  const effectTimerRef = useRef<NodeJS.Timeout | null>(null);

  // 100-Like Cycle Counter
  const [likeRoundProgress, setLikeRoundProgress] = useState<number>(0);
  const [topLikerLabel, setTopLikerLabel] = useState<string>('');
  const likeRoundCountsRef = useRef<Map<string, number>>(new Map());
  const likeRoundTotalRef = useRef<number>(0);

  // TikTok Stream Stats (real counts)
  const [viewers, setViewers] = useState<number>(0);
  const [likes, setLikes] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isAutoSpam, setIsAutoSpam] = useState<boolean>(false);

  // TikTok Live Module Connection State
  const [liveStatus, setLiveStatus] = useState<LiveConnectionStatus>('offline');
  const [connectedChannel, setConnectedChannel] = useState<string>('');
  const [liveError, setLiveError] = useState<string>('');
  const [liveStats, setLiveStats] = useState<LiveEventStats>({
    chats: 0,
    gifts: 0,
    likes: 0,
    follows: 0,
  });
  const [recentChannels, setRecentChannels] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('tiktok_recent_channels');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const wsRef = useRef<WebSocket | null>(null);

  // Particles & Animations
  const [projectiles, setProjectiles] = useState<Projectile[]>([]);
  const [splats, setSplats] = useState<SplatEffect[]>([]);
  const [damages, setDamages] = useState<FloatingDamage[]>([]);
  const [hearts, setHearts] = useState<FloatingHeart[]>([]);

  // Inspection Modals & Victory Voting
  const [isBlacklistOpen, setIsBlacklistOpen] = useState<boolean>(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState<boolean>(false);
  const [isVictoryOpen, setIsVictoryOpen] = useState<boolean>(false);

  // Audience 1, 2, 3, 4 Boss Voting States
  const votesMapRef = useRef<Map<string, 1 | 2 | 3 | 4>>(new Map());
  const [voteCounts, setVoteCounts] = useState<Record<1 | 2 | 3 | 4, number>>({
    1: 0,
    2: 0,
    3: 0,
    4: 0,
  });
  const [recentVotes, setRecentVotes] = useState<BossVoteRecord[]>([]);
  const [voteSecondsLeft, setVoteSecondsLeft] = useState<number>(15);
  const [isVotePaused, setIsVotePaused] = useState<boolean>(false);

  const isVictoryOpenRef = useRef(isVictoryOpen);
  useEffect(() => {
    isVictoryOpenRef.current = isVictoryOpen;
  }, [isVictoryOpen]);

  // Real audience & player lists (empty until real interactions occur)
  const [blacklist, setBlacklist] = useState<BlacklistEntry[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardUser[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const viewerAvatarsRef = useRef<Map<string, string>>(new Map());

  const comboMultiplier = Math.min(3.5, 1 + comboCount * 0.05);

  const getStageMetrics = useCallback(() => {
    const stageRect = stageRef.current?.getBoundingClientRect();
    const bossRect = bossTargetRef.current?.getBoundingClientRect();
    const width = stageRect ? stageRect.width : window.innerWidth;
    const height = stageRect ? stageRect.height : window.innerHeight;
    const targetX =
      stageRect && bossRect
        ? bossRect.left - stageRect.left + bossRect.width * 0.5
        : width * 0.34;
    const targetY =
      stageRect && bossRect
        ? bossRect.top - stageRect.top + bossRect.height * 0.42
        : height * 0.4;
    return { stageRect, width, height, targetX, targetY };
  }, []);

  // Sync TTS speaking state to drive Boss Lip-Sync
  useEffect(() => {
    bossTts.setSpeakingListener(setTtsPlaying);
    return () => {
      bossTts.stopAll();
    };
  }, []);

  // Helper to make Boss speak & update speech bubble with {name}
  const triggerBossTaunt = useCallback(
    (category: TauntCategory, senderName?: string, priority = false) => {
      const line = pickBossTaunt(currentBoss, category, {
        name: senderName || playerName,
        topLiker: senderName || playerName,
      });
      setBossDialogue(line);
      bossTts.speak(line, priority);
      return line;
    },
    [currentBoss, playerName]
  );

  const triggerBossTauntRef = useRef(triggerBossTaunt);
  useEffect(() => {
    triggerBossTauntRef.current = triggerBossTaunt;
  }, [triggerBossTaunt]);

  // Reset & Switch Boss
  const resetVotingState = useCallback(() => {
    votesMapRef.current.clear();
    setVoteCounts({ 1: 0, 2: 0, 3: 0, 4: 0 });
    setRecentVotes([]);
    setVoteSecondsLeft(15);
    setIsVotePaused(false);
  }, []);

  const handleSelectBoss = useCallback(
    (nextBossId: BossId) => {
      const nextBoss = getBossById(nextBossId);
      setBossId(nextBossId);
      setCurrentHp(nextBoss.maxHp);
      setPhase('SMUG');
      setIsVictoryOpen(false);
      setIsRaging(false);
      hasTriggeredRageRef.current = false;
      setCakeSplats(0);
      setTeaSplats(0);
      setSlipperMarks(0);
      setDurianHits(0);
      setTomatoSplats(0);
      setPigeonSplats(0);
      setTotalHits(0);
      setActiveEffect(null);
      resetVotingState();
      setBossDialogue(nextBoss.introQuote);
      bossTts.speak(nextBoss.introQuote, true);
    },
    [resetVotingState]
  );

  // Cast a 1-2-3-4 vote for a viewer/player
  const castBossVote = useCallback((voterName: string, choice: 1 | 2 | 3 | 4) => {
    if (!isVictoryOpenRef.current) return;
    const chosenBoss = BOSS_PROFILES[choice - 1];
    if (!chosenBoss) return;

    votesMapRef.current.set(voterName, choice);
    const counts: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    votesMapRef.current.forEach((v) => {
      counts[v] += 1;
    });
    setVoteCounts(counts);

    setRecentVotes((prev) => [
      {
        id: `vote-${Date.now()}-${Math.random()}`,
        voter: voterName,
        choice,
        bossId: chosenBoss.id,
        bossName: chosenBoss.shortName,
        timestamp: Date.now(),
      },
      ...prev.slice(0, 5),
    ]);

    sounds.playHeart();
  }, []);

  const castBossVoteRef = useRef(castBossVote);
  useEffect(() => {
    castBossVoteRef.current = castBossVote;
  }, [castBossVote]);

  // Confirm winning boss from current 1-2-3-4 tallies
  const confirmVoteWinner = useCallback(() => {
    const maxVotes = Math.max(voteCounts[1], voteCounts[2], voteCounts[3], voteCounts[4]);
    if (maxVotes === 0) {
      const idx = BOSS_PROFILES.findIndex((b) => b.id === bossId);
      const nextBoss = BOSS_PROFILES[(idx + 1) % BOSS_PROFILES.length];
      handleSelectBoss(nextBoss.id);
      return;
    }

    const tiedChoices = ([1, 2, 3, 4] as const).filter((k) => voteCounts[k] === maxVotes);
    const winnerChoice = tiedChoices[Math.floor(Math.random() * tiedChoices.length)];
    const winnerBoss = BOSS_PROFILES[winnerChoice - 1] || BOSS_PROFILES[0];
    handleSelectBoss(winnerBoss.id);
  }, [voteCounts, bossId, handleSelectBoss]);

  const confirmVoteWinnerRef = useRef(confirmVoteWinner);
  useEffect(() => {
    confirmVoteWinnerRef.current = confirmVoteWinner;
  }, [confirmVoteWinner]);

  // Countdown tick while voting modal is open
  useEffect(() => {
    if (!isVictoryOpen || isVotePaused) return;
    if (voteSecondsLeft <= 0) {
      confirmVoteWinnerRef.current();
      return;
    }

    const timer = setTimeout(() => {
      setVoteSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearTimeout(timer);
  }, [isVictoryOpen, isVotePaused, voteSecondsLeft]);

  // Allow keyboard keys 1, 2, 3, 4 to vote when Boss is defeated
  useEffect(() => {
    if (!isVictoryOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        const choice = Number(e.key) as 1 | 2 | 3 | 4;
        castBossVoteRef.current(playerName, choice);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isVictoryOpen, playerName]);

  const handleSimulateVotes = () => {
    const voters = ['Minh Anh', 'Quốc Bảo', 'Thảo Vy', 'Hoàng Nam', 'Ngọc Diệp'];
    voters.forEach((v, idx) => {
      const randomChoice = (Math.floor(Math.random() * 4) + 1) as 1 | 2 | 3 | 4;
      setTimeout(() => {
        castBossVoteRef.current(v, randomChoice);
      }, idx * 80);
    });
  };

  // Trigger one of the 5 Tier-3 Special Effects
  const triggerSpecialEffect = useCallback(
    (senderName: string, explicitType?: SpecialEffectType, isLikeStorm = false) => {
      if (currentHp <= 0) return;

      const chosenType =
        explicitType || SPECIAL_EFFECT_TYPES[Math.floor(Math.random() * SPECIAL_EFFECT_TYPES.length)];
      const meta = SPECIAL_EFFECT_META[chosenType];

      if (effectTimerRef.current) clearTimeout(effectTimerRef.current);

      setActiveEffect({
        id: `fx-${Date.now()}`,
        type: chosenType,
        senderName,
        title: meta.title,
        startedAt: Date.now(),
        durationMs: 4200,
      });

      setCurrentHp((hp) => Math.max(0, hp - meta.damage));
      setIsHurt(true);
      setTimeout(() => setIsHurt(false), 300);

      if (chosenType === 'tomato_barrage') {
        setTomatoSplats((t) => t + 1);
        sounds.playCake();
      } else if (chosenType === 'pigeon_storm') {
        setPigeonSplats((p) => p + 1);
        sounds.playTeaSplat();
      } else if (chosenType === 'ice_bucket') {
        sounds.playTeaSplat();
      } else if (chosenType === 'electric_fan' || chosenType === 'deadline_tornado') {
        sounds.playPaper();
      }

      const { targetX, targetY } = getStageMetrics();
      setDamages((d) => [
        ...d.slice(-15),
        {
          id: `dmg-fx-${Date.now()}-${Math.random()}`,
          x: targetX,
          y: targetY - 20,
          damage: meta.damage,
          isCrit: true,
          color: '#f43f5e',
        },
      ]);

      // Credit special effect damage to real sender on Leaderboard
      const isLocal = senderName === playerName;
      const senderAvatarUrl = isLocal ? undefined : viewerAvatarsRef.current.get(senderName);
      setLeaderboard((prevUsers) => {
        const idx = prevUsers.findIndex((u) =>
          isLocal ? u.isPlayer : u.name === senderName && !u.isPlayer
        );
        if (idx >= 0) {
          return prevUsers.map((u, i) =>
            i !== idx
              ? u
              : {
                  ...u,
                  avatarUrl: senderAvatarUrl || u.avatarUrl,
                  damage: u.damage + meta.damage,
                  hits: u.hits + 1,
                  favoriteWeapon: `⚡ ${meta.title}`,
                }
          );
        }
        return [
          ...prevUsers,
          {
            id: isLocal ? 'player-id' : `viewer-${senderName}`,
            rank: prevUsers.length + 1,
            name: senderName,
            role: isLocal ? 'Chủ Phòng' : 'Khán Giả Live',
            avatar: isLocal ? '😈' : '🎥',
            avatarUrl: senderAvatarUrl,
            damage: meta.damage,
            hits: 1,
            favoriteWeapon: `⚡ ${meta.title}`,
            title: 'Báo Thủ Hạng Nặng',
            isPlayer: isLocal,
          },
        ].slice(0, 30);
      });

      const line = triggerBossTauntRef.current(
        isLikeStorm ? 'likeStorm' : 'storm',
        senderName,
        true
      );

      if (isLikeStorm) {
        setChatMessages((prev) => [
          ...prev.slice(-30),
          {
            id: `storm-${Date.now()}`,
            sender: senderName,
            role: 'Top 100 Tim',
            avatar: '🕊️',
            avatarUrl: senderAvatarUrl,
            message: line,
            highlight: true,
            timestamp: Date.now(),
          },
        ]);
      }

      effectTimerRef.current = setTimeout(() => {
        setActiveEffect(null);
      }, 4200);
    },
    [currentHp, getStageMetrics, playerName]
  );

  const triggerSpecialEffectRef = useRef(triggerSpecialEffect);
  useEffect(() => {
    triggerSpecialEffectRef.current = triggerSpecialEffect;
  }, [triggerSpecialEffect]);

  // Process Like Round Cycle (100 likes -> Top Liker summons Pigeon Storm!)
  const recordLikesForCycle = useCallback((sender: string, amount: number) => {
    const prevUserCount = likeRoundCountsRef.current.get(sender) || 0;
    likeRoundCountsRef.current.set(sender, prevUserCount + amount);

    let currentBestName = sender;
    let currentBestVal = 0;
    likeRoundCountsRef.current.forEach((val, key) => {
      if (val > currentBestVal) {
        currentBestVal = val;
        currentBestName = key;
      }
    });
    setTopLikerLabel(`${currentBestName} (${currentBestVal})`);

    likeRoundTotalRef.current += amount;
    if (likeRoundTotalRef.current >= 100) {
      likeRoundTotalRef.current = likeRoundTotalRef.current % 100;
      likeRoundCountsRef.current.clear();
      setLikeRoundProgress(likeRoundTotalRef.current);
      triggerSpecialEffectRef.current(currentBestName, 'pigeon_storm', true);
    } else {
      setLikeRoundProgress(likeRoundTotalRef.current);
    }
  }, []);

  // Determine boss phase & Rage Heal when HP changes
  useEffect(() => {
    const maxHp = currentBoss.maxHp;
    const hpPercent = (currentHp / maxHp) * 100;
    let newPhase: BossPhase = 'SMUG';

    if (currentHp <= 0) {
      newPhase = 'DEFEATED';
    } else if (hpPercent <= 25) {
      newPhase = 'CRYING';
    } else if (hpPercent <= 50) {
      newPhase = 'PANIC';
    } else if (hpPercent <= 80) {
      newPhase = 'ANGRY';
    } else {
      newPhase = 'SMUG';
    }

    if (hpPercent > 0 && hpPercent <= 35 && !hasTriggeredRageRef.current) {
      hasTriggeredRageRef.current = true;
      setIsRaging(true);
      const rageLine = triggerBossTauntRef.current('rage', playerName, true);
      setChatMessages((prev) => [
        ...prev.slice(-30),
        {
          id: `rage-${Date.now()}`,
          sender: currentBoss.shortName,
          role: 'Nộ Khí',
          avatar: '🤬',
          message: rageLine,
          highlight: true,
          timestamp: Date.now(),
        },
      ]);

      setTimeout(() => {
        setIsRaging(false);
        setCurrentHp((hp) => (hp > 0 ? Math.min(maxHp, hp + Math.round(maxHp * 0.12)) : hp));
        triggerBossTauntRef.current('healSuccess', playerName, true);
      }, 2400);
    }

    if (newPhase !== phase) {
      setPhase(newPhase);
      if (newPhase === 'DEFEATED') {
        sounds.playVictory();
        triggerBossTauntRef.current('knockout', playerName, true);
        resetVotingState();
        setIsVictoryOpen(true);
      }
    }
  }, [currentHp, phase, currentBoss, playerName, resetVotingState]);

  // Keep boss phase clean without spawning fake offline chatters

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    sounds.setMuted(next);
    bossTts.setMuted(next);
  };

  const playWeaponSound = useCallback((item: WeaponItem) => {
    switch (item.splatType) {
      case 'slipper':
        sounds.playSlipper();
        break;
      case 'paper':
        sounds.playPaper();
        break;
      case 'tea':
        sounds.playTeaSplat();
        break;
      case 'keyboard':
        sounds.playKeyboard();
        break;
      case 'durian':
        sounds.playDurian();
        break;
      case 'cake':
        sounds.playCake();
        break;
      case 'glove':
        sounds.playBoxingGlove();
        break;
      case 'rocket':
        sounds.playRocket();
        break;
      default:
        sounds.playSlipper();
    }
  }, []);

  const launchAttack = useCallback(
    (
      item: WeaponItem,
      clientOriginX?: number,
      clientOriginY?: number,
      isBot: boolean = false,
      botName?: string,
      avatarUrl?: string
    ) => {
      if (currentHp <= 0) return;

      const { stageRect, width, height, targetX: bossX, targetY: bossY } = getStageMetrics();

      const startX =
        clientOriginX !== undefined && stageRect
          ? clientOriginX - stageRect.left
          : width * 0.34 + (Math.random() * 110 - 55);
      const startY =
        clientOriginY !== undefined && stageRect
          ? clientOriginY - stageRect.top
          : height - 90;

      const targetX = bossX + (Math.random() * 54 - 27);
      const targetY = bossY + (Math.random() * 38 - 19);

      const isCrit = Math.random() < 0.25;
      const baseDmg = Math.round(item.damage * comboMultiplier * (isCrit ? 1.6 : 1));
      const senderName = isBot ? botName || 'Đồng Nghiệp' : playerName;
      const resolvedAvatarUrl =
        avatarUrl || (isBot ? viewerAvatarsRef.current.get(senderName) : undefined);

      const projectileId = `proj-${Date.now()}-${Math.random()}`;
      const newProj: Projectile = {
        id: projectileId,
        itemId: item.id,
        emoji: item.emoji,
        startX,
        startY,
        targetX,
        targetY,
        currentX: startX,
        currentY: startY,
        rotation: Math.random() * 60 - 30,
        scale: 0.8,
        progress: 0,
        splatType: item.splatType,
        damage: baseDmg,
        isCrit,
        senderName,
        avatarUrl: resolvedAvatarUrl,
      };

      setProjectiles((prev) => [...prev, newProj]);

      if (!isBot) {
        setComboCount((prev) => {
          const next = prev + 1;
          if (next === 10 || next === 25 || next === 50) {
            sounds.playComboUp();
          }
          return next;
        });

        if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
        comboTimerRef.current = setTimeout(() => {
          setComboCount(0);
        }, 2200);

        setLikes((prev) => prev + 1);
        recordLikesForCycle(playerName, 1);
      }
    },
    [currentHp, comboMultiplier, playerName, recordLikesForCycle, getStageMetrics]
  );

  // Main 60fps projectile animation and collision loop
  useEffect(() => {
    let animId: number;

    const updateLoop = () => {
      setProjectiles((prev) => {
        if (prev.length === 0) return prev;

        const nextList: Projectile[] = [];

        prev.forEach((p) => {
          const newProgress = p.progress + 0.075;

          if (newProgress >= 1) {
            const hitWeapon = WEAPONS.find((w) => w.id === p.itemId) || selectedWeapon;
            playWeaponSound(hitWeapon);
            sounds.playBossGroan(phase);

            setIsHurt(true);
            setTimeout(() => setIsHurt(false), 200);

            setCurrentHp((hp) => Math.max(0, hp - p.damage));
            setTotalHits((h) => h + 1);

            const splatId = `splat-${Date.now()}-${Math.random()}`;
            setSplats((s) => [
              ...s.slice(-15),
              {
                id: splatId,
                x: p.targetX,
                y: p.targetY,
                type: p.splatType,
                color: '#fff',
                size: Math.random() * 24 + 28,
                rotation: Math.random() * 360,
                alpha: 1,
              },
            ]);

            const dmgId = `dmg-${Date.now()}-${Math.random()}`;
            setDamages((d) => [
              ...d.slice(-15),
              {
                id: dmgId,
                x: p.targetX + (Math.random() * 26 - 13),
                y: p.targetY - 14,
                damage: p.damage,
                isCrit: p.isCrit,
                color: p.isCrit ? '#ef4444' : '#f59e0b',
              },
            ]);

            if (p.splatType === 'cake') setCakeSplats((c) => c + 1);
            if (p.splatType === 'tea') setTeaSplats((t) => t + 1);
            if (p.splatType === 'slipper') setSlipperMarks((m) => m + 1);
            if (p.splatType === 'durian') setDurianHits((d) => d + 1);

            // Always react with fresh boss dialogue & voice
            triggerBossTauntRef.current(hitWeapon.splatType as TauntCategory, p.senderName);

            const weaponLabel = `${hitWeapon.emoji} ${hitWeapon.name}`;
            const senderAvatarUrl = p.avatarUrl || viewerAvatarsRef.current.get(p.senderName);
            if (p.senderName === playerName) {
              setPlayerDamage((d) => d + p.damage);
              setPlayerHits((h) => h + 1);

              setLeaderboard((prevUsers) => {
                const idx = prevUsers.findIndex((u) => u.isPlayer);
                if (idx >= 0) {
                  return prevUsers.map((u, i) => {
                    if (i !== idx) return u;
                    const newTotal = u.damage + p.damage;
                    const newHits = u.hits + 1;
                    return {
                      ...u,
                      name: playerName,
                      damage: newTotal,
                      hits: newHits,
                      favoriteWeapon: weaponLabel,
                      title:
                        newTotal > 30000
                          ? 'Kẻ Hủy Diệt Sếp'
                          : newTotal > 15000
                          ? 'Chiến Thần Ném Dép'
                          : newTotal > 5000
                          ? 'Báo Thủ Ưu Tú'
                          : 'Báo Thủ Mới Nổi',
                    };
                  });
                }
                return [
                  ...prevUsers,
                  {
                    id: 'player-id',
                    rank: prevUsers.length + 1,
                    name: playerName,
                    role: 'Chủ Phòng',
                    avatar: '😈',
                    damage: p.damage,
                    hits: 1,
                    favoriteWeapon: weaponLabel,
                    title: 'Báo Thủ Mới Nổi',
                    isPlayer: true,
                  },
                ].slice(0, 30);
              });
            } else {
              setLeaderboard((prevUsers) => {
                const idx = prevUsers.findIndex((u) => u.name === p.senderName && !u.isPlayer);
                if (idx >= 0) {
                  return prevUsers.map((u, i) =>
                    i !== idx
                      ? u
                      : {
                          ...u,
                          avatarUrl: senderAvatarUrl || u.avatarUrl,
                          damage: u.damage + p.damage,
                          hits: u.hits + 1,
                          favoriteWeapon: weaponLabel,
                        }
                  );
                }
                return [
                  ...prevUsers,
                  {
                    id: `viewer-${p.senderName}`,
                    rank: prevUsers.length + 1,
                    name: p.senderName,
                    role: 'Khán Giả Live',
                    avatar: '🎥',
                    avatarUrl: senderAvatarUrl,
                    damage: p.damage,
                    hits: 1,
                    favoriteWeapon: weaponLabel,
                    title: 'Khán Giả Nhiệt Huyết',
                  },
                ].slice(0, 30);
              });
            }

            // Record every real attacker into Boss's Blacklist
            const punishment = PUNISHMENTS[Math.floor(Math.random() * PUNISHMENTS.length)];
            const note = BOSS_NOTES[Math.floor(Math.random() * BOSS_NOTES.length)];
            const now = new Date();
            const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
              now.getMinutes()
            ).padStart(2, '0')}`;

            setBlacklist((b) => {
              const existingIndex = b.findIndex((item) => item.employeeName === p.senderName);
              if (existingIndex >= 0) {
                const updated = [...b];
                updated[existingIndex] = {
                  ...updated[existingIndex],
                  avatarUrl: senderAvatarUrl || updated[existingIndex].avatarUrl,
                  count: updated[existingIndex].count + 1,
                  totalDamage: updated[existingIndex].totalDamage + p.damage,
                  itemName: weaponLabel,
                  kpiPenalty: hitWeapon.kpiPenalty,
                  timestamp: timeStr,
                  bossNote: note,
                };
                const [latest] = updated.splice(existingIndex, 1);
                return [latest, ...updated];
              }
              return [
                {
                  id: `bl-${Date.now()}-${Math.random()}`,
                  employeeName: p.senderName,
                  avatar: p.senderName === playerName ? '😈' : '🎥',
                  avatarUrl: senderAvatarUrl,
                  itemName: weaponLabel,
                  count: 1,
                  totalDamage: p.damage,
                  kpiPenalty: hitWeapon.kpiPenalty,
                  punishment,
                  bossNote: note,
                  timestamp: timeStr,
                },
                ...b.slice(0, 30),
              ];
            });
          } else {
            const currentX = p.startX + (p.targetX - p.startX) * newProgress;
            const arc = Math.sin(newProgress * Math.PI) * 50;
            const currentY = p.startY + (p.targetY - p.startY) * newProgress - arc;
            const scale = 0.7 + (1 - newProgress) * 0.4;
            const rotation = p.rotation + 15;

            nextList.push({
              ...p,
              progress: newProgress,
              currentX,
              currentY,
              scale,
              rotation,
            });
          }
        });

        return nextList;
      });

      setSplats((prev) =>
        prev.map((s) => ({ ...s, alpha: s.alpha - 0.015 })).filter((s) => s.alpha > 0.1)
      );

      animId = requestAnimationFrame(updateLoop);
    };

    animId = requestAnimationFrame(updateLoop);
    return () => cancelAnimationFrame(animId);
  }, [playWeaponSound, phase, playerName, selectedWeapon]);

  // Clean damage pop numbers
  useEffect(() => {
    if (damages.length > 0) {
      const timer = setTimeout(() => {
        setDamages((prev) => prev.slice(1));
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [damages]);

  // Auto-Raid loop
  useEffect(() => {
    if (!isAutoSpam || currentHp <= 0) return;

    const interval = setInterval(() => {
      const randomWeapon = WEAPONS[Math.floor(Math.random() * WEAPONS.length)];
      const randomBot = BOT_CHATTERS[Math.floor(Math.random() * BOT_CHATTERS.length)];
      launchAttack(randomWeapon, undefined, undefined, true, randomBot.sender);
    }, 450);

    return () => clearInterval(interval);
  }, [isAutoSpam, currentHp, launchAttack]);

  const launchAttackRef = useRef(launchAttack);
  useEffect(() => {
    launchAttackRef.current = launchAttack;
  }, [launchAttack]);

  const recordLikesRef = useRef(recordLikesForCycle);
  useEffect(() => {
    recordLikesRef.current = recordLikesForCycle;
  }, [recordLikesForCycle]);

  const getStageMetricsRef = useRef(getStageMetrics);
  useEffect(() => {
    getStageMetricsRef.current = getStageMetrics;
  }, [getStageMetrics]);

  const mapChatToWeapon = (text: string): WeaponItem => {
    const lower = text.toLowerCase();
    if (lower.includes('tên lửa') || lower.includes('nghỉ việc') || lower.includes('đơn')) return WEAPONS[7];
    if (lower.includes('găng') || lower.includes('đấm')) return WEAPONS[6];
    if (lower.includes('bánh') || lower.includes('kem')) return WEAPONS[5];
    if (lower.includes('sầu riêng')) return WEAPONS[4];
    if (lower.includes('phím')) return WEAPONS[3];
    if (lower.includes('trà sữa') || lower.includes('trân châu')) return WEAPONS[2];
    if (lower.includes('báo cáo') || lower.includes('deadline')) return WEAPONS[1];
    return Math.random() < 0.45 ? WEAPONS[1] : WEAPONS[0];
  };

  const mapGiftToWeapon = (diamondCount: number): WeaponItem => {
    if (diamondCount >= 100) return WEAPONS[7];
    if (diamondCount >= 30) return WEAPONS[6];
    if (diamondCount >= 15) return WEAPONS[5];
    if (diamondCount >= 5) return WEAPONS[4];
    if (diamondCount >= 2) return WEAPONS[3];
    return WEAPONS[2];
  };

  const ensureWebSocket = useCallback((): Promise<WebSocket> => {
    return new Promise((resolve, reject) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        resolve(wsRef.current);
        return;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/tiktok`);
      wsRef.current = ws;

      ws.onopen = () => resolve(ws);
      ws.onerror = () => reject(new Error('Không kết nối được tới máy chủ Live.'));

      ws.onmessage = (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(event.data as string) as Record<string, unknown>;
        } catch {
          return;
        }

        if (data.type === 'status') {
          const status = String(data.status || '') as LiveConnectionStatus;
          setLiveStatus(status);
          if (status === 'connecting' || status === 'reconnecting') {
            setLiveError(data.message ? String(data.message) : '');
          } else if (status === 'connected') {
            const ch = String(data.uniqueId || '');
            setConnectedChannel(ch);
            setLiveError('');
            setViewers(0);
            setLikes(0);
            setChatMessages([
              {
                id: `sys-${Date.now()}`,
                sender: 'TikTok Module',
                role: 'Live',
                avatar: '📡',
                message: `Đã kết nối phòng Live @${ch}! Comment ném đồ, 100 Tim gọi Bồ Câu & Quà 20 Xu đang bật!`,
                highlight: true,
                timestamp: Date.now(),
              },
            ]);
            if (ch) {
              setRecentChannels((prev) => {
                const next = [ch, ...prev.filter((item) => item !== ch)].slice(0, 6);
                try {
                  localStorage.setItem('tiktok_recent_channels', JSON.stringify(next));
                } catch {
                  // Ignore storage quota errors
                }
                return next;
              });
            }
          } else if (status === 'offline') {
            setConnectedChannel('');
            if (data.message) {
              setLiveError(String(data.message));
            }
          } else if (status === 'error') {
            setConnectedChannel('');
            setLiveError(String(data.message || 'Không thể kết nối phòng TikTok Live.'));
          }
          return;
        }

        if (data.type === 'tiktok:stats' && data.stats) {
          setLiveStats(data.stats as LiveEventStats);
          return;
        }

        if (data.type === 'tiktok:viewers') {
          setViewers(Number(data.viewers || 0));
          return;
        }

        if (data.type === 'tiktok:follow') {
          const sender = String(data.sender || 'Bạn mới');
          const avatarUrl =
            typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : undefined;
          if (avatarUrl) viewerAvatarsRef.current.set(sender, avatarUrl);
          const line = triggerBossTauntRef.current('follow', sender);
          setChatMessages((prev) => [
            ...prev.slice(-30),
            {
              id: `tt-follow-${Date.now()}-${Math.random()}`,
              sender,
              role: 'Follow Mới',
              avatar: '➕',
              avatarUrl,
              message: line,
              timestamp: Date.now(),
            },
          ]);
          return;
        }

        if (data.type === 'tiktok:like') {
          const count = Number(data.count || 1);
          const total = Number(data.total || 0);
          const sender = String(data.sender || 'Khán giả');
          const avatarUrl =
            typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : undefined;
          if (avatarUrl) viewerAvatarsRef.current.set(sender, avatarUrl);
          if (total > 0) {
            setLikes(total);
          } else {
            setLikes((prev) => prev + count);
          }
          setComboCount((prev) => prev + Math.min(5, Math.max(1, Math.floor(count / 3))));
          recordLikesRef.current(sender, count);

          const { width, height } = getStageMetricsRef.current();
          const heartId = `heart-${Date.now()}-${Math.random()}`;
          const heartEmojis = ['❤️', '🔥', '💖', '⭐'];
          setHearts((prev) => [
            ...prev.slice(-20),
            {
              id: heartId,
              x: width - 170 - Math.random() * 24,
              y: height - 110,
              color: '#f43f5e',
              emoji: heartEmojis[Math.floor(Math.random() * heartEmojis.length)],
            },
          ]);
          setTimeout(() => {
            setHearts((prev) => prev.filter((h) => h.id !== heartId));
          }, 1200);

          if (count >= 5) {
            launchAttackRef.current(WEAPONS[0], undefined, undefined, true, sender, avatarUrl);
          }
          return;
        }

        if (data.type === 'tiktok:chat') {
          const sender = String(data.sender || 'Người xem');
          const message = String(data.message || '');
          const avatarUrl =
            typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : undefined;
          if (avatarUrl) viewerAvatarsRef.current.set(sender, avatarUrl);

          if (isVictoryOpenRef.current) {
            const voteChoice = parseVoteChoice(message);
            if (voteChoice) {
              castBossVoteRef.current(sender, voteChoice);
              const votedBoss = BOSS_PROFILES[voteChoice - 1];
              setChatMessages((prev) => [
                ...prev.slice(-30),
                {
                  id: `tt-vote-${Date.now()}-${Math.random()}`,
                  sender,
                  role: 'Vote Sếp',
                  avatar: '🗳️',
                  avatarUrl,
                  message: `Bấm ${voteChoice} chọn ${votedBoss?.shortName || 'Sếp'}!`,
                  highlight: true,
                  timestamp: Date.now(),
                },
              ]);
              return;
            }
          }

          const weapon = mapChatToWeapon(message);
          setChatMessages((prev) => [
            ...prev.slice(-30),
            {
              id: `tt-chat-${Date.now()}-${Math.random()}`,
              sender,
              role: 'TikTok',
              avatar: '💬',
              avatarUrl,
              message,
              timestamp: Date.now(),
            },
          ]);
          launchAttackRef.current(weapon, undefined, undefined, true, sender, avatarUrl);
          return;
        }

        if (data.type === 'tiktok:gift') {
          const sender = String(data.sender || 'Mạnh Thường Quân');
          const giftName = String(data.giftName || 'Quà TikTok');
          const diamondCount = Number(data.diamondCount || 1);
          const count = Number(data.count || 1);
          const totalDiamonds = diamondCount * count;
          const avatarUrl =
            typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : undefined;
          if (avatarUrl) viewerAvatarsRef.current.set(sender, avatarUrl);

          if (totalDiamonds >= 20 && totalDiamonds < 100) {
            triggerSpecialEffectRef.current(sender);
          } else if (totalDiamonds >= 100) {
            triggerBossTauntRef.current('ultimate', sender, true);
          }

          const weapon = mapGiftToWeapon(diamondCount);
          setChatMessages((prev) => [
            ...prev.slice(-30),
            {
              id: `tt-gift-${Date.now()}-${Math.random()}`,
              sender,
              role: `Quà ${totalDiamonds} Xu`,
              avatar: '🎁',
              avatarUrl,
              gift: { name: `${giftName} → ${weapon.name}`, emoji: weapon.emoji, count },
              message: '',
              highlight: totalDiamonds >= 20,
              timestamp: Date.now(),
            },
          ]);

          const throws = Math.min(8, Math.max(1, count));
          for (let i = 0; i < throws; i++) {
            setTimeout(() => {
              launchAttackRef.current(weapon, undefined, undefined, true, sender, avatarUrl);
            }, i * 90);
          }
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        setLiveStatus((prev) => (prev === 'connected' || prev === 'connecting' ? 'offline' : prev));
        setConnectedChannel('');
      };
    });
  }, []);

  const handleConnectLive = useCallback(
    async (channel: string) => {
      setLiveError('');
      setLiveStatus('connecting');
      try {
        const ws = await ensureWebSocket();
        ws.send(JSON.stringify({ type: 'connect', uniqueId: channel }));
      } catch (err) {
        setLiveStatus('error');
        setLiveError(err instanceof Error ? err.message : 'Lỗi kết nối WebSocket.');
      }
    },
    [ensureWebSocket]
  );

  // Auto-connect if URL has ?channel=...
  useEffect(() => {
    if (initialAutoChannel) {
      handleConnectLive(initialAutoChannel);
    }
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, [initialAutoChannel, handleConnectLive]);

  const handleDisconnectLive = () => {
    setLiveError('');
    setLiveStatus('offline');
    setConnectedChannel('');
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'disconnect' }));
    }
  };

  const handleResetGame = () => {
    handleSelectBoss(bossId);
  };

  const handleTapHeart = (e: React.MouseEvent) => {
    sounds.playHeart();
    setLikes((prev) => prev + 1);
    setComboCount((prev) => prev + 1);
    recordLikesForCycle(playerName, 1);

    const { width, height } = getStageMetrics();
    const heartId = `heart-${Date.now()}-${Math.random()}`;
    const heartEmojis = ['❤️', '🔥', '💖', '⭐', '💥'];
    setHearts((prev) => [
      ...prev.slice(-20),
      {
        id: heartId,
        x: width - 170 - (Math.random() * 26),
        y: height - 110,
        color: '#f43f5e',
        emoji: heartEmojis[Math.floor(Math.random() * heartEmojis.length)],
      },
    ]);
    void e;

    setTimeout(() => {
      setHearts((prev) => prev.filter((h) => h.id !== heartId));
    }, 1200);
  };

  const handleArenaClick = (e: React.MouseEvent) => {
    launchAttack(selectedWeapon, e.clientX, e.clientY, false);
  };

  const handleSendMessage = (text: string) => {
    if (isVictoryOpen) {
      const voteChoice = parseVoteChoice(text);
      if (voteChoice) {
        castBossVote(playerName, voteChoice);
        const votedBoss = BOSS_PROFILES[voteChoice - 1];
        setChatMessages((prev) => [
          ...prev,
          {
            id: `chat-vote-${Date.now()}`,
            sender: playerName,
            role: 'Vote Sếp',
            avatar: '🗳️',
            message: `Bấm ${voteChoice} chọn ${votedBoss?.shortName || 'Sếp'}!`,
            highlight: true,
            timestamp: Date.now(),
          },
        ]);
        return;
      }
    }

    const newMsg: ChatMessage = {
      id: `chat-${Date.now()}`,
      sender: playerName,
      role: 'Báo Thủ',
      avatar: '😈',
      message: text,
      timestamp: Date.now(),
    };
    setChatMessages((prev) => [...prev, newMsg]);
    launchAttack(mapChatToWeapon(text), undefined, undefined, false);
  };

  const handleChangePlayerName = () => {
    const input = window.prompt('Nhập tên của bạn để sếp ghi vào Sổ Thù Vặt:', playerName);
    if (input && input.trim()) {
      const cleanName = input.trim();
      setPlayerName(cleanName);
      setLeaderboard((prev) => prev.map((u) => (u.isPlayer ? { ...u, name: cleanName } : u)));
    }
  };

  const handleSimulateEvent = (
    kind: 'chat' | 'follow' | 'like50' | 'gift20' | 'gift100',
    specificEffect?: SpecialEffectType
  ) => {
    const demoNames = ['Minh Anh', 'Quốc Bảo', 'Thảo Vy', 'Hoàng Nam', 'Ngọc Diệp'];
    const name = demoNames[Math.floor(Math.random() * demoNames.length)];

    if (kind === 'chat') {
      const msgs = ['Ném báo cáo nè sếp!', 'Mời sếp trà sữa nè', 'Đáp dép tổ ong!'];
      const text = msgs[Math.floor(Math.random() * msgs.length)];
      setChatMessages((prev) => [
        ...prev.slice(-30),
        { id: `sim-${Date.now()}`, sender: name, role: 'Test Live', avatar: '💬', message: text, timestamp: Date.now() },
      ]);
      launchAttack(mapChatToWeapon(text), undefined, undefined, true, name);
    } else if (kind === 'follow') {
      const line = triggerBossTaunt('follow', name, true);
      setChatMessages((prev) => [
        ...prev.slice(-30),
        { id: `sim-f-${Date.now()}`, sender: name, role: 'Follow Mới', avatar: '➕', message: line, timestamp: Date.now() },
      ]);
    } else if (kind === 'like50') {
      setLikes((l) => l + 50);
      recordLikesForCycle(name, 50);
    } else if (kind === 'gift20') {
      triggerSpecialEffect(name, specificEffect);
    } else if (kind === 'gift100') {
      triggerBossTaunt('ultimate', name, true);
      for (let i = 0; i < 4; i++) {
        setTimeout(() => launchAttack(WEAPONS[7], undefined, undefined, true, name), i * 110);
      }
    }
  };

  const hasIncomingClose = projectiles.some((p) => p.progress > 0.55);
  const hasIncomingNear = projectiles.some((p) => p.progress > 0.4);

  const hostPanelProps = {
    boss: currentBoss,
    onSelectBoss: handleSelectBoss,
    playerName,
    onChangePlayerName: handleChangePlayerName,
    isMuted,
    onToggleMute: handleToggleMute,
    onResetGame: handleResetGame,
    liveStatus,
    connectedChannel,
    liveError,
    liveStats,
    recentChannels,
    onConnectLive: handleConnectLive,
    onDisconnectLive: handleDisconnectLive,
    onClearLiveError: () => setLiveError(''),
    selectedWeapon,
    onSelectWeapon: setSelectedWeapon,
    onManualThrow: () => launchAttack(selectedWeapon, undefined, undefined, false),
    isAutoSpam,
    onToggleAutoSpam: () => setIsAutoSpam((prev) => !prev),
    onTapHeart: handleTapHeart,
    onTriggerSpecialEffect: (fx?: SpecialEffectType) => triggerSpecialEffect(playerName, fx),
    onSimulateEvent: handleSimulateEvent,
    onOpenBlacklist: () => setIsBlacklistOpen(true),
    onClearBlacklist: () => setBlacklist([]),
    onOpenLeaderboard: () => setIsLeaderboardOpen(true),
    blacklistCount: blacklist.length,
    isVotingOpen: isVictoryOpen,
    voteCounts,
    voteSecondsLeft,
    isVotePaused,
    onToggleVotePause: () => setIsVotePaused((p) => !p),
    onAddVoteTime: () => setVoteSecondsLeft((s) => s + 10),
    onSimulateVotes: handleSimulateVotes,
    onConfirmVoteWinner: confirmVoteWinner,
    onCastHostVote: (choice: 1 | 2 | 3 | 4) => castBossVote(playerName, choice),
    onHidePanelForBroadcast: () => {
      setShowHostPanel(false);
      setIsMobileHostDrawerOpen(false);
    },
  };

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#050811] text-slate-100 flex items-center justify-center gap-5 select-none sm:p-3">
      {/* Studio Backdrop Glow */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(245,158,11,0.08),transparent_65%)] pointer-events-none" />

      {/* 1. CLEAN PUBLIC 9:16 TIKTOK LIVE STAGE (Capture this box in OBS / Live Studio!) */}
      <div
        ref={stageRef}
        className="relative w-full max-w-[472px] h-full sm:h-[min(95dvh,840px)] sm:rounded-[28px] sm:border sm:border-slate-800/90 bg-slate-950 shadow-[0_0_80px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col justify-between shrink-0"
      >
        {/* Background Ambience inside Frame */}
        <div className="absolute inset-0 bg-gradient-to-b from-indigo-950/45 via-slate-950 to-slate-950 -z-30 pointer-events-none" />
        <div className="absolute top-12 left-1/2 -translate-x-1/2 w-[340px] h-[240px] bg-amber-500/10 blur-[90px] rounded-full -z-20 pointer-events-none" />

        {/* Clean Broadcast Header (No admin inputs or buttons) */}
        <TikTokLiveHeader
          boss={currentBoss}
          currentHp={currentHp}
          maxHp={currentBoss.maxHp}
          phase={phase}
          viewers={viewers}
          likes={likes}
          likeRoundProgress={likeRoundProgress}
          topLikerLabel={topLikerLabel}
          comboCount={comboCount}
          comboMultiplier={comboMultiplier}
          liveStatus={liveStatus}
          connectedChannel={connectedChannel}
        />

        {/* Middle Arena: Left (Boss + Live Chat) | Right (BXH Đóng Góp + Sổ Thù Vặt) */}
        <main className="relative flex-1 min-h-0 flex items-stretch gap-1 overflow-hidden">
          <div className="flex-1 min-w-0 flex flex-col justify-between overflow-hidden">
            <div className="flex-1 min-h-0 flex items-center justify-center">
              <BossVisual
                boss={currentBoss}
                phase={phase}
                isHurt={isHurt}
                isRaging={isRaging}
                ttsPlaying={ttsPlaying}
                hasIncomingClose={hasIncomingClose}
                hasIncomingNear={hasIncomingNear}
                activeEffect={activeEffect}
                dialogue={bossDialogue}
                totalHits={totalHits}
                cakeSplats={cakeSplats}
                teaSplats={teaSplats}
                slipperMarks={slipperMarks}
                durianHits={durianHits}
                tomatoSplats={tomatoSplats}
                pigeonSplats={pigeonSplats}
                bossTargetRef={bossTargetRef}
                onClick={handleArenaClick}
              />
            </div>

            <LiveChatStream
              messages={chatMessages}
              onSendMessage={handleSendMessage}
              playerName={playerName}
              isVotingActive={isVictoryOpen}
            />
          </div>

          {/* Side-by-side Live Leaderboard & Blacklist visible to Audience */}
          <LiveSidePanel
            users={leaderboard}
            blacklist={blacklist}
            onOpenLeaderboard={() => setIsLeaderboardOpen(true)}
            onOpenBlacklist={() => setIsBlacklistOpen(true)}
          />
        </main>

        {/* Clean Broadcast Viewer Guide Strip */}
        <footer className="w-full px-3 py-1.5 bg-slate-950/90 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-300 font-semibold shrink-0 z-20">
          <span>💬 Comment: Ném đồ</span>
          <span>·</span>
          <span>❤️ 100 Tim: Bồ Câu</span>
          <span>·</span>
          <span className="text-amber-300 font-bold">🎁 20 Xu: 5 Bão Hiệu Ứng</span>
        </footer>

        {/* Projectiles, Splats, Floating Damages & Hearts scoped inside 9:16 Live Stage */}
        <FloatingEffects
          projectiles={projectiles}
          splats={splats}
          damages={damages}
          hearts={hearts}
        />

        {/* Audience 1-2-3-4 Boss Voting Overlay scoped inside 9:16 Live Stage */}
        <VictoryModal
          isOpen={isVictoryOpen}
          currentBoss={currentBoss}
          defeatQuote={bossDialogue}
          onCastVote={(choice) => castBossVote(playerName, choice)}
          voteCounts={voteCounts}
          recentVotes={recentVotes}
          secondsLeft={voteSecondsLeft}
          isPaused={isVotePaused}
          playerDamage={playerDamage}
          playerHits={playerHits}
          playerName={playerName}
        />
      </div>

      {/* 2. SEPARATE PRIVATE HOST CONTROL PANEL (Desktop side-by-side, hidden in OBS ?view=live mode) */}
      {!isObsLiveMode && showHostPanel && (
        <div className="hidden lg:block w-[370px] xl:w-[395px] h-[min(95dvh,840px)] shrink-0 z-20">
          <HostControlPanel {...hostPanelProps} />
        </div>
      )}

      {/* Discreet Corner Button to Open Host Control Panel (Mobile always; Desktop only when hidden) */}
      {!isObsLiveMode && (
        <button
          type="button"
          onClick={() => {
            if (window.innerWidth >= 1024) {
              setShowHostPanel(true);
            } else {
              setIsMobileHostDrawerOpen(true);
            }
          }}
          className={`fixed bottom-3 right-3 z-30 px-3 py-2 rounded-full bg-slate-900/90 hover:bg-slate-800 text-amber-300 border border-amber-500/40 shadow-xl text-xs font-black flex items-center gap-1.5 transition-all active:scale-95 ${
            showHostPanel ? 'lg:hidden' : ''
          }`}
          title="Mở Bảng Điều Khiển Riêng"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Bảng Điều Khiển</span>
        </button>
      )}

      {/* Mobile Host Control Drawer */}
      {!isObsLiveMode && isMobileHostDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm p-3 flex items-center justify-center lg:hidden">
          <div className="w-full max-w-[425px] h-[90dvh]">
            <HostControlPanel
              {...hostPanelProps}
              isDrawer={true}
              onCloseDrawer={() => setIsMobileHostDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Full Inspection Modals (when clicking BXH or Sổ Thù Vặt) */}
      <BlacklistModal
        isOpen={isBlacklistOpen}
        onClose={() => setIsBlacklistOpen(false)}
        entries={blacklist}
        onClearBlacklist={() => setBlacklist([])}
      />

      <LeaderboardPanel
        users={leaderboard}
        isOpen={isLeaderboardOpen}
        onClose={() => setIsLeaderboardOpen(false)}
        isFloatingOverlay={true}
      />
    </div>
  );
}

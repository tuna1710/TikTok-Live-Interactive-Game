(() => {
  const socket = io();

  // ==========================================
  // 1. RESPONSIVE 9:16 SCALING
  // ==========================================
  const gameContainer = document.getElementById('game-container');
  function fitScale() {
    const scaleX = window.innerWidth / 1080;
    const scaleY = window.innerHeight / 1920;
    const scale = Math.min(scaleX, scaleY);
    gameContainer.style.transform = `scale(${scale})`;
  }
  window.addEventListener('resize', fitScale);
  fitScale();

  // ==========================================
  // 2. DOM REFERENCES
  // ==========================================
  const roundTimerPill = document.getElementById('round-timer-pill');
  const livePill = document.getElementById('live-pill');
  const btnSound = document.getElementById('btn-sound');
  const bossCardEl = document.getElementById('boss-card');
  const bossLevelEl = document.getElementById('boss-level');
  const bossNameEl = document.getElementById('boss-name');
  const bossPhaseBadgeEl = document.getElementById('boss-phase-badge');
  const playerBossPillEl = document.getElementById('player-boss-pill');
  const bossTitleEl = document.getElementById('boss-title');
  const bossHpValEl = document.getElementById('boss-hp-val');
  const bossMaxHpEl = document.getElementById('boss-max-hp');
  const hpBarDelay = document.getElementById('hp-bar-delay');
  const hpBarFill = document.getElementById('hp-bar-fill');
  const bossShieldRowEl = document.getElementById('boss-shield-row');
  const bossShieldValEl = document.getElementById('boss-shield-val');
  const shieldBarFillEl = document.getElementById('shield-bar-fill');
  const rageBanner = document.getElementById('rage-banner');
  const rageTimerEl = document.getElementById('rage-timer');
  const likeCountText = document.getElementById('like-count-text');
  const likeBarFill = document.getElementById('like-bar-fill');
  const bossSpeech = document.getElementById('boss-speech');
  const bossSpeechText = document.getElementById('boss-speech-text');
  const attackFeed = document.getElementById('attack-feed');
  const bigBanner = document.getElementById('big-banner');
  const bigBannerIcon = document.getElementById('big-banner-icon');
  const bigBannerTitle = document.getElementById('big-banner-title');
  const bigBannerSub = document.getElementById('big-banner-sub');
  const lbDamageEl = document.getElementById('lb-damage');
  const lbDonorsEl = document.getElementById('lb-donors');
  const commentListEl = document.getElementById('comment-list');
  const commentCountPillEl = document.getElementById('comment-count-pill');
  const voteModal = document.getElementById('vote-modal');
  const voteDefeatedSub = document.getElementById('vote-defeated-sub');
  const voteDefeatedTitle = document.getElementById('vote-defeated-title');
  const voteTimerEl = document.getElementById('vote-timer');
  const voteQuoteEl = document.getElementById('vote-quote');
  const voteOptionsEl = document.getElementById('vote-options');
  const voteRecentEl = document.getElementById('vote-recent');

  // ==========================================
  // 3. AUDIO (WEB AUDIO SFX + PRIORITY TTS QUEUE)
  // ==========================================
  let soundEnabled = true;
  let audioCtx = null;
  let ttsPlaying = false;
  let lastTtsTime = 0;
  const ttsQueue = [];
  let activeSpeechPriority = -1;
  let activeSpeechUntil = 0;

  btnSound.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    btnSound.textContent = soundEnabled ? '🔊 Âm thanh: BẬT' : '🔇 Âm thanh: TẮT';
    if (soundEnabled && !audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
  });

  function ensureAudioCtx() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (_) {
        return null;
      }
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSfx(type) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === 'whoosh') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.16);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (type === 'splat') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.18);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (type === 'slap') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.12);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === 'boom') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.55);
      gain.gain.setValueAtTime(0.38, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.57);
    }
  }

  function processTtsQueue() {
    if (!soundEnabled || ttsPlaying || ttsQueue.length === 0) return;
    const nextItem = ttsQueue.shift();
    if (!nextItem || !nextItem.text) {
      processTtsQueue();
      return;
    }
    lastTtsTime = Date.now();
    ttsPlaying = true;
    const audio = new Audio(`/api/tts?text=${encodeURIComponent(nextItem.text)}`);
    audio.volume = 0.92;
    const finish = () => {
      ttsPlaying = false;
      processTtsQueue();
    };
    audio.onended = finish;
    audio.onerror = finish;
    audio.play().catch(finish);
  }

  function speakBoss(text, priority = 0) {
    if (!soundEnabled || !text) return;
    const now = Date.now();
    if (priority >= 2) {
      // Gift priority: queue it, sort descending by priority, cap queue at 5
      ttsQueue.push({ text, priority, ts: now });
      ttsQueue.sort((a, b) => (b.priority - a.priority) || (a.ts - b.ts));
      if (ttsQueue.length > 5) ttsQueue.length = 5;
      processTtsQueue();
      return;
    }
    // Regular comment/follow/like: only speak if queue is idle and cooldown passed
    if (ttsPlaying || ttsQueue.length > 0 || now - lastTtsTime < 2800) return;
    ttsQueue.push({ text, priority, ts: now });
    processTtsQueue();
  }

  let speechHideTimer = null;
  function showBossSpeech(text, speak = true, priority = 0) {
    if (!text) return;
    const now = Date.now();
    if (now < activeSpeechUntil && priority < activeSpeechPriority) {
      if (speak && priority >= 2) speakBoss(text, priority);
      return;
    }
    const duration = priority >= 2 ? 4400 : 3000;
    activeSpeechPriority = priority;
    activeSpeechUntil = now + duration;
    bossSpeechText.textContent = text;
    bossSpeech.classList.remove('hidden');
    clearTimeout(speechHideTimer);
    speechHideTimer = setTimeout(() => {
      bossSpeech.classList.add('hidden');
      activeSpeechPriority = -1;
      activeSpeechUntil = 0;
    }, duration);
    if (speak) speakBoss(text, priority);
  }

  let bigBannerTimer = null;
  function showBigBanner(icon, title, sub, duration = 2600) {
    bigBannerIcon.textContent = icon;
    bigBannerTitle.textContent = title;
    bigBannerSub.textContent = sub;
    bigBanner.classList.remove('hidden');
    clearTimeout(bigBannerTimer);
    bigBannerTimer = setTimeout(() => {
      bigBanner.classList.add('hidden');
    }, duration);
  }

  function pushFeedToast(text, tier) {
    const div = document.createElement('div');
    div.className = `feed-toast ${tier >= 4 ? 'tier4' : ''}`;
    div.textContent = text;
    attackFeed.prepend(div);
    while (attackFeed.children.length > 4) {
      attackFeed.lastChild.remove();
    }
    setTimeout(() => {
      div.remove();
    }, 4000);
  }

  // ==========================================
  // 4. CANVAS ARENA & PHYSICS ENTITIES
  // ==========================================
  const canvas = document.getElementById('arena-canvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;   // 1080
  const H = canvas.height;  // 1060

  const BOSS_POS = { x: 540, y: 520 };

  let currentBoss = {
    level: 1,
    name: 'Sếp Bụng Bự',
    title: 'Trưởng Phòng KPI',
    hp: 1000,
    maxHp: 1000,
    status: 'NORMAL',
    skin: 'fat_boss'
  };

  // Visual Boss state
  const bossAnim = {
    shakeX: 0,
    shakeY: 0,
    tilt: 0,
    hurtUntil: 0,
    dizzyUntil: 0,
    wetUntil: 0,
    knockout: false,
    knockoutY: 0
  };

  let screenShake = 0;
  let screenFlash = 0;
  const projectiles = [];
  const splats = [];
  const particles = [];
  const floatingTexts = [];
  const pigeons = [];
  const shockwaves = [];
  const feathers = [];
  const confetti = [];
  const avatarCache = new Map();

  function getAvatarImg(url) {
    if (!url) return null;
    if (avatarCache.has(url)) return avatarCache.get(url);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    avatarCache.set(url, img);
    return img;
  }

  const WEAPON_META = {
    paper_plane: { emoji: '✈️', color: '#f8fafc', splat: null, sfx: 'whoosh' },
    crumpled_paper: { emoji: '📄', color: '#e2e8f0', splat: null, sfx: 'whoosh' },
    bird_poop: { emoji: '💩', color: '#f5f5f4', splat: 'poop', sfx: 'splat' },
    rotten_egg: { emoji: '🥚', color: '#facc15', splat: 'egg', sfx: 'splat' },
    pigeon_flock: { emoji: '🕊️', color: '#cbd5e1', splat: 'poop', sfx: 'splat' },
    slipper: { emoji: '🩴', color: '#38bdf8', splat: null, sfx: 'slap' },
    milk_tea: { emoji: '🧋', color: '#d97706', splat: 'milktea', sfx: 'splat' },
    pigeon_storm: { emoji: '🕊️', color: '#e2e8f0', splat: 'poop', sfx: 'splat' },
    ice_bucket: { emoji: '🪣', color: '#60a5fa', splat: 'water', sfx: 'splat' },
    chairman_visit: { emoji: '👔', color: '#ef4444', splat: null, sfx: 'boom' },
    kpi_bomb: { emoji: '💣', color: '#ef4444', splat: 'soot', sfx: 'boom' }
  };

  function spawnAttack(evt) {
    const meta = WEAPON_META[evt.weapon] || WEAPON_META.paper_plane;
    playSfx('whoosh');

    const startX = 160 + Math.random() * 760;
    const startY = H + 40;
    const targetX = BOSS_POS.x + (Math.random() - 0.5) * 110;
    const targetY = BOSS_POS.y - 60 + (Math.random() - 0.5) * 120;

    projectiles.push({
      startX,
      startY,
      targetX,
      targetY,
      progress: 0,
      speed: evt.tier >= 3 ? 0.026 : 0.034,
      arcHeight: 160 + Math.random() * 120,
      rotation: 0,
      rotSpeed: (Math.random() - 0.5) * 0.25,
      trail: [],
      emoji: meta.emoji,
      color: meta.color,
      splatType: meta.splat,
      hitSfx: meta.sfx,
      evt
    });

    if (evt.weapon === 'pigeon_flock' || evt.weapon === 'pigeon_storm') {
      const birdCount = evt.weapon === 'pigeon_storm' ? 9 : 4;
      for (let i = 0; i < birdCount; i++) {
        pigeons.push({
          x: -80 - i * 95,
          y: 120 + Math.random() * 180,
          vx: 8 + Math.random() * 4,
          wingPhase: Math.random() * Math.PI * 2
        });
      }
    }
  }

  function spawnConfetti(count = 75) {
    const colors = ['#fde047', '#38bdf8', '#fb7185', '#4ade80', '#c084fc', '#fb923c'];
    for (let i = 0; i < count; i++) {
      confetti.push({
        x: Math.random() * W,
        y: -20 - Math.random() * 260,
        vx: (Math.random() - 0.5) * 6,
        vy: 4 + Math.random() * 6,
        w: 10 + Math.random() * 10,
        h: 6 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        rotSpd: (Math.random() - 0.5) * 0.2,
        color: colors[i % colors.length],
        life: 1
      });
    }
  }

  function handleImpact(proj) {
    const { evt, targetX, targetY, splatType, hitSfx } = proj;
    playSfx(hitSfx || 'splat');

    const now = performance.now();
    bossAnim.hurtUntil = now + 450;
    bossAnim.shakeX = (Math.random() - 0.5) * 28;
    bossAnim.tilt = (Math.random() - 0.5) * 0.28;

    if (evt.tier >= 2) bossAnim.dizzyUntil = now + 2600;
    if (evt.weapon === 'ice_bucket' || evt.weapon === 'milk_tea') {
      bossAnim.wetUntil = now + 5000;
    }

    screenShake = evt.tier >= 4 ? 30 : evt.tier >= 3 ? 18 : evt.tier >= 1 ? 9 : 4;
    if (evt.tier >= 4) {
      screenFlash = 0.65;
    }

    // Shockwave ring for Tier 3+ or Bombs
    if (evt.tier >= 3 || evt.weapon === 'kpi_bomb' || evt.weapon === 'chairman_visit') {
      shockwaves.push({
        x: targetX,
        y: targetY,
        radius: 18,
        maxRadius: evt.tier >= 4 ? 420 : 240,
        color: evt.tier >= 4 ? '#fde047' : '#38bdf8',
        life: 1
      });
    }

    // Persistent splat on Boss
    if (splatType) {
      splats.push({
        dx: targetX - BOSS_POS.x,
        dy: targetY - BOSS_POS.y,
        type: splatType,
        radius: evt.tier >= 3 ? 36 : 24,
        seed: Math.random() * Math.PI * 2,
        expiresAt: now + 12000
      });
      if (splats.length > 18) splats.shift();
    }

    // Particles
    const pCount = evt.tier >= 4 ? 40 : evt.tier >= 2 ? 20 : 12;
    for (let i = 0; i < pCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 10;
      particles.push({
        x: targetX,
        y: targetY,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 3.5,
        size: 5 + Math.random() * 8,
        color: proj.color,
        life: 1
      });
    }

    // Floating damage text
    const isCrit = evt.tier >= 3 || Math.random() < 0.15;
    let dmgLabel = isCrit ? `🔥 CRIT -${evt.damage}!` : `-${evt.damage} HP`;
    let dmgColor = evt.tier >= 4 ? '#fde047' : isCrit ? '#fb7185' : '#ffffff';
    if (evt.absorbed > 0 && evt.hpDamage === 0) {
      dmgLabel = `🛡️ HẤP THỤ -${evt.absorbed}`;
      dmgColor = '#38bdf8';
    } else if (evt.shieldBroken) {
      dmgLabel = `💥 VỠ KHIÊN! -${evt.hpDamage} HP`;
      dmgColor = '#fde047';
    } else if (evt.isDodging) {
      dmgLabel = `☂️ NÉ 50%! -${evt.damage} HP`;
    }
    floatingTexts.push({
      x: targetX,
      y: targetY - 30,
      text: dmgLabel,
      color: dmgColor,
      scale: evt.tier >= 4 || evt.shieldBroken ? 1.45 : isCrit ? 1.25 : 1,
      life: 1
    });

    if (evt.taunt) {
      const priority = Number(evt.priority) || (evt.coins > 0 ? Math.max(2, (evt.tier || 1) + 1) : 0);
      const shouldSpeak = priority >= 1 || Math.random() < 0.35;
      showBossSpeech(evt.taunt, shouldSpeak, priority);
    }

    if (evt.tier >= 4) {
      showBigBanner('💥', evt.label.toUpperCase(), `${evt.user.nickname} tung đòn hủy diệt (-${evt.damage} HP)!`, 2400);
    }
  }

  // ==========================================
  // 5. DRAWING OFFICE, BOSS & ENTITIES
  // ==========================================
  function drawOfficeBackground(now) {
    // 1. Office Wall with subtle vertical panels & ceiling spotlight
    const wallGrad = ctx.createLinearGradient(0, 0, 0, 730);
    wallGrad.addColorStop(0, '#1e293b');
    wallGrad.addColorStop(0.45, '#334155');
    wallGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, W, 730);

    // Subtle wall paneling lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 2;
    for (let x = 90; x < W; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 730);
      ctx.stroke();
    }

    // Ceiling warm spotlight glow behind Boss
    const spotGrad = ctx.createRadialGradient(540, 60, 40, 540, 360, 580);
    spotGrad.addColorStop(0, 'rgba(253, 224, 71, 0.22)');
    spotGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.08)');
    spotGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = spotGrad;
    ctx.fillRect(0, 0, W, 730);

    // Baseboard trim
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 712, W, 22);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 712, W, 4);

    // 2. Office Floor with perspective depth
    const floorGrad = ctx.createLinearGradient(0, 734, 0, H);
    floorGrad.addColorStop(0, '#1e293b');
    floorGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 734, W, H - 734);

    // Floor tile lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 2;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(540 + i * 150, 734);
      ctx.lineTo(540 + i * 260, H);
      ctx.stroke();
    }

    // 3. Panoramic Office Window (Left) - Night City Skyline
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(48, 68, 284, 326, 12);
    ctx.clip();

    const skyGrad = ctx.createLinearGradient(48, 68, 48, 394);
    skyGrad.addColorStop(0, '#020617');
    skyGrad.addColorStop(0.6, '#1e3a8a');
    skyGrad.addColorStop(1, '#312e81');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(48, 68, 284, 326);

    // Moon / City glow
    ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
    ctx.beginPath();
    ctx.arc(270, 125, 20, 0, Math.PI * 2);
    ctx.fill();

    // City skyscrapers
    const buildings = [
      { x: 52, y: 230, w: 46, h: 170 },
      { x: 96, y: 185, w: 54, h: 215 },
      { x: 148, y: 245, w: 44, h: 155 },
      { x: 190, y: 165, w: 58, h: 235 },
      { x: 246, y: 215, w: 48, h: 185 },
      { x: 292, y: 250, w: 42, h: 150 }
    ];
    buildings.forEach((b, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#0f172a' : '#1e293b';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      // Lit windows
      ctx.fillStyle = 'rgba(250, 204, 21, 0.72)';
      for (let wy = b.y + 14; wy < 380; wy += 22) {
        for (let wx = b.x + 8; wx < b.x + b.w - 10; wx += 14) {
          if (((wx + wy + idx) % 3) !== 0) {
            ctx.fillRect(wx, wy, 7, 10);
          }
        }
      }
    });

    // Diagonal glass reflection
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(70, 68);
    ctx.lineTo(135, 68);
    ctx.lineTo(48, 260);
    ctx.lineTo(48, 195);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Window Frame & Mullions
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(48, 68, 284, 326, 12);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(190, 68);
    ctx.lineTo(190, 394);
    ctx.moveTo(48, 230);
    ctx.lineTo(332, 230);
    ctx.stroke();

    // 4. KPI Whiteboard (Right)
    ctx.save();
    // Board shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.roundRect(708, 86, 322, 246, 12);
    ctx.fill();

    // Board surface
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(700, 78, 322, 246, 12);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Subtle chart grid
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    for (let gy = 150; gy <= 285; gy += 34) {
      ctx.beginPath();
      ctx.moveTo(722, gy);
      ctx.lineTo(996, gy);
      ctx.stroke();
    }

    ctx.fillStyle = '#dc2626';
    ctx.font = '900 24px sans-serif';
    ctx.fillText('KPI THÁNG NÀY', 724, 118);

    // +200% pill
    ctx.fillStyle = '#fee2e2';
    ctx.beginPath();
    ctx.roundRect(928, 94, 76, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.font = '800 18px sans-serif';
    ctx.fillText('+200%', 938, 115);

    // Rising glowing red arrow
    ctx.shadowColor = 'rgba(239, 68, 68, 0.45)';
    ctx.shadowBlur = 10;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(732, 285);
    ctx.lineTo(805, 240);
    ctx.lineTo(875, 255);
    ctx.lineTo(975, 155);
    ctx.stroke();
    // Arrow head
    ctx.beginPath();
    ctx.moveTo(954, 156);
    ctx.lineTo(978, 152);
    ctx.lineTo(974, 176);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Sticky notes
    ctx.fillStyle = '#fde047';
    ctx.fillRect(722, 268, 42, 40);
    ctx.fillStyle = '#86efac';
    ctx.fillRect(772, 272, 40, 36);
    ctx.restore();

    // 5. Real-time Wall Clock
    const dt = new Date();
    const sec = dt.getSeconds() + dt.getMilliseconds() / 1000;
    const min = dt.getMinutes() + sec / 60;
    const hr = (dt.getHours() % 12) + min / 60;

    ctx.save();
    ctx.translate(540, 118);
    // Clock shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.arc(4, 6, 54, 0, Math.PI * 2);
    ctx.fill();

    // Clock face
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 7;
    ctx.stroke();

    // Hour ticks
    for (let i = 0; i < 12; i++) {
      const ang = (i * Math.PI) / 6;
      ctx.strokeStyle = i % 3 === 0 ? '#0f172a' : '#94a3b8';
      ctx.lineWidth = i % 3 === 0 ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * 38, Math.sin(ang) * 38);
      ctx.lineTo(Math.cos(ang) * 45, Math.sin(ang) * 45);
      ctx.stroke();
    }

    // Hour hand
    const hrAng = (hr * Math.PI) / 6 - Math.PI / 2;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(hrAng) * 24, Math.sin(hrAng) * 24);
    ctx.stroke();

    // Minute hand
    const minAng = (min * Math.PI) / 30 - Math.PI / 2;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(minAng) * 34, Math.sin(minAng) * 34);
    ctx.stroke();

    // Second hand
    const secAng = (sec * Math.PI) / 30 - Math.PI / 2;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(secAng) * 38, Math.sin(secAng) * 38);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function getBossPhase() {
    if (bossAnim.knockout || currentBoss.hp <= 0) return 'DEFEATED';
    const pct = currentBoss.maxHp > 0 ? currentBoss.hp / currentBoss.maxHp : 1;
    if (pct > 0.75) return 'SMUG';
    if (pct > 0.50) return 'ANGRY';
    if (pct > 0.25) return 'PANIC';
    return 'CRYING';
  }

  function drawBossAndChair(now) {
    const isHurt = now < bossAnim.hurtUntil;
    const isDizzy = now < bossAnim.dizzyUntil;
    const isWet = now < bossAnim.wetUntil;
    const isRaging = currentBoss.status === 'RAGE_HEAL';
    const phase = getBossPhase();
    const hasIncomingClose = projectiles.some((p) => p.progress > 0.55);

    const shiverX = isWet && !bossAnim.knockout ? Math.sin(now * 0.065) * 3.5 : 0;
    const idleBob = !bossAnim.knockout ? Math.sin(now * 0.0025) * 3 : 0;
    const bx = BOSS_POS.x + bossAnim.shakeX + shiverX;
    const by = BOSS_POS.y + bossAnim.shakeY + bossAnim.knockoutY + idleBob;

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(bossAnim.tilt + (bossAnim.knockout ? 0.55 : 0));

    // 1. Executive Leather Chair
    ctx.save();
    // Chair shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.beginPath();
    ctx.roundRect(-132, -190, 276, 300, 40);
    ctx.fill();

    // Chair backrest gradient
    const chairGrad = ctx.createLinearGradient(-135, -200, 135, 100);
    chairGrad.addColorStop(0, '#334155');
    chairGrad.addColorStop(0.5, '#1e293b');
    chairGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = chairGrad;
    ctx.beginPath();
    ctx.roundRect(-135, -200, 270, 300, 38);
    ctx.fill();
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Chair inner cushion & headrest
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-114, -182, 228, 255, 28);
    ctx.stroke();

    // Headrest pillow
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-78, -196, 156, 46, 18);
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Armrests
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-152, 35, 34, 120, 14);
    ctx.roundRect(118, 35, 34, 120, 14);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 2. Suit & Torso (by skin)
    const suitPalettes = {
      fat_boss: { top: '#475569', bot: '#1e293b', tie: '#ef4444', tieDark: '#991b1b' },
      bald_boss: { top: '#2563eb', bot: '#1e3a8a', tie: '#f59e0b', tieDark: '#b45309' },
      cold_boss: { top: '#4338ca', bot: '#1e1b4b', tie: '#94a3b8', tieDark: '#475569' },
      mega_boss: { top: '#b91c1c', bot: '#450a0a', tie: '#fbbf24', tieDark: '#b45309' }
    };
    const pal = suitPalettes[currentBoss.skin] || suitPalettes.fat_boss;

    const suitGrad = ctx.createLinearGradient(0, -40, 0, 190);
    suitGrad.addColorStop(0, pal.top);
    suitGrad.addColorStop(1, pal.bot);
    ctx.fillStyle = suitGrad;
    ctx.beginPath();
    ctx.ellipse(0, 68, 134, 128, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Pocket square (Gold / White)
    ctx.fillStyle = currentBoss.skin === 'mega_boss' ? '#fde047' : '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(52, 42);
    ctx.lineTo(86, 42);
    ctx.lineTo(78, 22);
    ctx.lineTo(60, 26);
    ctx.closePath();
    ctx.fill();

    // White Shirt V
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-48, -32);
    ctx.lineTo(48, -32);
    ctx.lineTo(0, 102);
    ctx.closePath();
    ctx.fill();

    // Suit Lapels
    ctx.fillStyle = pal.bot;
    ctx.beginPath();
    ctx.moveTo(-48, -32);
    ctx.lineTo(-76, 12);
    ctx.lineTo(-30, 56);
    ctx.lineTo(0, 102);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(48, -32);
    ctx.lineTo(76, 12);
    ctx.lineTo(30, 56);
    ctx.lineTo(0, 102);
    ctx.closePath();
    ctx.fill();

    // Tie
    const tieGrad = ctx.createLinearGradient(0, -30, 0, 95);
    tieGrad.addColorStop(0, pal.tie);
    tieGrad.addColorStop(1, pal.tieDark);
    ctx.fillStyle = tieGrad;
    ctx.beginPath();
    ctx.moveTo(-13, -28);
    ctx.lineTo(13, -28);
    ctx.lineTo(19, 68);
    ctx.lineTo(0, 96);
    ctx.lineTo(-19, 68);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Tie knot
    ctx.fillStyle = pal.tieDark;
    ctx.beginPath();
    ctx.roundRect(-14, -34, 28, 18, 5);
    ctx.fill();

    // 3. Neck & Ears
    let skinLight = '#ffedd5';
    let skinBase = '#fed7aa';
    let skinEdge = '#fdba74';
    if (isWet) {
      skinLight = '#dbeafe'; skinBase = '#93c5fd'; skinEdge = '#60a5fa';
    } else if (isRaging) {
      skinLight = '#fecaca'; skinBase = '#f87171'; skinEdge = '#ef4444';
    } else if (phase === 'ANGRY') {
      skinLight = '#fed7aa'; skinBase = '#fca5a5'; skinEdge = '#f87171';
    } else if (phase === 'CRYING') {
      skinLight = '#e0f2fe'; skinBase = '#bae6fd'; skinEdge = '#7dd3fc';
    } else if (phase === 'DEFEATED') {
      skinLight = '#e2e8f0'; skinBase = '#cbd5e1'; skinEdge = '#94a3b8';
    }

    // Neck
    ctx.fillStyle = skinEdge;
    ctx.fillRect(-26, -48, 52, 30);

    // Ears
    ctx.fillStyle = skinBase;
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(-86, -102, 14, 22, -0.15, 0, Math.PI * 2);
    ctx.ellipse(86, -102, 14, 22, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4. Boss Head with 3D radial shading
    const headGrad = ctx.createRadialGradient(-24, -135, 16, 0, -105, 92);
    headGrad.addColorStop(0, skinLight);
    headGrad.addColorStop(0.65, skinBase);
    headGrad.addColorStop(1, skinEdge);
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(0, -105, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Cheek blush / stress flush
    ctx.fillStyle = phase === 'ANGRY' || isRaging ? 'rgba(239, 68, 68, 0.35)' : 'rgba(251, 146, 60, 0.22)';
    ctx.beginPath();
    ctx.ellipse(-50, -82, 18, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(50, -82, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // 5. Hair & Skin-specific Accessories
    if (currentBoss.skin === 'bald_boss') {
      // Side hair tufts
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(-80, -112, 17, 0, Math.PI * 2);
      ctx.arc(80, -112, 17, 0, Math.PI * 2);
      ctx.fill();
      // Glossy bald shine
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.ellipse(-26, -162, 24, 10, -0.35, 0, Math.PI * 2);
      ctx.fill();
      // Neat Mustache
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.ellipse(-14, -78, 16, 6, -0.15, 0, Math.PI * 2);
      ctx.ellipse(14, -78, 16, 6, 0.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (currentBoss.skin === 'mega_boss') {
      // Distinguished silver hair
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, -124, 86, Math.PI * 0.96, Math.PI * 2.04);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Golden Crown
      ctx.save();
      ctx.translate(0, -196);
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-36, 12);
      ctx.lineTo(-44, -22);
      ctx.lineTo(-18, -4);
      ctx.lineTo(0, -28);
      ctx.lineTo(18, -4);
      ctx.lineTo(44, -22);
      ctx.lineTo(36, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else {
      // Hair for fat_boss / cold_boss
      ctx.fillStyle = currentBoss.skin === 'cold_boss' ? '#0f172a' : '#1e293b';
      ctx.beginPath();
      ctx.arc(0, -125, 86, Math.PI * 0.98, Math.PI * 2.02);
      ctx.fill();
      // Side part wave
      ctx.beginPath();
      ctx.ellipse(-26, -164, 38, 16, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Facial Expressions (5 Phases + Blink + TTS Lip-sync)
    const isBlinking = !isHurt && !bossAnim.knockout && (now % 3400) < 140;
    const isSpeaking = ttsPlaying && !isHurt && !bossAnim.knockout;

    ctx.strokeStyle = '#0f172a';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (bossAnim.knockout || isHurt) {
      // X / > < eyes
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-44, -126); ctx.lineTo(-20, -110);
      ctx.moveTo(-20, -126); ctx.lineTo(-44, -110);
      ctx.moveTo(20, -126); ctx.lineTo(44, -110);
      ctx.moveTo(44, -126); ctx.lineTo(20, -110);
      ctx.stroke();

      // Wide screaming mouth
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.ellipse(0, -62, 24, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      // Tongue
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(0, -52, 13, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Eyebrows by phase
      ctx.lineWidth = 6;
      ctx.beginPath();
      if (phase === 'SMUG') {
        // One raised smug brow, one angled
        ctx.moveTo(-50, -138); ctx.quadraticCurveTo(-32, -148, -14, -134);
        ctx.moveTo(14, -130); ctx.lineTo(50, -138);
      } else if (phase === 'ANGRY' || isRaging) {
        // Sharp V angry brows
        ctx.moveTo(-50, -142); ctx.lineTo(-14, -126);
        ctx.moveTo(50, -142); ctx.lineTo(14, -126);
      } else {
        // Worried / sad upturned brows (PANIC / CRYING)
        ctx.moveTo(-50, -126); ctx.lineTo(-14, -140);
        ctx.moveTo(50, -126); ctx.lineTo(14, -140);
      }
      ctx.stroke();

      // Eyes (with natural blink)
      if (isBlinking) {
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(-44, -114); ctx.lineTo(-18, -114);
        ctx.moveTo(18, -114); ctx.lineTo(44, -114);
        ctx.stroke();
      } else {
        // Eye whites for PANIC / CRYING / ANGRY
        const eyeR = phase === 'PANIC' ? 14 : 11;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-31, -114, eyeR, 0, Math.PI * 2);
        ctx.arc(31, -114, eyeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Pupils
        const pupilR = phase === 'PANIC' ? 4.5 : 6.5;
        const lookX = phase === 'SMUG' ? 3 : 0;
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-31 + lookX, -114, pupilR, 0, Math.PI * 2);
        ctx.arc(31 + lookX, -114, pupilR, 0, Math.PI * 2);
        ctx.fill();

        // Eye catchlight
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-33 + lookX, -117, 2.2, 0, Math.PI * 2);
        ctx.arc(29 + lookX, -117, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Nose
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, -90, 9, 0.2, Math.PI - 0.2);
      ctx.stroke();

      // Mouth (TTS lip-sync or Phase expression)
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4.5;
      if (isSpeaking) {
        const mouthH = 6 + Math.abs(Math.sin(now * 0.026)) * 12;
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.ellipse(0, -64, 18, mouthH, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (isRaging || phase === 'ANGRY') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(-22, -72, 44, 15, 6);
        ctx.fill();
        ctx.stroke();
      } else if (phase === 'PANIC') {
        ctx.beginPath();
        ctx.moveTo(-22, -62);
        ctx.quadraticCurveTo(-11, -70, 0, -62);
        ctx.quadraticCurveTo(11, -54, 22, -62);
        ctx.stroke();
      } else if (phase === 'CRYING') {
        ctx.beginPath();
        ctx.arc(0, -52, 20, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else {
        // SMUG smirk
        ctx.beginPath();
        ctx.moveTo(-20, -65);
        ctx.quadraticCurveTo(4, -60, 24, -74);
        ctx.stroke();
      }
    }

    // Glasses for cold_boss (drawn over eyes)
    if (currentBoss.skin === 'cold_boss') {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4.5;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.beginPath();
      ctx.roundRect(-54, -130, 44, 28, 5);
      ctx.roundRect(10, -130, 44, 28, 5);
      ctx.fill();
      ctx.stroke();
      // Bridge
      ctx.beginPath();
      ctx.moveTo(-10, -118);
      ctx.lineTo(10, -118);
      ctx.stroke();
    }

    // Anger vein mark for ANGRY / RAGE_HEAL
    if ((phase === 'ANGRY' || isRaging) && !bossAnim.knockout) {
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(46, -158); ctx.quadraticCurveTo(40, -148, 34, -150);
      ctx.moveTo(56, -150); ctx.quadraticCurveTo(46, -144, 48, -136);
      ctx.stroke();
    }

    // Panic sweat drops
    if ((phase === 'PANIC' || phase === 'CRYING') && !bossAnim.knockout) {
      const dropY = (now * 0.04) % 24;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-62, -135 + dropY, 6, 0, Math.PI * 2);
      ctx.arc(64, -125 + ((dropY + 12) % 24), 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crying tears streaming down cheeks
    if (phase === 'CRYING' && !bossAnim.knockout) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.78)';
      ctx.beginPath();
      ctx.roundRect(-38, -104, 12, 34, 6);
      ctx.roundRect(26, -104, 12, 34, 6);
      ctx.fill();
    }

    // Wet droplets
    if (isWet) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.78)';
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(i * 22, -162 + Math.abs(i) * 14, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Defensive hands raised when projectile is about to hit
    if (hasIncomingClose && !bossAnim.knockout) {
      ctx.fillStyle = skinBase;
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(-72, -62, 34, 46, 14);
      ctx.roundRect(38, -62, 34, 46, 14);
      ctx.fill();
      ctx.stroke();
    }

    // Dizzy spinning stars
    if (isDizzy && !bossAnim.knockout) {
      const t = now * 0.006;
      ctx.font = '34px sans-serif';
      for (let i = 0; i < 3; i++) {
        const a = t + (i * Math.PI * 2) / 3;
        ctx.fillText('⭐', Math.cos(a) * 88 - 16, -210 + Math.sin(a) * 18);
      }
    }

    // Persistent Splats on Boss
    for (let i = splats.length - 1; i >= 0; i--) {
      const s = splats[i];
      const remaining = s.expiresAt - now;
      if (remaining <= 0) {
        splats.splice(i, 1);
        continue;
      }
      const alpha = Math.min(1, remaining / 2000);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(s.dx, s.dy);
      ctx.rotate(s.seed || 0);

      if (s.type === 'poop') {
        ctx.fillStyle = '#f5f5f4';
        for (let k = 0; k < 5; k++) {
          const a = (k * Math.PI * 2) / 5;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * s.radius * 0.45, Math.sin(a) * s.radius * 0.45, s.radius * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.arc(3, 2, s.radius * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else if (s.type === 'egg') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        for (let k = 0; k < 5; k++) {
          const a = (k * Math.PI * 2) / 5;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * s.radius * 0.35, Math.sin(a) * s.radius * 0.35, s.radius * 0.72, s.radius * 0.55, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(2, 2, s.radius * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.beginPath();
        ctx.arc(-4, -4, s.radius * 0.16, 0, Math.PI * 2);
        ctx.fill();
      } else if (s.type === 'milktea') {
        ctx.rotate(-(s.seed || 0)); // Keep drips vertical
        ctx.fillStyle = 'rgba(217, 119, 6, 0.82)';
        ctx.beginPath();
        ctx.arc(0, 0, s.radius * 0.88, 0, Math.PI * 2);
        ctx.fill();
        // Vertical drips
        ctx.beginPath();
        ctx.roundRect(-s.radius * 0.55, 0, 8, s.radius * 1.4, 4);
        ctx.roundRect(s.radius * 0.25, 0, 7, s.radius * 1.15, 3.5);
        ctx.fill();
        // Boba pearls
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(-8, 6, 4.5, 0, Math.PI * 2);
        ctx.arc(9, -4, 4.5, 0, Math.PI * 2);
        ctx.arc(2, 12, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (s.type === 'soot') {
        const sootGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, s.radius * 1.3);
        sootGrad.addColorStop(0, 'rgba(15, 23, 42, 0.85)');
        sootGrad.addColorStop(0.6, 'rgba(30, 41, 59, 0.5)');
        sootGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = sootGrad;
        ctx.beginPath();
        ctx.arc(0, 0, s.radius * 1.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.beginPath();
        ctx.arc(0, 0, s.radius * 0.85, 0, Math.PI * 2);
        ctx.arc(s.radius * 0.6, s.radius * 0.4, s.radius * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function drawOfficeDesk(now) {
    // Desk floor shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(540, 955, 440, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Mahogany Desk body with gradient
    const deskGrad = ctx.createLinearGradient(110, 680, 110, 945);
    deskGrad.addColorStop(0, '#92400e');
    deskGrad.addColorStop(0.18, '#78350f');
    deskGrad.addColorStop(1, '#451a03');
    ctx.fillStyle = deskGrad;
    ctx.beginPath();
    ctx.roundRect(110, 680, 860, 265, 22);
    ctx.fill();
    ctx.strokeStyle = '#290f02';
    ctx.lineWidth = 7;
    ctx.stroke();

    // Desk top 3D beveled edge
    const topGrad = ctx.createLinearGradient(110, 680, 110, 722);
    topGrad.addColorStop(0, '#b45309');
    topGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.roundRect(102, 676, 876, 44, 14);
    ctx.fill();
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Gold decorative trim on front panel
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(145, 745, 790, 170, 14);
    ctx.stroke();

    // Boss Nameplate on front of desk
    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(380, 775, 320, 64, 10);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.font = '900 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const nameplateText = currentBoss.playerBoss?.nickname
      ? `👑 SẾP ${currentBoss.playerBoss.nickname}`.slice(0, 22).toUpperCase()
      : (currentBoss.title || 'TRƯỞNG PHÒNG KPI').toUpperCase();
    ctx.fillText(nameplateText, 540, 807);
    ctx.restore();

    // Stack of Paperwork + DEADLINE stamp (Left)
    ctx.save();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#e2e8f0';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(195 + i * 2, 668 - i * 11, 128, 14, 3);
      ctx.fill();
      ctx.stroke();
    }
    // Top tilted paper
    ctx.translate(258, 632);
    ctx.rotate(-0.08);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-55, -14, 110, 20);
    ctx.strokeRect(-55, -14, 110, 20);
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DEADLINE', 0, 0);
    ctx.restore();

    // Sleek Laptop with screen glow (Center)
    ctx.save();
    ctx.shadowColor = 'rgba(56, 189, 248, 0.35)';
    ctx.shadowBlur = 20;
    const lapGrad = ctx.createLinearGradient(405, 575, 405, 705);
    lapGrad.addColorStop(0, '#e2e8f0');
    lapGrad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = lapGrad;
    ctx.beginPath();
    ctx.roundRect(405, 575, 270, 132, 14);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Laptop back logo / badge
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(455, 610, 170, 56, 10);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.font = '900 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KPI 200%', 540, 638);
    ctx.restore();

    // Ceramic Coffee Mug with animated steam (Right)
    ctx.save();
    // Mug handle
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(805, 656, 15, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    // Mug body
    const mugGrad = ctx.createLinearGradient(745, 622, 805, 622);
    mugGrad.addColorStop(0, '#ffffff');
    mugGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = mugGrad;
    ctx.beginPath();
    ctx.roundRect(745, 622, 60, 68, [4, 4, 12, 12]);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.font = '900 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SẾP', 775, 662);

    // Animated steam wisps
    const t = (now || performance.now()) * 0.003;
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let s = 0; s < 3; s++) {
      const sx = 760 + s * 15;
      const offset = Math.sin(t + s * 1.4) * 6;
      ctx.beginPath();
      ctx.moveTo(sx, 614);
      ctx.quadraticCurveTo(sx + offset, 596, sx - offset * 0.6, 578);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawProjectiles() {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.progress += p.speed;
      p.rotation += p.rotSpeed;

      if (p.progress >= 1) {
        handleImpact(p);
        projectiles.splice(i, 1);
        continue;
      }

      const t = p.progress;
      const x = p.startX + (p.targetX - p.startX) * t;
      const linearY = p.startY + (p.targetY - p.startY) * t;
      const arcOffset = Math.sin(t * Math.PI) * p.arcHeight;
      const y = linearY - arcOffset;

      // Record motion trail
      p.trail.push({ x, y });
      if (p.trail.length > 7) p.trail.shift();

      // Draw motion trail
      for (let ti = 0; ti < p.trail.length; ti++) {
        const tp = p.trail[ti];
        const ratio = (ti + 1) / p.trail.length;
        ctx.save();
        ctx.globalAlpha = ratio * 0.38;
        ctx.fillStyle = p.color || '#fde047';
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, (p.evt.tier >= 3 ? 16 : 10) * ratio, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Ground / Desk Shadow below projectile
      ctx.save();
      ctx.globalAlpha = Math.max(0.12, 0.4 - arcOffset * 0.0012);
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.ellipse(x, linearY + 24, 24, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Draw Projectile Emoji with scale & drop shadow
      const scale = 0.8 + Math.sin(t * Math.PI) * 0.42;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.rotate(p.rotation);
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 6;
      ctx.font = p.evt.tier >= 4 ? '92px sans-serif' : p.evt.tier >= 2 ? '68px sans-serif' : '54px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.emoji, 0, 0);
      ctx.restore();

      // Draw Sender Avatar + Name tag attached
      ctx.save();
      ctx.translate(x, y + 52);
      const img = getAvatarImg(p.evt.user.avatar);
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = p.evt.tier >= 4 ? '#fde047' : '#38bdf8';
      ctx.fill();
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.save();
        ctx.clip();
        ctx.drawImage(img, -22, -22, 44, 44);
        ctx.restore();
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((p.evt.user.nickname || 'U')[0].toUpperCase(), 0, 1);
      }
      ctx.strokeStyle = p.evt.tier >= 4 ? '#fde047' : '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Nickname pill
      const name = (p.evt.user.nickname || '').slice(0, 14);
      ctx.font = 'bold 18px sans-serif';
      const tw = ctx.measureText(name).width + 16;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.roundRect(-tw / 2, 26, tw, 26, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, 0, 39);
      ctx.restore();
    }
  }

  function drawPigeons() {
    for (let i = pigeons.length - 1; i >= 0; i--) {
      const b = pigeons[i];
      b.x += b.vx;
      b.wingPhase += 0.25;
      if (Math.random() < 0.16) {
        feathers.push({
          x: b.x,
          y: b.y + 10,
          vx: (Math.random() - 0.5) * 1.5,
          vy: 1.5 + Math.random() * 1.5,
          phase: Math.random() * Math.PI * 2,
          life: 1
        });
      }
      ctx.save();
      ctx.translate(b.x, b.y + Math.sin(b.wingPhase) * 10);
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 8;
      ctx.font = '58px sans-serif';
      ctx.fillText('🕊️', 0, 0);
      ctx.restore();
      if (b.x > W + 100) pigeons.splice(i, 1);
    }
  }

  function drawParticlesAndTexts() {
    // Falling white feathers
    for (let i = feathers.length - 1; i >= 0; i--) {
      const f = feathers[i];
      f.phase += 0.08;
      f.x += f.vx + Math.sin(f.phase) * 1.4;
      f.y += f.vy;
      f.life -= 0.009;
      if (f.life <= 0 || f.y > H) {
        feathers.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = f.life * 0.85;
      ctx.translate(f.x, f.y);
      ctx.rotate(Math.sin(f.phase) * 0.5);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Impact particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.35;
      pt.life -= 0.03;
      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = pt.life;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Floating damage numbers with pop-up bounce
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 2.4;
      ft.life -= 0.022;
      if (ft.life <= 0) {
        floatingTexts.splice(i, 1);
        continue;
      }
      const popScale = ft.life > 0.85 ? 1 + (1 - ft.life) * 2.2 : 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 1.3);
      ctx.translate(ft.x, ft.y);
      ctx.scale(popScale, popScale);
      ctx.font = `900 ${Math.round(36 * ft.scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 7;
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
  }

  function drawScreenEffects(now) {
    // 1. Shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.radius += (sw.maxRadius - sw.radius) * 0.16;
      sw.life -= 0.045;
      if (sw.life <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = sw.life * 0.75;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 8 * sw.life;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Ice Frost Vignette when Boss is wet
    if (now < bossAnim.wetUntil) {
      const iceAlpha = Math.min(0.45, (bossAnim.wetUntil - now) / 2500);
      const frostGrad = ctx.createRadialGradient(W / 2, H / 2, W * 0.25, W / 2, H / 2, W * 0.72);
      frostGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
      frostGrad.addColorStop(1, `rgba(56, 189, 248, ${iceAlpha})`);
      ctx.fillStyle = frostGrad;
      ctx.fillRect(0, 0, W, H);
    }

    // 3. Knockout Confetti
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.x += c.vx;
      c.y += c.vy;
      c.rot += c.rotSpd;
      if (c.y > H + 30) {
        confetti.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }

    // 4. Screen Flash
    if (screenFlash > 0.01) {
      ctx.fillStyle = `rgba(255, 255, 255, ${screenFlash})`;
      ctx.fillRect(0, 0, W, H);
      screenFlash *= 0.84;
    } else {
      screenFlash = 0;
    }
  }

  function drawBossShieldAndDodge(now) {
    const wallNow = Date.now();
    const hasShield = (currentBoss.shieldHp || 0) > 0 && (currentBoss.shieldUntil || 0) > wallNow;
    const isDodging = (currentBoss.dodgeUntil || 0) > wallNow;
    if (!hasShield && !isDodging) return;

    const cx = BOSS_POS.x + bossAnim.shakeX;
    const cy = BOSS_POS.y - 35 + bossAnim.shakeY + bossAnim.knockoutY;

    ctx.save();
    if (hasShield) {
      const pulse = 0.85 + 0.15 * Math.sin(now * 0.008);
      const grad = ctx.createRadialGradient(cx, cy, 80, cx, cy, 205);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(0.75, `rgba(56, 189, 248, ${0.18 * pulse})`);
      grad.addColorStop(1, `rgba(14, 165, 233, ${0.55 * pulse})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 205, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(125, 211, 252, ${0.85 * pulse})`;
      ctx.lineWidth = 5;
      ctx.setLineDash([16, 10]);
      ctx.lineDashOffset = -now * 0.06;
      ctx.beginPath();
      ctx.arc(cx, cy, 202, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (isDodging) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 218, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      ctx.font = '900 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText('☂️ NÉ 50% SÁT THƯƠNG', cx, cy - 228);
    }
    ctx.restore();
  }

  function renderLoop(now) {
    // Decay shake & tilt
    bossAnim.shakeX *= 0.82;
    bossAnim.shakeY *= 0.82;
    bossAnim.tilt *= 0.88;
    if (screenShake > 0.2) screenShake *= 0.84;
    else screenShake = 0;

    ctx.save();
    if (screenShake > 0) {
      ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
    }

    drawOfficeBackground(now);
    drawBossAndChair(now);
    drawBossShieldAndDodge(now);
    drawOfficeDesk(now);
    drawPigeons();
    drawProjectiles();
    drawParticlesAndTexts();
    drawScreenEffects(now);

    ctx.restore();
    requestAnimationFrame(renderLoop);
  }
  requestAnimationFrame(renderLoop);

  // ==========================================
  // 6. HUD & SOCKET.IO UPDATES
  // ==========================================
  function renderRankIcon(rank) {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return rank;
  }

  function renderLeaderboards(lb) {
    if (!lb) return;
    if (lb.topDamage && lb.topDamage.length > 0) {
      lbDamageEl.innerHTML = lb.topDamage
        .map((p) => `
          <li class="lb-row rank-${p.rank}">
            <span class="lb-rank">${renderRankIcon(p.rank)}</span>
            <span class="lb-name">${escapeHtml(p.nickname)}</span>
            <span class="lb-val">-${p.damage.toLocaleString()}</span>
          </li>`)
        .join('');
    } else {
      lbDamageEl.innerHTML = '<li class="lb-empty">Chưa có ai ném sếp...</li>';
    }

    if (lb.topDonors && lb.topDonors.length > 0) {
      lbDonorsEl.innerHTML = lb.topDonors
        .map((p) => `
          <li class="lb-row rank-${p.rank}">
            <span class="lb-rank">${renderRankIcon(p.rank)}</span>
            <span class="lb-name">${escapeHtml(p.nickname)}</span>
            <span class="lb-val" style="color:#fbbf24">${p.coins.toLocaleString()} xu</span>
          </li>`)
        .join('');
    } else {
      lbDonorsEl.innerHTML = '<li class="lb-empty">Chưa có quà tặng...</li>';
    }
  }

  function escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function updateTikTokPill(status) {
    if (!status) return;
    if (status.connected) {
      livePill.className = 'live-pill online';
      livePill.textContent = `● LIVE @${status.username}`;
    } else if (status.connecting) {
      livePill.className = 'live-pill offline';
      livePill.textContent = `◌ Đang kết nối...`;
    } else {
      livePill.className = 'live-pill offline';
      livePill.textContent = '● OFFLINE';
    }
  }

  function updatePhaseBadge(boss) {
    if (!bossPhaseBadgeEl) return;
    if (boss.status === 'KNOCKOUT' || boss.hp <= 0) {
      bossPhaseBadgeEl.className = 'boss-phase-badge defeated';
      bossPhaseBadgeEl.textContent = '💀 GỤC NGÃ';
      return;
    }
    if (boss.status === 'RAGE_HEAL') {
      bossPhaseBadgeEl.className = 'boss-phase-badge rage';
      bossPhaseBadgeEl.textContent = '🔥 NỘ KHÍ HỒI MÁU';
      return;
    }
    const pct = boss.maxHp > 0 ? boss.hp / boss.maxHp : 1;
    if (pct > 0.75) {
      bossPhaseBadgeEl.className = 'boss-phase-badge smug';
      bossPhaseBadgeEl.textContent = '😏 HỐNG HÁCH';
    } else if (pct > 0.50) {
      bossPhaseBadgeEl.className = 'boss-phase-badge angry';
      bossPhaseBadgeEl.textContent = '😡 TỨC GIẬN';
    } else if (pct > 0.25) {
      bossPhaseBadgeEl.className = 'boss-phase-badge panic';
      bossPhaseBadgeEl.textContent = '😰 HOẢNG LOẠN';
    } else {
      bossPhaseBadgeEl.className = 'boss-phase-badge crying';
      bossPhaseBadgeEl.textContent = '😭 KHÓC LÓC';
    }
  }

  function updateRoundTimer(secondsLeft) {
    if (!roundTimerPill || typeof secondsLeft !== 'number') return;
    const sec = Math.max(0, Math.floor(secondsLeft));
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    roundTimerPill.textContent = `⏱️ ${mm}:${ss}`;
    if (sec <= 60) {
      roundTimerPill.classList.add('urgent');
    } else {
      roundTimerPill.classList.remove('urgent');
    }
  }

  function hideVoteModal() {
    if (voteModal) voteModal.classList.add('hidden');
  }

  function renderVoteModal(voting) {
    if (!voteModal || !voting) return;
    if (!voting.active) {
      hideVoteModal();
      return;
    }

    voteModal.classList.remove('hidden');
    if (voteDefeatedSub && voting.defeatedBoss) {
      voteDefeatedSub.textContent = `ĐÃ HẠ GỤC ${voting.defeatedBoss.name.toUpperCase()} (LV.${voting.defeatedBoss.level})`;
    }
    if (voteDefeatedTitle) {
      voteDefeatedTitle.textContent = voting.finisher?.nickname
        ? `${voting.finisher.nickname} tung đòn kết liễu!`
        : 'SẾP ĐẦU HÀNG VÔ ĐIỀU KIỆN!';
    }
    if (voteTimerEl) voteTimerEl.textContent = voting.secondsLeft;
    if (voteQuoteEl) {
      voteQuoteEl.textContent = voting.defeatTaunt ? `"${voting.defeatTaunt}"` : '"Ối giời ơi, sếp ngất rồi!"';
    }

    const profiles = Array.isArray(voting.profiles) ? voting.profiles : [];
    const counts = voting.counts || { 1: 0, 2: 0, 3: 0, 4: 0 };
    const totalVotes = [1, 2, 3, 4].reduce((sum, c) => sum + (Number(counts[c]) || 0), 0);
    const maxVotes = Math.max(counts[1] || 0, counts[2] || 0, counts[3] || 0, counts[4] || 0);

    if (voteOptionsEl) {
      voteOptionsEl.innerHTML = profiles.map((p, idx) => {
        const choice = idx + 1;
        const count = Number(counts[choice]) || 0;
        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
        const isLeading = maxVotes > 0 && count === maxVotes;
        return `
          <div class="vote-opt${isLeading ? ' leading' : ''}" data-choice="${choice}">
            <div class="vote-opt-bar" style="width: ${pct}%"></div>
            <div class="vote-opt-left">
              <div class="vote-num">${choice}</div>
              <div>
                <div class="vote-boss-name">${escapeHtml(p.name)}</div>
                <div class="vote-boss-meta">${escapeHtml(p.title)} • ${Number(p.maxHp).toLocaleString()} HP</div>
              </div>
            </div>
            <div class="vote-opt-right">
              <div class="vote-count">${count} phiếu</div>
              <div class="vote-pct">${pct}%</div>
            </div>
          </div>`;
      }).join('');

      voteOptionsEl.querySelectorAll('.vote-opt').forEach((el) => {
        el.addEventListener('click', () => {
          const choice = Number(el.getAttribute('data-choice'));
          if (choice >= 1 && choice <= 4) {
            socket.emit('host:select_boss', { choice });
          }
        });
      });
    }

    if (voteRecentEl) {
      const recent = Array.isArray(voting.recentVotes) ? voting.recentVotes : [];
      if (recent.length > 0) {
        voteRecentEl.textContent = `Vừa bình chọn: ${recent.map((r) => `${r.voter} → #${r.choice}`).join(' • ')}`;
      } else {
        voteRecentEl.textContent = 'Chưa có phiếu bầu — tự động chọn Sếp dẫn đầu khi hết 40 giây';
      }
    }
  }

  function applyState(state) {
    if (!state) return;
    currentBoss = state.boss;
    bossAnim.knockout = state.boss.status === 'KNOCKOUT';
    bossAnim.knockoutY = bossAnim.knockout ? 130 : 0;

    bossLevelEl.textContent = `LV.${state.boss.level}`;
    bossNameEl.textContent = state.boss.name;
    bossTitleEl.textContent = state.boss.title;
    bossHpValEl.textContent = state.boss.hp.toLocaleString();
    bossMaxHpEl.textContent = state.boss.maxHp.toLocaleString();

    if (playerBossPillEl) {
      if (state.boss.playerBoss?.nickname) {
        playerBossPillEl.textContent = `👑 Sếp: ${state.boss.playerBoss.nickname}`;
        playerBossPillEl.classList.remove('hidden');
      } else {
        playerBossPillEl.classList.add('hidden');
      }
    }

    if (bossShieldRowEl && bossShieldValEl && shieldBarFillEl) {
      const hasShield = (state.boss.shieldHp || 0) > 0 && (state.boss.shieldUntil || 0) > Date.now();
      if (hasShield) {
        const maxS = Math.max(state.boss.maxShieldHp || 600, state.boss.shieldHp);
        const sPct = Math.max(0, Math.min(100, (state.boss.shieldHp / maxS) * 100));
        bossShieldValEl.textContent = state.boss.shieldHp.toLocaleString();
        shieldBarFillEl.style.width = `${sPct}%`;
        bossShieldRowEl.classList.remove('hidden');
      } else {
        bossShieldRowEl.classList.add('hidden');
      }
    }

    const pct = Math.max(0, Math.min(100, (state.boss.hp / state.boss.maxHp) * 100));
    hpBarFill.style.width = `${pct}%`;
    if (hpBarDelay) hpBarDelay.style.width = `${pct}%`;
    updatePhaseBadge(state.boss);
    if (typeof state.roundSecondsLeft === 'number') {
      updateRoundTimer(state.roundSecondsLeft);
    }

    if (state.boss.status === 'RAGE_HEAL') {
      rageBanner.classList.remove('hidden');
      rageTimerEl.textContent = state.boss.rageSecondsLeft;
      if (bossCardEl) bossCardEl.classList.add('raging');
    } else {
      rageBanner.classList.add('hidden');
      if (bossCardEl) bossCardEl.classList.remove('raging');
    }

    likeCountText.textContent = `${state.likeMeter} / ${state.likeGoal} ❤️`;
    likeBarFill.style.width = `${Math.min(100, (state.likeMeter / state.likeGoal) * 100)}%`;

    renderLeaderboards(state.leaderboards);
    updateTikTokPill(state.tiktok);

    if (state.bossVoting?.active) {
      renderVoteModal(state.bossVoting);
    } else {
      hideVoteModal();
    }

    if (
      commentListEl &&
      !commentListEl.querySelector('.comment-row') &&
      Array.isArray(state.recentComments) &&
      state.recentComments.length > 0
    ) {
      totalCommentsCount = Number(state.totalComments) || state.recentComments.length;
      if (commentCountPillEl) {
        commentCountPillEl.textContent = `${totalCommentsCount.toLocaleString()} bình luận`;
      }
      // recentComments is newest-first; iterate reverse so prepend leaves newest at top
      for (let i = state.recentComments.length - 1; i >= 0; i--) {
        pushCommentItem(state.recentComments[i], false);
      }
    }
  }

  let totalCommentsCount = 0;
  function pushCommentItem(evt, countIncrement = true) {
    if (!commentListEl || !evt) return;
    if (countIncrement) {
      totalCommentsCount += 1;
      if (commentCountPillEl) {
        commentCountPillEl.textContent = `${totalCommentsCount.toLocaleString()} bình luận`;
      }
    }

    const emptyEl = commentListEl.querySelector('.comment-empty');
    if (emptyEl) emptyEl.remove();

    const li = document.createElement('li');
    li.className = `comment-row${evt.isVote || evt.isBossSkill ? ' vote' : ''}`;

    const badgeClass = evt.isVote || evt.isBossSkill ? 'vote' : (evt.isAttack ? '' : 'cooldown');
    const badgeText = evt.isVote
      ? `🗳️ Vote #${evt.voteChoice}`
      : (evt.isBossSkill
        ? (evt.bossSkillType === 'dodge' ? '☂️ Né Đòn' : '🛡️ Bật Khiên')
        : (evt.isAttack ? '✈️ Ném!' : '💬 Chat'));

    const author = escapeHtml(evt.user?.nickname || 'Khán giả');
    const text = escapeHtml(evt.comment || '');
    li.innerHTML = `
      <span class="comment-author">${author}:</span>
      <span class="comment-text" title="${text}">${text}</span>
      <span class="comment-badge ${badgeClass}">${badgeText}</span>
    `;

    commentListEl.prepend(li);
    while (commentListEl.children.length > 8) {
      commentListEl.lastChild.remove();
    }
  }

  socket.on('game:comment', pushCommentItem);

  socket.on('game:state', applyState);

  socket.on('tiktok:status', updateTikTokPill);

  socket.on('game:round_tick', ({ roundSecondsLeft }) => {
    updateRoundTimer(roundSecondsLeft);
  });

  socket.on('game:like_progress', ({ likeMeter, likeGoal }) => {
    likeCountText.textContent = `${likeMeter} / ${likeGoal} ❤️`;
    likeBarFill.style.width = `${Math.min(100, (likeMeter / likeGoal) * 100)}%`;
  });

  socket.on('game:attack', (evt) => {
    spawnAttack(evt);
    pushFeedToast(`${evt.user.nickname}: ${evt.label} (-${evt.damage})`, evt.tier);
  });

  socket.on('game:rage_heal', ({ secondsLeft, taunt }) => {
    rageBanner.classList.remove('hidden');
    rageTimerEl.textContent = secondsLeft;
    showBossSpeech(taunt, true, 6);
  });

  socket.on('game:rage_tick', ({ secondsLeft }) => {
    rageTimerEl.textContent = secondsLeft;
  });

  socket.on('game:boss_healed', ({ healAmount, taunt }) => {
    rageBanner.classList.add('hidden');
    showBossSpeech(taunt, true, 6);
    pushFeedToast(`😈 Sếp giao KPI xong, hồi +${healAmount} HP!`, 3);
  });

  socket.on('game:knockout', ({ defeatedBoss, finisher, taunt, nextLevel }) => {
    bossAnim.knockout = true;
    bossAnim.knockoutY = 130;
    screenShake = 32;
    screenFlash = 0.8;
    shockwaves.push({
      x: BOSS_POS.x,
      y: BOSS_POS.y - 40,
      radius: 30,
      maxRadius: 520,
      color: '#fde047',
      life: 1
    });
    spawnConfetti(85);
    playSfx('boom');
    showBossSpeech(taunt, true, 6);
    showBigBanner(
      '🏆',
      `HẠ GỤC ${defeatedBoss.name.toUpperCase()}!`,
      `Đòn kết liễu bởi ${finisher?.nickname || 'Nhân viên'} • Chuẩn bị Sếp LV.${nextLevel}`,
      1800
    );
  });

  socket.on('game:vote_start', (voting) => {
    bigBanner.classList.add('hidden');
    renderVoteModal(voting);
  });

  socket.on('game:vote_update', (voting) => {
    renderVoteModal(voting);
  });

  socket.on('game:vote_tick', ({ secondsLeft }) => {
    if (voteTimerEl) voteTimerEl.textContent = secondsLeft;
  });

  socket.on('game:timeout_lose', ({ boss, taunt, resetInSec }) => {
    hideVoteModal();
    screenShake = 18;
    playSfx('boom');
    showBossSpeech(taunt, true, 7);
    pushFeedToast(`😈 Hết 7 phút! ${boss?.name || 'Sếp'} cười nhạo nhân viên và bắt đầu ván mới!`, 4);
    showBigBanner(
      '😈',
      'HẾT 7 PHÚT! NHÂN VIÊN THUA CUỘC!',
      `${taunt} • Chơi lại ván mới sau ${resetInSec || 5}s...`,
      4800
    );
  });

  socket.on('game:boss_crowned', ({ playerBoss, coins, taunt }) => {
    spawnConfetti(45);
    playSfx('whoosh');
    showBossSpeech(taunt, true, 6);
    pushFeedToast(`👑 ${playerBoss?.nickname || 'VIP'} tặng ${coins} xu đầu tiên — LÊN LÀM SẾP!`, 4);
    showBigBanner(
      '👑',
      `${(playerBoss?.nickname || 'VIP').toUpperCase()} LÊN LÀM SẾP!`,
      'Comment "khien" hoặc "ne" để bật lá chắn phòng thủ!',
      2600
    );
  });

  socket.on('game:boss_shield', ({ type, shieldHp, taunt }) => {
    playSfx('whoosh');
    showBossSpeech(taunt, true, 5);
    if (type === 'dodge') {
      pushFeedToast(`☂️ Sếp bật Ô Che Né Đòn (giảm 50% sát thương)!`, 2);
    } else {
      pushFeedToast(`🛡️ Sếp bật Lá Chắn (${Number(shieldHp || 0).toLocaleString()} HP)!`, 2);
    }
  });

  socket.on('game:boss_spawn', ({ boss, taunt }) => {
    hideVoteModal();
    bigBanner.classList.add('hidden');
    splats.length = 0;
    bossAnim.knockout = false;
    bossAnim.knockoutY = 0;
    showBossSpeech(taunt, true, 6);
    pushFeedToast(`👔 ${boss.name} (${boss.title}) xuất hiện!`, 1);
  });
})();

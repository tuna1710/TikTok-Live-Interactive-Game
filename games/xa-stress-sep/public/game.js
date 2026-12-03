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
  const livePill = document.getElementById('live-pill');
  const btnSound = document.getElementById('btn-sound');
  const bossLevelEl = document.getElementById('boss-level');
  const bossNameEl = document.getElementById('boss-name');
  const bossTitleEl = document.getElementById('boss-title');
  const bossHpValEl = document.getElementById('boss-hp-val');
  const bossMaxHpEl = document.getElementById('boss-max-hp');
  const hpBarFill = document.getElementById('hp-bar-fill');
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

  // ==========================================
  // 3. AUDIO (WEB AUDIO SFX + TTS QUEUE)
  // ==========================================
  let soundEnabled = true;
  let audioCtx = null;
  let ttsPlaying = false;
  let lastTtsTime = 0;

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

  function speakBoss(text) {
    if (!soundEnabled || !text) return;
    const now = Date.now();
    if (ttsPlaying || now - lastTtsTime < 2800) return;
    lastTtsTime = now;
    ttsPlaying = true;
    const audio = new Audio(`/api/tts?text=${encodeURIComponent(text)}`);
    audio.volume = 0.9;
    audio.onended = () => { ttsPlaying = false; };
    audio.onerror = () => { ttsPlaying = false; };
    audio.play().catch(() => { ttsPlaying = false; });
  }

  let speechHideTimer = null;
  function showBossSpeech(text, speak = true) {
    if (!text) return;
    bossSpeechText.textContent = text;
    bossSpeech.classList.remove('hidden');
    clearTimeout(speechHideTimer);
    speechHideTimer = setTimeout(() => {
      bossSpeech.classList.add('hidden');
    }, 3600);
    if (speak) speakBoss(text);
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
  const projectiles = [];
  const splats = [];
  const particles = [];
  const floatingTexts = [];
  const pigeons = [];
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
      emoji: meta.emoji,
      color: meta.color,
      splatType: meta.splat,
      hitSfx: meta.sfx,
      evt
    });

    if (evt.weapon === 'pigeon_flock' || evt.weapon === 'pigeon_storm') {
      const birdCount = evt.weapon === 'pigeon_storm' ? 8 : 4;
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

  function handleImpact(proj) {
    const { evt, targetX, targetY, splatType, hitSfx } = proj;
    playSfx(hitSfx || 'splat');

    const now = performance.now();
    bossAnim.hurtUntil = now + 450;
    bossAnim.shakeX = (Math.random() - 0.5) * 26;
    bossAnim.tilt = (Math.random() - 0.5) * 0.25;

    if (evt.tier >= 2) bossAnim.dizzyUntil = now + 2600;
    if (evt.weapon === 'ice_bucket' || evt.weapon === 'milk_tea') {
      bossAnim.wetUntil = now + 5000;
    }

    screenShake = evt.tier >= 4 ? 28 : evt.tier >= 3 ? 16 : evt.tier >= 1 ? 8 : 4;

    // Persistent splat on Boss
    if (splatType) {
      splats.push({
        dx: targetX - BOSS_POS.x,
        dy: targetY - BOSS_POS.y,
        type: splatType,
        radius: evt.tier >= 3 ? 34 : 22,
        expiresAt: now + 12000
      });
      if (splats.length > 18) splats.shift();
    }

    // Particles
    const pCount = evt.tier >= 4 ? 36 : evt.tier >= 2 ? 18 : 10;
    for (let i = 0; i < pCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 9;
      particles.push({
        x: targetX,
        y: targetY,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 3,
        size: 5 + Math.random() * 8,
        color: proj.color,
        life: 1
      });
    }

    // Floating damage text
    floatingTexts.push({
      x: targetX,
      y: targetY - 30,
      text: `-${evt.damage} HP`,
      color: evt.tier >= 4 ? '#fde047' : evt.tier >= 2 ? '#fb7185' : '#ffffff',
      scale: evt.tier >= 4 ? 1.5 : 1,
      life: 1
    });

    if (evt.taunt) {
      showBossSpeech(evt.taunt, evt.tier >= 1 || Math.random() < 0.35);
    }

    if (evt.tier >= 4) {
      showBigBanner('💥', evt.label.toUpperCase(), `${evt.user.nickname} tung đòn hủy diệt (-${evt.damage} HP)!`, 2400);
    }
  }

  // ==========================================
  // 5. DRAWING OFFICE, BOSS & ENTITIES
  // ==========================================
  function drawOfficeBackground() {
    // Wall
    const wallGrad = ctx.createLinearGradient(0, 0, 0, 720);
    wallGrad.addColorStop(0, '#dbeafe');
    wallGrad.addColorStop(1, '#bfdbfe');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, W, 720);

    // Floor
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 720, W, H - 720);

    // Office Window (Left)
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(55, 80, 260, 290);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 10;
    ctx.strokeRect(55, 80, 260, 290);
    ctx.beginPath();
    ctx.moveTo(185, 80);
    ctx.lineTo(185, 370);
    ctx.moveTo(55, 225);
    ctx.lineTo(315, 225);
    ctx.stroke();

    // KPI Whiteboard (Right)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(710, 90, 310, 240);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 8;
    ctx.strokeRect(710, 90, 310, 240);

    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('KPI THÁNG NÀY', 745, 132);
    // Rising red arrow
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(745, 290);
    ctx.lineTo(815, 245);
    ctx.lineTo(885, 260);
    ctx.lineTo(975, 165);
    ctx.stroke();

    // Wall Clock
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(540, 120, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(540, 120);
    ctx.lineTo(540, 86);
    ctx.moveTo(540, 120);
    ctx.lineTo(568, 120);
    ctx.stroke();
  }

  function drawBossAndChair(now) {
    const bx = BOSS_POS.x + bossAnim.shakeX;
    const by = BOSS_POS.y + bossAnim.shakeY + bossAnim.knockoutY;

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(bossAnim.tilt + (bossAnim.knockout ? 0.55 : 0));

    // Chair Backrest
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-125, -180, 250, 270, 35);
    ctx.fill();

    // Suit color by skin
    const suitColors = {
      fat_boss: '#334155',
      bald_boss: '#1e3a8a',
      cold_boss: '#312e81',
      mega_boss: '#7f1d1d'
    };
    const suitColor = suitColors[currentBoss.skin] || '#334155';

    // Boss Torso / Belly
    ctx.fillStyle = suitColor;
    ctx.beginPath();
    ctx.ellipse(0, 65, 130, 125, 0, 0, Math.PI * 2);
    ctx.fill();

    // White Shirt V & Tie
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-45, -35);
    ctx.lineTo(45, -35);
    ctx.lineTo(0, 95);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(-12, -30);
    ctx.lineTo(12, -30);
    ctx.lineTo(18, 65);
    ctx.lineTo(0, 90);
    ctx.lineTo(-18, 65);
    ctx.closePath();
    ctx.fill();

    // Boss Head
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(0, -105, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Hair / Bald shine
    if (currentBoss.skin === 'bald_boss') {
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(-78, -110, 18, 0, Math.PI * 2);
      ctx.arc(78, -110, 18, 0, Math.PI * 2);
      ctx.fill();
      // Shine
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.ellipse(-25, -162, 22, 10, -0.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = currentBoss.skin === 'mega_boss' ? '#e2e8f0' : '#1e293b';
      ctx.beginPath();
      ctx.arc(0, -125, 84, Math.PI, 0);
      ctx.fill();
    }

    // Expressions
    const isHurt = now < bossAnim.hurtUntil;
    const isDizzy = now < bossAnim.dizzyUntil;
    const isWet = now < bossAnim.wetUntil;

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 5;

    if (bossAnim.knockout || isHurt) {
      // X / > < eyes
      ctx.beginPath();
      ctx.moveTo(-42, -125); ctx.lineTo(-20, -110);
      ctx.moveTo(-20, -125); ctx.lineTo(-42, -110);
      ctx.moveTo(20, -125); ctx.lineTo(42, -110);
      ctx.moveTo(42, -125); ctx.lineTo(20, -110);
      ctx.stroke();

      // Open screaming mouth
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.ellipse(0, -65, 24, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Angry / smug eyebrows
      ctx.beginPath();
      ctx.moveTo(-48, -138); ctx.lineTo(-15, -128);
      ctx.moveTo(48, -138); ctx.lineTo(15, -128);
      ctx.stroke();

      // Eyes
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-30, -115, 8, 0, Math.PI * 2);
      ctx.arc(30, -115, 8, 0, Math.PI * 2);
      ctx.fill();

      // Mouth
      ctx.beginPath();
      if (currentBoss.status === 'RAGE_HEAL') {
        ctx.arc(0, -60, 22, Math.PI, 0);
      } else {
        ctx.moveTo(-22, -68);
        ctx.lineTo(22, -74);
      }
      ctx.stroke();
    }

    // Wet droplets
    if (isWet) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(i * 22, -160 + Math.abs(i) * 14, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Dizzy spinning stars
    if (isDizzy && !bossAnim.knockout) {
      const t = now * 0.006;
      ctx.font = '34px sans-serif';
      for (let i = 0; i < 3; i++) {
        const a = t + (i * Math.PI * 2) / 3;
        ctx.fillText('⭐', Math.cos(a) * 85 - 16, -205 + Math.sin(a) * 18);
      }
    }

    // Persistent Splats on Boss
    for (let i = splats.length - 1; i >= 0; i--) {
      const s = splats[i];
      if (now > s.expiresAt) {
        splats.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(s.dx, s.dy);
      if (s.type === 'poop') {
        ctx.fillStyle = '#f5f5f4';
        ctx.beginPath();
        ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.arc(4, 3, s.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (s.type === 'egg') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(2, 2, s.radius * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (s.type === 'milktea') {
        ctx.fillStyle = 'rgba(217, 119, 6, 0.78)';
        ctx.beginPath();
        ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.beginPath();
        ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function drawOfficeDesk() {
    // Mahogany Desk in front of Boss
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.roundRect(120, 680, 840, 260, 20);
    ctx.fill();
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Desk top highlight
    ctx.fillStyle = '#92400e';
    ctx.fillRect(140, 688, 800, 32);

    // Laptop
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.roundRect(410, 585, 260, 125, 12);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('KPI 200%', 475, 655);

    // Coffee Mug
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(740, 635, 52, 60);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(740, 635, 52, 60);

    // Stack of Paperwork
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(230, 640, 110, 50);
    ctx.strokeRect(230, 640, 110, 50);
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
      const y = linearY - Math.sin(t * Math.PI) * p.arcHeight;

      // Draw Projectile Emoji
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.rotation);
      ctx.font = p.evt.tier >= 4 ? '92px sans-serif' : p.evt.tier >= 2 ? '68px sans-serif' : '54px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.emoji, 0, 0);
      ctx.restore();

      // Draw Sender Avatar + Name tag attached
      ctx.save();
      ctx.translate(x, y + 48);
      const img = getAvatarImg(p.evt.user.avatar);
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = '#fbbf24';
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
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Nickname pill
      const name = (p.evt.user.nickname || '').slice(0, 14);
      ctx.font = 'bold 18px sans-serif';
      const tw = ctx.measureText(name).width + 16;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.beginPath();
      ctx.roundRect(-tw / 2, 26, tw, 26, 8);
      ctx.fill();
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
      ctx.save();
      ctx.translate(b.x, b.y + Math.sin(b.wingPhase) * 8);
      ctx.font = '56px sans-serif';
      ctx.fillText('🕊️', 0, 0);
      ctx.restore();
      if (b.x > W + 100) pigeons.splice(i, 1);
    }
  }

  function drawParticlesAndTexts() {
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

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 2.4;
      ft.life -= 0.022;
      if (ft.life <= 0) {
        floatingTexts.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = ft.life;
      ctx.font = `900 ${Math.round(36 * ft.scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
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

    drawOfficeBackground();
    drawBossAndChair(now);
    drawOfficeDesk();
    drawPigeons();
    drawProjectiles();
    drawParticlesAndTexts();

    ctx.restore();
    requestAnimationFrame(renderLoop);
  }
  requestAnimationFrame(renderLoop);

  // ==========================================
  // 6. HUD & SOCKET.IO UPDATES
  // ==========================================
  function renderLeaderboards(lb) {
    if (!lb) return;
    if (lb.topDamage && lb.topDamage.length > 0) {
      lbDamageEl.innerHTML = lb.topDamage
        .map((p) => `
          <li class="lb-row rank-${p.rank}">
            <span class="lb-rank">${p.rank}</span>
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
            <span class="lb-rank">${p.rank}</span>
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

    const pct = Math.max(0, Math.min(100, (state.boss.hp / state.boss.maxHp) * 100));
    hpBarFill.style.width = `${pct}%`;

    if (state.boss.status === 'RAGE_HEAL') {
      rageBanner.classList.remove('hidden');
      rageTimerEl.textContent = state.boss.rageSecondsLeft;
    } else {
      rageBanner.classList.add('hidden');
    }

    likeCountText.textContent = `${state.likeMeter} / ${state.likeGoal} ❤️`;
    likeBarFill.style.width = `${Math.min(100, (state.likeMeter / state.likeGoal) * 100)}%`;

    renderLeaderboards(state.leaderboards);
    updateTikTokPill(state.tiktok);
  }

  socket.on('game:state', applyState);

  socket.on('tiktok:status', updateTikTokPill);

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
    showBossSpeech(taunt, true);
  });

  socket.on('game:rage_tick', ({ secondsLeft }) => {
    rageTimerEl.textContent = secondsLeft;
  });

  socket.on('game:boss_healed', ({ healAmount, taunt }) => {
    rageBanner.classList.add('hidden');
    showBossSpeech(taunt, true);
    pushFeedToast(`😈 Sếp giao KPI xong, hồi +${healAmount} HP!`, 3);
  });

  socket.on('game:knockout', ({ defeatedBoss, finisher, taunt, nextLevel }) => {
    bossAnim.knockout = true;
    bossAnim.knockoutY = 130;
    playSfx('boom');
    showBossSpeech(taunt, true);
    showBigBanner(
      '🏆',
      `HẠ GỤC ${defeatedBoss.name.toUpperCase()}!`,
      `Đòn kết liễu bởi ${finisher?.nickname || 'Nhân viên'} • Chuẩn bị Sếp LV.${nextLevel}`,
      3600
    );
  });

  socket.on('game:boss_spawn', ({ boss, taunt }) => {
    splats.length = 0;
    bossAnim.knockout = false;
    bossAnim.knockoutY = 0;
    showBossSpeech(taunt, true);
    pushFeedToast(`👔 ${boss.name} (${boss.title}) xuất hiện!`, 1);
  });
})();

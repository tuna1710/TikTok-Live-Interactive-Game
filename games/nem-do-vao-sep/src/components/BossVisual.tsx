import React, { useState, useEffect } from 'react';
import { BossPhase, BossProfile, ActiveSpecialEffect } from '../types/game';

interface BossVisualProps {
  boss: BossProfile;
  phase: BossPhase;
  isHurt: boolean;
  isRaging: boolean;
  ttsPlaying: boolean;
  hasIncomingClose: boolean; // projectile progress > 0.55 -> raise hands to block
  hasIncomingNear: boolean; // projectile progress > 0.40 -> panic sweat
  activeEffect: ActiveSpecialEffect | null;
  dialogue: string;
  totalHits: number;
  cakeSplats: number;
  teaSplats: number;
  slipperMarks: number;
  durianHits: number;
  tomatoSplats: number;
  pigeonSplats: number;
  bossTargetRef?: React.RefObject<HTMLDivElement | null>;
  onClick: (e: React.MouseEvent) => void;
}

export const BossVisual: React.FC<BossVisualProps> = ({
  boss,
  phase,
  isHurt,
  isRaging,
  ttsPlaying,
  hasIncomingClose,
  hasIncomingNear,
  activeEffect,
  dialogue,
  totalHits,
  cakeSplats,
  teaSplats,
  slipperMarks,
  durianHits,
  tomatoSplats,
  pigeonSplats,
  bossTargetRef,
  onClick,
}) => {
  // Natural blinking in SMUG / normal state
  const [isBlinking, setIsBlinking] = useState(false);
  // Lip-sync mouth open state when ttsPlaying === true
  const [mouthStep, setMouthStep] = useState(0);

  useEffect(() => {
    const blinkInterval = setInterval(() => {
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 140);
    }, 3400);
    return () => clearInterval(blinkInterval);
  }, []);

  useEffect(() => {
    if (!ttsPlaying) {
      setMouthStep(0);
      return;
    }
    const lipInterval = setInterval(() => {
      setMouthStep((prev) => (prev + 1) % 3);
    }, 110);
    return () => clearInterval(lipInterval);
  }, [ttsPlaying]);

  const effectType = activeEffect?.type;
  const isWet = effectType === 'ice_bucket';
  const isWindy = effectType === 'electric_fan';
  const isTornado = effectType === 'deadline_tornado';
  const isPigeonStorm = effectType === 'pigeon_storm';
  const isTomatoBarrage = effectType === 'tomato_barrage';

  const isBlocking = hasIncomingClose && phase !== 'DEFEATED' && !isTornado;
  const isSweatingPanic =
    (hasIncomingNear || phase === 'PANIC' || phase === 'CRYING') && phase !== 'DEFEATED';

  const getBossSkinColor = () => {
    if (isWet) return '#93c5fd'; // Shivering cold blue
    if (isRaging) return '#f87171'; // Deep rage red
    switch (phase) {
      case 'SMUG':
        return '#fed7aa';
      case 'ANGRY':
        return '#fca5a5';
      case 'PANIC':
        return '#fdba74';
      case 'CRYING':
        return '#bae6fd';
      case 'DEFEATED':
        return '#cbd5e1';
    }
  };

  const getPhaseTitle = () => {
    if (isRaging) {
      return { label: 'NỘ KHÍ XUNG THIÊN: ĐANG HỒI MÁU & TRỪ KPI!', color: 'bg-red-600 animate-pulse' };
    }
    switch (phase) {
      case 'SMUG':
        return { label: `${boss.emoji} GIAI ĐOẠN 1: HỐNG HÁCH & KIÊU NGẠO`, color: 'bg-emerald-600' };
      case 'ANGRY':
        return { label: `${boss.emoji} GIAI ĐOẠN 2: GHI SỔ THÙ VẶT - TRỪ KPI!`, color: 'bg-amber-600' };
      case 'PANIC':
        return { label: `${boss.emoji} GIAI ĐOẠN 3: HOẢNG LOẠN - MẮNG BẤT LỰC`, color: 'bg-orange-600' };
      case 'CRYING':
        return { label: `${boss.emoji} GIAI ĐOẠN 4: KHÓC LÓC & VAN NÀI CẦU XIN!`, color: 'bg-rose-600' };
      case 'DEFEATED':
        return { label: `${boss.emoji} GIAI ĐOẠN 5: GỤC NGÃ & ĐẦU HÀNG!`, color: 'bg-purple-600' };
    }
  };

  const phaseInfo = getPhaseTitle();

  // Dynamic container animation class based on active states
  const getMotionClass = () => {
    if (isTornado) return 'animate-tornado-spin';
    if (isHurt) return 'animate-shake scale-95';
    if (isWet) return 'animate-shiver';
    return 'hover:scale-[1.01]';
  };

  return (
    <div
      onClick={onClick}
      className="relative w-full mx-auto flex flex-col items-center justify-center cursor-crosshair select-none px-1"
    >
      {/* Phase or Active Special Effect Indicator */}
      <div className="mb-1 z-10 flex flex-wrap items-center justify-center gap-1.5">
        <span
          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wide text-white shadow-md uppercase transition-all duration-300 ${phaseInfo.color}`}
        >
          {phaseInfo.label}
        </span>

        {activeEffect && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-gradient-to-r from-fuchsia-600 to-rose-600 text-white shadow-lg animate-bounce">
            ⚡ {activeEffect.title} ({activeEffect.senderName})
          </span>
        )}
      </div>

      {/* Comic Speech Bubble */}
      <div className="relative z-30 mb-1.5 max-w-[380px] px-1 w-full">
        <div
          className={`relative bg-white border-2 border-slate-900 rounded-2xl px-2.5 py-2 shadow-[3px_3px_0px_#0f172a] transition-all transform duration-150 ${
            isHurt ? 'scale-[1.03] rotate-1 bg-amber-50' : 'scale-100 rotate-0'
          }`}
        >
          <div className="absolute -bottom-2.5 left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-[10px] border-l-transparent border-r-[10px] border-r-transparent border-t-[10px] border-t-slate-900" />
          <div className="absolute -bottom-2 left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-t-[8px] border-t-white" />

          <div className="flex items-start gap-2">
            <span className="text-xl shrink-0 select-none">
              {isRaging
                ? '🤬'
                : phase === 'SMUG'
                ? boss.emoji
                : phase === 'ANGRY'
                ? '😡'
                : phase === 'PANIC'
                ? '😱'
                : phase === 'CRYING'
                ? '😭'
                : '😵'}
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-0.5 gap-1.5">
                <span className="truncate">
                  {boss.shortName} · {boss.fullName}
                </span>
                {ttsPlaying && (
                  <span className="text-emerald-600 font-black shrink-0 animate-pulse">
                    🔊 ĐANG NÓI
                  </span>
                )}
                {!ttsPlaying && phase === 'ANGRY' && (
                  <span className="text-red-600 font-extrabold shrink-0 animate-pulse">
                    ĐANG GHI SỔ ✍️
                  </span>
                )}
                {!ttsPlaying && phase === 'CRYING' && (
                  <span className="text-blue-600 font-extrabold shrink-0 animate-bounce">
                    QUỲ LẠY 🙏
                  </span>
                )}
              </div>
              <p className="text-xs font-black text-slate-900 leading-snug tracking-tight line-clamp-3">
                &ldquo;{dialogue}&rdquo;
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Boss Character & Desk Container */}
      <div
        ref={bossTargetRef}
        className={`relative w-[248px] sm:w-[272px] h-[215px] sm:h-[235px] flex items-center justify-center transition-transform duration-75 ${getMotionClass()}`}
      >
        {/* Office Background Wall Props */}
        <div className="absolute inset-0 bg-gradient-to-b from-amber-950/20 via-slate-900/40 to-slate-900/80 rounded-3xl border border-white/10 backdrop-blur-sm -z-20 overflow-hidden">
          <div className="absolute top-4 left-6 w-24 h-16 bg-amber-50 border-2 border-amber-700/60 rounded p-1 shadow-inner flex flex-col items-center justify-center text-center rotate-[-3deg] opacity-75">
            <div className="text-[8px] font-bold text-amber-900">CHÂM NGÔN</div>
            <div className="text-[7px] font-bold text-amber-800 leading-tight">{boss.tagline}</div>
          </div>

          <div className="absolute top-4 right-6 w-28 h-16 bg-slate-800/80 border border-slate-600 rounded p-1.5 shadow flex flex-col justify-between opacity-80">
            <div className="text-[8px] font-bold text-slate-300 flex justify-between">
              <span>TINH THẦN SẾP</span>
              <span className="text-red-400">-99% 📉</span>
            </div>
            <svg className="w-full h-7 overflow-visible" viewBox="0 0 100 40">
              <path d="M 0 10 Q 30 5, 50 20 T 100 38" fill="none" stroke="#ef4444" strokeWidth="3" />
            </svg>
          </div>
        </div>

        {/* --- 5 TIER-3 SPECIAL INTERACTION VISUAL OVERLAYS --- */}
        {/* 1. Pigeon Storm */}
        {isPigeonStorm && (
          <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div
                key={idx}
                className="absolute text-2xl sm:text-3xl animate-pigeon"
                style={{
                  top: `${8 + (idx % 5) * 18}%`,
                  left: `${30 + (idx % 3) * 15}%`,
                  animationDelay: `${idx * 0.18}s`,
                }}
              >
                🕊️
              </div>
            ))}
          </div>
        )}

        {/* 2. Ice Bucket Splash */}
        {isWet && (
          <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden rounded-3xl">
            <div className="absolute top-1 left-1/2 -translate-x-1/2 text-4xl rotate-[145deg] animate-bounce">
              🪣
            </div>
            {Array.from({ length: 14 }).map((_, idx) => (
              <div
                key={idx}
                className="absolute w-1.5 h-10 bg-sky-300/80 rounded-full animate-waterfall"
                style={{
                  left: `${22 + idx * 4.2}%`,
                  top: '20px',
                  animationDelay: `${(idx % 4) * 0.12}s`,
                }}
              />
            ))}
          </div>
        )}

        {/* 3. Electric Fan Wind + Flying Papers */}
        {isWindy && (
          <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden">
            <div className="absolute left-1 top-1/2 -translate-y-1/2 text-4xl animate-spin">
              🌀
            </div>
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="absolute text-xl animate-wind-flutter"
                style={{
                  left: `${15 + idx * 10}%`,
                  top: `${18 + (idx % 4) * 20}%`,
                  animationDelay: `${idx * 0.06}s`,
                }}
              >
                {idx % 2 === 0 ? '📄' : '💨'}
              </div>
            ))}
          </div>
        )}

        {/* 4. Tomato Barrage */}
        {isTomatoBarrage && (
          <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="absolute text-3xl animate-ping"
                style={{
                  left: `${28 + (idx % 3) * 20}%`,
                  top: `${22 + Math.floor(idx / 3) * 24}%`,
                  animationDelay: `${idx * 0.12}s`,
                }}
              >
                🍅
              </div>
            ))}
          </div>
        )}

        {/* 5. Deadline Tornado */}
        {isTornado && (
          <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="absolute text-2xl animate-swirl-paper"
                style={{
                  animationDelay: `${idx * 0.11}s`,
                }}
              >
                {idx % 2 === 0 ? '📑' : '🌪️'}
              </div>
            ))}
          </div>
        )}

        {/* The Animated Boss SVG */}
        <svg viewBox="0 0 400 400" className="w-full h-full relative z-10 filter drop-shadow-2xl">
          {/* Executive Chair backrest */}
          <rect x="90" y="80" width="220" height="220" rx="35" fill="#1e1b4b" stroke="#312e81" strokeWidth="6" />
          <rect x="110" y="100" width="180" height="180" rx="20" fill="#312e81" opacity="0.6" />
          <circle cx="120" cy="115" r="4" fill="#fbbf24" />
          <circle cx="280" cy="115" r="4" fill="#fbbf24" />
          <circle cx="120" cy="265" r="4" fill="#fbbf24" />
          <circle cx="280" cy="265" r="4" fill="#fbbf24" />

          {/* Boss Body / Suit */}
          <g transform={isHurt ? 'translate(0, 8)' : 'translate(0, 0)'}>
            {/* Shoulders & Suit Coat */}
            <path
              d="M 110 330 C 110 240, 150 215, 200 215 C 250 215, 290 240, 290 330 Z"
              fill={phase === 'CRYING' || phase === 'DEFEATED' ? '#334155' : boss.suitColor}
              stroke={boss.suitStroke}
              strokeWidth="4"
            />

            {/* White Shirt collar */}
            <polygon points="175,215 200,270 225,215 200,235" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />

            {/* Necktie / Scarf (flutters during electric fan effect!) */}
            <g transform={isWindy ? 'rotate(-22 200 235)' : ''}>
              <path
                d={
                  phase === 'SMUG'
                    ? 'M 194 235 L 206 235 L 212 300 L 200 320 L 188 300 Z'
                    : 'M 192 235 L 208 238 L 225 295 L 210 315 L 185 295 Z'
                }
                fill={boss.tieColor}
                stroke="#0f172a"
                strokeWidth="2"
              />
            </g>

            {/* Boss Neck */}
            <rect
              x="180"
              y="185"
              width="40"
              height="35"
              rx="5"
              fill={getBossSkinColor()}
              stroke="#78350f"
              strokeWidth="2"
            />

            {/* Boss Head */}
            <g transform={`translate(0, ${isHurt ? 5 : 0})`}>
              {/* Ears */}
              <ellipse cx="145" cy="150" rx="12" ry="16" fill={getBossSkinColor()} stroke="#78350f" strokeWidth="2" />
              <ellipse cx="255" cy="150" rx="12" ry="16" fill={getBossSkinColor()} stroke="#78350f" strokeWidth="2" />

              {/* TechLead Headphones on ears */}
              {boss.id === 'techlead' && (
                <g>
                  <path d="M 138 145 C 135 72, 265 72, 262 145" fill="none" stroke="#0ea5e9" strokeWidth="7" />
                  <rect x="128" y="130" width="16" height="36" rx="6" fill="#0284c7" stroke="#0f172a" strokeWidth="2" />
                  <rect x="256" y="130" width="16" height="36" rx="6" fill="#0284c7" stroke="#0f172a" strokeWidth="2" />
                </g>
              )}

              {/* Main Face Shape */}
              <ellipse
                cx="200"
                cy="145"
                rx="58"
                ry="64"
                fill={getBossSkinColor()}
                stroke="#78350f"
                strokeWidth="3.5"
                className="transition-colors duration-300"
              />

              {/* Double chin */}
              <path d="M 175 190 Q 200 205 225 190" fill="none" stroke="#b45309" strokeWidth="2" />

              {/* Boss Hair styled per BossProfile + wind flutter */}
              <g transform={isWindy ? 'skewX(-18) translate(18, -4)' : ''}>
                {boss.hairStyle === 'bun' && (
                  <g>
                    <circle cx="200" cy="68" r="22" fill={boss.hairColor} stroke="#0c0a09" strokeWidth="2.5" />
                    <path
                      d="M 142 128 C 145 75, 255 75, 258 128 C 235 98, 165 98, 142 128 Z"
                      fill={boss.hairColor}
                      stroke="#0c0a09"
                      strokeWidth="3"
                    />
                  </g>
                )}

                {boss.hairStyle === 'bob' && (
                  <path
                    d="M 136 165 C 132 70, 268 70, 264 165 C 254 115, 240 98, 200 98 C 160 98, 146 115, 136 165 Z"
                    fill={boss.hairColor}
                    stroke="#0c0a09"
                    strokeWidth="3"
                  />
                )}

                {boss.hairStyle === 'messy' && (
                  <path
                    d="M 138 130 C 132 55, 175 82, 195 45 C 215 78, 245 50, 262 130 C 235 92, 165 92, 138 130 Z"
                    fill={boss.hairColor}
                    stroke="#0c0a09"
                    strokeWidth="3"
                  />
                )}

                {boss.hairStyle === 'slick' &&
                  (phase === 'SMUG' && !isWindy ? (
                    <path
                      d="M 142 125 C 145 70, 255 70, 258 125 C 240 95, 160 95, 142 125 Z"
                      fill={boss.hairColor}
                      stroke="#0c0a09"
                      strokeWidth="3"
                    />
                  ) : (
                    <path
                      d="M 138 130 C 130 50, 170 80, 190 40 C 210 75, 240 45, 262 130 C 235 90, 165 90, 138 130 Z"
                      fill={boss.hairColor}
                      stroke="#0c0a09"
                      strokeWidth="3"
                    />
                  ))}
              </g>

              {/* Anger Steam + Fire Flames (ANGRY or RAGE_HEAL) */}
              {(phase === 'ANGRY' || isRaging) && (
                <g className="animate-pulse">
                  <path d="M 128 145 Q 112 135 106 148 Q 96 135 90 145" fill="none" stroke="#ef4444" strokeWidth="3.5" />
                  <path d="M 272 145 Q 288 135 294 148 Q 304 135 310 145" fill="none" stroke="#ef4444" strokeWidth="3.5" />
                  {isRaging && (
                    <g>
                      <text x="152" y="72" fontSize="24">🔥</text>
                      <text x="190" y="60" fontSize="28">🔥</text>
                      <text x="228" y="72" fontSize="24">🔥</text>
                    </g>
                  )}
                </g>
              )}

              {/* Panic Forehead Sweat Drops when item is flying near or PANIC */}
              {isSweatingPanic && (
                <g className="animate-bounce">
                  <path d="M 235 102 C 230 112, 232 118, 237 118 C 242 118, 244 112, 235 102 Z" fill="#38bdf8" stroke="#0284c7" strokeWidth="1" />
                  <path d="M 162 106 C 158 114, 160 119, 164 119 C 168 119, 170 114, 162 106 Z" fill="#38bdf8" stroke="#0284c7" strokeWidth="1" />
                </g>
              )}

              {/* Swollen Head Bump with Bandage */}
              {(totalHits > 10 || phase === 'CRYING' || phase === 'DEFEATED') && (
                <g transform="translate(230, 85) rotate(15)">
                  <ellipse cx="0" cy="0" rx="14" ry="18" fill="#f87171" stroke="#dc2626" strokeWidth="2" />
                  <rect x="-12" y="-5" width="24" height="10" rx="2" fill="#fef08a" stroke="#ca8a04" strokeWidth="1" />
                </g>
              )}

              {/* Ice pack on head if CRYING */}
              {phase === 'CRYING' && (
                <g transform="translate(190, 68)">
                  <ellipse cx="10" cy="10" rx="26" ry="16" fill="#38bdf8" stroke="#0284c7" strokeWidth="2" />
                  <rect x="6" y="-2" width="8" height="10" rx="2" fill="#0284c7" />
                  <line x1="-10" y1="18" x2="30" y2="18" stroke="#ffffff" strokeWidth="3" strokeDasharray="3,3" />
                </g>
              )}

              {/* Eyebrows */}
              {phase === 'SMUG' && !isSweatingPanic && !isRaging && (
                <g stroke="#0c0a09" strokeWidth="4" strokeLinecap="round">
                  <line x1="165" y1="125" x2="185" y2="128" />
                  <line x1="215" y1="122" x2="238" y2="114" />
                </g>
              )}
              {(phase === 'ANGRY' || isRaging) && (
                <g stroke="#0c0a09" strokeWidth="4.5" strokeLinecap="round">
                  <line x1="163" y1="118" x2="190" y2="132" />
                  <line x1="210" y1="132" x2="237" y2="118" />
                </g>
              )}
              {isSweatingPanic && !isRaging && (
                <g stroke="#0c0a09" strokeWidth="4" strokeLinecap="round">
                  <line x1="165" y1="128" x2="190" y2="116" />
                  <line x1="210" y1="116" x2="235" y2="128" />
                </g>
              )}
              {phase === 'DEFEATED' && (
                <g stroke="#0c0a09" strokeWidth="3" strokeLinecap="round">
                  <line x1="165" y1="126" x2="188" y2="126" />
                  <line x1="212" y1="126" x2="235" y2="126" />
                </g>
              )}

              {/* Eyes */}
              {phase === 'SMUG' && !isSweatingPanic && !isRaging && (
                <g>
                  {isBlinking ? (
                    <g stroke="#000" strokeWidth="3" strokeLinecap="round">
                      <line x1="168" y1="138" x2="188" y2="138" />
                      <line x1="212" y1="138" x2="232" y2="138" />
                    </g>
                  ) : (
                    <g>
                      <ellipse cx="178" cy="138" rx="8" ry="6" fill="#ffffff" stroke="#000000" strokeWidth="2" />
                      <circle cx="179" cy="138" r="4" fill="#000000" />
                      <ellipse cx="222" cy="138" rx="8" ry="6" fill="#ffffff" stroke="#000000" strokeWidth="2" />
                      <circle cx="223" cy="138" r="4" fill="#000000" />
                    </g>
                  )}
                </g>
              )}

              {(phase === 'ANGRY' || isRaging) && (
                <g>
                  <circle cx="178" cy="140" r="9" fill="#ffffff" stroke="#991b1b" strokeWidth="2.5" />
                  <circle cx="178" cy="140" r="4.5" fill="#dc2626" />
                  <circle cx="222" cy="140" r="9" fill="#ffffff" stroke="#991b1b" strokeWidth="2.5" />
                  <circle cx="222" cy="140" r="4.5" fill="#dc2626" />
                </g>
              )}

              {isSweatingPanic && phase !== 'CRYING' && !isRaging && (
                <g>
                  <circle cx="178" cy="140" r="11" fill="#ffffff" stroke="#000000" strokeWidth="2" />
                  <circle cx="178" cy="140" r="3" fill="#000000" />
                  <circle cx="222" cy="140" r="11" fill="#ffffff" stroke="#000000" strokeWidth="2" />
                  <circle cx="222" cy="140" r="3" fill="#000000" />
                </g>
              )}

              {phase === 'CRYING' && (
                <g>
                  <path d="M 168 142 Q 178 135 188 142" fill="none" stroke="#0c0a09" strokeWidth="3" />
                  <path d="M 212 142 Q 222 135 232 142" fill="none" stroke="#0c0a09" strokeWidth="3" />
                  <path
                    d="M 172 144 C 160 170, 150 210, 155 240 C 165 210, 180 170, 178 144 Z"
                    fill="#38bdf8"
                    opacity="0.85"
                  />
                  <path
                    d="M 228 144 C 240 170, 250 210, 245 240 C 235 210, 220 170, 222 144 Z"
                    fill="#38bdf8"
                    opacity="0.85"
                  />
                </g>
              )}

              {phase === 'DEFEATED' && (
                <g>
                  <path d="M 170 140 Q 178 132 186 140 Q 178 148 174 140" fill="none" stroke="#000" strokeWidth="2.5" />
                  <path d="M 214 140 Q 222 132 230 140 Q 222 148 218 140" fill="none" stroke="#000" strokeWidth="2.5" />
                  <circle cx="176" cy="140" r="14" fill="#6b21a8" opacity="0.4" />
                </g>
              )}

              {/* Eyeglasses */}
              <g
                stroke={boss.id === 'accountant' ? '#b45309' : boss.id === 'hr' ? '#db2777' : '#1e293b'}
                strokeWidth="3.5"
                fill="none"
                transform={phase === 'PANIC' || phase === 'CRYING' ? 'rotate(8 200 140)' : ''}
              >
                <rect x="162" y="128" width="32" height="24" rx="4" fill="rgba(255,255,255,0.22)" />
                <rect x="206" y="128" width="32" height="24" rx="4" fill="rgba(255,255,255,0.22)" />
                <line x1="194" y1="138" x2="206" y2="138" />
                {totalHits > 15 && <path d="M 212 132 L 222 142 L 216 148" stroke="#ffffff" strokeWidth="2" />}
              </g>

              {/* Nose */}
              <path d="M 197 146 Q 192 160 200 162 Q 206 160 203 146" fill="#f59e0b" stroke="#b45309" strokeWidth="1.5" />

              {/* Mouth & Lip-Sync when ttsPlaying === true */}
              {ttsPlaying ? (
                <ellipse
                  cx="200"
                  cy="176"
                  rx={mouthStep === 0 ? 10 : mouthStep === 1 ? 14 : 7}
                  ry={mouthStep === 0 ? 5 : mouthStep === 1 ? 11 : 3}
                  fill="#450a0a"
                  stroke="#000000"
                  strokeWidth="2.5"
                />
              ) : (
                <>
                  {phase === 'SMUG' && !isSweatingPanic && !isRaging && (
                    <path
                      d="M 183 175 Q 202 183 220 166"
                      fill="none"
                      stroke="#000000"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  )}
                  {(phase === 'ANGRY' || isRaging) && (
                    <path
                      d="M 178 170 Q 200 160 222 170 Q 200 195 178 170 Z"
                      fill="#7f1d1d"
                      stroke="#000000"
                      strokeWidth="3"
                    />
                  )}
                  {isSweatingPanic && phase !== 'CRYING' && !isRaging && (
                    <ellipse cx="200" cy="178" rx="13" ry="16" fill="#450a0a" stroke="#000000" strokeWidth="3" />
                  )}
                  {phase === 'CRYING' && (
                    <path
                      d="M 178 172 Q 190 188 200 178 Q 210 188 222 172 Q 200 200 178 172 Z"
                      fill="#450a0a"
                      stroke="#000000"
                      strokeWidth="3"
                    />
                  )}
                  {phase === 'DEFEATED' && (
                    <path
                      d="M 182 178 Q 200 170 218 178"
                      fill="none"
                      stroke="#000000"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  )}
                </>
              )}

              {/* Slipper imprint */}
              {slipperMarks > 0 && (
                <g transform="translate(160, 158) rotate(-15) scale(0.6)">
                  <rect x="0" y="0" width="22" height="38" rx="8" fill="#eab308" opacity="0.65" stroke="#ca8a04" strokeWidth="1.5" />
                  <circle cx="6" cy="10" r="2" fill="#a16207" />
                  <circle cx="16" cy="10" r="2" fill="#a16207" />
                  <circle cx="11" cy="20" r="2" fill="#a16207" />
                  <circle cx="6" cy="30" r="2" fill="#a16207" />
                  <circle cx="16" cy="30" r="2" fill="#a16207" />
                </g>
              )}

              {/* Bubble tea stains */}
              {teaSplats > 0 && (
                <g>
                  <circle cx="160" cy="165" r="4" fill="#451a03" />
                  <circle cx="164" cy="172" r="3.5" fill="#451a03" />
                  <path d="M 158 158 Q 163 175 166 182" fill="none" stroke="#d97706" strokeWidth="4" opacity="0.6" />
                </g>
              )}

              {/* Cake cream splat */}
              {cakeSplats > 0 && (
                <g transform="translate(205, 125)">
                  <path
                    d="M 0 0 C 12 -8, 28 5, 20 18 C 30 25, 15 35, 5 26 C -8 30, -5 15, 0 0 Z"
                    fill="#fbcfe8"
                    stroke="#f472b6"
                    strokeWidth="2"
                    opacity="0.9"
                  />
                  <circle cx="8" cy="10" r="2.5" fill="#db2777" />
                </g>
              )}

              {/* Tomato Pulp Splat */}
              {tomatoSplats > 0 && (
                <g transform="translate(165, 118)">
                  <path
                    d="M 0 0 C 15 -10, 32 4, 22 20 C 32 30, 12 36, 4 24 C -10 26, -8 10, 0 0 Z"
                    fill="#ef4444"
                    stroke="#991b1b"
                    strokeWidth="1.5"
                    opacity="0.88"
                  />
                  <circle cx="12" cy="12" r="2" fill="#fde047" />
                  <circle cx="18" cy="16" r="1.5" fill="#fde047" />
                </g>
              )}

              {/* Pigeon droppings splat */}
              {pigeonSplats > 0 && (
                <g transform="translate(188, 72)">
                  <ellipse cx="0" cy="0" rx="14" ry="8" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" opacity="0.92" />
                  <path d="M -4 6 L -2 22" stroke="#f8fafc" strokeWidth="3.5" strokeLinecap="round" />
                </g>
              )}

              {/* Durian spike stuck in forehead */}
              {durianHits > 0 && (
                <g transform="translate(150, 100) rotate(-25)">
                  <polygon points="0,0 8,-18 16,0" fill="#84cc16" stroke="#4d7c0f" strokeWidth="1.5" />
                </g>
              )}
            </g>

            {/* --- 2 SUIT SLEEVE ARMS + HANDS (Shielding Face when projectile approaches!) --- */}
            {isBlocking ? (
              <g className="transition-all duration-100">
                {/* Left Raised Suit Sleeve & Hand */}
                <path
                  d="M 118 250 Q 125 180 176 142"
                  fill="none"
                  stroke={boss.suitColor}
                  strokeWidth="28"
                  strokeLinecap="round"
                />
                <path
                  d="M 118 250 Q 125 180 176 142"
                  fill="none"
                  stroke={boss.suitStroke}
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <ellipse cx="182" cy="140" rx="16" ry="18" fill={getBossSkinColor()} stroke="#78350f" strokeWidth="2.5" />

                {/* Right Raised Suit Sleeve & Hand */}
                <path
                  d="M 282 250 Q 275 180 224 142"
                  fill="none"
                  stroke={boss.suitColor}
                  strokeWidth="28"
                  strokeLinecap="round"
                />
                <path
                  d="M 282 250 Q 275 180 224 142"
                  fill="none"
                  stroke={boss.suitStroke}
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <ellipse cx="218" cy="140" rx="16" ry="18" fill={getBossSkinColor()} stroke="#78350f" strokeWidth="2.5" />
              </g>
            ) : (
              <g>
                {/* Resting / Action Suit Sleeves */}
                <path
                  d="M 118 245 Q 100 272 132 280"
                  fill="none"
                  stroke={boss.suitColor}
                  strokeWidth="24"
                  strokeLinecap="round"
                />
                <ellipse cx="136" cy="278" rx="13" ry="11" fill={getBossSkinColor()} stroke="#78350f" strokeWidth="2" />

                <path
                  d="M 282 245 Q 300 272 268 280"
                  fill="none"
                  stroke={boss.suitColor}
                  strokeWidth="24"
                  strokeLinecap="round"
                />
                <ellipse cx="264" cy="278" rx="13" ry="11" fill={getBossSkinColor()} stroke="#78350f" strokeWidth="2" />

                {/* Boss Hands & Action Props */}
                {phase === 'SMUG' && (
                  <g transform="translate(262, 255)">
                    <rect x="-4" y="-18" width="8" height="22" rx="2" fill="#eab308" stroke="#ca8a04" strokeWidth="1" />
                  </g>
                )}

                {phase === 'ANGRY' && (
                  <g transform="translate(230, 215)">
                    <rect x="0" y="0" width="65" height="80" rx="6" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="3" />
                    <rect x="5" y="8" width="55" height="64" fill="#fef2f2" rx="2" />
                    <text x="32" y="24" fill="#991b1b" fontSize="8" fontWeight="bold" textAnchor="middle">
                      SỔ ĐEN
                    </text>
                    <text x="32" y="34" fill="#b91c1c" fontSize="6" fontWeight="bold" textAnchor="middle">
                      TRỪ KPI
                    </text>
                    <line x1="12" y1="44" x2="52" y2="44" stroke="#ef4444" strokeWidth="2" />
                    <line x1="12" y1="54" x2="48" y2="54" stroke="#ef4444" strokeWidth="2" />
                    <line x1="12" y1="64" x2="42" y2="64" stroke="#ef4444" strokeWidth="2" />
                    <g className="animate-bounce" transform="translate(45, 45)">
                      <ellipse cx="0" cy="0" rx="12" ry="10" fill={getBossSkinColor()} stroke="#78350f" strokeWidth="2" />
                      <line x1="-5" y1="10" x2="10" y2="-15" stroke="#dc2626" strokeWidth="3.5" />
                    </g>
                  </g>
                )}

                {phase === 'PANIC' && (
                  <g transform="translate(140, 185) rotate(-10)">
                    <rect x="0" y="0" width="120" height="85" rx="5" fill="#f59e0b" stroke="#b45309" strokeWidth="3" />
                    <text x="60" y="45" fill="#78350f" fontSize="11" fontWeight="black" textAnchor="middle">
                      {boss.propLabel}
                    </text>
                    <ellipse cx="10" cy="42" rx="10" ry="14" fill={getBossSkinColor()} stroke="#78350f" strokeWidth="2" />
                    <ellipse cx="110" cy="42" rx="10" ry="14" fill={getBossSkinColor()} stroke="#78350f" strokeWidth="2" />
                  </g>
                )}

                {phase === 'CRYING' && (
                  <g transform="translate(182, 190)">
                    <ellipse cx="10" cy="15" rx="12" ry="18" fill={getBossSkinColor()} stroke="#78350f" strokeWidth="2" />
                    <ellipse cx="26" cy="15" rx="12" ry="18" fill={getBossSkinColor()} stroke="#78350f" strokeWidth="2" />
                    <circle cx="-15" cy="5" r="3" fill="#38bdf8" className="animate-ping" />
                    <circle cx="50" cy="8" r="3" fill="#38bdf8" className="animate-ping" />
                  </g>
                )}

                {phase === 'DEFEATED' && (
                  <g transform="translate(250, 140)">
                    <line x1="0" y1="60" x2="0" y2="-20" stroke="#71717a" strokeWidth="4" />
                    <polygon points="0,-20 55,-5 0,10" fill="#ffffff" stroke="#94a3b8" strokeWidth="2" />
                    <text x="18" y="-4" fill="#0f172a" fontSize="7" fontWeight="bold">
                      ĐẦU HÀNG
                    </text>
                    <ellipse cx="0" cy="35" rx="10" ry="10" fill={getBossSkinColor()} stroke="#78350f" strokeWidth="2" />
                  </g>
                )}
              </g>
            )}
          </g>

          {/* Executive Desk Front & Props */}
          <g transform="translate(0, 275)">
            <rect x="40" y="0" width="320" height="45" rx="8" fill="#78350f" stroke="#451a03" strokeWidth="4" />
            <rect x="50" y="5" width="300" height="10" fill="#9a3412" opacity="0.6" />
            <rect x="55" y="45" width="290" height="80" rx="4" fill="#451a03" stroke="#292524" strokeWidth="3" />

            {/* Gold Nameplate */}
            <rect x="118" y="54" width="164" height="34" rx="4" fill="#eab308" stroke="#a16207" strokeWidth="2" />
            <text x="200" y="67" fill="#78350f" fontSize="7.5" fontWeight="bold" textAnchor="middle">
              {boss.roleTitle.toUpperCase()}
            </text>
            <text x="200" y="81" fill="#451a03" fontSize="10.5" fontWeight="black" textAnchor="middle">
              {boss.fullName.toUpperCase()}
            </text>

            {/* Boss Desk Item: Laptop or Casio Calculator */}
            {boss.id === 'accountant' ? (
              <g transform="translate(72, -14)">
                <rect x="0" y="0" width="38" height="26" rx="4" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
                <rect x="4" y="4" width="30" height="8" rx="1" fill="#a7f3d0" />
                <text x="31" y="10" fill="#065f46" fontSize="6" fontWeight="bold" textAnchor="end">
                  -9999K
                </text>
              </g>
            ) : (
              <g transform="translate(70, -18)">
                <polygon points="0,18 50,18 45,26 5,26" fill="#94a3b8" stroke="#475569" strokeWidth="1.5" />
                <polygon points="5,18 45,18 40,-5 10,-5" fill="#334155" stroke="#1e293b" strokeWidth="1.5" />
                <circle cx="25" cy="6" r="3" fill="#ffffff" opacity="0.8" />
              </g>
            )}

            {/* Coffee cup */}
            <g transform="translate(290, -5)">
              <rect x="0" y="0" width="16" height="20" rx="3" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
              <path d="M 16 5 Q 22 10 16 15" fill="none" stroke="#cbd5e1" strokeWidth="2" />
              {totalHits > 20 && <ellipse cx="2" cy="18" rx="14" ry="4" fill="#78350f" opacity="0.7" />}
            </g>
          </g>

          {/* Knockout circling stars */}
          {phase === 'DEFEATED' && (
            <g transform="translate(200, 90)">
              <text x="-40" y="-10" fontSize="18" className="animate-spin">
                ⭐
              </text>
              <text x="25" y="-15" fontSize="18" className="animate-bounce">
                💫
              </text>
              <text x="-10" y="-25" fontSize="16" className="animate-ping">
                ✨
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Target click crosshair guidance (always in front, below desk) */}
      <div className="mt-1 z-20 flex items-center justify-center pointer-events-none">
        <div className="px-3 py-0.5 bg-red-600/95 text-white text-[10px] font-black rounded-full shadow-lg border border-red-300/90 tracking-wide whitespace-nowrap">
          🎯 CHẠM VÀO {boss.shortName.toUpperCase()} ĐỂ NÉM!
        </div>
      </div>
    </div>
  );
};

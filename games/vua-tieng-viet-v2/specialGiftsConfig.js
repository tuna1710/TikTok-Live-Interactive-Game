const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG_PATH = path.join(__dirname, 'data', 'special_gifts_config.json');

const DEFAULT_SPECIAL_GIFTS_CONFIG = {
  fingerHeart: {
    enabled: true,
    label: 'Finger Heart',
    keywords: ['finger heart', 'tim ngon tay', 'ban tim'],
    giftIds: [5487],
    basePoints: 500,
    activatorMultiplier: 2,
  },
  ggNextQuestion: {
    enabled: true,
    label: 'GG',
    keywords: ['gg'],
    giftIds: [6064],
    nextRoundDelayMs: 2500,
    preserveStreak: true,
  },
  peachSteal: {
    enabled: true,
    label: 'Peach',
    keywords: ['peach', 'qua dao', 'dao tien'],
    giftIds: [5658],
    minSteal: 100,
    maxSteal: 300,
    respectMaxGiftScore: true,
  },
  hiddenCommentDelaySeconds: 2,
  milestoneSunglassesEnabled: true,
};

function stripAccents(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd');
}

function normalizeSection(base, incoming = {}) {
  return { ...base, ...(incoming && typeof incoming === 'object' ? incoming : {}) };
}

function sanitizeSpecialGiftsConfig(raw = {}) {
  const fh = normalizeSection(DEFAULT_SPECIAL_GIFTS_CONFIG.fingerHeart, raw.fingerHeart);
  const gg = normalizeSection(DEFAULT_SPECIAL_GIFTS_CONFIG.ggNextQuestion, raw.ggNextQuestion);
  const pc = normalizeSection(DEFAULT_SPECIAL_GIFTS_CONFIG.peachSteal, raw.peachSteal);

  fh.enabled = Boolean(fh.enabled);
  fh.basePoints = Math.max(100, Number(fh.basePoints) || 500);
  fh.activatorMultiplier = Math.max(1, Number(fh.activatorMultiplier) || 2);

  gg.enabled = Boolean(gg.enabled);
  gg.nextRoundDelayMs = Math.max(500, Number(gg.nextRoundDelayMs) || 2500);
  gg.preserveStreak = Boolean(gg.preserveStreak);

  pc.enabled = Boolean(pc.enabled);
  pc.minSteal = Math.max(10, Math.round(Number(pc.minSteal) || 100));
  pc.maxSteal = Math.max(pc.minSteal, Math.round(Number(pc.maxSteal) || 300));
  pc.respectMaxGiftScore = Boolean(pc.respectMaxGiftScore);

  const delaySec = Number(raw.hiddenCommentDelaySeconds);
  return {
    fingerHeart: fh,
    ggNextQuestion: gg,
    peachSteal: pc,
    hiddenCommentDelaySeconds: Number.isFinite(delaySec) ? Math.max(1, Math.min(60, delaySec)) : 2,
    milestoneSunglassesEnabled: raw.milestoneSunglassesEnabled !== undefined
      ? Boolean(raw.milestoneSunglassesEnabled)
      : true,
  };
}

function loadSpecialGiftsConfig(configPath = DEFAULT_CONFIG_PATH) {
  let fileConfig = {};
  try {
    if (fs.existsSync(configPath)) {
      fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch (err) {
    console.warn(`[SpecialGiftsConfig] Không đọc được ${configPath}: ${err.message}`);
  }
  const config = sanitizeSpecialGiftsConfig(fileConfig);
  console.info('[SpecialGiftsConfig] Đã nạp cấu hình quà đặc biệt:', JSON.stringify({
    fingerHeart: config.fingerHeart.enabled,
    ggNextQuestion: config.ggNextQuestion.enabled,
    peachSteal: `${config.peachSteal.enabled} (${config.peachSteal.minSteal}-${config.peachSteal.maxSteal})`,
    hiddenCommentDelaySeconds: config.hiddenCommentDelaySeconds,
    milestoneSunglassesEnabled: config.milestoneSunglassesEnabled,
  }));
  return config;
}

function saveSpecialGiftsConfig(partialUpdate = {}, currentConfig = null, configPath = DEFAULT_CONFIG_PATH) {
  const base = currentConfig || loadSpecialGiftsConfig(configPath);
  const merged = sanitizeSpecialGiftsConfig({
    ...base,
    ...partialUpdate,
    fingerHeart: { ...base.fingerHeart, ...(partialUpdate.fingerHeart || {}) },
    ggNextQuestion: { ...base.ggNextQuestion, ...(partialUpdate.ggNextQuestion || {}) },
    peachSteal: { ...base.peachSteal, ...(partialUpdate.peachSteal || {}) },
  });
  try {
    fs.writeFileSync(configPath, JSON.stringify(merged, null, 2) + '\n', 'utf8');
    console.info('[SpecialGiftsConfig] Đã lưu cấu hình mới vào', configPath);
  } catch (err) {
    console.warn(`[SpecialGiftsConfig] Không lưu được ${configPath}: ${err.message}`);
  }
  return merged;
}

function matchesGiftRule(rule, giftName = '', giftId = 0) {
  if (!rule || !rule.enabled) return false;
  const id = Number(giftId || 0);
  if (id > 0 && Array.isArray(rule.giftIds) && rule.giftIds.includes(id)) {
    return true;
  }
  const norm = stripAccents(giftName).toLowerCase().trim();
  if (!norm || !Array.isArray(rule.keywords)) return false;
  return rule.keywords.some((kw) => {
    const k = stripAccents(kw).toLowerCase().trim();
    return k === 'gg' ? (norm === 'gg' || /\bgg\b/.test(norm)) : norm.includes(k);
  });
}

function matchSpecialGift(giftName = '', giftId = 0, config = loadSpecialGiftsConfig()) {
  if (matchesGiftRule(config.fingerHeart, giftName, giftId)) return 'fingerHeart';
  if (matchesGiftRule(config.ggNextQuestion, giftName, giftId)) return 'ggNextQuestion';
  if (matchesGiftRule(config.peachSteal, giftName, giftId)) return 'peachSteal';
  return null;
}

function rollPeachStealPoints(top1Score = 0, config = loadSpecialGiftsConfig()) {
  const maxAvailable = Math.max(0, Math.floor(Number(top1Score) || 0));
  if (maxAvailable <= 0) return 0;
  const min = config.peachSteal.minSteal;
  const max = config.peachSteal.maxSteal;
  const rolled = Math.floor(Math.random() * (max - min + 1)) + min;
  return Math.min(maxAvailable, rolled);
}

module.exports = {
  DEFAULT_CONFIG_PATH,
  loadSpecialGiftsConfig,
  saveSpecialGiftsConfig,
  matchSpecialGift,
  rollPeachStealPoints,
};

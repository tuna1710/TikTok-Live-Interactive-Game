const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG_PATH = path.join(__dirname, 'data', 'rose_dice_config.json');

const DEFAULT_ROSE_CONFIG = {
  enabled: true,
  minPoints: 0,
  maxPoints: 500,
  roseGiftIds: [5655],
  roseKeywords: ['rose', 'hoa hong'],
  diceRollDurationMs: 1800,
  diceResultDisplayMs: 2600,
  respectMaxGiftScore: true,
};

function stripAccents(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd');
}

function loadRoseDiceConfig(configPath = DEFAULT_CONFIG_PATH) {
  let fileConfig = {};
  try {
    if (fs.existsSync(configPath)) {
      fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch (err) {
    console.warn(`[RoseDice] Không đọc được file cấu hình ${configPath}: ${err.message}`);
  }

  const merged = { ...DEFAULT_ROSE_CONFIG, ...fileConfig };
  if (process.env.ROSE_DICE_ENABLED !== undefined) {
    merged.enabled = process.env.ROSE_DICE_ENABLED === 'true';
  }
  if (process.env.ROSE_MIN_POINTS !== undefined) {
    merged.minPoints = Math.max(0, Number(process.env.ROSE_MIN_POINTS) || 0);
  }
  if (process.env.ROSE_MAX_POINTS !== undefined) {
    merged.maxPoints = Math.max(merged.minPoints, Number(process.env.ROSE_MAX_POINTS) || 500);
  }
  return merged;
}

function isRoseGift(giftName = '', giftId = 0, config = loadRoseDiceConfig()) {
  const id = Number(giftId || 0);
  if (Array.isArray(config.roseGiftIds) && config.roseGiftIds.includes(id)) {
    return true;
  }
  const norm = stripAccents(giftName).toLowerCase().trim();
  if (!norm) return false;
  return Array.isArray(config.roseKeywords)
    ? config.roseKeywords.some((kw) => norm.includes(stripAccents(kw).toLowerCase()))
    : false;
}

function rollSingleRose(minPoints = 0, maxPoints = 500) {
  const min = Math.ceil(Number(minPoints) || 0);
  const max = Math.floor(Number(maxPoints) ?? 500);
  if (max <= min) return min;
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function rollRoseReward(repeatCount = 1, config = loadRoseDiceConfig()) {
  const count = Math.max(1, Math.round(Number(repeatCount) || 1));
  const rolls = [];
  let totalRolledPoints = 0;

  for (let i = 0; i < count; i++) {
    const val = rollSingleRose(config.minPoints, config.maxPoints);
    rolls.push(val);
    totalRolledPoints += val;
  }

  console.info(
    `[RoseDice] Roll ${count}x Rose -> [${rolls.join(', ')}] = +${totalRolledPoints}đ (dải ${config.minPoints}-${config.maxPoints})`
  );

  return {
    enabled: Boolean(config.enabled),
    count,
    rolls,
    totalRolledPoints,
    minPoints: config.minPoints,
    maxPoints: config.maxPoints,
    diceRollDurationMs: config.diceRollDurationMs,
    diceResultDisplayMs: config.diceResultDisplayMs,
    respectMaxGiftScore: Boolean(config.respectMaxGiftScore),
  };
}

module.exports = {
  loadRoseDiceConfig,
  isRoseGift,
  rollSingleRose,
  rollRoseReward,
};

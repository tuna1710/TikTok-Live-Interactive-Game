// caroEngine.js - Core 15x15 Caro (Gomoku) logic & coordinate parser

const BOARD_SIZE = 15;
const COL_LABELS = 'ABCDEFGHIJKLMNO'.split('');

function createEmptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
}

function formatCoord(row, col) {
  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return '';
  return `${COL_LABELS[col]}${row + 1}`;
}

/**
 * Parse coordinate from TikTok comment.
 * Supports: A1, 1A, @A1, @1A, 1@A, A@1, A 1, 1 A, A-1, A.1, 15O, O15, etc.
 * Also supports optional prefix like "danh A1", "di @1A", "chon B@5".
 */
function parseCoordinate(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;

  let text = rawText.trim();
  if (!text) return null;

  // Strip optional Vietnamese command prefixes
  text = text.replace(/^(?:đánh|danh|đi|di|chọn|chon|o|ô)\s+/i, '').trim();

  // Ignore long chat sentences that are clearly not a coordinate
  if (text.length > 16) return null;

  // Remove @, spaces, dots, commas, dashes, underscores, parentheses, colons
  const compact = text.replace(/[@\s.,\-_:;!?()[\]]+/g, '').toUpperCase();
  if (!compact || compact.length < 2 || compact.length > 3) return null;

  let colChar = null;
  let rowNum = null;

  let m = compact.match(/^([A-O])(\d{1,2})$/);
  if (m) {
    colChar = m[1];
    rowNum = Number(m[2]);
  } else {
    m = compact.match(/^(\d{1,2})([A-O])$/);
    if (m) {
      rowNum = Number(m[1]);
      colChar = m[2];
    }
  }

  if (!colChar || !Number.isInteger(rowNum) || rowNum < 1 || rowNum > BOARD_SIZE) {
    return null;
  }

  const col = colChar.charCodeAt(0) - 65; // 'A' = 65
  const row = rowNum - 1;
  return {
    row,
    col,
    label: `${colChar}${rowNum}`,
  };
}

function stripVietnameseAccents(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function isJoinQueueCommand(rawText) {
  if (!rawText || typeof rawText !== 'string') return false;
  const clean = stripVietnameseAccents(rawText)
    .toLowerCase()
    .replace(/[@\s.,!?]+/g, ' ')
    .trim();

  if (!clean) return false;
  return (
    clean === '1' ||
    clean === 'ss' ||
    clean === 'san sang' ||
    clean === 'choi' ||
    clean === 'vao' ||
    clean === 'tham gia' ||
    clean === 'caro' ||
    clean.startsWith('choi ') ||
    clean.startsWith('ss ')
  );
}

function isSurrenderCommand(rawText) {
  if (!rawText || typeof rawText !== 'string') return false;
  const clean = stripVietnameseAccents(rawText)
    .toLowerCase()
    .replace(/[@\s.,!?]+/g, ' ')
    .trim();

  if (!clean) return false;
  return clean === 'dau hang' || clean.startsWith('dau hang ');
}

const DIRECTIONS = [
  [0, 1],   // horizontal
  [1, 0],   // vertical
  [1, 1],   // diagonal \
  [1, -1],  // diagonal /
];

function checkWin(board, row, col, symbol, options = {}) {
  if (!symbol) return { win: false, line: [] };
  const blockTwoEnds = Boolean(options?.blockTwoEnds);
  const opponent = symbol === 'X' ? 'O' : 'X';

  for (const [dr, dc] of DIRECTIONS) {
    const line = [[row, col]];

    // Forward
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === symbol) {
      line.push([r, c]);
      r += dr;
      c += dc;
    }
    const fwdEndR = r;
    const fwdEndC = c;

    // Backward
    r = row - dr;
    c = col - dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === symbol) {
      line.unshift([r, c]);
      r -= dr;
      c -= dc;
    }
    const bwdEndR = r;
    const bwdEndC = c;

    if (line.length >= 5) {
      if (blockTwoEnds && line.length === 5) {
        const fwdBlocked =
          fwdEndR >= 0 && fwdEndR < BOARD_SIZE && fwdEndC >= 0 && fwdEndC < BOARD_SIZE &&
          board[fwdEndR][fwdEndC] === opponent;
        const bwdBlocked =
          bwdEndR >= 0 && bwdEndR < BOARD_SIZE && bwdEndC >= 0 && bwdEndC < BOARD_SIZE &&
          board[bwdEndR][bwdEndC] === opponent;
        if (fwdBlocked && bwdBlocked) {
          continue;
        }
      }
      return { win: true, line };
    }
  }

  return { win: false, line: [] };
}

function isBoardFull(board) {
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === null) return false;
    }
  }
  return true;
}

/**
 * Analyze move for MC commentary (4-in-a-row, open-3, or blocking opponent's 3/4).
 */
function analyzeMoveContext(board, row, col, symbol) {
  const opponent = symbol === 'X' ? 'O' : 'X';
  let maxOwnRun = 1;
  let ownOpenEnds = 0;
  let blockedOppRun = 0;

  for (const [dr, dc] of DIRECTIONS) {
    // Own run
    let count = 1;
    let openEnds = 0;

    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === symbol) {
      count++;
      r += dr;
      c += dc;
    }
    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === null) openEnds++;

    r = row - dr;
    c = col - dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === symbol) {
      count++;
      r -= dr;
      c -= dc;
    }
    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === null) openEnds++;

    if (count > maxOwnRun || (count === maxOwnRun && openEnds > ownOpenEnds)) {
      maxOwnRun = count;
      ownOpenEnds = openEnds;
    }

    // Check if this move blocked opponent's run on either side
    let oppForward = 0;
    r = row + dr;
    c = col + dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === opponent) {
      oppForward++;
      r += dr;
      c += dc;
    }

    let oppBackward = 0;
    r = row - dr;
    c = col - dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === opponent) {
      oppBackward++;
      r -= dr;
      c -= dc;
    }

    const maxSide = Math.max(oppForward, oppBackward);
    if (maxSide > blockedOppRun) {
      blockedOppRun = maxSide;
    }
  }

  return {
    maxOwnRun,
    ownOpenEnds,
    blockedOppRun,
    isThreatFour: maxOwnRun === 4 && ownOpenEnds >= 1,
    isThreatThree: maxOwnRun === 3 && ownOpenEnds === 2,
    isClutchBlock: blockedOppRun >= 3,
  };
}

/**
 * Pick a random valid empty cell, preferring cells adjacent to existing stones.
 */
function pickAutoMove(board) {
  const adjacentCells = [];
  const allEmpty = [];

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] !== null) continue;
      allEmpty.push([r, c]);

      let hasNeighbor = false;
      for (let dr = -1; dr <= 1 && !hasNeighbor; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] !== null) {
            hasNeighbor = true;
            break;
          }
        }
      }
      if (hasNeighbor) {
        adjacentCells.push([r, c]);
      }
    }
  }

  if (allEmpty.length === 0) return null;

  // If board is completely empty, pick center H8
  if (allEmpty.length === BOARD_SIZE * BOARD_SIZE) {
    const mid = Math.floor(BOARD_SIZE / 2);
    return { row: mid, col: mid, label: formatCoord(mid, mid) };
  }

  const pool = adjacentCells.length > 0 ? adjacentCells : allEmpty;
  const [row, col] = pool[Math.floor(Math.random() * pool.length)];
  return { row, col, label: formatCoord(row, col) };
}

module.exports = {
  BOARD_SIZE,
  COL_LABELS,
  createEmptyBoard,
  formatCoord,
  parseCoordinate,
  isJoinQueueCommand,
  isSurrenderCommand,
  stripVietnameseAccents,
  checkWin,
  isBoardFull,
  analyzeMoveContext,
  pickAutoMove,
};

export const BOARD_SIZE = 9;
export const PIECE_TYPES = ['K', 'R', 'B', 'G', 'S', 'N', 'L', 'P'];
export const PIECE_NAMES = { K: '玉', R: '飛', B: '角', G: '金', S: '銀', N: '桂', L: '香', P: '歩' };
export const PROMOTED_NAMES = { R: '竜', B: '馬', S: '全', N: '圭', L: '杏', P: 'と' };
export const PIECE_VALUES = { K: 20000, R: 1000, B: 850, G: 600, S: 500, N: 350, L: 300, P: 100 };
const HAND_ORDER = ['R', 'B', 'G', 'S', 'N', 'L', 'P'];
const PROMOTABLE = new Set(['R', 'B', 'S', 'N', 'L', 'P']);
const idx = (r, c) => r * 9 + c;
export const rowOf = i => Math.floor(i / 9);
export const colOf = i => i % 9;
const inside = (r, c) => r >= 0 && r < 9 && c >= 0 && c < 9;
export function piece(type, owner, promoted = false) { return (promoted ? '+' : '') + type + owner; }
export function pieceType(p) { return p ? p.slice(p[0] === '+' ? 1 : 0, -1) : null; }
export function pieceOwner(p) { return p ? Number(p[p.length - 1]) : null; }
export function isPromoted(p) { return !!p && p[0] === '+'; }
export function unpromote(p) { return p ? piece(pieceType(p), pieceOwner(p), false) : p; }
export function createInitialState() {
  const board = Array(81).fill(null);
  const back = ['L', 'N', 'S', 'G', 'K', 'G', 'S', 'N', 'L'];
  for (let c = 0; c < 9; c++) {
    board[idx(0, c)] = piece(back[c], 1);
    board[idx(2, c)] = piece('P', 1);
    board[idx(6, c)] = piece('P', 0);
    board[idx(8, c)] = piece(back[c], 0);
  }
  board[idx(1, 1)] = piece('B', 1);
  board[idx(1, 7)] = piece('R', 1);
  board[idx(7, 1)] = piece('R', 0);
  board[idx(7, 7)] = piece('B', 0);
  const state = { board, hands: [emptyHand(), emptyHand()], turn: 0, ply: 0, moveHistory: [], repetitions: Object.create(null), lastMove: null, result: null };
  state.repetitions[positionKey(state)] = 1;
  return state;
}
function emptyHand() { return { R: 0, B: 0, G: 0, S: 0, N: 0, L: 0, P: 0 }; }
export function cloneState(state) {
  return { board: state.board.slice(), hands: [{ ...state.hands[0] }, { ...state.hands[1] }], turn: state.turn, ply: state.ply, moveHistory: state.moveHistory.slice(), repetitions: state.repetitions, lastMove: state.lastMove ? { ...state.lastMove } : null, result: state.result ? { ...state.result } : null };
}
function directions(p) {
  const type = pieceType(p), owner = pieceOwner(p), f = owner === 0 ? -1 : 1, promoted = isPromoted(p);
  if (type === 'K') return { steps: [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]], slides: [] };
  if (type === 'R') return { steps: promoted ? [[-1,-1],[-1,1],[1,-1],[1,1]] : [], slides: [[-1,0],[1,0],[0,-1],[0,1]] };
  if (type === 'B') return { steps: promoted ? [[-1,0],[1,0],[0,-1],[0,1]] : [], slides: [[-1,-1],[-1,1],[1,-1],[1,1]] };
  if (type === 'G' || (promoted && ['S','N','L','P'].includes(type))) return { steps: [[f,-1],[f,0],[f,1],[0,-1],[0,1],[-f,0]], slides: [] };
  if (type === 'S') return { steps: [[f,-1],[f,0],[f,1],[-f,-1],[-f,1]], slides: [] };
  if (type === 'N') return { steps: [[2*f,-1],[2*f,1]], slides: [] };
  if (type === 'L') return { steps: [], slides: [[f,0]] };
  return { steps: [[f,0]], slides: [] };
}
function pseudoMovesFrom(state, from, includeKingCapture = false) {
  const p = state.board[from];
  if (!p) return [];
  const owner = pieceOwner(p), r = rowOf(from), c = colOf(from);
  const { steps, slides } = directions(p), out = [];
  for (const [dr, dc] of steps) {
    const nr = r + dr, nc = c + dc;
    if (!inside(nr, nc)) continue;
    const to = idx(nr, nc), target = state.board[to];
    if (target && pieceOwner(target) === owner) continue;
    if (target && pieceType(target) === 'K' && !includeKingCapture) continue;
    out.push(to);
  }
  for (const [dr, dc] of slides) {
    let nr = r + dr, nc = c + dc;
    while (inside(nr, nc)) {
      const to = idx(nr, nc), target = state.board[to];
      if (target && pieceOwner(target) === owner) break;
      if (!(target && pieceType(target) === 'K' && !includeKingCapture)) out.push(to);
      if (target) break;
      nr += dr; nc += dc;
    }
  }
  return out;
}
export function findKing(state, side) { return state.board.findIndex(p => p && pieceType(p) === 'K' && pieceOwner(p) === side); }
export function isSquareAttacked(state, square, bySide) {
  for (let from = 0; from < 81; from++) {
    const p = state.board[from];
    if (p && pieceOwner(p) === bySide && pseudoMovesFrom(state, from, true).includes(square)) return true;
  }
  return false;
}
export function isInCheck(state, side) {
  const king = findKing(state, side);
  return king < 0 || isSquareAttacked(state, king, 1 - side);
}
function promotionAvailable(p, from, to) {
  if (!p || isPromoted(p) || !PROMOTABLE.has(pieceType(p))) return false;
  const owner = pieceOwner(p), fromRow = rowOf(from), toRow = rowOf(to);
  return (owner === 0 && (fromRow <= 2 || toRow <= 2)) || (owner === 1 && (fromRow >= 6 || toRow >= 6));
}
function promotionMandatory(p, to) {
  const type = pieceType(p), owner = pieceOwner(p), row = rowOf(to);
  if (type === 'P' || type === 'L') return owner === 0 ? row === 0 : row === 8;
  if (type === 'N') return owner === 0 ? row <= 1 : row >= 7;
  return false;
}
function canDrop(state, type, side, to) {
  if (state.board[to] || !state.hands[side][type]) return false;
  const row = rowOf(to), col = colOf(to);
  if ((type === 'P' || type === 'L') && ((side === 0 && row === 0) || (side === 1 && row === 8))) return false;
  if (type === 'N' && (side === 0 ? row <= 1 : row >= 7)) return false;
  if (type === 'P') for (let r = 0; r < 9; r++) {
    const p = state.board[idx(r, col)];
    if (p && pieceOwner(p) === side && pieceType(p) === 'P' && !isPromoted(p)) return false;
  }
  return true;
}
export function applyMove(state, move, options = {}) {
  const next = {
    board: state.board.slice(), hands: [{ ...state.hands[0] }, { ...state.hands[1] }],
    turn: 1 - state.turn, ply: state.ply + 1,
    moveHistory: options.record === false ? state.moveHistory : state.moveHistory.concat([{ ...move, side: state.turn }]),
    repetitions: state.repetitions, lastMove: { ...move, side: state.turn }, result: null
  };
  const side = state.turn;
  if (move.drop) {
    next.hands[side][move.drop]--;
    next.board[move.to] = piece(move.drop, side);
  } else {
    const moving = next.board[move.from], captured = next.board[move.to];
    if (captured) {
      const capturedType = pieceType(captured);
      if (capturedType !== 'K') next.hands[side][capturedType]++;
    }
    next.board[move.from] = null;
    next.board[move.to] = piece(pieceType(moving), side, !!move.promote || isPromoted(moving));
  }
  if (options.record !== false) {
    const key = positionKey(next), repetitions = { ...state.repetitions };
    repetitions[key] = (repetitions[key] || 0) + 1;
    next.repetitions = repetitions;
  }
  return next;
}
export function legalMoves(state, side = state.turn, options = {}) {
  const moves = [];
  for (let from = 0; from < 81; from++) {
    const p = state.board[from];
    if (!p || pieceOwner(p) !== side) continue;
    for (const to of pseudoMovesFrom(state, from, false)) {
      const canPromote = promotionAvailable(p, from, to), mandatory = promotionMandatory(p, to);
      const variants = mandatory ? [true] : canPromote ? [false, true] : [false];
      for (const promote of variants) {
        const move = { from, to, promote };
        const next = applyMove({ ...state, turn: side }, move, { record: false });
        if (!isInCheck(next, side)) moves.push(move);
      }
    }
  }
  for (const type of HAND_ORDER) {
    if (!state.hands[side][type]) continue;
    for (let to = 0; to < 81; to++) {
      if (!canDrop(state, type, side, to)) continue;
      const move = { drop: type, to };
      const next = applyMove({ ...state, turn: side }, move, { record: false });
      if (isInCheck(next, side)) continue;
      if (type === 'P' && !options.skipPawnDropMate && isInCheck(next, 1 - side)) {
        const replies = legalMoves(next, 1 - side, { skipPawnDropMate: true });
        if (replies.length === 0) continue;
      }
      moves.push(move);
    }
  }
  return moves;
}
export function legalMovesFrom(state, from, side = state.turn) { return legalMoves(state, side).filter(m => !m.drop && m.from === from); }
export function positionKey(state) {
  const boardKey = state.board.map(p => p || '--').join(',');
  const handKey = state.hands.map(h => HAND_ORDER.map(t => h[t]).join(',')).join('|');
  return boardKey + '/' + handKey + '/' + state.turn;
}
export function getGameStatus(state) {
  const key = positionKey(state);
  if ((state.repetitions[key] || 0) >= 4) return { over: true, draw: true, reason: '同じ局面が4回現れたため、千日手です。' };
  const moves = legalMoves(state);
  if (!moves.length) return { over: true, draw: false, winner: 1 - state.turn, check: isInCheck(state, state.turn), reason: isInCheck(state, state.turn) ? '詰みです。' : '指せる手がありません。' };
  return { over: false, check: isInCheck(state, state.turn), legalCount: moves.length };
}
export function directionLayout(p, side = pieceOwner(p)) {
  const { steps, slides } = directions(piece(pieceType(p), side, isPromoted(p))), cells = [];
  for (const [dr, dc] of steps) cells.push({ dr, dc, arrow: arrowFor(dr, dc), long: false });
  for (const [dr, dc] of slides) cells.push({ dr, dc, arrow: arrowFor(dr, dc), long: true });
  return cells;
}
export function arrowFor(dr, dc) {
  if (dr < 0 && dc < 0) return '↖';
  if (dr < 0 && dc > 0) return '↗';
  if (dr > 0 && dc < 0) return '↙';
  if (dr > 0 && dc > 0) return '↘';
  if (dr < 0) return '↑';
  if (dr > 0) return '↓';
  if (dc < 0) return '←';
  return '→';
}
function materialIndex(type) { return ['P','L','N','S','G','B','R'].indexOf(type); }
export function extractFeatures(state) {
  const f = new Float32Array(48);
  for (let square = 0; square < 81; square++) {
    const p = state.board[square];
    if (!p) continue;
    const owner = pieceOwner(p), sign = owner === 0 ? 1 : -1;
    const type = pieceType(p), k = materialIndex(type);
    if (k >= 0) {
      f[k] += sign;
      if (isPromoted(p)) f[7 + k] += sign;
      const row = rowOf(square), col = colOf(square);
      const advance = owner === 0 ? (8 - row) / 8 : row / 8;
      const center = 1 - (Math.abs(4 - row) + Math.abs(4 - col)) / 8;
      f[21 + k] += sign * advance;
      f[28 + k] += sign * Math.max(0, center);
      f[35 + k] += sign * Math.min(1.5, pseudoMovesFrom(state, square).length / 8);
    }
  }
  for (let side = 0; side < 2; side++) {
    const sign = side === 0 ? 1 : -1;
    for (let i = 0; i < 7; i++) f[14 + i] += sign * state.hands[side][['P','L','N','S','G','B','R'][i]];
    const king = findKing(state, side);
    if (king >= 0) {
      let pressure = 0;
      const kr = rowOf(king), kc = colOf(king);
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        if (!inside(kr + dr, kc + dc)) continue;
        if (isSquareAttacked(state, idx(kr + dr, kc + dc), 1 - side)) pressure++;
      }
      f[42 + side] = pressure / 8;
    }
  }
  f[44] = isInCheck(state, 0) ? 1 : 0;
  f[45] = isInCheck(state, 1) ? 1 : 0;
  f[46] = Math.min(1, state.ply / 100);
  f[47] = state.turn === 0 ? 0.15 : -0.15;
  return f;
}
export function moveToJapanese(move, stateBefore) {
  const side = stateBefore.turn;
  const to = (9 - colOf(move.to)) + '筋' + ['一','二','三','四','五','六','七','八','九'][rowOf(move.to)] + '段';
  if (move.drop) return PIECE_NAMES[move.drop] + '打 ' + to;
  const p = stateBefore.board[move.from], name = isPromoted(p) ? PROMOTED_NAMES[pieceType(p)] : PIECE_NAMES[pieceType(p)];
  return name + (move.promote ? '成' : '') + ' ' + to + (side === 0 ? '' : ' (後手)');
}
import {
  createInitialState, legalMoves, legalMovesFrom, applyMove, getGameStatus,
  pieceType, pieceOwner, isPromoted, PIECE_NAMES, PROMOTED_NAMES,
  directionLayout, arrowFor, rowOf, colOf, isInCheck, moveToJapanese
} from './shogi.js';
import { GpuShogiAI } from './gpu-ai.js';

const $ = selector => document.querySelector(selector);
const boardElement = $('#board');
const ai = new GpuShogiAI();
let state = createInitialState();
let selected = null;
let selectedMoves = [];
let history = [];
let strength = 'normal';
let manualMode = false;
let aiReady = false;
let aiThinking = false;
let hintEnabled = true;
let toastTimer = null;
let gameToken = 0;

const ranks = ['一','二','三','四','五','六','七','八','九'];

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}
function storeHistory() {
  history.push(state);
  if (history.length > 160) history.shift();
}
function resetGame() {
  gameToken++;
  aiThinking = false;
  state = createInitialState();
  history = [];
  selected = null;
  selectedMoves = [];
  closeResult();
  render();
}
function statusText() {
  if (state.result) return '対局終了';
  if (aiThinking) return 'AIが考えています…';
  return state.turn === 0 ? 'あなたの番です' : manualMode ? '後手の番です' : 'AIの番です';
}
function render() {
  renderBoard();
  renderHands();
  renderStatus();
  renderDirectionGuide();
  $('#undo').disabled = history.length === 0 || aiThinking;
  $('#newGame').disabled = aiThinking;
  $('#manualMode').classList.toggle('active', manualMode);
  $('#manualMode').textContent = manualMode ? '2人対局中' : '2人対局';
  $('#hintToggle').classList.toggle('active', hintEnabled);
  $('#hintToggle').textContent = hintEnabled ? 'ヒント表示' : 'ヒント非表示';
}
function renderStatus() {
  $('#turnText').textContent = statusText();
  $('#turnDot').className = 'turn-dot ' + (state.turn === 0 ? 'player' : 'opponent');
  $('#aiChip').textContent = aiReady ? 'GPU AI · 接続済み' : 'GPU AI · 未接続';
  $('#aiChip').classList.toggle('ready', aiReady);
  $('#thinkingText').textContent = aiThinking ? 'GPUで候補手を評価中' : aiReady ? 'ニューラル評価器 待機中' : '2人対局は利用できます';
  $('#boardCaption').textContent = state.turn === 0 ? 'あなた（先手）' : manualMode ? '後手' : 'AI（後手）';
  $('#checkNotice').textContent = isInCheck(state, state.turn) ? '王手！ 王様を守ろう' : '落ち着いて、次の一手を考えよう';
  $('#checkNotice').classList.toggle('danger', isInCheck(state, state.turn));
}
function renderBoard() {
  boardElement.innerHTML = '';
  const movesByTarget = new Map();
  for (const move of selectedMoves) {
    const list = movesByTarget.get(move.to) || [];
    list.push(move);
    movesByTarget.set(move.to, list);
  }
  const last = state.lastMove;
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    const square = r * 9 + c;
    const p = state.board[square];
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'square' + ((r + c) % 2 ? ' shade' : '');
    cell.dataset.square = String(square);
    cell.setAttribute('role', 'gridcell');
    cell.setAttribute('aria-label', (c + 1) + '筋 ' + ranks[r] + '段 ' + (p ? pieceLabel(p) : '空き'));
    if (selected === square) cell.classList.add('selected');
    if (last && (last.to === square || (!last.drop && last.from === square))) cell.classList.add('last-move');
    if (movesByTarget.has(square)) {
      cell.classList.add(p ? 'legal-capture' : 'legal-target');
      const arrow = document.createElement('span');
      arrow.className = 'target-arrow';
      arrow.textContent = selected !== null && typeof selected === 'number' ? arrowFor(r - rowOf(selected), c - colOf(selected)) : '●';
      cell.append(arrow);
    }
    if (p) {
      const pieceEl = document.createElement('span');
      pieceEl.className = 'piece' + (pieceOwner(p) === 1 ? ' gote' : ' sente') + (isPromoted(p) ? ' promoted' : '');
      pieceEl.textContent = pieceLabel(p);
      const badge = document.createElement('span');
      badge.className = 'piece-side';
      badge.textContent = pieceOwner(p) === 0 ? '▲' : '▽';
      pieceEl.append(badge);
      cell.append(pieceEl);
    }
    cell.addEventListener('click', () => onSquareTap(square));
    boardElement.append(cell);
  }
}
function pieceLabel(p) {
  const type = pieceType(p);
  return isPromoted(p) ? (PROMOTED_NAMES[type] || PIECE_NAMES[type]) : PIECE_NAMES[type];
}
function renderHands() {
  const hand = state.hands[state.turn];
  const container = $('#hands');
  container.innerHTML = '';
  const pieces = Object.entries(hand).filter(([, count]) => count > 0);
  if (!pieces.length) {
    const empty = document.createElement('span');
    empty.className = 'hand-empty';
    empty.textContent = '持ち駒はありません';
    container.append(empty);
    return;
  }
  for (const [type, count] of pieces) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hand-piece' + (selected?.drop === type ? ' selected' : '');
    button.innerHTML = '<span class="hand-kanji">' + PIECE_NAMES[type] + '</span><span class="hand-count">×' + count + '</span>';
    button.addEventListener('click', () => selectDrop(type));
    container.append(button);
  }
}
function renderDirectionGuide() {
  const guide = $('#directionGuide');
  if (selected === null || typeof selected !== 'number' || !state.board[selected]) {
    guide.innerHTML = '<span class="guide-placeholder">駒を選ぶと、進める方向がここに表示されます。</span>';
    $('#selectedName').textContent = '駒の動き';
    $('#selectedDescription').textContent = '盤の駒をタップしてみよう';
    return;
  }
  const p = state.board[selected];
  const side = pieceOwner(p);
  const cells = directionLayout(p, side);
  const grid = Array(25).fill('');
  for (const cell of cells) {
    const y = 2 + cell.dr, x = 2 + cell.dc;
    if (y >= 0 && y < 5 && x >= 0 && x < 5) grid[y * 5 + x] = cell.arrow + (cell.long ? '··' : '');
  }
  grid[12] = pieceLabel(p);
  guide.innerHTML = grid.map((value, i) => '<span class="guide-cell' + (value ? ' active' : '') + '" data-i="' + i + '">' + value + '</span>').join('');
  $('#selectedName').textContent = pieceLabel(p) + 'の動き';
  $('#selectedDescription').textContent = side === 0 ? '▲ 先手の向き（上）' : '▽ 後手の向き（下）';
}
function onSquareTap(square) {
  if (state.result || aiThinking || (!manualMode && state.turn === 1)) return;
  const p = state.board[square];
  if (selected !== null && typeof selected === 'object' && selected.drop) {
    const move = selectedMoves.find(m => m.to === square);
    if (move) { commitMove(move); return; }
    selected = null; selectedMoves = []; render(); return;
  }
  if (typeof selected === 'number') {
    const choices = selectedMoves.filter(m => m.to === square);
    if (choices.length) {
      if (choices.length > 1) showPromotionChoice(choices);
      else commitMove(choices[0]);
      return;
    }
  }
  if (p && pieceOwner(p) === state.turn) {
    selected = square;
    selectedMoves = legalMovesFrom(state, square);
    render();
    if (!selectedMoves.length) showToast('この駒は今、進めるマスがないよ');
    return;
  }
  selected = null;
  selectedMoves = [];
  render();
}
function selectDrop(type) {
  if (state.result || aiThinking || (!manualMode && state.turn === 1)) return;
  selected = { drop: type };
  selectedMoves = legalMoves(state).filter(m => m.drop === type);
  render();
  $('#selectedName').textContent = PIECE_NAMES[type] + 'を打つ';
  $('#selectedDescription').textContent = '緑のマスから置く場所を選ぼう';
}
function showPromotionChoice(choices) {
  const dialog = $('#promotionDialog');
  const promote = choices.find(m => m.promote);
  const normal = choices.find(m => !m.promote);
  $('#promoteYes').onclick = () => { dialog.close(); commitMove(promote); };
  $('#promoteNo').onclick = () => { dialog.close(); commitMove(normal); };
  dialog.showModal();
}
function commitMove(move) {
  storeHistory();
  const before = state;
  state = applyMove(state, move);
  selected = null;
  selectedMoves = [];
  const status = getGameStatus(state);
  if (status.over) {
    state.result = status;
    render();
    showResult(status);
    return;
  }
  $('#lastAction').textContent = moveToJapanese(move, before);
  render();
  if (state.turn === 1 && !manualMode) scheduleAI();
}
async function scheduleAI() {
  if (!aiReady || !state || state.result) return;
  const token = gameToken;
  const searchState = state;
  aiThinking = true;
  render();
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const started = performance.now();
  try {
    const answer = await ai.chooseMove(searchState, strength);
    if (token !== gameToken || state !== searchState) return;
    if (!answer) {
      aiThinking = false;
      const status = getGameStatus(state);
      state.result = status;
      showResult(status);
    } else {
      $('#lastAction').textContent = 'AIの候補 ' + answer.candidates + '手・評価局面 ' + answer.leaves + '件';
      aiThinking = false;
      commitMove(answer.move);
    }
    $('#aiElapsed').textContent = Math.round(performance.now() - started) + ' ms';
  } catch (error) {
    if (token !== gameToken) return;
    showToast('GPU AIを停止しました。2人対局に切り替えます: ' + error.message);
    aiThinking = false;
    aiReady = false;
    manualMode = true;
    render();
  }
}
function showResult(status) {
  const dialog = $('#resultDialog');
  $('#resultTitle').textContent = status.draw ? '引き分け！' : status.winner === 0 ? '先手の勝ち！' : '後手の勝ち！';
  $('#resultMessage').textContent = status.reason || '対局おつかれさま！';
  dialog.showModal();
}
function closeResult() { if ($('#resultDialog').open) $('#resultDialog').close(); }
function undo() {
  if (!history.length || aiThinking) return;
  state = history.pop();
  if (!manualMode && state.turn === 1 && history.length) state = history.pop();
  selected = null; selectedMoves = []; closeResult(); render();
}
function updateDifficulty(value) {
  strength = value;
  document.querySelectorAll('[data-strength]').forEach(button => button.classList.toggle('active', button.dataset.strength === value));
}
async function start() {
  render();
  $('#gpuMessage').textContent = 'GPUを確認しています…';
  try {
    const gpuName = await ai.initialize();
    aiReady = true;
    $('#gpuMessage').textContent = gpuName + ' でニューラル評価器を実行';
    showToast('GPU AIの準備ができました');
  } catch (error) {
    aiReady = false;
    manualMode = true;
    $('#gpuMessage').textContent = error.message;
    showToast('GPU AIは利用できません。2人対局に切り替えました。');
  }
  render();
}
$('#newGame').addEventListener('click', resetGame);
$('#undo').addEventListener('click', undo);
$('#manualMode').addEventListener('click', () => { manualMode = !manualMode; render(); });
$('#hintToggle').addEventListener('click', () => { hintEnabled = !hintEnabled; document.body.classList.toggle('hints-off', !hintEnabled); render(); });
$('#helpButton').addEventListener('click', () => $('#helpDialog').showModal());
$('#closeHelp').addEventListener('click', () => $('#helpDialog').close());
$('#closeResult').addEventListener('click', () => { closeResult(); resetGame(); });
$('#playAgain').addEventListener('click', () => { closeResult(); resetGame(); });
$('#closePromotion').addEventListener('click', () => $('#promotionDialog').close());
document.querySelectorAll('[data-strength]').forEach(button => button.addEventListener('click', () => updateDifficulty(button.dataset.strength)));
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
start();
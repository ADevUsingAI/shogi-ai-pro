import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, legalMoves, applyMove, isInCheck, directionLayout, piece, extractFeatures } from '../src/shogi.js';

test('initial setup has 40 pieces and 30 legal opening moves', () => {
  const state = createInitialState();
  assert.equal(state.board.filter(Boolean).length, 40);
  assert.equal(legalMoves(state).length, 30);
});
test('a pawn advances one square and turn changes', () => {
  const state = createInitialState();
  const move = legalMoves(state).find(m => m.from === 54 && m.to === 45);
  assert.ok(move);
  const next = applyMove(state, move);
  assert.equal(next.turn, 1);
  assert.equal(next.board[45], 'P0');
  assert.equal(next.board[54], null);
});
test('each side king is not in check at the start', () => {
  const state = createInitialState();
  assert.equal(isInCheck(state, 0), false);
  assert.equal(isInCheck(state, 1), false);
});
test('feature vector has 48 finite values', () => {
  const values = extractFeatures(createInitialState());
  assert.equal(values.length, 48);
  assert.ok([...values].every(Number.isFinite));
});
test('the knight guide includes two-forward jumps', () => {
  const guide = directionLayout(piece('N', 0), 0);
  assert.deepEqual(guide.map(x => [x.dr,x.dc]), [[-2,-1],[-2,1]]);
});
test('random legal play remains on-board and keeps both kings', () => {
  let state = createInitialState();
  for (let i = 0; i < 80; i++) {
    const moves = legalMoves(state);
    if (!moves.length) break;
    const move = moves[(i * 17 + 3) % moves.length];
    state = applyMove(state, move);
    assert.ok(state.board.some(p => p === 'K0'));
    assert.ok(state.board.some(p => p === 'K1'));
  }
});
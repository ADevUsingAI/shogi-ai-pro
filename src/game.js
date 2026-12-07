export const HUMAN = 0;
export const COMPUTER = 1;
export const ROWS = 4;
export const COLS = 3;

export const PIECES = ["chick", "hen", "elephant", "giraffe", "lion"];
export const EMOJI = {
  chick: "🐣",
  hen: "🐔",
  elephant: "🐘",
  giraffe: "🦒",
  lion: "🦁"
};
export const PIECE_VALUES = {
  chick: 100,
  hen: 420,
  elephant: 300,
  giraffe: 300,
  lion: 650
};
export const DIRECTIONS = {
  chick: [[-1, 0]],
  hen: [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1]],
  elephant: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
  giraffe: [[-1, 0], [1, 0], [0, -1], [0, 1]],
  lion: [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
};

const PIECE_CODES = Object.fromEntries(PIECES.map((piece, index) => [piece, String(index)]));

function inside(row, col) {
  return row >= 0 && row < ROWS && col >= 0 && col < COLS;
}

function sameMove(a, b) {
  if (a.drop !== undefined || b.drop !== undefined) {
    return a.drop !== undefined &&
      b.drop !== undefined &&
      a.type === b.type &&
      a.to[0] === b.to[0] &&
      a.to[1] === b.to[1];
  }
  return a.from?.[0] === b.from?.[0] &&
    a.from?.[1] === b.from?.[1] &&
    a.to[0] === b.to[0] &&
    a.to[1] === b.to[1];
}

export class Game {
  constructor() {
    this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    this.hands = [[], []];
    this.turn = HUMAN;
    this.winner = null;
    this.drawReason = null;
    this.positionHistory = new Map();

    this.board[0] = [
      { type: "giraffe", owner: COMPUTER },
      { type: "lion", owner: COMPUTER },
      { type: "elephant", owner: COMPUTER }
    ];
    this.board[1][1] = { type: "chick", owner: COMPUTER };
    this.board[2][1] = { type: "chick", owner: HUMAN };
    this.board[3] = [
      { type: "elephant", owner: HUMAN },
      { type: "lion", owner: HUMAN },
      { type: "giraffe", owner: HUMAN }
    ];
    this.resetHistory();
  }

  clone() {
    const copy = Object.create(Game.prototype);
    copy.board = this.board.map(row => row.map(piece => piece && { ...piece }));
    copy.hands = this.hands.map(hand => hand.slice());
    copy.turn = this.turn;
    copy.winner = this.winner;
    copy.drawReason = this.drawReason;
    copy.positionHistory = new Map(this.positionHistory);
    return copy;
  }

  setPosition(board, hands = [[], []], turn = HUMAN) {
    if (!Array.isArray(board) || board.length !== ROWS ||
        board.some(row => !Array.isArray(row) || row.length !== COLS)) {
      throw new TypeError("盤面は4段×3列で指定してください。");
    }
    if (!Array.isArray(hands) || hands.length !== 2 ||
        !hands.every(hand => Array.isArray(hand) && hand.every(type => PIECES.includes(type) && type !== "lion"))) {
      throw new TypeError("持ち駒の指定が正しくありません。");
    }
    if (turn !== HUMAN && turn !== COMPUTER) {
      throw new TypeError("手番が正しくありません。");
    }

    this.board = board.map(row => row.map(piece => {
      if (piece === null) return null;
      if (!piece || !PIECES.includes(piece.type) ||
          (piece.owner !== HUMAN && piece.owner !== COMPUTER)) {
        throw new TypeError("盤上の駒の指定が正しくありません。");
      }
      return { type: piece.type, owner: piece.owner };
    }));
    for (const side of [HUMAN, COMPUTER]) {
      const lions = this.board.flat().filter(piece => piece?.type === "lion" && piece.owner === side).length;
      if (lions !== 1) throw new TypeError("各プレイヤーのライオンは1枚必要です。");
    }
    this.hands = hands.map(hand => hand.slice());
    this.turn = turn;
    this.winner = null;
    this.drawReason = null;
    this.resetHistory();
    return this;
  }

  resetHistory() {
    this.positionHistory = new Map([[this.positionKey(), 1]]);
  }

  positionKey() {
    const boardKey = this.board.flat().map(piece =>
      piece ? String(piece.owner) + PIECE_CODES[piece.type] : ".."
    ).join("");
    const handKey = [HUMAN, COMPUTER].map(side =>
      PIECES.filter(type => type !== "lion")
        .map(type => this.hands[side].filter(piece => piece === type).length)
        .join(",")
    ).join("|");
    return boardKey + "/" + handKey + "/" + this.turn;
  }

  findLion(side) {
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const piece = this.board[row][col];
        if (piece?.type === "lion" && piece.owner === side) return { row, col };
      }
    }
    return null;
  }

  isAttacked(row, col, bySide) {
    for (let fromRow = 0; fromRow < ROWS; fromRow++) {
      for (let fromCol = 0; fromCol < COLS; fromCol++) {
        const piece = this.board[fromRow][fromCol];
        if (!piece || piece.owner !== bySide) continue;
        const direction = bySide === HUMAN ? 1 : -1;

        for (const [dy, dx] of DIRECTIONS[piece.type]) {
          if (fromRow + dy * direction === row &&
              fromCol + dx === col) {
            return true;
          }
        }
      }
    }
    return false;
  }

  isLionSafe(side) {
    const lion = this.findLion(side);
    return !!lion && !this.isAttacked(lion.row, lion.col, 1 - side);
  }

  isTerminal() {
    return this.winner !== null || this.drawReason !== null;
  }

  generatePseudoMoves(side) {
    const moves = [];

    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const piece = this.board[row][col];
        if (!piece || piece.owner !== side) continue;

        const forward = side === HUMAN ? 1 : -1;
        for (const [dy, dx] of DIRECTIONS[piece.type]) {
          const nextRow = row + dy * forward;
          const nextCol = col + dx;
          if (!inside(nextRow, nextCol)) continue;

          const target = this.board[nextRow][nextCol];
          if (!target || target.owner !== side) {
            moves.push({
              from: [row, col],
              to: [nextRow, nextCol]
            });
          }
        }
      }
    }

    // One equivalent drop move per piece type and square. The selected hand
    // copy is not semantically important when several identical pieces exist.
    const availableTypes = [...new Set(this.hands[side])];
    for (const type of availableTypes) {
      const handIndex = this.hands[side].indexOf(type);
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          if (this.board[row][col]) continue;

          if (type === "chick") {
            const lastRank = side === HUMAN ? 0 : ROWS - 1;
            if (row === lastRank) continue;

            const hasUnpromotedChickInFile = this.board.some(line =>
              line[col]?.owner === side && line[col]?.type === "chick"
            );
            if (hasUnpromotedChickInFile) continue;
          }

          moves.push({
            drop: handIndex,
            type,
            to: [row, col]
          });
        }
      }
    }

    return moves;
  }

  legalMoves(side = this.turn) {
    if (this.isTerminal()) return [];
    if (side !== HUMAN && side !== COMPUTER) return [];

    const candidates = this.generatePseudoMoves(side);
    const legal = [];

    for (const move of candidates) {
      const next = this.clone();
      next.turn = side;
      next.applyUnchecked(move);

      // Animal shogi does not allow a move that leaves one's own lion
      // immediately capturable. This also makes every successful Try safe.
      if (next.isLionSafe(side)) legal.push(move);
    }
    return legal;
  }

  applyUnchecked(move) {
    const side = this.turn;
    const [toRow, toCol] = move.to;
    if (!inside(toRow, toCol)) throw new Error("移動先が盤面の外です。");

    if (move.drop !== undefined) {
      const hand = this.hands[side];
      const type = move.type || hand[move.drop];
      let handIndex = move.drop;

      if (hand[handIndex] !== type) handIndex = hand.indexOf(type);
      if (handIndex < 0 || !type || type === "lion") {
        throw new Error("持ち駒の指定が正しくありません。");
      }
      if (this.board[toRow][toCol]) throw new Error("駒がある場所には打てません。");

      hand.splice(handIndex, 1);
      this.board[toRow][toCol] = { type, owner: side };
    } else {
      const [fromRow, fromCol] = move.from || [];
      if (!inside(fromRow, fromCol)) throw new Error("移動元が盤面の外です。");

      const piece = this.board[fromRow][fromCol];
      if (!piece || piece.owner !== side) throw new Error("移動元の駒がありません。");

      const captured = this.board[toRow][toCol];
      if (captured?.owner === side) throw new Error("自分の駒がある場所には移動できません。");

      if (captured?.type === "lion") {
        this.winner = side;
      } else if (captured) {
        this.hands[side].push(captured.type === "hen" ? "chick" : captured.type);
      }

      this.board[toRow][toCol] = piece;
      this.board[fromRow][fromCol] = null;

      const promotionRank = side === HUMAN ? 0 : ROWS - 1;
      if (piece.type === "chick" && toRow === promotionRank) {
        piece.type = "hen";
      }
    }

    this.turn = 1 - side;

    if (this.winner === null) {
      const lion = this.findLion(side);
      const tryRank = side === HUMAN ? 0 : ROWS - 1;
      if (lion && lion.row === tryRank && this.isLionSafe(side)) {
        this.winner = side;
      }
    }
  }

  applyGeneratedMove(move) {
    if (this.isTerminal()) throw new Error("対局は終了しています。");
    const movingSide = this.turn;

    this.applyUnchecked(move);

    if (this.isTerminal()) return this;

    const key = this.positionKey();
    const repetitions = (this.positionHistory.get(key) || 0) + 1;
    this.positionHistory.set(key, repetitions);

    if (repetitions >= 4) {
      this.drawReason = "同一局面が4回出現したため、千日手です。";
      return this;
    }

    if (this.legalMoves(this.turn).length === 0) {
      this.winner = movingSide;
    }
    return this;
  }

  move(requestedMove) {
    if (this.isTerminal()) throw new Error("対局は終了しています。");
    const legal = this.legalMoves();
    const move = legal.find(candidate => sameMove(candidate, requestedMove));
    if (!move) throw new Error("その手は指せません。別のマスを選んでください。");
    return this.applyGeneratedMove(move);
  }
}

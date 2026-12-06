import "./style.css";
// こどもしょうぎ AI — readable source
const $ = (selector) => document.querySelector(selector);
const HUMAN = 0;
const COMPUTER = 1;
const ROWS = 4;
const COLS = 3;
const PIECES = ["chick", "hen", "elephant", "giraffe", "lion"];
const EMOJI = { chick: "🐣", hen: "🐔", elephant: "🐘", giraffe: "🦒", lion: "🦁" };
const VALUE = { chick: 100, hen: 450, elephant: 300, giraffe: 300, lion: 10000 };
const DIRECTIONS = {
  chick: [[-1, 0]],
  elephant: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
  giraffe: [[-1, 0], [1, 0], [0, -1], [0, 1]],
  hen: [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1]],
  lion: [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
};

class Game {
  constructor() {
    this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    this.hands = [[], []];
    this.turn = HUMAN;
    this.winner = null;
    this.board[0] = [{ type: "giraffe", owner: COMPUTER }, { type: "lion", owner: COMPUTER }, { type: "elephant", owner: COMPUTER }];
    this.board[1][1] = { type: "chick", owner: COMPUTER };
    this.board[2][1] = { type: "chick", owner: HUMAN };
    this.board[3] = [{ type: "elephant", owner: HUMAN }, { type: "lion", owner: HUMAN }, { type: "giraffe", owner: HUMAN }];
  }

  clone() {
    const copy = Object.create(Game.prototype);
    copy.board = this.board.map(row => row.map(piece => piece && { ...piece }));
    copy.hands = this.hands.map(hand => hand.slice());
    copy.turn = this.turn;
    copy.winner = this.winner;
    return copy;
  }

  isAttacked(row, col, bySide) {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const piece = this.board[y][x];
        if (!piece || piece.owner !== bySide) continue;
        for (const [dy, dx] of DIRECTIONS[piece.type]) {
          const targetY = y + (bySide === HUMAN ? dy : -dy);
          const targetX = x + (bySide === HUMAN ? dx : -dx);
          if (targetY === row && targetX === col) return true;
        }
      }
    }
    return false;
  }

  legalMoves(side = this.turn) {
    if (this.winner !== null) return [];
    const moves = [];

    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const piece = this.board[row][col];
        if (!piece || piece.owner !== side) continue;
        for (const [dy, dx] of DIRECTIONS[piece.type]) {
          const nextRow = row + (side === HUMAN ? dy : -dy);
          const nextCol = col + (side === HUMAN ? dx : -dx);
          if (nextRow < 0 || nextRow >= ROWS || nextCol < 0 || nextCol >= COLS) continue;
          const target = this.board[nextRow][nextCol];
          if (!target || target.owner !== side) {
            moves.push({ from: [row, col], to: [nextRow, nextCol] });
          }
        }
      }
    }

    this.hands[side].forEach((type, handIndex) => {
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          if (this.board[row][col]) continue;
          if (type === "chick") {
            const lastRank = side === HUMAN ? 0 : ROWS - 1;
            const sameFileChick = this.board.some(line => line[col]?.owner === side && line[col]?.type === "chick");
            if (row === lastRank || sameFileChick) continue;
          }
          moves.push({ drop: handIndex, type, to: [row, col] });
        }
      }
    });

    return moves;
  }

  move(move) {
    if (this.winner !== null) throw new Error("対局は終了しています。");
    const side = this.turn;
    const [toRow, toCol] = move.to;

    if (move.drop !== undefined) {
      const hand = this.hands[side];
      if (!Number.isInteger(move.drop) || move.drop < 0 || move.drop >= hand.length) {
        throw new Error("持ち駒の指定が正しくありません。");
      }
      const type = hand.splice(move.drop, 1)[0];
      this.board[toRow][toCol] = { type, owner: side };
    } else {
      const [fromRow, fromCol] = move.from;
      const piece = this.board[fromRow][fromCol];
      if (!piece || piece.owner !== side) throw new Error("移動元の駒がありません。");
      const captured = this.board[toRow][toCol];

      if (captured) {
        if (captured.type === "lion") this.winner = side;
        this.hands[side].push(captured.type === "hen" ? "chick" : captured.type);
      }

      this.board[toRow][toCol] = piece;
      this.board[fromRow][fromCol] = null;

      const promotionRank = side === HUMAN ? 0 : ROWS - 1;
      if (piece.type === "chick" && toRow === promotionRank) piece.type = "hen";

      const lionGoal = side === HUMAN ? 0 : ROWS - 1;
      if (piece.type === "lion" && toRow === lionGoal && !this.isAttacked(toRow, toCol, 1 - side)) {
        this.winner = side;
      }
    }

    this.turn = 1 - side;
    if (this.winner === null && this.legalMoves(this.turn).length === 0) {
      this.winner = side;
    }
  }
}

// The output storage buffer is read_write. A read-only output buffer was the
// shader validation error that prevented the previous GPU engine from starting.
const WGSL = [
  "struct Params { count: u32, pad0: u32, pad1: u32, pad2: u32 };",
  "@group(0) @binding(0) var<storage, read> inputValues: array<f32>;",
  "@group(0) @binding(1) var<storage, read> inputWeights: array<f32>;",
  "@group(0) @binding(2) var<storage, read> hiddenBias: array<f32>;",
  "@group(0) @binding(3) var<storage, read> outputWeights: array<f32>;",
  "@group(0) @binding(4) var<storage, read_write> results: array<f32>;",
  "@group(0) @binding(5) var<uniform> params: Params;",
  "@compute @workgroup_size(32)",
  "fn main(@builtin(global_invocation_id) gid: vec3<u32>) {",
  "  let n = gid.x;",
  "  if (n >= params.count) { return; }",
  "  let base = n * 133u;",
  "  var hidden: array<f32, 22>;",
  "  for (var j = 0u; j < 22u; j = j + 1u) {",
  "    var value = hiddenBias[j];",
  "    for (var i = 0u; i < 133u; i = i + 1u) {",
  "      value = value + inputWeights[j * 133u + i] * inputValues[base + i];",
  "    }",
  "    hidden[j] = max(value, 0.0);",
  "  }",
  "  var score = 0.0;",
  "  for (var j = 0u; j < 22u; j = j + 1u) {",
  "    score = score + hidden[j] * outputWeights[j];",
  "  }",
  "  results[n] = score;",
  "}"
].join("\n");

function createNetworkWeights() {
  const inputWeights = new Float32Array(22 * 133);
  const hiddenBias = new Float32Array(22);
  const outputWeights = new Float32Array(22);

  // 10 board-material channels: five piece types × self/opponent.
  for (let typeIndex = 0; typeIndex < PIECES.length; typeIndex++) {
    for (let relativeOwner = 0; relativeOwner < 2; relativeOwner++) {
      const neuron = typeIndex * 2 + relativeOwner;
      for (let square = 0; square < 12; square++) {
        inputWeights[neuron * 133 + square * 10 + typeIndex * 2 + relativeOwner] = 1;
      }
      outputWeights[neuron] = (relativeOwner === 0 ? 1 : -1) * VALUE[PIECES[typeIndex]];
    }
  }

  // 10 hand-material channels.
  for (let relativeOwner = 0; relativeOwner < 2; relativeOwner++) {
    for (let typeIndex = 0; typeIndex < PIECES.length; typeIndex++) {
      const neuron = 10 + relativeOwner * 5 + typeIndex;
      inputWeights[neuron * 133 + 120 + relativeOwner * 5 + typeIndex] = 1;
      outputWeights[neuron] = (relativeOwner === 0 ? 1 : -1) * VALUE[PIECES[typeIndex]] * 0.9;
    }
  }

  // Lion progress toward the try square.
  inputWeights[20 * 133 + 131] = 1;
  outputWeights[20] = 180;
  inputWeights[21 * 133 + 132] = 1;
  outputWeights[21] = -180;

  return { inputWeights, hiddenBias, outputWeights };
}

function encodePosition(game, perspective) {
  const values = new Float32Array(133);
  let squareIndex = 0;

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const piece = game.board[row][col];
      if (piece) {
        const typeIndex = PIECES.indexOf(piece.type);
        const relativeOwner = piece.owner === perspective ? 0 : 1;
        values[squareIndex * 10 + typeIndex * 2 + relativeOwner] = 1;
      }
      squareIndex++;
    }
  }

  for (let relativeOwner = 0; relativeOwner < 2; relativeOwner++) {
    const owner = relativeOwner === 0 ? perspective : 1 - perspective;
    for (let typeIndex = 0; typeIndex < PIECES.length; typeIndex++) {
      const count = game.hands[owner].filter(type => type === PIECES[typeIndex]).length;
      values[120 + relativeOwner * 5 + typeIndex] = count / 3;
    }
  }

  const findLion = owner => {
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const piece = game.board[row][col];
        if (piece?.type === "lion" && piece.owner === owner) return row;
      }
    }
    return null;
  };

  const ownLionRow = findLion(perspective);
  const enemyLionRow = findLion(1 - perspective);
  values[131] = ownLionRow === null ? 0 : (perspective === HUMAN ? ROWS - 1 - ownLionRow : ownLionRow) / (ROWS - 1);
  values[132] = enemyLionRow === null ? 0 : (perspective === HUMAN ? enemyLionRow : ROWS - 1 - enemyLionRow) / (ROWS - 1);
  return values;
}

const GPUAI = {
  device: null,
  pipeline: null,
  weightBuffers: null,
  initPromise: null,
  message: "WebGPUを確認しています",
  lastError: "",
  get ready() {
    return !!this.device && !!this.pipeline && !!this.weightBuffers;
  },

  async init() {
    if (this.ready) return true;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      this.message = "WebGPU GPUアダプターを確認中";
      if (!globalThis.isSecureContext) {
        throw new Error("安全なHTTPS接続ではありません。GitHub PagesのHTTPS URLで開いてください。");
      }
      if (!navigator.gpu || typeof navigator.gpu.requestAdapter !== "function") {
        throw new Error("この実行環境ではnavigator.gpuがありません。Safariの通常ページでGPU診断を実行してください。");
      }
      if (!globalThis.GPUBufferUsage || !globalThis.GPUMapMode) {
        throw new Error("WebGPUのGPUBufferUsage / GPUMapModeが利用できません。");
      }

      let adapter = null;
      const adapterErrors = [];
      const attempts = [{ powerPreference: "low-power" }, undefined];
      for (const options of attempts) {
        try {
          adapter = options ? await navigator.gpu.requestAdapter(options) : await navigator.gpu.requestAdapter();
          if (adapter) break;
          adapterErrors.push(options ? "low-power: null" : "default: null");
        } catch (error) {
          adapterErrors.push((options ? "low-power: " : "default: ") + (error?.message || String(error)));
        }
      }
      if (!adapter) {
        throw new Error("GPUアダプターを取得できませんでした。" + (adapterErrors.length ? " (" + adapterErrors.join(" / ") + ")" : ""));
      }

      this.message = "GPUデバイスとシェーダーを準備中";
      const device = await adapter.requestDevice();
      this.device = device;
      device.addEventListener("uncapturederror", event => {
        this.lastError = event.error?.message || "GPUの未処理エラー";
        this.message = "GPUエラー: " + this.lastError;
        if (typeof UI !== "undefined") UI.status();
      });

      device.lost.then(info => {
        if (this.device !== device) return;
        this.device = null;
        this.pipeline = null;
        this.weightBuffers = null;
        this.message = "GPUデバイスが切断されました" + (info?.message ? ": " + info.message : "");
        if (typeof UI !== "undefined") UI.status();
      }).catch(() => {});

      const shaderModule = device.createShaderModule({ code: WGSL });
      if (typeof shaderModule.getCompilationInfo === "function") {
        const compilation = await shaderModule.getCompilationInfo();
        const errors = compilation.messages.filter(message => message.type === "error");
        if (errors.length) {
          throw new Error("WGSLシェーダー検証エラー: " + errors.map(error => error.message).join(" / "));
        }
      }

      const pipelineDescription = {
        layout: "auto",
        compute: { module: shaderModule, entryPoint: "main" }
      };

      device.pushErrorScope("validation");
      try {
        this.pipeline = typeof device.createComputePipelineAsync === "function"
          ? await device.createComputePipelineAsync(pipelineDescription)
          : device.createComputePipeline(pipelineDescription);
      } catch (error) {
        const validationError = await device.popErrorScope().catch(() => null);
        throw new Error("GPUパイプライン作成失敗: " + (validationError?.message || error?.message || String(error)));
      }
      const validationError = await device.popErrorScope();
      if (validationError) {
        throw new Error("GPUパイプライン検証エラー: " + validationError.message);
      }

      const network = createNetworkWeights();
      const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
      const makeBuffer = data => {
        const buffer = device.createBuffer({
          size: Math.max(4, Math.ceil(data.byteLength / 4) * 4),
          usage
        });
        device.queue.writeBuffer(buffer, 0, data);
        return buffer;
      };
      this.weightBuffers = {
        input: makeBuffer(network.inputWeights),
        bias: makeBuffer(network.hiddenBias),
        output: makeBuffer(network.outputWeights)
      };

      this.message = "GPU計算の自己テスト中";
      const check = await this.evaluate([new Game()], HUMAN);
      if (check.length !== 1 || !Number.isFinite(check[0])) {
        throw new Error("GPU計算の自己テストに失敗しました。");
      }
      this.message = "WebGPU接続・計算テスト成功";
      return true;
    })();

    try {
      return await this.initPromise;
    } catch (error) {
      this.lastError = error?.message || String(error);
      this.message = "WebGPU利用不可: " + this.lastError;
      this.dispose();
      throw error;
    } finally {
      this.initPromise = null;
    }
  },

  dispose() {
    const device = this.device;
    this.device = null;
    this.pipeline = null;
    this.weightBuffers = null;
    try { device?.destroy(); } catch {}
  },

  async evaluate(games, perspective) {
    if (!this.ready) throw new Error("GPUが初期化されていません。再接続してください。");
    if (!Array.isArray(games) || games.length === 0) return [];

    const device = this.device;
    const usage = GPUBufferUsage;
    const mapMode = GPUMapMode;
    const inputValues = new Float32Array(games.length * 133);
    games.forEach((game, index) => inputValues.set(encodePosition(game, perspective), index * 133));

    const byteLength = Math.max(4, games.length * 4);
    const temporary = [];
    let isMapped = false;

    const createBuffer = (size, flags, data) => {
      const buffer = device.createBuffer({ size: Math.max(4, Math.ceil(size / 4) * 4), usage: flags });
      temporary.push(buffer);
      if (data) device.queue.writeBuffer(buffer, 0, data);
      return buffer;
    };

    try {
      const inputBuffer = createBuffer(inputValues.byteLength, usage.STORAGE | usage.COPY_DST, inputValues);
      const outputBuffer = createBuffer(byteLength, usage.STORAGE | usage.COPY_SRC);
      const readBuffer = createBuffer(byteLength, usage.MAP_READ | usage.COPY_DST);
      const paramsBuffer = createBuffer(16, usage.UNIFORM | usage.COPY_DST, new Uint32Array([games.length, 0, 0, 0]));

      const bindGroup = device.createBindGroup({
        layout: this.pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: inputBuffer } },
          { binding: 1, resource: { buffer: this.weightBuffers.input } },
          { binding: 2, resource: { buffer: this.weightBuffers.bias } },
          { binding: 3, resource: { buffer: this.weightBuffers.output } },
          { binding: 4, resource: { buffer: outputBuffer } },
          { binding: 5, resource: { buffer: paramsBuffer } }
        ]
      });

      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.dispatchWorkgroups(Math.ceil(games.length / 32));
      pass.end();
      encoder.copyBufferToBuffer(outputBuffer, 0, readBuffer, 0, byteLength);
      device.queue.submit([encoder.finish()]);

      await readBuffer.mapAsync(mapMode.READ);
      isMapped = true;
      const scores = Array.from(new Float32Array(readBuffer.getMappedRange().slice(0)));
      readBuffer.unmap();
      isMapped = false;
      return scores;
    } finally {
      if (isMapped) {
        try { temporary.find(buffer => buffer.mapState === "mapped")?.unmap(); } catch {}
      }
      temporary.forEach(buffer => {
        try { buffer.destroy(); } catch {}
      });
    }
  },

  async bestMove(game, side, level, precision) {
    if (!this.ready) throw new Error("WebGPUが利用できません。再接続してください。");
    const legal = game.legalMoves(side);
    if (!legal.length) return null;

    const leafPositions = [];
    const groups = [];

    for (const move of legal) {
      const next = game.clone();
      next.move(move);

      if (next.winner === side) {
        groups.push({ move, fixedScore: 1000000 });
        continue;
      }
      if (next.winner === 1 - side) {
        groups.push({ move, fixedScore: -1000000 });
        continue;
      }

      if (level < 5) {
        const index = leafPositions.length;
        leafPositions.push(next);
        groups.push({ move, leafIndex: index });
        continue;
      }

      const replies = next.legalMoves();
      if (!replies.length) {
        groups.push({ move, fixedScore: 1000000 });
        continue;
      }

      const width = Math.max(1, Math.min(replies.length, Math.round(precision)));
      const replyIndexes = [];
      for (const reply of replies.slice(0, width)) {
        const afterReply = next.clone();
        afterReply.move(reply);
        replyIndexes.push(leafPositions.length);
        leafPositions.push(afterReply);
      }
      groups.push({ move, replyIndexes });
    }

    const scores = leafPositions.length ? await this.evaluate(leafPositions, side) : [];
    let chosen = null;
    let bestScore = -Infinity;

    for (const group of groups) {
      let score = group.fixedScore;
      if (score === undefined && group.leafIndex !== undefined) {
        const position = leafPositions[group.leafIndex];
        score = position.winner === side ? 1000000 :
          position.winner === 1 - side ? -1000000 : scores[group.leafIndex];
      } else if (score === undefined) {
        score = Math.min(...group.replyIndexes.map(index => {
          const position = leafPositions[index];
          if (position.winner === side) return 1000000;
          if (position.winner === 1 - side) return -1000000;
          return scores[index];
        }));
      }

      if (score > bestScore || (score === bestScore && Math.random() < 0.12)) {
        bestScore = score;
        chosen = group.move;
      }
    }
    return chosen;
  }
};

const UI = {
  game: new Game(),
  config: { level: 5, think: 2, inference: 30, manual: false, help: false, bg: "default", url: "" },
  selected: null,
  selectedHand: null,
  selectedOwner: HUMAN,
  legalTargets: [],
  drag: null,
  suppressNextClick: false,
  turnToken: 0,
  timer: null,
  gpuBusy: false,

  init() {
    try {
      const saved = JSON.parse(localStorage.getItem("komaCfg") || "{}");
      this.config = { ...this.config, ...saved };
    } catch {}
    this.bind();
    this.applySettings();
    this.updateBoardSize();
    this.draw();
    this.connectGPU();
    window.addEventListener("resize", () => this.updateBoardSize());
    window.visualViewport?.addEventListener("resize", () => this.updateBoardSize());
  },

  bind() {
    ["level", "think", "inference"].forEach(key => {
      $("#inp-" + key).addEventListener("input", event => {
        this.config[key] = Number(event.target.value);
        $("#val-" + key).textContent = event.target.value;
      });
    });

    $("#btn-open-settings").addEventListener("click", () => { $("#settings-modal").style.display = "flex"; });
    $("#btn-close-settings").addEventListener("click", () => { $("#settings-modal").style.display = "none"; });
    $("#btn-save-settings").addEventListener("click", () => {
      this.saveSettings();
      $("#settings-modal").style.display = "none";
      this.status();
      if (!this.config.manual && this.game.turn === COMPUTER) this.aiTurn();
    });
    $("#btn-restart").addEventListener("click", () => {
      this.saveSettings();
      $("#settings-modal").style.display = "none";
      this.reset();
    });
    $("#btn-play-again").addEventListener("click", () => this.reset());

    $("#chk-manual").addEventListener("change", event => {
      this.config.manual = event.target.checked;
      this.turnToken++;
      if (this.config.manual) {
        this.config.help = false;
        $("#chk-aihelp").checked = false;
        $("#btn-ai-help").style.display = "none";
      } else {
        $("#btn-ai-help").style.display = this.config.help ? "flex" : "none";
        if (this.game.turn === COMPUTER) this.aiTurn();
      }
      $("#chk-aihelp").disabled = this.config.manual;
      this.status();
    });
    $("#chk-aihelp").addEventListener("change", event => {
      this.config.help = event.target.checked;
      $("#btn-ai-help").style.display = this.config.help && !this.config.manual ? "flex" : "none";
    });

    $("#sel-bg-type").addEventListener("change", event => {
      this.config.bg = event.target.value;
      $("#inp-bg-url").style.display = this.config.bg === "custom" ? "block" : "none";
      this.applyBackground();
    });
    $("#inp-bg-url").addEventListener("input", event => {
      this.config.url = event.target.value;
      this.applyBackground();
    });
    $("#btn-ai-help").addEventListener("click", () => this.showHint());
    $("#btn-gpu-retry").addEventListener("click", () => this.retryGPU());

    ["board", "player-hand", "enemy-hand"].forEach(id => {
      $("#" + id).addEventListener("pointerdown", event => this.pointerDown(event));
    });
    document.addEventListener("pointermove", event => this.pointerMove(event), { passive: false });
    document.addEventListener("pointerup", event => this.pointerUp(event));
    document.addEventListener("pointercancel", event => this.pointerUp(event));

    $("#board").addEventListener("click", event => this.boardClick(event));
    $("#player-hand").addEventListener("click", event => this.handClick(event, HUMAN));
    $("#enemy-hand").addEventListener("click", event => this.handClick(event, COMPUTER));

    $("#settings-modal").addEventListener("click", event => {
      if (event.target.id === "settings-modal") event.currentTarget.style.display = "none";
    });
  },

  saveSettings() {
    try { localStorage.setItem("komaCfg", JSON.stringify(this.config)); } catch {}
  },

  applySettings() {
    for (const key of ["level", "think", "inference"]) {
      $("#inp-" + key).value = this.config[key];
      $("#val-" + key).textContent = this.config[key];
    }
    $("#chk-manual").checked = this.config.manual;
    $("#chk-aihelp").checked = this.config.help;
    $("#chk-aihelp").disabled = this.config.manual;
    $("#sel-bg-type").value = this.config.bg;
    $("#inp-bg-url").value = this.config.url;
    $("#inp-bg-url").style.display = this.config.bg === "custom" ? "block" : "none";
    $("#btn-ai-help").style.display = this.config.help && !this.config.manual ? "flex" : "none";
    this.applyBackground();
  },

  applyBackground() {
    const images = {
      fuji: "photo-1490806843957-31f4c9a91c65",
      sakura: "photo-1522383225653-ed111181a951",
      kyoto: "photo-1493976040374-85c8e12f0c0e",
      himeji: "photo-1555461159-fb92eb29b319",
      shrine: "photo-1516483638261-f40af5ff2411",
      bamboo: "photo-1576485290814-1c72aa4bbb8e",
      autumn: "photo-1507005470077-22f360e22709",
      garden: "photo-1493780474015-ba834fd0ce2f",
      tatami: "photo-1615112111108-72b2dc0125c5"
    };
    let url = "";
    if (this.config.bg === "custom" && /^https:\/\//i.test(this.config.url)) {
      url = this.config.url;
    } else if (images[this.config.bg]) {
      url = "https://images.unsplash.com/" + images[this.config.bg] + "?auto=format&fit=crop&w=900&q=80";
    } else if (this.config.bg === "ukiyoe") {
      url = "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Great_Wave_off_Kanagawa2.jpg/800px-Great_Wave_off_Kanagawa2.jpg";
    }
    $("#board").style.backgroundImage = url ? "url('" + url.replace(/'/g, "%27") + "')" : "none";
  },

  updateBoardSize() {
    const height = window.visualViewport?.height || window.innerHeight;
    const width = window.innerWidth;
    const size = Math.max(35, Math.min((height - 140) / 7.2, (Math.min(width, 600) - 20) / 3.45, 85));
    document.documentElement.style.setProperty("--piece-size", Math.floor(size) + "px");
  },

  async connectGPU() {
    this.gpuBusy = true;
    this.status();
    try {
      await GPUAI.init();
      this.status();
      if (!this.config.manual && this.game.turn === COMPUTER) this.aiTurn();
    } catch (error) {
      this.status();
      this.toast("WebGPUを初期化できません: " + (error?.message || String(error)));
    } finally {
      this.gpuBusy = false;
      this.status();
    }
  },

  async retryGPU() {
    const button = $("#btn-gpu-retry");
    button.disabled = true;
    button.textContent = "接続中…";
    this.gpuBusy = true;
    this.status();
    try {
      await GPUAI.init();
      this.toast("GPU計算テストに成功しました。AIを利用できます。");
      if (!this.config.manual && this.game.turn === COMPUTER) this.aiTurn();
    } catch (error) {
      this.toast("再接続できません: " + (error?.message || String(error)));
    } finally {
      this.gpuBusy = false;
      button.disabled = false;
      button.textContent = "GPU再接続";
      this.status();
    }
  },

  reset() {
    this.turnToken++;
    this.game = new Game();
    this.selected = null;
    this.selectedHand = null;
    this.legalTargets = [];
    this.drag?.ghost?.remove();
    this.drag = null;
    $("#result-overlay").style.display = "none";
    this.draw();
    if (!this.config.manual && this.game.turn === COMPUTER) this.aiTurn();
  },

  draw() {
    this.drawBoard();
    this.drawHands();
    this.status();
  },

  createPieceElement(piece) {
    const element = document.createElement("div");
    element.className = "piece" + (piece.owner === COMPUTER ? " enemy" : "");
    element.textContent = EMOJI[piece.type];
    element.dataset.owner = String(piece.owner);
    element.dataset.type = piece.type;
    for (const [dy, dx] of DIRECTIONS[piece.type]) {
      const dot = document.createElement("i");
      dot.className = "move-dot " + ({
        "-1,0": "md-n", "1,0": "md-s", "0,1": "md-e", "0,-1": "md-w",
        "-1,1": "md-ne", "-1,-1": "md-nw", "1,1": "md-se", "1,-1": "md-sw"
      }[dy + "," + dx]);
      element.append(dot);
    }
    return element;
  },

  drawBoard() {
    const board = $("#board");
    board.replaceChildren();
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const cell = document.createElement("div");
        cell.className = "cell";
        cell.dataset.row = String(row);
        cell.dataset.col = String(col);

        const piece = this.game.board[row][col];
        if (piece) {
          const element = this.createPieceElement(piece);
          if (this.selected?.[0] === row && this.selected?.[1] === col) element.classList.add("chosen");
          cell.append(element);
        }
        if (this.legalTargets.some(move => move.to[0] === row && move.to[1] === col)) {
          const marker = document.createElement("span");
          marker.className = piece ? "highlight-capture" : "highlight-move";
          marker.textContent = piece ? "×" : "•";
          cell.append(marker);
        }
        board.append(cell);
      }
    }
  },

  drawHands() {
    for (const [id, side] of [["player-hand", HUMAN], ["enemy-hand", COMPUTER]]) {
      const container = $("#" + id);
      container.replaceChildren();
      this.game.hands[side].forEach((type, index) => {
        const element = this.createPieceElement({ type, owner: side });
        element.dataset.index = String(index);
        if (this.selectedHand === index && this.selectedOwner === side) element.classList.add("chosen");
        container.append(element);
      });
    }
  },

  selectBoardPiece(row, col) {
    const piece = this.game.board[row][col];
    if (!piece || piece.owner !== this.game.turn || this.game.winner !== null) return;
    if (!this.config.manual && piece.owner === COMPUTER) return;
    this.selected = [row, col];
    this.selectedHand = null;
    this.legalTargets = this.game.legalMoves().filter(move => move.from?.[0] === row && move.from?.[1] === col);
    this.draw();
  },

  selectHandPiece(index, side) {
    if (side !== this.game.turn || this.game.winner !== null) return;
    if (!this.config.manual && side !== HUMAN) return;
    if (!Number.isInteger(index) || index < 0 || index >= this.game.hands[side].length) return;
    this.selected = null;
    this.selectedHand = index;
    this.selectedOwner = side;
    this.legalTargets = this.game.legalMoves().filter(move => move.drop === index);
    this.draw();
  },

  clearSelection() {
    this.selected = null;
    this.selectedHand = null;
    this.legalTargets = [];
    this.draw();
  },

  consumeSuppressedClick() {
    if (!this.suppressNextClick) return false;
    this.suppressNextClick = false;
    return true;
  },

  boardClick(event) {
    if (this.consumeSuppressedClick()) return;
    const cell = event.target.closest(".cell");
    if (!cell || this.game.winner !== null || this.drag) return;
    const row = Number(cell.dataset.row);
    const col = Number(cell.dataset.col);
    const move = this.legalTargets.find(candidate => candidate.to[0] === row && candidate.to[1] === col);
    if (move) {
      this.play(move);
      return;
    }
    const piece = this.game.board[row][col];
    if (piece?.owner === this.game.turn && (this.config.manual || this.game.turn === HUMAN)) {
      this.selectBoardPiece(row, col);
    } else if (this.selected || this.selectedHand !== null) {
      this.clearSelection();
    }
  },

  handClick(event, side) {
    if (this.consumeSuppressedClick()) return;
    const piece = event.target.closest(".piece");
    if (!piece || this.drag) return;
    this.selectHandPiece(Number(piece.dataset.index), side);
  },

  pointerDown(event) {
    const pieceElement = event.target.closest(".piece");
    if (!pieceElement || this.drag) return;
    const side = Number(pieceElement.dataset.owner);
    if (side !== this.game.turn || (!this.config.manual && side === COMPUTER) || this.game.winner !== null) return;

    const cell = pieceElement.closest(".cell");
    const from = cell
      ? [Number(cell.dataset.row), Number(cell.dataset.col)]
      : Number(pieceElement.dataset.index);

    const ghost = pieceElement.cloneNode(true);
    const rect = pieceElement.getBoundingClientRect();
    ghost.id = "drag-ghost";
    ghost.style.width = rect.width + "px";
    ghost.style.height = rect.height + "px";
    document.body.append(ghost);

    this.drag = { from, side, isDrop: !cell, ghost };
    if (cell) this.selectBoardPiece(from[0], from[1]);
    else this.selectHandPiece(from, side);
    this.pointerMove(event);
    event.preventDefault();
  },

  pointerMove(event) {
    if (!this.drag) return;
    event.preventDefault();
    this.drag.ghost.style.left = event.clientX + "px";
    this.drag.ghost.style.top = event.clientY + "px";
  },

  pointerUp(event) {
    if (!this.drag) return;
    const drag = this.drag;
    this.drag = null;
    drag.ghost.remove();

    const targetCell = document.elementFromPoint(event.clientX, event.clientY)?.closest(".cell");
    if (!targetCell) return;

    const row = Number(targetCell.dataset.row);
    const col = Number(targetCell.dataset.col);
    const move = this.legalTargets.find(candidate =>
      candidate.to[0] === row &&
      candidate.to[1] === col &&
      (drag.isDrop
        ? candidate.drop === drag.from
        : candidate.from?.[0] === drag.from[0] && candidate.from?.[1] === drag.from[1])
    );
    if (move) {
      this.suppressNextClick = true;
      window.setTimeout(() => { this.suppressNextClick = false; }, 400);
      this.play(move);
    }
  },

  play(move) {
    if (this.game.winner !== null) return;
    this.turnToken++;
    try {
      this.game.move(move);
    } catch (error) {
      this.toast(error?.message || String(error));
      return;
    }

    this.selected = null;
    this.selectedHand = null;
    this.legalTargets = [];
    this.draw();

    if (this.game.winner !== null) {
      this.finish();
      return;
    }
    if (!this.config.manual && this.game.turn === COMPUTER) this.aiTurn();
  },

  async aiTurn() {
    if (this.config.manual || this.game.turn !== COMPUTER || this.game.winner !== null) return;
    if (!GPUAI.ready) {
      this.status();
      this.toast("AIの番です。GPU再接続を押してWebGPUを起動してください。");
      return;
    }

    const token = this.turnToken;
    this.gpuBusy = true;
    this.status();
    try {
      const delay = Math.max(0, Number(this.config.think) || 0) * 160;
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      if (token !== this.turnToken || this.config.manual || this.game.turn !== COMPUTER) return;

      const move = await GPUAI.bestMove(
        this.game,
        COMPUTER,
        Number(this.config.level),
        Number(this.config.inference)
      );
      if (token === this.turnToken && move && !this.config.manual && this.game.turn === COMPUTER) {
        this.play(move);
      }
    } catch (error) {
      GPUAI.message = "GPU推論エラー: " + (error?.message || String(error));
      this.toast(GPUAI.message);
    } finally {
      this.gpuBusy = false;
      this.status();
    }
  },

  async showHint() {
    if (!GPUAI.ready) {
      this.toast("WebGPUの接続が必要です。上部のGPU再接続を押してください。");
      return;
    }
    if (this.game.winner !== null || (!this.config.manual && this.game.turn !== HUMAN)) return;
    try {
      const move = await GPUAI.bestMove(this.game, this.game.turn, this.config.level, this.config.inference);
      if (!move) {
        this.toast("合法手がありません。");
        return;
      }
      const [row, col] = move.to;
      const destination = (ROWS - row) + "段目・" + (col + 1) + "筋";
      const description = move.drop !== undefined
        ? EMOJI[move.type] + "を持ち駒から " + destination + " に打つ"
        : EMOJI[this.game.board[move.from[0]][move.from[1]].type] + "を " + destination + " に動かす";
      this.toast("💡 GPU AIのヒント: " + description);
    } catch (error) {
      this.toast("ヒントを計算できません: " + (error?.message || String(error)));
    }
  },

  finish() {
    const humanWon = this.game.winner === HUMAN;
    $("#result-title").textContent = humanWon ? "🎉 勝利！" : "🎉 対局終了";
    $("#result-desc").textContent = this.config.manual
      ? (humanWon ? "下側の勝ち！" : "上側の勝ち！")
      : (humanWon ? "ライオンをつかまえたよ！" : "AIの勝ちです。もう一度挑戦しよう！");
    $("#result-overlay").style.display = "flex";
    this.status();
  },

  status() {
    const status = $("#status-text");
    const gpuState = $("#gpu-state");
    const retry = $("#btn-gpu-retry");
    if (this.game.winner !== null) {
      status.textContent = "対局終了";
    } else if (!this.config.manual && this.game.turn === COMPUTER) {
      status.textContent = GPUAI.ready ? "AIが考えています" : "AIの番 — GPU接続が必要です";
    } else {
      status.textContent = this.config.manual && this.game.turn === COMPUTER ? "相手の番です" : "あなたの番です";
    }

    gpuState.textContent = GPUAI.message;
    gpuState.classList.toggle("gpu-ready", GPUAI.ready);
    gpuState.classList.toggle("gpu-error", !GPUAI.ready && GPUAI.message.startsWith("WebGPU利用不可"));
    retry.hidden = GPUAI.ready;
    retry.disabled = this.gpuBusy;
    $("#thinking-ui").classList.toggle("active", this.gpuBusy && !this.config.manual);
    $("#btn-ai-help").style.display = this.config.help && !this.config.manual ? "flex" : "none";
  },

  toast(message) {
    const element = $("#toast-message");
    element.textContent = message;
    element.classList.add("show");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => element.classList.remove("show"), 4800);
  }
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => UI.init(), { once: true });
} else {
  UI.init();
}

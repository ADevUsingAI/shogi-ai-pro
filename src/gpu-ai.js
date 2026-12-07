import {
  Game,
  HUMAN,
  COMPUTER,
  ROWS,
  COLS,
  PIECES,
  PIECE_VALUES
} from "./game.js";

export const INPUT_COUNT = 133;
export const HIDDEN_COUNT = 53;
export const MAX_GPU_BATCH = 256;
export const MAX_SEARCH_LEAVES = 4096;

function withTimeout(promise, message, milliseconds = 15000) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), milliseconds);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
}

export const WGSL = [
  "struct Params { count: u32, pad0: u32, pad1: u32, pad2: u32 };",
  "@group(0) @binding(0) var<storage, read> inputValues: array<f32>;",
  "@group(0) @binding(1) var<storage, read> hiddenBias: array<f32>;",
  "@group(0) @binding(2) var<storage, read> outputWeights: array<f32>;",
  "@group(0) @binding(3) var<storage, read_write> results: array<f32>;",
  "@group(0) @binding(4) var<uniform> params: Params;",
  "@compute @workgroup_size(64)",
  "fn main(@builtin(global_invocation_id) gid: vec3<u32>) {",
  "  let item = gid.x;",
  "  if (item >= params.count) { return; }",
  "  let inputBase = item * 133u;",
  "  var score = 0.0;",
  "  for (var neuron = 0u; neuron < 53u; neuron = neuron + 1u) {",
  "    var sum = hiddenBias[neuron];",
  "    if (neuron < 40u) {",
  "      let channel = neuron / 4u;",
  "      let typeIndex = channel / 2u;",
  "      let relativeOwner = channel % 2u;",
  "      let rank = neuron % 4u;",
  "      for (var col = 0u; col < 3u; col = col + 1u) {",
  "        let feature = (rank * 3u + col) * 10u + typeIndex * 2u + relativeOwner;",
  "        sum = sum + inputValues[inputBase + feature];",
  "      }",
  "    } else if (neuron < 50u) {",
  "      sum = sum + inputValues[inputBase + 120u + neuron - 40u];",
  "    } else {",
  "      sum = sum + inputValues[inputBase + 130u + neuron - 50u];",
  "    }",
  "    score = score + max(sum, 0.0) * outputWeights[neuron];",
  "  }",
  "  results[item] = score;",
  "}"
].join(\"\\n\");

const POSITION_BONUS = {
  chick: [0, 45, 95, 155],
  hen: [0, 15, 30, 50],
  elephant: [0, 8, 16, 26],
  giraffe: [0, 10, 22, 34],
  lion: [0, 55, 125, 220]
};

export function createNetworkWeights() {
  const inputWeights = new Float32Array(HIDDEN_COUNT * INPUT_COUNT);
  const hiddenBias = new Float32Array(HIDDEN_COUNT);
  const outputWeights = new Float32Array(HIDDEN_COUNT);

  // Piece-square channels: type × relative owner × rank from that owner's side.
  for (let typeIndex = 0; typeIndex < PIECES.length; typeIndex++) {
    const type = PIECES[typeIndex];
    for (let relativeOwner = 0; relativeOwner < 2; relativeOwner++) {
      const sign = relativeOwner === 0 ? 1 : -1;
      for (let orientedRank = 0; orientedRank < ROWS; orientedRank++) {
        const neuron = (typeIndex * 2 + relativeOwner) * ROWS + orientedRank;
        outputWeights[neuron] =
          sign * (PIECE_VALUES[type] + POSITION_BONUS[type][orientedRank]);

        for (let col = 0; col < COLS; col++) {
          const square = orientedRank * COLS + col;
          const feature = square * 10 + typeIndex * 2 + relativeOwner;
          inputWeights[neuron * INPUT_COUNT + feature] = 1;
        }
      }
    }
  }

  // Hand-material channels.
  for (let relativeOwner = 0; relativeOwner < 2; relativeOwner++) {
    const sign = relativeOwner === 0 ? 1 : -1;
    for (let typeIndex = 0; typeIndex < PIECES.length; typeIndex++) {
      const type = PIECES[typeIndex];
      if (type === "lion") continue;
      const neuron = 40 + relativeOwner * 5 + typeIndex;
      const feature = 120 + relativeOwner * 5 + typeIndex;
      inputWeights[neuron * INPUT_COUNT + feature] = 1;
      outputWeights[neuron] = sign * PIECE_VALUES[type] * 0.9;
    }
  }

  // Lion progress and relative legal mobility.
  inputWeights[50 * INPUT_COUNT + 130] = 1;
  outputWeights[50] = 260;
  inputWeights[51 * INPUT_COUNT + 131] = 1;
  outputWeights[51] = -260;
  inputWeights[52 * INPUT_COUNT + 132] = 1;
  outputWeights[52] = 90;

  return { inputWeights, hiddenBias, outputWeights };
}

export function encodePosition(game, perspective) {
  const features = new Float32Array(INPUT_COUNT);

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const piece = game.board[row][col];
      if (!piece) continue;
      const typeIndex = PIECES.indexOf(piece.type);
      if (typeIndex < 0) continue;

      const relativeOwner = piece.owner === perspective ? 0 : 1;
      const orientedRank = piece.owner === HUMAN ? ROWS - 1 - row : row;
      const feature = (orientedRank * COLS + col) * 10 +
        typeIndex * 2 + relativeOwner;
      features[feature] = 1;
    }
  }

  for (let relativeOwner = 0; relativeOwner < 2; relativeOwner++) {
    const owner = relativeOwner === 0 ? perspective : 1 - perspective;
    for (let typeIndex = 0; typeIndex < PIECES.length; typeIndex++) {
      const type = PIECES[typeIndex];
      features[120 + relativeOwner * 5 + typeIndex] =
        game.hands[owner].filter(piece => piece === type).length / 3;
    }
  }

  const ownLion = game.findLion(perspective);
  const enemyLion = game.findLion(1 - perspective);

  if (ownLion) {
    features[130] = ownLion.row /
      (ROWS - 1) * (perspective === HUMAN ? -1 : 1) +
      (perspective === HUMAN ? 1 : 0);
  }
  if (enemyLion) {
    features[131] = enemyLion.row /
      (ROWS - 1) * (perspective === HUMAN ? 1 : -1) +
      (perspective === HUMAN ? 0 : 1);
  }

  const ownMobility = game.legalMoves(perspective).length;
  const enemyMobility = game.legalMoves(1 - perspective).length;
  features[132] = Math.max(-1, Math.min(1, (ownMobility - enemyMobility) / 24));

  return features;
}

export function cpuReferenceScore(game, perspective, network = createNetworkWeights()) {
  const features = encodePosition(game, perspective);
  let score = 0;

  for (let neuron = 0; neuron < HIDDEN_COUNT; neuron++) {
    let sum = network.hiddenBias[neuron];
    const base = neuron * INPUT_COUNT;
    for (let feature = 0; feature < INPUT_COUNT; feature++) {
      sum += network.inputWeights[base + feature] * features[feature];
    }
    score += Math.max(0, sum) * network.outputWeights[neuron];
  }
  return score;
}

function scoreOutcome(game, side) {
  if (game.winner === side) return 1000000;
  if (game.winner === 1 - side) return -1000000;
  if (game.drawReason) return 0;
  return null;
}

function moveOrderScore(game, move, side) {
  let score = 0;
  const [toRow, toCol] = move.to;
  const target = game.board[toRow][toCol];

  if (target) score += (PIECE_VALUES[target.type] || 0) * 12;

  if (move.drop !== undefined) {
    score += 10;
    if (move.type === "chick") score += 5;
  } else {
    const [fromRow, fromCol] = move.from;
    const piece = game.board[fromRow][fromCol];
    if (piece?.type === "chick" && toRow === (side === HUMAN ? 0 : ROWS - 1)) {
      score += 900;
    }
    if (piece?.type === "lion") {
      score += side === HUMAN ? (ROWS - 1 - toRow) * 22 : toRow * 22;
    }
  }
  return score;
}

function orderedMoves(game, moves, side) {
  return moves
    .map((move, index) => ({ move, index, score: moveOrderScore(game, move, side) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(item => item.move);
}

class GPUAIEngine {
  constructor() {
    this.device = null;
    this.adapterInfo = null;
    this.pipeline = null;
    this.weightBuffers = null;
    this.initPromise = null;
    this.evalQueue = Promise.resolve();
    this.message = "WebGPUを確認しています";
    this.lastError = "";
    this.lost = false;
  }

  get ready() {
    return !!this.device && !!this.pipeline && !!this.weightBuffers && !this.lost;
  }

  async init(onProgress = null) {
    if (this.ready) return true;
    if (this.initPromise) return this.initPromise;

    const progress = message => {
      this.message = message;
      try { onProgress?.(message); } catch {}
    };

    this.initPromise = (async () => {
      if (!globalThis.isSecureContext) {
        throw new Error("HTTPSで開いてください。WebGPUは安全な接続でのみ利用できます。");
      }
      if (!navigator.gpu || typeof navigator.gpu.requestAdapter !== "function") {
        throw new Error("このブラウザーではWebGPU APIが利用できません。対応OSのSafariで開いてください。");
      }
      if (!globalThis.GPUBufferUsage || !globalThis.GPUMapMode) {
        throw new Error("WebGPUのバッファ定数が利用できません。ブラウザーを更新してください。");
      }

      progress("GPUアダプターを取得しています");
      let adapter = null;
      const attempts = [
        { options: { powerPreference: "low-power" }, label: "省電力GPU" },
        { options: undefined, label: "標準GPU" }
      ];
      const adapterErrors = [];

      for (const attempt of attempts) {
        try {
          const request = attempt.options
            ? navigator.gpu.requestAdapter(attempt.options)
            : navigator.gpu.requestAdapter();
          adapter = await withTimeout(request, "GPUアダプター取得がタイムアウトしました。Safariを再読み込みして再試行してください。", 12000);
          if (adapter) break;
          adapterErrors.push(attempt.label + ": アダプターなし");
        } catch (error) {
          adapterErrors.push(attempt.label + ": " + (error?.message || String(error)));
        }
      }
      if (!adapter) {
        throw new Error("GPUアダプターを取得できませんでした。" +
          (adapterErrors.length ? " (" + adapterErrors.join(" / ") + ")" : ""));
      }

      this.adapterInfo = adapter.info || null;
      progress("GPUデバイスを作成しています");
      const device = await withTimeout(
        adapter.requestDevice(),
        "GPUデバイスの作成がタイムアウトしました。Safariを再読み込みして再試行してください。",
        15000
      );
      this.device = device;
      this.lost = false;

      device.addEventListener("uncapturederror", event => {
        this.lastError = event.error?.message || "未処理のGPUエラー";
        this.message = "GPUエラー: " + this.lastError;
        if (globalThis.window) window.dispatchEvent(new Event("gpu-ai-state"));
      });

      device.lost.then(info => {
        if (this.device !== device) return;
        this.device = null;
        this.pipeline = null;
        this.weightBuffers = null;
        this.lost = true;
        this.lastError = info?.message || "GPUデバイスが切断されました";
        this.message = "GPU切断: " + this.lastError +
          "。再接続できない場合はページを再読み込みしてください。";
        if (globalThis.window) window.dispatchEvent(new Event("gpu-ai-state"));
      }).catch(() => {});

      progress("WGSLシェーダーを検証しています");
      const shaderModule = device.createShaderModule({ code: WGSL });
      if (typeof shaderModule.getCompilationInfo === "function") {
        const compilation = await withTimeout(
          shaderModule.getCompilationInfo(),
          "WGSLシェーダー検証がタイムアウトしました。",
          15000
        );
        const errors = compilation.messages.filter(message => message.type === "error");
        if (errors.length) {
          throw new Error("WGSL検証エラー: " + errors.map(error => error.message).join(" / "));
        }
      }

      progress("GPU Compute Pipelineを作成しています");
      const description = {
        layout: "auto",
        compute: { module: shaderModule, entryPoint: "main" }
      };

      device.pushErrorScope("validation");
      let pipeline;
      try {
        pipeline = typeof device.createComputePipelineAsync === "function"
          ? await withTimeout(
              device.createComputePipelineAsync(description),
              "GPUパイプライン作成がタイムアウトしました。",
              20000
            )
          : device.createComputePipeline(description);
      } catch (error) {
        const validation = await device.popErrorScope().catch(() => null);
        throw new Error("GPUパイプライン作成失敗: " +
          (validation?.message || error?.message || String(error)));
      }
      const pipelineError = await device.popErrorScope();
      if (pipelineError) throw new Error("GPUパイプライン検証エラー: " + pipelineError.message);
      this.pipeline = pipeline;

      progress("評価ネットワークをGPUへ転送しています");
      const network = createNetworkWeights();
      const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
      const makePersistentBuffer = data => {
        const buffer = device.createBuffer({
          size: Math.max(4, Math.ceil(data.byteLength / 4) * 4),
          usage
        });
        device.queue.writeBuffer(buffer, 0, data);
        return buffer;
      };

      this.weightBuffers = {
        bias: makePersistentBuffer(network.hiddenBias),
        output: makePersistentBuffer(network.outputWeights)
      };

      progress("GPUの実計算と結果を照合しています");
      const captureProbe = new Game();
      captureProbe.move({ from: [2, 1], to: [1, 1] });
      const positionalProbe = new Game();
      positionalProbe.move({ from: [3, 2], to: [2, 2] });
      const probes = [captureProbe, positionalProbe];
      const expected = probes.map(position => cpuReferenceScore(position, HUMAN, network));
      const actual = await this.evaluate(probes, HUMAN);

      for (let index = 0; index < expected.length; index++) {
        const tolerance = Math.max(0.05, Math.abs(expected[index]) * 0.0001);
        if (!Number.isFinite(actual[index]) || Math.abs(actual[index] - expected[index]) > tolerance) {
          throw new Error(
            "GPU計算結果が一致しません。局面=" + index +
            " / 期待値=" + expected[index].toFixed(3) +
            " / 実測値=" + String(actual[index])
          );
        }
      }

      progress("WebGPU接続・GPU計算テスト成功");
      this.lastError = "";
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
  }

  dispose() {
    const buffers = this.weightBuffers;
    this.weightBuffers = null;
    this.pipeline = null;

    if (buffers) {
      for (const buffer of Object.values(buffers)) {
        try { buffer.destroy(); } catch {}
      }
    }
    const device = this.device;
    this.device = null;
    try { device?.destroy(); } catch {}
  }

  async evaluate(games, perspective) {
    const run = this.evalQueue.then(() => this.evaluateSerial(games, perspective));
    this.evalQueue = run.catch(() => {});
    return run;
  }

  async evaluateSerial(games, perspective) {
    if (!this.ready) throw new Error("GPUが初期化されていません。GPU再接続を行ってください。");
    if (!Array.isArray(games) || games.length === 0) return [];

    const results = [];
    for (let start = 0; start < games.length; start += MAX_GPU_BATCH) {
      if (!this.ready) throw new Error("GPUデバイスが推論中に切断されました。");
      results.push(...await this.evaluateChunk(
        games.slice(start, start + MAX_GPU_BATCH),
        perspective
      ));
    }
    return results;
  }

  async evaluateChunk(games, perspective) {
    const device = this.device;
    const inputValues = new Float32Array(games.length * INPUT_COUNT);
    games.forEach((game, index) => {
      inputValues.set(encodePosition(game, perspective), index * INPUT_COUNT);
    });

    const resultBytes = games.length * Float32Array.BYTES_PER_ELEMENT;
    const temporary = [];
    let mappedBuffer = null;
    let taskError = null;
    let output = null;

    const createTemporary = (size, usage, data = null) => {
      const buffer = device.createBuffer({
        size: Math.max(4, Math.ceil(size / 4) * 4),
        usage
      });
      temporary.push(buffer);
      if (data) device.queue.writeBuffer(buffer, 0, data);
      return buffer;
    };

    device.pushErrorScope("out-of-memory");
    device.pushErrorScope("validation");
    try {
      const inputBuffer = createTemporary(
        inputValues.byteLength,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        inputValues
      );
      const outputBuffer = createTemporary(
        resultBytes,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC
      );
      const readBuffer = createTemporary(
        resultBytes,
        GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST
      );
      const paramsBuffer = createTemporary(
        16,
        GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        new Uint32Array([games.length, 0, 0, 0])
      );

      const bindGroup = device.createBindGroup({
        layout: this.pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: inputBuffer } },
          { binding: 1, resource: { buffer: this.weightBuffers.bias } },
          { binding: 2, resource: { buffer: this.weightBuffers.output } },
          { binding: 3, resource: { buffer: outputBuffer } },
          { binding: 4, resource: { buffer: paramsBuffer } }
        ]
      });

      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.dispatchWorkgroups(Math.ceil(games.length / 64));
      pass.end();
      encoder.copyBufferToBuffer(outputBuffer, 0, readBuffer, 0, resultBytes);
      device.queue.submit([encoder.finish()]);

      await withTimeout(
        readBuffer.mapAsync(GPUMapMode.READ),
        "GPU結果の読み戻しがタイムアウトしました。GPUを再接続してください。",
        20000
      );
      mappedBuffer = readBuffer;
      output = Array.from(new Float32Array(readBuffer.getMappedRange().slice(0)));
      readBuffer.unmap();
      mappedBuffer = null;
    } catch (error) {
      taskError = error;
    }

    let validationError = null;
    let memoryError = null;
    try { validationError = await device.popErrorScope(); } catch {}
    try { memoryError = await device.popErrorScope(); } catch {}

    if (mappedBuffer) {
      try { mappedBuffer.unmap(); } catch {}
    }
    for (const buffer of temporary) {
      try { buffer.destroy(); } catch {}
    }

    if (taskError) {
      throw new Error("GPU計算に失敗しました: " + (taskError?.message || String(taskError)));
    }
    if (validationError) {
      throw new Error("GPU検証エラー: " + validationError.message);
    }
    if (memoryError) {
      throw new Error("GPUメモリ不足: " + memoryError.message);
    }
    if (!this.ready) throw new Error("GPUデバイスが計算完了前に切断されました。");
    if (!output || output.some(value => !Number.isFinite(value))) {
      throw new Error("GPUが有限値ではない評価結果を返しました。");
    }
    return output;
  }

  async bestMove(game, side, level, precision) {
    if (!this.ready) throw new Error("WebGPUが利用できません。GPU再接続を行ってください。");
    const rootMoves = orderedMoves(game, game.legalMoves(side), side);
    if (!rootMoves.length) return null;

    const strength = Math.max(1, Math.min(30, Math.round(Number(level) || 1)));
    const depth = strength <= 10 ? 1 : strength <= 20 ? 2 : 3;
    const requestedWidth = Math.max(1, Math.min(30, Math.round(Number(precision) || 1)));
    const perRootBudget = Math.max(1, Math.floor(MAX_SEARCH_LEAVES / rootMoves.length));
    const width = depth === 3
      ? Math.max(1, Math.min(requestedWidth, Math.floor(Math.sqrt(perRootBudget))))
      : depth === 2
        ? Math.max(1, Math.min(requestedWidth, perRootBudget))
        : requestedWidth;

    const leaves = [];
    const roots = [];

    const addLeaf = position => {
      const terminalScore = scoreOutcome(position, side);
      if (terminalScore !== null) return { score: terminalScore };
      const index = leaves.length;
      leaves.push(position);
      return { index };
    };

    for (const rootMove of rootMoves) {
      const afterRoot = game.clone();
      afterRoot.applyGeneratedMove(rootMove);
      const rootOutcome = scoreOutcome(afterRoot, side);

      if (rootOutcome !== null) {
        roots.push({ move: rootMove, fixed: rootOutcome });
        continue;
      }

      if (depth === 1) {
        roots.push({ move: rootMove, leaf: addLeaf(afterRoot) });
        continue;
      }

      const replies = orderedMoves(afterRoot, afterRoot.legalMoves(), 1 - side).slice(0, width);
      if (!replies.length) {
        roots.push({ move: rootMove, fixed: 1000000 });
        continue;
      }

      const branches = [];
      for (const reply of replies) {
        const afterReply = afterRoot.clone();
        afterReply.applyGeneratedMove(reply);
        const replyOutcome = scoreOutcome(afterReply, side);

        if (replyOutcome !== null || depth === 2) {
          branches.push({ leaf: addLeaf(afterReply) });
          continue;
        }

        const continuations = orderedMoves(
          afterReply,
          afterReply.legalMoves(side),
          side
        ).slice(0, width);

        if (!continuations.length) {
          branches.push({ fixed: -1000000 });
          continue;
        }

        branches.push({
          continuations: continuations.map(continuation => {
            const afterContinuation = afterReply.clone();
            afterContinuation.applyGeneratedMove(continuation);
            return addLeaf(afterContinuation);
          })
        });
      }
      roots.push({ move: rootMove, branches });
    }

    const evaluated = leaves.length ? await this.evaluate(leaves, side) : [];
    const scoreLeaf = leaf =>
      leaf.score !== undefined ? leaf.score : evaluated[leaf.index];

    let selectedMove = null;
    let selectedScore = -Infinity;

    for (const root of roots) {
      let rootScore = root.fixed;

      if (rootScore === undefined && root.leaf) {
        rootScore = scoreLeaf(root.leaf);
      } else if (rootScore === undefined) {
        const replyScores = root.branches.map(branch => {
          if (branch.fixed !== undefined) return branch.fixed;
          if (branch.leaf) return scoreLeaf(branch.leaf);
          return Math.max(...branch.continuations.map(scoreLeaf));
        });
        rootScore = Math.min(...replyScores);
      }

      if (rootScore > selectedScore) {
        selectedScore = rootScore;
        selectedMove = root.move;
      }
    }

    return selectedMove;
  }
}

export const GPUAI = new GPUAIEngine();

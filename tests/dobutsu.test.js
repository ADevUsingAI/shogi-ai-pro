import test from "node:test";
import assert from "node:assert/strict";
import {
  Game,
  HUMAN,
  COMPUTER,
  PIECES,
  directionsFor
} from "../src/game.js";
import {
  INPUT_COUNT,
  HIDDEN_COUNT,
  WGSL,
  createNetworkWeights,
  encodePosition,
  cpuReferenceScore
} from "../src/gpu-ai.js";
import { readFileSync, existsSync } from "node:fs";

function emptyBoard() {
  return Array.from({ length: 4 }, () => Array(3).fill(null));
}

test("初期配置と双方の基本移動方向が正しい", () => {
  const game = new Game();
  assert.equal(game.board.flat().filter(Boolean).length, 8);
  assert.ok(game.legalMoves(HUMAN).length > 0);
  assert.ok(game.legalMoves(COMPUTER).length > 0);

  assert.ok(game.legalMoves(HUMAN).some(move =>
    move.from?.[0] === 2 && move.from?.[1] === 1 &&
    move.to[0] === 1 && move.to[1] === 1
  ));
  assert.ok(game.legalMoves(COMPUTER).some(move =>
    move.from?.[0] === 1 && move.from?.[1] === 1 &&
    move.to[0] === 2 && move.to[1] === 1
  ));
});

test("WebGPU自己診断で使う2つの検査局面は合法手で作成できる", () => {
  const captureProbe = new Game();
  assert.doesNotThrow(() =>
    captureProbe.move({ from: [2, 1], to: [1, 1] })
  );

  const positionalProbe = new Game();
  assert.doesNotThrow(() =>
    positionalProbe.move({ from: [3, 2], to: [2, 2] })
  );
});

test("ヒヨコは最奥段で必ずニワトリに成る", () => {
  const game = new Game();
  const board = emptyBoard();
  board[1][0] = { type: "chick", owner: HUMAN };
  board[0][2] = { type: "lion", owner: COMPUTER };
  board[3][2] = { type: "lion", owner: HUMAN };
  game.setPosition(board, [[], []], HUMAN);
  game.move({ from: [1, 0], to: [0, 0] });
  assert.equal(game.board[0][0].type, "hen");
});

test("捕獲したニワトリはヒヨコとして持ち駒に入る", () => {
  const game = new Game();
  const board = emptyBoard();
  board[3][1] = { type: "lion", owner: HUMAN };
  board[0][1] = { type: "lion", owner: COMPUTER };
  board[2][1] = { type: "giraffe", owner: HUMAN };
  board[1][1] = { type: "hen", owner: COMPUTER };
  game.setPosition(board, [[], []], HUMAN);
  game.move({ from: [2, 1], to: [1, 1] });
  assert.deepEqual(game.hands[HUMAN], ["chick"]);
  assert.equal(game.board[1][1].owner, HUMAN);
});

test("ヒヨコは同じ筋にも最奥段にも打てる（公式ルール）", () => {
  const game = new Game();
  const board = emptyBoard();
  board[3][1] = { type: "lion", owner: HUMAN };
  board[0][2] = { type: "lion", owner: COMPUTER };
  board[2][0] = { type: "chick", owner: HUMAN };
  game.setPosition(board, [["chick"], []], HUMAN);

  const drops = game.legalMoves(HUMAN).filter(move => move.drop !== undefined);
  assert.ok(drops.some(move => move.to[1] === 0));
  assert.ok(drops.some(move => move.to[1] === 1 && move.to[0] === 0));
  assert.ok(drops.some(move => move.to[1] === 2));
});

test("自分のライオンが次に取られるマスへは移動できない", () => {
  const game = new Game();
  const board = emptyBoard();
  board[0][1] = { type: "lion", owner: COMPUTER };
  board[1][1] = { type: "giraffe", owner: COMPUTER };
  board[3][1] = { type: "lion", owner: HUMAN };
  game.setPosition(board, [[], []], HUMAN);

  const lionMoves = game.legalMoves(HUMAN).filter(move =>
    move.from?.[0] === 3 && move.from?.[1] === 1
  );
  assert.equal(lionMoves.some(move => move.to[0] === 2 && move.to[1] === 1), false);
  assert.ok(lionMoves.some(move => move.to[0] === 2 && move.to[1] === 0));
});

test("ライオンの安全なトライは勝利、攻撃されるトライは不合法", () => {
  const safeGame = new Game();
  let board = emptyBoard();
  board[1][1] = { type: "lion", owner: HUMAN };
  board[2][2] = { type: "lion", owner: COMPUTER };
  safeGame.setPosition(board, [[], []], HUMAN);
  safeGame.move({ from: [1, 1], to: [0, 1] });
  assert.equal(safeGame.winner, HUMAN);

  const unsafeGame = new Game();
  board = emptyBoard();
  board[1][1] = { type: "lion", owner: HUMAN };
  board[3][2] = { type: "lion", owner: COMPUTER };
  board[1][0] = { type: "elephant", owner: COMPUTER };
  unsafeGame.setPosition(board, [[], []], HUMAN);
  assert.equal(unsafeGame.legalMoves(HUMAN).some(move =>
    move.from?.[0] === 1 && move.from?.[1] === 1 &&
    move.to[0] === 0 && move.to[1] === 1
  ), false);
  assert.throws(
    () => unsafeGame.move({ from: [1, 1], to: [0, 1] }),
    /指せません/
  );
});

test("ライオンを捕獲すると直ちに勝利する", () => {
  const game = new Game();
  const board = emptyBoard();
  board[1][1] = { type: "lion", owner: HUMAN };
  board[0][1] = { type: "lion", owner: COMPUTER };
  game.setPosition(board, [[], []], HUMAN);
  game.move({ from: [1, 1], to: [0, 1] });
  assert.equal(game.winner, HUMAN);
});

test("同一局面が4回出現したとき引き分けになる", () => {
  const game = new Game();
  const board = emptyBoard();
  board[3][1] = { type: "lion", owner: HUMAN };
  board[0][1] = { type: "lion", owner: COMPUTER };
  board[3][0] = { type: "giraffe", owner: HUMAN };
  board[0][2] = { type: "giraffe", owner: COMPUTER };
  game.setPosition(board, [[], []], HUMAN);

  const cycle = [
    { from: [3, 0], to: [2, 0] },
    { from: [0, 2], to: [1, 2] },
    { from: [2, 0], to: [3, 0] },
    { from: [1, 2], to: [0, 2] }
  ];

  for (let repetition = 0; repetition < 2; repetition++) {
    for (const move of cycle) game.move(move);
  }
  assert.equal(game.drawReason !== null, true);
  assert.match(game.drawReason, /3回/);
});

test("不正な移動要求をゲームエンジンが拒否する", () => {
  const game = new Game();
  assert.throws(
    () => game.move({ from: [3, 0], to: [0, 0] }),
    /指せません/
  );
  assert.equal(game.turn, HUMAN);
});

test("GPU向け特徴量は133要素で有限値", () => {
  const game = new Game();
  const features = encodePosition(game, HUMAN);
  assert.equal(features.length, INPUT_COUNT);
  assert.ok(Array.from(features).every(Number.isFinite));
  assert.ok(features.some(value => value > 0));
});

test("GPUネットワークの配列サイズと初期評価が整合する", () => {
  const network = createNetworkWeights();
  assert.equal(network.inputWeights.length, HIDDEN_COUNT * INPUT_COUNT);
  assert.equal(network.hiddenBias.length, HIDDEN_COUNT);
  assert.equal(network.outputWeights.length, HIDDEN_COUNT);
  assert.ok(Number.isFinite(cpuReferenceScore(new Game(), HUMAN, network)));
  assert.ok(Number.isFinite(cpuReferenceScore(new Game(), COMPUTER, network)));
});

test("WGSLは結果を書き込み可能なGPUストレージとして定義する", () => {
  assert.match(WGSL, /var<storage, read_write> results: array<f32>/);
  assert.match(WGSL, /@compute @workgroup_size\(64\)/);
  assert.match(WGSL, /results\[item\] = score/);
  assert.match(WGSL, /typeIndex \* 2u \+ relativeOwner/);
  assert.doesNotMatch(WGSL, /inputWeights/);
  assert.match(WGSL, /neuron < 40u/);
});

test("PWAのHTML・マニフェスト・Service Workerの参照先が整合する", () => {
  const root = new URL("../", import.meta.url);
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const manifest = JSON.parse(readFileSync(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  const diagnosticHtml = readFileSync(new URL("../gpu-check.html", import.meta.url), "utf8");
  const diagnosticScript = readFileSync(new URL("../src/gpu-check.js", import.meta.url), "utf8");
  const appSource = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  const finalizer = readFileSync(new URL("../scripts/finalize-pwa.mjs", import.meta.url), "utf8");

  assert.match(html, /href="\.\/manifest\.webmanifest"/);
  assert.match(html, /src="\.\/src\/app\.js"/);
  assert.match(html, /href="\.\/assets\/apple-touch-icon\.png"/);
  assert.equal(html.includes("?v="), false);
  assert.doesNotMatch(html, /createObjectURL|app\.gz\.b64|style\.gz\.b64/);
  assert.equal((html.match(/<label/g) || []).length, (html.match(/<\/label>/g) || []).length);
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.ok(manifest.icons.some(icon => icon.src === "./assets/apple-touch-icon.png"));
  assert.match(sw, /koma-dobutsu-v13/);
  assert.match(sw, /gpu-check\.html/);
  assert.ok(sw.includes("...BUILD_ASSETS"));
  assert.match(finalizer, /item.src === "gpu-check.html"/);
  assert.ok(finalizer.includes("item.imports || []"));
  assert.ok(diagnosticHtml.includes('src="./src/gpu-check.js"'));
  assert.match(diagnosticScript, /GPUAI.init/);
  assert.match(diagnosticScript, /GPUAI.ready/);
  assert.match(diagnosticScript, /document.querySelector\(selector\)/);
  assert.doesNotMatch(diagnosticScript, /getElementById\(id\)/);
  assert.match(appSource, /pointerCancel/);
  assert.ok(appSource.includes("Math.hypot"));
  assert.ok(existsSync(new URL("../gpu-check.html", import.meta.url)));
  assert.ok(existsSync(new URL("../src/gpu-check.js", import.meta.url)));
  assert.ok(existsSync(new URL("../src/game.js", import.meta.url)));
  assert.ok(existsSync(new URL("../src/gpu-ai.js", import.meta.url)));
  assert.ok(root);
});


test("全駒種の移動方向を先手・後手それぞれで全方向検査", () => {
  const vectors = {
    chick: [[-1, 0]],
    hen: [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1]],
    elephant: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
    giraffe: [[-1, 0], [1, 0], [0, -1], [0, 1]],
    lion: [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
  };
  for (const side of [HUMAN, COMPUTER]) {
    for (const [type, offsets] of Object.entries(vectors)) {
      const board = emptyBoard();
      const from = side === HUMAN ? [2, 1] : [1, 1];
      if (type === "lion") {
        board[from[0]][from[1]] = { type: "lion", owner: side };
        const enemyLion = side === HUMAN ? [0, 0] : [3, 2];
        board[enemyLion[0]][enemyLion[1]] = { type: "lion", owner: 1 - side };
      } else {
        board[side === HUMAN ? 3 : 0][0] = { type: "lion", owner: HUMAN };
        board[side === HUMAN ? 0 : 3][2] = { type: "lion", owner: COMPUTER };
        board[from[0]][from[1]] = { type, owner: side };
      }
      const game = new Game();
      game.setPosition(board, [[], []], side);
      const actual = game.generatePseudoMoves(side)
        .filter(move => move.from?.[0] === from[0] && move.from?.[1] === from[1])
        .map(move => move.to.map((value, axis) => value - from[axis]).join(","))
        .sort();
      const expected = offsets
        .map(([dy, dx]) => [dy * (side === HUMAN ? 1 : -1), dx])
        .filter(([dy, dx]) => {
          const row = from[0] + dy;
          const col = from[1] + dx;
          return row >= 0 && row < 4 && col >= 0 && col < 3 &&
            board[row][col]?.owner !== side;
        })
        .map(([dy, dx]) => [dy, dx].join(","))
        .sort();
      assert.deepEqual(actual, expected, type + " / side " + side);
    }
  }
});

test("持ち駒は空きマスすべてに打て、成り駒はヒヨコに戻る", () => {
  const board = emptyBoard();
  board[3][0] = { type: "lion", owner: HUMAN };
  board[0][2] = { type: "lion", owner: COMPUTER };
  board[2][1] = { type: "chick", owner: HUMAN };
  const game = new Game();
  game.setPosition(board, [["chick", "hen", "elephant", "giraffe"], []], HUMAN);
  for (const type of ["chick", "hen", "elephant", "giraffe"]) {
    const drops = game.legalMoves(HUMAN).filter(move => move.drop !== undefined && move.type === type);
    assert.equal(drops.length, 9, type + " can be dropped on every empty square");
  }

  const captureBoard = emptyBoard();
  captureBoard[3][1] = { type: "lion", owner: HUMAN };
  captureBoard[0][1] = { type: "lion", owner: COMPUTER };
  captureBoard[2][1] = { type: "giraffe", owner: HUMAN };
  captureBoard[1][1] = { type: "hen", owner: COMPUTER };
  const captureGame = new Game();
  captureGame.setPosition(captureBoard, [[], []], HUMAN);
  captureGame.move({ from: [2, 1], to: [1, 1] });
  assert.deepEqual(captureGame.hands[HUMAN], ["chick"]);
});


test("ライオンの移動方向は先手・後手とも8方向で対称", () => {
  for (const side of [HUMAN, COMPUTER]) {
    const directions = directionsFor("lion", side);
    assert.equal(directions.length, 8);
    assert.deepEqual([...directions].map(([r,c]) => r + "," + c).sort(), ["-1,-1","-1,0","-1,1","0,-1","0,1","1,-1","1,0","1,1"]);
  }
});

test("持ち駒は空きマスへ打て、打つと手元から盤上へ移る", () => {
  const board = emptyBoard();
  board[3][1] = { type: "lion", owner: HUMAN };
  board[0][1] = { type: "lion", owner: COMPUTER };
  const game = new Game();
  game.setPosition(board, [["chick", "giraffe"], []], HUMAN);
  const drops = game.legalMoves(HUMAN).filter(move => move.drop !== undefined);
  assert.equal(drops.length, 20);
  const drop = drops.find(move => move.type === "giraffe" && move.to[0] === 2 && move.to[1] === 0);
  assert.ok(drop);
  game.move(drop);
  assert.equal(game.board[2][0].type, "giraffe");
  assert.equal(game.board[2][0].owner, HUMAN);
  assert.deepEqual(game.hands[HUMAN], ["chick"]);
});

test("背景ギャラリーは30種類で設定保存とAIアニメーションを実装", () => {
  const source = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  const htmlSource = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.equal((source.match(/bg\d\d: \{ name:/g) || []).length, 30);
  assert.match(source, /localStorage\.setItem\("komaCfg"/);
  assert.match(source, /renderBackgroundGallery/);
  assert.match(source, /this\.play\(move, \{ animate: true \}\)/);
  assert.match(htmlSource, /id="bg-gallery"/);
});

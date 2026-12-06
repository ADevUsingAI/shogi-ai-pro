import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const appSource = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
const source = appSource.replace(/^import\s+["\']\.\/style\.css["\'];\s*/, "");
const context = {
  document: { readyState: "loading", addEventListener() {} },
  console,
  Math,
  Array,
  Float32Array,
  Map,
  Set,
  Promise,
  Uint8Array,
  Error
};
vm.createContext(context);
vm.runInContext(
  source + "\nglobalThis.__engine = { Game, HUMAN, COMPUTER, PIECES, WGSL, encodePosition };",
  context
);
const { Game, HUMAN, COMPUTER, PIECES, WGSL, encodePosition } = context.__engine;

test("初期配置は8枚で、双方に合法手がある", () => {
  const game = new Game();
  assert.equal(game.board.flat().filter(Boolean).length, 8);
  assert.ok(game.legalMoves(HUMAN).length > 0);
  assert.ok(game.legalMoves(COMPUTER).length > 0);
});

test("ヒヨコが最奥段へ進むとニワトリに成る", () => {
  const game = new Game();
  game.board = Array.from({ length: 4 }, () => Array(3).fill(null));
  game.board[1][0] = { type: "chick", owner: HUMAN };
  game.board[3][2] = { type: "lion", owner: COMPUTER };
  game.move({ from: [1, 0], to: [0, 0] });
  assert.equal(game.board[0][0].type, "hen");
});

test("取った駒は持ち駒に入り、盤上に打てる", () => {
  const game = new Game();
  const capture = game.legalMoves(HUMAN).find(move =>
    move.from?.[0] === 2 && move.from?.[1] === 1 &&
    move.to[0] === 1 && move.to[1] === 1
  );
  assert.ok(capture);
  game.move(capture);
  assert.ok(game.hands[HUMAN].includes("chick"));

  game.turn = HUMAN;
  const drop = game.legalMoves(HUMAN).find(move => move.drop !== undefined && move.to[0] === 2 && move.to[1] === 0);
  assert.ok(drop);
  game.move(drop);
  assert.equal(game.board[2][0].type, "chick");
  assert.equal(game.board[2][0].owner, HUMAN);
});

test("同じ列に自分のヒヨコがある場合は二歩を禁止する", () => {
  const game = new Game();
  game.hands[HUMAN] = ["chick"];
  const drops = game.legalMoves(HUMAN).filter(move => move.drop !== undefined);
  assert.equal(drops.some(move => move.to[1] === 1), false);
  assert.ok(drops.some(move => move.to[1] !== 1));
});

test("ライオンが安全にトライ位置へ到達すると勝利する", () => {
  const game = new Game();
  game.board = Array.from({ length: 4 }, () => Array(3).fill(null));
  game.board[1][1] = { type: "lion", owner: HUMAN };
  game.board[3][0] = { type: "lion", owner: COMPUTER };
  game.move({ from: [1, 1], to: [0, 1] });
  assert.equal(game.winner, HUMAN);
});

test("ライオンを取ると即時に勝利する", () => {
  const game = new Game();
  game.board = Array.from({ length: 4 }, () => Array(3).fill(null));
  game.board[1][1] = { type: "lion", owner: HUMAN };
  game.board[0][1] = { type: "lion", owner: COMPUTER };
  game.move({ from: [1, 1], to: [0, 1] });
  assert.equal(game.winner, HUMAN);
});

test("相手に合法手が残らない場合は直前に動いた側が勝つ", () => {
  const game = new Game();
  game.board = Array.from({ length: 4 }, () => Array(3).fill(null));
  game.board[2][2] = { type: "giraffe", owner: HUMAN };
  game.board[3][0] = { type: "chick", owner: COMPUTER };
  game.move({ from: [2, 2], to: [2, 1] });
  assert.equal(game.legalMoves(COMPUTER).length, 0);
  assert.equal(game.winner, HUMAN);
});

test("評価器はWebGPUで書き込み可能な出力バッファを使う", () => {
  assert.match(WGSL, /var<storage, read_write> results: array<f32>/);
  assert.match(source, /createComputePipelineAsync/);
  assert.match(source, /navigator\.gpu\.requestAdapter/);
  assert.match(source, /powerPreference: "low-power"/);
  assert.match(source, /GPU計算の自己テスト中/);
  assert.doesNotMatch(source, /YaneuraOu|WebAssembly|SIMD/);
});

test("GPU向け特徴量は133要素で有限値", () => {
  const game = new Game();
  const values = encodePosition(game, HUMAN);
  assert.equal(values.length, 133);
  assert.ok(Array.from(values).every(Number.isFinite));
  assert.ok(values.some(value => value > 0));
});

test("PWAの起動・モジュール・キャッシュ参照がGitHub Pagesのサブパスに対応する", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const manifest = JSON.parse(readFileSync(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  const diagnostic = readFileSync(new URL("../public/gpu-check.html", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  const finalizer = readFileSync(new URL("../scripts/finalize-pwa.mjs", import.meta.url), "utf8");

  assert.match(html, /href="\.\/manifest\.webmanifest"/);
  assert.match(html, /src="\.\/src\/app\.js"/);
  assert.doesNotMatch(html, /DecompressionStream|style\.gz\.b64|style\.css/);
  assert.match(appSource, /import ["\']\.\/style\.css["\']/);
  assert.doesNotMatch(html, /createObjectURL|app\.gz\.b64/);
  assert.match(html, /grid-template-areas:"game game"/);
  assert.match(css, /--glass-bg/);
  assert.match(css, /#board/);
  assert.match(finalizer, /const BUILD_ASSETS =/);
  assert.match(finalizer, /manifest\["index\.html"\]/);
  assert.match(finalizer, /precachePaths/);
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.ok(manifest.icons.some(icon => icon.src === "./assets/apple-touch-icon.png"));
  assert.match(sw, /koma-dobutsu-v8/);
  assert.match(sw, /gpu-check\.html/);
  assert.match(sw, /const BUILD_ASSETS = \[\]/);
  assert.match(sw, /\.\.\.BUILD_ASSETS/);
  assert.doesNotMatch(sw, /style\.gz\.b64|style\.css/);
  assert.match(sw, /key\.startsWith\(CACHE_PREFIX\)/);
  assert.doesNotMatch(sw, /app\.gz\.b64/);
  assert.match(source, /suppressNextClick/);
  assert.match(diagnostic, /read_write/);
  assert.match(diagnostic, /dispatchWorkgroups/);
});

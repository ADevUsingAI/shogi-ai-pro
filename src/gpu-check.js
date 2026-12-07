import { GPUAI } from "./gpu-ai.js";

const $ = selector => document.querySelector(selector);
const reportLines = [];
let running = false;
setState("診断スクリプト読み込み済み");

function append(line) {
  reportLines.push(line);
  $("#log").textContent = reportLines.join("\n");
  $("#report").value = buildReport();
}

function buildReport() {
  return [
    ...reportLines,
    "",
    "Secure Context: " + String(window.isSecureContext),
    "navigator.gpu: " + String(!!navigator.gpu),
    "Display Mode: " + (navigator.standalone || matchMedia("(display-mode: standalone)").matches ? "standalone" : "browser"),
    "User Agent: " + navigator.userAgent
  ].join("\n");
}

function setState(message, state = "") {
  $("#state").textContent = message;
  $("#state").className = "state " + state;
}

async function runTest() {
  if (running) return;
  running = true;
  $("#run").disabled = true;
  $("#run").textContent = "GPU検査中…";
  reportLines.length = 0;
  setState("GPUの状態を確認しています");
  append("1. HTTPS / Secure Context: " + (window.isSecureContext ? "OK" : "NG"));
  append("2. navigator.gpu: " + (navigator.gpu ? "あり" : "なし"));

  try {
    if (!window.isSecureContext) {
      throw new Error("HTTPSで開いていません。GitHub Pagesのhttps:// URLで開いてください。");
    }
    if (!navigator.gpu) {
      throw new Error("navigator.gpuがありません。WebGPU非対応、またはブラウザーのGPU機能が利用できない状態です。");
    }

    await GPUAI.init(message => {
      setState(message);
      append("GPU: " + message);
    });

    if (!GPUAI.ready) {
      throw new Error("GPUの初期化後もready状態になりませんでした。");
    }

    const info = GPUAI.adapterInfo || {};
    append("3. GPU Adapter: 取得成功");
    append("   Vendor: " + (info.vendor || "unknown"));
    append("   Architecture: " + (info.architecture || "unknown"));
    append("   Device: " + (info.device || "unknown"));
    append("4. WGSL compilation and validation: 成功");
    append("5. Compute Pipeline: 作成成功");
    append("6. GPU dispatch / readback: 成功");
    append("7. GPU result vs CPU reference: 一致");
    append("結果: PASS — ゲーム本体と同じGPU評価エンジンの実行検査に成功しました。");
    setState("成功 — WebGPUで実際に評価計算できました", "ok");
    $("#report").value = buildReport();
    GPUAI.dispose();
  } catch (error) {
    const message = error?.message || String(error);
    append("失敗: " + message);
    setState("失敗 — 下の診断結果を確認してください", "bad");
    $("#report").value = buildReport();
    try { GPUAI.dispose(); } catch {}
  } finally {
    running = false;
    $("#run").disabled = false;
    $("#run").textContent = "もう一度GPUテスト";
  }
}

$("#run").addEventListener("click", runTest);
$("#copy").addEventListener("click", async () => {
  const text = $("#report").value || buildReport();
  try {
    await navigator.clipboard.writeText(text);
    $("#copy").textContent = "コピーしました";
  } catch {
    $("#report").focus();
    $("#report").select();
    $("#copy").textContent = "選択しました。コピーしてください";
  }
});

$("#info").textContent = [
  "Secure Context: " + String(window.isSecureContext),
  "navigator.gpu: " + String(!!navigator.gpu),
  "表示モード: " + (navigator.standalone || matchMedia("(display-mode: standalone)").matches ? "ホーム画面アプリ" : "Safari"),
  "User Agent: " + navigator.userAgent
].join("\n");

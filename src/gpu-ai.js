import { applyMove, legalMoves, extractFeatures, isInCheck } from './shogi.js';
const INPUTS = 48;
const HIDDEN = 96;
const WORKGROUP = 64;
function createPriorWeights() {
  const w1 = new Float32Array(HIDDEN * INPUTS), b1 = new Float32Array(HIDDEN);
  const w2 = new Float32Array(HIDDEN * HIDDEN), b2 = new Float32Array(HIDDEN);
  const w3 = new Float32Array(HIDDEN), b3 = new Float32Array([0]);
  for (let i = 0; i < INPUTS; i++) {
    w1[i * INPUTS + i] = 1;
    w1[(i + INPUTS) * INPUTS + i] = -1;
    w2[i * HIDDEN + i] = 1;
    w2[(i + INPUTS) * HIDDEN + i + INPUTS] = 1;
  }
  const weights = [1.0,3.0,3.2,4.2,5.6,8.2,10.4,2.0,2.0,2.0,1.7,0.7,0.7,0.7,1.0,3.0,3.2,4.2,5.6,8.2,10.4,0.45,0.2,0.2,0.15,0.12,0.1,0.1,0.12,0.1,0.1,0.08,0.08,0.06,0.06,0.04,0.08,0.08,0.08,0.05,0.05,0.05,-4.5,4.5,-9.0,9.0,0.12,0.05];
  for (let i = 0; i < INPUTS; i++) {
    w3[i] = weights[i] || 0;
    w3[i + INPUTS] = -(weights[i] || 0);
  }
  const packed = new Float32Array(w1.length + b1.length + w2.length + b2.length + w3.length + b3.length);
  let offset = 0;
  for (const part of [w1,b1,w2,b2,w3,b3]) { packed.set(part, offset); offset += part.length; }
  return packed;
}
const SHADER = [
"const INPUTS: u32 = 48u;","const HIDDEN: u32 = 96u;",
"@group(0) @binding(0) var<storage, read> features: array<f32>;",
"@group(0) @binding(1) var<storage, read> weights: array<f32>;",
"@group(0) @binding(2) var<storage, read_write> scores: array<f32>;",
"@group(0) @binding(3) var<uniform> batchSize: u32;",
"@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid: vec3<u32>) {",
" let sample=gid.x; if(sample>=batchSize){return;} let base=sample*INPUTS;",
" var h1:array<f32,96>; var h2:array<f32,96>;",
" let b1Offset=HIDDEN*INPUTS; let w2Offset=b1Offset+HIDDEN;",
" let b2Offset=w2Offset+HIDDEN*HIDDEN; let w3Offset=b2Offset+HIDDEN; let b3Offset=w3Offset+HIDDEN;",
" for(var h=0u;h<HIDDEN;h++){var sum=weights[b1Offset+h];for(var i=0u;i<INPUTS;i++){sum+=weights[h*INPUTS+i]*features[base+i];}h1[h]=max(sum,0.0);}",
" for(var h=0u;h<HIDDEN;h++){var sum=weights[b2Offset+h];for(var i=0u;i<HIDDEN;i++){sum+=weights[w2Offset+h*HIDDEN+i]*h1[i];}h2[h]=max(sum,0.0);}",
" var result=weights[b3Offset];for(var i=0u;i<HIDDEN;i++){result+=weights[w3Offset+i]*h2[i];}scores[sample]=result;",
"}"
].join('\n');

export class GpuShogiAI {
  constructor() { this.device = null; this.pipeline = null; this.weightBuffer = null; }
  async initialize() {
    if (!globalThis.isSecureContext) throw new Error('WebGPUにはHTTPSでのアクセスが必要です。');
    if (!navigator.gpu) throw new Error('このブラウザーではWebGPUを利用できません。Safari 26以降など、WebGPU対応ブラウザーで開いてください。');
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) throw new Error('GPUアダプターを取得できませんでした。');
    this.device = await adapter.requestDevice();
    this.device.lost.then(info => { this.device = null; this.pipeline = null; this.lastLoss = info.message || 'GPUデバイスが停止しました'; });
    const module = this.device.createShaderModule({ code: SHADER });
    this.pipeline = this.device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'main' } });
    const parameters = createPriorWeights();
    this.weightBuffer = this.device.createBuffer({ size: parameters.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.device.queue.writeBuffer(this.weightBuffer, 0, parameters);
    const info = adapter.info;
    return info?.description || info?.vendor || 'WebGPU GPU';
  }
  async evaluateBatch(rows) {
    if (!this.device || !this.pipeline) throw new Error('GPUニューラル評価器が初期化されていません。');
    if (!rows.length) return new Float32Array();
    const all = new Float32Array(rows.length * INPUTS);
    rows.forEach((row, i) => all.set(row, i * INPUTS));
    const featureBuffer = this.device.createBuffer({ size: all.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const scoreBuffer = this.device.createBuffer({ size: rows.length * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const readBuffer = this.device.createBuffer({ size: rows.length * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const countBuffer = this.device.createBuffer({ size: 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    try {
      this.device.queue.writeBuffer(featureBuffer, 0, all);
      this.device.queue.writeBuffer(countBuffer, 0, new Uint32Array([rows.length]));
      const bind = this.device.createBindGroup({ layout: this.pipeline.getBindGroupLayout(0), entries: [
        { binding: 0, resource: { buffer: featureBuffer } },{ binding: 1, resource: { buffer: this.weightBuffer } },
        { binding: 2, resource: { buffer: scoreBuffer } },{ binding: 3, resource: { buffer: countBuffer } }
      ] });
      const encoder = this.device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(this.pipeline); pass.setBindGroup(0, bind);
      pass.dispatchWorkgroups(Math.ceil(rows.length / WORKGROUP)); pass.end();
      encoder.copyBufferToBuffer(scoreBuffer, 0, readBuffer, 0, rows.length * 4);
      this.device.queue.submit([encoder.finish()]);
      await readBuffer.mapAsync(GPUMapMode.READ);
      const result = new Float32Array(readBuffer.getMappedRange().slice(0));
      readBuffer.unmap();
      return result;
    } finally {
      featureBuffer.destroy(); scoreBuffer.destroy(); readBuffer.destroy(); countBuffer.destroy();
    }
  }
  async chooseMove(state, strength = 'normal') {
    const aiMoves = legalMoves(state, 1);
    if (!aiMoves.length) return null;
    const groups = [], featureRows = [];
    for (const aiMove of aiMoves) {
      const afterAI = applyMove(state, aiMove, { record: false });
      const userReplies = legalMoves(afterAI, 0);
      if (!userReplies.length) { groups.push({ move: aiMove, terminal: -99999, leaves: [] }); continue; }
      const group = { move: aiMove, leaves: [] };
      for (const reply of userReplies) {
        const leaf = applyMove(afterAI, reply, { record: false });
        const status = getGameStatusForSearch(leaf);
        if (status === 'ai-win') group.leaves.push({ terminal: -99999 });
        else if (status === 'human-win') group.leaves.push({ terminal: 99999 });
        else {
          const index = featureRows.length;
          featureRows.push(extractFeatures(leaf));
          group.leaves.push({ index });
        }
      }
      groups.push(group);
    }
    let scores = new Float32Array(featureRows.length);
    const batchLimit = 4096;
    for (let start = 0; start < featureRows.length; start += batchLimit) {
      const batch = await this.evaluateBatch(featureRows.slice(start, start + batchLimit));
      scores.set(batch, start);
    }
    const ranked = groups.map(group => {
      let score = group.terminal;
      if (group.leaves.length) {
        score = -Infinity;
        for (const leaf of group.leaves) score = Math.max(score, leaf.terminal ?? scores[leaf.index]);
      }
      return { move: group.move, score };
    }).sort((a,b) => a.score - b.score);
    const topCount = strength === 'easy' ? Math.min(5, ranked.length) : strength === 'normal' ? Math.min(2, ranked.length) : 1;
    const candidate = ranked.slice(0, topCount);
    return { ...candidate[Math.floor(Math.random() * candidate.length)], candidates: ranked.length, leaves: featureRows.length };
  }
}
function getGameStatusForSearch(state) {
  const moves = legalMoves(state);
  if (moves.length) return 'continue';
  return state.turn === 0 ? 'ai-win' : 'human-win';
}
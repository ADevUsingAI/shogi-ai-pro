import { Game, HUMAN, COMPUTER, ROWS, COLS, EMOJI, DIRECTIONS } from "./game.js";
import { GPUAI } from "./gpu-ai.js";

const $ = selector => document.querySelector(selector);
const DEFAULT_CONFIG = Object.freeze({
  level: 10,
  think: 2,
  inference: 20,
  manual: false,
  help: false,
  bg: "default",
  url: ""
});
const BACKGROUND_PRESETS = {
  bg01: { name: "桜", emoji: "🌸", url: "https://images.unsplash.com/photo-1522383225653-ed111181a951?auto=format&fit=crop&w=640&q=78" },
  bg02: { name: "富士山", emoji: "🗻", url: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=640&q=78" },
  bg03: { name: "深い森", emoji: "🌲", url: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=640&q=78" },
  bg04: { name: "青い海", emoji: "🌊", url: "https://images.unsplash.com/photo-1500375592092-40eb2168fd21?auto=format&fit=crop&w=640&q=78" },
  bg05: { name: "朝焼け", emoji: "🌄", url: "https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=640&q=78" },
  bg06: { name: "星空", emoji: "✨", url: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=640&q=78" },
  bg07: { name: "オーロラ", emoji: "🌌", url: "https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=640&q=78" },
  bg08: { name: "紅葉", emoji: "🍁", url: "https://images.unsplash.com/photo-1507005470077-22f360e22709?auto=format&fit=crop&w=640&q=78" },
  bg09: { name: "竹林", emoji: "🎋", url: "https://images.unsplash.com/photo-1576485290814-1c72aa4bbb8e?auto=format&fit=crop&w=640&q=78" },
  bg10: { name: "京都", emoji: "🏯", url: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=640&q=78" },
  bg11: { name: "神社", emoji: "⛩️", url: "https://images.unsplash.com/photo-1516483638261-f40af5ff2411?auto=format&fit=crop&w=640&q=78" },
  bg12: { name: "雪山", emoji: "❄️", url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=640&q=78" },
  bg13: { name: "草原", emoji: "🌿", url: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=640&q=78" },
  bg14: { name: "青空", emoji: "☁️", url: "https://images.unsplash.com/photo-1500534623283-312aade485b7?auto=format&fit=crop&w=640&q=78" },
  bg15: { name: "湖畔", emoji: "🏞️", url: "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=640&q=78" },
  bg16: { name: "砂浜", emoji: "🏖️", url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=640&q=78" },
  bg17: { name: "波", emoji: "💧", url: "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=640&q=78" },
  bg18: { name: "木漏れ日", emoji: "🌳", url: "https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=640&q=78" },
  bg19: { name: "野花", emoji: "🌼", url: "https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=640&q=78" },
  bg20: { name: "植物", emoji: "🪴", url: "https://images.unsplash.com/photo-1497250681960-ef046c08a56e?auto=format&fit=crop&w=640&q=78" },
  bg21: { name: "花景色", emoji: "🌷", url: "https://images.unsplash.com/photo-1499002238440-d264edd596ec?auto=format&fit=crop&w=640&q=78" },
  bg22: { name: "山の夜", emoji: "🌠", url: "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=640&q=78" },
  bg23: { name: "夕暮れ", emoji: "🌅", url: "https://images.unsplash.com/photo-1473116763249-2faaef81ccda?auto=format&fit=crop&w=640&q=78" },
  bg24: { name: "静かな森", emoji: "🌲", url: "https://images.unsplash.com/photo-1473448912268-2022ce9509d8?auto=format&fit=crop&w=640&q=78" },
  bg25: { name: "日本庭園", emoji: "🍃", url: "https://images.unsplash.com/photo-1493780474015-ba834fd0ce2f?auto=format&fit=crop&w=640&q=78" },
  bg26: { name: "和の木目", emoji: "🪵", url: "https://images.unsplash.com/photo-1615112111108-72b2dc0125c5?auto=format&fit=crop&w=640&q=78" },
  bg27: { name: "アート", emoji: "🎨", url: "https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=640&q=78" },
  bg28: { name: "山道", emoji: "🥾", url: "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=640&q=78" },
  bg29: { name: "夜の森", emoji: "🌙", url: "https://images.unsplash.com/photo-1475274047050-1d0c0975c63e?auto=format&fit=crop&w=640&q=78" },
  bg30: { name: "花畑", emoji: "🌺", url: "https://images.unsplash.com/photo-1501004318641-b39e6451bec6?auto=format&fit=crop&w=640&q=78" }
};
const BACKGROUNDS = Object.fromEntries([["default", ""], ...Object.entries(BACKGROUND_PRESETS).map(([id, item]) => [id, item.url]), ["custom", ""]]);

function clampInteger(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

function loadConfig() {
  let saved = {};
  try {
    const parsed = JSON.parse(localStorage.getItem("komaCfg") || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) saved = parsed;
  } catch {}

  return {
    level: clampInteger(saved.level, 1, 30, DEFAULT_CONFIG.level),
    think: clampInteger(saved.think, 0, 30, DEFAULT_CONFIG.think),
    inference: clampInteger(saved.inference, 1, 30, DEFAULT_CONFIG.inference),
    manual: saved.manual === true,
    help: saved.help === true,
    bg: Object.hasOwn(BACKGROUNDS, saved.bg) || saved.bg === "custom" ? saved.bg : "default",
    url: typeof saved.url === "string" && saved.url.length < 2048 ? saved.url : ""
  };
}

function safeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

const UI = {
  game: new Game(),
  config: { ...DEFAULT_CONFIG },
  selected: null,
  selectedHand: null,
  selectedOwner: HUMAN,
  legalTargets: [],
  drag: null,
  suppressNextClick: false,
  turnToken: 0,
  timer: null,
  gpuBusy: false,
  hintBusy: false,
  initialized: false,

  init() {
    if (this.initialized) return;
    this.initialized = true;
    this.config = loadConfig();
    this.bind();
    this.applySettings();
    this.updateBoardSize();
    this.draw();
    this.connectGPU();

    window.addEventListener("resize", () => this.updateBoardSize(), { passive: true });
    window.visualViewport?.addEventListener("resize", () => this.updateBoardSize(), { passive: true });
    window.addEventListener("pageshow", event => {
      if (event.persisted && !GPUAI.ready) this.status();
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !GPUAI.ready) this.status();
    });
  },

  bind() {
    ["level", "think", "inference"].forEach(key => {
      const input = $("#inp-" + key);
      input.addEventListener("input", event => {
        this.config[key] = clampInteger(event.target.value, Number(input.min), Number(input.max), DEFAULT_CONFIG[key]);
        $("#val-" + key).textContent = String(this.config[key]);
      });
    });

    $("#btn-open-settings").addEventListener("click", () => {
      $("#settings-modal").style.display = "flex";
      this.renderBackgroundGallery();
    });
    $("#btn-close-settings").addEventListener("click", () => this.closeSettings());
    $("#btn-save-settings").addEventListener("click", () => {
      if (this.saveSettings()) this.toast("設定を保存しました。");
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
      this.cancelDrag();
      if (this.config.manual) {
        this.config.help = false;
        $("#chk-aihelp").checked = false;
      } else if (this.game.turn === COMPUTER) {
        this.aiTurn();
      }
      $("#chk-aihelp").disabled = this.config.manual;
      this.status();
    });

    $("#chk-aihelp").addEventListener("change", event => {
      this.config.help = event.target.checked;
      $("#btn-ai-help").style.display =
        this.config.help && !this.config.manual ? "flex" : "none";
    });

    $("#bg-gallery").addEventListener("click", event => {
      const choice = event.target.closest("[data-bg]");
      if (!choice) return;
      this.config.bg = choice.dataset.bg;
      $("#inp-bg-url").style.display = this.config.bg === "custom" ? "block" : "none";
      this.applyBackground();
      this.renderBackgroundGallery();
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
    document.addEventListener("pointercancel", event => this.pointerCancel(event));

    $("#board").addEventListener("click", event => this.boardClick(event));
    $("#player-hand").addEventListener("click", event => this.handClick(event, HUMAN));
    $("#enemy-hand").addEventListener("click", event => this.handClick(event, COMPUTER));

    $("#settings-modal").addEventListener("click", event => {
      if (event.target.id === "settings-modal") this.closeSettings();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && $("#settings-modal").style.display !== "none") this.closeSettings();
    });
    window.addEventListener("gpu-ai-state", () => this.status());
    const updateGlassLight = event => {
      const surface = event.target?.closest?.("header,.glass-regular,.glass-clear,.modal-content,.settings-btn,#btn-ai-help,#btn-gpu-retry");
      if (!surface) return;
      const rect = surface.getBoundingClientRect();
      surface.style.setProperty("--x", ((event.clientX - rect.left) / Math.max(1, rect.width) * 100) + "%");
      surface.style.setProperty("--y", ((event.clientY - rect.top) / Math.max(1, rect.height) * 100) + "%");
    };
    document.addEventListener("pointermove", updateGlassLight, { passive: true });
    document.addEventListener("pointerdown", updateGlassLight, { passive: true });
  },

  closeSettings() {
    this.saveSettings();
    $("#settings-modal").style.display = "none";
  },

  saveSettings() {
    this.config = {
      level: clampInteger(this.config.level, 1, 30, DEFAULT_CONFIG.level),
      think: clampInteger(this.config.think, 0, 30, DEFAULT_CONFIG.think),
      inference: clampInteger(this.config.inference, 1, 30, DEFAULT_CONFIG.inference),
      manual: this.config.manual === true,
      help: this.config.help === true,
      bg: Object.hasOwn(BACKGROUNDS, this.config.bg) || this.config.bg === "custom" ? this.config.bg : "default",
      url: typeof this.config.url === "string" ? this.config.url.slice(0, 2048) : ""
    };
    try {
      localStorage.setItem("komaCfg", JSON.stringify(this.config));
    } catch (error) {
      this.toast("設定を保存できませんでした。ブラウザーの保存領域を確認してください。");
      return false;
    }
    this.applySettings();
    return true;
  },

  applySettings() {
    for (const key of ["level", "think", "inference"]) {
      $("#inp-" + key).value = String(this.config[key]);
      $("#val-" + key).textContent = String(this.config[key]);
    }

    $("#chk-manual").checked = this.config.manual;
    $("#chk-aihelp").checked = this.config.help;
    $("#chk-aihelp").disabled = this.config.manual;
    $("#inp-bg-url").value = this.config.url;
    $("#inp-bg-url").style.display = this.config.bg === "custom" ? "block" : "none";
    $("#btn-ai-help").style.display =
      this.config.help && !this.config.manual ? "flex" : "none";
    this.applyBackground();
  },

  applyBackground() {
    let url = BACKGROUNDS[this.config.bg] || "";
    if (this.config.bg === "custom") url = safeHttpsUrl(this.config.url);

    const board = $("#board");
    board.style.backgroundImage = url ? "linear-gradient(rgba(255,248,230,.22),rgba(255,248,230,.22)),url(" + JSON.stringify(url) + ")" : "none";
    board.style.backgroundSize = url ? "cover" : "";
    board.style.backgroundPosition = url ? "center" : "";
    board.style.backgroundRepeat = url ? "no-repeat" : "";
  },

  renderBackgroundGallery() {
    const gallery = $("#bg-gallery");
    if (!gallery) return;
    const items = [{ id: "default", name: "木目", emoji: "🪵", url: "" }, ...Object.entries(BACKGROUND_PRESETS).map(([id, item]) => ({ id, ...item })), { id: "custom", name: "画像URL", emoji: "🔗", url: "" }];
    gallery.replaceChildren();
    for (const item of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "bg-choice" + (this.config.bg === item.id ? " selected" : "");
      button.dataset.bg = item.id;
      button.setAttribute("aria-pressed", String(this.config.bg === item.id));
      button.setAttribute("aria-label", item.name + "の背景を選択");
      const preview = document.createElement("span");
      preview.className = "bg-choice-preview";
      if (item.url) preview.style.backgroundImage = "url(" + JSON.stringify(item.url.replace("w=640&q=78", "w=260&q=55")) + ")";
      else preview.classList.add(item.id === "custom" ? "custom-preview" : "wood-preview");
      const caption = document.createElement("span");
      caption.className = "bg-choice-caption";
      caption.textContent = item.emoji + " " + item.name;
      button.append(preview, caption);
      gallery.append(button);
    }
  },

  updateBoardSize() {
    const viewportHeight = window.visualViewport?.height || window.innerHeight;
    const viewportWidth = window.visualViewport?.width || window.innerWidth;
    const heightLimit = (viewportHeight - 140) / 7.2;
    const widthLimit = (Math.min(viewportWidth, 600) - 20) / 3.45;
    const size = Math.max(35, Math.min(heightLimit, widthLimit, 85));
    document.documentElement.style.setProperty("--piece-size", Math.floor(size) + "px");
  },

  async connectGPU() {
    this.gpuBusy = true;
    this.status();
    let connected = false;
    try {
      await GPUAI.init(message => {
        $("#gpu-state").textContent = message;
      });
      connected = true;
    } catch (error) {
      this.toast("WebGPUを利用できません: " + (error?.message || String(error)));
    } finally {
      this.gpuBusy = false;
      this.status();
    }
    if (connected && !this.config.manual && this.game.turn === COMPUTER) {
      this.aiTurn();
    }
  },

  async retryGPU() {
    if (this.gpuBusy) return;
    const button = $("#btn-gpu-retry");
    button.disabled = true;
    const oldText = button.textContent;
    button.textContent = "接続中…";
    this.gpuBusy = true;
    this.status();
    let connected = false;

    try {
      if (GPUAI.ready || GPUAI.device) GPUAI.dispose();
      await GPUAI.init(message => {
        $("#gpu-state").textContent = message;
      });
      connected = true;
      this.toast("GPUの実計算テストに成功しました。");
    } catch (error) {
      this.toast("GPUを再接続できません: " + (error?.message || String(error)));
    } finally {
      this.gpuBusy = false;
      button.disabled = false;
      button.textContent = oldText;
      this.status();
    }

    if (connected && !this.config.manual && this.game.turn === COMPUTER) {
      this.aiTurn();
    }
  },

  reset() {
    this.turnToken++;
    this.cancelDrag();
    this.game = new Game();
    this.selected = null;
    this.selectedHand = null;
    this.legalTargets = [];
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
    element.setAttribute("aria-label", piece.type);
    element.setAttribute("role", "button");
    element.setAttribute("tabindex", "-1");

    for (const [dy, dx] of DIRECTIONS[piece.type]) {
      const dot = document.createElement("i");
      dot.className = "move-dot " + ({
        "-1,0": "md-n",
        "1,0": "md-s",
        "0,1": "md-e",
        "0,-1": "md-w",
        "-1,1": "md-ne",
        "-1,-1": "md-nw",
        "1,1": "md-se",
        "1,-1": "md-sw"
      }[dy + "," + dx]);
      dot.setAttribute("aria-hidden", "true");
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
        cell.setAttribute("role", "gridcell");

        const piece = this.game.board[row][col];
        if (piece) {
          const element = this.createPieceElement(piece);
          if (this.selected?.[0] === row && this.selected?.[1] === col) {
            element.classList.add("chosen");
            element.setAttribute("aria-pressed", "true");
          }
          cell.append(element);
        }

        if (this.legalTargets.some(move => move.to[0] === row && move.to[1] === col)) {
          const marker = document.createElement("span");
          marker.className = piece ? "highlight-capture" : "highlight-move";
          marker.textContent = piece ? "×" : "•";
          marker.setAttribute("aria-hidden", "true");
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
        if (this.selectedHand === index && this.selectedOwner === side) {
          element.classList.add("chosen");
          element.setAttribute("aria-pressed", "true");
        }
        container.append(element);
      });
    }
  },

  selectBoardPiece(row, col) {
    const piece = this.game.board[row][col];
    if (!piece || piece.owner !== this.game.turn || this.game.isTerminal()) return;
    if (!this.config.manual && piece.owner === COMPUTER) return;

    this.selected = [row, col];
    this.selectedHand = null;
    this.legalTargets = this.game.legalMoves().filter(move =>
      move.from?.[0] === row && move.from?.[1] === col
    );
    this.draw();
  },

  selectHandPiece(index, side) {
    if (side !== this.game.turn || this.game.isTerminal()) return;
    if (!this.config.manual && side !== HUMAN) return;
    if (!Number.isInteger(index) || index < 0 || index >= this.game.hands[side].length) return;

    const type = this.game.hands[side][index];
    this.selected = null;
    this.selectedHand = index;
    this.selectedOwner = side;
    this.legalTargets = this.game.legalMoves().filter(move =>
      move.drop !== undefined && move.type === type
    );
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
    if (!cell || this.game.isTerminal() || this.drag) return;

    const row = Number(cell.dataset.row);
    const col = Number(cell.dataset.col);
    const move = this.legalTargets.find(candidate =>
      candidate.to[0] === row && candidate.to[1] === col
    );

    if (move) {
      this.play(move);
      return;
    }

    const piece = this.game.board[row][col];
    if (piece?.owner === this.game.turn &&
        (this.config.manual || this.game.turn === HUMAN)) {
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
    if (event.isPrimary === false || this.drag) return;
    const pieceElement = event.target.closest(".piece");
    if (!pieceElement) return;

    const side = Number(pieceElement.dataset.owner);
    if (side !== this.game.turn ||
        (!this.config.manual && side === COMPUTER) ||
        this.game.isTerminal()) return;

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

    // Pointer events bubble to document, so capture is unnecessary.
    // Avoiding capture preserves the original click target on iOS Safari.
    this.drag = {
      from,
      type: pieceElement.dataset.type,
      side,
      isDrop: !cell,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      ghost
    };

    // Do not redraw the source piece on pointerdown. On iOS Safari that
    // can detach the original touch target and make tap-to-select unreliable.
    // A normal tap is handled by click; selection is prepared only for a drag.
    this.pointerMove(event);
  },

  pointerMove(event) {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return;
    event.preventDefault();
    if (Math.hypot(event.clientX - this.drag.startX, event.clientY - this.drag.startY) > 8 &&
        !this.drag.moved) {
      this.drag.moved = true;
      if (this.drag.isDrop) this.selectHandPiece(this.drag.from, this.drag.side);
      else this.selectBoardPiece(this.drag.from[0], this.drag.from[1]);
    }
    this.drag.ghost.style.left = event.clientX + "px";
    this.drag.ghost.style.top = event.clientY + "px";
  },

  pointerUp(event) {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return;

    const drag = this.drag;
    this.drag = null;
    drag.ghost.remove();

    if (!drag.moved) return;
    const targetCell = document.elementFromPoint(event.clientX, event.clientY)?.closest(".cell");
    if (!targetCell) return;

    // Rebuild legal targets if a drag was started before a layout/browser
    // event changed the selection state.
    if (drag.isDrop && this.selectedHand === null) {
      this.selectHandPiece(drag.from, drag.side);
    } else if (!drag.isDrop && !this.selected) {
      this.selectBoardPiece(drag.from[0], drag.from[1]);
    }

    const row = Number(targetCell.dataset.row);
    const col = Number(targetCell.dataset.col);
    const move = this.legalTargets.find(candidate =>
      candidate.to[0] === row &&
      candidate.to[1] === col &&
      (drag.isDrop
        ? candidate.drop !== undefined && candidate.type === drag.type
        : candidate.from?.[0] === drag.from[0] &&
          candidate.from?.[1] === drag.from[1])
    );

    if (move) {
      if (drag.moved) {
        this.suppressNextClick = true;
        window.setTimeout(() => { this.suppressNextClick = false; }, 500);
      }
      this.play(move);
    }
  },

  pointerCancel(event) {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return;
    this.cancelDrag();
  },

  cancelDrag() {
    if (this.drag?.ghost) this.drag.ghost.remove();
    this.drag = null;
  },

  play(move, options = {}) {
    if (this.game.isTerminal()) return;
    this.turnToken++;
    const animation = options.animate ? this.captureAnimationSource(move) : null;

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
    if (animation) this.animateMove(animation, move.to);

    if (this.game.isTerminal()) {
      this.finish();
      return;
    }
    if (!this.config.manual && this.game.turn === COMPUTER) this.aiTurn();
  },

  captureAnimationSource(move) {
    const source = move.drop !== undefined
      ? $("#enemy-hand .piece[data-index=\"" + move.drop + "\"]")
      : $("#board .cell[data-row=\"" + move.from[0] + "\"][data-col=\"" + move.from[1] + "\"] .piece");
    if (!source) return null;
    return { clone: source.cloneNode(true), rect: source.getBoundingClientRect() };
  },

  animateMove(snapshot, destination) {
    const target = $("#board .cell[data-row=\"" + destination[0] + "\"][data-col=\"" + destination[1] + "\"]");
    if (!target) return;
    const targetRect = target.getBoundingClientRect();
    const start = snapshot.rect;
    const clone = snapshot.clone;
    clone.classList.add("piece-animating");
    clone.style.width = start.width + "px"; clone.style.height = start.height + "px";
    clone.style.left = start.left + "px"; clone.style.top = start.top + "px";
    const rotation = clone.classList.contains("enemy") ? " rotate(180deg)" : "";
    clone.style.margin = "0"; clone.style.transform = "translate3d(0,0,0)" + rotation;
    document.body.append(clone);
    const dx = targetRect.left + targetRect.width / 2 - (start.left + start.width / 2);
    const dy = targetRect.top + targetRect.height / 2 - (start.top + start.height / 2);
    let removed = false;
    const remove = () => { if (!removed) { removed = true; clone.remove(); } };
    clone.addEventListener("transitionend", remove, { once: true });
    requestAnimationFrame(() => { clone.style.transform = "translate3d(" + dx + "px," + dy + "px,0) scale(.96)" + rotation; });
    window.setTimeout(remove, 1050);
  },

  async aiTurn() {
    if (this.config.manual || this.game.turn !== COMPUTER || this.game.isTerminal()) return;
    if (!GPUAI.ready) {
      this.status();
      this.toast("AIを使うにはWebGPUが必要です。GPU再接続を試してください。");
      return;
    }

    const token = this.turnToken;
    this.gpuBusy = true;
    this.status();

    try {
      const delay = Math.max(0, this.config.think) * 160;
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      if (token !== this.turnToken || this.config.manual ||
          this.game.turn !== COMPUTER || this.game.isTerminal()) return;

      const move = await GPUAI.bestMove(
        this.game,
        COMPUTER,
        this.config.level,
        this.config.inference
      );

      if (token === this.turnToken && move && !this.config.manual &&
          this.game.turn === COMPUTER && !this.game.isTerminal()) {
        this.play(move, { animate: true });
      }
    } catch (error) {
      GPUAI.lastError = error?.message || String(error);
      GPUAI.message = "GPU推論エラー: " + GPUAI.lastError;
      GPUAI.dispose();
      this.toast(GPUAI.message);
    } finally {
      this.gpuBusy = false;
      this.status();
    }
  },

  async showHint() {
    if (this.hintBusy || this.game.isTerminal()) return;
    if (!GPUAI.ready) {
      this.toast("WebGPUの接続が必要です。上部のGPU再接続を押してください。");
      return;
    }
    if (!this.config.manual && this.game.turn !== HUMAN) return;

    this.hintBusy = true;
    const button = $("#btn-ai-help");
    button.disabled = true;

    try {
      const move = await GPUAI.bestMove(
        this.game,
        this.game.turn,
        this.config.level,
        this.config.inference
      );
      if (!move) {
        this.toast("合法手がありません。");
        return;
      }

      const [row, col] = move.to;
      const destination = (ROWS - row) + "段目・" + (col + 1) + "筋";
      const description = move.drop !== undefined
        ? EMOJI[move.type] + "を持ち駒から " + destination + " に打つ"
        : EMOJI[this.game.board[move.from[0]][move.from[1]].type] +
          "を " + destination + " に動かす";
      this.toast("💡 GPU AIのヒント: " + description);
    } catch (error) {
      this.toast("ヒントを計算できません: " + (error?.message || String(error)));
    } finally {
      this.hintBusy = false;
      button.disabled = false;
    }
  },

  finish() {
    const title = $("#result-title");
    const description = $("#result-desc");

    if (this.game.drawReason) {
      title.textContent = "🤝 引き分け";
      description.textContent = this.game.drawReason;
    } else if (this.game.winner === HUMAN) {
      title.textContent = "🎉 勝利！";
      description.textContent = this.config.manual
        ? "下側の勝ち！"
        : "ライオンをつかまえたよ！";
    } else {
      title.textContent = "🎉 対局終了";
      description.textContent = this.config.manual
        ? "上側の勝ち！"
        : "AIの勝ちです。もう一度挑戦しよう！";
    }

    $("#result-overlay").style.display = "flex";
    this.status();
  },

  status() {
    const status = $("#status-text");
    const gpuState = $("#gpu-state");
    const retry = $("#btn-gpu-retry");

    if (this.game.drawReason) {
      status.textContent = "引き分け";
    } else if (this.game.winner !== null) {
      status.textContent = "対局終了";
    } else if (!this.config.manual && this.game.turn === COMPUTER) {
      status.textContent = GPUAI.ready ? "AIが考えています" : "AIの番 — GPU接続が必要です";
    } else {
      status.textContent = this.config.manual && this.game.turn === COMPUTER
        ? "相手の番です"
        : "あなたの番です";
    }

    gpuState.textContent = GPUAI.message;
    gpuState.classList.toggle("gpu-ready", GPUAI.ready);
    gpuState.classList.toggle("gpu-error", !GPUAI.ready && !!GPUAI.lastError);
    retry.hidden = GPUAI.ready;
    retry.disabled = this.gpuBusy;
    $("#thinking-ui").classList.toggle("active", this.gpuBusy && !this.config.manual);
    $("#btn-ai-help").style.display =
      this.config.help && !this.config.manual ? "flex" : "none";
  },

  toast(message) {
    const element = $("#toast-message");
    element.textContent = message;
    element.classList.add("show");
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => element.classList.remove("show"), 4800);
  }
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => UI.init(), { once: true });
} else {
  UI.init();
}

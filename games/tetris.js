/* Тетрис · Neon — логика и отрисовка.
   Логика отделена от таймера: поле, фигуры, коллизии, очистка линий.
   window.__tetris — небольшой API для тестов и консоли. */
(() => {
  "use strict";

  const COLS = 10;
  const ROWS = 20;
  const SFX = window.SFX || { play() {} };
  const Stats = window.Stats || { finish: () => [], toast: () => {} };
  const SAVE_KEY = "neon-tetris-save";
  let resumePending = false;
  const DAS = 150;                // задержка до автоповтора движения
  const ARR = 45;                 // интервал повтора
  let dasLeft = null;
  let dasRight = null;
  const readCfg = () => window.Settings
    ? window.Settings.params("tetris")
    : { startLevel: 1, speedBase: 800, speedStep: 70, min: 90 };
  let preset = readCfg();

  const COLORS = {
    I: "#38f0c8", O: "#edc22e", T: "#b06bff",
    S: "#4ade80", Z: "#ff4d7d", J: "#5b9cff", L: "#f59563",
  };

  const SHAPES = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
    O: [[1, 1], [1, 1]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
    S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
    Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
    L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
  };

  const KICKS = [0, -1, 1, -2, 2];
  const SCORE = [0, 100, 300, 500, 800];

  const canvas = document.getElementById("cv");
  const ctx = canvas.getContext("2d");
  const stage = document.getElementById("stage");
  const nextCv = document.getElementById("next");
  const nctx = nextCv.getContext("2d");

  const els = {
    score: document.getElementById("score"),
    level: document.getElementById("level"),
    lines: document.getElementById("lines"),
    best: document.getElementById("best"),
    ov: document.getElementById("ov"),
    ovTitle: document.getElementById("ovTitle"),
    ovText: document.getElementById("ovText"),
    ovScore: document.getElementById("ovScore"),
    ovBtn: document.getElementById("ovBtn"),
    pauseBtn: document.getElementById("pauseBtn"),
  };

  // ---------- состояние ----------
  let board = [];
  let piece = null;
  let queue = [];
  let hold = null;
  let holdUsed = false;
  let score = 0;
  let lines = 0;
  let level = 1;
  let state = "ready";            // ready | play | pause | over
  // рекорды по сложности: модуль records.js, а без него — тот же ключ напрямую
  const GAME = "tetris";
  const Rec = window.Records || (() => {
    const lv = () => (window.Settings ? window.Settings.get() : "normal");
    const key = (g, l) => "neon-" + g + "-best-" + (l || lv());
    return {
      level: lv,
      names: { easy: "лёгкая", normal: "обычная", hard: "сложная" },
      read(g, l) { try { return Number(localStorage.getItem(key(g, l)) || 0); } catch (e) { return 0; } },
      save(g, l, v) {
        if (!(v > 0) || !(v > this.read(g, l))) return false;
        try { localStorage.setItem(key(g, l), String(v)); } catch (e) {}
        return true;
      },
      migrate() {},
    };
  })();
  let gameLevel = Rec.level();      // сложность текущей партии — по ней и рекорд
  let best = 0;
  let acc = 0;                    // накопленное время под гравитацию
  let softDrop = false;
  let flashRows = [];

  Rec.migrate(GAME);
  best = Rec.read(GAME, gameLevel);
  paintBest();

  function paintBest() {
    els.best.textContent = best;
    const card = els.best.parentNode;
    if (card && card.setAttribute) {
      card.setAttribute("title", "Рекорд на сложности «" + (Rec.names[gameLevel] || gameLevel) + "»");
    }
  }

  const emptyBoard = () => Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
  const speed = () => Math.max(preset.min, preset.speedBase - (level - preset.startLevel) * preset.speedStep);

  function newBag() {
    const bag = ["I", "O", "T", "S", "Z", "J", "L"];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    return bag;
  }

  function fillQueue() {
    while (queue.length < 3) queue.push(...newBag());
  }

  // ---------- чистые правила ----------
  function collides(m, px, py, b) {
    b = b || board;
    for (let r = 0; r < m.length; r++) {
      for (let c = 0; c < m[r].length; c++) {
        if (!m[r][c]) continue;
        const x = px + c;
        const y = py + r;
        if (x < 0 || x >= COLS || y >= ROWS) return true;
        if (y >= 0 && b[y][x]) return true;
      }
    }
    return false;
  }

  function rotated(m, dir) {
    const n = m.length;
    const out = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (dir > 0) out[c][n - 1 - r] = m[r][c];   // по часовой
        else out[n - 1 - c][r] = m[r][c];           // против часовой
      }
    }
    return out;
  }

  function spawn() {
    if (queue.length < 3) fillQueue();
    const type = queue.shift();
    fillQueue();
    const m = SHAPES[type].map(row => row.slice());
    piece = { type, m, x: Math.floor((COLS - m[0].length) / 2), y: 0 };
    holdUsed = false;
    if (collides(piece.m, piece.x, piece.y)) {
      piece = null;
      gameOver();
      return false;
    }
    return true;
  }

  function movePiece(dx) {
    if (!piece || state !== "play") return false;
    if (collides(piece.m, piece.x + dx, piece.y)) return false;
    piece.x += dx;
    draw();
    return true;
  }

  function rotatePiece(dir) {
    if (!piece || state !== "play") return false;
    const m = rotated(piece.m, dir);
    for (const k of KICKS) {
      if (!collides(m, piece.x + k, piece.y)) {
        piece.m = m;
        piece.x += k;
        SFX.play("click");
        draw();
        return true;
      }
    }
    // пробуем сдвинуть вверх — для фигур у дна
    if (!collides(m, piece.x, piece.y - 1)) {
      piece.m = m;
      piece.y -= 1;
      draw();
      return true;
    }
    return false;
  }

  function lockPiece() {
    let top = Infinity;
    for (let r = 0; r < piece.m.length; r++) {
      for (let c = 0; c < piece.m[r].length; c++) {
        if (!piece.m[r][c]) continue;
        const y = piece.y + r;
        const x = piece.x + c;
        if (y < 0) { top = y; continue; }
        board[y][x] = piece.type;
      }
    }
    piece = null;
    if (top !== Infinity) { gameOver(); return; }
    clearLines();
    spawn();
    updateHud();
    draw();
    saveState();
  }

  function dropStep() {
    if (!piece || state !== "play") return false;
    if (collides(piece.m, piece.x, piece.y + 1)) { lockPiece(); return false; }
    piece.y++;
    draw();
    return true;
  }

  function hardDrop() {
    if (!piece || state !== "play") return 0;
    let cells = 0;
    while (!collides(piece.m, piece.x, piece.y + 1)) { piece.y++; cells++; }
    score += cells * 2;
    SFX.play("drop");
    lockPiece();
    updateHud();
    return cells;
  }

  function clearLines() {
    const full = [];
    for (let y = 0; y < ROWS; y++) {
      if (board[y].every(v => v)) full.push(y);
    }
    if (!full.length) return 0;

    for (const y of full) {
      board.splice(y, 1);
      board.unshift(new Array(COLS).fill(0));
    }
    lines += full.length;
    score += SCORE[full.length] * level;
    level = preset.startLevel + Math.floor(lines / 10);
    SFX.play("line");
    flashRows = full.slice();
    setTimeout(() => { flashRows = []; draw(); }, 120);
    return full.length;
  }

  function landmarkDropRow() {
    if (!piece) return -1;
    let y = piece.y;
    while (!collides(piece.m, piece.x, y + 1)) y++;
    return y;
  }

  function holdPiece() {
    if (!piece || state !== "play" || holdUsed) return false;
    const cur = piece.type;
    if (hold) {
      const m = SHAPES[hold].map(row => row.slice());
      piece = { type: hold, m, x: Math.floor((COLS - m[0].length) / 2), y: 0 };
      hold = cur;
      if (collides(piece.m, piece.x, piece.y)) { piece = null; gameOver(); return false; }
    } else {
      hold = cur;
      piece = null;
      spawn();
    }
    holdUsed = true;
    drawDrawers();
    draw();
    saveState();
    return true;
  }

  // ---------- игра ----------
  function startGame() {
    resumePending = false;
    clearSave();
    preset = readCfg();
    gameLevel = Rec.level();
    best = Rec.read(GAME, gameLevel);
    paintBest();
    board = emptyBoard();
    queue = [];
    fillQueue();
    hold = null;
    holdUsed = false;
    score = 0;
    lines = 0;
    level = preset.startLevel;
    acc = 0;
    softDrop = false;
    flashRows = [];
    state = "play";
    spawn();
    hideOverlay();
    updateHud();
    drawDrawers();
    draw();
  }

  function gameOver() {
    state = "over";
    SFX.play("die");
    clearSave();
    Stats.toast(Stats.finish("tetris", { score }));
    const record = Rec.save(GAME, gameLevel, score);
    if (record) best = score;
    updateHud();
    const note = record
      ? "Стакан переполнен, но это новый рекорд на сложности «" + (Rec.names[gameLevel] || gameLevel) + "»!"
      : "Стакан переполнен. Пробуем ещё?";
    showOverlay("Игра окончена", note, score, "Заново");
    draw();
  }

  function pause() {
    if (state !== "play") return;
    state = "pause";
    showOverlay("Пауза", "Поле ждёт. Нажми «Продолжить» или пробел.", null, "Продолжить");
  }

  function resume() {
    if (state !== "pause") return;
    state = "play";
    hideOverlay();
    acc = 0;
  }

  // ---------- сохранение партии ----------
  function saveState() {
    if (resumePending) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ board, queue, hold, holdUsed, score, lines, level }));
    } catch (e) {}
  }

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || !Array.isArray(s.board) || s.board.length !== ROWS) return null;
      if (!s.board.every(row => Array.isArray(row) && row.length === COLS)) return null;
      if (!s.board.some(row => row.some(v => v))) return null;
      return s;
    } catch (e) {
      return null;
    }
  }

  function clearSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (e) {}
  }

  function updateHud() {
    els.score.textContent = score;
    els.lines.textContent = lines;
    els.level.textContent = level;
    paintBest();
  }

  // сложность сменили, пока партия не идёт — показываем рекорд нового уровня
  if (window.Settings && window.Settings.onChange) {
    window.Settings.onChange(() => {
      if (state === "play" || state === "pause") return;
      gameLevel = Rec.level();
      best = Rec.read(GAME, gameLevel);
      paintBest();
    });
  }

  function showOverlay(title, text, big, btn) {
    els.ovTitle.textContent = title;
    els.ovText.textContent = text;
    els.ovBtn.textContent = btn;
    if (big === null || big === undefined) els.ovScore.style.display = "none";
    else { els.ovScore.style.display = ""; els.ovScore.textContent = big; }
    els.ov.classList.remove("hide");
  }

  function hideOverlay() { els.ov.classList.add("hide"); }

  // ---------- отрисовка ----------
  let size = 0, cell = 0, ox = 0, oy = 0;

  function metrics() {
    const rect = stage.getBoundingClientRect();
    size = rect.width;
    cell = size / COLS;
    ox = 0;
    oy = 0;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = stage.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    nextCv.width = Math.round(64 * dpr);
    nextCv.height = Math.round(168 * dpr);
    nctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    metrics();
    draw();
    drawDrawers();
  }

  function rrect(c, x, y, w, h, r) {
    c.beginPath();
    if (c.roundRect) { c.roundRect(x, y, w, h, r); return; }
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function block(c, gx, gy, type, alpha, scale) {
    const s = scale === undefined ? 1 : scale;
    const pad = cell * 0.07;
    const x = ox + gx * cell + pad;
    const y = oy + gy * cell + pad;
    const w = cell - pad * 2;
    const cx = x + w / 2;
    const cy = y + w / 2;
    const sw = w * s;
    c.globalAlpha = alpha === undefined ? 1 : alpha;
    c.fillStyle = COLORS[type] || "#888";
    c.shadowColor = COLORS[type] || "#888";
    c.shadowBlur = cell * 0.35;
    rrect(c, cx - sw / 2, cy - sw / 2, sw, sw, cell * 0.18);
    c.fill();
    c.shadowBlur = 0;
    c.globalAlpha = 1;
  }

  function draw() {
    if (!cell) return;
    const w = COLS * cell;
    const h = ROWS * cell;

    ctx.clearRect(0, 0, w, h);

    // фон стакана и сетка
    ctx.fillStyle = "#0d1424";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(80,220,255,.06)";
    ctx.lineWidth = 1;
    for (let x = 1; x < COLS; x++) {
      const px = Math.round(x * cell) + 0.5;
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
    }
    for (let y = 1; y < ROWS; y++) {
      const py = Math.round(y * cell) + 0.5;
      ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(w, py); ctx.stroke();
    }

    // вспышка очищенных линий
    for (const y of flashRows) {
      ctx.fillStyle = "rgba(255,255,255,.35)";
      ctx.fillRect(0, y * cell, w, cell);
    }

    // лежащие блоки
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (board[y][x]) block(ctx, x, y, board[y][x], 1, 1);
      }
    }

    // призрак (куда упадёт)
    if (piece) {
      const gy = landmarkDropRow();
      for (let r = 0; r < piece.m.length; r++) {
        for (let c = 0; c < piece.m[r].length; c++) {
          if (!piece.m[r][c]) continue;
          const y = gy + r;
          if (y < 0) continue;
          ctx.strokeStyle = (COLORS[piece.type] || "#888") + "66";
          ctx.lineWidth = 1.5;
          rrect(ctx, (piece.x + c) * cell + cell * 0.09, y * cell + cell * 0.09, cell * 0.82, cell * 0.82, cell * 0.16);
          ctx.stroke();
        }
      }
      for (let r = 0; r < piece.m.length; r++) {
        for (let c = 0; c < piece.m[r].length; c++) {
          if (!piece.m[r][c]) continue;
          if (piece.y + r < 0) continue;
          block(ctx, piece.x + c, piece.y + r, piece.type, 1, 1);
        }
      }
    }
  }

  // очередь и hold — в отдельных маленьких канвасах
  function drawMiniBox(c, type, y0, box) {
    c.clearRect(0, y0, box, box);
    c.fillStyle = 'rgba(255,255,255,.05)';
    rrect(c, 1, y0 + 1, box - 2, box - 2, 10);
    c.fill();
    if (!type) return;
    const m = SHAPES[type];
    const filled = [];
    for (let r = 0; r < m.length; r++) {
      for (let cc = 0; cc < m[r].length; cc++) if (m[r][cc]) filled.push([cc, r]);
    }
    const xs = filled.map(f => f[0]);
    const ys = filled.map(f => f[1]);
    const minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
    const minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const s = Math.min((box - 18) / bw, (box - 18) / bh, 11);
    const startX = (box - bw * s) / 2;
    const startY = y0 + (box - bh * s) / 2;
    c.fillStyle = COLORS[type];
    c.shadowColor = COLORS[type];
    c.shadowBlur = 8;
    for (const f of filled) {
      rrect(c, startX + (f[0] - minX) * s, startY + (f[1] - minY) * s, s - 1.5, s - 1.5, s * 0.25);
      c.fill();
    }
    c.shadowBlur = 0;
  }

  // три следующие фигуры
  function drawDrawers() {
    nctx.clearRect(0, 0, 64, 168);
    for (let i = 0; i < 3; i++) drawMiniBox(nctx, queue[i], i * 56, 56);
    const hc = document.getElementById("holdCv");
    if (hc && hc.getContext) {
      const c = hc.getContext("2d");
      c.clearRect(0, 0, 64, 64);
      drawMiniBox(c, hold, 0, 64);
    }
  }

  // ---------- таймер ----------
  let last = 0;
  function loop(ts) {
    const dt = last ? Math.min(ts - last, 100) : 16;
    last = ts;
    if (state === "play" && piece) {
      // собственный автоповтор движения (DAS/ARR) — ровнее системного
      if (dasLeft !== null) {
        dasLeft += dt;
        while (dasLeft >= ARR) {
          dasLeft -= ARR;
          if (!movePiece(-1)) { dasLeft = null; break; }
        }
      }
      if (dasRight !== null) {
        dasRight += dt;
        while (dasRight >= ARR) {
          dasRight -= ARR;
          if (!movePiece(1)) { dasRight = null; break; }
        }
      }

      acc += dt;
      const interval = softDrop ? 45 : speed();
      while (acc >= interval) {
        acc -= interval;
        if (!dropStep()) break;
      }
    }
    requestAnimationFrame(loop);
  }

  // ---------- ввод ----------
  const KEYMAP = {
    ArrowLeft: () => movePiece(-1),
    ArrowRight: () => movePiece(1),
    ArrowDown: () => dropStep(),
    ArrowUp: () => rotatePiece(1),
    x: () => rotatePiece(1),
    z: () => rotatePiece(-1),
    " ": () => hardDrop(),
    c: () => holdPiece(),
  };

  window.addEventListener("keydown", e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    if (k === "p" || k === "з") {
      e.preventDefault();
      state === "play" ? pause() : state === "pause" ? resume() : null;
      return;
    }
    if (k === "r" || k === "к") { e.preventDefault(); startGame(); return; }

    if (state === "ready" || state === "over") {
      if (k === "Enter" || k === " ") { e.preventDefault(); startGame(); }
      return;
    }
    if (state === "pause") {
      if (k === "Enter" || k === " ") { e.preventDefault(); resume(); }
      return;
    }

    // стрелки влево/вправо ведём сами (DAS), системный repeat игнорируем
    if (k === "ArrowLeft" || k === "ArrowRight") {
      e.preventDefault();
      if (e.repeat) return;
      if (k === "ArrowLeft") { movePiece(-1); dasLeft = -DAS; }
      else { movePiece(1); dasRight = -DAS; }
      return;
    }

    const fn = KEYMAP[k] || KEYMAP[k === "ф" ? "z" : k === "ч" ? "x" : k === "с" ? "c" : k];
    if (fn) {
      e.preventDefault();
      if (k === "ArrowDown") softDrop = true;
      fn();
      drawDrawers();
    }
  }, { passive: false });

  window.addEventListener("keyup", e => {
    if (e.key === "ArrowDown") softDrop = false;
    if (e.key === "ArrowLeft") dasLeft = null;
    if (e.key === "ArrowRight") dasRight = null;
  });

  // кнопки на тач-экранах
  document.querySelectorAll("[data-act]").forEach(btn => {
    const act = btn.dataset.act;
    btn.addEventListener("click", () => {
      if (state === "ready" || state === "over") { startGame(); return; }
      if (act === "left") movePiece(-1);
      if (act === "right") movePiece(1);
      if (act === "rot") rotatePiece(1);
      if (act === "rotccw") rotatePiece(-1);
      if (act === "down") dropStep();
      if (act === "drop") hardDrop();
      if (act === "hold") holdPiece();
      drawDrawers();
    });
  });

  els.ovBtn.addEventListener("click", () => {
    if (state === "pause") resume();
    else if (resumePending) {
      resumePending = false;
      state = "play";
      hideOverlay();
      last = 0;
      acc = 0;
      draw();
    } else startGame();
  });
  els.pauseBtn.addEventListener("click", () => (state === "play" ? pause() : state === "pause" ? resume() : null));
  document.getElementById("restartBtn").addEventListener("click", startGame);
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "play") pause();
  });

  // ---------- старт ----------
  board = emptyBoard();
  fillQueue();
  resize();
  state = "ready";
  draw();
  drawDrawers();
  requestAnimationFrame(loop);

  // незаконченная партия из прошлого захода
  {
    const saved = readSave();
    if (saved) {
      board = saved.board;
      if (Array.isArray(saved.queue) && saved.queue.length) queue = saved.queue;
      hold = saved.hold || null;
      holdUsed = !!saved.holdUsed;
      score = saved.score || 0;
      lines = saved.lines || 0;
      level = saved.level || preset.startLevel;
      resumePending = true;
      spawn();
      updateHud();
      draw();
      drawDrawers();
      showOverlay("Продолжить партию?", "Незаконченная партия со счётом " + score + ". Кнопка «Заново» начнёт новую.", score, "Продолжить");
    }
  }

  // демо-состояние для скриншотов в справочнике: ?demo=1
  if (typeof location !== "undefined" && location.search.indexOf("demo") !== -1) {
    const types = ["I", "O", "T", "S", "Z", "J", "L"];
    board = emptyBoard();
    for (let x = 0; x < 7; x++) board[19][x] = types[x];
    for (let x = 0; x < 4; x++) board[18][x] = "J";
    board[19][8] = "S";
    board[19][9] = "Z";
    board[17][0] = "L";
    score = 2400;
    lines = 12;
    level = preset.startLevel + 1;
    queue = ["T", "L", "I"];
    hold = "O";
    piece = { type: "T", m: SHAPES.T.map(r => r.slice()), x: 4, y: 7 };
    state = "ready";
    hideOverlay();
    updateHud();
    draw();
    drawDrawers();
  }

  // API для тестов и консоли
  window.__tetris = {
    getBoard: () => board.map(r => r.slice()),
    setBoard: b => { board = b.map(r => r.slice()); draw(); },
    setPiece: (type, x, y) => {
      piece = { type, m: SHAPES[type].map(r => r.slice()), x, y };
      draw();
    },
    getPiece: () => (piece ? { type: piece.type, x: piece.x, y: piece.y, m: piece.m.map(r => r.slice()) } : null),
    move: dx => movePiece(dx),
    rotate: dir => rotatePiece(dir === undefined ? 1 : dir),
    drop: () => dropStep(),
    hardDrop: () => hardDrop(),
    hold: () => holdPiece(),
    getScore: () => score,
    getLines: () => lines,
    getLevel: () => level,
    getState: () => state,
    getHold: () => hold,
    getQueue: () => queue.slice(),
    start: () => startGame(),
    spawn: () => spawn(),
    pause: () => pause(),
    resume: () => resume(),
    setLines: n => { lines = n; level = preset.startLevel + Math.floor(lines / 10); updateHud(); },
    getPreset: () => ({ ...preset }),
    getSpeed: () => speed(),
    collides,
    ghostRow: () => landmarkDropRow(),
  };
})();

/* 2048 · Neon — вся логика игры.
   Логика (computeMove) чистая: по ней работают и отрисовка, и тесты. */
(() => {
  "use strict";

  const N = 4;                 // доска 4x4
  const SFX = window.SFX || { play() {} };
  const Stats = window.Stats || { finish: () => [], toast: () => {} };
  const SAVE_KEY = "neon-2048-save";
  let resumePending = false;
  let usedUndo = false;
  const readCfg = () => window.Settings
    ? window.Settings.params("2048")
    : { spawn4: 0.1, target: 2048, undos: 1 };
  let preset = readCfg();
  const SLIDE = 105;           // мс на сдвиг плиток
  const POP = 130;             // мс на «пружинку» слияния/появления

  const canvas = document.getElementById("cv");
  const ctx = canvas.getContext("2d");
  const stage = document.getElementById("stage");

  const els = {
    score: document.getElementById("score"),
    moves: document.getElementById("moves"),
    best: document.getElementById("best"),
    undo: document.getElementById("undoBtn"),
    ov: document.getElementById("ov"),
    ovTitle: document.getElementById("ovTitle"),
    ovText: document.getElementById("ovText"),
    ovScore: document.getElementById("ovScore"),
    ovBtn: document.getElementById("ovBtn"),
  };

  // рекорды по сложности: модуль records.js, а без него — тот же ключ напрямую
  const GAME = "2048";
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

  // ---------- состояние ----------
  let grid = new Array(N * N).fill(0);
  let score = 0;
  let moveCount = 0;
  let gameLevel = Rec.level();   // сложность текущей партии — по ней и рекорд
  let best = 0;
  let state = "ready";         // ready | play | won | over
  let undoStack = [];
  let anim = null;             // { t0, tiles[] }
  let queued = null;           // ход, нажатый во время анимации
  let wonShown = false;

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

  // ---------- чистая логика ----------
  const at = (x, y) => y * N + x;

  // клетки одной линии в порядке обхода: от края в глубину
  function lineCells(dir, i) {
    const out = [];
    for (let k = 0; k < N; k++) {
      if (dir === "left") out.push(at(k, i));
      if (dir === "right") out.push(at(N - 1 - k, i));
      if (dir === "up") out.push(at(i, k));
      if (dir === "down") out.push(at(i, N - 1 - k));
    }
    return out;
  }

  // считаем ход, не меняя состояние
  function computeMove(g, dir) {
    const res = g.slice();
    const tiles = [];          // { value, from, to, pop?, vanish? }
    let gained = 0;

    for (let i = 0; i < N; i++) {
      const cells = lineCells(dir, i);
      const line = cells.map(idx => ({ idx, v: g[idx] })).filter(t => t.v !== 0);
      const out = new Array(N).fill(0);
      let slot = 0;
      let k = 0;

      while (k < line.length) {
        const a = line[k];
        const b = line[k + 1];
        if (b && b.v === a.v) {                 // пара сливается
          const merged = a.v * 2;
          out[slot] = merged;
          gained += merged;
          tiles.push({ value: merged, from: a.idx, to: cells[slot], pop: true });
          tiles.push({ value: b.v, from: b.idx, to: cells[slot], vanish: true });
          k += 2;
        } else {
          out[slot] = a.v;
          tiles.push({ value: a.v, from: a.idx, to: cells[slot] });
          k += 1;
        }
        slot++;
      }

      for (let s = 0; s < N; s++) res[cells[s]] = out[s];
    }

    let moved = false;
    for (let i = 0; i < res.length; i++) {
      if (res[i] !== g[i]) { moved = true; break; }
    }
    return { grid: res, tiles, gained, moved };
  }

  function emptyCells(g) {
    const out = [];
    for (let i = 0; i < g.length; i++) if (g[i] === 0) out.push(i);
    return out;
  }

  function canMove(g) {
    if (emptyCells(g).length) return true;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const v = g[at(x, y)];
        if (x + 1 < N && g[at(x + 1, y)] === v) return true;
        if (y + 1 < N && g[at(x, y + 1)] === v) return true;
      }
    }
    return false;
  }

  // новая плитка: 2 (90%) или 4 (10%); возвращает индекс
  function spawnTile(g, forceIdx) {
    const free = emptyCells(g);
    if (!free.length) return null;
    const idx = forceIdx === undefined ? free[(Math.random() * free.length) | 0] : forceIdx;
    g[idx] = Math.random() < preset.spawn4 ? 4 : 2;
    return idx;
  }

  // ---------- игровой поток ----------
  function startGame() {
    resumePending = false;
    usedUndo = false;
    clearSave();
    preset = readCfg();
    gameLevel = Rec.level();
    best = Rec.read(GAME, gameLevel);
    paintBest();
    grid = new Array(N * N).fill(0);
    score = 0;
    moveCount = 0;
    undoStack = [];
    anim = null;
    queued = null;
    wonShown = false;
    state = "play";
    spawnTile(grid);
    spawnTile(grid);
    paintUndo();
    hideOverlay();
    updateHud();
    draw();
  }

  function tryMove(dir) {
    if (state !== "play") return { moved: false };
    if (anim) { queued = dir; return { moved: false, queued: true }; }

    const res = computeMove(grid, dir);
    if (!res.moved) return res;

    if (preset.undos > 0) {
      undoStack.push({ grid: grid.slice(), score, moveCount });
      while (undoStack.length > preset.undos) undoStack.shift();
    }
    paintUndo();

    grid = res.grid;
    score += res.gained;
    moveCount++;
    if (Rec.save(GAME, gameLevel, score)) best = score;

    const tiles = res.tiles.slice();
    const fresh = spawnTile(grid);
    if (fresh !== null) tiles.push({ value: grid[fresh], from: fresh, to: fresh, isNew: true });

    anim = { t0: now(), tiles };
    updateHud();
    SFX.play(res.gained > 0 ? "merge" : "move");
    saveState();

    if (!wonShown && grid.indexOf(preset.target) !== -1) {
      wonShown = true;
      state = "won";
      SFX.play("win");
      clearSave();
      Stats.toast(Stats.finish("g2048", { score, win: true, flags: { g2048NoUndoWin: !usedUndo } }));
      showOverlay(preset.target + "! 🎉", "Цель взята. Можно остановиться или собрать плитку побольше.", score, "Продолжить");
    } else if (!canMove(grid)) {
      state = "over";
      SFX.play("die");
      clearSave();
      Stats.toast(Stats.finish("g2048", { score, win: false }));
      showOverlay("Ходов нет", "Поле забито, сливать больше нечего.", score, "Заново");
    }

    return res;
  }

  function undo() {
    if (preset.undos === 0 || !undoStack.length) return;
    usedUndo = true;
    const snap = undoStack.pop();
    grid = snap.grid;
    score = snap.score;
    moveCount = snap.moveCount;
    anim = null;
    state = "play";
    hideOverlay();
    updateHud();
    paintUndo();
    draw();
  }

  function paintUndo() {
    if (preset.undos > 0) {
      els.undo.textContent = "Отменить (" + undoStack.length + "/" + preset.undos + ")";
      els.undo.disabled = undoStack.length === 0;
    } else {
      els.undo.textContent = "Отменить";
      els.undo.disabled = true;
    }
  }

  // ---------- сохранение партии ----------
  function saveState() {
    if (resumePending) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        grid, score, moveCount, wonShown,
        undo: undoStack.slice(-Math.max(preset.undos, 1)),
        usedUndo,
      }));
    } catch (e) {}
  }

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || !Array.isArray(s.grid) || s.grid.length !== N * N) return null;
      if (!s.grid.some(v => v)) return null;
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
    els.moves.textContent = moveCount;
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
    if (big === null || big === undefined) {
      els.ovScore.style.display = "none";
    } else {
      els.ovScore.style.display = "";
      els.ovScore.textContent = big;
    }
    els.ov.classList.remove("hide");
  }

  function hideOverlay() { els.ov.classList.add("hide"); }

  function onOverlayBtn() {
    if (resumePending) {
      resumePending = false;
      state = "play";
      hideOverlay();
      draw();
      return;
    }
    if (state === "won") { state = "play"; hideOverlay(); return; }
    startGame();
  }

  // ---------- ввод ----------
  const KEYMAP = {
    ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
    w: "up", s: "down", a: "left", d: "right",
    ц: "up", ы: "down", ф: "left", в: "right",
  };

  function onKey(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (KEYMAP[k]) {
      e.preventDefault();
      if (state === "ready" || state === "over") { startGame(); return; }
      tryMove(KEYMAP[k]);
      return;
    }
    if (k === "z" || k === "я") { e.preventDefault(); undo(); }
    if (k === "r" || k === "к") { e.preventDefault(); startGame(); }
    if ((k === "Enter" || k === " ") && (state === "over" || state === "ready" || state === "won")) {
      e.preventDefault();
      onOverlayBtn();
    }
  }
  window.addEventListener("keydown", onKey, { passive: false });

  let touchStart = null;
  stage.addEventListener("touchstart", e => {
    const t = e.changedTouches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });

  stage.addEventListener("touchend", e => {
    if (!touchStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.hypot(dx, dy) < 24) return;
    if (state === "ready" || state === "over") { startGame(); return; }
    if (Math.abs(dx) > Math.abs(dy)) tryMove(dx > 0 ? "right" : "left");
    else tryMove(dy > 0 ? "down" : "up");
  }, { passive: true });

  // ---------- отрисовка ----------
  const COLORS = {
    2: ["#eee4da", "#5c5248"],
    4: ["#ede0c8", "#5c5248"],
    8: ["#f2b179", "#fff8f0"],
    16: ["#f59563", "#fff8f0"],
    32: ["#f67c5f", "#fff8f0"],
    64: ["#f65e3b", "#fff8f0"],
    128: ["#edcf72", "#fffdf5"],
    256: ["#edcc61", "#fffdf5"],
    512: ["#edc850", "#fffdf5"],
    1024: ["#edc53f", "#fffdf5"],
    2048: ["#edc22e", "#fffdf5"],
  };
  const SUPER = ["#3ad6b0", "#06251d"];

  let size = 0, gap = 0, tile = 0;
  const now = () => performance.now();

  function metrics() {
    const rect = stage.getBoundingClientRect();
    size = canvas.clientWidth || rect.width || 400;
    gap = size * 0.018;
    tile = (size - gap * (N + 1)) / N;
  }

  const cellX = c => gap + (gap + tile) * (c % N);
  const cellY = c => gap + (gap + tile) * Math.floor(c / N);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = stage.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    metrics();
    draw();
  }

  function rrect(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  const easeOut = p => 1 - Math.pow(1 - p, 3);
  const easeBack = p => 1 + 2.2 * Math.pow(1 - p, 3) * Math.sin(p * Math.PI * 1.6);
  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);

  function drawTile(x, y, value, scale, alpha) {
    const s = tile * scale;
    const cx = x + tile / 2;
    const cy = y + tile / 2;
    const px = cx - s / 2;
    const py = cy - s / 2;
    const c = COLORS[value] || SUPER;

    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = c[0];
    if (value >= 128) {
      ctx.shadowColor = "rgba(237,194,46,.55)";
      ctx.shadowBlur = tile * 0.35 * scale;
    }
    rrect(px, py, s, s, tile * 0.16 * scale);
    ctx.fill();
    ctx.shadowBlur = 0;

    const digits = String(value).length;
    const fs = tile * scale * (digits <= 2 ? 0.44 : digits === 3 ? 0.35 : digits === 4 ? 0.28 : 0.22);
    ctx.fillStyle = c[1];
    ctx.font = '700 ' + fs + 'px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(value), cx, cy + fs * 0.04);
    ctx.globalAlpha = 1;
  }

  function draw() {
    if (!tile) return;
    ctx.clearRect(0, 0, size, size);

    // фон + пустые клетки
    ctx.fillStyle = "#141b2e";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < N * N; i++) {
      ctx.fillStyle = "rgba(255,255,255,.045)";
      rrect(cellX(i), cellY(i), tile, tile, tile * 0.16);
      ctx.fill();
    }

    if (!anim) {
      for (let i = 0; i < grid.length; i++) {
        if (grid[i]) drawTile(cellX(i), cellY(i), grid[i], 1, 1);
      }
      return;
    }

    const dt = now() - anim.t0;
    const p = easeOut(clamp01(dt / SLIDE));
    const q = clamp01((dt - SLIDE) / POP);

    for (const t of anim.tiles) {
      const fx = cellX(t.from);
      const fy = cellY(t.from);
      const tx = cellX(t.to);
      const ty = cellY(t.to);
      const x = fx + (tx - fx) * p;
      const y = fy + (ty - fy) * p;

      if (t.vanish) { drawTile(x, y, t.value, 1, 1 - q); continue; }
      if (t.isNew) { drawTile(x, y, t.value, 0.35 + 0.65 * easeBack(q), q > 0 ? 1 : 0); continue; }
      const scale = t.pop ? 1 + 0.16 * Math.sin(Math.PI * q) : 1;
      drawTile(x, y, t.value, scale, 1);
    }

    if (dt >= SLIDE + POP) {
      anim = null;
      draw();
      if (queued) {
        const d = queued;
        queued = null;
        tryMove(d);
      }
    }
  }

  // непрерывный цикл: нужен для «пружинок»
  (function loop() {
    if (anim) draw();
    requestAnimationFrame(loop);
  })();

  // ---------- кнопки ----------
  els.ovBtn.addEventListener("click", onOverlayBtn);
  els.undo.addEventListener("click", undo);
  document.getElementById("restartBtn").addEventListener("click", startGame);
  window.addEventListener("resize", resize);

  // ---------- инициализация ----------
  resize();
  grid = new Array(N * N).fill(0);
  spawnTile(grid);
  spawnTile(grid);
  updateHud();
  paintUndo();
  els.ovText.textContent =
    "Сдвигай плитки стрелками: одинаковые числа сливаются и удваиваются. Цель — плитка " +
    preset.target + ". Отмен в запасе: " + preset.undos + ".";
  state = "ready";

  // незаконченная партия из прошлого захода
  {
    const saved = readSave();
    if (saved) {
      grid = saved.grid;
      score = saved.score || 0;
      moveCount = saved.moveCount || 0;
      wonShown = !!saved.wonShown;
      usedUndo = !!saved.usedUndo;
      undoStack = Array.isArray(saved.undo) ? saved.undo : [];
      resumePending = true;
      updateHud();
      paintUndo();
      showOverlay("Продолжить партию?", "Незаконченная партия со счётом " + score + ". Кнопка «Заново» начнёт новую.", score, "Продолжить");
    }
  }

  draw();

  // демо-состояние для скриншотов в справочнике: ?demo=1
  if (typeof location !== "undefined" && location.search.indexOf("demo") !== -1) {
    preset = readCfg();
    grid = [
      2, 4, 8, 16,
      0, 32, 64, 0,
      2, 0, 128, 0,
      4, 8, 256, 512,
    ];
    score = 1240;
    moveCount = 18;
    state = "play";
    hideOverlay();
    updateHud();
    paintUndo();
    draw();
  }

  // небольшой API для тестов и консоли браузера
  window.__2048 = {
    getGrid: () => grid.slice(),
    setGrid: arr => {
      grid = arr.slice();
      anim = null;
      queued = null;
      undoStack = [];
      paintUndo();
      state = "play";
      hideOverlay();
      draw();
    },
    move: dir => tryMove(dir),
    compute: (arr, dir) => computeMove(arr, dir),
    getScore: () => score,
    setScore: v => { score = v; updateHud(); },
    getState: () => state,
    getPreset: () => ({ ...preset }),
    getUndos: () => undoStack.length,
    undo: () => undo(),
    finishAnim: () => { anim = null; draw(); },
    spawn: idx => spawnTile(grid, idx),
    best: () => best,
    start: () => startGame(),
    canMove: g => canMove(g || grid),
  };
})();

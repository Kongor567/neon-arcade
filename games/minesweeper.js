/* Сапёр · Neon — логика поля и разметка клеток.
   Мины ставятся после первого клика, чтобы он никогда не проигрывал.
   window.__mines — API для тестов и консоли. */
(() => {
  "use strict";

  const SFX = window.SFX || { play() {} };
  const Stats = window.Stats || { finish: () => [], toast: () => {} };
  const SAVE_KEY = "neon-mines-save";
  let resumePending = false;
  let hintsUsed = 0;
  const readCfg = () => (window.Settings ? window.Settings.params("mines") : { size: 9, mines: 10 });
  const readLevel = () => (window.Settings ? window.Settings.get() : "easy");

  const gridEl = document.getElementById("grid");
  const els = {
    mines: document.getElementById("minesLeft"),
    flags: document.getElementById("flags"),
    time: document.getElementById("time"),
    best: document.getElementById("best"),
    ov: document.getElementById("ov"),
    ovTitle: document.getElementById("ovTitle"),
    ovText: document.getElementById("ovText"),
    ovScore: document.getElementById("ovScore"),
    ovBtn: document.getElementById("ovBtn"),
    flagBtn: document.getElementById("flagBtn"),
  };

  // ---------- состояние ----------
  let size = 9;
  let mineCount = 10;
  let cells = [];          // { mine, revealed, flag, count }
  let status = "ready";    // ready | play | won | lost
  let minesPlaced = false;
  let flags = 0;
  let revealed = 0;
  let startedAt = 0;
  let elapsed = 0;
  let timerId = null;
  let flagMode = false;
  let levelKey = "easy";
  let hinted = -1;

  const idx = (x, y) => y * size + x;
  const bestKey = () => "neon-mines-best-" + levelKey;

  // ---------- логика ----------
  function reset(n, m, key) {
    size = n;
    mineCount = m;
    levelKey = key || levelKey;
    hintsUsed = 0;
    cells = Array.from({ length: n * n }, () => ({ mine: false, revealed: false, flag: false, count: 0 }));
    status = "ready";
    minesPlaced = false;
    flags = 0;
    revealed = 0;
    elapsed = 0;
    stopTimer();
    flagMode = false;
    els.flagBtn.setAttribute("aria-pressed", "false");
    buildDom();
    updateHud();
    drawAll();
  }

  function placeMines(safeX, safeY) {
    const forbidden = new Set();
    forNeighbors(safeX, safeY, (nx, ny) => forbidden.add(idx(nx, ny)));
    forbidden.add(idx(safeX, safeY));

    const pool = [];
    for (let i = 0; i < cells.length; i++) if (!forbidden.has(i)) pool.push(i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const put = Math.min(mineCount, pool.length);
    for (let i = 0; i < put; i++) cells[pool[i]].mine = true;

    recount();
    minesPlaced = true;
  }

  // мины, расставленные вручную (для тестов)
  function setMines(list) {
    cells.forEach(c => (c.mine = false));
    for (const [x, y] of list) cells[idx(x, y)].mine = true;
    recount();
    minesPlaced = true;
    status = "play";
    startTimer();
    drawAll();
  }

  function recount() {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let n = 0;
        forNeighbors(x, y, (nx, ny) => { if (cells[idx(nx, ny)].mine) n++; });
        cells[idx(x, y)].count = n;
      }
    }
  }

  function forNeighbors(x, y, fn) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        fn(nx, ny);
      }
    }
  }

  function reveal(x, y) {
    if (status === "won" || status === "lost") return false;
    const c = cells[idx(x, y)];
    if (c.revealed || c.flag) return false;

    if (!minesPlaced) {
      placeMines(x, y);
      status = "play";
      startTimer();
    }

    if (c.mine) {
      c.revealed = true;
      lose();
      return false;
    }

    flood(x, y);
    checkWin();
    SFX.play("click");
    drawAll();
    updateHud();
    saveState();
    return true;
  }

  // «заливка» от пустой клетки: открываем область нулей
  function flood(sx, sy) {
    const stack = [[sx, sy]];
    while (stack.length) {
      const [x, y] = stack.pop();
      const c = cells[idx(x, y)];
      if (c.revealed || c.flag || c.mine) continue;
      c.revealed = true;
      revealed++;
      if (c.count === 0) {
        forNeighbors(x, y, (nx, ny) => {
          const nc = cells[idx(nx, ny)];
          if (!nc.revealed && !nc.flag) stack.push([nx, ny]);
        });
      }
    }
  }

  // раскрытие вокруг цифры: если флажков вокруг ровно столько же — открываем остальных
  function neighborsState(x, y) {
    let flagsAround = 0;
    const hidden = [];
    forNeighbors(x, y, (nx, ny) => {
      const n = cells[idx(nx, ny)];
      if (n.flag) flagsAround++;
      else if (!n.revealed) hidden.push([nx, ny]);
    });
    return { flagsAround, hidden };
  }

  // какие клетки откроются, если щёлкнуть по этой цифре (для подсветки)
  function previewChord(x, y) {
    if (status !== "play") return [];
    const c = cells[idx(x, y)];
    if (!c.revealed || !c.count) return [];
    const s = neighborsState(x, y);
    if (!s.hidden.length || s.flagsAround !== c.count) return [];
    return s.hidden.map(h => idx(h[0], h[1]));
  }

  function nopeFlash(x, y) {
    const d = domCells[idx(x, y)];
    if (!d || !d.classList) return;
    d.classList.remove("nope");
    d.classList.add("nope");
    setTimeout(() => d.classList.remove("nope"), 420);
  }

  function chord(x, y) {
    if (status !== "play") return false;
    const c = cells[idx(x, y)];
    if (!c.revealed || !c.count) return false;

    const s = neighborsState(x, y);
    if (!s.hidden.length) return false;

    // флажков вокруг меньше или больше цифры — подсказываем, что что-то не так
    if (s.flagsAround !== c.count) {
      nopeFlash(x, y);
      return false;
    }

    // если флажки стоят неверно — здесь можно и взорваться, как в классике
    for (const h of s.hidden) reveal(h[0], h[1]);
    SFX.play("click");
    drawAll();
    updateHud();
    saveState();
    return true;
  }

  function toggleFlag(x, y) {
    if (status === "won" || status === "lost") return false;
    const c = cells[idx(x, y)];
    if (c.revealed) return false;
    c.flag = !c.flag;
    flags += c.flag ? 1 : -1;
    SFX.play("flag");
    drawAll();
    updateHud();
    saveState();
    return true;
  }

  function checkWin() {
    if (revealed === size * size - mineCount) {
      status = "won";
      stopTimer();
      for (const c of cells) if (c.mine) c.flag = true;
      flags = mineCount;
      const best = Number(localStorage.getItem(bestKey()) || 0);
      const isRecord = !best || elapsed < best;
      if (isRecord) localStorage.setItem(bestKey(), String(elapsed));
      clearSave();
      Stats.toast(Stats.finish("mines", {
        win: true,
        flags: { minesHardWin: levelKey === "hard", minesNoHintWin: hintsUsed === 0 },
      }));
      drawAll();
      updateHud();
      SFX.play("win");
      showOverlay("Поле разминировано", isRecord ? "Новый рекорд времени!" : "Все мины найдены.", Math.round(elapsed) + " с", "Ещё раз");
    }
  }

  // ---- подсказка: открывает безопасную клетку за +5 секунд к времени ----
  function pickHintCell() {
    const safe = [];
    const nearOpen = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const c = cells[idx(x, y)];
        if (c.revealed || c.flag || c.mine) continue;
        safe.push({ x, y });
        let touchesOpen = false;
        forNeighbors(x, y, (nx, ny) => {
          if (cells[idx(nx, ny)].revealed) touchesOpen = true;
        });
        if (touchesOpen) nearOpen.push({ x, y });
      }
    }
    if (!safe.length) return null;
    const pool = nearOpen.length ? nearOpen : safe;
    return pool[(Math.random() * pool.length) | 0];
  }

  function hint() {
    if (status === "won" || status === "lost") return null;

    if (!minesPlaced) {
      const rx = (Math.random() * size) | 0;
      const ry = (Math.random() * size) | 0;
      placeMines(rx, ry);
      status = "play";
      startTimer();
    }

    const cell = pickHintCell();
    if (!cell) return null;

    // штраф ко времени
    elapsed += 5;
    startedAt -= 5000;
    hintsUsed++;
    els.time.textContent = Math.floor(elapsed);

    hinted = idx(cell.x, cell.y);
    reveal(cell.x, cell.y);
    SFX.play("flag");
    drawAll();
    setTimeout(() => { hinted = -1; drawAll(); }, 1800);
    return cell;
  }

  function lose() {
    status = "lost";
    stopTimer();
    SFX.play("boom");
    clearSave();
    Stats.toast(Stats.finish("mines", { win: false }));
    for (const c of cells) if (c.mine) c.revealed = true;
    drawAll();
    showOverlay("Взрыв 💥", "Наступил на мину. Следующая попытка будет умнее.", null, "Заново");
  }

  // ---------- таймер ----------
  function startTimer() {
    stopTimer();
    startedAt = Date.now() - elapsed * 1000;
    timerId = setInterval(() => {
      elapsed = (Date.now() - startedAt) / 1000;
      els.time.textContent = Math.floor(elapsed);
    }, 250);
  }

  function stopTimer() {
    if (timerId) clearInterval(timerId);
    timerId = null;
  }

  // ---------- сохранение партии ----------
  function saveState() {
    if (resumePending || !minesPlaced) return;
    if (status !== "play") return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        size, mineCount, levelKey, flags, revealed, elapsed, hintsUsed,
        cells: cells.map(c => [c.mine ? 1 : 0, c.revealed ? 1 : 0, c.flag ? 1 : 0, c.count]),
      }));
    } catch (e) {}
  }

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || !Array.isArray(s.cells)) return null;
      if (!s.size || s.cells.length !== s.size * s.size) return null;
      if (!s.cells.some(c => c[1])) return null;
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

  function applySaved(s) {
    reset(s.size, s.mineCount, s.levelKey || "easy");
    cells = s.cells.map(c => ({ mine: !!c[0], revealed: !!c[1], flag: !!c[2], count: c[3] || 0 }));
    minesPlaced = true;
    flags = s.flags || 0;
    revealed = s.revealed || 0;
    elapsed = s.elapsed || 0;
    hintsUsed = s.hintsUsed || 0;
    status = "play";
    resumePending = true;
    startTimer();
    drawAll();
    updateHud();
    els.time.textContent = Math.floor(elapsed);
    showOverlay("Продолжить партию?", "Открыто " + revealed + " клеток, время " + Math.floor(elapsed) + " с. Кнопка «Заново» начнёт новую.", null, "Продолжить");
  }

  // ---------- разметка ----------
  const domCells = [];

  function buildDom() {
    gridEl.innerHTML = "";
    domCells.length = 0;
    gridEl.style.setProperty("--n", size);
    for (let i = 0; i < size * size; i++) {
      const d = document.createElement("button");
      d.className = "cell";
      d.type = "button";
      d.dataset.i = String(i);
      gridEl.appendChild(d);
      domCells.push(d);
    }
  }

  function drawAll() {
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const d = domCells[i];
      if (!d) continue;
      d.className = "cell";
      if (c.revealed) {
        d.classList.add("open");
        if (i === hinted) d.classList.add("hinted");
        if (c.mine) {
          d.classList.add("boom");
          d.textContent = "✹";
        } else if (c.count) {
          d.classList.add("n" + c.count);
          d.textContent = String(c.count);
        } else {
          d.textContent = "";
        }
      } else if (c.flag) {
        d.classList.add("flag");
        d.textContent = "⚑";
      } else {
        d.textContent = "";
        if (status === "lost" && c.mine) { d.classList.add("open", "mine"); d.textContent = "✹"; }
      }
    }
  }

  function updateHud() {
    els.mines.textContent = mineCount - flags;
    els.flags.textContent = flags;
    const best = Number(localStorage.getItem(bestKey()) || 0);
    els.best.textContent = best ? best + " с" : "—";
    const card = els.best.parentNode;
    if (card && card.setAttribute) {
      const lvName = (window.Settings && window.Settings.name) ? window.Settings.name(levelKey) : levelKey;
      card.setAttribute("title", "Лучшее время на сложности «" + lvName + "»");
    }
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

  function startGame() {
    resumePending = false;
    const cfg = readCfg();
    reset(cfg.size, cfg.mines, readLevel());
    clearSave();
    hideOverlay();
  }

  // ---------- ввод ----------
  function longPressSetup(d) {
    let t = null;
    const start = e => {
      t = setTimeout(() => {
        t = null;
        const i = Number(d.dataset.i);
        toggleFlag(i % size, Math.floor(i / size));
      }, 420);
    };
    const cancel = () => { if (t) { clearTimeout(t); t = null; } };
    d.addEventListener("pointerdown", start);
    d.addEventListener("pointerup", cancel);
    d.addEventListener("pointerleave", cancel);
    d.addEventListener("pointercancel", cancel);
  }

  gridEl.addEventListener("click", e => {
    const d = e.target.closest(".cell");
    if (!d) return;
    const i = Number(d.dataset.i);
    const x = i % size, y = Math.floor(i / size);
    if (flagMode) {
      // в режиме флажков цифра всё равно раскрывает соседей
      if (cells[idx(x, y)].revealed) chord(x, y);
      else toggleFlag(x, y);
    } else if (cells[idx(x, y)].revealed) chord(x, y);
    else reveal(x, y);
  });

  // средняя кнопка мыши и двойной клик — тоже раскрытие вокруг цифры
  gridEl.addEventListener("auxclick", e => {
    if (e.button !== 1) return;
    const d = e.target.closest(".cell");
    if (!d) return;
    e.preventDefault();
    const i = Number(d.dataset.i);
    chord(i % size, Math.floor(i / size));
  });

  gridEl.addEventListener("dblclick", e => {
    const d = e.target.closest(".cell");
    if (!d) return;
    const i = Number(d.dataset.i);
    chord(i % size, Math.floor(i / size));
  });

  // подсветка соседей, которые откроются по клику на цифру
  let highlighted = [];
  function setHighlight(list) {
    for (const i of highlighted) {
      if (domCells[i] && domCells[i].classList) domCells[i].classList.remove("willOpen");
    }
    highlighted = list || [];
    for (const i of highlighted) {
      if (domCells[i] && domCells[i].classList) domCells[i].classList.add("willOpen");
    }
  }

  gridEl.addEventListener("pointerover", e => {
    const d = e.target.closest(".cell");
    if (!d) return;
    const i = Number(d.dataset.i);
    setHighlight(previewChord(i % size, Math.floor(i / size)));
  });

  gridEl.addEventListener("pointerleave", () => setHighlight([]));

  gridEl.addEventListener("contextmenu", e => {
    const d = e.target.closest(".cell");
    if (!d) return;
    e.preventDefault();
    const i = Number(d.dataset.i);
    toggleFlag(i % size, Math.floor(i / size));
  });

  buildDom();
  domCells.forEach(longPressSetup);

  els.flagBtn.addEventListener("click", () => {
    flagMode = !flagMode;
    els.flagBtn.setAttribute("aria-pressed", String(flagMode));
    els.flagBtn.textContent = flagMode ? "⚑ флажки: вкл" : "⚑ флажки: выкл";
  });

  document.getElementById("hintBtn").addEventListener("click", () => { hint(); });

  els.ovBtn.addEventListener("click", () => {
    if (status === "won" || status === "lost") startGame();
    else {
      resumePending = false;
      hideOverlay();
    }
  });

  document.getElementById("restartBtn").addEventListener("click", startGame);

  // сложность общая для всех игр — при смене начинаем новое поле
  if (window.Settings) {
    window.Settings.onChange(() => {
      startGame();
    });
  }

  window.addEventListener("resize", () => {});

  // ---------- старт ----------
  const boot = readCfg();
  reset(boot.size, boot.mines, readLevel());
  {
    const savedGame = readSave();
    if (savedGame) applySaved(savedGame);
    else hideOverlay();
  }

  // демо-состояние для скриншотов в справочнике: ?demo=1
  if (typeof location !== "undefined" && location.search.indexOf("demo") !== -1) {
    reset(9, 10, "easy");
    setMines([[0, 0], [1, 0], [8, 0], [4, 4], [7, 7], [2, 7], [6, 1], [0, 8], [8, 8], [3, 6]]);
    reveal(5, 5);
    toggleFlag(0, 0);
    toggleFlag(8, 8);
    elapsed = 47;
    els.time.textContent = 47;
    hideOverlay();
  }

  // API для тестов и консоли
  window.__mines = {
    newGame: (n, m, key) => { reset(n || 9, m || 10, key || "easy"); },
    getPreset: () => ({ ...readCfg() }),
    setMines: list => setMines(list),
    reveal: (x, y) => reveal(x, y),
    toggleFlag: (x, y) => toggleFlag(x, y),
    chord: (x, y) => chord(x, y),
    previewChord: (x, y) => previewChord(x, y),
    getHighlight: () => highlighted.slice(),
    getHints: () => hintsUsed,
    hasSave: () => !!readSave(),
    hint: () => hint(),
    getHinted: () => hinted,
    getCells: () => cells.map(c => ({ ...c })),
    getStatus: () => status,
    getSize: () => size,
    getMineCount: () => mineCount,
    getFlags: () => flags,
    getRevealed: () => revealed,
    countAt: (x, y) => cells[y * size + x].count,
    getElapsed: () => elapsed,
    setElapsed: s => { elapsed = s; },
  };
})();

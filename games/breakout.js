/* Арканоид · Neon — логика и физика.
   Мир игры — виртуальное поле 480x360, канвас масштабируется под экран.
   window.__breakout — API для тестов и консоли. */
(() => {
  "use strict";

  const W = 480;
  const H = 360;
  const Stats = window.Stats || { finish: () => [], toast: () => {} };
  const SFX = window.SFX || { play() {} };
  const SAVE_KEY = "neon-breakout-save";

  const COLS = 8;
  const MARGIN = 18;
  const GAP = 6;
  const BRICK_H = 16;
  const TOP = 46;

  const canvas = document.getElementById("cv");
  const ctx = canvas.getContext("2d");
  const stage = document.getElementById("stage");

  const els = {
    score: document.getElementById("score"),
    lives: document.getElementById("lives"),
    level: document.getElementById("level"),
    best: document.getElementById("best"),
    ov: document.getElementById("ov"),
    ovTitle: document.getElementById("ovTitle"),
    ovText: document.getElementById("ovText"),
    ovScore: document.getElementById("ovScore"),
    ovBtn: document.getElementById("ovBtn"),
    pauseBtn: document.getElementById("pauseBtn"),
  };

  const ROW_COLORS = ["#ff4d7d", "#f59563", "#edc22e", "#4ade80", "#38f0c8", "#5b9cff", "#b06bff"];

  // бонусы, которые падают из разбитых плиток
  const POWER_KINDS = [
    { id: "wide", color: "#38f0c8", letter: "W" },
    { id: "slow", color: "#5b9cff", letter: "S" },
    { id: "multi", color: "#edc22e", letter: "×" },
    { id: "life", color: "#ff4d7d", letter: "+" },
  ];

  const readCfg = () => window.Settings
    ? window.Settings.params("breakout")
    : { lives: 3, paddle: 78, speed: 250, speedStep: 28 };
  let preset = readCfg();

  // ---------- состояние ----------
  let paddle = { x: W / 2, w: 78, h: 11, y: H - 24 };
  let balls = [];              // { x, y, vx, vy, r, stuck, dead }
  let bricks = [];             // { x, y, w, h, hp, color, alive }
  let score = 0;
  let lives = 3;
  let level = 1;
  let powerups = [];
  let effects = { wide: 0, slow: 0 };
  // рекорды по сложности: модуль records.js, а без него — тот же ключ напрямую
  const GAME = "breakout";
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
  let state = "ready";         // ready | play | pause | over
  let keys = { left: false, right: false };
  let particles = [];
  let resumePending = false;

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
  const paddleWidth = () => preset.paddle * (effects.wide > 0 ? 1.4 : 1);
  const ballSpeed = () =>
    (preset.speed + (level - 1) * preset.speedStep) * (effects.slow > 0 ? 0.72 : 1);

  // ---------- поле ----------
  function buildBricks() {
    bricks = [];
    const rows = Math.min(5 + Math.floor((level - 1) / 2), 7);
    const bw = (W - MARGIN * 2 - GAP * (COLS - 1)) / COLS;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < COLS; c++) {
        bricks.push({
          x: MARGIN + c * (bw + GAP),
          y: TOP + r * (BRICK_H + GAP),
          w: bw,
          h: BRICK_H,
          hp: r === 0 ? 2 : 1,                   // верхний ряд крепче
          color: ROW_COLORS[r % ROW_COLORS.length],
          alive: true,
        });
      }
    }
  }

  const aliveBricks = () => bricks.filter(b => b.alive);

  const makeBall = (x, y) => ({ x, y, vx: 0, vy: 0, r: 6, stuck: true });

  function attachBalls() {
    balls = [makeBall(paddle.x, paddle.y - 8)];
  }

  function launch() {
    let any = false;
    for (const b of balls) {
      if (!b.stuck) continue;
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.7;
      const s = ballSpeed();
      b.vx = Math.cos(angle) * s;
      b.vy = Math.sin(angle) * s;
      b.stuck = false;
      any = true;
    }
    return any;
  }

  // размножить мяч: берём первый летящий и отпускаем копию под другим углом
  function splitBall() {
    const src = balls.find(b => !b.stuck) || balls[0];
    if (!src || balls.length >= 4) return null;
    const s = Math.max(120, Math.hypot(src.vx, src.vy) || ballSpeed());
    const base = Math.atan2(src.vy, src.vx);
    const angle = base + (Math.random() < 0.5 ? 1 : -1) * (0.5 + Math.random() * 0.3);
    const nb = makeBall(src.x, src.y);
    nb.vx = Math.cos(angle) * s;
    nb.vy = Math.sin(angle) * s;
    nb.stuck = false;
    balls.push(nb);
    return nb;
  }

  // ---------- шаг физики ----------
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  function bounceOffWalls(ball) {
    if (ball.x - ball.r < 0) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
    if (ball.x + ball.r > W) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); }
    if (ball.y - ball.r < 0) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }
  }

  // Пересечение отрезка (prev -> cur) с прямоугольником кирпича, раздутым на радиус мяча.
  // Возвращает { t, nx, ny }: время входа 0..1 и нормаль грани (nx/ny = ±1),
  // либо { t: 0, nx: 0, ny: 0 }, если мяч уже перекрывал кирпич в начале шага.
  function sweepRect(px, py, qx, qy, rw, rh, r, bx, by) {
    const x0 = bx - r, x1 = bx + rw + r, y0 = by - r, y1 = by + rh + r;
    const dx = qx - px, dy = qy - py;
    let tmin = 0, tmax = 1, nx = 0, ny = 0;

    if (Math.abs(dx) < 1e-9) {
      if (px <= x0 || px >= x1) return null;
    } else {
      let t1 = (x0 - px) / dx, t2 = (x1 - px) / dx, n = -1;
      if (t1 > t2) { const s = t1; t1 = t2; t2 = s; n = 1; }
      if (t1 > tmin) { tmin = t1; nx = n; ny = 0; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    if (Math.abs(dy) < 1e-9) {
      if (py <= y0 || py >= y1) return null;
    } else {
      let t1 = (y0 - py) / dy, t2 = (y1 - py) / dy, n = -1;
      if (t1 > t2) { const s = t1; t1 = t2; t2 = s; n = 1; }
      if (t1 > tmin) { tmin = t1; nx = 0; ny = n; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    if (nx === 0 && ny === 0) return { t: 0, nx: 0, ny: 0 };
    return { t: tmin, nx, ny };
  }

  function insideAnyBrick(x, y, r) {
    for (const b of bricks) {
      if (!b.alive) continue;
      if (x > b.x - r && x < b.x + b.w + r && y > b.y - r && y < b.y + b.h + r) return true;
    }
    return false;
  }

  function damageBrick(b) {
    b.hp--;
    if (b.hp <= 0) {
      b.alive = false;
      score += 10;
      SFX.play("brick");
      burst(b.x + b.w / 2, b.y + b.h / 2, b.color);
      // с шансом выпадает бонус
      if (Math.random() < 0.16) spawnPower(b.x + b.w / 2, b.y + b.h / 2);
      saveState();
    } else {
      score += 5;
      SFX.play("brick");
    }
    updateHud();
  }

  // Удар по кирпичу: ищем самый ранний контакт на отрезке шага, ставим мяч
  // в точку касания и отражаем по нормали грани. Так мяч не проскакивает кирпичи
  // на большой скорости и не дребезжит в углу.
  function hitBricks(ball, prev) {
    let pick = null, hit = null;
    for (const b of bricks) {
      if (!b.alive) continue;
      const h = sweepRect(prev.x, prev.y, ball.x, ball.y, b.w, b.h, ball.r, b.x, b.y);
      if (!h) continue;
      if (!hit || h.t < hit.t) { hit = h; pick = b; }
    }
    if (!pick) return false;

    if (hit.nx === 0 && hit.ny === 0) {
      // мяч уже перекрывал кирпич в начале шага. Если на старте шага он был снаружи —
      // возвращаем его туда и разворачиваем ту ось, с которой он пришёл.
      const inX = pick.x - ball.r < prev.x && prev.x < pick.x + pick.w + ball.r;
      const inY = pick.y - ball.r < prev.y && prev.y < pick.y + pick.h + ball.r;
      if (!(inX && inY)) {
        ball.x = prev.x;
        ball.y = prev.y;
        const awayX = Math.max(pick.x - prev.x, prev.x - (pick.x + pick.w));   // > 0 — мяч сбоку
        const awayY = Math.max(pick.y - prev.y, prev.y - (pick.y + pick.h));   // > 0 — мяч сверху/снизу
        if (awayX >= awayY) ball.vx = Math.abs(ball.vx) * (prev.x < pick.x ? -1 : 1);
        else ball.vy = Math.abs(ball.vy) * (prev.y < pick.y ? -1 : 1);
      } else {
        // мяч и на старте шага был внутри кирпича (например, стартовал там вручную) —
        // разворачиваем его назад и откатываем, пока не выйдет из кирпичей
        ball.vx = -ball.vx;
        ball.vy = -ball.vy;
        const sp = Math.hypot(ball.vx, ball.vy);
        if (sp > 1e-6) {
          const ux = ball.vx / sp, uy = ball.vy / sp;
          for (let i = 0; i < 400 && insideAnyBrick(ball.x, ball.y, ball.r); i++) {
            ball.x += ux * 0.5;
            ball.y += uy * 0.5;
          }
          ball.x += ux * 0.02;
          ball.y += uy * 0.02;
        }
      }
    } else {
      ball.x = prev.x + (ball.x - prev.x) * hit.t + hit.nx * 0.02;
      ball.y = prev.y + (ball.y - prev.y) * hit.t + hit.ny * 0.02;
      if (hit.nx !== 0) ball.vx = Math.abs(ball.vx) * hit.nx;
      else ball.vy = Math.abs(ball.vy) * hit.ny;
    }

    damageBrick(pick);
    return true;
  }

  // Отскок от платформы: ловим пересечение её верхней грани за шаг,
  // чтобы мяч не проскакивал сквозь быстро движущуюся платформу
  function hitPaddle(ball, prev) {
    if (ball.vy <= 0) return false;
    const top = paddle.y - paddle.h / 2;
    const reach = paddle.w / 2 + ball.r;

    const prevBottom = prev.y + ball.r;
    const curBottom = ball.y + ball.r;
    let t = -1;
    if (prevBottom <= top && curBottom >= top) {
      t = (top - prevBottom) / Math.max(1e-9, curBottom - prevBottom);
    } else if (curBottom >= top - 2 && ball.y - ball.r <= paddle.y + paddle.h) {
      t = 1;   // мяч уже касался платформы в начале шага
    }
    if (t < 0) return false;

    const cx = t === 1 ? ball.x : prev.x + (ball.x - prev.x) * t;
    if (cx < paddle.x - reach || cx > paddle.x + reach) return false;

    const offset = clamp((cx - paddle.x) / (paddle.w / 2), -1, 1);   // -1..1
    const angle = (-Math.PI / 2) + offset * 1.05;                     // до ±60°
    const s = ballSpeed();
    ball.vx = Math.cos(angle) * s;
    ball.vy = Math.sin(angle) * s;
    ball.x = cx;
    ball.y = top - ball.r - 0.02;
    SFX.play("paddle");
    return true;
  }

  function step(dt) {
    if (state !== "play") return;

    // плавжение клавишами
    const v = 320 * dt;
    if (keys.left) paddle.x -= v;
    if (keys.right) paddle.x += v;
    clampPaddle();

    stepPowerups(dt);

    let anyStuck = false;
    for (const b of balls) {
      if (b.stuck) {
        b.x = paddle.x;
        b.y = paddle.y - b.r - 2;
        anyStuck = true;
        continue;
      }
      const prev = { x: b.x, y: b.y, vx: b.vx, vy: b.vy };
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      bounceOffWalls(b);
      hitBricks(b, prev);
      hitPaddle(b, prev);
      if (b.y - b.r > H) b.dead = true;
    }
    balls = balls.filter(b => !b.dead);

    if (!balls.length) {
      loseLife();
      return;
    }
    if (anyStuck) return;

    if (!aliveBricks().length) nextLevel();

    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.life -= dt;
    }
    particles = particles.filter(p => p.life > 0);
  }

  function spawnPower(x, y, forcedType) {
    if (powerups.length >= 3) return null;
    let kind;
    if (forcedType) kind = POWER_KINDS.find(k => k.id === forcedType);
    else kind = POWER_KINDS[(Math.random() * POWER_KINDS.length) | 0];
    if (!kind) return null;
    const p = { x, y, vy: 95, kind: kind.id };
    powerups.push(p);
    return p;
  }

  function collect(p) {
    if (p.kind === "wide") effects.wide = 12;
    else if (p.kind === "slow") effects.slow = 8;
    else if (p.kind === "multi") splitBall();
    else if (p.kind === "life") lives = Math.min(6, lives + 1);
    paddle.w = paddleWidth();
    clampPaddle();
    SFX.play("level");
    updateHud();
  }

  function stepPowerups(dt) {
    paddle.w = paddleWidth();
    clampPaddle();
    if (effects.wide > 0) effects.wide = Math.max(0, effects.wide - dt);
    if (effects.slow > 0) effects.slow = Math.max(0, effects.slow - dt);

    const top = paddle.y - paddle.h / 2;
    for (const p of powerups) {
      p.y += p.vy * dt;
      if (p.y > H + 20) { p.dead = true; continue; }
      if (p.y + 6 > top && p.y - 6 < paddle.y + paddle.h && Math.abs(p.x - paddle.x) < paddle.w / 2 + 7) {
        collect(p);
        p.dead = true;
      }
    }
    powerups = powerups.filter(p => !p.dead);
  }

  function clampPaddle() {
    const half = paddle.w / 2;
    if (paddle.x < half) paddle.x = half;
    if (paddle.x > W - half) paddle.x = W - half;
  }

  function loseLife() {
    lives--;
    SFX.play("die");
    powerups = [];
    updateHud();
    if (lives <= 0) {
      state = "over";
      const record = Rec.save(GAME, gameLevel, score);
      if (record) {
        best = score;
        paintBest();
      }
      Stats.toast(Stats.finish("breakout", { score, level }));
      clearSave();
      const note = record
        ? "Мячи закончились, но это новый рекорд на сложности «" + (Rec.names[gameLevel] || gameLevel) + "»!"
        : "Мячи закончились. Ещё попытка?";
      showOverlay("Игра окончена", note, score, "Заново");
      return;
    }
    attachBalls();
    saveState();
  }

  function nextLevel() {
    level++;
    score += 50;
    SFX.play("level");
    buildBricks();
    attachBalls();
    updateHud();
    showOverlay("Уровень " + level, "Плитки перестроились, мяч стал быстрее.", null, "Дальше");
    state = "pause";
  }

  function burst(x, y, color) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 40 + Math.random() * 90;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.3, color });
    }
  }

  // ---------- поток игры ----------
  function startGame() {
    resumePending = false;
    clearSave();
    preset = readCfg();
    gameLevel = Rec.level();
    best = Rec.read(GAME, gameLevel);
    paintBest();
    score = 0;
    lives = preset.lives;
    level = 1;
    particles = [];
    powerups = [];
    effects = { wide: 0, slow: 0 };
    paddle = { x: W / 2, w: preset.paddle, h: 11, y: H - 24 };
    balls = [];
    buildBricks();
    attachBalls();
    state = "play";
    hideOverlay();
    updateHud();
  }

  function pause() {
    if (state !== "play") return;
    state = "pause";
    showOverlay("Пауза", "Мяч ждёт запуска.", null, "Продолжить");
  }

  function resume() {
    if (state !== "pause") return;
    state = "play";
    hideOverlay();
  }

  // ---------- сохранение партии ----------
  function saveState() {
    if (resumePending || state !== "play") return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        score, lives, level,
        alive: bricks.map(b => (b.alive ? 1 : 0)),
      }));
    } catch (e) {}
  }

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || !Array.isArray(s.alive)) return null;
      if (!s.alive.some(a => a)) return null;
      if (!s.lives || s.lives < 1) return null;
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
    els.lives.textContent = lives;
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
  let scale = 1;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = stage.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    scale = rect.width / W;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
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

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, W, H);

    // сетка фона
    ctx.strokeStyle = "rgba(80,220,255,.05)";
    ctx.lineWidth = 1;
    for (let x = 40; x < W; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 40; y < H; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // кирпичи
    for (const b of bricks) {
      if (!b.alive) continue;
      ctx.fillStyle = b.color;
      ctx.globalAlpha = b.hp > 1 ? 1 : 0.78;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 10;
      rrect(b.x, b.y, b.w, b.h, 4);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
      // блик
      ctx.fillStyle = "rgba(255,255,255,.18)";
      rrect(b.x + 3, b.y + 2.5, b.w - 6, 3, 2);
      ctx.fill();
    }

    // падающие бонусы
    for (const p of powerups) {
      const kind = POWER_KINDS.find(k => k.id === p.kind) || POWER_KINDS[0];
      ctx.fillStyle = kind.color;
      ctx.shadowColor = kind.color;
      ctx.shadowBlur = 12;
      rrect(p.x - 9, p.y - 6, 18, 12, 6);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(8,12,20,.9)";
      ctx.font = '700 9px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(kind.letter, p.x, p.y + 0.5);
    }

    // частицы
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life * 1.6);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;

    // платформа
    const pg = ctx.createLinearGradient(paddle.x - paddle.w / 2, 0, paddle.x + paddle.w / 2, 0);
    pg.addColorStop(0, "#38f0c8");
    pg.addColorStop(1, "#5b9cff");
    ctx.fillStyle = pg;
    ctx.shadowColor = "rgba(56,240,200,.7)";
    ctx.shadowBlur = 14;
    rrect(paddle.x - paddle.w / 2, paddle.y - paddle.h / 2, paddle.w, paddle.h, paddle.h / 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // мячи
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "rgba(255,255,255,.85)";
    ctx.shadowBlur = 14;
    for (const b of balls) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // подсказка при приклеенном мяче
    if (balls.length && balls.every(b => b.stuck) && state === "play") {
      ctx.fillStyle = "rgba(232,241,255,.5)";
      ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText("клик или пробел — запуск", W / 2, H - 52);
    }

    // активные бонусы
    const badges = [];
    if (effects.wide > 0) badges.push({ t: "широкая платформа " + Math.ceil(effects.wide) + "с", c: "#38f0c8" });
    if (effects.slow > 0) badges.push({ t: "медленный мяч " + Math.ceil(effects.slow) + "с", c: "#5b9cff" });
    if (badges.length) {
      ctx.font = '600 11px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      let bx = 8;
      for (const b of badges) {
        ctx.fillStyle = b.c;
        ctx.fillText(b.t, bx, 16);
        bx += ctx.measureText(b.t).width + 14;
      }
    }
  }

  // ---------- цикл ----------
  let last = 0;
  function loop(ts) {
    const dtRaw = last ? Math.min(ts - last, 60) : 16;
    last = ts;
    // дробим шаг, чтобы мяч не пролетал сквозь кирпичи
    let left = dtRaw / 1000;
    while (left > 0) {
      const d = Math.min(left, 0.004);
      step(d);
      left -= d;
    }
    draw();
    requestAnimationFrame(loop);
  }

  // ---------- ввод ----------
  function pointerToWorld(clientX) {
    const rect = stage.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * W;
  }

  stage.addEventListener("pointermove", e => {
    if (state !== "play") return;
    paddle.x = pointerToWorld(e.clientX);
    clampPaddle();
  });

  stage.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (state === "ready" || state === "over") { startGame(); return; }
    if (balls.length && balls.every(b => b.stuck)) launch();
  });

  window.addEventListener("keydown", e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === "ArrowLeft" || k === "a" || k === "ф") { keys.left = true; e.preventDefault(); }
    if (k === "ArrowRight" || k === "d" || k === "в") { keys.right = true; e.preventDefault(); }
    if (k === " " || k === "Enter") {
      e.preventDefault();
      if (state === "ready" || state === "over") startGame();
      else if (balls.length && balls.every(b => b.stuck)) launch();
    }
    if (k === "p" || k === "з") { e.preventDefault(); state === "play" ? pause() : resume(); }
    if (k === "r" || k === "к") { e.preventDefault(); startGame(); }
  }, { passive: false });

  window.addEventListener("keyup", e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === "ArrowLeft" || k === "a" || k === "ф") keys.left = false;
    if (k === "ArrowRight" || k === "d" || k === "в") keys.right = false;
  });

  els.ovBtn.addEventListener("click", () => {
    if (resumePending) {
      resumePending = false;
      state = "play";
      hideOverlay();
      draw();
      return;
    }
    if (state === "pause") resume();
    else if (state === "ready" || state === "over") startGame();
    else if (balls.length && balls.every(b => b.stuck)) launch();
  });
  els.pauseBtn.addEventListener("click", () => (state === "play" ? pause() : resume()));
  document.getElementById("restartBtn").addEventListener("click", startGame);
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "play") pause();
  });

  // ---------- старт ----------
  buildBricks();
  attachBalls();
  resize();
  draw();
  requestAnimationFrame(loop);

  // незаконченная партия из прошлого захода
  {
    const saved = readSave();
    if (saved) {
      preset = readCfg();
      gameLevel = Rec.level();
      best = Rec.read(GAME, gameLevel);
      level = saved.level || 1;
      score = saved.score || 0;
      lives = saved.lives || preset.lives;
      buildBricks();
      saved.alive.forEach((a, i) => {
        if (bricks[i] && !a) bricks[i].alive = false;
      });
      paddle.w = preset.paddle;
      attachBalls();
      state = "ready";
      resumePending = true;
      updateHud();
      draw();
      showOverlay("Продолжить партию?", "Уровень " + level + ", счёт " + score + ". Кнопка «Заново» начнёт новую.", score, "Продолжить");
    }
  }

  // демо-состояние для скриншотов в справочнике: ?demo=1
  if (typeof location !== "undefined" && location.search.indexOf("demo") !== -1) {
    startGame();
    bricks.forEach((b, i) => { if (i % 7 === 3 || i > 30) b.alive = false; });
    score = 340;
    level = 2;
    balls = [
      { x: 168, y: 236, vx: 130, vy: -180, r: 6, stuck: false },
      { x: 300, y: 190, vx: -140, vy: -150, r: 6, stuck: false },
    ];
    effects.wide = 9;
    paddle.w = paddleWidth();
    spawnPower(236, 214, "slow");
    state = "pause";
    hideOverlay();
    updateHud();
    draw();
  }

  // API для тестов и консоли
  window.__breakout = {
    getState: () => state,
    getScore: () => score,
    getLives: () => lives,
    getLevel: () => level,
    getBricks: () => bricks.map(b => ({ ...b })),
    getAliveCount: () => aliveBricks().length,
    getBall: () => (balls[0] ? { x: balls[0].x, y: balls[0].y, vx: balls[0].vx, vy: balls[0].vy, r: balls[0].r, stuck: balls[0].stuck } : null),
    getBalls: () => balls.map(b => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.r, stuck: b.stuck })),
    getBallCount: () => balls.length,
    addBall: (x, y, vx, vy) => {
      const b = { x, y, vx, vy, r: 6, stuck: false };
      balls.push(b);
      return b;
    },
    killBall: i => { if (balls[i]) balls[i].dead = true; },
    getPaddle: () => ({ ...paddle }),
    setBall: (x, y, vx, vy) => {
      balls = [{ x, y, vx, vy, r: 6, stuck: false }];
    },
    setPaddle: x => { paddle.x = x; clampPaddle(); },
    setState: s => { state = s; },
    setLives: n => { lives = n; updateHud(); },
    killBricks: () => bricks.forEach(b => (b.alive = false)),
    start: () => { startGame(); },
    launch: () => launch(),
    step: dt => step(dt),
    world: { W, H },
    getPreset: () => ({ ...preset }),
    getPowerups: () => powerups.map(p => ({ ...p })),
    spawnPower: (x, y, type) => spawnPower(x, y, type),
    collectAt: (x, y, type) => {
      const p = spawnPower(x, y, type);
      if (!p) return null;
      p.y = paddle.y - 2;
      p.x = paddle.x;
      stepPowerups(0.001);
      return { effects: { ...effects }, lives, paddleW: paddle.w };
    },
    getEffects: () => ({ ...effects }),
    getPaddleWidth: () => paddle.w,
    hasSave: () => !!readSave(),
  };
})();

/* Понг на двоих · Neon Arcade — локальный кооп на одном экране.
   Левый игрок: W/S. Правый: ↑/↓ (и геймпад). Матч до 7 очков.
   window.__pong — API для тестов и консоли. */
(() => {
  "use strict";

  const W = 480;
  const H = 320;
  const WIN_SCORE = 7;
  const PADDLE_W = 10;

  const SFX = window.SFX || { play() {} };
  const Stats = window.Stats || { finish: () => [], toast: () => {} };
  const readCfg = () => (window.Settings ? window.Settings.params("breakout") : { speed: 250, paddle: 78 });
  let preset = readCfg();

  const canvas = document.getElementById("cv");
  const ctx = canvas.getContext("2d");
  const stage = document.getElementById("stage");

  const els = {
    left: document.getElementById("scoreLeft"),
    right: document.getElementById("scoreRight"),
    to: document.getElementById("scoreTo"),
    best: document.getElementById("bestLeft"),
    ov: document.getElementById("ov"),
    ovTitle: document.getElementById("ovTitle"),
    ovText: document.getElementById("ovText"),
    ovScore: document.getElementById("ovScore"),
    ovBtn: document.getElementById("ovBtn"),
    pauseBtn: document.getElementById("pauseBtn"),
  };

  // ---------- состояние ----------
  let paddles = [
    { x: 18, y: H / 2, h: 66, vx: 0, dir: 0 },              // левый (W/S)
    { x: W - 18, y: H / 2, h: 66, vx: 0, dir: 0 },          // правый (стрелки)
  ];
  let ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, r: 6, stuck: true };
  let score = [0, 0];
  let state = "ready";         // ready | play | pause | over
  let serveTo = Math.random() < 0.5 ? -1 : 1;
  let keys = {};
  let rally = 0;
  // рекорды по сложности: модуль records.js, а без него — тот же ключ напрямую
  const GAME = "pong";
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
  let gameLevel = Rec.level();       // сложность текущего матча — по ней и рекорд
  let bestLeft = 0;

  Rec.migrate(GAME);
  bestLeft = Rec.read(GAME, gameLevel);
  els.to.textContent = WIN_SCORE;
  paintBest();

  function paintBest() {
    els.best.textContent = bestLeft;
    const card = els.best.parentNode;
    if (card && card.setAttribute) {
      card.setAttribute("title", "Рекорд левого на сложности «" + (Rec.names[gameLevel] || gameLevel) + "»");
    }
  }

  const baseSpeed = () => Math.round(preset.speed * 0.9);
  const paddleH = () => Math.round((preset.paddle || 78) * 0.85);

  function resetBall() {
    ball.x = W / 2;
    ball.y = H / 2 + (Math.random() - 0.5) * 60;
    ball.vx = 0;
    ball.vy = 0;
    ball.stuck = true;
    rally = 0;
  }

  function serve() {
    if (!ball.stuck) return;
    const s = baseSpeed();
    const angle = (Math.random() - 0.5) * 0.6;
    ball.vx = Math.cos(angle) * s * serveTo;
    ball.vy = Math.sin(angle) * s;
    ball.stuck = false;
    SFX.play("click");
  }

  // ---------- физика ----------
  const MAX_RALLY = 12;                 // после стольких отскоков скорость растёт
  const MAX_ANGLE = 0.9;                // максимальный угол отскока от горизонтали, рад (~52°)
  const HALF_W = PADDLE_W / 2;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ballSpeed = () => baseSpeed() + Math.min(rally, MAX_RALLY) * 14;

  function bounceWalls() {
    if (ball.y - ball.r < 0) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); SFX.play("brick"); }
    if (ball.y + ball.r > H) { ball.y = H - ball.r; ball.vy = -Math.abs(ball.vy); SFX.play("brick"); }
  }

  // Отскок от платформы. Ловим пересечение её передней грани за шаг (prev -> ball),
  // поэтому мяч не проскакивает сквозь платформу даже на большой скорости,
  // а ставится точно в точку касания с внешней (игровой) стороны.
  // dir: +1 — мяч улетает вправо (левая платформа), -1 — влево (правая).
  function hitPaddle(p, left, prev) {
    const dir = left ? 1 : -1;
    const face = left ? p.x + HALF_W : p.x - HALF_W;      // передняя грань платформы

    // мяч должен лететь в платформу: влево для левой, вправо для правой
    if (prev.vx * dir > 0) return false;

    const prevEdge = left ? prev.x - ball.r : prev.x + ball.r;   // край мяча, ближний к платформе
    const curEdge = left ? ball.x - ball.r : ball.x + ball.r;

    // 1) за шаг пересекли грань (основной случай)
    const crossed = left ? (prevEdge >= face && curEdge <= face) : (prevEdge <= face && curEdge >= face);
    // 2) мяч уже задел грань, но ещé на игровой стороне (страховка от перекрытия)
    const inside = left ? (ball.x > p.x && curEdge < face) : (ball.x < p.x && curEdge > face);
    if (!crossed && !inside) return false;

    // точка касания по вертикали — в момент пересечения грани, а не в конце шага
    let t = 0;
    if (crossed) {
      const span = curEdge - prevEdge;
      t = Math.abs(span) > 1e-6 ? clamp((face - prevEdge) / span, 0, 1) : 0;
    }
    const contactY = clamp(prev.y + (ball.y - prev.y) * t, ball.r, H - ball.r);

    // попал ли мяч по высоте платформы (с учётом его радиуса)
    const dy = contactY - p.y;
    if (Math.abs(dy) > p.h / 2 + ball.r) return false;

    // смещение от центра платформы, зажатое в -1..1: край даёт максимальный, но всегда безопасный угол
    const offset = clamp(dy / (p.h / 2), -1, 1);
    rally = Math.min(rally + 1, MAX_RALLY);
    const s = ballSpeed();
    const angle = offset * MAX_ANGLE;                     // ниже центра — вниз, выше — вверх (для обеих платформ)

    ball.x = left ? face + ball.r : face - ball.r;        // ставим на игровую сторону грани
    ball.y = contactY;
    ball.vx = dir * Math.cos(angle) * s;
    ball.vy = Math.sin(angle) * s;
    SFX.play("paddle");
    return true;
  }

  function point(who) {
    score[who]++;
    SFX.play("level");
    serveTo = who === 0 ? 1 : -1;
    resetBall();
    updateHud();

    if (score[who] >= WIN_SCORE) {
      state = "over";
      const won = who === 0;
      const record = Rec.save(GAME, gameLevel, score[0]);
      if (record) bestLeft = score[0];
      Stats.toast(Stats.finish("pong", { win: won, score: score[0] }));
      updateHud();
      SFX.play(won ? "win" : "die");
      showOverlay(
        won ? "Левый победил!" : "Правый победил!",
        "Матч до " + WIN_SCORE + ". Счёт " + score[0] + " : " + score[1] + "." +
          (record ? " Новый рекорд левого на сложности «" + (Rec.names[gameLevel] || gameLevel) + "»!" : " Сыграем ещё?"),
        score[0] + " : " + score[1],
        "Ещё матч"
      );
    }
  }

  function step(dt) {
    if (state !== "play") return;

    // платформы
    const speed = 330;
    for (let i = 0; i < paddles.length; i++) {
      const p = paddles[i];
      p.y += p.dir * speed * dt;
      const half = p.h / 2;
      if (p.y < half) p.y = half;
      if (p.y > H - half) p.y = H - half;
    }

    if (ball.stuck) return;

    const prev = { x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy };
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    bounceWalls();
    hitPaddle(paddles[0], true, prev);
    hitPaddle(paddles[1], false, prev);

    if (ball.x + ball.r < 0) point(1);
    else if (ball.x - ball.r > W) point(0);
  }

  // ---------- поток ----------
  function startGame() {
    preset = readCfg();
    gameLevel = Rec.level();
    bestLeft = Rec.read(GAME, gameLevel);
    paintBest();
    paddles[0] = { x: 18, y: H / 2, h: paddleH(), vx: 0, dir: 0 };
    paddles[1] = { x: W - 18, y: H / 2, h: paddleH(), vx: 0, dir: 0 };
    score = [0, 0];
    rally = 0;
    serveTo = Math.random() < 0.5 ? -1 : 1;
    resetBall();
    state = "play";
    hideOverlay();
    updateHud();
  }

  function pause() {
    if (state !== "play") return;
    state = "pause";
    showOverlay("Пауза", "Матч на паузе. Продолжаем?", null, "Продолжить");
  }

  function resume() {
    if (state !== "pause") return;
    state = "play";
    hideOverlay();
  }

  function updateHud() {
    els.left.textContent = score[0];
    els.right.textContent = score[1];
    paintBest();
  }

  // сложность сменили, пока матч не идёт — показываем рекорд нового уровня
  if (window.Settings && window.Settings.onChange) {
    window.Settings.onChange(() => {
      if (state === "play" || state === "pause") return;
      gameLevel = Rec.level();
      bestLeft = Rec.read(GAME, gameLevel);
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

  // ---------- ввод ----------
  function onKey(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    if (k === "w" || k === "ц") { keys.up1 = true; e.preventDefault(); }
    if (k === "s" || k === "ы") { keys.down1 = true; e.preventDefault(); }
    if (k === "ArrowUp") { keys.up2 = true; e.preventDefault(); }
    if (k === "ArrowDown") { keys.down2 = true; e.preventDefault(); }

    if (k === " " || k === "Enter") {
      e.preventDefault();
      if (state === "ready" || state === "over") startGame();
      else if (ball.stuck) serve();
    }
    if (k === "p" || k === "з") { e.preventDefault(); state === "play" ? pause() : resume(); }
    if (k === "r" || k === "к") { e.preventDefault(); startGame(); }
  }

  window.addEventListener("keydown", onKey, { passive: false });
  window.addEventListener("keyup", e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === "w" || k === "ц") keys.up1 = false;
    if (k === "s" || k === "ы") keys.down1 = false;
    if (k === "ArrowUp") keys.up2 = false;
    if (k === "ArrowDown") keys.down2 = false;
  });

  function applyKeys() {
    paddles[0].dir = (keys.up1 ? -1 : 0) + (keys.down1 ? 1 : 0);
    paddles[1].dir = (keys.up2 ? -1 : 0) + (keys.down2 ? 1 : 0);
  }

  // касания: слева — левая платформа, справа — правая
  let touches = { left: null, right: null };
  stage.addEventListener("pointerdown", e => {
    if (state === "ready" || state === "over") { startGame(); return; }
    if (ball.stuck) { serve(); return; }
    const rect = stage.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    if (x < W / 2) touches.left = y;
    else touches.right = y;
  });

  stage.addEventListener("pointermove", e => {
    if (touches.left === null && touches.right === null) return;
    const rect = stage.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    if (x < W / 2 && touches.left !== null) touches.left = y;
    if (x >= W / 2 && touches.right !== null) touches.right = y;
  });

  stage.addEventListener("pointerup", () => { touches.left = null; touches.right = null; });
  stage.addEventListener("pointercancel", () => { touches.left = null; touches.right = null; });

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

    // центральная линия
    ctx.strokeStyle = "rgba(91,156,255,.18)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 12]);
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.stroke();
    ctx.setLineDash([]);

    // крупный счёт по центру
    ctx.font = '700 54px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(232,241,255,.10)";
    ctx.fillText(String(score[0]), W / 2 - 70, H / 2);
    ctx.fillText(String(score[1]), W / 2 + 70, H / 2);

    // платформы
    const colors = ["#38f0c8", "#ff4d7d"];
    paddles.forEach((p, i) => {
      ctx.fillStyle = colors[i];
      ctx.shadowColor = colors[i];
      ctx.shadowBlur = 14;
      rrect(p.x - PADDLE_W / 2, p.y - p.h / 2, PADDLE_W, p.h, PADDLE_W / 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    });

    // мяч
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "rgba(255,255,255,.9)";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // подсказка при подаче
    if (ball.stuck && state === "play") {
      ctx.fillStyle = "rgba(232,241,255,.55)";
      ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
      ctx.fillText("пробел / клик — подача", W / 2, H - 22);
    }
  }

  // ---------- цикл ----------
  let last = 0;
  function loop(ts) {
    const dtRaw = last ? Math.min(ts - last, 60) : 16;
    last = ts;

    applyKeys();

    // касания двигают платформы к пальцу
    if (touches.left !== null) paddles[0].dir = Math.max(-1, Math.min(1, (touches.left - paddles[0].y) / 12));
    if (touches.right !== null) paddles[1].dir = Math.max(-1, Math.min(1, (touches.right - paddles[1].y) / 12));

    let left = dtRaw / 1000;
    while (left > 0) {
      const d = Math.min(left, 0.004);
      step(d);
      left -= d;
    }
    draw();
    requestAnimationFrame(loop);
  }

  // ---------- кнопки ----------
  els.ovBtn.addEventListener("click", () => {
    if (state === "pause") resume();
    else if (state === "ready" || state === "over") startGame();
    else if (ball.stuck) serve();
  });
  els.pauseBtn.addEventListener("click", () => (state === "play" ? pause() : resume()));
  document.getElementById("restartBtn").addEventListener("click", startGame);
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "play") pause();
  });

  // ---------- старт ----------
  paddles[0].h = paddleH();
  paddles[1].h = paddleH();
  resetBall();
  resize();
  updateHud();
  requestAnimationFrame(loop);

  // демо-состояние для скриншотов: ?demo=1
  if (typeof location !== "undefined" && location.search.indexOf("demo") !== -1) {
    startGame();
    score = [3, 4];
    ball = { x: 300, y: 150, vx: 260, vy: -90, r: 6, stuck: false };
    paddles[0].y = 210;
    paddles[1].y = 120;
    rally = 4;
    state = "pause";
    hideOverlay();
    updateHud();
    draw();
  }

  // API для тестов и консоли
  window.__pong = {
    getState: () => state,
    getScore: () => score.slice(),
    getBall: () => ({ x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, r: ball.r, stuck: ball.stuck }),
    getPaddles: () => paddles.map(p => ({ x: p.x, y: p.y, h: p.h, dir: p.dir })),
    setBall: (x, y, vx, vy) => { ball = { x, y, vx, vy, r: 6, stuck: false }; },
    getBallSpeed: () => Math.hypot(ball.vx, ball.vy),
    getFace: i => (i === 0 ? paddles[0].x + HALF_W : paddles[1].x - HALF_W),
    maxAngle: MAX_ANGLE,
    setPaddle: (i, y) => { if (paddles[i]) paddles[i].y = y; },
    serve: () => serve(),
    start: () => startGame(),
    pause: () => pause(),
    resume: () => resume(),
    step: dt => step(dt),
    setState: s => { state = s; },
    setScore: (a, b) => { score = [a, b]; updateHud(); },
    winScore: WIN_SCORE,
    paddleW: PADDLE_W,
    world: { W, H },
    getPreset: () => ({ ...preset }),
  };
})();

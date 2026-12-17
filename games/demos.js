/* Демо-анимации игр Neon Arcade.
   Один и тот же модуль рисует живой экран автомата на главной и «видеоинструкции»
   в справочнике: маленькая партия играет сама, без ввода, и показывает механику игры.

   Использование:
     window.Demos.mount(canvas, "snake");      // snake | 2048 | tetris | breakout | mines | pong
   Модуль сам останавливается, когда канвас вне экрана, вкладка скрыта
   или у пользователя включён prefers-reduced-motion (тогда рисуется один кадр). */
(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[(Math.random() * arr.length) | 0];

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    if (r < 0) r = 0;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function bg(ctx, W, H) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0c0819");
    g.addColorStop(1, "#04030a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function glow(ctx, color, blur) { ctx.shadowColor = color; ctx.shadowBlur = blur; }
  function noGlow(ctx) { ctx.shadowBlur = 0; ctx.shadowColor = "transparent"; }

  const M = {};
  const ALIAS = { "2048": "g2048", g2048: "g2048", snake: "snake", pong: "pong", tetris: "tetris", breakout: "breakout", mines: "mines" };

  /* ===================== понг ===================== */
  M.pong = (ctx, W, H) => {
    const PW = Math.max(4, W * 0.02);
    const PH = H * 0.17;
    const MARGIN = W * 0.05;
    const r = Math.max(3, W * 0.011);
    const S = { l: { y: H / 2 - PH / 2, v: 0 }, r: { y: H / 2 - PH / 2, v: 0 },
      b: { x: W / 2, y: H / 2, vx: 0, vy: 0 }, score: { l: 0, r: 0 } };

    const serve = dir => {
      S.b.x = W / 2;
      S.b.y = H / 2 + rnd(-H * 0.12, H * 0.12);
      const sp = W * (0.36 + Math.random() * 0.08);
      const ang = rnd(-0.3, 0.3);
      S.b.vx = Math.cos(ang) * sp * dir;
      S.b.vy = Math.sin(ang) * sp;
    };
    serve(Math.random() < 0.5 ? 1 : -1);

    function ai(p, target, maxSpeed, s) {
      const want = clamp((target - (p.y + PH / 2)) * 7, -maxSpeed, maxSpeed);
      p.v += (want - p.v) * clamp(s * 9, 0, 1);
      p.y = clamp(p.y + p.v * s, 4, H - PH - 4);
    }

    function move(s) {
      const b = S.b;
      const steps = clamp(Math.ceil((Math.abs(b.vx) + Math.abs(b.vy)) * s / 5), 1, 5);
      const h = s / steps;
      for (let i = 0; i < steps; i++) {
        b.x += b.vx * h;
        b.y += b.vy * h;
        if (b.y < r + 3) { b.y = r + 3; b.vy = Math.abs(b.vy); }
        if (b.y > H - r - 3) { b.y = H - r - 3; b.vy = -Math.abs(b.vy); }

        if (b.vx < 0 && b.x - r <= MARGIN + PW && b.x > MARGIN - 8 &&
            b.y > S.l.y && b.y < S.l.y + PH) {
          b.x = MARGIN + PW + r;
          b.vx = Math.abs(b.vx) * 1.04;
          b.vy = clamp(b.vy + ((b.y - (S.l.y + PH / 2)) / PH) * H * 1.1, -H * 1.1, H * 1.1);
        }
        if (b.vx > 0 && b.x + r >= W - MARGIN - PW && b.x < W - MARGIN + 8 &&
            b.y > S.r.y && b.y < S.r.y + PH) {
          b.x = W - MARGIN - PW - r;
          b.vx = -Math.abs(b.vx) * 1.04;
          b.vy = clamp(b.vy + ((b.y - (S.r.y + PH / 2)) / PH) * H * 1.1, -H * 1.1, H * 1.1);
        }
        if (b.x < -40) { S.score.r++; serve(1); break; }
        if (b.x > W + 40) { S.score.l++; serve(-1); break; }
      }
    }

    function draw() {
      bg(ctx, W, H);
      ctx.strokeStyle = "rgba(168,107,255,.22)";
      ctx.lineWidth = Math.max(1, W * 0.004);
      ctx.setLineDash([W * 0.018, W * 0.024]);
      ctx.beginPath();
      ctx.moveTo(W / 2, H * 0.03);
      ctx.lineTo(W / 2, H * 0.97);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = "700 " + Math.round(H * 0.14) + "px 'Cascadia Mono',Consolas,monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(255,61,129,.42)";
      ctx.fillText(String(S.score.l), W / 2 - W * 0.13, H * 0.19);
      ctx.fillStyle = "rgba(56,240,200,.42)";
      ctx.fillText(String(S.score.r), W / 2 + W * 0.13, H * 0.19);

      glow(ctx, "rgba(56,240,200,.9)", W * 0.035);
      ctx.fillStyle = "#38f0c8";
      rr(ctx, MARGIN, S.l.y, PW, PH, PW / 2); ctx.fill();
      glow(ctx, "rgba(255,61,129,.9)", W * 0.035);
      ctx.fillStyle = "#ff3d81";
      rr(ctx, W - MARGIN - PW, S.r.y, PW, PH, PW / 2); ctx.fill();

      glow(ctx, "rgba(255,255,255,.95)", W * 0.045);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(S.b.x, S.b.y, r, 0, TAU);
      ctx.fill();
      noGlow(ctx);
    }

    return {
      tick(dt) {
        const s = dt / 1000;
        ai(S.l, S.b.x < W / 2 ? S.b.y : H / 2, H * 2.6, s);
        ai(S.r, S.b.x > W / 2 ? S.b.y : H / 2, H * 2.3, s);
        move(s);
        draw();
      },
    };
  };

  /* ===================== змейка ===================== */
  M.snake = (ctx, W, H) => {
    const side = Math.min(W, H) * 0.94;
    const N = 15;
    const cell = side / N;
    const ox = (W - side) / 2;
    const oy = (H - side) / 2;
    const MAXLEN = 11;

    let snake, dir, food, acc, pulses;

    function placeFood() {
      let guard = 0;
      do {
        food = { x: (Math.random() * N) | 0, y: (Math.random() * N) | 0 };
        guard++;
      } while (guard < 200 && snake.some(s => s.x === food.x && s.y === food.y));
    }

    function reset() {
      snake = [{ x: 7, y: 7 }, { x: 6, y: 7 }, { x: 5, y: 7 }];
      dir = { x: 1, y: 0 };
      pulses = 0;
      acc = 0;
      placeFood();
    }

    const free = (x, y) =>
      x >= 0 && y >= 0 && x < N && y < N && !snake.some(s => s.x === x && s.y === y);

    function step() {
      const head = snake[0];
      const options = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }]
        .filter(d => !(d.x === -dir.x && d.y === -dir.y))
        .filter(d => free(head.x + d.x, head.y + d.y));

      if (!options.length) { reset(); return; }

      options.sort((a, b) => {
        const da = Math.abs(head.x + a.x - food.x) + Math.abs(head.y + a.y - food.y);
        const db = Math.abs(head.x + b.x - food.x) + Math.abs(head.y + b.y - food.y);
        return da - db;
      });
      dir = options[0];

      const next = { x: head.x + dir.x, y: head.y + dir.y };
      snake.unshift(next);
      if (next.x === food.x && next.y === food.y) {
        pulses++;
        placeFood();
      } else {
        snake.pop();
      }
      if (snake.length > MAXLEN) reset();
    }

    function draw(now) {
      bg(ctx, W, H);
      const boardX = ox - cell * 0.35;
      const boardY = oy - cell * 0.35;
      const boardS = side + cell * 0.7;
      ctx.fillStyle = "rgba(120,80,40,.10)";
      rr(ctx, boardX, boardY, boardS, boardS, cell * 0.5);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,194,61,.16)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.strokeStyle = "rgba(255,255,255,.035)";
      for (let i = 1; i < N; i++) {
        ctx.beginPath();
        ctx.moveTo(ox + i * cell, oy);
        ctx.lineTo(ox + i * cell, oy + side);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ox, oy + i * cell);
        ctx.lineTo(ox + side, oy + i * cell);
        ctx.stroke();
      }

      // еда — пульсирующая сфера
      const t = (now % 1400) / 1400;
      const pr = cell * (0.26 + 0.06 * Math.sin(t * TAU));
      glow(ctx, "rgba(255,61,129,.9)", cell * 0.7);
      ctx.fillStyle = "#ff3d81";
      ctx.beginPath();
      ctx.arc(ox + (food.x + 0.5) * cell, oy + (food.y + 0.5) * cell, pr, 0, TAU);
      ctx.fill();
      noGlow(ctx);

      // тело: от горячего хвоста к мятной голове
      for (let i = snake.length - 1; i >= 0; i--) {
        const s = snake[i];
        const k = i / Math.max(1, snake.length - 1);
        const hue = 168 + k * 130;
        const light = 88 - k * 26;
        ctx.fillStyle = "hsl(" + hue + " 82% " + light + "%)";
        if (i === 0) glow(ctx, "rgba(56,240,200,.85)", cell * 0.8);
        const pad = i === 0 ? cell * 0.08 : cell * 0.14;
        rr(ctx, ox + s.x * cell + pad, oy + s.y * cell + pad,
          cell - pad * 2, cell - pad * 2, cell * 0.3);
        ctx.fill();
        noGlow(ctx);
      }
    }

    reset();
    return {
      tick(dt, now) {
        acc += dt;
        while (acc > 125) { acc -= 125; step(); }
        draw(now || 0);
      },
    };
  };

  /* ===================== 2048 ===================== */
  M.g2048 = (ctx, W, H) => {
    const N = 4;
    const side = Math.min(W, H) * 0.9;
    const cell = side / N;
    const ox = (W - side) / 2;
    const oy = (H - side) / 2;
    const COLORS = {
      2: "#4a3524", 4: "#5e4229", 8: "#7c4f2c", 16: "#9e5a2e", 32: "#c9673a",
      64: "#ef7049", 128: "#ff8a4d", 256: "#ffa93d", 512: "#ffc23d",
      1024: "#ff3d81", 2048: "#ff7ac2",
    };

    let board, acc, pop, moves;

    function add() {
      const free = [];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!board[y][x]) free.push([x, y]);
      if (!free.length) return;
      const p = pick(free);
      board[p[1]][p[0]] = Math.random() < 0.9 ? 2 : 4;
    }

    function reset() {
      board = Array.from({ length: N }, () => Array(N).fill(0));
      add(); add();
      acc = 0; pop = 1; moves = 0;
    }

    // порядок обхода клеток для каждого направления: 0 влево, 1 вверх, 2 вправо, 3 вниз
    const LINES = [[], [], [], []];
    for (let d = 0; d < 4; d++) {
      for (let i = 0; i < N; i++) {
        const line = [];
        for (let j = 0; j < N; j++) {
          let x, y;
          if (d === 0) { x = j; y = i; }
          else if (d === 1) { x = i; y = j; }
          else if (d === 2) { x = N - 1 - j; y = i; }
          else { x = i; y = N - 1 - j; }
          line.push([x, y]);
        }
        LINES[d].push(line);
      }
    }

    function slideOn(bd, d) {
      const nb = bd.map(row => row.slice());
      let moved = false, gain = 0;
      for (const line of LINES[d]) {
        const vals = line.map(([x, y]) => nb[y][x]).filter(v => v);
        const out = [];
        for (let i = 0; i < vals.length; i++) {
          if (i + 1 < vals.length && vals[i] === vals[i + 1]) {
            out.push(vals[i] * 2);
            gain += vals[i] * 2;
            i++;
          } else out.push(vals[i]);
        }
        line.forEach(([x, y], i) => {
          const v = out[i] || 0;
          if (nb[y][x] !== v) moved = true;
          nb[y][x] = v;
        });
      }
      return { board: nb, moved, gain };
    }

    const empties = bd => bd.reduce((n, row) => n + row.filter(v => !v).length, 0);

    function choose() {
      const opts = [];
      for (let d = 0; d < 4; d++) {
        const res = slideOn(board, d);
        if (!res.moved) continue;
        const score = res.gain * 2 + empties(res.board) * 1.5 + (d === 3 ? 2.5 : 0);
        opts.push({ d, score });
      }
      if (!opts.length) return -1;
      opts.sort((a, b) => b.score - a.score);
      return opts[0].d;
    }

    function draw(now) {
      bg(ctx, W, H);
      ctx.fillStyle = "rgba(255,194,61,.07)";
      rr(ctx, ox - cell * 0.12, oy - cell * 0.12, side + cell * 0.24, side + cell * 0.24, cell * 0.24);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,194,61,.2)";
      ctx.lineWidth = 1;
      ctx.stroke();

      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const pad = cell * 0.08;
          ctx.fillStyle = "rgba(255,255,255,.035)";
          rr(ctx, ox + x * cell + pad, oy + y * cell + pad, cell - pad * 2, cell - pad * 2, cell * 0.14);
          ctx.fill();
        }
      }

      const swell = 1 + 0.09 * pop;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const v = board[y][x];
          if (!v) continue;
          const pad = cell * 0.08;
          const w = (cell - pad * 2) * swell;
          const h = (cell - pad * 2) * swell;
          const cx = ox + x * cell + cell / 2;
          const cy = oy + y * cell + cell / 2;
          const col = COLORS[v] || "#ff7ac2";
          glow(ctx, v >= 128 ? "rgba(255,194,61,.55)" : "rgba(255,122,77,.35)", cell * 0.22);
          ctx.fillStyle = col;
          rr(ctx, cx - w / 2, cy - h / 2, w, h, cell * 0.14);
          ctx.fill();
          noGlow(ctx);

          const text = String(v);
          const size = cell * (text.length > 3 ? 0.3 : text.length > 2 ? 0.36 : 0.42);
          ctx.font = "800 " + Math.round(size) + "px 'Segoe UI',system-ui,sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = v >= 8 ? "#1b0f06" : "#ffe6cf";
          ctx.fillText(text, cx, cy + size * 0.04);
        }
      }
    }

    reset();
    return {
      tick(dt, now) {
        acc += dt;
        if (pop > 0) pop = Math.max(0, pop - dt / 180);
        if (acc > 620) {
          acc = 0;
          const d = choose();
          if (d < 0) { reset(); }
          else {
            const res = slideOn(board, d);
            board = res.board;
            add();
            pop = 1;
            if (++moves > 90) reset();
          }
        }
        draw(now || 0);
      },
    };
  };

  /* ===================== тетрис ===================== */
  M.tetris = (ctx, W, H) => {
    const COLS = 10;
    const ROWS = 18;
    const cell = Math.min(W * 0.5 / COLS, H * 0.94 / ROWS);
    const bw = cell * COLS;
    const bh = cell * ROWS;
    const ox = (W - bw) / 2;
    const oy = (H - bh) / 2;

    const COLORS = { I: "#38f0c8", O: "#ffc23d", T: "#a86bff", S: "#4ade80", Z: "#ff3d81", J: "#5b9cff", L: "#ff8a4d" };
    const BASE = {
      I: [[0, 0], [1, 0], [2, 0], [3, 0]],
      O: [[0, 0], [1, 0], [0, 1], [1, 1]],
      T: [[0, 0], [1, 0], [2, 0], [1, 1]],
      S: [[1, 0], [2, 0], [0, 1], [1, 1]],
      Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
      J: [[0, 0], [0, 1], [1, 1], [2, 1]],
      L: [[2, 0], [0, 1], [1, 1], [2, 1]],
    };

    const ROTS = {};
    for (const key in BASE) {
      ROTS[key] = [BASE[key]];
      for (let i = 1; i < 4; i++) {
        const prev = ROTS[key][i - 1];
        const size = Math.max.apply(null, prev.map(p => Math.max(p[0], p[1]))) + 1;
        ROTS[key].push(prev.map(([x, y]) => [size - 1 - y, x]));
      }
    }

    let board, active, clear, acc, pieces;

    const emptyBoard = () => Array.from({ length: ROWS }, () => Array(COLS).fill(null));

    function fits(bd, pts, px, py) {
      return pts.every(([x, y]) => {
        const bx = px + x;
        const by = py + y;
        return bx >= 0 && bx < COLS && by < ROWS && (by < 0 || !bd[by][bx]);
      });
    }

    function landY(bd, pts, px) {
      let y = -3;
      while (fits(bd, pts, px, y + 1)) y++;
      return fits(bd, pts, px, y) ? y : null;
    }

    function evaluate(bd, pts, px, py) {
      const nb = bd.map(row => row.slice());
      for (const [x, y] of pts) {
        const by = py + y;
        if (by >= 0) nb[by][px + x] = "x";
      }
      const heights = [];
      let holes = 0, lines = 0, bump = 0;
      for (let x = 0; x < COLS; x++) {
        let h = 0;
        for (let y = 0; y < ROWS; y++) {
          if (nb[y][x]) { h = ROWS - y; break; }
        }
        heights.push(h);
      }
      for (let x = 0; x < COLS; x++) {
        let seen = false;
        for (let y = 0; y < ROWS; y++) {
          if (nb[y][x]) seen = true;
          else if (seen) holes++;
        }
      }
      for (let x = 1; x < COLS; x++) bump += Math.abs(heights[x] - heights[x - 1]);
      for (let y = 0; y < ROWS; y++) if (nb[y].every(v => v)) lines++;
      const agg = heights.reduce((a, b) => a + b, 0);
      return -0.51 * agg + 0.76 * lines * 4 - 0.36 * holes * 2 - 0.18 * bump;
    }

    function bestPlacement(bd) {
      let best = null;
      for (const key in ROTS) {
        const seen = new Set();
        for (const rot of ROTS[key]) {
          const sig = rot.map(p => p.join(",")).sort().join("|");
          if (seen.has(sig)) continue;
          seen.add(sig);
          for (let px = -1; px < COLS; px++) {
            const py = landY(bd, rot, px);
            if (py === null) continue;
            const score = evaluate(bd, rot, px, py);
            if (!best || score > best.score) best = { key, rot, px, py, score };
          }
        }
      }
      return best;
    }

    function spawn() {
      const p = bestPlacement(board);
      if (!p) { reset(); return; }
      if (board[0].some(v => v) || board[1].some(v => v)) { reset(); return; }
      // стартуем с видимой верхней строки, чтобы первый кадр анимации не был пустым
      active = { key: p.key, rot: p.rot, x: p.px, y: Math.min(0, p.py), target: p.py };
    }

    function lock() {
      for (const [x, y] of active.rot) {
        const by = active.target + y;
        const bx = active.x + x;
        if (by >= 0 && by < ROWS && bx >= 0 && bx < COLS) board[by][bx] = active.key;
      }
      active = null;
      const rows = [];
      for (let y = 0; y < ROWS; y++) if (board[y].every(v => v)) rows.push(y);
      if (rows.length) clear = { rows, t: 0 };
      else spawn();
    }

    function reset() {
      board = emptyBoard();
      active = null;
      clear = null;
      acc = 0;
      pieces = 0;
      spawn();
    }

    function block(x, y, w, h, color, alpha) {
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      glow(ctx, color, Math.max(4, w * 0.35));
      ctx.fillStyle = color;
      rr(ctx, x + 1, y + 1, w - 2, h - 2, Math.min(3, w * 0.22));
      ctx.fill();
      noGlow(ctx);
      ctx.globalAlpha = 1;
    }

    function draw() {
      bg(ctx, W, H);
      // стакан
      ctx.fillStyle = "rgba(255,194,61,.05)";
      rr(ctx, ox - 4, oy - 4, bw + 8, bh + 8, 8);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,194,61,.18)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.strokeStyle = "rgba(255,255,255,.035)";
      for (let x = 1; x < COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(ox + x * cell, oy);
        ctx.lineTo(ox + x * cell, oy + bh);
        ctx.stroke();
      }
      for (let y = 1; y < ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(ox, oy + y * cell);
        ctx.lineTo(ox + bw, oy + y * cell);
        ctx.stroke();
      }

      const flashing = clear ? clear.rows : [];
      for (let y = 0; y < ROWS; y++) {
        const flash = flashing.indexOf(y) !== -1;
        for (let x = 0; x < COLS; x++) {
          const v = board[y][x];
          if (!v) continue;
          if (flash) block(ox + x * cell, oy + y * cell, cell, cell, "#fff6e0", 0.9);
          else block(ox + x * cell, oy + y * cell, cell, cell, COLORS[v] || "#ffc23d", 1);
        }
      }

      if (active) {
        // призрак падения
        ctx.strokeStyle = "rgba(255,255,255,.16)";
        for (const [x, y] of active.rot) {
          const by = active.target + y;
          if (by < 0) continue;
          rr(ctx, ox + (active.x + x) * cell + 2, oy + by * cell + 2, cell - 4, cell - 4, 3);
          ctx.stroke();
        }
        for (const [x, y] of active.rot) {
          const by = active.y + y;
          if (by < -1) continue;
          block(ox + (active.x + x) * cell, oy + by * cell, cell, cell, COLORS[active.key], 1);
        }
      }
    }

    reset();
    return {
      tick(dt) {
        if (clear) {
          clear.t += dt;
          if (clear.t > 280) {
            for (const y of clear.rows) {
              board.splice(y, 1);
              board.unshift(Array(COLS).fill(null));
            }
            clear = null;
            spawn();
          }
        } else if (active) {
          active.y = Math.min(active.target, active.y + (dt / 1000) * 26);
          if (active.y >= active.target) { lock(); pieces++; }
        }
        draw();
      },
    };
  };

  /* ===================== арканоид ===================== */
  M.breakout = (ctx, W, H) => {
    const COLS = 8;
    const ROWS = 4;
    const PAD_H = Math.max(5, H * 0.022);
    const PAD_W = W * 0.19;
    const PAD_Y = H * 0.9;
    const r = Math.max(3, H * 0.018);
    const brickW = (W * 0.88) / COLS;
    const brickH = H * 0.052;
    const top = H * 0.09;
    const left = (W - brickW * COLS) / 2;
    const palette = ["#ff7a4d", "#ffc23d", "#38f0c8", "#a86bff"];

    let bricks, ball, padX, padV, score, lost;

    function resetBricks() {
      bricks = [];
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          bricks.push({ x: left + x * brickW, y: top + y * (brickH + H * 0.014), alive: true, c: palette[y % palette.length] });
        }
      }
    }

    function resetBall() {
      ball = { x: W / 2, y: PAD_Y - PAD_H - r, vx: (Math.random() < 0.5 ? -1 : 1) * W * 0.26, vy: -H * 0.5 };
      lost = 0;
    }

    function reset() {
      resetBricks();
      resetBall();
      padX = W / 2 - PAD_W / 2;
      padV = 0;
      score = 0;
    }

    function move(s) {
      // платформа догоняет мяч
      const want = clamp((ball.x - (padX + PAD_W / 2)) * 5.5, -W * 1.6, W * 1.6);
      padV += (want - padV) * clamp(s * 10, 0, 1);
      padX = clamp(padX + padV * s, 0, W - PAD_W);

      ball.x += ball.vx * s;
      ball.y += ball.vy * s;

      if (ball.x < r) { ball.x = r; ball.vx = Math.abs(ball.vx); }
      if (ball.x > W - r) { ball.x = W - r; ball.vx = -Math.abs(ball.vx); }
      if (ball.y < r) { ball.y = r; ball.vy = Math.abs(ball.vy); }

      // платформа
      if (ball.vy > 0 && ball.y + r >= PAD_Y && ball.y - r < PAD_Y + PAD_H * 2 &&
          ball.x > padX - r && ball.x < padX + PAD_W + r) {
        ball.y = PAD_Y - r;
        const off = (ball.x - (padX + PAD_W / 2)) / (PAD_W / 2);
        ball.vy = -Math.abs(ball.vy);
        ball.vx = clamp(ball.vx + off * W * 0.5, -W * 0.8, W * 0.8);
      }

      // плитки
      for (const b of bricks) {
        if (!b.alive) continue;
        if (ball.x + r < b.x || ball.x - r > b.x + brickW - 2 ||
            ball.y + r < b.y || ball.y - r > b.y + brickH) continue;
        const overlapY = Math.min(ball.y + r - b.y, b.y + brickH - (ball.y - r));
        const overlapX = Math.min(ball.x + r - b.x, b.x + brickW - (ball.x - r));
        if (overlapY < overlapX) ball.vy = -ball.vy;
        else ball.vx = -ball.vx;
        b.alive = false;
        score++;
        break;
      }

      if (ball.y - r > H) { resetBall(); }
      if (bricks.every(b => !b.alive)) resetBricks();
    }

    function draw() {
      bg(ctx, W, H);
      for (const b of bricks) {
        if (!b.alive) continue;
        glow(ctx, b.c, H * 0.03);
        ctx.fillStyle = b.c;
        rr(ctx, b.x, b.y, brickW - 3, brickH - 2, Math.min(4, brickH * 0.28));
        ctx.fill();
        noGlow(ctx);
      }

      glow(ctx, "rgba(56,240,200,.9)", W * 0.03);
      ctx.fillStyle = "#38f0c8";
      rr(ctx, padX, PAD_Y, PAD_W, PAD_H, PAD_H / 2);
      ctx.fill();

      glow(ctx, "rgba(255,255,255,.95)", W * 0.035);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, r, 0, TAU);
      ctx.fill();
      noGlow(ctx);

      ctx.font = "700 " + Math.round(H * 0.045) + "px 'Cascadia Mono',Consolas,monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(255,194,61,.75)";
      ctx.fillText("+" + score, left, top - H * 0.02);
    }

    reset();
    return {
      tick(dt) {
        const s = Math.min(dt / 1000, 0.05);
        move(s);
        draw();
      },
    };
  };

  /* ===================== сапёр ===================== */
  M.mines = (ctx, W, H) => {
    const N = 9;
    const MINES = 10;
    const side = Math.min(W, H) * 0.9;
    const cell = side / N;
    const ox = (W - side) / 2;
    const oy = (H - side) / 2;
    const NUM = ["", "#8fd0ff", "#7bd88f", "#ff8a5c", "#ff3d81", "#ffc23d", "#a86bff", "#38f0c8", "#ffd6e8"];

    let cells, order, opened, acc, done, doneT;

    const at = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? cells[y * N + x] : null);
    const neighbours = c => {
      const out = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const n = at(c.x + dx, c.y + dy);
          if (n) out.push(n);
        }
      }
      return out;
    };

    function reset() {
      cells = [];
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) cells.push({ x, y, mine: false, open: false, flag: false, near: 0 });
      }
      const idx = cells.map((_, i) => i);
      for (let i = idx.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        const t = idx[i]; idx[i] = idx[j]; idx[j] = t;
      }
      for (let i = 0; i < MINES; i++) cells[idx[i]].mine = true;
      for (const c of cells) {
        if (c.mine) { c.near = -1; continue; }
        c.near = neighbours(c).filter(n => n.mine).length;
      }
      order = cells.filter(c => !c.mine)
        .sort((a, b) => (Math.abs(a.x - 4) + Math.abs(a.y - 4)) - (Math.abs(b.x - 4) + Math.abs(b.y - 4)));
      opened = 0;
      acc = 0;
      done = false;
      doneT = 0;
    }

    function open(c, depth) {
      if (!c || c.open || c.flag || c.mine) return;
      c.open = true;
      opened++;
      if (c.near === 0 && depth < 5) {
        for (const n of neighbours(c)) open(n, depth + 1);
      }
    }

    function draw() {
      bg(ctx, W, H);
      ctx.font = "700 " + Math.round(cell * 0.5) + "px 'Segoe UI',system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (const c of cells) {
        const x = ox + c.x * cell;
        const y = oy + c.y * cell;
        const pad = cell * 0.06;
        if (c.open) {
          ctx.fillStyle = "rgba(255,240,220,.06)";
          rr(ctx, x + pad, y + pad, cell - pad * 2, cell - pad * 2, cell * 0.14);
          ctx.fill();
          if (c.near === 0) {
            ctx.fillStyle = "rgba(255,240,220,.2)";
            ctx.beginPath();
            ctx.arc(x + cell / 2, y + cell / 2, cell * 0.05, 0, TAU);
            ctx.fill();
          } else if (c.near > 0) {
            ctx.fillStyle = NUM[c.near] || "#fff";
            ctx.fillText(String(c.near), x + cell / 2, y + cell / 2 + 1);
          } else if (c.mine) {
            ctx.fillStyle = "#ff3d81";
            ctx.fillText("✸", x + cell / 2, y + cell / 2 + 1);
          }
        } else {
          const g = ctx.createLinearGradient(x, y, x, y + cell);
          g.addColorStop(0, c.flag ? "#4a2f20" : "#2b2036");
          g.addColorStop(1, c.flag ? "#33200f" : "#1d1529");
          ctx.fillStyle = g;
          rr(ctx, x + pad, y + pad, cell - pad * 2, cell - pad * 2, cell * 0.14);
          ctx.fill();
          if (c.flag) {
            ctx.fillStyle = "#ffc23d";
            glow(ctx, "rgba(255,194,61,.8)", cell * 0.4);
            ctx.fillText("⚑", x + cell / 2, y + cell / 2 + 1);
            noGlow(ctx);
          }
        }
      }
    }

    reset();
    return {
      tick(dt) {
        acc += dt;
        if (done) {
          doneT += dt;
          if (doneT > 1500) reset();
        } else if (acc > 380) {
          acc = 0;
          const closed = order.filter(c => !c.open && !c.flag);
          if (closed.length) open(closed[0], 0);
          if (opened > 22 && Math.random() < 0.5) {
            const mines = cells.filter(c => c.mine && !c.flag);
            if (mines.length && opened < 32) mines[(Math.random() * mines.length) | 0].flag = true;
          }
          const safe = cells.filter(c => !c.mine);
          if (safe.every(c => c.open)) {
            for (const c of cells) if (c.mine) c.flag = true;
            done = true;
          }
        }
        draw();
      },
    };
  };

  window.Demos = { mount, kinds: Object.keys(M) };

  function mount(canvas, kind, opts) {
    if (!canvas || typeof canvas.getContext !== "function") return null;
    const make = M[ALIAS[kind] || kind];
    if (!make) return null;

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const W = canvas.width;
    const H = canvas.height;
    const demo = make(ctx, W, H, opts || {});
    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

    let raf = 0;
    let running = false;
    let visible = true;
    let last = 0;

    // первый кадр рисуем сразу: страница не мигает пустым экраном
    demo.tick(16, 700);

    function loop(now) {
      if (!running) return;
      const dt = last ? clamp(now - last, 0, 64) : 16;
      last = now;
      if (!document.hidden && visible) demo.tick(dt, now);
      raf = requestAnimationFrame(loop);
    }

    function start() {
      if (reduce || running) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(loop);
    }

    function stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    // один статичный кадр: показываем механику, но ничего не двигаем
    if (reduce) {
      demo.tick(16, 900);
    } else if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(es => {
        for (const e of es) {
          visible = e.isIntersecting;
          if (visible) start(); else stop();
        }
      }, { threshold: 0.12 });
      io.observe(canvas);
    } else {
      start();
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
      else if (visible) start();
    });

    return { start, stop, kind, demo, reduce };
  }
})();

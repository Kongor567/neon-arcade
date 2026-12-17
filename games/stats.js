/* Статистика и достижения · Neon Arcade.
   Stats.finish(game, {score, win, level, extra}) — записать итог партии.
   Stats.all() — всё для хаба. Достижения хранятся в localStorage. */
window.Stats = (() => {
  "use strict";

  const KEY = "neon-stats-v1";

  const GAMES = [
    { id: "snake", name: "Змейка", icon: "🐍" },
    { id: "g2048", name: "2048", icon: "🧩" },
    { id: "tetris", name: "Тетрис", icon: "🟪" },
    { id: "breakout", name: "Арканоид", icon: "🕹️" },
    { id: "mines", name: "Сапёр", icon: "💣" },
    { id: "pong", name: "Понг на двоих", icon: "🏓" },
  ];

  // достижение = условие над накопленной статистикой и итогом партии
  const ACHIEVEMENTS = [
    {
      id: "first-play",
      name: "Первая партия",
      hint: "Сыграй любую игру до конца",
      icon: "🎬",
      test: (s) => total(s) >= 1,
    },
    {
      id: "ten-plays",
      name: "Разогрелся",
      hint: "10 завершённых партий",
      icon: "🔥",
      test: (s) => total(s) >= 10,
    },
    {
      id: "fifty-plays",
      name: "Ветеран аркады",
      hint: "50 завершённых партий",
      icon: "🎖️",
      test: (s) => total(s) >= 50,
    },
    {
      id: "all-games",
      name: "Всё попробовал",
      hint: "Сыграй в каждую из шести игр",
      icon: "🧭",
      test: (s) => GAMES.every(g => (s.plays[g.id] || 0) > 0),
    },
    {
      id: "snake-100",
      name: "Длинный хвост",
      hint: "100 очков в змейке",
      icon: "🐍",
      test: (s) => (s.best.snake || 0) >= 100,
    },
    {
      id: "snake-300",
      name: "Анаконда",
      hint: "300 очков в змейке",
      icon: "🐲",
      test: (s) => (s.best.snake || 0) >= 300,
    },
    {
      id: "g2048-win",
      name: "2048!",
      hint: "Собери целевую плитку",
      icon: "🧩",
      test: (s) => s.wins.g2048 > 0,
    },
    {
      id: "g2048-no-undo",
      name: "Без откатов",
      hint: "Победи в 2048, ни разу не отменив ход",
      icon: "🚫",
      test: (s) => s.flags.g2048NoUndoWin === true,
    },
    {
      id: "tetris-1000",
      name: "Стакан полон",
      hint: "1000 очков в тетрисе",
      icon: "🟪",
      test: (s) => (s.best.tetris || 0) >= 1000,
    },
    {
      id: "tetris-5000",
      name: "Тетрис-мастер",
      hint: "5000 очков в тетрисе",
      icon: "🏆",
      test: (s) => (s.best.tetris || 0) >= 5000,
    },
    {
      id: "breakout-3",
      name: "Пробивная сила",
      hint: "Дойди до 3 уровня в арканоиде",
      icon: "🕹️",
      test: (s) => (s.bestLevel.breakout || 0) >= 3,
    },
    {
      id: "mines-win",
      name: "Сапёр-новичок",
      hint: "Разминируй поле",
      icon: "💣",
      test: (s) => s.wins.mines > 0,
    },
    {
      id: "mines-hard",
      name: "Эксперт",
      hint: "Победи в сапёра 16×16",
      icon: "🎯",
      test: (s) => s.flags.minesHardWin === true,
    },
    {
      id: "mines-no-hint",
      name: "Своим умом",
      hint: "Победи в сапёра без подсказок",
      icon: "🧠",
      test: (s) => s.flags.minesNoHintWin === true,
    },
    {
      id: "pong-win",
      name: "Дуэлянт",
      hint: "Выиграй партию в понг",
      icon: "🏓",
      test: (s) => s.wins.pong > 0,
    },
  ];

  const total = s => GAMES.reduce((sum, g) => sum + (s.plays[g.id] || 0), 0);

  const blank = () => ({
    plays: {},
    wins: {},
    best: {},
    bestLevel: {},
    flags: {},
    unlocked: {},
    lastPlayed: 0,
  });

  let state = blank();

  // перечитать состояние из localStorage (старт и соседняя вкладка, где только что сыграли)
  function load() {
    state = blank();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = Object.assign(blank(), parsed);
        for (const k of ["plays", "wins", "best", "bestLevel", "flags", "unlocked"]) {
          state[k] = Object.assign({}, parsed[k] || {});
        }
      }
    } catch (e) {
      state = blank();
    }
  }

  load();

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function evaluate() {
    const unlocked = [];
    for (const a of ACHIEVEMENTS) {
      if (state.unlocked[a.id]) continue;
      let ok = false;
      try {
        ok = !!a.test(state);
      } catch (e) {
        ok = false;
      }
      if (ok) {
        state.unlocked[a.id] = Date.now();
        unlocked.push(a);
      }
    }
    return unlocked;
  }

  // записать итог партии; возвращает список новых достижений
  function finish(game, result) {
    result = result || {};
    state.plays[game] = (state.plays[game] || 0) + 1;
    if (result.win) state.wins[game] = (state.wins[game] || 0) + 1;

    if (typeof result.score === "number" && result.score > (state.best[game] || 0)) {
      state.best[game] = result.score;
    }
    if (typeof result.level === "number" && result.level > (state.bestLevel[game] || 0)) {
      state.bestLevel[game] = result.level;
    }
    if (result.flags) Object.assign(state.flags, result.flags);
    state.lastPlayed = Date.now();

    const unlocked = evaluate();
    save();
    return unlocked;
  }

  // разблокировать достижение напрямую (например, из подсказки в сапёре)
  function setFlag(name, value) {
    state.flags[name] = value;
    const unlocked = evaluate();
    save();
    return unlocked;
  }

  function all() {
    return {
      games: GAMES,
      plays: Object.assign({}, state.plays),
      wins: Object.assign({}, state.wins),
      best: Object.assign({}, state.best),
      bestLevel: Object.assign({}, state.bestLevel),
      total: total(state),
      achievements: ACHIEVEMENTS.map(a => ({
        id: a.id,
        name: a.name,
        hint: a.hint,
        icon: a.icon,
        unlocked: !!state.unlocked[a.id],
      })),
      unlockedCount: Object.keys(state.unlocked).length,
      achievementsTotal: ACHIEVEMENTS.length,
    };
  }

  function reset() {
    state = blank();
    save();
  }

  // маленький тост о новом достижении (если есть DOM)
  function toast(list) {
    if (!list || !list.length || typeof document === "undefined" || !document.body) return;
    const box = document.createElement("div");
    box.style.cssText = [
      "position:fixed", "left:50%", "bottom:18px", "transform:translateX(-50%)",
      "z-index:80", "display:flex", "flex-direction:column", "gap:8px", "pointer-events:none",
      "font:600 12px/1.4 'Segoe UI',system-ui,sans-serif",
    ].join(";");
    for (const a of list) {
      const item = document.createElement("div");
      item.textContent = a.icon + "  " + a.name;
      item.style.cssText = [
        "background:linear-gradient(135deg,rgba(255,194,61,.96),rgba(255,61,129,.92))",
        "color:#1b0a12", "padding:10px 16px", "border-radius:12px",
        "box-shadow:0 12px 30px -12px rgba(0,0,0,.9), 0 0 0 1px rgba(255,194,61,.45)",
        "letter-spacing:.04em", "font-weight:700",
      ].join(";");
      box.appendChild(item);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 3600);
  }

  return { finish, all, reset, reload: load, toast, setFlag, games: GAMES, achievements: ACHIEVEMENTS.map(a => a.id) };
})();

/* Рекорды по сложности · Neon Arcade.
   Один ключ на игру и сложность: neon-<игра>-best-<easy|normal|hard>.
   Раньше ключ был общий (neon-<игра>-best), и рекорд с лёгкой сложности
   путался с честным рекордом на сложной — теперь он переезжает в «обычную»
   при первом чтении (migrate).

   window.Records:
     level()                 — текущая сложность из Settings (или "normal")
     key(game, level)        — имя ключа в localStorage
     read(game, level)       — рекорд (0 — ещё нет)
     write(game, level, v)   — записать как есть
     save(game, level, v)    — записать, только если лучше; true — новый рекорд
     all(game)               — { easy, normal, hard }
     migrate(game)           — перенести старый общий рекорд в «обычную»
     every()                 — все рекорды всех игр: [{ id, icon, name, level, value }]
*/
window.Records = (() => {
  "use strict";

  const LEVELS = ["easy", "normal", "hard"];
  const NAMES = { easy: "лёгкая", normal: "обычная", hard: "сложная" };
  const SHORT = { easy: "лёгк.", normal: "обычн.", hard: "сложн." };

  const GAMES = [
    { id: "snake", icon: "🐍", name: "Змейка", unit: "" },
    { id: "2048", icon: "🧩", name: "2048", unit: "" },
    { id: "tetris", icon: "🟪", name: "Тетрис", unit: "" },
    { id: "breakout", icon: "🕹️", name: "Арканоид", unit: "" },
    { id: "mines", icon: "💣", name: "Сапёр", unit: " с" },
    { id: "pong", icon: "🏓", name: "Понг на двоих", unit: "" },
  ];

  function current() {
    try {
      const lv = window.Settings ? window.Settings.get() : "normal";
      return LEVELS.indexOf(lv) === -1 ? "normal" : lv;
    } catch (e) {
      return "normal";
    }
  }

  // если сложность не передана — берём текущую из Settings
  function norm(level) {
    return LEVELS.indexOf(level) === -1 ? current() : level;
  }

  function key(game, level) {
    return "neon-" + game + "-best-" + norm(level);
  }

  function legacyKey(game) {
    return "neon-" + game + "-best";
  }

  function num(k) {
    try {
      const v = Number(localStorage.getItem(k) || 0);
      return isFinite(v) && v > 0 ? v : 0;
    } catch (e) {
      return 0;
    }
  }

  function read(game, level) {
    return num(key(game, level));
  }

  function write(game, level, value) {
    try {
      localStorage.setItem(key(game, level), String(value));
    } catch (e) {}
  }

  // старый рекорд без сложности не выбрасываем: переносим в «обычную»
  function migrate(game) {
    const old = num(legacyKey(game));
    if (!old) return false;
    if (old > read(game, "normal")) write(game, "normal", old);
    try {
      localStorage.removeItem(legacyKey(game));
    } catch (e) {}
    return true;
  }

  // сохранить результат, если он лучше рекорда на этой сложности
  function save(game, level, value) {
    if (!(value > 0) || !isFinite(value)) return false;
    if (!(value > read(game, level))) return false;
    write(game, level, value);
    return true;
  }

  function all(game) {
    const out = {};
    for (const lv of LEVELS) out[lv] = read(game, lv);
    return out;
  }

  function every() {
    const out = [];
    for (const g of GAMES) {
      for (const lv of LEVELS) {
        out.push({ id: g.id, icon: g.icon, name: g.name, unit: g.unit, level: lv, value: read(g.id, lv) });
      }
    }
    return out;
  }

  return {
    key,
    legacyKey,
    read,
    write,
    save,
    all,
    migrate,
    every,
    level: current,
    levels: LEVELS.slice(),
    names: NAMES,
    short: SHORT,
    list: GAMES,
    games: GAMES.map(g => g.id),
  };
})();

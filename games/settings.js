/* Сложность · Neon Arcade — один общий выбор для всех игр.
   Settings.params("snake") → набор параметров под текущую сложность.
   Модуль сам вставляет кнопку-переключатель в шапку страницы. */
window.Settings = (() => {
  "use strict";

  const KEY = "neon-difficulty";
  const ORDER = ["easy", "normal", "hard"];
  const NAMES = { easy: "лёгкая", normal: "обычная", hard: "сложная" };

  const PRESETS = {
    snake: {
      easy: { size: 16, tick: 190, step: 3, min: 90, wrap: true },
      normal: { size: 20, tick: 155, step: 4, min: 62, wrap: false },
      hard: { size: 24, tick: 120, step: 5, min: 48, wrap: false },
    },
    "2048": {
      easy: { spawn4: 0.06, target: 1024, undos: 3 },
      normal: { spawn4: 0.1, target: 2048, undos: 1 },
      hard: { spawn4: 0.3, target: 4096, undos: 0 },
    },
    tetris: {
      easy: { startLevel: 1, speedBase: 950, speedStep: 60, min: 110 },
      normal: { startLevel: 1, speedBase: 800, speedStep: 70, min: 90 },
      hard: { startLevel: 5, speedBase: 700, speedStep: 78, min: 60 },
    },
    breakout: {
      easy: { lives: 5, paddle: 96, speed: 235, speedStep: 20 },
      normal: { lives: 3, paddle: 78, speed: 250, speedStep: 28 },
      hard: { lives: 2, paddle: 62, speed: 290, speedStep: 34 },
    },
    mines: {
      easy: { size: 9, mines: 10 },
      normal: { size: 12, mines: 22 },
      hard: { size: 16, mines: 40 },
    },
  };

  let current = "normal";
  try {
    const saved = localStorage.getItem(KEY);
    if (ORDER.includes(saved)) current = saved;
  } catch (e) {}

  let button = null;

  function get() {
    return current;
  }

  function name(level) {
    return NAMES[level || current];
  }

  // параметры игры под текущую сложность
  function params(game) {
    const set = PRESETS[game];
    if (!set) return {};
    return set[current] || set.normal;
  }

  function paramsFor(game, level) {
    const set = PRESETS[game];
    if (!set) return {};
    return set[level] || set.normal;
  }

  function set(level) {
    if (!ORDER.includes(level) || level === current) return current;
    current = level;
    try {
      localStorage.setItem(KEY, level);
    } catch (e) {}
    paint();
    window.dispatchEvent(new CustomEvent("neon-difficulty", { detail: { level } }));
    return current;
  }

  function cycle() {
    const i = ORDER.indexOf(current);
    return set(ORDER[(i + 1) % ORDER.length]);
  }

  function onChange(cb) {
    window.addEventListener("neon-difficulty", e => cb(e.detail.level));
  }

  function paint() {
    if (!button) return;
    button.textContent = "сложность: " + NAMES[current];
    button.dataset.level = current;
    button.setAttribute("aria-label", "Сложность: " + NAMES[current] + ". Клик — сменить");
    button.title = "Клик — сменить сложность (лёгкая → обычная → сложная)";
  }

  function mount() {
    if (button) return;

    initA11y();
    initPwa();

    const style = document.createElement("style");
    style.textContent = [
      ".nv-diff{margin-left:auto;font:600 11px/1 'Segoe UI',system-ui,sans-serif;",
      "letter-spacing:.1em;text-transform:uppercase;color:#cfdcf2;",
      "background:rgba(91,156,255,.1);border:1px solid rgba(91,156,255,.26);",
      "border-radius:8px;padding:6px 9px;cursor:pointer;transition:.15s;white-space:nowrap}",
      ".nv-diff:hover{background:rgba(91,156,255,.2);color:#eaf3ff}",
      ".nv-diff[data-level='easy']{color:#7affd9;border-color:rgba(56,240,200,.4)}",
      ".nv-diff[data-level='hard']{color:#ff9ecb;border-color:rgba(255,77,125,.4)}",
      ".nv-help{margin-left:8px;display:inline-grid;place-items:center;width:26px;height:26px;",
      "border-radius:8px;border:1px solid rgba(91,156,255,.26);background:rgba(91,156,255,.1);",
      "color:#bcd4f5;font:700 12px/1 'Segoe UI',system-ui,sans-serif;text-decoration:none;transition:.15s}",
      ".nv-help:hover{background:rgba(56,240,200,.18);color:#dcfff7;border-color:rgba(56,240,200,.45)}",
      ".nv-install{margin-left:8px;font:700 11px/1 'Segoe UI',system-ui,sans-serif;",
      "letter-spacing:.1em;text-transform:uppercase;cursor:pointer;white-space:nowrap;",
      "color:#04120e;background:linear-gradient(135deg,#38f0c8,#7affd9);border:0;",
      "border-radius:8px;padding:7px 10px;box-shadow:0 8px 20px -12px rgba(56,240,200,.9)}",
      ".nv-install:hover{filter:brightness(1.07)}",
      "@media (max-width:520px){.nv-diff{font-size:10px;padding:5px 7px}.nv-install{font-size:10px;padding:6px 8px}}",
    ].join("");
    document.head.appendChild(style);

    button = document.createElement("button");
    button.id = "difficultyBtn";
    button.type = "button";
    button.className = "nv-diff";
    button.addEventListener("click", () => {
      const level = cycle();
      if (window.SFX) window.SFX.play("click");
      // маленькая подсказка, что именно изменилось
      button.animate
        ? button.animate([{ transform: "scale(.94)" }, { transform: "scale(1)" }], { duration: 160 })
        : null;
      return level;
    });

    const header = document.querySelector("header");
    if (header) {
      const back = header.querySelector(".back");
      header.insertBefore(button, back || null);

      // ссылка на справочник с примерами
      const anchors = {
        "snake.html": "snake", "2048.html": "g2048", "tetris.html": "tetris",
        "breakout.html": "breakout", "minesweeper.html": "mines", "pong.html": "pong",
        "index.html": "top",
      };
      let file = "index.html";
      try {
        file = location.pathname.split("/").pop() || "index.html";
      } catch (e) {}
      const anchor = anchors[file] || "top";
      const help = document.createElement("a");
      help.className = "nv-help";
      help.href = (file === "index.html" ? "" : "../") + "guide.html#" + anchor;
      help.textContent = "?";
      help.title = "Как играть — справочник с примерами";
      help.setAttribute("aria-label", "Как играть");
      header.insertBefore(help, back || null);

      if (back) back.style.marginLeft = "8px";
      button.style.marginLeft = "auto";
    } else {
      document.body.appendChild(button);
    }
    paint();
    initInstall();
  }

  // ---------- установка как приложение ----------
  let installEvent = null;
  let installButton = null;

  function showInstallButton() {
    if (installButton) return;
    const header = document.querySelector("header");
    if (!header) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "installBtn";
    btn.className = "nv-install";
    btn.textContent = "⤓ установить";
    btn.title = "Установить Neon Arcade как приложение";
    btn.addEventListener("click", () => {
      if (!installEvent) return;
      installEvent.prompt();
      const choice = installEvent.userChoice;
      if (choice && choice.then) {
        choice.then(() => hideInstallButton()).catch(() => hideInstallButton());
      } else {
        hideInstallButton();
      }
      installEvent = null;
    });

    const back = header.querySelector(".back");
    header.insertBefore(btn, back || null);
    btn.style.marginLeft = "8px";
    installButton = btn;
  }

  function hideInstallButton() {
    if (installButton && installButton.remove) installButton.remove();
    installButton = null;
    installEvent = null;
  }

  function initInstall() {
    window.addEventListener("beforeinstallprompt", e => {
      // не показываем встроенную подсказку — предлагаем свою кнопку
      e.preventDefault();
      installEvent = e;
      showInstallButton();
    });
    window.addEventListener("appinstalled", hideInstallButton);
  }

  function initA11y() {
    const style = document.createElement("style");
    style.textContent = [
      ":focus-visible{outline:2px solid #7affd9;outline-offset:2px}",
      "@media (prefers-reduced-motion: reduce){",
      "*,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important;",
      "transition-duration:.001ms!important;scroll-behavior:auto!important}",
      "}",
    ].join("");
    document.head.appendChild(style);

    // счётчики читаются скринридером
    ["score", "len", "minesLeft", "flags", "time", "lives", "level", "lines"].forEach(id => {
      const el = document.getElementById(id);
      if (el && el.setAttribute) el.setAttribute("aria-live", "polite");
    });

    // игровое поле описываем как картинку
    const stage = document.querySelector(".stage");
    if (stage && stage.querySelector) {
      const cvs = stage.querySelector("canvas");
      if (cvs && cvs.setAttribute) {
        const title = String((typeof document !== "undefined" && document.title) || "Игра").split("·")[0].trim();
        cvs.setAttribute("role", "img");
        cvs.setAttribute("aria-label", title + " — игровое поле");
      }
    }
  }

  // PWA: манифест, цвет темы, офлайн-кэш
  // общий модуль games/pwa.js; если его почему-то нет — тот же код работает сам
  function initPwa() {
    if (typeof window !== "undefined" && window.PWA && window.PWA.init) return window.PWA.init();
    let prefix = "";
    let proto = "";
    try {
      if (location.pathname.indexOf("/games/") !== -1) prefix = "../";
      proto = String(location.protocol || "");
    } catch (e) {
      prefix = "";
    }

    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = prefix + "manifest.json";
    document.head.appendChild(link);

    const theme = document.createElement("meta");
    theme.name = "theme-color";
    theme.content = "#080b14";
    document.head.appendChild(theme);

    // iOS не читает иконки из манифеста — ему нужны свои мета-теги
    const appleIcon = document.createElement("link");
    appleIcon.rel = "apple-touch-icon";
    appleIcon.href = prefix + "icon-192.png";
    document.head.appendChild(appleIcon);

    const appleMetas = [
      ["apple-mobile-web-app-capable", "yes"],
      ["apple-mobile-web-app-status-bar-style", "black-translucent"],
      ["apple-mobile-web-app-title", "Neon Arcade"],
      ["mobile-web-app-capable", "yes"],
    ];
    for (const pair of appleMetas) {
      const m = document.createElement("meta");
      m.name = pair[0];
      m.content = pair[1];
      document.head.appendChild(m);
    }

    if (proto.indexOf("http") !== 0) {
      // с file:// установка и офлайн-кэш невозможны — просто подсказываем в консоль
      if (typeof console !== "undefined" && console.info) {
        console.info(
          "Neon Arcade: открой через http(s) — например, `npx serve .` в папке проекта, — " +
          "чтобы установить приложение на устройство и играть офлайн."
        );
      }
      return;
    }

    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register(prefix + "sw.js").catch(() => {});
    }

    // если приложение уже запущено как установленное — запоминаем это
    try {
      if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) {
        document.documentElement.setAttribute("data-standalone", "1");
      }
    } catch (e) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }

  return { get, name, params, paramsFor, set, cycle, onChange, levels: ORDER.slice(), data: PRESETS };
})();

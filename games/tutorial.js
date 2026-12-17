/* Первое знакомство с игрой.
   При первом запуске игры поверх поля показывается окно: живая анимация механики
   (games/demos.js), управление, правило в одну строку и кнопка «Понятно, играем».
   Показывается один раз на игру — флаг в localStorage под ключом neon-tutorial-<игра>.
   Кнопка «▶» в шапке игры открывает окно снова.

   Не показывается при ?demo=1 (скриншоты) и ?notutorial=1 (проверки вёрстки).

   API для консоли и тестов:
     Tutorial.show("snake")   — открыть окно (true / false)
     Tutorial.close()         — закрыть
     Tutorial.seen("snake")   — показывали ли уже
     Tutorial.reset("snake")  — сбросить флаг (или reset() для всех игр)
     Tutorial.markAll()       — отметить обучение просмотренным во всех играх
     Tutorial.auto("snake")   — показать, если ещё не показывали
     Tutorial.info()          — список игр с подсказками */
window.Tutorial = (() => {
  "use strict";

  const INFO = {
    snake: {
      demo: "snake",
      title: "Змейка",
      keys: "← ↑ ↓ → или W A S D · свайпы · Space — пауза",
      text: "Съел сферу — +10 очков и хвост длиннее. Врезался в стену или в себя — партия окончена.",
      anchor: "snake",
    },
    g2048: {
      demo: "2048",
      title: "2048",
      keys: "← ↑ ↓ → или свайпы · Z — отменить ход · R — заново",
      text: "Все плитки едут в одну сторону, одинаковые сливаются в удвоенную. Цель — плитка 2048.",
      anchor: "g2048",
    },
    tetris: {
      demo: "tetris",
      title: "Тетрис",
      keys: "← → двигать · ↑ поворот · ↓ ускорить · Space — сброс · C — запас",
      text: "Складывай фигуры, чтобы ряд заполнился целиком, — полный ряд исчезает. Стакан переполнился — конец партии.",
      anchor: "tetris",
    },
    breakout: {
      demo: "breakout",
      title: "Арканоид",
      keys: "Мышь, палец или ← → · Space — запустить мяч",
      text: "Отбивай мяч платформой и выбей все плитки. Упал мяч — минус жизнь.",
      anchor: "breakout",
    },
    mines: {
      demo: "mines",
      title: "Сапёр",
      keys: "Клик — открыть · правый клик — флажок",
      text: "Цифра говорит, сколько мин рядом. Первый клик всегда безопасен.",
      anchor: "mines",
    },
    pong: {
      demo: "pong",
      title: "Понг на двоих",
      keys: "W/S — левый игрок · ↑/↓ — правый · Space — подача",
      text: "Два игрока за одним экраном. Кто первым наберёт 7 очков, тот победил.",
      anchor: "pong",
    },
  };

  const CSS = [
    ".tut-back{position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;",
    "padding:14px;background:rgba(6,4,10,.82);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);",
    "animation:tut-in .18s ease-out}",
    ".tut-card{width:min(540px,100%);max-height:94vh;overflow:auto;text-align:center;",
    "background:linear-gradient(180deg,#1c1226,#0e0912);border:1px solid rgba(255,194,61,.34);",
    "border-radius:18px;padding:14px 14px 16px;color:#f4ece4;font-family:'Segoe UI',system-ui,-apple-system,sans-serif;",
    "box-shadow:0 30px 80px -30px #000, inset 0 0 0 1px rgba(255,61,129,.1)}",
    ".tut-kick{font:700 9.5px/1 'Cascadia Mono',Consolas,monospace;letter-spacing:.2em;text-transform:uppercase;",
    "color:#ffc98a;margin:2px 0 8px}",
    ".tut-card h2{margin:0 0 10px;font:800 clamp(17px,3.4vw,22px)/1.15 'Lucida Console',Monaco,monospace;",
    "letter-spacing:.03em;text-transform:uppercase;color:#fff3e2}",
    ".tut-demo{position:relative;border-radius:12px;overflow:hidden;border:1px solid rgba(255,194,61,.24);",
    "background:#05040a;margin-bottom:12px}",
    ".tut-demo canvas{display:block;width:100%;height:auto;aspect-ratio:16/9;background:#04030a}",
    ".tut-crt{position:absolute;inset:0;pointer-events:none;border-radius:11px;",
    "background:radial-gradient(120% 100% at 50% 50%,transparent 62%,rgba(0,0,0,.42) 100%),",
    "repeating-linear-gradient(180deg,rgba(0,0,0,.2) 0 1px,transparent 1px 3px)}",
    ".tut-tag{position:absolute;left:10px;bottom:10px;font:700 8.5px/1 'Cascadia Mono',Consolas,monospace;",
    "letter-spacing:.16em;text-transform:uppercase;color:#ffd7a1;background:rgba(5,4,10,.78);",
    "border:1px solid rgba(255,194,61,.32);padding:5px 8px;border-radius:5px;pointer-events:none}",
    ".tut-keys{font:700 11px/1.55 'Cascadia Mono',Consolas,monospace;letter-spacing:.03em;color:#ffd9a8;",
    "margin:0 0 6px;word-break:break-word}",
    ".tut-text{margin:0 0 14px;font-size:13px;line-height:1.6;color:#c9b8ab}",
    ".tut-row{display:flex;gap:12px;justify-content:center;align-items:center;flex-wrap:wrap}",
    ".tut-ok{font:800 11.5px/1 'Lucida Console',Monaco,monospace;letter-spacing:.14em;text-transform:uppercase;",
    "color:#1b0a12;background:linear-gradient(180deg,#38f0c8,#12c79f);border:0;border-radius:8px;",
    "padding:13px 20px;cursor:pointer;box-shadow:0 4px 0 #067a63, 0 16px 34px -18px rgba(56,240,200,.95)}",
    ".tut-ok:active{transform:translateY(2px);box-shadow:0 2px 0 #067a63}",
    ".tut-ok:focus-visible{outline:2px solid #ffc23d;outline-offset:3px}",
    ".tut-more{font-size:11.5px;letter-spacing:.06em;color:#c9b8ab;text-decoration:none;",
    "border-bottom:1px dashed rgba(255,194,61,.45);padding-bottom:1px}",
    ".tut-more:hover{color:#ffe9c7}",
    ".tut-skip{display:inline-flex;align-items:center;justify-content:center;gap:7px;margin:12px auto 0;",
    "font-size:11.5px;line-height:1.4;color:#b9a696;cursor:pointer;user-select:none;max-width:34ch}",
    ".tut-skip input{width:15px;height:15px;margin:0;accent-color:#ffc23d;cursor:pointer;flex:none}",
    ".tut-skip input:focus-visible{outline:2px solid #ffc23d;outline-offset:2px}",
    "button.nv-help.tut-open{padding:0;cursor:pointer}",
    "@keyframes tut-in{from{opacity:0}to{opacity:1}}",
    "@media (prefers-reduced-motion:reduce){.tut-back{animation:none}}",
  ].join("");

  const key = id => "neon-tutorial-" + id;
  let current = null;
  let styleAdded = false;

  function seen(id) {
    try { return localStorage.getItem(key(id)) === "1"; } catch (e) { return false; }
  }

  function mark(id) {
    try { localStorage.setItem(key(id), "1"); } catch (e) {}
  }

  function reset(id) {
    try {
      if (id) localStorage.removeItem(key(id));
      else for (const g in INFO) localStorage.removeItem(key(g));
    } catch (e) {}
  }

  // «больше не показывать» — отметить все игры просмотренными
  function markAll() {
    for (const g in INFO) mark(g);
  }

  function skipByQuery() {
    try {
      const q = new URLSearchParams(location.search);
      return q.has("demo") || q.has("notutorial");
    } catch (e) {
      return false;
    }
  }

  function addStyle() {
    if (styleAdded || document.getElementById("tut-style")) { styleAdded = true; return; }
    styleAdded = true;
    const st = document.createElement("style");
    st.id = "tut-style";
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // окно обучения; возвращает true, если открылось
  function show(id) {
    const info = INFO[id];
    if (!info || current) return false;
    if (typeof document === "undefined" || !document.body) return false;

    addStyle();

    const back = el("div", "tut-back");
    back.setAttribute("role", "dialog");
    back.setAttribute("aria-modal", "true");
    back.setAttribute("aria-labelledby", "tut-title");

    const card = el("div", "tut-card");
    card.appendChild(el("div", "tut-kick", "первый запуск · как играть"));

    const title = el("h2", "", info.title);
    title.id = "tut-title";
    card.appendChild(title);

    const demoBox = el("div", "tut-demo");
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    canvas.setAttribute("aria-label", "Анимация: " + info.title + " играет сама");
    demoBox.appendChild(canvas);
    demoBox.appendChild(el("div", "tut-crt"));
    demoBox.appendChild(el("span", "tut-tag", "демо · играет сама"));
    card.appendChild(demoBox);

    card.appendChild(el("p", "tut-keys", info.keys));
    card.appendChild(el("p", "tut-text", info.text));

    const row = el("div", "tut-row");
    const ok = el("button", "tut-ok", "Понятно, играем");
    ok.type = "button";
    const more = el("a", "tut-more", "Подробнее в справочнике");
    more.href = "../guide.html#" + info.anchor;
    row.appendChild(ok);
    row.appendChild(more);
    card.appendChild(row);

    // галочка «не показывать в других играх» — по умолчанию снята
    const skipWrap = el("label", "tut-skip");
    const skipBox = document.createElement("input");
    skipBox.type = "checkbox";
    skipBox.className = "tut-skip-box";
    skipWrap.appendChild(skipBox);
    skipWrap.appendChild(el("span", "", "не показывать в других играх"));
    card.appendChild(skipWrap);

    back.appendChild(card);

    let demo = null;

    // пока окно открыто, клавиши не доходят до игры (ловим на перехвате),
    // но не мешаем Tab, Esc и горячим клавишам браузера
    function swallow(e) {
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    }

    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        swallow(e);
        close(true);
        return;
      }
      if (e.key === "Tab" || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      swallow(e);
    }

    function onKeyUp(e) {
      if (e.key === "Tab" || e.ctrlKey || e.metaKey || e.altKey) return;
      swallow(e);
    }

    function close(save) {
      if (!current || current.id !== id) return;
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKeyUp, true);
      if (demo && demo.stop) demo.stop();
      if (back.parentNode) back.parentNode.removeChild(back);
      current = null;
      if (save !== false) {
        mark(id);
        if (skipBox.checked) markAll();
      }
    }

    ok.addEventListener("click", e => { e.preventDefault(); close(true); });
    more.addEventListener("click", () => close(true));
    back.addEventListener("click", e => { if (e.target === back) close(true); });

    document.body.appendChild(back);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKeyUp, true);
    current = { id, back, onKey, close };

    if (window.Demos) demo = Demos.mount(canvas, info.demo);
    try { ok.focus(); } catch (e) {}

    return true;
  }

  function close() {
    if (current) current.close(true);
  }

  // показать окно, если игру ещё не видели (и это не режим скриншотов)
  function auto(id) {
    if (!INFO[id] || skipByQuery() || seen(id)) return false;
    return show(id);
  }

  function addButton(id) {
    const header = document.querySelector("header");
    if (!header || header.querySelector(".tut-open")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "nv-help tut-open";
    btn.textContent = "▶";
    btn.title = "Как играть — короткая анимация";
    btn.setAttribute("aria-label", "Как играть — короткая анимация");
    btn.addEventListener("click", () => { show(id); });
    const back = header.querySelector(".back");
    header.insertBefore(btn, back || null);
  }

  function info() {
    const out = {};
    for (const id in INFO) out[id] = { demo: INFO[id].demo, title: INFO[id].title, anchor: INFO[id].anchor };
    return out;
  }

  function boot() {
    const body = document.body;
    const id = body && body.dataset ? body.dataset.game : "";
    if (!id || !INFO[id]) return;
    addButton(id);
    auto(id);
  }

  if (typeof document !== "undefined" && typeof window !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
  }

  return { show, close, auto, seen, reset, markAll, info, ids: Object.keys(INFO) };
})();

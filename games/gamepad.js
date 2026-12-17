/* Геймпад · Neon Arcade.
   Опрашивает Gamepad API и превращает нажатия в обычные клавиатурные события,
   поэтому все игры работают с геймпадом без единой строчки своего кода. */
window.Gamepad = (() => {
  "use strict";

  // кнопка геймпада → клавиша игры
  const BUTTON_MAP = {
    0: " ",      // A — действие (сброс фигуры, запуск мяча, открыть)
    1: "z",      // B — отмена / поворот против часовой
    2: "x",      // X — поворот
    3: "c",      // Y — запас фигуры
    8: "r",      // Back — заново
    9: "p",      // Start — пауза
    12: "ArrowUp",
    13: "ArrowDown",
    14: "ArrowLeft",
    15: "ArrowRight",
  };

  const DEADZONE = 0.45;
  const prev = {};              // какие кнопки были нажаты в прошлом кадре
  const prevAxis = { x: 0, y: 0 };
  let listening = false;
  let padsSeen = 0;

  const available = () => !!(navigator && navigator.getGamepads);

  function keydown(key) {
    try {
      window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    } catch (e) {}
  }

  function keyup(key) {
    try {
      window.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true }));
    } catch (e) {}
  }

  function press(id, key) {
    if (prev[id]) return;
    prev[id] = true;
    keydown(key);
  }

  function release(id, key) {
    if (!prev[id]) return;
    prev[id] = false;
    keyup(key);
  }

  function poll() {
    if (!available()) return;
    const pads = navigator.getGamepads();
    const pad = Array.prototype.slice.call(pads || []).find(p => p && p.connected);

    if (!pad) {
      // геймпад отключили — отпускаем всё, что было зажато
      for (const id in prev) {
        if (prev[id]) {
          const key = BUTTON_MAP[id] || "ArrowUp";
          release(id, key);
        }
      }
      return;
    }

    for (const id in BUTTON_MAP) {
      const btn = pad.buttons[Number(id)];
      const key = BUTTON_MAP[id];
      if (btn && btn.pressed) press("b" + id, key);
      else release("b" + id, key);
    }

    // левый стик — те же стрелки
    const ax = pad.axes[0] || 0;
    const ay = pad.axes[1] || 0;
    const dirs = [
      { id: "x-", key: "ArrowLeft", on: ax < -DEADZONE },
      { id: "x+", key: "ArrowRight", on: ax > DEADZONE },
      { id: "y-", key: "ArrowUp", on: ay < -DEADZONE },
      { id: "y+", key: "ArrowDown", on: ay > DEADZONE },
    ];
    for (const d of dirs) {
      if (d.on) press("a" + d.id, d.key);
      else release("a" + d.id, d.key);
    }
    prevAxis.x = ax;
    prevAxis.y = ay;
  }

  function start() {
    if (listening || !available()) return;
    listening = true;
    // опрос в том же темпе, что и кадры
    (function loop() {
      poll();
      requestAnimationFrame(loop);
    })();

    window.addEventListener("gamepadconnected", () => {
      padsSeen++;
      if (window.SFX && window.SFX.play) window.SFX.play("click");
      if (window.Stats && window.Stats.toast) {
        window.Stats.toast([{ icon: "🎮", name: "Геймпад подключён" }]);
      }
    });
  }

  if (typeof window !== "undefined" && window.requestAnimationFrame) start();

  return {
    poll,
    start,
    available,
    connected: () => {
      if (!available()) return false;
      return Array.prototype.slice.call(navigator.getGamepads() || []).some(p => p && p.connected);
    },
    map: BUTTON_MAP,
  };
})();

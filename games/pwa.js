/* PWA-обвязка для всех страниц · Neon Arcade.
   Добавляет link rel="manifest", цвет темы, иконку и мета-теги для iOS и регистрирует
   service worker (только на http/https — на file:// офлайн-кэш невозможен).
   Раньше это жило только в settings.js, поэтому главная, справочник и визитка
   оставались без манифеста и без офлайн-кэша, пока не откроешь хаб или игру.
   settings.js теперь просто зовёт window.PWA.init(), если модуль подключён. */
window.PWA = (() => {
  "use strict";

  let started = false;

  // из /games/*.html пути к корню на уровень выше
  function prefix() {
    try {
      return location.pathname.indexOf("/games/") !== -1 ? "../" : "";
    } catch (e) {
      return "";
    }
  }

  function addLink(rel, href) {
    const link = document.createElement("link");
    link.rel = rel;
    link.href = href;
    document.head.appendChild(link);
    return link;
  }

  function addMeta(name, content) {
    const meta = document.createElement("meta");
    meta.name = name;
    meta.content = content;
    document.head.appendChild(meta);
    return meta;
  }

  function init() {
    if (started) return false;
    started = true;

    let p = "";
    let proto = "";
    try {
      p = prefix();
      proto = String(location.protocol || "");
    } catch (e) {
      p = "";
    }

    if (document.head) {
      addLink("manifest", p + "manifest.json");
      addMeta("theme-color", "#080b14");
      addLink("apple-touch-icon", p + "icon-192.png");
      addMeta("apple-mobile-web-app-capable", "yes");
      addMeta("apple-mobile-web-app-status-bar-style", "black-translucent");
      addMeta("apple-mobile-web-app-title", "Neon Arcade");
      addMeta("mobile-web-app-capable", "yes");
    }

    if (proto.indexOf("http") !== 0) {
      // с file:// установка и офлайн-кэш невозможны — просто подсказываем в консоль
      if (typeof console !== "undefined" && console.info) {
        console.info(
          "Neon Arcade: открой через http(s) — например, `npx serve .` в папке проекта, — " +
          "чтобы установить приложение на устройство и играть офлайн."
        );
      }
      return true;
    }

    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register(p + "sw.js").catch(() => {});
    }

    // если приложение уже запущено как установленное — запоминаем это
    try {
      if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) {
        document.documentElement.setAttribute("data-standalone", "1");
      }
    } catch (e) {}
    return true;
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }

  return { init, prefix, started: () => started };
})();

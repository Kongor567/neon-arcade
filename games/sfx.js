/* Звук · Neon — крошечный синтезатор на WebAudio, без файлов.
   SFX.play("merge"), SFX.toggle(), SFX.isMuted().
   Скрипт сам добавляет кнопку mute в угол экрана. */
window.SFX = (() => {
  "use strict";

  const KEY = "neon-sfx-muted";
  const MUSIC_KEY = "neon-music-on";
  let ac = null;
  let master = null;
  let muted = false;
  let button = null;
  let musicButton = null;
  let musicOn = false;
  let musicTimer = null;
  let musicStep = 0;

  try {
    muted = localStorage.getItem(KEY) === "1";
  } catch (e) {
    muted = false;
  }
  try {
    musicOn = localStorage.getItem(MUSIC_KEY) === "1";
  } catch (e) {
    musicOn = false;
  }

  function ensure() {
    if (ac) {
      if (ac.state === "suspended" && ac.resume) ac.resume();
      return ac;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.22;
      master.connect(ac.destination);
    } catch (e) {
      ac = null;
      return null;
    }
    return ac;
  }

  function tone(opts) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const freq = opts.freq || 440;
    const freq2 = opts.freq2;
    const dur = opts.dur || 0.12;
    const type = opts.type || "sine";
    const gain = opts.gain === undefined ? 0.4 : opts.gain;
    const t0 = c.currentTime + (opts.delay || 0);

    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freq2) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(opts) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const dur = opts.dur || 0.2;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);

    const src = c.createBufferSource();
    src.buffer = buf;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = opts.filter || 900;
    const g = c.createGain();
    const t0 = c.currentTime + (opts.delay || 0);
    g.gain.setValueAtTime(opts.gain || 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(lp);
    lp.connect(g);
    g.connect(master);
    src.start(t0);
  }

  const SOUNDS = {
    move: () => tone({ freq: 300, dur: 0.045, type: "triangle", gain: 0.14 }),
    merge: () => {
      tone({ freq: 520, dur: 0.07, type: "square", gain: 0.16 });
      tone({ freq: 780, dur: 0.09, type: "square", gain: 0.13, delay: 0.06 });
    },
    eat: () => {
      tone({ freq: 640, dur: 0.07, type: "triangle", gain: 0.28 });
      tone({ freq: 960, dur: 0.1, type: "triangle", gain: 0.2, delay: 0.06 });
    },
    die: () => {
      tone({ freq: 330, freq2: 90, dur: 0.45, type: "sawtooth", gain: 0.24 });
      noise({ dur: 0.28, gain: 0.12, filter: 600 });
    },
    line: () => {
      [523, 659, 784, 1047].forEach((f, i) =>
        tone({ freq: f, dur: 0.12, type: "square", gain: 0.14, delay: i * 0.055 })
      );
    },
    drop: () => {
      tone({ freq: 150, freq2: 70, dur: 0.11, type: "sine", gain: 0.26 });
      noise({ dur: 0.07, gain: 0.1, filter: 400 });
    },
    brick: () => tone({ freq: 740, dur: 0.05, type: "square", gain: 0.14 }),
    paddle: () => tone({ freq: 430, dur: 0.05, type: "triangle", gain: 0.2 }),
    level: () => {
      [392, 523, 659].forEach((f, i) =>
        tone({ freq: f, dur: 0.14, type: "triangle", gain: 0.18, delay: i * 0.09 })
      );
    },
    click: () => tone({ freq: 470, dur: 0.04, type: "triangle", gain: 0.14 }),
    flag: () => tone({ freq: 880, dur: 0.05, type: "square", gain: 0.14 }),
    boom: () => {
      noise({ dur: 0.5, gain: 0.32, filter: 700 });
      tone({ freq: 95, freq2: 40, dur: 0.4, type: "sawtooth", gain: 0.26 });
    },
    win: () => {
      [523, 659, 784, 1047].forEach((f, i) =>
        tone({ freq: f, dur: 0.22, type: "triangle", gain: 0.18, delay: i * 0.1 })
      );
    },
  };

  function play(name) {
    const fn = SOUNDS[name];
    if (!fn) return;
    try {
      fn();
    } catch (e) {
      /* звук не должен ломать игру */
    }
  }

  function setMuted(v) {
    muted = !!v;
    try {
      localStorage.setItem(KEY, muted ? "1" : "0");
    } catch (e) {}
    paintButton();
  }

  function toggle() {
    setMuted(!muted);
    if (!muted) play("click");
    return muted;
  }

  function paintButton() {
    if (!button) return;
    button.textContent = muted ? "🔇" : "🔊";
    button.setAttribute("aria-label", muted ? "Включить звук" : "Выключить звук");
    button.setAttribute("aria-pressed", String(!muted));
    button.style.opacity = muted ? "0.55" : "0.9";
  }

  // ---------- фоновая музыка: медленное арпеджио на тех же осцилляторах ----------
  const SCALE = [196, 261.63, 329.63, 392, 440, 523.25, 587.33, 659.25];

  function musicNote() {
    if (!musicOn || muted) return;
    const f = SCALE[musicStep % SCALE.length];
    const third = SCALE[(musicStep + 2) % SCALE.length];
    tone({ freq: f, dur: 1.7, type: "sine", gain: 0.05 });
    tone({ freq: third, dur: 1.7, type: "triangle", gain: 0.028, delay: 0.03 });
    if (musicStep % 4 === 0) tone({ freq: f / 2, dur: 2.6, type: "sine", gain: 0.04 });
    musicStep++;
  }

  function startMusic() {
    if (musicTimer) return;
    ensure();
    musicNote();
    musicTimer = setInterval(musicNote, 1700);
  }

  function stopMusic() {
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
  }

  function setMusic(on) {
    musicOn = !!on;
    try {
      localStorage.setItem(MUSIC_KEY, musicOn ? "1" : "0");
    } catch (e) {}
    if (musicOn) startMusic();
    else stopMusic();
    paintMusicButton();
    return musicOn;
  }

  function toggleMusic() {
    const on = setMusic(!musicOn);
    if (on) musicNote();
    return on;
  }

  function paintMusicButton() {
    if (!musicButton) return;
    musicButton.textContent = musicOn ? "♫" : "♪";
    musicButton.setAttribute("aria-pressed", String(musicOn));
    musicButton.setAttribute("aria-label", musicOn ? "Выключить музыку" : "Включить музыку");
    musicButton.style.opacity = musicOn ? "0.95" : "0.55";
    musicButton.style.background = musicOn ? "rgba(56,240,200,.18)" : "rgba(14,20,36,.82)";
  }

  function mountButton() {
    if (button || !document.body) return;
    button = document.createElement("button");
    button.id = "sfx-toggle";
    button.type = "button";
    button.style.cssText = [
      "position:fixed", "left:12px", "bottom:12px", "z-index:60",
      "width:38px", "height:38px", "border-radius:12px", "cursor:pointer",
      "font-size:16px", "line-height:1", "padding:0",
      "background:rgba(14,20,36,.82)", "border:1px solid rgba(91,156,255,.28)",
      "color:#cfdcf2", "backdrop-filter:blur(6px)",
      "box-shadow:0 8px 22px -12px rgba(0,0,0,.9)",
    ].join(";");
    button.addEventListener("click", e => {
      e.stopPropagation();
      toggle();
    });
    document.body.appendChild(button);
    paintButton();

    // кнопка музыки — рядом с кнопкой звука
    musicButton = document.createElement("button");
    musicButton.id = "music-toggle";
    musicButton.type = "button";
    musicButton.style.cssText = [
      "position:fixed", "left:56px", "bottom:12px", "z-index:60",
      "width:38px", "height:38px", "border-radius:12px", "cursor:pointer",
      "font-size:15px", "line-height:1", "padding:0",
      "background:rgba(14,20,36,.82)", "border:1px solid rgba(91,156,255,.28)",
      "color:#cfdcf2", "backdrop-filter:blur(6px)",
      "box-shadow:0 8px 22px -12px rgba(0,0,0,.9)",
    ].join(";");
    musicButton.addEventListener("click", e => {
      e.stopPropagation();
      toggleMusic();
    });
    document.body.appendChild(musicButton);
    paintMusicButton();
    if (musicOn) startMusic();
  }

  // контекст создаём только после жеста пользователя
  function unlock() {
    ensure();
  }
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });

  // горячая клавиша звука: M / Ь
  window.addEventListener("keydown", e => {
    const k = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === "m" || k === "ь") {
      e.preventDefault();
      toggle();
    }
    if (k === "n" || k === "т") {
      e.preventDefault();
      toggleMusic();
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountButton);
  } else {
    mountButton();
  }

  return {
    play, toggle, setMuted, isMuted: () => muted, unlock,
    music: { toggle: toggleMusic, isOn: () => musicOn, set: setMusic, note: musicNote, stop: stopMusic },
  };
})();

# Публикация Neon Arcade в интернете

Проект — статика: ни сборки, ни зависимостей. Все ссылки относительные, поэтому сайт
работает и в корне домена (`https://имя.github.io/`), и в подпапке
(`https://имя.github.io/neon-arcade/`). Service worker и манифест тоже относительные:
на `http(s)` игра ставится как приложение и работает офлайн, на `file://` — просто играется.

Что уже готово в проекте под хостинг:

| Файл | Зачем |
|---|---|
| `.nojekyll` | GitHub Pages не трогает файлы через Jekyll |
| `.github/workflows/pages.yml` | автопубликация на GitHub Pages при пуше в `main` |
| `netlify.toml`, `_headers` | Netlify / Cloudflare Pages: `sw.js` и `manifest.json` без кэша |
| `.gitignore` | `backups/*.zip`, `.tmp-*` не попадают в репозиторий |

**Готовый архив:** `dist/neon-arcade-site.zip` (39 файлов, ~3 МБ) — в нём только нужное сайту
(без `backups/`, `design/`, `tools/`, `test/`). Для Netlify Drop его можно перетащить прямо
в окно страницы; для GitHub — распаковать и загрузить папку (или загрузить файлы по отдельности).

**Что не нужно загружать на хостинг:** папку `backups/` (zip-снимки), при желании
`design/`, `tools/`, `test/` — сайт от них не зависит, но и не ломается.
Обязательный минимум: `index.html`, `hub.html`, `guide.html`, `landing.html`,
`manifest.json`, `sw.js`, `icon*`, `games/`, `docs/img/`.

---

## Вариант 1. GitHub Pages через веб-интерфейс (без git)

1. Зарегистрируйся на [github.com](https://github.com) и создай пустой репозиторий
   (например, `neon-arcade`), **без** README.
2. На странице репозитория: **Add file → Upload files**, перетащи все файлы и папки
   проекта, кроме `backups/`. Нажми **Commit changes**.
3. **Settings → Pages → Build and deployment**: Source — **Deploy from a branch**,
   Branch — `main`, папка `/ (root)`, **Save**.
4. Через 1–2 минуты сайт откроется по адресу
   `https://<логин>.github.io/neon-arcade/`.
5. Чтобы обновить — снова **Add file → Upload files** и коммит. Перед загрузкой подними
   версию кэша в `sw.js` (`neon-arcade-v11` → `v12`), иначе браузер отдаст старый файл
   из офлайн-кэша.

## Вариант 2. GitHub Pages через git / GitHub Desktop

1. Создай пустой репозиторий `neon-arcade` на GitHub.
2. В папке проекта:
   ```powershell
   git init -b main
   git add .
   git commit -m "Neon Arcade: шесть мини-игр"
   git remote add origin https://github.com/<логин>/neon-arcade.git
   git push -u origin main
   ```
   (или добавь папку в GitHub Desktop → Publish repository).
3. **Settings → Pages → Source: GitHub Actions** — workflow
   `.github/workflows/pages.yml` сам опубликует сайт при каждом пуше в `main`.
   Либо **Deploy from a branch → main / (root)**.
4. Адрес: `https://<логин>.github.io/neon-arcade/`.

## Вариант 3. Netlify Drop (быстрее всего, без репозитория)

1. Открой [app.netlify.com/drop](https://app.netlify.com/drop).
2. Перетащи `dist/neon-arcade-site.zip` (или папку проекта без `backups/`) в окно страницы.
3. Через несколько секунд появится адрес вида `https://имя-случайное.netlify.app`.
   `netlify.toml` и `_headers` подхватятся сами.
4. Обновление — перетащить папку заново или подключить репозиторий (тогда деплой на каждом пуше).

Cloudflare Pages устроен так же: **Create project → Direct Upload** или подключение
репозитория, build command оставить пустым, output directory — `/`.

## Посмотреть онлайн прямо сейчас (без аккаунта и хостинга)

```powershell
node tools/serve.js   # только локально: http://127.0.0.1:8123/
node tools/share.js   # локально + временный HTTPS-адрес Cloudflare quick tunnel
```

`tools/share.js` напечатает ссылку вида `https://<слова>.trycloudflare.com/` и запишет её в
`dist/live-url.txt`. Адрес живёт, пока открыт процесс и включён компьютер; при перезапуске он
новый. На нём работают HTTPS, service worker, установка как приложение и офлайн-режим — удобно
проверить игру на телефоне. Для **постоянного** адреса — варианты 1–3 ниже.

Для `share.js` нужен `tools/bin/cloudflared.exe` (скачивается один раз из
`https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe`).

## Локальная проверка до публикации

Офлайн-кэш и установку можно проверить без хостинга:

```powershell
node design/audit-pwa.js            # свой http-сервер, проверяет SW, кэш и работу без сети
node design/audit-pwa.js https://...  # уже опубликованный сайт (сеть блокируется для хоста)
```

Скрипт сам открывает сайт в headless Chrome по `http://127.0.0.1`, ждёт активации service worker,
смотрит, что все файлы из `sw.js` лежат в кэше, выключает сервер и проверяет, что главная, хаб,
змейка и справочник открываются без сети.

## Проверка после публикации

1. Открой `https://<адрес>/` — главная с автоматом и демо-понгом.
2. `https://<адрес>/hub.html` — все шесть игр, рекорды, достижения, обучение.
3. Зайди в любую игру: в первом заходе откроется окно обучения.
4. Открой DevTools → **Application → Service Workers**: `sw.js` активен, статус
   `activated`. В **Application → Manifest** — иконки и имя «Neon Arcade».
5. Выключи сеть и обнови страницу — сайт должен открыться из кэша.
6. На телефоне: меню браузера → «Установить приложение» (Chrome) или
   «На экран „Домой“» (Safari).

## Если обновил файлы

- Подними `CACHE` в `sw.js` (`v11` → `v12` …) — это единственное правило релиза.
- Пересобрать архив: заархивировать те же файлы/папки (`index.html`, `hub.html`, `guide.html`,
  `landing.html`, `README.md`, `DEPLOY.md`, `manifest.json`, `sw.js`, `icon*`, `.nojekyll`,
  `netlify.toml`, `_headers`, `games/`, `docs/`) в `dist/neon-arcade-site.zip`.
- Если адрес страницы сменился (переехал с подпапки в корень), ничего править не нужно:
  пути везде относительные.
- Свои шрифты и картинки не нужны: звук синтезируется на WebAudio, иконки локальные.

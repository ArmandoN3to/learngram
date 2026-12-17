<div align="center">

<img src="public/logo.svg" alt="Learngram logo" width="112" />

# Learngram

**Turn the courses in your Telegram channels into a real study platform.**

Lessons in order, modules, saved progress and materials next to each lesson. Everything runs in your browser: no server, no downloads.

![React 19](https://img.shields.io/badge/React-19-1F3B57?logo=react&logoColor=9FB7C9)
![Mantine 9](https://img.shields.io/badge/Mantine-9-1F3B57?logo=mantine&logoColor=9FB7C9)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-1F3B57?logo=typescript&logoColor=9FB7C9)
![MIT License](https://img.shields.io/badge/license-MIT-1F3B57)
[![CI](https://github.com/ArmandoN3to/learngram/actions/workflows/ci.yml/badge.svg)](https://github.com/ArmandoN3to/learngram/actions/workflows/ci.yml)

**[Open Learngram online →](https://learngram-nine.vercel.app)**

[Português](README.md) · **English**

</div>

![Learngram in action: resuming a course, moving to the next lesson, filtering the materials and switching the theme](docs/demo.gif)

<sub>Recorded in demo mode (`npm run demo`) with made-up courses.</sub>

> The interface is in Brazilian Portuguese. Translations are welcome — see [Contributing](#contributing).

## Why

Many creators publish their own courses in Telegram channels: teachers, communities, study groups and people who teach for free. The content is good, but Telegram was not built for it:

- lessons get mixed with announcements and chatter;
- there is no way to know which lessons you watched or where you stopped;
- materials (PDFs, code, slides) are scattered across the channel;
- finding "Lesson 14" means scrolling the whole conversation.

**Learngram** reads the channel you choose and turns it into a course page, like the ones on e-learning platforms. The player is on the left; on the right are the numbered lessons grouped by module, each with its files right below it. It also:

- marks the lessons you completed;
- remembers the exact second where you stopped;
- moves on to the next lesson by itself.

### Design decisions

- **Front-end only.** There is no Learngram server. The browser talks directly to Telegram, so nobody but you sees your account, your courses or your progress.
- **Bring your own key.** You create a free Telegram API key ([step by step below](#getting-a-telegram-api-key-api_id-and-api_hash)); it stays in your browser.
- **Easy to use.** The app teaches you how to connect, and adding a course is picking a channel from a list.

## Features

- **Course library**: each channel becomes a card with your progress and a "continue" button.
- **Lessons in order**: by posting order or by the numbers in the title, with "Lesson 2" before "Lesson 10".
- **Automatic modules**: short messages like "MODULE 2 — DATA STRUCTURES" become section headers.
- **Materials attached to lessons**: a file posted right after a lesson shows up as that lesson's material.
- **Saved progress**: completed lessons, exact video position and last lesson watched.
- **Sync across devices (optional)**: turn it on in **Configurações** (Settings) and your courses and progress go to a file in your Telegram **Saved Messages**. On another computer or browser, just log in with the same account: Learngram finds the file, turns sync on there and picks up where you left off. Still no server: the file stays in your account and never contains your key or session.
- **One tab at a time**: with Learngram open in two tabs of the same browser, only one connects to Telegram. The other shows a notice ("O Learngram está aberto em outra aba", Learngram is open in another tab) with a **Usar aqui** (Use here) button that moves the connection to it. This keeps Telegram from ending your session when it sees the same session connected twice.
- **Full player**: streams straight from Telegram without waiting for the download, 0.75x–2x speed, autoplay next, `Shift+N` / `Shift+P` to navigate, and `Shift+C` to toggle completion without leaving the lesson.
- **Search and filters** in the lesson list.
- **Respects protected content**: in channels with "restrict saving content", you can watch but the download buttons are hidden, like in the official apps.
- **Light and dark mode.**

## Screenshots

| Library | Adding a course |
| --- | --- |
| ![Course library](docs/prints/biblioteca.png) | ![Picking a channel to add](docs/prints/adicionar.png) |

| Lesson material | Light mode |
| --- | --- |
| ![A course file page](docs/prints/arquivo.png) | ![Lesson in light mode](docs/prints/aula-claro.png) |

> Screenshots were taken in demo mode (`npm run demo`) with made-up courses.

## Running it

### Online, nothing to install

Open **https://learngram-nine.vercel.app** in a modern browser. Your key, session and progress stay in your browser only: the site has no backend and receives none of your data. In Chrome and Edge you can install it as an app from the install icon in the address bar.

### Locally

You need [Node.js](https://nodejs.org/) **20.19 or newer**, a modern browser and a Telegram account that already belongs to the course channels.

```bash
git clone https://github.com/ArmandoN3to/learngram.git
cd learngram
npm install
npm start
```

On Windows you can skip the terminal: download the project and double-click **`Learngram.cmd`**. The first time, it installs what is missing.

Learngram opens in its own window and starts with a short setup: your name, a desktop shortcut (Windows) and connecting Telegram.

For development, `npm run dev` opens http://localhost:5174 with hot reload.

> Always use the same address and browser. The key, session and progress are stored in the browser, per address.

### Try it without an account (demo mode)

```bash
npm run demo
```

Opens http://localhost:5175 with three sample courses and a short video, with no connection to Telegram.

### Building for hosting

```bash
npm run build      # outputs dist/
npm run preview    # serves the result
```

`dist/` is a static site that works on any static host (GitHub Pages, Netlify, Vercel, Cloudflare Pages…), in any sub-folder. It must be served over **HTTPS** or on `localhost`, otherwise the browser will not enable the service worker that streams the videos.

## Getting a Telegram API key (api_id and api_hash)

Learngram needs your own **developer key** to talk to Telegram on your behalf. It is free, takes about 2 minutes and you only do it once.

1. Go to **[my.telegram.org](https://my.telegram.org/auth)** and enter your phone number with the country code.
2. Telegram sends a code **inside the Telegram app** (not by SMS). Enter it on the site.
3. Click **API development tools**.
4. Fill in **Create new application**: any title, a unique short name (5–32 letters or digits, e.g. `learngram2048`), leave URL empty, platform `Web`.
5. Click **Create application** and copy the **App api_id** (digits) and **App api_hash** (32 characters).
6. In Learngram, click **Conectar Telegram** (Connect Telegram), paste both values, then log in with your phone number and the code Telegram sends you.

If my.telegram.org shows "ERROR", turn off VPN/ad-blockers, try a private window, change the short name, or wait a few minutes.

**Keep it safe:** the api_id, api_hash and session give access to your account. Never share them. To revoke access, end the "Learngram" session in Telegram under **Settings → Devices**.

With sync on, the `learngram-progresso.json` message in your Saved Messages holds course names and progress, never the key or the session. To stop, turn sync off in Settings and delete that message if you like.

## Limitations

- Only **videos, audio and files** posted in the channel are shown. Lessons hosted elsewhere (YouTube, Drive) do not appear as lessons.
- Opening a large channel for the first time can take a few seconds; after that, the list is cached.
- Browsers without service workers (e.g. Firefox private windows) fall back to loading the whole lesson before playing.
- Telegram rate-limits each account, so very large videos can take a while to start.

## How it works

| Part | Where |
| --- | --- |
| Login, channels, messages and chunked file reads (GramJS over WebSocket) | `src/lib/telegram.ts` |
| Lessons, modules, materials, ordering and titles | `src/lib/outline.ts` |
| Video streaming | `public/sw.js`, `src/lib/stream.ts` |
| Saved state (key, session, courses, progress) | `src/store.ts` (zustand, `localStorage`) |
| Message and avatar cache | IndexedDB (`idb-keyval`) |
| Sync across devices (file in Saved Messages) | `src/lib/sync.ts`, `src/lib/syncData.ts` |
| One tab at a time talking to Telegram (Web Locks, with a BroadcastChannel fallback) | `src/lib/tabLock.ts`, `src/lib/tabLockState.ts` |
| Demo mode | `vite.demo.config.ts`, `scripts/demo/` |
| Windows shortcut | `launcher/`, `scripts/criar-atalho.ps1` |
| Tests | `src/lib/*.test.ts` (Vitest) |

Streaming works like this:

1. The `<video>` requests `stream/<channel>_<message>` with a `Range` header.
2. The service worker forwards the request to the open Learngram tabs. Only the one holding the connection (see below) answers.
3. That tab fetches only that chunk of the file from Telegram.

Only one tab at a time talks to Telegram:

1. Every tab in the same browser uses the same session, stored in the browser. If two connect at the same time, Telegram may end the session (`AUTH_KEY_DUPLICATED`) and you have to log in again. Another browser or device has its own session and can stay open alongside.
2. The first tab to open takes the connection, which is a browser Web Lock. The others show the notice and wait in line, without connecting, syncing or playing video.
3. **Usar aqui** (Use here) asks for the connection: the tab holding it closes its connection, releases the lock and shows the notice instead. If the tab holding it closes, the next one in line takes over on its own. The tab that takes over reloads the progress the other one saved.
4. In browsers without Web Locks (for example, the app served over `http://` outside `localhost`), tabs agree through messages (BroadcastChannel).

**Stack:** React 19, TypeScript, Vite, Mantine 9, Tabler Icons, GramJS (`telegram`), zustand and react-router (HashRouter, so it works on static hosting).

## Contributing

Bug reports, ideas and pull requests are welcome — including an English translation of the interface. The [contributing guide](CONTRIBUTING.md) (in Portuguese) explains how to run the project, where things live and what CI checks. Look for issues labeled [`good first issue`](https://github.com/ArmandoN3to/learngram/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

```bash
npm run demo        # sample courses, no Telegram needed
npm test            # tests
npm run lint        # ESLint
npm run typecheck   # TypeScript
```

Found a security issue? Do not open a public issue — see [SECURITY.md](SECURITY.md).

## Disclaimer

Learngram is an independent project and is not affiliated with Telegram. It only shows content from channels you already belong to, and it is meant for courses you have the right to access: those creators publish in their own channels, those of a class you are part of, or free ones. **Do not use Learngram with pirated content.** Respect the rights of course authors.

## License

[MIT](LICENSE)

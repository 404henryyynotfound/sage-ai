# SageAI

**All you need is a what if.**

A small, calm, local-first AI workspace. SageAI is a static front end for [Ollama](https://ollama.com): you run the models on your own machine, and the browser talks to them directly. No build step, no backend, no analytics.

Live at **[sage-ai.surge.sh](https://sage-ai.surge.sh)** — mirrored on [GitHub Pages](https://404henryyynotfound.github.io/sage-ai/).

---

## What is in here

- **Chat** with a small family of local models, streamed token by token.
- **Sage Code 1** for generation, refactors, tests and honest review. Conversation and code are unlimited.
- **Sage Seed Studio** for images and short motion loops. These are rendered in your browser with a deterministic procedural engine, so they work even when Ollama is not running.
- **Free local accounts** with a PBKDF2-stretched password. Everything stays in this browser.
- **Light, dark and system themes**, four quiet accents, and a command palette (`Ctrl/⌘ K`).
- **A demo engine** so the deployed site is fully explorable before Ollama is connected. Demo replies are clearly marked.

## The model family

| Sage model | Job | Default Ollama tag |
| --- | --- | --- |
| Sage Neo 1A | Everyday, instantly | `llama3.2:3b` |
| Sage Oak 1 | The steady middle (default) | `qwen2.5:7b` |
| Sage Spruce 3 | Think it through | `qwen2.5:14b` |
| Sage Code 1 | Ship the thing | `qwen2.5-coder:7b` |
| Sage Vision 1 | Look closer (soon) | `llava:7b` |
| Sage Draft 1 | Find the words (soon) | `gemma2:9b` |
| Sage Swift 1 | Barely there (soon) | `gemma2:2b` |
| Sage Deep 1 | Show the work (soon) | `deepseek-r1:8b` |
| Sage Seed 1 | Grow an image | browser renderer |
| Sage Seed 1V | Make it move | browser renderer |

SageAI maps each Sage name to the first matching model you have installed. You can override any mapping from **Models → Installed on this machine**, or set a default endpoint and API key in **Settings → Ollama connection**.

## Run it locally

Any static server works. From this directory:

```bash
python3 -m http.server 8099
# then open http://localhost:8099
```

Or with Node:

```bash
npx serve .
```

There is no bundler and no `npm install` required. The app is plain ES modules.

## Connect Ollama

1. Install Ollama from [ollama.com](https://ollama.com).

2. Allow this origin and start the server:

   ```bash
   OLLAMA_ORIGINS=http://localhost:8099,https://sage-ai.surge.sh ollama serve
   ```

   On macOS with the menu-bar app, set the same value in the app's environment before starting it. Browsers block cross-origin requests to `localhost` by default, so this step matters.

3. Pull at least one chat model:

   ```bash
   ollama pull qwen2.5:7b      # Sage Oak 1, the default
   ollama pull llama3.2:3b     # Sage Neo 1A, lighter
   ollama pull qwen2.5-coder:7b # Sage Code 1
   ```

4. Open **Settings → Ollama connection** and press **Test & save**. The status pill in the top bar turns green when the connection works.

If Ollama is unreachable, the app falls back to the demo engine. Turn that off in Settings if you would rather see a clear connection error.

> **HTTPS note:** a page served over HTTPS may not reach a plain `http://localhost` endpoint in every browser. Chromium permits localhost from secure origins; Firefox can be stricter. If in doubt, use a Chromium-based browser, run the app locally, or put Ollama behind a local HTTPS proxy.

## Accounts and privacy

Accounts are **local-first**, not server-backed. A signup stores a name, an email, a per-user salt and a PBKDF2-SHA256 verifier in `localStorage`. Passwords never leave the browser and no email is sent — there is no SageAI server to send it to.

- Conversations live in `localStorage`, scoped to the signed-in account (or guest).
- Studio media lives in IndexedDB.
- Messages are sent only to the Ollama endpoint you configure.
- **Settings → Data** can export everything as JSON, import a previous export, clear conversations, reset settings or delete the account.

Clearing browser data erases accounts, conversations and studio media. There is no recovery, because there is no server.

## Generation limits

Conversation and code have no message limits. Image and motion generation are deliberately metered per local day:

| Plan | Images | Motion loops |
| --- | --- | --- |
| Guest | 6 | 1 |
| Free account | 24 | 3 |

Limits reset at local midnight. The Studio strip and the sidebar show what is left.

## Project layout

```
sage-ai/
├── index.html                 landing page
├── app.html                   workspace shell
├── manifest.webmanifest       installable PWA metadata
├── assets/
│   ├── css/
│   │   ├── base.css           design tokens and primitives
│   │   ├── landing.css        marketing page
│   │   └── app.css            workspace, chat, studio, models, settings
│   ├── img/                   logos, favicons, PWA and social images
│   └── js/
│       ├── app.js             router, chrome, auth, palette, shortcuts
│       ├── chat.js            conversation view and streaming
│       ├── studio.js          Studio UI and generation flow
│       ├── models.js          model catalog and pulls
│       ├── settings.js        settings and account screens
│       ├── ollama.js          browser → Ollama client
│       ├── demo.js            offline rehearsal engine
│       ├── sage-seed.js       procedural image/motion renderer
│       ├── markdown.js        safe Markdown rendering
│       ├── auth.js            local PBKDF2 accounts
│       ├── quota.js           daily generation quotas
│       ├── media.js           IndexedDB media store
│       ├── store.js           settings and conversation persistence
│       ├── popover.js         anchored menus and popovers
│       ├── util.js            DOM, storage, dialogs, formatting
│       └── landing.js         landing page interactions
└── test/                      manual QA notes
```

## Keyboard

| Shortcut | Action |
| --- | --- |
| `Ctrl/⌘ K` | Command palette |
| `Ctrl/⌘ ⇧ O` | New conversation |
| `Ctrl/⌘ B` | Toggle sidebar |
| `Ctrl/⌘ ⇧ L` | Switch theme |
| `Ctrl/⌘ /` | Keyboard shortcuts |
| `Ctrl/⌘ Enter` | Send message |
| `Esc` | Stop generating or close |

## Deploy

SageAI is just files. To publish with [Surge](https://surge.sh):

```bash
npx surge@latest . sage-ai.surge.sh
```

To publish on GitHub Pages instead, push the directory to a repository and serve the root of the `main` branch. The app uses relative URLs throughout, so it works from a subpath too.

## Design notes

The palette is green and grey by intent: warm paper in light mode, near-black moss in dark mode, one accent at a time. The serif italic is reserved for the things worth pausing on — the motto, the page headings, a prompt in the Studio. Everything else stays quiet.

The name comes from the idea that a good assistant is not an oracle. It is a place to try a direction and see what grows.

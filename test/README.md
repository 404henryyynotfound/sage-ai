# Manual QA

The app is static and has no test runner, so these are the checks worth repeating after a change. Use a local server (`python3 -m http.server 8099`) and a Chromium-based browser.

## Landing page

- Open `http://localhost:8099/` at 1440, 1024, 820 and 390 px.
- No horizontal overflow, no broken images, no console errors.
- Theme toggle switches light/dark and persists.
- Model filters work; Studio prompt regenerates art.
- Every call to action reaches `app.html` with the expected model or hash.

## Workspace

- `app.html` opens on Chat with the empty state and no console errors.
- Send a message with Ollama off: the reply streams as demo and carries a **Demo** badge.
- Stop a stream with `Esc`; the message is marked stopped.
- Regenerate, edit, copy and read-aloud work.
- The account menu opens; create a free account, sign out, sign back in.
- Command palette (`Ctrl/⌘ K`) filters commands, models and conversations; arrow keys and Enter work.
- Sidebar collapse/expand persists; mobile scrim closes the sidebar.

## Studio

- Open Studio from the sidebar, from a chat suggestion, and from `app.html#studio`.
- The preview grows on first paint.
- Change direction, size and seed; the preview updates.
- **Grow an image** downloads/saves a gallery item and decreases the image quota by one.
- **Capture motion** records a WebM loop, plays it, saves a gallery item and decreases the video quota.
- A gallery item opens in the lightbox; download, reuse prompt and delete work.
- Exhausting a quota opens a clear dialog instead of failing silently.

## Models and settings

- Models shows installed status; **Pull** streams progress when Ollama is live.
- Map an installed model to a Sage slot, then confirm chat uses it.
- Settings: theme cards, accents, text size and reduce motion apply immediately.
- Connection test reports connected/offline clearly.
- Export downloads JSON; import merges it back; clearing conversations and resetting settings ask for confirmation.
- Account edit, password change, sign out and delete account behave as described.

## PWA

- The manifest loads without 404s.
- Install prompt (or browser install menu) sees the app name, icons and theme colour.

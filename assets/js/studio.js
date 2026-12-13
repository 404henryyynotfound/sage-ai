/* ==========================================================================
   SageAI Studio — Sage Seed 1 (still) and Sage Seed 1V (motion).
   Everything renders in this tab. No model download, no upload.
   ========================================================================== */

import { SEED_STYLES, renderArt, seedFromPrompt } from './sage-seed.js';
import { usageSnapshot, canGenerate, consume } from './quota.js';
import { saveMedia, listMedia, removeMedia } from './media.js';
import {
  $, $$, escapeHtml, icon, toast, uid, mountDialog, sleep,
  downloadDataUrl, copyText, clamp
} from './util.js';

const PROMPT_IDEAS = [
  'A glasshouse at the edge of a cold sea, warm light inside',
  'Fog folding through a pine ridge at first light',
  'A quiet reading room, one lamp, rain on the glass',
  'Wildflowers taking over an abandoned railway platform',
  'The last train station before the forest begins',
  'A kitchen window in late summer, herbs on the sill',
  'A library that has been closed for a hundred years',
  'Low tide, eelgrass, and a single rowing boat'
];

const SIZES = {
  square: { w: 1024, h: 1024, label: 'Square · 1:1' },
  landscape: { w: 1152, h: 864, label: 'Landscape · 4:3' },
  portrait: { w: 864, h: 1152, label: 'Portrait · 3:4' }
};

export function createStudio(ctx) {
  let mounted = false;
  let root = null;
  let state = {
    mode: 'image',
    prompt: '',
    style: 'meadow',
    seed: 2049,
    size: 'square',
    duration: 3,
    busy: false
  };
  let canvas = null;
  let lastVideoUrl = '';

  /* ---------- shell ----------------------------------------------------- */

  function shell() {
    return `
      <div class="page">
        <div class="page-head">
          <div>
            <span class="page-head__eyebrow">${icon('spark')} Studio · Sage Seed</span>
            <h1>Grow a <em>what if.</em></h1>
            <p>Six directions, deterministic seeds, full-resolution downloads. Sage Seed draws here in your browser — no model to install, nothing uploaded.</p>
          </div>
          <div class="page-head__actions">
            <div class="studio-tabs" role="tablist" aria-label="Generation mode">
              <button type="button" role="tab" data-studio-mode="image" aria-selected="true">${icon('image')}<span>Image</span></button>
              <button type="button" role="tab" data-studio-mode="video" aria-selected="false">${icon('video')}<span>Motion</span></button>
            </div>
          </div>
        </div>

        <div class="quota-strip" data-studio-quota></div>

        <div class="studio-grid">
          <div class="section-card control-card">
            <div class="field">
              <label for="studioPrompt">Describe it</label>
              <div class="prompt-box">
                <textarea id="studioPrompt" class="textarea" data-studio-prompt placeholder="A glasshouse at the edge of a cold sea, warm light inside" maxlength="400"></textarea>
                <span class="prompt-box__count" data-prompt-count>0 / 400</span>
              </div>
              <button type="button" class="linklike" data-surprise>Surprise me</button>
            </div>

            <div class="field">
              <span class="label">Direction</span>
              <div class="style-grid" data-style-grid></div>
            </div>

            <div class="field">
              <label for="studioSeed">Seed</label>
              <div class="seed-row">
                <input id="studioSeed" class="input" data-studio-seed inputmode="numeric" value="${state.seed}">
                <button class="icon-btn" type="button" data-seed-random title="New random seed" aria-label="New random seed">${icon('refresh')}</button>
                <button class="icon-btn" type="button" data-seed-prompt title="Derive from prompt" aria-label="Derive seed from prompt">${icon('wand')}</button>
              </div>
              <span class="field__hint">Same prompt, direction and seed always grow the same work.</span>
            </div>

            <div class="field control-row">
              <label class="label" for="studioSize">Size</label>
              <select id="studioSize" class="select mini-select" data-studio-size>
                ${Object.entries(SIZES).map(([k, s]) => `<option value="${k}"${k === state.size ? ' selected' : ''}>${s.label}</option>`).join('')}
              </select>
            </div>

            <div class="field control-row" data-duration-row hidden>
              <label class="label" for="studioDuration">Length</label>
              <select id="studioDuration" class="select mini-select" data-studio-duration>
                <option value="2">2 seconds</option>
                <option value="3" selected>3 seconds</option>
                <option value="4">4 seconds</option>
              </select>
            </div>

            <details class="advanced">
              <summary>How it works ${icon('chevron')}</summary>
              <div class="advanced__body">
                <p class="muted" style="font-size:.78rem;line-height:1.55;margin:0">
                  Sage Seed is a procedural art engine: a seeded flow field, a restrained palette and a little film grain.
                  It is not a diffusion model, so it does not “understand” the prompt the way a language model does — it uses
                  the prompt to pick a composition and seed. The result is always original, instant and private.
                </p>
              </div>
            </details>

            <button class="btn btn--primary btn--block generate-btn" type="button" data-generate>
              ${icon('spark')} <span data-generate-label>Grow an image</span>
            </button>
            <div class="cost-note">
              <span>Costs <b data-cost-label>1 image</b> · <span data-quota-left></span></span>
              <span data-output-note>1024 px</span>
            </div>
          </div>

          <div>
            <div class="section-card preview-card">
              <div class="preview-bar">
                <span class="preview-bar__title" data-preview-title>Preview</span>
                <span class="preview-bar__meta" data-preview-meta></span>
                <div class="preview-bar__actions">
                  <button class="icon-btn icon-btn--sm" type="button" data-download-preview title="Download" aria-label="Download" disabled>${icon('download')}</button>
                  <button class="icon-btn icon-btn--sm" type="button" data-copy-seed title="Copy seed" aria-label="Copy seed">${icon('copy')}</button>
                </div>
              </div>
              <div class="preview-stage" data-preview-stage></div>
              <div class="preview-prompt" data-preview-prompt></div>
              <div class="preview-foot">
                <span><b data-preview-style>Meadow</b></span>
                <span>seed <b data-preview-seed>${state.seed}</b></span>
                <span data-preview-dim></span>
                <span style="margin-left:auto" data-preview-owner></span>
              </div>
            </div>
          </div>
        </div>

        <div class="gallery-section">
          <div class="gallery-head">
            <h2>Your studio</h2>
            <span class="muted" style="font-size:.74rem" data-gallery-count></span>
          </div>
          <div data-gallery></div>
        </div>
      </div>`;
  }

  function mount() {
    root = $('[data-view="studio"]');
    if (!root) return api;
    if (!mounted) {
      adoptDefaults();
      root.innerHTML = shell();
      mounted = true;
      canvas = document.createElement('canvas');
      bind();
      setMode(state.mode);
      paintStyles();
      setPrompt(state.prompt);
      setSeed(state.seed, { paint: true });
    }
    refresh();
    loadGallery();
    return api;
  }

  function adoptDefaults() {
    const settings = ctx.getSettings();
    if (SEED_STYLES[settings.defaultStyle]) state.style = settings.defaultStyle;
    if (SIZES[settings.imageSize]) state.size = settings.imageSize;
  }

  /* ---------- bindings -------------------------------------------------- */

  function bind() {
    $('[data-studio-prompt]', root).addEventListener('input', (e) => {
      state.prompt = e.target.value;
      $('[data-prompt-count]', root).textContent = `${e.target.value.length} / 400`;
    });

    $$('[data-studio-mode]', root).forEach((btn) => {
      btn.addEventListener('click', () => setMode(btn.dataset.studioMode));
    });

    $('[data-seed-random]', root).addEventListener('click', () => {
      setSeed(Math.floor(Math.random() * 99999));
    });
    $('[data-seed-prompt]', root).addEventListener('click', () => {
      if (!state.prompt.trim()) return toast('Write a prompt first');
      setSeed(seedFromPrompt(state.prompt, state.style));
      toast('Seed derived from your prompt');
    });
    $('[data-studio-seed]', root).addEventListener('change', (e) => {
      setSeed(e.target.value);
    });
    $('[data-studio-size]', root).addEventListener('change', (e) => {
      state.size = e.target.value;
      updateMeta();
    });
    $('[data-studio-duration]', root).addEventListener('change', (e) => {
      state.duration = Number(e.target.value);
    });

    $('[data-surprise]', root).addEventListener('click', () => {
      const pick = PROMPT_IDEAS[Math.floor(Math.random() * PROMPT_IDEAS.length)];
      setPrompt(pick);
      setSeed(seedFromPrompt(pick, state.style));
      $('[data-studio-prompt]', root).focus();
    });

    $('[data-generate]', root).addEventListener('click', generate);
    $('[data-download-preview]', root).addEventListener('click', downloadCurrent);
    $('[data-copy-seed]', root).addEventListener('click', () => {
      copyText(String(state.seed)).then((ok) => toast(ok ? `Seed ${state.seed} copied` : 'Could not copy'));
    });

    $('[data-gallery]', root).addEventListener('click', async (e) => {
      const del = e.target.closest('[data-gallery-delete]');
      if (del) {
        e.stopPropagation();
        await removeMedia(del.dataset.galleryDelete);
        toast('Removed');
        loadGallery();
        return;
      }
      const item = e.target.closest('[data-gallery-id]');
      if (item) openMedia(item.dataset.galleryId);
    });
  }

  /* ---------- state helpers --------------------------------------------- */

  function setMode(mode) {
    state.mode = mode;
    if (!mounted) return;
    $$('[data-studio-mode]', root).forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.studioMode === mode));
    });
    $('[data-duration-row]', root).hidden = mode !== 'video';
    $('[data-generate-label]', root).textContent = mode === 'video' ? 'Capture motion' : 'Grow an image';
    $('[data-cost-label]', root).textContent = mode === 'video' ? '1 video' : '1 image';
    $('[data-preview-title]', root).textContent = mode === 'video' ? 'Motion study' : 'Preview';
    if (mode === 'image') renderPreviewStill();
    updateMeta();
    refresh();
  }

  function paintStyles() {
    const grid = $('[data-style-grid]', root);
    if (!grid) return;
    grid.innerHTML = Object.entries(SEED_STYLES).map(([key, s]) => `
      <button class="style-option${key === state.style ? ' is-active' : ''}" type="button" data-style-key="${key}">
        <span class="style-dot" style="background:linear-gradient(135deg,${s.bg[0]} 45%,${s.palette[0]} 46%,${s.palette[2] || s.palette[0]} 100%)"></span>
        <span>${escapeHtml(s.name)}</span>
      </button>`).join('');
    $$('[data-style-key]', grid).forEach((btn) => {
      btn.addEventListener('click', () => {
        state.style = btn.dataset.styleKey;
        paintStyles();
        if (state.mode === 'image') renderPreviewStill();
        updateMeta();
      });
    });
  }

  function setPrompt(prompt) {
    state.prompt = String(prompt || '');
    if (!mounted) return;
    const el = $('[data-studio-prompt]', root);
    if (el) el.value = state.prompt;
    const count = $('[data-prompt-count]', root);
    if (count) count.textContent = `${state.prompt.length} / 400`;
  }

  function setSeed(value, { paint = false } = {}) {
    const n = Number.parseInt(String(value).replace(/[^\d]/g, ''), 10);
    state.seed = Number.isFinite(n) ? clamp(n, 0, 99999) : 2049;
    if (!mounted) return;
    const input = $('[data-studio-seed]', root);
    if (input) input.value = String(state.seed);
    $('[data-preview-seed]', root).textContent = String(state.seed);
    if (paint && state.mode === 'image') renderPreviewStill();
  }

  function renderPreviewStill() {
    const stage = $('[data-preview-stage]', root);
    if (!stage || !canvas) return;
    const prompt = state.prompt.trim() || 'A glasshouse at the edge of a cold sea, warm light inside';
    const size = SIZES[state.size] || SIZES.square;
    const scale = 0.78;
    renderArt(canvas, {
      prompt, style: state.style, seed: state.seed,
      width: Math.round(size.w * scale), height: Math.round(size.h * scale)
    });
    canvas.dataset.hasArt = '1';
    stage.innerHTML = '';
    stage.appendChild(canvas);
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    canvas.style.display = 'block';
    $('[data-preview-meta]', root).textContent = `${SIZES[state.size].label}`;
    $('[data-preview-dim]', root).textContent = `${size.w} × ${size.h}`;
    $('[data-preview-prompt]', root).textContent = `“${prompt}”`;
    updateMeta();
  }

  function updateMeta() {
    if (!mounted) return;
    $('[data-preview-style]', root).textContent = SEED_STYLES[state.style]?.name || 'Meadow';
    $('[data-preview-seed]', root).textContent = String(state.seed);
    const size = SIZES[state.size] || SIZES.square;
    $('[data-output-note]', root).textContent = state.mode === 'video' ? `${state.duration}s · WebM` : `${size.w} × ${size.h}`;
    const snap = usageSnapshot();
    const kind = state.mode === 'video' ? 'videos' : 'images';
    $('[data-quota-left]', root).textContent = `${snap.remaining[kind]} left today`;
    $('[data-preview-owner]', root).textContent = snap.plan === 'guest' ? 'Guest workspace' : 'Saved on this device';
  }

  /* ---------- quota strip ----------------------------------------------- */

  function refresh() {
    if (!mounted) return;
    const snap = usageSnapshot();
    const quota = $('[data-studio-quota]', root);
    if (quota) {
      quota.innerHTML = `
        <div class="quota-strip__item">
          ${icon('image')}
          <span><b>${snap.remaining.images}</b> of ${snap.limits.images} images left</span>
          <span class="quota-strip__bar"><span class="quota-strip__fill" style="width:${Math.round((snap.used.images / snap.limits.images) * 100)}%"></span></span>
        </div>
        <div class="quota-strip__item">
          ${icon('video')}
          <span><b>${snap.remaining.videos}</b> of ${snap.limits.videos} motion loops left</span>
          <span class="quota-strip__bar"><span class="quota-strip__fill" style="width:${Math.round((snap.used.videos / snap.limits.videos) * 100)}%"></span></span>
        </div>
        ${snap.plan === 'guest'
          ? `<button type="button" class="linklike" data-quota-signup>Create a free account for 24 images & 3 loops</button>`
          : `<span class="quota-strip__reset">Resets at midnight · ${snap.label} plan</span>`}`;
      $('[data-quota-signup]', quota)?.addEventListener('click', () => ctx.openAuth('signup'));
    }
    updateMeta();
  }

  /* ---------- generation ------------------------------------------------ */

  function busyOverlay(label) {
    const stage = $('[data-preview-stage]', root);
    if (!stage) return;
    const overlay = document.createElement('div');
    overlay.className = 'preview-busy';
    overlay.innerHTML = `
      <span>${escapeHtml(label)}</span>
      <span class="preview-busy__bar"><span class="preview-busy__fill" style="width:4%"></span></span>
      <span class="preview-busy__label" data-busy-label>preparing</span>`;
    stage.appendChild(overlay);
    return overlay;
  }

  function progress(overlay, pct, label) {
    if (!overlay) return;
    const fill = overlay.querySelector('.preview-busy__fill');
    if (fill) fill.style.width = `${Math.round(pct)}%`;
    const l = overlay.querySelector('[data-busy-label]');
    if (l && label) l.textContent = label;
  }

  async function generate() {
    if (state.busy) return;
    const prompt = state.prompt.trim() || 'A glasshouse at the edge of a cold sea, warm light inside';
    if (!state.prompt.trim()) setPrompt(prompt);
    const kind = state.mode === 'video' ? 'videos' : 'images';

    if (!canGenerate(kind)) {
      quotaDialog(kind);
      return;
    }

    state.busy = true;
    const btn = $('[data-generate]', root);
    btn.disabled = true;
    renderPreviewStill();

    const overlay = busyOverlay(state.mode === 'video' ? 'Growing motion…' : 'Growing an image…');
    try {
      if (state.mode === 'video') {
        await generateVideo(overlay, prompt);
      } else {
        await generateImage(overlay, prompt);
      }
    } catch (err) {
      console.error(err);
      toast(err?.message || 'Generation failed', 'error');
      overlay?.remove();
    } finally {
      state.busy = false;
      btn.disabled = false;
    }
  }

  async function generateImage(overlay, prompt) {
    const size = SIZES[state.size] || SIZES.square;
    let pct = 6;
    const ticker = setInterval(() => {
      pct = Math.min(88, pct + 9);
      progress(overlay, pct, pct < 40 ? 'reading the light' : pct < 70 ? 'laying the field' : 'settling the grain');
    }, 90);

    await sleep(520);
    renderArt(canvas, {
      prompt, style: state.style, seed: state.seed, width: size.w, height: size.h
    });

    clearInterval(ticker);
    progress(overlay, 100, 'done');
    await sleep(180);

    const stage = $('[data-preview-stage]', root);
    stage.innerHTML = '';
    stage.appendChild(canvas);
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    canvas.dataset.hasArt = '1';

    $('[data-preview-meta]', root).textContent = `${size.label}`;
    $('[data-preview-dim]', root).textContent = `${size.w} × ${size.h}`;
    $('[data-preview-prompt]', root).textContent = `“${prompt}”`;
    $('[data-preview-seed]', root).textContent = String(state.seed);
    $('[data-download-preview]', root).disabled = false;
    lastVideoUrl = '';

    // Save a compact copy for the gallery.
    const thumb = document.createElement('canvas');
    renderArt(thumb, {
      prompt, style: state.style, seed: state.seed,
      width: Math.round(size.w * 0.72), height: Math.round(size.h * 0.72)
    });
    await saveMedia({
      id: uid('img'),
      owner: ownerId(),
      kind: 'image',
      prompt,
      style: state.style,
      seed: state.seed,
      width: size.w,
      height: size.h,
      dataUrl: thumb.toDataURL('image/jpeg', 0.9),
      createdAt: Date.now()
    });

    const result = consume('images');
    if (!result.ok) toast('That was the last image for today', 'error');
    else ctx.onUsage?.();
    refresh();
    await loadGallery();
    toast('Image grown and saved to your studio');
  }

  async function generateVideo(overlay, prompt) {
    if (!canvas.captureStream || !window.MediaRecorder) {
      throw new Error('Motion capture is not supported in this browser. Try Chrome or Edge.');
    }
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
      .find((m) => window.MediaRecorder.isTypeSupported?.(m)) || '';
    if (!mime) throw new Error('This browser cannot record WebM video.');

    const size = 640;
    const duration = state.duration;
    const fps = 24;
    const stream = canvas.captureStream(fps);
    const chunks = [];
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_600_000 });
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

    const stage = $('[data-preview-stage]', root);
    stage.innerHTML = '';
    stage.appendChild(canvas);
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    canvas.dataset.hasArt = '1';

    let frame = 0;
    let raf = 0;
    let stopped = false;
    const started = performance.now();

    const draw = () => {
      if (stopped) return;
      const elapsed = (performance.now() - started) / 1000;
      frame += 1 / fps;
      const phase = (frame / duration) % 1;
      renderArt(canvas, {
        prompt, style: state.style, seed: state.seed,
        width: size, height: size, phase, quality: 'motion'
      });
      progress(overlay, Math.min(96, (elapsed / duration) * 100), `frame ${Math.round(elapsed * fps)} · ${Math.min(duration, elapsed).toFixed(1)}s`);
      if (elapsed < duration + 0.12) raf = requestAnimationFrame(draw);
    };

    recorder.start(250);
    raf = requestAnimationFrame(draw);
    await sleep(duration * 1000 + 120);
    stopped = true;
    cancelAnimationFrame(raf);
    await new Promise((resolve) => {
      recorder.onstop = resolve;
      recorder.stop();
    });
    stream.getTracks().forEach((t) => t.stop());

    if (!chunks.length) throw new Error('The recorder produced no frames.');
    const blob = new Blob(chunks, { type: 'video/webm' });
    const dataUrl = await blobToDataUrl(blob);

    progress(overlay, 100, 'done');
    await sleep(160);

    const mimeType = recorder.mimeType || mime;
    const video = document.createElement('video');
    video.src = dataUrl;
    video.controls = true;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    stage.innerHTML = '';
    stage.appendChild(video);
    video.play?.().catch(() => {});
    lastVideoUrl = dataUrl;

    $('[data-preview-meta]', root).textContent = `${duration}s loop · WebM`;
    $('[data-preview-dim]', root).textContent = `${size} × ${size}`;
    $('[data-preview-prompt]', root).textContent = `“${prompt}”`;
    $('[data-download-preview]', root).disabled = false;

    await saveMedia({
      id: uid('vid'),
      owner: ownerId(),
      kind: 'video',
      prompt,
      style: state.style,
      seed: state.seed,
      width: size,
      height: size,
      duration,
      mimeType,
      dataUrl,
      createdAt: Date.now()
    });

    const result = consume('videos');
    if (!result.ok) toast('That was the last loop for today', 'error');
    else ctx.onUsage?.();
    refresh();
    await loadGallery();
    toast('Motion study captured');
  }

  function quotaDialog(kind) {
    const snap = usageSnapshot();
    const isVideo = kind === 'videos';
    const node = document.createElement('div');
    node.innerHTML = `
      <div class="modal__head">
        <div>
          <h2 class="modal__title">${isVideo ? 'Motion is deliberately scarce' : 'That is today’s images'}</h2>
          <p class="modal__sub">${isVideo ? 'Video is heavy, so the free plan keeps it small.' : 'Still images reset at midnight, local time.'}</p>
        </div>
        <button class="icon-btn" type="button" data-close-dialog aria-label="Close">${icon('close')}</button>
      </div>
      <div class="modal__body stack gap-12">
        <div class="acct-card" style="padding:14px">
          <span class="avatar avatar--lg">${isVideo ? '▶' : '✳'}</span>
          <div class="acct-card__meta">
            <b>${snap.remaining[kind]} left today</b>
            <p>${snap.label} plan · resets at midnight</p>
          </div>
        </div>
        <p class="muted" style="font-size:.84rem;line-height:1.55">
          ${snap.plan === 'guest'
            ? 'A free account raises the daily allowance to 24 images and 3 motion loops, and keeps your studio saved on this device.'
            : 'You can still make still images — or come back tomorrow. Conversation and code stay unlimited.'}
        </p>
      </div>
      <div class="modal__foot">
        <button class="btn btn--quiet" type="button" data-close-dialog>Not now</button>
        ${snap.plan === 'guest'
          ? '<button class="btn btn--primary" type="button" data-signup>Create free account</button>'
          : '<button class="btn btn--primary" type="button" data-close-dialog>Understood</button>'}
      </div>`;
    const close = mountDialog(node);
    $$('[data-close-dialog]', node).forEach((b) => b.addEventListener('click', close));
    $('[data-signup]', node)?.addEventListener('click', () => { close(); ctx.openAuth('signup'); });
  }

  /* ---------- download -------------------------------------------------- */

  function downloadCurrent() {
    const prompt = state.prompt.trim() || 'A glasshouse at the edge of a cold sea, warm light inside';
    if (state.mode === 'video' && lastVideoUrl) {
      downloadDataUrl(lastVideoUrl, `sage-seed-motion-${state.seed}.webm`);
      return;
    }
    if (state.mode === 'video') {
      toast('Capture a loop first');
      return;
    }
    const size = SIZES[state.size] || SIZES.square;
    const full = document.createElement('canvas');
    renderArt(full, { prompt, style: state.style, seed: state.seed, width: size.w, height: size.h });
    downloadDataUrl(full.toDataURL('image/png'), `sage-seed-${state.seed}.png`);
    toast('High-resolution PNG downloading');
  }

  /* ---------- gallery --------------------------------------------------- */

  let galleryCache = [];

  async function loadGallery() {
    if (!mounted) return;
    const host = $('[data-gallery]', root);
    if (!host) return;
    galleryCache = await listMedia(ownerId());
    const count = $('[data-gallery-count]', root);
    if (count) count.textContent = galleryCache.length ? `${galleryCache.length} saved on this device` : '';
    if (!galleryCache.length) {
      host.innerHTML = '<div class="gallery-empty">Nothing here yet. Describe something and press <b>Grow an image</b> — your pieces will collect here.</div>';
      return;
    }
    host.innerHTML = `<div class="gallery-grid">${galleryCache.map((item) => `
      <button class="gallery-item" type="button" data-gallery-id="${item.id}" aria-label="${escapeHtml(item.prompt || 'Generated work')}">
        ${item.kind === 'video'
          ? `<video src="${item.dataUrl}" muted loop playsinline preload="metadata"></video>`
          : `<img src="${item.dataUrl}" alt="${escapeHtml(item.prompt || 'Generated image')}" loading="lazy">`}
        <span class="gallery-item__kind">${item.kind === 'video' ? 'Motion' : 'Image'}</span>
        <span class="gallery-item__del" role="button" tabindex="0" data-gallery-delete="${item.id}" aria-label="Delete">${icon('trash')}</span>
        <span class="gallery-item__meta">
          <b>${escapeHtml(item.prompt || 'Untitled')}</b>
          <span>seed ${item.seed} · ${SEED_STYLES[item.style]?.name || item.style}</span>
        </span>
      </button>`).join('')}</div>`;

    // Gentle hover playback for motion thumbnails.
    $$('video', host).forEach((v) => {
      const card = v.closest('.gallery-item');
      card?.addEventListener('mouseenter', () => v.play?.().catch(() => {}));
      card?.addEventListener('mouseleave', () => { v.pause?.(); v.currentTime = 0; });
    });
  }

  function openMedia(id) {
    const item = galleryCache.find((i) => i.id === id);
    if (!item) return;
    const node = document.createElement('div');
    node.className = 'media-modal';
    node.innerHTML = `
      <div class="modal__head">
        <div>
          <h2 class="modal__title">${item.kind === 'video' ? 'Motion study' : 'Image'}</h2>
          <p class="modal__sub">${escapeHtml(item.prompt || '')}</p>
        </div>
        <button class="icon-btn" type="button" data-close-dialog aria-label="Close">${icon('close')}</button>
      </div>
      <div class="modal__body">
        <div class="media-preview">
          ${item.kind === 'video'
            ? `<video src="${item.dataUrl}" controls loop autoplay muted playsinline></video>`
            : `<img src="${item.dataUrl}" alt="${escapeHtml(item.prompt || '')}">`}
        </div>
        <div class="media-meta">
          <span class="chip chip--sage">${escapeHtml(SEED_STYLES[item.style]?.name || item.style)}</span>
          <span class="chip">seed ${item.seed}</span>
          <span class="chip">${item.width} × ${item.height}</span>
          ${item.kind === 'video' ? `<span class="chip">${item.duration}s</span>` : ''}
          <span class="chip chip--outline">${new Date(item.createdAt).toLocaleDateString()}</span>
        </div>
      </div>
      <div class="modal__foot">
        <button class="btn btn--danger btn--sm" type="button" data-delete>${icon('trash')} Delete</button>
        <button class="btn btn--quiet btn--sm" type="button" data-reuse>${icon('wand')} Reuse prompt</button>
        <button class="btn btn--primary btn--sm" type="button" data-download>${icon('download')} Download</button>
      </div>`;
    const close = mountDialog(node, { wide: true });
    $('[data-close-dialog]', node).addEventListener('click', close);
    $('[data-download]', node).addEventListener('click', () => {
      if (item.kind === 'video') {
        downloadDataUrl(item.dataUrl, `sage-seed-motion-${item.seed}.webm`);
        return;
      }
      const full = document.createElement('canvas');
      renderArt(full, {
        prompt: item.prompt, style: item.style, seed: item.seed,
        width: item.width, height: item.height
      });
      downloadDataUrl(full.toDataURL('image/png'), `sage-seed-${item.seed}.png`);
    });
    $('[data-reuse]', node).addEventListener('click', () => {
      setPrompt(item.prompt || '');
      state.style = item.style;
      setSeed(item.seed);
      paintStyles();
      if (state.mode === 'image') renderPreviewStill();
      close();
      root.scrollIntoView({ behavior: 'smooth', block: 'start' });
      toast('Prompt and seed restored');
    });
    $('[data-delete]', node).addEventListener('click', async () => {
      await removeMedia(item.id);
      close();
      loadGallery();
      toast('Removed');
    });
  }

  /* ---------- api ------------------------------------------------------- */

  function openWith({ prompt, style } = {}) {
    if (!mounted) mount();
    if (prompt != null) setPrompt(prompt);
    if (style && SEED_STYLES[style]) {
      state.style = style;
      paintStyles();
      if (state.mode === 'image') renderPreviewStill();
    }
    refresh();
    loadGallery();
  }

  const api = {
    mount,
    refresh() {
      if (!mounted) return;
      setPrompt(state.prompt);
      setSeed(state.seed);
      paintStyles();
      refresh();
      loadGallery();
    },
    openWith,
    applyDefaults() {
      adoptDefaults();
      if (!mounted) return;
      const sizeSelect = $('[data-studio-size]', root);
      if (sizeSelect) sizeSelect.value = state.size;
      paintStyles();
      if (state.mode === 'image') renderPreviewStill();
      updateMeta();
      refresh();
    },
    get mounted() { return mounted; }
  };

  return api;

  function ownerId() {
    return ctx.getUser()?.id || 'guest';
  }
}

/* ---------- helpers ----------------------------------------------------- */

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

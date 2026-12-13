/* ==========================================================================
   SageAI — settings view.
   Account, appearance, WebLLM connection, conversation defaults, studio and data.
   ========================================================================== */

import { MODELS, DEFAULT_WEBLLM_MODEL, VERSION, APP_NAME, MOTTO, SHORTCUTS } from './config.js';
import { updateProfile, changePassword, deleteAccount } from './auth.js';
import { usageSnapshot } from './quota.js';
import { clearMedia } from './media.js';
import { exportData, importChats, deleteAllChats, resetSettings } from './store.js';
import { SEED_STYLES } from './sage-seed.js';
import {
  $, $$, escapeHtml, icon, toast, copyText, mountDialog, confirmDialog,
  downloadBlob, formatRelative, clamp
} from './util.js';

export function createSettings(ctx) {
  let mounted = false;
  let root = null;
  let connTimer = 0;

  function mount() {
    root = $('[data-view="settings"]');
    if (!root) return api;
    render();
    mounted = true;
    return api;
  }

  function s() {
    return ctx.getSettings();
  }

  function refresh() {
    if (!mounted) return;
    syncControls();
    paintAccount();
    paintUsage();
    paintConnection();
    paintTheme();
  }

  /* ---------- shell ----------------------------------------------------- */

  function render() {
    if (!root) return;
    const settings = s();
    const activeWebllmModel = settings.webllmModel || DEFAULT_WEBLLM_MODEL;
    const maxTokensVal = settings.maxTokens ?? 2048;

    root.innerHTML = `
      <div class="page">
        <div class="page-head">
          <div>
            <span class="page-head__eyebrow">${icon('settings')} Settings</span>
            <h1>Make it <em>yours.</em></h1>
            <p>Everything here is stored in this browser. No SageAI account server, no analytics, and inference runs locally via WebLLM and WebGPU when supported.</p>
          </div>
          <div class="page-head__actions">
            <a class="btn btn--quiet btn--sm" href="index.html">${icon('arrow')} Back to site</a>
          </div>
        </div>

        <div class="settings-layout">
          <nav class="settings-nav" aria-label="Settings sections">
            <a href="#account" class="is-active">Account</a>
            <a href="#appearance">Appearance</a>
            <a href="#connection">WebLLM</a>
            <a href="#conversation">Conversation</a>
            <a href="#studio-settings">Studio</a>
            <a href="#data">Data</a>
            <span class="settings-nav__label">About</span>
            <a href="#about">About SageAI</a>
            <a href="#shortcuts">Shortcuts</a>
          </nav>

          <div class="settings-body">
            <section class="settings-section" id="account">
              <div class="section-card" data-account-card></div>
            </section>

            <section class="settings-section" id="appearance">
              <div class="settings-section__title">${icon('palette')} Appearance</div>
              <div class="section-card">
                <div class="setting-row setting-row--stack">
                  <div class="setting-row__text">
                    <b>Theme</b>
                    <p>Follow the system, or pin light or dark.</p>
                  </div>
                  <div class="setting-row__control" style="width:100%">
                    <div class="theme-cards" data-theme-cards>
                      ${['system', 'light', 'dark'].map((mode) => `
                        <button class="theme-card" type="button" data-theme-mode="${mode}">
                          <span class="theme-card__preview" data-mode="${mode}"><i class="tp-bg"></i><i class="tp-card"></i></span>
                          ${mode[0].toUpperCase() + mode.slice(1)}
                        </button>`).join('')}
                    </div>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Accent</b>
                    <p>Sage is the house colour. Pine, clay and slate are quieter rooms.</p>
                  </div>
                  <div class="setting-row__control">
                    <div class="swatches" data-swatches>
                      ${['sage', 'pine', 'clay', 'slate'].map((a) => `<button class="swatch" type="button" data-accent="${a}" aria-label="${a} accent"></button>`).join('')}
                    </div>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Text size</b>
                    <p>Scale the whole interface without zooming the page.</p>
                  </div>
                  <div class="setting-row__control">
                    <input class="range" style="width:130px" type="range" min="0.9" max="1.15" step="0.05" value="${settings.fontScale ?? 1}" data-font-scale aria-label="Text size">
                    <span class="range-val" data-font-val>${Math.round((settings.fontScale ?? 1) * 100)}%</span>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Reduce motion</b>
                    <p>Calms animations and the landing art. The system preference is respected either way.</p>
                  </div>
                  <label class="switch setting-row__control">
                    <input type="checkbox" data-reduce-motion${settings.reduceMotion ? ' checked' : ''}>
                    <span class="switch__track"></span>
                  </label>
                </div>
              </div>
            </section>

            <section class="settings-section" id="connection">
              <div class="settings-section__title">${icon('cpu')} WebLLM runtime</div>
              <div class="section-card">
                <div class="setting-row setting-row--stack">
                  <div class="setting-row__text">
                    <b>Default MLC model ID</b>
                    <p>Model weights download into your browser cache on first run and execute locally via WebGPU.</p>
                  </div>
                  <div style="width:100%">
                    <div class="endpoint-row">
                      <input class="input" data-webllm-model value="${escapeHtml(activeWebllmModel)}" placeholder="${escapeHtml(DEFAULT_WEBLLM_MODEL)}" spellcheck="false" autocomplete="off">
                      <button class="btn btn--primary btn--sm" type="button" data-save-webllm>Check & save</button>
                    </div>
                    <div class="test-result" data-test-result></div>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Demo fallback</b>
                    <p>If WebGPU is unavailable or model loading fails, answer from the built-in rehearsal engine instead of failing. The reply is clearly marked as demo.</p>
                  </div>
                  <label class="switch setting-row__control">
                    <input type="checkbox" data-demo-fallback${settings.demoFallback !== false ? ' checked' : ''}>
                    <span class="switch__track"></span>
                  </label>
                </div>
                <div class="setting-row setting-row--stack">
                  <div class="setting-row__text">
                    <b>Browser & catalog status</b>
                    <p data-installed-line>Checking WebGPU…</p>
                  </div>
                  <div class="custom-models" data-installed-chips></div>
                </div>
              </div>

              <div class="section-card">
                <div class="section-card__head">
                  <div>
                    <h2>How in-browser WebLLM runs</h2>
                    <p>No local server or port forwarding is required—just a WebGPU-enabled browser.</p>
                  </div>
                </div>
                <div class="onboard-steps">
                  <div class="onboard-step">
                    <span class="onboard-step__num">1</span>
                    <div style="width:100%">
                      <b>Use a WebGPU browser</b>
                      <p>Chrome, Edge, or another browser with WebGPU enabled and sufficient free memory for model weights.</p>
                      <div class="onboard-code"><span>${escapeHtml(DEFAULT_WEBLLM_MODEL)}</span><button class="copy-btn" type="button" data-copy="${escapeHtml(DEFAULT_WEBLLM_MODEL)}">${icon('copy')} Copy</button></div>
                    </div>
                  </div>
                  <div class="onboard-step">
                    <span class="onboard-step__num">2</span>
                    <div style="width:100%">
                      <b>Pick a Sage persona or MLC model</b>
                      <p>Choose a model in Chat or Models; larger parameter sizes require more GPU memory and take longer to download once.</p>
                    </div>
                  </div>
                  <div class="onboard-step">
                    <span class="onboard-step__num">3</span>
                    <div style="width:100%">
                      <b>Prompt directly in Chat</b>
                      <p>Once weights are cached by WebLLM, subsequent runs load faster from browser storage.</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section class="settings-section" id="conversation">
              <div class="settings-section__title">${icon('chat')} Conversation defaults</div>
              <div class="section-card">
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Default model</b>
                    <p>What every new conversation starts with.</p>
                  </div>
                  <div class="setting-row__control" style="width:min(230px,100%)">
                    <select class="select" data-default-model>
                      ${MODELS.filter((m) => m.kind !== 'image' && m.kind !== 'video').map((m) => `<option value="${m.id}"${m.id === settings.defaultModel ? ' selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}
                    </select>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Temperature</b>
                    <p>Lower is steadier and more literal. Higher wanders further.</p>
                  </div>
                  <div class="setting-row__control">
                    <input class="range" style="width:130px" type="range" min="0" max="1.2" step="0.05" value="${settings.temperature ?? 0.7}" data-temperature>
                    <span class="range-val" data-temp-val>${Number(settings.temperature ?? 0.7).toFixed(2)}</span>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Max response tokens</b>
                    <p>Upper token cap per generated reply.</p>
                  </div>
                  <div class="setting-row__control">
                    <select class="select mini-select" data-max-tokens>
                      ${[512, 1024, 2048, 4096].map((n) => `<option value="${n}"${n === maxTokensVal ? ' selected' : ''}>${n.toLocaleString()} tokens</option>`).join('')}
                    </select>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Demo cadence</b>
                    <p>How quickly the rehearsal engine types when WebLLM isn't active.</p>
                  </div>
                  <div class="setting-row__control">
                    <div class="segmented" data-speed>
                      ${[['slow', 'Slow'], ['natural', 'Natural'], ['brisk', 'Brisk']].map(([v, l]) => `<button type="button" data-speed-val="${v}" aria-selected="${(settings.streamSpeed || 'natural') === v}">${l}</button>`).join('')}
                    </div>
                  </div>
                </div>
                <div class="setting-row setting-row--stack">
                  <div class="setting-row__text">
                    <b>Global instructions</b>
                    <p>Appended to every conversation after the model's own temperament. Keep it short.</p>
                  </div>
                  <textarea class="textarea" data-system-prompt placeholder="e.g. I prefer British spelling. Be concise. Never use em dashes.">${escapeHtml(settings.systemPrompt || '')}</textarea>
                </div>
              </div>
            </section>

            <section class="settings-section" id="studio-settings">
              <div class="settings-section__title">${icon('image')} Studio</div>
              <div class="section-card">
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Default direction</b>
                    <p>The art direction a new Studio session opens with.</p>
                  </div>
                  <div class="setting-row__control">
                    <select class="select mini-select" data-default-style>
                      ${Object.entries(SEED_STYLES).map(([k, v]) => `<option value="${k}"${k === settings.defaultStyle ? ' selected' : ''}>${escapeHtml(v.name)}</option>`).join('')}
                    </select>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Default canvas</b>
                    <p>Square suits most prompts; landscape for places, portrait for objects.</p>
                  </div>
                  <div class="setting-row__control">
                    <select class="select mini-select" data-default-size>
                      <option value="square"${settings.imageSize === 'square' ? ' selected' : ''}>Square</option>
                      <option value="landscape"${settings.imageSize === 'landscape' ? ' selected' : ''}>Landscape</option>
                      <option value="portrait"${settings.imageSize === 'portrait' ? ' selected' : ''}>Portrait</option>
                    </select>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Studio gallery</b>
                    <p>Images and loops are kept in IndexedDB on this device. Clearing is immediate.</p>
                  </div>
                  <div class="setting-row__control">
                    <button class="btn btn--quiet btn--sm" type="button" data-clear-gallery>${icon('trash')} Clear gallery</button>
                  </div>
                </div>
              </div>
            </section>

            <section class="settings-section" id="data">
              <div class="settings-section__title">${icon('database')} Data</div>
              <div class="section-card">
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Export</b>
                    <p>Download every conversation and your settings as one JSON file.</p>
                  </div>
                  <div class="setting-row__control">
                    <button class="btn btn--quiet btn--sm" type="button" data-export>${icon('download')} Export JSON</button>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Import</b>
                    <p>Merge conversations from a previous SageAI export. Existing ids are skipped.</p>
                  </div>
                  <div class="setting-row__control">
                    <button class="btn btn--quiet btn--sm" type="button" data-import>${icon('arrow-down')} Import</button>
                    <input type="file" accept="application/json,.json" data-import-input hidden>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Conversations</b>
                    <p>Delete every conversation stored for this account on this device.</p>
                  </div>
                  <div class="setting-row__control">
                    <button class="btn btn--danger btn--sm" type="button" data-clear-chats>${icon('trash')} Delete all</button>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Reset settings</b>
                    <p>Restore theme, WebLLM and model defaults. Conversations are untouched.</p>
                  </div>
                  <div class="setting-row__control">
                    <button class="btn btn--quiet btn--sm" type="button" data-reset-settings>${icon('refresh')} Reset</button>
                  </div>
                </div>
              </div>
            </section>

            <section class="settings-section" id="about">
              <div class="settings-section__title">${icon('leaf')} About</div>
              <div class="section-card">
                <div class="row gap-12" style="align-items:flex-start">
                  <img src="assets/img/logo-mark.svg" alt="" width="42" height="42">
                  <div>
                    <div class="motd">${escapeHtml(MOTTO)}</div>
                    <p class="muted" style="font-size:.8rem;margin-top:4px">${escapeHtml(APP_NAME)} v${escapeHtml(VERSION)} · a static, browser-local front end powered by WebLLM.</p>
                  </div>
                </div>
                <div class="setting-row" style="margin-top:8px">
                  <div class="setting-row__text">
                    <b>Source & issues</b>
                    <p>Everything is plain HTML, CSS and JavaScript modules. Fork it, change the accent, run it in the browser.</p>
                  </div>
                  <div class="setting-row__control">
                    <a class="btn btn--quiet btn--sm" href="https://github.com/404henryyynotfound/sage-ai" target="_blank" rel="noopener">${icon('github')} GitHub</a>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Privacy, plainly</b>
                    <p>Accounts, quotas and chats live in localStorage; studio media lives in IndexedDB; model weights live in browser storage. Clearing browser data erases them.</p>
                  </div>
                  <div class="setting-row__control">
                    <span class="chip chip--sage">${icon('shield')} Browser-local</span>
                  </div>
                </div>
              </div>
            </section>

            <section class="settings-section" id="shortcuts">
              <div class="settings-section__title">${icon('keyboard')} Keyboard</div>
              <div class="section-card">
                <div class="shortcut-list">
                  ${SHORTCUTS.filter(([, , id]) => id !== 'escape').map(([keys, label]) => `
                    <div class="shortcut-row"><p>${escapeHtml(label)}</p><span class="keys">${keys.split(' ').map((k) => `<span class="kbd">${escapeHtml(k)}</span>`).join('')}</span></div>`).join('')}
                  <div class="shortcut-row"><p>Send message</p><span class="keys"><span class="kbd">Enter</span></span></div>
                  <div class="shortcut-row"><p>New line</p><span class="keys"><span class="kbd">Shift</span><span class="kbd">Enter</span></span></div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>`;

    paintAccount();
    paintUsage();
    paintTheme();
    wire();
    paintConnection();
  }

  /* ---------- account --------------------------------------------------- */

  function paintAccount() {
    const host = $('[data-account-card]', root);
    if (!host) return;
    const user = ctx.getUser();
    const snap = usageSnapshot();

    if (!user) {
      host.innerHTML = `
        <div class="section-card__head">
          <div>
            <h2>You are browsing as a guest</h2>
            <p>A free account is just a name, an email and a password kept on this device. It raises your generation quota and keeps conversations separate.</p>
          </div>
          <span class="badge badge--muted">Guest</span>
        </div>
        <div class="row gap-8" style="flex-wrap:wrap">
          <button class="btn btn--primary btn--sm" type="button" data-signup>${icon('user')} Create free account</button>
          <button class="btn btn--quiet btn--sm" type="button" data-signin>Sign in</button>
        </div>
        <p class="field__hint" style="margin-top:10px">No email is ever sent. Nothing leaves this browser.</p>`;
      $('[data-signup]', host)?.addEventListener('click', () => ctx.openAuth('signup'));
      $('[data-signin]', host)?.addEventListener('click', () => ctx.openAuth('signin'));
      return;
    }

    host.innerHTML = `
      <div class="section-card__head">
        <div>
          <h2>Account</h2>
          <p>Kept in this browser with a PBKDF2-stretched password. Signed in on this device.</p>
        </div>
        <span class="badge">${escapeHtml(snap.label)} plan</span>
      </div>
      <div class="acct-card">
        <span class="avatar avatar--lg" data-color="${user.color ?? 0}">${escapeHtml(user.initials || 'S')}</span>
        <div class="acct-card__meta">
          <b>${escapeHtml(user.name)}</b>
          <p>${escapeHtml(user.email)} · joined ${formatRelative(user.createdAt)}</p>
        </div>
        <div class="acct-card__plan">
          <button class="btn btn--quiet btn--sm" type="button" data-signout>${icon('logout')} Sign out</button>
        </div>
      </div>
      <div class="field" style="margin-top:18px">
        <label for="acctName">Display name</label>
        <input id="acctName" class="input" data-account-name value="${escapeHtml(user.name)}" maxlength="40">
      </div>
      <div class="field" style="margin-top:12px">
        <label for="acctEmail">Email</label>
        <input id="acctEmail" class="input" type="email" data-account-email value="${escapeHtml(user.email)}">
      </div>
      <div class="row gap-8" style="margin-top:14px;flex-wrap:wrap">
        <button class="btn btn--primary btn--sm" type="button" data-save-profile>Save details</button>
        <button class="btn btn--quiet btn--sm" type="button" data-change-password>${icon('key')} Change password</button>
      </div>
      <div class="usage-big">
        <div class="usage-big__item">
          <div class="usage-big__top"><span>Images today</span><b>${snap.used.images} / ${snap.limits.images}</b></div>
          <div class="usage-big__track"><div class="usage-big__fill" style="width:${Math.round((snap.used.images / snap.limits.images) * 100)}%"></div></div>
        </div>
        <div class="usage-big__item">
          <div class="usage-big__top"><span>Motion today</span><b>${snap.used.videos} / ${snap.limits.videos}</b></div>
          <div class="usage-big__track"><div class="usage-big__fill" style="width:${Math.round((snap.used.videos / snap.limits.videos) * 100)}%"></div></div>
        </div>
      </div>
      <div class="section-card danger-zone" style="margin-top:20px;background:transparent">
        <div class="section-card__head">
          <div>
            <h2>Delete this account</h2>
            <p>Removes the account and signs out. Conversations and studio media stay on the device until you clear them.</p>
          </div>
        </div>
        <button class="btn btn--danger btn--sm" type="button" data-delete-account>${icon('trash')} Delete account</button>
      </div>`;

    $('[data-signout]', host)?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Sign out?',
        body: 'Your conversations stay on this device. You can sign back in any time.',
        confirm: 'Sign out'
      });
      if (!ok) return;
      ctx.signOut();
      render();
    });

    $('[data-save-profile]', host)?.addEventListener('click', () => {
      try {
        const updated = updateProfile({
          name: $('[data-account-name]', host)?.value,
          email: $('[data-account-email]', host)?.value
        });
        ctx.onAccountChanged(updated);
        toast('Details saved');
        paintAccount();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('[data-change-password]', host)?.addEventListener('click', openPasswordDialog);
    $('[data-delete-account]', host)?.addEventListener('click', openDeleteDialog);
  }

  function openPasswordDialog() {
    const node = document.createElement('div');
    node.innerHTML = `
      <div class="modal__head">
        <div><h2 class="modal__title">Change password</h2><p class="modal__sub">You will stay signed in on this device.</p></div>
        <button class="icon-btn" type="button" data-close-dialog aria-label="Close">${icon('close')}</button>
      </div>
      <div class="modal__body stack gap-12">
        <div class="field"><label for="pwCurrent">Current password</label><input id="pwCurrent" class="input" type="password" data-current autocomplete="current-password"></div>
        <div class="field"><label for="pwNext">New password</label><input id="pwNext" class="input" type="password" data-next autocomplete="new-password"><span class="field__hint">At least 8 characters.</span></div>
        <div class="field"><label for="pwConfirm">Repeat new password</label><input id="pwConfirm" class="input" type="password" data-confirm autocomplete="new-password"></div>
        <div class="field__error" data-error hidden></div>
      </div>
      <div class="modal__foot">
        <button class="btn btn--quiet" type="button" data-close-dialog>Cancel</button>
        <button class="btn btn--primary" type="button" data-save>Update password</button>
      </div>`;
    const close = mountDialog(node);
    const error = $('[data-error]', node);
    const showError = (msg) => { if (error) { error.hidden = false; error.textContent = msg; } };
    $$('[data-close-dialog]', node).forEach((b) => b.addEventListener('click', close));
    $('[data-save]', node)?.addEventListener('click', async () => {
      const current = $('[data-current]', node)?.value || '';
      const next = $('[data-next]', node)?.value || '';
      const confirm = $('[data-confirm]', node)?.value || '';
      if (next !== confirm) { showError('The new passwords do not match.'); return; }
      try {
        await changePassword(current, next);
        close();
        toast('Password updated');
      } catch (err) {
        showError(err.message);
      }
    });
  }

  function openDeleteDialog() {
    const node = document.createElement('div');
    node.innerHTML = `
      <div class="modal__head">
        <div><h2 class="modal__title">Delete account?</h2><p class="modal__sub">This cannot be undone. Your conversations and media remain until cleared separately.</p></div>
        <button class="icon-btn" type="button" data-close-dialog aria-label="Close">${icon('close')}</button>
      </div>
      <div class="modal__body stack gap-12">
        <div class="field"><label for="delPw">Confirm your password</label><input id="delPw" class="input" type="password" data-password autocomplete="current-password"></div>
        <div class="field__error" data-error hidden></div>
      </div>
      <div class="modal__foot">
        <button class="btn btn--quiet" type="button" data-close-dialog>Keep account</button>
        <button class="btn btn--danger" type="button" data-delete>Delete permanently</button>
      </div>`;
    const close = mountDialog(node);
    const error = $('[data-error]', node);
    $$('[data-close-dialog]', node).forEach((b) => b.addEventListener('click', close));
    $('[data-delete]', node)?.addEventListener('click', async () => {
      try {
        await deleteAccount($('[data-password]', node)?.value || '');
        close();
        ctx.onAccountChanged(null);
        toast('Account deleted');
        render();
      } catch (err) {
        if (error) {
          error.hidden = false;
          error.textContent = err.message;
        }
      }
    });
  }

  function paintUsage() {
    // Usage is rendered inside the account card.
  }

  /* ---------- appearance ------------------------------------------------ */

  function paintTheme() {
    if (!root) return;
    const settings = s();
    $$('[data-theme-mode]', root).forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.themeMode === settings.theme);
    });
    $$('[data-accent]', root).forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.accent === settings.accent);
    });
    const fontVal = $('[data-font-val]', root);
    if (fontVal) fontVal.textContent = `${Math.round((settings.fontScale ?? 1) * 100)}%`;
  }

  /* ---------- WebLLM connection ----------------------------------------- */

  function paintConnection() {
    if (!root) return;
    const conn = ctx.getConnection?.() || {};
    const settings = s();
    const activeModelId = settings.webllmModel || DEFAULT_WEBLLM_MODEL;

    const result = $('[data-test-result]', root);
    if (result) {
      if (conn.checking) {
        result.innerHTML = `${icon('clock')} Checking WebGPU for ${escapeHtml(activeModelId)}…`;
        result.style.color = 'var(--muted)';
      } else if (conn.online) {
        result.innerHTML = `${icon('check')} WebGPU ready · ${escapeHtml(conn.adapterLabel || 'GPU adapter')} · ${conn.models?.length || 0} catalog models · ${conn.latency || 0} ms`;
        result.style.color = 'var(--sage-strong)';
      } else {
        result.innerHTML = `${icon('alert')} ${escapeHtml(conn.error?.message || 'WebGPU unavailable — demo fallback active')}`;
        result.style.color = 'var(--muted)';
      }
    }

    const line = $('[data-installed-line]', root);
    if (line) {
      line.textContent = conn.online
        ? `WebGPU active (${conn.adapterLabel || 'Browser GPU'}). Default MLC model: ${activeModelId}.`
        : 'WebGPU not detected in this browser; replies use the built-in rehearsal mode when enabled.';
    }

    const chips = $('[data-installed-chips]', root);
    if (chips) {
      const ids = (conn.models && conn.models.length)
        ? conn.models.slice(0, 8)
        : MODELS.map((m) => m.webllmModel).filter(Boolean);
      chips.innerHTML = ids.map((id) => `<span class="chip${id === activeModelId ? ' chip--sage' : ''}">${escapeHtml(id)}</span>`).join('');
    }
  }

  /* ---------- controls & wiring ----------------------------------------- */

  function syncControls() {
    if (!root) return;
    const settings = s();
    const webllmInput = $('[data-webllm-model]', root);
    if (webllmInput && document.activeElement !== webllmInput) {
      webllmInput.value = settings.webllmModel || DEFAULT_WEBLLM_MODEL;
    }
    const demoBox = $('[data-demo-fallback]', root);
    if (demoBox) demoBox.checked = settings.demoFallback !== false;

    const motionBox = $('[data-reduce-motion]', root);
    if (motionBox) motionBox.checked = Boolean(settings.reduceMotion);

    const fontScale = $('[data-font-scale]', root);
    if (fontScale) fontScale.value = String(settings.fontScale ?? 1);

    const defModel = $('[data-default-model]', root);
    if (defModel) defModel.value = settings.defaultModel || 'sage-oak-1';

    const tempInput = $('[data-temperature]', root);
    if (tempInput) tempInput.value = String(settings.temperature ?? 0.7);
    const tempVal = $('[data-temp-val]', root);
    if (tempVal) tempVal.textContent = Number(settings.temperature ?? 0.7).toFixed(2);

    const maxTok = $('[data-max-tokens]', root);
    if (maxTok) maxTok.value = String(settings.maxTokens ?? 2048);

    $$('[data-speed-val]', root).forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.speedVal === (settings.streamSpeed || 'natural')));
    });

    const sysPrompt = $('[data-system-prompt]', root);
    if (sysPrompt && document.activeElement !== sysPrompt) {
      sysPrompt.value = settings.systemPrompt || '';
    }

    const defStyle = $('[data-default-style]', root);
    if (defStyle) defStyle.value = settings.defaultStyle || 'meadow';

    const defSize = $('[data-default-size]', root);
    if (defSize) defSize.value = settings.imageSize || 'square';
  }

  function wire() {
    if (!root) return;

    $$('.settings-nav a[href^="#"]', root).forEach((link) => {
      link.addEventListener('click', (e) => {
        const href = link.getAttribute('href') || '';
        const target = href.startsWith('#') ? $(href, root) : null;
        if (target) {
          e.preventDefault();
          $$('.settings-nav a', root).forEach((a) => a.classList.remove('is-active'));
          link.classList.add('is-active');
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });

    $$('[data-theme-mode]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.updateSettings({ theme: btn.dataset.themeMode });
        paintTheme();
      });
    });

    $$('[data-accent]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.updateSettings({ accent: btn.dataset.accent });
        paintTheme();
      });
    });

    $('[data-font-scale]', root)?.addEventListener('input', (e) => {
      const val = clamp(parseFloat(e.target.value) || 1, 0.9, 1.15);
      const label = $('[data-font-val]', root);
      if (label) label.textContent = `${Math.round(val * 100)}%`;
      ctx.updateSettings({ fontScale: val }, { silent: true });
    });

    $('[data-reduce-motion]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ reduceMotion: e.target.checked });
    });

    const saveWebllm = async () => {
      const input = $('[data-webllm-model]', root);
      const nextModel = (input?.value || '').trim() || DEFAULT_WEBLLM_MODEL;
      ctx.updateSettings({ webllmModel: nextModel });
      await ctx.checkConnection?.({ announce: true });
      paintConnection();
    };

    $('[data-save-webllm]', root)?.addEventListener('click', saveWebllm);
    $('[data-webllm-model]', root)?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveWebllm();
      }
    });

    $('[data-demo-fallback]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ demoFallback: e.target.checked });
    });

    $('[data-default-model]', root)?.addEventListener('change', (e) => {
      ctx.setDefaultModel?.(e.target.value);
      ctx.updateSettings({ defaultModel: e.target.value });
    });

    $('[data-temperature]', root)?.addEventListener('input', (e) => {
      const val = clamp(parseFloat(e.target.value) || 0.7, 0, 1.2);
      const label = $('[data-temp-val]', root);
      if (label) label.textContent = val.toFixed(2);
      ctx.updateSettings({ temperature: val }, { silent: true });
    });

    $('[data-max-tokens]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ maxTokens: parseInt(e.target.value, 10) || 2048 });
    });

    $$('[data-speed-val]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        const speed = btn.dataset.speedVal;
        ctx.updateSettings({ streamSpeed: speed });
        $$('[data-speed-val]', root).forEach((b) => {
          b.setAttribute('aria-selected', String(b.dataset.speedVal === speed));
        });
      });
    });

    $('[data-system-prompt]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ systemPrompt: e.target.value });
    });

    $('[data-default-style]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ defaultStyle: e.target.value });
    });

    $('[data-default-size]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ imageSize: e.target.value });
    });

    $('[data-clear-gallery]', root)?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Clear studio gallery?',
        body: 'Removes all saved images and motion studies from IndexedDB on this device.',
        confirm: 'Clear gallery',
        danger: true
      });
      if (!ok) return;
      await clearMedia?.();
      toast('Studio gallery cleared');
    });

    $('[data-export]', root)?.addEventListener('click', () => {
      try {
        const payload = exportData?.();
        const json = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
        downloadBlob(new Blob([json], { type: 'application/json' }), `sageai-backup-${Date.now()}.json`);
        toast('Backup exported', 'ok');
      } catch (err) {
        toast(err?.message || 'Could not export backup', 'error');
      }
    });

    const importInput = $('[data-import-input]', root);
    $('[data-import]', root)?.addEventListener('click', () => importInput?.click());
    importInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        importChats?.(parsed);
        ctx.reloadChats?.();
        toast('Conversations imported', 'ok');
      } catch (err) {
        toast(err?.message || 'Invalid backup file', 'error');
      }
    });

    $('[data-clear-chats]', root)?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Delete all conversations?',
        body: 'This removes every conversation stored for this account on this device.',
        confirm: 'Delete all',
        danger: true
      });
      if (!ok) return;
      deleteAllChats?.();
      ctx.reloadChats?.();
      toast('All conversations deleted');
    });

    $('[data-reset-settings]', root)?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Reset settings?',
        body: 'Restores theme, WebLLM and model defaults. Your conversations stay intact.',
        confirm: 'Reset'
      });
      if (!ok) return;
      const defaults = resetSettings?.() || {};
      ctx.reloadSettings?.();
      if (Object.keys(defaults).length) ctx.updateSettings(defaults, { silent: true });
      syncControls();
      paintTheme();
      paintConnection();
      toast('Settings reset');
    });

    $$('[data-copy]', root).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const text = btn.getAttribute('data-copy') || '';
        const ok = await copyText(text);
        toast(ok ? 'Copied command' : 'Could not copy');
      });
    });

    clearTimeout(connTimer);
    connTimer = window.setTimeout(() => paintConnection(), 120);
  }

  const api = { mount, refresh };
  return api;
}

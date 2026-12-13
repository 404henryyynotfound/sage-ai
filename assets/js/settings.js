/* ==========================================================================
   SageAI — settings view.
   Account, appearance, connection, conversation defaults, studio and data.
   ========================================================================== */

import { MODELS, VERSION, APP_NAME, MOTTO, SHORTCUTS } from './config.js';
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
    root.innerHTML = `
      <div class="page">
        <div class="page-head">
          <div>
            <span class="page-head__eyebrow">${icon('settings')} Settings</span>
            <h1>Make it <em>yours.</em></h1>
            <p>Everything here is stored in this browser. No SageAI account server, no analytics, no third-party calls except the Ollama endpoint you choose.</p>
          </div>
          <div class="page-head__actions">
            <a class="btn btn--quiet btn--sm" href="index.html">${icon('arrow')} Back to site</a>
          </div>
        </div>

        <div class="settings-layout">
          <nav class="settings-nav" aria-label="Settings sections">
            <a href="#account" class="is-active">Account</a>
            <a href="#appearance">Appearance</a>
            <a href="#connection">Connection</a>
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
                    <input class="range" style="width:130px" type="range" min="0.9" max="1.15" step="0.05" value="${settings.fontScale}" data-font-scale aria-label="Text size">
                    <span class="range-val" data-font-val>${Math.round(settings.fontScale * 100)}%</span>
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
              <div class="settings-section__title">${icon('cpu')} Ollama connection</div>
              <div class="section-card">
                <div class="setting-row setting-row--stack">
                  <div class="setting-row__text">
                    <b>Endpoint</b>
                    <p>Where Ollama is listening. Usually <code>http://localhost:11434</code>. Requests go straight from this tab to your machine.</p>
                  </div>
                  <div style="width:100%">
                    <div class="endpoint-row">
                      <input class="input" data-endpoint value="${escapeHtml(settings.endpoint)}" placeholder="http://localhost:11434" spellcheck="false" autocomplete="off">
                      <button class="btn btn--primary btn--sm" type="button" data-save-endpoint>Test &amp; save</button>
                    </div>
                    <div class="test-result" data-test-result></div>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>API key <span class="muted" style="font-weight:400">(optional)</span></b>
                    <p>Only needed if a proxy in front of Ollama requires a bearer token.</p>
                  </div>
                  <div class="setting-row__control" style="width:min(230px,100%)">
                    <input class="input" type="password" data-api-key value="${escapeHtml(settings.apiKey || '')}" placeholder="Bearer token" autocomplete="off">
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Demo fallback</b>
                    <p>If Ollama is unreachable, answer from the built-in rehearsal engine instead of failing. The reply is clearly marked as demo.</p>
                  </div>
                  <label class="switch setting-row__control">
                    <input type="checkbox" data-demo-fallback${settings.demoFallback !== false ? ' checked' : ''}>
                    <span class="switch__track"></span>
                  </label>
                </div>
                <div class="setting-row setting-row--stack">
                  <div class="setting-row__text">
                    <b>Installed on this machine</b>
                    <p data-installed-line>Checking…</p>
                  </div>
                  <div class="custom-models" data-installed-chips></div>
                </div>
              </div>

              <div class="section-card">
                <div class="section-card__head">
                  <div>
                    <h2>First run, three commands</h2>
                    <p>Ollama runs the models. SageAI is only the window.</p>
                  </div>
                </div>
                <div class="onboard-steps">
                  <div class="onboard-step">
                    <span class="onboard-step__num">1</span>
                    <div style="width:100%">
                      <b>Install Ollama</b>
                      <p>One installer for macOS, Windows and Linux.</p>
                      <div class="onboard-code"><span>brew install ollama</span><button class="copy-btn" type="button" data-copy="brew install ollama">${icon('copy')} Copy</button></div>
                    </div>
                  </div>
                  <div class="onboard-step">
                    <span class="onboard-step__num">2</span>
                    <div style="width:100%">
                      <b>Allow this origin and start it</b>
                      <p>Browsers block cross-origin requests by default. Permitting <code>sage-ai.surge.sh</code> and local development is enough.</p>
                      <div class="onboard-code"><span>OLLAMA_ORIGINS=https://sage-ai.surge.sh,http://localhost:8099 ollama serve</span><button class="copy-btn" type="button" data-copy="OLLAMA_ORIGINS=https://sage-ai.surge.sh,http://localhost:8099 ollama serve">${icon('copy')} Copy</button></div>
                    </div>
                  </div>
                  <div class="onboard-step">
                    <span class="onboard-step__num">3</span>
                    <div style="width:100%">
                      <b>Pull a model</b>
                      <p>Start with the default: <code>qwen2.5:7b</code> (~4.7 GB). Neo only needs 2 GB.</p>
                      <div class="onboard-code"><span>ollama pull qwen2.5:7b</span><button class="copy-btn" type="button" data-copy="ollama pull qwen2.5:7b">${icon('copy')} Copy</button></div>
                    </div>
                  </div>
                </div>
                <p class="field__hint" style="margin-top:14px">
                  HTTPS sites may not reach plain <code>http://localhost</code> in every browser. Chromium allows localhost from secure origins; Firefox can be stricter. If in doubt, run Ollama behind a local HTTPS proxy or use a Chromium-based browser.
                </p>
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
                    <input class="range" style="width:130px" type="range" min="0" max="1.2" step="0.05" value="${settings.temperature}" data-temperature>
                    <span class="range-val" data-temp-val>${settings.temperature.toFixed(2)}</span>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Context window</b>
                    <p>How much of the conversation the model can hold. Larger uses more memory.</p>
                  </div>
                  <div class="setting-row__control">
                    <select class="select mini-select" data-num-ctx>
                      ${[4096, 8192, 16384, 32768].map((n) => `<option value="${n}"${n === settings.numCtx ? ' selected' : ''}>${n.toLocaleString()} tokens</option>`).join('')}
                    </select>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Demo cadence</b>
                    <p>How quickly the rehearsal engine types when Ollama isn't connected.</p>
                  </div>
                  <div class="setting-row__control">
                    <div class="segmented" data-speed>
                      ${[['slow', 'Slow'], ['natural', 'Natural'], ['brisk', 'Brisk']].map(([v, l]) => `<button type="button" data-speed-val="${v}" aria-selected="${settings.streamSpeed === v}">${l}</button>`).join('')}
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
                      ${Object.entries(SEED_STYLES).map(([k, v]) => `<option value="${k}"${k === settings.defaultStyle ? ' selected' : ''}>${v.name}</option>`).join('')}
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
                    <b>External image endpoint <span class="muted" style="font-weight:400">(optional)</span></b>
                    <p>If you run Automatic1111 or a compatible API locally, Sage Seed will try it first and fall back to the built-in renderer.</p>
                  </div>
                  <div class="setting-row__control" style="width:min(260px,100%)">
                    <input class="input" data-sd-endpoint value="${escapeHtml(settings.sdEndpoint || '')}" placeholder="http://127.0.0.1:7860" spellcheck="false">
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
                    <p>Restore theme, connection and model defaults. Conversations are untouched.</p>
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
                    <p class="muted" style="font-size:.8rem;margin-top:4px">${APP_NAME} v${VERSION} · a static, local-first front end. No build step, no trackers.</p>
                  </div>
                </div>
                <div class="setting-row" style="margin-top:8px">
                  <div class="setting-row__text">
                    <b>Source &amp; issues</b>
                    <p>Everything is plain HTML, CSS and JavaScript. Fork it, change the accent, run it offline.</p>
                  </div>
                  <div class="setting-row__control">
                    <a class="btn btn--quiet btn--sm" href="https://github.com/404henryyynotfound/sage-ai" target="_blank" rel="noopener">${icon('github')} GitHub</a>
                    <a class="btn btn--quiet btn--sm" href="https://ollama.com" target="_blank" rel="noopener">Ollama ${icon('external')}</a>
                  </div>
                </div>
                <div class="setting-row">
                  <div class="setting-row__text">
                    <b>Privacy, plainly</b>
                    <p>Messages are sent only to the endpoint above. Accounts, quotas and chats live in localStorage; studio media lives in IndexedDB. Clearing browser data erases them.</p>
                  </div>
                  <div class="setting-row__control">
                    <span class="chip chip--sage">${icon('shield')} Local-first</span>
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
        <p class="field__hint" style="margin-top:10px">No email is ever sent. Nothing leaves this browser. We mean it literally: there is no server to send it to.</p>`;
      $('[data-signup]', host).addEventListener('click', () => ctx.openAuth('signup'));
      $('[data-signin]', host).addEventListener('click', () => ctx.openAuth('signin'));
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

    $('[data-signout]', host).addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Sign out?',
        body: 'Your conversations stay on this device. You can sign back in any time.',
        confirm: 'Sign out'
      });
      if (!ok) return;
      ctx.signOut();
      render();
    });

    $('[data-save-profile]', host).addEventListener('click', () => {
      try {
        const user = updateProfile({
          name: $('[data-account-name]', host).value,
          email: $('[data-account-email]', host).value
        });
        ctx.onAccountChanged(user);
        toast('Details saved');
        paintAccount();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('[data-change-password]', host).addEventListener('click', openPasswordDialog);
    $('[data-delete-account]', host).addEventListener('click', openDeleteDialog);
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
    const showError = (msg) => { error.hidden = false; error.textContent = msg; };
    $$('[data-close-dialog]', node).forEach((b) => b.addEventListener('click', close));
    $('[data-save]', node).addEventListener('click', async () => {
      const current = $('[data-current]', node).value;
      const next = $('[data-next]', node).value;
      const confirm = $('[data-confirm]', node).value;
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
    $('[data-delete]', node).addEventListener('click', async () => {
      try {
        await deleteAccount($('[data-password]', node).value);
        close();
        ctx.onAccountChanged(null);
        toast('Account deleted');
        render();
      } catch (err) {
        error.hidden = false;
        error.textContent = err.message;
      }
    });
  }

  function paintUsage() {
    // Usage is painted as part of the account card; nothing else to sync yet.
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
    if (fontVal) fontVal.textContent = `${Math.round(settings.fontScale * 100)}%`;
  }

  /* ---------- connection ------------------------------------------------ */

  function paintConnection() {
    if (!root) return;
    const conn = ctx.getConnection();
    const result = $('[data-test-result]', root);
    if (result) {
      if (conn?.checking) {
        result.innerHTML = `${icon('clock')} Checking ${escapeHtml(s().endpoint)}…`;
      } else if (conn?.online) {
        result.innerHTML = `${icon('check')} Connected · ${conn.models?.length || 0} model${conn.models?.length === 1 ? '' : 's'} · ${conn.latency || 0} ms`;
        result.style.color = 'var(--sage-strong)';
      } else {
        result.innerHTML = `${icon('alert')} ${escapeHtml(conn?.error?.message || 'Not connected')}`;
        result.style.color = 'var(--muted)';
      }
    }
    const line = $('[data-installed-line]', root);
    const chips = $('[data-installed-chips]', root);
    if (line && chips) {
      if (conn?.online && conn.models?.length) {
        line.textContent = `${conn.models.length} model${conn.models.length === 1 ? '' : 's'} ready to use.`;
        chips.innerHTML = conn.models.map((m) => `<span class="chip chip--sage">${icon('cpu')} ${escapeHtml(m.name)}${m.size ? ` · ${formatSize(m.size)}` : ''}</span>`).join('');
      } else if (conn?.online) {
        line.textContent = 'Connected, but no models are installed yet. Pull one below or from the Models page.';
        chips.innerHTML = '';
      } else {
        line.textContent = 'Ollama is not reachable right now. Demo mode keeps the app usable until it is.';
        chips.innerHTML = '';
      }
    }
  }

  /* ---------- wiring ---------------------------------------------------- */

  function wire() {
    // nav
    $$('.settings-nav a', root).forEach((a) => {
      a.addEventListener('click', (e) => {
        const target = $(a.getAttribute('href'), root);
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        $$('.settings-nav a', root).forEach((n) => n.classList.toggle('is-active', n === a));
      });
    });

    // appearance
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
      const val = clamp(Number(e.target.value), 0.9, 1.15);
      $('[data-font-val]', root).textContent = `${Math.round(val * 100)}%`;
      ctx.updateSettings({ fontScale: val }, { silent: true });
    });
    $('[data-reduce-motion]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ reduceMotion: e.target.checked });
    });

    // connection
    $('[data-save-endpoint]', root)?.addEventListener('click', async () => {
      const endpoint = $('[data-endpoint]', root).value.trim();
      const apiKey = $('[data-api-key]', root).value.trim();
      ctx.updateSettings({ endpoint, apiKey }, { silent: true });
      await ctx.checkConnection({ announce: true });
      syncControls();
      paintConnection();
    });
    $('[data-api-key]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ apiKey: e.target.value.trim() }, { silent: true });
    });
    $('[data-demo-fallback]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ demoFallback: e.target.checked });
      toast(e.target.checked ? 'Demo fallback on' : 'Demo fallback off');
    });
    $$('[data-copy]', root).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await copyText(btn.dataset.copy);
        if (ok) {
          const old = btn.innerHTML;
          btn.innerHTML = `${icon('check')} Copied`;
          setTimeout(() => { btn.innerHTML = old; }, 1400);
        }
      });
    });

    // conversation
    $('[data-default-model]', root)?.addEventListener('change', (e) => {
      ctx.setDefaultModel(e.target.value);
      toast('Default model updated');
    });
    $('[data-temperature]', root)?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      $('[data-temp-val]', root).textContent = val.toFixed(2);
      ctx.updateSettings({ temperature: val }, { silent: true });
    });
    $('[data-num-ctx]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ numCtx: Number(e.target.value) }, { silent: true });
    });
    $$('[data-speed-val]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.updateSettings({ streamSpeed: btn.dataset.speedVal }, { silent: true });
        $$('[data-speed-val]', root).forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
      });
    });
    $('[data-system-prompt]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ systemPrompt: e.target.value.trim() }, { silent: true });
      toast('Instructions saved');
    });

    // studio
    $('[data-default-style]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ defaultStyle: e.target.value });
    });
    $('[data-default-size]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ imageSize: e.target.value });
    });
    $('[data-sd-endpoint]', root)?.addEventListener('change', (e) => {
      ctx.updateSettings({ sdEndpoint: e.target.value.trim() }, { silent: true });
      toast(e.target.value.trim() ? 'External endpoint saved — Studio will try it first' : 'External endpoint cleared');
    });
    $('[data-clear-gallery]', root)?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Clear the studio?',
        body: 'Every generated image and motion loop for this account will be deleted from this device.',
        confirm: 'Clear gallery'
      });
      if (!ok) return;
      await clearMedia(ctx.getUser()?.id || 'guest');
      ctx.studio?.refresh();
      toast('Gallery cleared');
    });

    // data
    $('[data-export]', root)?.addEventListener('click', () => {
      const payload = JSON.stringify(exportData(), null, 2);
      downloadBlob(new Blob([payload], { type: 'application/json' }), `sageai-export-${new Date().toISOString().slice(0, 10)}.json`);
      toast('Export downloading');
    });
    const importInput = $('[data-import-input]', root);
    $('[data-import]', root)?.addEventListener('click', () => importInput?.click());
    importInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        const count = importChats(data);
        toast(count ? `Imported ${count} conversation${count === 1 ? '' : 's'}` : 'Nothing new to import');
        ctx.reloadChats();
      } catch (_) {
        toast('That file is not a SageAI export', 'error');
      }
      e.target.value = '';
    });
    $('[data-clear-chats]', root)?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Delete all conversations?',
        body: 'This erases every conversation for the current account on this device. It cannot be undone.',
        confirm: 'Delete all',
        danger: true
      });
      if (!ok) return;
      deleteAllChats();
      ctx.reloadChats();
      toast('Conversations deleted');
    });
    $('[data-reset-settings]', root)?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Reset settings?',
        body: 'Theme, connection, model and studio defaults return to their original values. Conversations stay.',
        confirm: 'Reset settings'
      });
      if (!ok) return;
      resetSettings();
      ctx.reloadSettings();
      render();
      toast('Settings reset');
    });
  }

  function syncControls() {
    if (!root) return;
    const settings = s();
    const ep = $('[data-endpoint]', root);
    if (ep && document.activeElement !== ep) ep.value = settings.endpoint;
    const temp = $('[data-temperature]', root);
    if (temp) temp.value = String(settings.temperature);
    const font = $('[data-font-scale]', root);
    if (font) font.value = String(settings.fontScale);
    paintTheme();
    paintConnection();
  }

  const api = {
    mount,
    refresh,
    get mounted() { return mounted; }
  };

  return api;
}

function formatSize(bytes) {
  if (!bytes) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`;
}

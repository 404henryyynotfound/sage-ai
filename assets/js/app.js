/* ==========================================================================
   SageAI — application shell.
   Routing, sidebar, account, WebLLM capability check, command palette, shortcuts.
   ========================================================================== */

import { prebuiltAppConfig } from 'https://esm.run/@mlc-ai/web-llm';
import {
  APP_NAME, MOTTO, VERSION, MODELS, MODEL_BY_ID, SHORTCUTS
} from './config.js';
import {
  currentUser, signIn, signUp, signOut as authSignOut
} from './auth.js';
import {
  loadSettings, saveSettings, listChats, deleteChat, deleteAllChats
} from './store.js';
import { usageSnapshot } from './quota.js';
import { createStudio } from './studio.js';
import { createModels } from './models.js';
import { createSettings } from './settings.js';
import { ChatView } from './chat.js';
import {
  $, $$, escapeHtml, icon, toast, storage, mountDialog, confirmDialog,
  scrollMonth, formatRelative, isMac, modKey
} from './util.js';
import { closePopover, menu } from './popover.js';

function resolveWebLLMModelId(model, overrides = {}) {
  if (!model) return 'Llama-3.2-1B-Instruct-q4f32_1-MLC';
  if (overrides && overrides[model.id]) return overrides[model.id];
  if (model.webllmId) return model.webllmId;
  if (model.mlcId) return model.mlcId;
  const availableIds = new Set((prebuiltAppConfig?.model_list || []).map((m) => m.model_id));
  if (availableIds.has(model.id)) return model.id;
  return 'Llama-3.2-1B-Instruct-q4f32_1-MLC';
}

const state = {
  settings: loadSettings(),
  user: currentUser(),
  connection: {
    checking: false,
    online: false,
    webgpu: false,
    models: (prebuiltAppConfig?.model_list || []).map((m) => m.model_id),
    adapterLabel: '',
    latency: 0,
    error: null
  },
  view: 'chat',
  activeChatId: null,
  checkPromise: null
};

// The landing page writes a plain theme preference; honour it on first run.
if (!storage.get('sage.settings.v1')) {
  const plain = storage.string('sage.theme', '');
  if (plain === 'light' || plain === 'dark') state.settings.theme = plain;
}

const root = document.documentElement;
const media = window.matchMedia('(prefers-color-scheme: dark)');

const webllmBridge = {
  isSupported: () => Boolean(state.connection.online),
  resolveModelId: (model) => resolveWebLLMModelId(model, state.settings.modelOverrides),
  listModels: () => state.connection.models,
  check: (opts) => checkConnection(opts)
};

const context = {
  getSettings: () => state.settings,
  getConnection: () => state.connection,
  getUser: () => state.user,
  webllm: webllmBridge,
  navigate,
  openSettings,
  openAuth: (mode) => openAuth(mode),
  setActiveChat: (id) => { state.activeChatId = id; },
  onChatsChanged: () => { renderChatList(); renderUsage(); paintConnection(); },
  onUsage: () => { renderUsage(); },
  refreshChrome: () => { renderUsage(); paintConnection(); },
  onConnectionLost: () => {
    state.connection = {
      ...state.connection,
      online: false,
      webgpu: false,
      error: { message: 'WebGPU context lost; fell back to demo mode.' }
    };
    paintConnection();
  },
  closeSidebar: () => closeMobileSidebar(),
  setDefaultModel,
  updateSettings,
  checkConnection,
  signOut,
  onAccountChanged: (user) => applyAccount(user, { fromAuth: !user }),
  reloadChats: () => { chatView.clearActive(); renderChatList(); },
  reloadSettings: () => {
    state.settings = loadSettings();
    applyAppearance();
    chatView?.applySettings();
    renderUsage();
    paintConnection();
  },
  studio: null
};

const chatView = new ChatView(context);
const studioView = createStudio(context);
const modelsView = createModels(context);
const settingsView = createSettings(context);
context.studio = studioView;

/* ---------- appearance -------------------------------------------------- */

function resolveTheme(pref) {
  if (pref === 'light' || pref === 'dark') return pref;
  return media.matches ? 'dark' : 'light';
}

function applyAppearance() {
  const settings = state.settings;
  const theme = resolveTheme(settings.theme);
  root.dataset.theme = theme;
  root.dataset.accent = settings.accent || 'sage';
  if (settings.reduceMotion) root.dataset.motion = 'reduce';
  else delete root.dataset.motion;
  root.style.fontSize = `${(16 * (settings.fontScale || 1)).toFixed(2)}px`;

  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  $$('[data-theme-toggle]').forEach((btn) => btn.setAttribute('aria-label', label));

  $$('meta[name="theme-color"]').forEach((m) => {
    if (m.getAttribute('media')) m.setAttribute('content', theme === 'dark' ? '#0d100e' : '#f5f7f4');
  });

  try {
    localStorage.setItem('sage.theme', settings.theme === 'system' ? 'system' : theme);
    localStorage.setItem('sage.accent', settings.accent || 'sage');
  } catch (_) {}
}

media.addEventListener?.('change', () => {
  if (state.settings.theme === 'system') applyAppearance();
});

function toggleTheme() {
  const current = root.dataset.theme === 'dark' ? 'dark' : 'light';
  updateSettings({ theme: current === 'dark' ? 'light' : 'dark' }, { silent: true });
}

/* ---------- settings ---------------------------------------------------- */

function updateSettings(patch, { silent = false } = {}) {
  state.settings = { ...state.settings, ...patch };
  saveSettings(state.settings);

  if (patch.theme != null || patch.accent != null || patch.reduceMotion != null || patch.fontScale != null) {
    applyAppearance();
  }
  if ((patch.webllmModel != null || patch.modelOverrides != null) && !silent) {
    checkConnection();
  }
  if (patch.defaultStyle != null || patch.imageSize != null) {
    studioView?.applyDefaults?.();
  }
  chatView?.applySettings?.();
  paintConnection();
  renderUsage();
  settingsView?.refresh?.();
  modelsView?.refresh?.();
  if (!silent) settingsView?.refresh?.();
  return state.settings;
}

function setDefaultModel(id) {
  if (!MODEL_BY_ID[id]) return;
  updateSettings({ defaultModel: id }, { silent: true });
  if (chatView.chat && !chatView.chat.messages.length) {
    chatView.chat.model = id;
    chatView.updateChrome();
  }
  chatView.updateChrome();
}

/* ---------- WebLLM / WebGPU capability check ------------------------------ */

async function probeWebLLM() {
  const start = performance.now();
  if (typeof navigator === 'undefined' || !navigator.gpu) {
    throw new Error('WebGPU is not supported in this browser.');
  }
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) {
    throw new Error('No WebGPU adapter available.');
  }
  let adapterLabel = 'WebGPU Adapter';
  try {
    const info = typeof adapter.requestAdapterInfo === 'function'
      ? await adapter.requestAdapterInfo()
      : adapter.info;
    const parts = [info?.vendor, info?.architecture, info?.device].filter(Boolean);
    if (parts.length) adapterLabel = parts.join(' · ');
  } catch (_) {}

  const models = (prebuiltAppConfig?.model_list || []).map((m) => m.model_id);
  return {
    models,
    adapterLabel,
    latency: Math.round(performance.now() - start)
  };
}

async function checkConnection({ announce = false } = {}) {
  if (state.checkPromise) return state.checkPromise;
  state.connection = { ...state.connection, checking: true, error: null };
  paintConnection();

  state.checkPromise = (async () => {
    try {
      const { models, adapterLabel, latency } = await probeWebLLM();
      state.connection = {
        checking: false,
        online: true,
        webgpu: true,
        models,
        adapterLabel,
        latency,
        error: null
      };
    } catch (err) {
      state.connection = {
        checking: false,
        online: false,
        webgpu: false,
        models: (prebuiltAppConfig?.model_list || []).map((m) => m.model_id),
        adapterLabel: '',
        latency: 0,
        error: { message: err?.message || 'WebLLM is unavailable in this browser.', code: 'no-webgpu' }
      };
    } finally {
      state.checkPromise = null;
    }
    return state.connection;
  })();

  await state.checkPromise;
  paintConnection();
  chatView.updateChrome();
  modelsView?.refresh?.();
  settingsView?.refresh?.();
  if (announce) {
    toast(
      state.connection.online ? 'WebGPU ready for WebLLM' : 'WebGPU unavailable — demo mode',
      state.connection.online ? 'ok' : 'error'
    );
  }
  return state.connection;
}

function paintConnection() {
  const conn = state.connection;
  const dot = $('[data-connection-dot]');
  const label = $('[data-connection-label]');
  const pill = $('[data-connection]');
  if (dot) {
    dot.className = `dot ${conn.checking ? 'dot--pulse' : conn.online ? 'dot--pulse' : 'dot--warn'}`;
  }
  if (label) {
    label.textContent = conn.checking ? 'Checking…' : conn.online ? 'WebLLM ready' : 'Demo mode';
  }
  if (pill) {
    pill.classList.toggle('is-online', Boolean(conn.online));
    pill.classList.toggle('is-checking', Boolean(conn.checking));
    pill.title = conn.online
      ? `WebLLM · ${conn.adapterLabel || 'WebGPU'} · ${conn.models.length} models`
      : conn.error?.message || 'WebGPU is not available';
  }

  const modeHint = $('[data-mode-hint]');
  if (modeHint) {
    const model = MODEL_BY_ID[chatView.chat?.model || state.settings.defaultModel] || MODELS[1];
    let text = 'Demo mode — answers are a local rehearsal.';
    let online = false;
    if (conn.online) {
      const resolvedId = resolveWebLLMModelId(model, state.settings.modelOverrides);
      text = `WebLLM · ${resolvedId}`;
      online = true;
    }
    modeHint.textContent = text;
    modeHint.classList.toggle('is-online', online);
  }

  renderQuotaHint();
}

function renderQuotaHint() {
  const hint = $('[data-quota-hint]');
  if (!hint) return;
  const snap = usageSnapshot();
  hint.textContent = `Unlimited chat · ${snap.remaining.images} images left`;
}

/* ---------- usage / sidebar -------------------------------------------- */

function renderUsage() {
  const host = $('[data-usage-mini]');
  if (!host) return;
  const snap = usageSnapshot();
  const pct = (used, limit) => Math.round((used / Math.max(1, limit)) * 100);
  host.innerHTML = `
    <div class="usage-mini__top"><span>Today</span><b>${escapeHtml(snap.label)}</b></div>
    <div class="usage-mini__bars">
      <div class="usage-mini__row">
        <span>Img</span>
        <span class="usage-mini__track"><span class="usage-mini__fill${snap.remaining.images <= 2 ? ' is-low' : ''}" style="width:${pct(snap.used.images, snap.limits.images)}%"></span></span>
        <span style="width:auto">${snap.remaining.images}</span>
      </div>
      <div class="usage-mini__row">
        <span>Vid</span>
        <span class="usage-mini__track"><span class="usage-mini__fill${snap.remaining.videos <= 1 ? ' is-low' : ''}" style="width:${pct(snap.used.videos, snap.limits.videos)}%"></span></span>
        <span style="width:auto">${snap.remaining.videos}</span>
      </div>
    </div>`;
}

function renderChatList() {
  const host = $('[data-chat-list]');
  if (!host) return;
  const chats = [...listChats()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if (!chats.length) {
    host.innerHTML = `<div class="chat-list__empty">No conversations yet. Ask a what if — they will collect here.</div>`;
    return;
  }
  let lastGroup = '';
  host.innerHTML = chats.map((chat) => {
    const group = scrollMonth(chat.updatedAt || chat.createdAt);
    const header = group !== lastGroup ? `<div class="chat-group__label">${escapeHtml(group)}</div>` : '';
    lastGroup = group;
    return `${header}
      <div class="chat-item${chat.id === state.activeChatId ? ' is-active' : ''}" data-chat-id="${chat.id}" role="button" tabindex="0" title="${escapeHtml(chat.title)}">
        <span class="chat-item__title">${escapeHtml(chat.title || 'New conversation')}</span>
        <button class="chat-item__del" type="button" data-delete-chat="${chat.id}" aria-label="Delete conversation" title="Delete">${icon('trash')}</button>
      </div>`;
  }).join('');
}

function bindSidebarList() {
  const host = $('[data-chat-list]');
  host?.addEventListener('click', (e) => {
    const del = e.target.closest('[data-delete-chat]');
    if (del) {
      e.stopPropagation();
      const id = del.dataset.deleteChat;
      deleteChat(id);
      if (id === state.activeChatId) chatView.clearActive();
      renderChatList();
      toast('Conversation deleted');
      return;
    }
    const item = e.target.closest('[data-chat-id]');
    if (item) chatView.openChat(item.dataset.chatId);
  });
  host?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const item = e.target.closest('[data-chat-id]');
    if (!item) return;
    e.preventDefault();
    chatView.openChat(item.dataset.chatId);
  });
}

function renderAccountSlot() {
  const host = $('[data-account]');
  if (!host) return;
  const user = state.user;
  if (user) {
    host.innerHTML = `
      <span class="avatar" data-color="${user.color ?? 0}">${escapeHtml(user.initials || 'S')}</span>
      <span class="account-slot__meta"><b>${escapeHtml(user.name)}</b><small>${escapeHtml(user.plan === 'free' ? 'Free plan · local' : user.plan)}</small></span>
      <span class="account-slot__chevron">${icon('chevron')}</span>`;
    host.setAttribute('aria-label', `Account menu for ${user.name}`);
  } else {
    host.innerHTML = `
      <span class="avatar avatar--guest">${icon('user')}</span>
      <span class="account-slot__meta"><b>Guest</b><small>Create an account</small></span>
      <span class="account-slot__chevron">${icon('chevron')}</span>`;
    host.setAttribute('aria-label', 'Account menu for guest');
  }
}

function bindAccountSlot() {
  const host = $('[data-account]');
  if (!host) return;
  host.setAttribute('role', 'button');
  host.setAttribute('tabindex', '0');
  const open = () => {
    const user = state.user;
    const items = user
      ? [
          { label: 'Account settings', icon: icon('user'), onSelect: () => openSettings('account') },
          { label: 'Studio', icon: icon('image'), onSelect: () => navigate('studio') },
          { divider: true },
          { label: 'Switch theme', icon: icon('palette'), meta: modKey() + '⇧L', onSelect: toggleTheme },
          { label: 'Sign out', icon: icon('logout'), danger: true, onSelect: async () => {
              const ok = await confirmDialog({ title: 'Sign out?', body: 'Your conversations stay on this device.', confirm: 'Sign out' });
              if (ok) signOut();
            } }
        ]
      : [
          { label: 'Create a free account', icon: icon('user'), onSelect: () => openAuth('signup') },
          { label: 'Sign in', icon: icon('key'), onSelect: () => openAuth('signin') },
          { divider: true },
          { label: 'Settings', icon: icon('settings'), onSelect: () => openSettings('appearance') }
        ];
    menu(host, items, { align: 'end', label: user ? user.email : 'Guest workspace' });
  };
  host.addEventListener('click', open);
  host.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
  });
}

function signOut() {
  authSignOut();
  applyAccount(null, { fromAuth: true });
  toast('Signed out');
}

function applyAccount(user, { fromAuth = true } = {}) {
  state.user = user;
  if (fromAuth) {
    chatView.clearActive();
    if (user) adoptGuestChats();
  }
  renderAccountSlot();
  renderChatList();
  renderUsage();
  paintConnection();
  settingsView?.refresh?.();
  if (fromAuth && user) toast(`Signed in as ${user.name}`, 'ok');
}

function adoptGuestChats() {
  // Keeps existing local chats available under the active account
  renderChatList();
}

function openAuth(mode = 'signin') {
  let currentMode = mode;
  mountDialog({
    title: currentMode === 'signup' ? 'Create account' : 'Sign in',
    body: `
      <div class="auth-dialog">
        <label class="field"><span>Email</span><input type="email" data-auth-email required></label>
        <label class="field"><span>Name</span><input type="text" data-auth-name placeholder="Optional for sign in"></label>
      </div>`,
    onConfirm: (dialog) => {
      const email = dialog.querySelector('[data-auth-email]')?.value?.trim();
      const name = dialog.querySelector('[data-auth-name]')?.value?.trim();
      if (!email) return;
      const user = currentMode === 'signup'
        ? signUp({ email, name: name || email.split('@')[0] })
        : signIn({ email, name });
      applyAccount(user, { fromAuth: true });
    }
  });
}

/* ---------- routing & views --------------------------------------------- */

function navigate(view, params = {}) {
  state.view = view || 'chat';
  $$('[data-view]').forEach((el) => {
    el.hidden = el.dataset.view !== state.view;
  });
  $$('[data-nav]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.nav === state.view);
  });
  if (state.view === 'chat') chatView.mount();
  if (state.view === 'studio') studioView?.mount?.(params);
  if (state.view === 'models') modelsView?.mount?.();
  if (state.view === 'settings') settingsView?.mount?.(params);
  closeMobileSidebar();
}

function openSettings(tab = 'appearance') {
  navigate('settings', { tab });
}

function closeMobileSidebar() {
  document.body.classList.remove('sidebar-open');
}

function bindGlobal() {
  $$('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });
  $$('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', toggleTheme);
  });
  $('[data-new-chat]')?.addEventListener('click', () => {
    navigate('chat');
    chatView.newChat();
  });
  $('[data-connection]')?.addEventListener('click', () => {
    checkConnection({ announce: true });
  });
  $('[data-clear-chats]')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Clear all conversations?',
      body: 'This removes all saved chats on this device.',
      confirm: 'Clear all',
      danger: true
    });
    if (ok) {
      deleteAllChats();
      chatView.clearActive();
      renderChatList();
      toast('All conversations cleared');
    }
  });
}

function boot() {
  applyAppearance();
  renderAccountSlot();
  renderChatList();
  renderUsage();
  paintConnection();
  bindSidebarList();
  bindAccountSlot();
  bindGlobal();
  chatView.mount();
  checkConnection();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

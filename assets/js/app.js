/* ==========================================================================
   SageAI — application shell.
   Routing, sidebar, account, connection, command palette, shortcuts.
   ========================================================================== */

import {
  APP_NAME, MOTTO, VERSION, MODELS, MODEL_BY_ID, SHORTCUTS
} from './config.js';
import {
  currentUser, signIn, signUp, signOut as authSignOut
} from './auth.js';
import {
  loadSettings, saveSettings, listChats, deleteChat, deleteAllChats
} from './store.js';
import { OllamaClient, resolveModel, hasInstalled } from './ollama.js';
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

const state = {
  settings: loadSettings(),
  user: currentUser(),
  connection: { checking: false, online: false, models: [], error: null },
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
const ollama = new OllamaClient(state.settings.endpoint, state.settings.apiKey);

const context = {
  getSettings: () => state.settings,
  getConnection: () => state.connection,
  getUser: () => state.user,
  ollama,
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
      error: { message: 'Lost the connection mid-stream; answered in demo mode.' }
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
    ollama.setConfig(state.settings.endpoint, state.settings.apiKey);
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

  if (patch.endpoint != null || patch.apiKey != null) {
    ollama.setConfig(state.settings.endpoint, state.settings.apiKey);
  }
  if (patch.theme != null || patch.accent != null || patch.reduceMotion != null || patch.fontScale != null) {
    applyAppearance();
  }
  if (patch.endpoint != null && !silent) {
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

/* ---------- connection -------------------------------------------------- */

async function checkConnection({ announce = false } = {}) {
  if (state.checkPromise) return state.checkPromise;
  state.connection = { ...state.connection, checking: true, error: null };
  paintConnection();
  state.checkPromise = (async () => {
    try {
      const { models, latency } = await ollama.ping();
      state.connection = { checking: false, online: true, models, latency, error: null };
    } catch (err) {
      state.connection = {
        checking: false,
        online: false,
        models: [],
        latency: 0,
        error: { message: err?.message || 'Ollama is unreachable.', code: err?.code || 'offline' }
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
    toast(state.connection.online ? 'Connected to Ollama' : 'Could not reach Ollama — demo mode', state.connection.online ? 'ok' : 'error');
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
    label.textContent = conn.checking ? 'Checking…' : conn.online ? 'Connected' : 'Demo mode';
  }
  if (pill) {
    pill.classList.toggle('is-online', Boolean(conn.online));
    pill.classList.toggle('is-checking', Boolean(conn.checking));
    pill.title = conn.online
      ? `Ollama · ${state.settings.endpoint} · ${conn.models.length} models`
      : conn.error?.message || 'Ollama is not connected';
  }

  const modeHint = $('[data-mode-hint]');
  if (modeHint) {
    const model = MODEL_BY_ID[chatView.chat?.model || state.settings.defaultModel] || MODELS[1];
    let text = 'Demo mode — answers are a local rehearsal.';
    let online = false;
    if (conn.online) {
      if (hasInstalled(model, conn.models)) {
        text = `Connected · ${resolveModel(model, conn.models, state.settings.modelOverrides)}`;
        online = true;
      } else {
        text = `Connected · ${model.short} is not pulled yet — demo answers`;
      }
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
  if (fromAuth && user) {
    const first = user.name.split(/\s+/)[0];
    toast(`Welcome, ${first}`);
  }
}

function adoptGuestChats() {
  // Conversations started as a guest follow the account that claims them.
  try {
    const guest = listChats('guest');
    if (!guest.length) return;
    const owner = state.user?.id;
    if (!owner) return;
    const own = listChats(owner);
    const ids = new Set(own.map((c) => c.id));
    let changed = false;
    guest.forEach((chat) => {
      if (!ids.has(chat.id)) {
        own.push({ ...chat, owner });
        changed = true;
      }
    });
    if (changed) {
      storage.set(`sage.chats.v1.${owner}`, own);
      storage.remove('sage.chats.v1.guest');
    }
  } catch (_) {}
}

/* ---------- routing ----------------------------------------------------- */

const VIEW_TITLES = { chat: 'Chat', studio: 'Studio', models: 'Models', settings: 'Settings' };

function navigate(view, opts = {}) {
  if (!VIEW_TITLES[view]) view = 'chat';
  const changed = state.view !== view;
  state.view = view;

  if (window.location.hash !== `#${view}`) {
    try { history.pushState(null, '', `#${view}`); } catch (_) { window.location.hash = view; }
  }

  applyView(view, opts);
  closePopover();
  if (window.matchMedia('(max-width: 900px)').matches) closeMobileSidebar();
  if (changed) chatView.updateChrome();
}

function applyView(view, opts = {}) {
  $$('[data-view]').forEach((section) => { section.hidden = section.dataset.view !== view; });
  $$('[data-view-link]').forEach((a) => a.classList.toggle('is-active', a.dataset.viewLink === view));
  const crumb = $('[data-crumb-view]');
  if (crumb) crumb.textContent = VIEW_TITLES[view] || 'Chat';

  if (view === 'chat') {
    chatView.mount();
    if (opts.chatId) chatView.openChat(opts.chatId);
    else if (!chatView.chat) chatView.newChat({ focus: false });
    requestAnimationFrame(() => chatView.updateChrome());
  }
  if (view === 'studio') {
    if (opts.prompt != null || opts.style) studioView.openWith(opts);
    else studioView.mount();
  }
  if (view === 'models') modelsView.mount();
  if (view === 'settings') {
    settingsView.mount();
    if (opts.section) {
      setTimeout(() => {
        const target = document.getElementById(opts.section);
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        $$('.settings-nav a').forEach((n) => n.classList.toggle('is-active', n.getAttribute('href') === `#${opts.section}`));
      }, 80);
    }
  }
}

function openSettings(section = 'appearance') {
  navigate('settings', { section });
}

function currentViewFromHash() {
  const raw = window.location.hash.replace(/^#/, '').split('?')[0].split('/')[0];
  return VIEW_TITLES[raw] ? raw : 'chat';
}

/* ---------- sidebar / mobile ------------------------------------------- */

function openMobileSidebar() {
  $('[data-sidebar]')?.classList.add('is-open');
  const scrim = $('[data-scrim]');
  if (scrim) scrim.hidden = false;
  document.body.classList.add('nav-open');
}

function closeMobileSidebar() {
  $('[data-sidebar]')?.classList.remove('is-open');
  const scrim = $('[data-scrim]');
  if (scrim) scrim.hidden = true;
  document.body.classList.remove('nav-open');
}

function toggleSidebar() {
  if (window.matchMedia('(max-width: 900px)').matches) {
    const sidebar = $('[data-sidebar]');
    if (sidebar?.classList.contains('is-open')) closeMobileSidebar();
    else openMobileSidebar();
    return;
  }
  const sidebar = $('[data-sidebar]');
  const collapsed = sidebar.classList.toggle('is-collapsed');
  try { localStorage.setItem('sage.sidebar', collapsed ? 'collapsed' : 'open'); } catch (_) {}
}

/* ---------- auth -------------------------------------------------------- */

function openAuth(mode = 'signin') {
  let tab = mode === 'signup' ? 'signup' : 'signin';
  const node = document.createElement('div');
  node.className = 'auth-modal';

  const paint = () => {
    node.innerHTML = `
      <div class="auth-head">
        <img src="assets/img/logo-mark.svg" alt="" width="40" height="40">
        <h2>${tab === 'signup' ? 'Start growing' : 'Welcome back'}</h2>
        <p>${tab === 'signup' ? 'A free account lives in this browser. No email is ever sent.' : 'Sign in to your local SageAI account.'}</p>
      </div>
      <div class="auth-body">
        <div class="auth-tabs" role="tablist">
          <button type="button" role="tab" aria-selected="${tab === 'signin'}" data-tab="signin">Sign in</button>
          <button type="button" role="tab" aria-selected="${tab === 'signup'}" data-tab="signup">Create account</button>
        </div>
        <form class="auth-form" data-auth-form novalidate>
          ${tab === 'signup' ? `
            <div class="field">
              <label for="authName">What should we call you?</label>
              <input id="authName" class="input" name="name" autocomplete="name" placeholder="Your name" data-autofocus>
            </div>` : ''}
          <div class="field">
            <label for="authEmail">Email</label>
            <input id="authEmail" class="input" type="email" name="email" autocomplete="email" placeholder="you@example.com"${tab === 'signin' ? ' data-autofocus' : ''}>
          </div>
          <div class="field">
            <label for="authPassword">Password</label>
            <input id="authPassword" class="input" type="password" name="password" autocomplete="${tab === 'signup' ? 'new-password' : 'current-password'}" placeholder="${tab === 'signup' ? 'At least 8 characters' : 'Your password'}">
          </div>
          <div class="auth-error" data-auth-error hidden></div>
          <button class="btn btn--primary btn--block" type="submit" data-auth-submit>${tab === 'signup' ? 'Create free account' : 'Sign in'}</button>
        </form>
        <div class="auth-shield">${icon('shield')}<span><b>Local by design.</b> Your password is stretched with PBKDF2 and never leaves this browser. There is no SageAI server to leak it.</span></div>
        <div class="auth-alt">
          ${tab === 'signup'
            ? `Already have an account? <button type="button" data-switch>Sign in</button>`
            : `New here? <button type="button" data-switch>Create a free account</button>`}
        </div>
      </div>`;

    $$('[data-tab]', node).forEach((b) => {
      b.addEventListener('click', (e) => {
        e.preventDefault();
        tab = b.dataset.tab;
        paint();
        setTimeout(() => node.querySelector('[data-autofocus]')?.focus(), 30);
      });
    });
    $('[data-switch]', node)?.addEventListener('click', () => {
      tab = tab === 'signup' ? 'signin' : 'signup';
      paint();
      setTimeout(() => node.querySelector('[data-autofocus]')?.focus(), 30);
    });

    const form = $('[data-auth-form]', node);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const error = $('[data-auth-error]', node);
      const submit = $('[data-auth-submit]', node);
      error.hidden = true;
      submit.disabled = true;
      submit.textContent = tab === 'signup' ? 'Creating…' : 'Signing in…';
      try {
        const data = {
          name: $('[name="name"]', form)?.value || '',
          email: $('[name="email"]', form)?.value || '',
          password: $('[name="password"]', form)?.value || ''
        };
        const user = tab === 'signup' ? await signUp(data) : await signIn(data);
        close();
        applyAccount(user);
        settingsView?.refresh?.();
        modelsView?.refresh?.();
      } catch (err) {
        error.hidden = false;
        error.textContent = err?.message || 'Something went wrong.';
        submit.disabled = false;
        submit.textContent = tab === 'signup' ? 'Create free account' : 'Sign in';
      }
    });
  };

  paint();
  const close = mountDialog(node);
}

/* ---------- command palette -------------------------------------------- */

let paletteEl = null;

function paletteItems() {
  const items = [];
  const add = (group, label, opts = {}) => items.push({ group, label, ...opts });

  add('Actions', 'New conversation', { icon: icon('plus'), meta: `${modKey()}⇧O`, run: () => chatView.newChat() });
  add('Actions', 'Toggle theme', { icon: icon('palette'), meta: `${modKey()}⇧L`, run: toggleTheme });
  add('Actions', 'Keyboard shortcuts', { icon: icon('keyboard'), meta: `${modKey()}/`, run: openShortcuts });
  add('Actions', state.user ? 'Account settings' : 'Create a free account', {
    icon: icon('user'),
    run: () => (state.user ? openSettings('account') : openAuth('signup'))
  });
  add('Actions', 'Connection settings', { icon: icon('cpu'), run: () => openSettings('connection') });
  add('Actions', 'Open landing page', { icon: icon('external'), run: () => { window.location.href = 'index.html'; } });

  add('Go to', 'Chat', { icon: icon('chat'), run: () => navigate('chat') });
  add('Go to', 'Studio', { icon: icon('image'), run: () => navigate('studio') });
  add('Go to', 'Models', { icon: icon('layers'), run: () => navigate('models') });
  add('Go to', 'Settings', { icon: icon('settings'), run: () => navigate('settings') });

  MODELS.forEach((model) => {
    add('Models', model.name, {
      icon: `<span class="model-dot" data-kind="${model.kind}">${escapeHtml(model.glyph)}</span>`,
      desc: model.tagline,
      meta: model.id === state.settings.defaultModel ? 'default' : '',
      run: () => {
        setDefaultModel(model.id);
        navigate('chat');
        toast(`${model.name} is now the default`);
      }
    });
  });

  listChats().slice(0, 8).forEach((chat) => {
    add('Conversations', chat.title || 'New conversation', {
      icon: icon('chat'),
      desc: formatRelative(chat.updatedAt || chat.createdAt),
      run: () => { navigate('chat'); chatView.openChat(chat.id); }
    });
  });

  return items;
}

function openPalette() {
  if (paletteEl) return closePalette();
  const items = paletteItems();
  let filtered = items;
  let active = 0;

  const el = document.createElement('div');
  el.className = 'palette-root';
  el.innerHTML = `
    <div class="palette" role="dialog" aria-modal="true" aria-label="Search and commands">
      <div class="palette__input-row">
        ${icon('search')}
        <input class="palette__input" type="text" placeholder="Search conversations and commands…" aria-label="Search" data-palette-input>
        <span class="palette__esc">Esc</span>
      </div>
      <div class="palette__list" data-palette-list></div>
      <div class="palette__foot"><span>↑↓ navigate</span><span>↵ open</span><span>${modKey()}K toggle</span></div>
    </div>`;

  const input = $('[data-palette-input]', el);
  const list = $('[data-palette-list]', el);

  const renderList = () => {
    if (!filtered.length) {
      list.innerHTML = '<div class="palette__empty">Nothing matches. Try “studio”, “theme” or a model name.</div>';
      return;
    }
    let group = '';
    list.innerHTML = filtered.map((item, i) => {
      const head = item.group !== group ? `<div class="palette__group">${escapeHtml(item.group)}</div>` : '';
      group = item.group;
      return `${head}
        <button type="button" class="palette__item${i === active ? ' is-active' : ''}" data-idx="${i}">
          ${item.icon || ''}
          <span><b>${escapeHtml(item.label)}</b>${item.desc ? `<small>${escapeHtml(item.desc)}</small>` : ''}</span>
          ${item.meta ? `<span class="popover__meta">${escapeHtml(item.meta)}</span>` : ''}
        </button>`;
    }).join('');
  };

  const run = (item) => {
    closePalette();
    setTimeout(() => item.run?.(), 0);
  };

  const onInput = () => {
    const q = input.value.trim().toLowerCase();
    filtered = q ? items.filter((i) => `${i.label} ${i.group} ${i.desc || ''}`.toLowerCase().includes(q)) : items;
    active = 0;
    renderList();
  };

  input.addEventListener('input', onInput);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      active = Math.min(filtered.length - 1, active + 1);
      renderList();
      $('.palette__item.is-active', list)?.scrollIntoView({ block: 'nearest' });
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      active = Math.max(0, active - 1);
      renderList();
      $('.palette__item.is-active', list)?.scrollIntoView({ block: 'nearest' });
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[active]) run(filtered[active]);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      closePalette();
    }
  });

  el.addEventListener('click', (e) => {
    if (e.target === el) closePalette();
    const item = e.target.closest('[data-idx]');
    if (item) run(filtered[Number(item.dataset.idx)]);
  });

  document.body.appendChild(el);
  document.body.classList.add('has-palette');
  paletteEl = { el, input };
  renderList();
  setTimeout(() => input.focus(), 20);
}

function closePalette() {
  if (!paletteEl) return;
  paletteEl.el.remove();
  paletteEl = null;
  document.body.classList.remove('has-palette');
}

/* ---------- shortcuts dialog ------------------------------------------ */

function openShortcuts() {
  const rows = [
    ...SHORTCUTS,
    ['Enter', 'Send message', 'send'],
    ['Shift Enter', 'New line', 'newline']
  ].filter(([, , id]) => !['escape', 'send'].includes(id) || id === 'escape');

  const node = document.createElement('div');
  node.innerHTML = `
    <div class="modal__head">
      <div><h2 class="modal__title">Keyboard</h2><p class="modal__sub">${isMac() ? 'These use ⌘ on this Mac.' : 'These use Ctrl on this system.'}</p></div>
      <button class="icon-btn" type="button" data-close-dialog aria-label="Close">${icon('close')}</button>
    </div>
    <div class="modal__body">
      <div class="shortcut-list">
        ${rows.map(([keys, label]) => `
          <div class="shortcut-row"><p>${escapeHtml(label)}</p><span class="keys">${keys.split(' ').map((k) => `<span class="kbd">${escapeHtml(k)}</span>`).join('')}</span></div>`).join('')}
        <div class="shortcut-row"><p>Stop generating</p><span class="keys"><span class="kbd">Esc</span></span></div>
      </div>
    </div>
    <div class="modal__foot"><button class="btn btn--quiet" type="button" data-close-dialog>Close</button></div>`;
  const close = mountDialog(node);
  $$('[data-close-dialog]', node).forEach((b) => b.addEventListener('click', close));
}

/* ---------- onboarding -------------------------------------------------- */

function maybeOnboard() {
  let seen = false;
  try { seen = localStorage.getItem('sage.onboarded') === '1'; } catch (_) {}
  if (seen) return;
  setTimeout(() => {
    if (state.connection.online) {
      try { localStorage.setItem('sage.onboarded', '1'); } catch (_) {}
      return;
    }
    const node = document.createElement('div');
    node.innerHTML = `
      <div class="auth-head" style="padding-bottom:0">
        <img src="assets/img/logo-mark.svg" alt="" width="42" height="42">
        <h2>One window. Your machine.</h2>
        <p>${escapeHtml(MOTTO)}</p>
      </div>
      <div class="modal__body">
        <div class="onboard-steps">
          <div class="onboard-step">
            <span class="onboard-step__num">1</span>
            <div><b>Install Ollama</b><p>It runs the models locally. One small download.</p></div>
          </div>
          <div class="onboard-step">
            <span class="onboard-step__num">2</span>
            <div><b>Start it, allowing this origin</b><p>Browsers need explicit permission for cross-origin requests.</p>
              <div class="onboard-code"><span>OLLAMA_ORIGINS=https://sage-ai.surge.sh ollama serve</span></div>
            </div>
          </div>
          <div class="onboard-step">
            <span class="onboard-step__num">3</span>
            <div><b>Pull a model</b><p>Start with <code>qwen2.5:7b</code> for Oak, or <code>llama3.2:3b</code> for Neo.</p></div>
          </div>
        </div>
        <div class="auth-shield">${icon('info')}<span><b>No Ollama yet?</b> Demo mode is fully interactive. The interface, accounts, Studio and quotas all work — only the answers are a rehearsal.</span></div>
      </div>
      <div class="modal__foot">
        <button class="btn btn--quiet" type="button" data-demo>Explore in demo</button>
        <button class="btn btn--primary" type="button" data-connect>Connect Ollama</button>
      </div>`;
    const close = mountDialog(node, {
      onClose: () => { try { localStorage.setItem('sage.onboarded', '1'); } catch (_) {} }
    });
    $('[data-demo]', node).addEventListener('click', close);
    $('[data-connect]', node).addEventListener('click', () => { close(); openSettings('connection'); });
  }, 700);
}

/* ---------- global wiring ---------------------------------------------- */

function bindChrome() {
  $$('[data-theme-toggle]').forEach((btn) => btn.addEventListener('click', toggleTheme));
  $$('[data-sidebar-toggle]').forEach((btn) => btn.addEventListener('click', toggleSidebar));
  $('[data-scrim]')?.addEventListener('click', closeMobileSidebar);

  $('[data-new-chat]')?.addEventListener('click', () => { navigate('chat'); chatView.newChat(); });
  $('[data-search]')?.addEventListener('click', openPalette);
  $('[data-open-settings]')?.addEventListener('click', () => openSettings('appearance'));
  $('[data-connection]')?.addEventListener('click', () => openSettings('connection'));

  $$('[data-view-link]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      navigate(link.dataset.viewLink);
    });
  });

  $('[data-clear-chats]')?.addEventListener('click', async () => {
    if (!listChats().length) { toast('No conversations to clear'); return; }
    const ok = await confirmDialog({
      title: 'Delete every conversation?',
      body: 'This affects the current account on this device and cannot be undone.',
      confirm: 'Delete all',
      danger: true
    });
    if (!ok) return;
    deleteAllChats();
    chatView.clearActive();
    renderChatList();
    toast('Conversations cleared');
  });

  window.addEventListener('popstate', () => {
    applyView(currentViewFromHash());
  });
  window.addEventListener('hashchange', () => {
    if (state.view !== currentViewFromHash()) applyView(currentViewFromHash());
  });

  document.addEventListener('keydown', (e) => {
    const mod = e.metaKey || e.ctrlKey;
    const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;

    if (mod && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openPalette();
      return;
    }
    if (mod && e.shiftKey && e.code === 'KeyO') {
      e.preventDefault();
      navigate('chat');
      chatView.newChat();
      return;
    }
    if (mod && !e.shiftKey && e.code === 'KeyB') {
      e.preventDefault();
      toggleSidebar();
      return;
    }
    if (mod && e.shiftKey && e.code === 'KeyL') {
      e.preventDefault();
      toggleTheme();
      return;
    }
    if (mod && e.key === '/') {
      e.preventDefault();
      openShortcuts();
      return;
    }
    if (e.key === 'Escape') {
      if (paletteEl) { closePalette(); return; }
      if (document.querySelector('.palette-root')) return;
      if (chatView.busy) { chatView.stop(); return; }
      if (document.body.classList.contains('has-dialog')) return;
      closeMobileSidebar();
      if (inField) e.target.blur();
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 900) closeMobileSidebar();
  });
}

/* ---------- boot -------------------------------------------------------- */

function boot() {
  applyAppearance();

  // Restore sidebar preference.
  try {
    if (localStorage.getItem('sage.sidebar') === 'collapsed' && window.innerWidth > 900) {
      $('[data-sidebar]')?.classList.add('is-collapsed');
    }
  } catch (_) {}

  chatView.mount();
  bindChrome();
  bindSidebarList();
  bindAccountSlot();
  renderAccountSlot();
  renderChatList();
  renderUsage();

  const params = new URLSearchParams(window.location.search);
  const requestedModel = params.get('model');
  if (requestedModel && MODEL_BY_ID[requestedModel] && !['image', 'video'].includes(MODEL_BY_ID[requestedModel].kind)) {
    state.settings.defaultModel = requestedModel;
    saveSettings(state.settings);
  }

  const view = currentViewFromHash();
  const prompt = params.get('prompt');
  applyView(view, prompt && view === 'studio' ? { prompt } : {});
  state.view = view;
  if (view === 'chat') chatView.newChat({ focus: false });

  chatView.updateChrome();
  paintConnection();
  const authMode = params.get('signup') != null ? 'signup'
    : params.get('signin') != null ? 'signin'
      : params.get('auth');
  checkConnection().then(() => {
    if (authMode && !state.user) openAuth(authMode === 'signup' ? 'signup' : 'signin');
    else maybeOnboard();
  });

  // Expose a small surface for manual QA and future extensions.
  window.__sage = {
    get state() { return state; },
    get chat() { return chatView; },
    navigate,
    openPalette,
    openAuth,
    openSettings,
    checkConnection,
    updateSettings
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

export { state, navigate, openAuth, checkConnection };

/* ==========================================================================
   SageAI — small utilities. No dependencies, no framework.
   ========================================================================== */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

export function icon(name, cls = '') {
  return `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;
}

export function uid(prefix = 'x') {
  const rand = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}_${Date.now().toString(36)}${rand[0].toString(36)}${rand[1].toString(36)}`;
}

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export function debounce(fn, wait = 200) {
  let t = 0;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

/* ---------- storage ----------------------------------------------------- */

export const storage = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn('[sage] storage full or unavailable', err);
      return false;
    }
  },
  string(key, fallback = '') {
    try { return localStorage.getItem(key) ?? fallback; } catch (_) { return fallback; }
  },
  setString(key, value) {
    try { localStorage.setItem(key, value); return true; } catch (_) { return false; }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch (_) {}
  }
};

export function dateKey(d = new Date()) {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

/* ---------- formatting -------------------------------------------------- */

export function formatRelative(ts) {
  const diff = Date.now() - Number(ts || 0);
  if (!Number.isFinite(diff)) return '';
  if (diff < 60e3) return 'just now';
  if (diff < 3600e3) return `${Math.floor(diff / 60e3)}m ago`;
  if (diff < 86400e3) return `${Math.floor(diff / 3600e3)}h ago`;
  if (diff < 7 * 86400e3) return `${Math.floor(diff / 86400e3)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`;
}

export function formatClock(ts) {
  return new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function titleCase(str) {
  return String(str).replace(/\b\w/g, (c) => c.toUpperCase());
}

export function truncate(str, n = 60) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

export function estimateTokens(text) {
  return Math.max(1, Math.round(String(text || '').length / 4));
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/* ---------- clipboard & files ------------------------------------------ */

export async function copyText(text) {
  const value = String(text ?? '');
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch (_) {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:-1000px;opacity:0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) {}
    area.remove();
    return ok;
  }
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/* ---------- toasts ------------------------------------------------------ */

let toastTimer = 0;
export function toast(message, kind = 'ok', ms = 2600) {
  const host = $('[data-toasts]') || document.body;
  const node = document.createElement('div');
  node.className = `toast${kind === 'error' ? ' toast--error' : ''}`;
  node.setAttribute('role', 'status');
  node.innerHTML = `${icon(kind === 'error' ? 'alert' : 'check')}<span>${escapeHtml(message)}</span>`;
  host.appendChild(node);
  clearTimeout(toastTimer);
  setTimeout(() => {
    node.classList.add('is-out');
    setTimeout(() => node.remove(), 200);
  }, ms);
  return node;
}

/* ---------- dialogs ----------------------------------------------------- */

let activeDialog = null;
let lastFocus = null;

export function mountDialog(node, { onClose, wide = false } = {}) {
  closeDialog();
  lastFocus = document.activeElement;
  const root = $('[data-modal-root]');
  const wrap = document.createElement('div');
  wrap.className = 'modal-root';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  node.classList.add('modal');
  if (wide) node.classList.add('modal--wide');
  wrap.appendChild(node);
  root.innerHTML = '';
  root.appendChild(wrap);
  document.body.classList.add('has-dialog');

  const previousOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';

  const focusables = () => Array.from(wrap.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])')).filter((el) => el.offsetParent !== null);

  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === 'Tab') {
      const list = focusables();
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };

  const onBackdrop = (e) => {
    if (e.target === wrap) close();
  };

  function close() {
    document.removeEventListener('keydown', onKey);
    wrap.removeEventListener('mousedown', onBackdrop);
    document.body.classList.remove('has-dialog');
    document.body.style.overflow = previousOverflow;
    root.innerHTML = '';
    activeDialog = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    onClose?.();
  }

  document.addEventListener('keydown', onKey);
  wrap.addEventListener('mousedown', onBackdrop);
  activeDialog = { close };
  root.appendChild(wrap);

  setTimeout(() => {
    const target = node.querySelector('[data-autofocus]') || focusables()[0];
    target?.focus();
  }, 40);

  return close;
}

export function closeDialog() {
  activeDialog?.close();
}

export function confirmDialog({ title, body, confirm = 'Confirm', cancel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    const node = document.createElement('div');
    node.innerHTML = `
      <div class="modal__head">
        <div><h2 class="modal__title">${escapeHtml(title)}</h2>${body ? `<p class="modal__sub">${escapeHtml(body)}</p>` : ''}</div>
      </div>
      <div class="modal__foot">
        <button class="btn btn--quiet" data-no>${escapeHtml(cancel)}</button>
        <button class="btn ${danger ? 'btn--danger' : 'btn--primary'}" data-yes>${escapeHtml(confirm)}</button>
      </div>`;
    const close = mountDialog(node, { onClose: () => resolve(false) });
    node.querySelector('[data-no]').addEventListener('click', () => { resolve(false); close(); });
    node.querySelector('[data-yes]').addEventListener('click', () => { resolve(true); close(); });
  });
}

/* ---------- system helpers --------------------------------------------- */

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isMac() {
  return /Mac|iPhone|iPad/.test(navigator.platform || '') || /Mac/.test(navigator.userAgent);
}

export function modKey() {
  return isMac() ? '⌘' : 'Ctrl';
}

export function scrollMonth(ts) {
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const y = new Date(now.getTime() - 86400e3);
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  if (now - d < 7 * 86400e3) return 'Previous 7 days';
  return d.toLocaleDateString(undefined, { month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

export function nextMidnight() {
  const d = new Date();
  d.setHours(24, 0, 0, 0);
  return d;
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

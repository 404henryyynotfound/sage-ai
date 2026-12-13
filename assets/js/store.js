/* ==========================================================================
   SageAI — persistence for settings and conversations.
   Conversations are scoped to the device account (or guest).
   ========================================================================== */

import { DEFAULT_SETTINGS } from './config.js';
import { currentUser } from './auth.js';
import { storage, uid, truncate } from './util.js';

const SETTINGS_KEY = 'sage.settings.v1';
const CHAT_PREFIX = 'sage.chats.v1.';
const MAX_CHATS = 120;

/* ---------- settings ---------------------------------------------------- */

export function loadSettings() {
  const saved = storage.get(SETTINGS_KEY, null);
  if (!saved || typeof saved !== 'object') return { ...DEFAULT_SETTINGS };
  return { ...DEFAULT_SETTINGS, ...saved };
}

export function saveSettings(settings) {
  storage.set(SETTINGS_KEY, settings);
}

export function resetSettings() {
  storage.remove(SETTINGS_KEY);
}

/* ---------- conversations ---------------------------------------------- */

export function ownerKey() {
  return currentUser()?.id || 'guest';
}

function chatsKey(owner = ownerKey()) {
  return `${CHAT_PREFIX}${owner}`;
}

export function listChats(owner = ownerKey()) {
  const value = storage.get(chatsKey(owner), []);
  return Array.isArray(value) ? value : [];
}

export function saveChat(chat) {
  if (!chat?.id) return;
  const owner = chat.owner || ownerKey();
  const list = listChats(owner).filter((c) => c.id !== chat.id);
  const clean = {
    ...chat,
    owner,
    messages: (chat.messages || []).slice(-300).map(({ id, role, content, createdAt, model, demo, error, stopped, images }) => ({
      id, role, content, createdAt, model, demo, error, stopped, images
    })),
    updatedAt: Date.now()
  };
  list.unshift(clean);
  storage.set(chatsKey(owner), list.slice(0, MAX_CHATS));
  return clean;
}

export function getChat(id, owner = ownerKey()) {
  return listChats(owner).find((c) => c.id === id) || null;
}

export function deleteChat(id, owner = ownerKey()) {
  const list = listChats(owner).filter((c) => c.id !== id);
  storage.set(chatsKey(owner), list);
}

export function deleteAllChats(owner = ownerKey()) {
  storage.remove(chatsKey(owner));
}

export function createChat({ model = DEFAULT_SETTINGS.defaultModel, title = 'New conversation' } = {}) {
  return {
    id: uid('chat'),
    owner: ownerKey(),
    title,
    model,
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

export function titleFromPrompt(text) {
  const clean = String(text || '')
    .replace(/```[\s\S]*?```/g, ' code ')
    .replace(/[#>*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const cut = truncate(clean, 46);
  return cut.charAt(0).toUpperCase() + cut.slice(1) || 'New conversation';
}

/* ---------- data export / import --------------------------------------- */

export function exportData() {
  return {
    app: 'SageAI',
    version: 1,
    exportedAt: new Date().toISOString(),
    owner: ownerKey(),
    chats: listChats(),
    settings: loadSettings()
  };
}

export function importChats(payload) {
  if (!payload || !Array.isArray(payload.chats)) return 0;
  const owner = ownerKey();
  const existing = listChats(owner);
  const ids = new Set(existing.map((c) => c.id));
  let added = 0;
  payload.chats.forEach((chat) => {
    if (!chat?.id || ids.has(chat.id)) return;
    existing.push({ ...chat, owner });
    ids.add(chat.id);
    added += 1;
  });
  storage.set(chatsKey(owner), existing.slice(0, MAX_CHATS));
  return added;
}

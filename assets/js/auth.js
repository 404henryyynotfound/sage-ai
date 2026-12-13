/* ==========================================================================
   SageAI — local-first accounts.
   Passwords are stretched with PBKDF2-SHA256 and a per-user salt, then only
   the verifier and salt are stored in this browser. Nothing is transmitted.
   ========================================================================== */

import { storage, uid } from './util.js';

const USERS_KEY = 'sage.users.v1';
const SESSION_KEY = 'sage.session.v1';
const ITERATIONS = 210000;

export class AuthError extends Error {}

const enc = new TextEncoder();

function toB64(bytes) {
  let bin = '';
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 1) bin += String.fromCharCode(view[i]);
  return btoa(bin);
}

function fromB64(value) {
  const bin = atob(value);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

async function derive(password, salt, iterations = ITERATIONS) {
  if (!crypto?.subtle) {
    throw new AuthError('Accounts need a secure context. Open SageAI over HTTPS or localhost.');
  }
  const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    256
  );
  return toB64(bits);
}

function users() {
  const list = storage.get(USERS_KEY, []);
  return Array.isArray(list) ? list : [];
}

function saveUsers(list) {
  storage.set(USERS_KEY, list);
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    plan: user.plan || 'free',
    createdAt: user.createdAt,
    color: user.color,
    initials: (user.name || user.email || 'S').trim().slice(0, 1).toUpperCase()
  };
}

export function currentUser() {
  const session = storage.get(SESSION_KEY, null);
  if (!session?.userId) return null;
  const user = users().find((u) => u.id === session.userId);
  return publicUser(user);
}

export function isSignedIn() {
  return Boolean(currentUser());
}

export function listAccountCount() {
  return users().length;
}

export function validateSignup({ name, email, password }) {
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (cleanName.length < 1) throw new AuthError('Tell me what to call you.');
  if (cleanName.length > 40) throw new AuthError('That name is a little too long.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) throw new AuthError('That email does not look quite right.');
  if (String(password || '').length < 8) throw new AuthError('Use at least 8 characters for your password.');
  if (users().some((u) => u.email === cleanEmail)) throw new AuthError('An account with that email already exists on this device.');
  return { name: cleanName, email: cleanEmail };
}

export async function signUp({ name, email, password }) {
  const clean = validateSignup({ name, email, password });
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt);
  const user = {
    id: uid('usr'),
    name: clean.name,
    email: clean.email,
    salt: toB64(salt),
    hash,
    plan: 'free',
    color: Math.floor(Math.random() * 6),
    createdAt: Date.now()
  };
  const list = users();
  list.push(user);
  saveUsers(list);
  storage.set(SESSION_KEY, { userId: user.id, at: Date.now() });
  return publicUser(user);
}

export async function signIn({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password) throw new AuthError('Enter your email and password.');
  const user = users().find((u) => u.email === cleanEmail);
  if (!user) throw new AuthError('No account with that email on this device.');
  const hash = await derive(password, fromB64(user.salt));
  if (hash.length !== user.hash.length) throw new AuthError('That password does not match.');
  let diff = 0;
  for (let i = 0; i < hash.length; i += 1) diff |= hash.charCodeAt(i) ^ user.hash.charCodeAt(i);
  if (diff !== 0) throw new AuthError('That password does not match.');
  storage.set(SESSION_KEY, { userId: user.id, at: Date.now() });
  return publicUser(user);
}

export function signOut() {
  storage.remove(SESSION_KEY);
}

export function updateProfile(patch) {
  const session = storage.get(SESSION_KEY, null);
  if (!session?.userId) throw new AuthError('Not signed in.');
  const list = users();
  const idx = list.findIndex((u) => u.id === session.userId);
  if (idx < 0) throw new AuthError('Account not found.');
  const next = { ...list[idx] };
  if (patch.name != null) {
    const name = String(patch.name).trim();
    if (!name) throw new AuthError('Name cannot be empty.');
    next.name = name.slice(0, 40);
  }
  if (patch.email != null) {
    const email = String(patch.email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new AuthError('That email does not look quite right.');
    if (list.some((u) => u.id !== next.id && u.email === email)) throw new AuthError('That email is already in use on this device.');
    next.email = email;
  }
  list[idx] = next;
  saveUsers(list);
  return publicUser(next);
}

export async function changePassword(current, next) {
  const session = storage.get(SESSION_KEY, null);
  if (!session?.userId) throw new AuthError('Not signed in.');
  const list = users();
  const idx = list.findIndex((u) => u.id === session.userId);
  if (idx < 0) throw new AuthError('Account not found.');
  const user = list[idx];
  const hash = await derive(current, fromB64(user.salt));
  if (hash !== user.hash) throw new AuthError('Your current password does not match.');
  if (String(next || '').length < 8) throw new AuthError('Use at least 8 characters for the new password.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const nextHash = await derive(next, salt);
  list[idx] = { ...user, salt: toB64(salt), hash: nextHash };
  saveUsers(list);
  return true;
}

export async function deleteAccount(password) {
  const session = storage.get(SESSION_KEY, null);
  if (!session?.userId) throw new AuthError('Not signed in.');
  const list = users();
  const idx = list.findIndex((u) => u.id === session.userId);
  if (idx < 0) throw new AuthError('Account not found.');
  const user = list[idx];
  const hash = await derive(password, fromB64(user.salt));
  if (hash !== user.hash) throw new AuthError('That password does not match.');
  list.splice(idx, 1);
  saveUsers(list);
  storage.remove(SESSION_KEY);
  return user.id;
}

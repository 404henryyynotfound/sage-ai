/* ==========================================================================
   SageAI — daily generation quotas. Chat and code are never metered.
   ========================================================================== */

import { LIMITS } from './config.js';
import { currentUser } from './auth.js';
import { dateKey, storage, nextMidnight } from './util.js';

export function planKey() {
  return currentUser() ? 'free' : 'guest';
}

export function planLimits() {
  return LIMITS[planKey()] || LIMITS.guest;
}

function usageKey() {
  const user = currentUser();
  return `sage.usage.v1.${user ? user.id : 'guest'}.${dateKey()}`;
}

export function usage() {
  const value = storage.get(usageKey(), null);
  return {
    images: Number(value?.images) || 0,
    videos: Number(value?.videos) || 0
  };
}

export function remaining(kind) {
  const limit = planLimits()[kind] ?? 0;
  const used = usage()[kind] || 0;
  return Math.max(0, limit - used);
}

export function canGenerate(kind, count = 1) {
  return remaining(kind) >= count;
}

export function consume(kind, count = 1) {
  const current = usage();
  const limit = planLimits()[kind] ?? 0;
  const used = current[kind] || 0;
  if (used + count > limit) {
    return { ok: false, used, limit, remaining: Math.max(0, limit - used) };
  }
  current[kind] = used + count;
  storage.set(usageKey(), current);
  return { ok: true, used: current[kind], limit, remaining: limit - current[kind] };
}

export function usageSnapshot() {
  const plan = planKey();
  const limits = planLimits();
  const used = usage();
  return {
    plan,
    label: limits.label,
    limits: { images: limits.images, videos: limits.videos },
    used,
    remaining: {
      images: Math.max(0, limits.images - used.images),
      videos: Math.max(0, limits.videos - used.videos)
    },
    resetAt: nextMidnight()
  };
}

export function usagePercent(kind) {
  const snap = usageSnapshot();
  const limit = snap.limits[kind] || 1;
  return Math.min(100, Math.round((snap.used[kind] / limit) * 100));
}

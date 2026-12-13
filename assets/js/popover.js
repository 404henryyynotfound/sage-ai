/* ==========================================================================
   SageAI — anchored popovers (model picker, menus). One at a time.
   ========================================================================== */

import { $ } from './util.js';

let active = null;

function host() {
  return $('[data-popover]') || document.body;
}

export function closePopover() {
  if (!active) return;
  const { node, cleanup, anchor } = active;
  active = null;
  cleanup();
  node.remove();
  anchor?.setAttribute?.('aria-expanded', 'false');
}

/**
 * @param {HTMLElement} anchor
 * @param {HTMLElement} node
 * @param {{align?: 'start'|'end', onClose?: Function}} opts
 */
export function openPopover(anchor, node, { align = 'start', onClose } = {}) {
  const sameAnchor = active?.anchor === anchor;
  closePopover();
  if (sameAnchor) return null;

  const root = host();
  node.classList.add('popover');
  node.style.position = 'fixed';
  node.style.visibility = 'hidden';
  root.appendChild(node);

  const place = () => {
    const rect = anchor.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = node;
    const pad = 8;
    let left = align === 'end' ? rect.right - w : rect.left;
    left = Math.min(window.innerWidth - w - pad, Math.max(pad, left));
    let top = rect.bottom + 7;
    if (top + h > window.innerHeight - pad) {
      const above = rect.top - h - 7;
      top = above > pad ? above : Math.max(pad, window.innerHeight - h - pad);
    }
    node.style.left = `${Math.round(left)}px`;
    node.style.top = `${Math.round(top)}px`;
  };

  place();
  node.style.visibility = '';

  const onDown = (e) => {
    if (node.contains(e.target) || anchor.contains(e.target)) return;
    closePopover();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closePopover();
      anchor.focus?.();
    }
  };
  const onScroll = () => closePopover();

  document.addEventListener('mousedown', onDown, true);
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', closePopover);
  window.addEventListener('scroll', onScroll, true);

  anchor.setAttribute('aria-expanded', 'true');

  active = {
    anchor,
    node,
    cleanup: () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', closePopover);
      window.removeEventListener('scroll', onScroll, true);
      onClose?.();
    }
  };

  return closePopover;
}

/** Tiny icon-only menu helper. */
export function menu(anchor, items, { align = 'end', label = '' } = {}) {
  const node = document.createElement('div');
  if (label) {
    const l = document.createElement('div');
    l.className = 'popover__label';
    l.textContent = label;
    node.appendChild(l);
  }
  items.forEach((item) => {
    if (item.divider) {
      const d = document.createElement('div');
      d.className = 'popover__divider';
      node.appendChild(d);
      return;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `popover__item${item.danger ? ' is-danger' : ''}`;
    btn.innerHTML = `${item.icon || ''}<span>${item.label}</span>${item.meta ? `<span class="popover__meta">${item.meta}</span>` : ''}`;
    if (item.danger) btn.style.color = 'var(--danger)';
    btn.addEventListener('click', () => {
      closePopover();
      item.onSelect?.();
    });
    node.appendChild(btn);
  });
  return openPopover(anchor, node, { align });
}

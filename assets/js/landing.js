import { renderArt, seedFromPrompt, SEED_STYLES } from './sage-seed.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ---------- theme ------------------------------------------------------- */

const root = document.documentElement;
const themeBtn = $('[data-theme-toggle]');

function currentTheme() {
  return root.dataset.theme === 'dark' ? 'dark' : 'light';
}

function applyTheme(theme, persist = true) {
  root.dataset.theme = theme;
  if (persist) {
    try { localStorage.setItem('sage.theme', theme); } catch (_) {}
  }
  if (themeBtn) {
    themeBtn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  }
  $$('meta[name="theme-color"]').forEach((m) => {
    const media = m.getAttribute('media') || '';
    if (media.includes('light')) m.setAttribute('content', theme === 'dark' ? '#0d100e' : '#f5f7f4');
    if (media.includes('dark')) m.setAttribute('content', theme === 'dark' ? '#0d100e' : '#f5f7f4');
  });
}

applyTheme(currentTheme(), false);

themeBtn?.addEventListener('click', () => {
  applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
});

/* ---------- header + nav ------------------------------------------------ */

const header = $('#siteHeader');
if (header) {
  const onScroll = () => header.classList.toggle('is-stuck', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}

const navToggle = $('[data-nav-toggle]');
const nav = $('[data-nav]');

function closeNav() {
  if (!nav || !navToggle) return;
  nav.classList.remove('is-open');
  navToggle.setAttribute('aria-expanded', 'false');
  navToggle.setAttribute('aria-label', 'Open navigation');
}

navToggle?.addEventListener('click', () => {
  const open = nav.classList.toggle('is-open');
  navToggle.setAttribute('aria-expanded', String(open));
  navToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
});

nav?.addEventListener('click', (e) => {
  if (e.target.closest('a')) closeNav();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeNav();
});

window.addEventListener('resize', () => {
  if (window.innerWidth > 900) closeNav();
});

/* ---------- reveal ------------------------------------------------------ */

const revealEls = $$('.reveal');
if ('IntersectionObserver' in window && !reduceMotion) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  revealEls.forEach((el) => io.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add('is-in'));
}

/* ---------- model filters ---------------------------------------------- */

const tabs = $$('[data-filter]');
const modelCards = $$('[data-model]');
tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const filter = tab.dataset.filter;
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    modelCards.forEach((card) => {
      const show = filter === 'all' || card.dataset.kind === filter;
      card.classList.toggle('is-filtered', !show);
    });
  });
});

/* ---------- hero art ---------------------------------------------------- */

const heroArt = $('#heroArt');
if (heroArt) {
  const paint = () => renderArt(heroArt, {
    prompt: 'a quiet greenhouse at first light',
    style: 'dusk',
    seed: 2049,
    width: 640,
    height: 640
  });
  paint();
  if (!reduceMotion) {
    // A slow, low-frame-rate breathing loop — calm rather than busy.
    let frame = 0;
    let raf = 0;
    let visible = true;
    let last = 0;
    const tick = (t) => {
      if (!visible) return;
      if (t - last > 110) {
        last = t;
        frame += 0.02;
        renderArt(heroArt, {
          prompt: 'a quiet greenhouse at first light',
          style: 'dusk',
          seed: 2049,
          width: 640,
          height: 640,
          phase: (Math.sin(frame) + 1) / 2,
          quality: 'motion'
        });
      }
      raf = requestAnimationFrame(tick);
    };
    document.addEventListener('visibilitychange', () => {
      visible = !document.hidden;
      if (visible) { cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(tick); }
    });
    raf = requestAnimationFrame(tick);
  }
}

/* ---------- studio preview --------------------------------------------- */

const studioCanvas = $('#studioArt');
const studioForm = $('[data-studio-form]');
const studioPrompt = $('[data-studio-prompt]');
const seedLabel = $('[data-seed-label]');
let studioStyle = 'meadow';
let studioSeed = 2049;
let studioTimer = 0;

function paintStudio(seed, prompt, style) {
  if (!studioCanvas) return;
  studioSeed = seed;
  renderArt(studioCanvas, {
    prompt,
    style,
    seed,
    width: 900,
    height: 780
  });
  if (seedLabel) seedLabel.textContent = `seed ${seed}`;
}

if (studioCanvas) {
  paintStudio(studioSeed, studioPrompt?.value || 'a quiet greenhouse at first light', studioStyle);

  studioForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const prompt = (studioPrompt.value || '').trim() || 'a quiet greenhouse at first light';
    clearTimeout(studioTimer);
    const next = seedFromPrompt(prompt, `${studioStyle}${Date.now()}`);
    studioCanvas.style.opacity = '0.35';
    studioTimer = setTimeout(() => {
      paintStudio(next, prompt, studioStyle);
      studioCanvas.style.opacity = '1';
    }, reduceMotion ? 0 : 130);
  });

  $$('[data-style]').forEach((chip) => {
    chip.addEventListener('click', () => {
      studioStyle = chip.dataset.style;
      $$('[data-style]').forEach((c) => c.classList.toggle('is-active', c === chip));
      const prompt = studioPrompt.value.trim() || 'a quiet greenhouse at first light';
      paintStudio(seedFromPrompt(prompt, `${studioStyle}${studioSeed}`), prompt, studioStyle);
    });
  });

  studioCanvas.style.transition = 'opacity 240ms ease';
}

/* ---------- typewriter -------------------------------------------------- */

const typing = $('[data-typing]');
if (typing && !reduceMotion) {
  const phrases = [
    'The hard part isn\u2019t the soil.',
    'It\u2019s the light, the water, the lease.',
    'That\u2019s where the what-ifs live.'
  ];
  let phrase = 0;
  let char = phrases[0].length;
  let deleting = false;

  const tick = () => {
    const text = phrases[phrase];
    if (!deleting) {
      char += 1;
      if (char >= text.length) {
        char = text.length;
        deleting = true;
        typing.innerHTML = `${escapeHtml(text)}<span class="cursor"></span>`;
        setTimeout(tick, 2600);
        return;
      }
    } else {
      char -= 1;
      if (char <= 0) {
        deleting = false;
        phrase = (phrase + 1) % phrases.length;
        char = 0;
      }
    }
    typing.innerHTML = `${escapeHtml(phrases[phrase].slice(0, Math.max(0, char)))}<span class="cursor"></span>`;
    setTimeout(tick, deleting ? 24 : 34);
  };
  setTimeout(tick, 3400);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- copy buttons ------------------------------------------------ */

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) {}
    area.remove();
    return ok;
  }
}

$$('[data-copy-target]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const target = $(btn.dataset.copyTarget);
    if (!target) return;
    const ok = await copyText(target.innerText.trim());
    const label = btn.innerHTML;
    btn.innerHTML = ok ? 'Copied' : 'Press \u2318C';
    setTimeout(() => { btn.innerHTML = label; }, 1600);
  });
});

/* ---------- misc -------------------------------------------------------- */

$$('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });

// Keep the theme in sync if the visitor never chose one.
const media = window.matchMedia('(prefers-color-scheme: dark)');
media.addEventListener?.('change', () => {
  let pref = 'system';
  try { pref = localStorage.getItem('sage.theme') || 'system'; } catch (_) {}
  if (pref === 'system') applyTheme(media.matches ? 'dark' : 'light', false);
});

export { SEED_STYLES };

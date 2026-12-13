/* ==========================================================================
   Sage Seed 1 — a tiny, deterministic generative-art engine.
   Everything is drawn with Canvas 2D. Same prompt + style + seed = same work.
   ========================================================================== */

export const SEED_STYLES = {
  meadow: {
    name: 'Meadow',
    note: 'Soft greens, morning light',
    bg: ['#f4f8ef', '#dfeadb'],
    palette: ['#4f7d55', '#7ba47c', '#a9c49a', '#c9dab8', '#3c6042', '#93b58b'],
    dark: false,
    leaves: false,
    glow: 0.22
  },
  dusk: {
    name: 'Dusk',
    note: 'Warm low light, deep edges',
    bg: ['#1b1e1a', '#2d322a'],
    palette: ['#d7a06b', '#b97a4e', '#e3c89b', '#6f8a6a', '#4a5c46', '#c28e5f'],
    dark: true,
    leaves: false,
    glow: 0.34
  },
  mist: {
    name: 'Mist',
    note: 'Cool air, quiet horizons',
    bg: ['#eef3f2', '#dbe5e3'],
    palette: ['#6f8a86', '#93aba6', '#b9cbc6', '#d3dedb', '#54706c', '#a2b8b2'],
    dark: false,
    leaves: false,
    glow: 0.2
  },
  botanical: {
    name: 'Botanical',
    note: 'Pressed leaves, warm paper',
    bg: ['#f7f5ec', '#eae6d6'],
    palette: ['#4a663a', '#6f8f4f', '#93ac6b', '#b9a97a', '#3b552f', '#c8c39c'],
    dark: false,
    leaves: true,
    glow: 0.18
  },
  mono: {
    name: 'Mono',
    note: 'Graphite study, no colour',
    bg: ['#f5f5f2', '#e4e5e0'],
    palette: ['#2c302c', '#565c54', '#7e847b', '#a7ada3', '#c9cec4'],
    dark: false,
    leaves: false,
    glow: 0.14
  },
  riso: {
    name: 'Riso',
    note: 'Misregistered ink, bold shapes',
    bg: ['#f4eee5', '#e9e1d4'],
    palette: ['#d2694a', '#3f6f74', '#d9ad4a', '#6a5f9c', '#82936a'],
    dark: false,
    leaves: false,
    glow: 0.26,
    riso: true
  }
};

export function hashString(value) {
  const str = String(value || '');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seedFromPrompt(prompt, salt = '') {
  return hashString(`${String(prompt).trim().toLowerCase()}|${salt}`) % 100000;
}

function mulberry32(a) {
  let t = a >>> 0;
  return function rng() {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = t;
    r = Math.imul(r ^ (r >>> 15), r | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(hex, alpha) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function mix(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * t)},${Math.round(A[1] + (B[1] - A[1]) * t)},${Math.round(A[2] + (B[2] - A[2]) * t)})`;
}

let grainTile = null;
function getGrain() {
  if (grainTile) return grainTile;
  grainTile = document.createElement('canvas');
  grainTile.width = 140;
  grainTile.height = 140;
  const g = grainTile.getContext('2d');
  const data = g.createImageData(140, 140);
  for (let i = 0; i < data.data.length; i += 4) {
    const v = 128 + Math.round((Math.random() - 0.5) * 90);
    data.data[i] = v;
    data.data[i + 1] = v;
    data.data[i + 2] = v;
    data.data[i + 3] = 26;
  }
  g.putImageData(data, 0, 0);
  return grainTile;
}

/**
 * Draw one frame of a Sage Seed artwork.
 * @param {HTMLCanvasElement} canvas
 * @param {object} opts { prompt, style, seed, width, height, phase, quality }
 */
export function renderArt(canvas, opts = {}) {
  const styleKey = SEED_STYLES[opts.style] ? opts.style : 'meadow';
  const style = SEED_STYLES[styleKey];
  const prompt = String(opts.prompt || 'a quiet greenhouse at first light');
  const seed = Number.isFinite(opts.seed) ? opts.seed : seedFromPrompt(prompt, styleKey);
  const rng = mulberry32(seed || 1);
  const phase = Number(opts.phase) || 0;
  const w = opts.width || canvas.width || 720;
  const h = opts.height || canvas.height || 720;
  const quality = opts.quality === 'motion' ? 'motion' : 'still';

  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // --- ground -------------------------------------------------------------
  const base = ctx.createLinearGradient(0, 0, w * 0.4, h);
  base.addColorStop(0, style.bg[0]);
  base.addColorStop(1, style.bg[1]);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // A restrained palette rotation keyed to the prompt keeps works distinct.
  const shift = hashString(prompt) % style.palette.length;
  const palette = style.palette.map((_, i) => style.palette[(i + shift) % style.palette.length]);
  const accent = palette[0];
  const accent2 = palette[1];

  // --- light bodies -------------------------------------------------------
  const blobs = 4 + Math.floor(rng() * 3);
  ctx.save();
  ctx.globalCompositeOperation = style.dark ? 'screen' : 'multiply';
  for (let i = 0; i < blobs; i += 1) {
    const cx = w * (0.12 + rng() * 0.8) + Math.sin(phase * Math.PI * 2 + i) * w * 0.035;
    const cy = h * (0.1 + rng() * 0.8) + Math.cos(phase * Math.PI * 2 + i * 1.4) * h * 0.035;
    const rad = (0.18 + rng() * 0.34) * Math.max(w, h);
    const col = i % 2 === 0 ? accent : palette[2 + Math.floor(rng() * 3)];
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, rgba(col, style.dark ? 0.5 : 0.3));
    g.addColorStop(0.62, rgba(col, style.dark ? 0.16 : 0.1));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  ctx.restore();

  // --- riso edition -------------------------------------------------------
  if (style.riso) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    for (let i = 0; i < 3; i += 1) {
      const col = palette[i + 1] || accent;
      const cx = w * (0.24 + rng() * 0.52);
      const cy = h * (0.22 + rng() * 0.5);
      const rad = w * (0.16 + rng() * 0.14);
      ctx.fillStyle = rgba(col, 0.5);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(accent, 0.5);
      ctx.lineWidth = Math.max(2, w * 0.004);
      ctx.beginPath();
      ctx.arc(cx + w * 0.012, cy - h * 0.01, rad * 0.94, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // --- flow field ---------------------------------------------------------
  const density = quality === 'motion' ? 0.42 : 1;
  const count = Math.round((520 + rng() * 460) * density);
  const steps = Math.round((60 + rng() * 85) * (quality === 'motion' ? 0.5 : 1));
  const scale = 1 / Math.max(w, h);
  const field = 0.006 + rng() * 0.008;
  const curl = 0.8 + rng() * 1.5;

  ctx.save();
  ctx.globalCompositeOperation = style.dark ? 'screen' : 'source-over';
  for (let i = 0; i < count; i += 1) {
    let x = rng() * w;
    let y = rng() * h;
    const col = palette[Math.floor(rng() * palette.length)];
    const alpha = style.riso ? 0.1 + rng() * 0.16 : style.dark ? 0.05 + rng() * 0.12 : 0.03 + rng() * 0.1;
    const width = (0.5 + rng() * (style.riso ? 2.6 : 1.5)) * (w / 720);
    ctx.beginPath();
    ctx.moveTo(x, y);
    const length = Math.floor(steps * (0.4 + rng() * 0.8));
    for (let s = 0; s < length; s += 1) {
      const nx = x * field;
      const ny = y * field;
      const angle =
        Math.sin(nx + phase * 2.4 + Math.sin(ny * 0.7)) * curl +
        Math.cos(ny * 1.3 - phase * 1.7) * 0.9 +
        Math.sin((nx + ny) * 0.55) * 0.5;
      x += Math.cos(angle) * 2.6;
      y += Math.sin(angle) * 2.6;
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20) break;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(col, alpha);
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.restore();

  // --- pressed leaves -----------------------------------------------------
  if (style.leaves) {
    ctx.save();
    const sprigs = quality === 'motion' ? 7 : 14;
    for (let i = 0; i < sprigs; i += 1) {
      const baseX = w * (0.06 + rng() * 0.88);
      const baseY = h * (0.92 + rng() * 0.16);
      const height = h * (0.26 + rng() * 0.46);
      const lean = (rng() - 0.5) * w * 0.18;
      const col = palette[Math.floor(rng() * 3)];
      ctx.strokeStyle = rgba(col, 0.32);
      ctx.lineWidth = Math.max(0.8, w * 0.0018);
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.bezierCurveTo(baseX + lean * 0.2, baseY - height * 0.5, baseX + lean * 0.7, baseY - height * 0.8, baseX + lean, baseY - height);
      ctx.stroke();

      const leaves = 3 + Math.floor(rng() * 4);
      for (let l = 0; l < leaves; l += 1) {
        const t = 0.3 + (l / leaves) * 0.62;
        const lx = baseX + lean * t + (rng() - 0.5) * w * 0.03;
        const ly = baseY - height * t;
        const lw = w * (0.028 + rng() * 0.05);
        const lh = lw * (0.3 + rng() * 0.22);
        const rot = (rng() - 0.5) * 1.6 + (l % 2 ? 0.7 : -0.7);
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.fillStyle = rgba(col, 0.24 + rng() * 0.22);
        ctx.beginPath();
        ctx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // --- horizon line (some works only) ------------------------------------
  if (rng() > 0.45) {
    const hy = h * (0.52 + rng() * 0.24);
    const grad = ctx.createLinearGradient(0, hy, w, hy);
    grad.addColorStop(0, rgba(accent2, 0));
    grad.addColorStop(0.5, rgba(accent2, style.dark ? 0.3 : 0.18));
    grad.addColorStop(1, rgba(accent2, 0));
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(1, w * 0.0016);
    ctx.beginPath();
    ctx.moveTo(0, hy);
    ctx.bezierCurveTo(w * 0.3, hy - h * 0.02, w * 0.7, hy + h * 0.02, w, hy);
    ctx.stroke();
  }

  // --- vignette + grain ---------------------------------------------------
  const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.78);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, style.dark ? 'rgba(0,0,0,0.5)' : 'rgba(40,50,40,0.14)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);

  const grain = getGrain();
  const pattern = ctx.createPattern(grain, 'repeat');
  if (pattern) {
    ctx.save();
    ctx.globalAlpha = style.dark ? 0.5 : 0.64;
    ctx.globalCompositeOperation = style.dark ? 'screen' : 'multiply';
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  return { seed, style: styleKey, prompt };
}

/** Render a high-resolution still to an offscreen canvas (for download). */
export function renderStill(opts, size = 1024) {
  const canvas = document.createElement('canvas');
  renderArt(canvas, { ...opts, width: size, height: size });
  return canvas;
}

export function styleList() {
  return Object.entries(SEED_STYLES).map(([key, s]) => ({ key, name: s.name, note: s.note }));
}

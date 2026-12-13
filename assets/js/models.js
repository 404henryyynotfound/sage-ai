/* ==========================================================================
   SageAI — models view. Install, map and choose the minds behind the chat.
   ========================================================================== */

import { MODELS, GENERATORS, MODEL_BY_ID, modelKindLabel } from './config.js';
import { installedNames, hasInstalled, resolveModel } from './ollama.js';
import {
  $, $$, escapeHtml, icon, toast, mountDialog, formatBytes, truncate
} from './util.js';

export function createModels(ctx) {
  let mounted = false;
  let root = null;
  let pulling = null;

  function mount() {
    root = $('[data-view="models"]');
    if (!root) return api;
    render();
    mounted = true;
    return api;
  }

  function connection() {
    return ctx.getConnection();
  }

  function glyph(model) {
    return escapeHtml(model.glyph || model.name.slice(0, 1));
  }

  function render() {
    if (!root) return;
    const conn = connection();
    const models = MODELS;
    const installed = installedNames(conn?.models || []);

    root.innerHTML = `
      <div class="page page--narrow">
        <div class="page-head">
          <div>
            <span class="page-head__eyebrow">${icon('layers')} Model family</span>
            <h1>Small family. <em>Clear jobs.</em></h1>
            <p>Every chat model runs through your own Ollama. Pick a temperament, pull what you need, and switch any time. Conversation and code have no message limits.</p>
          </div>
          <div class="page-head__actions">
            <button class="btn btn--quiet btn--sm" type="button" data-check>${icon('refresh')} Check connection</button>
            <button class="btn btn--primary btn--sm" type="button" data-open-chat>${icon('chat')} Start chatting</button>
          </div>
        </div>

        <div class="conn-card">
          <span class="conn-card__icon${conn?.online ? ' is-online' : ''}">${icon('cpu')}</span>
          <div class="conn-card__body">
            <b>${conn?.online ? 'Ollama is connected' : 'Ollama is not connected'}</b>
            <p>${conn?.online
              ? `${escapeHtml(ctx.getSettings().endpoint)} · ${installed.length} model${installed.length === 1 ? '' : 's'} installed · ${conn.latency || 0} ms`
              : escapeHtml(conn?.error?.message || 'Start Ollama locally, then check again. Chat still works in demo mode.')}</p>
          </div>
          <div class="conn-card__actions">
            <button class="btn btn--quiet btn--sm" type="button" data-test>${icon('zap')} Test</button>
            <button class="btn btn--quiet btn--sm" type="button" data-settings>${icon('settings')} Connection</button>
          </div>
        </div>

        <div class="model-page-grid">
          ${models.map((m) => tile(m, conn, installed)).join('')}
        </div>

        <div class="gallery-section">
          <div class="gallery-head">
            <h2>Generators</h2>
            <span class="muted" style="font-size:.74rem">Rendered in your browser — no install</span>
          </div>
          <div class="model-page-grid">
            ${GENERATORS.map((g) => `
              <div class="model-tile">
                <div class="model-tile__head">
                  <span class="model-tile__glyph" data-kind="${g.kind}">${escapeHtml(g.glyph)}</span>
                  <span class="badge">Studio</span>
                </div>
                <h3>${escapeHtml(g.name)}</h3>
                <span class="model-tile__tag">${escapeHtml(g.tagline)}</span>
                <p>${escapeHtml(g.description)}</p>
                <div class="model-tile__meta">
                  <span class="chip">${g.kind === 'video' ? 'Motion' : 'Image'}</span>
                  <span class="chip">Daily quota</span>
                  <span class="chip chip--sage">No download</span>
                </div>
                <div class="model-tile__foot">
                  <button class="btn btn--soft btn--sm" type="button" data-generator="${g.id}" style="margin-left:auto">Open Studio ${icon('arrow')}</button>
                </div>
              </div>`).join('')}
          </div>
        </div>

        ${conn?.online && installed.length ? `
        <div class="section-card" style="margin-top:26px">
          <div class="section-card__head">
            <div>
              <h2>Installed on this machine</h2>
              <p>Models Ollama already has. Map one to a Sage slot if it is a better fit than the default.</p>
            </div>
          </div>
          <div class="custom-models">
            ${installed.map((name) => {
              const mapped = mappedTo(name);
              return `<button class="chip${mapped ? ' chip--sage' : ''}" type="button" data-map="${escapeHtml(name)}" title="${mapped ? `Mapped to ${mapped}` : 'Map this model'}">
                ${icon('cpu')} <span class="mono">${escapeHtml(name)}</span>${mapped ? ` · ${escapeHtml(mapped)}` : ''}
              </button>`;
            }).join('')}
          </div>
          <p class="muted" style="font-size:.72rem;margin-top:10px">Unmapped models are available to map. A mapped model is used automatically whenever its Sage slot is chosen.</p>
        </div>` : ''}

        <div class="section-card" style="margin-top:26px">
          <div class="section-card__head">
            <div>
              <h2>Why a family, not a monolith</h2>
              <p>Different jobs want different amounts of thought. Neo is instant, Oak is the default, Spruce is for the hard parts, Code reads the room.</p>
            </div>
          </div>
          <div class="usage-big">
            <div class="usage-big__item">
              <div class="usage-big__top"><span>Unlimited</span><b>Conversation</b></div>
              <p class="muted" style="font-size:.76rem;margin-top:6px">Neo, Oak, Spruce, Draft — no daily cap, ever.</p>
            </div>
            <div class="usage-big__item">
              <div class="usage-big__top"><span>Unlimited</span><b>Code</b></div>
              <p class="muted" style="font-size:.76rem;margin-top:6px">Sage Code 1 generates, reviews and explains without a meter.</p>
            </div>
          </div>
        </div>
      </div>`;

    bind();
  }

  function tile(model, conn, installed) {
    const isInstalled = conn?.online && hasInstalled(model, conn.models);
    const tag = resolveModel(model, installed, ctx.getSettings().modelOverrides);
    const isDefault = ctx.getSettings().defaultModel === model.id;
    return `
      <div class="model-tile${isInstalled ? ' is-installed' : ''}" data-tile="${model.id}">
        <div class="model-tile__head">
          <span class="model-tile__glyph" data-kind="${model.kind}">${glyph(model)}</span>
          ${model.status === 'soon'
            ? '<span class="badge badge--muted">Soon</span>'
            : isInstalled
              ? '<span class="installed-dot">Installed</span>'
              : '<span class="not-installed">Not pulled</span>'}
        </div>
        <h3>${escapeHtml(model.name)}${isDefault ? ' <span class="badge" style="vertical-align:2px">Default</span>' : ''}</h3>
        <span class="model-tile__tag">${escapeHtml(model.tagline)}</span>
        <p>${escapeHtml(model.description)}</p>
        <div class="model-tile__meta">
          <span class="chip">${escapeHtml(modelKindLabel(model.kind))}</span>
          <span class="chip">${escapeHtml(model.size)}</span>
          <span class="chip" title="Speed">${'●'.repeat(model.speed)}${'○'.repeat(5 - model.speed)} speed</span>
          <span class="chip title" title="Depth">${'●'.repeat(model.depth)}${'○'.repeat(5 - model.depth)} depth</span>
        </div>
        <div class="model-tile__foot">
          <code title="${escapeHtml((model.candidates || []).join(' · '))}">${escapeHtml(tag || model.candidates?.[0] || '—')}</code>
          <div class="row gap-4" style="margin-left:auto">
            ${isInstalled
              ? `<button class="btn btn--soft btn--sm" type="button" data-use="${model.id}">Use</button>`
              : conn?.online
                ? `<button class="btn btn--quiet btn--sm" type="button" data-pull="${model.id}">${icon('download')} Pull</button>`
                : `<button class="btn btn--quiet btn--sm" type="button" data-setup>Setup</button>`}
          </div>
        </div>
        <div data-pull-slot="${model.id}"></div>
      </div>`;
  }

  function mappedTo(name) {
    const overrides = ctx.getSettings().modelOverrides || {};
    const entry = Object.entries(overrides).find(([, tag]) => tag === name);
    return entry ? MODEL_BY_ID[entry[0]]?.name || entry[0] : '';
  }

  function bind() {
    $('[data-check]', root)?.addEventListener('click', async () => {
      toast('Checking Ollama…');
      await ctx.checkConnection();
      render();
    });
    $('[data-test]', root)?.addEventListener('click', async () => {
      await ctx.checkConnection();
      render();
      toast(ctx.getConnection()?.online ? 'Connected to Ollama' : 'Still no Ollama', ctx.getConnection()?.online ? 'ok' : 'error');
    });
    $('[data-open-chat]', root)?.addEventListener('click', () => ctx.navigate('chat'));
    $('[data-settings]', root)?.addEventListener('click', () => ctx.openSettings('connection'));
    $$('[data-use]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.setDefaultModel(btn.dataset.use);
        toast(`${MODEL_BY_ID[btn.dataset.use]?.name || 'Model'} is now the default`);
        ctx.navigate('chat');
      });
    });
    $$('[data-generator]', root).forEach((btn) => {
      btn.addEventListener('click', () => ctx.navigate('studio'));
    });
    $$('[data-setup]', root).forEach((btn) => {
      btn.addEventListener('click', () => ctx.openSettings('connection'));
    });
    $$('[data-pull]', root).forEach((btn) => {
      btn.addEventListener('click', () => pull(btn.dataset.pull));
    });
    $$('[data-map]', root).forEach((chip) => {
      chip.addEventListener('click', () => mapDialog(chip.dataset.map));
    });
  }

  async function pull(modelId) {
    const model = MODEL_BY_ID[modelId];
    if (!model || pulling) return;
    const tag = model.candidates?.[0];
    if (!tag) return;
    const conn = connection();
    if (!conn?.online) {
      toast('Connect Ollama first', 'error');
      return;
    }
    pulling = tag;
    const slot = $(`[data-pull-slot="${modelId}"]`, root);
    const node = document.createElement('div');
    node.className = 'pull-progress';
    node.innerHTML = `
      <div class="pull-progress__status"><span data-pull-status>starting</span><span data-pull-pct>0%</span></div>
      <div class="pull-progress__bar"><div class="pull-progress__fill" style="width:0%"></div></div>`;
    slot.appendChild(node);
    const status = $('[data-pull-status]', node);
    const pct = $('[data-pull-pct]', node);
    const fill = $('.pull-progress__fill', node);

    try {
      await ctx.ollama.pullModel(tag, {
        onProgress: ({ status: s, completed, total }) => {
          const percent = total ? Math.round((completed / total) * 100) : 0;
          if (status) status.textContent = truncate(s || 'pulling', 28);
          pct.textContent = total ? `${percent}% · ${formatBytes(completed)}` : (s || '');
          fill.style.width = `${percent}%`;
        }
      });
      toast(`${tag} pulled`);
      await ctx.checkConnection();
      pulling = null;
      render();
    } catch (err) {
      pulling = null;
      node.innerHTML = `<span style="color:var(--danger)">${escapeHtml(err.message || 'Pull failed')}</span>`;
      toast(err.message || 'Could not pull model', 'error');
    }
  }

  function mapDialog(tag) {
    const overrides = { ...(ctx.getSettings().modelOverrides || {}) };
    const current = Object.entries(overrides).find(([, v]) => v === tag)?.[0] || '';
    const node = document.createElement('div');
    node.innerHTML = `
      <div class="modal__head">
        <div>
          <h2 class="modal__title">Map this model</h2>
          <p class="modal__sub">Choose which Sage slot should use <span class="mono">${escapeHtml(tag)}</span>.</p>
        </div>
        <button class="icon-btn" type="button" data-close-dialog aria-label="Close">${icon('close')}</button>
      </div>
      <div class="modal__body stack gap-12">
        <div class="field">
          <label for="mapTarget">Sage slot</label>
          <select id="mapTarget" class="select">
            <option value="">— No mapping (use defaults) —</option>
            ${MODELS.map((m) => `<option value="${m.id}"${m.id === current ? ' selected' : ''}>${escapeHtml(m.name)} — ${escapeHtml(m.tagline)}</option>`).join('')}
          </select>
          <span class="field__hint">Models are matched by name. Mapping only changes which tag SageAI sends to Ollama.</span>
        </div>
      </div>
      <div class="modal__foot">
        <button class="btn btn--quiet" type="button" data-close-dialog>Cancel</button>
        <button class="btn btn--primary" type="button" data-save>Save mapping</button>
      </div>`;
    const close = mountDialog(node);
    $$('[data-close-dialog]', node).forEach((b) => b.addEventListener('click', close));
    $('[data-save]', node).addEventListener('click', () => {
      const target = $('#mapTarget', node).value;
      Object.keys(overrides).forEach((k) => { if (overrides[k] === tag) delete overrides[k]; });
      if (target) overrides[target] = tag;
      ctx.updateSettings({ modelOverrides: overrides });
      close();
      render();
      toast(target ? `Mapped ${tag} to ${MODEL_BY_ID[target]?.name}` : 'Mapping removed');
    });
  }

  const api = {
    mount,
    refresh() {
      if (mounted) render();
    },
    get mounted() { return mounted; }
  };

  return api;
}

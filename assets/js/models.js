/* ==========================================================================
   SageAI — models view. Inspect, map and choose the minds behind the chat.
   ========================================================================== */

import { CreateMLCEngine, prebuiltAppConfig } from 'https://esm.run/@mlc-ai/web-llm';
import {
  MODELS, GENERATORS, MODEL_BY_ID, DEFAULT_WEBLLM_MODEL, modelKindLabel
} from './config.js';
import {
  $, $$, escapeHtml, icon, toast, mountDialog
} from './util.js';

function catalogIds(conn) {
  if (Array.isArray(conn?.models) && conn.models.length) return conn.models;
  return (prebuiltAppConfig?.model_list || []).map((m) => m.model_id);
}

function resolveMlcTag(model, conn, overrides = {}) {
  if (!model) return DEFAULT_WEBLLM_MODEL;
  if (overrides && overrides[model.id]) return overrides[model.id];
  const available = new Set(catalogIds(conn));
  const candidates = [
    model.webllmModel,
    model.webllmId,
    model.mlcId,
    ...(model.candidates || []),
    DEFAULT_WEBLLM_MODEL
  ].filter(Boolean);

  for (const id of candidates) {
    if (!available.size || available.has(id)) return id;
  }
  return candidates[0] || DEFAULT_WEBLLM_MODEL;
}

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
    return ctx.getConnection?.() || {};
  }

  function glyph(model) {
    return escapeHtml(model.glyph || model.name.slice(0, 1));
  }

  function render() {
    if (!root) return;
    const conn = connection();
    const models = MODELS;
    const overrides = ctx.getSettings?.().modelOverrides || {};
    const availableIds = catalogIds(conn);
    const webgpuReady = Boolean(conn.online || conn.webgpu);

    root.innerHTML = `
      <div class="page page--narrow">
        <div class="page-head">
          <div>
            <span class="page-head__eyebrow">${icon('layers')} Model family</span>
            <h1>Small family. <em>Clear jobs.</em></h1>
            <p>Every chat model runs locally in your browser via WebLLM and WebGPU. Pick a temperament, cache what you need, and switch any time. Conversation and code have no message limits.</p>
          </div>
          <div class="page-head__actions">
            <button class="btn btn--quiet btn--sm" type="button" data-check>${icon('refresh')} Check WebGPU</button>
            <button class="btn btn--primary btn--sm" type="button" data-open-chat>${icon('chat')} Start chatting</button>
          </div>
        </div>

        <div class="conn-card">
          <span class="conn-card__icon${webgpuReady ? ' is-online' : ''}">${icon('cpu')}</span>
          <div class="conn-card__body">
            <b>${webgpuReady ? 'WebLLM / WebGPU is ready' : 'WebGPU is not available in this browser'}</b>
            <p>${webgpuReady
              ? `${escapeHtml(conn.adapterLabel || 'WebGPU Adapter')} · ${availableIds.length} MLC models available · ${conn.latency || 0} ms`
              : escapeHtml(conn.error?.message || 'Use a WebGPU-enabled browser for local inference. Chat still works in demo mode.')}</p>
          </div>
          <div class="conn-card__actions">
            <button class="btn btn--quiet btn--sm" type="button" data-test>${icon('zap')} Test</button>
            <button class="btn btn--quiet btn--sm" type="button" data-settings>${icon('settings')} Settings</button>
          </div>
        </div>

        <div class="model-page-grid">
          ${models.map((m) => tile(m, conn, overrides, webgpuReady)).join('')}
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

        <div class="section-card" style="margin-top:26px">
          <div class="section-card__head">
            <div>
              <h2>WebLLM catalog mappings</h2>
              <p>Click an MLC model ID to map it to any Sage slot. Mapped IDs are used automatically when that slot runs.</p>
            </div>
          </div>
          <div class="custom-models">
            ${availableIds.slice(0, 16).map((id) => {
              const mapped = mappedTo(id, overrides);
              return `<button class="chip${mapped ? ' chip--sage' : ''}" type="button" data-map="${escapeHtml(id)}" title="${escapeHtml(mapped ? `Mapped to ${mapped}` : 'Map this MLC model')}">
                ${icon('cpu')} <span class="mono">${escapeHtml(id)}</span>${mapped ? ` · ${escapeHtml(mapped)}` : ''}
              </button>`;
            }).join('')}
          </div>
        </div>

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

  function tile(model, conn, overrides, webgpuReady) {
    const resolvedId = resolveMlcTag(model, conn, overrides);
    const isDefault = (ctx.getSettings?.().defaultModel) === model.id;
    return `
      <div class="model-tile${webgpuReady ? ' is-installed' : ''}" data-tile="${model.id}">
        <div class="model-tile__head">
          <span class="model-tile__glyph" data-kind="${model.kind}">${glyph(model)}</span>
          ${model.status === 'soon'
            ? '<span class="badge badge--muted">Preview</span>'
            : webgpuReady
              ? '<span class="installed-dot">WebGPU Ready</span>'
              : '<span class="not-installed">Demo mode</span>'}
        </div>
        <h3>${escapeHtml(model.name)}${isDefault ? ' <span class="badge" style="vertical-align:2px">Default</span>' : ''}</h3>
        <span class="model-tile__tag">${escapeHtml(model.tagline)}</span>
        <p>${escapeHtml(model.description)}</p>
        <div class="model-tile__meta">
          <span class="chip">${escapeHtml(modelKindLabel(model.kind))}</span>
          <span class="chip">${escapeHtml(model.size || '')}</span>
          <span class="chip" title="Speed">${'●'.repeat(model.speed || 3)}${'○'.repeat(5 - (model.speed || 3))} speed</span>
          <span class="chip" title="Depth">${'●'.repeat(model.depth || 3)}${'○'.repeat(5 - (model.depth || 3))} depth</span>
        </div>
        <div class="model-tile__foot">
          <code title="${escapeHtml((model.candidates || []).join(' · '))}">${escapeHtml(resolvedId)}</code>
          <div class="row gap-4" style="margin-left:auto">
            <button class="btn btn--soft btn--sm" type="button" data-use="${model.id}">Use</button>
            ${webgpuReady
              ? `<button class="btn btn--quiet btn--sm" type="button" data-pull="${model.id}">${icon('download')} Preload</button>`
              : `<button class="btn btn--quiet btn--sm" type="button" data-setup>Setup</button>`}
          </div>
        </div>
        <div data-pull-slot="${model.id}"></div>
      </div>`;
  }

  function mappedTo(mlcId, overrides = {}) {
    const entry = Object.entries(overrides).find(([, mapped]) => mapped === mlcId);
    return entry ? MODEL_BY_ID[entry[0]]?.name || entry[0] : '';
  }

  function bind() {
    $('[data-check]', root)?.addEventListener('click', async () => {
      toast('Checking WebGPU…');
      await ctx.checkConnection?.();
      render();
    });
    $('[data-test]', root)?.addEventListener('click', async () => {
      await ctx.checkConnection?.();
      render();
      const ready = Boolean(connection().online || connection().webgpu);
      toast(ready ? 'WebLLM / WebGPU ready' : 'WebGPU not available', ready ? 'ok' : 'error');
    });
    $('[data-open-chat]', root)?.addEventListener('click', () => ctx.navigate?.('chat'));
    $('[data-settings]', root)?.addEventListener('click', () => ctx.openSettings?.('connection'));
    $$('[data-use]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.use;
        ctx.setDefaultModel?.(id);
        toast(`${MODEL_BY_ID[id]?.name || 'Model'} is now the default`);
        ctx.navigate?.('chat');
      });
    });
    $$('[data-generator]', root).forEach((btn) => {
      btn.addEventListener('click', () => ctx.navigate?.('studio'));
    });
    $$('[data-setup]', root).forEach((btn) => {
      btn.addEventListener('click', () => ctx.openSettings?.('connection'));
    });
    $$('[data-pull]', root).forEach((btn) => {
      btn.addEventListener('click', () => preloadModel(btn.dataset.pull));
    });
    $$('[data-map]', root).forEach((chip) => {
      chip.addEventListener('click', () => mapDialog(chip.dataset.map));
    });
  }

  async function preloadModel(modelId) {
    const model = MODEL_BY_ID[modelId];
    if (!model || pulling) return;
    const conn = connection();
    if (!conn.online && !conn.webgpu) {
      toast('WebGPU is not available in this browser', 'error');
      return;
    }
    const overrides = ctx.getSettings?.().modelOverrides || {};
    const mlcId = resolveMlcTag(model, conn, overrides);

    pulling = mlcId;
    const slot = $(`[data-pull-slot="${modelId}"]`, root);
    if (!slot) {
      pulling = null;
      return;
    }

    const node = document.createElement('div');
    node.className = 'pull-progress';
    node.innerHTML = `
      <div class="pull-progress__status"><span data-pull-status>initializing</span><span data-pull-pct>0%</span></div>
      <div class="pull-progress__bar"><div class="pull-progress__fill" style="width:0%"></div></div>`;
    slot.innerHTML = '';
    slot.appendChild(node);

    const statusEl = $('[data-pull-status]', node);
    const pctEl = $('[data-pull-pct]', node);
    const fillEl = $('.pull-progress__fill', node);

    try {
      await CreateMLCEngine(mlcId, {
        initProgressCallback: (report) => {
          const progress = typeof report?.progress === 'number' ? Math.round(report.progress * 100) : 0;
          if (statusEl) statusEl.textContent = report?.text || 'loading weights';
          if (pctEl) pctEl.textContent = `${progress}%`;
          if (fillEl) fillEl.style.width = `${progress}%`;
        }
      });
      toast(`${mlcId} cached for WebLLM`, 'ok');
      pulling = null;
      render();
    } catch (err) {
      pulling = null;
      node.innerHTML = `<span style="color:var(--danger)">${escapeHtml(err?.message || 'Could not load model')}</span>`;
      toast(err?.message || 'Could not load WebLLM model', 'error');
    }
  }

  function mapDialog(mlcId) {
    const overrides = { ...(ctx.getSettings?.().modelOverrides || {}) };
    const current = Object.entries(overrides).find(([, v]) => v === mlcId)?.[0] || '';
    const node = document.createElement('div');
    node.innerHTML = `
      <div class="modal__head">
        <div>
          <h2 class="modal__title">Map MLC model</h2>
          <p class="modal__sub">Choose which Sage slot should use <span class="mono">${escapeHtml(mlcId)}</span>.</p>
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
          <span class="field__hint">Mapping changes which WebLLM model ID runs when that Sage slot is selected.</span>
        </div>
      </div>
      <div class="modal__foot">
        <button class="btn btn--quiet" type="button" data-close-dialog>Cancel</button>
        <button class="btn btn--primary" type="button" data-save>Save mapping</button>
      </div>`;
    const close = mountDialog(node);
    $$('[data-close-dialog]', node).forEach((b) => b.addEventListener('click', close));
    $('[data-save]', node)?.addEventListener('click', () => {
      const target = $('#mapTarget', node)?.value || '';
      Object.keys(overrides).forEach((k) => { if (overrides[k] === mlcId) delete overrides[k]; });
      if (target) overrides[target] = mlcId;
      ctx.updateSettings?.({ modelOverrides: overrides });
      close();
      render();
      toast(target ? `Mapped ${mlcId} to ${MODEL_BY_ID[target]?.name}` : 'Mapping removed');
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

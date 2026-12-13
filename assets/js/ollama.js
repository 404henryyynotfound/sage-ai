/* ==========================================================================
   SageAI — Ollama client. Browser → your machine, nothing in between.
   ========================================================================== */

import { DEFAULT_ENDPOINT } from './config.js';

export class OllamaError extends Error {
  constructor(message, code = 'error', detail = '') {
    super(message);
    this.name = 'OllamaError';
    this.code = code;
    this.detail = detail;
  }
}

export function normalizeEndpoint(value) {
  let url = String(value || '').trim();
  if (!url) return DEFAULT_ENDPOINT;
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  return url.replace(/\/+$/, '');
}

function withTimeout(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

export class OllamaClient {
  constructor(endpoint, apiKey = '') {
    this.endpoint = normalizeEndpoint(endpoint);
    this.apiKey = apiKey || '';
  }

  setConfig(endpoint, apiKey = '') {
    this.endpoint = normalizeEndpoint(endpoint);
    this.apiKey = apiKey || '';
  }

  headers(extra = {}) {
    const headers = { 'Content-Type': 'application/json', ...extra };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    return headers;
  }

  async #request(path, options = {}, timeout = 8000) {
    const { signal, clear } = withTimeout(timeout);
    const merged = { ...options, signal: options.signal || signal };
    try {
      return await fetch(`${this.endpoint}${path}`, merged);
    } catch (err) {
      if (err.name === 'AbortError') {
        if (options.signal?.aborted) throw err;
        throw new OllamaError(`Ollama did not answer at ${this.endpoint}. Is it running?`, 'timeout');
      }
      throw new OllamaError(
        `Can't reach Ollama at ${this.endpoint}. Start it with “ollama serve”, then allow this origin with OLLAMA_ORIGINS.`,
        'offline'
      );
    } finally {
      clear();
    }
  }

  async listModels() {
    const res = await this.#request('/api/tags', { method: 'GET' }, 7000);
    if (!res.ok) {
      if (res.status === 403) throw new OllamaError('Ollama refused this origin. Restart it with OLLAMA_ORIGINS=https://sage-ai.surge.sh.', 'cors');
      throw new OllamaError(`Ollama returned ${res.status}.`, 'http', String(res.status));
    }
    const data = await res.json();
    return Array.isArray(data.models) ? data.models : [];
  }

  async ping() {
    const started = performance.now();
    const models = await this.listModels();
    return { ok: true, latency: Math.round(performance.now() - started), models };
  }

  async chat({ model, messages, temperature = 0.7, numCtx = 8192, signal, onToken, onDone }) {
    const res = await this.#request('/api/chat', {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        options: { temperature, num_ctx: numCtx }
      }),
      signal
    }, 30000);

    if (!res.ok) {
      let detail = '';
      try { detail = (await res.json()).error || ''; } catch (_) { detail = await res.text().catch(() => ''); }
      if (res.status === 404 || /not found|no such model/i.test(detail)) {
        throw new OllamaError(`The model “${model}” isn't installed yet.`, 'missing-model', detail);
      }
      throw new OllamaError(detail || `Ollama returned ${res.status}.`, 'http', String(res.status));
    }
    if (!res.body) throw new OllamaError('Ollama sent no response body.', 'empty');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let full = '';
    let doneReason = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        let frame;
        try { frame = JSON.parse(line); } catch (_) { continue; }
        if (frame.error) throw new OllamaError(frame.error, 'stream', frame.error);
        const token = frame.message?.content || '';
        if (token) {
          full += token;
          onToken?.(token, full);
        }
        if (frame.done) doneReason = frame.done_reason || 'stop';
      }
    }

    onDone?.({ text: full, doneReason });
    return { text: full, doneReason };
  }

  async pullModel(model, { onProgress, signal } = {}) {
    const res = await this.#request('/api/pull', {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ model, stream: true }),
      signal
    }, 30000);

    if (!res.ok) {
      let detail = '';
      try { detail = (await res.json()).error || ''; } catch (_) {}
      throw new OllamaError(detail || `Could not pull ${model}.`, 'pull');
    }
    if (!res.body) throw new OllamaError('No progress stream from Ollama.', 'empty');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        let frame;
        try { frame = JSON.parse(line); } catch (_) { continue; }
        if (frame.error) throw new OllamaError(frame.error, 'pull');
        onProgress?.({
          status: frame.status || '',
          completed: frame.completed || 0,
          total: frame.total || 0
        });
      }
    }
    return true;
  }
}

/* ---------- model resolution -------------------------------------------- */

export function installedNames(models) {
  return (models || []).map((m) => m.name).filter(Boolean);
}

export function resolveModel(catalogModel, installed = [], overrides = {}) {
  if (!catalogModel) return '';
  const override = overrides?.[catalogModel.id];
  if (override) return override;
  const names = installed.map((n) => n.toLowerCase());
  for (const candidate of catalogModel.candidates || []) {
    const idx = names.indexOf(candidate.toLowerCase());
    if (idx >= 0) return installed[idx];
  }
  // Match a candidate's base name even if the tag differs (e.g. qwen2.5:7b-instruct).
  for (const candidate of catalogModel.candidates || []) {
    const base = candidate.split(':')[0].toLowerCase();
    const idx = names.findIndex((n) => n === base || n.startsWith(`${base}:`));
    if (idx >= 0) return installed[idx];
  }
  return catalogModel.candidates?.[0] || '';
}

export function hasInstalled(catalogModel, installed = []) {
  if (!catalogModel) return false;
  return (catalogModel.candidates || []).some((candidate) => {
    const base = candidate.split(':')[0].toLowerCase();
    return installed.some((name) => {
      const n = name.toLowerCase();
      return n === candidate.toLowerCase() || n === base || n.startsWith(`${base}:`);
    });
  });
}

export function unmappedModels(models, catalog, overrides = {}) {
  const known = new Set();
  catalog.forEach((m) => {
    if (overrides?.[m.id]) known.add(overrides[m.id].toLowerCase());
    (m.candidates || []).forEach((c) => known.add(c.toLowerCase().split(':')[0]));
  });
  return installedNames(models).filter((name) => {
    const n = name.toLowerCase();
    return !known.has(n) && !known.has(n.split(':')[0]);
  });
}

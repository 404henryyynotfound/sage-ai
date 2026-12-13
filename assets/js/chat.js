/* ==========================================================================
   SageAI — conversation view.
   Handles composer, streaming (WebLLM or demo), message rendering and the
   per-conversation model / persona.
   ========================================================================== */

import { CreateMLCEngine } from 'https://esm.run/@mlc-ai/web-llm';
import {
  MODELS, MODEL_BY_ID, SUGGESTIONS
} from './config.js';
import { renderMarkdown, toPlainText } from './markdown.js';
import { streamDemo } from './demo.js';
import {
  $, escapeHtml, icon, toast, copyText, uid, greeting, truncate, fileToDataUrl,
  estimateTokens, mountDialog
} from './util.js';
import { closePopover } from './popover.js';
import {
  createChat, saveChat, getChat, titleFromPrompt
} from './store.js';

const SPEEDS = { natural: 1, brisk: 0.55, slow: 1.7 };
const DEFAULT_WEBLLM_MODEL_ID = 'Llama-3.2-1B-Instruct-q4f32_1-MLC';

let sharedEngine = null;
let loadedModelId = null;

async function getWebLLMEngine(modelId, onProgress) {
  if (typeof navigator === 'undefined' || !navigator.gpu) {
    throw new Error('WebGPU is not supported in this browser.');
  }
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) {
    throw new Error('No WebGPU adapter available.');
  }

  try {
    if (!sharedEngine) {
      sharedEngine = await CreateMLCEngine(modelId, {
        initProgressCallback: (report) => {
          if (typeof onProgress === 'function') onProgress(report);
        },
      });
      loadedModelId = modelId;
      return sharedEngine;
    }

    if (loadedModelId !== modelId) {
      if (typeof onProgress === 'function' && typeof sharedEngine.setInitProgressCallback === 'function') {
        sharedEngine.setInitProgressCallback((report) => onProgress(report));
      }
      if (typeof sharedEngine.reload === 'function') {
        await sharedEngine.reload(modelId);
        loadedModelId = modelId;
      } else {
        sharedEngine = await CreateMLCEngine(modelId, {
          initProgressCallback: (report) => {
            if (typeof onProgress === 'function') onProgress(report);
          },
        });
        loadedModelId = modelId;
      }
    }

    return sharedEngine;
  } catch (err) {
    sharedEngine = null;
    loadedModelId = null;
    throw err;
  }
}

export class ChatView {
  constructor(ctx) {
    this.ctx = ctx;
    this.chat = null;
    this.busy = false;
    this.aborted = false;
    this.attachments = [];
    this.mounted = false;
    this._pickerCleanup = null;
  }

  /* ---------- lifecycle ------------------------------------------------- */

  mount() {
    if (this.mounted) {
      this.renderEmpty();
      this.updateChrome();
      this.updateJump();
      return;
    }
    this.mounted = true;

    this.scrollEl = $('[data-chat-scroll]');
    this.emptyEl = $('[data-chat-empty]');
    this.messagesEl = $('[data-messages]');
    this.anchorEl = $('[data-chat-anchor]');
    this.composerEl = $('[data-composer]');
    this.inputEl = $('[data-composer-input]');
    this.sendBtn = $('[data-send]');
    this.tokenHint = $('[data-token-hint]');
    this.attachmentsEl = $('[data-attachments]');
    this.fileInput = $('[data-file-input]');
    this.jumpBtn = $('[data-jump-bottom]');

    this.bindComposer();
    this.bindActions();
    this.renderEmpty();
    this.updateChrome();
    this.autoGrow();
    this.updateJump();
  }

  bindComposer() {
    const input = this.inputEl;
    if (!input) return;

    input.addEventListener('input', () => {
      this.autoGrow();
      this.updateTokenHint();
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !e.altKey) {
        if (window.matchMedia('(pointer: coarse)').matches) return;
        e.preventDefault();
        if (this.busy) this.stop();
        else this.send();
      }
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (this.busy) this.stop();
        else this.send();
      }
    });

    input.addEventListener('paste', (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      const images = items.filter((i) => i.type.startsWith('image/'));
      if (images.length) {
        e.preventDefault();
        images.forEach((item) => {
          const file = item.getAsFile();
          if (file) this.addAttachment(file);
        });
      }
    });

    this.sendBtn?.addEventListener('click', () => {
      if (this.busy) this.stop();
      else this.send();
    });

    $('[data-attach]')?.addEventListener('click', () => this.fileInput?.click());
    this.fileInput?.addEventListener('change', (e) => {
      Array.from(e.target.files || []).forEach((f) => this.addAttachment(f));
      e.target.value = '';
    });

    this.attachmentsEl?.addEventListener('click', (e) => {
      const rm = e.target.closest('[data-remove-attachment]');
      if (!rm) return;
      const idx = Number(rm.dataset.removeAttachment);
      this.attachments.splice(idx, 1);
      this.renderAttachments();
    });

    $('[data-model-picker]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openModelPicker(e.currentTarget);
    });
    $('[data-persona]')?.addEventListener('click', () => this.openPersona());
    $('[data-mic]')?.addEventListener('click', () => this.toggleVoice());
    $('[data-quick-fill]')?.addEventListener('click', () => this.send());
    this.jumpBtn?.addEventListener('click', () => this.scrollToBottom(true));
  }

  bindActions() {
    this.emptyEl?.addEventListener('click', (e) => {
      const sug = e.target.closest('[data-suggestion]');
      if (sug) {
        const item = SUGGESTIONS.find((s) => s.id === sug.dataset.suggestion);
        if (!item) return;
        if (item.studio) {
          this.ctx.navigate('studio', { prompt: item.prompt, style: item.style });
          return;
        }
        if (item.model) this.setModel(item.model, { silent: true });
        this.send(item.prompt);
        return;
      }
      if (e.target.closest('[data-empty-connect]')) this.ctx.openSettings('connection');
      const changeBtn = e.target.closest('[data-empty-model]');
      if (changeBtn) {
        e.stopPropagation();
        this.openModelPicker(changeBtn);
        return;
      }
      if (e.target.closest('[data-empty-studio]')) this.ctx.navigate('studio');
    });

    this.messagesEl?.addEventListener('click', (e) => {
      const action = e.target.closest('[data-msg-action]');
      const node = e.target.closest('.msg');
      if (!node || !action) return;
      const msg = this.findMessage(node.dataset.msgId);
      if (!msg) return;
      const kind = action.dataset.msgAction;

      if (kind === 'copy') {
        copyText(msg.content).then((ok) => toast(ok ? 'Copied to clipboard' : 'Could not copy'));
        const prevHtml = action.innerHTML;
        action.innerHTML = `${icon('check')} Copied`;
        action.classList.add('is-done');
        setTimeout(() => {
          action.innerHTML = prevHtml;
          action.classList.remove('is-done');
        }, 1500);
      }
      if (kind === 'retry') this.regenerate(msg.id);
      if (kind === 'settings') this.ctx.openSettings('connection');
      if (kind === 'models') this.ctx.navigate('models');
      if (kind === 'edit') this.editMessage(msg.id);
      if (kind === 'speak') this.speak(msg.content, action);
      if (kind === 'delete') this.deleteMessage(msg.id);
    });

    this.scrollEl?.addEventListener('scroll', () => this.updateJump(), { passive: true });
  }

  /* ---------- conversation state ---------------------------------------- */

  get settings() {
    return this.ctx.getSettings();
  }

  get user() {
    return this.ctx.getUser();
  }

  get model() {
    return MODEL_BY_ID[this.chat?.model] || MODEL_BY_ID[this.settings.defaultModel] || MODELS[1] || MODELS[0];
  }

  resolveWebLLMModelId(modelObj) {
    if (this.ctx.webllm?.resolveModelId) {
      return this.ctx.webllm.resolveModelId(modelObj);
    }
    const overrides = this.settings?.modelOverrides || {};
    if (modelObj?.id && overrides[modelObj.id]) return overrides[modelObj.id];
    return modelObj?.webllmModel || modelObj?.webllmId || modelObj?.mlcId || modelObj?.id || DEFAULT_WEBLLM_MODEL_ID;
  }

  ensureChat(overrides = {}) {
    if (this.chat) return this.chat;
    this.chat = createChat({ model: this.settings.defaultModel });
    Object.assign(this.chat, overrides);
    this.ctx.setActiveChat(this.chat.id);
    return this.chat;
  }

  newChat({ model, focus = true, prompt = null } = {}) {
    if (this.busy) this.stop();
    this.chat = createChat({ model: model || this.settings.defaultModel });
    this.ctx.setActiveChat(null);
    this.attachments = [];
    this.renderAttachments();
    if (this.messagesEl) this.messagesEl.innerHTML = '';
    if (this.inputEl) {
      this.inputEl.value = '';
      this.autoGrow();
      this.updateTokenHint();
    }
    this.renderEmpty();
    this.updateChrome();
    this.ctx.onChatsChanged();
    if (prompt) this.send(prompt);
    else if (focus) this.inputEl?.focus();
    return this.chat;
  }

  openChat(id) {
    if (this.busy) this.stop();
    const chat = getChat(id);
    if (!chat) return;
    this.chat = chat;
    this.ctx.setActiveChat(chat.id);
    this.attachments = [];
    this.renderAttachments();
    this.renderChat();
    this.updateChrome();
    this.ctx.onChatsChanged();
    this.scrollToBottom(true);
    if (window.matchMedia('(max-width: 900px)').matches) this.ctx.closeSidebar?.();
  }

  clearActive() {
    this.chat = null;
    this.ctx.setActiveChat(null);
    if (this.messagesEl) this.messagesEl.innerHTML = '';
    this.renderEmpty();
    this.updateChrome();
  }

  findMessage(id) {
    return this.chat?.messages.find((m) => m.id === id) || null;
  }

  setModel(id, { silent = false } = {}) {
    const model = MODEL_BY_ID[id];
    if (!model) return;
    if (model.kind === 'image' || model.kind === 'video') {
      this.ctx.navigate('studio');
      return;
    }
    if (this.busy) {
      this.stop();
    }
    const chat = this.ensureChat();
    chat.model = id;
    saveChat(chat);
    this.ctx.setDefaultModel?.(id);
    this.updateChrome();
    if (!silent) toast(`${model.name} selected`, 'ok');
    this.ctx.onChatsChanged();
    this.renderEmpty();
  }

  updateChrome() {
    const model = this.model;
    const name = $('[data-model-name]');
    if (name) name.textContent = model?.short || model?.name || 'Sage';
    const crumb = $('[data-crumb-chat]');
    if (crumb) crumb.textContent = this.chat?.title || 'New conversation';
    const personaNote = $('[data-persona-note]');
    if (personaNote) {
      const custom = Boolean(this.chat?.systemPrompt || this.chat?.temperature != null);
      personaNote.textContent = custom ? 'Custom' : '';
    }
    this.renderEmpty();
  }

  applySettings() {
    this.updateChrome();
  }

  /* ---------- model picker popover -------------------------------------- */

  specialtyLabel(model) {
    if (model?.tagline) return model.tagline;
    const byId = {
      'sage-neo-1a': 'Fast everyday replies & small questions',
      'sage-oak-1': 'Balanced planning, writing & decisions',
      'sage-spruce-3': 'Deep multi-step reasoning & trade-offs',
      'sage-code-1': 'Writing, debugging & code review',
      'sage-vision-1': 'Reading images, UI & visual details',
      'sage-draft-1': 'Essays, emails & long-form voice',
      'sage-swift-1': 'Quick lookups & minimal footprint',
      'sage-deep-1': 'Step-by-step proofs & hard puzzles'
    };
    return byId[model?.id] || model?.description || 'Local browser model';
  }

  closeModelPicker() {
    if (typeof this._pickerCleanup === 'function') {
      this._pickerCleanup();
      this._pickerCleanup = null;
    }
    document.querySelectorAll('[data-sage-model-popover]').forEach((el) => el.remove());
  }

  openModelPicker(anchor) {
    if (!anchor) return;
    this.closeModelPicker();
    try { closePopover(); } catch (_) {}

    const currentModel = this.model;
    const chatModels = MODELS.filter((m) => m.kind !== 'image' && m.kind !== 'video');

    const pop = document.createElement('div');
    pop.className = 'popover popover--wide';
    pop.setAttribute('data-sage-model-popover', 'true');
    pop.setAttribute('role', 'listbox');
    pop.setAttribute('aria-label', 'Select model');

    pop.innerHTML = `
      <div class="popover__label">What each model is best at</div>
      <div class="popover__scroll">
        ${chatModels.map((m) => {
          const active = m.id === currentModel?.id;
          const specialty = this.specialtyLabel(m);
          return `
            <button
              type="button"
              class="popover__item${active ? ' is-active' : ''}"
              data-pick-model="${escapeHtml(m.id)}"
            >
              <span>
                <b>${escapeHtml(m.name)}</b>
                <small>${escapeHtml(specialty)}</small>
              </span>
              ${active ? `<span class="popover__check">${icon('check')}</span>` : `<span class="popover__meta">${escapeHtml(m.short || '')}</span>`}
            </button>`;
        }).join('')}
      </div>
      <div class="popover__divider"></div>
      <button type="button" class="popover__item" data-open-models-view>
        <b>Browse all models & mappings…</b>
      </button>`;

    document.body.appendChild(pop);

    const rect = anchor.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const pad = 10;
    let left = rect.left;
    if (left + popRect.width > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - popRect.width - pad);
    }
    let top = rect.top - popRect.height - 8;
    if (top < pad) {
      top = Math.min(window.innerHeight - popRect.height - pad, rect.bottom + 8);
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;

    const onClickInside = (e) => {
      const picked = e.target.closest('[data-pick-model]');
      if (picked) {
        const modelId = picked.getAttribute('data-pick-model');
        this.closeModelPicker();
        this.setModel(modelId);
        return;
      }
      if (e.target.closest('[data-open-models-view]')) {
        this.closeModelPicker();
        this.ctx.navigate?.('models');
      }
    };

    const onDocClick = (e) => {
      if (!pop.contains(e.target) && !anchor.contains(e.target)) {
        this.closeModelPicker();
      }
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        this.closeModelPicker();
      }
    };

    pop.addEventListener('click', onClickInside);
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);

    this._pickerCleanup = () => {
      pop.removeEventListener('click', onClickInside);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
      pop.remove();
    };
  }

  /* ---------- empty state ----------------------------------------------- */

  renderEmpty() {
    if (!this.emptyEl) return;
    const hasMessages = Boolean(this.chat?.messages?.length);
    this.emptyEl.hidden = hasMessages;
    if (hasMessages) return;

    const user = this.user;
    const firstName = user?.name ? user.name.split(/\s+/)[0] : '';
    const model = this.model;
    const conn = this.ctx.getConnection?.();
    const hasWebGpu = conn ? Boolean(conn.online || conn.webgpu) : (typeof navigator !== 'undefined' && Boolean(navigator.gpu));
    const showDemo = !hasWebGpu && this.settings.demoFallback !== false;
    const suggestions = SUGGESTIONS.map((s) => `
      <button class="suggestion" type="button" data-suggestion="${s.id}">
        <span class="suggestion__top"><span class="suggestion__glyph">${escapeHtml(s.glyph)}</span><b>${escapeHtml(s.title)}</b></span>
        <span>${escapeHtml(s.prompt)}</span>
      </button>`).join('');

    this.emptyEl.innerHTML = `
      <div class="welcome">
        <img class="welcome__mark" src="assets/img/logo-mark.svg" alt="" width="46" height="46">
        <h1>${escapeHtml(greeting())}${firstName ? `, ${escapeHtml(firstName)}` : ''}.<br><em>All you need is a what if.</em></h1>
        <p>Ask anything — a decision, a paragraph, a stubborn bug. Conversation and code are unlimited, and nothing you write here leaves this device.</p>
        <div class="welcome__model">
          <span>Speaking as <b>${escapeHtml(model?.name || 'Sage Oak 1')}</b></span>
          <button type="button" data-empty-model>Change</button>
        </div>
        ${showDemo ? `
        <div class="demo-banner">
          ${icon('alert')}
          <span><b>Demo mode.</b> WebGPU isn't available here, so answers are a local rehearsal. Use a WebGPU browser for in-browser WebLLM inference.</span>
          <button type="button" data-empty-connect>Settings</button>
        </div>` : ''}
      </div>
      <div class="suggestion-grid">${suggestions}</div>
      <div class="empty-foot">
        <span>${icon('leaf')} No message limits</span>
        <span>${icon('lock')} Private by default</span>
        <span>${icon('cpu')} Runs in your browser</span>
        <span>${icon('image')} <button type="button" class="linklike" data-empty-studio>Or grow an image</button></span>
      </div>`;
  }

  /* ---------- rendering & streaming ------------------------------------- */

  renderChat() {
    if (!this.messagesEl) return;
    this.messagesEl.innerHTML = '';
    const messages = this.chat?.messages || [];
    this.renderEmpty();
    messages.forEach((m) => this.appendMessage(m));
    this.updateChrome();
    this.updateJump();
  }

  messageHead(msg) {
    const model = MODEL_BY_ID[msg.model] || this.model;
    if (msg.role === 'user') {
      const user = this.user;
      return `<div class="msg__head"><span class="msg__name">${escapeHtml(user?.name || 'You')}</span></div>`;
    }
    return `<div class="msg__head">
      <span class="msg__name">${escapeHtml(model?.name || 'SageAI')}</span>
      <span class="msg__tag">${msg.demo ? 'demo' : escapeHtml(model?.short || '')}</span>
      ${msg.demo ? '<span class="msg__badge">Demo</span>' : ''}
      ${msg.stopped ? '<span class="msg__tag">stopped</span>' : ''}
    </div>`;
  }

  appendMessage(msg) {
    if (!this.messagesEl) return null;
    const node = document.createElement('article');
    node.className = `msg msg--${msg.role}`;
    node.dataset.msgId = msg.id;
    node.setAttribute('aria-label', msg.role === 'user' ? 'Your message' : 'SageAI reply');

    if (msg.role === 'user') {
      const images = (msg.images || []).map((src) => `<img class="msg__image" src="${src}" alt="Attached image">`).join('');
      node.innerHTML = `
        <div class="msg__body">
          ${images ? `<div class="msg__images">${images}</div>` : ''}
          <div class="msg__bubble">${escapeHtml(msg.content)}</div>
          <div class="msg__actions">
            <button class="icon-btn icon-btn--sm" type="button" data-msg-action="copy" aria-label="Copy message" title="Copy">${icon('copy')}</button>
            <button class="icon-btn icon-btn--sm" type="button" data-msg-action="edit" aria-label="Edit and resend" title="Edit">${icon('edit')}</button>
          </div>
        </div>`;
    } else {
      node.innerHTML = `
        <div class="msg__avatar"><img src="assets/img/logo-mark.svg" alt="" width="27" height="27"></div>
        <div class="msg__body">
          ${this.messageHead(msg)}
          <div class="msg__content" data-msg-content>${msg.content ? renderMarkdown(msg.content) : '<span class="msg__thinking"><i class="think-dot"></i><i class="think-dot"></i><i class="think-dot"></i></span>'}</div>
          ${msg.error ? this.errorHtml(msg.error) : ''}
          <div class="msg__actions">
            <button class="icon-btn icon-btn--sm" type="button" data-msg-action="copy" aria-label="Copy reply" title="Copy">${icon('copy')}</button>
            <button class="icon-btn icon-btn--sm" type="button" data-msg-action="retry" aria-label="Regenerate reply" title="Regenerate">${icon('refresh')}</button>
            <button class="icon-btn icon-btn--sm" type="button" data-msg-action="speak" aria-label="Read aloud" title="Read aloud">${icon('volume')}</button>
          </div>
        </div>`;
    }
    this.messagesEl.appendChild(node);
    return node;
  }

  updateMessageNode(msg) {
    const node = this.messagesEl?.querySelector(`[data-msg-id="${msg.id}"]`);
    if (!node) return;
    const contentEl = node.querySelector('[data-msg-content]');
    if (contentEl) {
      contentEl.innerHTML = msg.content
        ? renderMarkdown(msg.content)
        : '<span class="msg__thinking"><i class="think-dot"></i><i class="think-dot"></i><i class="think-dot"></i></span>';
    }
  }

  errorHtml(error) {
    const detail = error.detail ? `<p style="opacity:.8;margin-top:2px">${escapeHtml(truncate(error.detail, 200))}</p>` : '';
    return `<div class="msg__error">
      ${icon('alert')}
      <div>
        <b>${escapeHtml(error.title || 'WebLLM error')}</b>
        ${detail}
      </div>
    </div>`;
  }

  async send(overrideText = null) {
    if (this.busy) return;
    this.closeModelPicker();
    const raw = overrideText != null ? String(overrideText) : (this.inputEl?.value || '');
    const text = raw.trim();
    if (!text && !this.attachments.length) return;

    const chat = this.ensureChat();
    if (!chat.title) {
      chat.title = titleFromPrompt(text || 'New conversation');
    }

    const userMsg = {
      id: uid(),
      role: 'user',
      content: text,
      images: this.attachments.map((a) => a.dataUrl).filter(Boolean),
    };
    chat.messages.push(userMsg);
    this.appendMessage(userMsg);

    this.attachments = [];
    this.renderAttachments();
    if (overrideText == null && this.inputEl) {
      this.inputEl.value = '';
      this.autoGrow();
      this.updateTokenHint();
    }
    this.renderEmpty();
    this.updateChrome();
    saveChat(chat);
    this.ctx.onChatsChanged();

    await this.generateReply(chat);
  }

  async generateReply(chat) {
    this.busy = true;
    this.aborted = false;
    this.setSendState(true);

    const activeModel = this.model;
    const assistantMsg = {
      id: uid(),
      role: 'assistant',
      model: activeModel?.id,
      content: '',
      demo: false,
      stopped: false,
    };
    chat.messages.push(assistantMsg);
    this.appendMessage(assistantMsg);
    this.scrollToBottom(true);

    const messages = [];
    const sysPrompt = chat.systemPrompt || this.settings.systemPrompt;
    if (sysPrompt) {
      messages.push({ role: 'system', content: sysPrompt });
    }
    for (const m of chat.messages) {
      if (m.id === assistantMsg.id) continue;
      if (m.role === 'user' || m.role === 'assistant') {
        messages.push({ role: m.role, content: m.content || '' });
      }
    }

    try {
      const targetModelId = this.resolveWebLLMModelId(activeModel);
      const engine = await getWebLLMEngine(targetModelId, (report) => {
        if (!assistantMsg.content && report?.text) {
          const el = this.messagesEl?.querySelector(`[data-msg-id="${assistantMsg.id}"] [data-msg-content]`);
          if (el) el.innerHTML = `<span style="opacity:.75;font-size:.9em">${escapeHtml(report.text)}</span>`;
        }
      });

      const chunks = await engine.chat.completions.create({
        messages,
        temperature: chat.temperature ?? this.settings.temperature ?? 0.7,
        max_tokens: chat.maxTokens ?? this.settings.maxTokens ?? 2048,
        stream: true,
      });

      for await (const chunk of chunks) {
        if (this.aborted) {
          assistantMsg.stopped = true;
          break;
        }
        const delta = chunk.choices?.[0]?.delta?.content || '';
        if (delta) {
          assistantMsg.content += delta;
          this.updateMessageNode(assistantMsg);
          this.scrollToBottom();
        }
      }
    } catch (err) {
      if (!this.aborted && this.settings.demoFallback !== false && typeof streamDemo === 'function') {
        assistantMsg.demo = true;
        await streamDemo({
          prompt: messages[messages.length - 1]?.content || '',
          speed: SPEEDS[this.settings.streamSpeed || this.settings.speed] || 1,
          onToken: (token) => {
            if (this.aborted) return;
            assistantMsg.content += token;
            this.updateMessageNode(assistantMsg);
            this.scrollToBottom();
          },
        });
      } else if (!this.aborted) {
        assistantMsg.error = {
          title: 'Could not run WebLLM',
          detail: err?.message || String(err),
        };
        const node = this.messagesEl?.querySelector(`[data-msg-id="${assistantMsg.id}"] .msg__body`);
        if (node && !node.querySelector('.msg__error')) {
          node.insertAdjacentHTML('beforeend', this.errorHtml(assistantMsg.error));
        }
      }
    } finally {
      this.busy = false;
      this.setSendState(false);
      this.updateMessageNode(assistantMsg);
      saveChat(chat);
      this.ctx.onChatsChanged();
      this.updateJump();
    }
  }

  stop() {
    this.aborted = true;
    this.busy = false;
    this.setSendState(false);
  }

  setSendState(isBusy) {
    this.composerEl?.classList.toggle('is-busy', Boolean(isBusy));
    if (!this.sendBtn) return;
    this.sendBtn.setAttribute('aria-label', isBusy ? 'Stop generating' : 'Send message');
    this.sendBtn.title = isBusy ? 'Stop' : 'Send';
  }

  autoGrow() {
    if (!this.inputEl) return;
    this.inputEl.style.height = 'auto';
    this.inputEl.style.height = `${Math.min(this.inputEl.scrollHeight, 190)}px`;
  }

  updateTokenHint() {
    if (!this.tokenHint || !this.inputEl) return;
    const count = estimateTokens(this.inputEl.value || '');
    this.tokenHint.textContent = count ? `~${count} tok` : '';
  }

  async addAttachment(file) {
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    this.attachments.push({ id: uid(), name: file.name, dataUrl });
    this.renderAttachments();
  }

  renderAttachments() {
    if (!this.attachmentsEl) return;
    this.attachmentsEl.innerHTML = this.attachments.map((a, idx) => `
      <span class="attachment" title="${escapeHtml(a.name || 'Image')}">
        <img src="${a.dataUrl}" alt="${escapeHtml(a.name || 'Attachment')}">
        <button type="button" data-remove-attachment="${idx}" aria-label="Remove attachment">×</button>
      </span>`).join('');
  }

  scrollToBottom(force = false) {
    if (!this.scrollEl) return;
    const nearBottom = this.scrollEl.scrollHeight - this.scrollEl.scrollTop - this.scrollEl.clientHeight < 140;
    if (force || nearBottom) {
      this.scrollEl.scrollTop = this.scrollEl.scrollHeight;
    }
    this.updateJump();
  }

  updateJump() {
    if (!this.jumpBtn || !this.scrollEl) return;
    const distance = this.scrollEl.scrollHeight - this.scrollEl.scrollTop - this.scrollEl.clientHeight;
    this.jumpBtn.classList.toggle('is-visible', distance > 180);
  }

  openPersona() {
    const chat = this.ensureChat();
    mountDialog({
      title: 'Conversation persona',
      body: `<label class="field"><span>System prompt</span><textarea data-persona-prompt rows="4">${escapeHtml(chat.systemPrompt || '')}</textarea></label>`,
      onConfirm: (dialog) => {
        chat.systemPrompt = dialog.querySelector('[data-persona-prompt]')?.value?.trim() || '';
        saveChat(chat);
        this.updateChrome();
        toast('Persona updated');
      },
    });
  }

  regenerate(msgId) {
    if (!this.chat || this.busy) return;
    const idx = this.chat.messages.findIndex((m) => m.id === msgId);
    if (idx === -1) return;
    this.chat.messages = this.chat.messages.slice(0, idx);
    this.renderChat();
    saveChat(this.chat);
    this.generateReply(this.chat);
  }

  editMessage(msgId) {
    const msg = this.findMessage(msgId);
    if (!msg || !this.inputEl) return;
    this.inputEl.value = msg.content || '';
    this.autoGrow();
    this.updateTokenHint();
    this.inputEl.focus();
  }

  deleteMessage(msgId) {
    if (!this.chat) return;
    this.chat.messages = this.chat.messages.filter((m) => m.id !== msgId);
    this.renderChat();
    saveChat(this.chat);
  }

  speak(text, btn) {
    if (!('speechSynthesis' in window)) {
      toast('Text-to-speech is not supported in this browser');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(toPlainText(text || ''));
    if (btn) btn.classList.add('is-active');
    utter.onend = () => btn?.classList.remove('is-active');
    utter.onerror = () => btn?.classList.remove('is-active');
    window.speechSynthesis.speak(utter);
  }

  toggleVoice() {
    toast('Voice input is not configured in this build');
  }
}

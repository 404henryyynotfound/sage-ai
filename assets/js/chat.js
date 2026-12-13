/* ==========================================================================
   SageAI — conversation view.
   Handles composer, streaming (Ollama or demo), message rendering and the
   per-conversation model / persona.
   ========================================================================== */

import {
  MODELS, MODEL_BY_ID, SUGGESTIONS, GENERATORS, QUICK_PROMPTS, LIMITS
} from './config.js';
import { renderMarkdown, toPlainText } from './markdown.js';
import { streamDemo } from './demo.js';
import { resolveModel, hasInstalled, OllamaError } from './ollama.js';
import {
  $, $$, escapeHtml, icon, toast, copyText, uid, greeting, titleCase,
  estimateTokens, truncate, fileToDataUrl, mountDialog, prefersReducedMotion,
  scrollMonth
} from './util.js';
import { openPopover, closePopover } from './popover.js';
import {
  createChat, saveChat, getChat, deleteChat, listChats, titleFromPrompt
} from './store.js';
import { usageSnapshot, consume, canGenerate } from './quota.js';

const SPEEDS = { natural: 1, brisk: 0.55, slow: 1.7 };

export class ChatView {
  constructor(ctx) {
    this.ctx = ctx;
    this.chat = null;
    this.busy = false;
    this.controller = null;
    this.attachments = [];
    this.pendingRender = 0;
    this.saveTimer = 0;
    this.mounted = false;
  }

  /* ---------- lifecycle ------------------------------------------------- */

  mount() {
    if (this.mounted) return;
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

    this.bindComposer();
    this.bindActions();
    this.renderEmpty();
    this.autoGrow();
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
        // On touch keyboards Enter should insert a newline.
        if (window.matchMedia('(pointer: coarse)').matches) return;
        e.preventDefault();
        this.send();
      }
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        this.send();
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

    $('[data-model-picker]')?.addEventListener('click', (e) => this.openModelPicker(e.currentTarget));
    $('[data-persona]')?.addEventListener('click', () => this.openPersona());
    $('[data-mic]')?.addEventListener('click', () => this.toggleVoice());
    $('[data-quick-fill]')?.addEventListener('click', () => this.send());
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
      if (e.target.closest('[data-empty-model]')) this.openModelPicker(e.target.closest('[data-empty-model]'));
      if (e.target.closest('[data-empty-studio]')) this.ctx.navigate('studio');
    });

    this.messagesEl?.addEventListener('click', (e) => {
      const action = e.target.closest('[data-msg-action]');
      const node = e.target.closest('.msg');
      if (!node) return;
      if (!action) return;
      const msg = this.findMessage(node.dataset.msgId);
      if (!msg) return;
      const kind = action.dataset.msgAction;

      if (kind === 'copy') {
        copyText(msg.content).then((ok) => toast(ok ? 'Copied to clipboard' : 'Could not copy'));
        const svg = action.innerHTML;
        action.innerHTML = `${icon('check')} Copied`;
        action.classList.add('is-done');
        setTimeout(() => { action.innerHTML = svg; action.classList.remove('is-done'); }, 1500);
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
    return MODEL_BY_ID[this.chat?.model] || MODEL_BY_ID[this.settings.defaultModel] || MODELS[1];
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
    const chat = this.ensureChat();
    chat.model = id;
    saveChat(chat);
    this.updateChrome();
    if (!silent) toast(`${model.name} selected`);
    this.ctx.onChatsChanged();
    this.renderEmpty();
  }

  updateChrome() {
    const model = this.model;
    const name = $('[data-model-name]');
    if (name) name.textContent = model?.short || 'Sage';
    const crumb = $('[data-crumb-chat]');
    if (crumb) crumb.textContent = this.chat?.title || 'New conversation';
    const personaNote = $('[data-persona-note]');
    if (personaNote) {
      const custom = this.chat?.systemPrompt || this.chat?.temperature != null;
      personaNote.textContent = custom ? 'Custom' : '';
    }
    this.renderEmpty();
  }

  applySettings() {
    this.updateChrome();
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
    const conn = this.ctx.getConnection();
    const offline = !conn?.online;
    const showDemo = offline && this.settings.demoFallback !== false;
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
          <span><b>Demo mode.</b> Ollama isn't connected yet, so answers are a local rehearsal. Connect it in Settings for the real thing.</span>
          <button type="button" data-empty-connect>Connect</button>
        </div>` : ''}
      </div>
      <div class="suggestion-grid">${suggestions}</div>
      <div class="empty-foot">
        <span>${icon('leaf')} No message limits</span>
        <span>${icon('lock')} Private by default</span>
        <span>${icon('cpu')} Runs on your machine</span>
        <span>${icon('image')} <button type="button" class="linklike" data-empty-studio>Or grow an image</button></span>
      </div>`;
  }

  /* ---------- rendering ------------------------------------------------- */

  renderChat() {
    if (!this.messagesEl) return;
    this.messagesEl.innerHTML = '';
    const messages = this.chat?.messages || [];
    this.renderEmpty();
    messages.forEach((m) => this.appendMessage(m));
    this.updateChrome();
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

  errorHtml(error) {
    const detail = error.detail ? `<p style="opacity:.8;margin-top:2px">${escapeHtml(truncate(error.detail, 200))}</p>` : '';
    const isMissing = error.code === 'missing-model';
    return `<div class="msg__error">
      ${icon('alert')}
      <div>
        <b>${escapeHtml(error.message || 'Something went wrong.')}</b>
        ${detail}
        <div class="row gap-6" style="margin-top:8px;flex-wrap:wrap">
          <button class="btn btn--quiet btn--sm" type="button" data-msg-action="retry">Try again</button>
          <button class="btn btn--quiet btn--sm" type="button" data-msg-action="${isMissing ? 'models' : 'settings'}">${isMissing ? 'View models' : 'Connection settings'}</button>
        </div>
      </div>
    </div>`;
  }

  updateMessageNode(msg, { streaming = false } = {}) {
    const node = this.messagesEl?.querySelector(`[data-msg-id="${msg.id}"]`);
    if (!node) return;
    const contentEl = node.querySelector('[data-msg-content]');
    if (!contentEl) return;
    if (msg.content) {
      contentEl.innerHTML = renderMarkdown(msg.content) + (streaming ? '<span class="stream-caret"></span>' : '');
    } else if (streaming) {
      contentEl.innerHTML = '<span class="msg__thinking"><i class="think-dot"></i><i class="think-dot"></i><i class="think-dot"></i></span>';
    }
    if (msg.error && !node.querySelector('.msg__error')) {
      contentEl.insertAdjacentHTML('afterend', this.errorHtml(msg.error));
    }
    const head = node.querySelector('.msg__head');
    if (head && msg.demo && !head.querySelector('.msg__badge')) {
      head.insertAdjacentHTML('beforeend', '<span class="msg__badge">Demo</span>');
    }
    if (head && msg.stopped && !head.textContent.includes('stopped')) {
      head.insertAdjacentHTML('beforeend', '<span class="msg__tag">stopped</span>');
    }
  }

  /* ---------- composer -------------------------------------------------- */

  autoGrow() {
    const el = this.inputEl;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(190, el.scrollHeight)}px`;
  }

  updateTokenHint() {
    if (!this.tokenHint) return;
    const chars = this.inputEl?.value.length || 0;
    this.tokenHint.textContent = chars > 40 ? `~${estimateTokens(this.inputEl.value)} tok` : '';
  }

  setBusy(busy) {
    this.busy = busy;
    this.composerEl?.classList.toggle('is-busy', busy);
    if (this.sendBtn) {
      this.sendBtn.setAttribute('aria-label', busy ? 'Stop generating' : 'Send message');
      this.sendBtn.title = busy ? 'Stop (Esc)' : 'Send (⌘Enter)';
    }
  }

  async send(textOverride) {
    if (this.busy) return;
    const input = this.inputEl;
    const text = String(textOverride ?? input?.value ?? '').trim();
    if (!text) {
      input?.focus();
      return;
    }

    const model = this.model;
    if (model?.kind === 'image' || model?.kind === 'video') {
      this.ctx.navigate('studio', { prompt: text });
      return;
    }

    const chat = this.ensureChat();
    if (!chat.messages.length && (chat.title === 'New conversation' || !chat.title)) {
      chat.title = titleFromPrompt(text);
    }

    const userMsg = {
      id: uid('msg'),
      role: 'user',
      content: text,
      createdAt: Date.now(),
      images: this.attachments.slice()
    };
    chat.messages.push(userMsg);
    this.attachments = [];
    this.renderAttachments();

    if (input) {
      input.value = '';
      this.autoGrow();
    }
    this.updateTokenHint();
    closePopover();

    this.renderEmpty();
    this.appendMessage(userMsg);
    this.updateChrome();
    saveChat(chat);
    this.ctx.onChatsChanged();
    this.scrollToBottom(true);

    await this.respond(chat, model, { userMsg });
  }

  buildMessages(chat, model) {
    const settings = this.settings;
    const system = [model.persona, chat.systemPrompt || settings.systemPrompt]
      .filter(Boolean).join('\n\n');
    const history = chat.messages
      .filter((m) => !m.error && (m.content || m.images?.length))
      .slice(-24);

    return [
      { role: 'system', content: system },
      ...history.map((m) => {
        const entry = { role: m.role, content: m.content || '' };
        if (m.role === 'user' && m.images?.length) {
          entry.images = m.images.map((src) => String(src).split(',')[1] || src);
        }
        return entry;
      })
    ];
  }

  async respond(chat, model, { userMsg } = {}) {
    const conn = this.ctx.getConnection();
    const settings = this.settings;
    const assistant = {
      id: uid('msg'),
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
      model: model.id
    };

    // Determine whether a real model is available for this conversation.
    const tag = conn?.online ? resolveModel(model, conn.models, settings.modelOverrides) : '';
    const installed = conn?.online && hasInstalled(model, conn.models);

    chat.messages.push(assistant);
    this.appendMessage(assistant);
    this.setBusy(true);
    this.controller = new AbortController();
    this.scrollToBottom();

    const finish = (patch = {}) => {
      Object.assign(assistant, patch);
      if (!assistant.content && !assistant.error) assistant.content = '_(No response.)_';
      this.updateMessageNode(assistant);
      this.setBusy(false);
      clearInterval(this.saveTimer);
      saveChat(chat);
      this.ctx.onChatsChanged();
      this.scrollToBottom();
      this.ctx.refreshChrome?.();
    };

    try {
      if (tag && installed) {
        try {
          await this.streamOllama({ chat, assistant, model, tag });
          finish({ doneReason: 'stop' });
          return;
        } catch (err) {
          if (err?.name === 'AbortError') {
            finish({ stopped: true });
            return;
          }
          const recoverable = err instanceof OllamaError &&
            ['offline', 'timeout', 'cors'].includes(err.code);
          if (!recoverable || settings.demoFallback === false) throw err;
          assistant.demo = true;
          assistant.content = '';
          this.updateMessageNode(assistant, { streaming: true });
          this.ctx.onConnectionLost?.();
        }
      }

      if (conn?.online && !installed && settings.demoFallback === false) {
        throw new OllamaError(
          `${model.name} needs a local model that isn't installed yet.`,
          'missing-model'
        );
      }

      if (settings.demoFallback === false) {
        throw new OllamaError(
          'Ollama is not connected. Open Settings to point SageAI at your local instance.',
          'offline'
        );
      }

      assistant.demo = true;
      await this.streamDemoAnswer({ chat, assistant, userMsg });
      finish({ doneReason: 'stop' });
    } catch (err) {
      if (err?.name === 'AbortError') {
        finish({ stopped: true });
        return;
      }
      finish({
        demo: assistant.demo || false,
        content: assistant.content || '',
        error: {
          message: err?.message || 'The model did not answer.',
          detail: err?.detail || '',
          code: err?.code || 'error'
        }
      });
    }
  }

  async streamOllama({ chat, assistant, model, tag }) {
    const settings = this.settings;
    let lastPaint = 0;
    let paintQueued = false;

    const paint = (force = false) => {
      const now = performance.now();
      if (!force && now - lastPaint < 55) {
        if (!paintQueued) {
          paintQueued = true;
          setTimeout(() => {
            paintQueued = false;
            paint(true);
          }, 60);
        }
        return;
      }
      lastPaint = now;
      this.updateMessageNode(assistant, { streaming: true });
      if (this.isNearBottom()) this.scrollToBottom();
    };

    this.saveTimer = setInterval(() => {
      if (assistant.content) saveChat(chat);
    }, 1600);

    await this.ctx.ollama.chat({
      model: tag,
      messages: this.buildMessages(chat, model),
      temperature: chat.temperature ?? settings.temperature,
      numCtx: settings.numCtx,
      signal: this.controller.signal,
      onToken: (_token, full) => {
        assistant.content = full;
        paint();
      }
    });
    paint(true);
  }

  async streamDemoAnswer({ chat, assistant, userMsg }) {
    const speed = SPEEDS[this.settings.streamSpeed] || 1;
    const history = chat.messages.filter((m) => m.id !== assistant.id);
    this.saveTimer = setInterval(() => {
      if (assistant.content) saveChat(chat);
    }, 1600);

    if (speed === 1) {
      await streamDemo(userMsg?.content || '', {
        userName: this.user?.name?.split(/\s+/)[0] || '',
        history,
        signal: this.controller.signal,
        onToken: (_t, full) => {
          assistant.content = full;
          this.updateMessageNode(assistant, { streaming: true });
          if (this.isNearBottom()) this.scrollToBottom();
        }
      });
      return;
    }

    // Custom speed: replay the demo reply at the requested cadence.
    const { demoReply } = await import('./demo.js');
    const text = demoReply(userMsg?.content || '', {
      userName: this.user?.name?.split(/\s+/)[0] || '',
      history
    });
    const base = 8 * speed;
    await new Promise((resolve, reject) => {
      let i = 0;
      const step = () => {
        if (this.controller.signal.aborted) {
          reject(new DOMException('Aborted', 'AbortError'));
          return;
        }
        const size = 5 + Math.floor(Math.random() * 7);
        i = Math.min(text.length, i + size);
        assistant.content = text.slice(0, i);
        this.updateMessageNode(assistant, { streaming: true });
        if (this.isNearBottom()) this.scrollToBottom();
        if (i >= text.length) resolve();
        else setTimeout(step, base + Math.random() * base * 1.4);
      };
      setTimeout(step, 160);
    });
  }

  stop() {
    if (!this.busy) return;
    this.controller?.abort();
  }

  regenerate(messageId) {
    if (this.busy || !this.chat) return;
    const idx = this.chat.messages.findIndex((m) => m.id === messageId);
    if (idx < 0) return;
    // Find the user turn that produced this reply (or the message itself).
    let userIdx = idx;
    while (userIdx >= 0 && this.chat.messages[userIdx].role !== 'user') userIdx -= 1;
    if (userIdx < 0) return;

    const userMsg = this.chat.messages[userIdx];
    this.chat.messages = this.chat.messages.slice(0, idx);
    saveChat(this.chat);
    this.renderChat();
    this.respond(this.chat, this.model, { userMsg });
  }

  editMessage(messageId) {
    if (this.busy || !this.chat) return;
    const idx = this.chat.messages.findIndex((m) => m.id === messageId);
    if (idx < 0) return;
    const msg = this.chat.messages[idx];
    this.chat.messages = this.chat.messages.slice(0, idx);
    saveChat(this.chat);
    this.renderChat();
    if (this.inputEl) {
      this.inputEl.value = msg.content;
      this.attachments = (msg.images || []).slice();
      this.renderAttachments();
      this.autoGrow();
      this.updateTokenHint();
      this.inputEl.focus();
      this.inputEl.setSelectionRange(msg.content.length, msg.content.length);
    }
    this.ctx.onChatsChanged();
  }

  deleteMessage(id) {
    if (!this.chat) return;
    this.chat.messages = this.chat.messages.filter((m) => m.id !== id);
    saveChat(this.chat);
    this.renderChat();
    this.ctx.onChatsChanged();
  }

  speak(text, button) {
    if (!('speechSynthesis' in window)) {
      toast('Speech is not available in this browser', 'error');
      return;
    }
    if (speechSynthesis.speaking) {
      speechSynthesis.cancel();
      button?.classList.remove('is-done');
      return;
    }
    const utter = new SpeechSynthesisUtterance(toPlainText(text).slice(0, 4200));
    utter.rate = 1.02;
    utter.onend = () => button?.classList.remove('is-done');
    speechSynthesis.speak(utter);
    button?.classList.add('is-done');
  }

  /* ---------- attachments ----------------------------------------------- */

  async addAttachment(file) {
    if (!file || !file.type.startsWith('image/')) return;
    if (this.attachments.length >= 3) {
      toast('Three images at a time is plenty', 'error');
      return;
    }
    try {
      const dataUrl = await shrinkImage(file, 1024);
      this.attachments.push(dataUrl);
      this.renderAttachments();
      if (!this.model?.vision) {
        toast('Sage Vision reads images — switch models to ask about it');
      }
    } catch (_) {
      toast('Could not read that image', 'error');
    }
  }

  renderAttachments() {
    if (!this.attachmentsEl) return;
    const has = this.attachments.length > 0;
    this.attachmentsEl.hidden = !has;
    if (!has) {
      this.attachmentsEl.innerHTML = '';
      return;
    }
    this.attachmentsEl.innerHTML = this.attachments.map((src, i) => `
      <div class="attachment">
        <img src="${src}" alt="Attachment ${i + 1}">
        <button type="button" data-remove-attachment="${i}" aria-label="Remove image">${icon('close')}</button>
      </div>`).join('');
    $$('[data-remove-attachment]', this.attachmentsEl).forEach((btn) => {
      btn.addEventListener('click', () => {
        this.attachments.splice(Number(btn.dataset.removeAttachment), 1);
        this.renderAttachments();
      });
    });
  }

  /* ---------- voice ----------------------------------------------------- */

  toggleVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      toast('Voice input needs Chrome or Edge', 'error');
      return;
    }
    if (this.recognition) {
      this.recognition.stop();
      return;
    }
    const rec = new SR();
    rec.lang = navigator.language || 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    const base = this.inputEl.value;
    const mic = $('[data-mic]');

    rec.onresult = (event) => {
      let text = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        text += event.results[i][0].transcript;
      }
      this.inputEl.value = `${base}${base ? ' ' : ''}${text}`.trimStart();
      this.autoGrow();
      this.updateTokenHint();
    };
    rec.onerror = () => {
      toast('Voice input was interrupted', 'error');
      cleanup();
    };
    rec.onend = () => cleanup();

    const cleanup = () => {
      this.recognition = null;
      mic?.classList.remove('is-recording');
    };

    this.recognition = rec;
    mic?.classList.add('is-recording');
    try {
      rec.start();
      toast('Listening…');
    } catch (_) {
      cleanup();
    }
  }

  /* ---------- model picker ---------------------------------------------- */

  openModelPicker(anchor) {
    const node = document.createElement('div');
    node.className = 'popover--wide';
    const chatModels = MODELS.filter((m) => m.kind !== 'image' && m.kind !== 'video');
    const current = this.chat?.model || this.settings.defaultModel;

    node.innerHTML = `
      <div class="popover__label">Choose a mind</div>
      <div class="popover__scroll">
        ${chatModels.map((m) => `
          <button class="popover__item${m.id === current ? ' is-active' : ''}" type="button" data-pick-model="${m.id}">
            <span class="model-dot" data-kind="${m.kind}">${escapeHtml(m.glyph)}</span>
            <span><b>${escapeHtml(m.name)}</b><small>${escapeHtml(m.tagline)} · ${escapeHtml(m.size)}</small></span>
            ${m.id === current ? `<span class="popover__check">${icon('check')}</span>` : ''}
            ${m.status === 'soon' ? '<span class="popover__meta">soon</span>' : ''}
          </button>`).join('')}
        <div class="popover__divider"></div>
        <div class="popover__label">Generate</div>
        ${GENERATORS.map((g) => `
          <button class="popover__item" type="button" data-pick-generator="${g.id}">
            <span class="model-dot" data-kind="${g.kind}">${escapeHtml(g.glyph)}</span>
            <span><b>${escapeHtml(g.name)}</b><small>${escapeHtml(g.tagline)}</small></span>
            <span class="popover__meta">Studio</span>
          </button>`).join('')}
      </div>
      <div class="popover__foot"><button type="button" class="linklike" data-browse-models>Browse all models ${icon('arrow')}</button></div>`;

    const close = openPopover(anchor, node, { align: 'start' });
    if (!close) return;

    node.addEventListener('click', (e) => {
      const pick = e.target.closest('[data-pick-model]');
      if (pick) {
        this.setModel(pick.dataset.pickModel);
        close();
        this.inputEl?.focus();
        return;
      }
      const gen = e.target.closest('[data-pick-generator]');
      if (gen) {
        close();
        this.ctx.navigate('studio', {});
        return;
      }
      if (e.target.closest('[data-browse-models]')) {
        close();
        this.ctx.navigate('models');
      }
    });
  }

  openPersona() {
    if (!this.chat) this.ensureChat();
    const chat = this.chat;
    const node = document.createElement('div');
    node.innerHTML = `
      <div class="modal__head">
        <div>
          <h2 class="modal__title">Conversation settings</h2>
          <p class="modal__sub">Overrides apply to this conversation only.</p>
        </div>
        <button class="icon-btn" type="button" data-close-dialog aria-label="Close">${icon('close')}</button>
      </div>
      <div class="modal__body stack gap-16">
        <div class="field">
          <label for="personaPrompt">System prompt</label>
          <textarea id="personaPrompt" class="textarea" data-persona-prompt placeholder="${escapeHtml(this.model?.persona || '')}">${escapeHtml(chat.systemPrompt || '')}</textarea>
          <span class="field__hint">Leave empty to use the model's default temperament${this.settings.systemPrompt ? ' and your global instructions' : ''}.</span>
        </div>
        <div class="field">
          <label for="personaTemp">Temperature — <span data-temp-val>${(chat.temperature ?? this.settings.temperature).toFixed(2)}</span></label>
          <input id="personaTemp" class="range" type="range" min="0" max="1.2" step="0.05" value="${chat.temperature ?? this.settings.temperature}" data-persona-temp>
          <span class="field__hint">Lower is steadier; higher is more surprising.</span>
        </div>
      </div>
      <div class="modal__foot">
        <button class="btn btn--quiet" type="button" data-reset-persona>Reset</button>
        <button class="btn btn--primary" type="button" data-save-persona>Save</button>
      </div>`;

    const close = mountDialog(node, { onClose: () => {} });
    const temp = $('[data-persona-temp]', node);
    const tempVal = $('[data-temp-val]', node);
    temp.addEventListener('input', () => { tempVal.textContent = Number(temp.value).toFixed(2); });
    $('[data-close-dialog]', node).addEventListener('click', close);
    $('[data-reset-persona]', node).addEventListener('click', () => {
      delete chat.systemPrompt;
      delete chat.temperature;
      saveChat(chat);
      close();
      this.updateChrome();
      toast('Back to the default temperament');
    });
    $('[data-save-persona]', node).addEventListener('click', () => {
      const prompt = $('[data-persona-prompt]', node).value.trim();
      if (prompt) chat.systemPrompt = prompt;
      else delete chat.systemPrompt;
      chat.temperature = Number(temp.value);
      saveChat(chat);
      close();
      this.updateChrome();
      toast('Conversation settings saved');
    });
  }

  /* ---------- scrolling ------------------------------------------------- */

  isNearBottom() {
    const el = this.scrollEl;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 140;
  }

  scrollToBottom(force = false) {
    const el = this.scrollEl;
    if (!el) return;
    if (!force && !this.isNearBottom()) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
      this.updateJump();
    });
  }

  updateJump() {
    if (!this.scrollEl) return;
    if (!this.jumpBtn) {
      this.jumpBtn = document.createElement('button');
      this.jumpBtn.type = 'button';
      this.jumpBtn.className = 'jump-btn';
      this.jumpBtn.innerHTML = `${icon('arrow-down')} Latest`;
      this.jumpBtn.addEventListener('click', () => this.scrollToBottom(true));
      this.scrollEl.parentElement?.appendChild(this.jumpBtn);
    }
    this.jumpBtn.classList.toggle('is-visible', !this.isNearBottom() && Boolean(this.chat?.messages?.length));
  }
}

/* ---------- helpers ----------------------------------------------------- */

function shrinkImage(file, max = 1024) {
  return fileToDataUrl(file).then((src) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      if (scale === 1 && file.size < 320 * 1024) {
        resolve(src);
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const g = canvas.getContext('2d');
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = reject;
    img.src = src;
  }));
}

export { listChats, scrollMonth, LIMITS };

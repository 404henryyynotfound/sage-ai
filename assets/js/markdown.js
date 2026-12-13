/* ==========================================================================
   SageAI — a small, safe Markdown renderer with syntax highlighting.
   Raw HTML is never trusted; everything is escaped before it is decorated.
   ========================================================================== */

import { escapeHtml } from './util.js';

const KEYWORDS = {
  js: 'const let var function return if else for while do switch case break continue new class extends super import export from default async await try catch finally throw typeof instanceof in of delete void yield static get set this null undefined true false',
  ts: 'const let var function return if else for while do switch case break continue new class extends super import export from default async await try catch finally throw typeof instanceof in of delete void yield static get set this null undefined true false interface type enum implements readonly public private protected declare as satisfies keyof infer never unknown any',
  py: 'def class return if elif else for while break continue import from as pass with try except finally raise lambda yield global nonlocal assert del in is not and or None True False async await match case',
  bash: 'if then else elif fi for while do done case esac function in export local return echo cd sudo apt npm npx node git curl mkdir rm cp mv cat',
  go: 'package import func return if else for range switch case break continue defer go chan map struct interface type var const nil true false',
  rust: 'fn let mut pub use mod struct enum impl trait for while loop match if else return self Self crate super const static async await move ref where',
  sql: 'select from where join left right inner outer on group by order limit offset insert into values update set delete create table alter drop index as and or not null distinct having union',
  json: 'true false null'
};

const LANGS = {
  js: 'js', javascript: 'js', jsx: 'js', mjs: 'js', cjs: 'js',
  ts: 'ts', typescript: 'ts', tsx: 'ts',
  py: 'py', python: 'py', python3: 'py',
  bash: 'bash', sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash', terminal: 'bash',
  go: 'go', golang: 'go',
  rust: 'rust', rs: 'rust',
  sql: 'sql',
  json: 'json',
  html: 'html', xml: 'html', svg: 'html',
  css: 'css',
  scss: 'css', less: 'css'
};

function highlight(code, rawLang) {
  const lang = LANGS[String(rawLang || '').toLowerCase()];
  if (!lang) return escapeHtml(code);
  if (lang === 'html') return highlightMarkup(code);
  if (lang === 'css') return highlightCss(code);
  if (lang === 'json') return highlightJson(code);

  const words = new Set((KEYWORDS[lang] || '').split(/\s+/).filter(Boolean));
  const commentLine = lang === 'py' || lang === 'bash' || lang === 'sql';
  let out = '';
  let i = 0;

  while (i < code.length) {
    const rest = code.slice(i);

    // comments
    let m = commentLine ? rest.match(/^#[^\n]*/) : null;
    if (!m) m = rest.match(/^\/\/[^\n]*/);
    if (!m) m = rest.match(/^\/\*[\s\S]*?(?:\*\/|$)/);
    if (m) { out += `<span class="tok-com">${escapeHtml(m[0])}</span>`; i += m[0].length; continue; }

    // strings
    m = rest.match(/^(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)/);
    if (m) { out += `<span class="tok-str">${escapeHtml(m[0])}</span>`; i += m[0].length; continue; }

    // numbers
    m = rest.match(/^\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\b/i);
    if (m) { out += `<span class="tok-num">${escapeHtml(m[0])}</span>`; i += m[0].length; continue; }

    // words
    m = rest.match(/^[A-Za-z_$][\w$]*/);
    if (m) {
      const word = m[0];
      const after = rest.slice(word.length);
      if (words.has(word)) out += `<span class="tok-key">${word}</span>`;
      else if (/^\s*\(/.test(after)) out += `<span class="tok-fn">${word}</span>`;
      else out += escapeHtml(word);
      i += word.length;
      continue;
    }

    // everything else
    const ch = code[i];
    out += ch === '\n' ? '\n' : escapeHtml(ch);
    i += 1;
  }
  return out;
}

function highlightJson(code) {
  let out = '';
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|(\b-?\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)|\b(true|false|null)\b|([{}[\],:])/gi;
  let last = 0;
  let m;
  while ((m = re.exec(code))) {
    out += escapeHtml(code.slice(last, m.index));
    if (m[1]) {
      out += `<span class="tok-str">${escapeHtml(m[1])}</span>`;
      if (m[2]) out += `<span class="tok-key">${escapeHtml(m[2])}</span>`;
    } else if (m[3]) {
      out += `<span class="tok-num">${escapeHtml(m[3])}</span>`;
    } else if (m[4]) {
      out += `<span class="tok-key">${m[4]}</span>`;
    } else {
      out += `<span class="tok-com">${escapeHtml(m[0])}</span>`;
    }
    last = re.lastIndex;
  }
  out += escapeHtml(code.slice(last));
  return out;
}

function highlightMarkup(code) {
  const parts = code.split(/(<[^>]+>)/g);
  return parts.map((part) => {
    if (!part.startsWith('<')) return escapeHtml(part);
    return part
      .replace(/([\w:-]+)(?==)/g, '<span class="tok-fn">$1</span>')
      .replace(/("(?:[^"]*)"|'(?:[^']*)')/g, '<span class="tok-str">$1</span>');
  }).join('');
}

function highlightCss(code) {
  return escapeHtml(code)
    .replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="tok-com">$1</span>')
    .replace(/([\w-]+)(\s*:)/g, '<span class="tok-key">$1</span>$2')
    .replace(/(#[0-9a-f]{3,8}\b|\b\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|s|ms)?\b)/gi, '<span class="tok-num">$1</span>');
}

/* ---------- inline ------------------------------------------------------ */

function inline(text) {
  const codes = [];
  let value = String(text).replace(/`([^`\n]+)`/g, (_, code) => {
    codes.push(`<code class="inline-code">${escapeHtml(code)}</code>`);
    return `\u0001${codes.length - 1}\u0001`;
  });

  value = escapeHtml(value);

  value = value.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  value = value.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  value = value.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  value = value.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  value = value.replace(/(^|[\s(])_([^_\n]+)_/g, '$1<em>$2</em>');
  value = value.replace(/~~([^~]+)~~/g, '<del>$1</del>');

  value = value.replace(/\u0001(\d+)\u0001/g, (_, n) => codes[Number(n)] || '');
  return value;
}

/* ---------- code blocks ------------------------------------------------- */

function codeBlockHtml(code, lang, index) {
  const cleanLang = String(lang || '').replace(/[^a-z0-9+#.-]/gi, '').slice(0, 18);
  const label = cleanLang || 'text';
  return `<div class="codeblock" data-code-index="${index}">
    <div class="codeblock__bar">
      <span>${escapeHtml(label)}</span>
      <span class="codeblock__actions">
        <button class="copy-btn" type="button" data-copy-code>${svgCopy()} Copy</button>
        <button class="copy-btn" type="button" data-explain-code>Explain</button>
      </span>
    </div>
    <pre><code class="lang-${escapeHtml(cleanLang || 'text')}">${highlight(code, cleanLang)}</code></pre>
  </div>`;
}

function svgCopy() {
  return '<svg aria-hidden="true" viewBox="0 0 24 24"><use href="#i-copy"></use></svg>';
}

/* ---------- blocks ------------------------------------------------------ */

export function renderMarkdown(source) {
  if (source == null) return '';
  let text = String(source).replace(/\r\n?/g, '\n');

  // Pull fenced code out first so nothing inside it is treated as Markdown.
  const blocks = [];
  text = text.replace(/```([\w+#.-]*)\n?([\s\S]*?)(?:```|$)/g, (_, lang, code) => {
    blocks.push({ lang, code: code.replace(/\n$/, '') });
    return `\n\u0000${blocks.length - 1}\u0000\n`;
  });

  const lines = text.split('\n');
  const html = [];
  let paragraph = [];
  let index = 0;

  const flush = () => {
    if (!paragraph.length) return;
    const content = paragraph.join('\n').trim();
    if (content) html.push(`<p>${inline(content).replace(/\n/g, '<br>')}</p>`);
    paragraph = [];
  };

  while (index < lines.length) {
    const line = lines[index];
    const codeMatch = line.match(/^\u0000(\d+)\u0000$/);

    if (codeMatch) {
      flush();
      const block = blocks[Number(codeMatch[1])];
      html.push(codeBlockHtml(block.code, block.lang, Number(codeMatch[1])));
      index += 1;
      continue;
    }

    if (!line.trim()) {
      flush();
      index += 1;
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flush();
      const level = Math.min(6, heading[1].length + 2);
      html.push(`<h${level}>${inline(heading[2].trim())}</h${level}>`);
      index += 1;
      continue;
    }

    if (/^(?:---+|\*\*\*+|___+)$/.test(line.trim())) {
      flush();
      html.push('<hr>');
      index += 1;
      continue;
    }

    if (/^>\s?/.test(line)) {
      flush();
      const quote = [];
      while (index < lines.length && /^>\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^>\s?/, ''));
        index += 1;
      }
      html.push(`<blockquote>${inline(quote.join('\n')).replace(/\n/g, '<br>')}</blockquote>`);
      continue;
    }

    // simple pipe tables
    if (line.includes('|') && index + 1 < lines.length && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[index + 1])) {
      flush();
      const splitRow = (row) => row.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
      const head = splitRow(line);
      index += 2;
      const rows = [];
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
        rows.push(splitRow(lines[index]));
        index += 1;
      }
      html.push(`<div class="md-table-wrap"><table class="md-table"><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }

    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      flush();
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items = [];
      while (index < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[index])) {
        const item = lines[index].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!item) break;
        const depth = Math.min(3, Math.floor(item[1].length / 2));
        items.push(`<li style="--depth:${depth}">${inline(item[3])}</li>`);
        index += 1;
        // continuation lines
        while (index < lines.length && lines[index].trim() && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[index]) && !/^#{1,6}\s/.test(lines[index])) {
          if (/^\u0000\d+\u0000$/.test(lines[index])) break;
          const lastIdx = items.length - 1;
          items[lastIdx] = items[lastIdx].replace(/<\/li>$/, ` ${inline(lines[index].trim())}</li>`);
          index += 1;
        }
      }
      const tag = ordered ? 'ol' : 'ul';
      html.push(`<${tag} class="md-list">${items.join('')}</${tag}>`);
      continue;
    }

    paragraph.push(line);
    index += 1;
  }

  flush();
  return `<div class="md">${html.join('')}</div>`;
}

/** Strip Markdown for speech or plain-text export. */
export function toPlainText(source) {
  return String(source || '')
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```[\w+#.-]*\n?/g, ''))
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/[*_~`]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^>\s?/gm, '')
    .trim();
}

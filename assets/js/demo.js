/* ==========================================================================
   SageAI — demo engine.
   A small, honest rehearsal that runs when Ollama isn't connected. It cannot
   replace a model, but it keeps the room warm and the interface usable.
   ========================================================================== */

import { MODEL_BY_ID } from './config.js';
import { truncate, titleCase } from './util.js';

function isCodeAsk(text) {
  return /\b(code|function|bug|debug|error|exception|react|python|javascript|typescript|node|css|html|sql|api|regex|refactor|class|component|async|await|git)\b/i.test(text);
}

function isGreeting(text) {
  return /^(hi|hey|hello|yo|hiya|good (morning|afternoon|evening)|howdy)[!. ]*$/i.test(text.trim());
}

function isMeta(text) {
  return /\b(who are you|what are you|what can you do|are you (chatgpt|gpt|claude|llama)|which model|about sage|sageai|help me get started)\b/i.test(text);
}

function isNames(text) {
  return /\b(name|names|brand|title|call it|call this|domain)\b/i.test(text) && /\b(idea|ideas|suggest|give|ten|some|for)\b/i.test(text);
}

function isPlan(text) {
  return /\b(plan|priorit|decide|decision|choose|weekend|roadmap|todo|to-do|overwhelmed|stuck|finish)\b/i.test(text);
}

function isWrite(text) {
  return /\b(write|draft|email|letter|essay|rewrite|summar|shorten|copy|post|message|bio)\b/i.test(text);
}

function isExplain(text) {
  return /\b(explain|how does|how do|what is|what are|why does|why do|teach|meaning of)\b/i.test(text);
}

function topicOf(text) {
  return truncate(
    String(text)
      .replace(/^(please\s+)?(can you\s+)?(could you\s+)?(help me\s+)?/i, '')
      .replace(/^(explain|tell me about|what is|what are|how does|how do i|why does|why do|write|draft|give me|suggest|brainstorm|summari[sz]e)\s+/i, '')
      .replace(/[?.!]+$/, '')
      .trim(),
    90
  ) || 'this';
}

function codeAnswer(text) {
  const lang = /python/i.test(text) ? 'Python' : /sql/i.test(text) ? 'SQL' : /css/i.test(text) ? 'CSS' : 'JavaScript';

  if (/debounce/i.test(text)) {
    return `### A debounce that also cancels the previous call

The subtle part is not the timer — it's making an async call *unable to land* after a newer one has started.

\`\`\`js
export function debounceAsync(fn, wait = 250) {
  let timer;
  let controller;

  return function debounced(...args) {
    clearTimeout(timer);
    controller?.abort();          // cancel the in-flight request
    controller = new AbortController();

    return new Promise((resolve, reject) => {
      timer = setTimeout(async () => {
        try {
          resolve(await fn.apply(this, [...args, controller.signal]));
        } catch (err) {
          if (err.name === 'AbortError') return; // expected
          reject(err);
        }
      }, wait);
    });
  };
}

const search = debounceAsync(async (query, signal) => {
  const res = await fetch(\`/api/search?q=\${encodeURIComponent(query)}\`, { signal });
  if (!res.ok) throw new Error(\`Search failed: \${res.status}\`);
  return res.json();
}, 300);
\`\`\`

**Edge cases worth handling**

- **Abort is not an error.** Swallow \`AbortError\` so the console stays clean and the UI doesn't flash a failure.
- **Resolve the latest promise only.** Keep a sequence number if your consumer can render stale results.
- **Flush on unmount.** Expose \`.cancel()\` so a component can drop its pending work.
- **Leading vs trailing.** If you need an immediate first call, add a \`leading\` flag; otherwise the user waits \`wait\` ms every time.

If you paste your current implementation, I can point at the exact line where the stale response slips through. *(Demo answer — connect Ollama for a real review.)*`;
  }

  if (/\b(fetch|api|request|http)\b/i.test(text)) {
    return `### Fetch, with the boring parts done properly

\`\`\`js
async function getJson(url, { signal, timeout = 8000 } = {}) {
  const timer = AbortSignal.timeout(timeout);
  const combined = signal ? AbortSignal.any([signal, timer]) : timer;

  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: combined
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(\`\${res.status} \${res.statusText}\${body ? \`: \${body.slice(0, 200)}\` : ''}\`);
  }
  return res.json();
}
\`\`\`

**Checklist**

1. Treat non-2xx as a failure — \`fetch\` only rejects on network errors.
2. Always bound the wait with a timeout.
3. Combine caller cancellation with the timeout, never replace it.
4. Read the error body once; it usually contains the real message.
5. Never log tokens or full auth headers.

*(Demo answer — connect Ollama for code specific to your project.)*`;
  }

  if (/\bsql\b/i.test(text)) {
    return `### A safe query shape

\`\`\`sql
SELECT u.id, u.email, COUNT(o.id) AS order_count
FROM users u
LEFT JOIN orders o ON o.user_id = u.id AND o.created_at >= $1
WHERE u.deleted_at IS NULL
GROUP BY u.id, u.email
HAVING COUNT(o.id) > 0
ORDER BY order_count DESC
LIMIT $2;
\`\`\`

- Bind \`$1\`/\`$2\` as parameters — never interpolate them.
- Filter the join, not the \`WHERE\`, when you want zero-count users to survive.
- Add an index on \`(user_id, created_at)\` if this runs often.

*(Demo answer — connect Ollama to review your schema.)*`;
  }

  return `### Approaching it in ${lang}

Here is a shape that stays easy to change:

\`\`\`${lang === 'Python' ? 'python' : lang === 'CSS' ? 'css' : 'js'}
${lang === 'Python'
    ? `def run(items, *, limit=100):\n    """Do the smallest useful thing, once."""\n    results = []\n    for item in items[:limit]:\n        results.append(transform(item))\n    return results\n\n\ndef transform(item):\n    # keep this pure so it is trivial to test\n    return item.strip().lower()`
    : lang === 'CSS'
      ? `:root {\n  --gap: 1rem;\n}\n\n.grid {\n  display: grid;\n  gap: var(--gap);\n  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));\n}\n\n/* Respect the reader. */\n@media (prefers-reduced-motion: reduce) {\n  * { animation-duration: 0.01ms !important; }\n}`
      : `export function transform(items, { limit = 100 } = {}) {\n  return items.slice(0, limit).map((item) => ({\n    ...item,\n    label: String(item.label ?? '').trim()\n  }));\n}\n\n// Small, pure, and easy to test:\n// assert.deepEqual(transform([{ label: ' x ' }]), [{ label: 'x' }]);`}
\`\`\`

**The three questions I'd ask before writing more**

1. What is the smallest input that reproduces the problem?
2. What invariant must stay true after the change?
3. What would make this obviously wrong in a week?

Paste the real code or the error text and I can be much more specific. *(Demo answer — connect Ollama for your actual codebase.)*`;
}

function planAnswer(text) {
  const topic = topicOf(text);
  return `### A way through ${topic === 'this' ? 'the pile' : `“${topic}”`}

Start by refusing to treat everything as equally real. Put each item through three gates:

**1. Does it still matter?**
Most stalled projects are not unfinished — they are abandoned without being admitted. If nobody would notice it missing in six months, it is a candidate to drop.

**2. What is the *next physical action*?**
"Finish the side project" is not an action. "Write the one paragraph that explains why it exists" is. If you cannot name a 20-minute next step, the project is not ready — it is a mood.

**3. What does done look like this week?**
Pick a version small enough to finish badly. A shipped rough thing teaches you more than a polished half.

A concrete split:

- **Keep** the one thing with a person waiting for it.
- **Shrink** the thing you keep avoiding — make the first step absurdly small.
- **Drop** the rest for now, out loud, and write down why. Dropping is not failing; it is capacity returning.

If you tell me what the project is and how much time you actually have, I can turn this into a specific two-day plan. *(Demo answer — connect Ollama for a tailored one.)*`;
}

function namesAnswer(text) {
  const topic = topicOf(text);
  return `### Ten names for ${topic === 'this' ? 'it' : `“${topic}”`}

1. **Alder** — a tree that grows first where nothing else will.
2. **Understory** — the quiet layer beneath the canopy.
3. **Fern & Field** — soft, grounded, a little handmade.
4. **Kelp** — fast, strange, quietly essential.
5. **Mosslight** — small, patient, alive in the shade.
6. **Bracken** — wild but usable; good for a studio.
7. **Tend** — a verb, not a noun. Easy to say, easy to remember.
8. **Loam** — the soil things actually grow in.
9. **Quiet Grove** — warmer and more human than "Sage Labs".
10. **What If Co.** — the motto as a name; risky, but it sticks.

**How I'd choose**

- Say each one out loud twice. If you stumble, it is out.
- Check the \`.com\` and the handle — not because you need them, but because the constraint sharpens the choice.
- Prefer a name that is a *place* or a *verb* over a compound of two tech words.

My pick for something calm and botanical: **Tend**, with **Understory** as the more distinctive option. *(Demo answer — connect Ollama to riff on your brief.)*`;
}

function explainAnswer(text) {
  const topic = topicOf(text);
  return `### ${titleCase(topic)}, without the fog

Think of it as a **very well-read apprentice with no memory of yesterday**. It has read an enormous amount, but it does not *look things up* when it answers. It predicts the next piece of a sentence, one token at a time, based on everything in front of it.

That single mechanism explains both the magic and the failure:

- It is excellent at **shape** — tone, structure, plausible phrasing.
- It is unreliable on **specifics** — dates, numbers, citations — unless they are in the context you gave it.
- It cannot tell the difference between "I know this" and "this sounds right."

**A useful mental model**

Imagine a colleague who has read the whole library but is not allowed to open a book during the meeting. Brilliant in the room; verify the details afterwards.

**What actually helps**

1. Give it the source material, not just the question.
2. Ask for the reasoning *and* the uncertainty.
3. Check one claim independently before you rely on it.

If you tell me what you already know about ${topic === 'this' ? 'the topic' : topic}, I can pitch the explanation at the right level. *(Demo answer — connect Ollama for a real explanation.)*`;
}

function writeAnswer(text) {
  const topic = topicOf(text);
  return `### A first draft: ${topic === 'this' ? 'the thing you are avoiding' : topic}

> Hi —
>
> I wanted to write this properly rather than fire off something hurried. ${titleCase(topic)} matters to me, and I would rather be clear than agreeable.
>
> Here is where I have landed: I can commit to the part that is genuinely mine to do, and I need us to be honest about the part that is not. That is not a negotiation tactic; it is the only version of this I can sustain.
>
> If that works for you, I am ready to start this week. If it does not, tell me plainly and we will find the version that does.
>
> Warmly,
> —

**Why this shape works**

- It names the stakes in the first two lines.
- It makes one clear commitment and one clear limit.
- It leaves the other person a dignified way to say no.

Tell me the relationship and the outcome you want, and I will adjust the temperature — firmer, warmer, shorter. *(Demo answer — connect Ollama for a real draft.)*`;
}

function defaultAnswer(text) {
  const topic = topicOf(text);
  return `You asked: **${truncate(String(text).trim(), 220)}**

Here is how I would get traction on ${topic === 'this' ? 'it' : `“${topic}”`}:

**1. Separate the question from the worry.**
Write the actual question in one sentence. If you cannot, the real task is defining it — not answering it.

**2. Name what would change your mind.**
A useful answer has a test. "It depends" is not an answer; "it depends on X, and here is how we would find out" is.

**3. Take the smallest reversible step.**
Prefer a move you can undo in an afternoon. Momentum beats certainty at this stage.

A practical next move: write down the three assumptions you are least sure about, then go check the cheapest one. That is usually where the answer was hiding.

I am running in **demo mode** at the moment — this is a local rehearsal, not a live model. Connect Ollama in Settings and I can go much deeper on the specifics. What is the part you are least sure about?`;
}

function metaAnswer() {
  return `### Where you are

This is **SageAI** — a static, local-first front end for models running on your own machine through [Ollama](https://ollama.com). There is no SageAI server and no account in the cloud.

**The family**

| Model | Best at | Ollama tag |
| --- | --- | --- |
| Sage Neo 1A | speed, drafting | \`llama3.2:3b\` |
| Sage Oak 1 | balance, planning | \`qwen2.5:7b\` |
| Sage Spruce 3 | depth, hard problems | \`qwen2.5:14b\` |
| Sage Code 1 | code, review | \`qwen2.5-coder:7b\` |

**Right now:** the demo engine is answering, because no Ollama endpoint is connected. Open **Settings → Connection**, check the endpoint (usually \`http://localhost:11434\`), and press *Test*. The status pill will turn green and the same composer starts talking to the real model.

**Also here:** the Studio renders images and short videos entirely in this tab — no model, no upload. Chat and code have no limits; generation has a small daily quota.

Ask me anything once you're connected. Or use the demo to get a feel for the room.`;
}

function greetingAnswer(name) {
  return `${name ? `${name}. ` : ''}Good to see you.

I'm in **demo mode** right now — a local rehearsal rather than a live model. The interface is real; the answers are a stand-in.

Connect Ollama in Settings and this same window becomes the actual thing. In the meantime, tell me what you're chewing on. I can help you frame it, sketch a plan, or draft the first bad version.`;
}

export function demoReply(prompt, { userName = '', history = [] } = {}) {
  const text = String(prompt || '').trim();
  if (!text) return 'Ask me a what if.';
  if (isGreeting(text)) return greetingAnswer(userName);
  if (isMeta(text)) return metaAnswer();
  if (isCodeAsk(text)) return codeAnswer(text);
  if (isNames(text)) return namesAnswer(text);
  if (isPlan(text)) return planAnswer(text);
  if (isWrite(text)) return writeAnswer(text);
  if (isExplain(text)) return explainAnswer(text);
  if (history.length > 0 && /\b(continue|more|go on|again|expand)\b/i.test(text)) {
    return `Continuing from where we were:\n\n${defaultAnswer(text)}\n\nIf you want, pick one of those three and I'll go one level deeper.`;
  }
  return defaultAnswer(text);
}

export function modelNote(modelId) {
  const model = MODEL_BY_ID[modelId];
  return model ? `${model.name} · demo` : 'Sage demo';
}

/** Stream a demo answer with a natural, cancellable cadence. */
export function streamDemo(prompt, { userName, history, signal, onToken } = {}) {
  const text = demoReply(prompt, { userName, history });
  return new Promise((resolve, reject) => {
    let i = 0;
    const step = () => {
      if (signal?.aborted) {
        const err = new DOMException('Aborted', 'AbortError');
        reject(err);
        return;
      }
      const size = 5 + Math.floor(Math.random() * 8);
      i = Math.min(text.length, i + size);
      onToken?.(text.slice(Math.max(0, i - size), i), text.slice(0, i));
      if (i >= text.length) {
        resolve({ text, doneReason: 'stop' });
        return;
      }
      setTimeout(step, 9 + Math.random() * 12);
    };
    setTimeout(step, 220);
  });
}

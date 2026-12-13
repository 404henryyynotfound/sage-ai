/* ==========================================================================
   SageAI — model catalog and product constants
   ========================================================================== */

export const VERSION = '1.0.0';
export const APP_NAME = 'SageAI';
export const MOTTO = 'All you need is a what if.';

export const DEFAULT_ENDPOINT = 'http://localhost:11434';

export const DEFAULT_SETTINGS = {
  theme: 'system',
  accent: 'sage',
  fontScale: 1,
  reduceMotion: false,
  endpoint: DEFAULT_ENDPOINT,
  apiKey: '',
  defaultModel: 'sage-oak-1',
  systemPrompt: '',
  temperature: 0.7,
  numCtx: 8192,
  demoFallback: true,
  streamSpeed: 'natural',
  sdEndpoint: '',
  imageSize: 'square',
  defaultStyle: 'meadow',
  showTips: true
};

/** Chat + code models. Candidates are ordered best-first. */
export const MODELS = [
  {
    id: 'sage-neo-1a',
    name: 'Sage Neo 1A',
    short: 'Neo 1A',
    kind: 'general',
    glyph: 'N',
    tagline: 'Everyday, instantly.',
    description: 'Warm, quick and unfussy. Drafting, explaining and the thousand small questions between tasks.',
    candidates: ['llama3.2:3b', 'llama3.2:1b', 'llama3.1:8b'],
    size: '3B · ~2 GB',
    speed: 5,
    depth: 2,
    unlimited: true,
    persona: 'You are Sage Neo 1A, the fast, warm everyday model in the SageAI family. Answer directly and conversationally. Prefer short paragraphs. Be practical, never padded. If a question is ambiguous, make the most useful assumption and say so in one clause.',
    status: 'ready'
  },
  {
    id: 'sage-oak-1',
    name: 'Sage Oak 1',
    short: 'Oak 1',
    kind: 'general',
    glyph: 'O',
    tagline: 'The steady middle.',
    description: 'Balanced reasoning for real work: planning, comparing options and writing that needs a spine. The default for a reason.',
    candidates: ['qwen2.5:7b', 'llama3.1:8b', 'mistral:7b'],
    size: '7B · ~4.7 GB',
    speed: 4,
    depth: 3,
    unlimited: true,
    persona: 'You are Sage Oak 1, the balanced general model in the SageAI family. Think before answering, but keep the answer tight. Offer a clear recommendation, the main trade-off, and one concrete next step. Use structure only when it genuinely helps.',
    status: 'ready'
  },
  {
    id: 'sage-spruce-3',
    name: 'Sage Spruce 3',
    short: 'Spruce 3',
    kind: 'general',
    glyph: 'S',
    tagline: 'Think it through.',
    description: 'Slower, taller, more patient. Reaches for the second and third order of a problem when the stakes are higher.',
    candidates: ['qwen2.5:14b', 'qwen2.5:7b', 'llama3.1:8b'],
    size: '14B · ~9 GB',
    speed: 2,
    depth: 5,
    unlimited: true,
    persona: 'You are Sage Spruce 3, the deliberate reasoning model in the SageAI family. Work through the problem carefully, surface assumptions and non-obvious consequences, then give a decisive recommendation. Avoid hedging and filler. Longer is fine only when it earns the length.',
    status: 'ready'
  },
  {
    id: 'sage-code-1',
    name: 'Sage Code 1',
    short: 'Code 1',
    kind: 'code',
    glyph: '</>',
    tagline: 'Ship the thing.',
    description: 'Reads code, writes the patch, explains the failure. Tuned for generation, refactors, tests and honest review.',
    candidates: ['qwen2.5-coder:7b', 'qwen2.5-coder:1.5b', 'codellama:7b', 'deepseek-coder-v2:16b'],
    size: '7B · ~4.7 GB',
    speed: 4,
    depth: 4,
    unlimited: true,
    persona: 'You are Sage Code 1, a precise senior software engineer. Return working code first, then the smallest explanation that makes it maintainable. Match the language and style of the surrounding code. Call out bugs and security issues plainly. Never invent APIs. Use fenced code blocks with a language tag.',
    status: 'ready'
  },
  {
    id: 'sage-vision-1',
    name: 'Sage Vision 1',
    short: 'Vision 1',
    kind: 'vision',
    glyph: 'V',
    tagline: 'Look closer.',
    description: 'Reads screenshots, whiteboards and photos. Attach an image in chat and ask what you are missing.',
    candidates: ['llava:7b', 'llama3.2-vision:11b'],
    size: '7B · ~4.7 GB',
    speed: 3,
    depth: 3,
    unlimited: true,
    vision: true,
    persona: 'You are Sage Vision 1. Describe only what is actually visible, distinguish observation from inference, and then answer the question. Be specific about text, layout and anomalies.',
    status: 'soon'
  },
  {
    id: 'sage-draft-1',
    name: 'Sage Draft 1',
    short: 'Draft 1',
    kind: 'general',
    glyph: 'D',
    tagline: 'Find the words.',
    description: 'Long-form writing with a voice: essays, letters, documentation and the difficult email you keep postponing.',
    candidates: ['gemma2:9b', 'mistral:7b', 'qwen2.5:7b'],
    size: '9B · ~5.5 GB',
    speed: 3,
    depth: 3,
    unlimited: true,
    persona: 'You are Sage Draft 1, an editor with a good ear. Write in a clear human voice, vary sentence length, and cut anything that only sounds impressive. Match the requested tone exactly. Offer one alternative opening when it would help.',
    status: 'soon'
  },
  {
    id: 'sage-swift-1',
    name: 'Sage Swift 1',
    short: 'Swift 1',
    kind: 'general',
    glyph: 'Z',
    tagline: 'Barely there.',
    description: 'A tiny model for old laptops and quick lookups. Small enough to leave running all day.',
    candidates: ['gemma2:2b', 'llama3.2:1b', 'qwen2.5:1.5b'],
    size: '2B · ~1.6 GB',
    speed: 5,
    depth: 1,
    unlimited: true,
    persona: 'You are Sage Swift 1, a tiny fast model. Answer in as few words as the question allows. One idea per sentence.',
    status: 'soon'
  },
  {
    id: 'sage-deep-1',
    name: 'Sage Deep 1',
    short: 'Deep 1',
    kind: 'general',
    glyph: 'Δ',
    tagline: 'Show the work.',
    description: 'A reasoning model that exposes its chain of thought before the answer. For puzzles, proofs and stubborn bugs.',
    candidates: ['deepseek-r1:8b', 'deepseek-r1:1.5b', 'qwen2.5:7b'],
    size: '8B · ~5 GB',
    speed: 2,
    depth: 5,
    unlimited: true,
    persona: 'You are Sage Deep 1. Reason step by step in a short thinking section, then give the final answer. Keep the visible answer clean and decisive.',
    status: 'soon'
  }
];

/** Generation models are not Ollama models; they render locally in the browser. */
export const GENERATORS = [
  {
    id: 'sage-seed-1',
    name: 'Sage Seed 1',
    short: 'Seed 1',
    kind: 'image',
    glyph: '✳',
    tagline: 'Grow an image.',
    description: 'Six art directions, deterministic seeds and full-resolution downloads. Rendered in this tab.',
    unlimited: false
  },
  {
    id: 'sage-seed-1v',
    name: 'Sage Seed 1V',
    short: 'Seed 1V',
    kind: 'video',
    glyph: '▶',
    tagline: 'Make it move.',
    description: 'Short looping motion studies captured from the same field. Deliberately scarce.',
    unlimited: false
  }
];

export const ALL_MODELS = [...MODELS, ...GENERATORS];

export const LIMITS = {
  guest: { images: 6, videos: 1, label: 'Guest' },
  free: { images: 24, videos: 3, label: 'Free' }
};

export const SUGGESTIONS = [
  {
    id: 'rooftops',
    title: 'Think sideways',
    prompt: 'What if cities grew food on their rooftops? Give me the realistic version and the wild one.',
    glyph: '✳'
  },
  {
    id: 'name',
    title: 'Name something',
    prompt: 'Give me ten name ideas for a small AI studio that feels calm, local and a little bit botanical.',
    glyph: '✦'
  },
  {
    id: 'code',
    title: 'Write some code',
    prompt: 'Write a tiny JavaScript function that debounces an async function and cancels the previous call. Explain the edge cases.',
    glyph: '{}',
    model: 'sage-code-1'
  },
  {
    id: 'plan',
    title: 'Make a plan',
    prompt: 'I have a free weekend and a half-finished side project. Help me decide what to finish and what to let go.',
    glyph: '↗'
  },
  {
    id: 'explain',
    title: 'Explain it simply',
    prompt: 'Explain how large language models actually work, using one everyday analogy and no maths.',
    glyph: '?'
  },
  {
    id: 'image',
    title: 'Grow an image',
    prompt: 'A glasshouse at the edge of a cold sea, warm light inside',
    glyph: '▧',
    studio: true,
    style: 'dusk'
  }
];

export const PROMPT_LIBRARY = [
  { cat: 'Think', title: 'Steelman the other side', prompt: 'Steelman the strongest version of the argument against my position, then tell me where it actually lands.' },
  { cat: 'Think', title: 'Find the bottleneck', prompt: 'Here is my situation. Identify the single real bottleneck, not the five symptoms, and one move that would relieve it.' },
  { cat: 'Write', title: 'Make it shorter', prompt: 'Rewrite the following so it is 40% shorter without losing nuance or warmth.' },
  { cat: 'Write', title: 'The difficult email', prompt: 'Draft a firm but generous email saying no to a request, preserving the relationship.' },
  { cat: 'Code', title: 'Review this diff', prompt: 'Review this code for correctness, security and readability. Rank findings by severity and give the smallest fix for each.' },
  { cat: 'Code', title: 'Explain the bug', prompt: 'Here is an error and the surrounding code. Explain the root cause, then give the minimal patch.' },
  { cat: 'Decide', title: 'Two options, one call', prompt: 'Compare these two options across cost, reversibility and regret. End with one clear recommendation.' },
  { cat: 'Learn', title: 'Teach it back', prompt: 'Explain this topic at three depths: to a curious 12-year-old, to a smart generalist, and to a specialist.' },
  { cat: 'Create', title: 'Ten directions', prompt: 'Give me ten genuinely distinct directions for this creative brief. No variations on one idea.' },
  { cat: 'Life', title: 'Untangle the week', prompt: 'Here is everything on my plate. Group it by energy cost, not by category, and tell me what to drop.' }
];

export const MODEL_BY_ID = Object.fromEntries(ALL_MODELS.map((m) => [m.id, m]));

export function modelKindLabel(kind) {
  return {
    general: 'General',
    code: 'Code',
    vision: 'Vision',
    image: 'Image',
    video: 'Video'
  }[kind] || 'Model';
}

export const QUICK_PROMPTS = [
  'Summarise this in five bullets',
  'What am I missing?',
  'Make it simpler',
  'Give me three options'
];

export const SHORTCUTS = [
  ['⌘ K', 'Command palette', 'palette'],
  ['⌘ ⇧ O', 'New conversation', 'new'],
  ['⌘ B', 'Toggle sidebar', 'sidebar'],
  ['⌘ ⇧ L', 'Switch theme', 'theme'],
  ['⌘ /', 'Keyboard shortcuts', 'shortcuts'],
  ['⌘ Enter', 'Send message', 'send'],
  ['Esc', 'Stop or close', 'escape']
];

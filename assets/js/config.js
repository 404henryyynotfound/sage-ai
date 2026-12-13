/* ==========================================================================
   SageAI — WebLLM model catalog and product constants
   ========================================================================== */

export const VERSION = '1.0.0';
export const APP_NAME = 'SageAI';
export const MOTTO = 'All you need is a what if.';

export const DEFAULT_WEBLLM_MODEL = 'Llama-3.2-1B-Instruct-q4f32_1-MLC';

export const DEFAULT_SETTINGS = {
  theme: 'system',
  accent: 'sage',
  fontScale: 1,
  reduceMotion: false,
  webllmModel: DEFAULT_WEBLLM_MODEL,
  modelOverrides: {},
  defaultModel: 'sage-oak-1',
  systemPrompt: '',
  temperature: 0.7,
  maxTokens: 2048,
  demoFallback: true,
  streamSpeed: 'natural',
  sdEndpoint: '',
  imageSize: 'square',
  defaultStyle: 'meadow',
  showTips: true
};

function withWebLLMFields(model) {
  const mlcId = model.webllmModel || model.webllmId || model.mlcId || DEFAULT_WEBLLM_MODEL;
  return {
    ...model,
    webllmModel: mlcId,
    webllmId: mlcId,
    mlcId
  };
}

/** Chat + code models mapped to WebLLM / MLC prebuilt model IDs. */
export const MODELS = [
  {
    id: 'sage-neo-1a',
    name: 'Sage Neo 1A',
    short: 'Neo 1A',
    kind: 'general',
    glyph: 'N',
    tagline: 'Everyday, instantly.',
    description: 'Warm, quick and unfussy. Drafting, explaining and the thousand small questions between tasks.',
    webllmModel: 'Llama-3.2-1B-Instruct-q4f32_1-MLC',
    candidates: [
      'Llama-3.2-1B-Instruct-q4f32_1-MLC',
      'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
      'Llama-3.2-3B-Instruct-q4f32_1-MLC'
    ],
    size: '1B · ~0.7 GB',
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
    webllmModel: 'Llama-3.2-3B-Instruct-q4f32_1-MLC',
    candidates: [
      'Llama-3.2-3B-Instruct-q4f32_1-MLC',
      'Qwen2.5-3B-Instruct-q4f32_1-MLC',
      'Mistral-7B-Instruct-v0.3-q4f16_1-MLC'
    ],
    size: '3B · ~1.8 GB',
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
    webllmModel: 'Qwen2.5-7B-Instruct-q4f16_1-MLC',
    candidates: [
      'Qwen2.5-7B-Instruct-q4f16_1-MLC',
      'Llama-3.1-8B-Instruct-q4f16_1-MLC',
      'Llama-3.2-3B-Instruct-q4f32_1-MLC'
    ],
    size: '7B · ~4.3 GB',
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
    webllmModel: 'Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC',
    candidates: [
      'Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC',
      'Qwen2.5-Coder-1.5B-Instruct-q4f32_1-MLC',
      'Qwen2.5-3B-Instruct-q4f32_1-MLC'
    ],
    size: '7B · ~4.3 GB',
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
    webllmModel: 'Phi-3.5-vision-instruct-q4f16_1-MLC',
    candidates: [
      'Phi-3.5-vision-instruct-q4f16_1-MLC',
      'Llama-3.2-3B-Instruct-q4f32_1-MLC'
    ],
    size: '4B · ~2.8 GB',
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
    webllmModel: 'gemma-2-2b-it-q4f16_1-MLC',
    candidates: [
      'gemma-2-2b-it-q4f16_1-MLC',
      'Llama-3.2-3B-Instruct-q4f32_1-MLC'
    ],
    size: '2B · ~1.5 GB',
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
    description: 'A tiny model for fast load times and quick lookups in the browser.',
    webllmModel: 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
    candidates: [
      'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
      'SmolLM2-1.7B-Instruct-q4f16_1-MLC'
    ],
    size: '1.5B · ~1.0 GB',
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
    description: 'A reasoning model for puzzles, proofs and stubborn bugs.',
    webllmModel: 'DeepSeek-R1-Distill-Qwen-7B-q4f16_1-MLC',
    candidates: [
      'DeepSeek-R1-Distill-Qwen-7B-q4f16_1-MLC',
      'Qwen2.5-3B-Instruct-q4f32_1-MLC'
    ],
    size: '7B · ~4.3 GB',
    speed: 2,
    depth: 5,
    unlimited: true,
    persona: 'You are Sage Deep 1. Reason step by step in a short thinking section, then give the final answer. Keep the visible answer clean and decisive.',
    status: 'soon'
  }
].map(withWebLLMFields);

/** Generation models render locally in the browser rather than via WebLLM text chat. */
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

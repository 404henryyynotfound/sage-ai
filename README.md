# SageAI

**All you need is a what if.**

A small, calm, local-first AI workspace. SageAI is a static front end powered by [WebLLM](https://webllm.mlc.ai/): models download once and run directly inside your browser via WebGPU. No separate server, no build step, no backend, no analytics.

Live at **[sage-ai.surge.sh](https://sage-ai.surge.sh)** — mirrored on [GitHub Pages](https://404henryyynotfound.github.io/sage-ai/).

---

## What is in here

- **Chat** with a small family of in-browser models, streamed token by token over WebGPU.
- **Sage Code 1** for generation, refactors, tests and honest review. Conversation and code are unlimited.
- **Sage Seed Studio** for images and short motion loops. These are rendered in your browser with a deterministic procedural engine, so they work offline and without WebGPU.
- **Free local accounts** with a PBKDF2-stretched password. Everything stays in this browser.
- **Light, dark and system themes**, four quiet accents, and a command palette (`Ctrl/⌘ K`).
- **A demo engine** so browsers without WebGPU (or sessions before a model finishes downloading) remain fully explorable. Demo replies are clearly marked.

## The model family

| Sage model | Job | Default WebLLM model ID |
| --- | --- | --- |
| Sage Neo 1A | Everyday, instantly | `Llama-3.2-1B-Instruct-q4f32_1-MLC` |
| Sage Oak 1 | The steady middle (default) | `Llama-3.2-3B-Instruct-q4f32_1-MLC` |
| Sage Spruce 3 | Think it through | `Qwen2.5-7B-Instruct-q4f16_1-MLC` |
| Sage Code 1 | Ship the thing | `Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC` |
| Sage Vision 1 | Look closer (soon) | `Phi-3.5-vision-instruct-q4f16_1-MLC` |
| Sage Draft 1 | Find the words (soon) | `gemma-2-2b-it-q4f16_1-MLC` |
| Sage Swift 1 | Barely there (soon) | `Qwen2.5-1.5B-Instruct-q4f32_1-MLC` |
| Sage Deep 1 | Show the work (soon) | `DeepSeek-R1-Distill-Qwen-7B-q4f16_1-MLC` |
| Sage Seed 1 | Grow an image | browser renderer |
| Sage Seed 1V | Make it move | browser renderer |

SageAI loads the selected MLC model directly in your browser and caches its weights locally in Cache Storage / IndexedDB. You can override any model mapping from **Models** or adjust generation settings in **Settings**.

## Run it locally

Any static server works. From this directory:

```bash
python3 -m http.server 8099
# then open http://localhost:8099

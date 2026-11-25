// Minimal client for OpenAI-compatible chat-completions APIs
// (Google Gemini, Groq, OpenRouter, Ollama). Uses built-in fetch; no extra dependency.
import { config } from './config.js';

class ProviderError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

const resolvedModels = new Map(); // configured name -> model actually available

async function listModels() {
  const res = await fetch(`${config.baseURL}/models`, { headers: headers() });
  if (!res.ok) return [];
  const json = await res.json();
  return (json.data || []).map((m) => String(m.id).replace(/^models\//, ''));
}

// If a default model has been retired, pick the newest plain "flash" model instead of failing.
async function replacementFor(model) {
  const ids = await listModels();
  const lite = /lite/.test(model);
  const pick = ids
    .filter((id) => /^gemini-[\d.]+-flash(-lite)?$/.test(id) && /lite/.test(id) === lite)
    .sort((a, b) => parseFloat(b.match(/[\d.]+/)[0]) - parseFloat(a.match(/[\d.]+/)[0]))[0];
  return { pick, ids };
}

function headers() {
  const h = { 'content-type': 'application/json' };
  if (config.apiKey) h.authorization = `Bearer ${config.apiKey}`;
  return h;
}

async function post(body, signal) {
  const configured = body.model;
  body = { ...body, model: resolvedModels.get(configured) || configured };
  let res = await fetch(`${config.baseURL}/chat/completions`, { method: 'POST', headers: headers(), body: JSON.stringify(body), signal });
  if (res.status === 404 && config.provider === 'gemini') {
    const { pick, ids } = await replacementFor(body.model);
    if (!pick) {
      throw new ProviderError(`Model "${body.model}" is not available. Set CHAT_MODEL in .env to one of: ${ids.slice(0, 15).join(', ')}`, 404);
    }
    console.warn(`Model "${body.model}" not available; using "${pick}". Set CHAT_MODEL / UTILITY_MODEL in .env to choose.`);
    resolvedModels.set(configured, pick);
    res = await fetch(`${config.baseURL}/chat/completions`, { method: 'POST', headers: headers(), body: JSON.stringify({ ...body, model: pick }), signal });
  }
  if (!res.ok) {
    const text = await res.text();
    let msg = text;
    try { const j = JSON.parse(text); msg = (Array.isArray(j) ? j[0] : j).error?.message || text; } catch { /* plain text */ }
    throw new ProviderError(`${config.provider} API error ${res.status}: ${msg.slice(0, 400)}`, res.status);
  }
  return res;
}

function extraParams(model) {
  // Gemini 2.5+ "thinking" models accept a reasoning effort; map our effort scale onto it.
  if (config.provider === 'gemini' && /gemini-(2\.5|[3-9])/.test(model) && !/lite/.test(model)) {
    const e = config.chatEffort;
    return { reasoning_effort: e === 'low' ? 'low' : e === 'medium' ? 'medium' : 'high' };
  }
  return {};
}

export async function streamChat({ model, system, messages, signal, onText }) {
  const res = await post({
    model, stream: true,
    messages: [{ role: 'system', content: system }, ...messages],
    ...extraParams(model),
  }, signal);

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '', text = '', usage = null, finish = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      let chunk;
      try { chunk = JSON.parse(data); } catch { continue; }
      const choice = chunk.choices?.[0];
      const delta = choice?.delta?.content;
      if (delta) { text += delta; onText?.(delta); }
      if (choice?.finish_reason) finish = choice.finish_reason;
      if (chunk.usage) usage = chunk.usage;
    }
  }
  return {
    text,
    stopReason: finish,
    model: resolvedModels.get(model) || model,
    usage: usage && { input_tokens: usage.prompt_tokens, output_tokens: usage.completion_tokens },
  };
}

// No max_tokens here: on "thinking" models it would also cap the hidden reasoning
// and could leave an empty reply. The prompts already ask for short output.
export async function complete({ model, system, content }) {
  const res = await post({
    model,
    messages: [{ role: 'system', content: system }, { role: 'user', content }],
  });
  const json = await res.json();
  return (json.choices?.[0]?.message?.content || '').trim();
}

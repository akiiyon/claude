import 'dotenv/config';
import path from 'node:path';

const int = (v, d) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : d);
const env = process.env;

// Providers other than Anthropic are reached through the OpenAI-compatible
// chat-completions API that Gemini, Ollama, Groq and OpenRouter all expose.
export const PROVIDERS = {
  anthropic: { keyEnv: 'ANTHROPIC_API_KEY', chat: 'claude-opus-5', utility: 'claude-haiku-4-5' },
  gemini: {
    keyEnv: 'GEMINI_API_KEY', baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
    chat: 'gemini-2.5-flash', utility: 'gemini-2.5-flash-lite', keyHelp: 'https://aistudio.google.com/apikey',
  },
  groq: { keyEnv: 'GROQ_API_KEY', baseURL: 'https://api.groq.com/openai/v1', chat: 'llama-3.3-70b-versatile', utility: 'llama-3.1-8b-instant' },
  openrouter: { keyEnv: 'OPENROUTER_API_KEY', baseURL: 'https://openrouter.ai/api/v1', chat: 'meta-llama/llama-3.3-70b-instruct:free', utility: 'meta-llama/llama-3.3-70b-instruct:free' },
  ollama: { keyEnv: null, baseURL: 'http://localhost:11434/v1', chat: 'qwen2.5:7b', utility: 'qwen2.5:7b' },
  'openai-compatible': { keyEnv: 'LLM_API_KEY', baseURL: '', chat: '', utility: '' },
};

function pickProvider() {
  if (env.PROVIDER) return env.PROVIDER.toLowerCase();
  if (env.ANTHROPIC_API_KEY) return 'anthropic';
  if (env.GEMINI_API_KEY) return 'gemini';
  return 'anthropic';
}

const provider = pickProvider();
if (!PROVIDERS[provider]) throw new Error(`Unknown PROVIDER "${provider}". Use one of: ${Object.keys(PROVIDERS).join(', ')}`);
const preset = PROVIDERS[provider];
// A Claude model name left in .env must not be sent to another provider.
const model = (v, d) => (v && (provider === 'anthropic' || !v.startsWith('claude')) ? v : d);

export const config = {
  port: int(env.PORT, 3000),
  appToken: env.APP_TOKEN || '',
  dataDir: path.resolve(env.DATA_DIR || './data'),

  provider,
  apiKey: preset.keyEnv ? env[preset.keyEnv] || '' : 'ollama',
  keyEnv: preset.keyEnv,
  keyHelp: preset.keyHelp || null,
  baseURL: (env.LLM_BASE_URL || preset.baseURL || '').replace(/\/$/, ''),

  chatModel: model(env.CHAT_MODEL, preset.chat),
  chatEffort: env.CHAT_EFFORT || 'medium',
  utilityModel: model(env.UTILITY_MODEL, preset.utility),
  enableFallbacks: (env.ENABLE_FALLBACKS ?? 'true') !== 'false',

  voyageKey: env.VOYAGE_API_KEY || '',
  voyageModel: env.VOYAGE_MODEL || 'voyage-3.5',

  topK: int(env.TOP_K, 8),
  maxContextChars: int(env.MAX_CONTEXT_CHARS, 14000),
  historyTurns: int(env.HISTORY_TURNS, 6),

  chunkSize: 1400, // characters (~350 tokens)
  chunkOverlap: 200,
  maxUploadMB: 50,
};

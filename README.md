# Arya: AI Hydro-Mechanical Design Consultant

**Arya** is an AI consultant for hydro-mechanical (HM) works on **Hydro Electric (HEP)** and **Pumped Storage (PSP)** projects: gates, hoists, trash racks, stoplogs, penstocks, steel liners and bifurcations.

It answers from **IS codes** (IS 4622, IS 11639 Parts 1–3, IS 4623, IS 11388, IS 6938, IS 10210, IS 11855 and others) and from **your own design documents**. It reasons like a senior consultant, cites the clauses it relies on, and **gets better with every consultation**.

![Arya welcome screen](docs/images/welcome.png)

## Features

- **Consultant-grade answers:** each answer is structured as Understanding → Code basis → Analysis → Recommendation → Risks & checks → References. Clickable `[S1]` citations show the exact source passage.
- **Your knowledge base:** upload PDF, DOCX, TXT or MD codes, DBRs, calculations and specifications. Clause-aware indexing keeps clause numbers, section headings and page numbers. You can scope a question to a single document.
- **Grows with use:** Arya learns project facts, preferences and corrections from conversations. 👍 answers become validated knowledge, and 👎 lets you teach a correction. Everything is reviewable and can be forgotten.
- **Progress and achievements:** Arya rises through engineering ranks (Graduate Engineer → Distinguished Expert) as its knowledge grows. Mastery bars track six HM areas. You earn badges, streaks and getting-started quests.
- **Polished UI:** animated avatar that shows when it's thinking or speaking, live streaming answers with a Stop button, light/dark theme, conversation search/rename/delete, Markdown export, optional read-aloud, keyboard shortcuts, and a mobile layout.
- **Choice of AI:** Anthropic Claude (best quality) or **Google Gemini free tier**. Groq, OpenRouter and a local Ollama also work.
- **Runs anywhere:** `npm start`, Docker, or a **no-admin Windows bundle** with portable Node.js.

| Consultation with cited sources | Progress & badges |
|---|---|
| ![chat](docs/images/chat.png) | ![progress](docs/images/progress.png) |

## Quick start

```bash
npm install
cp .env.example .env     # add GEMINI_API_KEY (free) or ANTHROPIC_API_KEY
npm start                # → http://localhost:3000
```

- **Windows without admin rights:** extract the Windows bundle (portable Node.js in a `node` folder next to `start-arya.bat`) and double-click `start-arya.bat`. It asks for your key on first run, detects the company proxy and certificates, and opens the browser.
- **Docker:** `docker build -t arya . && docker run -p 3000:3000 --env-file .env -v arya-data:/app/data arya`

On first start, four curated **starter notes** are loaded (IS 4622, IS 11639, other HM codes, HEP/PSP practice). Then open **📚 Knowledge → Add documents** and upload your licensed code PDFs and project documents.

## Configuration (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `PROVIDER` | auto | `anthropic`, `gemini`, `groq`, `openrouter`, `ollama`, `openai-compatible`. Auto uses Anthropic if its key is set, otherwise Gemini. |
| `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | — | One is required. Gemini has a free tier: https://aistudio.google.com/apikey |
| `CHAT_MODEL` / `UTILITY_MODEL` | provider default | Answering model / cheap background model (learning, summaries) |
| `CHAT_EFFORT` | `medium` | Reasoning depth: `low` / `medium` / `high` (Anthropic also accepts `xhigh` / `max`) |
| `ENABLE_FALLBACKS` | `true` | Anthropic server-side refusal fallback. Set `false` behind Bedrock, Vertex or proxies. |
| `VOYAGE_API_KEY` | — | Optional. Enables hybrid semantic + keyword search. |
| `TOP_K`, `MAX_CONTEXT_CHARS`, `HISTORY_TURNS` | 8, 14000, 6 | Token budget controls |
| `APP_TOKEN` | — | Optional shared access token (the UI asks for it once) |
| `PORT`, `DATA_DIR` | 3000, `./data` | Server port and storage folder |

## How it works

```
Question ─► Retrieve (BM25 + optional embeddings, clause/code boosts, authority weighting)
         ─► Prompt   (consultant system prompt + labelled [S#] sources + rolling summary)
         ─► Answer   (streamed over SSE from Claude or Gemini)
         ─► Learn    (background: extract facts/corrections → memory; summarise long chats)
```

- **New to RAG/LLMs?** [docs/GUIDE.md](docs/GUIDE.md) explains every concept from scratch.
- **Joining as a developer?** [NOTES.md](NOTES.md) walks through the code, the request flow, and the things to watch out for.

## API

| Method | Path | |
|---|---|---|
| POST | `/api/chat` | `{question, conversationId?, docIds?}` → SSE events: `conversation`, `sources`, `delta`, `done`, `error` |
| GET / PATCH / DELETE | `/api/conversations[/:id]` | List, get, rename (`{title}`), delete |
| GET / POST / DELETE | `/api/documents[/:id]` | Multipart upload: `files[]`, `type` (code/design/note), `project`, `component`, `title` |
| GET / POST / DELETE | `/api/memories[/:id]` | Learned knowledge (POST `{text, kind}` to teach) |
| POST | `/api/feedback` | `{conversationId, messageId, rating: up/down, comment?}` |
| GET | `/api/progress` | Arya's XP, rank and domain mastery, plus the engineer's badges, quests and streak |
| GET | `/api/search?q=` | Inspect retrieval results |
| GET | `/api/health`, `/api/stats` | Provider, key status, counts |

## Development

```bash
npm run dev      # auto-restart on changes
npm test         # unit + end-to-end API tests (no API key or network needed)
```

CI runs the tests on Node 20 and 22 (`.github/workflows/arya-ci.yml`).

```
server/   app.js (routes) · index.js (boot) · chat.js (orchestration) · knowledge.js (retrieval)
          chunker.js · bm25.js · embeddings.js · ingest.js · llm.js · openai-compat.js
          prompts.js · progress.js (gamification) · store.js · config.js · seed.js
public/   index.html · styles.css · app.js · markdown.js · favicon.svg
seed/     starter knowledge notes      test/   node:test suites      docs/   guides & images
```

## Security & privacy

- All data (documents, conversations, learned notes) stays in `DATA_DIR` on your server. Back it up.
- Questions and retrieved passages are sent to the AI provider you configure. On **Gemini's free tier**, Google may use prompts to improve its products, so check your company policy before uploading confidential documents.
- Set `APP_TOKEN` before exposing Arya on a network, and put it behind HTTPS (for example nginx) for anything beyond a LAN.
- Security headers are set: CSP, `nosniff`, `X-Frame-Options`. Chat is rate-limited, and uploads are type- and size-checked.

## Disclaimer

The bundled starter notes are **summaries for orientation, not BIS code text**. Upload licensed copies for clause-accurate citations. Arya is an advisory tool, and the engineer of record remains responsible for the design.

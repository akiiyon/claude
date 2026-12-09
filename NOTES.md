# Arya: Developer Notes

> Read this before you change anything. It explains **what** Arya is, **how** a request flows through the code, the **concepts** behind each piece, and the **gotchas** that have already bitten someone (or nearly did). For a non-technical introduction to RAG and LLMs, see `docs/GUIDE.md`.

---

## 1. The one-minute mental model

Arya is a **chat app with a librarian in front of the AI**.

1. The user asks a question.
2. The server **searches our own library** (IS codes, design documents, things Arya has learned) for the most relevant passages.
3. It sends those passages, plus a carefully written "act like a senior HM consultant" instruction, to an AI model (Claude or Gemini).
4. The model's answer is **streamed** back word by word, with `[S1]`-style citations pointing at the passages.
5. After answering, a cheap background call **extracts anything worth remembering** and saves it to the library. That's how Arya "grows".

Everything else (the avatar, XP, badges, upload, export) is product polish around that loop.

**Stack:** Node.js 20+, Express 5, plain HTML/CSS/JS (no build step), JSON-file storage, Anthropic SDK, or a small OpenAI-compatible client for Gemini, Groq, OpenRouter and Ollama.

---

## 2. Run it in two minutes

```bash
npm install
cp .env.example .env          # put GEMINI_API_KEY=... (free) or ANTHROPIC_API_KEY=...
npm run dev                   # http://localhost:3000, restarts on file changes
npm test                      # all tests; no API key or network needed
```

Data lives in `./data/*.json`. Delete the folder to reset Arya; the starter notes are re-seeded on the next start.

---

## 3. Where things live

```
server/
  index.js         Boot: build search index, seed starter notes, listen on PORT
  app.js           createApp(): all HTTP routes, security headers, auth, rate limit, error mapping
  config.js        Reads .env once. Provider presets (anthropic, gemini, groq, openrouter, ollama)
  store.js         Tiny JSON "database": one file per collection, debounced atomic writes
  ingest.js        File → pages of text (pdf-parse, mammoth, plain text)
  chunker.js       Pages → clause-aware chunks (clause no., heading path, page) + IS code detection
  bm25.js          Keyword search index, tokenizer, HM synonym expansion
  embeddings.js    Optional Voyage embeddings + cosine similarity
  knowledge.js     Add/delete documents & memories, hybrid search, re-ranking, stats
  prompts.js       The consultant SYSTEM_PROMPT, learning prompt, summary prompt, user-turn builder
  llm.js           "Ask the model": Anthropic path (streaming + caching + thinking) or delegates to…
  openai-compat.js …the OpenAI-compatible client (Gemini etc.), SSE parsing, model auto-replacement
  chat.js          The orchestration: retrieve → stream answer → save → learn → summarise; feedback
  progress.js      Gamification, all *derived* from existing data (XP, ranks, mastery, badges, quests)
  seed.js          Loads seed/knowledge/*.md on first run
public/
  index.html       Layout, avatar <template>, drawers, dialog
  styles.css       Design tokens (light/dark), components, animations, responsive rules
  app.js           All UI behaviour (one IIFE, vanilla JS)
  markdown.js      Small *safe* Markdown renderer (escape first, then format)
test/              node:test suites: chunker/BM25 unit tests, progress tests, end-to-end API tests
start-arya.bat     No-admin Windows launcher (portable Node, first-run key prompt, proxy detection)
```

---

## 4. How a question flows through the code

Follow this once with a debugger or `console.log` and the whole app will make sense.

```
public/app.js  ask_()                       POST /api/chat {question, conversationId, docIds?}
  │                                          reads the response body as a stream (fetch + reader)
  ▼
server/app.js  POST /api/chat               validates input, opens an SSE response,
  │                                          wires res.on('close') → AbortController
  ▼
server/chat.js answer()
  1. getOrCreateConversation()               → event: conversation {id, title}
  2. build retrievalQuery                     short follow-ups ("and for PSP?") get the previous question prepended
  3. knowledge.search()                       → event: sources [{n, title, code, clause, page, preview}]
  4. prompts.buildUserTurn()                  <conversation_summary> + <sources>[S1]…</sources> + <question>
  5. llm.streamAnswer()                       → event: delta "text…" (many times)
  6. save Q + A (+ sources) in conversation   → event: done {messageId, usage}
  7. learn() and compact()                    background, after the response has ended
```

**Retrieval in detail** (`knowledge.search`):
1. BM25 keyword ranking (top 40), plus embedding ranking if `VOYAGE_API_KEY` is set.
2. **Reciprocal Rank Fusion:** `score += 1 / (60 + rank)` from each list.
3. **Authority weights:** code ×1.15 > design ×1.0 > note ×0.95 > learned memory ×0.85.
4. **Boosts:** the question mentions the document's IS code → ×1.5; mentions a clause such as "5.2.3" that the chunk contains → ×1.4.
5. **Caps:** at most 4 chunks per document, about 14,000 characters total, and `TOP_K` chunks.

**Upload flow:** `POST /api/documents` (multer, in memory) → `ingest.extractPages` → `chunker.toSections` → `chunkSections` → optional embeddings → `store.insertMany('chunks')` → `index.add()`. The document is searchable immediately, with no restart.

**Feedback flow:** 👍 saves a `validated_answer` memory (a Q&A summary plus the codes it used). 👎 with a comment saves a `correction` memory. Both are retrieved in future answers.

**Progress flow:** `GET /api/progress` recomputes everything from documents, chunks, memories, conversations and feedback. The browser keeps the last snapshot in `localStorage` and celebrates the difference (XP pop-up, promotion toast, badge toast, confetti).

---

## 5. Concepts you need (short versions)

| Concept | What it means here |
|---|---|
| **LLM** | The AI model (Claude or Gemini). Brilliant at reasoning and writing, but knows nothing about *our* documents and can invent facts ("hallucinate"). |
| **Token** | The unit models read and write, roughly 4 characters. We pay per token, so we limit what we send. |
| **Context window** | Everything the model sees in one request: system prompt + history + sources + question. |
| **RAG** | Retrieval-Augmented Generation: search first, then answer from what was found. The core of Arya. |
| **Chunking** | Splitting documents into ~1,400-character pieces. Ours is *structure-aware*: it splits on clause headings (`5.2.3 Title`), keeps the heading path and page, merges tiny clauses under the same parent, and splits huge ones with overlap. |
| **BM25** | Classic keyword ranking. Rare words count more, repeated words count with diminishing returns, long chunks are normalised. Clause numbers are kept as tokens. |
| **Embeddings** | Number vectors that represent meaning, used for paraphrase matching. Optional (Voyage). |
| **RRF** | Merging two ranked lists by rank, not raw score. Robust and simple. |
| **System prompt** | Standing instructions: persona, the 5-step consultant method, evidence rules (never invent clause numbers), output format. |
| **Prompt caching** (Anthropic) | The system prompt is marked cacheable; repeat requests read it at about 10% of the cost. Only works if the prompt is byte-identical every time. |
| **Adaptive thinking / effort** | The model decides how much to reason; `CHAT_EFFORT` sets the overall depth and cost. Gemini receives it as `reasoning_effort`. |
| **SSE** | Server-Sent Events: lines of `event: x` / `data: {...}` separated by a blank line, over a normal HTTP response. We use `fetch` + a stream reader (not `EventSource`) because we need POST. |
| **Memory / learning** | Facts are stored as retrievable text, not by retraining the model. Instant, reviewable and reversible. |
| **Rolling summary** | Only the last `HISTORY_TURNS` exchanges are sent word for word; older ones are condensed by the cheap model. |
| **Provider abstraction** | `config.provider` decides whether `llm.js` uses the Anthropic SDK or `openai-compat.js`. Everything else is provider-agnostic. |
| **Derived state** | Gamification has no counters of its own. It's a pure function of the data, so it can never drift out of sync. |

---

## 6. Key points to observe (read this twice)

1. **Keep `SYSTEM_PROMPT` byte-stable.** No dates, user names or per-request text in it, or Anthropic prompt caching silently stops working (watch `cacheRead` in the answer footer). Per-request context goes in the *user turn* (`buildUserTurn`).
2. **Never let Arya invent clause numbers.** The prompt forbids it, and the data must not suggest fake ones either. That's why the seed notes use **unnumbered headings**: the chunker treats a numbered heading like `## 3 Skin plate` as clause 3, and Arya would then cite "Cl. 3" of a summary. Keep seed notes unnumbered.
3. **Design documents are not codes.** A DBR that says "IS 4622 adopted" must not be labelled `IS 4622` (`knowledge.addDocument` sets `code = null` for `type: design`). Otherwise citations would claim the DBR *is* the code.
4. **Guard against memory poisoning.** The learning prompt extracts only what the **user** stated, never the model's own claims. Otherwise one hallucination becomes "knowledge" and gets repeated forever. Learned items rank below codes, are labelled "Learned", and can be deleted in the UI. If you add auto-learning anywhere else, keep these rules.
5. **XSS safety in the UI.** Model output is untrusted. `markdown.js` **escapes HTML first** and only then adds formatting. Everywhere else, user or model text is inserted with `textContent` / `el(tag, cls, text)`, never `innerHTML`. The CSP forbids inline scripts. Keep all three.
6. **Streaming and aborts.** When the browser presses Stop or closes the tab, `res.on('close')` aborts the model request (no paying for unread tokens), and `chat.js` deletes a brand-new, empty conversation. Partial answers are not saved. Preserve this when touching `/api/chat`.
7. **SSE parsing:** events end with a **blank line** (`\n\n`). Both our client parser and `openai-compat.js` buffer partial chunks, because network chunks can split an event anywhere.
8. **`store.js` is single-process.** Data lives in memory, with debounced atomic writes (write a `.tmp` file, then rename). Don't run two server instances on the same `DATA_DIR`. For multi-user scale, replace it with Postgres + pgvector (the function signatures in `knowledge.js` can stay the same).
9. **The search index is in memory and rebuilt at boot** from `chunks.json`. Anything that adds or removes chunks or memories must also call `index.add` / `index.remove` (see `deleteDocument` and `deleteMemory`).
10. **Changing chunk size or chunker rules doesn't re-chunk existing documents.** Re-upload them, or write a re-index script.
11. **Token budget levers:** `TOP_K`, `MAX_CONTEXT_CHARS`, `HISTORY_TURNS`, `CHAT_EFFORT`, and the utility model choice. Check the token footer under each answer before and after any change.
12. **Provider quirks:**
    - **Gemini** retires models. On a 404, `openai-compat.js` lists the available models and switches to the newest `gemini-X-flash(-lite)` automatically.
    - The utility call has **no `max_tokens`**, because on "thinking" models the cap also eats the hidden reasoning and can return an empty reply.
    - A `CHAT_MODEL=claude-…` left in `.env` is ignored when the provider isn't Anthropic.
    - Server-side fallbacks (`ENABLE_FALLBACKS`) exist only on the Anthropic API.
13. **Friendly errors.** `app.js` maps 401/403, "API key not valid" and 429 to messages a non-developer understands. Keep new errors human-readable; the UI shows them directly.
14. **Gamification celebrations are per browser.** The diff is against `localStorage['arya.snapshot']`. The first load never celebrates; it only records the snapshot.
15. **The Windows `.bat` must keep CRLF line endings**, or `cmd.exe` misreads it. Editors on Mac/Linux can silently convert it, so check with `file start-arya.bat`.
16. **Tests must never call real AI APIs.** `test/api.test.js` starts a local stand-in for the provider and sets env vars *before* importing the server (config is read once at import).
17. **Starter notes are summaries, not BIS text.** BIS standards are copyrighted, so never paste code text into `seed/`. Users upload their own licensed copies.

---

## 7. How to… (common changes)

**Add a badge.** In `server/progress.js`, add a `badge(id, name, icon, desc, value, goal)` line using a value you can compute from existing data. The UI picks it up automatically. Add a test in `test/progress.test.js` if the logic isn't trivial.

**Add an HM domain** (a mastery card). Add `{ id, name, icon, re }` to `DOMAINS` in `progress.js`, and add 3 suggested questions under the same `id` in `SUGGESTIONS` in `public/app.js`.

**Add an AI provider.** If it speaks the OpenAI chat-completions format, add a preset to `PROVIDERS` in `config.js` (`keyEnv`, `baseURL`, `chat`, `utility`), plus a key line in `.env.example`. If not, write a sibling of `openai-compat.js` with `streamChat` and `complete`, and branch to it in `llm.js`.

**Support a new file type.** Add an extension branch in `ingest.extractPages` that returns `[{ page, text }]`, then add the extension to the `accept` attribute in `index.html`.

**Tune retrieval.** Change the weights and boosts in `knowledge.search`, or add synonyms in `bm25.js` (`SYNONYMS`). Verify with `GET /api/search?q=...` before and after.

**Change the consultant's behaviour.** Edit `SYSTEM_PROMPT` in `prompts.js`. Keep the evidence rules. Run a fixed list of 20–30 real questions before and after the change and compare the answers.

**Add authentication.** `APP_TOKEN` is a shared password. For real users, put Arya behind your identity provider (an OAuth proxy) and store `userId` on conversations and memories.

---

## 8. Debugging checklist

- **Answer ignores a document?** Call `GET /api/search?q=<the question>` to see exactly what was retrieved and with what score. Is the document type right? Did the chunker find clauses (see `data/chunks.json`)?
- **"Connection error"?** The network is blocking the AI host (`generativelanguage.googleapis.com` or `api.anthropic.com`), or a proxy is needed (`HTTPS_PROXY` plus `NODE_USE_ENV_PROXY=1`).
- **"No valid … API key"?** Check the key in `.env` and that the file is named exactly `.env`.
- **Costs higher than expected?** Look at the token footer. Large `in` numbers mean too many or too large sources; on Anthropic, `cached` near 0 means the prompt cache is broken (see point 1 above).
- **Scanned PDF upload fails?** It has no text layer. Run OCR first.
- **Server won't start: "Port 3000 is already in use"?** Set `PORT=3001` in `.env`.

---

## 9. Tests and CI

- `npm test` runs `node --test test/*.test.js`:
  - `core.test.js`: chunker and BM25 units.
  - `progress.test.js`: the level curve and the domain classifier.
  - `api.test.js`: the real Express app against a stand-in provider. It covers health/headers, seeding, upload and clause search, file rejection, SSE chat (event order, text, usage, history, background learning), feedback → validated memory → quest/badge, rename/delete, validation and 404s.
- CI (`.github/workflows/arya-ci.yml`) runs on Node 20 and 22 on every push and pull request.
- Before pushing, run `npm test`, `node --check public/app.js`, and click through the UI once (ask, stop, 👍, upload, dark mode, mobile width).

---

## 10. Release checklist

1. `npm test` is green, and you've done a manual pass of the UI in light, dark and mobile layouts.
2. `.env.example` documents every new variable.
3. README, this file and `docs/GUIDE.md` are updated for any behaviour change.
4. Rebuild the Windows bundle if launcher or server files changed (app files + `node_modules` (production only) + portable `node/` folder).
5. Remind users to back up `data/` before upgrading.

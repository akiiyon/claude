// End-to-end API tests: real Express app + a stand-in for the Gemini
// OpenAI-compatible API, so no API key or network access is needed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arya-test-'));
let mock, server, base;
const calls = [];

function startMock() {
  return new Promise((resolve) => {
    mock = http.createServer((req, res) => {
      let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
        const body = b ? JSON.parse(b) : {};
        calls.push({ url: req.url, body });
        if (body.stream) {
          res.setHeader('content-type', 'text/event-stream');
          for (const t of ['Design head is ', '62 m [S1].']) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`);
          res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 900, completion_tokens: 12 } })}\n\n`);
          return res.end('data: [DONE]\n\n');
        }
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ choices: [{ message: { content: '{"memories":[{"kind":"project_context","text":"Test PSP intake gate design head is 62 m."}]}' } }] }));
      });
    }).listen(0, () => resolve(mock.address().port));
  });
}

async function sse(body) {
  const res = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const text = await res.text();
  return text.split('\n\n').filter(Boolean).map((block) => ({
    event: block.match(/^event: (.*)$/m)?.[1], data: JSON.parse(block.match(/^data: (.*)$/m)?.[1] || 'null'),
  }));
}
const get = (p) => fetch(base + p).then((r) => r.json());
const until = async (fn, ms = 2000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 50)); } return false; };

before(async () => {
  const port = await startMock();
  Object.assign(process.env, {
    DATA_DIR: dataDir, PROVIDER: 'gemini', GEMINI_API_KEY: 'test-key', CHAT_MODEL: 'gemini-test', UTILITY_MODEL: 'gemini-test-lite',
    LLM_BASE_URL: `http://127.0.0.1:${port}/v1beta/openai`, APP_TOKEN: '', VOYAGE_API_KEY: '',
  });
  const { buildIndex } = await import('../server/knowledge.js');
  const { seedIfEmpty } = await import('../server/seed.js');
  const { createApp } = await import('../server/app.js');
  buildIndex();
  await seedIfEmpty();
  await new Promise((resolve) => { server = createApp().listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((r) => setTimeout(r, 300)); // let background learning finish
  const { store } = await import('../server/store.js');
  store.flushAll();
  server?.close(); mock?.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('health reports provider and key status; security headers are set', async () => {
  const res = await fetch(`${base}/api/health`);
  const h = await res.json();
  assert.equal(h.provider, 'gemini');
  assert.equal(h.keyConfigured, true);
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('starter knowledge is seeded and searchable', async () => {
  const docs = await get('/api/documents');
  assert.equal(docs.length, 4);
  const hits = await get('/api/search?q=penstock%20minimum%20thickness');
  assert.ok(hits.length > 0);
  assert.ok(hits.some((h) => h.code === 'IS 11639'));
});

test('upload indexes a design document with clause metadata', async () => {
  const form = new FormData();
  form.append('files', new Blob(['ABC PSP Intake Gate DBR\n3 DESIGN PARAMETERS\n3.1 Gate Size\nClear span 5.5 m.\n3.2 Design Head\nDesign head 62 m including transients.\n']), 'abc-dbr.txt');
  form.append('type', 'design');
  form.append('project', 'ABC PSP');
  const [r] = await (await fetch(`${base}/api/documents`, { method: 'POST', body: form })).json();
  assert.equal(r.ok, true);
  assert.equal(r.doc.project, 'ABC PSP');
  assert.equal(r.doc.code, null, 'design documents are not labelled as codes');
  const hits = await get('/api/search?q=design%20head%20clause%203.2');
  assert.equal(hits[0].docId, r.doc.id);
  assert.match(hits[0].clause, /3/);
});

test('unsupported file types are rejected per file', async () => {
  const form = new FormData();
  form.append('files', new Blob(['MZ']), 'virus.exe');
  const [r] = await (await fetch(`${base}/api/documents`, { method: 'POST', body: form })).json();
  assert.equal(r.ok, false);
  assert.match(r.error, /Unsupported file type/);
});

let conversationId, messageId;
test('chat streams sources, text and done; saves the exchange; learns in background', async () => {
  const events = await sse({ question: 'What is the design head of the ABC PSP intake gate?' });
  const names = events.map((e) => e.event);
  assert.deepEqual([names[0], names[1]], ['conversation', 'sources']);
  assert.equal(names.at(-1), 'done');
  const text = events.filter((e) => e.event === 'delta').map((e) => e.data).join('');
  assert.equal(text, 'Design head is 62 m [S1].');
  assert.ok(events[1].data.length > 0, 'retrieved sources');

  conversationId = events[0].data.id;
  messageId = events.at(-1).data.messageId;
  assert.equal(events.at(-1).data.usage.input, 900);

  const conv = await get(`/api/conversations/${conversationId}`);
  assert.equal(conv.messages.length, 2);
  assert.ok(conv.messages[1].sources.length > 0);

  // The system prompt goes first; the learning call uses the utility model.
  const chatCall = calls.find((c) => c.body.stream);
  assert.equal(chatCall.body.messages[0].role, 'system');
  assert.match(chatCall.body.messages.at(-1).content, /<sources>/);
  assert.ok(await until(async () => (await get('/api/memories')).some((m) => m.origin === 'auto')), 'memory learned');
  assert.ok(calls.some((c) => c.body.model === 'gemini-test-lite'));
});

test('follow-up questions carry conversation history', async () => {
  const before = calls.length;
  await sse({ question: 'and the span?', conversationId });
  const call = calls.slice(before).find((c) => c.body.stream);
  assert.equal(call.body.messages.length, 4); // system + previous Q/A + new question
});

test('feedback 👍 stores a validated answer and completes the quest', async () => {
  const r = await fetch(`${base}/api/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ conversationId, messageId, rating: 'up' }) });
  assert.equal(r.status, 200);
  const mems = await get('/api/memories');
  assert.ok(mems.some((m) => m.kind === 'validated_answer'));
  const p = await get('/api/progress');
  assert.equal(p.engineer.quests.find((q) => q.id === 'rate').done, true);
  assert.equal(p.engineer.badges.find((b) => b.id === 'first').earned, true);
  assert.ok(p.arya.xp > 0);
});

test('conversations can be renamed and deleted', async () => {
  let r = await fetch(`${base}/api/conversations/${conversationId}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Gate design head' }) });
  assert.equal((await r.json()).title, 'Gate design head');
  r = await fetch(`${base}/api/conversations/${conversationId}`, { method: 'DELETE' });
  assert.equal((await r.json()).deleted, 1);
});

test('input validation and unknown routes', async () => {
  let r = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: '  ' }) });
  assert.equal(r.status, 400);
  r = await fetch(`${base}/api/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad json' });
  assert.equal(r.status, 400);
  r = await fetch(`${base}/api/nope`);
  assert.equal(r.status, 404);
});

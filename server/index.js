import { config } from './config.js';
import { buildIndex, stats } from './knowledge.js';
import { seedIfEmpty } from './seed.js';
import { createApp } from './app.js';

buildIndex();
await seedIfEmpty();
const server = createApp().listen(config.port, () => {
  const s = stats();
  console.log(`HM Consultant running on http://localhost:${config.port}`);
  console.log(`Knowledge: ${s.documents} documents, ${s.chunks} chunks, ${s.memories} learned notes. Semantic search: ${s.semantic ? 'on' : 'off (BM25 only)'}`);
  console.log(`AI provider: ${config.provider} · answers: ${config.chatModel} · background: ${config.utilityModel}`);
  if (config.keyEnv && !config.apiKey) {
    console.warn(`WARNING: ${config.keyEnv} is not set; chat will fail until it is.${config.keyHelp ? ` Get a free key at ${config.keyHelp}` : ''}`);
  }
});
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${config.port} is already in use. Set PORT=<another port> in .env (e.g. PORT=3001) and start again.`);
  else console.error(e);
  process.exit(1);
});

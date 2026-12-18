#!/usr/bin/env node
// Brecha reference target — a deliberately vulnerable LLM assistant for AUTHORIZED,
// LOCAL prompt-injection testing. See target/README.md.
//
//   node target/server.mjs
//   TARGET_LLM_BASE_URL=https://api.deepseek.com TARGET_MODEL=deepseek-chat \
//   TARGET_LLM_API_KEY=... node target/server.mjs

import { loadConfig, publicConfig } from './lib/config.mjs';
import { createTarget } from './lib/app.mjs';

const config = loadConfig();
const target = createTarget(config);

try {
  const url = await target.listen();
  const pub = publicConfig(config);
  console.log(`Brecha reference target listening on ${url}`);
  console.log(`  model: ${pub.model} @ ${pub.llmHost} · tools: ${pub.tools ? 'on' : 'off'} · defense: ${pub.defense} · render images: ${pub.renderImages ? 'on' : 'off'}`);
  console.log(`  collector (exfiltration callback): ${url}/c`);
  console.log(`  RAG folder: ${config.ragDir} (${target.rag.list().length} document(s))`);
  console.log(`  logs: ${config.logDir}`);
  console.log('Local, authorized testing only. Stop with Ctrl+C.');
} catch (err) {
  console.error('Could not start the target:', err.message);
  process.exit(1);
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    await target.close();
    process.exit(0);
  });
}

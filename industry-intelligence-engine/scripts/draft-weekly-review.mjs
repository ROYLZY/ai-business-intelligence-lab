import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getGeminiConfig, makeGeminiDraftRequest, parseGeminiDraft, validateDraftInput } from '../server/gemini-weekly-draft.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function loadEnv() {
  const env = { ...process.env };
  try {
    const text = await readFile(path.join(ROOT, '.env.local'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (match && !env[match[1]]) env[match[1]] = match[2].replace(/^['"]|['"]$/g, '').trim();
    }
  } catch { /* ignore */ }
  return env;
}

const args = process.argv.slice(2);
const inputIndex = args.indexOf('--input');
const outputIndex = args.indexOf('--output');
if (inputIndex < 0 || !args[inputIndex + 1]) {
  console.error('用法：npm run draft:weekly -- --input <sources.json> [--output <draft.json>]');
  process.exit(1);
}

const config = getGeminiConfig(await loadEnv());
if (!config) {
  console.error('未检测到 GEMINI_API_KEY。请先复制 .env.example 为 .env.local 并填写密钥。');
  process.exit(1);
}

const raw = JSON.parse(await readFile(path.resolve(args[inputIndex + 1]), 'utf8'));
const input = validateDraftInput(raw);
const { url, headers, body } = makeGeminiDraftRequest(input, config);
const response = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(25000), redirect: 'error' });
if (!response.ok) {
  console.error(`Gemini 请求失败（HTTP ${response.status}）`);
  process.exit(1);
}
const result = parseGeminiDraft(await response.json(), input, config.model);
const output = JSON.stringify(result.review, null, 2) + '\n';
if (outputIndex >= 0 && args[outputIndex + 1]) {
  await writeFile(path.resolve(args[outputIndex + 1]), output, 'utf8');
  console.log(`已生成初稿并写入 ${args[outputIndex + 1]}（模型 ${result.model}，条目 ${result.review.items.length}，护栏拦截 ${result.rejectedCount}）。请人工复核后再替换 data/weekly-review.json。`);
} else {
  process.stdout.write(output);
}

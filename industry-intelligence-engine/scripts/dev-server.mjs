import { readFile, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { weeklyDraftMiddleware } from '../server/gemini-weekly-draft.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 4202);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

async function loadLocalEnv() {
  const merged = { ...process.env };
  try {
    const text = await readFile(path.join(ROOT, '.env.local'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!match) continue;
      const [, key, raw] = match;
      if (!merged[key]) merged[key] = raw.replace(/^['"]|['"]$/g, '').trim();
    }
  } catch { /* optional .env.local */ }
  return merged;
}

const env = await loadLocalEnv();
const apiHandler = weeklyDraftMiddleware(env);

const server = http.createServer(async (request, response) => {
  const urlPath = (request.url || '/').split('?')[0];
  if (urlPath === '/api/weekly-draft') {
    await apiHandler(request, response);
    return;
  }
  const relative = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const resolved = path.resolve(ROOT, relative);
  if (!resolved.startsWith(ROOT + path.sep) && resolved !== ROOT) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }
  try {
    const info = await stat(resolved);
    const target = info.isDirectory() ? path.join(resolved, 'index.html') : resolved;
    const content = await readFile(target);
    response.writeHead(200, { 'content-type': MIME[path.extname(target)] || 'application/octet-stream' });
    response.end(content);
  } catch {
    response.writeHead(404);
    response.end('Not found');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`行业趋势洞察引擎已启动：http://127.0.0.1:${PORT}/`);
  console.log(env.GEMINI_API_KEY ? 'Gemini 周度研判起草接口已就绪。' : '未检测到 GEMINI_API_KEY，可在页面体验预录起草示例。');
});

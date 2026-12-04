import { validateWeeklyReview } from '../src/weekly-review.mjs';

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com';
export const MAX_SOURCE_NOTES = 12;
const REQUEST_LIMIT = 65536;
const TIMEOUT_MS = 25000;

class DraftError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function getGeminiConfig(environment = {}) {
  const apiKey = environment.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const model = environment.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const rawBase = environment.GEMINI_BASE_URL?.trim() || DEFAULT_GEMINI_BASE_URL;
  let baseUrl;
  try {
    const parsed = new URL(rawBase);
    const localHost = ['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname);
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && localHost)) return null;
    baseUrl = parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
  return { apiKey, model, baseUrl };
}

const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

const isHttpsUrl = value => {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
};

export function validateDraftInput(payload) {
  if (!payload || typeof payload !== 'object') throw new DraftError(400, '请求体应为 JSON 对象。');
  const reviewedAt = typeof payload.reviewedAt === 'string' ? payload.reviewedAt.trim() : '';
  const windowStart = typeof payload.windowStart === 'string' ? payload.windowStart.trim() : '';
  const windowEnd = typeof payload.windowEnd === 'string' ? payload.windowEnd.trim() : '';
  if (!isDate(reviewedAt) || !isDate(windowStart) || !isDate(windowEnd) || windowStart > windowEnd || windowEnd > reviewedAt) {
    throw new DraftError(400, '核验日期与查阅窗口格式无效，须满足 windowStart ≤ windowEnd ≤ reviewedAt。');
  }
  const rawSources = Array.isArray(payload.sources) ? payload.sources : [];
  if (!rawSources.length || rawSources.length > MAX_SOURCE_NOTES) {
    throw new DraftError(400, `请提交 1 到 ${MAX_SOURCE_NOTES} 条公开素材。`);
  }
  const sources = [];
  for (const item of rawSources) {
    if (!item || typeof item !== 'object') throw new DraftError(400, '素材条目格式无效。');
    const publisher = typeof item.publisher === 'string' ? item.publisher.trim().slice(0, 80) : '';
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 160) : '';
    const publishedAt = typeof item.publishedAt === 'string' ? item.publishedAt.trim() : '';
    const url = typeof item.url === 'string' ? item.url.trim() : '';
    const excerpt = typeof item.excerpt === 'string' ? item.excerpt.trim().slice(0, 1200) : '';
    if (!publisher || !title || !isDate(publishedAt) || publishedAt > reviewedAt || !isHttpsUrl(url) || !excerpt) {
      throw new DraftError(400, '每条素材须包含发布方、标题、有效发布日期（不晚于核验日）、HTTPS 原文链接与摘要。');
    }
    sources.push({ publisher, title, publishedAt, url: new URL(url).href, excerpt });
  }
  return { reviewedAt, windowStart, windowEnd, sources };
}

const SYSTEM_INSTRUCTION = [
  '你是商业战略研究助手，负责把用户提供的公开新闻、财报或平台公告素材整理为「周度公开研判」初稿。',
  '严格遵守以下纪律：',
  '1. 只根据用户提供的素材内容提炼事实，绝不编造未出现的数字、来源链接、发布日期或因果断言。',
  '2. 每条研判的 sourceUrls 必须从用户素材的 url 字段中原样选取，禁止改写或臆造 URL。',
  '3. 语言克制、事实先行：区分「观察变化（已披露事实）」「可能驱动（谨慎假设）」「下一步验证（可落地的对照动作）」「适用边界（样本局限）」。',
  '4. scope 标注所属观察范围（例如「京东 · 3C 电商经营」「抖音 · 内容电商与全域零售」「端侧 AI 终端 · 数码科技」）。',
].join('\n');

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    coverage: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          scope: { type: 'string' },
          title: { type: 'string' },
          period: { type: 'string' },
          change: { type: 'string' },
          driver: { type: 'string' },
          action: { type: 'string' },
          limitation: { type: 'string' },
          sourceUrls: { type: 'array', items: { type: 'string' } },
        },
        required: ['scope', 'title', 'period', 'change', 'driver', 'action', 'limitation', 'sourceUrls'],
      },
    },
  },
  required: ['coverage', 'items'],
};

export function makeGeminiDraftRequest(input, config) {
  const url = new URL(config.baseUrl + '/v1/interactions');
  const payload = {
    model: config.model,
    store: false,
    system_instruction: SYSTEM_INSTRUCTION,
    input: JSON.stringify(input),
    generation_config: { temperature: 0.15 },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: RESPONSE_SCHEMA,
    },
  };
  return {
    url,
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': config.apiKey,
    },
    body: JSON.stringify(payload),
  };
}

export function extractOutputText(interaction) {
  if (typeof interaction?.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text;
  }
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue;
    const text = step.content
      .filter(part => part?.type === 'text' && typeof part.text === 'string')
      .map(part => part.text)
      .join('');
    if (text.trim()) return text;
  }
  return '';
}

export function guardDraftAgainstSources(rawDraft, input) {
  const whitelist = new Map(input.sources.map(src => [src.url, {
    publisher: src.publisher,
    title: src.title,
    publishedAt: src.publishedAt,
    url: src.url,
  }]));
  const items = [];
  const rejectedReasons = [];

  for (const raw of Array.isArray(rawDraft?.items) ? rawDraft.items : []) {
    if (!raw || typeof raw !== 'object') {
      rejectedReasons.push('跳过非对象研判条目');
      continue;
    }
    const urls = Array.isArray(raw.sourceUrls) ? raw.sourceUrls : [];
    const matchedSources = [];
    const seen = new Set();
    let blockedUrlCount = 0;
    for (const candidate of urls) {
      let normalized = '';
      try { normalized = new URL(String(candidate).trim()).href; } catch { /* ignore */ }
      const entry = whitelist.get(normalized);
      if (entry && !seen.has(normalized)) {
        seen.add(normalized);
        matchedSources.push(entry);
      } else {
        blockedUrlCount++;
      }
    }
    if (blockedUrlCount > 0) {
      rejectedReasons.push(`已拦截 ${blockedUrlCount} 条不在提交白名单中的来源链接`);
    }
    if (!matchedSources.length) {
      rejectedReasons.push(`「${String(raw.title || '未命名条目').slice(0, 24)}」缺少有效白名单来源，已丢弃`);
      continue;
    }
    const fields = ['scope', 'title', 'period', 'change', 'driver', 'action', 'limitation'];
    const cleaned = {};
    let incomplete = false;
    for (const key of fields) {
      const value = typeof raw[key] === 'string' ? raw[key].trim() : '';
      if (!value) { incomplete = true; break; }
      cleaned[key] = value.slice(0, 400);
    }
    if (incomplete) {
      rejectedReasons.push(`「${String(raw.title || '未命名条目').slice(0, 24)}」缺少必要研判字段，已丢弃`);
      continue;
    }
    items.push({ ...cleaned, sources: matchedSources });
  }

  const coverage = typeof rawDraft?.coverage === 'string' && rawDraft.coverage.trim()
    ? rawDraft.coverage.trim().slice(0, 300)
    : `本期核验基于 ${input.sources.length} 条提交素材生成 ${items.length} 条初稿，待人工复核后发布。`;

  const review = validateWeeklyReview({
    version: 1,
    reviewedAt: input.reviewedAt,
    windowStart: input.windowStart,
    windowEnd: input.windowEnd,
    coverage,
    items,
  });

  return { review, rejectedCount: rejectedReasons.length, rejectedReasons: rejectedReasons.slice(0, 5) };
}

export function parseGeminiDraft(interaction, input, model) {
  const rawText = extractOutputText(interaction);
  if (!rawText) throw new DraftError(502, 'Gemini 未返回有效结构化文本，请稍后重试。');
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new DraftError(502, 'Gemini 返回的 JSON 格式无法解析，请稍后重试。');
  }
  const guarded = guardDraftAgainstSources(parsed, input);
  return {
    model,
    ...guarded,
  };
}

async function readJson(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '')) {
    throw new DraftError(415, '请求应为 application/json。');
  }
  if (Number(request.headers['content-length']) > REQUEST_LIMIT) {
    throw new DraftError(413, '请求数据超过体积上限。');
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > REQUEST_LIMIT) throw new DraftError(413, '请求数据超过体积上限。');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new DraftError(400, '请求 JSON 格式无效。');
  }
}

async function queryGemini(input, config, fetchImpl) {
  const { url, headers, body } = makeGeminiDraftRequest(input, config);
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: 'error',
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new DraftError(504, 'Gemini 请求超时，请精简素材后重试。');
    }
    throw new DraftError(502, '本机连接 Gemini API 失败，请检查网络或代理设置。');
  }
  if (response.status === 401 || response.status === 403) {
    throw new DraftError(502, 'Gemini API 鉴权未通过，请核对本机 GEMINI_API_KEY 配置。');
  }
  if (response.status === 429) {
    throw new DraftError(429, 'Gemini API 触发速率或额度限制，请稍后重试。');
  }
  if (!response.ok) {
    throw new DraftError(502, 'Gemini API 未返回成功状态，请核对模型名称或稍后重试。');
  }
  let json;
  try {
    json = await response.json();
  } catch {
    throw new DraftError(502, 'Gemini API 返回非 JSON 响应。');
  }
  return parseGeminiDraft(json, input, config.model);
}

function sendJson(response, status, content) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(content));
}

function authorizedLocalRequest(request) {
  const peer = request.socket.remoteAddress;
  const host = request.headers.host ?? '';
  return /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)
    && (peer === '127.0.0.1' || peer === '::1' || peer === '::ffff:127.0.0.1')
    && (!request.headers.origin || ['http://' + host, 'https://' + host].includes(request.headers.origin));
}

export function weeklyDraftMiddleware(environment, fetchImpl = globalThis.fetch) {
  const config = getGeminiConfig(environment);
  return async (request, response, next) => {
    if (request.url?.split('?')[0] !== '/api/weekly-draft') return next?.();
    if (!authorizedLocalRequest(request)) return sendJson(response, 403, { error: '周度研判起草服务仅对本机工作台开放。' });
    if (request.method === 'GET') {
      return sendJson(response, 200, {
        configured: config !== null,
        provider: 'gemini',
        model: config?.model ?? DEFAULT_GEMINI_MODEL,
      });
    }
    if (request.method !== 'POST') return sendJson(response, 405, { error: '该接口仅支持 GET 和 POST。' });
    if (!config) return sendJson(response, 503, { error: '请先在本机 .env.local 配置 GEMINI_API_KEY。' });
    try {
      const payload = await readJson(request);
      const input = validateDraftInput(payload);
      sendJson(response, 200, await queryGemini(input, config, fetchImpl));
    } catch (error) {
      sendJson(response, error instanceof DraftError ? error.status : 500, {
        error: error instanceof DraftError ? error.message : '周度公开研判初稿生成失败，请重试。',
      });
    }
  };
}

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com';
const REQUEST_LIMIT = 65536;
const TIMEOUT_MS = 25000;

class CounterMoveError extends Error {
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

const SYSTEM_INSTRUCTION = [
  '你是 3C 电商与品牌战略总监的竞争反制推演顾问。',
  '请严格基于提供的模型坐标、价格带结构、壁垒分与竞品冲击情景，输出两套可落地的反制清单：',
  '1. jdPlaybook（京东平台 7 天应对，2-3 条）：聚焦价位带卡位、京准通攻防词、货架卖点与直降毛利底线。',
  '2. brandPlaybook（品牌维度季度调向，2-3 条）：聚焦心智定位、产品线增删与中长期壁垒建设。',
  '严格护栏：',
  '- 只能引用输入中真实存在的品牌名与价格带名称，严禁编造未出现的品牌（如品牌 E/Z）或虚构财务数据。',
  '- 每条动作必须给出具体的 metricAnchor（可核验指标或价格带锚点）。',
  '- 表达简练克制，避免空泛套话。',
].join('\n');

const ACTION_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    detail: { type: 'string' },
    metricAnchor: { type: 'string' },
  },
  required: ['title', 'detail', 'metricAnchor'],
};

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    jdPlaybook: { type: 'array', items: ACTION_SCHEMA },
    brandPlaybook: { type: 'array', items: ACTION_SCHEMA },
    guardrailNote: { type: 'string' },
  },
  required: ['headline', 'jdPlaybook', 'brandPlaybook', 'guardrailNote'],
};

export function validateCounterMoveInput(payload) {
  if (!payload || typeof payload !== 'object') throw new CounterMoveError(400, '请求体须为 JSON 对象。');
  const trackName = typeof payload.trackName === 'string' ? payload.trackName.trim().slice(0, 60) : '';
  const rivalName = typeof payload.rivalName === 'string' ? payload.rivalName.trim().slice(0, 40) : '';
  const moveType = ['price_cut', 'new_launch', 'traffic_blitz'].includes(payload.moveType) ? payload.moveType : '';
  const intensityPct = Number(payload.intensityPct);
  const allowedBrands = Array.isArray(payload.allowedBrands)
    ? payload.allowedBrands.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()).slice(0, 10)
    : [];
  const allowedBands = Array.isArray(payload.allowedBands)
    ? payload.allowedBands.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()).slice(0, 10)
    : [];
  if (!trackName || !rivalName || !moveType || !Number.isFinite(intensityPct) || intensityPct < 1 || intensityPct > 30 || !allowedBrands.length || !allowedBands.length) {
    throw new CounterMoveError(400, '反制推演参数不完整，请核对竞品、动作类型与赛道上下文。');
  }
  return {
    trackName,
    rivalName,
    moveType,
    intensityPct: Math.round(intensityPct),
    customNote: typeof payload.customNote === 'string' ? payload.customNote.trim().slice(0, 200) : '',
    allowedBrands,
    allowedBands,
    summary: typeof payload.summary === 'object' && payload.summary ? payload.summary : {},
  };
}

export function makeGeminiCounterMoveRequest(input, config) {
  const url = new URL(config.baseUrl + '/v1/interactions');
  const payload = {
    model: config.model,
    store: false,
    system_instruction: SYSTEM_INSTRUCTION,
    input: JSON.stringify(input),
    generation_config: { temperature: 0.2 },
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
  if (typeof interaction?.output_text === 'string' && interaction.output_text.trim()) return interaction.output_text;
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

function findUnknownBrands(text, allowedBrands) {
  const allowedSet = new Set(allowedBrands);
  const matches = text.match(/品牌\s*[A-Za-z0-9]+/g) || [];
  return matches.map(m => m.replace(/\s+/g, ' ').trim()).filter(name => !allowedSet.has(name));
}

export function guardCounterMove(raw, input, model, now = new Date()) {
  const rejectedReasons = [];
  const filterCards = (list, label) => {
    const kept = [];
    for (const item of Array.isArray(list) ? list : []) {
      if (!item || typeof item !== 'object') continue;
      const title = typeof item.title === 'string' ? item.title.trim().slice(0, 80) : '';
      const detail = typeof item.detail === 'string' ? item.detail.trim().slice(0, 260) : '';
      const metricAnchor = typeof item.metricAnchor === 'string' ? item.metricAnchor.trim().slice(0, 60) : '';
      if (!title || !detail || !metricAnchor) {
        rejectedReasons.push(`${label}中存在缺少标题或指标锚点的条目，已过滤`);
        continue;
      }
      const combined = `${title} ${detail} ${metricAnchor}`;
      const unknown = findUnknownBrands(combined, input.allowedBrands);
      if (unknown.length) {
        rejectedReasons.push(`拦截引用了未声明实体（${unknown.join('、')}）的建议`);
        continue;
      }
      kept.push({ title, detail, metricAnchor });
      if (kept.length >= 3) break;
    }
    return kept;
  };

  const jdPlaybook = filterCards(raw?.jdPlaybook, '京东应对');
  const brandPlaybook = filterCards(raw?.brandPlaybook, '品牌调向');
  if (!jdPlaybook.length || !brandPlaybook.length) {
    throw new CounterMoveError(502, 'Gemini 返回建议未通过实体边界校验，请重试。');
  }
  const headline = typeof raw?.headline === 'string' && raw.headline.trim()
    ? raw.headline.trim().slice(0, 120)
    : `应对 ${input.rivalName} 冲击的京东与品牌双线反制方案`;
  const guardrailNote = typeof raw?.guardrailNote === 'string' && raw.guardrailNote.trim()
    ? raw.guardrailNote.trim().slice(0, 180)
    : '所有反制动作受限于直降毛利护栏，建议先在单一主力价位带小流量对照 7 天。';

  return {
    model,
    generatedAt: now.toISOString().slice(0, 10),
    source: 'ai-live',
    headline,
    jdPlaybook,
    brandPlaybook,
    guardrailNote,
    rejectedCount: rejectedReasons.length,
    rejectedReasons: rejectedReasons.slice(0, 4),
  };
}

export function parseGeminiCounterMove(interaction, input, model, now = new Date()) {
  const rawText = extractOutputText(interaction);
  if (!rawText) throw new CounterMoveError(502, 'Gemini 未返回有效结构化文本，请稍后重试。');
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new CounterMoveError(502, 'Gemini 返回的 JSON 格式无法解析。');
  }
  return guardCounterMove(parsed, input, model, now);
}

async function readJson(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '')) {
    throw new CounterMoveError(415, '请求须为 application/json。');
  }
  if (Number(request.headers['content-length']) > REQUEST_LIMIT) {
    throw new CounterMoveError(413, '请求数据超过体积上限。');
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > REQUEST_LIMIT) throw new CounterMoveError(413, '请求数据超过体积上限。');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new CounterMoveError(400, '请求 JSON 格式无效。');
  }
}

async function queryGemini(input, config, fetchImpl) {
  const { url, headers, body } = makeGeminiCounterMoveRequest(input, config);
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
      throw new CounterMoveError(504, 'Gemini 请求超时，请稍后重试。');
    }
    throw new CounterMoveError(502, '本机连接 Gemini API 失败，请检查网络或代理配置。');
  }
  if (response.status === 401 || response.status === 403) {
    throw new CounterMoveError(502, 'Gemini API 鉴权未通过，请核对本机 GEMINI_API_KEY。');
  }
  if (response.status === 429) {
    throw new CounterMoveError(429, 'Gemini API 触发速率限制，请稍后重试。');
  }
  if (!response.ok) {
    throw new CounterMoveError(502, 'Gemini API 未返回成功状态，请稍后重试。');
  }
  let json;
  try {
    json = await response.json();
  } catch {
    throw new CounterMoveError(502, 'Gemini API 返回非 JSON 响应。');
  }
  return parseGeminiCounterMove(json, input, config.model);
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

export function geminiCounterMoveMiddleware(environment, fetchImpl = globalThis.fetch) {
  const config = getGeminiConfig(environment);
  return async (request, response, next) => {
    if (request.url?.split('?')[0] !== '/api/countermove') return next();
    if (!authorizedLocalRequest(request)) return sendJson(response, 403, { error: '反制推演服务仅对本机工作台开放。' });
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
      const input = validateCounterMoveInput(payload);
      sendJson(response, 200, await queryGemini(input, config, fetchImpl));
    } catch (error) {
      sendJson(response, error instanceof CounterMoveError ? error.status : 500, {
        error: error instanceof CounterMoveError ? error.message : '反制推演生成失败，请重试。',
      });
    }
  };
}

export function geminiCounterMovePlugin(environment) {
  const attach = server => {
    server.middlewares.use(geminiCounterMoveMiddleware(environment));
  };
  return { name: 'competitive-engine-gemini-countermove', configureServer: attach, configurePreviewServer: attach };
}

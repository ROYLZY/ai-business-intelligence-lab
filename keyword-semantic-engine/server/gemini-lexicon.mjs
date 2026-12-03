import { BASE_LEXICON, validateProposals } from '../src/lexicon.ts';

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com';
export const MAX_SUGGEST_KEYWORDS = 60;
export const MAX_SUGGEST_SKUS = 50;
const REQUEST_LIMIT = 65536;
const TIMEOUT_MS = 25000;

class SuggestError extends Error {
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
  '你是电商搜索语义词典助手。你的唯一任务是从用户提供的未充分识别长尾搜索词中，找出“口语表达、子系列别名、行业俗称”，并映射到已有的标准品类、品牌、消费场景或配置卖点。',
  '严格约束：',
  '1. 只能提出确定无疑的同义词/俗称/子系列映射，不确定的宁可不提。',
  '2. alias 必须在提供的搜索词中逐字出现，严禁编造搜索词里不存在的词，且长度 2-24 字符、不得含否定词（如不要/不带/无）。',
  '3. canonical 必须从给定的允许标准名列表中原样选取，严禁自造新标准名。',
  '4. 不处理纯价格数字、纯容量数字（如 32GB/1TB）和售后词。',
  '5. 每条附带简短中文理由（不超过 35 字）和命中的原词 exampleKeyword。',
].join('\n');

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    proposals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          dimension: { type: 'string', enum: ['category', 'brand', 'scene', 'feature'] },
          canonical: { type: 'string' },
          alias: { type: 'string' },
          exampleKeyword: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['dimension', 'canonical', 'alias', 'exampleKeyword', 'reason'],
      },
    },
  },
  required: ['proposals'],
};

function buildPrompt(keywords, skus) {
  const skuBrands = [...new Set(skus.map(sku => sku.brand).filter(Boolean))];
  const skuCategories = [...new Set(skus.map(sku => sku.category).filter(Boolean))];
  const skuScenes = [...new Set(skus.flatMap(sku => sku.scenes || []).filter(Boolean))];
  const skuFeatures = [...new Set(skus.flatMap(sku => sku.features || []).filter(Boolean))];

  const allowed = {
    category: [...new Set([...Object.keys(BASE_LEXICON.categories), ...skuCategories])],
    brand: [...new Set([...Object.keys(BASE_LEXICON.brands), ...skuBrands])],
    scene: [...new Set([...Object.keys(BASE_LEXICON.scenes), ...skuScenes])],
    feature: [...new Set([...Object.keys(BASE_LEXICON.features), ...skuFeatures])],
  };

  const skuSummary = skus.slice(0, MAX_SUGGEST_SKUS).map(sku => ({
    title: sku.title,
    category: sku.category,
    brand: sku.brand,
    scenes: sku.scenes,
    features: sku.features,
  }));

  return JSON.stringify({
    allowedCanonicals: allowed,
    skus: skuSummary,
    unrecognizedKeywords: keywords.slice(0, MAX_SUGGEST_KEYWORDS),
  });
}

export function makeGeminiRequest(keywords, skus, config) {
  const url = new URL(config.baseUrl + '/v1/interactions');
  const payload = {
    model: config.model,
    store: false,
    system_instruction: SYSTEM_INSTRUCTION,
    input: buildPrompt(keywords, skus),
    generation_config: { temperature: 0.1 },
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

export function parseGeminiProposals(interaction, keywords, skus, model, now = new Date()) {
  const rawText = extractOutputText(interaction);
  if (!rawText) {
    throw new SuggestError(502, 'Gemini 未返回有效结构化文本，请稍后重试。');
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new SuggestError(502, 'Gemini 返回的 JSON 格式无法解析，请稍后重试。');
  }
  if (!parsed || !Array.isArray(parsed.proposals)) {
    throw new SuggestError(502, 'Gemini 返回内容缺少 proposals 列表。');
  }
  const { accepted, rejected } = validateProposals(parsed.proposals, keywords, skus, 'ai-live');
  return {
    model,
    generatedAt: now.toISOString().slice(0, 10),
    proposals: accepted,
    rejectedCount: rejected.length,
    rejectedReasons: rejected.slice(0, 5).map(item => [item.alias || '空词', item.reason].join('：')),
  };
}

function validatePayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new SuggestError(400, '请求体应为 JSON 对象。');
  }
  const rawKeywords = Array.isArray(payload.keywords) ? payload.keywords : [];
  const keywords = [...new Set(rawKeywords
    .filter(item => typeof item === 'string')
    .map(item => item.trim())
    .filter(item => item.length > 0 && item.length <= 120))];
  if (!keywords.length || keywords.length > MAX_SUGGEST_KEYWORDS) {
    throw new SuggestError(400, `请提交 1 到 ${MAX_SUGGEST_KEYWORDS} 条待分析关键词。`);
  }
  const rawSkus = Array.isArray(payload.skus) ? payload.skus : [];
  if (!rawSkus.length || rawSkus.length > MAX_SUGGEST_SKUS) {
    throw new SuggestError(400, `请提交 1 到 ${MAX_SUGGEST_SKUS} 个 SKU 信息。`);
  }
  const skus = rawSkus.map(item => ({
    id: typeof item?.id === 'string' ? item.id.slice(0, 64) : '',
    title: typeof item?.title === 'string' ? item.title.slice(0, 200) : '',
    category: typeof item?.category === 'string' ? item.category.slice(0, 40) : '',
    brand: typeof item?.brand === 'string' ? item.brand.slice(0, 40) : '',
    price: typeof item?.price === 'number' && Number.isFinite(item.price) ? item.price : null,
    features: Array.isArray(item?.features) ? item.features.filter(x => typeof x === 'string').slice(0, 20) : [],
    scenes: Array.isArray(item?.scenes) ? item.scenes.filter(x => typeof x === 'string').slice(0, 12) : [],
    aliases: Array.isArray(item?.aliases) ? item.aliases.filter(x => typeof x === 'string').slice(0, 12) : [],
  }));
  return { keywords, skus };
}

async function readJson(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '')) {
    throw new SuggestError(415, '请求应为 application/json。');
  }
  if (Number(request.headers['content-length']) > REQUEST_LIMIT) {
    throw new SuggestError(413, '请求数据超过体积上限。');
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > REQUEST_LIMIT) throw new SuggestError(413, '请求数据超过体积上限。');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new SuggestError(400, '请求 JSON 格式无效。');
  }
}

async function queryGemini(keywords, skus, config, fetchImpl) {
  const { url, headers, body } = makeGeminiRequest(keywords, skus, config);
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
      throw new SuggestError(504, 'Gemini 请求超时，请减少本批关键词数量或稍后重试。');
    }
    throw new SuggestError(502, '本机连接 Gemini API 失败，请检查网络或代理设置。');
  }
  if (response.status === 401 || response.status === 403) {
    throw new SuggestError(502, 'Gemini API 鉴权未通过，请核对本机 GEMINI_API_KEY 配置。');
  }
  if (response.status === 429) {
    throw new SuggestError(429, 'Gemini API 触发速率或额度限制，请稍后重试。');
  }
  if (!response.ok) {
    throw new SuggestError(502, 'Gemini API 未返回成功状态，请核对模型名称或稍后重试。');
  }
  let json;
  try {
    json = await response.json();
  } catch {
    throw new SuggestError(502, 'Gemini API 返回非 JSON 响应。');
  }
  return parseGeminiProposals(json, keywords, skus, config.model);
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

export function geminiLexiconMiddleware(environment, fetchImpl = globalThis.fetch) {
  const config = getGeminiConfig(environment);
  return async (request, response, next) => {
    if (request.url?.split('?')[0] !== '/api/lexicon-suggest') return next();
    if (!authorizedLocalRequest(request)) return sendJson(response, 403, { error: 'AI 词典服务仅对本机工作台开放。' });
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
      const { keywords, skus } = validatePayload(payload);
      sendJson(response, 200, await queryGemini(keywords, skus, config, fetchImpl));
    } catch (error) {
      sendJson(response, error instanceof SuggestError ? error.status : 500, {
        error: error instanceof SuggestError ? error.message : 'AI 词典建议生成失败，请重试。',
      });
    }
  };
}

export function geminiLexiconPlugin(environment) {
  const attach = server => {
    server.middlewares.use(geminiLexiconMiddleware(environment));
  };
  return { name: 'keyword-engine-gemini-lexicon', configureServer: attach, configurePreviewServer: attach };
}

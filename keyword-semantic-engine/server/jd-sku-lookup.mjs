import { createHash } from 'node:crypto';
import { MAX_LOOKUP_SKUS, normalizeSkuId } from '../src/sku-lookup.ts';

const METHOD = 'jingdong.ads.dsp.rtb.getSkuDetailInfo';
const ROUTER = 'https://api.jd.com/routerjson';
const RESPONSE_KEY = 'jingdong_ads_dsp_rtb_getSkuDetailInfo_responce';
const REQUEST_LIMIT = 8192;
const SHANGHAI_TIME = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

class LookupError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function getLookupConfig(environment) {
  const appKey = environment.JD_APP_KEY?.trim();
  const secret = environment.JD_APP_SECRET?.trim();
  const token = environment.JD_ACCESS_TOKEN?.trim();
  const accessPin = environment.JD_ACCESS_PIN?.trim();
  const authType = environment.JD_AUTH_TYPE?.trim() || '0';
  if (!appKey || !secret || !token || !/^[0-3]$/.test(authType) || (authType !== '0' && !accessPin)) return null;
  return { appKey, secret, token, authType, accessPin };
}

export function makeJdRequest(ids, config, now = new Date()) {
  const business = JSON.stringify({
    data: { putType: 3, skuIds: ids.map(Number), isSpu: false, campaignType: 2, businessType: 2 },
    system: { authType: config.authType, platformBusinessType: 'DST_JZT',
      ...(config.accessPin ? { accessPin: config.accessPin } : {}) },
  });
  const publicParams = {
    method: METHOD, app_key: config.appKey, access_token: config.token,
    timestamp: SHANGHAI_TIME.format(now), format: 'json', v: '2.0',
  };
  const signed = { ...publicParams, '360buy_param_json': business };
  const canonical = Object.keys(signed).sort().map(key => key + signed[key]).join('');
  const sign = createHash('md5').update(config.secret + canonical + config.secret, 'utf8').digest('hex').toUpperCase();
  const url = new URL(ROUTER);
  url.search = new URLSearchParams({ ...publicParams, sign }).toString();
  return { url, body: new URLSearchParams({ '360buy_param_json': business }) };
}

export function parseJdResponse(json, ids) {
  const data = json?.[RESPONSE_KEY]?.data;
  if (!data || String(data.success) !== 'true' || !Array.isArray(data.data)) {
    throw new LookupError(502, '京准通未返回成功结果。请核对应用接口权限、账号授权和凭证有效期。');
  }
  const requested = new Set(ids);
  const names = new Map();
  for (const item of data.data) {
    if (typeof item?.skuId !== 'number' && typeof item?.skuId !== 'string') continue;
    const id = normalizeSkuId(String(item.skuId));
    const title = typeof item.name === 'string' ? item.name.trim() : '';
    if (requested.has(id) && title && !names.has(id)) names.set(id, title.slice(0, 300));
  }

  return {
    records: ids.filter(id => names.has(id)).map(id => ({
      id, title: names.get(id), category: '', brand: '', price: null, features: [], scenes: [], aliases: [],
    })),
    unresolved: ids.filter(id => !names.has(id)),
  };
}

function validateIds(values) {
  if (!Array.isArray(values) || !values.length || values.length > MAX_LOOKUP_SKUS) {
    throw new LookupError(400, '请输入 1 到 100 个 SKU 编号。');
  }
  const normalized = values.map(value => typeof value === 'string' ? normalizeSkuId(value) : null);
  if (normalized.includes(null)) throw new LookupError(400, 'SKU 清单包含无法识别的编号。');
  return [...new Set(normalized)];
}

async function readJson(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '')) {
    throw new LookupError(415, '查询请求应为 JSON。');
  }
  if (Number(request.headers['content-length']) > REQUEST_LIMIT) throw new LookupError(413, '查询请求过大。');
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > REQUEST_LIMIT) throw new LookupError(413, '查询请求过大。');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new LookupError(400, '查询数据格式无效。'); }
}

async function queryJd(ids, config, fetchImpl) {
  const { url, body } = makeJdRequest(ids, config);
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST', headers: { accept: 'application/json' }, body,
      signal: AbortSignal.timeout(15000), redirect: 'error',
    });
  } catch {
    throw new LookupError(502, '本机连接京准通失败，请检查网络后重试。');
  }
  if (!response.ok) {
    throw new LookupError(502, '京准通网关没有接受请求，请检查账号权限或稍后重试。');
  }
  try { return parseJdResponse(await response.json(), ids); }
  catch (error) {
    if (error instanceof LookupError) throw error;
    throw new LookupError(502, '京准通网关返回格式异常。');
  }
}

function json(response, status, content) {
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

export function skuLookupMiddleware(environment, fetchImpl = globalThis.fetch) {
  const config = getLookupConfig(environment);
  return async (request, response, next) => {
    if (request.url?.split('?')[0] !== '/api/sku-lookup') return next();
    if (!authorizedLocalRequest(request)) return json(response, 403, { error: '查询服务仅对本机工作台开放。' });
    if (request.method === 'GET') return json(response, 200, { configured: config !== null });
    if (request.method !== 'POST') return json(response, 405, { error: '查询仅支持 POST。' });
    if (!config) return json(response, 503, { error: '请先在本机配置京准通 API 授权。' });
    try {
      const payload = await readJson(request);
      const ids = validateIds(payload?.ids);
      json(response, 200, await queryJd(ids, config, fetchImpl));
    } catch (error) {
      json(response, error instanceof LookupError ? error.status : 500, {
        error: error instanceof LookupError ? error.message : '本机查询未完成，请重试。',
      });
    }
  };
}

export function jdSkuLookupPlugin(environment) {
  const attach = server => {
    server.middlewares.use(skuLookupMiddleware(environment));
  };
  return { name: 'keyword-engine-jd-sku-lookup', configureServer: attach, configurePreviewServer: attach };
}

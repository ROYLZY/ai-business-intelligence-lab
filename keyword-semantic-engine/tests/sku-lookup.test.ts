import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { getLookupConfig, makeJdRequest, skuLookupMiddleware } from '../server/jd-sku-lookup.mjs';
import { parseSkuInput } from '../src/sku-lookup.ts';

const env = {
  JD_APP_KEY: 'test-key',
  JD_APP_SECRET: 'test-secret',
  JD_ACCESS_TOKEN: 'test-token',
};

test('SKU input normalizes and deduplicates IDs without losing precision', () => {
  assert.deepEqual(parseSkuInput('１２３４，1234\n5678；ABC、1e7 9007199254740992'), {
    ids: ['1234', '5678'],
    invalid: ['ABC', '1e7', '9007199254740992'],
  });
});

test('JD request signs public and business parameters using Beijing time', () => {
  const request = makeJdRequest(['1234'], getLookupConfig(env), new Date('2026-12-02T07:10:30Z'));
  assert.equal(request.url.origin + request.url.pathname, 'https://api.jd.com/routerjson');
  assert.equal(request.url.searchParams.get('timestamp'), '2026-12-02 15:10:30');
  assert.equal(request.url.searchParams.get('sign'), 'EB40B8F50614FC9BEB5100E4D21E50C1');
  assert.deepEqual(JSON.parse(request.body.get('360buy_param_json')), {
    data: { putType: 3, skuIds: [1234], isSpu: false, campaignType: 2, businessType: 2 },
    system: { authType: '0', platformBusinessType: 'DST_JZT' },
  });
  assert.doesNotMatch(request.url.href, /test-secret/);
});

async function lookup(handler, { method = 'POST', ids = ['1234', '5678'], origin = 'http://127.0.0.1:4191' } = {}) {
  const request = Object.assign(Readable.from([Buffer.from(JSON.stringify({ ids }))]), {
    url: '/api/sku-lookup',
    method,
    headers: { host: '127.0.0.1:4191', origin, 'content-type': 'application/json' },
    socket: { remoteAddress: '127.0.0.1' },
  });
  let code = 0;
  let body = '';
  await handler(request, {
    writeHead(status) { code = status; },
    end(content) { body = content; },
  }, () => assert.fail('Expected the SKU lookup handler to respond'));
  return { code, body: JSON.parse(body) };
}

test('local SKU lookup returns only requested IDs and preserves unknown fields', async () => {
  let called = 0;
  const handler = skuLookupMiddleware(env, async (_url, options) => {
    called++;
    assert.deepEqual(JSON.parse(options.body.get('360buy_param_json')).data.skuIds, [1234, 5678]);
    return Response.json({
      jingdong_ads_dsp_rtb_getSkuDetailInfo_responce: { data: {
        success: 'true', data: [
          { skuId: 1234, name: '示例 32GB 轻薄笔记本' },
          { skuId: '9999', name: '未请求的商品' },
        ],
      } },
    });
  });
  assert.deepEqual(await lookup(handler, { method: 'GET' }), { code: 200, body: { configured: true } });
  assert.equal((await lookup(handler, { origin: 'https://example.com' })).code, 403);
  assert.equal((await lookup(handler, { ids: ['invalid'] })).code, 400);
  assert.equal(called, 0);
  assert.deepEqual(await lookup(handler), {
    code: 200,
    body: {
      records: [{
        id: '1234', title: '示例 32GB 轻薄笔记本', category: '', brand: '',
        price: null, features: [], scenes: [], aliases: [],
      }],
      unresolved: ['5678'],
    },
  });
  assert.equal(called, 1);
});

test('missing authorization is visible, and upstream errors do not expose raw data', async () => {
  const handler = skuLookupMiddleware({}, () => assert.fail('An unconfigured lookup must not call JD'));
  assert.deepEqual(await lookup(handler, { method: 'GET' }), { code: 200, body: { configured: false } });
  assert.equal((await lookup(handler)).code, 503);
  const denied = await lookup(skuLookupMiddleware(env, async () =>
    Response.json({ code: '0', errorMessage: 'private upstream error' })));
  assert.equal(denied.code, 502);
  assert.match(denied.body.error, /接口权限/);
  assert.doesNotMatch(denied.body.error, /private upstream error/);
});

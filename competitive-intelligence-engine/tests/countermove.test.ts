import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import {
  DEFAULT_GEMINI_MODEL,
  geminiCounterMoveMiddleware,
  getGeminiConfig,
  guardCounterMove,
  makeGeminiCounterMoveRequest,
} from '../server/gemini-countermove.mjs';

const samplePayload = {
  trackName: '3C 轻薄与全能本赛道',
  rivalName: '品牌 B',
  moveType: 'price_cut',
  intensityPct: 8,
  allowedBrands: ['自身品牌', '品牌 B', '品牌 C', '品牌 A', '品牌 D'],
  allowedBands: ['3999 以下', '4000-5499', '5500-6999', '7000-8999', '9000 以上'],
};

async function call(handler: ReturnType<typeof geminiCounterMoveMiddleware>, {
  method = 'POST',
  body = samplePayload,
  origin = 'http://127.0.0.1:4205',
}: { method?: string; body?: unknown; origin?: string } = {}) {
  const buf = method === 'POST' ? Buffer.from(JSON.stringify(body)) : Buffer.alloc(0);
  const req = Object.assign(Readable.from(buf.length ? [buf] : []), {
    url: '/api/countermove',
    method,
    headers: { host: '127.0.0.1:4205', origin, ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) },
    socket: { remoteAddress: '127.0.0.1' },
  });
  let code = 0;
  let text = '';
  await handler(req, { writeHead(s: number) { code = s; }, end(c: string) { text = c; } }, () => assert.fail('Expected handler'));
  return { code, body: JSON.parse(text) };
}

test('Gemini counter-move request targets v1 interactions with x-goog-api-key and JSON response_format', () => {
  const config = getGeminiConfig({ GEMINI_API_KEY: 'test-key-xyz' });
  assert.ok(config);
  const req = makeGeminiCounterMoveRequest(samplePayload, config);
  assert.equal(req.url.href, 'https://generativelanguage.googleapis.com/v1/interactions');
  assert.equal(req.headers['x-goog-api-key'], 'test-key-xyz');
  const parsed = JSON.parse(req.body);
  assert.equal(parsed.model, DEFAULT_GEMINI_MODEL);
  assert.equal(parsed.store, false);
  assert.equal(parsed.response_format.type, 'text');
  assert.equal(parsed.response_format.mime_type, 'application/json');
});

test('guardCounterMove blocks recommendations referencing fabricated brands', () => {
  const guarded = guardCounterMove({
    headline: '应对品牌 B 降价',
    jdPlaybook: [
      { title: '守住 5500-6999', detail: '用延保对冲品牌 B 降价', metricAnchor: '5500-6999' },
      { title: '攻击虚构品牌', detail: '同时抢占品牌 Z 的低价词', metricAnchor: '品牌 Z' },
    ],
    brandPlaybook: [
      { title: '强化心智溢价', detail: '围绕轻薄场景拉开与品牌 C 差异', metricAnchor: '溢价 60+' },
    ],
    guardrailNote: '先小流量验证 7 天。',
  }, samplePayload, DEFAULT_GEMINI_MODEL);

  assert.equal(guarded.jdPlaybook.length, 1);
  assert.equal(guarded.brandPlaybook.length, 1);
  assert.equal(guarded.rejectedCount, 1);
  assert.match(guarded.rejectedReasons[0], /品牌 Z/);
});

test('local middleware checks origin, rejects unconfigured key, and hides upstream raw errors', async () => {
  const handler = geminiCounterMoveMiddleware({ GEMINI_API_KEY: 'secret-key' }, async () => Response.json({
    id: 'int_cm',
    status: 'completed',
    steps: [{
      type: 'model_output',
      content: [{
        type: 'text',
        text: JSON.stringify({
          headline: '不盲目跟降，守住空白带毛利',
          jdPlaybook: [{ title: '守住 5500-6999', detail: '针对品牌 B 降价改用权益包对冲', metricAnchor: '直降 ≤ 6%' }],
          brandPlaybook: [{ title: '聚焦场景心智', detail: '锚定静音与轻薄拉开与品牌 C 差距', metricAnchor: '溢价 60+' }],
          guardrailNote: '观察 7 天结算贡献。',
        }),
      }],
    }],
  }));

  assert.deepEqual(await call(handler, { method: 'GET' }), {
    code: 200,
    body: { configured: true, provider: 'gemini', model: DEFAULT_GEMINI_MODEL },
  });
  assert.equal((await call(handler, { origin: 'https://evil.example' })).code, 403);
  const ok = await call(handler);
  assert.equal(ok.code, 200);
  assert.equal(ok.body.jdPlaybook.length, 1);

  const unconfigured = geminiCounterMoveMiddleware({}, () => assert.fail('Must not call Gemini'));
  assert.equal((await call(unconfigured)).code, 503);

  const failed = geminiCounterMoveMiddleware({ GEMINI_API_KEY: 'secret-key' }, async () => new Response('raw upstream secret', { status: 401 }));
  const denied = await call(failed);
  assert.equal(denied.code, 502);
  assert.doesNotMatch(denied.body.error, /raw upstream secret/);
});

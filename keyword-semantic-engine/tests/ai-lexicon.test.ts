import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import {
  DEFAULT_GEMINI_MODEL,
  geminiLexiconMiddleware,
  getGeminiConfig,
  makeGeminiRequest,
} from '../server/gemini-lexicon.mjs';
import { EVAL_TRUTH, GEMINI_SNAPSHOT, SNAPSHOT_PATCH } from '../src/ai-snapshot.ts';
import { DEMO } from '../src/demo.ts';
import { normalizePatch, summarizeDiff, validateProposals } from '../src/lexicon.ts';
import { analyze, collectGapKeywords } from '../src/semantics.ts';
import type { Evidence, Sku } from '../src/types.ts';

const env = {
  GEMINI_API_KEY: 'test-gemini-secret-key',
  GEMINI_MODEL: 'gemini-4-hydrogen',
};

async function invoke(handler: ReturnType<typeof geminiLexiconMiddleware>, {
  method = 'POST',
  body = { keywords: ['在本地用 ComfyUI 批量做商品图 需要多少内存的笔记本'], skus: DEMO.sku },
  origin = 'http://127.0.0.1:4191',
}: { method?: string; body?: unknown; origin?: string } = {}) {
  const payload = method === 'POST' ? Buffer.from(JSON.stringify(body)) : Buffer.alloc(0);
  const request = Object.assign(Readable.from(payload.length ? [payload] : []), {
    url: '/api/lexicon-suggest',
    method,
    headers: {
      host: '127.0.0.1:4191',
      origin,
      ...(method === 'POST' ? { 'content-type': 'application/json' } : {}),
    },
    socket: { remoteAddress: '127.0.0.1' },
  });
  let code = 0;
  let text = '';
  await handler(request, {
    writeHead(status: number) { code = status; },
    end(content: string) { text = content; },
  }, () => assert.fail('Expected Gemini lexicon handler to respond'));
  return { code, body: JSON.parse(text) };
}

test('base lexicon recognizes 3C sub-brands such as ROG, Tianxuan, ProArt, and 创16 under ASUS', () => {
  const asusSku: Sku = {
    id: 'ASUS-TX5',
    title: '华硕天选 5 Pro 游戏本',
    category: '笔记本',
    brand: '华硕',
    price: 8499,
    features: ['32GB 内存', '1TB 固态', 'RTX 4060', '独立显卡'],
    scenes: ['游戏', '设计创作'],
    aliases: ['天选5Pro'],
  };
  const makeEv = (keyword: string): Evidence => ({
    source: 'commerce', keyword, category: '笔记本', period: '测试', scope: '', signal: '1',
    clicks: null, orders: null, orderLabel: '', file: 'test.csv', sheet: 'Sheet1', row: 2,
  });
  const result = analyze({
    sku: [asusSku],
    ads: [],
    commerce: [
      makeEv('ROG 9000元以内 RTX4060 游戏本推荐'),
      makeEv('天选 32GB内存 游戏本怎么选'),
      makeEv('拯救者 32GB内存 游戏本推荐'),
    ],
  });
  const skuRes = result.bySku[0];
  assert.ok(skuRes.rows.core.some(row => row.keyword.startsWith('ROG') && row.dimensions[2].status === 'match'));
  assert.ok(skuRes.rows.core.some(row => row.keyword.startsWith('天选') && row.dimensions[2].status === 'match'));
  assert.ok(skuRes.rows.excluded.some(row => row.keyword.startsWith('拯救者') && row.dimensions[2].status === 'conflict'));
});

test('anti-hallucination validator blocks ungrounded aliases, unknown entities, and negative prefixes', () => {
  const keywords = ['在本地用 ComfyUI 批量做商品图 需要多少内存的笔记本', '不要独显的笔记本'];
  const { accepted, rejected } = validateProposals([
    { dimension: 'scene', canonical: 'AI 生图', alias: 'ComfyUI', exampleKeyword: keywords[0], reason: '本地生图工具词' },
    { dimension: 'scene', canonical: 'AI 生图', alias: 'Stable Diffusion', exampleKeyword: keywords[0], reason: '原词里不存在的幻觉' },
    { dimension: 'brand', canonical: '不存在品牌', alias: 'ComfyUI', exampleKeyword: keywords[0], reason: '虚构品牌' },
    { dimension: 'feature', canonical: '独立显卡', alias: '不要独显', exampleKeyword: keywords[1], reason: '带否定前缀' },
    { dimension: 'category', canonical: '笔记本', alias: '笔记本', exampleKeyword: keywords[1], reason: '基础词典已有' },
  ], keywords, DEMO.sku, 'ai-live');

  assert.equal(accepted.length, 1);
  assert.equal(accepted[0].alias, 'ComfyUI');
  assert.equal(rejected.length, 4);
  assert.ok(rejected.some(item => item.alias === 'Stable Diffusion' && item.reason.includes('未在本次提交的原词中出现')));
  assert.ok(rejected.some(item => item.alias === '不要独显' && item.reason.includes('否定前缀')));
});

test('all ProArt 16 Gemini snapshot proposals pass strict anti-hallucination validation', () => {
  const allKeywords = DEMO.commerce.map(item => item.keyword);
  const { accepted, rejected } = validateProposals(GEMINI_SNAPSHOT.proposals, allKeywords, DEMO.sku, 'ai-snapshot');
  assert.equal(rejected.length, 0);
  assert.equal(accepted.length, GEMINI_SNAPSHOT.proposals.length);
});

test('Gemini Interactions request uses v1 endpoint, x-goog-api-key header, and response_format JSON schema', () => {
  const config = getGeminiConfig(env);
  assert.ok(config);
  const req = makeGeminiRequest(['在本地用 ComfyUI 批量做商品图'], DEMO.sku, config);
  assert.equal(req.url.href, 'https://generativelanguage.googleapis.com/v1/interactions');
  assert.equal(req.headers['x-goog-api-key'], 'test-gemini-secret-key');
  const parsed = JSON.parse(req.body);
  assert.equal(parsed.model, DEFAULT_GEMINI_MODEL);
  assert.equal(parsed.store, false);
  assert.equal(parsed.response_format.type, 'text');
  assert.equal(parsed.response_format.mime_type, 'application/json');
  assert.equal('response_mime_type' in parsed, false);
  assert.doesNotMatch(req.url.href, /test-gemini-secret-key/);
});

test('local Gemini middleware validates origin, filters hallucinations, and hides upstream secrets', async () => {
  let called = 0;
  const handler = geminiLexiconMiddleware(env, async () => {
    called++;
    return Response.json({
      id: 'int_test',
      status: 'completed',
      steps: [{
        type: 'model_output',
        content: [{
          type: 'text',
          text: JSON.stringify({
            proposals: [
              { dimension: 'scene', canonical: 'AI 生图', alias: 'ComfyUI', exampleKeyword: '在本地用 ComfyUI 批量做商品图 需要多少内存的笔记本', reason: '本地生图工具' },
              { dimension: 'scene', canonical: 'AI 生图', alias: '凭空捏造词', exampleKeyword: '在本地用 ComfyUI 批量做商品图 需要多少内存的笔记本', reason: '幻觉测试' },
            ],
          }),
        }],
      }],
    });
  });

  assert.deepEqual(await invoke(handler, { method: 'GET' }), {
    code: 200,
    body: { configured: true, provider: 'gemini', model: 'gemini-4-hydrogen' },
  });
  assert.equal((await invoke(handler, { origin: 'https://evil.example' })).code, 403);
  assert.equal(called, 0);

  const ok = await invoke(handler);
  assert.equal(ok.code, 200);
  assert.equal(ok.body.proposals.length, 1);
  assert.equal(ok.body.rejectedCount, 1);
  assert.equal(called, 1);

  const unconfigured = geminiLexiconMiddleware({}, () => assert.fail('Must not call Gemini without key'));
  assert.equal((await invoke(unconfigured)).code, 503);

  const authFail = geminiLexiconMiddleware(env, async () => new Response('invalid secret raw error', { status: 401 }));
  const failed = await invoke(authFail);
  assert.equal(failed.code, 502);
  assert.match(failed.body.error, /GEMINI_API_KEY/);
  assert.doesNotMatch(failed.body.error, /invalid secret raw error/);

  const timeoutFail = geminiLexiconMiddleware(env, async () => {
    const err = new Error('aborted');
    err.name = 'TimeoutError';
    throw err;
  });
  assert.equal((await invoke(timeoutFail)).code, 504);
});

test('AI lexicon patch lifts ProArt 16 tool/pain-point recall without breaking capacity, brand, or generic guardrails', () => {
  const before = analyze(DEMO);
  const gaps = collectGapKeywords(DEMO, before);
  assert.ok(gaps.length >= 10);

  const after = analyze(DEMO, SNAPSHOT_PATCH);
  const diff = summarizeDiff(before, after);
  assert.ok(diff.addedCore >= 5);

  const findStatus = (analysis: ReturnType<typeof analyze>, skuId: string, keyword: string) => {
    const sku = analysis.bySku.find(item => item.sku.id === skuId)!;
    for (const status of ['core', 'review', 'excluded'] as const) {
      const hit = sku.rows[status].find(row => row.keyword === keyword);
      if (hit) return { status, row: hit };
    }
    return null;
  };

  let beforeHits = 0;
  let afterHits = 0;
  for (const item of EVAL_TRUTH) {
    const b = findStatus(before, item.skuId, item.keyword);
    const a = findStatus(after, item.skuId, item.keyword);
    if (b?.status === item.expected) beforeHits++;
    assert.equal(a?.status, item.expected, `Expected ${item.keyword} for ${item.skuId} to be ${item.expected}, got ${a?.status}`);
    if (a?.status === item.expected) afterHits++;
  }
  assert.ok(afterHits > beforeHits);

  // Verify AI term provenance is recorded on matched scene dimension
  const target = findStatus(after, '100323052965', '在本地用 ComfyUI 批量做商品图 需要多少内存的笔记本')!.row;
  assert.deepEqual(target.dimensions[0].aiTerms, ['ComfyUI']);

  // Verify patch JSON import normalization round-trip
  const normalized = normalizePatch(JSON.parse(JSON.stringify(SNAPSHOT_PATCH)));
  assert.equal(normalized?.entries.length, SNAPSHOT_PATCH.entries.length);
});

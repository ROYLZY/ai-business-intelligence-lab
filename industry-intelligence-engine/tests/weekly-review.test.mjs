import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_GEMINI_MODEL,
  getGeminiConfig,
  guardDraftAgainstSources,
  makeGeminiDraftRequest,
  weeklyDraftMiddleware,
} from '../server/gemini-weekly-draft.mjs';
import { PRELOADED_GEMINI_DRAFT, SAMPLE_SOURCE_PACK } from '../src/weekly-draft-ui.mjs';
import { validateWeeklyReview } from '../src/weekly-review.mjs';
import { parseFeedItems, selectRelevantSources } from '../scripts/auto-sync-weekly.mjs';

const snapshot = JSON.parse(await readFile(new URL('../data/weekly-review.json', import.meta.url), 'utf8'));

test('renders a review file with dated, attributable public evidence', () => {
  assert.equal(validateWeeklyReview(snapshot), snapshot);
});

test('accepts a verified week with no new evidence', () => {
  const quietWeek = { ...snapshot, coverage: '本期核验未获得可比新证据。', items: [] };
  assert.equal(validateWeeklyReview(quietWeek), quietWeek);
});

test('rejects invalid dates, undated source links and unsafe URL schemes', () => {
  const record = structuredClone(snapshot);
  record.reviewedAt = '2026-11-31';
  assert.throws(() => validateWeeklyReview(record), /核验日期/);
  record.reviewedAt = snapshot.reviewedAt;
  const item = {
    scope: '测试', title: '测试资料', period: '测试期', change: '变化', driver: '驱动', action: '行动',
    limitation: '边界', sources: [{ ...snapshot.items[0]?.sources[0], title: '测试来源', publisher: '测试来源', publishedAt: record.reviewedAt,
      url: 'https://example.org/source' }],
  };
  record.items = [item];
  item.sources[0].publishedAt = '9999-01-01';
  assert.throws(() => validateWeeklyReview(record), /有效来源/);
  item.sources[0].publishedAt = record.reviewedAt;
  item.sources[0].url = 'javascript:alert(1)';
  assert.throws(() => validateWeeklyReview(record), /有效来源/);
});

test('preloaded Gemini draft satisfies weekly review contract', () => {
  assert.equal(validateWeeklyReview(PRELOADED_GEMINI_DRAFT.review), PRELOADED_GEMINI_DRAFT.review);
});

test('Gemini draft request uses v1 interactions endpoint and response_format JSON schema', () => {
  const config = getGeminiConfig({ GEMINI_API_KEY: 'test-key-123' });
  assert.ok(config);
  const req = makeGeminiDraftRequest(SAMPLE_SOURCE_PACK, config);
  assert.equal(req.url.href, 'https://generativelanguage.googleapis.com/v1/interactions');
  assert.equal(req.headers['x-goog-api-key'], 'test-key-123');
  const body = JSON.parse(req.body);
  assert.equal(body.model, DEFAULT_GEMINI_MODEL);
  assert.equal(body.store, false);
  assert.equal(body.response_format.type, 'text');
  assert.equal(body.response_format.mime_type, 'application/json');
});

test('whitelist guard drops fabricated URLs and enforces submitted metadata', () => {
  const rawDraft = {
    coverage: '测试覆盖说明',
    items: [
      {
        scope: '京东 · 3C 电商经营',
        title: '合法条目',
        period: '2026 Q3',
        change: '变化事实',
        driver: '可能驱动',
        action: '下一步验证',
        limitation: '适用边界',
        sourceUrls: [SAMPLE_SOURCE_PACK.sources[0].url, 'https://hallucinated.example/fake'],
      },
      {
        scope: '幻觉条目',
        title: '完全编造来源',
        period: '2026 Q3',
        change: '无来源变化',
        driver: '驱动',
        action: '动作',
        limitation: '边界',
        sourceUrls: ['https://fake.example/not-submitted'],
      },
    ],
  };
  const guarded = guardDraftAgainstSources(rawDraft, SAMPLE_SOURCE_PACK);
  assert.equal(guarded.review.items.length, 1);
  assert.equal(guarded.review.items[0].sources.length, 1);
  assert.equal(guarded.review.items[0].sources[0].publisher, SAMPLE_SOURCE_PACK.sources[0].publisher);
  assert.ok(guarded.rejectedCount >= 2);
});

test('local weekly draft middleware validates origin, filters hallucinations, and hides upstream secrets', async () => {
  const call = async (handler, { method = 'POST', body = SAMPLE_SOURCE_PACK, origin = 'http://127.0.0.1:4202' } = {}) => {
    const buf = method === 'POST' ? Buffer.from(JSON.stringify(body)) : Buffer.alloc(0);
    const req = Object.assign(Readable.from(buf.length ? [buf] : []), {
      url: '/api/weekly-draft',
      method,
      headers: { host: '127.0.0.1:4202', origin, ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) },
      socket: { remoteAddress: '127.0.0.1' },
    });
    let code = 0;
    let text = '';
    await handler(req, { writeHead(s) { code = s; }, end(c) { text = c; } });
    return { code, body: JSON.parse(text) };
  };

  const handler = weeklyDraftMiddleware({ GEMINI_API_KEY: 'secret-key' }, async () => Response.json({
    id: 'int_weekly',
    status: 'completed',
    steps: [{
      type: 'model_output',
      content: [{
        type: 'text',
        text: JSON.stringify({
          coverage: '由模拟 Gemini 起草。',
          items: [{
            scope: '京东 · 3C 电商经营',
            title: '业绩分化',
            period: '2026 Q3',
            change: '集团收入增 3.5%，电子家电降 0.7%。',
            driver: '品类节奏分化。',
            action: '按价格带拆解转化对照。',
            limitation: '季度合并口径。',
            sourceUrls: [SAMPLE_SOURCE_PACK.sources[0].url],
          }],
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
  assert.equal(ok.body.review.items.length, 1);

  const unconfigured = weeklyDraftMiddleware({}, () => assert.fail('Must not call Gemini without key'));
  assert.equal((await call(unconfigured)).code, 503);
  const failed = weeklyDraftMiddleware({ GEMINI_API_KEY: 'secret-key' }, async () => new Response('raw internal error', { status: 401 }));
  const denied = await call(failed);
  assert.equal(denied.code, 502);
  assert.doesNotMatch(denied.body.error, /raw internal error/);
});

test('RSS auto-sync parser extracts valid HTTPS items and filters relevant 3C/AI news', () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel>
      <item>
        <title><![CDATA[华硕 ProArt 创16 RTX Spark 实测：128GB 统一内存跑本地大模型]]></title>
        <link>https://example.com/proart-16-spark</link>
        <pubDate>Sun, 27 Dec 2026 08:00:00 GMT</pubDate>
        <description><![CDATA[<p>京东 3C 旗舰创作本迎来端侧 AI 升级。</p>]]></description>
      </item>
      <item>
        <title>某明星周末聚餐打卡美食街</title>
        <link>https://example.com/entertainment</link>
        <pubDate>Sun, 27 Dec 2026 09:00:00 GMT</pubDate>
        <description>周末美食探店与休闲娱乐纪实报道。</description>
      </item>
      <item>
        <title>不安全协议测试笔记本</title>
        <link>http://insecure.example/test</link>
        <pubDate>Sun, 27 Dec 2026 09:00:00 GMT</pubDate>
        <description>AI PC 测试</description>
      </item>
    </channel></rss>`;
  const items = parseFeedItems(sampleXml, 'IT之家');
  assert.equal(items.length, 2);
  const relevant = selectRelevantSources(items, '2026-12-27', 7, 5);
  assert.equal(relevant.length, 1);
  assert.equal(relevant[0].url, 'https://example.com/proart-16-spark');
  assert.equal(relevant[0].publishedAt, '2026-12-27');
});

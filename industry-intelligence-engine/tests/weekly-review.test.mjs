import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { validateWeeklyReview } from '../src/weekly-review.mjs';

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

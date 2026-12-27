import assert from 'node:assert/strict';
import test from 'node:test';
import { CHANNELS, INDUSTRY_GROUPS, PESTEL, industries } from '../src/data.mjs';
import { DEFAULT_SETTINGS, evaluate, lifecycle, project, recommendedAction } from '../src/model.mjs';

const jd = industries.find(industry => industry.id === 'platform-retail');
const edge = industries.find(industry => industry.id === 'edge-ai');

test('uses independent-source median, keeps the counterexample, and switches action at the threshold', () => {
  const item = evaluate(jd, jd.signals[0]);
  assert.equal(item.score, 90);
  assert.ok(Math.abs(item.rate - 0.686956522) < 1e-8);
  assert.equal(item.status, '优先验证');
  assert.equal(item.counter.length, 1);
  assert.ok(Math.abs(item.dims.evidence - 82.333333333) < 1e-8);
  const secondary = jd.signals[1];
  assert.equal(evaluate(jd, secondary).status, '优先验证');
  const raised = evaluate(jd, secondary, { ...DEFAULT_SETTINGS, threshold: 90 });
  assert.equal(raised.status, '持续观察');
  assert.match(recommendedAction(raised).title, /补齐/);
});

test('excludes duplicated and coverage-shifted sources from the policy signal', () => {
  const item = evaluate(jd, jd.signals[3]);
  assert.deepEqual(item.sources.map(source => source.problem), ['采集覆盖变化或缺周', '', '同一原出处，已去重']);
  assert.equal(item.comparable.length, 1);
  assert.equal(item.rate, null);
  assert.equal(item.score, null);
  assert.equal(item.status, '持续观察');
  assert.equal(project(item, 0, 'up', 5), null);
});

test('zero baseline is a different reason from missing coverage', () => {
  const item = evaluate(edge, edge.signals[3]);
  assert.equal(item.sources[0].problem, '基线为 0');
  assert.equal(item.dims.momentum, null);
});

test('keeps the history anchored and updates short, medium, and long assumptions', () => {
  const item = evaluate(jd, jd.signals[0]);
  assert.equal(item.history.at(-1), 100);
  assert.equal(project(item, 0, 'base', 0).end, 112);
  assert.deepEqual(project(item, 1, 'up', 0).values, [100, 120, 138]);
  assert.equal(project(item, 2, 'up', 5).end, 169);
  assert.equal(project(item, 2, 'down', 0).end, 114);
  assert.equal(lifecycle(jd.market), '成熟竞争');
  assert.equal(lifecycle(edge.market), '早期成长');
});

test('each industry includes verifiable source links, all signal types and a gated observation', () => {
  assert.equal(industries.length, 9);
  assert.deepEqual(INDUSTRY_GROUPS.map(group => industries.filter(industry => industry.group === group).length), [1, 5, 3]);
  assert.equal(industries[0].id, 'proart16-ai-creator');
  assert.deepEqual(industries.filter(industry => industry.section === '3C 电商经营').map(industry => industry.name),
    ['京东', '淘宝天猫', '抖音', '小红书']);
  const ids = new Set();
  for (const industry of industries) {
    assert.deepEqual(new Set(industry.signals.map(signal => signal.channel)), new Set(CHANNELS.slice(1)));
    assert.deepEqual(new Set(industry.signals.flatMap(signal => signal.factors)), new Set(PESTEL.map(([id]) => id)));
    const evaluated = industry.signals.map(signal => {
      assert.ok(!ids.has(signal.id));
      ids.add(signal.id);
      const sources = new Set(signal.sources.map(source => source.id));
      assert.ok(signal.drivers.every(([, , , evidence]) => evidence.every(id => sources.has(id))));
      assert.ok(signal.sources.every(source => source.counts.length === 12 && source.organization && source.reference > 0));
      return evaluate(industry, signal);
    });
    assert.ok(evaluated.some(item => !item.sufficient));
    assert.ok(evaluated.some(item => item.status === '优先验证' && project(item, 2, 'down', 0)));
  }
  assert.equal(ids.size, 40);
});

test('retail routes have distinct signals, evidence and replayable scenarios', () => {
  const retail = industries.find(industry => industry.id === 'omnichannel-commerce');
  assert.equal(retail.signals.filter(signal => !signal.route).length, 4);
  assert.deepEqual(retail.signals.filter(signal => signal.route).map(signal => signal.route), retail.routes);
  for (const signal of retail.signals.filter(signal => signal.route)) {
    const assessment = evaluate(retail, signal);
    assert.equal(assessment.sufficient, true);
    assert.equal(assessment.counter.length, 1);
    assert.equal(assessment.status, '优先验证');
    assert.ok(project(assessment, 0, 'up', 0).end > project(assessment, 0, 'base', 0).end);
  }
});

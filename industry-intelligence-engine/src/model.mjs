import { DIMENSIONS, HORIZONS, SCENARIOS } from './data.mjs';

const mean = values => values.reduce((total, value) => total + value, 0) / values.length;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const DEFAULT_SETTINGS = { recent: 4, baseline: 8, threshold: 75 };
export const scoreLabel = score => score === null ? '—' : Math.round(score).toString();
export const percent = value => value === null ? '—' : (value > 0 ? '+' : '') + (value * 100).toFixed(1) + '%';

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function evaluate(industry, signal, settings = DEFAULT_SETTINGS) {
  const seen = new Set();
  const sources = signal.sources.map(source => {
    const recent = source.counts.slice(-settings.recent);
    const baseline = source.counts.slice(-(settings.baseline + settings.recent), -settings.recent);
    const duplicate = seen.has(source.organization);
    seen.add(source.organization);
    let problem = '';
    if (duplicate) problem = '同一原出处，已去重';
    else if (baseline.length !== settings.baseline || recent.length !== settings.recent
      || [...recent, ...baseline].some(value => value === null)) problem = '采集覆盖变化或缺周';
    else if (mean(baseline) === 0) problem = '基线为 0';
    const rate = problem ? null : mean(recent) / mean(baseline) - 1;
    return { ...source, recent, baseline, rate, problem };
  });
  const comparable = sources.filter(source => !source.problem);
  const support = comparable.filter(source => source.stance === '支持');
  const counter = comparable.filter(source => source.stance === '反例');
  const sufficient = comparable.length >= 2;
  const rate = sufficient ? median(comparable.map(source => source.rate)) : null;
  const heat = comparable.length ? median(comparable.map(source =>
    clamp(mean(source.recent) / source.reference * 100, 0, 100))) : null;
  const dims = {
    heat,
    momentum: sufficient ? clamp(50 + 90 * rate, 0, 100) : null,
    reach: signal.affected.filter(item => industry.segments.includes(item)).length / industry.segments.length * 100,
    value: .6 * signal.value.upside + .4 * signal.value.applicability,
    evidence: comparable.length ? clamp(mean(comparable.map(source => source.quality))
      * Math.min(1, comparable.length / 2) - (counter.length / comparable.length) * 12, 0, 100) : 0,
  };
  const score = sufficient ? Math.round(DIMENSIONS.reduce((total, dim) =>
    total + dims[dim.id] * dim.weight / 100, 0)) : null;
  const eligible = sufficient && support.length >= 2 && dims.evidence >= 70;
  const status = eligible && score >= settings.threshold ? '优先验证' : '持续观察';
  const reason = !sufficient ? '可比的独立来源少于两个'
    : support.length < 2 ? '独立支持来源少于两个'
      : dims.evidence < 70 ? '证据可靠性低于 70 分'
        : score < settings.threshold ? '综合分低于当前行动门槛' : '达到综合分与证据门槛';

  let history = [];
  let upwardWeeks = null;
  if (sufficient) {
    const indexed = comparable.map(source => source.counts.slice(-(settings.baseline + settings.recent))
      .map(count => count / mean(source.baseline)));
    const combined = indexed[0].map((_, i) => median(indexed.map(series => series[i])));
    const last = combined.at(-1);
    if (last > 0) history = combined.map(value => 100 * value / last);
    upwardWeeks = 0;
    for (let i = combined.length - 1; i > 0 && combined[i] > combined[i - 1]; i--) upwardWeeks++;
  }
  return { signal, dims, score, rate, sufficient, eligible, sources, comparable, support, counter, status, reason, history, upwardWeeks };
}

export function lifecycle(market) {
  if (market.penetration >= 60 && market.growth < 0) return '存量收缩';
  if (market.penetration >= 48 && market.growth < 8) return '成熟竞争';
  if (market.penetration >= 15 && market.growth >= 10 && market.standardized) return '规模扩张';
  if (market.growth >= 10) return '早期成长';
  return '导入验证';
}

export function project(assessment, horizon, scenarioId, strength) {
  if (!assessment.sufficient || assessment.history.length < 2) return null;
  const scenario = SCENARIOS.find(item => item.id === scenarioId);
  const signal = assessment.signal;
  const baselineValues = [100, ...signal.base.slice(0, horizon + 1).map(delta => 100 + delta)];
  const levels = HORIZONS.map((period, index) =>
    Math.max(0, 100 + signal.base[index] + signal.band[index] * scenario.adjustment + strength * period.sensitivity));
  return {
    end: Math.round(levels[horizon]),
    baseline: baselineValues.at(-1),
    baselineValues,
    values: [100, ...levels.slice(0, horizon + 1)],
    months: [0, ...HORIZONS.slice(0, horizon + 1).map(item => item.months)],
    assumption: signal.assumptions[scenarioId],
  };
}

export function recommendedAction(assessment) {
  if (assessment.status === '优先验证' || !assessment.sufficient) return assessment.signal.action;
  const action = assessment.signal.action;
  return {
    owner: action.owner,
    title: '先补齐信号证据，再决定是否试点',
    plan: '复核数据口径与来源独立性，同时把「' + action.title + '」作为备选试点。',
    metric: '获得两个独立支持来源，且综合分和证据可靠性均达到模型门槛。',
    stop: '下一个观察窗口复核。若分数仍未过线，维持观察。',
  };
}

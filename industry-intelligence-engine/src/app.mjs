import { AS_OF, CHANNELS, DIMENSIONS, HORIZONS, INDUSTRY_GROUPS, MODEL_VERSION, PESTEL, SCENARIOS, industries } from './data.mjs';
import { DEFAULT_SETTINGS, evaluate, lifecycle, percent, project, recommendedAction, scoreLabel } from './model.mjs';
import { drawSparkline, drawTrend } from './chart.mjs';
import { loadWeeklyReview } from './weekly-review.mjs';
import { attachWeeklyDraftModal } from './weekly-draft-ui.mjs';

const workspace = document.querySelector('#workspace');
const chooser = document.querySelector('#industry');
const industryList = document.querySelector('#industry-list');
const scopeNote = document.querySelector('#scope-note');
const dialog = document.querySelector('#dialog');
const status = document.querySelector('#status');
const initialIndustry = industries.find(item => item.id === 'proart16-ai-creator') ?? industries[0];
const state = {
  industry: initialIndustry.id, signal: initialIndustry.signals[0].id,
  filter: '全部信号', factor: '', route: '', horizon: 0, scenario: 'base', strength: 0,
  settings: { ...DEFAULT_SETTINGS },
};
let selected;
let industry;

const selectIndustry = () => industries.find(item => item.id === state.industry);
const navigationValue = (id, route) => route ? id + '/' + route : id;
const typeLabel = id => PESTEL.find(factor => factor[0] === id)[1];
const channelLabel = channel => channel === '消费' ? '需求' : channel;
const pressed = active => 'aria-pressed="' + active + '"';
const signed = value => (value > 0 ? '+' : '') + value;
const deltaText = value => value === null ? '变化待核验' : percent(value);
const rangePeriods = () => '近 ' + state.settings.recent + ' 周 / 前 ' + state.settings.baseline + ' 周';
const choice = (label, action, value, active, style) =>
  '<button type="button" class="' + style + '" data-action="' + action + '" data-value="' + value + '" ' + pressed(active) + '>' + label + '</button>';

// 深浅毛玻璃主题切换
const themeToggle = document.querySelector('#theme-toggle');
const themeMeta = document.querySelector('meta[name="theme-color"]');
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  if (themeToggle) {
    themeToggle.textContent = theme === 'light' ? '深色玻璃' : '极光浅色';
    themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
  }
  if (themeMeta) themeMeta.setAttribute('content', theme === 'light' ? '#f2f5fb' : '#070b14');
}
try {
  const saved = localStorage.getItem('bi-lab-theme');
  if (saved === 'dark' || saved === 'light') applyTheme(saved);
} catch { /* ignore */ }
themeToggle?.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme(next);
  try { localStorage.setItem('bi-lab-theme', next); } catch { /* ignore */ }
  renderChart();
});

function signalRow(item) {
  const signal = item.signal;
  const active = signal.id === state.signal;
  return `<button class="signal" type="button" data-action="signal" data-value="${signal.id}" ${pressed(active)}>
    <span class="signal-top"><span class="type">${channelLabel(signal.channel)}</span><span class="signal-score">${scoreLabel(item.score)}</span></span>
    <strong class="signal-title">${signal.title}</strong>
    ${signal.route ? `<span class="signal-change">${signal.change}</span>` : ''}
    <span class="signal-meta">${item.sufficient ? item.comparable.length + ' 个可比来源 · ' + item.status : '证据不足 · 持续观察'}</span>
  </button>`;
}

function metrics(item) {
  return `<dl class="overview" aria-label="当前研判指标">
    <div class="stat"><dt>综合研判分（门槛 ${state.settings.threshold}）</dt><dd class="stat-value">${scoreLabel(item.score)}${item.score === null ? '' : '<small> / 100</small>'}</dd>
      <dd><button class="text-button" type="button" data-action="method">评分拆解</button></dd></div>
    <div class="stat"><dt>来源变化率</dt><dd class="stat-value">${percent(item.rate)}</dd>
      <dd class="stat-detail">${rangePeriods()}</dd>
      ${item.history.length ? '<canvas class="sparkline" id="sparkline" aria-hidden="true"></canvas>' : ''}</div>
    <div class="stat"><dt>证据可靠性</dt><dd class="stat-value">${scoreLabel(item.dims.evidence)}<small> / 100</small></dd>
      <dd class="stat-detail">${item.comparable.length} 个可比来源 · ${item.counter.length} 条反例</dd></div>
    <div class="stat"><dt>行业阶段</dt><dd class="stat-value stage-value">${lifecycle(industry.market)}</dd>
      <dd class="stat-detail">样本渗透率 ${industry.market.penetration}%</dd></div>
  </dl>`;
}

function actionSummary(item) {
  const action = recommendedAction(item);
  const scoreOk = item.score !== null && item.score >= state.settings.threshold;
  const sourceOk = item.support.length >= 2;
  const evOk = item.dims.evidence >= 70;
  return `<section class="action-sheet" aria-labelledby="action-title">
    <div class="section-head"><h2 id="action-title">行动判断</h2>
      <span class="decision-state" data-priority="${item.status === '优先验证'}">${item.status}</span></div>
    <div class="gate-strip" aria-label="行动三道门槛">
      <span class="gate-pill ${scoreOk ? 'pass' : ''}">${scoreOk ? '✓' : '·'} 综合分 ≥ ${state.settings.threshold}</span>
      <span class="gate-pill ${sourceOk ? 'pass' : ''}">${sourceOk ? '✓' : '·'} 独立支持 ≥ 2</span>
      <span class="gate-pill ${evOk ? 'pass' : ''}">${evOk ? '✓' : '·'} 证据可靠 ≥ 70</span>
    </div>
    <div class="driver-note"><span>主驱动</span><p>${item.signal.driver}</p></div>
    <h3>${action.title}</h3>
    <p class="action-owner">${action.owner}</p>
    <p class="action-verify">${action.metric}</p>
    <div class="action-links">
      <a class="outline" href="#decision">展开行动</a>
      <button class="text-button" type="button" data-action="evidence">查看来源与反例</button>
    </div>
  </section>`;
}

function forecastPanel(item) {
  const forecast = project(item, state.horizon, state.scenario, state.strength);
  return `<section class="forecast" id="scenario" aria-labelledby="scenario-title">
    <div class="forecast-head">
      <div><h2 id="scenario-title">信号指数推演</h2><small>最后一个样本周定基为 100</small></div>
      ${forecast ? `<div class="choice-group" role="group" aria-label="推演周期">${HORIZONS.map((period, index) =>
        choice(period.label + ' ' + period.months + ' 月', 'horizon', index, state.horizon === index, 'forecast-choice')).join('')}</div>` : ''}
    </div>
    ${forecast ? '<div class="chart-frame"><canvas id="trend-chart" role="img"></canvas><span class="chart-tooltip" id="chart-tooltip" aria-hidden="true" hidden></span></div><div class="chart-legend"><span><i></i>样本观察</span><span><i class="future"></i>情景推演</span><span id="forecast-level"></span></div>'
      : '<p class="chart-empty">独立可比来源不足两个，先核对原始材料再推演。</p>'}
    ${forecast ? `<div class="chart-controls">
      <div class="choice-group" role="group" aria-label="情景">${SCENARIOS.map(scenario =>
        choice(scenario.label, 'scenario', scenario.id, state.scenario === scenario.id, 'forecast-choice')).join('')}</div>
      <label class="slider">驱动强度 <input id="strength" type="range" min="-10" max="10" value="${state.strength}" /><output id="strength-value" for="strength">${signed(state.strength)}</output></label>
    </div><p class="forecast-note" id="forecast-assumption"></p>` : ''}
  </section>`;
}

function decisions(item) {
  const signal = item.signal;
  const action = recommendedAction(item);
  return `<section class="lower" id="decision" aria-labelledby="decision-title">
    <div class="lower-head"><div><h2 class="section-title" id="decision-title">驱动因素与企业行动</h2><p>${signal.title}</p></div>
      <button class="outline" type="button" data-action="evidence">查看证据 · ${item.sources.length} 条</button>
    </div>
    <div class="lower-grid">
      <section class="panel"><h3>变化背后的驱动</h3><p class="panel-copy">${signal.change}</p>
        <ul class="driver-list">${signal.drivers.map(([factor, title, detail, links]) =>
          `<li><span class="type">${typeLabel(factor)}</span><div><strong>${title}</strong><p>${detail}</p>
          <button class="source-link" type="button" data-action="evidence" data-value="${links[0]}">核对来源</button></div></li>`).join('')}</ul>
      </section>
      <section class="panel plan"><h3>${action.title}</h3>
        <dl><dt>执行人</dt><dd>${action.owner}</dd>
          <dt>下一步</dt><dd>${action.plan}</dd>
          <dt>验证条件</dt><dd>${action.metric}</dd>
          <dt>复核与停手</dt><dd>${action.stop}</dd></dl>
      </section>
    </div>
  </section>`;
}

function pestelMatrix(signals) {
  return `<section class="pestel" id="pestel" aria-labelledby="pestel-title">
    <div class="section-head"><h2 id="pestel-title">PESTEL 外部环境</h2><small>点击按外部驱动筛选</small></div>
    <div class="pestel-grid">${PESTEL.map(([id, title, detail]) => {
      const count = signals.filter(signal => signal.factors.includes(id)).length;
      return `<button type="button" class="factor" data-action="factor" data-value="${id}" title="${detail}" ${pressed(state.factor === id)} ${count ? '' : 'disabled'}>
        <span class="code">${id === 'Env' ? 'E · ENV' : id}</span><strong>${title}</strong><span>${count} 条相关信号</span>
      </button>`;
    }).join('')}</div>
  </section>`;
}

let chartObserver;
let chartPoints = [];
function render() {
  chartObserver?.disconnect();
  industry = selectIndustry();
  const scopedSignals = industry.signals.filter(signal => (signal.route ?? '') === state.route);
  const assessed = scopedSignals.map(signal => evaluate(industry, signal, state.settings));
  const matching = assessed.filter(({ signal }) => (!state.factor || signal.factors.includes(state.factor))
    && (state.filter === '全部信号' || signal.channel === state.filter));
  const visible = matching.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const previous = state.signal;
  selected = visible.find(item => item.signal.id === state.signal) ?? visible[0] ?? assessed[0];
  state.signal = selected.signal.id;
  if (previous !== state.signal) resetScenario();
  chooser.value = navigationValue(state.industry, state.route);
  for (const button of industryList.querySelectorAll('button')) {
    const active = button.dataset.industry === state.industry && (button.dataset.route ?? '') === state.route;
    button.setAttribute('aria-pressed', String(active));
  }
  scopeNote.textContent = [industry.section, industry.name, state.route || industry.scope].filter(Boolean).join(' / ');
  const filters = CHANNELS.filter(channel => channel === '全部信号' || scopedSignals.some(signal => signal.channel === channel));
  workspace.innerHTML = `<section class="signals" id="signals" aria-labelledby="signals-title">
    <div class="signals-head">
      <div class="signals-heading"><h2 id="signals-title">变化信号</h2><span>${visible.length} 条</span></div>
      <div class="signal-tools">
        <div class="filter-row" role="group" aria-label="信号类型">${filters.map(channel =>
          choice(channelLabel(channel), 'filter', channel, !state.factor && state.filter === channel, 'filter')).join('')}
          ${state.factor ? choice(typeLabel(state.factor) + ' ×', 'clear-factor', '', true, 'filter') : ''}
        </div>
        <button class="outline settings" type="button" data-action="settings" aria-label="调整评估口径与门槛">门槛 ${state.settings.threshold} 分 · 口径</button>
      </div>
    </div>
    <div class="signal-list${state.route ? ' route-signals' : ''}">${visible.length ? visible.map(signalRow).join('') : '<p class="empty-signals">该筛选下暂无信号，可切换信号类型或 PESTEL 维度。</p>'}</div>
  </section>
  ${metrics(selected)}
  <div class="analysis-grid">${forecastPanel(selected)}${actionSummary(selected)}</div>
  ${decisions(selected)}${pestelMatrix(scopedSignals)}`;
  const trend = document.querySelector('#trend-chart');
  const sparkline = document.querySelector('#sparkline');
  if (trend || sparkline) {
    chartObserver = new ResizeObserver(renderChart);
    if (trend) chartObserver.observe(trend);
    if (sparkline) chartObserver.observe(sparkline);
    renderChart();
  }
  if (trend) {
    const tooltip = document.querySelector('#chart-tooltip');
    trend.addEventListener('pointermove', event => inspectChart(trend, tooltip, event));
    trend.addEventListener('pointerleave', () => { tooltip.hidden = true; });
  }
}

function inspectChart(canvas, tooltip, event) {
  if (!chartPoints.length) return;
  const bounds = canvas.getBoundingClientRect();
  const x = event.clientX - bounds.left;
  const closest = chartPoints.reduce((best, point) => Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best);
  tooltip.textContent = closest.label + ' · ' + closest.value;
  tooltip.hidden = false;
  tooltip.style.left = Math.max(0, Math.min(bounds.width - tooltip.offsetWidth, closest.x - tooltip.offsetWidth / 2)) + 'px';
  tooltip.style.top = Math.max(0, closest.y - tooltip.offsetHeight - 6) + 'px';
}

function renderChart() {
  const canvas = document.querySelector('#trend-chart');
  const sparkline = document.querySelector('#sparkline');
  if (sparkline && selected) drawSparkline(sparkline, selected.history);
  if (!canvas || !selected) return;
  const data = project(selected, state.horizon, state.scenario, state.strength);
  if (!data) return;
  chartPoints = drawTrend(canvas, selected.history, data) ?? [];
  const tip = document.querySelector('#chart-tooltip');
  if (tip) tip.hidden = true;
  canvas.setAttribute('aria-label', '样本基准周为 100，' + HORIZONS[state.horizon].months + ' 个月后情景指数 ' + data.end);
  document.querySelector('#forecast-level').textContent = '期末 ' + data.end + (state.scenario !== 'base' || state.strength ? ' · 原基准 ' + data.baseline : '');
  document.querySelector('#forecast-assumption').textContent = data.assumption;
  document.querySelector('#strength-value').value = signed(state.strength);
}

function showDialog(title, subtitle, content) {
  dialog.innerHTML = `<div class="dialog-head"><div><h2 id="dialog-title">${title}</h2><p>${subtitle}</p></div>
    <form method="dialog"><button class="outline" type="submit">关闭</button></form></div>
    <div class="dialog-body">${content}</div>`;
  dialog.showModal();
}

function openMethod() {
  const evaluated = selected;
  showDialog('评分拆解与三道门槛', evaluated.signal.title + ' · v' + MODEL_VERSION, `
    <ul class="bars">${DIMENSIONS.map(dim => {
      const value = evaluated.dims[dim.id];
      return `<li><strong>${dim.label} · ${dim.weight}%</strong>
        ${value === null ? '<span>待核验</span>' : `<meter min="0" max="100" value="${value}" aria-label="${dim.label}"></meter>`}
        <span>${scoreLabel(value)}</span></li>`;
    }).join('')}</ul>
    <p class="dialog-note"><strong>三道保险同时达标才进入「优先验证」：</strong>① 五维加权综合分 ≥ ${state.settings.threshold}（可在「口径」里按风险偏好调整）；② 至少 2 个独立支持来源（同源转载自动去重）；③ 证据可靠性 ≥ 70 分（含反例自动扣分）。</p>
    <p class="dialog-note">可比来源变化率中位数 ${deltaText(evaluated.rate)} · 连续上升 ${evaluated.upwardWeeks ?? '—'} 周。当前判定：「${evaluated.reason}」。</p>
    <p class="dialog-note">商业价值 · ${evaluated.signal.value.rationale}</p>
    <p class="dialog-note"><a class="doc-link" href="./docs/methodology.md" target="_blank" rel="noopener">阅读完整方法、权重和情景公式 ↗</a></p>`);
}

function openEvidence(sourceId) {
  showDialog('来源与反例', selected.signal.title + ' · ' + rangePeriods(), `
    <div class="source-list">${selected.sources.map(source => `<details class="source-row" ${source.id === sourceId ? 'open' : ''}>
      <summary><strong>${source.label}</strong> · ${source.stance} · ${source.problem || deltaText(source.rate)}</summary>
      <p>${source.observation}</p><p>来源可靠性 ${source.quality} / 100 · 独立来源标识 ${source.organization}</p>
      <p class="mono">前窗 ${source.baseline.map(value => value ?? '缺').join(' / ')} ｜ 近窗 ${source.recent.map(value => value ?? '缺').join(' / ')}</p>
    </details>`).join('')}</div>
    <p class="dialog-note">同源转载自动去重只计一次；反例用于检查投入风险与结论边界。</p>`);
}

function openSettings() {
  const options = (values, current) => values.map(value =>
    '<option value="' + value + '"' + (value === current ? ' selected' : '') + '>' + value + '</option>').join('');
  showDialog('评估口径与行动门槛', '可按业务风险偏好调严或放宽行动门槛（默认 75 分）与对照周数。', `
    <form class="modal-fields" id="settings-form">
      <label>近期窗口（周）<select name="recent">${options([3, 4, 5, 6], state.settings.recent)}</select></label>
      <label>对照窗口（周）<select name="baseline">${options([4, 6, 8], state.settings.baseline)}</select></label>
      <label>行动门槛（分）<select name="threshold">${options([70, 75, 80, 85, 90], state.settings.threshold)}</select></label>
      <p class="dialog-note" id="settings-message" role="status">两个窗口合计最多 12 周；提高门槛会过滤掉边缘信号。</p>
      <button class="primary-btn" type="submit">重新评估</button>
    </form>`);
}

function resetScenario() {
  state.horizon = 0; state.scenario = 'base'; state.strength = 0;
}

function downloadBrief() {
  const item = selected;
  const signal = item.signal;
  const action = recommendedAction(item);
  const forecast = project(item, state.horizon, state.scenario, state.strength);
  const actionLine = '**' + item.status + '** · ' + item.reason;
  const scenarioLine = forecast
    ? HORIZONS[state.horizon].months + ' 个月 · ' + SCENARIOS.find(item => item.id === state.scenario).label
      + ' · 驱动调整 ' + signed(state.strength) + ' · 期末指数 ' + forecast.end + ' · ' + forecast.assumption
    : '独立可比来源不足，推演暂缓。';
  const lines = [
    '# 行业趋势证据卡', '', '> 合成样本截至 ' + AS_OF + ' · 模型 v' + MODEL_VERSION, '',
    '## ' + [industry.name, signal.route, signal.title].filter(Boolean).join(' · '), '', industry.scope + ' · ' + lifecycle(industry.market),
    '', '### 变化', signal.change, '', '### 驱动', ...signal.drivers.map(([factor, name, detail, evidence]) =>
      '- ' + typeLabel(factor) + ' / ' + name + ' · ' + detail + ' 来源 ' + evidence.join(', ')),
    '', '### 评分与证据', actionLine,
    '窗口 ' + rangePeriods() + ' · 门槛 ' + state.settings.threshold + ' · 综合分 ' + scoreLabel(item.score)
      + ' · 增速 ' + deltaText(item.rate) + ' · 连升周数 ' + (item.upwardWeeks ?? '缺'),
    ...DIMENSIONS.map(dim => '- ' + dim.label + ' ' + scoreLabel(item.dims[dim.id]) + ' / 100 · 权重 ' + dim.weight + '%'),
    ...item.sources.map(source => '- ' + source.id + ' (' + source.organization + ') ' + source.label
      + ' [' + source.stance + '] · ' + (source.problem || deltaText(source.rate)) + ' · ' + source.observation),
    '', '### 情景', scenarioLine, '', '### 企业行动', action.title, ...[
      ['执行人', action.owner], ['做法', action.plan], ['验证条件', action.metric], ['复核与停手', action.stop],
    ].map(([key, value]) => '- ' + key + ' · ' + value),
    '', '### 复算输入', '', '```json',
    JSON.stringify({ version: MODEL_VERSION, asOf: AS_OF, settings: state.settings,
      industry: { id: industry.id, name: industry.name, group: industry.group, section: industry.section, scope: industry.scope,
        market: industry.market, segments: industry.segments },
      signal, scenario: { id: state.scenario, horizon: state.horizon, strength: state.strength } }, null, 2), '```',
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = '行业趋势证据卡-' + signal.id + '.md';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = '已导出当前信号的趋势证据卡';
}

function changeIndustry(id, route = '') {
  if (id === state.industry && route === state.route) return;
  state.industry = id; state.filter = '全部信号'; state.factor = ''; state.route = route;
  state.signal = selectIndustry().signals.find(signal => (signal.route ?? '') === route).id;
  resetScenario();
  render();
  status.textContent = '已切换至 ' + (route || industry.name);
}

const sampleNote = document.querySelector('#sample-note');
sampleNote.textContent = '推演样本截至 ' + AS_OF;
const industryGroups = INDUSTRY_GROUPS.map(label => {
  const items = industries.filter(industry => industry.group === label);
  const sections = [...new Set(items.map(industry => industry.section ?? label))].map(section => ({
    label: section, items: items.filter(industry => (industry.section ?? label) === section),
  }));
  return { label, sections };
});
const optGroup = (label, options) => `<optgroup label="${label}">${options.join('')}</optgroup>`;
const option = (label, value) => `<option value="${value}">${label}</option>`;
chooser.innerHTML = industryGroups.flatMap(group => group.sections.flatMap(({ label, items }) => {
  const plain = items.filter(item => !item.routes).map(item => option(item.name, item.id));
  const routed = items.filter(item => item.routes).map(item => optGroup(item.name, [
    option('全域总览', item.id), ...item.routes.map(route => option(route, navigationValue(item.id, route))),
  ]));
  return plain.length ? [optGroup(label, plain), ...routed] : routed;
})).join('');

function industryButton(item, route = '') {
  return `<button type="button" class="industry" data-industry="${item.id}" data-route="${route}" aria-pressed="false">${route || item.name}</button>`;
}

industryList.innerHTML = industryGroups.map(({ label, sections }, index) =>
  `<div class="industry-group" role="group" aria-labelledby="industry-group-${index}">
    <h3 id="industry-group-${index}">${label}</h3>
    ${sections.map(section => {
      const buttons = section.items.map(item => industryButton(item) + (item.routes ?
        `<div class="industry-subgroup" role="group" aria-label="${item.name}渠道">
          ${item.routes.map(route => industryButton(item, route)).join('')}
        </div>` : '')).join('');
      return section.label === label ? buttons : `<div class="industry-subgroup" role="group" aria-label="${section.label}">
        <h4>${section.label}</h4>${buttons}
      </div>`;
    }).join('')}
  </div>`).join('');

chooser.addEventListener('change', () => changeIndustry(...chooser.value.split('/')));
industryList.addEventListener('click', event => {
  const control = event.target.closest('button[data-industry]');
  if (control) changeIndustry(control.dataset.industry, control.dataset.route);
});
workspace.addEventListener('input', event => {
  if (event.target.id === 'strength') {
    state.strength = Number(event.target.value);
    renderChart();
  }
});
workspace.addEventListener('click', event => {
  const control = event.target.closest('button[data-action]');
  if (!control) return;
  const { action, value } = control.dataset;
  switch (action) {
    case 'method': openMethod(); return;
    case 'evidence': openEvidence(value); return;
    case 'settings': openSettings(); return;
    case 'signal': if (state.signal !== value) { state.signal = value; resetScenario(); } break;
    case 'filter': state.filter = value; state.factor = ''; break;
    case 'factor':
      state.factor = state.factor === value ? '' : value;
      state.filter = '全部信号';
      break;
    case 'clear-factor': state.factor = ''; break;
    case 'horizon': state.horizon = Number(value); break;
    case 'scenario': state.scenario = value; break;
    default: return;
  }
  render();
  const nextControl = [...workspace.querySelectorAll('button[data-action]')]
    .find(button => button.dataset.action === action && button.dataset.value === value);
  nextControl?.focus({ preventScroll: true });
  if (action === 'factor') document.querySelector('#signals').scrollIntoView({ block: 'start' });
  if (['signal', 'filter', 'factor'].includes(action)) status.textContent = '已查看 ' + selected.signal.title;
});
dialog.addEventListener('submit', event => {
  if (event.target.id !== 'settings-form') return;
  event.preventDefault();
  const values = new FormData(event.target);
  const candidate = Object.fromEntries([...values].map(([key, value]) => [key, Number(value)]));
  if (candidate.recent + candidate.baseline > 12) {
    document.querySelector('#settings-message').textContent = '窗口超过 12 周。请缩短其中一个窗口。';
    return;
  }
  state.settings = candidate;
  dialog.close();
  render();
  workspace.querySelector('[data-action="settings"]').focus({ preventScroll: true });
});
document.querySelector('[data-static-action="method"]').addEventListener('click', openMethod);
document.querySelector('#export').addEventListener('click', downloadBrief);
function markCurrentSection() {
  const section = ['#scenario', '#decision', '#pestel', '#weekly-review'].includes(location.hash) ? location.hash : '#overview';
  for (const link of document.querySelectorAll('.navigation a')) {
    if (link.hash === section) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', markCurrentSection);
markCurrentSection();
render();
const weeklySection = document.querySelector('#weekly-review');
const weeklyDateLink = document.querySelector('#weekly-date');
let publishedWeekly = null;
loadWeeklyReview(weeklySection, weeklyDateLink).then(review => { publishedWeekly = review; });
attachWeeklyDraftModal({
  dialog,
  section: weeklySection,
  dateLink: weeklyDateLink,
  getPublished: () => publishedWeekly,
  extraTriggers: [document.querySelector('#top-draft-open')],
});
